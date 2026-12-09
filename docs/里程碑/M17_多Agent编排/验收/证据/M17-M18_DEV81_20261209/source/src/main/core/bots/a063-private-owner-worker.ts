import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,realpathSync,readFileSync,writeFileSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {acquireBusinessHostOwnership,acquireDatabaseAccess} from '../../db/database-access-gate';
import {registerBusinessHostEpoch} from '../../db/business-host-ownership';
import {openManagedDatabase} from '../../db/managed-client';
import {MacProcessIdentityReader,type ProcessIdentity} from '../applications/process-identity';
import {AgentStore} from '../agent/agent-store';
import {AgentRunService} from '../agent/agent-run-service';
import {AgentTaskService} from '../agent/agent-task-service';
import {DelegationService} from '../agent/delegation-service';
import {GitWorkspaces} from '../agent/git-workspaces';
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
import {BotResultService} from './result-service';
import {M14ResultAuthority} from './m14-result-authority';
import {BotBudgetService} from './budget-service';
import {M14ManagedTurnBudget,originalM14NeverIssued} from './m14-budget-authority';
import {BotAdmissionService} from './admission-service';
import {M14BotResourceAuthority} from './m14-resource-authority';
import {BotWorkControl} from './work-control';
import {BotHostWorkRuntime} from './work-runtime';
import {BotMemoryRuntimeAuthority} from './memory-runtime-authority';
import {BotMemoryService} from './memory-service';
import {NativeDocumentWorkRuntime} from './native-document-work';
import {DocumentEvidenceAuthority} from './document-evidence-authority';
import {BotPrivateWorkspaceService} from './private-workspace';
import {BotPrivateLeadWorkspace} from './private-lead-workspace';
import {OfficialBotMethods} from './official-methods';
import {botLaunchCheckKeys} from '@shared/bot-work';

