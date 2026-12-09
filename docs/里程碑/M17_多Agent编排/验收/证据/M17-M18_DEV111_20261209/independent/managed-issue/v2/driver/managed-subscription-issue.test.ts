// DEV111 controlled local managed Codex subscription issuance ordering regression. No actual native
// CLI, App, model, account, credentials, network or project command. Fixed
// numeric protocol data in an inert test carrier; actual Host/M14/SQLite
// and budget implementation. Not an actual native qualification or E test.
import Database from 'better-sqlite3';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,realpathSync,writeFileSync,readFileSync,statSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {beforeEach,afterEach,afterAll,expect,it,vi} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {AgentRunService,type OpenRunInput} from '../agent/agent-run-service';
import {DriverError,Emitter,type AgentDriver,type DriverInstance,type DriverOpenOptions,type TurnInput,type ManagedSubscriptionTurnChoice,type ManagedSubscriptionTurnPreparation} from '../agent/driver';
import {bindCodexSubscriptionTarget,codexSubscriptionAccountFingerprint,type CodexSubscriptionBinding} from '../agent/codex-subscription-binding';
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

const privateRoot=realpathSync(process.env.WY_DEV111_ISSUE_ROOT!);
if(!/^\/private\/tmp\/willyou-dev111-managed-issue-review\.[A-Za-z0-9]+$/.test(privateRoot))throw Error('new private root only');
if(process.env.HOME!==join(privateRoot,'home')||process.env.CODEX_HOME!==join(privateRoot,'state'))throw Error('isolated empty environment only');
const casesRoot=join(privateRoot,'cases');mkdirSync(casesRoot,{mode:0o700});
const assertions:Record<string,unknown>[]=[];const closures:Record<string,unknown>[]=[];
const record=(id:string,value:Record<string,unknown>)=>assertions.push({id,...value});
let rootBase:string;
beforeEach(()=>{rootBase=realpathSync(mkdtempSync(join(casesRoot,'case-')));});
afterAll(()=>writeFileSync(join(privateRoot,'evidence','controlled-issue-observations.json'),JSON.stringify({kind:'actual local SQLite/M17 admission/M14 order, synthetic proof and recording driver only',pid:process.pid,assertions,closures,actualNative:0,external:0,actualCredentials:0},null,2)+'\n',{mode:0o600}));
const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const PROFILE='dev111-controlled-codex-profile',MODEL='controlled-local-document-model',EFFORT='high',VERSION='0.173.0';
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
 accountCurrent=true;prepareBarrier?:Promise<void>;prepareCount=0;discardCount=0;prepared=false;
 trace:(stage:string)=>void=()=>{};
 async prepareManagedSubscriptionTurn(input:ManagedSubscriptionTurnChoice):Promise<ManagedSubscriptionTurnPreparation>{
  this.prepareCount++;expect(input.model).toBe(MODEL);expect(input.effort).toBe(EFFORT);expect(input.tier).toBe('ask');
  this.trace('prepare-enter');if(this.prepareBarrier)await this.prepareBarrier;
  this.prepared=true;this.trace('prepare-return');
  return {assertCurrent:()=>{if(!this.prepared||!this.accountCurrent)throw new DriverError('REJECTED','Controlled current subscription observation no longer matches');},
    discard:()=>{this.discardCount++;this.prepared=false;}};
 }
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
  expect(this.prepared).toBe(true);expect(this.accountCurrent).toBe(true);this.trace('driver-start-read-durable-SQL');this.prepared=false;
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
afterEach(async context=>{
 // Fresh synthetic test data only; preserve a failed test's own diagnostics.
 // Never resume or reissue the controlled unknown turn.
 try{for(const cleanup of ownCleanups.splice(0))await cleanup();
  if(rootBase){
    const path=join(rootBase,'userData','smartdd.db');
    if(existsSync(path)){
      const st=statSync(path,{bigint:true});const sidecars=['-wal','-shm','-journal'].filter(s=>existsSync(path+s));
      closures.push({test:context.task.name,workerPid:process.pid,database:path,dev:String(st.dev),ino:String(st.ino),size:String(st.size),sha256:sha(readFileSync(path)),sidecars,closed:true,retained:true});
    }
  }
 }finally{rootBase='';}
});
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
 let authorityCurrent=true;const revokeAuthority=()=>{authorityCurrent=false;};
 const now=()=>Date.now(),works=new BotWorkService(db,join(root,'work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)});
 const config=new BotConfigurationService(db,join(root,'config-content'),{now});
 const teams=new BotTeamService(config,now,undefined,works.clock),prepSources=new Set<string>();
 const nativeCarriers:ControlledCodex[]=[],drv:AgentDriver={id:DRIVER,command:'fixture-never-executed',create:()=>{const i=new ControlledCodex();nativeCarriers.push(i);return i;}};
 const owner='a065-private-controlled-host:'+randomUUID();
 const runs=new AgentRunService({store,drivers:new Map([[DRIVER,drv]]),processes:{read:pid=>nativeCarriers.some(c=>c.syntheticPid===pid)?{pid,startedAt:'controlled-numeric-birth-'+pid}:null,state:identity=>nativeCarriers.some(c=>c.syntheticPid===identity.pid&&!c.closed)?'running':'stopped'},host:{instanceId:owner,pid:process.pid,startedAt:null}});
 const rows=(sql:string,...args:any[])=>db.prepare(sql).all(...args) as any[];
 const count=(sql:string,...args:any[])=>Number(db.prepare(sql).pluck().get(...args));
 ownCleanups.push(async()=>{try{await runs.closeAll();}finally{db.close();}});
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
 function buildInput(scope:Scope,variant:'normal'|'missing-binding'|'mismatch-binding'|'missing-final-authority'|'false-final-authority'|'wrong-capability'='normal'){
  const stateRoot=join(root,'controlled-state-'+scope.projectId);mkdirSync(stateRoot,{mode:0o700,recursive:true});
  const spec=compileManagedContext({soul:'Synthetic document observer only',scope:'Own exact local data',sop:'No external effects',common:'Fixed local fixture'});
  const exe={path:inertExecutable,version:VERSION};
  const accountFingerprint=codexSubscriptionAccountFingerprint({requiresOpenaiAuth:true,userId:'synthetic-owner-a',account:{type:'chatgpt',email:null,planType:'pro',workspaceName:null},workspaceRouting:{chatgptAccountId:'synthetic-route-a',backendOrigin:'https://example.invalid',accountRoutingOverride:'NO_CONSTRAINT'}})!;
  expect(accountFingerprint).toMatch(/^[a-f0-9]{64}$/);
  const makeBinding=(fingerprint:string)=>bindCodexSubscriptionTarget({profileId:PROFILE,scopeDigest:sha('owned-private-scope:'+scope.taskId),executable:exe,model:MODEL,effort:EFFORT,catalog:{accountFingerprint:fingerprint,models:[{id:MODEL,name:'Synthetic local document',efforts:[EFFORT],defaultEffort:EFFORT}]}});
  const binding=makeBinding(accountFingerprint);
  const compatibility={source:'login',extensions:false,controlledFixture:1,...(variant==='missing-binding'?{}:{codexSubscriptionBinding:variant==='mismatch-binding'?makeBinding(sha('other synthetic observed identity')):binding})};
  const base:OpenRunInput={taskId:scope.taskId,driverId:DRIVER,profileId:PROFILE,executable:exe,cwd:scope.cwd,stateRoot,env:{HOME:stateRoot},compatibility,model:MODEL,managedEffort:EFFORT,tier:'ask',
   ...(variant==='missing-binding'?{}:{codexSubscriptionBinding:binding}),assertCurrent:()=>{if(!authorityCurrent)throw new DriverError('REJECTED','Controlled current host authority revoked');}};
  const observation=observeManagedNativeLaunch(base),capability:ManagedContextCapability={proofId:'controlled-fixture:'+scope.taskId,proofDigest:sha(scope.taskId),driverId:DRIVER,executableDigest:observation.executableDigest,version:VERSION,configurationDigest:variant==='wrong-capability'?sha('not-authorized-configuration'):observation.configurationDigest,channel:'developer-instructions',continuity:'native-persistent',staticProof:sha('fixture role'),manualCompressionProof:sha('fixture manual'),automaticCompressionProof:sha('fixture auto'),currentReadProof:sha('fixture read'),effectBoundaryProof:sha('fixture effect'),frozenRestoreProof:sha('fixture restore'),notification:{kind:'none'}};
  const verify:NonNullable<NonNullable<OpenRunInput['managedContext']>['verifyEffectiveLaunch']>=(o,options)=>{
   const real=store.run(o.runId);return variant!=='false-final-authority'&&!!real&&real.task_id===scope.taskId&&real.binding_id===o.bindingId&&real.generation===o.generation&&o.target.configurationDigest===observation.configurationDigest&&o.target.executableDigest===observation.executableDigest&&o.target.profileId===PROFILE&&o.target.cwd.path===scope.cwd&&options.cwd===scope.cwd&&options.model===MODEL&&options.managedEffort===EFFORT&&options.tier==='ask'&&options.managedContext?.payloadDigest===spec.payloadDigest&&JSON.stringify(options.codexSubscriptionBinding)===JSON.stringify(binding)&&!options.hostBusinessCli&&!options.projectContextMcp&&!options.browserMcp;
  };
  const input:OpenRunInput={...base,managedContext:{spec,capability,...(variant==='missing-final-authority'?{}:{verifyEffectiveLaunch:verify})}};
  return {input,binding,observation};
 }
 async function open(scope:Scope){
  const q=buildInput(scope),before=nativeCarriers.length;
  const handle=await runs.open(q.input);
  expect(nativeCarriers.length).toBe(before+1);const carrier=nativeCarriers.at(-1)!;
  expect(carrier.opened?.codexSubscriptionBinding).toEqual(q.binding);
  const run=store.run(handle.runId)!,binding=store.binding(handle.bindingId)!;
  expect(run).toMatchObject({task_id:scope.taskId,binding_id:handle.bindingId,driver_id:DRIVER,generation:handle.generation,state:'active'});
  expect(binding).toMatchObject({task_id:scope.taskId,profile_id:PROFILE,driver_id:DRIVER,native_id:carrier.threadId,native_confirmed_at:expect.any(String)});
  return {handle,carrier,binding:q.binding};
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
 return {root,db,store,runs,admissions,budget,plans,attempts,makeScope,open,buildInput,revokeAuthority,nativeCarriers,next,dispatch,settleKnown,rows,count,eventRows};
}

type Rig=ReturnType<typeof rig>;
type Scope=ReturnType<Rig['makeScope']>;
type Live=Awaited<ReturnType<Rig['open']>>;
function deferred(){let release!:()=>void;const hold=new Promise<void>(r=>{release=r;});return {hold,release};}
function claim(f:Rig,s:Scope,l:Live){
 const turnId=s.firstTurnId,accepted=f.store.inputForTurn(turnId)!;
 expect(accepted).toMatchObject({task_id:s.taskId,status:'accepted',run_id:null,native_turn_id:null});
 const result=f.admissions.tryClaim(s.taskId,turnId);expect(result.granted).toBe(true);
 const admission=result.admission!;
 expect(admission.input).toMatchObject({workId:s.workId,workRunId:s.workRunId,attemptId:s.attemptId,memberId:s.memberId,taskId:s.taskId,turnId,profileId:PROFILE,model:MODEL,effort:EFFORT});
 const opId=admission.budgetOperationId!;
 const trace:{stage:string;sql:Record<string,unknown>}[]=[];
 const snapshot=()=>{
  const turn=f.store.inputForTurn(turnId)!;
  const a=f.rows('SELECT state,run_id FROM bot_admissions WHERE id=?',admission.id)[0],b=f.rows('SELECT state,issued_at FROM bot_budget_operations WHERE id=?',opId)[0];
  expect(a).toBeTruthy();expect(b).toBeTruthy();
  return {turnStatus:turn.status,runId:turn.run_id,nativeTurnId:turn.native_turn_id,admissionState:a.state,admissionRunId:a.run_id,
   budgetState:b.state,budgetIssued:!!b.issued_at,issueEvents:f.count("SELECT count(*) FROM bot_work_events WHERE kind='native-turn-issue-authorized' AND causation_id=?",admission.id)};
 };
 const observe=(stage:string)=>trace.push({stage,sql:snapshot()});
 l.carrier.trace=observe;observe('claimed-original-before-dispatch');
 const input={clientInputId:accepted.client_input_id,text:JSON.parse(accepted.input_ref).text,...choice};
 const hostIssue=(assertNativeCurrent?:()=>void)=>{
  expect(typeof assertNativeCurrent).toBe('function');
  assertNativeCurrent!();observe('immediately-before-actual-durable-host-gate');
  const granted=f.admissions.beforeNativeIssue(s.taskId,turnId,l.handle.runId,choice);
  expect(granted).toBe(true);observe('actual-durable-host-gate-committed');
  return granted;
 };
 const key={workId:s.workId,workRunId:s.workRunId,attemptId:s.attemptId,taskId:s.taskId,turnId,clientInputId:accepted.client_input_id,admissionId:admission.id,opId,runId:l.handle.runId,bindingId:l.handle.bindingId};
 return {turnId,accepted,admission,opId,input,trace,snapshot,observe,hostIssue,key};
}
const expectNeverIssued=(c:ReturnType<typeof claim>,l:Live,issuedIntent=false)=>{
 const s=c.snapshot();expect(s.turnStatus).toBe('accepted');expect(s.runId).toBeNull();expect(s.nativeTurnId).toBeNull();
 expect(l.carrier.turns).toHaveLength(0);expect(l.carrier.prepareCount).toBe(1);expect(l.carrier.discardCount).toBe(1);
 expect(s.issueEvents).toBe(issuedIntent?1:0);expect(s.budgetState).toBe(issuedIntent?'issued':'reserved');
 expect(s.admissionRunId).toBe(issuedIntent?l.handle.runId:null);
};

it('DEV111 managed subscription exact binding: genuine M17 durable gate precedes real SQLite M14 dispatch and the single controlled driver start',async()=>{
 const f=rig(),s=f.makeScope('main'),l=await f.open(s),c=claim(f,s,l);
 const answer=await f.runs.dispatch(l.handle.runId,c.turnId,c.input,async(assertNativeCurrent)=>c.hostIssue(assertNativeCurrent));
 expect(answer?.nativeTurnId).toBeTruthy();
 expect(c.trace.map(x=>x.stage)).toEqual(['claimed-original-before-dispatch','prepare-enter','prepare-return','immediately-before-actual-durable-host-gate','actual-durable-host-gate-committed','driver-start-read-durable-SQL']);
 for(const o of c.trace.slice(0,4))expect(o.sql).toMatchObject({turnStatus:'accepted',runId:null,nativeTurnId:null,budgetState:'reserved',budgetIssued:false,issueEvents:0,admissionRunId:null});
 expect(c.trace[4].sql).toMatchObject({turnStatus:'accepted',runId:null,nativeTurnId:null,budgetState:'issued',budgetIssued:true,issueEvents:1,admissionRunId:l.handle.runId});
 expect(c.trace[5].sql).toMatchObject({turnStatus:'dispatching',runId:l.handle.runId,nativeTurnId:null,budgetState:'issued',budgetIssued:true,issueEvents:1,admissionRunId:l.handle.runId});
 expect(l.carrier.turns).toHaveLength(1);expect(l.carrier.prepareCount).toBe(1);expect(l.carrier.discardCount).toBe(1); // Production dispatch finally discards consumed preparation as well.
 expect(c.snapshot()).toMatchObject({turnStatus:'started',runId:l.handle.runId,nativeTurnId:answer!.nativeTurnId,budgetState:'issued',issueEvents:1});
 record('positive-order-before-terminal',{key:c.key,trace:c.trace,observed:c.snapshot(),actualDriverStartCount:l.carrier.turns.length,discardCount:l.carrier.discardCount});
 // Normal independent controlled resource settlement; actual host consumes
 // its recorded terminal. No real provider or native usage claim.
 l.carrier.report(l.carrier.frame(answer!.nativeTurnId,samples.A1));
 const settled=await f.settleKnown({s,l,turnId:c.turnId,nativeTurnId:answer!.nativeTurnId,clientInputId:c.accepted.client_input_id,admissionId:c.admission.id,opId:c.opId});
 expect(c.snapshot()).toMatchObject({turnStatus:'completed',budgetState:'settled',admissionState:'released',issueEvents:1});
 record('positive-order',{key:c.key,trace:c.trace,final:c.snapshot(),receiptId:settled.receipt.receiptId,actualDriverStartCount:l.carrier.turns.length,controlledOnly:true});
 await f.runs.close(l.handle.runId);
});

it.each([
 ['prepare','account'],['prepare','stop'],['prepare','authority'],
 ['host-await','account'],['host-await','stop'],['host-await','authority'],
] as const)('DEV111 preissue invalidated during %s by %s: accepted original, actual durable issue 0, controlled start 0',async(phase,reason)=>{
 const f=rig(),s=f.makeScope('main'),l=await f.open(s),c=claim(f,s,l),barrier=deferred();
 let hostEntered=false,hostGateCalls=0;
 if(phase==='prepare')l.carrier.prepareBarrier=barrier.hold;
 const issue=f.runs.dispatch(l.handle.runId,c.turnId,c.input,async(assertNativeCurrent)=>{
  hostEntered=true;c.observe('host-callback-enter');
  if(phase==='host-await')await barrier.hold;
  // Same ordering as current AgentTaskService: after await, invoke the
  // supplied synchronous current binding guard before durable admission.
  expect(typeof assertNativeCurrent).toBe('function');assertNativeCurrent!();
  hostGateCalls++;return c.hostIssue(assertNativeCurrent);
 });
 const handled=issue.then(v=>({value:v,error:null as string|null}),e=>({value:null,error:String(e)}));
 try{
  await wait(()=>expect(phase==='prepare'?c.trace.some(x=>x.stage==='prepare-enter'):hostEntered).toBe(true));
  expect(c.snapshot()).toMatchObject({turnStatus:'accepted',runId:null,nativeTurnId:null,budgetState:'reserved',issueEvents:0});
  if(reason==='account')l.carrier.accountCurrent=false;
  else if(reason==='authority')f.revokeAuthority();
  else await f.runs.close(l.handle.runId);
 }finally{barrier.release();}
 const actual=await handled;expect(actual.error).toBeTruthy();expect(hostGateCalls).toBe(0);expectNeverIssued(c,l);
 record(phase+'-'+reason,{key:c.key,trace:c.trace,final:c.snapshot(),hostCallbackEntered:hostEntered,hostDurableGateCalls:hostGateCalls,driverStartCount:l.carrier.turns.length,discardCount:l.carrier.discardCount,actualError:actual.error});
 await f.runs.close(l.handle.runId);
});

it('DEV111 ordinary host false decision discards prepared subscription, original remains accepted and no durable issue',async()=>{
 const f=rig(),s=f.makeScope('main'),l=await f.open(s),c=claim(f,s,l);
 const answer=await f.runs.dispatch(l.handle.runId,c.turnId,c.input,async(assertNativeCurrent)=>{expect(typeof assertNativeCurrent).toBe('function');assertNativeCurrent!();c.observe('host-refused-before-durable-gate');return false;});
 expect(answer).toBeNull();expectNeverIssued(c,l);
 record('host-false',{key:c.key,trace:c.trace,final:c.snapshot(),driverStartCount:0,discardCount:l.carrier.discardCount});
 await f.runs.close(l.handle.runId);
});

it('DEV111 final synchronous guard: after a real durable intent but before dispatch, invalidation retains that exact intent and does not issue native',async()=>{
 const f=rig(),s=f.makeScope('main'),l=await f.open(s),c=claim(f,s,l),barrier=deferred();
 let committed=false;
 const issue=f.runs.dispatch(l.handle.runId,c.turnId,c.input,async(assertNativeCurrent)=>{
  const allowed=c.hostIssue(assertNativeCurrent);committed=true;await barrier.hold;return allowed;
 });
 const handled=issue.then(v=>({value:v,error:null as string|null}),e=>({value:null,error:String(e)}));
 try{await wait(()=>expect(committed).toBe(true));expect(c.snapshot()).toMatchObject({turnStatus:'accepted',runId:null,nativeTurnId:null,budgetState:'issued',issueEvents:1});
  l.carrier.accountCurrent=false;
 }finally{barrier.release();}
 const actual=await handled;expect(actual.error).toBeTruthy();expectNeverIssued(c,l,true);
 // Keep the genuine already-committed intent; no automatic refund, rearm or
 // terminal rewriting is asserted. No actual native was issued.
 record('final-current-after-durable-intent',{key:c.key,trace:c.trace,final:c.snapshot(),driverStartCount:0,actualError:actual.error,requiresSeparateOriginalIntentReconcile:true});
 await f.runs.close(l.handle.runId);
});

it.each(['missing-binding','mismatch-binding','wrong-capability','missing-final-authority','false-final-authority'] as const)
 ('DEV111 exact frozen login/qualification open refuses %s before any controlled native open',async variant=>{
 const f=rig(),s=f.makeScope('main'),q=f.buildInput(s,variant);
 const bad=f.runs.open(q.input);
 const reason=variant==='missing-binding'||variant==='mismatch-binding'?'订阅账号':variant==='wrong-capability'?'凭据':'尚未核证';
 await expect(bad).rejects.toThrow(reason);
 const c=f.nativeCarriers;expect(c.every(x=>!x.opened)).toBe(true);expect(c.every(x=>x.turns.length===0)).toBe(true);
 const original=f.store.inputForTurn(s.firstTurnId)!;expect(original).toMatchObject({status:'accepted',run_id:null,native_turn_id:null});
 const childRuns=f.rows('SELECT run_id,state,ended_at FROM capability_runs WHERE task_id=?',s.taskId);
 expect(childRuns.every(r=>r.ended_at!==null&&r.state!=='active')).toBe(true);
 if(variant!=='false-final-authority'){expect(c).toHaveLength(0);expect(childRuns).toHaveLength(0);}
 expect(f.count("SELECT count(*) FROM bot_work_events WHERE kind='native-turn-issue-authorized' AND work_id=?",s.workId)).toBe(0);
 record('open-'+variant,{taskId:s.taskId,turnId:s.firstTurnId,controlledCarriersCreated:c.length,controlledNativeOpened:c.filter(x=>x.opened).length,controlledTurns:c.flatMap(x=>x.turns).length,childRuns,acceptedState:original.status});
 await f.runs.closeAll();
});
