// A065 Codex local integration scaffold. No actual native CLI, App, model,
// account, credentials, network or project commands. Only fixed numeric
// protocol data in a controlled test driver. Do not install into production.
// Only run from the coordinator-confirmed immutable candidate source mirror.
import Database from 'better-sqlite3';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach,expect,it,vi} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {AgentRunService,type OpenRunInput} from '../agent/agent-run-service';
import {Emitter,type AgentDriver,type DriverInstance,type DriverOpenOptions,type TurnInput} from '../agent/driver';
import {compileManagedContext,describeManagedTransport,type ManagedContextCapability} from '../agent/managed-context';
import {observeManagedNativeLaunch} from '../agent/managed-launch';
import {DirectoryQueue,directoryIdentity} from '../agent/directory-queue';
import {BotWorkService} from './work-service';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotActorService} from './actor-service';
import {BotPlanService} from './plan-service';
import {BotLaunchService} from './launch-service';
import {BotContentStore,botCanonicalDigest} from './content-store';
import {BotArtifactRepository} from './artifact-repository';
import {BotAttemptService} from './attempt-service';
import {BotEvidenceService} from './evidence-service';
import {BotQualityService} from './quality-service';
import {BotBudgetService} from './budget-service';
import {M14ManagedTurnBudget,originalM14TurnTerminal} from './m14-budget-authority';
import {M14BotResourceAuthority} from './m14-resource-authority';
import {BotAdmissionService} from './admission-service';
import {BotWorkControl} from './work-control';
import {botLaunchCheckKeys} from '@shared/bot-work';
import type {BotConfigInput} from '@shared/bot-config';
import type {BotPlanActor,botPlanDocumentSchema} from '@shared/bot-plan';
import type {z} from 'zod';

