import {createHash} from 'node:crypto';
import {lstatSync,realpathSync,readFileSync} from 'node:fs';
import {join,dirname,basename} from 'node:path';
import {z} from 'zod';
import type {AgentService} from '../ai/agent-service';
import type {AgentStore} from '../agent/agent-store';
import type {AgentRunService} from '../agent/agent-run-service';
import type {ResourceStore} from '../applications/resource-store';
import {readApplicationRunPlan} from '../applications/run-plan';
import {RuntimeRegistry} from '../applications/runtime-registry';
import {canonicalJson,digest} from '../applications/manifest';
import {storedCapabilitySessionSnapshotSchema} from '@shared/application-session-v3';
import {botNativeProfileTargetSchema,botNativeProfileProbeSchema,type BotNativeProfileTarget} from '@shared/bot-native-profile';
import {managedContextCapabilitySchema,type ManagedContextSpec,type ManagedContextCapability,type ManagedContextIdentity} from '../agent/managed-context';
import type {ManagedLaunchObservation,ManagedEffectiveLaunchObservation} from '../agent/managed-launch';
import type {DriverOpenOptions,DriverExecutable} from '../agent/driver';
import {observeBotProfile,type CurrentSubscriptionBinding} from './native-qualification';
import {botCanonicalDigest} from './content-store';
import {groupHostToolNames,type BotGroupNativeAuthority,type GroupTarget} from './group-conversation';
import {originalM14TurnTerminal} from './m14-budget-authority';
import {probeClaudeHostOnly,NativeProbeUnknownError,nativeProbeEvidenceSchema,safeNativeProbeFailureDetail,type NativeProbeResolver,type NativeProbeEvidence} from './native-profile-probe';

const hash=z.string().regex(/^[a-f0-9]{64}$/);
const rowSchema=z.object({request_id:z.string().uuid(),profile_id:z.string(),model:z.string(),effort:z.string(),profile_digest:hash,host_contract:hash,
  state:z.enum(['running','verified','failed','unknown']),stage:z.string(),evidence_json:z.string().nullable(),evidence_digest:hash.nullable(),created_at:z.number(),updated_at:z.number(),invalidated_at:z.number().nullable(),invalidation_reason:z.string().nullable()});
type Row=z.infer<typeof rowSchema>;
export type NativeHostOnlyScope={model:BotNativeProfileTarget;root:string;device:string;inode:string};
const physicalScope=(target:NativeHostOnlyScope)=>{
  try{const root=realpathSync(target.root),st=lstatSync(root,{bigint:true});return root===target.root&&st.isDirectory()&&!st.isSymbolicLink()&&String(st.dev)===target.device&&String(st.ino)===target.inode&&!(Number(st.mode)&0o077);}catch{return false;}
};
const stageText=(s:string)=>s.slice(0,240);
const profileKey=(m:BotNativeProfileTarget)=>m.effort??'';
const unsupportedReason='仅已核 API Claude 宿主专用、无项目原生工具的资格可在此建立；其他实际执行器、方法和项目 ACL 不因此通过';
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
export type NativeProfileProbeStatus={state:'unavailable'|'unverified'|'running'|'verified'|'failed'|'unknown';detail:string;requestId:string|null;updatedAt:number|null;proofDigest:string|null};

/** A profile qualification is obtained only by the host-run live probe. The
 * renderer supplies the already configured target and an idempotency key;
 * there is no API for providing a receipt, flags, an environment or a proof.
 * This narrow qualification is NOT a Work ACL or a native Skill grant. */
