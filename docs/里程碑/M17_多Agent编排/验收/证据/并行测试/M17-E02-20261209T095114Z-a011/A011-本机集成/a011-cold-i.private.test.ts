import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,renameSync,readdirSync,statSync } from 'node:fs';
import {execFileSync} from 'node:child_process';
import { dirname,join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import { afterEach,describe,expect,it } from 'vitest';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore } from '../agent/agent-store';
import { BotConfigurationService } from './configuration-service';
import { BotTeamService } from './team-service';
import { BotWorkService } from './work-service';
import { BotActorService } from './actor-service';
import { BotPlanService } from './plan-service';
import { OfficialBotMethods } from './official-methods';
import { BotLaunchService } from './launch-service';
import { BotContentStore,botCanonicalDigest } from './content-store';
import { BotArtifactRepository } from './artifact-repository';
import { BotArtifactService } from './artifact-service';
import { BotAttemptService } from './attempt-service';
import { BotEvidenceService } from './evidence-service';
import { BotQualityService } from './quality-service';
import { BotResultService } from './result-service';
import { BotBudgetService } from './budget-service';
import { BotNativeQualification,observeBotProfile } from './native-qualification';
import { BotAdmissionService,type AdmissionResourceAuthority } from './admission-service';
import { M14BotResourceAuthority } from './m14-resource-authority';
import { BotWorkControl } from './work-control';
import { BotHostWorkRuntime } from './work-runtime';
import { DelegationService } from '../agent/delegation-service';
import { BotGroupService } from './group-service';
import { BotPreparationService } from './preparation-service';
import {BotDocumentLinks} from './document-links';
import {FileSourceResolver} from '../files/sources';
import * as dbSchema from '../../db/schema';
import {M14ManagedTurnBudget,originalM14NeverIssued,originalM14TurnTerminal} from './m14-budget-authority';
import {ClaudeClientEstimateObserver} from '../agent/claude-client-estimate';
import {M14ResultAuthority} from './m14-result-authority';
import {M14TerminalResultConsumerAuthority,m14TerminalResultConsumer} from './m14-terminal-result-consumer';
import {M14EvidenceAuthority,composeM14Evidence} from './m14-evidence-authority';
import {TimelineProjector} from '../agent/timeline';
import {M14GitArtifactAuthority} from './m14-git-artifact-authority';
import {BotArtifactDiffService} from './artifact-diff-service';
import {TurnDiffs} from '../agent/turn-diffs';
import {runDiffJob} from '../agent/turn-diff-worker';
import {M14GitInputAuthority} from './m14-git-input-authority';
import {BotMemoryRuntimeAuthority} from './memory-runtime-authority';
import {BotMemoryService} from './memory-service';
import {BotGroupConversationService,type BotGroupNativeAuthority} from './group-conversation';
import {M14AttemptLifecycleAuthority} from './m14-attempt-lifecycle-authority';
import {BotWorkspaceCleanupService} from './workspace-cleanup-service';
import {BotPrivateWorkspaceService} from './private-workspace';
import {DocumentEvidenceAuthority,observeDocumentText} from './document-evidence-authority';
import {resolveCurrentAttemptRequest} from './host-tools';
import {BotPrivateLeadWorkspace} from './private-lead-workspace';
import {NativeDocumentWorkRuntime} from './native-document-work';
import {BotProjectTextWorktree,projectTextWorktreePolicyId,type ProjectTextWriteGrant,type ProjectTextCandidate} from './project-text-worktree';
import {BotProjectSnapshotInputs} from './project-snapshot-inputs';
import {BotProjectTextCandidateLedger} from './project-text-candidate-ledger';
import {BotProjectTextWriteApprovals,projectTextWriteApprovalEvidence} from './project-text-write-approvals';
import {BotProjectTextCandidateProofs} from './project-text-candidate-proofs';
import {botDocumentLinks,renderBotDocument} from '@shared/bot-document-links';
import { AgentTaskService } from '../agent/agent-task-service';
import { AgentRunService } from '../agent/agent-run-service';
import { DirectoryQueue,directoryIdentity } from '../agent/directory-queue';
import { GitWorkspaces } from '../agent/git-workspaces';
import {botAdmissionRequestSchema,type BotBudgetUsageProof,type BotAdmissionProof} from '@shared/bot-admission';
import { markdownTemplate,renderArtifact } from './work-markdown';
import { verifyChangeKind,ordinaryBugReviewApplicability,consecutiveReviewFailures } from './quality-engine';
import { botArtifactRefSchema,botEvidenceProofSchema,type BotArtifactRef,type BotEvidenceProof,type BotActualResultProof } from '@shared/bot-execution';
import type { BotPlanActor } from '@shared/bot-plan';
import { botLaunchCheckKeys } from '@shared/bot-work';
import type { BotConfigInput } from '@shared/bot-config';
import { botPlanDocumentSchema } from '@shared/bot-plan';
import type { z } from 'zod';

