import { BotDraftService } from './core/bots/draft-service';
import { BotGroupService } from './core/bots/group-service';
import { BotGroupConversationService } from './core/bots/group-conversation';
import { BotPrivateWorkspaceService } from './core/bots/private-workspace';
import { BotProjectSnapshotInputs } from './core/bots/project-snapshot-inputs';
import { BotProjectTextWorktree } from './core/bots/project-text-worktree';
import { BotProjectTextWriteApprovals } from './core/bots/project-text-write-approvals';
import { BotProjectTextCandidateProofs } from './core/bots/project-text-candidate-proofs';
import { BotPrivateLeadWorkspace } from './core/bots/private-lead-workspace';
import { NativeDocumentWorkRuntime } from './core/bots/native-document-work';
import { DocumentEvidenceAuthority } from './core/bots/document-evidence-authority';
import { BotDocumentLinks } from './core/bots/document-links';
import { BotNativeQualification } from './core/bots/native-qualification';
import { NativeProfileQualificationService } from './core/bots/native-profile-qualification';
import { OfficialBotMethods } from './core/bots/official-methods';
import { BotPreparationService } from './core/bots/preparation-service';
import { BotMemoryService } from './core/bots/memory-service';
import { installOfficialBotDistribution } from './core/bots/official-seeds';
import { BotContextRuntime } from './core/bots/context-runtime';
import { M14AttemptLifecycleAuthority } from './core/bots/m14-attempt-lifecycle-authority';
import { BotHostTools } from './core/bots/host-tools';
import { BotTeamService } from './core/bots/team-service';
import { BotWorkService } from './core/bots/work-service';
import { BotLaunchService } from './core/bots/launch-service';
import { BotActorService } from './core/bots/actor-service';
import { BotPlanService } from './core/bots/plan-service';
import { BotContentStore } from './core/bots/content-store';
import { BotArtifactRepository } from './core/bots/artifact-repository';
import { BotAttemptService } from './core/bots/attempt-service';
import { BotArtifactService } from './core/bots/artifact-service';
import { BotGitIntegrationService } from './core/bots/git-integration-service';
import { BotEvidenceService } from './core/bots/evidence-service';
import { BotQualityService } from './core/bots/quality-service';
import { BotResultService } from './core/bots/result-service';
import { BotBudgetService } from './core/bots/budget-service';
import { BotAdmissionService } from './core/bots/admission-service';
import { M14BotResourceAuthority } from './core/bots/m14-resource-authority';
import { BotWorkControl } from './core/bots/work-control';
import { BotWorkspaceCleanupService } from './core/bots/workspace-cleanup-service';
import { BotHostWorkRuntime } from './core/bots/work-runtime';
import { M14ManagedTurnBudget } from './core/bots/m14-budget-authority';
import { M14ResultAuthority } from './core/bots/m14-result-authority';
import { M14TerminalResultConsumerAuthority } from './core/bots/m14-terminal-result-consumer';
import { M14EvidenceAuthority,composeM14Evidence } from './core/bots/m14-evidence-authority';
import {CodeReviewEvidence} from './core/bots/code-review-evidence';
import { SoftwareEvidenceAuthority } from './core/bots/software-evidence-authority';
import { SoftwareVerificationApprovals } from './core/bots/software-verification-approvals';
import { SoftwareVerificationManifest } from './core/bots/software-verification-manifest';
import { assertBundledSoftwareNode, bundledSoftwareNodeIdentity, probeBundledSoftwareNode } from './core/bots/software-node-runtime';
import {probePythonContainerEnvironment} from './core/bots/software-python-container';
import { M14GitArtifactAuthority } from './core/bots/m14-git-artifact-authority';
import { BotNativeGitRegistration } from './core/bots/native-git-registration';
import { BotArtifactDiffService } from './core/bots/artifact-diff-service';
import { M14GitInputAuthority } from './core/bots/m14-git-input-authority';
import { BotMemoryRuntimeAuthority } from './core/bots/memory-runtime-authority';
import { directoryIdentity } from './core/agent/directory-queue';
import { isPersistedWorkOwnedTask,type ManagedWorkBoundary } from './core/agent/managed-work-boundary';
import { BotConfigurationService } from './core/bots/configuration-service';
import { makeBotAvatarDecoder } from './core/bots/avatar-decoder';
import {taskApplicationScope} from './core/agent/task-application-scope';
import { applicationChildEnvironment, applicationScopedHome } from './launch-env';
import { AgentTransferService } from './core/ai/agent-transfer';
import {BrowserService} from './core/browser/service';
import {browserDigest} from './core/browser/artifacts';
import {attachBrowserLoginRequests} from './core/agent/business-browser-login';
import {installBrowserProjectDefaults} from './core/applications/browser-project-defaults';
import {pluginHostReadOnlyRoots} from './core/applications/plugins/host-paths';
import {existsSync,readFileSync,realpathSync} from 'node:fs';
import { voiceErrorsZh, voiceErrorsEn } from '@shared/voice-errors';
import { join } from 'node:path';
import { app, dialog, ipcMain, globalShortcut, Notification, powerMonitor, shell, nativeImage } from 'electron';
import {
  agentToolsChangedEvent,
  aiProfilesChangedEvent,
  applicationsChangedEvent,
  browserChangedEvent,
  browserAccessChangedEvent,
  browserShortcutEvent,
  browserOpenPresentationEvent,
  browserScriptChangedEvent,
  menuOpenSettingsEvent,
  menuToggleLeftSidebarEvent,
  ptyDataEvent,
  ptyExitEvent,
  voiceStatusChangedEvent,
  voiceGlobalErrorEvent,
  fileCloseEvent,
} from '@shared/events';
import { createEventEmitter } from '@shared/ipc/events';
import { registerRPCRouter, rpcErrorMessage } from '@shared/ipc/rpc';
import { buildAppMenu } from './app/menu';
import { appIcon } from './app/icon';
import { observeMainShell } from './app/window-host';
import { applyNativeTheme, beginAppShutdown, createMainWindow, ensureMainWindow, getMainWindow, getMainWindowContents, isMainRenderer, markAppQuitting, showMainWindow } from './app/window';
import { AiProfileService } from './core/ai/ai-profile-service';
import { AgentService } from './core/ai/agent-service';
import { ProviderService } from './core/ai/provider-service';
import { managedMcpSourceEnvironment } from './core/ai/managed-mcp-source-environment';
import { AgentToolService } from './core/ai/agent-tools';
import { migrateAgentProfiles } from './core/ai/agent-migration';
import { ProfileHealth } from './core/ai/profile-health';
import { CapabilityService } from './core/capabilities/capability-service';
import { CapabilityRegistryService } from './core/capabilities/capability-registry';
import { McpProjectionService } from './core/capabilities/mcp-projection';
import { capabilityScanContexts } from './core/capabilities/scan-contexts';
import { managedSourceProfiles } from './core/capabilities/managed-source-profiles';
import { SkillProjectionService } from './core/capabilities/skill-projection';
import { ResourceStore } from './core/applications/resource-store';
import {MacProcessIdentityReader} from './core/applications/process-identity';
import { AgentSupportService } from './core/applications/agent-support-service';
import { ApplicationService } from './core/applications/application-service';
import { ManagedTaskCapabilities } from './core/applications/task-capability-launcher';
import { ProjectService } from './core/projects/project-service';
import { SettingsStore } from './core/settings/settings-service';
import { openDbClient, type DbClient } from './db/client';
import { runBundledMigrations } from './db/migrations';
import { openManagedDatabase } from './db/managed-client';
import { acquireBusinessHostOwnership,type BusinessHostOwnership } from './db/database-access-gate';
import { registerBusinessHostEpoch } from './db/business-host-ownership';
import { recoverBuiltinActivation,activateBuiltinDistribution,builtinActivationRequired } from './core/applications/activation-startup';
import { runProbes } from './probes';
import { PtyManager } from './pty-manager';
import { PtyAccess, registerPtyInput } from './pty-access';
import { createRpcRouter } from './rpc';
import { randomUUID as agentInstanceId,createHash } from 'node:crypto';
import { createAgentWorkspace } from './core/agent/wiring';
import {ScheduleService} from './core/schedules/service';
import {ScheduleNativeNotifications} from './core/schedules/native-notifications';
import {scheduledWorkspaceForTask} from './core/schedules/workspace-authority';
import { agentTaskEvent, agentTaskLiveEvent, scheduleChangedEvent, scheduleOpenEvent } from '@shared/events';
import { safeStorageCipher } from './safe-storage-cipher';
import { SecretsStore } from './secrets';
import { VoiceService } from './core/voice/voice-service';
import { TypelessAdapter } from './core/voice/typeless-adapter';
import { configureAppIdentity } from './app/identity';
import { ProjectTransferService } from './core/projects/transfer-service';
import { NativeFileBroker } from './core/files/native-broker';
import { FileSourceResolver } from './core/files/sources';
import { FileRootsService } from './core/files/roots';
import { FileRecoveryStore } from './core/files/recovery-store';
import { FileService } from './core/files/file-service';
import type { FileCloseRequest } from '@shared/files';
import { FileDiagramRenderer } from './core/files/diagram-renderer';
import { installMediaProtocol, installViewerAssets, registerViewerAssetScheme } from './core/files/viewer-assets';

