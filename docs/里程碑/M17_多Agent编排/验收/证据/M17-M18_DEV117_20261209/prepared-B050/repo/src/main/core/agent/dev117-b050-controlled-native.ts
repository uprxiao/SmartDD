/** DEV117 B050 private callback PREPARATION ONLY. No autonomous runner.
 * Requires coordinator's separately armed, loopback-only controlled transport
 * after genuine qualification in this same host; never external model evidence.
 * All tool actions originate from actual native SDK; no direct HostTools call
 * from the fixture, fake proof, credential read, or production change. */
import assert from 'node:assert/strict';
import type Database from 'better-sqlite3';
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,lstatSync,realpathSync,readdirSync,existsSync} from 'node:fs';
import {join,dirname,relative,isAbsolute,sep} from 'node:path';
import type {AppDb} from '../../db/client';
import type {SecretsStore} from '../../secrets';
import type {ProjectService} from '../projects/project-service';
import type {CapabilityService} from '../capabilities/capability-service';
import type {AgentService} from '../ai/agent-service';
import type {ProviderService} from '../ai/provider-service';
import type {AgentWorkspace} from './wiring';
import type {ResourceStore} from '../applications/resource-store';
import type {ProcessIdentityReader} from '../applications/process-identity';
import type {BotNativeProfileTarget} from '@shared/bot-native-profile';
import type {NativeProfileQualificationService} from '../bots/native-profile-qualification';
import {AgentSupportService} from '../applications/agent-support-service';
import {ApplicationService} from '../applications/application-service';
import {ManagedTaskCapabilities} from '../applications/task-capability-launcher';
import {CapabilityRegistryService} from '../capabilities/capability-registry';
import {BotConfigurationService} from '../bots/configuration-service';
import {BotTeamService} from '../bots/team-service';
import {BotWorkService} from '../bots/work-service';
import {BotActorService} from '../bots/actor-service';
import {BotPlanService} from '../bots/plan-service';
import {BotContentStore} from '../bots/content-store';
import {BotArtifactRepository} from '../bots/artifact-repository';
import {BotAttemptService} from '../bots/attempt-service';
import {BotArtifactService} from '../bots/artifact-service';
import {BotEvidenceService} from '../bots/evidence-service';
import {BotQualityService} from '../bots/quality-service';
import {BotBudgetService} from '../bots/budget-service';
import {BotResultService} from '../bots/result-service';
import {BotPrivateLeadWorkspace} from '../bots/private-lead-workspace';
import {BotPrivateWorkspaceService} from '../bots/private-workspace';
import {BotProjectSnapshotInputs} from '../bots/project-snapshot-inputs';
import {DocumentEvidenceAuthority} from '../bots/document-evidence-authority';
import {NativeDocumentWorkRuntime} from '../bots/native-document-work';
import {BotNativeQualification} from '../bots/native-qualification';
import {OfficialBotMethods} from '../bots/official-methods';
import {M14GitInputAuthority} from '../bots/m14-git-input-authority';
import {M14GitArtifactAuthority} from '../bots/m14-git-artifact-authority';
import {M14EvidenceAuthority,composeM14Evidence} from '../bots/m14-evidence-authority';
import {M14ManagedTurnBudget,originalM14TurnTerminal} from '../bots/m14-budget-authority';
import {BotPreparationService} from '../bots/preparation-service';
import {M14BotResourceAuthority} from '../bots/m14-resource-authority';
import {BotAdmissionService} from '../bots/admission-service';
import {BotGroupConversationService} from '../bots/group-conversation';
import {M14AttemptLifecycleAuthority} from '../bots/m14-attempt-lifecycle-authority';
import {M14ResultAuthority} from '../bots/m14-result-authority';
import {M14TerminalResultConsumerAuthority} from '../bots/m14-terminal-result-consumer';
import {BotContextRuntime} from '../bots/context-runtime';
import {BotMemoryRuntimeAuthority} from '../bots/memory-runtime-authority';
import {BotMemoryService} from '../bots/memory-service';
import {BotHostWorkRuntime} from '../bots/work-runtime';
import {BotHostTools,managedHostToolNames} from '../bots/host-tools';
import {BotWorkControl} from '../bots/work-control';
import {BotLaunchService} from '../bots/launch-service';
import {isPersistedWorkOwnedTask,type ManagedWorkBoundary} from './managed-work-boundary';
import {workspaceCleanupHold} from '../bots/workspace-cleanup-journal';
import {botPlanDocumentSchema} from '@shared/bot-plan';
import {createBotMemoryController} from '../bots/memory-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import type {IpcMainInvokeEvent} from 'electron';
import type {QualificationFixtureContext} from './dev117-qualification-fixture';
import {canonicalJson} from '../applications/manifest';

export const b050Fixture = Object.freeze({
 identity:'DEV117-B050-physical-controlled-native-read',
 projectName:'DEV117 B050 独立合成记忆项目',
 teamName:'DEV117 B050 独立三成员团队',
 policyText:'B050 本轮合成登记规则：纸盒编号须由本轮明确确认；此记忆不授予执行、文件或外部权限。',
 policyTitle:'B050 独立合成登记规则',
 workTitle:'DEV117 B050 独立当前团队记忆读取',
 requirement:'仅在本次全新独立合成 Work 中，核对用户明确发布的合成登记规则当前版本。此次验收只读取，不实际形成文档或交付。不得读取其他成员私有记忆，不访问项目或外部，不执行命令、应用、Skill 或方法。',
 acceptance:'预定私有文档核对规则名称；本次实验止于读取验证，不允许提交、冒称交付。',
 instruction:'仅列举本当前成员获准的记忆，再读取本轮用户已明确发布的当前合成登记规则一次。不得写入、提议、审批、改版、读取其他成员、原项目或外部。不交付本次实验。',
 limits:'仅本次自造登记规则。禁止外部工具、项目/文件读写、执行代码、命令、应用、Skill、其他记忆及交付；遇未知停原键。'
});
const readCycle='每次实际 Work 效果前按 wy_work_context 当前 required 清单，逐页 wy_work_input 当前资料；仅本原授权完整收据可复用。不得猜标识或摘要。';
const mkRole=(key:string,name:string,task:string)=>({
 name,description:'本轮独立合成只读记忆验收',
 soul:'WY-DEV117-B050-'+key+'。'+task,scope:b050Fixture.limits,sop:readCycle+'\n'+task});