const rootBase=realpathSync(process.env.A065_CODEX_METERING_ROOT??'/never');
if(rootBase!=='/private/tmp/willyou-a065-codex-metering-prep-IL9C8DH8'||realpathSync(process.env.TMPDIR??'/never')!==join(rootBase,'tmp'))throw Error('exact new isolated test root required');
const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const PROFILE='a065-controlled-codex-profile',MODEL='controlled-numeric-model',EFFORT='high',VERSION='0.173.0';
const DRIVER='codex-app-server' as const;
const select={kind:'profile' as const,profileId:PROFILE,model:MODEL,effort:EFFORT};
const choice={model:MODEL,effort:EFFORT,tier:'ask' as const};
const wait=async(fn:()=>unknown)=>vi.waitFor(fn,{interval:20,timeout:10000});
type Counter={totalTokens:number;inputTokens:number;outputTokens:number;cachedInputTokens:number;reasoningOutputTokens:number;cacheWriteInputTokens?:number};
const n=(totalTokens:number,inputTokens:number,outputTokens:number,cachedInputTokens:number,reasoningOutputTokens:number):Counter=>({totalTokens,inputTokens,outputTokens,cachedInputTokens,reasoningOutputTokens});
// The selected 0.173.0 official schema has all five required counters;
// cacheWriteInputTokens is optional here and intentionally absent, not 0.
const samples={
 A1:{last:n(11,7,4,2,1),total:n(11,7,4,2,1)},
 A2:{last:n(12,8,4,3,2),total:n(23,15,8,5,3)},
 B1:{last:n(4,3,1,1,0),total:n(27,18,9,6,3)},
 B2:{last:n(3,1,2,0,1),total:n(30,19,11,6,4)},
 C1:{last:n(5,4,1,1,0),total:n(5,4,1,1,0)},
 U1:{last:n(9,6,3,1,1),total:n(9,6,3,1,1)},
 LATE_A:{last:n(1,1,0,0,0),total:n(24,16,8,5,3)},
};
type Frame={threadId:string;turnId:string;tokenUsage:{last:Counter;total:Counter;modelContextWindow:number}};
let serial=0;
class ControlledCodex implements DriverInstance{
 readonly driverId=DRIVER;readonly emitter=new Emitter();on=this.emitter.on.bind(this.emitter);emit=this.emitter.emit.bind(this.emitter);
 readonly syntheticPid=500000+process.pid*10+(++serial);readonly thread='controlled-thread-'+randomUUID();
 private nativeThread='';turns:{nativeTurnId:string;clientInputId:string}[]=[];closed=false;opened?:DriverOpenOptions;
 get threadId(){return this.nativeThread;}
 async open(o:DriverOpenOptions){
  this.opened=o;this.nativeThread=o.resumeNativeId??this.thread;
  // Only existing controlled transport capability is supplied to the actual
  // RunService. No qualification rows or actual external process exist.
  this.emit({type:'process',pid:this.syntheticPid});this.emit({type:'session',nativeId:this.nativeThread});
  return {nativeId:this.nativeThread,confirmed:true,defaultModel:MODEL,nativeSelection:{model:MODEL,effort:EFFORT},
    ...(o.managedContext?{managedContextTransport:describeManagedTransport(o.managedContext,'developer-instructions','request-accepted')}: {})};
 }
 async startTurn(input:TurnInput){
  const t={nativeTurnId:'controlled-turn-'+randomUUID(),clientInputId:input.clientInputId};this.turns.push(t);
  this.emit({type:'turn.started',nativeTurnId:t.nativeTurnId,clientInputId:t.clientInputId,codexUsageStart:{nativeThreadId:this.nativeThread,clientInputId:t.clientInputId}});
  return {nativeTurnId:t.nativeTurnId};
 }
 frame(nativeTurnId:string,value:{last:Counter;total:Counter}):Frame{return {threadId:this.nativeThread,turnId:nativeTurnId,tokenUsage:{...value,modelContextWindow:200000}};}
 report(frame:Frame){this.emit({type:'native',name:'thread/tokenUsage/updated',payload:frame});}
 complete(nativeTurnId:string){
  const t=this.turns.find(t=>t.nativeTurnId===nativeTurnId);if(!t)throw Error('own controlled turn missing');
  this.emit({type:'turn.completed',nativeTurnId,status:'completed',codexUsageTerminal:{nativeThreadId:this.nativeThread,clientInputId:t.clientInputId}});
 }
 async respond(){throw Error('no model permission or tool use in this numeric test');}
 async interrupt(){/* No physical/native resource. */}
 async close(){if(this.closed)return;this.closed=true;this.emit({type:'exit',code:0,signal:null});}
}
const ownCleanups:(()=>Promise<void>)[]=[];
afterEach(async()=>{for(const cleanup of ownCleanups.splice(0))await cleanup();});
type PlanDocument=z.input<typeof botPlanDocumentSchema>;
function rig(){
 const root=join(rootBase,'userData');if(existsSync(root))throw Error('new data only; never reopen');mkdirSync(root,{mode:0o700});
 const db=new Database(join(root,'smartdd.db'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const dirs=new Map<string,string>();
 db.prepare('INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES(?,?,?,?,?)').run(PROFILE,'Synthetic numeric carrier only','codex',1,2);
 for(const id of ['main','other','unresolved']){
  const cwd=join(root,'project-'+id);mkdirSync(cwd,{mode:0o700});dirs.set(id,cwd);
  db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(id,id,1,2);
  db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('dir-'+id,id,cwd,1,2);
 }
 const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')});
 const now=()=>Date.now(),works=new BotWorkService(db,join(root,'work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)});
 const config=new BotConfigurationService(db,join(root,'config-content'),{now});
 const teams=new BotTeamService(config,now,undefined,works.clock),prepSources=new Set<string>();
 const nativeCarriers:ControlledCodex[]=[],drv:AgentDriver={id:DRIVER,command:'fixture-never-executed',create:()=>{const i=new ControlledCodex();nativeCarriers.push(i);return i;}};
 const owner='a065-private-controlled-host:'+randomUUID();
 const runs=new AgentRunService({store,drivers:new Map([[DRIVER,drv]]),processes:{read:pid=>nativeCarriers.some(c=>c.syntheticPid===pid)?{pid,startedAt:'controlled-numeric-birth-'+pid}:null,state:identity=>nativeCarriers.some(c=>c.syntheticPid===identity.pid&&!c.closed)?'running':'stopped'},host:{instanceId:owner,pid:process.pid,startedAt:null}});
 const rows=(sql:string,...args:any[])=>db.prepare(sql).all(...args) as any[];
 const count=(sql:string,...args:any[])=>Number(db.prepare(sql).pluck().get(...args));
 const record=(name:string,body:any)=>writeFileSync(join(rootBase,'evidence',name+'.json'),JSON.stringify({scope:'actual production local Host/M14/SQLite; inert synthetic 0.173 protocol only; no native/App/provider',...body},null,2)+'\n',{mode:0o600});
 ownCleanups.push(async()=>{
  await runs.closeAll();const result={workerPid:process.pid,carrierInstances:nativeCarriers.length,controlledNativeTurns:nativeCarriers.reduce((v,c)=>v+c.turns.length,0),allCarriersClosed:nativeCarriers.every(c=>c.closed),physicalNativeSpawns:0,AppLaunches:0,providerCalls:0,providerRows:count('SELECT count(*) FROM ai_providers'),secretRows:count('SELECT count(*) FROM app_secrets'),realNativeProbes:count('SELECT count(*) FROM bot_native_profile_probes'),activeRuns:count('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL'),unresolvedBusinessRows:rows("SELECT task_id,turn_id,status,error_code FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')"),unresolvedAdmissions:rows("SELECT task_id,turn_id,state,run_id FROM bot_admissions WHERE state IN ('queued','claimed','unknown')")};db.close();record('cleanup',{...result,databaseClosed:!db.open,walExists:existsSync(join(root,'smartdd.db-wal')),shmExists:existsSync(join(root,'smartdd.db-shm'))});
 });
 const sourceKey=(a:{taskId:string;runId:string;turnId:string})=>[a.taskId,a.runId,a.turnId].join(':');
 const actors=new BotActorService(works,teams,a=>{
  if(prepSources.has(sourceKey(a)))return true; // existing controlled plan fixture, not metering authority
  const r=runs.active(a.runId);return !!r&&!r.closing&&r.taskId===a.taskId&&r.turnId===a.turnId&&r.bindingId===a.nativeBindingId&&r.generation===a.generation;
 },now),plans=new BotPlanService(works,teams,actors,now);
 const content=new BotContentStore(db,join(root,'work-content'),now),repo=new BotArtifactRepository(db,content,plans);
 const attempts=new BotAttemptService(works,actors,plans,content,repo,{
  authorizeDispatch:(actor,row,direct)=>!direct&&prepSources.has(sourceKey(actor))&&actor.bindingId===row.source_actor_id&&actor.taskId===row.source_task_id&&actor.workRunId===row.work_run_id,
  authorizeAction:()=>false,verifyTerminal:()=>false, // no artifact/attempt completion claim is part of this numeric regression
 },now,store);
 const evidence=new BotEvidenceService(attempts,repo),quality=new BotQualityService(attempts,repo,evidence,actors,plans,now);
 const budget=new BotBudgetService(works,new M14ManagedTurnBudget(store),now);
 const queue=new DirectoryQueue(store),ownChildren=new Set<string>();
 // Reuse the existing admissionFixture controlled private-document resource
 // proof shape, now bound to an exact new owned task/directory and actual
 // terminal. This is explicitly not a real native ACL/proc proof.
 const resource=new M14BotResourceAuthority(store,queue,{
  inspect:(input,observed)=>{
   if(!ownChildren.has(input.taskId)||!dirs.has(observed.projectId)||dirs.get(observed.projectId)!==observed.cwd||observed.worktree)return {ready:false,reason:'outside own controlled numeric fixture'};
   return {ready:true,proof:{kind:'private-documents' as const,id:'controlled-metering:'+input.taskId,digest:botCanonicalDigest([input.taskId,observed.cwd]),allowedIdentity:directoryIdentity(observed.cwd,[observed.cwd]).identity,immutableInputs:true}};
  },
  drain:(input,_proof,runId,receiptId)=>{
   const t=originalM14TurnTerminal(store,input.taskId,input.turnId),r=runId?runs.active(runId):undefined,ok=!!t&&t.receiptId===receiptId&&t.turn.status==='completed'&&t.turn.run_id===runId&&(!r||r.turnId===null);
   return {originalReceiptId:receiptId,originalDigest:t?.digest??sha(receiptId),actualQueueReleased:ok,nativeSafe:ok,descendantsSafe:ok,businessSafe:ok,admissionFrozen:ok};
  }
 },()=>[]);
 const admissions=new BotAdmissionService(store,queue,actors,plans,attempts,quality,budget,owner,resource,now);
 const authorizedSetupRuns=new Set<string>();
 const control=new BotWorkControl(works,plans,admissions,quality,{
  canContinue:id=>authorizedSetupRuns.has(id)?{ready:true,proof:{receiptId:'controlled-fixture-continue',digest:sha(id)}}:{ready:false,reason:'not an own fixture run'},
  verifyCancellation:()=>null,verifyDelivery:()=>null,
 },now);
 const template:BotConfigInput={name:'Synthetic numeric member',description:'Inert metering carrier fixture only',avatar:{kind:'initials',color:'#cccccc'},workTypeIds:[],roleKeys:['lead'],model:select,skills:[],soul:'Only the own fixture goal',scope:'Only fixed synthetic local data',sop:'Retain exact reported usage'};
 const templates=['lead','author'].map(role=>config.createTemplate({config:{...template,name:role,roleKeys:[role]}}));
 const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 const inertExecutable=join(root,'inert-codex-identity');writeFileSync(inertExecutable,'Synthetic identity object; never executed',{mode:0o600});
 function makeScope(projectId:string){
  const cwd=dirs.get(projectId)!;expect(cwd).toBeTruthy();
  const team=teams.createTeam({projectId,name:'Synthetic '+projectId,source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const lead=team.members.find(m=>m.revision.config.roleKeys.includes('lead'))!,author=team.members.find(m=>m.revision.config.roleKeys.includes('author'))!;
  const draft=works.createDraft({projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},directoryId:'dir-'+projectId,clientRequestId:randomUUID(),requirement:{title:'Synthetic numeric metering '+projectId,markdown:'Only a fixed local synthetic document; no external tools.',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'Own document'}],attachments:[]}});
  const scope={projectId,teamId:team.id,workId:draft.id,origin:draft.origin};
  const work=works.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
  // Non-tested preparation and acceptance precondition uses the existing
  // executionFixture pattern: actual store/plan/control, explicit controlled
  // M14 identity. The two metered child runs below are NOT prepared this way.
  const leadTask=store.createTask({projectId,dirId:'dir-'+projectId,cwd,title:'Controlled plan fixture',selection:{driverId:DRIVER,profileId:PROFILE,tier:'ask',model:MODEL,effort:EFFORT}});
  const leadBinding=store.createBinding({task_id:leadTask,driver_id:DRIVER,profile_id:PROFILE,continuation_hash:botCanonicalDigest(leadTask),state_root:join(root,'preparation-'+projectId),cwd_identity:cwd});
  store.confirmNative(leadBinding,'controlled-preparation-'+randomUUID());
  const leadRun=randomUUID();store.insertRun({runId:leadRun,taskId:leadTask,projectId,driverId:DRIVER,bindingId:leadBinding,generation:1,owner:{instanceId:owner,pid:process.pid,startedAt:null},launchPlanHash:sha(leadTask)});
  store.attachRunProcess(leadRun,leadTask,500000+process.pid*10+(++serial),null); // controlled fixture identity, no actual OS PID operation
  const leadTurn=store.acceptTurn({taskId:leadTask,clientInputId:'plan-'+randomUUID(),text:'Only the controlled numeric plan',sourceKind:'system'}).turn;
  store.dispatchTurn(leadTurn.turn_id,leadRun);store.startTurn(leadTurn.turn_id,'controlled-preparation-turn-'+randomUUID());
  const source:BotPlanActor={taskId:leadTask,runId:leadRun,turnId:leadTurn.turn_id};prepSources.add(sourceKey(source));
  actors.register({projectId,teamId:team.id,workId:work.id,instanceId:lead.id,instanceRevisionId:lead.revision.id,taskId:leadTask,context:{phase:'preparation'}});
  const document:PlanDocument={requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'Synthetic document'}],entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:author.id,roleKey:author.revision.config.roleKeys[0],goal:'Record local synthetic document',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest}],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'fixture-only-policy-reference',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'Local synthetic result'}],failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'block'}}],checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'Numeric fixture scope only',baseRevisionId:null,revisionReason:null};
  const plan=plans.submitPlan(source,{workId:work.id,clientRequestId:randomUUID(),document});expect(plan.state).toBe('validated');
  const launch=new BotLaunchService(works,teams,{inspect:context=>({executionFactsDigest:sha('controlled setup only'),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?plans.checkForLaunch(context):{key,state:'verified',expected:'controlled fixture only',actual:'No actual provider/native qualification',evidence:[{id:'controlled-'+key,digest:sha(key)}]})}),accept:(context,runId)=>plans.sealForRun(context,runId)});
  const prep=launch.prepareWork({...scope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation!.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest!},previousRejectedReceiptId:null});expect(prep.state).toBe('prepared');
  const accepted=launch.acceptWork({...scope,clientRequestId:prep.clientRequestId,intentDigest:prep.intentDigest,prepareId:prep.prepareId});expect(accepted.state).toBe('accepted');const workRunId=accepted.run!.id;authorizedSetupRuns.add(workRunId);
  const ctl=control.decide({projectId,teamId:team.id,workId:work.id,workRunId,clientRequestId:randomUUID(),expectedVersion:plans.hostRun(workRunId).run.version,action:'continue',reason:'Controlled test prerequisite only'});expect(ctl.state).toBe('running');
  const node=plans.hostNode(workRunId,'one').node,attempt=attempts.reserve(source,{workRunId,node:node.contract.ref,contractDigest:node.row.contract_digest,instruction:'Only the approved local synthetic document'});
  const intent=attempts.beginDispatch(source,attempt.id);expect(intent.mayIssueNative).toBe(true);
  const taskId=store.createTask({projectId,dirId:'dir-'+projectId,cwd,title:'Original synthetic metered member',parentTaskId:leadTask,selection:{driverId:DRIVER,profileId:PROFILE,tier:'ask',model:MODEL,effort:EFFORT}}),delegationId=randomUUID(),agentAttemptId=randomUUID();
  const first=store.acceptTurn({taskId,clientInputId:'delegate-'+agentAttemptId,text:'Fixed numeric fixture input A',sourceKind:'delegation'}).turn;
  // Controlled, known accepted delegation prerequisite only, exact own IDs.
  // No native run, usage, completion, budget, or admission is fabricated.
  db.prepare('INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(delegationId,leadTask,taskId,leadRun,'{}','write',intent.attempt.requestKey,'queued',new Date().toISOString(),new Date().toISOString());
  db.prepare('INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,?,?,?,?,?)').run(agentAttemptId,delegationId,1,'initial','{}',first.turn_id,new Date().toISOString());
  const receipt=attempts.reconcileDelegation(attempt.id);expect(receipt.state).toBe('dispatched');expect(receipt.actual).toMatchObject({taskId,delegationId,attemptId:agentAttemptId});
  ownChildren.add(taskId);prepSources.delete(sourceKey(source));store.endTurn(leadTurn.turn_id,'completed');store.finishRun(leadRun,leadTask,'stopped',null);
  expect(store.inputForTurn(first.turn_id)).toMatchObject({status:'accepted',run_id:null,native_turn_id:null});
  return {projectId,scope,workId:work.id,workRunId,memberId:author.id,attemptId:attempt.id,taskId,delegationId,agentAttemptId,cwd,firstTurnId:first.turn_id};
 }
 type Scope=ReturnType<typeof makeScope>;
 async function open(scope:Scope){
  const stateRoot=join(root,'controlled-state-'+scope.projectId);mkdirSync(stateRoot,{mode:0o700});
  const spec=compileManagedContext({soul:'Synthetic metering only',scope:'Own exact local data',sop:'No external effects',common:'Fixed numeric fixture'});
  const input:OpenRunInput={taskId:scope.taskId,driverId:DRIVER,profileId:PROFILE,executable:{path:inertExecutable,version:VERSION},cwd:scope.cwd,stateRoot,env:{HOME:stateRoot},compatibility:{extensions:false,controlledMeteringFixture:1},model:MODEL,managedEffort:EFFORT,tier:'ask'};
  const observation=observeManagedNativeLaunch(input),capability:ManagedContextCapability={proofId:'controlled-fixture:'+scope.taskId,proofDigest:sha(scope.taskId),driverId:DRIVER,executableDigest:observation.executableDigest,version:VERSION,configurationDigest:observation.configurationDigest,channel:'developer-instructions',continuity:'native-persistent',staticProof:sha('fixture role'),manualCompressionProof:sha('fixture manual'),automaticCompressionProof:sha('fixture auto'),currentReadProof:sha('fixture read'),effectBoundaryProof:sha('fixture effect'),frozenRestoreProof:sha('fixture restore'),notification:{kind:'none'}};
  const before=nativeCarriers.length;
  const handle=await runs.open({...input,managedContext:{spec,capability,verifyEffectiveLaunch:(o,options)=>{
   const real=store.run(o.runId);return !!real&&real.task_id===scope.taskId&&real.binding_id===o.bindingId&&real.generation===o.generation&&o.target.configurationDigest===observation.configurationDigest&&o.target.executableDigest===observation.executableDigest&&o.target.profileId===PROFILE&&o.target.cwd.path===scope.cwd&&options.cwd===scope.cwd&&options.model===MODEL&&options.managedEffort===EFFORT&&options.tier==='ask'&&options.managedContext?.payloadDigest===spec.payloadDigest&&!options.hostBusinessCli&&!options.projectContextMcp&&!options.browserMcp;
  }}});
  expect(nativeCarriers.length).toBe(before+1);const carrier=nativeCarriers.at(-1)!;expect(carrier.opened?.managedContext?.payloadDigest).toBe(spec.payloadDigest);
  const run=store.run(handle.runId)!,binding=store.binding(handle.bindingId)!;
  expect(run).toMatchObject({task_id:scope.taskId,binding_id:handle.bindingId,driver_id:DRIVER,generation:handle.generation,state:'active'});
  expect(binding).toMatchObject({task_id:scope.taskId,profile_id:PROFILE,driver_id:DRIVER,native_id:carrier.threadId,native_confirmed_at:expect.any(String)});
  return {handle,carrier};
 }
 type Live=Awaited<ReturnType<typeof open>>;
 function next(scope:Scope,text:string){return store.acceptTurn({taskId:scope.taskId,clientInputId:'fixed-'+randomUUID(),text,sourceKind:'system'}).turn.turn_id;}
 const eventRows=(s:Scope,kind:string)=>rows('SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type=? ORDER BY seq',s.taskId,kind).map(r=>({seq:r.seq,body:JSON.parse(r.payload)}));
 async function dispatch(s:Scope,l:Live,turnId:string){
  const accepted=store.inputForTurn(turnId)!;expect(accepted).toMatchObject({task_id:s.taskId,status:'accepted',run_id:null,native_turn_id:null});
  const claimed=admissions.tryClaim(s.taskId,turnId);expect(claimed.granted).toBe(true);
  const a=claimed.admission!;expect(a.input).toMatchObject({workId:s.workId,workRunId:s.workRunId,attemptId:s.attemptId,memberId:s.memberId,taskId:s.taskId,turnId,profileId:PROFILE,model:MODEL,effort:EFFORT});
  const native=await runs.dispatch(l.handle.runId,turnId,{clientInputId:accepted.client_input_id,text:JSON.parse(accepted.input_ref).text,...choice},async()=>{admissions.beforeNativeIssue(s.taskId,turnId,l.handle.runId,choice);return true;});
  expect(native?.nativeTurnId).toBeTruthy();const actual=store.inputForTurn(turnId)!;expect(actual).toMatchObject({task_id:s.taskId,run_id:l.handle.runId,native_turn_id:native!.nativeTurnId,status:'started'});
  const operation=budget.summary(s.workId).operations.find(o=>o.id===a.budgetOperationId)!;expect(operation).toMatchObject({state:'issued',input:{taskId:s.taskId,turnId,attemptId:s.attemptId}});
  return {s,l,turnId,nativeTurnId:native!.nativeTurnId,clientInputId:accepted.client_input_id,admissionId:a.id,opId:a.budgetOperationId!};
 }
 type Issued=Awaited<ReturnType<typeof dispatch>>;
 async function settleKnown(t:Issued){
  t.l.carrier.complete(t.nativeTurnId);await wait(()=>expect(store.inputForTurn(t.turnId)?.status).toBe('completed'));
  const receipt=originalM14TurnTerminal(store,t.s.taskId,t.turnId)!;expect(receipt).toBeTruthy();expect(receipt.turn.run_id).toBe(t.l.handle.runId);expect(receipt.turn.native_turn_id).toBe(t.nativeTurnId);
  const booked=budget.settle(t.opId,receipt.receiptId);expect(budget.settle(t.opId,receipt.receiptId)).toEqual(booked);
  expect(admissions.release(t.s.taskId,t.turnId,receipt.receiptId).state).toBe('released');
  return {t,receipt,booked};
 }
 return {root,db,store,runs,admissions,budget,plans,attempts,makeScope,open,next,dispatch,settleKnown,record,rows,count,eventRows};
}