export class NativeProfileQualificationService{
  private active=new Map<string,{controller:AbortController;done:Promise<void>}>();
  private closed=false;
  private get db(){return this.d.store.sqlite;}
  constructor(private readonly d:{store:AgentStore;runs:AgentRunService;agents:Pick<AgentService,'configs'|'providers'|'tools'>;resolve:NativeProbeResolver;probeRoot:string;groupRoot:string;resources?:ResourceStore;hostContract:string;now?:()=>number;subscriptionBinding?:CurrentSubscriptionBinding}){
    hash.parse(d.hostContract);
    this.db.prepare("UPDATE bot_native_profile_probes SET state='unknown',stage='原主进程中断，原生结果待核；不会自动重发',updated_at=? WHERE state='running'").run(this.now());
  }
  private now(){return this.d.now?.()??Date.now();}
  private configured(target:BotNativeProfileTarget){
    const observed=observeBotProfile(this.d.agents,target,this.d.subscriptionBinding);if(!observed.ready)return observed;
    const p=this.d.agents.configs().find(p=>p.id===target.profileId);
    return p?.source==='provider'&&p.kind==='claude'&&this.d.resources?observed:{ready:false as const,reason:unsupportedReason,digest:observed.digest};
  }
  private find(requestId:string){return rowSchema.optional().parse(this.db.prepare('SELECT * FROM bot_native_profile_probes WHERE request_id=?').get(requestId));}
  private unresolved(profileId:string){return rowSchema.optional().parse(this.db.prepare("SELECT * FROM bot_native_profile_probes WHERE profile_id=? AND state='unknown' ORDER BY created_at DESC,rowid DESC LIMIT 1").get(profileId));}
  private latest(target:BotNativeProfileTarget,profileDigest:string){return rowSchema.optional().parse(this.db.prepare('SELECT * FROM bot_native_profile_probes WHERE profile_id=? AND model=? AND effort=? AND profile_digest=? AND host_contract=? ORDER BY created_at DESC,rowid DESC LIMIT 1').get(target.profileId,target.model,profileKey(target),profileDigest,this.d.hostContract));}
  private readProof(row:Row,target:BotNativeProfileTarget):NativeProbeEvidence|null{
    if(row.state!=='verified'||!row.evidence_json||!row.evidence_digest)return null;
    try{const e=nativeProbeEvidenceSchema.parse(JSON.parse(row.evidence_json));
      if(botCanonicalDigest(e)!==row.evidence_digest||e.profileId!==target.profileId||e.model!==target.model||e.effort!==target.effort||row.host_contract!==this.d.hostContract)return null;
      if(e.automatic.nativeSessionId!==e.nativeSessionId||e.manual.nativeSessionId!==e.nativeSessionId||!e.turns.some(t=>t.generation===1&&t.nativeTurnId===e.automatic.nativeTurnId)||!e.turns.some(t=>t.generation===1&&t.nativeTurnId===e.manual.nativeTurnId)||
        !e.turns.every(t=>t.guard.lastGenerationRequest.model===target.model&&t.guard.lastGenerationRequest.effort===target.effort)||!e.submissions.some(s=>s.nativeTurnId===e.automatic.nativeTurnId&&s.generation===1)||
        !e.submissions.every(s=>s.nativeSessionId===e.nativeSessionId&&e.turns.some(t=>t.nativeTurnId===s.nativeTurnId&&t.generation===s.generation))||!e.submissions.some(s=>s.generation===2))return null;
      return e;
    }catch{return null;}
  }
  private verified(target:BotNativeProfileTarget){
    if(this.closed||this.active.has(target.profileId)||this.unresolved(target.profileId))return null;
    const p=this.configured(target);if(!p.ready)return null;
    const row=this.latest(target,p.digest);if(!row||row.invalidated_at!==null)return null;const evidence=this.readProof(row,target);
    return evidence?{row,evidence}:null;
  }
  private view(row:Row,target:BotNativeProfileTarget):NativeProfileProbeStatus{
    if(row.invalidated_at!==null)return {state:'unverified',detail:row.invalidation_reason??'原运行配置已变化，需重新验证',requestId:row.request_id,updatedAt:row.updated_at,proofDigest:null};
    if(row.state==='verified'&&!this.readProof(row,target))return {state:'unknown',detail:'原资格回执字节或身份不可核；不发行受管请求',requestId:row.request_id,updatedAt:row.updated_at,proofDigest:null};
    return {state:row.state,detail:row.state==='verified'?'真实原生角色/自然及手动压缩/当前读取/冻结恢复已核；仅允许已核宿主专用作用域，项目执行权限另核':row.stage,requestId:row.request_id,updatedAt:row.updated_at,proofDigest:row.state==='verified'?row.evidence_digest:null};
  }
  status(raw:unknown):NativeProfileProbeStatus{
    const target=botNativeProfileTargetSchema.parse(raw),unknown=this.unresolved(target.profileId);
    if(unknown)return unknown.model===target.model&&unknown.effort===profileKey(target)?this.view(unknown,target):
      {state:'unknown',detail:'同一原 Profile 仍有原生资格请求结果未知；修改目标或账号不会授权重复发行',requestId:null,updatedAt:unknown.updated_at,proofDigest:null};
    const p=this.configured(target);
    if(!p.ready)return {state:'unavailable',detail:p.reason,requestId:null,updatedAt:null,proofDigest:null};
    const row=this.latest(target,p.digest);
    return row?this.view(row,target):{state:'unverified',detail:'当前 Profile、模型、档位和应用版本尚未完成真实宿主专用资格验证',requestId:null,updatedAt:null,proofDigest:null};
  }
  receipt(raw:unknown):NativeProfileProbeStatus|null{
    const {target,requestId}=botNativeProfileProbeSchema.parse(raw),row=this.find(requestId);
    if(!row)return null;if(row.profile_id!==target.profileId||row.model!==target.model||row.effort!==profileKey(target))throw Error('原资格请求键不属于当前目标');return this.view(row,target);
  }
  start(raw:unknown):NativeProfileProbeStatus{
    const {target,requestId}=botNativeProfileProbeSchema.parse(raw);
    const old=this.receipt({target,requestId});if(old)return old;
    if(this.unresolved(target.profileId))throw Error('同一原 Profile 资格验证结果未知，不能换配置、档位或请求键重发');
    const p=this.configured(target);if(this.closed||!p.ready)throw Error(p.ready?'原生资格服务已关闭':p.reason);
    const row=this.db.transaction(()=>{
      const latest=this.latest(target,p.digest);
      if(latest?.state==='unknown')throw Error('原资格验证结果未知，保留原请求，不自动重发');
      if(latest&&latest.invalidated_at===null&&this.readProof(latest,target)&&latest.state==='verified')return latest;
      if(this.active.has(target.profileId)||this.db.prepare("SELECT 1 FROM bot_native_profile_probes WHERE profile_id=? AND state='running'").get(target.profileId))throw Error('同一 Profile 已有原生资格验证，请等待原请求');
      // Do not change proof while this profile's managed tasks have live owners.
      if(this.db.prepare(`SELECT 1 FROM capability_runs r JOIN agent_tasks a ON a.task_id=r.task_id
        WHERE r.ended_at IS NULL AND json_extract(a.selection_json,'$.profileId')=? AND (EXISTS(SELECT 1 FROM bot_group_conversations g WHERE g.task_id=r.task_id) OR EXISTS(SELECT 1 FROM bot_work_actor_bindings b WHERE b.task_id=r.task_id))`).get(target.profileId))throw Error('原 Profile 尚有活动受管会话，请先结束原运行');
      const now=this.now();this.db.prepare("INSERT INTO bot_native_profile_probes(request_id,profile_id,model,effort,profile_digest,host_contract,state,stage,created_at,updated_at) VALUES(?,?,?,?,?,?,'running','准备私有合成资料',?,?)").run(requestId,target.profileId,target.model,profileKey(target),p.digest,this.d.hostContract,now,now);
      return this.find(requestId)!;
    }).immediate();
    if(row.request_id!==requestId)return this.view(row,target);
    const controller=new AbortController();const updateStage=(stage:string)=>this.db.prepare("UPDATE bot_native_profile_probes SET stage=?,updated_at=? WHERE request_id=? AND state='running'").run(stageText(stage),this.now(),requestId);
    const done=(async()=>{
      try{
        const e=await probeClaudeHostOnly({model:target,root:this.d.probeRoot,resolve:this.d.resolve,signal:controller.signal,onStage:updateStage});
        const current=this.configured(target);if(!current.ready||current.digest!==p.digest||controller.signal.aborted)throw Error('原验证期间配置已变化');
        this.db.prepare("UPDATE bot_native_profile_probes SET state='verified',stage='真实原生回执已核',evidence_json=?,evidence_digest=?,updated_at=? WHERE request_id=? AND state='running'").run(JSON.stringify(e),botCanonicalDigest(e),this.now(),requestId);
      }catch(error){
        const unknown=controller.signal.aborted||error instanceof NativeProbeUnknownError;
        // Only host-observed numeric transport outcome and fixed safe
        // classification may accompany failure; no raw supplier diagnostics.
        // Unknown operation keeps
        // its original key; a known probe failure can be explicitly redone.
        const detail=unknown?'':safeNativeProbeFailureDetail(error);
        const original=this.find(requestId);if(original?.state==='running')this.db.prepare("UPDATE bot_native_profile_probes SET state=?,stage=?,updated_at=? WHERE request_id=? AND state='running'").run(unknown?'unknown':'failed',stageText((unknown?'验证已中断，原请求待核：':'真实验证未通过：')+original.stage+(detail?' · '+detail:'')),this.now(),requestId);
      }finally{this.active.delete(target.profileId);}
    })();this.active.set(target.profileId,{controller,done});
    return this.view(row,target);
  }
  async close(){this.closed=true;for(const run of this.active.values())run.controller.abort();await Promise.allSettled([...this.active.values()].map(r=>r.done));}
  private root(target:GroupTarget){
    try{const root=realpathSync(target.root),st=lstatSync(root,{bigint:true});return root===target.root&&dirname(root)===realpathSync(this.d.groupRoot)&&st.isDirectory()&&!st.isSymbolicLink()&&String(st.dev)===target.device&&String(st.ino)===target.inode&&!(Number(st.mode)&0o077)&&z.string().uuid().safeParse(basename(root)).success;}catch{return false;}
  }
  // Main-only receipt for the exact configured runtime. Scope-specific
  // authority is separate and must be established by the calling subsystem.
  profileProof(model:BotNativeProfileTarget){
    const proof=this.verified(model);
    return proof?{id:proof.row.request_id,digest:proof.row.evidence_digest!,driverId:proof.evidence.driverId,tier:'ask' as const,profileDigest:proof.row.profile_digest,runtimeFingerprint:proof.evidence.profileRuntimeFingerprint,executableDigest:proof.evidence.executableDigest,version:proof.evidence.version}:null;
  }
  capabilityForHostOnly(target:NativeHostOnlyScope,spec:ManagedContextSpec,observation:ManagedLaunchObservation):ManagedContextCapability|null{
    const proof=this.verified(target.model);if(!proof||!physicalScope(target))return null;
    const e=proof.evidence;
    if(observation.driverId!=='claude-sdk'||observation.profileId!==target.model.profileId||observation.model!==target.model.model||observation.effort!==target.model.effort||observation.tier!=='ask'||observation.cwd.path!==target.root||observation.cwd.device!==target.device||observation.cwd.inode!==target.inode)return null;
    if(observation.profileRuntimeFingerprint!==e.profileRuntimeFingerprint||observation.executableDigest!==e.executableDigest||observation.version!==e.version){
      this.db.prepare("UPDATE bot_native_profile_probes SET invalidated_at=?,invalidation_reason='实际运行内核、环境或 Profile 物理身份已变化，重新验证后才允许发行',updated_at=? WHERE request_id=? AND invalidated_at IS NULL").run(this.now(),this.now(),proof.row.request_id);return null;
    }
    // Actual target role text is rechecked on every native provider request.
    // The transport qualification is limited to this exact profile runtime;
    // the original per-task cwd/identity/effect restrictions are separate.
    return managedContextCapabilitySchema.parse({proofId:proof.row.request_id,proofDigest:proof.row.evidence_digest,driverId:e.driverId,executableDigest:e.executableDigest,version:e.version,configurationDigest:observation.configurationDigest,
      channel:'system-preset-append',continuity:'native-persistent',staticProof:botCanonicalDigest({actual:e.payloadDigest,guards:e.turns.map(t=>t.guard),targetRole:spec.payloadDigest}),manualCompressionProof:botCanonicalDigest(e.manual),automaticCompressionProof:botCanonicalDigest(e.automatic),
      currentReadProof:botCanonicalDigest(e.readReceipts),effectBoundaryProof:botCanonicalDigest({actual:e.submissions,postEventReads:e.postEventReads,effectBeforeCurrentDenied:e.effectBeforeCurrentDenied}),frozenRestoreProof:botCanonicalDigest({session:e.nativeSessionId,restored:e.submissions.filter(s=>s.generation===2),originalExits:e.originalExits}),notification:{kind:'verified',evidence:botCanonicalDigest([e.automatic,e.manual])}});
  }
  private makeCapability(target:GroupTarget,spec:ManagedContextSpec,observation:ManagedLaunchObservation){
    return this.root(target)?this.capabilityForHostOnly(target,spec,observation):null;
  }
  currentHostOnlyRun(target:NativeHostOnlyScope,spec:ManagedContextSpec,taskId:string,runId:string){
    try{
      const run=this.d.runs.active(runId);
      if(!run||run.taskId!==taskId||run.closing||!run.readOnly||!run.managedLaunch||!run.managedEffectiveLaunch||!run.managedContext||run.managedContext.spec.payloadDigest!==spec.payloadDigest)return null;
      run.assertCurrent?.();const cap=this.capabilityForHostOnly(target,spec,run.managedLaunch);
      return cap&&botCanonicalDigest(cap)===botCanonicalDigest(run.managedContext.capability)?cap:null;
    }catch{return null;}
  }
  private current(target:GroupTarget,spec:ManagedContextSpec,i:ManagedContextIdentity){
    try{
      const run=this.d.runs.active(i.runId);if(!run||run.taskId!==i.taskId||run.bindingId!==i.bindingId||run.generation!==i.generation||run.turnId!==i.turnId||run.closing||!run.readOnly||!run.managedLaunch||!run.managedEffectiveLaunch||!run.managedContext||run.managedContext.spec.payloadDigest!==spec.payloadDigest)return null;
      return this.root(target)?this.currentHostOnlyRun(target,spec,i.taskId,i.runId):null;
    }catch{return null;}
  }
  verifyHostOnlyProjection(target:NativeHostOnlyScope,projectId:string,ownsTask:(taskId:string)=>boolean,tools:readonly string[],spec:ManagedContextSpec,cap:ManagedContextCapability,o:ManagedEffectiveLaunchObservation,options:Readonly<DriverOpenOptions>){
    try{
      const fresh=this.capabilityForHostOnly(target,spec,o.target),resource=this.d.resources;if(!fresh||botCanonicalDigest(fresh)!==botCanonicalDigest(cap)||!resource||!o.environmentUnchanged||options.cwd!==target.root||options.tier!=='ask'||options.readOnly!==true||options.textOnly||options.model!==target.model.model||(options.managedEffort??null)!==target.model.effort||options.managedContext?.payloadDigest!==spec.payloadDigest||
        options.settingSources?.length!==0||options.extraArgs?.length||options.nativeProjectSkillRoots?.length||options.hostBusinessInstructions||options.hostBusinessCli||options.projectContextMcp||options.browserMcp||options.claudeMcp||options.codexCliPermissions||options.plugins?.length||options.skillRoots?.length||Object.keys(options.claudeSettings??{}).length||
        botCanonicalDigest(options.managedMcpTools)!==botCanonicalDigest(tools))return false;
      const actual=z.object({task_id:z.string(),binding_id:z.string(),generation:z.number(),snapshot_json:z.string(),content_hash:z.string()}).parse(this.db.prepare(`SELECT r.task_id,r.binding_id,r.generation,s.snapshot_json,s.content_hash FROM capability_runs r JOIN agent_capability_sessions s ON s.capability_session_id=r.capability_session_id WHERE r.run_id=? AND r.project_id=? AND r.pid IS NULL AND r.ended_at IS NULL`).get(o.runId,projectId));
      if(actual.binding_id!==o.bindingId||actual.generation!==o.generation||!ownsTask(actual.task_id))return false;
      const wrapper=z.object({kind:z.literal('business'),runId:z.string(),snapshot:storedCapabilitySessionSnapshotSchema}).parse(JSON.parse(actual.snapshot_json));
      if(sha(actual.snapshot_json)!==actual.content_hash||wrapper.runId!==o.runId)return false;
      const snapshot=wrapper.snapshot,plan=readApplicationRunPlan(resource,o.runId,JSON.parse((this.db.prepare('SELECT plan_json FROM capability_resource_operations WHERE operation_id=?').get('application-run-plan:'+o.runId) as {plan_json:string}).plan_json).planHash);
      if(plan.snapshotHash!==digest(canonicalJson(snapshot))||plan.applicationScope!=='host-only'||plan.projectId!==projectId||plan.taskId!==actual.task_id||plan.allowed.length||plan.applications.length||plan.skills.length||!plan.grades.mcp||plan.grades.cli||snapshot.packages.length||snapshot.mcp.length!==1||snapshot.native.cwd!==target.root||snapshot.native.stateRoot!==o.target.stateRoot.path)return false;
      const bridge=snapshot.mcp[0],servers=options.mcpServers??{},mcp=servers[bridge.serverName];if(bridge.kind!=='applications'||Object.keys(servers).length!==1||!mcp||mcp.command!==process.execPath||mcp.args.length!==3||mcp.args[1]!=='--bootstrap'||mcp.args[0]!==join(resource.root,'runtime',bridge.runtimeHash,'mcp-bridge.cjs')||botCanonicalDigest(options.requiredMcpServers)!==botCanonicalDigest([bridge.serverName])||mcp.env?.ELECTRON_RUN_AS_NODE!=='1')return false;
      new RuntimeRegistry(resource).verify(bridge.runtimeHash);const ticket=mcp.args[2],stat=lstatSync(ticket);if(!stat.isFile()||stat.isSymbolicLink()||(stat.mode&0o077))return false;
      const boot=z.object({runId:z.string(),bridgeId:z.string()}).parse(JSON.parse(readFileSync(ticket,'utf8')));
      return boot.runId===o.runId&&!!this.db.prepare("SELECT 1 FROM capability_run_processes WHERE process_id=? AND run_id=? AND kind='bridge' AND state IN ('reserved','armed') AND ended_at IS NULL").get(boot.bridgeId,o.runId);
    }catch{return false;}
  }
  private verifyEffective(target:GroupTarget,spec:ManagedContextSpec,cap:ManagedContextCapability,o:ManagedEffectiveLaunchObservation,options:Readonly<DriverOpenOptions>){
    if(!this.root(target))return false;
    return this.verifyHostOnlyProjection(target,target.projectId,taskId=>!!this.db.prepare('SELECT 1 FROM bot_group_conversations WHERE task_id=? AND project_id=? AND group_id=? AND team_id=? AND member_id=? AND member_revision_id=? AND root_path=? AND root_dev=? AND root_ino=?').get(taskId,target.projectId,target.groupId,target.teamId,target.memberId,target.revisionId,target.root,target.device,target.inode),groupHostToolNames,spec,cap,o,options);
  }
  readonly group:BotGroupNativeAuthority={
    available:()=>!this.closed&&!!this.d.resources,
    inspect:(target,_spec)=>{const proof=this.verified(target.model);return proof&&this.root(target)?{ready:true,qualification:{driverId:'claude-sdk',tier:'ask',proof:{id:proof.row.request_id,digest:proof.row.evidence_digest!}}}:{ready:false,reason:this.status(target.model).detail};},
    capabilityForLaunch:(target,spec,executable:DriverExecutable,observation)=>executable.path===observation.executablePath&&executable.version===observation.version?this.makeCapability(target,spec,observation):null,
    verifyEffectiveLaunch:(...a)=>this.verifyEffective(...a),
    verifyIssue:(target,spec,runId)=>{try{const run=this.d.runs.active(runId);if(!run||run.closing||!run.readOnly||!run.managedLaunch||!run.managedEffectiveLaunch||run.managedContext?.spec.payloadDigest!==spec.payloadDigest)return false;run.assertCurrent?.();const proof=this.makeCapability(target,spec,run.managedLaunch);return !!proof&&botCanonicalDigest(proof)===botCanonicalDigest(run.managedContext.capability);}catch{return false;}},
    currentCapability:(target,spec,i)=>this.current(target,spec,i),
    authorize:(target,i,action)=>{if(action!=='read-current'&&action!=='read-input')return false;const run=this.d.runs.active(i.runId);return !!run?.managedContext&&!!this.current(target,run.managedContext.spec,i);},
    drainUnissued:(target,original)=>{
      try{
        const t=originalM14TurnTerminal(this.d.store,original.taskId,original.turnId);if(!t||t.receiptId!==original.receiptId||t.turn.run_id!==null||t.turn.native_turn_id!==null||t.turn.started_at!==null||!['failed','canceled'].includes(t.turn.status)||!this.root(target))return null;
        const owner=this.db.prepare("SELECT 1 FROM bot_group_question_admissions WHERE task_id=? AND turn_id=? AND member_id=? AND run_id IS NULL AND issued_at IS NULL AND state IN ('claimed','unknown')").get(original.taskId,original.turnId,target.memberId);
        if(!owner||this.d.runs.runForTask(original.taskId)||this.d.runs.closingForTask(original.taskId)||this.d.store.pendingRequests(original.taskId).length||this.db.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type IN ('bot.group.native.issue','turn.dispatching','turn.started') AND json_extract(payload,'$.turnId')=?").get(original.taskId,original.turnId))return null;
        if(this.db.prepare("SELECT 1 FROM capability_runs WHERE task_id=? AND (ended_at IS NULL OR state NOT IN ('failed','stopped'))").get(original.taskId)||this.db.prepare("SELECT 1 FROM capability_run_processes p JOIN capability_runs r ON r.run_id=p.run_id WHERE r.task_id=? AND p.state NOT IN ('canceled','exited')").get(original.taskId)||this.db.prepare("SELECT 1 FROM capability_run_activities a JOIN capability_runs r ON r.run_id=a.run_id WHERE r.task_id=? AND a.state='active'").get(original.taskId))return null;
        return {originalReceiptId:t.receiptId,digest:botCanonicalDigest({terminal:t.digest,task:original.taskId,hostIssueAbsent:true,ownerDrained:true}),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true};
      }catch{return null;}
    },
    drain:(target,original)=>{
      try{
        const t=originalM14TurnTerminal(this.d.store,original.taskId,original.turnId);if(!t||t.receiptId!==original.receiptId||t.turn.run_id!==original.runId||t.turn.status==='unknown'||!this.root(target))return null;
        const active=this.d.runs.active(original.runId),run=this.d.store.run(original.runId);if(!run||run.task_id!==original.taskId)return null;
        const owner=this.db.prepare("SELECT 1 FROM bot_group_question_admissions WHERE task_id=? AND turn_id=? AND member_id=? AND run_id=? AND state IN ('claimed','unknown')").get(original.taskId,original.turnId,target.memberId,original.runId);
        if(!owner||this.d.store.pendingRequests(original.taskId).length>0||this.d.runs.nativeBusy(original.runId)||this.db.prepare("SELECT 1 FROM capability_run_activities WHERE run_id=? AND state='active'").get(original.runId)||this.db.prepare("SELECT 1 FROM application_invocations WHERE run_id=? AND ended_at IS NULL").get(original.runId)||this.db.prepare('SELECT 1 FROM agent_delegations WHERE parent_task_id=? LIMIT 1').get(original.taskId))return null;
        const processes=this.db.prepare('SELECT kind,state FROM capability_run_processes WHERE run_id=?').all(original.runId) as {kind:string;state:string}[];
        if(active){if(active.closing||active.turnId||!active.readOnly||!active.managedContext||!active.managedEffectiveLaunch||processes.some(p=>!['cli','bridge'].includes(p.kind)||!['active','exited','canceled'].includes(p.state)))return null;}
        else if(!run.ended_at||!['stopped','failed'].includes(run.state)||processes.some(p=>!['exited','canceled'].includes(p.state)))return null;
        return {originalReceiptId:t.receiptId,digest:botCanonicalDigest({terminal:t.digest,run:run.run_id,activeIdle:!!active,processes}),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true};
      }catch{return null;}
    },
  };
}
