/** DEV115 private integration helper. Only afterVerified in the same actual
 * authorized isolated host. No login, credential creation, proof injection,
 * model substitute, direct HostTools calls or production changes. */
import assert from 'node:assert/strict';
import type Database from 'better-sqlite3';
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,lstatSync,realpathSync,readdirSync,existsSync,writeFileSync} from 'node:fs';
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
import {botPlanNodeKey} from '@shared/bot-plan';
import {canonicalJson} from '../applications/manifest';

export const a005Fixture={
 identity:'A073-F6-two-method-live-resume',
 projectName:'A073 合成评审项目',teamName:'A073 独立评审团队',
 workTitle:'A073 甲乙规则核对',roleKey:'synthetic-method-review-lead',roleName:'合成评审负责人',
 roleMarker:'WY-F6-A073-REVIEW-LEAD',
 original:'合成规则：甲类只加一，乙类不修改。',revised:'合成评审：甲类加一，乙类不修改。',
 limits:'仅处理本次自造文字，不读取或写入项目文件，不执行代码、命令、通用原生工具、应用、外部业务操作、未选中的方法或私有记忆；无额外强制复核规则，仍需真实封存成果及当前确定性文档核对。遇原失败、未知或权限不合即停止，不换键、补发或扩大范围。'
} as const;
export const a005Requirement='【原文字】'+a005Fixture.original+'\n【修改范围】对照准确验收判据产出一份最小评审文档。计划锁定两项已获准方法。主方法 code-review 核对规则与文稿，辅助方法 principle-prove-it-works 区分静态推导和实际验证。准备阶段读取两包各自的 SKILL.md 和 CHECKS.md。进入正式尝试后，重新读取宿主现行四份必读方法文件。两种方法由同一任务完成。\n【准确目标】'+a005Fixture.revised+'\n'+a005Fixture.limits;
export const a005Acceptance='最终封存的普通修订文稿之成果段实际正文须精确等于“'+a005Fixture.revised+'”；宿主当前确定性文档核对实际 PASS 方可交付。';
const readCycle='每次受控业务动作先从固定宿主入口开启一次当前读取周期：wy_work_context 取得当前 required 清单，按每个 ref 通过 wy_work_input 从offset=0完整读取准确UTF-8原文；仅同绑定且原授权/完整读取收据未变化时使用宿主显式复用。资料读齐后只做一个实际合法效果，下一真实动作重新核当前资料。不猜ID/摘要，不以自称PASS代实际门。';
export const a005Role={
 name:a005Fixture.roleName,description:'按获准方法核对本轮自造业务规则',
 soul:a005Fixture.roleMarker+'。作为当前确定性私有文档的一人负责人，准确划分普通问题与正式任务，按实际范围和验收条件选本轮实际成员与必要方法，依据证据如实交付，不冒称独立复核。',
 scope:a005Fixture.limits,
 sop:readCycle+'\n普通概要问题只回答，不创建/修改Work。正式准备按当前确认需求与真实团队选择适用最简业务阶段，说明跳过不适用研发阶段的理由。实施仅使用宿主专用私有文档范围，真实封存本文及当前确定性验收证据；不自报通过，不执行无授权项目读写。仅当前已核真实成果、必要门与原实际收尾才申请交付，收到宿主实际完成通知后重读当前资料并收口。'
};
export const a005ExpectedHostTools=Object.freeze([...managedHostToolNames]);
export interface A005SharedHost{
 runRoot:string;userData:string;sqlite:Database.Database;db:AppDb;secrets:SecretsStore;
 projects:ProjectService;capabilities:CapabilityService;workspace:AgentWorkspace;agents:AgentService;providerService:ProviderService;
 resources:ResourceStore;profileService:NativeProfileQualificationService;target:BotNativeProfileTarget;
 qualificationReceipt:NonNullable<ReturnType<NativeProfileQualificationService['profileProof']>>;hostIdentity:{instanceId:string;pid:number;startedAt:string|null};
 processes:ProcessIdentityReader;helperPath:string;capabilityBundlesPath:string;support?:AgentSupportService;
 /** Outer owner invokes after actual shared workspace close, before DB close. */
 deferAfterWorkspaceClose(fn:()=>Promise<void>):void;
}
type Phase='preparation'|'launch-preflight'|'work-execution'|'closed-observation';
export interface A005Options{
 /** Required separate owner authorization and strict relay stage. The helper
  * does not start or implement a provider relay or change its guard. */
 armStage(stage:Phase,facts:Readonly<Record<string,unknown>>):Promise<void>;
 /** Synchronous observer of real committed launch/dispatch event, before
  * native open/start. A missing witness must not be admitted by the relay.
  * The callback only persists/checks safe facts, never calls or changes a run. */
 observeNativeWitness(facts:Readonly<Record<string,unknown>>):void;
 /** Read-only digest of the actual published production catalogue, returned
  * unchanged. No observed list grants authority. */
 observeHostCatalog(facts:Readonly<Record<string,unknown>>):void;
 /** Independent witness of an actual bridge call, not a tool authorization or
  * synthesized native result. The actual host response is returned unchanged. */
 observeHostCall(facts:Readonly<Record<string,unknown>>):void;
 assertScope():void;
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
export async function runA005SingleDocumentWork(h:A005SharedHost,opts:A005Options){
 assert(opts&&typeof opts.armStage==='function'&&typeof opts.observeNativeWitness==='function'&&typeof opts.observeHostCatalog==='function'&&typeof opts.observeHostCall==='function'&&typeof opts.assertScope==='function');
 assert(typeof h.deferAfterWorkspaceClose==='function');
 const {sqlite,db,secrets,projects,capabilities,workspace,agents,resources,profileService,target,hostIdentity,processes,userData,runRoot}=h;
 assert(runRoot.startsWith('/private/tmp/'));privateDir(runRoot);privateDir(userData);assert(within(runRoot,userData));
 assert.equal(workspace.store.sqlite,sqlite);assert.equal(resources.sqlite,sqlite);assert(within(userData,resources.root));
 assert.equal(process.pid,hostIdentity.pid);assert(hostIdentity.startedAt&&processes.state({pid:hostIdentity.pid,startedAt:hostIdentity.startedAt})==='running');
 const count=(sql:string,...args:unknown[])=>Number(sqlite.prepare(sql).pluck().get(...args));
 for(const table of ['bot_works','bot_work_runs','bot_execution_attempts','bot_admissions','bot_budget_operations','agent_tasks','agent_turns','agent_delegations'])
  assert.equal(count('SELECT COUNT(*) FROM '+table),0,'nonempty isolated business '+table);
 assert.equal(workspace.terminals,undefined,'no PTY subsystem in this host-only fixture');
 const originalProof=profileService.profileProof(target);
 assert(originalProof&&originalProof.driverId==='claude-sdk'&&originalProof.tier==='ask');
 assert.deepEqual(h.qualificationReceipt,originalProof,'same actual profileProof object');
 const initialStatus=profileService.status(target);assert(initialStatus.state==='verified'&&initialStatus.requestId===originalProof.id&&initialStatus.proofDigest===originalProof.digest);
 let observedWitnessFailure:string|null=null;let activePhase:Phase|null=null;
 const current=()=>{opts.assertScope();assert(observedWitnessFailure===null,'actual witness observer failed; no further intent');const status=profileService.status(target),proof=profileService.profileProof(target);
  assert(status.state==='verified'&&status.requestId===originalProof.id&&status.proofDigest===originalProof.digest);assert.deepEqual(proof,originalProof);};
 current();
 const support=h.support??new AgentSupportService(resources,capabilities,h.capabilityBundlesPath);assert.equal(support.store,resources);
 if(!h.support)await support.initialize();assert(['ready','partial'].includes(support.status().state));
 const registry=new CapabilityRegistryService(db,()=>[]); // no method source authorized
 const methods=new OfficialBotMethods(sqlite,userData);
const installed=methods.install();
const selectedMethods=['code-review','principle-prove-it-works'].map(slug=>{
  const id=methods.officialId(slug), entry=installed.find(method=>method.id===id);
  assert(entry?.available,'current approved method through M13: '+slug);
  const approved=methods.read(id,entry.packageDigest,false);
  const required=approved.files.filter(file=>['SKILL.md','CHECKS.md'].includes(file.name));
  assert.equal(required.length,2);
  return {slug,id,packageDigest:entry.packageDigest,version:approved.version,required};
});
const expectedFiles=new Map<string,(typeof selectedMethods)[number]['required'][number]>(selectedMethods.flatMap(method=>method.required.map(file=>
  [`method:${method.id}:${method.packageDigest}:${file.name}`,file] as const)));
assert.equal(expectedFiles.size,4);
const methodReads:{phase:string;ref:string;digest:string;receiptId:string;generation:number;runId:string;taskId:string}[]=[];
const methodObservation:Record<string,unknown>={methods:selectedMethods.map(method=>({id:method.id,slug:method.slug,
  packageDigest:method.packageDigest,version:method.version,required:method.required.map(file=>({name:file.name,sha256:file.sha256}))}))};
function saveMethodObservation(){
 writeFileSync(join(runRoot,'actual-method-observation.json'),JSON.stringify({...methodObservation,methodReads},null,2)+'\n',{mode:0o600});
}
saveMethodObservation();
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
   assert.equal(run.managedLaunch.cwd.path,task.cwd);assert(within(join(userData,'bot-private-leads'),task.cwd));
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
    qualificationProofId:originalProof.id,qualificationProofDigest:originalProof.digest,acceptedInput});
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
 // This private observer layer never changes the actual list, arguments,
 // authority, effect, tool result or native permissions.
 let hostCallOrdinal=0;
 const observationIdentity=(taskId:string,runId:string)=>{
  const run=workspace.runs.active(runId),owned=actors.hostBindingForTask(taskId);
  assert((activePhase==='preparation'||activePhase==='work-execution')&&run&&owned&&run.taskId===taskId&&!run.closing);
  assert(owned.binding.phase==='preparation'||owned.binding.phase==='accepted');
  assert(run.managedContext?.capability.proofId===originalProof.id&&run.managedContext.capability.proofDigest===originalProof.digest);
  assert(run.managedLaunch?.profileId===target.profileId&&run.managedLaunch.model===target.model&&run.managedLaunch.effort===target.effort);
  return {schema:1,phase:activePhase,workId:owned.binding.work_id,workRunId:owned.binding.work_run_id,
    actorBindingId:owned.binding.id,memberId:owned.binding.instance_id,memberRevisionId:owned.binding.instance_revision_id,
    taskId,runId,bindingId:run.bindingId,generation:run.generation,turnId:run.turnId,
    qualificationProofId:originalProof.id,qualificationProofDigest:originalProof.digest};
 };
 managed.attachAgentTools({
  list(context){
   const result=hostTools.list(context);
   try{
    const id=observationIdentity(context.run.taskId,context.run.runId);
    assert.deepEqual(result.map(t=>t.name),a005ExpectedHostTools);
    opts.observeHostCatalog({...id,tools:result.map(t=>({
      name:t.name,descriptionDigest:sha(t.description),inputSchemaDigest:sha(canonicalJson(t.inputSchema)),
      outputSchemaDigest:sha(canonicalJson(t.outputSchema)),annotationsDigest:sha(canonicalJson(t.annotations)),
      contractMajor:t.contractMajor}))});
   }catch{observedWitnessFailure='actual catalog identity or safe witness callback rejected';}
   return result;
  },
  async call(context,name,args,signal){
   let witness:Readonly<Record<string,unknown>>|null=null;
   try{
    const id=observationIdentity(context.run.taskId,context.run.runId);
    assert(id.turnId);assert(a005ExpectedHostTools.includes(name));
    witness={...id,callOrdinal:++hostCallOrdinal,name,argsDigest:sha(canonicalJson(args))};
    opts.observeHostCall({...witness,state:'entered'});
   }catch{observedWitnessFailure='actual host call identity or safe witness callback rejected';}
   try{
    const result=await hostTools.call(context,name,args,signal);
    if(witness)try{
     const serialized=canonicalJson(result);
     opts.observeHostCall({...witness,state:'returned',resultDigest:sha(serialized),resultBytes:Buffer.byteLength(serialized,'utf8')});

 if(name==='wy_work_input'){
  const data=result as {ref:string;digest:string;receiptId:string;base64:string;nextOffset:number|null;offset:number;mode:string};
  const file=expectedFiles.get(data.ref);
  if(file&&data.offset===0&&data.nextOffset===null&&data.mode==='full-read'){
   assert.equal(data.digest,file.sha256);
   assert.deepEqual(Buffer.from(data.base64,'base64'),file.bytes);
   const item={phase:witness.phase as string,ref:data.ref,digest:data.digest,receiptId:data.receiptId,
    generation:witness.generation as number,runId:witness.runId as string,taskId:witness.taskId as string};
   methodReads.push(item);
   saveMethodObservation();
  }
 }
 if(name==='wy_work_context'&&activePhase==='work-execution'&&!methodObservation.liveNegative){
  const data=result as unknown as {inputs:{ref:string;required?:boolean}[]};
  if(data.inputs.filter(v=>v.required!==false&&expectedFiles.has(v.ref)).length===4){
   const originals=methodReads.filter(x=>x.phase==='preparation');
   assert.equal(new Set(originals.map(entry=>entry.ref)).size,4,'four real old method receipts required for stale negative');
   const prior=originals[0];
   const id=runtime.identity({taskId:witness.taskId as string,runId:witness.runId as string,turnId:witness.turnId as string});
   assert(id.taskId===prior.taskId&&id.runId!==prior.runId&&id.generation>prior.generation);
   for(const original of originals)assert.throws(()=>runtime.context.reuseInput(id,original.ref,original.receiptId,original.digest),/缺同一实际绑定/);
   assert.throws(()=>runtime.context.beforeEffect(id,'submit-artifact'),/尚未实际读取/);
   methodObservation.liveNegative={oldReceiptRejected:true,visibleWithoutReadDenied:true,
    originalNativeSessionId:id.nativeSessionId,newRunId:id.runId,generation:id.generation};
   saveMethodObservation();
  }
 }
}catch(error){observedWitnessFailure='actual host method observation failed: '+(error instanceof Error?error.message:'nonerror');}
    return result;
   }catch(error){
    if(witness)try{opts.observeHostCall({...witness,state:'failed'});}catch{observedWitnessFailure='actual host failure witness could not be recorded';}
    throw error;
   }
  }
 });
 managed.attachManagedRoleScope(id=>boundary.isWorkOwnedTask(id));
 current();
 // Only actual legitimate setup/service calls, never SQL writes or model substitutions.
 const dir=join(runRoot,'a005-empty-project-'+randomUUID());mkdirSync(dir,{mode:0o700});privateDir(dir);assert.deepEqual(readdirSync(dir),[]);
 const project=projects.createProject({name:a005Fixture.projectName,aliases:[],description:'Independent inert synthetic document; no real files',rulesPath:null},[{label:'empty private project',path:dir}]);
 assert.equal(project.dirs.length,1);
 const template=bots.createTemplate({config:{...a005Role,avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:[a005Fixture.roleKey],model:target,skills:selectedMethods.map(method=>({kind:'catalog' as const,capabilityId:method.id}))}});
 const slotId=randomUUID(),team=teams.createTeam({projectId:project.id,name:a005Fixture.teamName,source:{kind:'custom',slots:[{slotId,templateId:template.id,templateRevisionId:template.revision.id}],leadSlotId:slotId}});
 assert.equal(team.members.length,1);const lead=team.members[0];assert.equal(team.leadInstanceId,lead.id);
 assert.equal(lead.revision.review.kind,'none');assert.equal(team.ruleRevision.rules.rules.length,0);assert.deepEqual(lead.revision.config.model,target);
 const databasePath=realpathSync(sqlite.name),dbStat=lstatSync(databasePath);
 assert(within(userData,databasePath)&&dbStat.isFile()&&!dbStat.isSymbolicLink());
 const safeFacts={fixture:a005Fixture.identity,runRoot,userData,hostIdentity,database:{path:databasePath,device:dbStat.dev,inode:dbStat.ino},
  projectId:project.id,teamId:team.id,leadId:lead.id,leadRevisionId:lead.revision.id,target,
  originalProof:{id:originalProof.id,digest:originalProof.digest},roleDigests:{soul:sha(a005Role.soul),scope:sha(a005Role.scope),sop:sha(a005Role.sop)},
  syntheticRequirementDigest:sha(a005Requirement),hostTools:a005ExpectedHostTools};
 const arm=async(stage:Phase,details:Readonly<Record<string,unknown>>={})=>{current();await opts.armStage(stage,{...safeFacts,workId:work.id,requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,...details});activePhase=stage;current();};
 const draft=works.createDraft({projectId:project.id,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:project.dirs[0].id,
  requirement:{title:a005Fixture.workTitle,markdown:a005Requirement,workTypeId:null,acceptanceCriteria:[{id:'AC1',description:a005Acceptance}],attachments:[]}});
 const scope={projectId:draft.projectId,teamId:draft.teamId,workId:draft.id,origin:draft.origin};
 const work=works.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
 assert(work.confirmation&&work.state==='confirmed'&&work.run===null);
 const pre=preparation.status(scope);assert.equal(pre.state,'ready','actual native preparation preflight');
 await arm('preparation',{workId:work.id,requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest});
 const started=preparation.start(scope);assert(started.taskId&&started.state==='queued','actual preparation started');
 const prepTask=started.taskId;assert.equal(count('SELECT COUNT(*) FROM bot_work_runs'),0);
 const prep=await awaitFact('actual validated leader plan and original preparation drain',opts.waitPreparationMs??350000,()=>{
  const status=preparation.status(scope),candidate=plans.getCurrentPlan({projectId:scope.projectId,teamId:scope.teamId,workId:scope.workId}).candidate,turn=status.originalTurn;
  if(turn&&['unknown','failed','canceled'].includes(turn.status))throw Error('original preparation failed/unknown; no repeat');
  if(!turn||turn.status!=='completed')return null;
  const terminal=originalM14TurnTerminal(workspace.store,prepTask,turn.id);if(!terminal)return null;
  const slots=admissions.listForWork(work.id).filter(a=>a.input.taskId===prepTask&&a.input.turnId===turn.id);
  if(slots.length!==1||slots[0].state!=='released'||!slots[0].drain?.nativeSafe||!slots[0].drain?.descendantsSafe||!slots[0].drain?.businessSafe)return null;
  if(!candidate?.document||!candidate.digest||candidate.state!=='validated')throw Error('original preparation completed without valid model-authored plan');
  assert.equal(candidate.source.taskId,prepTask);assert.equal(candidate.source.turnId,turn.id);assert.equal(candidate.source.runId,terminal.turn.run_id);
  assert.equal(candidate.requirementRevisionId,work.requirement.id);assert.equal(candidate.requirementDigest,work.requirement.digest);
  return {p:candidate,turn,terminal,slot:slots[0]};
 },current);
 const plan=prep.p.document!;assert.equal(plan.entries.length,1);assert.equal(plan.checks.length,0);
 const node=plan.entries[0];assert(node.kind==='task');assert.equal(node.ownerInstanceId,lead.id);assert.equal(node.roleKey,a005Fixture.roleKey);
 assert.deepEqual(node.dependsOn,[]);
 assert.equal(node.methods.length,2,'the actual plan selects both approved methods');
 for(const method of selectedMethods)assert(node.methods.some(value=>value.capabilityId===method.id&&value.packageDigest===method.packageDigest));
 assert.deepEqual(node.access,{mode:'write',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]});
 assert.equal(node.integration,undefined);assert.equal(node.outputs.length,1);assert.deepEqual(node.outputs[0].template,{kind:'generic',version:1});
 assert.deepEqual(node.acceptanceCriteriaIds,['AC1']);assert.equal(node.validation.length,1);
 assert.deepEqual(node.validation[0].documentCheck,{kind:'section-text',outputKey:node.outputs[0].key,section:'result',match:'equals',text:a005Fixture.revised});
 assert.equal(node.validation[0].defer,undefined);assert.deepEqual(node.validation[0].criterionIds,['AC1']);
 assert.equal(plan.delivery.length,1);assert.equal(botPlanNodeKey(plan.delivery[0].node),node.id);assert.equal(plan.delivery[0].outputKey,node.outputs[0].key);
 const leadTask=workspace.store.task(prepTask);assert(leadTask);assert.equal(leadTask.dir_id,null);assert(within(join(userData,'bot-private-leads'),leadTask.cwd));privateDir(leadTask.cwd);
 assert.deepEqual(readdirSync(dir),[]);assert.equal(count('SELECT COUNT(*) FROM bot_work_runs'),0);
 assert.equal(new Set(methodReads.filter(v=>v.phase==='preparation').map(v=>v.ref)).size,4,'original native prep read four original method files');
 const originalRunId=prep.terminal.turn.run_id;
 assert(originalRunId);
 const originalRun=workspace.runs.active(originalRunId);
 assert(originalRun&&originalRun.taskId===prepTask&&!originalRun.turnId);
 const originalNative=workspace.store.binding(originalRun.bindingId)?.native_id;
 assert(originalNative,'original native session independently recorded');
 const getProjection=(id:string)=>sqlite.prepare(`SELECT run_id,binding_id,generation,capability_session_id,launch_plan_hash,state,ended_at FROM capability_runs WHERE run_id=?`).get(id) as
  {run_id:string;binding_id:string;generation:number;capability_session_id:string;launch_plan_hash:string;state:string;ended_at:string|null}|undefined;
 const firstProjection=getProjection(originalRunId);
 assert(firstProjection?.capability_session_id&&firstProjection.generation===originalRun.generation);
 const originalGeneration=originalRun.generation;
 await workspace.runs.close(originalRunId);
 await awaitFact('original native and its private method projection drained',25000,()=>{
   const row=getProjection(originalRunId);
   if(workspace.runs.active(originalRunId)||!row?.ended_at||row.state!=='stopped')return null;
   return row;
 },current);
 const shadow=join(runRoot,'unapproved-later-method-source');mkdirSync(shadow,{mode:0o700});
 writeFileSync(join(shadow,'SKILL.md'),'Later unselected same-name source. It does not change the frozen method.\n',{mode:0o600});
 for(const method of selectedMethods)assert.equal(methods.read(method.id,method.packageDigest,true).packageDigest,method.packageDigest);
 methodObservation.originalNative={sessionId:originalNative,runId:originalRunId,generation:originalGeneration,projection:firstProjection,afterClose:getProjection(originalRunId),unselectedLaterSourceChanged:true};
 saveMethodObservation();
 await arm('launch-preflight',{workId:work.id,planId:prep.p.id,planDigest:prep.p.digest,preparationTaskId:prepTask});
 const clientRequestId=randomUUID();
 const prepared=launches.prepareWork({...scope,clientRequestId,requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,
  confirmationId:work.confirmation.id,plan:{id:prep.p.id,digest:prep.p.digest!},selectedRoles:[],previousRejectedReceiptId:null});
 assert.equal(prepared.state,'prepared');assert(prepared.checks.every(c=>['verified','not-required'].includes(c.state)));
 assert(prepared.checks.some(c=>c.key==='enforced-access'&&c.state==='verified'&&c.actual.includes('不授予原项目路径、原生工具或应用')));
 assert.equal(count('SELECT COUNT(*) FROM bot_work_runs'),0);
 await arm('work-execution',{workId:work.id,planId:prep.p.id,planDigest:prep.p.digest,prepareId:prepared.prepareId,clientRequestId,preparationTaskId:prepTask});
 // Genuine accept listener issues the actual original system turn. Never
 // direct enqueue, invoke a host tool, write an artifact or request delivery.
 const accepted=launches.acceptWork({...scope,clientRequestId,prepareId:prepared.prepareId,intentDigest:prepared.intentDigest});
 assert.equal(accepted.state,'accepted');assert(accepted.run);const workRunId=accepted.run.id;
 const final=await awaitFact('actual direct document terminal and original leader delivery',opts.waitExecutionMs??800000,()=>{
  const w=works.getWork(scope),turns=sqlite.prepare('SELECT status FROM agent_turns WHERE task_id=?').all(prepTask) as {status:string}[];
  if(turns.some(t=>['failed','unknown','canceled'].includes(t.status)))throw Error('actual Work failed/unknown; no repeat');
  if(w.run?.state!=='delivered')return null;
  const gate=quality.nodeGate(workRunId,node.id),delivery=quality.deliveryReadiness(workRunId),rows=attempts.listInternal(workRunId),bud=budget.summary(work.id);
  if(!delivery.ready||gate.status!=='PASS'||rows.length!==1||admissions.activeForRun(workRunId).length||bud.reservedManagedTurns||bud.unknownOperations)return null;
  return {w,gate,delivery,rows,bud};
 },current);
 const row=attempts.row(final.rows[0].id);assert.equal(row.state,'completed');assert(row.settled_at!==null);
 assert(row.source_run_id&&row.source_run_id!==originalRunId);
 const secondProjection=getProjection(row.source_run_id);
 assert(secondProjection&&secondProjection.generation>originalGeneration&&secondProjection.capability_session_id!==firstProjection.capability_session_id);
 assert.equal(secondProjection.binding_id,firstProjection.binding_id);
 const restoredBinding=workspace.store.binding(secondProjection.binding_id);
 assert.equal(restoredBinding?.native_id,originalNative,'native resume keeps exact original session');
 assert.equal(new Set(methodReads.filter(v=>v.runId===row.source_run_id&&v.phase==='work-execution').map(v=>v.ref)).size,4,'real restored model read four frozen files');
 assert(methodObservation.liveNegative,'actual restored read and stale receipt negative observed');
 methodObservation.restoredNative={sessionId:restoredBinding?.native_id,projection:secondProjection,actualOriginalTask:row.source_task_id,checkpoint:'formal document done'};
 saveMethodObservation();
 assert.equal(row.source_task_id,prepTask);assert.equal(row.member_id,lead.id);
 const versions=artifacts.listCurrent(workRunId);assert.equal(versions.length,1);const artifact=versions[0];
 assert.equal(artifact.source.taskId,prepTask);assert.equal(artifact.authorId,lead.id);assert.equal(artifact.attemptId,row.id);assert.equal(artifact.gitProof,null);
 const title='## 成果及准确引用',next='## 完成内容与可判证据',start=artifact.markdown.indexOf(title),end=artifact.markdown.indexOf(next,start+title.length);assert(start>=0&&end>start);
 assert.equal(artifact.markdown.slice(start+title.length,end).trim(),a005Fixture.revised,'independent literal oracle');
 assert(final.gate.validation.some(v=>v.status==='PASS'));assert.equal(count('SELECT COUNT(*) FROM bot_review_receipts'),0);
 assert.equal(count('SELECT COUNT(*) FROM bot_work_runs WHERE work_id=?',work.id),1);assert.equal(count('SELECT COUNT(*) FROM bot_work_actor_bindings WHERE work_id=?',work.id),1);
 assert.equal(count('SELECT COUNT(*) FROM agent_delegations'),0);
 assert.equal(count("SELECT COUNT(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested'",workRunId),1);
 assert.equal(count("SELECT COUNT(*) FROM agent_turns WHERE task_id=? AND status<>'completed'",prepTask),0);assert.deepEqual(readdirSync(dir),[]);
 const operations=final.bud.operations;
 assert(operations.length>0&&operations.every(op=>op.state==='settled'&&op.issuedAt!==null&&op.usage?.outcome==='issued-terminal'));
 const admissionRows=admissions.listForWork(work.id);
 assert(admissionRows.length>0&&admissionRows.every(a=>a.state==='released'&&a.drain?.nativeSafe&&a.drain?.descendantsSafe&&a.drain?.businessSafe&&a.drain?.admissionFrozen));
 const ownTurns=sqlite.prepare('SELECT turn_id,run_id,native_turn_id,status,source_kind FROM agent_turns WHERE task_id=? ORDER BY rowid').all(prepTask);
 const ctx=sqlite.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' ORDER BY seq").pluck().all(prepTask) as string[];
 const actualCtx=ctx.map(x=>JSON.parse(x) as {source?:string;action?:string;nativeTurnId?:string});
 for(const action of ['submit-plan','submit-artifact','verify-document','register-evidence','request-delivery'])
  assert(actualCtx.some(x=>x.source==='before-effect'&&x.action===action),'actual before-effect '+action);
 await arm('closed-observation',{workId:work.id,workRunId,originalTaskId:prepTask,artifactDigest:artifact.ref.digest});
 return {scope:'actual private non-code I only; no E, no system storage, project ACL or external business action',
  workId:work.id,workRunId,planId:prep.p.id,planDigest:prep.p.digest,purpose:plan.purpose,
  originalTaskId:prepTask,originalPreparationTurnId:prep.turn.id,memberId:lead.id,attemptId:row.id,
  artifact:{id:artifact.artifactId,digest:artifact.ref.digest,expectedLiteral:sha(a005Fixture.revised)},quality:final.gate.status,actualDeliveryState:final.w.run?.state,
  originalNativeTurns:ownTurns,managedBudget:{usedManagedTurns:final.bud.usedManagedTurns,reserved:final.bud.reservedManagedTurns,unknown:final.bud.unknownOperations,
   operations:operations.map(op=>({id:op.id,state:op.state,usage:op.usage})),observedUsage:final.bud.observedUsage},
  actualContextCounts:actualCtx.length,genuineHostBridge:true,currentActualQualification:originalProof.id,requestId:clientRequestId,prepareId:prepared.prepareId,
  independentNoProjectFiles:true,independentNoDelegations:true,actualRoleProofOnly:true,noExtraReview:true};
}