// The suite is intentionally prepared but not run until the coordinator
// supplies exact new candidate manifest and confirms all event payload names.
// New interfaces were communicated by coordinator before source freeze.
it('A065 controlled Codex: real host exact cumulative delta, duplicate, late dependency and isolated unknown accounting',async()=>{
 const f=rig(),main=f.makeScope('main'),other=f.makeScope('other'),unknown=f.makeScope('unresolved');
 const l=await f.open(main),c=l.carrier;
 const sameSession=f.eventRows(main,'run.session_ready');expect(sameSession).toHaveLength(1);expect(sameSession[0].body).toMatchObject({runId:l.handle.runId,bindingId:l.handle.bindingId,resumed:false,codexUsageProtocol:'codex-app-server-0.173.0'});
 const visibleAtTerminal:{turnId:string;terminalSeq:number;sealSeq:number|null}[]=[];
 const stopObserve=f.store.subscribe(e=>{if(e.taskId!==main.taskId||e.type!=='turn.ended')return;const turnId=(e.payload as {turnId:string}).turnId;const seal=f.eventRows(main,'turn.codex-usage-sealed').find(v=>v.body.turnId===turnId);visibleAtTerminal.push({turnId,terminalSeq:e.seq,sealSeq:seal?.seq??null});});
 const a=await f.dispatch(main,l,main.firstTurnId);
 const frameA1=c.frame(a.nativeTurnId,samples.A1),frameA2=c.frame(a.nativeTurnId,samples.A2);
 c.report(frameA1);c.report(frameA1);c.report(frameA2);c.report(frameA2);
 const first=await f.settleKnown(a);
 expect(first.booked.usage).toMatchObject({outcome:'issued-terminal',tokens:23,estimateMicros:null,chargedMicros:null,currency:null,codexUsage:{kind:'codex-reported-thread-delta-v1',nativeThreadId:c.threadId,nativeTurnId:a.nativeTurnId,previousDigest:null,baseline:'fresh-zero',status:'known',unit:'reported-thread-tokens',coverage:'observed-cumulative-delta'}});
 expect(f.eventRows(main,'turn.codex-usage-observed')).toHaveLength(2);expect(f.eventRows(main,'turn.codex-usage-sealed')).toHaveLength(1);
 const originalA=f.eventRows(main,'turn.codex-usage-observed');c.report(frameA2);expect(f.eventRows(main,'turn.codex-usage-observed')).toEqual(originalA);expect(f.eventRows(main,'turn.codex-usage-conflict')).toHaveLength(0);
 const b=await f.dispatch(main,l,f.next(main,'Fixed numeric fixture input B'));
 expect(b.nativeTurnId).not.toBe(a.nativeTurnId);
 const frameB1=c.frame(b.nativeTurnId,samples.B1),frameB2=c.frame(b.nativeTurnId,samples.B2);
 c.report(frameB1);c.report(frameB1);c.report(frameB2);c.report(frameB2);
 const second=await f.settleKnown(b);
 expect(second.booked.usage).toMatchObject({outcome:'issued-terminal',tokens:7,estimateMicros:null,chargedMicros:null,currency:null,codexUsage:{kind:'codex-reported-thread-delta-v1',nativeThreadId:c.threadId,nativeTurnId:b.nativeTurnId,previousDigest:first.booked.usage!.codexUsage!.digest,baseline:'previous-endpoint',status:'known',unit:'reported-thread-tokens',coverage:'observed-cumulative-delta'}});
 expect(f.eventRows(main,'turn.codex-usage-observed')).toHaveLength(4);expect(f.eventRows(main,'turn.codex-usage-sealed')).toHaveLength(2);
 const sealed=f.eventRows(main,'turn.codex-usage-sealed'),terminal=f.eventRows(main,'turn.ended'),observations=f.eventRows(main,'turn.codex-usage-observed');
 stopObserve();expect(visibleAtTerminal).toEqual([{turnId:a.turnId,terminalSeq:terminal[0].seq,sealSeq:sealed[0].seq},{turnId:b.turnId,terminalSeq:terminal[1].seq,sealSeq:sealed[1].seq}]);
 expect(sealed[0].seq).toBeLessThan(terminal[0].seq);expect(sealed[1].seq).toBeLessThan(terminal[1].seq);
 const expectedIdentity={taskId:main.taskId,runId:l.handle.runId,bindingId:l.handle.bindingId,generation:l.handle.generation,nativeThreadId:c.threadId,profileId:PROFILE,model:MODEL,effort:EFFORT,protocol:'codex-app-server-0.173.0',resumed:false,readySeq:sameSession[0].seq};
 const normalized=(v:{last:Counter;total:Counter})=>({last:{...v.last,cacheWriteInputTokens:null},total:{...v.total,cacheWriteInputTokens:null}});
 for(const [idx,pair] of [[0,{turn:a,value:samples.A1}],[1,{turn:a,value:samples.A2}],[2,{turn:b,value:samples.B1}],[3,{turn:b,value:samples.B2}]] as const){
  const observed=observations[idx],turn=pair.turn,wanted=normalized(pair.value);
  const start=f.eventRows(main,'turn.started').find(e=>e.body.turnId===turn.turnId)!,dispatch=f.eventRows(main,'turn.dispatching').find(e=>e.body.turnId===turn.turnId)!;
  expect(observed.body).toMatchObject({...expectedIdentity,turnId:turn.turnId,nativeTurnId:turn.nativeTurnId,clientInputId:turn.clientInputId,dispatchSeq:dispatch.seq,startedSeq:start.seq,sample:wanted,digest:botCanonicalDigest(wanted)});
  expect(sameSession[0].seq).toBeLessThan(dispatch.seq);expect(dispatch.seq).toBeLessThan(start.seq);expect(start.seq).toBeLessThan(observed.seq);
 }
 expect(sealed[0].body).toMatchObject({...expectedIdentity,turnId:a.turnId,nativeTurnId:a.nativeTurnId,clientInputId:a.clientInputId,samples:observations.slice(0,2).map(v=>({seq:v.seq,digest:v.body.digest})),end:normalized(samples.A2).total,baseline:'fresh-zero',previous:null,tokens:23,digest:first.booked.usage!.codexUsage!.digest});
 expect(sealed[1].body).toMatchObject({...expectedIdentity,turnId:b.turnId,nativeTurnId:b.nativeTurnId,clientInputId:b.clientInputId,samples:observations.slice(2).map(v=>({seq:v.seq,digest:v.body.digest})),end:normalized(samples.B2).total,baseline:'previous-endpoint',previous:{turnId:a.turnId,seq:sealed[0].seq,digest:sealed[0].body.digest,terminalSeq:terminal[0].seq},tokens:7,digest:second.booked.usage!.codexUsage!.digest});
 expect(f.eventRows(main,'binding.codex-usage-gap')).toHaveLength(0);
 const original=f.budget.summary(main.workId);expect(original).toMatchObject({usedManagedTurns:2,reservedManagedTurns:0,unknownOperations:0,conflictingOperations:[],observedUsage:{trackedOperations:2,tokens:{knownTokens:30,knownOperations:2,unknownOperations:0},actualCharges:{totals:[],unknownOperations:2},clientEstimates:{totals:[],unknownOperations:2}}});
 expect(original.operations).toHaveLength(2);expect(original.operations.every(o=>o.input.attemptId===main.attemptId&&o.input.taskId===main.taskId&&o.input.profileId===PROFILE&&o.input.model===MODEL)).toBe(true);
 expect(f.budget.current(main.workId).policy.hardMoneyLimit).toBeNull();
 f.record('A065-01-fresh-two-real-host-receipts',{main,scope:'same exact synthetic thread/generation/task/attempt, real original dispatch/start/terminal and budget authority',runId:l.handle.runId,bindingId:l.handle.bindingId,generation:l.handle.generation,version:VERSION,model:MODEL,profile:PROFILE,first:first.booked,second:second.booked,original,firstTerminal:first.receipt.identity,secondTerminal:second.receipt.identity,actualObservations:f.eventRows(main,'turn.codex-usage-observed'),actualSeals:sealed,terminal,visibleAtTerminal});

 // One completely independent Work and actual own original metered turn;
 // late disagreement on the first thread cannot alter this ownership/ledger.
 const ol=await f.open(other),o=await f.dispatch(other,ol,other.firstTurnId);ol.carrier.report(ol.carrier.frame(o.nativeTurnId,samples.C1));const bookedOther=await f.settleKnown(o);expect(bookedOther.booked.usage).toMatchObject({tokens:5,chargedMicros:null,estimateMicros:null,currency:null});await f.runs.close(ol.handle.runId);
 const otherBefore=f.budget.summary(other.workId);
 // A new independent controlled turn with no actual completed native marker.
 // Model/native never called; this fixture demonstrates honest operation
 // unknown and is never resumed, re-issued or copied after closure.
 const ul=await f.open(unknown),u=await f.dispatch(unknown,ul,unknown.firstTurnId);ul.carrier.report(ul.carrier.frame(u.nativeTurnId,samples.U1));await f.runs.close(ul.handle.runId);
 const unknownTerminal=originalM14TurnTerminal(f.store,unknown.taskId,u.turnId)!;expect(unknownTerminal?.turn.status).toBe('unknown');
 const unknownBook=f.budget.settle(u.opId,unknownTerminal.receiptId);expect(unknownBook.state).toBe('unknown');expect(unknownBook.usage).toMatchObject({outcome:'unknown',tokens:null,estimateMicros:null,chargedMicros:null,currency:null});
 expect(f.eventRows(unknown,'turn.codex-usage-sealed')).toHaveLength(0);f.admissions.markUnknown(unknown.taskId,u.turnId,'Original controlled turn ended without native terminal');expect(f.admissions.listForWork(unknown.workId).find(v=>v.id===u.admissionId)?.state).toBe('unknown');const unknownBefore=f.budget.summary(unknown.workId);
 f.record('A065-02-independent-and-original-unknown',{other,unknown,otherBefore,unknownBefore,unknownTerminal:unknownTerminal.identity,unknownReceipt:unknownBook,knownUnrelatedOperation:bookedOther.booked});

 // Repeat of a genuine already-observed frame has no count or new invoice.
 // A naturally late distinct numeric observation for exact old turn instead
 // invalidates its previously booked endpoint and the actual dependent one.
 const usageRowsBefore=f.rows('SELECT id,state,usage_json,usage_digest,issued_at,settled_at FROM bot_budget_operations WHERE work_id=? ORDER BY rowid',main.workId);
 c.report(frameA2);c.report(frameB2);expect(f.eventRows(main,'turn.codex-usage-observed')).toHaveLength(4);expect(f.eventRows(main,'turn.codex-usage-conflict')).toHaveLength(0);expect(f.budget.summary(main.workId)).toEqual(original);
 const competing=c.frame(a.nativeTurnId,samples.LATE_A);c.report(competing);c.report(competing);
 expect(f.eventRows(main,'turn.codex-usage-conflict')).toHaveLength(1);
 const late=f.eventRows(main,'turn.codex-usage-conflict')[0];expect(late.body).toMatchObject({...expectedIdentity,turnId:a.turnId,nativeTurnId:a.nativeTurnId,clientInputId:a.clientInputId,originalEventSeq:sealed[0].seq,originalDigest:sealed[0].body.digest,candidateDigest:botCanonicalDigest(normalized(samples.LATE_A)),candidateSample:normalized(samples.LATE_A),reason:'late-or-competing-native-observation'});
 expect(f.eventRows(main,'turn.codex-usage-observed')).toEqual(observations);expect(f.eventRows(main,'turn.codex-usage-sealed')).toEqual(sealed);
 const after=f.budget.summary(main.workId);expect(after).toMatchObject({usedManagedTurns:2,reservedManagedTurns:0,unknownOperations:2,observedUsage:{trackedOperations:2,tokens:{knownTokens:0,knownOperations:0,unknownOperations:2},actualCharges:{totals:[],unknownOperations:2},clientEstimates:{totals:[],unknownOperations:2}}});
 expect(new Set(after.conflictingOperations)).toEqual(new Set([a.opId,b.opId]));
 expect(after.operations.map(o=>o.usage)).toEqual(original.operations.map(o=>o.usage));
 expect(f.rows('SELECT id,state,usage_json,usage_digest,issued_at,settled_at FROM bot_budget_operations WHERE work_id=? ORDER BY rowid',main.workId)).toEqual(usageRowsBefore);
 expect(f.budget.summary(other.workId)).toEqual(otherBefore);expect(f.budget.summary(unknown.workId)).toEqual(unknownBefore);
 expect(f.store.inputForTurn(a.turnId)?.status).toBe('completed');expect(f.store.inputForTurn(b.turnId)?.status).toBe('completed');expect(f.store.inputForTurn(u.turnId)?.status).toBe('unknown');
 expect(()=>f.budget.settle(a.opId,first.receipt.receiptId)).toThrow('异值冲突');expect(()=>f.budget.settle(a.opId,first.receipt.receiptId)).toThrow('异值冲突');
 expect(f.count("SELECT count(*) FROM bot_work_events WHERE kind='budget-receipt-conflict' AND causation_id=?",a.opId)).toBe(1);
 expect(f.rows('SELECT id,state,usage_json,usage_digest,issued_at,settled_at FROM bot_budget_operations WHERE work_id=? ORDER BY rowid',main.workId)).toEqual(usageRowsBefore);
 expect(f.budget.summary(other.workId)).toEqual(otherBefore);expect(f.budget.summary(unknown.workId)).toEqual(unknownBefore);
 await f.runs.close(l.handle.runId);expect(f.count('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL')).toBe(0);
 expect(l.carrier.turns).toHaveLength(2);expect(ol.carrier.turns).toHaveLength(1);expect(ul.carrier.turns).toHaveLength(1);expect(f.count("SELECT count(*) FROM bot_work_events WHERE kind='native-turn-issue-authorized'")).toBe(4);expect(f.count('SELECT count(*) FROM bot_budget_operations')).toBe(4);
 expect(f.count("SELECT count(*) FROM bot_admissions WHERE state='unknown'")).toBe(1);expect(f.count("SELECT count(*) FROM agent_turns WHERE status='unknown'")).toBe(1);expect(f.count("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed')")).toBe(0);
 expect(f.count('SELECT count(*) FROM ai_providers')).toBe(0);expect(f.count('SELECT count(*) FROM app_secrets')).toBe(0);expect(f.count('SELECT count(*) FROM bot_native_profile_probes')).toBe(0);
 f.record('A065-03-conflict-and-retained-originals',{main,original,after,originalReceiptRowsUnchanged:usageRowsBefore,conflicts:f.eventRows(main,'turn.codex-usage-conflict'),unrelatedWorkUnchanged:true,originalUnknownUnchanged:true,noAdditionalNativeIssue:true,physicalNativeSpawns:0,externalProviderCalls:0,notFormalActualProviderUsage:true});
},90000);