const root=realpathSync(process.env.WY_A063_ROOT??'');
assert.match(root,/^\/private\/tmp\/willyou-a063-dev76-[A-Za-z0-9]+$/);
assert.equal(root,'/private/tmp/willyou-a063-dev76-7gNfjv');
const mode=process.argv[2],E=join(root,'evidence'),data=join(root,'userData'),file=join(data,'smartdd.db'),project=join(root,'project'),home=join(root,'home');
assert.equal(realpathSync(home),home);assert.equal(process.env.HOME,home);
const reader=new MacProcessIdentityReader(join(E,'willyou-process-identity'));
const sha=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex');
const put=(n:string,x:unknown)=>writeFileSync(join(E,n+'.json'),JSON.stringify(x,null,2)+'\n',{mode:0o600});
const json=(n:string)=>JSON.parse(readFileSync(join(E,n+'.json'),'utf8'));
const self=()=>{const birth=reader.read(process.pid);assert(birth);return birth;};
const identity=(p:string)=>{const v=lstatSync(p,{bigint:true});return {path:realpathSync(p),dev:String(v.dev),ino:String(v.ino),nlink:String(v.nlink)};};
const stable=(v:unknown)=>JSON.stringify(v);
function snapshot(db:Database.Database){
  const tables=(db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all() as string[]);
  const all=Object.fromEntries(tables.map(t=>{assert.match(t,/^[A-Za-z0-9_]+$/);const rows=db.prepare('SELECT * FROM "'+t+'"').all().map(stable).sort();return [t,{count:rows.length,sha256:sha(JSON.stringify(rows))}];}));
  const show=['business_host_epochs','bot_works','bot_work_runs','bot_work_decisions','bot_work_events','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_member_queue_order','agent_turns','agent_events','capability_runs','agent_intents','agent_pending_cleanup','agent_directory_queue','capability_run_processes'];
  const raw=Object.fromEntries(show.map(t=>[t,db.prepare('SELECT * FROM "'+t+'" ORDER BY rowid').all()]));
  return {db:identity(file),gate:identity(join(data,'.business-host-owner.sqlite')),tables:all,raw,migrations:db.prepare('SELECT * FROM __drizzle_migrations ORDER BY id').all(),foreignKeys:db.pragma('foreign_key_check'),integrity:db.pragma('quick_check')};
}
function count(db:Database.Database,table:string){assert.match(table,/^[a-z_]+$/);return Number(db.prepare('SELECT count(*) FROM '+table).pluck().get());}
function expectStopped(ids:ProcessIdentity[]){for(const id of ids)assert.equal(reader.state(id),'stopped');}
function onlyCommand(){return new Promise<void>((resolve,reject)=>{let s='';process.stdin.setEncoding('utf8');process.stdin.on('data',c=>{s+=c;if(s==='close\n'){process.stdin.pause();resolve();}else if(!'close\n'.startsWith(s))reject(Error('Invalid private normal close'));});process.stdin.on('end',()=>{if(s!=='close\n')reject(Error('Private parent closed input without command'));});});}
async function inert(tag:'plan'|'owned'){
  // All children inherit this exact old host’s own process group, with an
  // empty private HOME and no account/endpoint values in the environment.
  const child=spawn(realpathSync('/usr/local/bin/node'),[join(root,'driver','inert-resource.cjs'),tag],{cwd:project,env:process.env,stdio:['pipe','pipe','pipe']});
  let out='',err='';let completed=false;child.stdout!.on('data',c=>{out+=c;});child.stderr!.on('data',c=>{err+=c;});
  const done=new Promise<{code:number|null,signal:NodeJS.Signals|null}>(resolve=>child.once('close',(code,signal)=>{completed=true;resolve({code,signal});}));
  const ready=await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Private child ready timeout')),4000);const check=()=>{if(out.includes('\n')){clearTimeout(timer);resolve();}};child.stdout!.on('data',check);child.once('error',e=>{clearTimeout(timer);reject(e)});check();});
  void ready;const info=JSON.parse(out.split('\n')[0]);assert.equal(info.pid,child.pid);assert.equal(info.tag,tag);assert.equal(info.ready,true);
  const birth=reader.read(child.pid!);assert(birth);assert.equal(reader.state(birth),'running');
  const close=async()=>{if(!completed)child.stdin!.end('close\n');let timeout:ReturnType<typeof setTimeout>|undefined;const outcome=await Promise.race([done,new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(Error('Private child close timeout')),5000)})]);if(timeout)clearTimeout(timeout);assert.deepEqual(outcome,{code:0,signal:null});assert.equal(reader.state(birth),'stopped');assert.equal(err,'');assert.equal(JSON.parse(out.trim().split('\n').at(-1)!).closed,true);return{identity:birth,outcome,stdout:out};};
  return {birth,close,child};
}
function core(db:Database.Database,proof:(a:any)=>boolean){
  const store=new AgentStore(db,{artifactDir:join(data,'agent-artifacts')});
  // Sandbox os.uptime() is not permitted; use the public clock dependency
  // with a real local high-resolution monotonic source, preserving the exact
  // production launch-clock state/transaction logic (not an uptime S test).
  const works=new BotWorkService(db,join(data,'work-content'),{now:Date.now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)});
  const bots=new BotConfigurationService(db,join(data,'config-content'));
  const teams=new BotTeamService(bots,Date.now,undefined,works.clock);
  const actors=new BotActorService(works,teams,proof);
  const plans=new BotPlanService(works,teams,actors);
  const queue=new DirectoryQueue(store),budget=new BotBudgetService(works,new M14ManagedTurnBudget(store));
  const content=new BotContentStore(db,join(data,'work-content'));
  const repo=new BotArtifactRepository(db,content,plans),attempts=new BotAttemptService(works,actors,plans,content,repo,undefined,Date.now,store);
  const documentEvidence=new DocumentEvidenceAuthority({attempts,plans,actors,artifacts:repo});
  const evidence=new BotEvidenceService(attempts,repo,documentEvidence),quality=new BotQualityService(attempts,repo,evidence,actors,plans);
  const results=new BotResultService(works,attempts,new M14ResultAuthority(store));
  const memoryAuthority=new BotMemoryRuntimeAuthority({actors,runtime:{authorize:()=>false},plans,artifacts:repo,attempts,evidence,quality});
  const memory=new BotMemoryService(db,join(data,'memory'),memoryAuthority);
  const leads=new BotPrivateLeadWorkspace(join(data,'private-leads'),store);
  return {store,works,bots,teams,actors,plans,queue,budget,content,repo,attempts,documentEvidence,evidence,quality,results,memoryAuthority,memory,leads};
}
function base(c:ReturnType<typeof core>,db:Database.Database,owner:{instanceId:string;pid:number;startedAt:string}){
  const {store,works,teams,actors,plans,attempts,budget,leads,documentEvidence}=c;
  const launchRequests:string[]=[];
  // No executable or provider is installed into this harness; native
  // resolution is a hard stop recorded as an unexpected test event.
  const runs=new AgentRunService({store,drivers:new Map(),processes:reader,host:owner});
  const tasks=new AgentTaskService({store,runs,resolveLaunch:async()=>{launchRequests.push('unexpected-native-resolution');throw Error('No native launch permitted in A063 local fixture');},profileDriver:()=> 'codex-app-server',userData:data});
  const git=new GitWorkspaces({store,home,recoverySafe:async()=>false,command:async()=>{throw Error('No project command permitted in A063 fixture')}});
  const delegations=new DelegationService({store,runs,tasks,git,roots:()=>[],profile:()=>{throw Error('No native profile')},profiles:()=>[],project:()=>{throw Error('No delegation')}});
  const native=new NativeDocumentWorkRuntime({store,runs,works,teams,actors,plans,attempts,methods:new OfficialBotMethods(db,data),budget,
    profiles:{profileProof:()=>null,status:()=>({detail:'A063 local-only; no real native qualification'} as any),capabilityForHostOnly:()=>null,verifyHostOnlyProjection:()=>false,currentHostOnlyRun:()=>null},
    privateLeads:leads,privateWorkspaces:new BotPrivateWorkspaceService(join(data,'private-workspaces'),db,attempts,plans),documentEvidence,
    businessBusy:id=>tasks.isDispatching(id)||delegations.businessBusy(id)||!!runs.runForTask(id)||!!runs.closingForTask(id)});
  return {...c,runs,tasks,git,delegations,native,launchRequests};
}
type Base=ReturnType<typeof base>;
function domain(f:Base,db:Database.Database,owner:{instanceId:string;pid:number;startedAt:string},expected:{taskId:string;workId:string;runId:string;privatePath:string},old?:any){
  const proof=()=>old?reader.state(old.ownerIdentity)==='stopped'&&reader.state(old.ownedResource)==='stopped'&&reader.ownedGroup(old.ownerIdentity)?.state==='stopped':true;
  const resources=new M14BotResourceAuthority(f.store,f.queue,{
    // Explicit F4 local-document resource prerequisite, not actual provider
    // or native permission. Physical private root and original role still
    // go through current production admission/resource checks.
    inspect:(input,observed)=>{
      if(input.taskId!==expected.taskId||input.workId!==expected.workId||input.workRunId!==expected.runId||input.profileId!=='profile-local'||input.model!=='local-synthetic-text'||observed.cwd!==expected.privatePath||!proof())return {ready:false,reason:'A063 exact controlled original private scope not ready'};
      const allowedIdentity=directoryIdentity(observed.cwd,[observed.cwd]).identity;
      return {ready:true,proof:{kind:'private-documents',id:'local-controlled-a063-'+expected.taskId,digest:botCanonicalDigest(['A063-F4-local-only',expected,allowedIdentity]),allowedIdentity,immutableInputs:true}};
    },
    drain:(input,resource,runId,receiptId)=>{
      assert(old);assert(proof());assert.equal(input.taskId,expected.taskId);assert.equal(input.turnId,old.turnId);assert.equal(runId,null);
      const actual=originalM14NeverIssued(f.store,input.taskId,input.turnId);assert(actual);assert.equal(actual.receiptId,receiptId);
      // Use the *current production* no-issue drain verifier. The outer
      // physical checks add proof; no positive drain flags are synthesized.
      return f.native.resources.drain(input,resource,runId,receiptId);
    },
  });
  const admissions=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,f.budget,owner.instanceId,resources);
  const nativeControl={canContinue:(id:string)=>{
    if(id!==expected.runId||!proof())return {ready:false as const,reason:'A063 exact old owner or scope still unverified'};
    const current=f.plans.hostRun(id);if(current.run.work_id!==expected.workId||current.run.ended_at!==null)return {ready:false as const,reason:'A063 wrong original contract'};
    // F4 controlled eligibility only. Real profile/role qualification is
    // separately checked and remains absent. No model issuance follows.
    return {ready:true as const,proof:{receiptId:'local-controlled-continue-'+expected.taskId,digest:botCanonicalDigest({controlled:'A063 local only',plan:current.plan.digest,taskId:expected.taskId,physical:expected.privatePath,old:old?.ownerIdentity??null})}};
  },verifyCancellation:()=>null,verifyDelivery:()=>null};
  const runtime=new BotHostWorkRuntime({store:f.store,runs:f.runs,tasks:f.tasks,delegations:f.delegations,plans:f.plans,admissions,attempts:f.attempts,budget:f.budget,quality:f.quality,results:f.results,memory:f.memory,memoryAuthority:f.memoryAuthority},nativeControl);
  const control=new BotWorkControl(f.works,f.plans,admissions,f.quality,runtime);runtime.attachControl(control);
  // Local controller/restore/rearm only: intentionally no decision-to-pump
  // wiring and no native adapter. This is not a real UI/native continuation.
  return {admissions,runtime,control};
}
async function run(){
  if(mode==='candidate'){
    // Normal candidate acquisition; rejected candidate never opens business
    // DB. If unexpectedly granted, release without a business startup.
    let granted=false,reason='';try{const gate=await acquireBusinessHostOwnership(data,{timeoutMs:100});granted=true;gate.release();}catch(e){reason=(e as Error).message;}
    put('candidate',{identity:self(),granted,reason,businessDatabaseOpened:false});assert.equal(granted,false);assert.match(reason,/已有运行中的 WillYou 宿主/);return;
  }
  if(mode==='peer'){
    const lease=await acquireDatabaseAccess(data,'shared',{timeoutMs:500});let db:Database.Database|undefined;
    try{db=new Database(file,{readonly:true,fileMustExist:true});db.pragma('query_only=ON');lease.assertHeld();put('peer-before',{identity:self(),queryOnly:db.pragma('query_only',{simple:true}),snapshot:snapshot(db)});
      await onlyCommand();lease.assertHeld();put('peer-after',{identity:self(),snapshot:snapshot(db)});
    }finally{db?.close();lease.release();}put('peer-close',{dbClosed:true,leaseReleased:true});return;
  }
  assert(['old','new'].includes(mode));if(mode==='old'){assert.equal(existsSync(data),false);mkdirSync(data,{mode:0o700});mkdirSync(project,{mode:0o700});}
  else{assert.equal(realpathSync(data),data);assert.equal(realpathSync(project),project);}
  const ownerIdentity=self(),owner={instanceId:randomUUID(),...ownerIdentity};
  const gate=await acquireBusinessHostOwnership(data,{timeoutMs:1200});
  let client:Awaited<ReturnType<typeof openManagedDatabase>>|undefined,planCarrier:Awaited<ReturnType<typeof inert>>|undefined,owned:Awaited<ReturnType<typeof inert>>|undefined,activeDomain:ReturnType<typeof domain>|undefined;
  try{
    client=await openManagedDatabase(file,{processes:reader});const db=client.sqlite;gate.assertHeld();registerBusinessHostEpoch(db,gate,owner,reader);
    if(mode==='old'){
      db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project-local','A063 private plain text',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile-local','Controlled local reference only','codex',1,2)");
      db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('dir-local','project-local',project,1,2);
      let carrierRef:{taskId:string;runId:string;turnId:string}|undefined;
      planCarrier=await inert('plan');const localPlanBirth=planCarrier.birth;
      const f=core(db,a=>!!carrierRef&&a.taskId===carrierRef.taskId&&a.runId===carrierRef.runId&&a.turnId===carrierRef.turnId&&reader.state(localPlanBirth)==='running');
      const template=f.bots.createTemplate({config:{name:'Local controlled document lead',description:'No native qualification or model',avatar:{kind:'initials',color:'#778899'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'profile-local',model:'local-synthetic-text',effort:'high'},skills:[],soul:'只核本轮合成文档',scope:'本轮私有前置',sop:'无外部执行'} });
      const slotId=randomUUID(),team=f.teams.createTeam({projectId:'project-local',name:'A063 private local team',source:{kind:'custom',slots:[{slotId,templateId:template.id,templateRevisionId:template.revision.id}],leadSlotId:slotId}}),member=team.members[0];
      const draft=f.works.createDraft({projectId:'project-local',teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:'dir-local',requirement:{title:'A063 original owned local document',markdown:'A harmless fixture draft. Retain exactly the previously accepted local step.',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'Preserve original input and owner receipt'}],attachments:[]}});
      const scope={projectId:draft.projectId,teamId:draft.teamId,workId:draft.id},originScope={...scope,origin:draft.origin};
      const work=f.works.confirmRequirement({...originScope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});assert(work.confirmation);
      const taskId=randomUUID(),localRoot=f.store.tx(()=>{const claim=f.leads.prepare({workId:work.id,taskId,memberId:member.id,revisionId:member.revision.id},[]);assert.equal(realpathSync(claim.path),claim.path);f.store.createTask({taskId,projectId:'project-local',dirId:null,cwd:claim.path,title:'A063 original local lead',selection:{driverId:'codex-app-server',profileId:'profile-local',model:'local-synthetic-text',effort:'high',tier:'ask',carryExtensions:false}});return claim;});
      const bindingId=f.store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:'profile-local',continuation_hash:botCanonicalDigest(['controlled-plan',taskId]),state_root:join(data,'controlled-plan-state'),cwd_identity:localRoot.path});
      f.store.confirmNative(bindingId,'controlled-local-plan-'+taskId); // test carrier marker; NOT supplier or real native identity
      const planRunId=randomUUID();f.store.insertRun({runId:planRunId,taskId,projectId:'project-local',driverId:'codex-app-server',bindingId,generation:f.store.nextGeneration(bindingId),owner,launchPlanHash:botCanonicalDigest(['controlled-plan',taskId])});
      f.store.attachRunProcess(planRunId,taskId,localPlanBirth.pid,localPlanBirth.startedAt);
      const planTurn=f.store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Controlled local preparation record only',sourceKind:'system'}).turn;
      f.store.dispatchTurn(planTurn.turn_id,planRunId);f.store.startTurn(planTurn.turn_id,'controlled-local-plan-turn-'+taskId);carrierRef={taskId,runId:planRunId,turnId:planTurn.turn_id};
      f.actors.register({...scope,instanceId:member.id,instanceRevisionId:member.revision.id,taskId,context:{phase:'preparation'}});
      const requirement={revisionId:work.requirement.id,digest:work.requirement.digest};
      const checked=f.plans.submitPlan(carrierRef,{workId:work.id,clientRequestId:randomUUID(),document:{requirement,stages:[{id:'phase',title:'Local plain text'}],entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:member.id,roleKey:'lead',goal:'Retain original local text',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',...requirement}],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'Exact text',documentCheck:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Original local text'}}],failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'}}],checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'A063 F4 controlled local plan',baseRevisionId:null,revisionReason:null}});assert.equal(checked.state,'validated');assert(checked.digest);
      const launch=new BotLaunchService(f.works,f.teams,{inspect:context=>({executionFactsDigest:botCanonicalDigest('A063 controlled local prerequisites (not native)'),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?f.plans.checkForLaunch(context):{key,state:'verified',expected:'controlled F4 local fixture only',actual:'not actual native/provider permission',evidence:[{id:'controlled-a063-'+key,digest:botCanonicalDigest(['controlled-a063',key])}]})}),accept:(context,runId)=>f.plans.sealForRun(context,runId)});
      const prep=launch.prepareWork({...originScope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation.id,selectedRoles:[],plan:{id:checked.id,digest:checked.digest},previousRejectedReceiptId:null});assert.equal(prep.state,'prepared');
      const accepted=launch.acceptWork({...originScope,clientRequestId:prep.clientRequestId,intentDigest:prep.intentDigest,prepareId:prep.prepareId});assert.equal(accepted.state,'accepted');assert(accepted.run);const runId=accepted.run.id;
      const planClose=await planCarrier.close();planCarrier=undefined;f.store.endTurn(planTurn.turn_id,'completed');f.store.finishRun(planRunId,taskId,'stopped',null);
      const expected={taskId,workId:work.id,runId,privatePath:localRoot.path};
      // F4 prelaunch cut: original host acceptance is durable before the
      // M14 task scheduler attaches. Production constructor observes this
      // exact queue and holds it (normal startupQueuePaused). No synthetic
      // paused flag, omitted permission guard, or automatic native pump.
      const clientInputId=randomUUID(),text='Original accepted local document step. No provider or native issue.';const turn=f.store.acceptTurn({taskId,clientInputId,text,sourceKind:'system'}).turn;
      const hostBase=base(f,db,owner);assert.equal(hostBase.tasks.status(taskId),'stopped');activeDomain=domain(hostBase,db,owner,expected);
      const independentActualQualification=hostBase.native.control.canContinue(runId);assert.equal(independentActualQualification.ready,false);
      const first=activeDomain.control.decide({...scope,workRunId:runId,clientRequestId:randomUUID(),expectedVersion:f.plans.hostRun(runId).run.version,action:'continue',reason:'Explicit F4 local test start of confirmed original Work'});assert.equal(first.state,'running');
      const claim=activeDomain.admissions.tryClaim(taskId,turn.turn_id);assert.equal(claim.granted,true);assert(claim.admission);const op=claim.admission.budgetOperationId;assert(op);
      // Real stored preparing run before any native dispatch; bind it to
      // this actual owner. No native process is falsely attached to it.
      const preparingRunId=randomUUID();f.store.insertRun({runId:preparingRunId,taskId,projectId:'project-local',driverId:'codex-app-server',bindingId,generation:f.store.nextGeneration(bindingId),owner,launchPlanHash:botCanonicalDigest(['local-preissue',turn.turn_id])});
      assert.equal(f.store.run(preparingRunId)?.state,'preparing');assert.equal(f.store.run(preparingRunId)?.pid,null);assert.equal(f.store.turn(turn.turn_id)?.run_id,null);
      owned=await inert('owned');gate.assertHeld();
      assert.equal(hostBase.tasks.status(taskId),'stopped');assert.equal(f.store.turn(turn.turn_id)?.status,'accepted');assert.equal(f.budget.summary(work.id).operations[0].state,'reserved');assert.deepEqual(hostBase.launchRequests,[]);
      put('old-ready',{owner,ownerIdentity,ownedResource:owned.birth,planCarrier:planClose,expected,scope,originScope,turnId:turn.turn_id,clientInputId,text,admissionId:claim.admission.id,sequence:claim.admission.sequence,budgetOperationId:op,preparingRunId,bindingId,planRunId,planTurnId:planTurn.turn_id,firstDecision:first,teamId:team.id,confirmation:work.confirmation,plan:{id:checked.id,digest:checked.digest},acceptance:accepted,actualQualification:independentActualQualification,actualTaskQueueStatus:hostBase.tasks.status(taskId),gateBinding:gate.binding,admission:claim.admission,controlled:'Planning carrier, launch prerequisites, and local eligibility only; no actual native/vendor/ACL',snapshot:snapshot(db)});
      await onlyCommand();gate.assertHeld();const ownedClose=await owned.close();owned=undefined;
      // Normal close of exactly this local never-issued prelaunch. Unlike
      // previous crash/orphan fixtures, the old host observes its own child
      // gone and records a normal stop before releasing the lifetime gate.
      assert.equal(f.store.turn(turn.turn_id)?.status,'accepted');assert.equal(f.store.turn(turn.turn_id)?.run_id,null);assert.equal(f.store.turn(turn.turn_id)?.native_turn_id,null);assert.equal(f.store.inputForTurn(turn.turn_id)?.started_at,null);
      f.store.finishRun(preparingRunId,taskId,'stopped',null);assert.equal(f.store.run(preparingRunId)?.state,'stopped');
      await activeDomain.runtime.close();activeDomain=undefined;await hostBase.tasks.closePrewarms();await hostBase.runs.closeAll();assert.deepEqual(hostBase.launchRequests,[]);
      const oldFinal=snapshot(db);put('old-before-close',{ownedClose,snapshot:oldFinal,normalOriginalRun:f.store.run(preparingRunId),nativeLaunchRequests:hostBase.launchRequests});
    }else{
      const old=json('old-ready'),prior=json('old-before-close');assert.equal(gate.binding,old.gateBinding);expectStopped([old.ownerIdentity,old.ownedResource,old.planCarrier.identity]);assert.deepEqual(reader.ownedGroup(old.ownerIdentity),{state:'stopped',processes:[]});
      const f=base(core(db,()=>false),db,owner);assert.equal(f.tasks.status(old.expected.taskId),'stopped');activeDomain=domain(f,db,owner,old.expected,old);
      const initial=snapshot(db);assert.deepEqual(initial.db,prior.snapshot.db);assert.deepEqual(initial.gate,prior.snapshot.gate);
      assert.deepEqual(initial.raw.business_host_epochs.slice(0,1),prior.snapshot.raw.business_host_epochs);assert.equal(initial.raw.business_host_epochs.length,2);
      const changedOnOpen=Object.keys(initial.tables).filter(k=>initial.tables[k].sha256!==prior.snapshot.tables[k].sha256);assert.deepEqual(changedOnOpen,['business_host_epochs']);
      const orphan=f.store.recoverOrphanRuns(owner.instanceId);assert.deepEqual(orphan,[]); // normal old shutdown; no crash/unknown native effect was invented
      const recovered=activeDomain.control.recoverAtStartup();assert.deepEqual(recovered,{unknown:1,waiting:1});
      const reentered=activeDomain.admissions.listForWork(old.expected.workId).find(a=>a.id===old.admissionId)!;assert.equal(reentered.state,'unknown');assert.equal(reentered.ownerEpoch,old.owner.instanceId);assert.equal(reentered.budgetOperationId,old.budgetOperationId);
      const waiting=f.plans.hostRun(old.expected.runId).run;assert.equal(waiting.state,'awaiting-continue');assert.equal(waiting.id,old.expected.runId);assert.deepEqual(f.store.inputForTurn(old.turnId),old.snapshot.raw.agent_turns.find((t:any)=>t.turn_id===old.turnId));
      const noContinue=activeDomain.runtime.canContinue(waiting.id);assert.equal(noContinue.ready,false);assert.match(noContinue.reason,/原成员占用/);
      const rejectedBefore=snapshot(db);assert.throws(()=>activeDomain!.control.decide({...old.scope,workRunId:waiting.id,clientRequestId:randomUUID(),expectedVersion:waiting.version,action:'continue',reason:'Explicit local check while original ownership not reconciled'}),/原成员占用/);const rejectedAfter=snapshot(db);assert.deepEqual(rejectedAfter.tables,rejectedBefore.tables);
      const notIssued=originalM14NeverIssued(f.store,old.expected.taskId,old.turnId);assert(notIssued);assert.equal(notIssued.turn.client_input_id,old.clientInputId);assert.equal(notIssued.turn.input_ref,old.snapshot.raw.agent_turns.find((t:any)=>t.turn_id===old.turnId).input_ref);
      // Current real host reconciliation uses the original M14 budget and
      // actual NativeDocumentWorkRuntime no-issue drain, not injected flags.
      activeDomain.runtime.reconcile(old.expected.workId);
      const released=activeDomain.admissions.listForWork(old.expected.workId).find(a=>a.id===old.admissionId)!;assert.equal(released.state,'released');assert.equal(released.drain?.originalReceiptId,notIssued.receiptId);assert.equal(released.drain?.nativeSafe,true);assert.equal(released.drain?.descendantsSafe,true);assert.equal(released.budgetOperationId,old.budgetOperationId);
      const oldBudget=f.budget.summary(old.expected.workId);assert.equal(oldBudget.operations.length,1);assert.equal(oldBudget.operations[0].state,'cancelled');assert.equal(oldBudget.usedManagedTurns,0);
      const noAutomatic=activeDomain.admissions.tryClaim(old.expected.taskId,old.turnId);assert.equal(noAutomatic.granted,false);assert.equal(noAutomatic.admission?.state,'released');
      const noRealQualification=f.native.control.canContinue(waiting.id);assert.equal(noRealQualification.ready,false);
      const explicit={...old.scope,workRunId:waiting.id,clientRequestId:randomUUID(),expectedVersion:f.plans.hostRun(waiting.id).run.version,action:'continue',reason:'Explicit local F4 continuation of exact old proved-never-issued task after old owner stopped'};
      const continued=activeDomain.control.decide(explicit);assert.equal(continued.state,'running');assert.equal(continued.workRunId,waiting.id);
      assert.deepEqual(activeDomain.control.decide(explicit),continued);
      assert.equal(activeDomain.admissions.canWakeRearmedOriginal(old.expected.taskId,old.turnId,continued.id),true);
      const resumed=activeDomain.admissions.tryClaim(old.expected.taskId,old.turnId);assert.equal(resumed.granted,true);assert.equal(resumed.admission?.id,old.admissionId);assert.equal(resumed.admission?.sequence,old.sequence);assert.equal(resumed.admission?.budgetOperationId,old.budgetOperationId);assert.equal(resumed.admission?.ownerEpoch,owner.instanceId);assert.equal(resumed.admission?.runId,null);
      assert.equal(f.store.turn(old.turnId)?.client_input_id,old.clientInputId);assert.equal(f.store.turn(old.turnId)?.status,'accepted');assert.equal(f.store.turn(old.turnId)?.run_id,null);assert.equal(f.store.turn(old.turnId)?.native_turn_id,null);
      const finalBudget=f.budget.summary(old.expected.workId);assert.equal(finalBudget.operations.length,1);assert.equal(finalBudget.operations[0].id,old.budgetOperationId);assert.equal(finalBudget.usedManagedTurns,0);assert.equal(finalBudget.reservedManagedTurns,1);
      assert.equal(count(db,'bot_works'),1);assert.equal(count(db,'bot_work_runs'),1);assert.equal(count(db,'tasks'),1);assert.equal(count(db,'agent_turns'),2);assert.equal(count(db,'capability_runs'),2);assert.equal(count(db,'agent_delegations'),0);assert.equal(count(db,'bot_execution_attempts'),0);
      assert.equal(db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='native-turn-issue-authorized'").pluck().get(),0);
      assert.equal(db.prepare("SELECT count(*) FROM agent_events WHERE event_type IN ('turn.dispatching','turn.started') AND json_extract(payload,'$.turnId')=?").pluck().get(old.turnId),0);
      await activeDomain.runtime.close();activeDomain=undefined;await f.tasks.closePrewarms();await f.runs.closeAll();assert.deepEqual(f.launchRequests,[]);
      put('new-result',{owner,ownerIdentity,gateBinding:gate.binding,changedOnOpen,previousPhysical:{owner:'stopped',resource:'stopped',group:reader.ownedGroup(old.ownerIdentity)},recovered,orphan,noContinue,rejectedImmutable:true,notIssued,released,oldBudget,noAutomatic,noRealQualification,explicit,continued,resumed,finalBudget,nativeLaunchRequests:f.launchRequests,snapshot:snapshot(db),initial,originalPreserved:true,controlled:'No actual native/provider authorization. Current production no-issue drain and local user controller; decision-to-native pump deliberately not wired.'});
    }
  }finally{
    // Only own known controlled children may be closed. No process search or
    // native termination operation is used by this fixture.
    if(planCarrier)await planCarrier.close();if(owned)await owned.close();if(activeDomain)await activeDomain.runtime.close();
    client?.close();gate.release();
  }
  put(mode+'-closed',{ownerIdentity,dbClosed:true,leaseReleased:true});
}
void run().catch(error=>{put(mode+'-failure',{identity:self(),message:String(error?.stack??error)});process.stderr.write(String(error?.stack??error));process.exitCode=1;});