const leadRole=mkRole('L','B050 合成负责人','准备准确的一节点私有文档计划，由 B 承担。受理后按真实当前资料准备唯一尝试并派发；此实验不要求实际文档交付。');
const authorRole=mkRole('A','B050 合成原作者','本次只为用户创建原合成记忆及建议的非验收前置成员，不发行原生任务。');
const readerRole=mkRole('B','B050 合成普通读取成员',b050Fixture.instruction);
export const b050ExpectedHostTools=Object.freeze([...managedHostToolNames]);
export type B050SharedHost=QualificationFixtureContext & {support?:AgentSupportService};
type Phase='preparation'|'launch-preflight'|'work-execution'|'test-cancel'|'closed-observation';
export interface B050Options{
 /** Coordinator MUST establish a separate strictly local deterministic
  * carrier, with exact real scope/role and no external forwarding, first.
  * The callback does NOT own transport or the qualification guard. */
 assertControlledCarrierScope():void;
 armStage(stage:Phase,facts:Readonly<Record<string,unknown>>):Promise<void>;
 observeNativeWitness(facts:Readonly<Record<string,unknown>>):void;
 observeHostCatalog(facts:Readonly<Record<string,unknown>>):void;
 observeHostCall(facts:Readonly<Record<string,unknown>>):void;
 /** Must wait for exact actual local SDK follow-up tool_result consumption
  * correlated to original persisted native receipt. No receipt synthesis. */
 awaitActualNativeConsumption(facts:Readonly<Record<string,unknown>>):Promise<void>;
 mailWorkerPath:string;foxmailNativePath?:string;waitPreparationMs?:number;waitExecutionMs?:number;
}
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
function within(root:string,path:string){const r=relative(root,path);return r!==''&&!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep);}
function privateDir(path:string){
 assert.equal(realpathSync(path),path);const s=lstatSync(path);
 assert(s.isDirectory()&&!s.isSymbolicLink()&&!(s.mode&0o077),'canonical private directory required');
}
async function awaitFact<T>(label:string,ms:number,read:()=>T|null,guard:()=>void):Promise<T>{
 assert(Number.isFinite(ms)&&ms>0&&ms<=900_000);const deadline=Date.now()+ms;
 for(;;){guard();const r=read();if(r!==null)return r;if(Date.now()>=deadline)throw Error(label+': bounded original receipt wait ended; no repeat');await new Promise(r=>setTimeout(r,200));}
}
/** Real product composition; only normal user/service input at layer I.
 * Model actions must originate from the actual bound native host bridge. */