// A supported Electron Node launch executes the requested CJS without loading
// this browser entry. Reaching it with Node intent means the fuse ignored that
// intent; refuse before opening user data or a second normal App.
const embeddedNodeModeRejected = process.env.ELECTRON_RUN_AS_NODE === '1';
if (embeddedNodeModeRejected) {
  process.stderr.write('WillYou application bridge unavailable: HOST_INCOMPATIBLE\n');
  app.exit(1);
} else {
  // Preserve both the existing data root and Electron's safeStorage identity.
  configureAppIdentity(app, process.env.SMARTDD_USER_DATA);
  registerViewerAssetScheme();
}

const isProbeMode = process.env.SMARTDD_PROBE === '1';
// Retain this OS-backed lease for the process lifetime, including asynchronous
// shutdown and failures. The operating system releases it on actual exit.
let businessHostOwnership:BusinessHostOwnership|undefined;

function baseEnv(): Record<string, string> {
  return applicationChildEnvironment(process.env);
}

function scopedHome(): string {
  return applicationScopedHome(app.getPath('home'),process.env);
}

const events = createEventEmitter({
  emit: (channel, data) => {
    getMainWindowContents()?.send(channel, data);
  },
  on: (channel, cb) => {
    const listener = (_e: Electron.IpcMainEvent, data: unknown) => cb(data);
    ipcMain.on(channel, listener);
    return () => ipcMain.off(channel, listener);
  },
});

/** A database we cannot migrate is fatal: running on a half-known schema risks the data. */
function openDatabase(dbFile: string): DbClient {
  const client = openDbClient(dbFile);
  try {
    const applied = runBundledMigrations(client.sqlite);
    if (applied.length) console.log(`[db] applied migrations: ${applied.join(', ')}`);
    return client;
  } catch (e) {
    client.close();
    throw new Error(`数据库迁移失败（${dbFile}）：${rpcErrorMessage(e)}`);
  }
}