const dbs:Database.Database[]=[],roots:string[]=[];
afterEach(()=>{for(const db of dbs.splice(0))if(db.open)db.close();for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
const timestamp=1796652000000;
type PlanInput=z.input<typeof botPlanDocumentSchema>;
type TaskInput=z.input<typeof import('@shared/bot-plan').botPlanTaskSchema>;
type Member=ReturnType<BotTeamService['getTeam']>['members'][number];
const md={kind:'generic' as const,version:1 as const};
const output=(key='out',artifactType='document',template:TaskInput['outputs'][number]['template']=md,purpose:TaskInput['outputs'][number]['purpose']='deliverable')=>({key,artifactType,template,purpose});
function fixture({unconfirmed=false,officialMethod=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document',privateLead=false}:{unconfirmed?:boolean;officialMethod?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string;privateLead?:boolean}={}){
  const root=mkdtempSync(join(tmpdir(),'wy-plan-'));roots.push(root);
  const dir=join(root,'project');mkdirSync(dir);const db=new Database(join(root,'state.sqlite'));dbs.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','Synthetic fixture','codex',1,2),('wrong-profile','Other synthetic','codex',1,2);");
  db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('dir','project',dir,1,2);
  const methodStore=officialMethod?new OfficialBotMethods(db,root):undefined;methodStore?.install();
  const time=()=>timestamp,works=new BotWorkService(db,join(root,'work-content'),{now:time,monotonic:()=>1000000});
  const bots=new BotConfigurationService(db,join(root,'config-content'),{now:time,officialMethodAvailable:id=>methodStore?.status(id)?.available===true});
  const teams=new BotTeamService(bots,time,undefined,works.clock);
  const configuration:BotConfigInput={name:'Fixture',description:'Synthetic model fixture only',avatar:{kind:'initials',color:'#cccccc'},
    workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'profile',model:'sample',effort:'high'},skills:[],
    soul:'仅已确认目标',scope:'仅已授权输入',sop:'按证据核验'};
  const templates=(singleLead?['lead']:['lead','author','reviewer','tester']).map(roleKey=>bots.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],skills:roleKey==='author'&&methodStore?['grilling','code-review'].map(key=>({kind:'catalog' as const,capabilityId:methodStore.officialId(key)})):[]}}));
  const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
  const team=teams.createTeam({projectId:'project',name:'Team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const other=teams.createTeam({projectId:'other',name:'Other team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const member=(role:string)=>{const m=team.members.find(m=>m.revision.config.roleKeys.includes(role));if(!m)throw Error('member missing');return m;};
  const leader=member('lead'),author=singleLead?leader:member('author'),reviewer=singleLead?leader:member('reviewer'),tester=singleLead?leader:member('tester');
  const draft=works.createDraft({projectId:'project',teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:'new actual goal',directoryId:'dir',
    requirement:{title:'Structured acceptance',markdown:'# Goal\nA: fixed behavior.\nAcceptance: clear evidence.',workTypeId:null,
      acceptanceCriteria:[{id:'AC1',description:'准确目标'},{id:'AC2',description:'可检查的结果'}],attachments:[]}});
  const scope={workId:draft.id,projectId:draft.projectId,teamId:draft.teamId};
  const originScope={...scope,origin:draft.origin};
  const work=unconfirmed?draft:works.confirmRequirement({...originScope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
  const store=new AgentStore(db);
  const privateLeads=new BotPrivateLeadWorkspace(join(realpathSync(root),'single-private-lead'),store,()=>timestamp);
  const current={active:true};
  // Actual M14 SQLite interfaces and explicit synthetic current-native proof;
  // no CLI/model is launched and no real ACL is claimed by this fixture.
  const actors=new BotActorService(works,teams,()=>current.active,time),plans=new BotPlanService(works,teams,actors,time,methodStore);
  function live(member:Member,profileId='profile',parentTaskId?:string){
    const taskId=(singleLead||privateLead&&member.id===leader.id&&!parentTaskId)?store.tx(()=>{
      const taskId=randomUUID(),claim=privateLeads.prepare({workId:work.id,taskId,memberId:member.id,revisionId:member.revision.id},[]);
      return store.createTask({taskId,projectId:'project',dirId:null,cwd:claim.path,title:'Synthetic original single-lead private document actor',selection:{driverId:'codex-app-server',profileId,model:'sample',effort:'high',tier:'ask',carryExtensions:false}});
    }):store.createTask({projectId:'project',dirId:'dir',cwd:dir,title:'Synthetic M14 actor '+member.id,...(parentTaskId?{parentTaskId}:{}),selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
    const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:join(root,'fixture-state'),cwd_identity:dir});
    store.confirmNative(bindingId,'fixture-session-'+taskId);
    const runId=randomUUID(),generation=store.nextGeneration(bindingId);
    store.insertRun({runId,taskId,projectId:'project',driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'fixture-only',pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
    store.attachRunProcess(runId,taskId,1234,null); // synthetic fixture row, no OS process control
    const accepted=store.acceptTurn({taskId,clientInputId:'plan-input',text:'Create a governed work plan',sourceKind:'system'});
    store.dispatchTurn(accepted.turn.turn_id,runId);store.startTurn(accepted.turn.turn_id,'fixture-native-turn');
    return {taskId,runId,turnId:accepted.turn.turn_id,bindingId};
  }
  const actor=live(leader);
  const binding=actors.register({...scope,instanceId:leader.id,instanceRevisionId:leader.revision.id,taskId:actor.taskId,context:{phase:'preparation'}});
  const source={taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId};
  const requirementInput={kind:'requirement' as const,revisionId:work.requirement.id,digest:work.requirement.digest};
  const task=(id:string,member:Member=author,override:Partial<TaskInput>={}):TaskInput=>({
    kind:'task',id,stageId:'phase',ownerInstanceId:member.id,roleKey:member.revision.config.roleKeys[0],goal:'Deliver actual governed result',
    dependsOn:[],acceptanceCriteriaIds:['AC1','AC2'],inputs:[requirementInput],outputs:[output('out',singleLeadArtifactType)],
    access:{mode:'write',policyRef:singleLead&&singleLeadPolicy?'willyou-host-private-documents-v1':'fixture-only-policy-reference',workspace:'private-work-documents',paths:[]},
    methods:[],validation:[{key:'check',criterionIds:['AC1','AC2'],expected:'actual evidence is checked'}],
    failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'},...override,
  });
  const ticket=(id:string,member:Member=author,override:Partial<TaskInput>={})=>{
    const {kind,stageId,...rest}=task(id,member,override);return rest;
  };
  const doc=(entries:PlanInput['entries']=[task('one')],override:Partial<PlanInput>={}):PlanInput=>({
    requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'实际工作'}],entries,checks:[],
    delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'实际确认的工作',baseRevisionId:null,revisionReason:null,...override,
  });
  const submit=(document:unknown,clientRequestId:string=randomUUID())=>plans.submitPlan(source,{workId:work.id,clientRequestId,document});
  const replicaLaunch=new BotLaunchService(works,teams,{
    inspect:context=>{
      const plan=plans.checkForLaunch(context);
      return {executionFactsDigest:botCanonicalDigest('synthetic remaining preflight facts'),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?plan:
        {key,state:'verified',expected:'synthetic adapter',actual:'fixture proof only',evidence:[{id:'fixture-'+key,digest:botCanonicalDigest(key)}]})};
    },
    accept:(context,runId)=>plans.sealForRun(context,runId),
  });
  function launchInput(plan:ReturnType<BotPlanService['submitPlan']>){
    if(!plan.digest||!work.confirmation)throw Error('fixture confirmation/plan absent');
    return {...originScope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,
      confirmationId:work.confirmation.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest},previousRejectedReceiptId:null};
  }
  function accept(plan:ReturnType<BotPlanService['submitPlan']>){
    const prepared=replicaLaunch.prepareWork(launchInput(plan));expect(prepared.state).toBe('prepared');
    return replicaLaunch.acceptWork({...originScope,clientRequestId:prepared.clientRequestId,intentDigest:prepared.intentDigest,prepareId:prepared.prepareId});
  }
  const count=(table:'bot_plan_revisions'|'bot_plan_nodes'|'bot_work_runs'|'bot_work_actor_bindings'|'agent_tasks')=>Number(db.prepare('SELECT count(*) FROM '+table).pluck().get());
  return {methodStore,root,dir,db,works,teams,team,other,leader,author,reviewer,tester,scope,originScope,work,store,current,actors,plans,source,actor,binding,live,task,ticket,doc,submit,replicaLaunch,launchInput,accept,count,privateLeads};
}
it('A011 I: a physically missing original directory rejects its frozen request; restored inode and cold SQLite reopen cannot resurrect the original receipt or allow an unacknowledged key',()=>{
  const evidenceRoot=process.env.WILLYOU_A011_I_EVIDENCE;
  if(!evidenceRoot)throw Error('Missing private evidence directory');
  const f=fixture({officialMethod:true});
  const plan=f.submit(f.doc());
  expect(plan.state).toBe('validated');
  expect(plan.diagnostics).toEqual([]);
  const request=f.launchInput(plan);
  const parked=join(f.root,'original-directory-parked');
  const sqlite=join(f.root,'state.sqlite');
  const time=()=>timestamp;
  const activity={inspect:0,accept:0,acceptedListener:0};
  const variables={observedDirectories:[] as unknown[]};
  const identity=(path:string)=>{
    const s=statSync(path,{bigint:true});
    expect(s.isDirectory()).toBe(true);
    return {path:realpathSync(path),device:String(s.dev),inode:String(s.ino)};
  };
  const loadedOriginal=identity(f.dir);
  function makeLaunch(db:Database.Database,works:BotWorkService,teams:BotTeamService,actors:BotActorService,plans:BotPlanService,methods:OfficialBotMethods){
    const store=new AgentStore(db);
    const budget=new BotBudgetService(works,new M14ManagedTurnBudget(store));
    const content=new BotContentStore(db,join(f.root,'a011-content'));
    const artifacts=new BotArtifactRepository(db,content,plans);
    const attempts=new BotAttemptService(works,actors,plans,content,artifacts);
    const runs=new AgentRunService({store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'a011-private-no-driver',pid:process.pid,startedAt:null}});
    const native=new NativeDocumentWorkRuntime({store,runs,works,teams,actors,plans,attempts,methods,budget,
      profiles:{profileProof:()=>null,status:()=>{throw Error('No qualified native Profile in this isolated test');},capabilityForHostOnly:()=>null,verifyHostOnlyProjection:()=>false,currentHostOnlyRun:()=>null},
      privateLeads:new BotPrivateLeadWorkspace(join(f.root,'a011-private-leads'),store),privateWorkspaces:new BotPrivateWorkspaceService(join(f.root,'a011-private-attempts'),db,attempts,plans),
      businessBusy:()=>false,documentEvidence:new DocumentEvidenceAuthority({attempts,plans,actors,artifacts})});
    const qualification=new BotNativeQualification({agents:{configs:()=>[],providers:()=>[],tools:()=>[]},methods,plans,budget,
      registry:{list:()=>({items:[],skillAgents:[],autoManage:false,newCount:0})}},native);
    const launch=new BotLaunchService(works,teams,{
      inspect:context=>{activity.inspect++;variables.observedDirectories.push(context.directory);return qualification.launch.inspect(context);},
      accept:(context,run,snapshot)=>{activity.accept++;return qualification.launch.accept(context,run,snapshot);},
    });
    launch.attachAcceptedListener(()=>{activity.acceptedListener++;});
    return launch;
  }
  const tracked=['agent_tasks','agent_turns','capability_runs','bot_work_actor_bindings','bot_work_runs','bot_execution_attempts','bot_plan_nodes','bot_team_execution_snapshots','bot_admissions','bot_budget_operations'] as const;
  const counts=(db:Database.Database)=>Object.fromEntries(tracked.map(table=>[table,Number(db.prepare('SELECT count(*) FROM '+table).pluck().get())]));
  const before=counts(f.db);
  expect(before).toEqual({agent_tasks:1,agent_turns:1,capability_runs:1,bot_work_actor_bindings:1,bot_work_runs:0,bot_execution_attempts:0,bot_plan_nodes:0,bot_team_execution_snapshots:0,bot_admissions:0,bot_budget_operations:0});
  const confirmation=(db:Database.Database)=>db.prepare(
    'SELECT id,work_id,requirement_revision_id,requirement_digest,actor_ref,confirmed_at FROM bot_work_confirmations WHERE work_id=?').get(f.work.id);
  const confirmedPhysical=confirmation(f.db);
  expect(confirmedPhysical).toMatchObject({id:request.confirmationId,work_id:f.work.id,requirement_revision_id:request.requirementRevisionId,requirement_digest:request.requirementDigest,actor_ref:'local-user'});
  const planState=(db:Database.Database)=>db.prepare(
    'SELECT id,work_id,state,plan_digest,sealed_run_id FROM bot_plan_revisions WHERE id=?').get(request.plan.id);
  const planPhysical=planState(f.db);
  expect(planPhysical).toMatchObject({id:request.plan.id,work_id:f.work.id,state:'validated',plan_digest:request.plan.digest,sealed_run_id:null});
  const originalRegistration=(db:Database.Database)=>db.prepare('SELECT id,project_id,path FROM project_dirs WHERE id=?').get('dir');
  const registration=originalRegistration(f.db);
  expect(registration).toEqual({id:'dir',project_id:'project',path:f.dir});
  const preparedRows=(db:Database.Database)=>db.prepare(
    'SELECT id,client_request_id,intent_digest,input_json,expected_config_digest,candidate_json,candidate_digest,checks_json,state,receipt_id,reject_reason,settled_at,work_run_id FROM bot_launch_preparations WHERE work_id=? ORDER BY rowid').all(f.work.id);
  const requestEvents=(db:Database.Database,id:string)=>db.prepare(
    'SELECT seq,id,kind,authority,causation_id,work_run_id,payload_json,persisted_at FROM bot_work_events WHERE work_id=? AND causation_id=? ORDER BY seq').all(f.work.id,id);
  const stop=(db:Database.Database)=>{db.close();expect(db.open).toBe(false);};
  const initial=makeLaunch(f.db,f.works,f.teams,f.actors,f.plans,f.methodStore!);
  renameSync(f.dir,parked);
  expect(existsSync(f.dir)).toBe(false);
  expect(identity(parked).inode).toBe(loadedOriginal.inode);
  expect(originalRegistration(f.db)).toEqual(registration);
  const prepared=initial.prepareWork(request);
  expect(prepared).toMatchObject({state:'rejected',run:null,receipt:{state:'rejected',reason:'configuration-unavailable',workRunId:null},expectedConfigDigest:null,plan:request.plan});
  expect(prepared.checks.map(c=>c.key)).toEqual(botLaunchCheckKeys);
  expect(prepared.checks.every(c=>c.state==='blocked'&&c.evidence.length===0&&c.actual.includes('ENOENT')&&c.actual.includes(f.dir))).toBe(true);
  expect(prepared.settlementChecks).toEqual(prepared.checks);
  const originalCredentials={...f.originScope,clientRequestId:prepared.clientRequestId,intentDigest:prepared.intentDigest,prepareId:prepared.prepareId};
  const acceptedWhileMissing=initial.acceptWork(originalCredentials);
  expect(acceptedWhileMissing).toEqual(prepared);
  const firstRows=preparedRows(f.db);
  expect(firstRows).toEqual([expect.objectContaining({id:prepared.prepareId,client_request_id:request.clientRequestId,intent_digest:prepared.intentDigest,
    expected_config_digest:null,candidate_json:null,candidate_digest:null,state:'rejected',
    receipt_id:prepared.receipt!.id,reject_reason:'configuration-unavailable',settled_at:prepared.receipt!.settledAt,work_run_id:null})]);
  const storedRequest=JSON.parse((firstRows[0] as {input_json:string}).input_json);
  expect(storedRequest).toEqual(request);
  expect(botCanonicalDigest(storedRequest)).toBe(prepared.intentDigest);
  expect(JSON.parse((firstRows[0] as {checks_json:string}).checks_json)).toEqual(prepared.checks);
  const firstJournal=requestEvents(f.db,prepared.prepareId);
  expect(firstJournal).toEqual([
    expect.objectContaining({kind:'launch-prepared',authority:'host',causation_id:prepared.prepareId,work_run_id:null}),
    expect.objectContaining({kind:'launch-rejected',authority:'host',causation_id:prepared.prepareId,work_run_id:null}),
  ]);
  expect(JSON.parse((firstJournal[1] as {payload_json:string}).payload_json)).toEqual(
    expect.objectContaining({receiptId:prepared.receipt!.id,reason:'configuration-unavailable',actualChecks:prepared.checks}));
  expect(counts(f.db)).toEqual(before);
  expect(activity).toEqual({inspect:0,accept:0,acceptedListener:0});
  stop(f.db);

  renameSync(parked,f.dir);
  expect(existsSync(parked)).toBe(false);
  const restored=identity(f.dir);
  expect(restored).toEqual(loadedOriginal);
  const db=new Database(sqlite,{fileMustExist:true});
  dbs.push(db);
  db.pragma('foreign_keys=ON');
  const coldMethods=new OfficialBotMethods(db,f.root);
  const coldWorks=new BotWorkService(db,join(f.root,'work-content'),{now:time,monotonic:()=>1000000});
  const coldConfiguration=new BotConfigurationService(db,join(f.root,'config-content'),{now:time,officialMethodAvailable:id=>coldMethods.status(id)?.available===true});
  const coldTeams=new BotTeamService(coldConfiguration,time,undefined,coldWorks.clock);
  const coldActors=new BotActorService(coldWorks,coldTeams,()=>f.current.active,time);
  const coldPlans=new BotPlanService(coldWorks,coldTeams,coldActors,time,coldMethods);
  const coldLaunch=makeLaunch(db,coldWorks,coldTeams,coldActors,coldPlans,coldMethods);
  const afterLookup=coldLaunch.getLaunchReceipt({...f.originScope,clientRequestId:request.clientRequestId});
  const afterPrepareReplay=coldLaunch.prepareWork(request);
  const afterAcceptReplay=coldLaunch.acceptWork(originalCredentials);
  expect(afterLookup).toEqual(prepared);
  expect(afterPrepareReplay).toEqual(prepared);
  expect(afterAcceptReplay).toEqual(prepared);
  const unauthorizedKey=randomUUID();
  expect(()=>coldLaunch.prepareWork({...request,clientRequestId:unauthorizedKey})).toThrow('终结拒绝收据');
  expect(coldLaunch.getLaunchReceipt({...f.originScope,clientRequestId:unauthorizedKey})).toBeNull();
  expect(()=>coldLaunch.acceptWork({...originalCredentials,clientRequestId:unauthorizedKey})).toThrow('原准备身份或意图摘要不符');
  expect(preparedRows(db)).toEqual(firstRows);
  expect(requestEvents(db,prepared.prepareId)).toEqual(firstJournal);
  expect(activity).toEqual({inspect:0,accept:0,acceptedListener:0});

  // The same new key becomes a new preparation only after explicitly citing the immutable old receipt.
  // Host inspection sees the restored physical directory but retains real fail-closed profile checks.
  const acknowledged=coldLaunch.prepareWork({...request,clientRequestId:unauthorizedKey,previousRejectedReceiptId:prepared.receipt!.id});
  expect(acknowledged).toMatchObject({state:'rejected',run:null,receipt:{state:'rejected',reason:'preflight-blocked',workRunId:null}});
  expect(acknowledged.prepareId).not.toBe(prepared.prepareId);
  expect(acknowledged.receipt!.id).not.toBe(prepared.receipt!.id);
  expect(acknowledged.checks.find(c=>c.key==='goal-and-plan')).toMatchObject({state:'verified',evidence:[{id:request.plan.id,digest:request.plan.digest}]});
  expect(acknowledged.checks.find(c=>c.key==='profile-and-model')).toMatchObject({state:'blocked'});
  expect(variables.observedDirectories).toEqual([{registeredId:'dir',registered:restored,actual:restored}]);
  expect(coldLaunch.acceptWork({...f.originScope,clientRequestId:acknowledged.clientRequestId,intentDigest:acknowledged.intentDigest,prepareId:acknowledged.prepareId})).toEqual(acknowledged);
  expect(coldLaunch.getLaunchReceipt({...f.originScope,clientRequestId:request.clientRequestId})).toEqual(prepared);
  const finalRows=preparedRows(db);
  const finalCounts=counts(db);
  expect(finalRows).toHaveLength(2);
  expect(finalRows[0]).toEqual(firstRows[0]);
  expect(finalCounts).toEqual(before);
  expect(confirmation(db)).toEqual(confirmedPhysical);
  expect(planState(db)).toEqual(planPhysical);
  expect(originalRegistration(db)).toEqual(registration);
  expect(requestEvents(db,prepared.prepareId)).toEqual(firstJournal);
  expect(coldWorks.getWork(f.originScope)).toMatchObject({state:'confirmed',run:null,confirmation:{id:request.confirmationId}});
  expect(activity).toEqual({inspect:1,accept:0,acceptedListener:0});
  stop(db);
  const evidence={
    caseId:'A011',layer:'local integration / partial',kind:'directory-missing / same-inode restoration / original rejection replay',
    recordedAt:new Date().toISOString(),fixture:{realConfirmation:true,realValidatedPlan:true,actualFilesystem:true,sqliteConnectionReopen:true,osRestart:false,
      syntheticPreExistingPlanAuthorTaskTurnAndRun:true,syntheticPlanAuthorAvailabilityOnReopen:true,registeredRealModel:false,driversRegistered:0,network:false,
      afterDirectoryRecoveryAcknowledgedNewKey:'local production diagnostics with unavailable native profile; no legal positive WorkRun attempted'},
    physicalConfirmation:confirmedPhysical,physicalValidatedPlan:planPhysical,registration,
    physicalDirectory:{original:loadedOriginal,missingAfterRename:true,restored,whileCold:true},request,originalCredentials,prepared,acceptedWhileMissing,
    afterReopen:{lookup:afterLookup,prepareReplay:afterPrepareReplay,acceptReplay:afterAcceptReplay,unauthorizedKey,
      unacknowledgedPrepare:'rejected prior to inspection without reserving the new key',wrongKeyAccept:'identity mismatch',
      controlWithOriginalRejectAcknowledged:acknowledged},originalRow:firstRows[0],originalJournal:firstJournal,
    finalLaunchRows:finalRows.length,beforeCounts:before,finalCounts,authorityCalls:activity,observedDirectories:variables.observedDirectories,
  };
  writeFileSync(join(evidenceRoot,'result.json'),JSON.stringify(evidence,null,2)+'\n',{mode:0o600});
});