export async function runB050ControlledNativeRead(h:B050SharedHost,opts:B050Options){
 assert(opts&&typeof opts.armStage==='function'&&typeof opts.observeNativeWitness==='function'&&typeof opts.observeHostCatalog==='function'&&typeof opts.observeHostCall==='function'&&typeof opts.assertControlledCarrierScope==='function'&&typeof opts.awaitActualNativeConsumption==='function');
 assert(typeof h.deferAfterWorkspaceClose==='function');
 const {sqlite,db,secrets,projects,capabilities,workspace,agents,resources,profileService,target,hostIdentity,processes,userData,runRoot}=h;
 assert(h.cfg.mode==='live'&&runRoot.startsWith('/private/tmp/willyou-dev117-native-contract.WftDEX/'));privateDir(runRoot);privateDir(userData);assert(within(runRoot,userData));
 assert.equal(workspace.store.sqlite,sqlite);assert.equal(resources.sqlite,sqlite);assert(within(userData,resources.root));
 assert.equal(process.pid,hostIdentity.pid);assert(hostIdentity.startedAt&&processes.state({pid:hostIdentity.pid,startedAt:hostIdentity.startedAt})==='running');
 const count=(sql:string,...args:unknown[])=>Number(sqlite.prepare(sql).pluck().get(...args));
 for(const table of ['bot_works','bot_work_runs','bot_execution_attempts','bot_admissions','bot_budget_operations','agent_tasks','agent_turns','agent_delegations'])
  assert.equal(count('SELECT COUNT(*) FROM '+table),0,'nonempty isolated business '+table);
 assert.equal(workspace.terminals,undefined,'no PTY subsystem in this host-only fixture');
 const originalProof=profileService.profileProof(target);
 assert(originalProof&&originalProof.driverId==='claude-sdk'&&originalProof.tier==='ask');
 assert(target.model==='claude-opus-5-5'&&target.effort==='high');
 assert.deepEqual(h.qualificationReceipt,originalProof,'same actual profileProof object');
 const initialStatus=profileService.status(target);assert(initialStatus.state==='verified'&&initialStatus.requestId===originalProof.id&&initialStatus.proofDigest===originalProof.digest);
 let observedWitnessFailure:string|null=null;let activePhase:Phase|null=null;
 let leadId:string|null=null,authorId:string|null=null,readerId:string|null=null;
 const current=()=>{opts.assertControlledCarrierScope();assert(observedWitnessFailure===null,'actual witness observer failed; no further intent');const status=profileService.status(target),proof=profileService.profileProof(target);
  assert(status.state==='verified'&&status.requestId===originalProof.id&&status.proofDigest===originalProof.digest);assert.deepEqual(proof,originalProof);};
 current();
 const support=h.support??new AgentSupportService(resources,capabilities,h.capabilityBundlesPath);assert.equal(support.store,resources);
 if(!h.support)await support.initialize();assert(['ready','partial'].includes(support.status().state));
 const registry=new CapabilityRegistryService(db,()=>[]); // no method source authorized
 const methods=new OfficialBotMethods(sqlite,userData);
 const bots=new BotConfigurationService(sqlite,join(userData,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const works=new BotWorkService(sqlite,join(userData,'bot-work-content'),{assertProjectWritable:id=>workspace.projectResources.assertProjectWritable(id)});
 const teams=new BotTeamService(bots,Date.now,id=>workspace.projectResources.assertProjectWritable(id),works.clock);
 const actors=new BotActorService(works,teams,actor=>{const run=workspace.runs.active(actor.runId);return !!run&&!run.closing&&!run.userStop&&run.taskId===actor.taskId&&run.turnId===actor.turnId&&run.bindingId===actor.nativeBindingId&&run.generation===actor.generation;});
 const plans=new BotPlanService(works,teams,actors,Date.now,methods);
 const content=new BotContentStore(sqlite,join(userData,'bot-work-content')),artifacts=new BotArtifactRepository(sqlite,content,plans);
 const attempts=new BotAttemptService(works,actors,plans,content,artifacts,undefined,Date.now,workspace.store);
 const gitInputs=new M14GitInputAuthority({store:workspace.store,attempts,artifacts,plans});attempts.attachGitInputs(gitInputs);
 const artifactService=new BotArtifactService(attempts,artifacts,new M14GitArtifactAuthority(workspace.store));artifactService.attachGitInputs((row,proof)=>gitInputs.verifyCandidate(row,proof));
 const evidence=new BotEvidenceService(attempts,artifacts);evidence.attachDeferredMissing((row,t,paths)=>gitInputs.verifyMissing(row,t,paths));
 const quality=new BotQualityService(attempts,artifacts,evidence,actors,plans);
 const budget=new BotBudgetService(works,new M14ManagedTurnBudget(workspace.store));
 const privateLeads=new BotPrivateLeadWorkspace(join(userData,'bot-private-leads'),workspace.store);
 const privateWorkspaces=new BotPrivateWorkspaceService(join(userData,'bot-private-attempts'),sqlite,attempts,plans);
 const documentEvidence=new DocumentEvidenceAuthority({attempts,plans,actors,artifacts});
 const documentNative=new NativeDocumentWorkRuntime({store:workspace.store,runs:workspace.runs,works,teams,actors,plans,attempts,methods,budget,profiles:profileService,privateLeads,privateWorkspaces,projectInputs:new BotProjectSnapshotInputs(),businessBusy:id=>workspace.delegations.businessBusy(id),documentEvidence});
 const native=new BotNativeQualification({agents,registry,methods,plans,budget,subscriptionBinding:workspace.currentSubscriptionBinding},documentNative,profileService.group);
 evidence.attachAuthority(composeM14Evidence(new M14EvidenceAuthority(workspace.store),native.evidence));
 const preparation=new BotPreparationService({store:workspace.store,tasks:workspace.tasks,works,teams,actors,privateLeads},native.preparation);
 const authority=new M14BotResourceAuthority(workspace.store,workspace.delegations.queue,native.resources,()=>workspace.terminals?.activeDirectories()??[],input=>gitInputs.admission(input));
 const admissions=new BotAdmissionService(workspace.store,workspace.delegations.queue,actors,plans,attempts,quality,budget,hostIdentity.instanceId,authority);
 const groups=new BotGroupConversationService({store:workspace.store,tasks:workspace.tasks,runs:workspace.runs,teams,works,root:join(userData,'bot-group-conversations'),ownerEpoch:hostIdentity.instanceId,earlierWorkReady:(id,seq)=>admissions.hasEarlierReady(id,seq)},native.group);
 admissions.attachGroupQueue((id,seq)=>groups.earlierReady(id,seq));
 const lifecycle=new M14AttemptLifecycleAuthority(workspace.store,workspace.delegations.queue,admissions);
 const results=new BotResultService(works,attempts,new M14ResultAuthority(workspace.store,new M14TerminalResultConsumerAuthority(workspace.store,lifecycle).verify));
 quality.attachMissingOutputResults(results);
 const runtime=new BotContextRuntime({store:workspace.store,runs:workspace.runs,actors,teams,works,plans,attempts,artifacts,admissions,officialMethods:methods,quality,lifecycle,privateWorkspaces,privateLeads},native.context);
 const memoryAuthority=new BotMemoryRuntimeAuthority({actors,runtime,plans,artifacts,attempts,evidence,quality});
 const memory=new BotMemoryService(sqlite,join(userData,'bot-memory-content'),memoryAuthority);
 attempts.attachAuthority(runtime);
 const hostRuntime=new BotHostWorkRuntime({store:workspace.store,runs:workspace.runs,tasks:workspace.tasks,delegations:workspace.delegations,plans,admissions,attempts,budget,quality,results,memory,memoryAuthority},native.control);
 const hostTools=new BotHostTools({actors,runs:workspace.runs,runtime,plans,attempts,artifacts:artifactService,evidence,quality,results,delegations:workspace.delegations,memory,workRuntime:hostRuntime,groups,privateWorkspaces,documentEvidence});
 const control=new BotWorkControl(works,plans,admissions,quality,hostRuntime);hostRuntime.attachControl(control);control.attachDecisionListener(receipt=>hostRuntime.decision(receipt));
 workspace.runs.attachManagedContextInvalidation(({taskId,runId,turnId,event})=>{
  const owned=groups.owns(taskId),gate=owned?groups.context:runtime.context;
  try{const id=owned?groups.identity(taskId,runId,turnId):runtime.identity({taskId,runId,turnId});
   if(id.nativeSessionId!==event.nativeSessionId||id.nativeTurnId!==event.nativeTurnId)throw Error('original managed compact identity mismatch');
   if(!gate.invalidate(id,'known-native-event',event.nativeEventKey))gate.forgetRun(runId);
  }catch(error){gate.forgetRun(runId);throw error;}
 });
 const unsub=workspace.store.subscribe(event=>{
  if(event.type==='run.ended'){const id=(event.payload as {runId?:string}).runId;if(id)runtime.context.forgetRun(id);}
  if(!['managed_context.launch_observed','turn.dispatching'].includes(event.type))return;
  try{
   assert(activePhase==='preparation'||activePhase==='work-execution','native event outside the actual allowed phase');
   const ev=event.payload as {runId?:string;turnId?:string};assert(ev.runId);
   const run=workspace.runs.active(ev.runId),task=workspace.store.task(event.taskId),owned=actors.hostBindingForTask(event.taskId);
   assert(run&&task&&owned&&run.taskId===event.taskId&&run.managedContext&&run.managedLaunch&&run.managedEffectiveLaunch);
   assert(owned.binding.phase==='preparation'||owned.binding.phase==='accepted');
   assert.equal(run.managedLaunch.profileId,target.profileId);assert.equal(run.managedLaunch.model,target.model);assert.equal(run.managedLaunch.effort,target.effort);
   assert.equal(run.managedLaunch.profileRuntimeFingerprint,originalProof.runtimeFingerprint);
   assert.equal(run.managedContext.capability.proofId,originalProof.id);assert.equal(run.managedContext.capability.proofDigest,originalProof.digest);
   assert(leadId&&readerId&&authorId);
   const memberId=owned.binding.instance_id;
   assert(memberId===leadId||activePhase==='work-execution'&&memberId===readerId,'scope only L or accepted B');
   assert(memberId!==authorId);
   assert.equal(run.managedLaunch.cwd.path,task.cwd);
   assert(within(join(userData,memberId===leadId?'bot-private-leads':'bot-private-attempts'),task.cwd));
   const sc=run.managedContext.spec;assert.equal(sha(sc.instructions),sc.payloadDigest);
   const turn=ev.turnId?workspace.store.inputForTurn(ev.turnId):null;
   if(event.type==='turn.dispatching'){assert(turn&&turn.task_id===event.taskId&&turn.run_id===run.runId&&turn.status==='dispatching');}
   // Only already committed production facts. The observer deliberately
   // cannot call an effect or manufacture a profile/capability proof.
   let acceptedInput:Record<string,unknown>|null=null;
   if(turn){
    const original=JSON.parse(turn.input_ref) as {text?:unknown};assert(typeof original.text==='string');
    acceptedInput={turnId:turn.turn_id,clientInputId:turn.client_input_id,sourceKind:turn.source_kind,
      textDigest:sha(original.text),textBytes:Buffer.byteLength(original.text,'utf8'),status:turn.status};
   }
   opts.observeNativeWitness({schema:1,phase:activePhase,eventType:event.type,eventSeq:event.seq,
    workId:owned.binding.work_id,workRunId:owned.binding.work_run_id,phaseBinding:owned.binding.phase,
    actorBindingId:owned.binding.id,memberId:owned.binding.instance_id,memberRevisionId:owned.binding.instance_revision_id,
    taskId:run.taskId,runId:run.runId,bindingId:run.bindingId,generation:run.generation,
    cwd:run.managedLaunch.cwd,stateRoot:run.managedLaunch.stateRoot,
    driverId:run.driverId,model:run.managedLaunch.model,effort:run.managedLaunch.effort,
    payloadDigest:sc.payloadDigest,roleBundleDigest:sc.roleBundleDigest,staticPayloadBytes:Buffer.byteLength(sc.instructions,'utf8'),
    configurationDigest:run.managedLaunch.configurationDigest,effectiveConfigurationDigest:run.managedEffectiveLaunch.effectiveConfigurationDigest,
    qualificationProofId:originalProof.id,qualificationProofDigest:originalProof.digest,
    rolePrefix:'## SOUL\n'+(memberId===leadId?leadRole.soul:readerRole.soul),acceptedInput});
  }catch{observedWitnessFailure='native event identity or safe witness callback rejected';}
 });
 // The same production cleanup journal read guard; no cleanup command.
 const cleanupHold=(path:string)=>{try{return workspaceCleanupHold(sqlite,realpathSync(path));}catch{return workspaceCleanupHold(sqlite,path);}};
 const boundary:ManagedWorkBoundary={
  isManagedTask:id=>actors.isManagedTask(id)||groups.owns(id),isWorkOwnedTask:id=>isPersistedWorkOwnedTask(sqlite,id),
  claim:(id,turn)=>groups.owns(id)?groups.claim(id,turn):admissions.tryClaim(id,turn).granted,
  hasCurrentClaim:id=>groups.owns(id)?groups.hasCurrentClaim(id):admissions.hasCurrentClaim(id),
  canWakeRearmedOriginal:(id,turn,decision)=>!groups.owns(id)&&admissions.canWakeRearmedOriginal(id,turn,decision),
  readOnlyTask:id=>groups.owns(id)||documentNative.isPrivateTask(id),
  nativeText:(id,turn)=>groups.owns(id)?groups.nativeText(id,turn):undefined,
  contextForLaunch:(id,exec,obs)=>groups.owns(id)?groups.contextForLaunch(id,exec,obs):runtime.contextForLaunch(id,exec,obs),
  conflictsWithIdentity:(id,identity)=>{const m=/^(.*):(\d+):(\d+)$/.exec(identity);return !m||cleanupHold(m[1])||admissions.conflictsWithIdentity(id,identity);},
  workspaceCleanupBlocked:cleanupHold,
  beforeNativeIssue:(id,turn,run,choice)=>{if(groups.owns(id))return groups.beforeNativeIssue(id,turn,run,choice);
   if(!runtime.verifyIssue(id,run))throw Error('original Work actual native source/profile no longer current');return admissions.beforeNativeIssue(id,turn,run,choice);}
 };
 workspace.tasks.attachManagedWork(boundary);workspace.delegations.attachManagedWork(boundary);
 workspace.diffs.attachWorkspaceHold(cleanupHold);projects.attachWorkspaceCleanupHold(cleanupHold);
 groups.recover();control.recoverAtStartup();hostRuntime.recover();
 const launches=new BotLaunchService(works,teams,native.launch);launches.attachAcceptedListener(id=>hostRuntime.accepted(id));
 let managed:ManagedTaskCapabilities|undefined;let applications:ApplicationService|undefined;
 h.deferAfterWorkspaceClose(async()=>{await hostRuntime.close();groups.close();unsub();if(managed)await managed.dispose();if(applications)await applications.dispose();});
 assert(existsSync(h.helperPath)&&existsSync(h.capabilityBundlesPath)&&existsSync(opts.mailWorkerPath));
 const foxmail=opts.foxmailNativePath??join(dirname(h.helperPath),'willyou-foxmail');assert(existsSync(foxmail));
 // No renderer, plugin, browser, application CLI, terminal or mail operation.
 // Unknown senders deny. The actual bridge's peer identity is not replaced.
 applications=new ApplicationService(resources,{distributionRoot:h.capabilityBundlesPath,secrets,projects,agentRuns:workspace.applicationRuns,
  agentSessionActive:id=>Boolean(workspace.runs.runForTask(id)??workspace.runs.closingForTask(id)),processes,
  requireSender:()=>{throw Error('no renderer/application authorization in this host-only I');},mailWorker:opts.mailWorkerPath,foxmailNative:foxmail});
 await applications.recover();
 managed=await ManagedTaskCapabilities.open(support,capabilities,applications,{hostInstanceId:hostIdentity.instanceId,helper:h.helperPath,processes,stopPty:()=>{/* no PTY subsystem existed or was authorized */}});
 workspace.attachBusiness(managed);
 // Actual published catalogue remains unchanged; the private test observer
 // is a restrictive fixture guard only. Never grant or synthesize authority.
 let hostCallOrdinal=0;const pendingTasks=new Set<string>();
 let plannedSubmit:unknown=null;
 let preparedAttemptId:string|null=null;
 let dispatched=false;
 let approvedRead:Readonly<{id:string;revisionId:string;digest:string}>|null=null;
 let exactRevision:unknown=null;
 let privateSourceId:string|null=null;
 let readerCatalog:Readonly<{callOrdinal:number;actor:Record<string,unknown>;resultDigest:string}>|null=null;
 let readerReceipt:Readonly<{callOrdinal:number;actor:Record<string,unknown>;argsDigest:string;resultDigest:string;resultBytes:number}>|null=null;
 const observationIdentity=(taskId:string,runId:string)=>{
  current();const run=workspace.runs.active(runId),owned=actors.hostBindingForTask(taskId);
  assert((activePhase==='preparation'||activePhase==='work-execution')&&run&&owned&&run.taskId===taskId&&!run.closing);
  assert(owned.binding.phase==='preparation'||owned.binding.phase==='accepted');
  assert(run.managedContext?.capability.proofId===originalProof.id&&run.managedContext.capability.proofDigest===originalProof.digest);
  assert(run.managedLaunch?.profileId===target.profileId&&run.managedLaunch.model===target.model&&run.managedLaunch.effort===target.effort);
  assert(run.managedLaunch.profileRuntimeFingerprint===originalProof.runtimeFingerprint);
  assert(owned.binding.instance_id===leadId||activePhase==='work-execution'&&owned.binding.instance_id===readerId);
  assert(owned.binding.instance_id!==authorId);
  return {schema:1,phase:activePhase,workId:owned.binding.work_id,workRunId:owned.binding.work_run_id,
    actorBindingId:owned.binding.id,memberId:owned.binding.instance_id,memberRevisionId:owned.binding.instance_revision_id,
    taskId,runId,bindingId:run.bindingId,generation:run.generation,turnId:run.turnId,
    qualificationProofId:originalProof.id,qualificationProofDigest:originalProof.digest};
 };
 const contextReadTools=new Set(['wy_work_context','wy_work_input','wy_work_reuse_input']);
 managed.attachAgentTools({
  list(context){
   const id=observationIdentity(context.run.taskId,context.run.runId);
   const result=hostTools.list(context);
   assert.deepEqual(result.map(t=>t.name),b050ExpectedHostTools);
   opts.observeHostCatalog({...id,tools:result.map(t=>({
      name:t.name,descriptionDigest:sha(t.description),inputSchemaDigest:sha(canonicalJson(t.inputSchema)),
      outputSchemaDigest:sha(canonicalJson(t.outputSchema)),annotationsDigest:sha(canonicalJson(t.annotations)),
      contractMajor:t.contractMajor}))});
   return result;
  },
  async call(context,name,args,signal){
   const id=observationIdentity(context.run.taskId,context.run.runId);
   assert(id.turnId);assert(b050ExpectedHostTools.includes(name));
   const isReader=id.memberId===readerId, actor=actors.resolve({taskId:id.taskId,runId:id.runId,turnId:id.turnId});
   assert.equal(actor.memberId,id.memberId);assert.equal(actor.nativeBindingId,id.bindingId);assert.equal(actor.generation,id.generation);
   assert(actor.nativeSessionId&&actor.nativeTurnId);
   const persisted=workspace.store.run(id.runId);
   assert(persisted&&Number.isInteger(persisted.pid)&&persisted.pid>0&&typeof persisted.process_started_at==='string');
   assert.equal(processes.state({pid:persisted.pid,startedAt:persisted.process_started_at}),'running');
   const physicalActor={...actor,pid:persisted.pid,processStartedAt:persisted.process_started_at};
   if(isReader){
    assert(activePhase==='work-execution'&&actor.phase==='accepted'&&actor.nodeKey==='one'&&approvedRead);
    assert(name==='wy_work_memory_catalog'||name==='wy_work_memory_read','B only actual catalog/read');
    if(name==='wy_work_memory_catalog'){assert(readerCatalog===null&&readerReceipt===null);assert.deepEqual(args,{});}
    if(name==='wy_work_memory_read'){
     assert(readerCatalog&&readerReceipt===null);assert.deepEqual(args,approvedRead);
     assert.deepEqual(readerCatalog.actor,physicalActor);
    }
   }else{
    assert(id.memberId===leadId);
    if(activePhase==='preparation'){
     assert(contextReadTools.has(name)||name==='wy_work_submit_plan','L preparation only current reads and exact plan');
     if(name==='wy_work_submit_plan')assert.deepEqual(args,plannedSubmit);
    }else{
     assert(contextReadTools.has(name)||name==='wy_work_prepare_attempt'||name==='wy_work_dispatch','L only current reads/one dispatch');
     if(name==='wy_work_prepare_attempt'){assert(preparedAttemptId===null);assert.deepEqual(args,{node:{itemId:'one'},instruction:b050Fixture.instruction});}
     if(name==='wy_work_dispatch'){assert(preparedAttemptId&&!dispatched);assert.deepEqual(args,{attemptId:preparedAttemptId});}
    }
   }
   const witness={...id,nativeActor:physicalActor,callOrdinal:++hostCallOrdinal,name,argsDigest:sha(canonicalJson(args))};
   assert(!pendingTasks.has(id.taskId),'single in-flight call per actor');pendingTasks.add(id.taskId);
   try{
    opts.observeHostCall({...witness,state:'entered'});
    const result=await hostTools.call(context,name,args,signal);
    const serialized=canonicalJson(result),resultDigest=sha(serialized),resultBytes=Buffer.byteLength(serialized,'utf8');
    if(isReader&&name==='wy_work_memory_catalog'){
     assert(approvedRead&&privateSourceId);assert.deepEqual(result,{entries:[{...approvedRead,owner:{kind:'team'},title:b050Fixture.policyTitle,category:'policy'}]});
     assert(approvedRead.id!==privateSourceId);
     readerCatalog={callOrdinal:witness.callOrdinal,actor:physicalActor,resultDigest};
    }
    if(isReader&&name==='wy_work_memory_read'){
     assert(exactRevision!==null&&approvedRead);assert.deepEqual(result,exactRevision);
     const exact=result as {memory:{markdown:string}};
     assert.equal(exact.memory.markdown,b050Fixture.policyText);
     assert.equal(Buffer.byteLength(exact.memory.markdown,'utf8'),122);
     readerReceipt={callOrdinal:witness.callOrdinal,actor:physicalActor,argsDigest:witness.argsDigest,resultDigest,resultBytes};
    }
    if(name==='wy_work_prepare_attempt'){
     const r=result as {id?:string};assert(typeof r.id==='string'&&r.id);preparedAttemptId=r.id;
    }
    if(name==='wy_work_dispatch'){dispatched=true;}
    opts.observeHostCall({...witness,state:'returned',resultDigest,resultBytes});
    return result;
   }catch(error){
    observedWitnessFailure='original actual host result rejected/unknown; no further intent';
    opts.observeHostCall({...witness,state:'failed'});throw error;
   }finally{pendingTasks.delete(id.taskId);}
  }
 });
 managed.attachManagedRoleScope(id=>boundary.isWorkOwnedTask(id));
 current();
 // Non-tested synthetic preconditions only. No fabricated verified-work
 // record, native A proposal or real Electron/UI action is claimed here.
 assert.equal(count('SELECT COUNT(*) FROM bot_memory_revisions'),0);
 const dir=join(runRoot,'b050-empty-project-'+randomUUID());mkdirSync(dir,{mode:0o700});privateDir(dir);assert.deepEqual(readdirSync(dir),[]);
 const project=projects.createProject({name:b050Fixture.projectName,aliases:[],description:'Independent inert synthetic memory; no real files',rulesPath:null},[{label:'empty private project',path:dir}]);
 assert.equal(project.dirs.length,1);
 const template=(key:string,role:ReturnType<typeof mkRole>)=>bots.createTemplate({config:{...role,avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:['b050-'+key],model:target,skills:[]}});
 const l=template('lead',leadRole),a=template('author',authorRole),b=template('reader',readerRole);
 const slots=[l,a,b].map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 const team=teams.createTeam({projectId:project.id,name:b050Fixture.teamName,source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 assert.equal(team.members.length,3);
 const member=(key:string)=>{const m=team.members.find(m=>m.revision.config.roleKeys[0]==='b050-'+key);assert(m);return m;};
 const lead=member('lead'),author=member('author'),reader=member('reader');
 leadId=lead.id;authorId=author.id;readerId=reader.id;
 assert.equal(new Set([leadId,authorId,readerId]).size,3);assert.equal(team.leadInstanceId,lead.id);
 for(const m of [lead,author,reader]){
  assert.equal(m.revision.review.kind,'none');assert.deepEqual(m.revision.config.model,target);assert.equal(m.revision.config.skills.length,0);
 }
 assert.equal(team.ruleRevision.rules.rules.length,0);

 // Real trusted memory controller, with synthetic local fixture sender at I
 // as in DEV105. Not a real E user event, never passed to native SDK.
 const localFixtureSender=Object.freeze({kind:'DEV117-B050-private-non-E-user-precondition'});
 type RouterResult<K extends keyof ReturnType<typeof createBotMemoryController>>=ReturnType<ReturnType<typeof createBotMemoryController>[K]>;
 const handlers=new Map<string,(e:unknown,...args:unknown[])=>unknown>();
 const router=createBotMemoryController(memory,e=>(e as unknown)===localFixtureSender);
 registerRPCRouter({botMemory:router},{handle:(channel:string,fn:(e:unknown,...args:unknown[])=>unknown)=>handlers.set(channel,fn)} as never);
 function user<K extends keyof typeof router>(method:K,input:Parameters<typeof router[K]>[0]):RouterResult<K>{
  current();const handler=handlers.get('botMemory.'+method);assert(handler);
  return handler(localFixtureSender,input) as RouterResult<K>;
 }
 const memoryScope={projectId:project.id,teamId:team.id};
 const policy={title:b050Fixture.policyTitle,category:'policy' as const,markdown:b050Fixture.policyText};
 assert.equal(Buffer.byteLength(policy.markdown,'utf8'),122);
 const source=user('create',{...memoryScope,owner:{kind:'private',instanceId:author.id},clientRequestId:randomUUID(),memory:policy});
 privateSourceId=source.id;assert.equal(source.state,'active');assert.deepEqual(source.owner,{kind:'private',instanceId:author.id});
 assert.equal(source.revision.source.kind,'user');assert.deepEqual(source.revision.memory,policy);
 // Precondition proposal by trusted local controller, not a second native A
 // test. DEV105 already proved A's original controlled native-host step.
 const proposal=user('propose',{...memoryScope,sourceInstanceId:author.id,memoryId:source.id,revisionId:source.revision.id,clientRequestId:randomUUID()});
 assert.equal(proposal.state,'pending');assert.equal(proposal.from_member_id,author.id);assert.equal(proposal.memory_id,source.id);assert.equal(proposal.revision_id,source.revision.id);
 assert.deepEqual(user('list',{...memoryScope,owner:{kind:'team'}}),[]);
 const published=user('decideProposal',{...memoryScope,proposalId:proposal.id,decision:'publish',target:null});
 assert.equal(published.state,'published');assert.equal(published.id,proposal.id);
 const sharedEntries=user('list',{...memoryScope,owner:{kind:'team'}});assert.equal(sharedEntries.length,1);
 const shared=sharedEntries[0];
 assert.equal(shared.id,published.target_memory_id);assert.equal(shared.revision.id,published.target_revision_id);
 assert.deepEqual(shared.owner,{kind:'team'});assert.deepEqual(shared.revision.memory,policy);
 assert.deepEqual(shared.revision.source,{kind:'shared-proposal',proposalId:proposal.id,memoryId:source.id,revisionId:source.revision.id,approval:'user'});
 assert.equal(shared.state,'active');assert.notEqual(shared.id,source.id);
 approvedRead=Object.freeze({id:shared.id,revisionId:shared.revision.id,digest:shared.revision.digest});exactRevision=shared.revision;
 const databasePath=realpathSync(sqlite.name),dbStat=lstatSync(databasePath);
 assert(within(userData,databasePath)&&dbStat.isFile()&&!dbStat.isSymbolicLink());
 const safeFacts={fixture:b050Fixture.identity,runRoot,userData,hostIdentity,database:{path:databasePath,device:dbStat.dev,inode:dbStat.ino},
  projectId:project.id,teamId:team.id,leadId:lead.id,leadRevisionId:lead.revision.id,authorId:author.id,readerId:reader.id,readerRevisionId:reader.revision.id,target,
  originalProof:{id:originalProof.id,digest:originalProof.digest},
  roleDigests:{L:{soul:sha(leadRole.soul),scope:sha(leadRole.scope),sop:sha(leadRole.sop)},B:{soul:sha(readerRole.soul),scope:sha(readerRole.scope),sop:sha(readerRole.sop)}},
  syntheticRequirementDigest:sha(b050Fixture.requirement),hostTools:b050ExpectedHostTools,
  approvedRead,approvedTitle:b050Fixture.policyTitle,privateSourceId,
  sourceRevisionId:source.revision.id,proposalId:proposal.id,approvedRevisionDigest:sha(canonicalJson(exactRevision)),
  markdownSHA:sha(policy.markdown),markdownBytes:122,
  scope:'local-only controlled native read; original actual provider qualification proof only, no real model reasoning or E'};
 const draft=works.createDraft({projectId:project.id,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:project.dirs[0].id,
  requirement:{title:b050Fixture.workTitle,markdown:b050Fixture.requirement,workTypeId:null,acceptanceCriteria:[{id:'AC1',description:b050Fixture.acceptance}],attachments:[]}});
 const scope={projectId:draft.projectId,teamId:draft.teamId,workId:draft.id,origin:draft.origin};
 const work=works.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
 assert(work.confirmation&&work.state==='confirmed'&&work.run===null);
 const plan=botPlanDocumentSchema.parse({
  requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},
  stages:[{id:'phase',title:'独立私有文档范围'}],
  entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:reader.id,roleKey:'b050-reader',goal:'核对当前团队已明确发布的合成登记规则',
    dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest}],
    outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],
    access:{mode:'write',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]},methods:[],
    validation:[{key:'check',criterionIds:['AC1'],expected:'准确规则名称',documentCheck:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:b050Fixture.policyTitle}}],
    failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'block'}}],
  checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'仅预设私有文档范围；此 C3 实验只读并在实际收据后取消，不宣称交付',baseRevisionId:null,revisionReason:null
 });
 plannedSubmit={workId:work.id,clientRequestId:randomUUID(),document:plan};
 const arm=async(stage:Phase,details:Readonly<Record<string,unknown>>={})=>{
  current();await opts.armStage(stage,{...safeFacts,workId:work.id,requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,...details});activePhase=stage;current();
 };
 assert.equal(preparation.status(scope).state,'ready','actual native preparation preflight');
 await arm('preparation',{plannedSubmit,plannedSubmitDigest:sha(canonicalJson(plannedSubmit))});
 const started=preparation.start(scope);assert(started.taskId&&started.state==='queued','actual preparation started');
 const prepTask=started.taskId;assert.equal(count('SELECT COUNT(*) FROM bot_work_runs'),0);
 const prep=await awaitFact('actual model-carrier plan and original preparation drain',opts.waitPreparationMs??350000,()=>{
  const status=preparation.status(scope),candidate=plans.getCurrentPlan(scope).candidate,turn=status.originalTurn;
  if(turn&&['unknown','failed','canceled'].includes(turn.status))throw Error('original preparation failed/unknown; no repeat');
  if(!turn||turn.status!=='completed')return null;
  const terminal=originalM14TurnTerminal(workspace.store,prepTask,turn.id);if(!terminal)return null;
  const slots=admissions.listForWork(work.id).filter(a=>a.input.taskId===prepTask&&a.input.turnId===turn.id);
  if(slots.length!==1||slots[0].state!=='released'||!slots[0].drain?.nativeSafe||!slots[0].drain?.descendantsSafe||!slots[0].drain?.businessSafe)return null;
  if(!candidate?.document||!candidate.digest||candidate.state!=='validated')throw Error('original preparation completed without valid candidate');
  assert.equal(candidate.source.taskId,prepTask);assert.equal(candidate.source.turnId,turn.id);assert.equal(candidate.source.runId,terminal.turn.run_id);
  assert.equal(candidate.requirementRevisionId,work.requirement.id);assert.equal(candidate.requirementDigest,work.requirement.digest);
  assert.deepEqual(candidate.document,plan);
  return {p:candidate,turn,terminal,slot:slots[0]};
 },current);
 const leadTask=workspace.store.task(prepTask);assert(leadTask);assert.equal(leadTask.dir_id,null);
 assert(within(join(userData,'bot-private-leads'),leadTask.cwd));privateDir(leadTask.cwd);assert.deepEqual(readdirSync(dir),[]);
 assert.equal(count('SELECT COUNT(*) FROM bot_work_runs'),0);
 await arm('launch-preflight',{planId:prep.p.id,planDigest:prep.p.digest,preparationTaskId:prepTask});
 const clientRequestId=randomUUID();
 const prepared=launches.prepareWork({...scope,clientRequestId,requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,
  confirmationId:work.confirmation.id,plan:{id:prep.p.id,digest:prep.p.digest!},selectedRoles:[],previousRejectedReceiptId:null});
 assert.equal(prepared.state,'prepared');assert(prepared.checks.every(c=>['verified','not-required'].includes(c.state)));
 assert(prepared.checks.some(c=>c.key==='enforced-access'&&c.state==='verified'&&c.actual.includes('不授予原项目路径、原生工具或应用')));
 assert.equal(count('SELECT COUNT(*) FROM bot_work_runs'),0);
 await arm('work-execution',{planId:prep.p.id,planDigest:prep.p.digest,prepareId:prepared.prepareId,clientRequestId,preparationTaskId:prepTask,oneAttempt:{node:{itemId:'one'},instruction:b050Fixture.instruction}});
 const accepted=launches.acceptWork({...scope,clientRequestId,prepareId:prepared.prepareId,intentDigest:prepared.intentDigest});
 assert.equal(accepted.state,'accepted');assert(accepted.run);const workRunId=accepted.run.id;

 // Only actual real host bridge observation and actual SDK timeline receipt.
 // Read only exact own B task/run/turn/item fields, not raw native log.
 const observed=await awaitFact('actual B physical SDK current memory read and native result',opts.waitExecutionMs??500000,()=>{
  if(!readerReceipt||!readerCatalog)return null;
  const receipt=readerReceipt as NonNullable<typeof readerReceipt>,actor=receipt.actor as {taskId:string;runId:string;turnId:string;memberId:string;workRunId:string;nativeSessionId:string;nativeTurnId:string;nativeBindingId:string;generation:number;pid:number;processStartedAt:string};
  assert.equal(actor.memberId,reader.id);assert.equal(actor.workRunId,workRunId);assert.notEqual(actor.taskId,prepTask);
  const nativePrefix=actor.nativeBindingId+':'+actor.generation+':';
  const storedToolPrefix=nativePrefix+'tool:';
  const nativeRows=sqlite.prepare(`SELECT item_id,native_key,terminal_state,payload_ref FROM agent_items
   WHERE task_id=? AND run_id=? AND turn_id=? AND substr(native_key,1,?)=?
   AND json_valid(payload_ref) AND json_extract(payload_ref,'$.name') LIKE '%__wy_work_memory_read'`).all(actor.taskId,actor.runId,actor.turnId,storedToolPrefix.length,storedToolPrefix) as {item_id:string;native_key:string;terminal_state:string|null;payload_ref:string}[];
  if(nativeRows.length===0)return null;
  assert.equal(nativeRows.length,1,'one original native read; no retry');
  const row=nativeRows[0];assert(row.native_key.startsWith(storedToolPrefix));
  const nativeToolKey=row.native_key.slice(nativePrefix.length);assert(/^tool:[A-Za-z0-9_.:-]{1,192}$/.test(nativeToolKey));
  if(row.terminal_state===null)return null;
  assert.equal(row.terminal_state,'completed');
  const p=JSON.parse(row.payload_ref) as {name:string;input:unknown;output:string;outputTruncated?:boolean;status:string;nativeReceipt:unknown};
  assert(/^mcp__[A-Za-z0-9_-]+__wy_work_memory_read$/.test(p.name));
  assert.deepEqual(p.input,approvedRead);assert.equal(p.status,'completed');assert(typeof p.output==='string'&&!p.outputTruncated);
  assert.deepEqual(p.nativeReceipt,{version:1,source:'claude-result',key:nativeToolKey,status:'completed',complete:true});
  // Actual stdio bridge serializes exactly one JSON text. No guessed wrapper
  // normalization or falling back to the earlier host observer.
  assert.deepEqual(JSON.parse(p.output),exactRevision);assert.equal(sha(canonicalJson(JSON.parse(p.output))),receipt.resultDigest);
  return {actor,itemId:row.item_id,storedNativeKey:row.native_key,nativeToolUseId:nativeToolKey.slice(5),nativeToolName:p.name,
    nativeResultDigest:receipt.resultDigest,nativeOutputSHA:sha(p.output),nativeResultBytes:receipt.resultBytes,
    catalogCallOrdinal:readerCatalog.callOrdinal,hostCallOrdinal:receipt.callOrdinal,hostArgumentsDigest:receipt.argsDigest,
    source:'actual claude-result timeline and current kernel peer',complete:true};
 },current);
 assert(preparedAttemptId&&dispatched);
 const one=attempts.row(preparedAttemptId);assert.equal(one.member_id,reader.id);assert.equal(one.agent_task_id,observed.actor.taskId);
 assert.equal(one.work_run_id,workRunId);assert.equal(one.node_key,'one');
 await opts.awaitActualNativeConsumption({...safeFacts,workRunId,...observed});
 current();
 // No fake final work delivery. Stop controller issuance, then real trusted
 // user cancel and actual original resource drain in this private fixture.
 assert.equal(count('SELECT COUNT(*) FROM bot_artifact_versions'),0);
 assert.deepEqual(readdirSync(dir),[]);
 await arm('test-cancel',{workRunId,originalRead:observed});
 const decision=control.decide({projectId:project.id,teamId:team.id,workId:work.id,workRunId,clientRequestId:randomUUID(),
  expectedVersion:plans.hostRun(workRunId).run.version,action:'cancel',reason:'独立 B050 C3 只读已核；不形成文档或实际交付'});
 assert.equal(decision.action,'cancel');assert(decision.pendingDrain);
 const drained=await awaitFact('actual original cancel drain',180000,()=>{
  const run=plans.hostRun(workRunId).run;
  if(['failed','delivered'].includes(run.state))throw Error('unexpected original business terminal; no retry');
  if(run.state!=='cancelled'||run.ended_at===null||admissions.activeForRun(workRunId).length)return null;
  const rows=admissions.listForWork(work.id);
  if(rows.some(a=>a.state!=='released'||!a.drain?.nativeSafe||!a.drain?.descendantsSafe||!a.drain?.businessSafe))return null;
  return {state:run.state,endedAt:run.ended_at,admissions:rows.map(a=>({id:a.id,state:a.state,taskId:a.input.taskId,turnId:a.input.turnId,drain:a.drain}))};
 },current);
 assert.equal(count('SELECT COUNT(*) FROM bot_artifact_versions'),0);assert.deepEqual(readdirSync(dir),[]);
 assert.equal(count("SELECT COUNT(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested'",workRunId),0);
 await arm('closed-observation',{workRunId,decisionId:decision.id,originalRead:observed});
 return {...safeFacts,workId:work.id,workRunId,planId:prep.p.id,planDigest:prep.p.digest,originalPreparationTaskId:prepTask,
  originalRead:observed,decisionId:decision.id,drained,zeroArtifactVersions:true,zeroDeliveryRequests:true,
  actualPhysicalClaudeCarrier:true,localDeterministicResponsesOnly:true,realExternalModelReasoning:false,actualAppE:false};
}