async function main(): Promise<void> {
  await app.whenReady();
  installViewerAssets(join(app.getAppPath(), 'out/renderer/pdf-assets'));
  // Publish our own Chromium AX tree before first focus. This does not grant
  // macOS Accessibility permission; it lets the voice bridge see empty inputs
  // without waiting for an external screen reader to activate the tree.
  if (process.platform === 'darwin') app.setAccessibilitySupportEnabled(true);
  // Packaged macOS apps use the bundle's ICNS; dev runs otherwise show Electron's icon.
  if (!app.isPackaged) app.dock?.setIcon(appIcon);
  const dbFile = join(app.getPath('userData'), 'smartdd.db');
  const agentProcesses=new MacProcessIdentityReader(app.isPackaged?join(process.resourcesPath,'native/willyou-process-identity'):join(app.getAppPath(),'out/native/willyou-process-identity'));
  const agentHostIdentity={instanceId:agentInstanceId(),pid:process.pid,startedAt:agentProcesses.read(process.pid)?.startedAt??null};
  let client: DbClient;
  try {
    businessHostOwnership=await acquireBusinessHostOwnership(app.getPath('userData'));
    const opened = process.platform === 'darwin' ? await openManagedDatabase(dbFile,{processes:agentProcesses,activationRequired:store=>{try{return builtinActivationRequired(store,app.isPackaged?join(process.resourcesPath,'capability-bundles'):join(app.getAppPath(),'out/capability-bundles'));}catch{console.warn('[applications] Distribution upgrade preflight unavailable');return false;}},activate:(store,lease)=>activateBuiltinDistribution(store,lease,app.isPackaged?join(process.resourcesPath,'capability-bundles'):join(app.getAppPath(),'out/capability-bundles')),recoverActivation:(store,lease,id)=>recoverBuiltinActivation(store,lease,id,app.isPackaged?join(process.resourcesPath,'capability-bundles'):join(app.getAppPath(),'out/capability-bundles'))}) : openDatabase(dbFile);
    try{
      businessHostOwnership.assertHeld();
      if(!isProbeMode)registerBusinessHostEpoch(opened.sqlite,businessHostOwnership,agentHostIdentity,agentProcesses);
      client=opened;
    }catch(e){opened.close();throw e;}
  } catch (e) {
    const message = rpcErrorMessage(e);
    if (isProbeMode) process.stderr.write(`${message}\n`);
    else dialog.showErrorBox('WillYou 无法启动', message);
    app.exit(1);
    return;
  }

  if (isProbeMode) {
    const results = await runProbes(client, dbFile, baseEnv());
    process.stdout.write(`${JSON.stringify({ app: app.getVersion(), electron: process.versions.electron, results }, null, 2)}\n`);
    client.close();
    app.exit(results.every((r) => r.ok) ? 0 : 1);
    return;
  }

  const settings = new SettingsStore(client.db);
  const secrets = new SecretsStore(client.db, safeStorageCipher);
  const projects = new ProjectService(client.db, secrets, Date.now, () => projectTransfer.keys.cleanup());
  const botMethods=new OfficialBotMethods(client.sqlite,app.getPath('userData'));
  const botConfigurations = new BotConfigurationService(client.sqlite,join(app.getPath('userData'),'bot-content'),{
    officialMethodAvailable:id=>botMethods.status(id)?.available===true,
    decodeAvatar: makeBotAvatarDecoder(bytes=>{const image=nativeImage.createFromBuffer(bytes);return image.isEmpty()?null:image.getSize();},
      app.isPackaged ? join(process.resourcesPath,'native/willyou-files') : join(app.getAppPath(),'out/native/willyou-files')),
  });
  const aiProfiles = new AiProfileService(client.db, secrets);
  try { migrateAgentProfiles(client.db); }
  catch {
    dialog.showErrorBox('WillYou 无法启动', '智能体配置迁移失败，原配置已保留。请检查数据库后重试。');
    client.close(); app.exit(1); return;
  }
  const botWorks=new BotWorkService(client.sqlite,join(app.getPath('userData'),'bot-work-content'),{
    assertProjectWritable:projectId=>agentWorkspace.projectResources.assertProjectWritable(projectId),
  });
  const botTeams=new BotTeamService(botConfigurations,Date.now,projectId=>agentWorkspace.projectResources.assertProjectWritable(projectId),botWorks.clock);
  try{installOfficialBotDistribution(botConfigurations,botTeams,botMethods);}catch(error){console.error('[bots] Official distribution not committed; previous versions retained:',error instanceof Error?error.message:'unknown');}
  const agents = new AgentService(client.db, secrets);
  const providers = new ProviderService(client.db, secrets, agents);
  const botDrafts=new BotDraftService(agents,providers,botConfigurations);
  const agentTransfer = new AgentTransferService(client.db,secrets,agents,providers);
  const scopedCliHome=process.env.SMARTDD_CLI_HOME?scopedHome():undefined;
  const agentTools = new AgentToolService(agents, { env: baseEnv, scopedCliHome, onChanged: () => events.emit(agentToolsChangedEvent, undefined) });
  void agentTools.refresh().catch(() => console.warn('[agents] Tool detection incomplete; retry from agent settings'));
  const projectTransfer = new ProjectTransferService({ db: client.db, secrets, projects, profiles: aiProfiles, userData: app.getPath('userData'), appVersion: app.getVersion(), env: baseEnv });
  try { projectTransfer.recover(); }
  catch { console.warn('[project-transfer] recovery pending: check managed-key storage before importing'); }
  const capabilities = new CapabilityService({ db: client.db, projects, secrets, userData: app.getPath('userData') });
  let applications:ApplicationService|undefined;
  const capabilityRegistry=new CapabilityRegistryService(client.db,()=>capabilityScanContexts(scopedHome(),baseEnv(),managedSourceProfiles(app.getPath('userData'),aiProfiles.list(),agents.configs(),agents.providers()),projects.listProjects().flatMap(p=>projects.getProject(p.id).dirs.map(dir=>dir.path))),()=>Date.now(),{botMethod:id=>botMethods.status(id),revoke:id=>skillProjection.revoke(id),afterScan:()=>skillProjection.reconcileSources(),pluginSkills:()=>applications?.plugins?.catalog().flatMap(plugin=>{
    const stored=applications!.plugins!.lifecycle.packages.get(plugin.hash!);
    return stored.plugin.skills.map(skill=>({appId:plugin.appId,pluginName:plugin.displayName,id:skill.id,path:join(stored.directory,skill.path),version:plugin.version!,enabled:plugin.enabled}));
  })??[]});
  const skillProjection=new SkillProjectionService(client.db,capabilityRegistry);
  const mcpProjection:McpProjectionService=new McpProjectionService(capabilityRegistry,{userData:app.getPath('userData'),executable:process.execPath,profileEnvironment:id=>managedMcpSourceEnvironment(id,{agents,providers,profiles:aiProfiles,userData:app.getPath('userData')})});
  const scanManagedCapabilities=()=>{try{capabilityRegistry.scan();}catch{console.warn('[capabilities] Static discovery incomplete; retry from skills');}};
  scanManagedCapabilities();
  let agentSupport: AgentSupportService | undefined;
  try {
    agentSupport = new AgentSupportService(new ResourceStore(client.sqlite,app.getPath('userData'),undefined,{processes:new MacProcessIdentityReader(app.isPackaged?join(process.resourcesPath,'native/willyou-process-identity'):join(app.getAppPath(),'out/native/willyou-process-identity'))}),capabilities,app.isPackaged ? join(process.resourcesPath,'capability-bundles') : join(app.getAppPath(),'out/capability-bundles'));
    await agentSupport.initialize();
  } catch { console.warn('[applications] Local capability resources unavailable; ordinary task launch remains available'); }
  const health = new ProfileHealth({
    profiles: aiProfiles,
    baseEnv,
    onChanged: (change) => events.emit(aiProfilesChangedEvent, change),
  });
  const ptys = new PtyManager();
  ptys.on('exit',()=>queueMicrotask(scanManagedCapabilities));
  let browser:BrowserService|undefined;
  let browserLoginChanged:((taskId:string)=>void)|undefined;
  const browserOrphans=()=>{void browser?.reconcile().catch(()=>console.warn('[browser] orphan-page/profile cleanup pending'));};
  businessHostOwnership.assertHeld();
  const agentWorkspace=createAgentWorkspace({sqlite:client.sqlite,agents,agentTools,providers,capabilities,userData:app.getPath('userData'),baseEnv,scopedCliHome,processes:agentProcesses,mcpProjection,skillProjection,capabilityRegistry,
    host:agentHostIdentity,emitEvent:e=>events.emit(agentTaskEvent,e),emitLive:e=>events.emit(agentTaskLiveEvent,e),onTaskRemoved:browserOrphans,ptys});
  const fileBroker = new NativeFileBroker(app.isPackaged ? join(process.resourcesPath, 'native/willyou-files') : join(app.getAppPath(), 'out/native/willyou-files'));
  const botActors=new BotActorService(botWorks,botTeams,actor=>agentWorkspace.runs.isCurrentManagedActor(actor));
  const botPlans=new BotPlanService(botWorks,botTeams,botActors,Date.now,botMethods);
  const botWorkContent=new BotContentStore(client.sqlite,join(app.getPath('userData'),'bot-work-content'));
  const botArtifacts=new BotArtifactRepository(client.sqlite,botWorkContent,botPlans);
  const botAttempts=new BotAttemptService(botWorks,botActors,botPlans,botWorkContent,botArtifacts,undefined,Date.now,agentWorkspace.store);
  const botGitInputs=new M14GitInputAuthority({store:agentWorkspace.store,attempts:botAttempts,artifacts:botArtifacts,plans:botPlans});
  botAttempts.attachGitInputs(botGitInputs);
  const softwareNodeResources=app.isPackaged?join(process.resourcesPath,'native'):join(app.getAppPath(),'out/native');
  const softwareVerificationRoot=join(realpathSync(app.getPath('userData')),'bot-software-verification');
  const botSoftwareApprovals:SoftwareVerificationApprovals=new SoftwareVerificationApprovals({db:client.sqlite,actors:botActors,plans:botPlans,
    retainedAuthor:attempt=>!!botNativeGit.supplementCandidate(attempt),
    validateRuntime:recipe=>{if(!('runtime' in recipe))assertBundledSoftwareNode(softwareNodeResources,recipe);},
    probeEnvironment:recipe=>'runtime' in recipe?probePythonContainerEnvironment(softwareVerificationRoot,recipe.runtime==='python-observer'):
      probeBundledSoftwareNode(softwareNodeResources,softwareVerificationRoot,recipe)});
  const botNativeGit=new BotNativeGitRegistration(agentWorkspace.store,join(realpathSync(app.getPath('userData')),'bot-native-git'),botAttempts,undefined,attempt=>{
    for(const {approval,environment} of botSoftwareApprovals.forAttempt(attempt)){
      const {recipe}=approval;
      if(!environment||approval.check.kind!=='author-self-test'||'runtime' in recipe)continue;
      assertBundledSoftwareNode(softwareNodeResources,recipe);
      return {path:recipe.node,digest:recipe.executableDigest};
    }
    return undefined;
  });
  botNativeGit.recover();
  const botNativeEvidence=new M14EvidenceAuthority(agentWorkspace.store);
  const botGitAuthority=new M14GitArtifactAuthority(agentWorkspace.store,'git',botNativeEvidence,botNativeGit);
  const botArtifactService=new BotArtifactService(botAttempts,botArtifacts,botGitAuthority);
  const botGitIntegration=new BotGitIntegrationService({store:agentWorkspace.store,attempts:botAttempts,inputs:botGitInputs,git:agentWorkspace.git,artifacts:botGitAuthority});
  botArtifactService.attachGitIntegration((actor,attempt,candidate,proof)=>botGitIntegration.verifyPublication(actor,attempt,candidate,proof));
  const botArtifactDiff=new BotArtifactDiffService(botPlans,botArtifacts,botGitAuthority,agentWorkspace.diffs);
  botArtifactService.attachGitInputs((row,proof)=>botGitInputs.verifyCandidate(row,proof));
  const botEvidence=new BotEvidenceService(botAttempts,botArtifacts);
  botEvidence.attachDeferredMissing((row,target,paths)=>botGitInputs.verifyMissing(row,target,paths));
  const botQuality=new BotQualityService(botAttempts,botArtifacts,botEvidence,botActors,botPlans);
  botQuality.attachGitIntegration(target=>botGitIntegration.verifyRetained(target));
  const botBudget=new BotBudgetService(botWorks,new M14ManagedTurnBudget(agentWorkspace.store));
  // An actual qualified native adapter must jointly supply the four
  // boundaries. No currently unverified D42/research evidence is imported.
  // Real host-only qualification is independent of Work ACL/Skill admission.
  // The actual immutable packaged host build is part of the qualification.
  const nativeHostContract=createHash('sha256').update(app.isPackaged?readFileSync(join(app.getAppPath(),'out/main/index.js')):'development-host:'+agentHostIdentity.instanceId).digest('hex');
  let managedTasks:ManagedTaskCapabilities|undefined;
  const botNativeProfiles=new NativeProfileQualificationService({store:agentWorkspace.store,runs:agentWorkspace.runs,agents,resolve:agentWorkspace.resolveQualificationLaunch,
    probeRoot:join(app.getPath('userData'),'bot-native-probes'),groupRoot:join(app.getPath('userData'),'bot-group-conversations'),resources:agentSupport?.store,hostContract:nativeHostContract,subscriptionBinding:agentWorkspace.currentSubscriptionBinding,
    subscriptionRefreshDue:agentWorkspace.subscriptionRefreshDue,
    authorProcesses:scopedCliHome&&process.platform==='darwin'&&process.arch==='arm64'?agentProcesses:undefined,
    verifyCodexBridge:(runId,serverName,args)=>managedTasks?.broker.verifyCodexHostProjection(runId,serverName,args)===true});
  const refreshWorkProfile=(taskId:string)=>{
    const owner=botActors.hostBindingForTask(taskId);
    if(owner)return botNativeProfiles.refreshOriginalSubscription(owner.model);
  };
  const botPrivateLeads=new BotPrivateLeadWorkspace(join(app.getPath('userData'),'bot-private-leads'),agentWorkspace.store);
  const botPrivateWorkspaces=new BotPrivateWorkspaceService(join(app.getPath('userData'),'bot-private-attempts'),client.sqlite,botAttempts,botPlans);
  const botProjectInputs=new BotProjectSnapshotInputs(),botProjectTextApprovals=new BotProjectTextWriteApprovals(agentWorkspace.store,botPlans,botActors,botProjectInputs);
  const botProjectTextCandidates=new BotProjectTextCandidateProofs({store:agentWorkspace.store,plans:botPlans,attempts:botAttempts,approvals:botProjectTextApprovals,
    privateWorkspaces:botPrivateWorkspaces,privateLeads:botPrivateLeads,worktrees:new BotProjectTextWorktree(join(app.getPath('userData'),'bot-project-text-candidates'),botProjectInputs)});
  const botDocumentEvidence=new DocumentEvidenceAuthority({attempts:botAttempts,plans:botPlans,actors:botActors,artifacts:botArtifacts});
  const botSoftwareEvidence=new SoftwareEvidenceAuthority({attempts:botAttempts,artifacts:botArtifacts,approvals:botSoftwareApprovals,
    evidence:botEvidence,
    baselineSource:(row,registered)=>botDocumentNative.softwareBaseline(row,registered),
    verifyMissing:(row,target,paths)=>botGitInputs.verifyMissing(row,target,paths),
    quality:botQuality,git:botGitAuthority,root:softwareVerificationRoot,authorCommands:{native:botNativeEvidence,evidence:botEvidence,git:botNativeGit}});
  const botDocumentNative:NativeDocumentWorkRuntime=new NativeDocumentWorkRuntime({store:agentWorkspace.store,runs:agentWorkspace.runs,works:botWorks,teams:botTeams,actors:botActors,
    plans:botPlans,attempts:botAttempts,methods:botMethods,budget:botBudget,profiles:botNativeProfiles,privateLeads:botPrivateLeads,privateWorkspaces:botPrivateWorkspaces,projectInputs:botProjectInputs,
    businessBusy:id=>agentWorkspace.delegations.businessBusy(id),documentEvidence:botDocumentEvidence,softwareEvidence:botSoftwareEvidence,
    nativeAuthor:{profiles:botNativeProfiles,git:botNativeGit,inputs:botGitInputs,approvals:botSoftwareApprovals}});
  const botNative=new BotNativeQualification({agents,registry:capabilityRegistry,methods:botMethods,plans:botPlans,budget:botBudget,
    subscriptionBinding:agentWorkspace.currentSubscriptionBinding,softwareApprovals:botSoftwareApprovals,
    softwareManifest:new SoftwareVerificationManifest(botWorks,()=>bundledSoftwareNodeIdentity(softwareNodeResources))},botDocumentNative,botNativeProfiles.group);
  const botPreparation=new BotPreparationService({store:agentWorkspace.store,tasks:agentWorkspace.tasks,works:botWorks,teams:botTeams,actors:botActors,privateLeads:botPrivateLeads,
    refreshLead:model=>botNativeProfiles.refreshOriginalSubscription(model),
    ordinaryTaskBusy:id=>!!agentWorkspace.terminals?.activePty(id)||agentWorkspace.delegations.businessBusy(id)},botNative.preparation);
  const botResourceAuthority=new M14BotResourceAuthority(agentWorkspace.store,agentWorkspace.delegations.queue,botNative.resources,()=>agentWorkspace.terminals?.activeDirectories()??[],input=>botGitInputs.admission(input),botProjectTextCandidates,
    attemptId=>botNativeGit.supplementCandidate(botAttempts.row(attemptId)).workspaceId);
  const botAdmissions=new BotAdmissionService(agentWorkspace.store,agentWorkspace.delegations.queue,botActors,botPlans,botAttempts,botQuality,botBudget,agentHostIdentity.instanceId,botResourceAuthority);
  botAdmissions.attachNativeGit({
    prepare:input=>botNativeGit.prepare(input),
    issue:(input,actual)=>{
      const run=agentWorkspace.runs.active(actual.runId),launch=run?.managedEffectiveLaunch,permit=run?.managedContext?.nativeGitAuthor;
      if(!run||run.taskId!==input.taskId||run.readOnly||run.closing||!permit||!launch?.environmentUnchanged||
          launch.runId!==actual.runId||launch.bindingId!==actual.bindingId||launch.generation!==actual.generation)
        throw Error('实际原生运行缺独立 Git 作用域的最终启动证明');
      botNativeGit.issue(input,permit,{...actual,turnId:input.turnId,effectiveDigest:launch.effectiveConfigurationDigest},launch.target);
    },
  });
  agentWorkspace.attachNativeGitAuthorLaunch((preparation,executable)=>{
    const current=botAdmissions.prepareNativeGit(preparation.taskId,preparation.turnId);
    if(!current||current.receiptDigest!==preparation.receiptDigest)throw Error('原作者启动缺当前未发行的准备收据');
    return botNativeGit.projectLaunch(current,executable);
  });
  const botGroupConversations=new BotGroupConversationService({store:agentWorkspace.store,tasks:agentWorkspace.tasks,runs:agentWorkspace.runs,teams:botTeams,works:botWorks,
    root:join(app.getPath('userData'),'bot-group-conversations'),ownerEpoch:agentHostIdentity.instanceId,earlierWorkReady:(id,sequence)=>botAdmissions.hasEarlierReady(id,sequence)},botNative.group);
  botAdmissions.attachGroupQueue((id,sequence)=>botGroupConversations.earlierReady(id,sequence));
  const botGroup=new BotGroupService(botWorks,botTeams,agentWorkspace.store,botPreparation,Date.now,botGroupConversations);
  const botLifecycle=new M14AttemptLifecycleAuthority(agentWorkspace.store,agentWorkspace.delegations.queue,botAdmissions);
  const botResults=new BotResultService(botWorks,botAttempts,new M14ResultAuthority(agentWorkspace.store,new M14TerminalResultConsumerAuthority(agentWorkspace.store,botLifecycle).verify));
  botQuality.attachMissingOutputResults(botResults);
  const botRuntime=new BotContextRuntime({preparation:botPreparation,store:agentWorkspace.store,runs:agentWorkspace.runs,actors:botActors,teams:botTeams,works:botWorks,plans:botPlans,attempts:botAttempts,artifacts:botArtifacts,admissions:botAdmissions,officialMethods:botMethods,quality:botQuality,lifecycle:botLifecycle,privateWorkspaces:botPrivateWorkspaces,privateLeads:botPrivateLeads,nativeGit:botNativeGit,
    authorWorker:{root:join(realpathSync(app.getPath('userData')),'bot-native-workers'),processes:agentProcesses},reviewDiffs:botArtifactDiff,refreshWorkProfile},botNative.context);
  const botCodeReview=new CodeReviewEvidence({attempts:botAttempts,artifacts:botArtifacts,quality:botQuality,context:botRuntime.context});
  botEvidence.attachAuthority(composeM14Evidence(botNativeEvidence,botNative.evidence,botSoftwareEvidence,botCodeReview));
  const botMemoryAuthority=new BotMemoryRuntimeAuthority({actors:botActors,runtime:botRuntime,plans:botPlans,artifacts:botArtifacts,attempts:botAttempts,evidence:botEvidence,quality:botQuality});
  const botMemory=new BotMemoryService(client.sqlite,join(app.getPath('userData'),'bot-memory-content'),botMemoryAuthority);
  try{
    for(const [content,kinds] of [[botConfigurations.content,['template','instance','team']],[botWorkContent,['work']],[botMemory.content,['memory-private','memory-team']]] as const){
      const cleanup=content.recoverAborted(kinds);
      if(cleanup.some(r=>r.retained.length))console.warn('[bots] Unregistered content cleanup has unresolved original identities; those bytes were retained');
    }
  }catch{console.warn('[bots] Aborted content cleanup requires verification; existing bytes retained');}
  botAttempts.attachAuthority(botRuntime);
  const botHostRuntime=new BotHostWorkRuntime({preparation:botPreparation,store:agentWorkspace.store,runs:agentWorkspace.runs,tasks:agentWorkspace.tasks,delegations:agentWorkspace.delegations,plans:botPlans,admissions:botAdmissions,attempts:botAttempts,budget:botBudget,nativeGit:botNativeGit,quality:botQuality,results:botResults,memory:botMemory,memoryAuthority:botMemoryAuthority},botNative.control);
  const botHostTools=new BotHostTools({preparation:botPreparation,actors:botActors,runs:agentWorkspace.runs,runtime:botRuntime,plans:botPlans,attempts:botAttempts,artifacts:botArtifactService,evidence:botEvidence,quality:botQuality,results:botResults,delegations:agentWorkspace.delegations,memory:botMemory,workRuntime:botHostRuntime,groups:botGroupConversations,privateWorkspaces:botPrivateWorkspaces,documentEvidence:botDocumentEvidence,softwareEvidence:botSoftwareEvidence,codeReview:botCodeReview,gitIntegration:botGitIntegration,refreshWorkProfile});
  agentWorkspace.runs.attachManagedContextInvalidation(({taskId,runId,turnId,event})=>{
    const group=botGroupConversations.owns(taskId);
    const gate=group?botGroupConversations.context:botRuntime.context;
    try{
      const identity=group?botGroupConversations.identity(taskId,runId,turnId):botRuntime.identity({taskId,runId,turnId});
      if(identity.nativeSessionId!==event.nativeSessionId||identity.nativeTurnId!==event.nativeTurnId)
        throw Error('原受管角色身份与实际压缩通知不符');
      if(!gate.invalidate(identity,'known-native-event',event.nativeEventKey))gate.forgetRun(runId);
    }catch(error){
      gate.forgetRun(runId);
      throw error;
    }
  });
  agentWorkspace.store.subscribe(event=>{if(event.type==='run.ended'){const runId=(event.payload as {runId?:string}).runId;if(runId)botRuntime.forgetRun(runId);}});
  const botControl=new BotWorkControl(botWorks,botPlans,botAdmissions,botQuality,botHostRuntime);
  botHostRuntime.attachControl(botControl);botControl.attachDecisionListener(receipt=>botHostRuntime.decision(receipt));
  const botWorkspaceCleanup:BotWorkspaceCleanupService=new BotWorkspaceCleanupService({store:agentWorkspace.store,works:botWorks,plans:botPlans,attempts:botAttempts,
    admissions:botAdmissions,results:botResults,lifecycle:botLifecycle,artifacts:botArtifacts,gitAuthority:botGitAuthority,git:agentWorkspace.git,
    verifyDelivery:id=>botHostRuntime.verifyDelivery(id),processes:agentProcesses,
    taskBusy:id=>agentWorkspace.tasks.workspaceTaskBusy(id)||agentWorkspace.delegations.businessBusy(id)||agentWorkspace.delegations.blocked(id)||
      agentWorkspace.delegations.hasUnfinishedChildren(id)||!!agentWorkspace.runs.runForTask(id)||!!agentWorkspace.runs.closingForTask(id),
    manualTerminals:()=>agentWorkspace.terminals?.activeDirectories()??[],
    fileOrDiffBusy:(path):boolean=>files.workspaceBusy(path)||agentWorkspace.diffs.workspaceBusy(path),
    prepareFileObservation:()=>files.recovery.ready()});
  const botControls={works:botWorks,budget:botBudget,admissions:botAdmissions,control:botControl,workspaceCleanup:botWorkspaceCleanup,context:botRuntime};
  const managedBoundary:ManagedWorkBoundary={
    isManagedTask:id=>botActors.isManagedTask(id)||botGroupConversations.owns(id),
    isWorkOwnedTask:id=>isPersistedWorkOwnedTask(client.sqlite,id),
    refreshWorkProfile,
    claim:(id,turn)=>botGroupConversations.owns(id)?botGroupConversations.claim(id,turn):botAdmissions.tryClaim(id,turn).granted,
    hasCurrentClaim:id=>botGroupConversations.owns(id)?botGroupConversations.hasCurrentClaim(id):botAdmissions.hasCurrentClaim(id),
    canRequestManualCompaction:(id,run)=>botRuntime.canRequestManualCompaction(id,run),
    canWakeRearmedOriginal:(id,turn,decision)=>!botGroupConversations.owns(id)&&botAdmissions.canWakeRearmedOriginal(id,turn,decision),
    readOnlyTask:id=>botGroupConversations.owns(id)||botDocumentNative.isPrivateTask(id),
    prepareNativeGit:(id,turn)=>botGroupConversations.owns(id)?undefined:botAdmissions.prepareNativeGit(id,turn),
    privateWorkDirectory:id=>botDocumentNative.privateWorkDirectory(id),
    nativeText:(id,turn)=>botGroupConversations.owns(id)?botGroupConversations.nativeText(id,turn):undefined,
    contextForLaunch:(id,executable,observation,nativeGitPreparation)=>botGroupConversations.owns(id)?botGroupConversations.contextForLaunch(id,executable,observation):
      botRuntime.contextForLaunch(id,executable,observation,nativeGitPreparation),
    conflictsWithIdentity:(id,identity)=>{
      const match=/^(.*):(\d+):(\d+)$/.exec(identity);
      return !match||botWorkspaceCleanup.holdForPath(match[1])||botAdmissions.conflictsWithIdentity(id,identity);
    },
    workspaceCleanupBlocked:path=>botWorkspaceCleanup.holdForPath(path),
    beforeNativeIssue:(id,turn,run,choice)=>{
      if(botGroupConversations.owns(id))return botGroupConversations.beforeNativeIssue(id,turn,run,choice);
      if(!botRuntime.verifyIssue(id,run))throw Error('原 Work 实际原生最终角色、资料作用域或 Profile 已变化，禁止发行');
      return botAdmissions.beforeNativeIssue(id,turn,run,choice);
    },
  };
  agentWorkspace.tasks.attachManagedWork(managedBoundary);
  agentWorkspace.delegations.attachManagedWork(managedBoundary);
  agentWorkspace.diffs.attachWorkspaceHold(path=>botWorkspaceCleanup.holdForPath(path));
  projects.attachWorkspaceCleanupHold(path=>botWorkspaceCleanup.holdForPath(path));
  agentWorkspace.terminals?.attachWorkGuard((id,cwd)=>{
    try{return !botWorkspaceCleanup.holdForPath(cwd)&&!botAdmissions.conflictsWithIdentity(id,directoryIdentity(cwd,[cwd]).identity);}catch{return false;}
  });
  try{
    botGroupConversations.recover();
    botControl.recoverAtStartup();
    botGitIntegration.recover();
    botHostRuntime.recover();
  }catch{console.warn('[bots] Original managed work recovery requires verification; no automatic redispatch');}
  const botExecution={plans:botPlans,attempts:botAttempts,artifacts:botArtifacts,artifactService:botArtifactService,artifactDiff:botArtifactDiff,evidence:botEvidence,quality:botQuality,results:botResults};
  const botLaunches=new BotLaunchService(botWorks,botTeams,botNative.launch);
  botLaunches.attachAcceptedListener(id=>botHostRuntime.accepted(id));
  const fileSources:FileSourceResolver = new FileSourceResolver(client.db,id=>scheduledWorkspaceForTask(client.sqlite,id,baseEnv().HOME??app.getPath('home')),path=>botWorkspaceCleanup.holdForPath(path));agentWorkspace.attachFiles(fileSources);
  const botLinks=new BotDocumentLinks({works:botWorks,groups:botGroup,plans:botPlans,attempts:botAttempts,artifacts:botArtifacts,roots:fileSources});
  const diagrams = new FileDiagramRenderer(join(app.getAppPath(), 'out/renderer'), process.env.ELECTRON_RENDERER_URL);
  const engineConfiguration = (engine: 'tex' | 'office' | 'libreoffice') => process.platform === 'darwin' ? { directory: app.isPackaged ? join(process.resourcesPath, 'native', engine) : join(app.getAppPath(), 'out/native', engine), userData: app.getPath('userData'), packagePath: app.isPackaged ? join(process.resourcesPath, '../..') : undefined } : undefined;
  const files:FileService = new FileService(new FileRootsService(fileSources, fileBroker), fileBroker, new FileRecoveryStore(fileBroker, app.getPath('userData'), fileSources), diagrams, { get: () => settings.get('fileOpener'), set: (value) => settings.update('fileOpener', value) }, engineConfiguration('tex'), engineConfiguration('office'), undefined, engineConfiguration('libreoffice'), undefined, undefined, { get: () => settings.get('fileViewers'), set: value => settings.update('fileViewers', value) }, { get: () => settings.get('fileLanguages'), set: value => settings.update('fileLanguages', value) });
  void files.tex.recover().catch((error) => console.warn('[files/tex] Temporary compilation cleanup pending:', error));
  void files.office.recover().catch((error) => console.warn('[files/office] Temporary calculation cleanup pending:', error));
  // Isolated acceptance may exercise the bounded binary branch with the same
  // packaged code. This changes transport only, never its file authorization.
  if (process.env.SMARTDD_USER_DATA && process.env.SMARTDD_M9_MEDIA_BINARY === '1') console.info('[files] Isolated media acceptance: binary transport');
  installMediaProtocol(files.media, files.resources, Boolean(process.env.SMARTDD_USER_DATA && process.env.SMARTDD_M9_MEDIA_BINARY === '1'));

  ptys.on('data', (ptyId: string, data: string) => events.emit(ptyDataEvent, { ptyId, data }));
  ptys.on('exit', (ptyId: string, code: number) => events.emit(ptyExitEvent, { ptyId, code }));
  const ptyAccess = new PtyAccess({
    trusted: isMainRenderer,
    activePty: (id) => agentWorkspace.terminals?.activePty(id) ?? null,
    alive: (id) => ptys.has(id),
    write: (id, data) => ptys.write(id, data),
    resize: (id, cols, rows) => ptys.resize(id, cols, rows),
    killTask: (id) => agentWorkspace.terminals?.close(id),
  });
  registerPtyInput(ipcMain, ptyAccess);

  try {
    if(agentSupport){
      const browserRoot=app.isPackaged?join(process.resourcesPath,'agent-browser'):join(app.getAppPath(),'out/agent-browser');
      if(process.platform==='darwin'&&existsSync(join(browserRoot,'SOURCE.json'))){
        const source=JSON.parse(readFileSync(join(browserRoot,'SOURCE.json'),'utf8')),binary=source.files.find((file:{arch:string})=>file.arch===process.arch);
        if(binary)browser=new BrowserService({sqlite:agentSupport.store.sqlite,userData:app.getPath('userData'),...(process.env.SMARTDD_CLI_HOME?{workspaceHome:scopedHome()}:{}),helper:{executable:join(browserRoot,binary.path),sha256:binary.sha256,processes:new MacProcessIdentityReader(app.isPackaged?join(process.resourcesPath,'native/willyou-process-identity'):join(app.getAppPath(),'out/native/willyou-process-identity'))},taskProject:id=>taskApplicationScope(agentSupport.store.sqlite,id),taskOwnerExists:id=>!!agentSupport.store.sqlite.prepare('SELECT 1 FROM tasks WHERE id=?').get(id),taskDirectory:id=>(agentSupport.store.sqlite.prepare('SELECT cwd FROM tasks WHERE id=?').get(id) as {cwd:string}|undefined)?.cwd??null,window:getMainWindow,ensureWindow:ensureMainWindow,scheduledRun:runId=>Boolean(agentWorkspace.store.scheduledOrigin(agentWorkspace.runs.active(runId)?.turnId)),changed:taskId=>{events.emit(browserChangedEvent,{taskId});browserLoginChanged?.(taskId);},accessChanged:()=>events.emit(browserAccessChangedEvent,{}),shortcut:(taskId,action)=>events.emit(browserShortcutEvent,{taskId,action})});
      }
      if(browser)observeMainShell(()=>{browser?.workspace.invalidateShell();browser?.presentation.invalidate();});
      browser?.attachOpenPresentation((scope,pageId)=>{
        const clientInputId=agentWorkspace.requests.browserPresentationInput(scope.taskId,scope.runId,scope.operationId);
        if(!clientInputId)return Promise.resolve('unavailable' as const);
        const intent={taskId:scope.taskId,pageId,operationId:scope.operationId,clientInputId};
        return browser!.presentation.request(intent,()=>events.emit(browserOpenPresentationEvent,intent));
      });
      browser?.attachScriptUpdates((taskId,executionId)=>events.emit(browserScriptChangedEvent,{taskId,executionId}));
      browser?.attachCheckpointUpdates((taskId,receipt)=>agentWorkspace.store.upsertItem({
        taskId,turnId:null,runId:null,nativeKey:`browser-checkpoint:${receipt.checkpointId}`,type:'notification',
        payload:{sourceKind:'browser_checkpoint',checkpoint:receipt},
      }));
      await browser?.reconcile();
      applications=new ApplicationService(agentSupport.store,{browser,openPluginUrl:url=>shell.openExternal(url),plugins:process.platform==='darwin'?{bundledZentao:app.isPackaged?join(process.resourcesPath,'plugins/zentao'):join(app.getAppPath(),'out/plugins/zentao'),runtime:{executable:process.execPath,readOnlyRoots:pluginHostReadOnlyRoots(app.getAppPath(),process.execPath),keychainRoots:[join(app.getPath('home'),'Library/Keychains'),'/Library/Keychains']}}:undefined,distributionRoot:app.isPackaged?join(process.resourcesPath,'capability-bundles'):join(app.getAppPath(),'out/capability-bundles'),secrets,projects,agentRuns:agentWorkspace.applicationRuns,agentSessionActive:id=>Boolean(agentWorkspace.runs.runForTask(id)??agentWorkspace.runs.closingForTask(id)),workspaceFiles:files,requireSender:event=>ptyAccess.requireSender(event),mailWorker:join(app.getAppPath(),'out/main/m10-mail-reader.js'),foxmailNative:app.isPackaged?join(process.resourcesPath,'native/willyou-foxmail'):join(app.getAppPath(),'out/native/willyou-foxmail'),changed:change=>{events.emit(applicationsChangedEvent,change);void agentWorkspace.requests.reconcile();if(change?.kind!=='plugin-runtime'&&change?.kind!=='plugin-approval')managedTasks?.syncSkillLibrary();}});

      await applications.recover();
      if(browser)installBrowserProjectDefaults(projects,applications.selections,()=>events.emit(applicationsChangedEvent,undefined));
      if(process.platform==='darwin'&&process.arch==='arm64'&&['ready','partial'].includes(agentSupport.status().state)){
        managedTasks=await ManagedTaskCapabilities.open(agentSupport,capabilities,applications,{hostInstanceId:agentHostIdentity.instanceId,helper:app.isPackaged?join(process.resourcesPath,'native/willyou-process-identity'):join(app.getAppPath(),'out/native/willyou-process-identity'),cliPath:app.isPackaged?join(process.resourcesPath,'native/willyou-app'):join(app.getAppPath(),'out/native/willyou-app'),skillLibraryHome:scopedHome(),cleanupUnattributable:app.isPackaged,stopPty:id=>ptys.kill(id)});
        agentWorkspace.attachBusiness(managedTasks);
        managedTasks.attachAgentTools(botHostTools);
        managedTasks.attachManagedRoleScope(taskId=>managedBoundary.isWorkOwnedTask(taskId));
        if(browser){
          agentWorkspace.attachBrowser(browser);
          const appService=applications;
          const capabilityRuns=managedTasks.runs;
          attachBrowserLoginRequests({browser,requests:agentWorkspace.requests,tasks:agentWorkspace.tasks,store:agentWorkspace.store,
            assertEnabled:projectId=>appService.selections.requireApplicationEnabled(projectId,'browser'),
            scriptScope:(record,runId,signal)=>{
              const run=capabilityRuns.assertActive(runId),projectId=run.run.projectId,taskId=record.row.task_id;
              const policy=()=>browserDigest(JSON.stringify(appService.selections.policyStamp(projectId,'browser')));
              const policyDigest=policy();
              const assertActive=()=>{
                const current=capabilityRuns.assertActive(runId);
                if(current.run.taskId!==taskId||current.run.projectId!==projectId||policy()!==policyDigest||
                  !current.snapshot.packages.some(item=>item.appId==='browser'&&item.allowedOperations.includes('browser.write')))
                  throw new Error('原浏览器测试的执行授权已变化');
                appService.selections.requireApplicationEnabled(projectId,'browser');
              };
              return{taskId,projectId,runId,operationId:record.row.operation_id,requestId:record.row.request_id,signal,runSignal:run.signal,
                assertActive,assertRetained:assertActive,policyDigest};
            }});
          browserLoginChanged=taskId=>agentWorkspace.requests.browserChanged(taskId);
          void agentWorkspace.requests.reconcile();
          for(const taskId of agentWorkspace.store.tasksWithQueue())browserLoginChanged(taskId);
        }
      }
    }
  } catch {console.warn('[applications] Local business recovery pending; check application diagnostics');}

  const voice = new VoiceService({
    adapter: new TypelessAdapter(app.isPackaged ? join(process.resourcesPath, 'native/smartdd-voice') : join(app.getAppPath(), 'out/native/smartdd-voice'),scopedHome()),
    settings: { get: () => settings.get('voice'), save: (value) => settings.update('voice', value) },
    shortcuts: globalShortcut,
    focused: () => Boolean(getMainWindow()?.isFocused()),
    ptyAlive: (id) => ptys.has(id),
    changed: () => events.emit(voiceStatusChangedEvent, undefined),
    globalError: (error) => {
      events.emit(voiceGlobalErrorEvent, error);
      if (getMainWindow()?.isFocused()) return;
      const chinese = settings.get('general').language === 'zh-CN';
      const notification = new Notification({ title: chinese ? 'WillYou 语音输入' : 'WillYou Voice Input', body: chinese ? voiceErrorsZh[error] : voiceErrorsEn[error] });
      notification.show();
    },
  });
  await voice.start();

  const rebuildMenu = () =>
    buildAppMenu(settings.get('general').language, {
      openSettings: () => void showMainWindow().then(() => events.emit(menuOpenSettingsEvent, undefined)),
      toggleLeftSidebar: () => events.emit(menuToggleLeftSidebarEvent, undefined),
    });

  const scheduleNotifications=new ScheduleNativeNotifications({
    create:options=>{if(!Notification.isSupported())throw new Error('系统通知不可用');return new Notification(options);},
    open:async target=>{await showMainWindow();events.emit(scheduleOpenEvent,target);},
    error:error=>console.warn('[schedule] native notification route failed',error instanceof Error?error.name:'Error'),
    // On macOS getHistory is authoritative for delivered native IDs. Only IDs
    // are used and only this presenter's own absent entries can be released.
    ...(process.platform==='darwin'?{history:async()=>new Set((await Notification.getHistory()).map(n=>n.id))}:{})
  });
  const schedules=new ScheduleService({agent:agentWorkspace,home:baseEnv().HOME??app.getPath('home'),userData:app.getPath('userData'),profile:agentWorkspace.scheduleProfile,changed:()=>events.emit(scheduleChangedEvent,undefined),notify:(notice,shown)=>scheduleNotifications.show(notice,shown)});
  registerRPCRouter(
    createRpcRouter({
      files,
      trustedRenderer: isMainRenderer,
      projectTransfer,
      voice,
      client,
      dbFile,
      settings,
      projects,
      botConfigurations,
      botDrafts,
      botTeams,
      botWorks,
      botPreparation,
      botGroup,
      botNativeProfiles,
      botLinks,
      botLaunches,
      botPlans,
      botExecution,
      botControls,
      botMemory,
      aiProfiles,
      agents,
      agentTools,
      providers,
      agentTransfer,
      health,
      capabilities,
      capabilityRegistry,
      onCapabilityChanged:()=>managedTasks?.syncSkillLibrary(),
      agentSupport,
      applications,
      browser,
      agentWorkspace,
      schedules,
      onProjectDeleted:browserOrphans,
      ptys,
      ptyAccess,
      baseEnv,
      onSettingChanged: (key) => {
        if (key === 'theme') applyNativeTheme(settings.get('theme'));
        if (key === 'general') rebuildMenu();
      },
    }),
    ipcMain
  );

  applyNativeTheme(settings.get('theme'));
  rebuildMenu();
  await createMainWindow();
  void agentWorkspace.runs.waitForPreviousRecoveries().then(()=>schedules.start());
  powerMonitor.on('resume',()=>schedules.tick('resume'));

  app.on('activate', () => void showMainWindow());

  let quitConfirmed = false, quitPending = false, quitCommitted = false;
  app.on('before-quit', (event) => {
    if (quitConfirmed) return;
    event.preventDefault();
    if (quitPending) return;
    // 新任务区正在工作或等待处理的任务也计入（复核 CR05）。
    const agentBusy = agentWorkspace.tasks.list().filter(t => t.status === 'working' || t.status === 'waiting').length;
    if (ptys.count > 0 || agentBusy > 0) {
      const running = [agentBusy && `${agentBusy} 个 Agent 任务`, ptys.count && `${ptys.count} 个手动终端`].filter(Boolean).join('和');
      const choice = dialog.showMessageBoxSync({
        type: 'warning',
        buttons: ['退出', '取消'],
        defaultId: 1,
        cancelId: 1,
        message: `有 ${running}正在运行`,
        detail: '退出 WillYou 会结束这些运行。重新打开后可在侧栏中查看任务和历史。',
      });
      if (choice !== 0) {
        return;
      }
    }
    quitPending = true;
    schedules.pauseClaims();
    void (async () => {
      const win = getMainWindow(), contents = getMainWindowContents();
      if (win && contents) {
        const frame = contents.mainFrame;
        const owner = `${contents.id}:${frame.processId}:${frame.routingId}`;
        const send = (request: FileCloseRequest) => {
          if (contents.isDestroyed() || contents.mainFrame !== frame) throw new Error('原文件界面已经关闭');
          contents.send(fileCloseEvent.name, request);
        };
        const resume = () => { try { send({ id: '', action: 'resume' }); } catch { /* Original renderer is gone. */ } };
        let reply = await files.closer.request(owner, 'save', send);
        if (!reply.ready) {
          const choice = await dialog.showMessageBox(win, {
            type: 'warning', buttons: ['继续查看', '放弃修改并退出'], defaultId: 0, cancelId: 0,
            message: '部分文件尚未保存',
            detail: `${reply.failures.slice(0, 8).map((failure) => `${failure.name}\n${failure.message}`).join('\n\n')}\n\n放弃只结束当前编辑；存在版本冲突的恢复材料会保留。`,
          });
          if (choice.response !== 1) { resume(); return; }
          reply = await files.closer.request(owner, 'discard', send);
          if (!reply.ready) {
            await dialog.showMessageBox(win, { type: 'warning', buttons: ['继续查看'], message: '未能确认放弃修改', detail: reply.failures.slice(0, 8).map((failure) => failure.message).join('\n') });
            resume(); return;
          }
        }
        // Await the renderer's unload permission, too. Sending without an ack
        // can race Chromium's beforeunload and strand a confirmed quit.
        const commit = await files.closer.request(owner, 'commit', send);
        if (!commit.ready) { resume(); return; }
      }
      // 退出已确认（含未保存文件的选择）后，才关闭新任务的 Agent 运行与手动终端，并等其收口再关数据库（复核 CR05）。
      quitCommitted = true; botDrafts.close(); beginAppShutdown();scheduleNotifications.dispose();
      await schedules.stop();
      await botNativeProfiles.close();
      await agentWorkspace.closeAll().catch(() => {});
      await botHostRuntime.close();
      botGroupConversations.close();
      ptys.killAll();
      // Keep read-only native evidence and storage available until owned run
      // shutdown has drained. Revocation itself still happens immediately.
      try { await managedTasks?.dispose(); } finally { await applications?.dispose(); }
      // Wait for native subscription jobs before Electron tears down their N-API environment.
      await files.watcher.dispose({ shutdown: true });
      quitConfirmed = true; markAppQuitting(); app.quit();
    })().catch((error) => {
      if(quitCommitted){
        // Confirmation already committed: do not restart a partially disposed scheduler/host.
        console.error('[shutdown] confirmed teardown failed',error);
        dialog.showErrorBox('退出清理未完成',rpcErrorMessage(error));
        quitConfirmed=true;markAppQuitting();app.quit();
      }else{
        getMainWindowContents()?.send(fileCloseEvent.name,{id:'',action:'resume'});
        dialog.showErrorBox('文件保存确认未完成',rpcErrorMessage(error));
      }
    }).finally(()=>{quitPending=false;if(!quitCommitted)schedules.resumeClaims();});
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  app.on('will-quit', () => {
    files.tex.dispose();
    files.office.dispose();
    files.pptx.dispose();
    files.officePages.dispose();
    diagrams.dispose();
    files.searcher.dispose();
    fileBroker.dispose();
    projectTransfer.disposeAll();
    voice.dispose();
    ptys.killAll();
    capabilities.dispose();
    client.close();
  });
}

if (!embeddedNodeModeRejected) main().catch((e) => {
  console.error(e);
  app.exit(1);
});
