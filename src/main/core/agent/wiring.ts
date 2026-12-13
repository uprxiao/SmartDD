import { effectiveContextWindow, knownContextWindow } from '@shared/provider-context-window';
import {scheduledWorkspaceForTask} from '../schedules/workspace-authority';
import {taskApplicationScope} from './task-application-scope';
import {assertManagedNativeGitCheckout,type ManagedNativeGitLaunchPolicy,type ManagedNativeGitPreparation} from './managed-work-boundary';
import {assertManagedExecutableCurrent,observeManagedExecutable,observeManagedNativeLaunch,type ManagedLaunchObservation,type QualificationLaunchInput} from './managed-launch';
import {materializeCodexWriterConfiguration} from './codex-writer-launch-files';
import {workspacePathWithin} from './registered-workspace-cleanup';
import { realpathSync, statSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { applicationRunsForAgent } from './application-runs';
import { attachAgentBrowserRequests } from './business-browser';
import { HostBusinessRequests } from './host-business-requests';
import { MessageLinks } from './message-links';
import type { SourceResolver } from '../files/roots';
import { AgentProjectResources } from './project-resources';
import { TurnDiffs } from './turn-diffs';
// M14 统一 Agent 工作区的主进程装配：配置档案解析、本机程序发现、托管文件落盘与事件推送。
import { randomUUID } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import { nativeExecutableIdentity, withShellProxy,detectExactCodexCli } from '../ai/runner-detect';
import { claudeAccountSignature, type AgentToolService } from '../ai/agent-tools';
import { scopedCodexLogin } from '../ai/scoped-codex-login';
import type BetterSqlite3 from 'better-sqlite3';
import { codeAgentKindSchema, type CodeAgentTool, type RunConfigView } from '@shared/ai-agents';
import { ApplicationError } from '@shared/applications';
import type { AgentLiveFrame } from '@shared/events';
import type { AgentService } from '../ai/agent-service';
import type { ProviderService } from '../ai/provider-service';
import type { McpProjectionService } from '../capabilities/mcp-projection';
import { MCP_CAPABILITY, type CapabilityService } from '../capabilities/capability-service';
import { discoverCapabilities, type NativeDiscoveryDetails } from '../capabilities/discovery';
import { skillAdapter } from '../capabilities/skill-adapters';
import { assertCodexSkillDiscoveryCurrent,freezeCodexSkillDiscovery,supportsCodexSkillOnlyDiscovery } from './codex-skill-discovery';
import type { ProcessIdentityReader } from '../applications/process-identity';
import { materializeAgentPlan } from '../ai/agent-launch-files';
import { AgentStore, sha256, type StoredEvent } from './agent-store';
import { AgentRunService, type LiveListener } from './agent-run-service';
import { AgentTaskService, boundedEvent, type LaunchResolver } from './agent-task-service';
import { createNativeCliDetector, probeAndRecord, probeDriver } from './discovery';
import { resolveProfileLaunch } from './profile-launch';
import { DRIVERS } from './registry';
import type { DriverId } from './capabilities';
import { canConfigureGoal } from '@shared/agent-goal';
import { DriverError, type DriverOpenOptions } from './driver';
import { previewCodexModels,previewLiveCodexSubscription } from './drivers/codex-app-server';
import {bindCodexSubscriptionTarget,codexSubscriptionBindingVersion,codexSubscriptionContinuationBinding,codexSubscriptionTargetSubject,type CodexSubscriptionBinding} from './codex-subscription-binding';
import { previewClaudeModels } from './drivers/claude-sdk';
import { antigravityArgs, previewAntigravityModels } from './drivers/antigravity-acp';
import { claudeCatalogScope, SubscriptionCatalogs, subscriptionCatalogScope } from './subscription-catalog';
import type { AgentModelCatalog, AgentModelScope, CatalogReadMode } from '@shared/agent-model-choice';
import { isClaudeSubscription, providerModelOptions } from '@shared/agent-model-choice';
import { tiersFor } from './permissions';
import { AgentManualTerminals } from './manual-terminal';
import { canonicalPath } from './identity';
import { homedir, tmpdir } from 'node:os';
import type { ManagedTaskCapabilities } from '../applications/task-capability-launcher';
import { DelegationService } from './delegation-service';
import { runWorkspaceCommand, GitWorkspaces } from './git-workspaces';
import { ownedWorkspaceCommand } from './owned-command';
import { AgentLiveOutput } from './live-output';


export function registeredProjectCwd(sqlite: BetterSqlite3.Database, projectId: string, dirId: string) {
  if (typeof projectId !== 'string' || !projectId || typeof dirId !== 'string' || !dirId) {
    throw new DriverError('REJECTED', '必须选择当前项目已登记的目录');
  }
  const row = sqlite.prepare(`SELECT d.path FROM project_dirs d JOIN projects p ON p.id=d.project_id
    WHERE d.id=? AND p.id=? AND p.archived_at IS NULL`).get(dirId, projectId) as { path: string } | undefined;
  if (!row) throw new DriverError('REJECTED', '目录没有登记在当前活动项目');
  try {
    const cwd = realpathSync(row.path);
    if (statSync(cwd).isDirectory()) return cwd;
  } catch { /* The registered path may have been removed. */ }
  throw new DriverError('REJECTED', '登记的工作目录已不可用');
}

export interface AgentWorkspaceDeps {
  sqlite: BetterSqlite3.Database;
  agents: AgentService;
  agentTools?: Pick<AgentToolService, 'claudeCatalogCheck'>;
  providers: ProviderService;
  capabilities: CapabilityService;
  userData: string;
  scopedCliHome?: string;
  baseEnv(): Record<string, string>;
  processes: ProcessIdentityReader;
  host: { instanceId: string; pid: number; startedAt: string | null };
  emitEvent(e: StoredEvent): void;
  emitLive(e: AgentLiveFrame): void;
  onTaskRemoved?: (taskId: string) => void;
  ptys?: import('./manual-terminal').TerminalPtys;
  mcpProjection?: Pick<McpProjectionService, 'prepare'>;
  skillProjection?: Pick<import('../capabilities/skill-projection').SkillProjectionService, 'prepare'>;
  capabilityRegistry?: Pick<import('../capabilities/capability-registry').CapabilityRegistryService, 'selected'>;
}

export function driverForKind(kind: string): DriverId {
  const k = codeAgentKindSchema.safeParse(kind);
  if (!k.success) throw new DriverError('UNSUPPORTED', `暂不支持的执行器：${kind}`);
  return k.data === 'antigravity' ? 'antigravity-acp' : k.data === 'codex' ? 'codex-app-server' : 'claude-sdk';
}

export function createAgentWorkspace(d: AgentWorkspaceDeps) {
  let business: ManagedTaskCapabilities | undefined;
  type AuthorExecutable=Pick<ManagedLaunchObservation,'driverId'|'version'|'executableDigest'>;
  let projectNativeGitAuthor:((preparation:ManagedNativeGitPreparation,executable:AuthorExecutable)=>ManagedNativeGitLaunchPolicy)|undefined;
  const attachNativeGitAuthorLaunch=(project:NonNullable<typeof projectNativeGitAuthor>)=>{projectNativeGitAuthor=project;};
  const scopedSubscription=(profile:RunConfigView,base:Record<string,string>)=>{
    if(!d.scopedCliHome||profile.kind!=='codex'||profile.source!=='login')return null;
    const login=scopedCodexLogin(d.scopedCliHome,base);
    if(!login)throw new DriverError('REJECTED','独立 Codex 登录无法核验，请在独立目录重新登录并检测');
    return login;
  };
  // 超限正文转 artifact（技术方案 §3.1，复核 U01），与附件副本同在用户数据目录。
  const store = new AgentStore(d.sqlite, { artifactDir: join(d.userData, 'agent-artifacts') });
  // 上一宿主留下的运行：先收口，再按准确出生身份结束仍在运行的原生进程（取不到身份则不动）。
  for (const r of store.recoverOrphanRuns(d.host.instanceId)) {
    if (r.pid && r.processStartedAt && d.processes.state({ pid: r.pid, startedAt: r.processStartedAt }) === 'running') { try { process.kill(r.pid, 'SIGTERM'); } catch { /* 已退出 */ } }
  }
  const runs = new AgentRunService({ store, drivers: DRIVERS, processes: d.processes, host: d.host });
  const modelCatalogs = new SubscriptionCatalogs(d.sqlite);
  // Current host only; a display-cache row from another process or a previous
  // account is never promoted into a live subscription target observation.
  const subscriptionTargets=new Map<string,{binding:CodexSubscriptionBinding;checkedAt:number;assertCurrent():void}>();
  const subscriptionChecks=new Map<string,{pending:number;generation:number;sequence:number;latestPublished:number}>();
  const subscriptionTargetKey=(profileId:string,model:string,effort:string|null)=>JSON.stringify([profileId,model,effort]);
  const subscriptionLifetime=5*60_000;
  // Allow time for a managed tool's repeated physical and role checks.
  // This hint never authorizes a call or extends the original observation.
  const subscriptionRefreshDue=(target:{profileId:string;model:string;effort:string|null})=>{
    const entry=subscriptionTargets.get(subscriptionTargetKey(target.profileId,target.model,target.effort));
    return !!entry&&Date.now()-entry.checkedAt>=subscriptionLifetime-30_000;
  };
  const currentSubscriptionBinding=(target:{profileId:string;model:string;effort:string|null})=>{
    const key=subscriptionTargetKey(target.profileId,target.model,target.effort),entry=subscriptionTargets.get(key);
    if(!entry)return null;
    try{if(recoveryAbort.signal.aborted||Date.now()-entry.checkedAt>=subscriptionLifetime)throw Error('expired target observation');entry.assertCurrent();return entry.binding;}
    catch{subscriptionTargets.delete(key);return null;}
  };
  const catalogAccountId = (account: string, path: string, version: string | null) => sha256(JSON.stringify([account, path, version]));
  const recoveryAbort = new AbortController();
  const reconcileRecoveredRun = async (runId: string) => {
    let run = store.run(runId);
    if (run?.state === 'orphaned' && store.sqlite.prepare("SELECT 1 FROM capability_run_processes WHERE run_id=? AND kind='cli'").get(runId)) {
      if (!business) return false;
      await business.recoverAgentRun(runId);
      run = store.run(runId);
      if (run?.state === 'orphaned') return false;
    }
    if (run?.state === 'stopped') store.finishRun(runId, run.task_id, 'stopped', run.error_code);
    return true;
  };
  void runs.recoverPreviousNativeNodes(recoveryAbort.signal, reconcileRecoveredRun).catch(() => {});
  const config = (profileId: string) => {
    const c = d.agents.configs().find(x => x.id === profileId);
    if (!c) throw new DriverError('REJECTED', '智能体已删除，请重新选择');
    if (c.source === 'legacy') throw new DriverError('UNSUPPORTED', '旧配置不能用于新任务，请另选智能体');
    return c;
  };
  const detect = createNativeCliDetector();
  const resolveNativeLaunch = async ({ taskId, profileId, cwd, model, effort,carryExtensions, qualification,nativeGitPreparation,originalQualification,authorProbePolicy }:Parameters<LaunchResolver>[0]&{qualification?:true}&Pick<QualificationLaunchInput,'originalQualification'|'authorProbePolicy'>):ReturnType<LaunchResolver> => {
    if(qualification&&taskId)throw new DriverError('REJECTED','原生资格验证不能借用实际业务任务');
    if(nativeGitPreparation){
      if(qualification||!taskId||nativeGitPreparation.taskId!==taskId||!tasks.isHostManagedTask(taskId))
        throw new DriverError('REJECTED','原生 Git 作者启动不属于当前受管任务');
      assertManagedNativeGitCheckout(nativeGitPreparation,cwd);
    }
    const resolveStarted = performance.now();
    if (taskId) await runs.recoverPreviousNativeNodes(recoveryAbort.signal, reconcileRecoveredRun, taskId);
    const recoveryDone = performance.now();
    const c = config(profileId);
    const tool = d.agents.tools().find(t => t.id === c.toolId);
    if (!tool) throw new DriverError('REJECTED', 'Code Agent 已删除，请重新检测');
    const provider = c.providerId ? d.agents.providers().find(p => p.id === c.providerId) : undefined;
    const kind = codeAgentKindSchema.parse(c.kind);
    if(nativeGitPreparation&&kind!=='codex')throw new DriverError('UNSUPPORTED','当前执行器没有已核原生 Git 作者启动契约');
    const connection = provider ? d.providers.runtimeConnection(provider.id, kind) : undefined;
    const base = d.baseEnv();
    const scoped = scopedSubscription(c,base);
    const standalone = !!taskId && store.task(taskId)?.project_id === null;
    const governed=qualification===true||!!taskId&&tasks.isHostManagedTask(taskId);
    const boundSubscription=governed&&kind==='codex'&&c.source==='login';
    if(boundSubscription&&(!c.available||c.loggedOut||tool.login!=='subscription'||!model))throw new DriverError('REJECTED','原受管 Codex 订阅或明确目标不可核');
    if(nativeGitPreparation&&c.source!=='provider'&&!(boundSubscription&&scoped))
      throw new DriverError('UNSUPPORTED','原作者需要已核供应商配置或独立订阅登录状态根');
    if(originalQualification&&(!qualification||!boundSubscription))throw new DriverError('REJECTED','原订阅资格仅可在独立资格目录复核');
    if(authorProbePolicy){
      const directory=dirname(cwd),expected=join(realpathSync(d.userData),'bot-native-probes');
      if(!qualification||originalQualification||!boundSubscription||!scoped||dirname(directory)!==expected||
        !basename(directory).startsWith('author-')||basename(cwd)!=='checkout'||realpathSync(cwd)!==cwd)
        throw new DriverError('REJECTED','原生作者探测需要独立作者验证目录和原订阅');
      if(Object.entries(authorProbePolicy.permit.codex.filesystem).some(([path,access])=>access==='write'&&
        (path===directory||!workspacePathWithin(directory,path))))
        throw new DriverError('REJECTED','原生作者探测写入范围超出独立夹具');
    }
    const input = { config: c, tool, provider, key: connection?.target.key, cwd, userData: d.userData, runId: randomUUID(),
      baseEnv: scoped?.env??base, scopedCodexFileLogin: !!scoped, model, carryExtensions:governed?false:carryExtensions, standalone,governed };
    let launch = resolveProfileLaunch({...input,codexAuthor:authorProbePolicy});
    const old = taskId ? store.bindingLaunch(taskId, profileId) : undefined;
    const withoutExtensions = (x: Record<string, unknown>) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'extensions'));
    if (!governed&&old && old.frozen.cwd === canonicalPath(cwd) && old.frozen.stateRoot === canonicalPath(launch.stateRoot) && JSON.stringify(withoutExtensions(old.frozen.compatibility)) === JSON.stringify(withoutExtensions(launch.compatibility))) {
      launch = resolveProfileLaunch({ ...input, carryExtensions: old.frozen.compatibility.extensions !== false });
    }
    const probeStarted = performance.now();
    const exactCodex=boundSubscription||!!scoped;
    const probe = await probeAndRecord(store, launch.driverId, { env: exactCodex?launch.env:base, executable: launch.command, detect:exactCodex?detectExactCodexCli:detect, inspectCodexProtocol: launch.driverId === 'codex-app-server' });
    if (taskId) store.tx(emit => emit(taskId, 'run.launch_preflight', {
      driverId: launch.driverId, recoveryMs: Math.round(recoveryDone - resolveStarted),
      configurationMs: Math.round(probeStarted - recoveryDone), probeMs: Math.round(performance.now() - probeStarted),
    }));
    if (probe.state === 'unsupported' || !probe.realpath || !probe.version) throw new DriverError('UNSUPPORTED', probe.missing ? `${probe.reason}。${probe.missing.hint}` : probe.reason ?? '执行器不可用');
    connection?.assertCurrent();
    const executable={path:probe.realpath,version:probe.version};
    let author=authorProbePolicy;
    let assertWriter:undefined|(()=>void);
    let writerExecutable:ReturnType<typeof observeManagedExecutable>|undefined;
    if(nativeGitPreparation){
      if(!projectNativeGitAuthor)throw new DriverError('UNSUPPORTED','缺当前宿主的原作者启动配置投影');
      writerExecutable=observeManagedExecutable(executable);
      author=projectNativeGitAuthor(nativeGitPreparation,{driverId:launch.driverId,...writerExecutable});
      if(author.permit.receiptDigest!==nativeGitPreparation.receiptDigest)throw new DriverError('REJECTED','原作者启动配置与当前受理不符');
      launch=resolveProfileLaunch({...input,codexAuthor:author});
    }
    const expectedConfig = JSON.stringify({ kind: c.kind, source: c.source, providerId: c.providerId, toolId: c.toolId, models: c.models, defaultModel: c.defaultModel });
    const expectedCwd = canonicalPath(cwd), expectedStateRoot = canonicalPath(launch.stateRoot);
    let assertSubscriptionScope:undefined|(()=>void);
    const assertCurrent = () => {
      connection?.assertCurrent();
      scoped?.assertCurrent();
      if (canonicalPath(cwd) !== expectedCwd || canonicalPath(launch.stateRoot) !== expectedStateRoot) throw new DriverError('REJECTED', '工作目录或配置根的物理身份已变化，请重新选择');
      const current = config(profileId);
      if (JSON.stringify({ kind: current.kind, source: current.source, providerId: current.providerId, toolId: current.toolId, models: current.models, defaultModel: current.defaultModel }) !== expectedConfig) throw new DriverError('REJECTED', '配置已变化，原选择预检失效，请重新选择或发送');
      if(nativeGitPreparation&&writerExecutable){
        assertManagedNativeGitCheckout(nativeGitPreparation,cwd);
        assertManagedExecutableCurrent(writerExecutable);
        assertWriter?.();
      }
      assertSubscriptionScope?.();
    };
    assertCurrent();
    materializeAgentPlan(launch.plan, d.userData, cwd);
    if(author&&!boundSubscription)assertWriter=materializeCodexWriterConfiguration(d.userData,launch.stateRoot,author);
    // D06-79: a Finder/Dock launch gets neither the login-shell PATH nor its proxy variables; give the CLI both.
    const env = withShellProxy(probe.shellPath ? { ...launch.env, PATH: probe.shellPath } : launch.env, probe.shellProxy);
    let codexSubscriptionBinding:CodexSubscriptionBinding|undefined;
    if(boundSubscription){
      if(executable.version!==codexSubscriptionBindingVersion||tool.version!==executable.version)throw new DriverError('UNSUPPORTED','当前受管订阅的实际 Codex 版本未核');
      const scopeFor=(profile:RunConfigView,currentTool:CodeAgentTool,projection:ReturnType<typeof resolveProfileLaunch>,scope:'launch'|'profile')=>sha256(JSON.stringify([
        subscriptionCatalogScope(profile.id,projection,currentTool,cwd,scope).key,
        nativeExecutableIdentity(projection.command),Object.entries(projection.env).sort(([a],[b])=>a.localeCompare(b)),
      ]));
      const initialScope=scopeFor(c,tool,launch,'launch'),profileScopeDigest=scopeFor(c,tool,launch,'profile');
      const key=subscriptionTargetKey(profileId,model!,effort??null);
      assertSubscriptionScope=()=>{
        const current=config(profileId),currentTool=d.agents.tools().find(t=>t.id===current.toolId);
        if(!current.available||current.loggedOut||!currentTool?.installed||currentTool.login!=='subscription'||currentTool.version!==executable.version||
          (currentTool.customPath??currentTool.executable)!==launch.command||realpathSync(launch.command)!==executable.path)
          throw new DriverError('REJECTED','原订阅配置、执行器或本机登录已变化');
        const newBase=d.baseEnv(),newScope=scopedSubscription(current,newBase);
        const projection=resolveProfileLaunch({...input,config:current,tool:currentTool,baseEnv:newScope?.env??newBase,scopedCodexFileLogin:!!newScope,codexAuthor:author});
        if(scopeFor(current,currentTool,projection,'launch')!==initialScope||scopeFor(current,currentTool,projection,'profile')!==profileScopeDigest)
          throw new DriverError('REJECTED','原订阅账号配置或物理状态根已变化，须重核');
      };
      // A sibling's in-flight check does not invalidate an observation still within its original scope and lifetime.
      let checks=subscriptionChecks.get(key);
      if(!author){
        if(!checks){
          checks={pending:0,generation:0,sequence:0,latestPublished:0};
          subscriptionChecks.set(key,checks);
        }
        checks.pending++;
      }else checks=undefined;
      const generation=checks?.generation, sequence=checks?++checks.sequence:0;
      try{
        assertCurrent();
        const live=await previewLiveCodexSubscription(executable.path,cwd,env,launch.extraArgs,recoveryAbort.signal);
        assertCurrent();
        codexSubscriptionBinding=bindCodexSubscriptionTarget({profileId,scopeDigest:initialScope,profileScopeDigest,executable,model:model!,effort:effort??null,catalog:live});
        launch={...launch,compatibility:{...launch.compatibility,codexSubscriptionBinding:codexSubscriptionContinuationBinding(codexSubscriptionBinding)}};
        if(originalQualification){
          const observed=observeManagedNativeLaunch({...launch,executable,env,profileId,cwd,model,managedEffort:effort??undefined,
            tier:'ask',readOnly:true,codexSubscriptionBinding});
          if(observed.cwd.path!==cwd||observed.version!==originalQualification.version||observed.executableDigest!==originalQualification.executableDigest||
            observed.profileRuntimeFingerprint!==originalQualification.profileRuntimeFingerprint||
            codexSubscriptionTargetSubject(codexSubscriptionBinding)!==originalQualification.profileDigest)
            throw new DriverError('REJECTED','实际账号或运行配置与原资格回执不符');
          assertCurrent();
        }
        if(checks&&checks.generation===generation&&sequence>checks.latestPublished){
          if(!subscriptionTargets.has(key)&&subscriptionTargets.size>=64)
            subscriptionTargets.delete(subscriptionTargets.keys().next().value!);
          subscriptionTargets.set(key,{binding:codexSubscriptionBinding,checkedAt:Date.now(),assertCurrent});
          checks.latestPublished=sequence;
        }
      }catch(error){
        // Results already in flight cannot re-establish an observation after a failed strict check.
        if(checks&&checks.generation===generation){
          checks.generation++;
          subscriptionTargets.delete(key);
        }
        throw error;
      }finally{
        if(checks&&--checks.pending===0)subscriptionChecks.delete(key);
      }
    }
    const modelsWithoutImageInput = kind === 'codex' && provider
      ? new Set(provider.models.filter(model => model.codex && !model.codex.inputModalities.includes('image')).map(model => model.id))
      : undefined;
    const contextWindows = provider ? Object.fromEntries(provider.models.map(model => [model.id,
      kind === 'codex' ? effectiveContextWindow(model) : knownContextWindow(model)])) : {};
    const scope = !boundSubscription&&kind === 'codex' && c.source === 'login' ? subscriptionCatalogScope(profileId, launch, tool, cwd) : undefined;
    const bindAccount = (account: string) => catalogAccountId(account, probe.realpath!, probe.version);
    return { driverId: launch.driverId, executable, env, stateRoot: launch.stateRoot, compatibility: launch.compatibility, model: launch.model, extraArgs: launch.extraArgs, settingSources: launch.settingSources, nativeProjectSkillRoots:launch.nativeProjectSkillRoots, capabilities: probe.capabilities, modelsWithoutImageInput, contextWindows, assertCurrent,codexSubscriptionBinding,nativeGitAuthor:author?.permit,
      modelCache: scope && {
        read: account => modelCatalogs.modelsForRun(scope.key, bindAccount(account), () => {
          void readSubscriptionCatalog(c, tool, cwd).catch(() => {});
        }),
        write: (account, models) => modelCatalogs.remember(scope.key, bindAccount(account), models),
      },
      integrate: async context => {
        if (!taskId) return undefined;
        const task = store.task(taskId); if (!task) return undefined;
        assertCurrent();
        const projectId=taskApplicationScope(store.sqlite,taskId);if(!projectId)return undefined;
        const standalone=task.project_id===null;
        // The native gate compares the frozen Codex arguments followed by the run's bridge arguments.
        const frozenCodexLaunch = governed && kind === 'codex';
        const actual = frozenCodexLaunch ? launch : resolveProfileLaunch({ ...input, runId: context.runId, carryExtensions: launch.compatibility.extensions !== false });
        if (!frozenCodexLaunch) materializeAgentPlan(actual.plan, d.userData, cwd);
        const supportsMcp = probe.capabilities.mcp.state === 'enabled';
        const delivery = supportsMcp ? business?.agentDelivery(kind, probe.version!, true) : undefined;
        if(governed&&!delivery)throw new DriverError('UNSUPPORTED','原受管会话缺已验证宿主专用桥，不能回退普通原生业务入口');
        if (supportsMcp && business && !delivery) {
          store.addHostItem(taskId,null,'system_notice',{code:'businessCapabilitiesUnverified',detail:'当前执行器版本的业务 Skill／MCP／CLI 交付尚未验证，本轮可继续对话和写代码。'});
        }
        const applicationScope = governed?'host-only' as const:standalone&&delivery?'browser':delivery === 'browser' ? delivery : undefined;
        const role = store.sqlite.prepare('SELECT access FROM agent_delegations WHERE child_task_id=?').get(taskId) as { access: string } | undefined;
        const home = base.HOME ?? homedir();
        const runRoot = join(d.userData, 'agents', 'runs', context.runId);
        const projectResourcesAllowed = !governed&&!standalone&&kind !== 'antigravity' && role?.access !== 'read';
        const extensionsAllowed = !governed&&kind !== 'antigravity' && role?.access !== 'read' && delivery === 'verified';
        const skillAdapterForRun = skillAdapter(kind);
        // Exact native directory discovery has its own narrower evidence.
        // It never upgrades the application adapter's MCP/CLI grades, a
        // read-only delegation or a governed Work to additional authority.
        const codexSkillOnly=!extensionsAllowed&&!governed&&kind==='codex'&&role?.access!=='read'&&
          supportsCodexSkillOnlyDiscovery(probe.version)&&!!d.skillProjection&&!!d.capabilityRegistry;
        const selectedCodexSkills=()=>d.capabilityRegistry!.selected(cwd,'codex').filter(x=>x.kind==='skill'&&(!standalone||x.sourceScope==='user'));
        const originalCodexSkills=codexSkillOnly&&probe.capabilities.skills.state==='enabled'?selectedCodexSkills():[];
        const skillsAllowed = !governed&&role?.access !== 'read' && probe.capabilities.skills.state === 'enabled'
          && (extensionsAllowed || skillAdapterForRun?.isolatedHome || codexSkillOnly);
        const skills = skillsAllowed ? d.skillProjection?.prepare({
          runner: kind, home: actual.env.HOME ?? home, stateRoot: actual.stateRoot, cwd, runRoot, globalOnly:standalone, nativeLogin: c.source === 'login', nativeUserSkills: actual.settingSources?.includes('user'), nativeArgs:actual.extraArgs,
        }) : undefined;
        if(codexSkillOnly&&(originalCodexSkills.length&&!skills||!originalCodexSkills.length&&skills?.references.length))
          throw new DriverError('REJECTED','已选普通 Skill 目录在准备时变化');
        const nativeSkillDiscovery=codexSkillOnly&&originalCodexSkills.length&&skills?(()=>{
          try{const expected=freezeCodexSkillDiscovery(originalCodexSkills,skills);assertCodexSkillDiscoveryCurrent(expected,selectedCodexSkills());return expected;}
          catch(error){throw new DriverError('REJECTED','已选普通 Skill 原目录未能安全核对：'+(error as Error).message);}
        })():undefined;
        const assertNativeSkillDiscoveryCurrent=nativeSkillDiscovery?()=>{
          try{assertCodexSkillDiscoveryCurrent(nativeSkillDiscovery,selectedCodexSkills());}
          catch(error){throw new DriverError('REJECTED',(error as Error).message);}
        }:undefined;
        const skillPlugin = skills?.args[0] === '--plugin-dir' ? skills.args[1] : undefined;
        if (skills?.issues.length) store.addHostItem(taskId, null, 'system_notice', {
          code: 'managedSkillUnavailable', detail: skills.issues.map(issue => issue.reason).join('；'),
        });
        const projected = extensionsAllowed ? d.mcpProjection?.prepare({
          runner: actual.plan.profile.runner, cwd, runRoot, globalOnly:standalone,
          injectedNames: Object.keys(actual.plan.profile.env), requireKnownFields: true,
        }) : undefined;
        if (projected?.issues.length) store.addHostItem(taskId, null, 'system_notice', {
          code: 'managedMcpUnavailable', detail: projected.issues.map(issue => issue.reason).join('；'),
        });
        const assertRunCurrent = () => {
          if (context.startupCancelled()) throw new ApplicationError('SCOPE_DENIED', '启动已停止');
          assertCurrent();
        };
        const { runId, bindingId, generation, nativeId } = context;
        const managedCodexHome = actual.plan.codexRoot && actual.env.HOME === join(actual.stateRoot, 'home') ? actual.env.HOME : undefined;
        const profile = { ...actual.plan.profile, command: probe.realpath! };
        let mcpName: string | null = null;
        const contextUnavailable = (detail: string) => store.addHostItem(taskId, null, 'system_notice', {
          severity: 'warning', code: 'projectContextMcpUnavailable', title: '项目上下文 MCP 不可用', detail,
        });
        if (projectResourcesAllowed && d.capabilities.enabled(projectId, MCP_CAPABILITY)) {
          if (!supportsMcp) {
            contextUnavailable('当前执行器未提供 MCP 通道，可使用已启用的数据库和 SSH 诊断 Skill。');
          } else {
            const candidate = 'smartdd_project_' + sha256(taskId).slice(0, 12);
            const details: NativeDiscoveryDetails = { userSkillConfig: [], plugins: [], issues: [] };
            const inventory = discoverCapabilities({
              runner: kind, cwd, home, stateRoot: actual.stateRoot, claudeConfigExplicit: true,
              path: env.PATH ?? '', args: profile.args, details, nativeVersion: probe.version!,
            });
            if (projected?.serverNames.includes(candidate) || inventory.some(item => item.kind === 'mcp' && item.name === candidate)) {
              contextUnavailable('用户 MCP 已使用项目上下文名称。数据库和 SSH 诊断仍可使用。');
            } else if (details.issues.length || inventory.length >= 2000) {
              contextUnavailable('未能核验 MCP 配置。数据库和 SSH 诊断仍可使用。');
            } else {
              mcpName = candidate;
            }
          }
        }
        const runtime = projectResourcesAllowed ? d.capabilities.runtimeIdentity() : undefined;
        const projectRuntime = runtime && d.capabilities.prepare({
          projectId, taskId, runner: kind, cwd, home, profileArgs: profile.args,
          managed: { runId, runtimeHash: runtime.hash, mcpName },
        });
        const serverName = projectRuntime?.snapshot.mcp[0]?.name;
        const projectContextMcp: DriverOpenOptions['projectContextMcp'] = serverName && runtime && projectRuntime ? {
          name: serverName, command: 'python3',
          args: [join(runtime.path, 'context_mcp.py'), projectRuntime.env.SMARTDD_PROJECT_CONTEXT],
        } : undefined;
        try {
          if (!delivery && kind !== 'antigravity') business?.syncSkillLibrary(kind === 'claude' ? actual.stateRoot : undefined, managedCodexHome);
          const result = delivery && business ? await business.prepareAgent({
            runId, bindingId, generation, checkedCli: probe.checkedCli, version: probe.version!, applicationScope,
            managedCodexHome, assertCurrent: assertRunCurrent,
            projectContext: projectContextMcp && runtime ? { serverName: projectContextMcp.name, runtimeHash: runtime.hash } : undefined,
            task: { projectId, taskId, profile, cwd, home, stateRoot: actual.stateRoot, claudeConfigExplicit: true,
              mode: nativeId ? 'resume' : 'new', sessionId: nativeId ?? null, previous: null, newTask: !nativeId,
              signal: new AbortController().signal, environment: { ...actual.env, ...(probe.shellPath ? { PATH: probe.shellPath } : {}) } },
          }) : undefined;
          if (result && projected?.serverNames.some(name => Object.hasOwn(result.mcpServers ?? {}, name))) {
            await result.cancelBeforeFork();
            throw new DriverError('REJECTED', '已纳管的 MCP 与 WillYou 宿主服务重名，请调整名称');
          }
          if (!result && !projectRuntime && !skills?.references.length) return undefined;
          return {
            ...result, projectRuntime, projectContextMcp,
            // The run-scoped launch re-resolves the App environment; keep the login-shell PATH and proxy the probe found (D06-79).
            env: { ...withShellProxy(probe.shellPath ? { ...actual.env, PATH: probe.shellPath } : actual.env, probe.shellProxy), ...result?.env, ...projected?.env, ...projectRuntime?.env },
            extraArgs: [...(kind === 'antigravity' || frozenCodexLaunch ? [] : actual.extraArgs), ...(result?.extraArgs ?? []), ...(kind === 'codex' ? projected?.args ?? [] : [])],
            claudeMcp: projected?.claude,
            plugins: skillPlugin ? [...(result?.plugins ?? []), { type: 'local' as const, path: skillPlugin }] : result?.plugins,
            skillRoots: skills?.privateRoots.length ? skills.privateRoots : result?.skillRoots,
            managedSkills: codexSkillOnly&&!nativeSkillDiscovery?undefined:skills?.references,
            nativeSkillDiscovery,assertNativeSkillDiscoveryCurrent,
          };
        } catch (error) {
          projectRuntime?.release();
          throw error;
        }
      },
    };
  };
  const resolveLaunch:LaunchResolver=resolveNativeLaunch;
  const tasks = new AgentTaskService({
    store, runs, resolveLaunch, profileDriver: id => {
      const profile = config(id);
      if (!profile.available) throw new DriverError('REJECTED', '智能体当前不可用，请重新检测或登录');
      return driverForKind(profile.kind);
    },
    profileName: id => d.agents.configs().find(c => c.id === id)?.name ?? '已删除的配置',
    profileModelSettings: id => {
      const profile = d.agents.configs().find(c => c.id === id);
      if (!profile) return { options: [] };
      const provider = profile.providerId ? d.agents.providers().find(p => p.id === profile.providerId) : undefined;
      return { defaultModel: profile.defaultModel, providerBacked: profile.source === 'provider', options: providerModelOptions(provider, profile), contextWindows: Object.fromEntries((provider?.models??[]).map(m=>[m.id,profile.kind==='codex'?effectiveContextWindow(m):knownContextWindow(m)])) };
    },
    userData: d.userData,
    capabilityRegistry: d.capabilityRegistry,
  });
  const homeSkillCatalog = (projectId: string | null, dirId: string | null, profileId: string | null, carryExtensions: boolean) => {
    const cwd = projectId && dirId ? registeredProjectCwd(d.sqlite, projectId, dirId) : undefined;
    const profile = profileId ? config(profileId) : undefined;
    const managed = tasks.managedSkillsForDirectory(cwd,profile?.kind);
    if (!profile?.available || profile.loggedOut) return { managed: [], native: [] };
    const adapter = skillAdapter(profile.kind);
    if (!adapter) return { managed: [], native: [] };
    const tool = d.agents.tools().find(t => t.id === profile.toolId);
    if (!tool?.installed || tool.kind !== profile.kind) return { managed, native: [] };

    // Use the selected executor's local paths. Opening the draft menu does not launch a CLI or resolve keys.
    const env = d.baseEnv();
    const paths = adapter.draftCatalog?.({ home: env.HOME ?? homedir(), env, userData: d.userData,
      profileId: profile.id, nativeLogin: profile.source === 'login', carryExtensions });
    if (!paths) return { managed, native: [] };
    const native = discoverCapabilities({
      runner: profile.kind, cwd: cwd ?? paths.home, home: paths.home, stateRoot: paths.stateRoot,
      claudeConfigExplicit: paths.claudeConfigExplicit,
      path: env.PATH ?? '', nativeVersion: tool.version ?? undefined,
    }).filter(skill => {
      if (skill.kind !== 'skill' || skill.validity === 'invalid' || skill.enabled === false || basename(skill.path) !== 'SKILL.md') return false;
      if (paths.scope === 'all') return true;
      const projectSkill = skill.source.startsWith('project');
      return paths.scope === 'project' ? projectSkill : !projectSkill;
    }).map(({ name }) => ({ name }));
    return { managed, native };
  };
  const ownedCommand = ownedWorkspaceCommand({processes:d.processes,env:d.baseEnv,blocked:(options,_proof,detail)=>{if(options.taskId)store.addHostItem(options.taskId,null,'system_notice',{code:'host_job_drain_unknown',detail});}});
  const git = new GitWorkspaces({ store, command:(cwd,command,args,timeout,options)=>options?ownedCommand(cwd,command,args,timeout,options):runWorkspaceCommand(cwd,command,args,timeout), home: d.baseEnv().HOME ?? homedir(), recoverySafe: async taskId => {
    const rows = store.sqlite.prepare('SELECT run_id,state,pid FROM capability_runs WHERE task_id=?').all(taskId) as { run_id: string; state: string; pid: number | null }[];
    for (const r of rows) {
      if (!['stopped', 'failed'].includes(r.state) || r.pid && !await runs.drainNativeGroup(r.run_id)) return false;
      if (store.sqlite.prepare("SELECT 1 FROM capability_run_processes WHERE run_id=? AND state NOT IN ('exited','canceled')").get(r.run_id) || store.sqlite.prepare("SELECT 1 FROM capability_run_activities WHERE run_id=? AND state='active'").get(r.run_id)) return false;
    }
    return true;
  } });
  const delegationProfile = (id: string) => { const c = config(id), provider = c.providerId ? d.agents.providers().find(p => p.id === c.providerId) : undefined; return { profileId: id, driverId: driverForKind(c.kind), name: c.name, models: c.models, available: c.available, trustedRead: c.kind === 'codex' && c.source === 'provider', revision: sha256(JSON.stringify({ config: c, providerRevision: provider?.identityRevision })) }; };
  const delegations = new DelegationService({ store, runs, tasks, git, profile: delegationProfile, profiles: () => d.agents.configs().filter(c => c.source !== 'legacy' && c.available).map(c => delegationProfile(c.id)),
    managedModelOffered: (profileId, model, effort) => currentSubscriptionBinding({ profileId, model, effort: effort ?? null }) !== null,
    roots: taskId => { if(git.hasHostTextArtifactClaim(taskId))return [];const own=scheduledWorkspaceForTask(store.sqlite,taskId,d.baseEnv().HOME??homedir());if(own)return [own.path];const w = git.workspace(taskId); if (w?.state === 'ready') return [w.path]; const roots = (store.sqlite.prepare('SELECT path FROM project_dirs').all() as { path: string }[]).map(r => r.path); const task = store.task(taskId); return task?.project_id ? roots : task ? [task.cwd] : []; },
    project: id => id ? (store.sqlite.prepare('SELECT id,name FROM projects WHERE id=?').get(id) as { id: string; name: string } | undefined) ?? { id, name: 'project' } : { id: 'unscoped', name: 'project' },
    drained: async runId => { if (!await runs.drainNativeGroup(runId)) return false; if (store.run(runId)?.state === 'orphaned') await business?.recoverAgentRun(runId); const processes = store.sqlite.prepare("SELECT 1 FROM capability_run_processes WHERE run_id=? AND state NOT IN ('exited','canceled')").get(runId); const activities = store.sqlite.prepare("SELECT 1 FROM capability_run_activities WHERE run_id=? AND state='active'").get(runId); return !processes && !activities; },
  });
  const requests = new HostBusinessRequests({store,run:taskId=>runs.runForTask(taskId),currentTurn:runId=>runs.active(runId)?.turnId,hasOwner:taskId=>!!runs.runForTask(taskId)||!!runs.closingForTask(taskId),notify:(taskId,id,text,wake,parentTurnId)=>tasks.enqueueHost(taskId,id,text,'notification',wake,parentTurnId),wakeLogin:taskId=>tasks.kick(taskId),acquire:(taskId,_operation,signal)=>delegations.acquireBusiness(taskId,signal)});tasks.attachBusiness(requests);
  const diffs=new TurnDiffs({store,storage:join(d.userData,'agent-diffs'),excluded:(taskId,cwd)=>scheduledWorkspaceForTask(store.sqlite,taskId,d.baseEnv().HOME??homedir())?[d.userData]:git.snapshotExclusions(taskId,cwd,d.userData),stable:(taskId,turnId)=>{const run=runs.runForTask(taskId);return !delegations.businessBusy(taskId)&&(!run||!runs.busy(run.runId)&&!runs.nativeBusy(run.runId))&&!store.sqlite.prepare("SELECT 1 FROM agent_turns WHERE task_id=? AND turn_id<>? AND status IN ('dispatching','started')").get(taskId,turnId);},changed:taskId=>store.tx(emit=>emit(taskId,'diff.changed',{}))});
  tasks.attachDiffs(diffs, taskId => delegations.businessBusy(taskId));
  let links:MessageLinks|undefined;
  void git.recoverIntents().catch(() => { /* explicit needs_review records retain ownership */ });
  store.subscribe((e:StoredEvent)=>{
    const origin=e.type==='request.opened'?(e.payload as {origin?:{turnId?:string}})?.origin:undefined;
    d.emitEvent({...boundedEvent(e),...(origin&&store.scheduledOrigin(origin.turnId)?{scheduled:true}:{})});
  });
  const liveOutput = new AgentLiveOutput(d.emitLive);
  const live: LiveListener = ({ taskId, runId, event }) => {
    if (event.type === 'message.delta') liveOutput.append({ taskId, runId, itemKey: event.nativeItemId, text: event.text });
    if (event.type === 'command.output') d.emitLive({ taskId, runId, itemKey: event.nativeItemId, text: event.preview.text,
      commandRevision: event.preview.revision, previewIncomplete: event.preview.truncated });
    if (event.type === 'turn.completed' || event.type === 'exit') liveOutput.end(runId);
  };
  const unsubscribeLive = runs.onLive(live);
  const isCodexSubscription = (profile: ReturnType<typeof config>) => profile.kind === 'codex' && profile.source === 'login'
    && d.agents.tools().some(tool => tool.id === profile.toolId && tool.login === 'subscription');
  /** 首页与任务页的智能体列表：只列可用于新任务的配置，带执行器与可选档位。 */
  const profiles = () => d.agents.configs().filter(c => c.source !== 'legacy' && codeAgentKindSchema.safeParse(c.kind).success).map(c => {
    const driverId = driverForKind(c.kind);
    const provider = c.providerId ? d.agents.providers().find(p => p.id === c.providerId) : undefined;
    const tool = d.agents.tools().find(t => t.id === c.toolId);
    return { profileId: c.id, name: c.name, kind: c.kind, driverId, source: c.source, models: c.models, defaultModel: c.defaultModel, available: c.available, isDefault: c.isDefault, codexSubscription: isCodexSubscription(c), goalSupported: c.available && canConfigureGoal(c.kind, tool?.version), tiers: tiersFor(driverId), extensionSupport: driverId === 'codex-app-server' ? 'partial' as const : 'full' as const,
      claudeSubscription: isClaudeSubscription(c, tool?.login),
      provider: provider ? { name: provider.name, catalog: provider.preset } : undefined, modelOptions: providerModelOptions(provider, c),
    };
  });
  const readSubscriptionCatalog = async (profile: RunConfigView, tool: CodeAgentTool, cwd: string, mode?: CatalogReadMode) => {
    const baseEnv = d.baseEnv();
    const scoped=scopedSubscription(profile,baseEnv);
    const launch = resolveProfileLaunch({ config: profile, tool, cwd, userData: d.userData, runId: randomUUID(),
      baseEnv:scoped?.env??baseEnv,scopedCodexFileLogin:!!scoped });
    const { key, localLoginBound } = subscriptionCatalogScope(profile.id, launch, tool, cwd);
    return modelCatalogs.read(key, async observer => {
      const info = await probeDriver('codex-app-server', { env:scoped?launch.env:baseEnv, executable: launch.command, detect:scoped?detectExactCodexCli:detect });
      if (!info.realpath || info.state === 'unsupported') throw new DriverError('UNSUPPORTED', info.reason ?? '执行器不可用');
      const env = withShellProxy(info.shellPath ? { ...launch.env, PATH: info.shellPath } : launch.env, info.shellProxy);
      scoped?.assertCurrent();
      const result=await previewCodexModels(info.realpath, cwd, env, launch.extraArgs, {
        ...observer, account: id => observer.account?.(id && catalogAccountId(id, info.realpath!, info.version)),
      }, recoveryAbort.signal);
      scoped?.assertCurrent();
      return result;
    }, mode, localLoginBound);
  };
  d.agents.onSubscriptionDetected = (profile, tool) => {
    if (!recoveryAbort.signal.aborted) void readSubscriptionCatalog(profile, tool, d.baseEnv().HOME ?? homedir()).catch(() => {});
  };
  const modelCatalog = async (scope: AgentModelScope, profileId: string, mode?: CatalogReadMode): Promise<AgentModelCatalog> => {
    const initialProfile = config(profileId);
    const checkingClaude = initialProfile.kind === 'claude' && initialProfile.source === 'login' && !!d.agentTools;
    const checked = checkingClaude ? await d.agentTools?.claudeCatalogCheck(initialProfile.toolId) : undefined;
    const profile = checkingClaude ? config(profileId) : initialProfile;
    if (checkingClaude && checked?.tool.id !== profile.toolId) return { status: 'unavailable', models: [] };
    const antigravity = profile.kind === 'antigravity' && profile.source === 'provider';
    const nativeLogin = profile.source === 'login' && (profile.kind === 'codex' || profile.kind === 'claude');
    if (!antigravity && !nativeLogin) return { status: 'ready', models: [] };
    if (profile.loggedOut || !profile.available) return { status: 'unavailable', models: [] };
    const task = scope.kind === 'task' ? store.task(scope.taskId) : undefined;
    if (scope.kind === 'task' && (!task || task.archived_at)) throw new DriverError('REJECTED', '任务目录不可用');
    // A standalone plan needs the account catalog before any task exists.
    // The preview uses the host's own root, not a renderer-supplied path.
    let cwd: string;
    if (scope.kind === 'project') cwd=registeredProjectCwd(d.sqlite,scope.projectId,scope.dirId);
    else if (scope.kind === 'standalone') cwd=canonicalPath(d.userData);
    else if (task) cwd=canonicalPath(task.cwd);
    else throw new DriverError('REJECTED','模型目录作用域不可用');
    const tool = checked?.tool ?? d.agents.tools().find(item => item.id === profile.toolId);
    if (!tool) throw new DriverError('REJECTED', '执行器不可用');
    if (profile.kind === 'claude') {
      if (!tool.installed || !isClaudeSubscription(profile, tool.login)) return { status: 'unavailable', models: [] };
      const account = checked?.catalogAccount;
      const baseEnv = d.baseEnv();
      const launch = resolveProfileLaunch({ config: profile, tool, cwd, userData: d.userData, runId: randomUUID(), baseEnv });
      const { key, previousKey } = claudeCatalogScope(profile.id, launch, tool, cwd);
      return modelCatalogs.read(key, async observer => {
        const native = await probeDriver('claude-sdk', { env: baseEnv, executable: launch.command, detect });
        if (!native.realpath || native.state === 'unsupported') throw new DriverError('UNSUPPORTED', native.reason ?? 'Claude Code 不可用');
        const signal = AbortSignal.any([recoveryAbort.signal, AbortSignal.timeout(5000)]);
        const env = withShellProxy(native.shellPath ? { ...launch.env, PATH: native.shellPath } : launch.env, native.shellProxy);
        let activeSignature: string | undefined;
        const models = await previewClaudeModels({ executable: { path: native.realpath, version: native.version ?? 'unknown' },
          cwd, env, settingSources: launch.settingSources, onAccount: account
            ? active => { activeSignature = claudeAccountSignature(active); } : undefined }, signal);
        const current = await d.agentTools?.claudeCatalogCheck(tool.id);
        if ((activeSignature && activeSignature !== account?.signature)
          || (checked && (!current?.tool.installed || current.tool.login !== tool.login
            || (current.tool.customPath || current.tool.executable) !== launch.command
            || current.tool.version !== tool.version || current.catalogAccount?.key !== account?.key))
          || key !== claudeCatalogScope(profile.id, launch, tool, cwd).key) {
          throw new DriverError('STATE', 'Claude Code 登录或配置已变化，请重新读取模型目录');
        }
        if (account && activeSignature) observer.account?.(account.key);
        return { confirmed: true, models };
      }, mode, account?.key, previousKey);
    }
    if (antigravity) {
      const provider = d.agents.providers().find(item => item.id === profile.providerId);
      if (!provider?.hasKey || !provider.endpoints.gemini) return { status: 'unavailable', models: [] };
      const stamp = sha256(JSON.stringify([profile.id, provider.id, provider.identityRevision, profile.models,
        tool.customPath ?? tool.executable, nativeExecutableIdentity(tool.executable)]));
      return modelCatalogs.read(`antigravity:${stamp}`, async observer => {
        const baseEnv = d.baseEnv();
        const connection = d.providers.runtimeConnection(provider.id, 'antigravity');
        const launch = resolveProfileLaunch({ config: profile, tool, provider, key: connection.target.key, cwd, userData: d.userData,
          runId: randomUUID(), baseEnv });
        const native = await probeDriver('antigravity-acp', { env: baseEnv, executable: launch.command, detect });
        if (!native.realpath || native.state === 'unsupported') throw new DriverError('UNSUPPORTED', native.reason ?? 'Antigravity 不可用');
        const home = await mkdtemp(join(tmpdir(), 'willyou-agy-catalog-'));
        const signal = AbortSignal.any([recoveryAbort.signal, AbortSignal.timeout(12_000)]);
        try {
          connection.assertCurrent();
          const env = withShellProxy({ ...launch.env, HOME: home, USERPROFILE: home, TMPDIR: home,
            XDG_CONFIG_HOME: home, XDG_DATA_HOME: home, XDG_CACHE_HOME: home,
            ...(native.shellPath ? { PATH: native.shellPath } : {}) }, native.shellProxy);
          const models = await previewAntigravityModels({
            executable: { path: native.realpath, version: native.version ?? 'unknown' }, env, cwd: home,
            extraArgs: antigravityArgs(join(home, '.gemini')), tier: 'ask', startupSignal: signal,
          }, profile.models.slice(0, 200));
          connection.assertCurrent();
          observer.account?.(stamp);
          return { confirmed: true, models };
        } finally { await rm(home, { recursive: true, force: true }); }
      }, mode, true);
    }
    return readSubscriptionCatalog(profile, tool, cwd, mode);
  };
  const terminals = d.ptys ? new AgentManualTerminals({ ptys: d.ptys, baseEnv: d.baseEnv, taskProject: taskId => store.task(taskId)?.project_id ?? null, taskCwd: id => { tasks.assertWritable(id); const t = store.task(id); if (!t || t.archived_at) throw new DriverError('REJECTED', '任务不存在或已归档'); return t.cwd; } }) : undefined;
  const projectResources = new AgentProjectResources({ store, tasks, diffs, terminals, userData: d.userData,onTaskRemoved:d.onTaskRemoved });
  tasks.attachAttachmentCleanup((taskId,data)=>projectResources.discardAttachments(taskId,data));
  const scheduleProfile=(id:string)=>{
    const c=config(id),tool=d.agents.tools().find(t=>t.id===c.toolId);if(!tool||!c.available)throw new DriverError('REJECTED','智能体不可用');
    const provider=c.providerId?d.agents.providers().find(p=>p.id===c.providerId):undefined;
    const connection=provider?d.providers.runtimeConnection(provider.id,codeAgentKindSchema.parse(c.kind)):undefined;
    const base=d.baseEnv(),scoped=scopedSubscription(c,base);
    const launch=resolveProfileLaunch({config:c,tool,provider,key:connection?.target.key,cwd:d.userData,userData:d.userData,
      runId:randomUUID(),baseEnv:scoped?.env??base,scopedCodexFileLogin:!!scoped});
    return{available:true,compatibility:sha256(JSON.stringify({driver:launch.driverId,profile:launch.compatibility})),kind:c.kind,providerBacked:c.source==='provider',models:c.models,modelOptions:providerModelOptions(provider,c),defaultModel:launch.model??c.defaultModel??undefined};
  };
  return { store, runs, tasks, profiles, scheduleProfile, attachNativeGitAuthorLaunch, resolveQualificationLaunch:(input:QualificationLaunchInput)=>resolveNativeLaunch({...input,carryExtensions:false,qualification:true}), currentSubscriptionBinding, subscriptionRefreshDue, terminals, homeSkillCatalog, isCodexSubscription: (profileId: string) => isCodexSubscription(config(profileId)), modelCatalog, applicationRuns: applicationRunsForAgent(store,runs,tasks,d.processes,d.host.instanceId), git, delegations, requests, diffs, projectResources, projectCwd: (projectId: string, dirId: string) => { projectResources.assertProjectWritable(projectId); return registeredProjectCwd(d.sqlite, projectId, dirId); },applicationReference:(sender:import('../applications/execution-context').ApplicationUiSender,taskId:string,source:import('@shared/application-terminal').ApplicationTerminalSource)=>{if(!business)throw new Error('业务服务不可用');return business.agentReference(sender,taskId,source);},plugins:(taskId:string)=>{if(!store.task(taskId))throw new Error('任务不存在');return business?.taskPlugins(taskId)??[];}, openHomeTerminal:(projectId:string,dirId:string,size?:{cols:number;rows:number})=>{if(!terminals)throw new Error('终端不可用');const cwd=registeredProjectCwd(d.sqlite,projectId,dirId),terminalKey='home-shell-'+sha256(projectId+dirId+cwd).slice(0,32);return{...terminals.openAt(terminalKey,cwd,size,projectId),terminalKey};}, get links(){return links;}, attachBrowser:(browser:import('../browser/service').BrowserService)=>attachAgentBrowserRequests({store,requests,browser,context:runId=>{if(!business)throw new Error('应用运行通道不可用');return business.agentContext(runId);},enabled:taskId=>{if(!business)throw new Error('应用通道不可用');business.assertAgentApplication(taskId,'browser');}}), attachFiles:(sources:SourceResolver)=>{links=new MessageLinks(store,sources,d.baseEnv().HOME??homedir());}, attachBusiness: (value: ManagedTaskCapabilities) => { business = value;tasks.attachHumanRecorder((runId,sender,text,sequence)=>value.recordAgentHumanInput(runId,sender,text,sequence)); value.attachAgentTools(delegations);value.attachAgentRequests(store,requests,(taskId,id,text)=>tasks.enqueueHost(taskId,id,text,'notification',true)); }, closeAll: async () => { recoveryAbort.abort(); await tasks.closePrewarms(); await runs.waitForPreviousRecoveries(); unsubscribeLive(); liveOutput.close(); await requests.close(); await delegations.close(); terminals?.closeAll(); await runs.closeAll(); await projectResources.close(); await diffs.close(); } };
}
export type AgentWorkspace = ReturnType<typeof createAgentWorkspace>;
