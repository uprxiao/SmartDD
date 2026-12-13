import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,cpSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,renameSync,readdirSync } from 'node:fs';
import {execFileSync} from 'node:child_process';
import { dirname,join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import { afterEach,describe,expect,it,vi } from 'vitest';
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
import {BotNativeGitRegistration} from './native-git-registration';
import {exactLocalGitObjectStore} from './git-object-identity';
import {workEvent} from './work-ledger';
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
import {SoftwareVerificationApprovals,softwareVerificationApprovalEvidence} from './software-verification-approvals';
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
  function live(member:Member,profileId='profile',parentTaskId?:string,pendingTurn=false){
    const taskId=(singleLead||privateLead&&member.id===leader.id&&!parentTaskId)?store.tx(()=>{
      const taskId=randomUUID(),claim=privateLeads.prepare({workId:work.id,taskId,memberId:member.id,revisionId:member.revision.id},[]);
      return store.createTask({taskId,projectId:'project',dirId:null,cwd:claim.path,title:'Synthetic original single-lead private document actor',selection:{driverId:'codex-app-server',profileId,model:'sample',effort:'high',tier:'ask',carryExtensions:false}});
    }):store.createTask({projectId:'project',dirId:'dir',cwd:dir,title:'Synthetic M14 actor '+member.id,...(parentTaskId?{parentTaskId}:{}),
      selection:{driverId:'codex-app-server',profileId,tier:'ask',...(pendingTurn?{model:'sample',effort:'high'}:{})}});
    const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:join(root,'fixture-state'),cwd_identity:dir});
    store.confirmNative(bindingId,'fixture-session-'+taskId);
    const runId=randomUUID(),generation=store.nextGeneration(bindingId);
    store.insertRun({runId,taskId,projectId:'project',driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'fixture-only',pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
    store.attachRunProcess(runId,taskId,1234,null); // synthetic fixture row, no OS process control
    const accepted=store.acceptTurn({taskId,clientInputId:'plan-input',text:'Create a governed work plan',sourceKind:'system'});
    if(!pendingTurn){store.dispatchTurn(accepted.turn.turn_id,runId);store.startTurn(accepted.turn.turn_id,'fixture-native-turn');}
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
describe('DEV-03 dynamic plan and actual M14 actor association',()=>{
  it('B030/A006: accepted Work group supplement goes to the same frozen M14 lead and exact user input without changing the confirmation or issuing paused work',async()=>{
    const f=fixture(),plan=f.submit(f.doc()),accepted=f.accept(plan);expect(accepted.state).toBe('accepted');
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture',pid:process.pid,startedAt:null}});
    const tasks=new AgentTaskService({store:f.store,runs,resolveLaunch:async()=>{throw Error('No actual native runtime');},profileDriver:()=> 'codex-app-server'});
    tasks.attachManagedWork({isManagedTask:id=>f.actors.isManagedTask(id),isWorkOwnedTask:id=>f.actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
    const preparation=new BotPreparationService({store:f.store,tasks,works:f.works,teams:f.teams,actors:f.actors}),groups=new BotGroupService(f.works,f.teams,f.store,preparation,()=>timestamp);
    const old=f.works.getWork(f.originScope),count=f.count('agent_tasks');
    expect(old.run).not.toBeNull();
    // A user changes a future role's display metadata, but this accepted
    // Work must retain the member and revision of the original actor.
    f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.leader.id,expectedRevisionId:f.leader.revision.id,review:f.leader.revision.review,
      config:{...f.leader.revision.config,name:'New future display'}});
    const input={projectId:f.scope.projectId,teamId:f.scope.teamId,groupId:f.team.groupId,workId:f.scope.workId,kind:'reply',requestId:randomUUID(),text:'核对已确认边界；保留历史'};
    const message=await groups.send(input);expect(message).toMatchObject({state:'queued',taskId:f.actor.taskId,recipient:{id:f.leader.id,revisionId:f.leader.revision.id}});
    expect(message.turnId).not.toBe(f.actor.turnId);expect(f.store.inputForTurn(message.turnId!)?.source_kind).toBe('user');
    expect(JSON.parse(f.store.inputForTurn(message.turnId!)!.input_ref).text).toBe(input.text);
    expect(await groups.send(input)).toEqual(message);expect(f.count('agent_tasks')).toBe(count);expect(f.works.getWork(f.originScope)).toEqual(old);
    expect(f.store.turn(message.turnId!)?.status).toBe('accepted');
  });
  it('A011: production preflight reports actual configured profile and complete installed methods separately from missing native qualification, without issuing a Run',()=>{
    const f=fixture({officialMethod:true}),methods=f.methodStore!,key=methods.officialId('grilling'),pkg=methods.status(key)!;
    const agents={
      configs:()=>[{id:'profile',name:'Synthetic metadata',toolId:'tool',kind:'codex',source:'provider' as const,providerId:'provider',models:['sample'],defaultModel:'sample',homeVisible:true,isDefault:true,loggedOut:false,nameCustomized:true,order:1,available:true,legacyReason:null}],
      tools:()=>[{id:'tool',kind:'codex',executable:'fixture-native',version:'fixture-version',installed:true,login:'api' as const}],
      providers:()=>[{id:'provider',name:'Fixture',preset:null,endpoints:{responses:'http://127.0.0.1:1'},authType:'bearer' as const,hasKey:true,identityRevision:1,recommended:{},refreshedAt:null,
        models:[{id:'sample',name:'Sample',contextWindow:null,offline:false,availability:{codex:'available' as const,claude:'untested' as const},codex:{reasoningLevels:['high'],defaultReasoning:'high',inputModalities:['text' as const],supportVerbosity:false}}]}],
    };
    expect(observeBotProfile(agents,f.leader.revision.config.model).ready).toBe(true);
    expect(observeBotProfile(agents,{kind:'profile',profileId:'profile',model:'sample',effort:'other'})).toMatchObject({ready:false,reason:expect.stringContaining('目标档位')});
    const budget=new BotBudgetService(f.works),qualification=new BotNativeQualification({agents,methods,plans:f.plans,budget,
      registry:{list:()=>({items:[],skillAgents:[],autoManage:false,newCount:0})}});
    const plan=f.submit(f.doc([f.task('one',f.author,{methods:[{capabilityId:key,packageDigest:pkg.packageDigest,reason:'本次需要完整方法'}]})]));
    expect(plan.state).toBe('validated');
    const launch=new BotLaunchService(f.works,f.teams,qualification.launch),input=f.launchInput(plan),receipt=launch.prepareWork(input);
    const state=(key:string)=>receipt.checks.find(c=>c.key===key);
    expect(receipt.state).toBe('rejected');expect(receipt.run).toBeNull();expect(state('goal-and-plan')?.state).toBe('verified');expect(state('budget')?.state).toBe('verified');
    expect(state('profile-and-model')).toMatchObject({state:'blocked',actual:expect.stringContaining('尚需实际原生证明')});
    expect(state('required-methods')).toMatchObject({state:'blocked',actual:expect.stringContaining('原生完整加载')});
    expect(state('enforced-access')?.state).toBe('blocked');expect(state('role-continuity')?.state).toBe('blocked');expect(f.count('bot_work_runs')).toBe(0);
    budget.savePolicy({...f.originScope,expectedRevisionId:null,policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:{currency:'USD',maxMicros:1}},reason:'受控夹具硬限'});
    const again=launch.prepareWork({...input,clientRequestId:randomUUID(),previousRejectedReceiptId:receipt.receipt?.id});
    expect(again.checks.find(c=>c.key==='budget')).toMatchObject({state:'blocked',actual:expect.stringContaining('金额')});
    expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_plan_nodes')).toBe(0);
  });
  it.each(['hard-money','estimate','finite-turns'] as const)('A066: connected host-only preflight reports the independent %s budget fact even when native preparation is unavailable',mode=>{
    const f=fixture({officialMethod:true}),methods=f.methodStore!,plan=f.submit(f.doc());
    expect(plan.state).toBe('validated');
    const budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store));
    const policy={maxManagedTurns:mode==='finite-turns'?2:null,
      estimateLimit:mode==='estimate'?{currency:'USD',maxMicros:500000}:null,
      hardMoneyLimit:mode==='hard-money'?{currency:'USD',maxMicros:500000}:null};
    const saved=budget.savePolicy({...f.originScope,expectedRevisionId:null,policy,reason:'Explicit local test budget; no vendor or native qualification'});
    const content=new BotContentStore(f.db,join(f.root,'a066-content')),artifacts=new BotArtifactRepository(f.db,content,f.plans);
    const attempts=new BotAttemptService(f.works,f.actors,f.plans,content,artifacts);
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'a066-local-fixture',pid:process.pid,startedAt:null}});
    const native=new NativeDocumentWorkRuntime({store:f.store,runs,works:f.works,teams:f.teams,actors:f.actors,plans:f.plans,attempts,methods,budget,
      profiles:{profileProof:()=>null,status:()=>{throw Error('No actual qualified Profile in this isolated test');},capabilityForHostOnly:()=>null,verifyHostOnlyProjection:()=>false,currentHostOnlyRun:()=>null},
      privateLeads:new BotPrivateLeadWorkspace(join(f.root,'a066-private-leads'),f.store),privateWorkspaces:new BotPrivateWorkspaceService(join(f.root,'a066-private-attempts'),f.db,attempts,f.plans),businessBusy:()=>false,
      documentEvidence:new DocumentEvidenceAuthority({attempts,plans:f.plans,actors:f.actors,artifacts})});
    const qualification=new BotNativeQualification({agents:{configs:()=>[],providers:()=>[],tools:()=>[]},methods,plans:f.plans,budget,
      registry:{list:()=>({items:[],skillAgents:[],autoManage:false,newCount:0})}},native);
    const launch=new BotLaunchService(f.works,f.teams,qualification.launch),input=f.launchInput(plan),receipt=launch.prepareWork(input);
    const check=(key:string)=>receipt.checks.find(c=>c.key===key);
    expect(receipt.state).toBe('rejected');expect(receipt.run).toBeNull();expect(check('profile-and-model')).toMatchObject({state:'blocked'});
    expect(check('enforced-access')).toMatchObject({state:'blocked'});expect(check('role-continuity')).toMatchObject({state:'blocked'});
    if(mode==='hard-money')expect(check('budget')).toMatchObject({state:'blocked',actual:expect.stringContaining('硬金额')});
    else if(mode==='estimate')expect(check('budget')).toMatchObject({state:'blocked',actual:expect.stringContaining('估算')});
    else expect(check('budget')).toMatchObject({state:'verified',actual:expect.stringContaining('未承诺供应商')});
    const settled=launch.acceptWork({...f.originScope,clientRequestId:receipt.clientRequestId,prepareId:receipt.prepareId,intentDigest:receipt.intentDigest});
    expect(settled.state).toBe('rejected');expect(settled.receipt).toEqual(receipt.receipt);expect(settled.run).toBeNull();
    expect(budget.summary(f.work.id)).toEqual(saved);expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_plan_nodes')).toBe(0);
    expect(f.count('agent_tasks')).toBe(1);expect(f.db.prepare('SELECT count(*) FROM bot_execution_attempts').pluck().get()).toBe(0);
  });
  it('A041 preflight requires separate author verification coverage for each implementation output',()=>{
    const f=fixture(),task=f.task('one',f.author,{outputs:[
      output('first','implementation',{kind:'implementation',version:1}),
      output('second','implementation',{kind:'implementation',version:1}),
    ]});
    const document=f.doc([task],{delivery:task.outputs.map(o=>({node:{itemId:'one'},outputKey:o.key}))});
    const plan=f.submit(document),input=f.launchInput(plan);
    expect(plan.state).toBe('validated');
    const context={input,work:f.works.confirmedForLaunch(input),configuration:f.teams.configuredTeamSnapshot({projectId:input.projectId,teamId:input.teamId}),
      directory:{registeredId:null,registered:null,actual:null},rules:null};
    const probeEnvironment=vi.fn<()=>{version:string;policyDigest:string;isolation:{snapshotWritable:false;originalReadable:false;scratchRoundTrip:true}}>();
    probeEnvironment.mockReturnValue({version:'v24.24.0',policyDigest:'e'.repeat(64),
      isolation:{snapshotWritable:false,originalReadable:false,scratchRoundTrip:true}});
    const dependencies={db:f.db,actors:f.actors,plans:f.plans,probeEnvironment};
    const approvals=new SoftwareVerificationApprovals(dependencies);
    const grants=task.outputs.map(o=>({workId:input.workId,projectId:input.projectId,teamId:input.teamId,confirmationId:input.confirmationId,
      planId:plan.id,planDigest:plan.digest,nodeKey:'one',memberId:f.author.id,memberRevisionId:f.author.revision.id,
      target:{node:{itemId:'one'},outputKey:o.key},check:{kind:'author-self-test',key:'check'},
      recipe:{node:'/fixed-fixture/node',executableDigest:'a'.repeat(64),entry:'validate.mjs',cases:[
        {id:'frozen-case',stdin:'',args:[],expectedStdout:'ok',expectedExitCode:0},
      ]}}));
    const proof=(included:typeof grants)=>({executionFactsDigest:'0'.repeat(64),checks:botLaunchCheckKeys.map(key=>({key,state:'verified' as const,
      expected:'fixture',actual:'fixture',evidence:['authorization','enforced-access'].includes(key)?included.map(softwareVerificationApprovalEvidence):[]}))});
    expect(approvals.preflight(context,plan.document!,proof(grants),grants)).toMatchObject({
      approvals:grants,environment:[{id:expect.stringMatching(/^software-runtime:/),digest:expect.stringMatching(/^[a-f0-9]{64}$/)}],
    });
    expect(probeEnvironment).toHaveBeenCalledTimes(1); // Both outputs use the same approved runtime.
    expect(()=>approvals.preflight(context,plan.document!,proof(grants.slice(0,1)),grants.slice(0,1))).toThrow('缺原作者或独立 QA');
    expect(probeEnvironment).toHaveBeenCalledTimes(1); // An incomplete plan does not run the probe.
    probeEnvironment.mockImplementation(()=>{throw Error('系统拒绝加载隔离策略');});
    expect(()=>approvals.preflight(context,plan.document!,proof(grants),grants)).toThrow('系统拒绝加载隔离策略');
  });
  it.each([false,true])('A011/A041: keeps the original software environment bound through acceptance (late drift: %s)',lateDrift=>{
    const f=fixture({officialMethod:true}),methods=f.methodStore!;
    const implementation=f.task('one',f.author,{outputs:[output('out','implementation',{kind:'implementation',version:1})],
      access:{mode:'write',policyRef:'test-software-writer',workspace:'isolated-worktree',paths:[{path:'entry.mjs',operation:'write'}]}});
    const plan=f.submit(f.doc([implementation]));
    expect(plan.state).toBe('validated');
    const input=f.launchInput(plan),recipe={workId:input.workId,projectId:input.projectId,teamId:input.teamId,confirmationId:input.confirmationId,
      planId:plan.id,planDigest:plan.digest,nodeKey:'one',memberId:f.author.id,memberRevisionId:f.author.revision.id,
      target:{node:{itemId:'one'},outputKey:'out'},check:{kind:'author-self-test',key:'check'},
      recipe:{node:'/fixed-fixture/node',executableDigest:'a'.repeat(64),entry:'entry.mjs',cases:[{id:'case',stdin:'',args:[],expectedStdout:'ok',expectedExitCode:0}]}};
    const observed:string[]=[];
    const approvals=new SoftwareVerificationApprovals({db:f.db,actors:f.actors,plans:f.plans,probeEnvironment:()=>{
      const policyDigest=(lateDrift&&observed.length===2?'b':'a').repeat(64);
      observed.push(policyDigest);
      return {version:'v24.24.0',policyDigest,isolation:{snapshotWritable:false,originalReadable:false,scratchRoundTrip:true}};
    }});
    const agents={
      configs:()=>[{id:'profile',name:'Synthetic metadata',toolId:'tool',kind:'codex',source:'provider' as const,providerId:'provider',models:['sample'],defaultModel:'sample',homeVisible:true,isDefault:true,loggedOut:false,nameCustomized:true,order:1,available:true,legacyReason:null}],
      tools:()=>[{id:'tool',kind:'codex',executable:'fixture-native',version:'fixture-version',installed:true,login:'api' as const}],
      providers:()=>[{id:'provider',name:'Fixture',preset:null,endpoints:{responses:'http://127.0.0.1:1'},authType:'bearer' as const,hasKey:true,identityRevision:1,recommended:{},refreshedAt:null,
        models:[{id:'sample',name:'Sample',contextWindow:null,offline:false,availability:{codex:'available' as const,claude:'untested' as const},codex:{reasoningLevels:['high'],defaultReasoning:'high',inputModalities:['text' as const],supportVerbosity:false}}]}],
    };
    // Only the qualification and environment observations are controlled. The
    // launch, plan sealing, snapshot, recipe and role transactions are real.
    const registerAdmission=vi.fn();
    const qualification=new BotNativeQualification({agents,methods,plans:f.plans,budget:new BotBudgetService(f.works),softwareApprovals:approvals,
      registry:{list:()=>({items:[],skillAgents:[],autoManage:false,newCount:0})}}, {
      preparation:{inspect:()=>({ready:false,reason:'test inputs only'})},
      launch:{inspect:()=>({executionFactsDigest:'1'.repeat(64),softwareVerifications:[recipe],
        checks:botLaunchCheckKeys.map(key=>({key,state:'verified',expected:'qualified fixture',actual:'original frozen contract',
          evidence:['authorization','enforced-access'].includes(key)?[softwareVerificationApprovalEvidence(recipe)]:[{id:'fixture-'+key,digest:botCanonicalDigest(key)}]}))}),registerAdmission},
      context:{capabilityForLaunch:()=>null,currentCapability:()=>null,authorize:()=>false,dispatchAllowed:()=>false,terminal:()=>false},
      resources:{inspect:()=>({ready:false,reason:'test inputs only'}),drain:()=>{throw Error('no execution expected');}},
    });
    const launch=new BotLaunchService(f.works,f.teams,qualification.launch),prepared=launch.prepareWork(input);
    expect(prepared.checks.filter(check=>check.state==='blocked')).toEqual([]);
    expect(prepared.state).toBe('prepared');
    const accept=()=>launch.acceptWork({...f.originScope,clientRequestId:prepared.clientRequestId,prepareId:prepared.prepareId,intentDigest:prepared.intentDigest});
    if(lateDrift){
      expect(accept).toThrow('实际原生或软件验证事实在受理期间已变化');
      expect(registerAdmission).not.toHaveBeenCalled();
      expect(f.count('bot_work_runs')).toBe(0);
      expect(f.count('bot_plan_nodes')).toBe(0);
      expect(f.db.prepare('SELECT count(*) FROM bot_team_execution_snapshots').pluck().get()).toBe(0);
      expect(f.plans.getCurrentPlan(f.scope).candidate?.id).toBe(plan.id);
      expect(launch.getLaunchReceipt({...f.originScope,clientRequestId:prepared.clientRequestId})).toEqual(prepared);
    }else{
      expect(accept()).toMatchObject({state:'accepted',run:{state:'awaiting-continue'}});
      expect(registerAdmission).toHaveBeenCalledTimes(1);
      expect(f.count('bot_work_runs')).toBe(1);
      expect(f.count('bot_plan_nodes')).toBe(1);
    }
    expect(observed).toEqual(['a','a',lateDrift?'b':'a'].map(ch=>ch.repeat(64)));
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='software-verification-approved'").pluck().get()).toBe(lateDrift?0:1);
  });
  it('R02: one actual task is sufficient; candidate does not expand before original acceptance, old Task retained',()=>{
    const f=fixture(),p=f.submit(f.doc(),'first');
    expect(p.state).toBe('validated');expect(p.diagnostics).toEqual([]);expect(p.source.taskId).toBe(f.actor.taskId);expect(p.source.runId).toBe(f.actor.runId);
    expect(f.submit(f.doc(),'first')).toEqual(p);
    expect(()=>f.submit(f.doc(undefined,{purpose:'Other'}),'first')).toThrow('其他意图');
    expect(f.count('bot_plan_nodes')).toBe(0);expect(f.count('bot_work_runs')).toBe(0);expect(f.count('agent_tasks')).toBe(1);
    const accepted=f.accept(p);expect(accepted.state).toBe('accepted');
    const current=f.plans.getCurrentPlan(f.scope);expect(current.sealed?.id).toBe(p.id);expect(current.sealed?.state).toBe('sealed');
    const nodes=f.plans.listCurrentNodes({...f.scope,workRunId:accepted.run?.id});
    expect(nodes).toHaveLength(1);expect(nodes[0]).toMatchObject({planRevisionId:p.id,nodeKey:'one',state:'pending',dependencies:[]});
    expect(f.actors.resolve(f.source)).toMatchObject({phase:'accepted',workRunId:accepted.run?.id,taskId:f.actor.taskId});
    expect(f.count('agent_tasks')).toBe(1);expect(f.count('bot_work_runs')).toBe(1);
  });
  it('R02: aggregate multiple semantic failures and preserve rejected raw candidate; valid resubmission is a new revision',()=>{
    const f=fixture(),foreign=f.other.members[0],fake=f.task('one',foreign,{stageId:'missing',dependsOn:[{itemId:'two'},{itemId:'missing'}],
      acceptanceCriteriaIds:['fake'],validation:[{key:'bad',criterionIds:['AC1'],expected:'wrong binding'}],
      inputs:[{kind:'output',source:{node:{itemId:'two'},outputKey:'absent'},artifactType:'doc',versionPolicy:'current'}]});
    const other=f.task('two',f.author,{dependsOn:[{itemId:'one'},{itemId:'two'}],methods:[{capabilityId:'unbound',packageDigest:'b'.repeat(64),reason:'not bound'}],
      access:{mode:'enforced-read-only',policyRef:'fixture',workspace:'shared-directory',paths:[{path:'x',operation:'write'}]},acceptanceCriteriaIds:[],validation:[{key:'x',criterionIds:[],expected:'none'}]});
    const invalid=f.doc([fake,other],{delivery:[{node:{itemId:'missing'},outputKey:'not'}]});
    const rejected=f.submit(invalid,'bad');
    expect(rejected.state).toBe('rejected');expect(rejected.original).toEqual(invalid);
    for(const code of ['missing-stage','member-unavailable','missing-dependency','self-dependency','dependency-cycle','missing-criterion','validation-reference','input-output','method-binding','read-only-write','criterion-uncovered','delivery-output','unreachable-delivery'])
      expect(rejected.diagnostics.map(d=>d.code)).toContain(code);
    expect(f.plans.getCurrentPlan(f.scope).candidate).toBeNull();expect(f.count('bot_plan_nodes')).toBe(0);
    const corrected=f.submit(f.doc(undefined,{baseRevisionId:rejected.id,revisionReason:'Correct the actual references'}));
    expect(corrected.state).toBe('validated');expect(corrected.ordinal).toBe(2);expect(f.plans.listPlans(f.scope).map(p=>p.state)).toEqual(['validated','rejected']);
  });
  it('R12/R32 verifies the actual installed complete official method hash, not a model-supplied fake or changed attachment',()=>{
    const f=fixture({officialMethod:true}),methods=f.methodStore!,id=methods.officialId('grilling'),actual=methods.status(id)!;
    const method={capabilityId:id,packageDigest:'b'.repeat(64),reason:'actual selected method'};
    const invalid=f.submit(f.doc([f.task('one',f.author,{methods:[method]})]));
    expect(invalid.state).toBe('rejected');expect(invalid.diagnostics.map(d=>d.code)).toContain('method-version');
    const good=f.submit(f.doc([f.task('one',f.author,{methods:[{...method,packageDigest:actual.packageDigest}]})],{baseRevisionId:invalid.id,revisionReason:'Use actual current registered package'}));
    expect(good.state).toBe('validated');
    const path=join(methods.read(id,actual.packageDigest,false).root,'CHECKS.md');chmodSync(path,0o600);writeFileSync(path,'changed after planning');
    const receipt=f.replicaLaunch.prepareWork(f.launchInput(good));
    expect(receipt.state).toBe('rejected');expect(receipt.checks.find(c=>c.key==='goal-and-plan')?.state).toBe('blocked');expect(f.count('bot_work_runs')).toBe(0);
  });
  it('R03/B016 explicit valid candidate supersedes default only with recorded selection, no silent alternate',()=>{
    const f=fixture(),team=f.teams.getTeam({projectId:f.team.projectId,teamId:f.team.id});
    const added=f.teams.addMember({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,templateId:f.author.templateId,templateRevisionId:f.author.revision.sourceTemplateRevisionId});
    const other=added.members.find(m=>m.id!==f.author.id&&m.templateId===f.author.templateId)!;
    f.teams.saveRules({projectId:added.projectId,teamId:added.id,expectedTeamRevision:added.configRevision,expectedRuleRevisionId:added.ruleRevision.id,
      rules:{...added.ruleRevision.rules,roleDefaults:[{roleKey:'author',instanceId:f.author.id}]}});
    const rejected=f.submit(f.doc([f.task('one',other)]));expect(rejected.state).toBe('rejected');expect(rejected.diagnostics.some(x=>x.code==='role-default')).toBe(true);
    const allowed=f.submit(f.doc([f.task('one',other,{selection:{kind:'explicit',reason:'明确选择独立第二位'}})],{baseRevisionId:rejected.id,revisionReason:'按真实显式决定'}));
    expect(allowed.state).toBe('validated');
    const proof=f.replicaLaunch.prepareWork({...f.launchInput(allowed),selectedRoles:[{roleKey:'author',instanceId:other.id}]});
    expect(proof.state).toBe('prepared');
  });
  it('R18: one-level group has explicit entry and exit, exact output references and flattened real predecessor tasks',()=>{
    const f=fixture(),group:PlanInput['entries'][number]={kind:'group',id:'g',stageId:'phase',goal:'parallel preparation',dependsOn:[],
      entryTicketIds:['a','b'],exitTicketIds:['c'],tickets:[
        f.ticket('a',f.author),f.ticket('b',f.tester),
        f.ticket('c',f.author,{dependsOn:[{itemId:'g',ticketId:'a'},{itemId:'g',ticketId:'b'}],inputs:[
          {kind:'output',source:{node:{itemId:'g',ticketId:'a'},outputKey:'out'},artifactType:'document',versionPolicy:'current'},
          {kind:'output',source:{node:{itemId:'g',ticketId:'b'},outputKey:'out'},artifactType:'document',versionPolicy:'current'},
        ]}),
      ]};
    const final=f.task('one',f.leader,{dependsOn:[{itemId:'g'}],inputs:[{kind:'output',source:{node:{itemId:'g',ticketId:'c'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}]});
    const p=f.submit(f.doc([group,final]));expect(p.diagnostics).toEqual([]);expect(p.state).toBe('validated');
    const run=f.accept(p),nodes=f.plans.listCurrentNodes({...f.scope,workRunId:run.run?.id});
    expect(nodes.map(n=>n.nodeKey)).toEqual(['g/a','g/b','g/c','one']);
    expect(nodes.find(n=>n.nodeKey==='g/c')?.dependencies).toEqual(['g/a','g/b']);expect(nodes.find(n=>n.nodeKey==='one')?.dependencies).toEqual(['g/c']);
    expect(f.count('agent_tasks')).toBe(1); // no fabricated worker, no group barrier as Agent
  });
  it('R18: illegal group boundary, cross group references and nested group are rejected with no expansion',()=>{
    const f=fixture(),group={kind:'group' as const,id:'g',stageId:'phase',goal:'bad group',dependsOn:[],entryTicketIds:['b'],exitTicketIds:['a'],
      tickets:[f.ticket('a'),f.ticket('b',f.tester,{dependsOn:[{itemId:'g',ticketId:'a'}]})]};
    const final=f.task('one',f.leader,{dependsOn:[{itemId:'g',ticketId:'b'}]});
    const p=f.submit(f.doc([group,final]));
    for(const code of ['group-entry','group-exit','missing-dependency'])expect(p.diagnostics.map(d=>d.code)).toContain(code);
    expect(p.diagnostics).toContainEqual({code:'missing-dependency',path:'entries.1.dependsOn.0',
      message:'顶层前置须使用 {itemId: 顶层任务或任务组 ID}。依赖任务组时引用整组，等候其出口票。'});
    const wrongTicket=f.submit({...f.doc([group,final]),entries:[{
      ...group,tickets:[group.tickets[0],{...group.tickets[1],dependsOn:[{itemId:'a'}]}],
    },{...final,dependsOn:[{itemId:'g'}]}],baseRevisionId:p.id,revisionReason:'Isolate the original ticket reference shape.'});
    expect(wrongTicket.diagnostics).toContainEqual({code:'missing-dependency',path:'entries.0.tickets.1.dependsOn.0',
      message:'组内前置须使用 {itemId: g, ticketId: 同组前置票 ID}。组外前置须登记在所属任务组层。'});
    const bad=f.submit({...f.doc([group,final]),entries:[{...group,tickets:[{...group}]}]});
    expect(bad.diagnostics.some(d=>d.code==='schema-invalid')).toBe(true);expect(f.count('bot_plan_nodes')).toBe(0);
  });
  it('R02/R06: independent writers cannot claim overlapping paths; with an explicit real dependency allowed',()=>{
    const f=fixture(),write=(path:string):TaskInput['access']=>({mode:'write',policyRef:'fixture',workspace:'isolated-worktree',paths:[{path,operation:'write'}]});
    const first=f.task('one',f.author,{access:write('src')}),second=f.task('two',f.tester,{access:write('src/page.ts')});
    const delivery=[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'}],p=f.submit(f.doc([first,second],{delivery}));
    expect(p.diagnostics.some(d=>d.code==='write-overlap')).toBe(true);
    const fixed=f.submit(f.doc([first,{...second,dependsOn:[{itemId:'one'}]}],{delivery,baseRevisionId:p.id,revisionReason:'Sequence true writes'}));
    expect(fixed.state).toBe('validated');
    const unsafe=f.submit(f.doc([{...first,access:write('../out')}],{baseRevisionId:fixed.id,revisionReason:'test rejection'}));
    expect(unsafe.state).toBe('rejected');expect(unsafe.diagnostics.some(d=>d.code==='schema-invalid')).toBe(true);
  });
  it('R07/R08: frozen typed rule, exact dimensions and concrete independent member; overlapping review does not dispatch twice',()=>{
    const f=fixture();
    f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,
      review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
    const team=f.teams.getTeam({projectId:f.scope.projectId,teamId:f.scope.teamId}),ruleId=randomUUID();
    f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,
      rules:{ordinaryBugReview:{kind:'default-skip'},rules:[{id:ruleId,name:'two dimensions',enabled:true,when:[{kind:'artifact-type',value:'document'}],
        checks:[{key:'independent',kind:'review',memberId:f.reviewer.id,dimensions:['技术','业务'],independentOf:['author'],predecessorKeys:[]}]}]}});
    const first=f.task('one',f.author),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
      inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
      outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:[{key:'review',criterionIds:[],expected:'actual independent evidence'}]});
    const bad=f.submit(f.doc([first,review]));expect(bad.diagnostics.map(d=>d.code)).toEqual(expect.arrayContaining(['member-review-required','rule-check-required']));
    const check={binding:{kind:'team-rule' as const,ruleId,checkKey:'independent'},target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['技术','业务']};
    const wrong=f.submit(f.doc([first,review],{checks:[{...check,dimensions:['技术']}],baseRevisionId:bad.id,revisionReason:'not sufficient'}));
    expect(wrong.diagnostics.some(d=>d.code==='rule-dimensions')).toBe(true);
    const ok=f.submit(f.doc([first,review],{checks:[check],baseRevisionId:wrong.id,revisionReason:'Use exact review'}));
    expect(ok.state).toBe('validated');expect(ok.document?.checks).toHaveLength(1);
    const accepted=f.accept(ok);expect(f.plans.listCurrentNodes({...f.scope,workRunId:accepted.run?.id})).toHaveLength(2);
  });
  it.each(['missing-dimension','foreign-output','unknown-section','implementation','self','software-test'] as const)
    ('independent literal review cannot widen or bypass the original quality contract: %s',variant=>{
      const f=fixture(),author=f.task('one',f.author,{...(variant==='implementation'?{outputs:[output('out','document',{kind:'implementation',version:1})]}:{})});
      const target={node:{itemId:'one'},outputKey:'out'},reviewer=f.task('review',variant==='self'?f.author:f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
        inputs:[{kind:'output',source:target,artifactType:'document',versionPolicy:'current'}],outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],
        validation:[{key:'report',criterionIds:[],expected:'Actual report'}]});
      let binding:z.input<typeof import('@shared/bot-plan').botPlanQualityCheckSchema>['binding']={kind:'member-review',authorInstanceId:f.author.id},ruleId=randomUUID();
      if(variant==='software-test'){
        const team=f.teams.getTeam({projectId:f.scope.projectId,teamId:f.scope.teamId});
        f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,
          rules:{ordinaryBugReview:{kind:'default-skip'},rules:[{id:ruleId,name:'Actual test requirement',enabled:true,when:[{kind:'artifact-type',value:'document'}],checks:[
            {key:'actual-test',kind:'test',memberId:f.reviewer.id,dimensions:['facts'],independentOf:['author'],predecessorKeys:[]}]}]}});
        binding={kind:'team-rule',ruleId,checkKey:'actual-test'};
      }else f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,
        review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
      const documentCheck={dimension:variant==='missing-dimension'?'wrong':'facts',check:{kind:'section-text' as const,outputKey:variant==='foreign-output'?'other':'out',
        section:variant==='unknown-section'?'no-such-section':'result',match:'equals' as const,text:'Frozen benign exact text'}};
      const res=f.submit(f.doc([author,reviewer],{checks:[{binding,target,reviewer:{itemId:'review'},dimensions:['facts'],documentChecks:[documentCheck]}]}));
      const expected=variant==='missing-dimension'?'review-document-dimensions':variant==='self'?'review-document-independent':variant==='software-test'?'review-document-test':'review-document-contract';
      expect(res.state).toBe('rejected');expect(res.diagnostics.map(d=>d.code)).toContain(expected);
      expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_plan_nodes')).toBe(0);
    });
  it('R02: actual leader/source/profile/started native identity are necessary; no normal task grants planning rights',()=>{
    const f=fixture(),fake=f.live(f.author);
    expect(()=>f.plans.submitPlan({taskId:fake.taskId,runId:fake.runId,turnId:fake.turnId},{workId:f.work.id,clientRequestId:'wrong',document:f.doc()})).toThrow('不是受管');
    f.actors.register({...f.scope,instanceId:f.author.id,instanceRevisionId:f.author.revision.id,taskId:fake.taskId,context:{phase:'preparation'}});
    expect(()=>f.plans.submitPlan({taskId:fake.taskId,runId:fake.runId,turnId:fake.turnId},{workId:f.work.id,clientRequestId:'wrong',document:f.doc()})).toThrow('负责人');
    const wrongProfile=f.live(f.tester,'wrong-profile');
    expect(()=>f.actors.register({...f.scope,instanceId:f.tester.id,instanceRevisionId:f.tester.revision.id,taskId:wrongProfile.taskId,context:{phase:'preparation'}})).toThrow('Profile');
    expect(()=>f.plans.submitPlan({...f.source,turnId:randomUUID()},{workId:f.work.id,clientRequestId:'forged',document:f.doc()})).toThrow('当前身份');
    f.current.active=false;expect(()=>f.submit(f.doc())).toThrow('实际宿主');f.current.active=true;
    expect(f.count('bot_plan_revisions')).toBe(0);
    f.store.endTurn(f.source.turnId,'completed');expect(()=>f.submit(f.doc())).toThrow('身份不可核');expect(f.count('bot_plan_revisions')).toBe(0);
  });
  it('R04: preparing plan before user confirmation retains refused candidate; actual role revocation blocks launch',()=>{
    const f=fixture({unconfirmed:true}),p=f.submit(f.doc());
    expect(p.diagnostics.some(d=>d.code==='requirement-unconfirmed')).toBe(true);expect(f.count('bot_work_runs')).toBe(0);
    const g=fixture(),ok=g.submit(g.doc());g.actors.revoke(g.actor.taskId);
    const rejected=g.replicaLaunch.prepareWork(g.launchInput(ok));expect(rejected.state).toBe('rejected');expect(rejected.checks.find(c=>c.key==='goal-and-plan')?.state).toBe('blocked');
    expect(g.count('bot_work_runs')).toBe(0);
  });
  it('R03: actual unused member execution drift blocks original plan; display-only leader edit leaves role execution intact',()=>{
    const f=fixture(),p=f.submit(f.doc());
    f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.leader.id,expectedRevisionId:f.leader.revision.id,review:f.leader.revision.review,
      config:{...f.leader.revision.config,name:'New display only',description:'Display changed'}});
    expect(f.actors.resolve(f.source).memberRevisionId).toBe(f.leader.revision.id);
    const accepted=f.accept(p);expect(accepted.state).toBe('accepted');
    const g=fixture(),q=g.submit(g.doc());
    g.teams.updateMember({projectId:g.scope.projectId,teamId:g.scope.teamId,instanceId:g.tester.id,expectedRevisionId:g.tester.revision.id,review:g.tester.revision.review,
      config:{...g.tester.revision.config,soul:'Actual different role instructions'}});
    const blocked=g.replicaLaunch.prepareWork(g.launchInput(q));expect(blocked.state).toBe('rejected');expect(g.count('bot_work_runs')).toBe(0);
  });
  it('B023: configuration drift on original accept preserves the previously verified preparation and stores actual terminal plan diagnostics',()=>{
    const f=fixture(),plan=f.submit(f.doc()),input=f.launchInput(plan),prepared=f.replicaLaunch.prepareWork(input);
    expect(prepared.state).toBe('prepared');expect(prepared.checks.every(c=>c.state==='verified')).toBe(true);
    f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.tester.id,expectedRevisionId:f.tester.revision.id,review:f.tester.revision.review,
      config:{...f.tester.revision.config,soul:'actual changed execution role'}});
    const rejected=f.replicaLaunch.acceptWork({...f.originScope,clientRequestId:prepared.clientRequestId,prepareId:prepared.prepareId,intentDigest:prepared.intentDigest});
    expect(rejected.receipt?.reason).toBe('configuration-drift');expect(rejected.checks).toEqual(prepared.checks);
    expect(rejected.settlementChecks?.find(c=>c.key==='goal-and-plan')).toMatchObject({state:'blocked',actual:expect.stringContaining('漂移')});
    expect(rejected.run).toBeNull();expect(f.count('bot_work_runs')).toBe(0);
    expect(f.replicaLaunch.getLaunchReceipt({...f.originScope,clientRequestId:prepared.clientRequestId})).toEqual(rejected);
  });
  it('R18/R19: formal revision can preserve issued contracts and add independent pending work, cannot mutate issued node or unknown',()=>{
    const f=fixture(),p=f.submit(f.doc()),accepted=f.accept(p),runId=accepted.run?.id;
    expect(accepted.state).toBe('accepted');
    // Controlled persisted state fixture for structural revision guard; actual
    // runtime claim/receipt unit is separate and never inferred here.
    f.db.prepare("UPDATE bot_plan_nodes SET state='unknown',version=2 WHERE plan_revision_id=? AND node_key='one'").run(p.id);
    const wrong=f.submit(f.doc([f.task('one',f.author,{goal:'Changed unknown original'})],{baseRevisionId:p.id,revisionReason:'invalid mutate'}));
    expect(wrong.state).toBe('rejected');expect(wrong.diagnostics.map(d=>d.code)).toContain('issued-node-frozen');
    expect(f.plans.getCurrentPlan(f.scope).latest?.id).toBe(wrong.id);expect(f.plans.getCurrentPlan(f.scope).sealed?.id).toBe(p.id);
    const extra=f.task('extra',f.tester),next=f.submit(f.doc([f.task('one'),extra],{baseRevisionId:p.id,revisionReason:'Independent new pending item',
      delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'extra'},outputKey:'out'}]}));
    expect(next.state).toBe('validated');const sealed=f.plans.applyRevision(f.source,{id:next.id,digest:next.digest});
    expect(sealed.state).toBe('sealed');const nodes=f.plans.listCurrentNodes({...f.scope,workRunId:runId});
    expect(nodes.find(n=>n.nodeKey==='one')).toMatchObject({state:'unknown',version:2});expect(nodes.find(n=>n.nodeKey==='extra')).toMatchObject({state:'pending',version:1});
    expect(f.plans.getPlan({...f.scope,revisionId:p.id}).state).toBe('superseded');expect(f.count('bot_work_runs')).toBe(1);
  });
  it('R02/B022: confirmation includes machine-addressable criteria; empty legacy drafts remain readable but not confirmed',()=>{
    const f=fixture({unconfirmed:true});
    const revised=f.works.reviseRequirement({...f.originScope,expectedRevisionId:f.work.requirement.id,requirement:{
      title:'Still clarifying',markdown:'Need concrete acceptance',workTypeId:null,attachments:[],acceptanceCriteria:[],
    }});
    expect(revised.requirement.acceptanceCriteria).toEqual([]);
    expect(()=>f.works.confirmRequirement({...f.originScope,revisionId:revised.requirement.id,contentDigest:revised.requirement.digest})).toThrow('验收条件');
    expect(f.works.getWork(f.originScope).state).toBe('draft');
  });
});

function deferredPlan(f:Pick<ReturnType<typeof fixture>,'task'|'doc'|'author'|'reviewer'|'tester'>){
  const ref=(itemId:string,outputKey='out')=>({node:{itemId},outputKey});
  const input=(itemId:string)=>({kind:'output' as const,source:ref(itemId),artifactType:'document',versionPolicy:'current' as const});
  const write=(path:string)=>({mode:'write' as const,policyRef:'fixture-git-scope',workspace:'isolated-worktree' as const,paths:[{path,operation:'write' as const}]});
  const implementation=()=>[output('out','document',{kind:'implementation',version:1})];
  const missing=[{path:'service.txt',producer:ref('future')}],final={integrated:ref('integrate'),validator:{itemId:'final'},validationKey:'final-ac'};
  const author=f.task('one',f.author,{access:write('local.txt'),outputs:implementation(),validation:[
    {key:'check',criterionIds:['AC1'],expected:'Local storage independently works'},
    {key:'deferred-ac',criterionIds:['AC2'],expected:'Storage and service work together',defer:{authoredOutputKey:'out',missing,final}}]});
  const review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],inputs:[input('one')],
    outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:[{key:'check',criterionIds:[],expected:'Independent actual fixture review'}]});
  const future=f.task('future',f.reviewer,{dependsOn:[{itemId:'one'},{itemId:'review'}],access:write('service.txt'),inputs:[input('one')],outputs:implementation()});
  const integration=f.task('integrate',f.reviewer,{dependsOn:[{itemId:'one'},{itemId:'review'},{itemId:'future'}],access:{...write('integration.txt'),paths:[...write('integration.txt').paths,{path:'local.txt',operation:'write'},{path:'service.txt',operation:'write'}]},inputs:[input('one'),input('future')],outputs:implementation(),
    integration:{outputKey:'out',sources:[ref('one'),ref('future')]}});
  const validator=f.task('final',f.tester,{dependsOn:[{itemId:'integrate'}],inputs:[input('integrate')],access:{mode:'enforced-read-only',policyRef:'fixture-read-actual-scope',workspace:'shared-directory',paths:[{path:'.',operation:'read'}]},
    outputs:[output('out','test-report',{kind:'test-report',version:1},'test-evidence')],validation:[{key:'final-ac',criterionIds:['AC1','AC2'],expected:'Actual integrated AC1 and AC2 against exact candidate'}]});
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id},target=ref('one');
  return {document:f.doc([author,review,future,integration,validator],{delivery:[ref('integrate')],checks:[{binding,target,reviewer:{itemId:'review'},dimensions:['技术','业务']}]}),missing,final};
}
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,gitPaths=['local.txt'],gitAfterPath,gitMiddlePath,deferredFlow=false,documentFlow=false,textCandidateFlow=false,approveTextCandidate=true,independentDocumentFlow=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document',upstreamReworkFlow=false,privateLead=false}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;gitPaths?:string[];gitAfterPath?:string;gitMiddlePath?:string;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;approveTextCandidate?:boolean;independentDocumentFlow?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string;upstreamReworkFlow?:boolean;privateLead?:boolean}={}){
  const f=fixture({officialMethod,singleLead,singleLeadPolicy,singleLeadArtifactType,privateLead:privateLead||textCandidateFlow});
  if(withReview)f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,
    config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const documentValidation=(criteria:string[],outputKey='out',section='result')=>[{key:'check',criterionIds:criteria,expected:'精确段落核对',documentCheck:{kind:'section-text' as const,outputKey,section,match:'equals' as const,text:'Actual fixture text for '+section}}];
  const methodId=f.methodStore?.officialId('grilling'),method=methodId&&f.methodStore?.status(methodId);
  const gitAccess={mode:'write' as const,policyRef:textCandidateFlow?projectTextWorktreePolicyId:'fixture-git-scope',workspace:'isolated-worktree' as const,paths:gitPaths.map(path=>({path,operation:'write' as const}))};
  const author=f.task('one',f.author,{...(documentFlow?{validation:documentValidation(['AC1','AC2'],'out',independentDocumentFlow?'goal':'result')}:{}),...(methodId&&method?{methods:[{capabilityId:methodId,packageDigest:method.packageDigest,reason:'Exact selected method'}]}:{}),...(gitFlow?{access:gitAccess,outputs:[output('out','document',{kind:'implementation',version:1})]}:{})}),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
    inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
    outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:documentFlow?documentValidation([],'report','verdict'):[{key:'check',criterionIds:[],expected:'actual review report evidence'}]});
  const after=f.task('after',f.tester,{...(documentFlow?{validation:documentValidation(['AC1','AC2'])}:{}),dependsOn:gitFlow?[{itemId:'one'},{itemId:'review'}]:[{itemId:'one'}],inputs:gitFlow?[{kind:'output',source:{node:{itemId:'review'},outputKey:'report'},artifactType:'review-report',versionPolicy:'current'}]:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],...(gitFlow?{access:gitAccess}: {}),...(gitFlow&&gitAfterPath?{access:{...gitAccess,paths:[{path:gitAfterPath,operation:'write' as const}]},outputs:[output('out','document',{kind:'implementation',version:1})]}:{})});
  const middle=gitFlow&&gitMiddlePath?f.task('middle',f.reviewer,{dependsOn:[{itemId:'one'},{itemId:'review'}],inputs:[{kind:'output',source:{node:{itemId:'review'},outputKey:'report'},artifactType:'review-report',versionPolicy:'current'}],
    access:{...gitAccess,paths:[{path:gitMiddlePath,operation:'write'}]},outputs:[output('out','document',{kind:'implementation',version:1})]}):null;
  if(middle){after.dependsOn=[{itemId:'middle'}];after.inputs=[{kind:'output',source:{node:{itemId:'middle'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}];}
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id},target={node:{itemId:'one'},outputKey:'out'};
  const check={binding,target,reviewer:{itemId:'review'},dimensions:independentDocumentFlow?['准确事实']:documentFlow?['check']:['技术','业务'],
    ...(independentDocumentFlow?{documentChecks:[{dimension:'准确事实',check:{kind:'section-text' as const,outputKey:'out',section:'result',match:'equals' as const,text:'Actual fixture text for result'}}]}:{})};
  const downstream=upstreamReworkFlow?['audit','late'].map(key=>f.task(key,f.tester,{dependsOn:[{itemId:'after'}],
    inputs:[{kind:'output',source:{node:{itemId:'after'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}]})):[];
  const delivery=(upstreamReworkFlow?['audit','late']:[withReview?'after':'one']).map(itemId=>({node:{itemId},outputKey:'out'}));
  const checked=f.submit(deferredFlow?deferredPlan(f).document:f.doc(withReview?[author,review,...(middle?[middle]:[]),after,...downstream]:[author],{delivery,
    checks:withReview?[check]:[]}));
  expect(checked.state,JSON.stringify(checked.diagnostics)).toBe('validated');
  const textCandidateSetup=()=>{
    const repo=realpathSync(f.dir),git=(...args:string[])=>execFileSync('/usr/bin/git',['-C',repo,'-c','core.hooksPath=/dev/null',...args],{
      encoding:'utf8',timeout:10000,env:{PATH:'/usr/bin:/bin',HOME:f.root,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git('init','-q');git('config','user.name','Controlled candidate fixture');git('config','user.email','fixture@example.invalid');
    const prior='fixture value=1\n',next='fixture value=2\n';writeFileSync(join(repo,'local.txt'),prior);writeFileSync(join(repo,'untouched.txt'),'safe synthetic marker\n');
    git('add','--','local.txt','untouched.txt');git('commit','-qm','base fixture');
    const snapshots=new BotProjectSnapshotInputs(),snapshot=snapshots.capture(repo,[{nodeKey:'one',paths:['local.txt']}]),grant:ProjectTextWriteGrant={policy:projectTextWorktreePolicyId,snapshot,nodeKey:'one',writePaths:['local.txt']};
    const approvals=new BotProjectTextWriteApprovals(f.store,f.plans,f.actors,snapshots,()=>timestamp);
    if(!checked.digest||!f.work.confirmation)throw Error('Original controlled requirement and plan missing');
    const approval={workId:f.work.id,projectId:f.scope.projectId,teamId:f.scope.teamId,planId:checked.id,planDigest:checked.digest,confirmationId:f.work.confirmation.id,
      nodeKey:'one',memberId:f.author.id,memberRevisionId:f.author.revision.id,grant};
    const fact=projectTextWriteApprovalEvidence(approval);
    // A controlled host qualification supplies the precise approved scope
    // BEFORE the actual prepare/accept path. No real native privilege is claimed.
    const launch=new BotLaunchService(f.works,f.teams,{
      inspect:context=>({executionFactsDigest:botCanonicalDigest({controlled:'project text candidate scope',fact}),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?f.plans.checkForLaunch(context):
        {key,state:'verified',expected:'controlled fixture authority only',actual:'Exact original approved scope in this isolated fixture',evidence:['authorization','enforced-access'].includes(key)?[fact]:[{id:'fixture-'+key,digest:botCanonicalDigest(key)}]})}),
      accept:(context,runId,snapshotId)=>{f.plans.sealForRun(context,runId);approvals.registerAccepted(runId,snapshotId,approval);},
    });
    const accept=()=>{
      if(!approveTextCandidate)return f.accept(checked);
      const prepared=launch.prepareWork(f.launchInput(checked));expect(prepared.state).toBe('prepared');
      return launch.acceptWork({...f.originScope,clientRequestId:prepared.clientRequestId,intentDigest:prepared.intentDigest,prepareId:prepared.prepareId});
    };
    return {repo,git,prior,next,snapshots,grant,approvals,approval,accept};
  };
  const textCandidate=textCandidateFlow?textCandidateSetup():null;
  const run=textCandidate?textCandidate.accept():f.accept(checked),runId=String(run.run?.id);
  expect(run.state).toBe('accepted');
  // Explicit synthetic continuation/drain/admission inputs for this host
  // U/I unit. No real driver, process, account or ACL is asserted.
  f.db.prepare("UPDATE bot_work_runs SET state='running' WHERE id=?").run(runId);
  const content=new BotContentStore(f.db,join(f.root,'work-content'),()=>timestamp);
  const repo=new BotArtifactRepository(f.db,content,f.plans);
  const authority={dispatch:true,actions:true,drain:true,retained:true,reattempt:true,lifecycle:undefined as M14AttemptLifecycleAuthority|undefined};
  const attempts=new BotAttemptService(f.works,f.actors,f.plans,content,repo,{
    authorizeDispatch:()=>authority.dispatch,authorizeAction:()=>authority.actions,verifyTerminal:(attempt,turn)=>authority.lifecycle?authority.lifecycle.terminal(attempt,turn):authority.drain&&['completed','failed','canceled','interrupted'].includes(turn.status),
    verifyNeverIssuedTerminal:(attempt,turn)=>authority.lifecycle?.neverIssuedTerminal(attempt,turn)===true,
    authorizeReattempt:(old,reason)=>authority.lifecycle?(authority.lifecycle.authorizeSafeTransientRetry(old,reason)||authority.lifecycle.authorizeBusinessRework(old,reason)):authority.reattempt,
    verifyReattemptReceipt:(old,next,actual)=>authority.lifecycle?authority.lifecycle.verifyReattempt(old,next,actual):old.delegation_id===actual.delegationId&&old.agent_task_id===actual.childTaskId&&next.previous_attempt_id===old.id,
  },()=>timestamp,f.store);
  const artifacts=new BotArtifactService(attempts,repo,undefined,()=>timestamp);
  const proofs=new Map<string,BotEvidenceProof>();
  const documentEvidence=new DocumentEvidenceAuthority({attempts,plans:f.plans,actors:f.actors,artifacts:repo},()=>timestamp);
  const evidence=new BotEvidenceService(attempts,repo,{
    resolve:(_actor,_attempt,operationRef)=>{if(documentFlow)return documentEvidence.resolve(_actor,_attempt,operationRef);const p=proofs.get(operationRef);if(!p)throw Error('no fixture original');return p;},
    verifyRetained:(_source,_attempt,proof)=>authority.retained&&(documentFlow?documentEvidence.verifyRetained(_source,_attempt,proof):[...proofs.values()].some(p=>botCanonicalDigest(p)===botCanonicalDigest(proof))),
  },()=>timestamp);
  const quality=new BotQualityService(attempts,repo,evidence,f.actors,f.plans,()=>timestamp);
  const resultState={state:'unknown' as 'unknown'|'received',complete:false,allowConsume:true,retained:true};
  const results=new BotResultService(f.works,attempts,{
    resolve:(_attempt,key)=>({key,originalDigest:botCanonicalDigest(key),receiptRef:'fixture-original-result',status:resultState.state,
      fullOutput:resultState.state==='unknown'?null:{ref:'fixture-complete-output',digest:botCanonicalDigest('fixture result'),complete:resultState.complete},observedAt:timestamp}),
    verifyRetained:()=>resultState.retained,verifyConsumer:()=>resultState.allowConsume,
  },()=>timestamp);
  const input=(nodeKey:string,instruction='Execute the exact authorized contract')=>{
    const node=f.plans.hostNode(runId,nodeKey).node;
    return {workRunId:runId,node:node.contract.ref,contractDigest:node.row.contract_digest,instruction};
  };
  const reserve=(nodeKey:string,instruction?:string)=>attempts.reserve(f.source,input(nodeKey,instruction));
  type Child={taskId:string;runId:string;turnId:string;bindingId:string;delegationId:string;agentAttemptId:string;ordinal:number};
  function childFor(attemptId:string,member:Member,previous?:Child,pendingTurn=false):Child{
    const row=attempts.row(attemptId),issued=attempts.beginDispatch(f.source,attemptId);
    expect(issued.mayIssueNative).toBe(true);expect(attempts.beginDispatch(f.source,attemptId).mayIssueNative).toBe(false);
    let child:Child;
    if(previous){
      const accepted=f.store.acceptTurn({taskId:previous.taskId,clientInputId:'fixture-rework-'+randomUUID(),text:'Current authorized rework',sourceKind:'delegation'});
      f.store.dispatchTurn(accepted.turn.turn_id,previous.runId);f.store.startTurn(accepted.turn.turn_id,'fixture-native-'+randomUUID());
      child={...previous,turnId:accepted.turn.turn_id,agentAttemptId:randomUUID(),ordinal:previous.ordinal+1};
      expect(row.previous_attempt_id).not.toBeNull();
    }else{
      const live=f.live(member,'profile',f.actor.taskId,pendingTurn);
      child={...live,delegationId:randomUUID(),agentAttemptId:randomUUID(),ordinal:1};
      f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
        .run(child.delegationId,f.actor.taskId,child.taskId,f.actor.runId,'{}','write',row.request_key,'running','2026-12-07','2026-12-07');
    }
    f.db.prepare('INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(child.agentAttemptId,child.delegationId,child.ordinal,previous?'rework':'initial',previous?JSON.stringify({requestKey:row.request_key,sourceTaskId:row.source_task_id,parentRunId:row.source_run_id,parentTurnId:row.source_turn_id}):'{}',child.turnId,'2026-12-07');
    const reconciled=attempts.reconcileDelegation(attemptId);
    expect(reconciled.state).toBe('dispatched');expect(reconciled.actual.taskId).toBe(child.taskId);expect(reconciled.actual.attemptId).toBe(child.agentAttemptId);
    return child;
  }
  function source(child:Child):BotPlanActor{return {taskId:child.taskId,runId:child.runId,turnId:child.turnId};}
  const sections=(kind:Parameters<typeof markdownTemplate>[0])=>Object.fromEntries(markdownTemplate(kind).sections.map(([key])=>[key,'Actual fixture text for '+key+'\n']));
  function publish(attemptId:string,child:Child,key='out',kind:'generic'|'review'|'test-report'='generic'){
    return artifacts.submit(source(child),{attemptId,clientRequestId:'original-output',outputKey:key,sections:sections(kind),gitCandidate:null});
  }
  function record(attemptId:string,child:Child,observations:BotEvidenceProof['observations'],ref:string=randomUUID(),{complete=true}:{complete?:boolean}={}){
    const proof:BotEvidenceProof={originalOperationId:'fixture-operation-'+ref,originalDigest:botCanonicalDigest(ref),observedAt:timestamp,
      fullOutput:{ref:'fixture-full-'+ref,digest:botCanonicalDigest(observations),complete},observations};
    proofs.set(ref,proof);return evidence.register(source(child),{attemptId,operationRef:ref});
  }
  const validation=(attemptId:string,child:Child,target:BotArtifactRef|null=null)=>record(attemptId,child,[{kind:'validation',key:'check',status:'pass',target,changeFact:null,detail:'actual structured fixture validation'}]);
  function finish(attemptId:string,child:Child){
    f.store.endTurn(child.turnId,'completed');attempts.settleTerminal(attemptId);
    return quality.refreshNode(runId,attempts.row(attemptId).node_key);
  }
  function reviewOutcome(attemptId:string,child:Child,target:BotArtifactRef,report:BotArtifactRef,verdict:'PASS'|'FAIL'|'BLOCKED'){
    const fact=record(attemptId,child,[{kind:'review-observation',key:'技术',status:verdict==='PASS'?'pass':verdict==='FAIL'?'fail':'blocked',target,changeFact:null,detail:'fixture technical evidence'},
      {kind:'review-observation',key:'业务',status:'pass',target,changeFact:null,detail:'fixture business evidence'}]);
    const input={attemptId,clientRequestId:'review-original',target,binding,report,
      dimensions:[{name:'技术',verdict,evidenceIds:[fact.id],findings:verdict==='FAIL'?[{id:'ISSUE-1',location:'AC1 / exact version',description:'Known failed behavior'}]:[]},
        {name:'业务',verdict:'PASS',evidenceIds:[fact.id],findings:[]}]};
    return {fact,input,receipt:quality.submitReview(source(child),input)};
  }
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,documentEvidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome,textCandidate};
}
describe('DEV-03B governed handoff, artifact, evidence and quality ledgers (actual SQLite/files and M14 rows; explicit synthetic authority)',()=>{
  it('A026: direct member data proposals keep origin and current inputs without creating attempts or replacing the real dispatcher',async()=>{
    const f=executionFixture(),a=f.reserve('one'),author=f.childFor(a.id,f.author),art=f.publish(a.id,author),source=f.source(author);
    const targets=f.attempts.handoffTargets(f.actors.resolve(source));
    expect(targets).toEqual(expect.arrayContaining([{node:{itemId:'review'},memberId:f.reviewer.id,outputKeys:['out']},{node:{itemId:'after'},memberId:f.tester.id,outputKeys:['out']}]));
    expect(targets).toHaveLength(2);
    const {BotContextRuntime}=await import('./context-runtime');
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture-host',pid:process.pid,startedAt:null}});
    const admissions=new BotAdmissionService(f.store,new DirectoryQueue(f.store),f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'fixture-host');
    const runtime=new BotContextRuntime({store:f.store,runs,actors:f.actors,teams:f.teams,works:f.works,plans:f.plans,attempts:f.attempts,artifacts:f.repo,admissions});
    const document=runtime.current(runtime.identity(source));
    expect(JSON.parse(document.markdown.substring(document.markdown.indexOf('{'))).metadata.handoffTargets).toEqual(targets);
    const tables=['bot_execution_attempts','agent_delegations','agent_tasks','bot_handoffs','bot_admissions','bot_budget_operations'];
    const counts=()=>tables.map(table=>f.db.prepare(`SELECT count(*) FROM ${table}`).pluck().get());
    const nodes=()=>f.db.prepare('SELECT node_key,state,version FROM bot_plan_nodes WHERE plan_revision_id=? ORDER BY node_key').all(f.checked.id);
    const initial=counts(),initialNodes=nodes();
    const input=(itemId:string,clientRequestId:string)=>({attemptId:a.id,clientRequestId,target:{itemId},outputs:[{outputKey:'out',artifact:art.ref,focusSections:['result','goal']}]});
    f.authority.actions=false;
    expect(()=>f.attempts.proposeHandoff(source,input('review','member-b'))).toThrow('权限');
    f.authority.actions=true;
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='member-handoff-proposed'").pluck().get(f.runId)).toBe(0);
    const bProposal=f.attempts.proposeHandoff(source,input('review','member-b'));
    const cProposal=f.attempts.proposeHandoff(source,input('after','member-c'));
    expect(bProposal.intent).toMatchObject({source:{attemptId:a.id,actorBindingId:f.actors.resolve(source).bindingId,memberId:f.author.id,taskId:author.taskId,runId:author.runId,turnId:author.turnId},
      target:{nodeKey:'review',memberId:f.reviewer.id},outputs:[{outputKey:'out',artifact:art.ref,focusSections:['goal','result']}]});
    expect(f.attempts.proposeHandoff(source,input('review','member-b'))).toEqual(bProposal);
    expect(f.attempts.proposeHandoff(source,{...input('review','member-b'),outputs:[{outputKey:'out',artifact:art.ref,focusSections:['goal','result']}]})).toEqual(bProposal);
    expect(()=>f.attempts.proposeHandoff(source,{...input('after','member-c'),outputs:[{outputKey:'out',artifact:art.ref,focusSections:['goal']}]})).toThrow('原交接提案');
    expect(counts()).toEqual(initial);expect(nodes()).toEqual(initialNodes);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='member-handoff-proposed'").pluck().get(f.runId)).toBe(2);
    expect(()=>f.reserve('review')).toThrow('前置');expect(()=>f.reserve('after')).toThrow('前置');
    f.validation(a.id,author,art.ref);f.finish(a.id,author);
    expect(()=>f.attempts.proposeHandoff(source,input('review','member-b'))).toThrow();
    const b=f.reserve('review'),leadSource={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},lead={actorBindingId:f.actors.resolve(leadSource).bindingId,...leadSource};
    expect(b.source).toEqual(lead);
    const bHandoff=f.attempts.handoffForUser(f.runId,b.id).markdown;
    expect(bHandoff).toContain(bProposal.id);expect(bHandoff).toContain(art.ref.versionId);expect(bHandoff).not.toContain(cProposal.id);
    expect(bHandoff).not.toContain('member-b');
    const received=JSON.parse(bHandoff.slice(4,bHandoff.indexOf('\n---\n',4))).metadata.memberHandoffProposals;
    expect(received).toMatchObject([{id:bProposal.id,intentDigest:bProposal.intentDigest,source:bProposal.intent.source,target:bProposal.intent.target,outputs:bProposal.intent.outputs}]);
    expect(received[0]).not.toHaveProperty('clientRequestId');expect(received[0]).not.toHaveProperty('intent');
    expect(f.reserve('review')).toEqual(b);
    const reviewer=f.childFor(b.id,f.reviewer),report=f.publish(b.id,reviewer,'report','review');
    f.validation(b.id,reviewer,report.ref);f.reviewOutcome(b.id,reviewer,art.ref,report.ref,'PASS');
    expect(()=>f.reserve('after')).toThrow('前置');f.finish(b.id,reviewer);
    const c=f.reserve('after'),cHandoff=f.attempts.handoffForUser(f.runId,c.id).markdown;
    expect(c.source).toEqual(lead);expect(cHandoff).toContain(cProposal.id);expect(cHandoff).not.toContain(bProposal.id);
    const worker=f.childFor(c.id,f.tester),delivered=f.attempts.readHandoff(f.source(worker),c.id);
    expect(delivered.markdown).toEqual(cHandoff);expect(delivered.content.digest).toBe(c.handoff.content.digest);
    expect(f.db.prepare("SELECT causation_id FROM bot_work_events WHERE work_run_id=? AND kind='member-handoff-linked' ORDER BY seq").pluck().all(f.runId)).toEqual([bProposal.id,cProposal.id]);
  });
  it('A026: a proposal for the original candidate stays historical after real quality rework',()=>{
    const f=executionFixture(),a=f.reserve('one'),author=f.childFor(a.id,f.author),v1=f.publish(a.id,author),lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    const propose=(attemptId:string,child:ReturnType<typeof f.childFor>,ref:BotArtifactRef)=>f.attempts.proposeHandoff(f.source(child),{attemptId,clientRequestId:'handoff-current',target:{itemId:'after'},outputs:[{outputKey:'out',artifact:ref,focusSections:['result']}]});
    const p1=propose(a.id,author,v1.ref);f.validation(a.id,author,v1.ref);f.finish(a.id,author);
    const b=f.reserve('review'),reviewer=f.childFor(b.id,f.reviewer),r1=f.publish(b.id,reviewer,'report','review');
    f.validation(b.id,reviewer,r1.ref);f.reviewOutcome(b.id,reviewer,v1.ref,r1.ref,'FAIL');f.finish(b.id,reviewer);
    expect(()=>f.reserve('after')).toThrow('前置');
    const next=f.attempts.reserveReattempt(lead,f.input('one','Correct the exact failed document'),a.id,'business-rework'),author2=f.childFor(next.id,f.author,author),v2=f.publish(next.id,author2);
    expect(v2.ref.ordinal).toBe(2);
    const p2=propose(next.id,author2,v2.ref);expect(p2.id).not.toBe(p1.id);f.validation(next.id,author2,v2.ref);f.finish(next.id,author2);
    const review2=f.attempts.reserveReattempt(lead,f.input('review','Verify the corrected version'),b.id,'business-rework'),reviewer2=f.childFor(review2.id,f.reviewer,reviewer),r2=f.publish(review2.id,reviewer2,'report','review');
    f.validation(review2.id,reviewer2,r2.ref);f.reviewOutcome(review2.id,reviewer2,v2.ref,r2.ref,'PASS');f.finish(review2.id,reviewer2);
    const c=f.reserve('after'),handoff=f.attempts.handoffForUser(f.runId,c.id).markdown;
    expect(handoff).toContain(p2.id);expect(handoff).toContain(v2.ref.versionId);expect(handoff).not.toContain(p1.id);expect(handoff).not.toContain(v1.ref.versionId);
    expect(f.db.prepare("SELECT causation_id FROM bot_work_events WHERE work_run_id=? AND kind='member-handoff-linked'").pluck().all(f.runId)).toEqual([p2.id]);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='member-handoff-proposed'").pluck().get(f.runId)).toBe(2);
  });
  it('A026: a legitimate same-input verification retry inherits the one original data proposal',()=>{
    const f=executionFixture(),a=f.reserve('one'),author=f.childFor(a.id,f.author),art=f.publish(a.id,author);
    const proposal=f.attempts.proposeHandoff(f.source(author),{attemptId:a.id,clientRequestId:'original-review-link',target:{itemId:'review'},outputs:[{outputKey:'out',artifact:art.ref,focusSections:['result']}]});
    f.validation(a.id,author,art.ref);f.finish(a.id,author);
    const first=f.reserve('review'),reviewer=f.childFor(first.id,f.reviewer),r=f.publish(first.id,reviewer,'report','review');
    f.validation(first.id,reviewer,r.ref);f.reviewOutcome(first.id,reviewer,art.ref,r.ref,'BLOCKED');f.finish(first.id,reviewer);
    const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},next=f.input('review','Resolved exact original blockage');
    f.authority.reattempt=false;expect(()=>f.attempts.reserveReattempt(lead,next,first.id,'verification-retry')).toThrow();
    f.authority.reattempt=true;
    const retry=f.attempts.reserveReattempt(lead,next,first.id,'verification-retry');
    expect(retry.inputDigest).toBe(first.inputDigest);expect(retry.previousAttemptId).toBe(first.id);
    for(const attempt of [first,retry])expect(f.attempts.handoffForUser(f.runId,attempt.id).markdown).toContain(proposal.id);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='member-handoff-proposed'").pluck().get(f.runId)).toBe(1);
    const links=f.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='member-handoff-linked' AND causation_id=? ORDER BY seq").all(f.runId,proposal.id) as {payload_json:string}[];
    expect(links.map(r=>JSON.parse(r.payload_json))).toEqual([first,retry].map(row=>({proposalId:proposal.id,proposalDigest:proposal.intentDigest,attemptId:row.id,handoffId:row.handoff.id})));
  });
  it('B028/B029: exact M14 command/file/tool metadata and history search across real scoped pagination, not another turn',()=>{
    const f=executionFixture({withReview:false}),reserved=f.reserve('one'),child=f.childFor(reserved.id,f.author);
    const item=(key:string,type:Parameters<typeof f.store.upsertItem>[0]['type'],payload:unknown)=>f.store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:key,type,payload,terminalState:'completed'});
    item('command-original','command_execution',{command:"printf 'ordinary fixture text'",cwd:f.dir,exitCode:0,output:'ordinary fixture result'});
    item('change-original','file_change',{changes:[{path:'docs/fixture-document.md',kind:{type:'update'}}]});
    item('tool-original','tool_call',{name:'FixtureRead',input:{path:'docs/fixture-document.md'},output:'normal data'});
    item('early-original','assistant_message',{text:'独有早期查找 marker-FOUND'});
    let page=f.attempts.timelineForUser(f.runId,reserved.id);
    expect(page.turnId).toBe(child.turnId);
    expect(page.items.find(v=>v.type==='command_execution')?.fields).toContainEqual({label:'原命令',text:"printf 'ordinary fixture text'"});
    expect(page.items.find(v=>v.type==='file_change')?.fields).toContainEqual({label:'文件变更',text:'docs/fixture-document.md · update'});
    expect(page.items.find(v=>v.type==='tool_call')?.fields).toContainEqual({label:'原工具',text:'FixtureRead'});
    // The complete search must find a row that predates the first 500
    // scanned rows, without ever using a broader task/project query.
    f.store.tx(()=>{for(let i=0;i<510;i++)item('long-'+i,'assistant_message',{text:'ordinary history '+i});});
    f.store.upsertItem({taskId:f.actor.taskId,turnId:f.actor.turnId,runId:f.actor.runId,nativeKey:'wrong-owner',type:'assistant_message',payload:{text:'marker-FOUND-other work'},terminalState:'completed'});
    page=f.attempts.timelineForUser(f.runId,reserved.id);expect(page.items).toHaveLength(100);expect(page.before).not.toBeNull();
    const first=f.attempts.timelineForUser(f.runId,reserved.id,undefined,'marker-found');
    expect(first.items).toEqual([]);expect(first.before).not.toBeNull();
    const second=f.attempts.timelineForUser(f.runId,reserved.id,first.before!,'marker-found');
    expect(second.items).toHaveLength(1);expect(second.items[0].text).toContain('独有早期查找');expect(second.before).toBeNull();
    expect(()=>f.attempts.timelineForUser(randomUUID(),reserved.id)).toThrow('作用域');
    expect(f.attempts.row(reserved.id).agent_turn_id).toBeNull(); // read-only view derives from original M14 receipt
  });
  it('A006: confirmed running scope change preserves original receipt and versions, retires stale prior plan, and requires safe same-author rework (synthetic native proof only)',()=>{
    const f=executionFixture({withReview:false}),prior=f.reserve('one'),originalChild=f.childFor(prior.id,f.author);
    f.store.upsertItem({taskId:originalChild.taskId,turnId:originalChild.turnId,runId:originalChild.runId,nativeKey:'old-exact-reply',type:'assistant_message',payload:{text:'原尝试独立结果'},terminalState:'completed'});
    const original=f.publish(prior.id,originalChild);f.validation(prior.id,originalChild,original.ref);expect(f.finish(prior.id,originalChild).status).toBe('PASS');
    const launchBefore=f.db.prepare('SELECT id,confirmation_id,snapshot_id,launch_receipt_id FROM bot_work_runs WHERE id=?').get(f.runId);
    const old=f.works.getWork(f.originScope),key=randomUUID(),proposal=f.works.proposeAcceptedRequirementChange({...f.originScope,clientRequestId:key,expectedRevisionId:old.requirement.id,expectedRunVersion:old.run!.version,
      requirement:{title:'新确认范围',markdown:'明确更新原业务验收边界。',workTypeId:null,acceptanceCriteria:old.requirement.acceptanceCriteria,attachments:[]}});
    expect(proposal.state).toBe('pending');expect(f.works.getWork(f.originScope).requirement).toEqual(old.requirement);
    expect(f.works.getWork(f.originScope).run?.state).toBe('paused');
    const rejected=f.submit(f.doc([f.task('one')],{baseRevisionId:f.checked.id,revisionReason:'not yet approved'}));
    expect(rejected.diagnostics.map(d=>d.code)).toContain('requirement-change-pending');
    const settled=f.works.decideAcceptedRequirementChange({...f.originScope,clientRequestId:key,candidateRevisionId:proposal.candidateRevisionId,candidateDigest:proposal.candidateDigest,decision:'confirm'});
    expect(settled.state).toBe('confirmed');const updated=f.works.getWork(f.originScope);
    expect(updated.run?.id).toBe(old.run?.id);expect(updated.run?.state).toBe('awaiting-continue');expect(updated.requirement.id).toBe(proposal.candidateRevisionId);
    expect(updated.confirmation?.id).not.toBe(old.confirmation?.id);expect(f.db.prepare('SELECT id,confirmation_id,snapshot_id,launch_receipt_id FROM bot_work_runs WHERE id=?').get(f.runId)).toEqual(launchBefore);
    expect(f.works.getRequirement({...f.originScope,revisionId:old.requirement.id})).toEqual(old.requirement);
    expect(()=>f.repo.assertInputsCurrent(f.runId,original.inputs)).toThrow('需求版本已变化');
    expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
    const doc=f.doc([f.task('one',f.author,{inputs:[{kind:'requirement',revisionId:updated.requirement.id,digest:updated.requirement.digest}]})],{
      requirement:{revisionId:updated.requirement.id,digest:updated.requirement.digest},baseRevisionId:f.checked.id,revisionReason:'原用户已确认新范围'});
    const leadSource={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    const next=f.submit(doc);expect(next.state).toBe('validated');expect(f.plans.applyRevision(leadSource,{id:next.id,digest:next.digest}).state).toBe('sealed');
    expect(f.plans.hostRun(f.runId).nodes[0].row.state).toBe('pending');
    expect(f.repo.exact(f.runId,original.ref).markdown).toBe(original.markdown);
    // Only a controlled local fixture resumes the already sealed plan here.
    // No real native, external model or current ACL is asserted.
    f.db.prepare("UPDATE bot_work_runs SET state='running' WHERE id=?").run(f.runId);
    expect(()=>f.reserve('one')).toThrow('安全返工合同');
    const redo=f.attempts.reserveReattempt(leadSource,f.input('one'),prior.id,'business-rework');
    const newChild=f.childFor(redo.id,f.author,originalChild);expect(newChild.taskId).toBe(originalChild.taskId);expect(newChild.turnId).not.toBe(originalChild.turnId);
    f.store.upsertItem({taskId:newChild.taskId,turnId:newChild.turnId,runId:newChild.runId,nativeKey:'new-exact-reply',type:'assistant_message',payload:{text:'新版尝试独立结果'},terminalState:'completed'});
    const newer=f.publish(redo.id,newChild);expect(newer.ref.versionId).not.toBe(original.ref.versionId);f.validation(redo.id,newChild,newer.ref);expect(f.finish(redo.id,newChild).status).toBe('PASS');
    expect(f.attempts.timelineForUser(f.runId,prior.id).items.some(v=>v.text==='原尝试独立结果')).toBe(true);
    expect(f.attempts.timelineForUser(f.runId,prior.id).items.some(v=>v.text==='新版尝试独立结果')).toBe(false);
    expect(f.attempts.timelineForUser(f.runId,redo.id).turnId).toBe(newChild.turnId);
    expect(f.quality.deliveryReadiness(f.runId).ready).toBe(true);expect(f.count('bot_work_runs')).toBe(1);
  });
  it('A006: original unknown or unsettled attempt prevents confirming a staged new scope; rejection preserves the exact prior confirmation',()=>{
    const f=executionFixture({withReview:false}),pending=f.reserve('one'),old=f.works.getWork(f.originScope),key=randomUUID();
    const p=f.works.proposeAcceptedRequirementChange({...f.originScope,clientRequestId:key,expectedRevisionId:old.requirement.id,expectedRunVersion:old.run!.version,
      requirement:{title:'Unsettled candidate',markdown:'New proposed scope only',workTypeId:null,acceptanceCriteria:old.requirement.acceptanceCriteria,attachments:[]}});
    const d={...f.originScope,clientRequestId:key,candidateRevisionId:p.candidateRevisionId,candidateDigest:p.candidateDigest};
    expect(()=>f.works.decideAcceptedRequirementChange({...d,decision:'confirm'})).toThrow('尚未安全收尾');
    expect(f.works.pendingAcceptedRequirementChange(f.originScope)?.state).toBe('pending');
    expect(f.works.getWork(f.originScope).confirmation).toEqual(old.confirmation);
    const rejected=f.works.decideAcceptedRequirementChange({...d,decision:'reject'});
    expect(rejected.state).toBe('rejected');expect(f.works.decideAcceptedRequirementChange({...d,decision:'reject'})).toEqual(rejected);
    expect(f.works.pendingAcceptedRequirementChange(f.originScope)).toBeNull();
    expect(f.attempts.row(pending.id).state).toBe('prepared');expect(f.works.getWork(f.originScope).requirement).toEqual(old.requirement);
    expect(()=>f.works.decideAcceptedRequirementChange({...d,decision:'confirm'})).toThrow('已终结');
  });
  it('R34/R18: prepared handoff is immutable and one original key; unauthenticated or unknown result never issues twice',()=>{
    const f=executionFixture(),p=f.reserve('one');
    expect(f.reserve('one')).toEqual(p);
    expect(p.actual.taskId).toBeNull();
    expect(()=>f.reserve('one','Different intent')).toThrow('异意图');
    expect(()=>f.reserve('after')).toThrow('前置');
    // Work source is always the original actual lead, not UI IDs.
    const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    f.authority.dispatch=false;expect(()=>f.attempts.beginDispatch(lead,p.id)).toThrow('准入');
    f.authority.dispatch=true;
    const issued=f.attempts.beginDispatch(lead,p.id);expect(issued.mayIssueNative).toBe(true);
    expect(f.attempts.beginDispatch(lead,p.id).mayIssueNative).toBe(false);
    const unknown=f.attempts.reconcileDelegation(p.id);expect(unknown.state).toBe('unknown');
    expect(f.attempts.beginDispatch(lead,p.id).mayIssueNative).toBe(false);
    expect(f.reserve('one').requestKey).toBe(p.requestKey);expect(f.attempts.listInternal(f.runId)).toHaveLength(1);
    const handoff=f.attempts.handoffForUser(f.runId,p.id);expect(handoff.markdown).toContain('当前任务交接单');expect(handoff.markdown).toContain(p.inputDigest);
    expect(()=>f.attempts.readHandoff(lead,p.id)).toThrow();
  });
  it('R04/R09: querying an already linked M14 receipt cannot reopen an unknown actual outcome',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author);
    f.store.endTurn(child.turnId,'unknown');
    const unknown=f.attempts.settleTerminal(a.id);
    expect(unknown).toMatchObject({state:'unknown',actual:{taskId:child.taskId,runId:child.runId,turnId:child.turnId,delegationId:child.delegationId,attemptId:child.agentAttemptId}});
    const receiptCount=()=>f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND causation_id=? AND kind='native-delegation-receipt'").pluck().get(f.runId,a.id);
    const originalCount=receiptCount();
    expect(originalCount).toBe(1);
    const nodeBefore=f.plans.hostNode(f.runId,'one').node.row;
    expect(nodeBefore.state).toBe('unknown');
    for(let i=0;i<2;i++){
      expect(f.attempts.reconcileDelegation(a.id)).toEqual(unknown);
      expect(f.attempts.settleTerminal(a.id)).toEqual(unknown);
      expect(f.attempts.beginDispatch({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},a.id).mayIssueNative).toBe(false);
    }
    expect(receiptCount()).toBe(originalCount);
    expect(f.plans.hostNode(f.runId,'one').node.row).toEqual(nodeBefore);
    expect(f.attempts.listInternal(f.runId)).toHaveLength(1);
  });
  it('R04/R09: a late original acceptance may resolve an unlinked dispatch exactly once',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    expect(f.attempts.beginDispatch(lead,a.id).mayIssueNative).toBe(true);
    expect(f.attempts.reconcileDelegation(a.id)).toMatchObject({state:'unknown',actual:{delegationId:null,taskId:null}});
    const child=f.live(f.author,'profile',f.actor.taskId),delegationId=randomUUID(),agentAttemptId=randomUUID();
    f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
      .run(delegationId,f.actor.taskId,child.taskId,f.actor.runId,'{}','write',a.requestKey,'running','2026-12-07','2026-12-07');
    f.db.prepare('INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(agentAttemptId,delegationId,1,'initial','{}',child.turnId,'2026-12-07');
    const linked=f.attempts.reconcileDelegation(a.id);
    expect(linked).toMatchObject({state:'dispatched',requestKey:a.requestKey,actual:{delegationId,taskId:child.taskId,attemptId:agentAttemptId}});
    expect(f.attempts.reconcileDelegation(a.id)).toEqual(linked);
    expect(f.attempts.beginDispatch(lead,a.id).mayIssueNative).toBe(false);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND causation_id=? AND kind='native-delegation-receipt'").pluck().get(f.runId,a.id)).toBe(1);
  });
  it('R07/R08/R34: exact current author output, separate actual independent dimensions, no downstream before current receipt and actual terminal',()=>{
    const f=executionFixture(),a=f.reserve('one'),author=f.childFor(a.id,f.author);
    const handoff=f.attempts.readHandoff(f.source(author),a.id);expect(handoff.content.digest).toBe(a.handoff.content.digest);
    expect(()=>f.artifacts.submit(f.source(author),{attemptId:a.id,clientRequestId:'bad',outputKey:'out',sections:{goal:'missing'},gitCandidate:null})).toThrow('必要段落');
    const art=f.publish(a.id,author);expect(art.markdown).toContain('## 成果及准确引用');
    expect(f.publish(a.id,author)).toEqual(art);
    expect(()=>f.artifacts.submit(f.source(author),{attemptId:a.id,clientRequestId:'new-key',outputKey:'out',sections:f.sections('generic'),gitCandidate:null})).toThrow('不可覆盖');
    expect(()=>f.reserve('review')).toThrow('前置');f.validation(a.id,author,art.ref);expect(f.finish(a.id,author).status).toBe('WAITING');
    expect(f.quality.artifactGates(f.runId,art.ref)[0].status).toBe('NOT_EXECUTED');
    expect(()=>f.reserve('after')).toThrow('前置');
    const r=f.reserve('review'),reviewer=f.childFor(r.id,f.reviewer);
    expect(r.inputs.some(i=>i.kind==='artifact'&&i.artifact.versionId===art.ref.versionId)).toBe(true);
    expect(()=>f.artifacts.submit(f.source(author),{attemptId:r.id,clientRequestId:'forged-reviewer',outputKey:'report',sections:f.sections('review'),gitCandidate:null})).toThrow();
    const report=f.publish(r.id,reviewer,'report','review');f.validation(r.id,reviewer,report.ref);
    const outcome=f.reviewOutcome(r.id,reviewer,art.ref,report.ref,'PASS');expect(outcome.receipt.verdict).toBe('PASS');
    expect(f.quality.submitReview(f.source(reviewer),outcome.input)).toEqual(outcome.receipt);
    expect(f.evidence.forAttempt(f.runId,r.id)).toHaveLength(2); // one actual proof covers both dimensions
    expect(f.quality.artifactGates(f.runId,art.ref)[0].status).toBe('WAITING');
    expect(f.quality.artifactGates(f.runId,art.ref)[0].dimensions?.map(d=>[d.name,d.verdict])).toEqual([['技术','PASS'],['业务','PASS']]);
    expect(()=>f.reserve('after')).toThrow('前置');f.finish(r.id,reviewer);
    expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');
    expect(f.quality.artifactGates(f.runId,art.ref)[0].status).toBe('PASS');
    expect(f.reserve('after').inputs.some(i=>i.kind==='artifact'&&i.artifact.digest===art.ref.digest)).toBe(true);
  });
  it('R08: four different current versions/business FAILs, same actual original child Tasks, no fifth automatic rework',()=>{
    const f=executionFixture();
    let authorAttempt=f.reserve('one'),author=f.childFor(authorAttempt.id,f.author),reviewAttempt:ReturnType<typeof f.reserve>|null=null,reviewer:ReturnType<typeof f.childFor>|undefined;
    let artifactId='',oldVersionId='';
    for(let round=1;round<=4;round++){
      const art=f.publish(authorAttempt.id,author);artifactId=art.artifactId;expect(art.ref.ordinal).toBe(round);
      if(oldVersionId)expect(f.repo.history(f.runId,artifactId).some(v=>v.ref.versionId===oldVersionId&&!v.current)).toBe(true);
      oldVersionId=art.ref.versionId;f.validation(authorAttempt.id,author,art.ref);f.finish(authorAttempt.id,author);
      const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
      reviewAttempt=reviewAttempt?f.attempts.reserveReattempt(lead,f.input('review','Review the new current version '+round),reviewAttempt.id,'business-rework'):f.reserve('review');
      reviewer=f.childFor(reviewAttempt.id,f.reviewer,reviewer);
      const report=f.publish(reviewAttempt.id,reviewer,'report','review');f.validation(reviewAttempt.id,reviewer,report.ref);
      const outcome=f.reviewOutcome(reviewAttempt.id,reviewer,art.ref,report.ref,'FAIL');
      expect(f.quality.failureCycle(artifactId,'member:'+f.author.id).count).toBe(round);
      expect(outcome.receipt.verdict).toBe('FAIL');
      const projected=f.quality.artifactGates(f.runId,art.ref)[0];
      expect(projected.dimensions?.map(d=>[d.name,d.verdict])).toEqual([['技术','FAIL'],['业务','PASS']]);
      expect(projected.targetVersionId).toBe(art.ref.versionId);
      expect(f.quality.recordedReviewsForAttempt(f.runId,authorAttempt.id).some(r=>r.id===outcome.receipt.id)).toBe(true);
      expect(f.repo.forAttempt(f.runId,authorAttempt.id).map(a=>a.ref)).toContainEqual(art.ref);
      expect(()=>f.quality.submitReview(f.source(reviewer!),{...outcome.input,clientRequestId:'rewrite',dimensions:outcome.input.dimensions.map(d=>({...d,verdict:'BLOCKED'}))})).toThrow();
      f.finish(reviewAttempt.id,reviewer);expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');
      if(round<4){
        authorAttempt=f.attempts.reserveReattempt(lead,f.input('one','Rework the verified current failure '+round),authorAttempt.id,'business-rework');
        author=f.childFor(authorAttempt.id,f.author,author);
      }
    }
    expect(f.quality.failureCycle(artifactId,'member:'+f.author.id)).toEqual({count:4,automaticReworkAllowed:false,executionFault:true});
    expect(f.db.prepare('SELECT state FROM bot_work_runs WHERE id=?').pluck().get(f.runId)).toBe('needs-user');
    const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    expect(()=>f.attempts.reserveReattempt(lead,f.input('one','Forbidden fifth'),authorAttempt.id,'business-rework')).toThrow('续接');
    expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(2);
    expect(f.repo.history(f.runId,artifactId)).toHaveLength(4);
    const admissions=new BotAdmissionService(f.store,new DirectoryQueue(f.store),f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'controlled-recovery-owner');
    const control=new BotWorkControl(f.works,f.plans,admissions,f.quality,{canContinue:()=>({ready:true,proof:{receiptId:'controlled-recovery',digest:'c'.repeat(64)}}),verifyCancellation:()=>null,verifyDelivery:()=>null});
    const runScope={projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId};
    const decide=(action:'continue'|'review-recovery',reviewFaultId?:string)=>({...runScope,clientRequestId:randomUUID(),expectedVersion:f.plans.hostRun(f.runId).run.version,action,reason:'Explicit bounded correction of the original independent failure',...(reviewFaultId?{reviewFaultId}:{})});
    const currentFault=f.quality.executionFaults(f.runId)[0];
    expect(currentFault).toMatchObject({failures:4,active:true,recoveryState:'awaiting-user'});
    expect(()=>control.decide(decide('continue'))).toThrow('有界');
    expect(()=>control.decide(decide('review-recovery',randomUUID()))).toThrow('原故障');
    f.authority.drain=false;
    expect(()=>control.decide(decide('review-recovery',currentFault.id))).toThrow('实际终态');
    f.authority.drain=true;
    const explicit=decide('review-recovery',currentFault.id),grant=control.decide(explicit);
    expect(control.decide(explicit)).toEqual(grant);
    expect(()=>control.decide(decide('review-recovery',currentFault.id))).toThrow('原故障');
    expect(f.quality.executionFaults(f.runId)[0]).toMatchObject({recoveryState:'authorized',decisionId:grant.id});
    authorAttempt=f.attempts.reserveReattempt(lead,f.input('one','Explicitly authorized one more correction'),authorAttempt.id,'business-rework');
    expect(f.quality.executionFaults(f.runId)[0]).toMatchObject({recoveryState:'in-progress'});
    author=f.childFor(authorAttempt.id,f.author,author);
    const next=f.publish(authorAttempt.id,author);f.validation(authorAttempt.id,author,next.ref);f.finish(authorAttempt.id,author);
    expect(next.ref.ordinal).toBe(5);
    reviewAttempt=f.attempts.reserveReattempt(lead,f.input('review','Same independent reviewer, new version after explicit authorization'),reviewAttempt!.id,'business-rework');
    reviewer=f.childFor(reviewAttempt.id,f.reviewer,reviewer);
    const report=f.publish(reviewAttempt.id,reviewer,'report','review');f.validation(reviewAttempt.id,reviewer,report.ref);f.reviewOutcome(reviewAttempt.id,reviewer,next.ref,report.ref,'FAIL');f.finish(reviewAttempt.id,reviewer);
    const faults=f.quality.executionFaults(f.runId);
    expect(faults[0]).toMatchObject({active:true,failures:5,recoveryState:'awaiting-user'});
    expect(faults.find(f=>f.id===currentFault.id)).toMatchObject({active:false,recoveryState:'historical',decisionId:grant.id});
    expect(()=>f.attempts.reserveReattempt(lead,f.input('one','Forbidden sixth without new decision'),authorAttempt.id,'business-rework')).toThrow('续接');
    expect(f.quality.failureCycle(artifactId,'member:'+f.author.id).count).toBe(5);
    expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(2);
    expect(f.repo.history(f.runId,artifactId)).toHaveLength(5);
  });
  it('R08: BLOCKED same target version may be verifiably retried, never counts as a clear business failure',()=>{
    const f=executionFixture(),a=f.reserve('one'),author=f.childFor(a.id,f.author),art=f.publish(a.id,author);
    f.validation(a.id,author,art.ref);f.finish(a.id,author);
    const r=f.reserve('review'),reviewer=f.childFor(r.id,f.reviewer),report=f.publish(r.id,reviewer,'report','review');
    f.validation(r.id,reviewer,report.ref);f.reviewOutcome(r.id,reviewer,art.ref,report.ref,'BLOCKED');
    f.finish(r.id,reviewer);expect(f.quality.refreshNode(f.runId,'one').status).toBe('BLOCKED');
    expect(f.quality.failureCycle(art.artifactId,'member:'+f.author.id).count).toBe(0);
    const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    f.authority.reattempt=false;expect(()=>f.attempts.reserveReattempt(lead,f.input('review','Resolved exact original blockage'),r.id,'verification-retry')).toThrow();
    f.authority.reattempt=true;
    const retry=f.attempts.reserveReattempt(lead,f.input('review','Resolved exact original blockage'),r.id,'verification-retry');
    f.authority.reattempt=false;
    expect(()=>f.attempts.beginDispatch(lead,retry.id)).toThrow('原复验');
    expect(f.attempts.row(retry.id).state).toBe('prepared');
    expect(f.db.prepare("SELECT 1 FROM bot_work_events WHERE kind='native-dispatch-intent' AND causation_id=?").get(retry.id)).toBeUndefined();
    f.authority.reattempt=true;
    const second=f.childFor(retry.id,f.reviewer,reviewer);
    expect(retry.inputs.some(i=>i.kind==='artifact'&&i.artifact.versionId===art.ref.versionId)).toBe(true);
    const nextReport=f.publish(retry.id,second,'report','review');f.validation(retry.id,second,nextReport.ref);f.reviewOutcome(retry.id,second,art.ref,nextReport.ref,'PASS');
    f.finish(retry.id,second);expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');expect(f.repo.history(f.runId,art.artifactId)).toHaveLength(1);
  });
  it('R05/R08: actual result identity/unknown/full-output/consumer receipt are distinct and idempotent',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),author=f.childFor(a.id,f.author),art=f.publish(a.id,author);
    f.validation(a.id,author,art.ref);f.finish(a.id,author);
    f.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(author.delegationId);
    const key={taskId:author.taskId,attemptId:author.agentAttemptId,resultRevision:1},consumer={key:'exact-consume',kind:'artifact',targetId:art.artifactId,inputDigest:art.ref.digest};
    const unknown=f.results.observe(a.id,key);expect(unknown.state).toBe('unknown');expect(()=>f.results.consume(f.runId,key,consumer)).toThrow('未知');
    f.resultState.state='received';const partial=f.results.observe(a.id,key);expect(partial.id).toBe(unknown.id);expect(partial.state).toBe('received');
    expect(()=>f.results.consume(f.runId,key,consumer)).toThrow('原件');
    f.resultState.complete=true;const complete=f.results.observe(a.id,key);expect(complete.id).toBe(unknown.id);expect(complete.proof.fullOutput?.complete).toBe(true);
    f.resultState.allowConsume=false;expect(()=>f.results.consume(f.runId,key,consumer)).toThrow('消费目标');
    f.resultState.allowConsume=true;const consumed=f.results.consume(f.runId,key,consumer);expect(consumed.state).toBe('consumed');
    expect(f.results.consume(f.runId,key,consumer)).toEqual(consumed);expect(f.results.observe(a.id,key)).toEqual(consumed);
    expect(()=>f.results.consume(f.runId,key,{...consumer,key:'different'})).toThrow('不同消费');
    expect(()=>f.results.observe(a.id,{...key,resultRevision:2})).toThrow('尚无');
    expect(f.results.list(f.runId)).toHaveLength(1);
  });
  it('R08/R13: missing original retained evidence cannot pass or let a stored completed status grant new work',()=>{
    const f=executionFixture(),a=f.reserve('one'),author=f.childFor(a.id,f.author),art=f.publish(a.id,author);
    f.validation(a.id,author,art.ref);f.finish(a.id,author);
    const r=f.reserve('review'),reviewer=f.childFor(r.id,f.reviewer),report=f.publish(r.id,reviewer,'report','review');
    f.validation(r.id,reviewer,report.ref);f.reviewOutcome(r.id,reviewer,art.ref,report.ref,'PASS');f.finish(r.id,reviewer);
    expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');
    f.authority.retained=false;expect(f.quality.nodeGate(f.runId,'one').status).not.toBe('PASS');
    expect(()=>f.reserve('after')).toThrow('前置');
    f.authority.retained=true;expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');
  });
  it('R28: current four separate ordinary Bug facts, exact actual version; missing/conflicting facts never mean NOT_REQUIRED',()=>{
    const target=botArtifactRefSchema.parse({artifactId:randomUUID(),versionId:randomUUID(),ordinal:1,digest:'a'.repeat(64)});
    const facts=['ordinary-bug-reproduction','ordinary-bug-restoration','ordinary-bug-bounded-diff','ordinary-bug-author-self-test'] as const;
    const observation=(fact:typeof facts[number]|'new')=>({kind:'change-fact' as const,key:fact,target,status:'pass' as const,changeFact:fact,detail:'exact verified fixture observation'});
    const proof=botEvidenceProofSchema.parse({originalOperationId:'original-multi-fact-op',originalDigest:'b'.repeat(64),observedAt:timestamp,
      fullOutput:{ref:'fixture original',digest:'c'.repeat(64),complete:true},observations:facts.map(observation)});
    const known=verifyChangeKind(target,[{id:'evidence',proof}]);expect(known).toEqual({kind:'ordinary-bug',evidenceIds:['evidence']});
    expect(ordinaryBugReviewApplicability({kind:'default-skip'},known)).toBe('not-required');
    const f=fixture();expect(ordinaryBugReviewApplicability({kind:'required',reviewerInstanceId:f.reviewer.id},known)).toBe('applicable');
    const missing=verifyChangeKind(target,[{id:'evidence',proof:{...proof,observations:proof.observations.slice(1)}}]);expect(missing.kind).toBe('unknown');
    expect(ordinaryBugReviewApplicability({kind:'default-skip'},missing)).toBe('unknown');
    expect(verifyChangeKind(target,[{id:'evidence',proof:{...proof,observations:[...proof.observations,observation('new')]}}]).kind).toBe('unknown');
    expect(verifyChangeKind({...target,versionId:botArtifactRefSchema.shape.versionId.parse(randomUUID())},[{id:'evidence',proof}]).kind).toBe('unknown');
  });
});

function admissionFixture(){
  const f=executionFixture({withReview:false});
  // End the explicitly synthetic preparation leader in the existing M14
  // store, so ordinary actual resource conflicts are introduced only by the
  // specific test fixture.
  f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);
  const secondDir=join(f.root,'second-dir');mkdirSync(secondDir);
  f.db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('second-dir','project',secondDir,1,2);
  const queue=new DirectoryQueue(f.store),owner='fixture-current-host';
  const policies=new Map<string,{kind:BotAdmissionProof['kind'];ready:boolean}>();
  const manual:{taskId:string;projectId:string|null;initialCwd:string;currentCwdVerified:boolean}[]=[];
  const flags={drain:true,hard:false,estimateMicros:40,hardMicros:50,continue:true,cancel:true,delivery:true};
  const actualUsage=new Map<string,BotBudgetUsageProof>();
  const budget=new BotBudgetService(f.works,{
    quote:()=>({currency:'USD',estimateMicros:flags.estimateMicros,hardMaximumMicros:flags.hardMicros,hardEnforcement:flags.hard?{id:'fixture-hard-proof',digest:'a'.repeat(64)}:null,source:'synthetic actual quote'}),
    verifyHardEnforcement:()=>flags.hard,
    usage:(_op,receiptId)=>{const receipt=actualUsage.get(receiptId);if(!receipt)throw Error('missing original fixture receipt');return receipt;},
  },()=>timestamp);
  const resource=new M14BotResourceAuthority(f.store,queue,{
    inspect:(input,observed)=>{
      const p=policies.get(input.taskId);if(!p?.ready)return {ready:false,reason:'fixture-native-policy-unready'};
      const identity=directoryIdentity(observed.cwd,p.kind==='shared-write'?observed.projectRoots:[observed.cwd]).identity;
      return {ready:true,proof:{kind:p.kind,id:'fixture-policy-'+input.taskId,digest:botCanonicalDigest([input.taskId,p.kind]),allowedIdentity:identity,immutableInputs:p.kind==='private-documents'||p.kind==='proven-read'}};
    },
    drain:(_input,_proof,_runId,receiptId)=>({originalReceiptId:receiptId,originalDigest:botCanonicalDigest(receiptId),actualQueueReleased:flags.drain,nativeSafe:flags.drain,
      descendantsSafe:flags.drain,businessSafe:flags.drain,admissionFrozen:flags.drain}),
  },()=>manual);
  const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,resource,()=>timestamp);
  const control=new BotWorkControl(f.works,f.plans,admissions,f.quality,{
    canContinue:()=>flags.continue?{ready:true,proof:{receiptId:'continue-fixture',digest:'c'.repeat(64)}}:{ready:false,reason:'current proof blocked'},
    verifyCancellation:()=>flags.cancel?{receiptId:'cancel-fixture',digest:'d'.repeat(64)}:null,
    verifyDelivery:()=>flags.delivery?{receiptId:'delivery-fixture',digest:'e'.repeat(64)}:null,
  },()=>timestamp);
  const makeWork=(directoryId='dir')=>f.works.createDraft({projectId:'project',teamId:f.team.id,origin:{kind:'group',groupId:f.team.groupId},directoryId,clientRequestId:randomUUID(),
    requirement:{title:'Independent actual work',markdown:'Confirmed fixture goal',workTypeId:null,attachments:[]}});
  const scope=(w:ReturnType<typeof makeWork>)=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:w.origin});
  const pending=(w:ReturnType<typeof makeWork>,member:Member,kind:BotAdmissionProof['kind']='private-documents',driverId:'codex-app-server'|'claude-sdk'='codex-app-server')=>{
    const dir=w.directoryId==='second-dir'?secondDir:f.dir;
    const taskId=f.store.createTask({projectId:'project',dirId:w.directoryId,cwd:dir,title:'Real stored pending actor',selection:{driverId,profileId:'profile',tier:'ask',model:'sample',effort:'high'}});
    f.actors.register({projectId:w.projectId,teamId:w.teamId,workId:w.id,instanceId:member.id,instanceRevisionId:member.revision.id,taskId,context:{phase:'preparation'}});
    // register() accepts only the work scope, not an origin self-assertion
    const turn=f.store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Original actual pending input',sourceKind:'system'}).turn;
    policies.set(taskId,{kind,ready:true});
    return {taskId,turnId:turn.turn_id,workId:w.id,memberId:member.id,cwd:dir};
  };
  const claim=(p:ReturnType<typeof pending>)=>admissions.tryClaim(p.taskId,p.turnId);
  function issue(p:ReturnType<typeof pending>){
    const binding=f.store.createBinding({task_id:p.taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(p.taskId),state_root:join(f.root,'state'),cwd_identity:p.cwd});
    f.store.confirmNative(binding,'fixture-actual-binding-'+p.taskId);
    const runId=randomUUID();f.store.insertRun({runId,taskId:p.taskId,projectId:'project',driverId:'codex-app-server',bindingId:binding,generation:1,owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(p.taskId)});
    f.store.attachRunProcess(runId,p.taskId,2345,null);
    admissions.beforeNativeIssue(p.taskId,p.turnId,runId,{model:'sample',effort:'high',tier:'ask'});
    f.store.dispatchTurn(p.turnId,runId);f.store.startTurn(p.turnId,'fixture-native-turn');
    return runId;
  }
  const usage=(receiptId:string,outcome:BotBudgetUsageProof['outcome'],amount:number|null=null)=>{
    const proof:BotBudgetUsageProof={originalReceiptId:receiptId,originalDigest:botCanonicalDigest(receiptId),outcome,
      tokens:null,estimateMicros:amount,chargedMicros:amount,currency:amount===null?null:'USD',source:'fixture original actual usage'};
    actualUsage.set(receiptId,proof);
  };
  return {...f,queue,owner,policies,manual,flags,budget,resource,admissions,control,makeWork,scope,pending,claim,issue,usage};
}
describe('A047 explicit registered workspace retention',()=>{
  it('retains a running Work by default and never reaches a physical effect before a valid user decision and actual delivery',async()=>{
    const f=admissionFixture(),home=join(f.root,'cleanup-home');
    mkdirSync(home);
    let gitCalls=0;
    const git=new GitWorkspaces({store:f.store,home,command:async()=>{
      gitCalls++;throw Error('unexpected Git activity before eligibility');
    }});
    const service=new BotWorkspaceCleanupService({store:f.store,works:f.works,plans:f.plans,attempts:f.attempts,admissions:f.admissions,
      results:f.results,lifecycle:new M14AttemptLifecycleAuthority(f.store,f.queue,f.admissions),artifacts:f.repo,
      gitAuthority:new M14GitArtifactAuthority(f.store),git,verifyDelivery:()=>null,processes:{read:()=>null,state:()=> 'unknown'},
      taskBusy:()=>true,manualTerminals:()=>[],fileOrDiffBusy:()=>true});
    const before=f.db.prepare('SELECT * FROM bot_work_events ORDER BY seq').all();
    const run=f.plans.hostRun(f.runId).run;
    const current=await service.retention(f.originScope);
    expect(current).toMatchObject({workRunId:f.runId,runVersion:run.version,items:[]});
    const input={...f.originScope,workRunId:f.runId,workspaceId:randomUUID(),expectedVersion:run.version,previewDigest:'a'.repeat(64),
      clientRequestId:randomUUID(),reason:'保留尚未交付资料',confirm:true};
    await expect(service.cleanup({...input,confirm:false})).rejects.toThrow();
    await expect(service.cleanup(input)).rejects.toThrow('只允许已真实交付');
    expect(gitCalls).toBe(0);
    expect(f.db.prepare('SELECT * FROM bot_work_events ORDER BY seq').all()).toEqual(before);
    expect(f.db.prepare('SELECT count(*) FROM agent_workspaces').pluck().get()).toBe(0);
    expect(f.plans.hostRun(f.runId).run).toEqual(run);
  });
});
describe('DEV-04A real M14 queue + stable member admission, budget/control receipts',()=>{
  it('R33: same member across Work shares one stable slot; another member/model and unrelated root can progress without partial reservations',()=>{
    const f=admissionFixture(),w1=f.makeWork(),w2=f.makeWork(),w3=f.makeWork('second-dir');
    const a=f.pending(w1,f.author,'shared-write'),b=f.pending(w2,f.author,'shared-write'),c=f.pending(w3,f.tester,'shared-write');
    const first=f.claim(a);expect(first.granted).toBe(true);expect(first.admission?.resource?.actualQueueId).toBeTruthy();
    const waiting=f.claim(b);expect(waiting.granted).toBe(false);expect(waiting.admission?.reason).toContain('stable-member');
    expect(f.queue.forTask(b.taskId)).toBeUndefined();expect(f.budget.summary(w2.id).operations).toEqual([]);
    const third=f.claim(c);expect(third.granted).toBe(true);expect(third.admission?.resource?.resourceIdentity).not.toBe(first.admission?.resource?.resourceIdentity);
    expect(f.admissions.activeForMember(f.author.id)?.input.workId).toBe(w1.id);
    expect(f.admissions.activeForMember(f.tester.id)?.input.workId).toBe(w3.id);
  });
  it('R33/R06: shared actual owner, existing ordinary run and known user shell block scoped claim; no user process killed or unrelated lock',()=>{
    const f=admissionFixture(),w=f.makeWork(),task=f.pending(w,f.author,'shared-write'),ordinary=f.live(f.reviewer);
    expect(f.claim(task).admission?.reason).toBe('actual-other-native-owner');
    expect(f.store.run(ordinary.runId)?.state).toBe('active');expect(f.budget.summary(w.id).operations).toEqual([]);
    f.store.endTurn(ordinary.turnId,'completed');f.store.finishRun(ordinary.runId,ordinary.taskId,'stopped',null);
    f.manual.push({taskId:'manual-user-shell',projectId:'project',initialCwd:f.dir,currentCwdVerified:false});
    expect(f.claim(task).admission?.reason).toBe('user-terminal-current-directory-unverified');
    expect(f.manual).toHaveLength(1);f.manual.length=0;
    const granted=f.claim(task);expect(granted.granted).toBe(true);
    const identity=directoryIdentity(f.dir,[f.dir]).identity;
    expect(f.admissions.conflictsWithIdentity('ordinary-new-task',identity)).toBe(true);
    expect(f.admissions.conflictsWithIdentity(task.taskId,identity)).toBe(false);
    expect(f.admissions.conflictsWithIdentity('ordinary-disjoint',directoryIdentity(join(f.root,'second-dir'),[join(f.root,'second-dir')]).identity)).toBe(false);
  });
  it('R33: earlier unready member task does not hold slot or budget; among ready original requests stable FIFO applies',()=>{
    const f=admissionFixture(),w1=f.makeWork(),w2=f.makeWork('second-dir'),w3=f.makeWork('second-dir');
    const a=f.pending(w1,f.author),b=f.pending(w2,f.author),c=f.pending(w3,f.author);
    f.policies.get(a.taskId)!.ready=false;
    const first=f.claim(a);expect(first.granted).toBe(false);expect(first.admission?.sequence).toBeLessThan(100);
    const second=f.claim(b);expect(second.granted).toBe(true);expect(f.budget.summary(w1.id).operations).toEqual([]);
    expect(f.claim(c).granted).toBe(false);
    // Explicit fixture drain; no shared queue for proved private documents.
    f.admissions.release(b.taskId,b.turnId,'fixture-private-drained');
    f.policies.get(a.taskId)!.ready=true;
    expect(f.claim(c).admission?.reason).toBe('earlier-ready-member-request');
    expect(f.claim(a).granted).toBe(true);
  });
  it('R33/R09: unknown original owner retains stable member and actual M14 queue; only exact safe drain releases, original key cannot reissue',()=>{
    const f=admissionFixture(),w1=f.makeWork(),w2=f.makeWork('second-dir'),a=f.pending(w1,f.author,'shared-write'),b=f.pending(w2,f.author);
    const granted=f.claim(a);if(!granted.admission?.resource?.actualQueueId||!granted.admission.budgetOperationId)throw Error('missing claim');
    const runId=f.issue(a);f.admissions.markUnknown(a.taskId,a.turnId,'fixture-lost-receipt');
    expect(f.claim(b).granted).toBe(false);
    expect(()=>f.admissions.release(a.taskId,a.turnId,'unverified-drain')).toThrow();
    f.store.endTurn(a.turnId,'unknown');f.store.finishRun(runId,a.taskId,'stopped',null);
    f.queue.release(granted.admission.resource.actualQueueId,{nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true});
    const released=f.admissions.release(a.taskId,a.turnId,'verified-fixture-drain');expect(released.state).toBe('released');
    expect(f.claim(a).granted).toBe(false);expect(f.claim(b).granted).toBe(true);
    expect(f.budget.summary(w1.id).usedManagedTurns).toBe(1); // no guessed zero
  });
  it('R31: work-level managed-turn limit includes all roles, unknown holds; explicit local revision needed; hard amount without enforcement blocks',()=>{
    const f=admissionFixture(),w=f.makeWork(),scope=f.scope(w),policy={maxManagedTurns:1,estimateLimit:null,hardMoneyLimit:null};
    const saved=f.budget.savePolicy({...scope,expectedRevisionId:null,policy,reason:'Confirmed actual turn ceiling'});
    const a=f.pending(w,f.author),b=f.pending(w,f.tester);
    const first=f.claim(a);expect(first.granted).toBe(true);expect(f.budget.summary(w.id).reservedManagedTurns).toBe(1);
    expect(f.claim(b).granted).toBe(false);expect(f.budget.summary(w.id).operations).toHaveLength(1);
    const run=f.issue(a);f.usage('unknown-use','unknown');const unknown=f.budget.settle(String(first.admission?.budgetOperationId),'unknown-use');
    expect(unknown.state).toBe('unknown');expect(f.budget.summary(w.id).unknownOperations).toBe(1);
    expect(f.claim(b).granted).toBe(false);
    expect(()=>f.budget.savePolicy({...scope,expectedRevisionId:null,policy:{...policy,maxManagedTurns:2},reason:'stale'})).toThrow('已变化');
    f.budget.savePolicy({...scope,expectedRevisionId:saved.policy.id,policy:{...policy,maxManagedTurns:2},reason:'Explicit user additional managed turn'});
    expect(f.claim(b).granted).toBe(true);
    const another=f.makeWork('second-dir'),s=f.scope(another),candidate=f.pending(another,f.reviewer);
    f.budget.savePolicy({...s,expectedRevisionId:null,policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:{currency:'USD',maxMicros:1000}},reason:'Require actual hard amount'});
    expect(f.claim(candidate).admission?.reason).toContain('硬金额');expect(f.budget.summary(another.id).operations).toEqual([]);
    expect(f.store.run(run)?.state).toBe('active');
  });
  it('R31: estimated and in-flight amounts are reserved; failed atomic resource claim rolls back all member and budget holding',()=>{
    const f=admissionFixture(),w=f.makeWork(),scope=f.scope(w);
    f.budget.savePolicy({...scope,expectedRevisionId:null,policy:{maxManagedTurns:null,estimateLimit:{currency:'USD',maxMicros:60},hardMoneyLimit:null},reason:'Estimate scope, not a guarantee'});
    const a=f.pending(w,f.author),b=f.pending(w,f.tester);
    expect(f.claim(a).granted).toBe(true);expect(f.claim(b).granted).toBe(false);
    expect(f.budget.summary(w.id).estimate).toMatchObject({knownMicros:40,unknown:false});
    const another=f.makeWork(),candidate=f.pending(another,f.reviewer,'shared-write');let calls=0;
    const changing:AdmissionResourceAuthority={inspect:i=>f.resource.inspect(i),verifyCurrent:(i,p)=>++calls===1&&f.resource.verifyCurrent(i,p),
      resolveDrain:(i,p,r,id)=>f.resource.resolveDrain(i,p,r,id)};
    const controller=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,f.budget,'atomic-fixture',changing,()=>timestamp);
    const denied=controller.tryClaim(candidate.taskId,candidate.turnId);expect(denied.granted).toBe(false);
    expect(controller.activeForMember(f.reviewer.id)).toBeNull();expect(f.budget.summary(another.id).operations).toEqual([]);
    expect(f.queue.forTask(candidate.taskId)?.state).not.toBe('active');
  });
  it('R31/R04: budget revision or actual model choice drift blocks just before native issue; no fake execution',()=>{
    const f=admissionFixture(),w=f.makeWork(),scope=f.scope(w),a=f.pending(w,f.author);
    const first=f.claim(a);expect(first.granted).toBe(true);
    f.budget.savePolicy({...scope,expectedRevisionId:null,policy:{maxManagedTurns:1,estimateLimit:null,hardMoneyLimit:null},reason:'Explicit new limit'});
    const binding=f.store.createBinding({task_id:a.taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(a.taskId),state_root:f.root,cwd_identity:a.cwd});
    const run=randomUUID();f.store.insertRun({runId:run,taskId:a.taskId,projectId:'project',driverId:'codex-app-server',bindingId:binding,generation:1,owner:{instanceId:f.owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(a.taskId)});
    f.store.attachRunProcess(run,a.taskId,2345,null);
    expect(()=>f.admissions.beforeNativeIssue(a.taskId,a.turnId,run,{model:'sample',effort:'high',tier:'ask'})).toThrow('预算');
    expect(f.store.turn(a.turnId)?.status).toBe('accepted');expect(f.budget.summary(w.id).reservedManagedTurns).toBe(1);
  });
  it('R09: explicit run pause/continue/cancel decisions and restart preserve original owner; cancel waits actual closure',()=>{
    const f=admissionFixture(),runScope={projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId};
    const state=()=>f.plans.hostRun(f.runId).run;
    const pause={...runScope,clientRequestId:'pause-original',expectedVersion:state().version,action:'pause',reason:'User pause new dispatch'};
    const paused=f.control.decide(pause);expect(paused.state).toBe('paused');expect(f.control.decide(pause)).toEqual(paused);
    f.flags.continue=false;expect(()=>f.control.decide({...runScope,clientRequestId:'continue-0',expectedVersion:state().version,action:'continue',reason:'Explicit continue'})).toThrow('blocked');
    f.flags.continue=true;expect(f.control.decide({...runScope,clientRequestId:'continue-1',expectedVersion:state().version,action:'continue',reason:'Real continuation'}).state).toBe('running');
    expect(f.control.recoverAtStartup().waiting).toBe(1);expect(state().state).toBe('awaiting-continue');
    const cancelled=f.control.decide({...runScope,clientRequestId:'cancel-original',expectedVersion:state().version,action:'cancel',reason:'Explicit cancel'});
    expect(cancelled.pendingDrain).toBe(true);expect(state().state).toBe('paused');
    expect(()=>f.control.decide({...runScope,clientRequestId:'illegal-continue',expectedVersion:state().version,action:'continue',reason:'Blocked'})).toThrow('原请求');
    f.flags.cancel=false;expect(()=>f.control.finalizeCancellation(f.runId,cancelled.id)).toThrow('收尾证明');
    f.flags.cancel=true;expect(f.control.finalizeCancellation(f.runId,cancelled.id).state).toBe('cancelled');expect(state().ended_at).not.toBeNull();
  });
  it('R33: startup owner epoch unknown is retained, not reissued or released by a clock/UI',()=>{
    const f=admissionFixture(),w1=f.makeWork(),w2=f.makeWork('second-dir'),a=f.pending(w1,f.author),b=f.pending(w2,f.author);
    expect(f.claim(a).granted).toBe(true);
    const restart=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,f.budget,'new-host-epoch',f.resource,()=>timestamp);
    expect(restart.recoverPreviousOwners()).toBe(1);expect(restart.activeForMember(f.author.id)?.state).toBe('unknown');
    expect(restart.tryClaim(b.taskId,b.turnId).granted).toBe(false);expect(restart.tryClaim(a.taskId,a.turnId).granted).toBe(false);
  });
});

describe('DEV-04B actual Bot role sources and fail-closed host composition',()=>{
  it('uses the exact frozen member bytes with the common contract; no actual runtime evidence cannot start',async()=>{
    const f=admissionFixture(),{AgentRunService}=await import('../agent/agent-run-service'),{BotContextRuntime}=await import('./context-runtime');
    // A real SQLite fixture; no native process or actual model authorization.
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture-host',pid:process.pid,startedAt:null}});
    const host={store:f.store,runs,actors:f.actors,teams:f.teams,works:f.works,plans:f.plans,attempts:f.attempts,artifacts:f.repo,admissions:f.admissions};
    const runtime=new BotContextRuntime(host);
    expect(()=>runtime.contextForLaunch(f.actor.taskId,{path:'/fixture/native',version:'fixture'})).toThrow('尚未核证');
    const {BotHostTools,managedHostToolNames}=await import('./host-tools');expect(BotHostTools).toBeTypeOf('function'); // real tool schemas construct at import
    const {AGENT_HOST_OPERATIONS}=await import('../applications/agent-host-tools');
    expect(AGENT_HOST_OPERATIONS).toContain('wy_work_context');
    expect(AGENT_HOST_OPERATIONS).toContain('wy_work_submit_plan');
    expect(managedHostToolNames).toContain('wy_work_propose_handoff');
    expect(AGENT_HOST_OPERATIONS).toContain('wy_work_propose_handoff');
  });
  it('R32: exact current attempt offers the complete frozen selected official package by scoped host reference, not all configured methods or a native-loading claim',async()=>{
    const f=executionFixture({withReview:false,officialMethod:true}),attempt=f.reserve('one'),child=f.childFor(attempt.id,f.author),{BotContextRuntime}=await import('./context-runtime');
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture-host',pid:process.pid,startedAt:null}});
    const admissions=new BotAdmissionService(f.store,new DirectoryQueue(f.store),f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'fixture-host');
    const runtime=new BotContextRuntime({store:f.store,runs,actors:f.actors,teams:f.teams,works:f.works,plans:f.plans,attempts:f.attempts,artifacts:f.repo,admissions,officialMethods:f.methodStore});
    const identity=runtime.identity(f.source(child)),methods=f.methodStore!,id=methods.officialId('grilling'),status=methods.status(id)!,pkg=methods.read(id,status.packageDigest,false);
    const original=runtime.current(identity),prefix=`method:${id}:${pkg.packageDigest}:`,refs=original.inputs.filter(v=>v.ref.startsWith('method:'));
    expect(refs.map(v=>v.ref)).toEqual(pkg.files.map(v=>prefix+v.name));
    expect(JSON.parse(original.markdown.substring(original.markdown.indexOf('{'))).metadata.methods).toEqual([{id,key:pkg.key,version:pkg.version,packageDigest:pkg.packageDigest,reason:'Exact selected method',delivery:'scoped-host-input',files:pkg.files.map(file=>({path:file.name,ref:prefix+file.name,sha256:file.sha256,required:file.name==='SKILL.md'||file.name==='CHECKS.md'}))}]);
    for(const file of pkg.files){const ref=refs.find(v=>v.ref===prefix+file.name)!;expect(ref.digest).toBe(file.sha256);expect(ref.required===false).toBe(file.name!=='SKILL.md'&&file.name!=='CHECKS.md');expect(runtime.readInput(identity,ref.ref).bytes).toEqual(file.bytes);}
    const unusedId=methods.officialId('code-review'),unused=methods.read(unusedId,methods.status(unusedId)!.packageDigest,false);
    expect(()=>runtime.readInput(identity,`method:${unusedId}:${unused.packageDigest}:SKILL.md`)).toThrow('不存在');
    const lead=runtime.identity({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId});expect(runtime.current(lead).inputs.some(v=>v.ref.startsWith('method:'))).toBe(false);
    const unusedChecks=join(unused.root,'CHECKS.md');chmodSync(unusedChecks,0o600);writeFileSync(unusedChecks,'unselected changed');
    expect(runtime.current(identity)).toEqual(original);
    const license=join(pkg.root,'LICENSE');chmodSync(license,0o600);writeFileSync(license,'selected support changed');
    expect(()=>runtime.current(identity)).toThrow('完整包摘要');expect(()=>runtime.readInput(identity,prefix+'SKILL.md')).toThrow('完整包摘要');
    expect(()=>runtime.contextForLaunch(child.taskId,{path:'/fixture/native',version:'fixture'})).toThrow('尚未核证');
  });
});

describe('DEV10 real local original document, admission and authority boundaries',()=>{
  it('B033/B035 resolves the clicked stored Markdown to exact physical project/task roots, never another same-name file or fictitious browser owner',async()=>{
    const f=fixture({unconfirmed:true}), otherDir=join(f.root,'other-real-root');
    mkdirSync(join(f.dir,'docs'));mkdirSync(join(otherDir,'docs'),{recursive:true});
    writeFileSync(join(f.dir,'docs','spec.md'),'PROJECT-A');writeFileSync(join(otherDir,'docs','spec.md'),'PROJECT-B');
    symlinkSync(join(otherDir,'docs','spec.md'),join(f.dir,'docs','outside.md'));
    f.db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('other-dir','other',otherDir,1,2);
    const markdown='[普通项目资料](docs/spec.md)\n[原型](http://127.0.0.1:43210/fixture)\n[越界](docs/outside.md)\n[其他项目]('+join(otherDir,'docs','spec.md')+')';
    const draft=(projectId:string,team:typeof f.team,directoryId:string,origin:{kind:'task';taskId:string}|{kind:'group';groupId:string})=>f.works.createDraft({projectId,teamId:team.id,origin,directoryId,clientRequestId:randomUUID(),
      requirement:{title:'Exact fixture',markdown,workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'same original document'}],attachments:[]}});
    const a=draft('project',f.team,'dir',{kind:'group',groupId:f.team.groupId}),b=draft('other',f.other,'other-dir',{kind:'group',groupId:f.other.groupId});
    const sourceTask=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,title:'Original ordinary task',selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}}),c=draft('project',f.team,'dir',{kind:'task',taskId:sourceTask});
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'links-fixture',pid:process.pid,startedAt:null}});
    const tasks=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('No native provider in fixture');}});
    const groups=new BotGroupService(f.works,f.teams,f.store,new BotPreparationService({store:f.store,tasks,works:f.works,teams:f.teams,actors:f.actors}));
    const content=new BotContentStore(f.db,join(f.root,'work-content')),repo=new BotArtifactRepository(f.db,content,f.plans),
      attempts=new BotAttemptService(f.works,f.actors,f.plans,content,repo);
    const links=new BotDocumentLinks({works:f.works,groups,plans:f.plans,attempts,artifacts:repo,roots:new FileSourceResolver(drizzle(f.db,{schema:dbSchema}))});
    const file=(w:typeof a,href='docs/spec.md')=>links.resolve({document:{kind:'requirement',scope:{projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:w.origin,revisionId:w.requirement.id}},href});
    const first=await file(a),second=await file(b),third=await file(c);
    expect(first).toMatchObject({kind:'file',scope:{kind:'project',projectId:'project'},source:{kind:'project-directory',id:'dir',path:f.dir},relativePath:'docs/spec.md'});
    expect(second).toMatchObject({kind:'file',scope:{kind:'project',projectId:'other'},source:{id:'other-dir',path:otherDir},relativePath:'docs/spec.md'});
    expect(third).toMatchObject({kind:'file',scope:{kind:'task',taskId:sourceTask},source:{id:sourceTask,path:f.dir},relativePath:'docs/spec.md'});
    await expect(file(a,'docs/outside.md')).rejects.toThrow('越出');
    await expect(file(a,join(otherDir,'docs','spec.md'))).rejects.toThrow('越出');
    await expect(file(a,'docs/forged.md')).rejects.toThrow('原件');
    const url='http://127.0.0.1:43210/fixture';await expect(file(a,url)).rejects.toThrow('浏览器 owner');
    expect(await file(c,url)).toMatchObject({kind:'web',taskId:sourceTask,url});
    const message=await groups.send({projectId:'project',teamId:f.team.id,groupId:f.team.groupId,requestId:randomUUID(),kind:'goal',
      text:'Independent group goal\n[普通资料](docs/spec.md)',directoryId:'dir',attachments:[]});
    expect(await links.resolve({document:{kind:'group',scope:{projectId:'project',teamId:f.team.id,groupId:f.team.groupId,requestId:message.requestId},role:'user'},href:'docs/spec.md'}))
      .toMatchObject({kind:'file',source:{id:'dir'}});
    const revise=f.works.reviseRequirement({projectId:a.projectId,teamId:a.teamId,workId:a.id,origin:a.origin,expectedRevisionId:a.requirement.id,
      requirement:{title:'new exact',markdown:'[Current](docs/spec.md)',workTypeId:null,acceptanceCriteria:a.requirement.acceptanceCriteria,attachments:[]}});
    await expect(file(a)).rejects.toThrow('历史原件');expect(await file(revise)).toMatchObject({kind:'file'});
    expect(botDocumentLinks(markdown).has(url)).toBe(true);
    expect(botDocumentLinks('普通说明 [已确认项] 尚待核验。\n[同名](docs/spec.md)')).toEqual(new Set(['docs/spec.md']));
    expect(renderBotDocument('普通说明 [已确认项] 尚待核验。')).toContain('[已确认项]');
    const html=renderBotDocument('<img src=x onerror=evil>\n![no fetch](https://example.invalid/a.png)\n[unsafe](javascript:bad())\n[合法](docs/spec.md)');
    expect(html).not.toContain('<img');expect(html).not.toContain('href="javascript:');expect(html).toContain('data-bot-link="docs%2Fspec.md"');
    expect(f.db.prepare('SELECT count(*) FROM bot_work_runs').pluck().get()).toBe(0);
    await runs.closeAll();
  });
  it('A065 exact actual M14 terminal count does not invent provider cost, divergent same receipt is durable unknown',()=>{
    const f=admissionFixture(),w=f.makeWork(),p=f.pending(w,f.author),grant=f.claim(p);expect(grant.granted).toBe(true);
    const run=f.issue(p);f.store.endTurn(p.turnId,'completed');f.store.finishRun(run,p.taskId,'stopped',null);
    const receipt=originalM14TurnTerminal(f.store,p.taskId,p.turnId)!;expect(receipt.turn.run_id).toBe(run);
    const actual=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store)),id=grant.admission!.budgetOperationId!;
    const settled=actual.settle(id,receipt.receiptId);expect(settled.usage).toMatchObject({outcome:'issued-terminal',tokens:null,chargedMicros:null});
    expect(actual.settle(id,receipt.receiptId)).toEqual(settled);expect(actual.summary(w.id).usedManagedTurns).toBe(1);
    f.usage(receipt.receiptId,'issued-terminal',999);
    expect(()=>f.budget.settle(id,receipt.receiptId)).toThrow('异值冲突');
    expect(()=>f.budget.settle(id,receipt.receiptId)).toThrow('异值冲突');
    expect(actual.summary(w.id)).toMatchObject({usedManagedTurns:1,unknownOperations:1,conflictingOperations:[id]});
    expect(actual.summary(w.id).operations[0].usage).toEqual(settled.usage);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='budget-receipt-conflict' AND causation_id=?").pluck().get(id)).toBe(1);
  });
  it('A065/A066: original issued Claude cumulative results settle once, keep reported tokens/estimate and unknown charges separate, and do not authorize money limits',()=>{
    // Fully local real service/SQLite with a controlled numeric SDK result
    // fixture. No vendor, physical native process or actual qualification.
    const f=admissionFixture(),w=f.makeWork(),scope=f.scope(w),p=f.pending(w,f.author,'private-documents','claude-sdk');
    const budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store),()=>timestamp);
    const admissions=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,budget,f.owner,f.resource,()=>timestamp);
    const policy={maxManagedTurns:3,estimateLimit:null,hardMoneyLimit:null};
    budget.savePolicy({...scope,expectedRevisionId:null,policy,reason:'Confirmed local managed turns'});
    const session=randomUUID(),binding=f.store.createBinding({task_id:p.taskId,driver_id:'claude-sdk',profile_id:'profile',
      continuation_hash:botCanonicalDigest(p.taskId),state_root:join(f.root,'controlled-estimate-state'),cwd_identity:p.cwd});
    f.store.confirmNative(binding,session);
    const runId=randomUUID();f.store.insertRun({runId,taskId:p.taskId,projectId:'project',driverId:'claude-sdk',bindingId:binding,generation:1,
      owner:{instanceId:f.owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(p.taskId)});
    f.store.attachRunProcess(runId,p.taskId,2345,null); // controlled fixture identity only
    const observer=new ClaudeClientEstimateObserver(true);
    const settle=(index:number,turnId:string,input:number,output:number,cost:number,costBasis:string)=>{
      const grant=admissions.tryClaim(p.taskId,turnId);expect(grant.granted).toBe(true);
      const opId=grant.admission!.budgetOperationId!;
      admissions.beforeNativeIssue(p.taskId,turnId,runId,{model:'sample',effort:'high',tier:'ask'});
      const prompt=randomUUID(),nativeTurnId=session+':'+(index+1);
      f.store.dispatchTurn(turnId,runId,prompt);f.store.startTurn(turnId,nativeTurnId);
      const frame={type:'result',subtype:'success',is_error:false,session_id:session,uuid:randomUUID(),user_message_uuid:prompt,
        user_message_uuids:[prompt],result_index:index,queued_turn_count:0,num_turns:1,total_cost_usd:cost,
        modelUsage:{'real-reported-fixture-model':{inputTokens:input,outputTokens:output,cacheReadInputTokens:0,cacheCreationInputTokens:0,
          costUSD:cost,costBasis,provider:'controlled-reported-provider'}}};
      const raw=observer.observe(frame,session,prompt);if(raw.kind!=='observed')throw Error('missing original receipt');
      f.store.endTurn(turnId,'completed',null,raw.receipt);
      const terminal=originalM14TurnTerminal(f.store,p.taskId,turnId)!;
      const booked=budget.settle(opId,terminal.receiptId);
      expect(budget.settle(opId,terminal.receiptId)).toEqual(booked);
      expect(admissions.release(p.taskId,turnId,'controlled-complete-drain-'+index).state).toBe('released');
      return {opId,terminal,booked,frame,raw:raw.receipt};
    };
    const next=()=>f.store.acceptTurn({taskId:p.taskId,clientInputId:randomUUID(),text:'Next independent original controlled input',sourceKind:'system'}).turn.turn_id;
    const a=settle(0,p.turnId,100,20,0.001,'managed');
    const b=settle(1,next(),150,45,0.0016,'managed');
    const c=settle(2,next(),200,60,0.002,'unknown');
    expect(a.booked.usage).toMatchObject({tokens:120,estimateMicros:1000,chargedMicros:null,currency:'USD',clientEstimate:{
      status:'known',nativeResultUuid:a.raw.nativeResultUuid,previousDigest:null,reportedModels:[{model:'real-reported-fixture-model',provider:'controlled-reported-provider',costBasis:'managed'}]}});
    expect(b.booked.usage).toMatchObject({tokens:75,estimateMicros:600,chargedMicros:null,currency:'USD',clientEstimate:{status:'known',previousDigest:a.raw.digest}});
    expect(c.booked.usage).toMatchObject({tokens:65,estimateMicros:null,chargedMicros:null,currency:null,clientEstimate:{status:'partial',previousDigest:b.raw.digest}});
    expect(budget.getForUser(scope)).toMatchObject({usedManagedTurns:3,reservedManagedTurns:0,observedUsage:{trackedOperations:3,
      clientEstimates:{totals:[{currency:'USD',knownMicros:1600,knownOperations:2}],unknownOperations:1},
      actualCharges:{totals:[],unknownOperations:3},tokens:{knownTokens:260,knownOperations:3,unknownOperations:0}}});
    const fourth=next();expect(admissions.tryClaim(p.taskId,fourth).granted).toBe(false);
    expect(budget.summary(w.id).operations).toHaveLength(3);
    const hard=budget.savePolicy({...scope,expectedRevisionId:budget.current(w.id).id,
      policy:{...policy,maxManagedTurns:null,hardMoneyLimit:{currency:'USD',maxMicros:1000000}},reason:'Require actual hard enforcement'});
    expect(admissions.tryClaim(p.taskId,fourth).admission?.reason).toContain('硬金额');
    budget.savePolicy({...scope,expectedRevisionId:hard.policy.id,policy:{...policy,maxManagedTurns:null,estimateLimit:{currency:'USD',maxMicros:1000000}},reason:'Only estimate, still needs pending quote'});
    expect(admissions.tryClaim(p.taskId,fourth).admission?.reason).toContain('客户端估算');
    expect(f.store.turn(fourth)?.status).toBe('accepted');
    expect(budget.summary(w.id).operations).toHaveLength(3);
    const rawConflict=observer.observe({...a.frame,total_cost_usd:0.003,modelUsage:{
      'real-reported-fixture-model':{...a.frame.modelUsage['real-reported-fixture-model'],costUSD:0.003}}},session);
    if(rawConflict.kind!=='conflict')throw Error('missing competing original');
    expect(f.store.recordClaudeEstimateConflict(p.taskId,runId,rawConflict.original,rawConflict.candidateRawDigest)).toBe(true);
    expect(f.store.recordClaudeEstimateConflict(p.taskId,runId,rawConflict.original,rawConflict.candidateRawDigest)).toBe(false);
    f.store.finishRun(runId,p.taskId,'stopped',null);
    const restored=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store),()=>timestamp);
    expect(restored.summary(w.id)).toMatchObject({usedManagedTurns:3,unknownOperations:3,observedUsage:{trackedOperations:3,
      clientEstimates:{totals:[],unknownOperations:3},actualCharges:{totals:[],unknownOperations:3},tokens:{knownTokens:0,knownOperations:0,unknownOperations:3}}});
    expect(new Set(restored.summary(w.id).conflictingOperations)).toEqual(new Set([a.opId,b.opId,c.opId]));
    expect(restored.summary(w.id).operations.find(x=>x.id===a.opId)?.usage).toEqual(a.booked.usage);
    expect(()=>restored.settle(a.opId,a.terminal.receiptId)).toThrow('异值冲突');
    expect(()=>restored.settle(a.opId,a.terminal.receiptId)).toThrow('异值冲突');
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='budget-receipt-conflict' AND causation_id=?").pluck().get(a.opId)).toBe(1);
    expect(f.store.turn(fourth)?.run_id).toBeNull(); // no additional issuance
  });
  function originalPending(f:ReturnType<typeof admissionFixture>,ready:boolean){
    const stored=f.store.task(f.actor.taskId)!;expect(f.store.updateSelection(f.actor.taskId,{model:'sample',effort:'high'},stored.selection_revision).ok).toBe(true);
    const turn=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:randomUUID(),text:'Preserve the exact original accepted fixture input',sourceKind:'system'}).turn;
    f.policies.set(f.actor.taskId,{kind:'private-documents',ready});return f.store.inputForTurn(turn.turn_id)!;
  }
  it('A060 recover a positive original never-issued turn only after explicit continue, with stable ID and prior receipts retained',()=>{
    const f=admissionFixture(),turn=originalPending(f,true),grant=f.admissions.tryClaim(turn.task_id,turn.turn_id);expect(grant.granted).toBe(true);
    const budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store)),restored=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,budget,'actual-new-host',f.resource);
    const control=new BotWorkControl(f.works,f.plans,restored,f.quality,{canContinue:()=>({ready:true,proof:{receiptId:'controlled-continue',digest:'c'.repeat(64)}}),verifyCancellation:()=>null,verifyDelivery:()=>null});
    expect(control.recoverAtStartup()).toEqual({unknown:1,waiting:1});
    const proof=originalM14NeverIssued(f.store,turn.task_id,turn.turn_id)!;expect(proof.turn.input_ref).toBe(turn.input_ref);
    const op=grant.admission!.budgetOperationId!;expect(budget.settle(op,proof.receiptId).state).toBe('cancelled');
    expect(restored.release(turn.task_id,turn.turn_id,proof.receiptId).state).toBe('released');
    expect(restored.tryClaim(turn.task_id,turn.turn_id).granted).toBe(false);
    const current=f.plans.hostRun(f.runId).run;
    control.decide({projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId,clientRequestId:'exact-user-continue',
      expectedVersion:current.version,action:'continue',reason:'Explicitly resume the proven unsent original'});
    const next=restored.tryClaim(turn.task_id,turn.turn_id);
    expect(next).toMatchObject({granted:true,admission:{id:grant.admission!.id,sequence:grant.admission!.sequence,budgetOperationId:op,state:'claimed'}});
    expect(budget.summary(f.work.id).operations).toHaveLength(1);expect(budget.summary(f.work.id).reservedManagedTurns).toBe(1);
    expect(()=>budget.settle(op,proof.receiptId)).toThrow();expect(budget.summary(f.work.id).reservedManagedTurns).toBe(1);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='budget-rearmed-after-not-issued' AND causation_id=?").pluck().get(op)).toBe(1);
    expect(f.store.turn(turn.turn_id)).toMatchObject({status:'accepted',input_ref:turn.input_ref});
  });
  it('A056 finalizes actual original queued cancellation with durable M14 terminal, not an unrelated ordinary input',()=>{
    const f=admissionFixture(),turn=originalPending(f,false),grant=f.admissions.tryClaim(turn.task_id,turn.turn_id);expect(grant.admission?.state).toBe('queued');
    const unrelated=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,title:'ordinary unrelated',selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}});
    const ordinary=f.store.acceptTurn({taskId:unrelated,clientInputId:'ordinary-original',text:'leave this intact',sourceKind:'user'}).turn;
    const current=f.plans.hostRun(f.runId).run,receipt=f.control.decide({projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId,
      clientRequestId:'exact-cancel',expectedVersion:current.version,action:'cancel',reason:'Only this Work'});
    let observed:string[]=[];const off=f.store.subscribe(e=>{if(e.type==='turn.ended'&&e.taskId===turn.task_id)observed.push(f.plans.hostRun(f.runId).run.state);});
    expect(f.control.finalizeCancellation(f.runId,receipt.id).state).toBe('cancelled');off();
    expect(f.store.turn(turn.turn_id)?.status).toBe('canceled');expect(f.store.queuedTurns(turn.task_id)).toHaveLength(0);
    expect(f.store.turn(ordinary.turn_id)?.status).toBe('accepted');expect(observed).toEqual(['cancelled']);
  });
  it('exact M14 result notification and original complete assistant items are independent of business consumption',()=>{
    const f=executionFixture({withReview:false}),workAttempt=f.reserve('one'),child=f.childFor(workAttempt.id,f.author);
    const early=f.store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:'first',type:'assistant_message',payload:{text:'first retained exact body'},terminalState:'completed'});
    const last=f.store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:'last',type:'assistant_message',payload:{text:'last retained exact body'},terminalState:'completed'});
    f.store.endTurn(child.turnId,'completed');
    f.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(child.delegationId);
    f.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07T05:12:00.000Z',child.agentAttemptId);
    const authority=new M14ResultAuthority(f.store),key={taskId:child.taskId,attemptId:child.agentAttemptId,resultRevision:1},row=f.attempts.row(workAttempt.id);
    const original=authority.resolve(row,key);expect(original.status).toBe('unknown');
    const card=f.store.addHostItem(f.actor.taskId,null,'notification',{sourceKind:'child_result',delegationId:child.delegationId,childTaskId:child.taskId,attemptId:child.agentAttemptId,
      status:'completed',sourceItemIds:[last],summary:'bounded preview'});
    const exact=authority.resolve(row,key);expect(exact).toMatchObject({status:'received',receiptRef:card,fullOutput:{complete:true}});expect(exact.originalDigest).toBe(original.originalDigest);
    expect(authority.verifyRetained(row,exact)).toBe(true);
    expect(authority.verifyConsumer(row,exact,{key:'not-proof',kind:'artifact',targetId:'unverified',inputDigest:'a'.repeat(64)})).toBe(false);
    expect(f.store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:'first',type:'assistant_message',payload:{text:'changed retained fixture body'},terminalState:'completed'})).toBe(early);
    expect(authority.verifyRetained(row,exact)).toBe(false);
  });
  it('M14 Git proof checks the actual registered clean candidate worktree and exact commit, without changing either branch',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author),tree=join(f.root,'candidate-tree');
    const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Synthetic Dev Test');git(f.dir,'config','user.email','local-fixture@example.invalid');
    writeFileSync(join(f.dir,'local.txt'),'base fixture');git(f.dir,'add','local.txt');git(f.dir,'commit','-m','fixture base');
    const base=git(f.dir,'rev-parse','HEAD');git(f.dir,'worktree','add','-b','bot-candidate',tree);
    writeFileSync(join(tree,'local.txt'),'candidate fixture');git(tree,'add','local.txt');git(tree,'commit','-m','fixture candidate');
    const candidate=git(tree,'rev-parse','HEAD'),workspace=randomUUID();
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
      .run(workspace,f.actor.taskId,child.taskId,f.dir,tree,'bot-candidate',base,'2026-12-07','2026-12-07');
    const actor=f.actors.resolve(f.source(child)),row=f.attempts.row(a.id),authority=new M14GitArtifactAuthority(f.store);
    expect(authority.verifyGit(actor,row,{workspaceId:workspace,commitSha:candidate})).toMatchObject({workspaceId:workspace,commitSha:candidate,baseCommit:base});
    expect(()=>authority.verifyGit(actor,row,{workspaceId:workspace,commitSha:base})).toThrow();
    writeFileSync(join(tree,'dirty.txt'),'uncommitted fixture');expect(()=>authority.verifyGit(actor,row,{workspaceId:workspace,commitSha:candidate})).toThrow('干净状态');
    expect(git(f.dir,'rev-parse','HEAD')).toBe(base);expect(git(tree,'rev-parse','HEAD')).toBe(candidate);
  });
  it('A027: an initial implementation candidate must change an approved tree entry relative to the registered base',()=>{
    const f=executionFixture({withReview:false,gitFlow:true,gitPaths:['note.md']}),attempt=f.reserve('one'),child=f.childFor(attempt.id,f.author);
    const tree=join(f.root,'initial-implementation'),git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',
      env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Fixture');git(f.dir,'config','user.email','local-fixture@example.invalid');
    writeFileSync(join(f.dir,'note.md'),'original fixture content\n');git(f.dir,'add','note.md');git(f.dir,'commit','-m','original base');
    const base=git(f.dir,'rev-parse','HEAD'),branch='initial-implementation',workspaceId=randomUUID();
    git(f.dir,'worktree','add','-b',branch,tree);
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
      .run(workspaceId,f.actor.taskId,child.taskId,f.dir,tree,branch,base,'2026-12-07','2026-12-07');
    const authority=new M14GitArtifactAuthority(f.store),inputs=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
    const actor=f.actors.resolve(f.source(child)),row=f.attempts.row(attempt.id);
    const candidate=()=>({workspaceId,commitSha:git(tree,'rev-parse','HEAD')});
    const check=()=>inputs.verifyCandidate(row,authority.verifyGit(actor,row,candidate()));
    expect.soft(check).toThrow('原基线没有实际变更');
    git(tree,'commit','--allow-empty','-m','start of fixture implementation');
    expect(candidate().commitSha).not.toBe(base);
    expect.soft(check).toThrow('原基线没有实际变更');
    expect(f.repo.current(f.runId,{node:{itemId:'one'},outputKey:'out'})).toBeNull();

    writeFileSync(join(tree,'note.md'),'actual authorized fixture change\n');
    git(tree,'add','note.md');git(tree,'commit','-m','authorized fixture implementation');
    const service=new BotArtifactService(f.attempts,f.repo,authority);service.attachGitInputs((r,p)=>inputs.verifyCandidate(r,p));
    const request={attemptId:attempt.id,clientRequestId:'initial-implementation-candidate',outputKey:'out',sections:f.sections('implementation'),gitCandidate:candidate()};
    const published=service.submit(f.source(child),request);
    expect(published.gitProof).toMatchObject({workspaceId,baseCommit:base,commitSha:request.gitCandidate.commitSha});
    expect(service.submit(f.source(child),request).ref).toEqual(published.ref);
    expect(f.db.prepare('SELECT count(*) FROM bot_artifact_versions').pluck().get()).toBe(1);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(base);
    expect(git(tree,'status','--porcelain')).toBe('');
  },30000);
  it('A027/A041: stops publication and historical Git reads when a candidate repository uses alternate object storage',()=>{
    const f=executionFixture({withReview:false,gitFlow:true,gitPaths:['note.md']}),attempt=f.reserve('one'),child=f.childFor(attempt.id,f.author);
    const tree=join(f.root,'published-tree'),git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',
      env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Fixture');git(f.dir,'config','user.email','fixture@example.invalid');
    writeFileSync(join(f.dir,'note.md'),'base content\n');git(f.dir,'add','note.md');git(f.dir,'commit','-m','original base');
    const base=git(f.dir,'rev-parse','HEAD'),branch='author-draft';git(f.dir,'worktree','add','-b',branch,tree);
    writeFileSync(join(tree,'note.md'),'approved candidate content\n');git(tree,'add','note.md');git(tree,'commit','-m','original candidate');
    const head=git(tree,'rev-parse','HEAD'),workspaceId=randomUUID();
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
      .run(workspaceId,f.actor.taskId,child.taskId,f.dir,tree,branch,base,'2026-12-07','2026-12-07');
    const hashes=new M14GitArtifactAuthority(f.store),scope=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
    const service=new BotArtifactService(f.attempts,f.repo,hashes);service.attachGitInputs((row,proof)=>scope.verifyCandidate(row,proof));
    const input={attemptId:attempt.id,clientRequestId:'original-candidate',outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId,commitSha:head}};
    const submit=()=>service.submit(f.source(child),input);
    const alternate=join(f.root,'other-objects'),fixturePointer=join(f.dir,'.git','objects','info','alternates');
    mkdirSync(alternate);writeFileSync(fixturePointer,alternate+'\n');
    try {
      expect(git(tree,'status','--porcelain=v1','--untracked-files=all')).toBe('');
      expect(git(tree,'rev-parse','HEAD')).toBe(head);
      expect(submit).toThrow('需要同一已核本地 Git 对象库');
      expect(f.db.prepare('SELECT count(*) FROM bot_artifact_versions').pluck().get()).toBe(0);
    } finally {rmSync(fixturePointer);}
    const artifact=submit();
    expect(artifact.gitProof?.commitSha).toBe(head);
    const historical=()=>hashes.historicalSource(artifact,f.scope.projectId,f.scope.teamId);
    expect(historical().after.commit).toBe(head);
    writeFileSync(fixturePointer,alternate+'\n');
    try {expect(historical).toThrow('需要同一已核本地 Git 对象库');}
    finally {rmSync(fixturePointer);}
    expect(submit().ref).toEqual(artifact.ref);
    expect(historical().after.commit).toBe(head);
  });
  it('A027 seals original native command evidence with the current worktree candidate',()=>{
    const f=executionFixture({withReview:false,gitFlow:true,gitPaths:['note.md']}),attempt=f.reserve('one'),child=f.childFor(attempt.id,f.author);
    const tree=join(f.root,'candidate-evidence'),git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',
      env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Local fixture');git(f.dir,'config','user.email','fixture@example.invalid');
    writeFileSync(join(f.dir,'note.md'),'base content\n');git(f.dir,'add','note.md');git(f.dir,'commit','-m','original base');
    const base=git(f.dir,'rev-parse','HEAD'),branch='candidate-evidence',workspaceId=randomUUID();
    git(f.dir,'worktree','add','-b',branch,tree);
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
      .run(workspaceId,f.actor.taskId,child.taskId,f.dir,tree,branch,base,'2026-12-07','2026-12-07');
    writeFileSync(join(tree,'note.md'),'approved change\n');git(tree,'add','note.md');git(tree,'commit','-m','candidate');
    const head=git(tree,'rev-parse','HEAD'),source=f.source(child),actor=f.actors.resolve(source),row=f.attempts.row(attempt.id);
    const timeline=new TimelineProjector('codex-app-server',Date.now,true,true);
    const operation=(key:string,cwd:string,exitCode:number,truncated=false,turnId=child.turnId)=>{
      const [item]=timeline.project({type:'item.completed',itemType:'commandExecution',nativeItemId:key,
        payload:{id:key,type:'commandExecution',cwd,command:'fixture command',status:'completed',exitCode,aggregatedOutput:'fixture output',outputTruncated:truncated}});
      return 'm14-item:'+f.store.upsertItem({taskId:child.taskId,runId:child.runId,turnId,nativeKey:child.bindingId+':1:'+item.key,
        type:item.type,payload:item.payload,terminalState:item.terminal});
    };
    const historical=f.store.acceptTurn({taskId:child.taskId,clientInputId:'other-fixture-round',text:'Earlier fixture observation',sourceKind:'delegation'}).turn.turn_id;
    f.store.dispatchTurn(historical,child.runId);f.store.startTurn(historical,'prior-native-fixture-turn');
    const otherTurn=operation('prior-success',tree,0,false,historical);
    f.store.endTurn(historical,'completed');
    const native=new M14EvidenceAuthority(f.store),good=operation('original-success',tree,0);
    const authority=new M14GitArtifactAuthority(f.store),scope=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
    const service=new BotArtifactService(f.attempts,f.repo,authority);
    service.attachGitInputs((r,p)=>scope.verifyCandidate(r,p));
    const request=(operationRef:string)=>({attemptId:attempt.id,clientRequestId:'original-native-candidate',outputKey:'out',sections:f.sections('implementation'),
      gitCandidate:{workspaceId,commitSha:head,operationRef}});
    for(const ref of [otherTurn,operation('project-not-checkout',f.dir,0),operation('nonzero',tree,5),operation('incomplete',tree,0,true),'m14-item:'+randomUUID()])
      expect(()=>service.submit(source,request(ref))).toThrow('原生');
    expect(f.db.prepare('SELECT count(*) FROM bot_artifact_versions').pluck().get()).toBe(0);
    const witness=native.commandObservation(actor,row,good),artifact=service.submit(source,request(good));
    expect(artifact.gitProof).toMatchObject({workspaceId,commitSha:head,baseCommit:base,nativeCommand:witness});
    expect(service.submit(source,request(good)).ref).toEqual(artifact.ref);
    expect(()=>service.submit(source,request(operation('distinct-success',tree,0)))).toThrow('异意图');
    expect(authority.historicalSource(artifact,f.scope.projectId,f.scope.teamId).after.commit).toBe(head);
    expect(()=>authority.historicalSource({...artifact,gitProof:{...artifact.gitProof!,nativeCommand:{...witness,bodyDigest:'f'.repeat(64)}}},f.scope.projectId,f.scope.teamId)).toThrow('收据摘要不符');
    expect(f.db.prepare('SELECT count(*) FROM bot_artifact_versions').pluck().get()).toBe(1);
  });
  it('A027/A038 prepares only the admitted Git baseline and signs once with the original native issue',async()=>{
    const f=executionFixture({withReview:false,gitFlow:true,gitPaths:['note.md']}),attempt=f.reserve('one');
    const child=f.childFor(attempt.id,f.author,undefined,true),root=join(f.root,'native-author-fixture'),queue=new DirectoryQueue(f.store);
    const env={...Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('GIT_'))),
      GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',
      GIT_AUTHOR_NAME:'Local author fixture',GIT_AUTHOR_EMAIL:'fixture@example.invalid',
      GIT_COMMITTER_NAME:'Local author fixture',GIT_COMMITTER_EMAIL:'fixture@example.invalid'};
    const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
    git(f.dir,'init','--initial-branch=main');
    writeFileSync(join(f.dir,'note.md'),'previous approved version\n');
    writeFileSync(join(f.dir,'restricted.md'),'fixture outside the grant\n');
    git(f.dir,'add','--','note.md','restricted.md');git(f.dir,'commit','-m','previous fixture');
    const old=git(f.dir,'rev-parse','HEAD');
    writeFileSync(join(f.dir,'note.md'),'current approved version\n');
    git(f.dir,'add','--','note.md');git(f.dir,'commit','-m','current fixture');
    const head=git(f.dir,'rev-parse','HEAD'),privateRef=join(root,attempt.id,'writer.git');
    const guard=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
    const resources=new M14BotResourceAuthority(f.store,queue,{
      inspect:(_input,observed)=>({ready:true,proof:{kind:'isolated-worktree',id:'fixture-approved-author-git',
        digest:botCanonicalDigest('controlled native permission'),allowedIdentity:directoryIdentity(observed.cwd,[observed.cwd]).identity,immutableInputs:false}}),
      drain:()=>{throw Error('this fixture does not drain');},
    },()=>[],input=>guard.admission(input));
    const registration=new BotNativeGitRegistration(f.store,root,f.attempts);
    const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'fixture-only',resources);
    let receiptDigest='',issuedDigest='';
    const choice={model:'sample',effort:'high',tier:'ask'};
    admissions.attachNativeGit({
      prepare:input=>registration.prepare(input),
      issue:(input,run)=>registration.issue(input,{receiptDigest:issuedDigest,commandDigest:'c'.repeat(64)},
        {...run,turnId:input.turnId,effectiveDigest:'d'.repeat(64)}),
    });
    const count=(kind:string)=>f.db.prepare('SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind=?').pluck().get(f.runId,kind);
    const scopes=()=>count('native-git-registration-scope'),issues=()=>count('native-turn-issue-authorized');
    expect(admissions.tryClaim(child.taskId,child.turnId).granted).toBe(false);
    expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toBeUndefined();expect(existsSync(root)).toBe(false);
    const worktree=await new GitWorkspaces({store:f.store,home:f.root}).create({
      parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:'project',projectName:'Native author fixture',title:'Scoped writer',cwd:f.dir,
    });
    if(!worktree)throw Error('fixture worktree missing');
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(worktree.cwd,child.taskId);
    const claim=admissions.tryClaim(child.taskId,child.turnId);
    expect(claim.granted,JSON.stringify(claim.admission)).toBe(true);
    const prep=admissions.prepareNativeGit(child.taskId,child.turnId);
    if(!prep)throw Error('prepared receipt absent');
    receiptDigest=prep.receiptDigest;
    expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toEqual(prep);
    expect(count('native-git-registration-prepared')).toBe(1);expect([scopes(),issues()]).toEqual([0,0]);
    expect(git(privateRef,'rev-parse','HEAD')).toBe(head);
    expect(git(privateRef,'show','HEAD:note.md')).toBe('current approved version');
    expect(()=>git(privateRef,'cat-file','-e',git(f.dir,'rev-parse','HEAD:restricted.md'))).toThrow();
    expect(()=>git(privateRef,'cat-file','-e',old+'^{commit}')).toThrow();
    expect(existsSync(join(privateRef,'objects','info','alternates'))).toBe(false);
    const persisted=()=>f.db.prepare('SELECT a.run_id AS runId,b.state AS budget FROM bot_admissions a JOIN bot_budget_operations b ON b.id=a.budget_operation_id WHERE a.turn_id=?').get(child.turnId);
    const issue=()=>admissions.beforeNativeIssue(child.taskId,child.turnId,child.runId,choice);
    issuedDigest='a'.repeat(64);expect(issue).toThrow('作用域与原运行');
    issuedDigest=receiptDigest;renameSync(privateRef,privateRef+'.original');cpSync(privateRef+'.original',privateRef,{recursive:true});
    expect(issue).toThrow('对象库身份');rmSync(privateRef,{recursive:true});renameSync(privateRef+'.original',privateRef);
    git(worktree.cwd,'update-ref','HEAD',old,head);
    expect(issue).toThrow('签发前已变化');git(worktree.cwd,'update-ref','HEAD',head,old);
    expect([persisted(),scopes(),issues()]).toEqual([{runId:null,budget:'reserved'},0,0]);
    expect(issue()).toBe(true);
    expect([persisted(),scopes(),issues()]).toEqual([{runId:child.runId,budget:'issued'},1,1]);
    const signed=JSON.parse(String(f.db.prepare("SELECT payload_json FROM bot_work_events WHERE kind='native-git-registration-scope' AND causation_id=?").pluck().get(attempt.id)));
    expect(signed).toMatchObject({workspaceId:worktree.workspace.workspace_id,sourceHead:head,writeRoots:['note.md'],
      issued:{runId:child.runId,turnId:child.turnId,bindingId:child.bindingId,generation:1,effectiveDigest:'d'.repeat(64)}});
    expect(issue).toThrow('已有发行意图');
    admissions.markUnknown(child.taskId,child.turnId,'lost-original');
    expect(admissions.tryClaim(child.taskId,child.turnId).granted).toBe(false);
    expect([scopes(),issues()]).toEqual([1,1]);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(head);expect(git(worktree.cwd,'rev-parse','HEAD')).toBe(head);
  },30000);
  it.each(['normal','before-ref','after-ref','stale-index','replacement-checkout'] as const)('A027/A061 registers the same native Git candidate across %s',async(cut)=>{
    const f=executionFixture({withReview:false,gitFlow:true,gitPaths:['note.md']}),attempt=f.reserve('one'),child=f.childFor(attempt.id,f.author);
    const env={...Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('GIT_'))),
      GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',
      GIT_AUTHOR_NAME:'Local candidate fixture',GIT_AUTHOR_EMAIL:'fixture@example.invalid',
      GIT_COMMITTER_NAME:'Local candidate fixture',GIT_COMMITTER_EMAIL:'fixture@example.invalid'};
    const raw=(cwd:string,args:string[],input?:Buffer)=>execFileSync('git',['-C',cwd,...args],{env,input,stdio:[input?'pipe':'ignore','pipe','pipe']});
    const git=(cwd:string,...args:string[])=>raw(cwd,args).toString('utf8').trim();
    git(f.dir,'init','--initial-branch=main');
    writeFileSync(join(f.dir,'note.md'),'original approved content\n');
    writeFileSync(join(f.dir,'restricted.md'),'fixture outside the grant\n');
    git(f.dir,'add','--','note.md','restricted.md');git(f.dir,'commit','-m','original base');
    const base=git(f.dir,'rev-parse','HEAD'),root=join(f.root,'private-git');
    const worktrees=new GitWorkspaces({store:f.store,home:f.root});
    const created=await worktrees.create({parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:'project',
      projectName:'Registration fixture',title:'Scoped native candidate',cwd:f.dir});
    if(!created)throw Error('registered Git checkout missing');
    const {workspace}=created,tree=created.cwd,writer=join(root,attempt.id,'writer.git');
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    mkdirSync(writer,{recursive:true,mode:0o700});git(writer,'init','--bare','--initial-branch=writer');
    for(const [type,id] of [['commit',base],['tree',git(f.dir,'rev-parse','HEAD^{tree}')],['blob',git(f.dir,'rev-parse','HEAD:note.md')]]){
      expect(raw(writer,['hash-object','-w','-t',type,'--stdin'],raw(f.dir,['cat-file',type,id])).toString('utf8').trim()).toBe(id);
    }
    const privateGit=['--git-dir='+writer,'--work-tree='+tree];
    git(tree,...privateGit,'read-tree',base);
    writeFileSync(join(tree,'note.md'),'actual candidate fixture content\n');
    git(tree,...privateGit,'add','--','note.md');
    const objectTree=git(tree,...privateGit,'write-tree','--missing-ok');
    const head=git(tree,...privateGit,'commit-tree',objectTree,'-p',base,'-m','candidate original fixture');
    const command='native candidate fixture shortcut';
    const timeline=new TimelineProjector('codex-app-server',Date.now,true,true);
    const operation=(name:string,output:string)=>{
      const [item]=timeline.project({type:'item.completed',itemType:'commandExecution',nativeItemId:name,
        payload:{id:name,type:'commandExecution',cwd:tree,command,status:'completed',exitCode:0,aggregatedOutput:output}});
      return 'm14-item:'+f.store.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:'+item.key,
        type:item.type,payload:item.payload,terminalState:item.terminal});
    };
    const operationRef=operation('actual-candidate',head+'\n'),eventRow=f.attempts.row(attempt.id),workspaceId=workspace.workspace_id;
    f.db.transaction(()=>workEvent(f.db,eventRow.work_id,eventRow.work_run_id,'native-git-registration-scope','host',eventRow.id,{
      workspaceId,taskId:child.taskId,contractDigest:eventRow.contract_digest,sourceHead:base,
      objects:exactLocalGitObjectStore(writer),commandDigest:createHash('sha256').update(command).digest('hex'),writeRoots:['note.md'],
      issued:{runId:child.runId,turnId:child.turnId,bindingId:child.bindingId,generation:1,effectiveDigest:'a'.repeat(64)},
    },Date.now())).immediate();
    const wrapper=join(f.root,'git-registration-cut');
    writeFileSync(wrapper,`#!/bin/sh
for argument in "$@"; do
  if [ "$argument" = update-ref ]; then
    ${cut==='before-ref'?'exit 42':'git "$@" || exit $?; exit 42'}
  fi
done
exec git "$@"
`,{mode:0o700});
    const registrar=new BotNativeGitRegistration(f.store,root,f.attempts,cut==='normal'?'git':wrapper);
    const authority=new M14GitArtifactAuthority(f.store,'git',undefined,registrar);
    const inputs=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
    const service=new BotArtifactService(f.attempts,f.repo,authority);service.attachGitInputs((r,p)=>inputs.verifyCandidate(r,p));
    const source=f.source(child),request={attemptId:attempt.id,clientRequestId:'original-registration',outputKey:'out',sections:f.sections('implementation'),
      gitCandidate:{workspaceId,commitSha:head,operationRef}};
    const events=(kind:string)=>f.db.prepare('SELECT count(*) FROM bot_work_events WHERE kind=? AND causation_id=?').pluck().get('native-git-registration-'+kind,attempt.id);
    const artifacts=()=>f.db.prepare('SELECT count(*) FROM bot_artifact_versions').pluck().get();
    expect(()=>service.submit(source,{...request,sections:{}})).toThrow('必要段落');
    expect(()=>service.submit(source,{...request,gitCandidate:{...request.gitCandidate,operationRef:operation('different-sha',base+'\n')}})).toThrow('准确 SHA');
    expect(events('intent')).toBe(0);expect(git(tree,'rev-parse','HEAD')).toBe(base);expect(artifacts()).toBe(0);
    if(cut==='normal'){
      const result=service.submit(source,request);
      expect(result.gitProof).toMatchObject({commitSha:head,baseCommit:base,workspaceId});
      expect(service.submit(source,request).ref).toEqual(result.ref);
      expect(artifacts()).toBe(1);
    }else{
      expect(()=>service.submit(source,request)).toThrow('update-ref');
      expect(events('done')).toBe(0);expect(artifacts()).toBe(0);
      const observedHead=cut==='before-ref'?base:head;
      expect(git(tree,'rev-parse','HEAD')).toBe(observedHead);
      expect(git(tree,'diff-index','--cached','--name-only',head,'--')).toBe('');
      if(cut==='stale-index'){
        git(tree,'read-tree',base);
        expect(git(tree,'diff-index','--cached','--name-only',head,'--')).toBe('note.md');
      }
      if(cut==='replacement-checkout'){
        renameSync(tree,tree+'.original');
        cpSync(tree+'.original',tree,{recursive:true});
        expect(git(tree,'rev-parse','HEAD')).toBe(head);
      }
      f.store.endTurn(child.turnId,'completed');f.store.finishRun(child.runId,child.taskId,'stopped',null);
      const restarted=new BotNativeGitRegistration(f.store,root,f.attempts,wrapper);
      restarted.recover();restarted.recover();
      expect(git(tree,'rev-parse','HEAD')).toBe(observedHead);expect(artifacts()).toBe(0);
    }
    expect(events('intent')).toBe(1);expect(events('done')).toBe(cut==='normal'||cut==='after-ref'?1:0);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(base);
    expect(readFileSync(join(f.dir,'restricted.md'),'utf8')).toBe('fixture outside the grant\n');
  },30000);
  it.each(['merge','cherry-pick'] as const)('A039/A061: actual clean-looking unfinished Git %s cannot seal a candidate',(operation)=>{
    const f=executionFixture({withReview:false,gitFlow:true}),a=f.reserve('one'),child=f.childFor(a.id,f.author),tree=join(f.root,'candidate-operation');
    const git=(cwd:string,...args:string[])=>execFileSync('git',['--no-optional-locks','-C',cwd,...args],{encoding:'utf8',
      env:{...Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_'))),GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0'},
      stdio:['ignore','pipe','pipe']}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Synthetic local author');git(f.dir,'config','user.email','local-fixture@example.invalid');
    writeFileSync(join(f.dir,'local.txt'),'base fixture\n');git(f.dir,'add','local.txt');git(f.dir,'commit','-m','base');
    const base=git(f.dir,'rev-parse','HEAD');git(f.dir,'worktree','add','-b','candidate-operation',tree);
    writeFileSync(join(tree,'local.txt'),'actual candidate fixture\n');git(tree,'add','local.txt');git(tree,'commit','-m','candidate');
    const candidate=git(tree,'rev-parse','HEAD'),workspace=randomUUID();
    // A real independent empty commit means an in-progress merge can have
    // no index/worktree changes; an ordinary empty cherry-pick also stops.
    git(f.dir,'commit','--allow-empty','-m','independent same-tree commit');const sourceHead=git(f.dir,'rev-parse','HEAD');
    writeFileSync(join(f.dir,'uncommitted-user.txt'),'private fixture original root stays untouched');
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
      .run(workspace,f.actor.taskId,child.taskId,f.dir,tree,'candidate-operation',base,'2026-12-07','2026-12-07');
    const authority=new M14GitArtifactAuthority(f.store),inputs=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
    const priorProof=authority.verifyGit(f.actors.resolve(f.source(child)),f.attempts.row(a.id),{workspaceId:workspace,commitSha:candidate});
    if(operation==='merge')git(tree,'merge','--no-ff','--no-commit',sourceHead);
    else expect(()=>git(tree,'cherry-pick',sourceHead)).toThrow();
    const marker=git(tree,'rev-parse','--path-format=absolute','--git-path',operation==='merge'?'MERGE_HEAD':'CHERRY_PICK_HEAD');
    expect(existsSync(marker)).toBe(true);
    expect(git(tree,'status','--porcelain=v1','--untracked-files=all')).toBe('');
    expect(git(tree,'rev-parse','HEAD')).toBe(candidate);
    const service=new BotArtifactService(f.attempts,f.repo,authority);service.attachGitInputs((row,proof)=>inputs.verifyCandidate(row,proof));
    const count=()=>Object.fromEntries(['bot_artifacts','bot_artifact_versions','bot_content_objects','bot_content_operations','bot_work_events'].map(t=>[t,f.db.prepare('SELECT count(*) FROM '+t).pluck().get()]));
    const before=count(),index=git(tree,'rev-parse','--path-format=absolute','--git-path','index'),indexBytes=readFileSync(index),markerBytes=readFileSync(marker);
    const submit=(sha:string,key:string)=>service.submit(f.source(child),{attemptId:a.id,clientRequestId:key,outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId:workspace,commitSha:sha}});
    expect(()=>submit(candidate,'original-unfinished-operation')).toThrow('未结束 Git 操作');
    // The final input/scope authority must not rely on a once-clean receipt
    // if the actual worktree enters an unfinished operation after observation.
    expect(()=>inputs.verifyCandidate(f.attempts.row(a.id),priorProof)).toThrow('未结束 Git 操作');
    expect(count()).toEqual(before);expect(f.repo.current(f.runId,{node:{itemId:'one'},outputKey:'out'})).toBeNull();
    expect(readFileSync(index)).toEqual(indexBytes);expect(readFileSync(marker)).toEqual(markerBytes);
    expect(git(tree,'rev-parse','HEAD')).toBe(candidate);expect(git(f.dir,'rev-parse','HEAD')).toBe(sourceHead);
    expect(readFileSync(join(f.dir,'uncommitted-user.txt'),'utf8')).toBe('private fixture original root stays untouched');
    // An explicit normal Git resolution in this isolated fixture—not the
    // host verifier—makes the actual candidate eligible for verification.
    if(operation==='merge')git(tree,'commit','-m','complete actual local merge');else git(tree,'cherry-pick','--skip');
    expect(existsSync(marker)).toBe(false);expect(git(tree,'status','--porcelain=v1','--untracked-files=all')).toBe('');
    const settled=git(tree,'rev-parse','HEAD'),published=submit(settled,'explicit-settled-candidate');
    expect(published.gitProof).toMatchObject({workspaceId:workspace,commitSha:settled,baseCommit:base});
    expect(count().bot_artifact_versions).toBe(Number(before.bot_artifact_versions)+1);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(sourceHead);
    expect(readFileSync(join(f.dir,'uncommitted-user.txt'),'utf8')).toBe('private fixture original root stays untouched');
  });
  it('R09/A061: a managed author must submit its own clean candidate; ordinary M14 automatic finalization cannot create a new managed Git effect',async()=>{
    const f=executionFixture({gitFlow:true}),r=f.reserve('one'),child=f.childFor(r.id,f.author),home=join(f.root,'host-home');mkdirSync(home);
    const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Local managed fixture');git(f.dir,'config','user.email','fixture@example.invalid');
    writeFileSync(join(f.dir,'local.txt'),'original base\n');git(f.dir,'add','local.txt');git(f.dir,'commit','-m','base');const base=git(f.dir,'rev-parse','HEAD');
    const service=new GitWorkspaces({store:f.store,home,recoverySafe:async()=>true});
    const created=await service.create({parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:f.scope.projectId,projectName:'Fixture',title:'managed-author',cwd:f.dir});
    expect(created).toBeTruthy();const tree=created!.cwd;f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    expect(f.actors.isManagedTask(child.taskId)).toBe(true);
    writeFileSync(join(tree,'local.txt'),'unsealed managed candidate\n');
    const outcome=await service.finalize(child.taskId,child.agentAttemptId,'managed author').then(range=>({allowed:true,range}),error=>({allowed:false,reason:String(error.message)}));
    const observed={outcome,head:git(tree,'rev-parse','HEAD'),status:git(tree,'status','--porcelain=v1'),intentCount:Number(f.db.prepare("SELECT COUNT(*) FROM agent_intents WHERE task_id=? AND action='child_result_commit'").pluck().get(child.taskId)),sourceHead:git(f.dir,'rev-parse','HEAD')};
    console.info('R09-managed-dirty-git-actual',JSON.stringify(observed));
    expect(outcome).toMatchObject({allowed:false,reason:expect.stringContaining('受管')});expect(observed).toMatchObject({head:base,status:expect.stringContaining('local.txt'),intentCount:0,sourceHead:base});
    expect(readFileSync(join(tree,'local.txt'),'utf8')).toBe('unsealed managed candidate\n');
    // The clean candidate may be independently committed by the authorized actor, then the host only records its exact actual range.
    git(tree,'add','local.txt');git(tree,'commit','-m','actual actor candidate');const candidate=git(tree,'rev-parse','HEAD');
    expect(await service.finalize(child.taskId,child.agentAttemptId,'managed author')).toMatchObject({head:candidate,base,commits:[candidate],files:['local.txt']});
    expect(git(tree,'rev-parse','HEAD')).toBe(candidate);expect(git(f.dir,'rev-parse','HEAD')).toBe(base);
    expect(f.db.prepare("SELECT COUNT(*) FROM agent_intents WHERE task_id=? AND action='child_result_commit'").pluck().get(child.taskId)).toBe(0);
    // Independent ordinary M14 is not silently moved onto the managed policy.
    const ordinaryParent=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,title:'Ordinary parent',selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}});
    const ordinary=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,title:'Ordinary task',parentTaskId:ordinaryParent,selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}});
    const ordinaryDelegation=randomUUID(),ordinaryAttempt=randomUUID();
    f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,'{\"strategy\":\"git\"}','write',?,'running','2026-12-07','2026-12-07')").run(ordinaryDelegation,ordinaryParent,ordinary,'ordinary-original');
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,created_at) VALUES(?,?,1,'initial','{}','2026-12-07')").run(ordinaryAttempt,ordinaryDelegation);
    const copy=await service.create({parentTaskId:ordinaryParent,childTaskId:ordinary,projectId:'project',projectName:'Fixture',title:'ordinary',cwd:f.dir});expect(copy).toBeTruthy();
    writeFileSync(join(copy!.cwd,'local.txt'),'ordinary automatic commit\n');
    const ordinaryRange=await service.finalize(ordinary,ordinaryAttempt,'ordinary child');expect(ordinaryRange?.head).not.toBe(base);
    expect(git(copy!.cwd,'status','--porcelain=v1')).toBe('');expect(git(f.dir,'rev-parse','HEAD')).toBe(base);
  },20000);
  it('B034: exact real Git V1/V2 artifacts use the original immutable diff, bounded body and live scope after worktree HEAD advances',async()=>{
    const f=executionFixture({gitFlow:true}),first=f.reserve('one'),child=f.childFor(first.id,f.author),tree=join(f.root,'historical-candidate');
    const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Local fixture');git(f.dir,'config','user.email','local-fixture@example.invalid');
    const filler=('原始不变上下文 '+ 'local context '.repeat(7)+'\n').repeat(1200),original='original base marker\n'+filler;
    writeFileSync(join(f.dir,'local.txt'),original);git(f.dir,'add','local.txt');git(f.dir,'commit','-m','original base');const base=git(f.dir,'rev-parse','HEAD');
    git(f.dir,'worktree','add','-b','historical-candidate',tree);const workspaceId=randomUUID();
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
      .run(workspaceId,f.actor.taskId,child.taskId,f.dir,tree,'historical-candidate',base,'2026-12-07','2026-12-07');
    const authority=new M14GitArtifactAuthority(f.store),submission=new BotArtifactService(f.attempts,f.repo,authority);
    const inputAuthority=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
    submission.attachGitInputs((row,proof)=>inputAuthority.verifyCandidate(row,proof));
    const version=(attemptId:string,author:typeof child,number:number)=>{
      const bytes='sealed V'+number+' exact marker\n'+filler;writeFileSync(join(tree,'local.txt'),bytes);
      git(tree,'add','local.txt');git(tree,'commit','-m','exact sealed V'+number);const sha=git(tree,'rev-parse','HEAD');
      const artifact=submission.submit(f.source(author),{attemptId,clientRequestId:'exact-version-'+number,outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId,commitSha:sha}});
      expect(artifact.ref.ordinal).toBe(number);expect(artifact.gitProof).toMatchObject({baseCommit:base,commitSha:sha});return {artifact,bytes,sha};
    };
    const v1=version(first.id,child,1);
    f.record(first.id,child,[{kind:'author-self-test',key:'check',target:v1.artifact.ref,status:'pass',changeFact:null,detail:'controlled author check'},{kind:'change-fact',key:'update',target:v1.artifact.ref,status:'pass',changeFact:'update',detail:'actual local fixture git commit'}]);
    f.finish(first.id,child);const review=f.reserve('review'),reviewer=f.childFor(review.id,f.reviewer),report=f.publish(review.id,reviewer,'report','review');
    f.validation(review.id,reviewer,report.ref);f.reviewOutcome(review.id,reviewer,v1.artifact.ref,report.ref,'FAIL');f.finish(review.id,reviewer);
    expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');
    const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    const second=f.attempts.reserveReattempt(lead,f.input('one','reviewed exact V2 fixture'),first.id,'business-rework'),again=f.childFor(second.id,f.author,child),v2=version(second.id,again,2);
    expect(v1.artifact.ref.artifactId).toBe(v2.artifact.ref.artifactId);
    expect(f.repo.exact(f.runId,v1.artifact.ref).current).toBe(false);
    writeFileSync(join(tree,'local.txt'),'unsealed current worktree data\n');writeFileSync(join(tree,'.gitattributes'),'local.txt binary\n');
    git(tree,'add','local.txt','.gitattributes');git(tree,'commit','-m','unsealed later commit and user attributes');const later=git(tree,'rev-parse','HEAD');
    writeFileSync(join(f.dir,'local.txt'),'same name in the project root, different bytes\n');
    writeFileSync(join(f.dir,'.git','info','attributes'),'local.txt binary\n');git(f.dir,'config','diff.context','20');
    git(tree,'replace',v1.sha,later);
    const source=authority.historicalSource(f.repo.exact(f.runId,v1.artifact.ref),'project',f.team.id);
    expect(source.before).toMatchObject({cwd:realpathSync(tree),ref:base,commit:base,private:false});expect(source.after).toMatchObject({ref:v1.sha,commit:v1.sha});
    const native=new TurnDiffs({store:f.store,storage:join(f.root,'unused-diff-storage'),changed:()=>{throw Error('Historical reads must not emit a new turn change');},execute:job=>runDiffJob(job)});
    const service=new BotArtifactDiffService(f.plans,f.repo,authority,native),scope={projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId};
    const input=(artifact:typeof v1.artifact)=>({scope,ref:artifact.ref});
    const count=()=>['agent_turn_changes','bot_work_events','agent_tasks','capability_runs','bot_execution_attempts'].map(name=>Number(f.db.prepare('SELECT count(*) FROM '+name).pluck().get()));
    const prior=count(),indexPath=git(tree,'rev-parse','--absolute-git-dir')+'/index',index=readFileSync(indexPath);
    try{
      await expect(service.files({...input(v1.artifact),offset:0})).resolves.toEqual({files:[{path:'local.txt',added:1,removed:1,binary:false}],total:1,next:1,hasMore:false});
      await expect(service.files({...input(v2.artifact),offset:1})).resolves.toEqual({files:[],total:1,next:1,hasMore:false});
      for(const v of [v1,v2]){
        const exact={...input(v.artifact),path:'local.txt'},preview=await service.patch(exact);
        expect(preview).toMatchObject({path:'local.txt',binary:false,patch:null,bodyHash:expect.stringMatching(/^[a-f0-9]{64}$/)});
        let offset=0,body='',count=0;
        for(;;){const page=await service.patchBody({...exact,hash:preview.bodyHash!,offset});body+=page.chunk;count++;
          if(page.done)break;expect(page.next).toBeGreaterThan(offset);offset=page.next;
        }
        expect(count).toBeGreaterThan(1);
        expect(JSON.parse(body)).toMatchObject({patch:expect.stringContaining('+sealed V'+v.artifact.ref.ordinal+' exact marker'),beforeText:original,afterText:v.bytes});
        expect(body).not.toContain('unsealed current worktree data');expect(body).not.toContain('same name in the project root');
      }
      await expect(service.patch({...input(v1.artifact),path:'../local.txt'})).rejects.toThrow('不在本轮差异');
      await expect(service.files({...input(v1.artifact),scope:{...scope,projectId:'other-project'},offset:0})).rejects.toThrow('不属于此 Work');
      await expect(service.files({...input(v1.artifact),ref:{...v1.artifact.ref,digest:'f'.repeat(64)},offset:0})).rejects.toThrow('准确当前版本');
      f.db.prepare('UPDATE bot_artifact_versions SET source_turn_id=? WHERE id=?').run(v2.artifact.source.turnId,v1.artifact.ref.versionId);
      await expect(service.files({...input(v1.artifact),offset:0})).rejects.toThrow('原版本头');
      f.db.prepare('UPDATE bot_artifact_versions SET source_turn_id=? WHERE id=?').run(v1.artifact.source.turnId,v1.artifact.ref.versionId);
      await expect(service.patchBody({...input(v2.artifact),path:'local.txt',hash:'f'.repeat(64),offset:0})).rejects.toThrow('正文摘要不符');
      f.db.prepare('UPDATE agent_workspaces SET base_commit=? WHERE workspace_id=?').run(v1.sha,workspaceId);
      await expect(service.files({...input(v1.artifact),offset:0})).rejects.toThrow('基准或授权已失效');
      f.db.prepare('UPDATE agent_workspaces SET base_commit=? WHERE workspace_id=?').run(base,workspaceId);
      expect(count()).toEqual(prior);expect(readFileSync(indexPath)).toEqual(index);
      expect(git(f.dir,'rev-parse','HEAD')).toBe(base);expect(git(tree,'rev-parse','HEAD')).toBe(later);
      const md1=f.repo.previewSource(input(v1.artifact)),md2=f.repo.previewSource(input(v2.artifact));
      expect(md1).toMatchObject({scope:{kind:'project',projectId:'project'},mimeType:'text/markdown',name:'v0001.md',hash:v1.artifact.ref.digest});
      expect(md2).toMatchObject({name:'v0002.md',hash:v2.artifact.ref.digest});
      const physical=join(md1.root,md1.relativePath),originalBytes=readFileSync(physical);
      expect(originalBytes.toString('utf8')).toBe(v1.artifact.markdown);expect(readFileSync(join(md2.root,md2.relativePath),'utf8')).toBe(v2.artifact.markdown);
      expect(()=>f.repo.previewSource({scope:{...scope,projectId:'other-project'},ref:v1.artifact.ref})).toThrow('不属于此 Work');
      md1.authorize();
      const moved=join(md1.root,'temporary-private-fixture');renameSync(physical,moved);
      expect(()=>md1.authorize()).toThrow();expect(()=>f.repo.previewSource(input(v1.artifact))).toThrow();
      renameSync(moved,physical);expect(()=>md1.authorize()).toThrow('已变化');
      const replacement=f.repo.previewSource(input(v1.artifact));replacement.authorize();
      writeFileSync(physical,Buffer.alloc(originalBytes.length,65));expect(()=>replacement.authorize()).toThrow('摘要不符');
      writeFileSync(physical,originalBytes);expect(()=>f.repo.previewSource(input(v1.artifact)).authorize()).not.toThrow();
      const revoking=new BotArtifactDiffService(f.plans,f.repo,authority,{historicalPatch:s=>native.historicalPatch(s,'local.txt'),
        historicalChanges:async s=>{const result=await native.historicalChanges(s);f.actors.revoke(child.taskId);return result;}});
      await expect(revoking.files({...input(v1.artifact),offset:0})).rejects.toThrow('授权已失效');
      await expect(service.files({...input(v2.artifact),offset:0})).rejects.toThrow('授权已失效');
      expect(()=>md2.authorize()).toThrow('授权已失效');expect(()=>f.repo.previewSource(input(v2.artifact))).toThrow('授权已失效');
    }finally{await native.close();}
  },60000);
  it.each([
    {scope:'local.txt',path:'local.txt',matches:true},
    {scope:'docs',path:'docs/项目记录 1.txt',matches:true},
    {scope:'local.txt',path:'notes.txt',matches:false},
  ])('A027: actual clean first candidate requires the current frozen write range even without Git inputs ($scope / $path)',({scope,path,matches})=>{
    const f=executionFixture({withReview:false,gitFlow:true,gitPaths:[scope]}),a=f.reserve('one'),child=f.childFor(a.id,f.author);
    const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Local candidate fixture');git(f.dir,'config','user.email','local-fixture@example.invalid');
    writeFileSync(join(f.dir,'base.txt'),'approved local fixture base\n');git(f.dir,'add','base.txt');git(f.dir,'commit','-m','fixture base');
    const base=git(f.dir,'rev-parse','HEAD'),tree=join(f.root,'scope-candidate'),workspaceId=randomUUID();
    git(f.dir,'worktree','add','-b','scope-candidate',tree);
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
      .run(workspaceId,f.actor.taskId,child.taskId,f.dir,tree,'scope-candidate',base,'2026-12-07','2026-12-07');
    mkdirSync(dirname(join(tree,path)),{recursive:true});writeFileSync(join(tree,path),'ordinary sealed local result\n');git(tree,'add','--',path);git(tree,'commit','-m','local candidate');
    const candidate=git(tree,'rev-parse','HEAD'),gitCandidate={workspaceId,commitSha:candidate};
    const authority=new M14GitArtifactAuthority(f.store),guard=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
    const actor=f.actors.resolve(f.source(child)),row=f.attempts.row(a.id),proof=authority.verifyGit(actor,row,gitCandidate);
    const actual={attemptId:a.id,clientRequestId:'scope-candidate',outputKey:'out',sections:f.sections('implementation'),gitCandidate};
    const submission=new BotArtifactService(f.attempts,f.repo,authority);
    expect(()=>submission.submit(f.source(child),actual)).toThrow('冻结范围核验器不可用');
    expect(f.repo.current(f.runId,{node:{itemId:'one'},outputKey:'out'})).toBeNull();
    submission.attachGitInputs((r,p)=>guard.verifyCandidate(r,p));
    if(matches){
      expect(()=>guard.verifyCandidate(row,proof)).not.toThrow();
      expect(submission.submit(f.source(child),actual).gitProof?.commitSha).toBe(candidate);
      expect(f.repo.current(f.runId,{node:{itemId:'one'},outputKey:'out'})?.gitProof?.commitSha).toBe(candidate);
    }else{
      // This is a normal draft which belongs to a different output
      // contract. Only ask the read-only verifier; do not publish it.
      expect(()=>guard.verifyCandidate(row,proof)).toThrow('当前冻结写入范围');
      expect(f.repo.current(f.runId,{node:{itemId:'one'},outputKey:'out'})).toBeNull();
    }
    expect(git(f.dir,'rev-parse','HEAD')).toBe(base);expect(git(tree,'rev-parse','HEAD')).toBe(candidate);
    expect(git(tree,'status','--porcelain')).toBe('');
  },30000);
  it.each(['interrupted','canceled'] as const)('A040: targeted rework requires fresh review and an eligible original turn (%s)',(terminalStatus)=>{
    const f=executionFixture({upstreamReworkFlow:true}),lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    const publish=(attempt:ReturnType<typeof f.reserve>,child:ReturnType<typeof f.childFor>)=>{
      const output=f.publish(attempt.id,child);
      f.validation(attempt.id,child,output.ref);f.finish(attempt.id,child);
      return output;
    };
    const approve=(attempt:ReturnType<typeof f.reserve>,child:ReturnType<typeof f.childFor>,target:BotArtifactRef)=>{
      const report=f.publish(attempt.id,child,'report','review');
      f.validation(attempt.id,child,report.ref);f.reviewOutcome(attempt.id,child,target,report.ref,'PASS');f.finish(attempt.id,child);
    };
    const x=f.reserve('one'),writer=f.childFor(x.id,f.author),v1=publish(x,writer);
    const review=f.reserve('review'),reviewer=f.childFor(review.id,f.reviewer);approve(review,reviewer,v1.ref);
    const y=f.reserve('after'),dependent=f.childFor(y.id,f.tester),originalY=publish(y,dependent);
    expect(f.quality.nodeGate(f.runId,'after').status).toBe('PASS');
    const late=f.reserve('late'),lateWorker=f.childFor(late.id,f.tester);
    const resumeLate=()=>f.attempts.reserveReattempt(lead,f.input('late','Consume the current reviewed input'),late.id,'business-rework');
    expect(late.inputs).toMatchObject([{kind:'artifact',artifact:originalY.ref}]);
    const failAudit=(audit:ReturnType<typeof f.reserve>,auditor:ReturnType<typeof f.childFor>)=>{
      const finding=f.publish(audit.id,auditor);
      const failure=f.record(audit.id,auditor,[{kind:'validation',key:'check',status:'fail',target:finding.ref,changeFact:null,detail:'Exact downstream audit failed'}]);
      expect(f.finish(audit.id,auditor).status).toBe('FAIL');
      return {downstreamAttemptId:audit.id,evidenceId:failure.id};
    };
    const audit=f.reserve('audit'),auditor=f.childFor(audit.id,f.tester),cause=failAudit(audit,auditor);
    const request=f.input('one','Fix the exact upstream input of this downstream failure');
    expect(()=>f.attempts.reserveReattempt(lead,request,x.id,'business-rework')).toThrow('续接');
    expect(f.quality.upstreamReworkEvidence(f.runId,'audit')).toEqual([cause]);
    const x2=f.attempts.reserveReattempt(lead,request,x.id,'business-rework',cause);
    expect(()=>f.attempts.reserveReattempt(lead,request,x.id,'business-rework',cause)).toThrow('续接');
    const audit2=f.attempts.reserveReattempt(lead,f.input('audit','Repeat the current failed audit'),audit.id,'business-rework');
    expect(()=>f.attempts.beginDispatch(lead,x2.id)).toThrow('下游失败');
    const refreshedCause=failAudit(audit2,f.childFor(audit2.id,f.tester,auditor));
    const sameReservation=f.attempts.reserveReattempt(lead,request,x.id,'business-rework',refreshedCause);
    expect(sameReservation).toMatchObject({id:x2.id,requestKey:x2.requestKey});
    const sameWriter=f.childFor(x2.id,f.author,writer);
    expect(sameWriter.taskId).toBe(writer.taskId);
    const v2=publish(x2,sameWriter);
    const redoDependent=()=>f.attempts.reserveReattempt(lead,f.input('after','Consume the freshly reviewed version'),y.id,'business-rework');
    expect(f.quality.nodeGate(f.runId,'after').status).toBe('BLOCKED');
    expect(redoDependent).toThrow('续接');
    const review2=f.attempts.reserveReattempt(lead,f.input('review','Review the exact new version'),review.id,'business-rework');
    approve(review2,f.childFor(review2.id,f.reviewer,reviewer),v2.ref);
    const y2=redoDependent();
    expect(y2.inputs).toMatchObject([{kind:'artifact',artifact:v2.ref}]);
    const currentY=publish(y2,f.childFor(y2.id,f.tester,dependent));
    expect(resumeLate).toThrow('续接');
    f.store.endTurn(lateWorker.turnId,terminalStatus);
    f.authority.drain=false;
    expect(()=>f.attempts.settleTerminal(late.id)).toThrow();
    expect(resumeLate).toThrow('续接');
    f.authority.drain=true;
    f.attempts.settleTerminal(late.id);
    const original=f.attempts.row(late.id);
    expect(original.state).toBe('cancelled');
    if(terminalStatus==='interrupted'){
      const reopened=resumeLate();
      expect(reopened.inputs).toMatchObject([{kind:'artifact',artifact:currentY.ref}]);
      const continuation=f.childFor(reopened.id,f.tester,lateWorker);
      expect(continuation.taskId).toBe(lateWorker.taskId);
      expect(continuation.turnId).not.toBe(lateWorker.turnId);
      expect(f.attempts.row(late.id)).toEqual(original);
    }else{
      expect(resumeLate).toThrow('续接');
    }
    expect(f.repo.exact(f.runId,originalY.ref).markdown).toBe(originalY.markdown);
  },15000);
  it('A021/A040: same worktree rework may retain exact newly approved input tree entries while publishing only its own frozen changes',()=>{
    const f=executionFixture({gitFlow:true,gitMiddlePath:'summary.txt',gitAfterPath:'result.txt'}),guard=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
    f.attempts.attachGitInputs(guard);
    const service=new BotArtifactService(f.attempts,f.repo,new M14GitArtifactAuthority(f.store));service.attachGitInputs((row,proof)=>guard.verifyCandidate(row,proof));
    const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Local rework fixture');git(f.dir,'config','user.email','local-fixture@example.invalid');
    writeFileSync(join(f.dir,'local.txt'),'original local base\n');git(f.dir,'add','local.txt');git(f.dir,'commit','-m','fixture base');const base=git(f.dir,'rev-parse','HEAD');
    function treeFor(child:ReturnType<typeof f.childFor>,branch:string,commit:string){
      const root=join(f.root,branch),id=randomUUID();git(f.dir,'worktree','add','-b',branch,root,commit);
      f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(root,child.taskId);
      f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
        .run(id,f.actor.taskId,child.taskId,f.dir,root,branch,commit,'2026-12-07','2026-12-07');return {root,id,base:commit};
    }
    function publish(attemptId:string,child:ReturnType<typeof f.childFor>,tree:ReturnType<typeof treeFor>,path:string,body:string){
      writeFileSync(join(tree.root,path),body);git(tree.root,'add','--',path);git(tree.root,'commit','-m','actual '+path);const sha=git(tree.root,'rev-parse','HEAD');
      const artifact=service.submit(f.source(child),{attemptId,clientRequestId:randomUUID(),outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId:tree.id,commitSha:sha}});
      f.record(attemptId,child,[{kind:'author-self-test',key:'check',target:artifact.ref,status:'pass',changeFact:null,detail:'controlled local committed data check'},
        {kind:'change-fact',key:'update',target:artifact.ref,status:'pass',changeFact:'update',detail:'actual local fixture edit'}]);
      return {artifact,sha};
    }
    function review(id:string,child:ReturnType<typeof f.childFor>,artifact:BotArtifactRef){
      const report=f.publish(id,child,'report','review');f.validation(id,child,report.ref);f.reviewOutcome(id,child,artifact,report.ref,'PASS');f.finish(id,child);
    }
    const a1=f.reserve('one'),author1=f.childFor(a1.id,f.author),upstream=treeFor(author1,'upstream-worktree',base);
    const v1=publish(a1.id,author1,upstream,'local.txt','approved input v1\n');f.finish(a1.id,author1);
    const r1=f.reserve('review'),reviewer1=f.childFor(r1.id,f.reviewer);review(r1.id,reviewer1,v1.artifact.ref);
    git(f.dir,'merge','--ff-only',v1.sha);
    const m1=f.reserve('middle'),middle1=f.childFor(m1.id,f.reviewer),middle=treeFor(middle1,'middle-worktree',v1.sha);
    f.db.prepare('UPDATE agent_delegations SET target_json=? WHERE delegation_id=?').run(JSON.stringify({strategy:'git',baseCommit:v1.sha,repoRoot:realpathSync(f.dir)}),middle1.delegationId);
    const mid1=publish(m1.id,middle1,middle,'summary.txt','approved middle v1\n');f.finish(m1.id,middle1);
    git(f.dir,'merge','--ff-only',mid1.sha);
    const d1=f.reserve('after'),worker1=f.childFor(d1.id,f.tester),downstream=treeFor(worker1,'returning-worktree',mid1.sha);
    // The controlled initial M14 worktree carries the exact accepted base.
    f.db.prepare('UPDATE agent_delegations SET target_json=? WHERE delegation_id=?').run(JSON.stringify({strategy:'git',baseCommit:mid1.sha,repoRoot:realpathSync(f.dir)}),worker1.delegationId);
    const own1=publish(d1.id,worker1,downstream,'result.txt','first local result\n');f.finish(d1.id,worker1);
    const old=f.works.getWork(f.originScope),key=randomUUID(),proposal=f.works.proposeAcceptedRequirementChange({...f.originScope,clientRequestId:key,expectedRevisionId:old.requirement.id,expectedRunVersion:old.run!.version,
      requirement:{title:'Confirmed current input fixture',markdown:'Update the approved local input, preserve the specific output ranges.',workTypeId:null,acceptanceCriteria:old.requirement.acceptanceCriteria,attachments:[]}});
    const decision=f.works.decideAcceptedRequirementChange({...f.originScope,clientRequestId:key,candidateRevisionId:proposal.candidateRevisionId,candidateDigest:proposal.candidateDigest,decision:'confirm'});
    expect(decision.state).toBe('confirmed');const updated=f.works.getWork(f.originScope);
    const doc=botPlanDocumentSchema.parse(f.checked.document);doc.baseRevisionId=f.checked.id;doc.revisionReason='Current trusted local input revision';
    doc.requirement={revisionId:updated.requirement.id,digest:updated.requirement.digest};
    for(const entry of doc.entries){if(entry.kind!=='task')throw Error('Expected exact fixture task');entry.inputs=entry.inputs.map(input=>input.kind==='requirement'?{kind:'requirement',...doc.requirement}:input);}
    const next=f.submit(doc);expect(next.state).toBe('validated');const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    expect(f.plans.applyRevision(lead,{id:next.id,digest:next.digest}).state).toBe('sealed');
    f.db.prepare("UPDATE bot_work_runs SET state='running' WHERE id=?").run(f.runId); // same controlled resume as the A006 fixture
    const a2=f.attempts.reserveReattempt(lead,f.input('one'),a1.id,'business-rework'),author2=f.childFor(a2.id,f.author,author1);
    const v2=publish(a2.id,author2,upstream,'local.txt','approved current input v2\n');f.finish(a2.id,author2);
    const r2=f.attempts.reserveReattempt(lead,f.input('review'),r1.id,'business-rework'),reviewer2=f.childFor(r2.id,f.reviewer,reviewer1);review(r2.id,reviewer2,v2.artifact.ref);
    // Actual fixture-only integration of the now approved exact source.
    // It is not a claimed native author or an automatic product merge.
    git(middle.root,'merge','--no-edit',v2.sha);
    const m2=f.attempts.reserveReattempt(lead,f.input('middle'),m1.id,'business-rework'),middle2=f.childFor(m2.id,f.reviewer,middle1);
    const mid2=publish(m2.id,middle2,middle,'summary.txt','approved middle v2\n');f.finish(m2.id,middle2);
    expect(git(middle.root,'rev-parse',v2.sha+':local.txt')).toBe(git(middle.root,'rev-parse',mid2.sha+':local.txt'));
    git(downstream.root,'merge','--no-edit',mid2.sha);
    const d2=f.attempts.reserveReattempt(lead,f.input('after'),d1.id,'business-rework'),worker2=f.childFor(d2.id,f.tester,worker1);
    expect(worker2.taskId).toBe(worker1.taskId);
    const own2=publish(d2.id,worker2,downstream,'result.txt','returning own result v2\n');
    expect(own2.artifact.gitProof?.baseCommit).toBe(mid1.sha);expect(own2.artifact.ref.ordinal).toBe(2);
    expect(git(downstream.root,'show','HEAD:local.txt')).toBe('approved current input v2');
    expect(git(downstream.root,'show','HEAD:summary.txt')).toBe('approved middle v2');
    expect(git(downstream.root,'show','HEAD:result.txt')).toBe('returning own result v2');
    expect(f.repo.exact(f.runId,own1.artifact.ref).gitProof?.commitSha).toBe(own1.sha);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(mid1.sha);
    f.finish(d2.id,worker2);
  },60000);
  it('A027 uses the accepted Git project for the first author while the group lead stays in its private directory',()=>{
    const f=executionFixture({gitFlow:true,privateLead:true});
    const repo=realpathSync(f.dir),git=(...args:string[])=>execFileSync('/usr/bin/git',['-C',repo,...args],{
      encoding:'utf8',env:{PATH:'/usr/bin:/bin',HOME:f.root,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git('init','-q','-b','main');git('config','user.name','Local fixture');git('config','user.email','fixture@example.invalid');
    writeFileSync(join(repo,'local.txt'),'approved base\n');git('add','local.txt');git('commit','-qm','approved base');
    const base=git('rev-parse','HEAD'),leadCwd=f.store.task(f.actor.taskId)!.cwd;
    expect(leadCwd).not.toBe(repo);
    const guard=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});f.attempts.attachGitInputs(guard);
    const source={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    const attempt=f.reserve('one'),started=f.attempts.beginDispatch(source,attempt.id);
    expect(started.gitBase).toMatchObject({repoRoot:repo,commitSha:base,source:{path:repo,directoryId:'dir'}});
    expect(f.attempts.assertNativeIntent(source,attempt.id).gitBase).toEqual(started.gitBase);
    expect(f.store.task(f.actor.taskId)!.cwd).toBe(leadCwd);
    renameSync(repo,join(f.root,'archived-original-project'));mkdirSync(repo);
    expect(()=>f.attempts.assertNativeIntent(source,attempt.id)).toThrow('原登记 Git 源目录');
    expect(f.count('agent_tasks')).toBe(1);
  });
  it('A038 downstream production private capsule waits for original reviewed integrated SHA',async()=>{
    const f=executionFixture({gitFlow:true,gitPaths:['local.txt','result.txt'],gitAfterPath:'result.txt'}),guard=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});f.attempts.attachGitInputs(guard);
    const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',['--no-optional-locks','-c','core.hooksPath=/dev/null','-c','protocol.allow=never','-C',cwd,...args],{encoding:'utf8',timeout:6000,env:{PATH:'/usr/bin:/bin',HOME:f.root,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',GIT_NO_REPLACE_OBJECTS:'1'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Local fixture');git(f.dir,'config','user.email','local-fixture@example.invalid');
    writeFileSync(join(f.dir,'local.txt'),'original base\n');
    writeFileSync(join(f.dir,'result.txt'),'old prerequisite version\n');
    writeFileSync(join(f.dir,'restricted.txt'),'always private synthetic source\n');
    git(f.dir,'add','--','local.txt','result.txt','restricted.txt');git(f.dir,'commit','-m','fixture base');const originalBase=git(f.dir,'rev-parse','HEAD');
    const worktrees=new GitWorkspaces({store:f.store,home:f.root});
    async function worktree(taskId:string,title:string,baseCommit:string){
      const prepared=await worktrees.create({parentTaskId:f.actor.taskId,childTaskId:taskId,projectId:'project',projectName:'A038 reviewed baseline',title,cwd:f.dir,baseCommit,expectedRoot:realpathSync(f.dir)});
      if(!prepared)throw Error('actual worktree not registered');
      f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(prepared.cwd,taskId);
      const durable=f.db.prepare("SELECT path,base_commit FROM agent_workspaces WHERE workspace_id=? AND child_task_id=? AND state='ready'").get(prepared.workspace.workspace_id,taskId);
      expect(durable).toEqual({path:prepared.cwd,base_commit:baseCommit});
      return {id:prepared.workspace.workspace_id,root:prepared.cwd};
    }
    const first=f.reserve('one'),author=f.childFor(first.id,f.author),candidate=await worktree(author.taskId,'first-candidate',originalBase);
    writeFileSync(join(candidate.root,'local.txt'),'first reviewed result\n');
    writeFileSync(join(candidate.root,'result.txt'),'new reviewed and integrated bytes 中文\r\n');
    git(candidate.root,'add','--','local.txt','result.txt');git(candidate.root,'commit','-m','first exact result');const verifiedSha=git(candidate.root,'rev-parse','HEAD');
    const service=new BotArtifactService(f.attempts,f.repo,new M14GitArtifactAuthority(f.store));
    service.attachGitInputs((row,proof)=>guard.verifyCandidate(row,proof));
    const artifact=service.submit(f.source(author),{attemptId:first.id,clientRequestId:'first-original-git-artifact',outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId:candidate.id,commitSha:verifiedSha}});
    expect(artifact.gitProof?.commitSha).toBe(verifiedSha);
    expect(git(candidate.root,'show','HEAD:local.txt')).toBe('first reviewed result');
    f.record(first.id,author,[{kind:'author-self-test',key:'check',target:artifact.ref,status:'pass',changeFact:null,detail:'actual fixture git show exact output'},{kind:'change-fact',key:'update',target:artifact.ref,status:'pass',changeFact:'update',detail:'exact private fixture change'}]);
    expect(f.finish(first.id,author).status).toBe('WAITING');
    const review=f.reserve('review'),reviewer=f.childFor(review.id,f.reviewer),report=f.publish(review.id,reviewer,'report','review');f.validation(review.id,reviewer,report.ref);f.reviewOutcome(review.id,reviewer,artifact.ref,report.ref,'PASS');f.finish(review.id,reviewer);
    expect(f.quality.nodeGate(f.runId,'one').status).toBe('PASS');
    const downstream=f.reserve('after'),before=f.count('agent_tasks');expect(downstream.inputs.some(i=>i.kind==='artifact'&&i.artifact.versionId===report.ref.versionId)).toBe(true);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(originalBase);
    expect(()=>f.attempts.beginDispatch({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},downstream.id)).toThrow('尚未实际集成');
    expect(f.attempts.row(downstream.id).state).toBe('prepared');expect(f.count('agent_tasks')).toBe(before);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='native-dispatch-intent' AND causation_id=?").pluck().get(downstream.id)).toBe(0);
    // An explicit integration in the isolated fixture, not a host auto-merge.
    git(f.dir,'merge','--ff-only',verifiedSha);expect(git(f.dir,'rev-parse','HEAD')).toBe(verifiedSha);
    const child=f.childFor(downstream.id,f.tester,undefined,true),originalEvent=JSON.parse(String(f.db.prepare("SELECT payload_json FROM bot_work_events WHERE kind='native-dispatch-intent' AND causation_id=?").pluck().get(downstream.id)));
    expect(originalEvent.gitBase).toEqual({repoRoot:realpathSync(f.dir),commitSha:verifiedSha});
    // Simulate the controlled M14 target fixture's actual accepted base;
    // delegation-service has a separate real worktree acceptance test.
    f.db.prepare('UPDATE agent_delegations SET target_json=? WHERE delegation_id=?').run(JSON.stringify({strategy:'git',baseCommit:verifiedSha,repoRoot:realpathSync(f.dir)}),child.delegationId);
    const tree=await worktree(child.taskId,'second-candidate',verifiedSha);
    const input=botAdmissionRequestSchema.parse({workId:f.work.id,workRunId:f.runId,attemptId:downstream.id,memberId:f.tester.id,taskId:child.taskId,turnId:child.turnId,profileId:'profile',model:'sample',effort:'high'});
    const ready=guard.admission(input);expect(ready).toMatch(/^[a-f0-9]{64}$/);
    const reportRoot=realpathSync(process.env.WILLYOU_A038_AUTHOR_ISSUE_ROOT!);
    expect(reportRoot).toMatch(/^\/private\/tmp\/willyou-a038-author-issue\.[A-Za-z0-9]+$/);
    expect(realpathSync(f.root)).toMatch(/^\/private\/tmp\/willyou-a038-author-issue\.[A-Za-z0-9]+\/tmp\//);
    const queue=new DirectoryQueue(f.store);
    const resource=new M14BotResourceAuthority(f.store,queue,{
      inspect:(_input,observed)=>({ready:true,proof:{kind:'isolated-worktree',id:'A038 controlled policy',digest:botCanonicalDigest('controlled native qualification'),
        allowedIdentity:directoryIdentity(observed.cwd,[observed.cwd]).identity,immutableInputs:false}}),
      drain:()=>{throw Error('no modeled native launch on this branch of the fixture');},
    },()=>[],v=>guard.admission(v));
    const authorRoot=join(f.root,'bot-native-git'),writer=join(authorRoot,downstream.id,'writer.git');
    const registration=new BotNativeGitRegistration(f.store,authorRoot,f.attempts,'/usr/bin/git');
    const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'fixture-only',resource);
    let signedCallbackCalls=0,receiptDigest='';
    const effectiveDigest=botCanonicalDigest('controlled effective launch evidence');
    const commandDigest=botCanonicalDigest('inert post-approval original command fixture');
    admissions.attachNativeGit({
      prepare:request=>registration.prepare(request),
      issue:(request,run)=>{
        signedCallbackCalls++;
        registration.issue(request,{receiptDigest,commandDigest},{...run,turnId:request.turnId,effectiveDigest});
      },
    });
    const readEvents=(kind:string)=>f.db.prepare("SELECT seq,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND authority='host' AND kind=? ORDER BY seq")
      .all(f.runId,kind) as {seq:number;causation_id:string;payload_json:string}[];
    const issueEvents=()=>readEvents('native-turn-issue-authorized').filter(row=>JSON.parse(row.payload_json).actualTurnId===child.turnId);
    const scopeEvents=()=>readEvents('native-git-registration-scope').filter(row=>row.causation_id===downstream.id);
    const preparations=()=>readEvents('native-git-registration-prepared').filter(row=>row.causation_id===downstream.id);
    const state=()=>f.db.prepare("SELECT a.id,a.run_id AS runId,b.state AS budget,t.status AS turnState FROM bot_admissions a JOIN bot_budget_operations b ON b.id=a.budget_operation_id JOIN agent_turns t ON t.turn_id=a.turn_id WHERE a.turn_id=?").get(child.turnId);
    const children=()=>f.count('agent_tasks'),phase=()=>({state:state(),preparations:preparations().length,scopes:scopeEvents().length,issue:issueEvents().length,signedCallbackCalls,children:children()});
    expect(f.plans.hostNode(f.runId,'after').node.contract.task.outputs[0].template.kind).toBe('implementation');
    expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toBeUndefined();
    expect(existsSync(authorRoot)).toBe(false);
    const claim=admissions.tryClaim(child.taskId,child.turnId);
    expect(claim.granted,JSON.stringify(claim.admission)).toBe(true);
    const pre=admissions.prepareNativeGit(child.taskId,child.turnId);
    if(!pre)throw Error('production capsule absent');
    receiptDigest=pre.receiptDigest;
    expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toEqual(pre);
    expect(git(writer,'rev-parse','HEAD')).toBe(verifiedSha);
    const blob=(cwd:string,entry:string)=>execFileSync('/usr/bin/git',['-C',cwd,'--no-pager','cat-file','blob',entry],{
      env:{PATH:'/usr/bin:/bin',HOME:f.root,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:''},timeout:6000,stdio:['ignore','pipe','pipe']});
    const current=blob(writer,'HEAD:result.txt'),authored=readFileSync(join(candidate.root,'result.txt'));
    expect(current).toEqual(authored);
    const blobDigest=createHash('sha256').update(current).digest('hex'),oldBlob=git(f.dir,'rev-parse',originalBase+':result.txt');
    const unauthorizedBlob=git(f.dir,'rev-parse',verifiedSha+':restricted.txt');
    expect(()=>blob(writer,oldBlob)).toThrow();
    expect(()=>blob(writer,unauthorizedBlob)).toThrow();
    expect(()=>git(writer,'cat-file','-e',originalBase+'^{commit}')).toThrow();
    expect(existsSync(join(writer,'objects','info','alternates'))).toBe(false);
    expect(pre).toMatchObject({sourceHead:verifiedSha,readRoots:['result.txt'],writeRoots:['result.txt']});
    expect(preparations()).toHaveLength(1);
    const afterPrepare=phase();
    expect(afterPrepare).toMatchObject({state:{runId:null,budget:'reserved',turnState:'accepted'},preparations:1,scopes:0,issue:0,signedCallbackCalls:0});
    const choice={model:'sample',effort:'high',tier:'ask'};
    const issue=()=>admissions.beforeNativeIssue(child.taskId,child.turnId,child.runId,choice);
    // Only rewind the parent. The writer, original Git worktree, original
    // actor, proof, Attempt, input and source receipt remain unchanged.
    git(f.dir,'update-ref','refs/heads/main',originalBase,verifiedSha);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(originalBase);
    expect(git(tree.root,'rev-parse','HEAD')).toBe(verifiedSha);
    expect(git(writer,'rev-parse','HEAD')).toBe(verifiedSha);
    let rejected='';
    try{issue();}catch(error){rejected=String(error);}
    expect(rejected).toContain('实际资源/权限/预算或 Work 在原生动作前已变化');
    const afterDrift=phase();
    expect(afterDrift).toEqual(afterPrepare);
    expect(()=>admissions.prepareNativeGit(child.taskId,child.turnId)).toThrow('缺当前实际未发行的准入');
    expect(phase()).toEqual(afterPrepare);
    git(f.dir,'update-ref','refs/heads/main',verifiedSha,originalBase);
    expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toEqual(pre);
    expect(issue()).toBe(true);
    const afterIssue=phase();
    expect(afterIssue).toMatchObject({state:{id:(afterPrepare.state as {id:string}).id,runId:child.runId,budget:'issued',turnState:'accepted'},
      preparations:1,scopes:1,issue:1,signedCallbackCalls:1,children:afterPrepare.children});
    expect(issue).toThrow('已有发行意图');
    expect(phase()).toEqual(afterIssue);
    const issued=JSON.parse(scopeEvents()[0].payload_json),approval=JSON.parse(preparations()[0].payload_json);
    expect(issued).toMatchObject({workspaceId:tree.id,taskId:child.taskId,sourceHead:verifiedSha,objects:approval.objects,writeRoots:['result.txt'],
      issued:{runId:child.runId,turnId:child.turnId,bindingId:child.bindingId,generation:1,effectiveDigest}});
    expect(preparations()[0].seq).toBeLessThan(scopeEvents()[0].seq);
    expect(scopeEvents()[0].seq).toBeLessThan(issueEvents()[0].seq);
    expect(f.attempts.row(downstream.id).request_key).toBe(downstream.requestKey);
    expect(f.count('bot_artifact_versions')).toBe(2);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(verifiedSha);
    expect(git(tree.root,'rev-parse','HEAD')).toBe(verifiedSha);
    expect(blob(writer,'HEAD:result.txt')).toEqual(current);
    writeFileSync(join(reportRoot,'result.json'),JSON.stringify({
      classification:'real Git and SQLite business prefix, real prepare + claim + issue authorization, controlled role/command permit; no driver start',
      originalBase,reviewedSource:verifiedSha,actualFastForwardParent:git(f.dir,'show','-s','--format=%P','HEAD'),
      firstArtifact:artifact.ref,reviewReport:report.ref,quality:f.quality.nodeGate(f.runId,'one').status,
      downstreamAttempt:downstream.id,requestKey:downstream.requestKey,child,workspace:tree,prepared:pre,preparedEvent:preparations()[0],
      writerHead:git(writer,'rev-parse','HEAD'),approvedBlobDigest:blobDigest,bytes:current.length,oldBlob,unauthorizedBlob,rejected,
      afterPrepare,afterDrift,afterIssue,scopeEvent:scopeEvents()[0],issueEvent:issueEvents()[0],repeatDidNotIssue:true,
      databaseCheck:f.db.pragma('quick_check',{simple:true}),declaration:'the original turn remained accepted; no actual driver/model request was sent',
    },null,2)+'\n',{flag:'wx',mode:0o600});
  },30000);
  it('A043: frozen deferral cannot hide own/predecessor/unowned or ambiguous missing files, skipped local review, or incomplete/nonindependent integration criteria',()=>{
    const f=fixture();
    f.teams.updateMember({projectId:f.scope.projectId,teamId:f.team.id,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,
      config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
    let prior:ReturnType<typeof f.submit>['id']|null=null;
    function candidate(){
      const document=botPlanDocumentSchema.parse(deferredPlan(f).document);
      if(prior){document.baseRevisionId=prior;document.revisionReason='Narrow exact missing-dependency fixture correction';}
      return document;
    }
    function reject(edit:(document:ReturnType<typeof botPlanDocumentSchema.parse>)=>void,code:string){
      const document=candidate();edit(document);const rejected=f.submit(document);prior=rejected.id;
      expect(rejected.diagnostics.map(d=>d.code)).toContain(code);expect(rejected.diagnostics.map(d=>d.code)).not.toContain('plan-base');
    }
    function task(doc:ReturnType<typeof botPlanDocumentSchema.parse>,index:number){const t=doc.entries[index];if(t.kind!=='task')throw Error('Expected exact test task');return t;}
    const pending=(doc:ReturnType<typeof botPlanDocumentSchema.parse>)=>task(doc,0).validation[1].defer!;
    reject(d=>{pending(d).missing[0].path='local.txt';pending(d).missing[0].producer={node:{itemId:'one'},outputKey:'out'};},'defer-producer');
    reject(d=>{const a=task(d,0),p=task(d,2);p.dependsOn=[];p.inputs=[...a.inputs];a.dependsOn=[{itemId:'future'}];},'defer-producer');
    reject(d=>{pending(d).missing[0].path='no-owner.txt';},'defer-producer');
    reject(d=>{task(d,0).access.paths.push({path:'service.txt',operation:'write'});},'defer-producer');
    reject(d=>{task(d,0).validation=task(d,0).validation.slice(1);},'defer-local');
    reject(d=>{d.checks=[];},'defer-review');
    reject(d=>{task(d,3).inputs=task(d,3).inputs.slice(1);},'defer-integration');
    reject(d=>{task(d,3).integration=undefined;},'defer-integration');
    reject(d=>{task(d,3).integration!.sources=[{node:{itemId:'review'},outputKey:'report'}];},'git-integration-contract');
    reject(d=>{task(d,3).access.paths=task(d,3).access.paths.filter(p=>p.path!=='service.txt');},'git-integration-scope');
    reject(d=>{task(d,4).validation[0].criterionIds=['AC1'];},'defer-final');
    reject(d=>{task(d,4).ownerInstanceId=f.reviewer.id;task(d,4).roleKey=f.reviewer.revision.config.roleKeys[0];},'defer-final');
    reject(d=>{task(d,4).inputs=[...task(d,3).inputs];},'defer-final');
    expect(f.submit(candidate()).state).toBe('validated');expect(f.count('bot_work_runs')).toBe(0);
  });
  it.each(['local-fail','wrong-final','full-final'] as const)('A043: actual isolated Git missing dependency and complete final target proof, %s (controlled semantic authority)',mode=>{
    const f=executionFixture({deferredFlow:true});
    const guard=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});f.attempts.attachGitInputs(guard);
    f.evidence.attachDeferredMissing((row,target,paths)=>guard.verifyMissing(row,target,paths));
    const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Local fixture');git(f.dir,'config','user.email','local-fixture@example.invalid');
    writeFileSync(join(f.dir,'base.txt'),'private fixture\n');git(f.dir,'add','.');git(f.dir,'commit','-m','fixture base');
    const service=new BotArtifactService(f.attempts,f.repo,new M14GitArtifactAuthority(f.store));service.attachGitInputs((row,proof)=>guard.verifyCandidate(row,proof));
    type Child=ReturnType<typeof f.childFor>;
    function implementation(id:string,child:Child,path:string,body:string,mergeInput?:string){
      const root=join(f.root,'branch-'+path),workspaceId=randomUUID(),base=git(f.dir,'rev-parse','HEAD');
      git(f.dir,'worktree','add','-b','branch-'+path,root,base);
      f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(root,child.taskId);
      f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
        .run(workspaceId,f.actor.taskId,child.taskId,f.dir,root,'branch-'+path,base,'2026-12-07','2026-12-07');
      writeFileSync(join(root,path),body);git(root,'add',path);git(root,'commit','-m','actual local '+path);let sha=git(root,'rev-parse','HEAD');
      const submit=()=>service.submit(f.source(child),{attemptId:id,clientRequestId:'exact-original-'+path,outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId,commitSha:sha}});
      if(mergeInput){
        const event=JSON.parse(String(f.db.prepare("SELECT payload_json FROM bot_work_events WHERE kind='native-dispatch-intent' AND causation_id=?").pluck().get(id)));
        expect(event.gitBase).toEqual({repoRoot:realpathSync(f.dir),commitSha:base});
        f.db.prepare('UPDATE agent_delegations SET target_json=? WHERE delegation_id=?').run(JSON.stringify({strategy:'git',repoRoot:realpathSync(f.dir),baseCommit:base}),child.delegationId);
        const req=botAdmissionRequestSchema.parse({workId:f.work.id,workRunId:f.runId,attemptId:id,memberId:f.reviewer.id,taskId:child.taskId,turnId:child.turnId,profileId:'profile',model:'sample',effort:'high'});
        const admitted=guard.admission(req);expect(typeof admitted).toBe('string');
        expect(()=>git(root,'merge-base','--is-ancestor',mergeInput!,sha)).toThrow();
        expect(()=>submit()).toThrow('尚未实际集成');
        expect(f.repo.current(f.runId,{node:{itemId:'integrate'},outputKey:'out'})).toBeNull();
        git(root,'merge','--no-edit',mergeInput);sha=git(root,'rev-parse','HEAD');
        expect(git(root,'merge-base','--is-ancestor',mergeInput,sha)).toBe('');
        expect(guard.admission(req)).toBe(admitted); // same original source/base, actual integration changed HEAD
      }
      const a=submit();
      expect(a.gitProof?.commitSha).toBe(sha);expect(readFileSync(join(root,path),'utf8')).toBe(body);expect(git(root,'show','HEAD:'+path)).toBe(body.trim());
      f.record(id,child,[{kind:'author-self-test',key:'check',target:a.ref,status:'pass',changeFact:null,detail:'actual local committed read: '+body.trim()},
        {kind:'change-fact',key:'new',target:a.ref,status:'pass',changeFact:'new',detail:'actual private fixture new file '+path}]);return {a,root,sha};
    }
    const a=f.reserve('one');expect(f.attempts.handoffForUser(f.runId,a.id).markdown).toContain('冻结可延期合同（非通过）');
    const author=f.childFor(a.id,f.author),storage=implementation(a.id,author,'local.txt','STORAGE_OK\n');
    expect(existsSync(join(storage.root,'service.txt'))).toBe(false);expect(git(storage.root,'ls-tree','HEAD','--','service.txt')).toBe('');
    const requested=deferredPlan(f).missing,observation={kind:'validation-deferred' as const,key:'deferred-ac',status:'blocked' as const,target:storage.a.ref,
      deferredMissing:requested,changeFact:null,detail:'actual local worktree and Git tree lack exact service.txt; future plan identity retained'};
    expect(()=>f.record(a.id,author,[observation],randomUUID(),{complete:false})).toThrow('完整实际原证');
    expect(()=>f.record(a.id,author,[{...observation,deferredMissing:[{...requested[0],path:'unowned.txt'}]}])).toThrow('冻结未来依赖');
    // Even a trusted structured observation may not override an existing
    // actual local file (untracked after original candidate submission).
    writeFileSync(join(storage.root,'service.txt'),'actual untracked dependency');
    expect(()=>f.record(a.id,author,[observation])).toThrow('实际存在');
    rmSync(join(storage.root,'service.txt'));
    const defer=f.record(a.id,author,[observation]);expect(defer.proof.observations[0].status).toBe('blocked');
    if(mode==='local-fail')f.record(a.id,author,[{kind:'validation',key:'deferred-ac',target:storage.a.ref,status:'fail',changeFact:null,detail:'actual negative fixture contrast: expected service was not present'}]);
    const local=f.finish(a.id,author);expect(local.validation.find(v=>v.key==='deferred-ac')?.status).toBe(mode==='local-fail'?'FAIL':'DEFERRED');
    expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
    if(mode==='local-fail'){expect(local.status).toBe('FAIL');expect(()=>f.reserve('review')).toThrow();return;}
    expect(local.status).toBe('WAITING');expect(()=>f.reserve('future')).toThrow();
    const review=f.reserve('review'),reviewer=f.childFor(review.id,f.reviewer),report=f.publish(review.id,reviewer,'report','review');
    f.validation(review.id,reviewer,report.ref);f.reviewOutcome(review.id,reviewer,storage.a.ref,report.ref,'PASS');f.finish(review.id,reviewer);
    expect(f.quality.nodeGate(f.runId,'one')).toMatchObject({status:'DEFERRED',validation:expect.arrayContaining([{key:'deferred-ac',status:'DEFERRED',evidenceIds:[defer.id]}])});
    expect(f.quality.deliveryReadiness(f.runId).deferrals).toMatchObject([{nodeKey:'one',ready:false,criterionIds:['AC2']}]);
    git(f.dir,'merge','--ff-only',storage.sha);
    const future=f.reserve('future'),worker=f.childFor(future.id,f.reviewer),servicePart=implementation(future.id,worker,'service.txt','SERVICE_OK\n');
    expect(f.finish(future.id,worker).status).toBe('PASS');
    expect(git(f.dir,'rev-parse','HEAD')).toBe(storage.sha);
    // Unlike an ordinary dependent writer, the explicit integration task
    // must itself be allowed to receive both exact unmerged source commits.
    // Only its actually merged candidate can be published.
    const integration=f.reserve('integrate'),handoff=f.attempts.handoffForUser(f.runId,integration.id).markdown;
    expect(handoff).toContain('明确实际 Git 集成合同');expect(handoff).toContain('future:out');
    const integrator=f.childFor(integration.id,f.reviewer),integrated=implementation(integration.id,integrator,'integration.txt','INTEGRATION_OK\n',servicePart.sha);
    expect(f.finish(integration.id,integrator).status).toBe('PASS');
    const final=f.reserve('final');expect(()=>f.attempts.beginDispatch({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},final.id)).toThrow('尚未实际集成');
    git(f.dir,'merge','--ff-only',integrated.sha);const tester=f.childFor(final.id,f.tester);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(integrated.sha);
    expect(readFileSync(join(f.dir,'local.txt'),'utf8')).toBe('STORAGE_OK\n');expect(readFileSync(join(f.dir,'service.txt'),'utf8')).toBe('SERVICE_OK\n');expect(readFileSync(join(f.dir,'integration.txt'),'utf8')).toBe('INTEGRATION_OK\n');
    const testReport=f.publish(final.id,tester,'out','test-report');
    f.record(final.id,tester,[{kind:'validation',key:'final-ac',target:testReport.ref,status:'pass',changeFact:null,detail:'generic report cannot substitute for the exact actual integrated test'}]);
    f.record(final.id,tester,[{kind:'actual-test',key:'final-ac',target:storage.a.ref,status:'pass',changeFact:null,detail:'wrong target local storage cannot substitute for current integration'}]);
    if(mode==='full-final')f.record(final.id,tester,[{kind:'actual-test',key:'final-ac',target:integrated.a.ref,status:'pass',changeFact:null,detail:'exact current private integration both actual fixture criteria read and verified'}]);
    const result=f.finish(final.id,tester),delivery=f.quality.deliveryReadiness(f.runId);
    expect(result.status).toBe(mode==='full-final'?'PASS':'NOT_EXECUTED');expect(delivery.ready).toBe(mode==='full-final');
    expect(delivery.deferrals).toMatchObject([{ready:mode==='full-final',nodeKey:'one',integrated:integrated.a.ref}]);
    expect(f.quality.nodeGate(f.runId,'one').status).toBe('DEFERRED'); // never retroactively invent ticket AC PASS
    if(mode==='full-final'){f.authority.retained=false;expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);}
  },30000);
  it('verified private memory is derived from exact current retained evidence only, not the business body or another member',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author),artifact=f.publish(a.id,child);
    const auth=new BotMemoryRuntimeAuthority({actors:f.actors,runtime:{authorize:()=>false},plans:f.plans,artifacts:f.repo,attempts:f.attempts,evidence:f.evidence,quality:f.quality});
    const memory=new BotMemoryService(f.db,join(f.root,'memory-content'),auth),scope={projectId:'project',teamId:f.team.id,owner:{kind:'private' as const,instanceId:f.author.id}};
    expect(auth.captureReady(f.runId,memory)).toEqual([]);f.validation(a.id,child,artifact.ref);expect(f.finish(a.id,child).status).toBe('PASS');
    expect(auth.captureReady(f.runId,memory)).toHaveLength(1);expect(auth.captureReady(f.runId,memory)).toHaveLength(1);
    const entry=memory.list(scope);expect(entry).toHaveLength(1);expect(entry[0].revision.source).toMatchObject({kind:'verified-work',workRunId:f.runId,artifact:artifact.ref,sourceMemberId:f.author.id});
    expect(entry[0].revision.memory.markdown).not.toContain('Actual fixture text');expect(memory.list({...scope,owner:{kind:'private',instanceId:f.reviewer.id}})).toHaveLength(0);
    f.authority.retained=false;expect(auth.captureReady(f.runId,memory)).toEqual([]);expect(memory.list(scope)).toHaveLength(1);
  });
});

describe('DEV12 exact original group communication and M14 lifecycle boundaries',()=>{
  it('R33/R09: a recovered private native slot can drain while the exact issued result and budget remain unknown',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),owner='old-private-host',newOwner='new-private-host',queue=new DirectoryQueue(f.store);
    expect(f.attempts.beginDispatch({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},a.id).mayIssueNative).toBe(true);
    const privateRoot=new BotPrivateWorkspaceService(join(realpathSync(f.root),'private-attempts'),f.db,f.attempts,f.plans),workspace=privateRoot.prepare(f.attempts.row(a.id));
    const taskId=f.store.createTask({projectId:'project',dirId:null,cwd:workspace.path,parentTaskId:f.actor.taskId,title:'Private child',
      selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
    const delegationId=randomUUID(),agentAttemptId=randomUUID(),turn=f.store.acceptTurn({taskId,clientInputId:'delegate-'+agentAttemptId,text:'One original private input',sourceKind:'delegation'}).turn;
    f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'queued',?,?)")
      .run(delegationId,f.actor.taskId,taskId,f.actor.runId,JSON.stringify({managed:true,strategy:'private',privateWorkspace:workspace}),a.requestKey,'2026-12-08','2026-12-08');
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,1,'initial',?,?,?)")
      .run(agentAttemptId,delegationId,JSON.stringify({sourceKind:'delegation'}),turn.turn_id,'2026-12-08');
    expect(f.attempts.reconcileDelegation(a.id).actual.taskId).toBe(taskId);
    const budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store));
    let groupStopped=false,bridgeState:'running'|'stopped'|'unknown'='stopped';
    const root={pid:12345,startedAt:'darwin-proc-v1:12345:1'},bridge={pid:12346,startedAt:'darwin-proc-v1:12346:2'};
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:p=>p.pid===root.pid?'stopped':bridgeState,
      ownedGroup:()=>groupStopped?{state:'stopped',processes:[]}:{state:'running',processes:[bridge]}},host:{instanceId:newOwner,pid:process.pid,startedAt:null}});
    const native=new NativeDocumentWorkRuntime({store:f.store,runs,works:f.works,teams:f.teams,actors:f.actors,plans:f.plans,attempts:f.attempts,
      methods:new OfficialBotMethods(f.db,join(f.root,'methods')),budget,profiles:{profileProof:()=>null,status:()=>{throw Error('not used by drain');},capabilityForHostOnly:()=>null,verifyHostOnlyProjection:()=>false,currentHostOnlyRun:()=>null},
      privateLeads:new BotPrivateLeadWorkspace(join(realpathSync(f.root),'lead-private'),f.store),privateWorkspaces:privateRoot,businessBusy:()=>false,documentEvidence:f.documentEvidence});
    const policy=new M14BotResourceAuthority(f.store,queue,{
      inspect:(input,observed)=>({ready:true,proof:{id:'controlled-private-policy',digest:botCanonicalDigest([input.taskId,observed.cwd]),kind:'private-documents',allowedIdentity:directoryIdentity(observed.cwd,[observed.cwd]).identity,immutableInputs:true}}),
      drain:native.resources.drain,
    });
    const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,policy),claimed=admissions.tryClaim(taskId,turn.turn_id);
    expect(claimed.granted).toBe(true);const op=claimed.admission!.budgetOperationId!;
    const bindingId=f.store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(taskId),state_root:join(f.root,'private-state'),cwd_identity:workspace.path});
    f.store.confirmNative(bindingId,'controlled-private-native');const runId=randomUUID();
    f.store.insertRun({runId,taskId,projectId:'project',driverId:'codex-app-server',bindingId,generation:1,owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(runId)});
    f.store.attachRunProcess(runId,taskId,root.pid,root.startedAt);
    admissions.beforeNativeIssue(taskId,turn.turn_id,runId,{model:'sample',effort:'high',tier:'ask'});
    f.store.dispatchTurn(turn.turn_id,runId);f.store.startTurn(turn.turn_id,'controlled-private-turn');
    f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);
    f.store.recoverOrphanRuns(newOwner);
    // The process supervisor observations are controlled U/I inputs here;
    // actual kernel/process-group verification has a separate App witness.
    f.db.prepare("UPDATE capability_runs SET state='stopped',error_code='HOST_INTERRUPTED' WHERE run_id=?").run(runId);
    for(const [kind,p] of [['cli',root],['bridge',bridge]] as const)f.db.prepare("INSERT INTO capability_run_processes(process_id,run_id,kind,launch_key,state,pid,process_started_at,attached_at,ended_at) VALUES(?,?,?,?,?,?,?,?,?)")
      .run(randomUUID(),runId,kind,randomUUID(),'exited',p.pid,p.startedAt,'2026-12-08','2026-12-08');
    const restored=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,newOwner,policy);
    expect(restored.recoverPreviousOwners()).toBe(1);
    const original=originalM14TurnTerminal(f.store,taskId,turn.turn_id)!;
    expect(original.turn.status).toBe('unknown');
    budget.settle(op,original.receiptId);
    expect(f.attempts.settleTerminal(a.id).state).toBe('unknown');
    expect(()=>restored.release(taskId,turn.turn_id,original.receiptId)).toThrow('尚未核证排空');
    groupStopped=true;bridgeState='unknown';
    expect(()=>restored.release(taskId,turn.turn_id,original.receiptId)).toThrow('尚未核证排空');
    expect(restored.activeForMember(f.author.id)?.state).toBe('unknown');
    bridgeState='stopped';
    const released=restored.release(taskId,turn.turn_id,original.receiptId);
    expect(released).toMatchObject({state:'released',reason:'actual-drain-verified-original-result-unknown',drain:{unknownPrivateDrain:{runId,taskId,ownerInstanceId:owner,root,groupState:'stopped'}}});
    expect(restored.activeForMember(f.author.id)).toBeNull();
    expect(budget.summary(f.work.id)).toMatchObject({usedManagedTurns:1,unknownOperations:1});
    expect(restored.tryClaim(taskId,turn.turn_id).granted).toBe(false);
    expect(f.attempts.reconcileDelegation(a.id).state).toBe('unknown');
    expect(f.plans.hostNode(f.runId,'one').node.row.state).toBe('unknown');
    const other=f.works.createDraft({projectId:f.work.projectId,teamId:f.work.teamId,origin:f.work.origin,directoryId:'dir',clientRequestId:randomUUID(),
      requirement:{title:'Independent separate Work',markdown:'Different original input',workTypeId:null,attachments:[]}});
    const otherRoot=join(realpathSync(f.root),'independent-private');mkdirSync(otherRoot,{mode:0o700});
    const otherTask=f.store.createTask({projectId:other.projectId,dirId:null,cwd:otherRoot,title:'Independent actor',
      selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
    f.actors.register({projectId:other.projectId,teamId:other.teamId,workId:other.id,instanceId:f.author.id,instanceRevisionId:f.author.revision.id,taskId:otherTask,context:{phase:'preparation'}});
    const otherTurn=f.store.acceptTurn({taskId:otherTask,clientInputId:randomUUID(),text:'New independent Work',sourceKind:'system'}).turn;
    expect(restored.tryClaim(otherTask,otherTurn.turn_id).granted).toBe(true);
    expect(restored.activeForMember(f.author.id)?.input.taskId).toBe(otherTask);
    expect(budget.summary(f.work.id).unknownOperations).toBe(1);
  });
  it('R34/R33: private document attempt registers its own real root and exact M14 child; terminal remains false until original released admission receipt',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one');
    expect(f.attempts.beginDispatch({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},a.id).mayIssueNative).toBe(true);
    const privateRoot=new BotPrivateWorkspaceService(join(realpathSync(f.root),'private-attempts'),f.db,f.attempts,f.plans);
    const workspace=privateRoot.prepare(f.attempts.row(a.id));
    expect(privateRoot.prepare(f.attempts.row(a.id))).toEqual(workspace);expect(workspace.path).not.toBe(f.dir);
    expect(realpathSync(join(workspace.path,'drafts'))).toBe(join(workspace.path,'drafts'));
    const taskId=f.store.createTask({projectId:'project',dirId:null,cwd:workspace.path,parentTaskId:f.actor.taskId,title:'Exact private child',
      selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
    const row=f.attempts.row(a.id),delegationId=randomUUID(),agentAttemptId=randomUUID(),owner='actual-local-lifecycle-fixture';
    const turn=f.store.acceptTurn({taskId,clientInputId:'delegate-'+agentAttemptId,text:'Read original current host input',sourceKind:'delegation'}).turn;
    f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'queued',?,?)")
      .run(delegationId,f.actor.taskId,taskId,f.actor.runId,JSON.stringify({managed:true,strategy:'private',privateWorkspace:workspace}),row.request_key,'2026-12-07','2026-12-07');
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,1,'initial',?,?,?)")
      .run(agentAttemptId,delegationId,JSON.stringify({sourceKind:'delegation'}),turn.turn_id,'2026-12-07');
    expect(f.attempts.reconcileDelegation(a.id).actual.taskId).toBe(taskId);
    const queue=new DirectoryQueue(f.store),budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store)),policy=new M14BotResourceAuthority(f.store,queue,{
      inspect:(input,observed)=>{
        const p=privateRoot.current(f.attempts.row(input.attemptId!));return observed.cwd===p.path?{ready:true,proof:{id:'controlled-private-proof',digest:botCanonicalDigest(p),kind:'private-documents',allowedIdentity:p.identity,immutableInputs:true}}:{ready:false,reason:'actual root drift'};
      },
      drain:(_input,_proof,_run,receipt)=>({originalReceiptId:receipt,originalDigest:botCanonicalDigest(receipt),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true,actualQueueReleased:true}),
    });
    const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,policy);
    const life=new M14AttemptLifecycleAuthority(f.store,queue,admissions);
    expect(admissions.tryClaim(taskId,turn.turn_id).granted).toBe(true);
    const bindingId=f.store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(taskId),state_root:join(f.root,'private-native-state'),cwd_identity:workspace.path});
    f.store.confirmNative(bindingId,'controlled-private-native');const runId=randomUUID();
    f.store.insertRun({runId,taskId,projectId:'project',driverId:'codex-app-server',bindingId,generation:1,owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(runId)});
    f.store.attachRunProcess(runId,taskId,1234,null);
    admissions.beforeNativeIssue(taskId,turn.turn_id,runId,{model:'sample',effort:'high',tier:'ask'});
    f.store.dispatchTurn(turn.turn_id,runId);f.store.startTurn(turn.turn_id,'controlled-private-turn');
    const child={taskId,runId,turnId:turn.turn_id,bindingId,delegationId,agentAttemptId,ordinal:1},artifact=f.publish(a.id,child);
    f.validation(a.id,child,artifact.ref);
    const rawBody='原实际返回而非通知摘要 · '+'x'.repeat(90_000),answer=f.store.upsertItem({taskId,runId,turnId:turn.turn_id,nativeKey:'actual-reply-local-fixture',type:'assistant_message',payload:{text:rawBody},terminalState:'completed'});
    f.store.endTurn(turn.turn_id,'completed');f.store.finishRun(runId,taskId,'stopped',null);
    const terminal={task_id:taskId,run_id:runId,turn_id:turn.turn_id,status:'completed'};
    expect(life.terminal(f.attempts.row(a.id),terminal)).toBe(false);
    const original=originalM14TurnTerminal(f.store,taskId,turn.turn_id)!;
    f.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(delegationId);
    f.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07T05:12:00.000Z',agentAttemptId);
    f.store.addHostItem(f.actor.taskId,null,'notification',{sourceKind:'child_result',delegationId,childTaskId:taskId,attemptId:agentAttemptId,status:'completed',sourceItemIds:[answer],summary:'bounded preview only'});
    const terminalConsumer=new M14TerminalResultConsumerAuthority(f.store,life),resultAuthority=new M14ResultAuthority(f.store,terminalConsumer.verify),
      results=new BotResultService(f.works,f.attempts,resultAuthority),received=results.observe(a.id,{taskId,attemptId:agentAttemptId,resultRevision:1}),lead=f.actors.resolve({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId});
    expect(received).toMatchObject({state:'received',retainedVerified:true,proof:{fullOutput:{complete:true}}});
    expect(results.recipientResults(lead).map(r=>r.id)).toEqual([received.id]);
    expect(()=>results.recipientManifest({...lead,taskId:taskId},received.id)).toThrow('派发来源');
    const manifest=results.recipientManifest(lead,received.id);
    expect(manifest.parts.map(p=>p.kind)).toEqual(['receipt','assistant-item']);
    const part=manifest.parts[1];let offset=0,next:number|null=0;const chunks:Buffer[]=[];
    while(next!==null){const page=results.recipientPart(lead,received.id,part.ref,offset);chunks.push(Buffer.from(page.base64,'base64'));next=page.nextOffset;offset=next??offset;}
    expect(JSON.parse(Buffer.concat(chunks).toString('utf8')).text).toBe(rawBody);
    expect(results.recipientResults(lead)[0].state).toBe('received'); // delivery is not consumption
    expect(m14TerminalResultConsumer(f.attempts.row(a.id),received.proof)).toBeNull();
    admissions.release(taskId,turn.turn_id,original.receiptId);
    expect(life.terminal(f.attempts.row(a.id),terminal)).toBe(true);
    expect(life.terminal(f.attempts.row(a.id),{...terminal,run_id:randomUUID()})).toBe(false);
    const completed=f.attempts.settleTerminal(a.id);expect(completed.state).toBe('completed');
    const consumer=m14TerminalResultConsumer(f.attempts.row(a.id),received.proof)!;
    expect(consumer.kind).toBe('attempt-terminal');
    expect(()=>results.consume(f.runId,received.proof.key,{...consumer,kind:'artifact'})).toThrow('目标或证据');
    const consumed=results.consume(f.runId,received.proof.key,consumer);
    expect(consumed).toMatchObject({id:received.id,state:'consumed',consumer:{kind:'attempt-terminal',verified:true}});
    expect(results.consume(f.runId,received.proof.key,consumer)).toEqual(consumed);
    expect(life.authorizeBusinessRework(f.attempts.row(a.id),'business-rework')).toBe(true);
    expect(life.authorizeBusinessRework(f.attempts.row(a.id),'transient-retry')).toBe(false);
    f.db.prepare("DELETE FROM agent_events WHERE task_id=? AND event_type='bot.admission.released'").run(taskId);
    expect(life.terminal(f.attempts.row(a.id),terminal)).toBe(false);
    expect(terminalConsumer.verify(f.attempts.row(a.id),received.proof,consumer)).toBe(false);
    expect(results.list(f.runId)[0]).toMatchObject({state:'consumed',retainedVerified:true,consumer:{kind:'attempt-terminal',verified:false}}); // historical accounting stays immutable
    expect(life.authorizeBusinessRework(f.attempts.row(a.id),'business-rework')).toBe(false);
    // Never accept a draft directory replaced by a symlink to another root.
    rmSync(join(workspace.path,'drafts'),{recursive:true});symlinkSync(f.dir,join(workspace.path,'drafts'),'dir');
    expect(()=>privateRoot.current(f.attempts.row(a.id))).toThrow('身份变化');
  });
  it('A005 preserves a known unavailable group question as blocked without leaving a new carrier',async()=>{
    const f=fixture(),runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture',pid:process.pid,startedAt:null}});
    const kick=vi.fn();
    const tasks=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('No real model in private fixture');}});
    const inspect=vi.fn(() => ({ready:false as const,reason:'当前 Profile 暂不可用'}));
    const native:BotGroupNativeAuthority={available:()=>true,inspect,capabilityForLaunch:()=>null,currentCapability:()=>null,authorize:()=>false,drain:()=>null};
    const root=join(realpathSync(f.root),'group-private');
    const conversations=new BotGroupConversationService({store:f.store,tasks:{kick},runs,teams:f.teams,works:f.works,root,ownerEpoch:'fixture'},native);
    const groups=new BotGroupService(f.works,f.teams,f.store,new BotPreparationService({store:f.store,tasks,works:f.works,teams:f.teams,actors:f.actors}),()=>timestamp,conversations);
    const bots=new BotConfigurationService(f.db,join(f.root,'config-content'),{now:()=>timestamp});
    const template=bots.ensureOfficialTemplate('unbound-group-lead-fixture',{
      ...f.leader.revision.config,model:{kind:'recommendation',driver:'codex',model:'sample',effort:'high'},
    });
    f.db.prepare("INSERT INTO projects(id,name,created_at,updated_at) VALUES('unbound','Unbound recommendation',1,2)").run();
    const slotId=randomUUID();
    const team=f.teams.createTeam({projectId:'unbound',name:'Unbound team',source:{kind:'custom',slots:[{slotId,templateId:template.id,templateRevisionId:template.revision.id}],leadSlotId:slotId}});
    const baseline=f.count('agent_tasks');
    const input={projectId:'unbound',teamId:team.id,groupId:team.groupId,kind:'question',requestId:randomUUID(),text:'概述已提供的两行信息',directoryId:null};
    try{
      const rejected=await groups.send(input);
      expect(rejected).toMatchObject({state:'blocked',detail:'原负责人推荐模型未绑定真实本机 Profile',workId:null,taskId:null,turnId:null});
      expect(await groups.send(input)).toEqual(rejected);
      expect(inspect).not.toHaveBeenCalled();
      expect(existsSync(root)).toBe(false);

      const unqualified=await groups.send({...input,projectId:'project',teamId:f.team.id,groupId:f.team.groupId,requestId:randomUUID()});
      expect(unqualified).toMatchObject({state:'blocked',detail:'当前 Profile 暂不可用',workId:null,taskId:null,turnId:null});
      expect(inspect).toHaveBeenCalledOnce();
      expect(readdirSync(root)).toEqual([]);
      expect(f.count('agent_tasks')).toBe(baseline);
      expect(f.count('bot_work_runs')).toBe(0);
      expect(kick).not.toHaveBeenCalled();
      expect(f.db.prepare('SELECT count(*) FROM bot_group_conversations').pluck().get()).toBe(0);
    }finally{conversations.close();}
  });
  it('BOT-06: ordinary group messages reuse the actual hidden M14 carrier and stable member slot only with a qualified host adapter; never create WorkRun',async()=>{
    const f=admissionFixture(),runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:f.owner,pid:process.pid,startedAt:null}}),
      tasks=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('No real model in private fixture');}});
    const kicks:string[]=[];let available=false,drain=true;
    const native:BotGroupNativeAuthority={available:()=>available,inspect:(target,spec)=>({ready:true,qualification:{driverId:'codex-app-server',tier:'ask',proof:{id:'controlled-native-boundary',digest:botCanonicalDigest({target,role:spec.payloadDigest})}}}),
      capabilityForLaunch:()=>null,currentCapability:()=>null,authorize:()=>false,
      drain:(_target,original)=>drain?{originalReceiptId:original.receiptId,digest:botCanonicalDigest(original),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true}:null,
      drainUnissued:(_target,original)=>drain?{originalReceiptId:original.receiptId,digest:botCanonicalDigest(original),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true}:null};
    const conv=new BotGroupConversationService({store:f.store,tasks:{kick:id=>{kicks.push(id);}},runs,teams:f.teams,works:f.works,
      root:join(realpathSync(f.root),'group-private'),ownerEpoch:f.owner,earlierWorkReady:(id,time)=>f.admissions.hasEarlierReady(id,time)},native);
    // The fixture explicitly drives the admission/issue protocol below.
    // Do not let the real asynchronous scheduler initiate another turn.
    tasks.attachManagedWork({isManagedTask:id=>conv.owns(id)||f.actors.isManagedTask(id),isWorkOwnedTask:id=>conv.owns(id)||f.actors.isManagedTask(id),
      claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
    f.admissions.attachGroupQueue((id,time)=>conv.earlierReady(id,time));
    const groups=new BotGroupService(f.works,f.teams,f.store,new BotPreparationService({store:f.store,tasks,works:f.works,teams:f.teams,actors:f.actors}),Date.now,conv);
    const scope={projectId:'project',teamId:f.team.id,groupId:f.team.groupId},send=(text:string)=>({...scope,kind:'question' as const,requestId:randomUUID(),text,directoryId:'dir'});
    const baseline=f.count('bot_work_runs'),taskBaseline=f.count('agent_tasks'),blocked=send('普通问答 [文件](docs/spec.md)');
    expect(await groups.send(blocked)).toMatchObject({kind:'question',workId:null,taskId:null,state:'blocked'});
    expect(f.count('agent_tasks')).toBe(taskBaseline);expect(groups.questionDirectory({...scope,requestId:blocked.requestId})).toEqual({id:'dir',path:realpathSync(f.dir)});
    const active=f.pending(f.makeWork(),f.leader);expect(f.claim(active).granted).toBe(true);
    available=true;
    const firstInput=send('Actual first exact question'),first=await groups.send(firstInput);
    expect(first,first.detail).toMatchObject({state:'queued',workId:null,recipient:{id:f.leader.id,revisionId:f.leader.revision.id}});expect(first.taskId).toBeTruthy();
    expect(await groups.send(firstInput)).toEqual(first);
    expect(f.count('bot_work_runs')).toBe(baseline);expect(f.count('agent_tasks')).toBe(taskBaseline+2);
    expect(tasks.list().find(t=>t.taskId===first.taskId)).toMatchObject({managedHidden:true});
    expect(conv.claim(first.taskId!,first.turnId!)).toBe(false);
    const workRun=f.issue(active);f.store.endTurn(active.turnId,'completed');f.store.finishRun(workRun,active.taskId,'stopped',null);
    f.admissions.release(active.taskId,active.turnId,originalM14TurnTerminal(f.store,active.taskId,active.turnId)!.receiptId);
    expect(conv.claim(first.taskId!,first.turnId!)).toBe(true);
    const other=f.pending(f.makeWork(),f.leader);expect(f.claim(other).granted).toBe(false);
    // Exercise the intended earlier accepted Work in the actual order,
    // rather than giving a later accepted fixture an older wall clock.
    const second=await groups.send(send('Actual second exact question'));
    expect(second.taskId).toBe(first.taskId);expect(second.turnId).not.toBe(first.turnId);
    expect(conv.claim(second.taskId!,second.turnId!)).toBe(false);
    const selection=JSON.parse(f.store.task(first.taskId!)!.selection_json),binding=f.store.createBinding({task_id:first.taskId!,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(first.taskId),state_root:join(f.root,'group-state'),cwd_identity:f.store.task(first.taskId!)!.cwd});
    f.store.confirmNative(binding,'controlled-group-native');const run=randomUUID();
    f.store.insertRun({runId:run,taskId:first.taskId!,projectId:'project',driverId:'codex-app-server',bindingId:binding,generation:1,owner:{instanceId:f.owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(run)});
    f.store.attachRunProcess(run,first.taskId!,1234,null);
    expect(()=>conv.beforeNativeIssue(first.taskId!,first.turnId!,run,{...selection,model:'other'})).toThrow();
    expect(conv.beforeNativeIssue(first.taskId!,first.turnId!,run,selection)).toBe(true);
    expect(()=>conv.beforeNativeIssue(first.taskId!,first.turnId!,run,selection)).toThrow();
    f.store.dispatchTurn(first.turnId!,run);f.store.startTurn(first.turnId!,'actual-group-fixture-turn');
    const answer=f.store.upsertItem({taskId:first.taskId!,turnId:first.turnId!,runId:run,nativeKey:'controlled-response',type:'assistant_message',payload:{text:'Actual retained group answer'},terminalState:'completed'});
    drain=false;f.store.endTurn(first.turnId!,'completed');await new Promise(r=>setTimeout(r,0));
    expect(conv.claim(second.taskId!,second.turnId!)).toBe(false);
    drain=true;f.store.finishRun(run,first.taskId!,'stopped',null);await new Promise(r=>setTimeout(r,0));
    // A native reply without a current, exact full-input read is retained in
    // the original M14 task but not represented as a verified group answer.
    expect(groups.receipt({...scope,requestId:firstInput.requestId})).toMatchObject({state:'queued',turnState:'unknown',reply:null});
    expect(f.store.finalReplyForTurn(first.taskId!,first.turnId!)).toMatchObject({itemId:answer});
    expect(groups.receipt({...scope,requestId:firstInput.requestId})?.detail).toContain('未核原问题全文');

    expect(f.db.prepare('SELECT state FROM bot_group_question_admissions WHERE message_id=?').pluck().get(first.id)).toBe('released');
    // An actually earlier ready Work request shares the same stable slot.
    expect(conv.claim(second.taskId!,second.turnId!)).toBe(false);
    expect(f.claim(other).granted).toBe(true);const anotherRun=f.issue(other);f.store.endTurn(other.turnId,'completed');f.store.finishRun(anotherRun,other.taskId,'stopped',null);
    f.admissions.release(other.taskId,other.turnId,originalM14TurnTerminal(f.store,other.taskId,other.turnId)!.receiptId);
    expect(conv.claim(second.taskId!,second.turnId!),JSON.stringify({turn:f.store.inputForTurn(second.turnId!)?.status,group:f.db.prepare('SELECT state,owner_epoch FROM bot_group_question_admissions WHERE message_id=?').get(second.id),
      work:f.admissions.activeForMember(f.leader.id)?.state??null})).toBe(true);
    // Browser/app restart never reissues claimed original unknown.
    const rebuilt=new BotGroupConversationService({store:f.store,tasks:{kick:id=>{kicks.push(id);}},runs,teams:f.teams,works:f.works,root:join(realpathSync(f.root),'group-private'),ownerEpoch:'new-host'},native);
    rebuilt.recover();expect(rebuilt.claim(second.taskId!,second.turnId!)).toBe(false);
    expect(f.db.prepare('SELECT state FROM bot_group_question_admissions WHERE message_id=?').pluck().get(second.id)).toBe('unknown');
    // Original queued claim was never issued; a known no-issue failed turn can drain without reopening the original provider or changing its history.
    f.store.endTurn(second.turnId!,'failed','CONTROLLED_NEVER_ISSUED');await new Promise(r=>setTimeout(r,0));
    expect(f.db.prepare('SELECT state FROM bot_group_question_admissions WHERE message_id=?').pluck().get(second.id)).toBe('released');
    expect(groups.receipt({...scope,requestId:second.requestId})).toMatchObject({state:'queued',turnState:'failed'});
    expect(f.db.prepare("SELECT count(*) n FROM agent_events WHERE task_id=? AND event_type='bot.group.native.issue' AND json_extract(payload,'$.turnId')=?").get(second.taskId,second.turnId)).toEqual({n:0});
    expect(f.count('bot_work_runs')).toBe(baseline);rebuilt.close();conv.close();await runs.closeAll();
  });
  it('B080 original storage truncation is not complete, same result identity can recover retained full disk bytes, and later loss is not current completeness',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author),payload={text:'retained fixture '+('z'.repeat(1100000))};
    const item=f.store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:'truncated-original',type:'assistant_message',payload,terminalState:'completed'});
    expect(JSON.parse(String(f.db.prepare('SELECT payload_ref FROM agent_items WHERE item_id=?').pluck().get(item))).storedTruncated).toBe(true);
    f.store.endTurn(child.turnId,'completed');f.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(child.delegationId);
    f.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07T05:12:00.000Z',child.agentAttemptId);
    f.store.addHostItem(f.actor.taskId,null,'notification',{sourceKind:'child_result',delegationId:child.delegationId,childTaskId:child.taskId,attemptId:child.agentAttemptId,status:'completed',sourceItemIds:[item]});
    const key={taskId:child.taskId,attemptId:child.agentAttemptId,resultRevision:1},root=join(f.root,'actual-retained-result'),actualStore=new AgentStore(f.db,{artifactDir:root});
    const service=new BotResultService(f.works,f.attempts,new M14ResultAuthority(actualStore)),first=service.observe(a.id,key);
    expect(first).toMatchObject({state:'received',retainedVerified:true,proof:{fullOutput:{complete:false}}});
    expect(()=>service.consume(f.runId,key,{key:'consumer',kind:'artifact',targetId:'fixture',inputDigest:'a'.repeat(64)})).toThrow('原件');
    actualStore.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:'truncated-original',type:'assistant_message',payload,terminalState:'completed'});
    const recovered=service.observe(a.id,key);expect(recovered.id).toBe(first.id);expect(recovered.proof.fullOutput?.complete).toBe(true);expect(recovered.retainedVerified).toBe(true);
    const raw=JSON.parse(String(f.db.prepare('SELECT payload_ref FROM agent_items WHERE item_id=?').pluck().get(item)));
    expect(raw.artifact).toBeTruthy();rmSync(join(root,raw.artifact.file));
    expect(service.list(f.runId)[0].retainedVerified).toBe(false);
    const lost=service.observe(a.id,key);expect(lost.id).toBe(first.id);expect(lost.proof.fullOutput?.complete).toBe(false);expect(lost.proof.originalDigest).toBe(first.proof.originalDigest);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='actual-result-integrity-revised'").pluck().get()).toBe(1);
  });
});

describe('DEV37 durable project text candidate (actual local Git / controlled separately approved write authority)',()=>{
  function candidateFixture(approve=true){
    const f=executionFixture({withReview:false,gitFlow:true,textCandidateFlow:true,approveTextCandidate:approve});
    const {repo,git,prior,next,snapshots,grant,approvals}=f.textCandidate!;
    const snapshot=grant.snapshot;
    const attempt=f.reserve('one'),lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    expect(f.attempts.beginDispatch(lead,attempt.id).mayIssueNative).toBe(true);
    const privateWorkspaces=new BotPrivateWorkspaceService(join(realpathSync(f.root),'controlled-private-carriers'),f.db,f.attempts,f.plans),carrier=privateWorkspaces.prepare(f.attempts.row(attempt.id));
    const taskId=f.store.createTask({projectId:'project',dirId:null,cwd:carrier.path,parentTaskId:f.actor.taskId,title:'Controlled separately approved writer',
      selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
    const binding=f.store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(taskId),state_root:join(f.root,'controlled-native'),cwd_identity:carrier.path});
    f.store.confirmNative(binding,'controlled-writer-native');const runId=randomUUID();
    f.store.insertRun({runId,taskId,projectId:'project',driverId:'codex-app-server',bindingId:binding,generation:1,owner:{instanceId:'controlled-owner',pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
    f.store.attachRunProcess(runId,taskId,1234,null);
    const delegationId=randomUUID(),m14Attempt=randomUUID(),turn=f.store.acceptTurn({taskId,clientInputId:'delegate-'+m14Attempt,text:'Current approved fixture',sourceKind:'delegation'}).turn;
    f.store.dispatchTurn(turn.turn_id,runId);f.store.startTurn(turn.turn_id,'controlled-writer-turn');
    f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'running',?,?)")
      .run(delegationId,f.actor.taskId,taskId,f.actor.runId,JSON.stringify({managed:true,strategy:'private',privateWorkspace:carrier}),attempt.requestKey,'2026-12-08','2026-12-08');
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,1,'initial',?,?,?)")
      .run(m14Attempt,delegationId,'{}',turn.turn_id,'2026-12-08');
    expect(f.attempts.reconcileDelegation(attempt.id).actual.taskId).toBe(taskId);
    const source={taskId,runId,turnId:turn.turn_id};
    const home=join(realpathSync(f.root),'controlled-candidates');mkdirSync(home,{mode:0o700});chmodSync(home,0o700);
    const normal=new BotProjectTextWorktree(home,snapshots);
    // Controlled software-only authorization, not an actual native/profile
    // or production write policy qualification.
    const authority=(s:BotPlanActor,id:string)=>({...f.attempts.verifyActor(s,id,'create-project-candidate'),grant});
    const ledger=(service:BotProjectTextWorktree=normal)=>new BotProjectTextCandidateLedger(f.store,f.plans,privateWorkspaces,service,authority,approvals);
    const proofs=new BotProjectTextCandidateProofs({store:f.store,plans:f.plans,attempts:f.attempts,approvals,privateWorkspaces,privateLeads:f.privateLeads,worktrees:normal});
    const req={attemptId:attempt.id,clientRequestId:'original-candidate',edits:[{path:'local.txt',expectedDigest:snapshots.inputs(snapshot,'one',['local.txt'])[0].digest,text:next}]};
    return {f,repo,git,home,snapshots,grant,prior,next,attempt,source,req,normal,ledger,carrier,m14Attempt,approvals,privateWorkspaces,privateLeads:f.privateLeads,proofs};
  }
  function candidateResourceInputs(x:ReturnType<typeof candidateFixture>){
    const row=x.f.attempts.row(x.attempt.id),common={workId:row.work_id,workRunId:row.work_run_id,profileId:'profile',model:'sample',effort:'high'};
    return {child:botAdmissionRequestSchema.parse({...common,attemptId:row.id,memberId:row.member_id,taskId:x.source.taskId,turnId:x.source.turnId}),
      parent:botAdmissionRequestSchema.parse({...common,attemptId:null,memberId:x.f.leader.id,taskId:x.f.actor.taskId,turnId:x.f.actor.turnId})};
  }
  it('DEV118 requires the independent WRITE receipt in the original accepted preflight; a requested plan and supplied grant cannot authorize a candidate',()=>{
    const x=candidateFixture(false),head=x.git('rev-parse','HEAD');
    expect(()=>x.ledger().execute(x.source,x.req)).toThrow('已接受项目文本写入授权');
    expect(x.f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind LIKE 'project-text-candidate-%'").pluck().get()).toBe(0);
    expect(x.f.db.prepare('SELECT count(*) FROM agent_workspaces').pluck().get()).toBe(0);
    expect(readdirSync(x.home)).toEqual([]);expect(x.git('rev-parse','HEAD')).toBe(head);expect(readFileSync(join(x.repo,'local.txt'),'utf8')).toBe(x.prior);
  });
  it('retains one original durable intent, does not reissue a lost unresolved write or accept a different key',()=>{
    const x=candidateFixture();
    class Unconfirmed extends BotProjectTextWorktree{override create(..._args:Parameters<BotProjectTextWorktree['create']>):never{throw Error('controlled original effect boundary unknown');}}
    expect(()=>x.ledger(new Unconfirmed(x.home,x.snapshots)).execute(x.source,x.req)).toThrow('controlled original effect');
    const later=x.ledger(),original=later.receipt(x.source,{attemptId:x.req.attemptId,clientRequestId:x.req.clientRequestId});
    expect(original.state).toBe('unknown');
    expect(later.execute(x.source,x.req)).toEqual(original);
    expect(()=>later.execute(x.source,{...x.req,clientRequestId:'different-key'})).toThrow('原候选请求键');
    expect(x.f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='project-text-candidate-intent'").pluck().get()).toBe(1);
    expect(x.f.db.prepare("SELECT count(*) FROM agent_workspaces WHERE child_task_id=?").pluck().get(x.source.taskId)).toBe(0);
    expect(existsSync(join(x.home,original.intentId))).toBe(false);
  });
  const actual=process.platform==='darwin'&&process.env.WILLYOU_PROJECT_TEXT_NATIVE==='1'?it:it.skip;
  actual('DEV118 completed actual host candidate leaves both original private execution proofs stable, including parent after the known child terminal',async()=>{
    const x=candidateFixture(),{parent,child}=candidateResourceInputs(x),head=x.git('rev-parse','HEAD'),index=x.git('ls-files','-s');
    const gitInputs=new M14GitInputAuthority({store:x.f.store,attempts:x.f.attempts,artifacts:x.f.repo,plans:x.f.plans});
    // Controlled observer of the existing resource boundary: private
    // execution must not see the retained artifact as its own worktree. No
    // native role/ACL is supplied by this test or the candidate receipt.
    const resources=new M14BotResourceAuthority(x.f.store,new DirectoryQueue(x.f.store),{
      inspect:(input,observed)=>observed.worktree?{ready:false,reason:'actual native execution worktree not private'}:
        {ready:true,proof:{id:'controlled-private-resource',digest:botCanonicalDigest({task:input.taskId,cwd:observed.cwd}),kind:'private-documents',allowedIdentity:directoryIdentity(observed.cwd,[observed.cwd]).identity,immutableInputs:true}},
      drain:()=>{throw Error('not claiming any actual native drain');},
    },()=>[],input=>gitInputs.admission(input),x.proofs);
    const beforeChild=resources.inspect(child),beforeParent=resources.inspect(parent);
    expect(beforeChild.ready).toBe(true);expect(beforeParent.ready).toBe(true);if(!beforeChild.ready||!beforeParent.ready)throw Error('original carrier unavailable');
    const receipt=x.ledger().execute(x.source,x.req);expect(receipt.state).toBe('completed');if(receipt.state!=='completed')throw Error('actual candidate still unknown');
    const candidate=receipt.candidate,workspace={workspaceId:receipt.intentId,path:candidate.worktree.path,repoRoot:candidate.projectRoot.path};
    expect(x.proofs.classify(child,workspace,x.carrier.path)).toMatchObject({kind:'artifact',workspaceId:receipt.intentId});
    const parentCwd=x.f.store.task(parent.taskId)!.cwd;
    expect(x.proofs.classify(parent,workspace,parentCwd)).toMatchObject({kind:'artifact',workspaceId:receipt.intentId});
    expect(resources.inspect(child)).toEqual(beforeChild);expect(resources.inspect(parent)).toEqual(beforeParent);
    expect(resources.verifyCurrent(child,beforeChild.proof)).toBe(true);expect(resources.verifyCurrent(parent,beforeParent.proof)).toBe(true);
    // The same real retained Git receipt is also visible to ordinary M14
    // services. It is not a native worktree, a file root, or a native author
    // submission. No ordinary Git command/cleanup is issued by these checks.
    let ordinaryCommands=0;
    const ordinary=new GitWorkspaces({store:x.f.store,home:x.f.root,command:async()=>{ordinaryCommands++;throw Error('ordinary command not expected');}});
    expect(ordinary.hasHostTextArtifactClaim(child.taskId)).toBe(true);
    expect(ordinary.workspace(child.taskId)).toBeUndefined();
    await expect(ordinary.create({parentTaskId:parent.taskId,childTaskId:child.taskId,projectId:'project',projectName:'controlled',title:'controlled ordinary',cwd:x.repo})).rejects.toThrow('宿主成果候选');
    await expect(ordinary.finalize(child.taskId,x.m14Attempt,'controlled ordinary')).rejects.toThrow('宿主成果候选');
    expect(()=>ordinary.inspectConfirmedRemoval(receipt.intentId)).toThrow('普通工作副本清理范围');
    await expect(ordinary.removeRegistered(receipt.intentId)).rejects.toThrow('普通工作副本清理范围');
    expect(ordinaryCommands).toBe(0);
    const fileScope={kind:'task' as const,taskId:child.taskId},appDb=drizzle(x.f.db,{schema:dbSchema});
    expect(new FileSourceResolver(appDb).sources(fileScope)).toEqual([{kind:'task-cwd',id:child.taskId,path:x.carrier.path,label:'子任务工作目录',projectId:'project'}]);
    expect(()=>new FileSourceResolver(appDb,()=>({path:candidate.worktree.path,branch:candidate.branch})).sources(fileScope)).toThrow('宿主候选登记冲突');
    const current=x.f.attempts.verifyActor(x.source,x.attempt.id,'submit-artifact');
    expect(()=>new M14GitArtifactAuthority(x.f.store).verifyGit(current.actor,current.row,{workspaceId:receipt.intentId,commitSha:candidate.commit})).toThrow('不可替代原作者提交证明');
    expect(()=>gitInputs.verifyCandidate(current.row,{workspaceId:receipt.intentId,commitSha:candidate.commit,baseCommit:candidate.baseCommit,actualReceiptId:'host-candidate:'+receipt.intentId,receiptDigest:botCanonicalDigest(receipt)})).toThrow('不是普通原生 Git 工作副本');
    expect(x.ledger().receipt(x.source,{attemptId:x.attempt.id,clientRequestId:x.req.clientRequestId})).toEqual(receipt);
    expect(readFileSync(join(candidate.worktree.path,'local.txt'),'utf8')).toBe(x.next);
    expect(readFileSync(join(x.repo,'local.txt'),'utf8')).toBe(x.prior);expect(readFileSync(join(x.repo,'untouched.txt'),'utf8')).toBe('safe synthetic marker\n');
    expect(x.git('rev-parse','HEAD')).toBe(head);expect(x.git('ls-files','-s')).toBe(index);
    expect(x.f.store.task(child.taskId)!.cwd).toBe(x.carrier.path);expect(x.f.store.task(parent.taskId)!.cwd).toBe(parentCwd);
    const generated=()=>x.f.db.prepare("SELECT kind,count(*) n FROM bot_work_events WHERE kind LIKE 'project-text-candidate-%' GROUP BY kind ORDER BY kind").all();
    const counts=generated();expect(counts).toHaveLength(3);expect(counts.every(q=>(q as {n:number}).n===1)).toBe(true);
    x.f.store.endTurn(x.source.turnId,'completed');x.f.attempts.settleTerminal(x.attempt.id);
    expect(x.f.attempts.row(x.attempt.id).state).toBe('completed');expect(resources.verifyCurrent(parent,beforeParent.proof)).toBe(true);
    expect(generated()).toEqual(counts);
    expect(x.f.db.prepare('SELECT count(*) FROM agent_workspaces').pluck().get()).toBe(1);expect(x.f.db.prepare('SELECT count(*) FROM agent_commit_provenance').pluck().get()).toBe(1);
  },60000);
  actual('recovers the same real OS-confined candidate and M14 provenance after a lost result, without a new Git effect',()=>{
    const x=candidateFixture(),before=x.git('rev-parse','HEAD');
    class LostResponse extends BotProjectTextWorktree{
      override create(...args:Parameters<BotProjectTextWorktree['create']>):ProjectTextCandidate{
        super.create(...args);throw Error('controlled original response lost after exact physical commit');
      }
    }
    expect(()=>x.ledger(new LostResponse(x.home,x.snapshots)).execute(x.source,x.req)).toThrow('controlled original response lost');
    const intent=x.f.db.prepare("SELECT payload_json FROM bot_work_events WHERE kind='project-text-candidate-intent'").pluck().get() as string;
    const id=JSON.parse(intent).id;
    expect(x.f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='project-text-candidate-physical'").pluck().get()).toBe(1);
    expect(x.f.db.prepare("SELECT count(*) FROM agent_workspaces WHERE child_task_id=?").pluck().get(x.source.taskId)).toBe(0);
    const later=x.ledger(),received=later.receipt(x.source,{attemptId:x.req.attemptId,clientRequestId:x.req.clientRequestId});
    expect(received.state).toBe('completed');if(received.state!=='completed')throw Error('missing exact candidate');
    expect(received.intentId).toBe(id);expect(later.execute(x.source,x.req)).toEqual(received);
    expect(x.f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='project-text-candidate-completed'").pluck().get()).toBe(1);
    expect(x.f.db.prepare("SELECT workspace_id,child_task_id,base_commit,state FROM agent_workspaces WHERE workspace_id=?").get(id)).toEqual({workspace_id:id,child_task_id:x.source.taskId,base_commit:before,state:'ready'});
    expect(x.f.db.prepare("SELECT workspace_id,attempt_id,intent_id FROM agent_commit_provenance WHERE commit_sha=?").get(received.candidate.commit)).toEqual({workspace_id:id,attempt_id:x.m14Attempt,intent_id:id});
    expect(readFileSync(join(received.candidate.worktree.path,'local.txt'),'utf8')).toBe(x.next);
    expect(readFileSync(join(x.repo,'local.txt'),'utf8')).toBe(x.prior);
    expect(x.git('rev-parse','HEAD')).toBe(before);
    expect(()=>later.execute(x.source,{...x.req,edits:[{...x.req.edits[0],text:'different'}]})).toThrow('原候选请求键');
    x.f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(x.repo,x.source.taskId);
    expect(()=>later.receipt(x.source,{attemptId:x.req.attemptId,clientRequestId:x.req.clientRequestId})).toThrow('私有载体');
  },60000);
  type Dev118Fixture=ReturnType<typeof candidateFixture>;
  type Dev118WorkspaceObservation={workspaceId:string;path:string;repoRoot:string};


  function dev118ObservationInputs(x:Dev118Fixture){
    const {parent,child}=candidateResourceInputs(x);
    const parentCwd=String(x.f.db.prepare('SELECT cwd FROM tasks WHERE id=?').pluck().get(parent.taskId));
    expect(parentCwd).not.toBe(x.repo);
    expect(parentCwd).not.toBe(x.carrier.path);
    return {parent,child,parentsCwd:parentCwd,childCwd:x.carrier.path};
  }

  function dev118ScopedResource(x:Dev118Fixture,allowed:()=>boolean=()=>true,proofKind:'private-documents'|'isolated-worktree'='private-documents'){
    const scope=dev118ObservationInputs(x),gitInputs=new M14GitInputAuthority({store:x.f.store,attempts:x.f.attempts,artifacts:x.f.repo,plans:x.f.plans});
    const observed: {taskId:string;cwd:string;worktree:Dev118WorkspaceObservation|null}[]=[];
    const authority=new M14BotResourceAuthority(x.f.store,new DirectoryQueue(x.f.store),{
      inspect:(input,o)=>{
        observed.push({taskId:input.taskId,cwd:o.cwd,worktree:o.worktree});
        const parent=input.taskId===scope.parent.taskId,child=input.taskId===scope.child.taskId;
        if(!allowed()||!parent&&!child||o.cwd!==(parent?scope.parentsCwd:scope.childCwd)||
          botCanonicalDigest(input)!==botCanonicalDigest(parent?scope.parent:scope.child))return {ready:false,reason:'controlled-original-native-policy-not-verified'};
        if(proofKind==='private-documents'&&o.worktree)return {ready:false,reason:'controlled-private-execution-has-an-unverified-worktree'};
        return {ready:true,proof:{id:'dev118-controlled-resource-policy',digest:botCanonicalDigest({task:input.taskId,cwd:o.cwd}),
          kind:proofKind,allowedIdentity:directoryIdentity(o.cwd,[o.cwd]).identity,immutableInputs:true}};
      },
      drain:()=>{throw new Error('no resource drain required by the original observation');}
    },()=>[],input=>gitInputs.admission(input),x.proofs);
    return {authority,scope,observed};
  }

  function dev118RegisteredWorkspace(x:Dev118Fixture,id:string):Dev118WorkspaceObservation{
    const row=x.f.db.prepare("SELECT workspace_id workspaceId,path,repo_root repoRoot FROM agent_workspaces WHERE workspace_id=?").get(id);
    expect(row).toBeTruthy();
    return row as Dev118WorkspaceObservation;
  }

  function dev118EffectProjection(x:Dev118Fixture){
    const tables=['tasks','agent_tasks','agent_bindings','agent_turns','capability_runs','agent_workspaces','agent_intents','agent_commit_provenance',
      'agent_delegations','agent_delegation_attempts','agent_directory_queue','bot_work_runs','bot_execution_attempts','bot_admissions','bot_budget_operations','bot_work_actor_bindings','bot_native_profile_probes','capability_run_preparations','capability_run_restrictions','capability_run_processes','capability_resource_leases','capability_lease_resources','capability_resource_operations','bot_work_events'];
    return {db:tables.map(table=>[table,botCanonicalDigest(x.f.db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all())]),
      branchRefs:x.git('for-each-ref','--format=%(refname) %(objectname)','refs/heads'),
      worktrees:x.git('worktree','list','--porcelain'),originalHead:x.git('rev-parse','HEAD'),
      originalIndex:x.git('ls-files','-s'),text:readFileSync(join(x.repo,'local.txt'),'utf8'),untouched:readFileSync(join(x.repo,'untouched.txt'),'utf8')};
  }

  function dev118Completed(x:Dev118Fixture){
    const receipt=x.ledger().execute(x.source,x.req);
    if(receipt.state!=='completed')throw Error('controlled original local Git candidate did not complete');
    expect(x.normal.verify(x.grant,receipt.candidate)).toEqual(receipt.candidate);
    expect(readFileSync(join(x.repo,'local.txt'),'utf8')).toBe(x.prior);
    expect(readFileSync(join(receipt.candidate.worktree.path,'local.txt'),'utf8')).toBe(x.next);
    return receipt;
  }

  actual('DEV118 independent candidate classification cannot authorize a denied native policy or an isolated execution cwd',()=>{
    const x=candidateFixture();
    const good=dev118ScopedResource(x),before=good.authority.inspect(good.scope.child);
    if(!before.ready)throw Error('controlled original private policy did not prove its actual cwd');
    const completed=dev118Completed(x),registered=dev118RegisteredWorkspace(x,completed.intentId);
    expect(x.proofs.classify(good.scope.child,registered,good.scope.childCwd).kind).toBe('artifact');
    const after=good.authority.inspect(good.scope.child);
    expect(after).toEqual(before);
    const effects=dev118EffectProjection(x);
    const denied=dev118ScopedResource(x,()=>false);
    expect(denied.authority.inspect(denied.scope.child)).toEqual({ready:false,reason:'controlled-original-native-policy-not-verified'});
    expect(denied.authority.verifyCurrent(denied.scope.child,before.proof)).toBe(false);
    const isolated=dev118ScopedResource(x,()=>true,'isolated-worktree');
    expect(isolated.authority.inspect(isolated.scope.child).ready).toBe(false);
    expect(dev118EffectProjection(x)).toEqual(effects);
    const actor=x.f.attempts.verifyActor(x.source,x.attempt.id,'submit-artifact');
    expect(()=>new M14GitArtifactAuthority(x.f.store).verifyGit(actor.actor,actor.row,{workspaceId:completed.intentId,commitSha:completed.candidate.commit})).toThrow('不可替代原作者提交证明');
    expect(dev118EffectProjection(x)).toEqual(effects);
  },60000);

  actual('DEV118 independent known ordinary registered worktree remains visible if a newer host artifact exists',()=>{
    const x=candidateFixture();
    const resource=dev118ScopedResource(x),ordinaryPath=join(realpathSync(x.f.root),'ordinary-local-worktree'),ordinaryBranch='ordinary-local-fixture';
    const base=x.git('rev-parse','HEAD');x.git('worktree','add','-b',ordinaryBranch,ordinaryPath,base);
    const ordinaryTask=x.f.store.createTask({projectId:'project',dirId:null,cwd:ordinaryPath,parentTaskId:x.f.actor.taskId,title:'Own ordinary local text worktree',
      selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
    const ordinaryId=randomUUID();
    x.f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?,'ready',?,?)")
      .run(ordinaryId,x.f.actor.taskId,ordinaryTask,x.repo,ordinaryPath,ordinaryBranch,base,'2026-12-08','2026-12-08');
    expect(resource.authority.inspect(resource.scope.parent).ready).toBe(false);
    const receipt=dev118Completed(x);
    const artifact=dev118RegisteredWorkspace(x,receipt.intentId),ordinary=dev118RegisteredWorkspace(x,ordinaryId);
    expect(x.proofs.classify(resource.scope.parent,ordinary,resource.scope.parentsCwd).kind).toBe('ordinary');
    expect(x.proofs.classify(resource.scope.parent,artifact,resource.scope.parentsCwd).kind).toBe('artifact');
    const ordinaryTurn=x.f.store.acceptTurn({taskId:ordinaryTask,clientInputId:'ordinary-local-test',text:'Own synthetic ordinary local workspace observation',sourceKind:'user'}).turn;
    const ordinaryRequest=botAdmissionRequestSchema.parse({...resource.scope.parent,taskId:ordinaryTask,turnId:ordinaryTurn.turn_id});
    const ordinaryResource=new M14BotResourceAuthority(x.f.store,new DirectoryQueue(x.f.store),{
      inspect:(input,o)=>{
        if(input.taskId!==ordinaryTask||o.cwd!==ordinaryPath||o.worktree?.workspaceId!==ordinaryId)return {ready:false,reason:'controlled ordinary identity not verified'};
        return {ready:true,proof:{id:'controlled-ordinary-root-observer',digest:botCanonicalDigest({task:input.taskId,cwd:o.cwd}),kind:'isolated-worktree',
          allowedIdentity:directoryIdentity(o.cwd,[ordinaryPath]).identity,immutableInputs:true}};
      },
      drain:()=>{throw Error('ordinary controlled observation does not issue native work');},
    },()=>[],undefined,x.proofs);
    const stable=dev118EffectProjection(x),ordinaryInspected=ordinaryResource.inspect(ordinaryRequest);
    expect(ordinaryInspected.ready).toBe(true);
    if(!ordinaryInspected.ready)throw Error('existing ordinary resource proof did not retain its original actual root');
    expect(ordinaryInspected.proof.kind).toBe('isolated-worktree');
    expect(ordinaryInspected.proof.resourceIdentity).toBe(directoryIdentity(ordinaryPath,[ordinaryPath]).identity);
    expect(ordinaryResource.verifyCurrent(ordinaryRequest,ordinaryInspected.proof)).toBe(true);
    expect(resource.authority.inspect(resource.scope.parent).ready).toBe(false);
    expect(resource.observed.at(-1)?.worktree?.workspaceId).toBe(ordinaryId);
    expect(resource.authority.inspect(resource.scope.child).ready).toBe(true);
    expect(resource.observed.at(-1)?.worktree).toBeNull();
    expect(dev118EffectProjection(x)).toEqual(stable);
    expect(readFileSync(join(ordinaryPath,'local.txt'),'utf8')).toBe(x.prior);
  },60000);

  for(const unavailable of ['missing-accepted-approval','missing-physical-receipt','missing-completed-receipt','incomplete-completed-payload','unconfirmed-M14-intent','mismatched-recorded-repository','normal-candidate-file-edit'] as const){
    actual('DEV118 independent unverified original '+unavailable+' never disappears from the native execution observation',async()=>{
      const x=candidateFixture();
      const resource=dev118ScopedResource(x),completed=dev118Completed(x),registered=dev118RegisteredWorkspace(x,completed.intentId);
      expect(x.proofs.classify(resource.scope.child,registered,resource.scope.childCwd).kind).toBe('artifact');
      if(unavailable==='missing-accepted-approval'){
        expect(x.f.db.prepare("DELETE FROM bot_work_events WHERE work_run_id=? AND kind='project-text-write-approved'").run(x.f.runId).changes).toBe(1);
      }else if(unavailable==='missing-physical-receipt'){
        expect(x.f.db.prepare("DELETE FROM bot_work_events WHERE kind='project-text-candidate-physical' AND causation_id=?").run(completed.intentId).changes).toBe(1);
      }else if(unavailable==='missing-completed-receipt'){
        expect(x.f.db.prepare("DELETE FROM bot_work_events WHERE kind='project-text-candidate-completed' AND causation_id=?").run(completed.intentId).changes).toBe(1);
      }else if(unavailable==='incomplete-completed-payload'){
        expect(x.f.db.prepare("UPDATE bot_work_events SET payload_json='{}' WHERE kind='project-text-candidate-completed' AND causation_id=?").run(completed.intentId).changes).toBe(1);
      }else if(unavailable==='unconfirmed-M14-intent'){
        expect(x.f.db.prepare("UPDATE agent_intents SET state='intended' WHERE intent_id=? AND state='done'").run(completed.intentId).changes).toBe(1);
        const beforeRecovery=dev118EffectProjection(x);
        let ordinaryCommands=0;
        await new GitWorkspaces({store:x.f.store,home:x.f.root,command:async()=>{ordinaryCommands++;throw Error('ordinary recovery command not expected');}}).recoverIntents();
        expect(ordinaryCommands).toBe(0);
        expect(dev118EffectProjection(x)).toEqual(beforeRecovery);
      }else if(unavailable==='mismatched-recorded-repository'){
        expect(x.f.db.prepare("UPDATE agent_workspaces SET repo_root=? WHERE workspace_id=?").run(x.f.root,completed.intentId).changes).toBe(1);
      }else{
        writeFileSync(join(completed.candidate.worktree.path,'local.txt'),'ordinary new local text after the frozen candidate\n');
      }
      const stable=dev118EffectProjection(x),actualRegistration=dev118RegisteredWorkspace(x,completed.intentId);
      expect(x.proofs.classify(resource.scope.child,actualRegistration,resource.scope.childCwd).kind).toBe('unverified');
      expect(x.proofs.classify(resource.scope.parent,actualRegistration,resource.scope.parentsCwd).kind).toBe('unverified');
      expect(resource.authority.inspect(resource.scope.child).ready).toBe(false);
      expect(resource.authority.inspect(resource.scope.parent).ready).toBe(false);
      expect(dev118EffectProjection(x)).toEqual(stable);
      expect(readFileSync(join(x.repo,'local.txt'),'utf8')).toBe(x.prior);
      expect(x.f.db.prepare('SELECT workspace_id FROM agent_workspaces WHERE workspace_id=?').pluck().get(completed.intentId)).toBe(completed.intentId);
    },60000);
  }
});

describe('DEV13 original operation authority (real retained M14 rows/bytes; controlled native events)',()=>{
  it.each(['native-receipt-incomplete','output-truncated','stream-partial','stream-truncated','unconfirmed'] as const)('B080 original %s remains incomplete in both timeline and search',kind=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author),p=new TimelineProjector('codex-app-server',Date.now,true,true);
    let item:ReturnType<TimelineProjector['project']>[number];
    if(kind==='native-receipt-incomplete'||kind==='output-truncated'){
      const key='original-'+kind;
      [item]=p.project({type:'item.completed',itemType:'commandExecution',nativeItemId:key,payload:{id:key,type:'commandExecution',command:'ordinary fixture',cwd:f.dir,status:'completed',exitCode:0,
        ...(kind==='output-truncated'?{aggregatedOutput:'short retained prefix',outputTruncated:true}:{})}});
    }else if(kind==='stream-partial'||kind==='stream-truncated'){
      p.project({type:'turn.started',nativeTurnId:'fixture-original',clientInputId:'fixture-retained-stream'});
      p.project({type:'message.delta',nativeItemId:'fixture-assistant',nativeTurnId:'fixture-original',text:kind==='stream-partial'?'short partial text':'x'.repeat(8*1024*1024+50)});
      item=p.project({type:'turn.completed',nativeTurnId:'fixture-original',status:'completed'}).find(v=>v.type==='assistant_message')!;
      expect(item.terminal).toBe('unconfirmed');expect(item.payload.streamPartial).toBe(true);
      if(kind==='stream-truncated'){expect(item.payload.streamTruncated).toBe(true);item={...item,payload:{...item.payload,text:'bounded retained prefix'}};}
    }else{
      [item]=p.project({type:'native',name:'item/started',payload:{turnId:'fixture-original',item:{id:'unfinished-file',type:'fileChange',status:'inProgress',changes:[{path:'ordinary-local.md',kind:{type:'update'}}]}}});
      expect(item.type).toBe('file_change');expect(item.terminal).toBeNull();
    }
    const id=f.store.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:'+item.key,type:item.type,payload:item.payload,terminalState:item.terminal});
    if(kind==='unconfirmed'){f.store.endTurn(child.turnId,'completed');expect(f.db.prepare('SELECT terminal_state FROM agent_items WHERE item_id=?').pluck().get(id)).toBe('unconfirmed');}
    const page=f.attempts.timelineForUser(f.runId,a.id),searched=f.attempts.timelineForUser(f.runId,a.id,Number.MAX_SAFE_INTEGER,'not retained arbitrary suffix');
    expect(page.items.find(v=>v.itemId===id)).toMatchObject({truncated:true,sourceIncomplete:true});expect(searched.searchIncomplete).toBe(true);
  });
  it('B080 actual full artifact and long searchable metadata differ from a preview; missing artifact never attests complete search',async()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author),root=join(f.root,'timeline-bodies'),store=new AgentStore(f.db,{artifactDir:root});
    const attempts=new BotAttemptService(f.works,f.actors,f.plans,f.content,f.repo,undefined,Date.now,store),p=new TimelineProjector('codex-app-server',Date.now,true,true);
    const save=(item:ReturnType<TimelineProjector['project']>[number])=>store.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:'+item.key,type:item.type,payload:item.payload,terminalState:item.terminal});
    const operation=(key:string,command:string,body:string)=>p.project({type:'item.completed',itemType:'commandExecution',nativeItemId:key,payload:{id:key,type:'commandExecution',command,cwd:f.dir,status:'completed',exitCode:0,aggregatedOutput:body}})[0];
    const small=save(operation('small','fixture local','short original')),large=save(operation('large','m'.repeat(5000)+'METADATA TAIL', 'x'.repeat(1100000)+'BODY TAIL'));
    const page=attempts.timelineForUser(f.runId,a.id),query=(s:string)=>attempts.timelineForUser(f.runId,a.id,Number.MAX_SAFE_INTEGER,s);
    expect(page.items.find(v=>v.itemId===small)).toMatchObject({truncated:false,sourceIncomplete:false});expect(page.items.find(v=>v.itemId===large)?.truncated).toBe(true);
    const first=query('BODY TAIL'),metadata=query('METADATA TAIL');expect(first.searchIncomplete).toBe(false);expect(metadata.searchIncomplete).toBe(false);
    expect(first.items.map(v=>v.itemId)).toEqual([large]);expect(metadata.items).toEqual(first.items);expect(first.items[0].sourceIncomplete).toBe(false);
    const ref=JSON.parse(String(f.db.prepare('SELECT payload_ref FROM agent_items WHERE item_id=?').pluck().get(large))),file=join(root,ref.artifact.file),{readFileSync}=await import('node:fs'),original=readFileSync(file);
    writeFileSync(file,original.toString().replace('BODY TAIL','OTHER END'));expect(query('BODY TAIL')).toMatchObject({searchIncomplete:true,items:[]});
    writeFileSync(file,original);expect(query('BODY TAIL')).toEqual(first);
  });
  it('A042/A105/B080: raw nonzero and zero exits stay separate from all business gates, retained completeness and original scope',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author);
    const artifact=f.publish(a.id,child),actor=f.actors.resolve(f.source(child)),actualStore=new AgentStore(f.db,{artifactDir:join(f.root,'native-receipts')});
    const projector=new TimelineProjector('codex-app-server',Date.now,true,true),authority=new M14EvidenceAuthority(actualStore),
      evidence=new BotEvidenceService(f.attempts,f.repo,composeM14Evidence(authority,{resolve:()=>{throw Error('semantic source unavailable');}}));
    const operation=(name:string,exitCode:number,output:string,more:Record<string,unknown>={},retainedFlags:Record<string,unknown>={})=>{
      const [item]=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:name,
        payload:{id:name,type:'commandExecution',command:'ordinary fixture test',cwd:f.dir,status:'completed',exitCode,aggregatedOutput:output,...more}});
      return 'm14-item:'+actualStore.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:'+item.key,type:item.type,payload:{...item.payload,...retainedFlags},terminalState:item.terminal});
    };
    const large=operation('native-red',17,'x'.repeat(1100000)+'EXACT FINAL BYTE MARKER'),good=operation('native-green',0,'actual exit 0'),incomplete=operation('native-truncated',0,'partial',{outputTruncated:true}),streamPartial=operation('native-stream-partial',0,'partial stream',{}, {streamPartial:true});
    // streamPartial is a persisted host stream marker, not a field in the
    // Codex item.completed protocol. Keep the contradictory original native
    // success marker, and verify that retained incompleteness wins.
    expect(JSON.parse(actualStore.readItemBody(child.taskId,streamPartial.slice('m14-item:'.length))!.text)).toMatchObject({streamPartial:true,nativeReceipt:{complete:true}});
    const catalogue=evidence.originalOperations(actor);
    expect(catalogue.entries.map(r=>r.operationRef)).toEqual([streamPartial,incomplete,good,large]);
    const sha=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex'),row=f.attempts.row(a.id);
    const reported=catalogue.entries.find(r=>r.operationRef===good)?.command;
    expect(reported).toMatchObject({schema:1,originalOperationId:good,complete:true,
      source:{taskId:child.taskId,runId:child.runId,turnId:child.turnId,bindingId:child.bindingId,generation:1,driverId:'codex-app-server'},
      reported:{fieldProvenance:'codex-native-fields-v1',commandDigest:sha('ordinary fixture test'),cwdDigest:sha(f.dir),exitCode:0,outputDigest:sha('actual exit 0'),outputBytes:13},
      snapshotAuthority:'not-established',softwareVerdict:'not-established'});
    expect(JSON.stringify(reported)).not.toContain('ordinary fixture test');expect(JSON.stringify(reported)).not.toContain(f.dir);
    expect(catalogue.entries.find(r=>r.operationRef===large)?.command).toBeUndefined(); // listing avoids external full-body reads
    expect(authority.commandObservation(actor,row,large)).toMatchObject({complete:true,reported:{exitCode:17,outputDigest:sha('x'.repeat(1100000)+'EXACT FINAL BYTE MARKER')},softwareVerdict:'not-established'});
    for(const ref of [streamPartial,incomplete])expect(authority.commandObservation(actor,row,ref)).toMatchObject({complete:false,reported:{outputDigest:null,outputBytes:null},softwareVerdict:'not-established'});
    expect(()=>authority.commandObservation({...actor,turnId:randomUUID()},row,good)).toThrow();
    expect(()=>authority.commandObservation({...actor,memberId:f.reviewer.id},row,good)).toThrow('成员');
    const legacy=operation('original-legacy',0,'original legacy output',{}, {nativeCommandFields:undefined}),malformed=operation('bad-native-command-shape',0,'not a software verdict',{command:{display:'coerced'}});
    expect(authority.resolve(actor,row,legacy)).toMatchObject({observations:[{kind:'other',status:'pass',target:null}]});
    expect(authority.commandObservation(actor,row,legacy)).toMatchObject({reported:{fieldProvenance:'legacy-projection',commandDigest:null,cwdDigest:null,exitCode:null},softwareVerdict:'not-established'});
    expect(authority.commandObservation(actor,row,malformed)).toMatchObject({reported:{fieldProvenance:'codex-native-fields-v1',commandDigest:null},softwareVerdict:'not-established'});
    const negative=evidence.register(f.source(child),{attemptId:a.id,operationRef:large});
    const positive=evidence.register(f.source(child),{attemptId:a.id,operationRef:good});
    const partial=evidence.register(f.source(child),{attemptId:a.id,operationRef:incomplete});
    const stream=evidence.register(f.source(child),{attemptId:a.id,operationRef:streamPartial});
    expect(negative.proof).toMatchObject({fullOutput:{complete:true},observations:[{kind:'other',status:'fail',target:null}]});
    expect(positive.proof).toMatchObject({fullOutput:{complete:true},observations:[{kind:'other',status:'pass',target:null}]});
    expect(reported).toMatchObject({originalDigest:positive.proof.originalDigest,bodyDigest:positive.proof.fullOutput!.digest});
    expect(partial.proof).toMatchObject({fullOutput:{complete:false},observations:[{kind:'other',status:'unknown',target:null}]});
    expect(stream.proof).toMatchObject({fullOutput:{complete:false},observations:[{kind:'other',status:'unknown',target:null}]});
    expect(evidence.currentEvidence(f.runId,positive.id)).toEqual(positive);
    expect(evidence.register(f.source(child),{attemptId:a.id,operationRef:good}).id).toBe(positive.id);
    expect(()=>authority.resolve({...actor,turnId:randomUUID()},f.attempts.row(a.id),good)).toThrow();
    expect(()=>authority.resolve({...actor,memberId:f.reviewer.id},f.attempts.row(a.id),good)).toThrow('成员');
    const missing=join(f.root,'native-receipts',child.taskId,large.slice('m14-item:'.length)+'.r1.json');
    expect(JSON.parse(actualStore.readItemBody(child.taskId,large.slice('m14-item:'.length))!.text).output).toContain('EXACT FINAL BYTE MARKER');
    const bytes=actualStore.readItemBody(child.taskId,large.slice('m14-item:'.length))!.text;
    writeFileSync(missing,bytes.replace('EXACT FINAL BYTE MARKER','DIFFERENT ORIGINAL BODY'));
    expect(()=>evidence.currentEvidence(f.runId,negative.id)).toThrow('原件');
    expect(()=>authority.commandObservation(actor,row,large)).toThrow();
    writeFileSync(missing,bytes);
    expect(evidence.currentEvidence(f.runId,negative.id)).toEqual(negative);
    // A final prose/successful transport cannot supply the validation key
    // required by the contract, or any professional dimension/target.
    actualStore.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:plain',type:'assistant_message',payload:{text:'everything passed'},terminalState:'completed'});
    f.store.endTurn(child.turnId,'completed');f.attempts.settleTerminal(a.id);
    expect(f.quality.nodeGate(f.runId,'one').status).not.toBe('PASS');
    expect(artifact.ref).toBeDefined();
  });
});

describe('DEV13 positive original pre-issue terminal and bounded safe retry',()=>{
  it.each(['TIMEOUT','REJECTED','UNSUPPORTED','OPEN_FAILED'])('A036 never-issued %s settles only after exact budget and drain; only safe transient can reuse original child once',(code)=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),owner='controlled-local-pre-issue',queue=new DirectoryQueue(f.store);
    const budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store)),resources:AdmissionResourceAuthority={
      inspect:()=>({ready:true,proof:{kind:'private-documents',actualQueueId:null,resourceIdentity:null,evidenceId:'controlled-scope',evidenceDigest:botCanonicalDigest('controlled isolated test scope')}}),
      verifyCurrent:()=>true,resolveDrain:(_input,_p,_r,receiptId)=>({originalReceiptId:receiptId,originalDigest:botCanonicalDigest(receiptId),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true,actualQueueReleased:true}),
    };
    const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,resources),life=new M14AttemptLifecycleAuthority(f.store,queue,admissions);
    f.authority.lifecycle=life;
    const actor={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    expect(f.attempts.beginDispatch(actor,a.id).mayIssueNative).toBe(true);
    const taskId=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,parentTaskId:f.actor.taskId,title:'Private fixture accepted but not issued',selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
    const delegationId=randomUUID(),firstAgentAttempt=randomUUID(),request=f.attempts.row(a.id);
    const first=f.store.acceptTurn({taskId,clientInputId:'delegate-'+firstAgentAttempt,text:'Current authorized contract',sourceKind:'delegation'}).turn;
    f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'queued',?,?)")
      .run(delegationId,f.actor.taskId,taskId,f.actor.runId,JSON.stringify({managed:true}),request.request_key,'2026-12-07','2026-12-07');
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,1,'initial',?,?,?)")
      .run(firstAgentAttempt,delegationId,JSON.stringify({sourceKind:'delegation'}),first.turn_id,'2026-12-07');
    expect(f.attempts.reconcileDelegation(a.id).state).toBe('dispatched');
    const settle=(attemptId:string,agentAttemptId:string,turnId:string,failure:string)=>{
      const claim=admissions.tryClaim(taskId,turnId);expect(claim.granted).toBe(true);
      // Source is the actual M14 accepted terminal API, before dispatch or any
      // native run exists; the resource drain is a controlled fixture proof.
      f.store.endTurn(turnId,'failed',failure);
      const terminal=originalM14TurnTerminal(f.store,taskId,turnId)!;
      expect(terminal.turn).toMatchObject({run_id:null,native_turn_id:null,started_at:null,status:'failed',error_code:failure});
      expect(()=>f.attempts.settleTerminal(attemptId)).toThrow('排空');
      expect(budget.settle(claim.admission!.budgetOperationId!,terminal.receiptId).state).toBe('cancelled');
      expect(()=>f.attempts.settleTerminal(attemptId)).toThrow('排空');
      admissions.release(taskId,turnId,terminal.receiptId);
      const result=f.attempts.settleTerminal(attemptId);
      expect(result).toMatchObject({state:'failed',actual:{taskId,attemptId:agentAttemptId,turnId,runId:null}});
      expect(life.authorizeSafeTransientRetry(f.attempts.row(attemptId),'transient-retry')).toBe(false); // original result not notified
      f.db.prepare("UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?").run('2026-12-07',agentAttemptId);
      f.db.prepare("UPDATE agent_delegations SET delivery_state='failed',result_revision=result_revision+1 WHERE delegation_id=?").run(delegationId);
      return terminal;
    };
    settle(a.id,firstAgentAttempt,first.turn_id,code);
    const sameInput=f.input('one');
    expect(life.authorizeSafeTransientRetry(f.attempts.row(a.id),'transient-retry')).toBe(code==='TIMEOUT');
    expect(f.attempts.safeTransientRetryInput(a.id)).toEqual(code==='TIMEOUT'?{...sameInput,previousId:a.id,reason:'transient-retry'}:null);
    if(code!=='TIMEOUT'){
      expect(()=>f.attempts.reserveReattempt(actor,sameInput,a.id,'transient-retry')).toThrow('安全');
      expect(f.attempts.listInternal(f.runId)).toHaveLength(1);return;
    }
    expect(()=>f.attempts.reserveReattempt(actor,{...sameInput,instruction:'Changed intent'},a.id,'transient-retry')).toThrow('相同输入');
    const next=f.attempts.reserveReattempt(actor,sameInput,a.id,'transient-retry');
    expect(next).toMatchObject({reason:'transient-retry',previousAttemptId:a.id,ordinal:2});
    expect(next.requestKey).not.toBe(a.requestKey);
    expect(f.attempts.beginDispatch(actor,next.id).mayIssueNative).toBe(true);
    const retryAgentAttempt=randomUUID(),retry=f.store.acceptTurn({taskId,clientInputId:'delegate-'+retryAgentAttempt,text:'Current authorized contract',sourceKind:'delegation'}).turn;
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,2,'rework',?,?,?)")
      .run(retryAgentAttempt,delegationId,JSON.stringify({sourceKind:'delegation',requestKey:next.requestKey,sourceTaskId:actor.taskId,parentRunId:actor.runId,parentTurnId:actor.turnId,text:'Current authorized contract'}),retry.turn_id,'2026-12-07');
    expect(f.attempts.reconcileDelegation(next.id)).toMatchObject({state:'dispatched',actual:{taskId,delegationId,attemptId:retryAgentAttempt}});
    settle(next.id,retryAgentAttempt,retry.turn_id,'EXITED');
    expect(f.attempts.safeTransientRetryInput(next.id)).toBeNull();
    expect(()=>f.attempts.reserveReattempt(actor,sameInput,next.id,'transient-retry')).toThrow('最多自动重试一次');
    expect(f.attempts.listInternal(f.runId)).toHaveLength(2);
    expect(budget.summary(f.work.id)).toMatchObject({usedManagedTurns:0,reservedManagedTurns:0,unknownOperations:0});
  });
});

describe('A060 original accepted wake preserves common member queue after actual explicit user decision',()=>{
  function a060RunOriginal(originalReady=true){
    const f=admissionFixture(),budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store));
    const selection=f.store.task(f.actor.taskId)!;expect(f.store.updateSelection(f.actor.taskId,{model:'sample',effort:'high'},selection.selection_revision).ok).toBe(true);
    const accepted=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:randomUUID(),text:'Original accepted, never crossed native issue',sourceKind:'system'}).turn;
    const turn=f.store.inputForTurn(accepted.turn_id)!;
    f.policies.set(f.actor.taskId,{kind:'private-documents',ready:true});
    const initial=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,budget,'fixture-old-host',f.resource,()=>timestamp);
    const original=initial.tryClaim(f.actor.taskId,turn.turn_id);expect(original.granted).toBe(true);
    const later=f.pending(f.makeWork(),f.leader);
    const pending=initial.tryClaim(later.taskId,later.turnId);expect(pending.granted).toBe(false);expect(pending.admission!.sequence).toBeGreaterThan(original.admission!.sequence);
    const newerOrder=Number(f.db.prepare('SELECT sequence FROM bot_member_queue_order WHERE work_admission_id=?').pluck().get(pending.admission!.id));
    const restored=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,budget,'fixture-successor',f.resource,()=>timestamp);
    const control=new BotWorkControl(f.works,f.plans,restored,f.quality,{canContinue:()=>({ready:true,proof:{receiptId:'controlled-explicit-continuation',digest:'c'.repeat(64)}}),verifyCancellation:()=>null,verifyDelivery:()=>null},()=>timestamp);
    expect(control.recoverAtStartup()).toEqual({unknown:1,waiting:1});
    const proof=originalM14NeverIssued(f.store,turn.task_id,turn.turn_id)!;expect(proof.turn.input_ref).toBe(turn.input_ref);
    const op=original.admission!.budgetOperationId!;expect(budget.settle(op,proof.receiptId).state).toBe('cancelled');
    expect(restored.release(turn.task_id,turn.turn_id,proof.receiptId).state).toBe('released');
    expect(restored.tryClaim(turn.task_id,turn.turn_id).granted).toBe(false);
    expect(restored.hasEarlierReady(f.leader.id,newerOrder)).toBe(false);
    f.policies.set(f.actor.taskId,{kind:'private-documents',ready:originalReady});
    const current=f.plans.hostRun(f.runId).run;
    const decision={projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId,clientRequestId:'fifo-original-continue',expectedVersion:current.version,action:'continue',reason:'Explicit continuation of original proven non-issued work'};
    const receipt=control.decide(decision);
    return {f,budget,turn,original,later,pending,newerOrder,restored,proof,op,control,decision,receipt};
  }
  it('an earlier ready rearm must be visible to the ordinary group queue before the old task is kicked',()=>{
    const {f,newerOrder,restored}=a060RunOriginal();
    expect(restored.hasEarlierReady(f.leader.id,newerOrder)).toBe(true);
  });
  it('another ready Work must not steal the slot before the proven original rearm is demanded',()=>{
    const {f,budget,turn,original,later,restored,op}=a060RunOriginal();
    const laterClaim=restored.tryClaim(later.taskId,later.turnId);expect(laterClaim.granted).toBe(false);
    const resumed=restored.tryClaim(turn.task_id,turn.turn_id);
    expect(resumed).toMatchObject({granted:true,admission:{id:original.admission!.id,sequence:original.admission!.sequence,budgetOperationId:op,state:'claimed'}});
    expect(budget.summary(f.work.id).operations).toHaveLength(1);
    expect(f.store.inputForTurn(turn.turn_id)?.input_ref).toBe(turn.input_ref);
  });
  it('A060 wakes only the exact current rearmed input and durable local continue, without changing queue or budget',()=>{
    const {f,budget,turn,restored,later,receipt,control,decision}=a060RunOriginal();
    const before=restored.listForWork(f.work.id),beforeBudget=budget.summary(f.work.id);
    expect(restored.canWakeRearmedOriginal(turn.task_id,turn.turn_id,receipt.id)).toBe(true);
    expect(restored.canWakeRearmedOriginal(turn.task_id,turn.turn_id,randomUUID())).toBe(false);
    expect(restored.canWakeRearmedOriginal(later.taskId,later.turnId,receipt.id)).toBe(false);
    expect(restored.canWakeRearmedOriginal(turn.task_id,later.turnId,receipt.id)).toBe(false);
    expect(restored.listForWork(f.work.id)).toEqual(before);expect(budget.summary(f.work.id)).toEqual(beforeBudget);
    control.decide({...decision,clientRequestId:'later-pause-original',expectedVersion:receipt.version,action:'pause',reason:'Keep the original paused'});
    expect(restored.canWakeRearmedOriginal(turn.task_id,turn.turn_id,receipt.id)).toBe(false);
  });
  it('requeue and replay preserve the original key without reserving an unready request or blocking another ready member use',()=>{
    const {f,budget,turn,original,later,newerOrder,restored,op,control,decision,receipt}=a060RunOriginal(false);
    expect(restored.listForWork(f.work.id)).toMatchObject([{id:original.admission!.id,sequence:original.admission!.sequence,state:'queued',budgetOperationId:null}]);
    expect(budget.summary(f.work.id).operations).toMatchObject([{id:op,state:'cancelled'}]);
    expect(budget.summary(f.work.id).reservedManagedTurns).toBe(0);
    expect(control.decide(decision)).toEqual(receipt);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='member-admission-rearmed-original' AND causation_id=?").pluck().get(original.admission!.id)).toBe(1);
    expect(restored.hasEarlierReady(f.leader.id,newerOrder)).toBe(false);
    expect(restored.tryClaim(later.taskId,later.turnId).granted).toBe(true);
    expect(restored.tryClaim(turn.task_id,turn.turn_id).granted).toBe(false);
  });
});

it('A088 persisted real Work actor cannot be opened through the lower ordinary native run service',async()=>{
  const f=fixture();let attempted=0;
  const runs=new AgentRunService({store:f.store,drivers:new Map([['codex-app-server',{id:'codex-app-server',command:'fixture-only',create:()=>{attempted++;throw Error('ordinary driver should never be constructed');}}]]),
    processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'plain-old-host',pid:process.pid,startedAt:null}});
  const before=Number(f.db.prepare('SELECT count(*) FROM capability_runs').pluck().get());
  await expect(runs.open({taskId:f.actor.taskId,driverId:'codex-app-server',profileId:'profile',executable:{path:'/not-executed',version:'0.169.0'},
    cwd:f.dir,env:{},stateRoot:f.root,compatibility:{},tier:'ask'})).rejects.toThrow('原任务不能以普通原生配置打开');
  expect(attempted).toBe(0);expect(f.db.prepare('SELECT count(*) FROM capability_runs').pluck().get()).toBe(before);
});


describe('DEV33 deterministic document Work facts (real host storage; controlled M14/native carrier)',()=>{
  it('R07/R08: independent frozen document observation can reject a version that passed its separate author validation, and rework the same original tasks',()=>{
    const f=executionFixture({documentFlow:true,independentDocumentFlow:true}),lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    const authorValidation=(id:string,actor:ReturnType<typeof f.childFor>)=>{
      const proof=f.documentEvidence.verify(f.source(actor),{attemptId:id,clientRequestId:'own-check',kind:'validation',validationKey:'check'});
      expect(proof.proof.observations[0].status).toBe('pass');
      return f.evidence.register(f.source(actor),{attemptId:id,operationRef:proof.operationRef});
    };
    const a=f.reserve('one'),author=f.childFor(a.id,f.author),v1=f.artifacts.submit(f.source(author),{attemptId:a.id,outputKey:'out',clientRequestId:'wrong-content',sections:{...f.sections('generic'),result:'Incorrect fixture value'},gitCandidate:null});
    expect(f.attempts.handoffForUser(f.runId,a.id).markdown).not.toContain('原独立文档核对合同');
    authorValidation(a.id,author);expect(f.finish(a.id,author).status).toBe('WAITING');
    const b=f.reserve('review'),reviewer=f.childFor(b.id,f.reviewer),report=f.publish(b.id,reviewer,'report','review');
    expect(f.attempts.handoffForUser(f.runId,b.id).markdown).toContain('原独立文档核对合同');
    expect(f.attempts.handoffForUser(f.runId,b.id).markdown).toContain('Actual fixture text for result');
    const check={attemptId:b.id,clientRequestId:'fact-original',kind:'review',target:v1.ref,binding:f.binding,dimension:'准确事实'};
    const negative=f.documentEvidence.verify(f.source(reviewer),check);
    expect(negative.proof.observations).toMatchObject([{kind:'review-observation',key:'准确事实',target:v1.ref,status:'fail'}]);
    const evidence=f.evidence.register(f.source(reviewer),{attemptId:b.id,operationRef:negative.operationRef});
    authorValidation(b.id,reviewer);
    const reviewBase={attemptId:b.id,clientRequestId:'first-review',target:v1.ref,binding:f.binding,report:report.ref};
    expect(()=>f.quality.submitReview(f.source(reviewer),{...reviewBase,dimensions:[{name:'准确事实',verdict:'PASS',evidenceIds:[evidence.id],findings:[]}]})).toThrow();
    const fail=f.quality.submitReview(f.source(reviewer),{...reviewBase,dimensions:[{name:'准确事实',verdict:'FAIL',evidenceIds:[evidence.id],findings:[{id:'FACT1',location:'result',description:'Fixture result is not the frozen required literal'}]}]});
    expect(fail.verdict).toBe('FAIL');f.finish(b.id,reviewer);expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');
    expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);expect(()=>f.reserve('after')).toThrow('前置');
    const next=f.attempts.reserveReattempt(lead,f.input('one','Correct the exact failed document fact'),a.id,'business-rework'),sameAuthor=f.childFor(next.id,f.author,author),v2=f.publish(next.id,sameAuthor);
    expect(sameAuthor.taskId).toBe(author.taskId);expect(sameAuthor.bindingId).toBe(author.bindingId);expect(v2.ref.ordinal).toBe(2);
    authorValidation(next.id,sameAuthor);f.finish(next.id,sameAuthor);
    const reviewNext=f.attempts.reserveReattempt(lead,f.input('review','Review the corrected exact version'),b.id,'business-rework'),sameReviewer=f.childFor(reviewNext.id,f.reviewer,reviewer);
    expect(sameReviewer.taskId).toBe(reviewer.taskId);expect(sameReviewer.bindingId).toBe(reviewer.bindingId);
    const report2=f.publish(reviewNext.id,sameReviewer,'report','review');
    expect(()=>f.documentEvidence.verify(f.source(sameReviewer),{...check,attemptId:reviewNext.id,clientRequestId:'old-v1'})).toThrow();
    const positive=f.documentEvidence.verify(f.source(sameReviewer),{...check,attemptId:reviewNext.id,target:v2.ref,clientRequestId:'new-v2'});
    expect(positive.proof.observations).toMatchObject([{kind:'review-observation',target:v2.ref,status:'pass'}]);
    const evidence2=f.evidence.register(f.source(sameReviewer),{attemptId:reviewNext.id,operationRef:positive.operationRef});authorValidation(reviewNext.id,sameReviewer);
    const pass=f.quality.submitReview(f.source(sameReviewer),{...reviewBase,attemptId:reviewNext.id,clientRequestId:'second-review',target:v2.ref,report:report2.ref,
      dimensions:[{name:'准确事实',verdict:'PASS',evidenceIds:[evidence2.id],findings:[]}]});
    expect(pass.verdict).toBe('PASS');f.finish(reviewNext.id,sameReviewer);
    expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');expect(f.repo.exact(f.runId,v1.ref).markdown).toContain('Incorrect fixture value');
    expect(f.quality.recordedReviewsForArtifact(f.runId,v1.ref).map(x=>[x.id,x.verdict])).toEqual([[fail.id,'FAIL']]);
    expect(f.quality.recordedReviewsForArtifact(f.runId,v2.ref).map(x=>[x.id,x.verdict])).toEqual([[pass.id,'PASS']]);
    const c=f.reserve('after'),worker=f.childFor(c.id,f.tester);expect(c.inputs.some(i=>i.kind==='artifact'&&i.artifact.versionId===v2.ref.versionId)).toBe(true);
    f.publish(c.id,worker);authorValidation(c.id,worker);f.finish(c.id,worker);expect(f.quality.deliveryReadiness(f.runId).ready).toBe(true);
  });
  it('derives the exact selected current node contract from the actual coordinator without trusting a model-copied digest',()=>{
    const f=executionFixture({documentFlow:true}),source={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    const actor=f.actors.resolve(source),intent={node:{itemId:'one'},instruction:'Use exact current authorized document contract'};
    const expected=f.input('one',intent.instruction);
    expect(resolveCurrentAttemptRequest(actor,f.plans,intent)).toEqual(expected);
    const original=resolveCurrentAttemptRequest(actor,f.plans,{...expected,node:intent.node});
    expect(original).toEqual(expected);
    const wrong={...expected,node:intent.node,contractDigest:'f'.repeat(64)};
    expect(()=>resolveCurrentAttemptRequest(actor,f.plans,wrong)).toThrow('当前准确合同');
    expect(()=>resolveCurrentAttemptRequest(actor,f.plans,{...intent,workRunId:randomUUID()})).toThrow('实际正式 Work');
    expect(()=>resolveCurrentAttemptRequest(actor,f.plans,{...intent,node:{itemId:'does-not-exist'}})).toThrow();
    expect(f.attempts.listInternal(f.runId)).toHaveLength(0);
    const a=f.attempts.reserve(source,resolveCurrentAttemptRequest(actor,f.plans,intent));
    expect(f.attempts.reserve(source,original)).toEqual(a);
    expect(()=>f.attempts.reserve(source,resolveCurrentAttemptRequest(actor,f.plans,{...intent,instruction:'different original intent'}))).toThrow('异意图');
    expect(f.attempts.listInternal(f.runId)).toHaveLength(1);
    expect(f.attempts.row(a.id).contract_digest).toBe(expected.contractDigest);
  });
  it('uses current sealed actual bytes and separate original independent reviewer receipts; completion never supplies a gate by itself',()=>{
    const f=executionFixture({documentFlow:true}),a=f.reserve('one'),author=f.childFor(a.id,f.author),art=f.publish(a.id,author);
    const first={attemptId:a.id,clientRequestId:'verify-original',kind:'validation',validationKey:'check'};
    const op=f.documentEvidence.verify(f.source(author),first);
    expect(op.proof.observations).toMatchObject([{kind:'validation',key:'check',target:art.ref,status:'pass'}]);
    expect(f.documentEvidence.verify(f.source(author),first)).toEqual({...op,duplicate:true});
    expect(f.documentEvidence.receipt(f.source(author),a.id,first.clientRequestId)).toEqual({operationRef:op.operationRef,proof:op.proof});
    expect(f.documentEvidence.receipt(f.source(author),a.id,'not-an-operation')).toBeNull();
    expect(()=>f.documentEvidence.verify(f.source(author),{...first,validationKey:'other'})).toThrow('其他实际意图');
    expect(()=>f.documentEvidence.verify(f.source(author),{...first,clientRequestId:'unapproved',validationKey:'other'})).toThrow('冻结验证');
    expect(()=>f.documentEvidence.verify(f.source(author),{...first,clientRequestId:'unsupported',text:'caller expected'})).toThrow();
    const validation=f.evidence.register(f.source(author),{attemptId:a.id,operationRef:op.operationRef});
    expect(f.evidence.currentEvidence(f.runId,validation.id).proof).toEqual(op.proof);
    f.finish(a.id,author);expect(f.quality.artifactGates(f.runId,art.ref)[0].status).not.toBe('PASS');
    const b=f.reserve('review'),reviewer=f.childFor(b.id,f.reviewer),report=f.publish(b.id,reviewer,'report','review');
    const reviewInput={attemptId:b.id,clientRequestId:'review-original-check',kind:'review',target:art.ref,binding:f.binding,dimension:'check'};
    const independent=f.documentEvidence.verify(f.source(reviewer),reviewInput);
    expect(independent.operationRef).not.toBe(op.operationRef);expect(independent.proof.observations).toMatchObject([{kind:'review-observation',key:'check',target:art.ref,status:'pass'}]);
    expect(()=>f.documentEvidence.verify(f.source(reviewer),{...reviewInput,clientRequestId:'wrong',target:report.ref})).toThrow();
    const inspected=f.evidence.register(f.source(reviewer),{attemptId:b.id,operationRef:independent.operationRef});
    const own=f.documentEvidence.verify(f.source(reviewer),{attemptId:b.id,clientRequestId:'report-check',kind:'validation',validationKey:'check'});
    f.evidence.register(f.source(reviewer),{attemptId:b.id,operationRef:own.operationRef});
    const rev=f.quality.submitReview(f.source(reviewer),{attemptId:b.id,clientRequestId:'submit-review',target:art.ref,binding:f.binding,report:report.ref,dimensions:[{name:'check',verdict:'PASS',evidenceIds:[inspected.id],findings:[]}]});
    expect(rev.verdict).toBe('PASS');f.finish(b.id,reviewer);
    expect(f.quality.artifactGates(f.runId,art.ref)[0].status).toBe('PASS');
    const c=f.reserve('after'),worker=f.childFor(c.id,f.tester);f.publish(c.id,worker);
    const final=f.documentEvidence.verify(f.source(worker),{attemptId:c.id,clientRequestId:'final-check',kind:'validation',validationKey:'check'});
    f.evidence.register(f.source(worker),{attemptId:c.id,operationRef:final.operationRef});f.finish(c.id,worker);
    expect(f.quality.deliveryReadiness(f.runId).ready).toBe(true);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='document-validation-executed'").pluck().get()).toBe(4);
  });
  it('actual wrong document bytes yield FAIL, and an ambiguous duplicate template heading cannot pass',()=>{
    const f=executionFixture({documentFlow:true,withReview:false}),a=f.reserve('one'),author=f.childFor(a.id,f.author);
    const doc=f.artifacts.submit(f.source(author),{attemptId:a.id,clientRequestId:'real-wrong',outputKey:'out',sections:{...f.sections('generic'),result:'Unexpected actual text'},gitCandidate:null});
    const input={attemptId:a.id,clientRequestId:'wrong-test',kind:'validation',validationKey:'check'},op=f.documentEvidence.verify(f.source(author),input);
    expect(op.proof.observations[0]).toMatchObject({kind:'validation',target:doc.ref,status:'fail'});
    f.evidence.register(f.source(author),{attemptId:a.id,operationRef:op.operationRef});f.finish(a.id,author);
    expect(f.quality.nodeGate(f.runId,'one').status).toBe('FAIL');expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
    const rendered=renderArtifact('generic',{fixture:true},{...f.sections('generic'),result:'Actual fixture text for result\n\n## 成果及准确引用\n\nActual fixture text for result'});
    expect(observeDocumentText({template:rendered.template,markdown:rendered.bytes.toString('utf8')},{kind:'section-text',outputKey:'out',section:'result',match:'contains',text:'Actual fixture text for result'})).toMatchObject({status:'fail',actual:null});
    const exact=renderArtifact('generic',{fixture:true},{...f.sections('generic'),result:' Actual fixture text for result '});
    expect(observeDocumentText({template:exact.template,markdown:exact.bytes.toString('utf8')},{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Actual fixture text for result'})).toMatchObject({status:'fail',actual:' Actual fixture text for result '});
  });
  it('lead private root is one durable exact member/task identity; replaced physical root is rejected without repair or adoption',()=>{
    const f=fixture(),base=join(realpathSync(f.root),'private-lead'),service=new BotPrivateLeadWorkspace(base,f.store,()=>timestamp);
    const owner={workId:f.work.id,taskId:randomUUID(),memberId:f.leader.id,revisionId:f.leader.revision.id};
    const first=f.store.tx(()=>service.prepare(owner,[]));expect(first.path).toBe(join(base,owner.taskId));
    expect(f.store.tx(()=>service.prepare(owner,[]))).toEqual(first);
    expect(()=>f.store.tx(()=>service.prepare({...owner,taskId:randomUUID()},[]))).toThrow('原负责人工作归属');
    renameSync(first.path,first.path+'.original');mkdirSync(first.path,{mode:0o700});
    expect(()=>service.current(owner)).toThrow('已被替换');
    expect(existsSync(first.path+'.original')).toBe(true);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='lead-private-workspace-created'").pluck().get()).toBe(1);
  });
});


// Controlled native boundary: real host ledgers and sealed text, no actual driver or provider.
describe('A005 single original private document completion',()=>{
  it.each([
    {mode:'live',artifactType:'document',notices:1}, {mode:'live-markdown',artifactType:'text/markdown',notices:1},
    {mode:'live-domain-label',artifactType:'desk-placard',notices:1},
    {mode:'recovered',artifactType:'text/markdown',notices:0}, {mode:'paused',artifactType:'text/markdown',notices:0},
    {mode:'missing-qualification',artifactType:'text/markdown',notices:0}, {mode:'wrong-policy',artifactType:'text/markdown',notices:0}, {mode:'unknown',artifactType:'text/markdown',notices:0},
  ])('preserves the original delivery gate and notice count in $mode',async({mode,artifactType,notices})=>{
    const f=executionFixture({documentFlow:true,withReview:false,singleLead:true,singleLeadPolicy:mode!=='wrong-policy',singleLeadArtifactType:artifactType});
    expect(f.team.members).toHaveLength(1);expect(f.team.leadInstanceId).toBe(f.leader.id);
    expect(f.leader.revision.review.kind).toBe('none');expect(f.team.ruleRevision.rules.rules).toHaveLength(0);
    const hostRun=f.plans.hostRun(f.runId),node=f.plans.hostNode(f.runId,'one').node;
    expect(hostRun.nodes).toHaveLength(1);expect(node.row.instance_id).toBe(f.leader.id);expect(node.contract.task.outputs[0]).toMatchObject({artifactType,template:{kind:'generic',version:1}});
    expect(node.contract.task.access).toEqual({mode:'write',policyRef:mode==='wrong-policy'?'fixture-only-policy-reference':'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]});expect(node.contract.task.methods).toEqual([]);expect(node.contract.task.validation[0].documentCheck?.match).toBe('equals');
    expect(hostRun.plan.document?.checks).toEqual([]);
    const taskId=f.actor.taskId,originalTask=f.store.task(taskId)!;
    const leadPin=new BotPrivateLeadWorkspace(join(realpathSync(f.root),'single-private-lead'),f.store,()=>timestamp);
    const leadOwner={workId:f.work.id,taskId,memberId:f.leader.id,revisionId:f.leader.revision.id};const claim=leadPin.current(leadOwner);
    expect(originalTask.cwd).toBe(claim.path);expect(originalTask.dir_id).toBeNull();expect(originalTask.cwd).not.toBe(f.dir);expect(readdirSync(f.dir)).toEqual([]);
    // Existing controlled preparation fixture has an accepted/sealed real Work. End its original preparation turn before formal execution;
    // continuation reuses the exact one original Task/native binding, never a new delegation or general project authority.
    f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,taskId,'stopped',null);
    const owner='fixture-only-direct-native-host',runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:owner,pid:process.pid,startedAt:null}});
    let nativeLaunchRequests=0,projectCommands=0;
    const tasks=new AgentTaskService({store:f.store,runs,resolveLaunch:async()=>{nativeLaunchRequests++;throw Error('Controlled fixture does not launch any native supplier');},profileDriver:()=> 'codex-app-server'});
    // Any future automatically queued follow-up must remain an original accepted system/notification turn in this test.
    // Its actual Native issue is not part of this U/I fixture and is denied by the managed boundary.
    const boundary:import('../agent/managed-work-boundary').ManagedWorkBoundary={isManagedTask:id=>f.actors.isManagedTask(id),isWorkOwnedTask:id=>f.actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false};
    tasks.attachManagedWork(boundary);
    const git=new GitWorkspaces({store:f.store,home:f.root,command:async()=>{projectCommands++;throw Error('No project commands in this fixture');}});
    const delegations=new DelegationService({store:f.store,runs,tasks,git,roots:()=>[],profile:()=>{throw Error('No external/native profile in this fixture');},profiles:()=>[],project:()=>({id:'project',name:'Synthetic only'})});
    delegations.attachManagedWork(boundary);
    const budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store));
    const resource=new M14BotResourceAuthority(f.store,delegations.queue,{
      inspect:(input,observed)=>{const actual=leadPin.current(leadOwner);return input.taskId===taskId&&input.memberId===f.leader.id&&input.workId===f.work.id&&input.workRunId===f.runId&&input.attemptId===null&&observed.cwd===actual.path?{ready:true,proof:{kind:'private-documents',id:'controlled-one-original-lead-private-docs',digest:botCanonicalDigest(actual),allowedIdentity:actual.identity,immutableInputs:true}}:{ready:false,reason:'Original direct private document scope mismatch'};},
      drain:(input,_proof,runId,receiptId)=>{const terminal=originalM14TurnTerminal(f.store,input.taskId,input.turnId);expect(input.taskId).toBe(taskId);expect(terminal?.receiptId).toBe(receiptId);expect(terminal?.turn.run_id).toBe(runId);expect(f.db.prepare('SELECT state FROM capability_runs WHERE run_id=?').pluck().get(runId)).toBe('stopped');expect(leadPin.current(leadOwner)).toEqual(claim);return {originalReceiptId:receiptId,originalDigest:terminal!.digest,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true,actualQueueReleased:true};},
    });
    const admissions=new BotAdmissionService(f.store,delegations.queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,resource),lifecycle=new M14AttemptLifecycleAuthority(f.store,delegations.queue,admissions);f.authority.lifecycle=lifecycle;
    const memoryAuthority=new BotMemoryRuntimeAuthority({actors:f.actors,runtime:{authorize:()=>false},plans:f.plans,artifacts:f.repo,attempts:f.attempts,evidence:f.evidence,quality:f.quality}),memory=new BotMemoryService(f.db,join(f.root,'private-synthetic-memory'),memoryAuthority,()=>timestamp);
    const nativeControl={canContinue:(runId:string)=>mode==='missing-qualification'||runId!==f.runId?{ready:false as const,reason:'controlled current qualification unavailable'}:{ready:true as const,proof:{receiptId:claim.receipt.id,digest:botCanonicalDigest({plan:hostRun.plan.digest,workspace:leadPin.current(leadOwner),qualification:'controlled document only'})}},verifyCancellation:()=>null,verifyDelivery:()=>null};
    const createRuntime=()=>{const runtime=new BotHostWorkRuntime({store:f.store,runs,tasks,delegations,plans:f.plans,admissions,attempts:f.attempts,budget,quality:f.quality,results:f.results,memory,memoryAuthority},nativeControl);
      const control=new BotWorkControl(f.works,f.plans,admissions,f.quality,runtime,()=>timestamp);runtime.attachControl(control);control.attachDecisionListener(r=>runtime.decision(r));return {runtime,control};};
    let {runtime,control}=createRuntime();
    try{
      const turn=f.store.acceptTurn({taskId,clientInputId:'original-formal-direct-document',text:'Read the exact sealed current document contract',sourceKind:'system'}).turn;
      const acquired=admissions.tryClaim(taskId,turn.turn_id);expect(acquired.granted).toBe(true);expect(acquired.admission?.input.attemptId).toBeNull();
      const nativeRunId=randomUUID(),generation=f.store.nextGeneration(f.actor.bindingId);
      f.store.insertRun({runId:nativeRunId,taskId,projectId:'project',driverId:'codex-app-server',bindingId:f.actor.bindingId,generation,owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest([f.runId,turn.turn_id])});
      // All PID/process fields are a controlled SQLite fixture only; no process or CLI is started. The original drain authority still verifies the real stored terminal identity.
      f.store.attachRunProcess(nativeRunId,taskId,1234,null);
      admissions.beforeNativeIssue(taskId,turn.turn_id,nativeRunId,{model:'sample',effort:'high',tier:'ask'});f.store.dispatchTurn(turn.turn_id,nativeRunId);f.store.startTurn(turn.turn_id,'fixture-original-direct-native-turn');
      const source={taskId,runId:nativeRunId,turnId:turn.turn_id},actor=f.actors.resolve(source),attempt=f.attempts.reserve(source,f.input('one','Exact authorized private document only'));
      expect(actor.memberId).toBe(f.leader.id);expect(actor.phase).toBe('accepted');expect(actor.nodeKey).toBeNull();
      expect(f.attempts.beginDispatch(source,attempt.id)).toMatchObject({direct:true,mayIssueNative:false,attempt:{state:'active',actual:{taskId,runId:nativeRunId,turnId:turn.turn_id,delegationId:null}}});
      expect(f.attempts.beginDispatch(source,attempt.id)).toMatchObject({direct:true,mayIssueNative:false});
      const doc=f.artifacts.submit(source,{attemptId:attempt.id,clientRequestId:'original-single-doc-output',outputKey:'out',sections:f.sections('generic'),gitCandidate:null});
      const verified=f.documentEvidence.verify(source,{attemptId:attempt.id,clientRequestId:'original-single-doc-self-validation',kind:'validation',validationKey:'check'});
      expect(verified.proof.observations).toMatchObject([{kind:'validation',key:'check',target:doc.ref,status:'pass'}]);
      const registered=f.evidence.register(source,{attemptId:attempt.id,operationRef:verified.operationRef});expect(f.evidence.currentEvidence(f.runId,registered.id).proof).toEqual(verified.proof);
      const opened=f.repo.exact(f.runId,doc.ref,true);expect(opened.markdown).toContain('Actual fixture text for result');expect(createHash('sha256').update(opened.markdown).digest('hex')).toBe(doc.ref.digest);
      expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);expect(f.quality.nodeGate(f.runId,'one').status).toBe('WAITING');
      expect(()=>runtime.requestDelivery(actor,'original-premature-delivery','Actual single document self validation')).toThrow('当前必要成果或复核/验收未完，不得交付');
      expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested'").pluck().get(f.runId)).toBe(0);
      expect(f.store.queuedTurns(taskId)).toHaveLength(0);const beforeCount=Number(f.db.prepare('SELECT COUNT(*) FROM agent_turns WHERE task_id=?').pluck().get(taskId));expect(beforeCount).toBe(2);
      // NOT a direct test call to settleTerminal or refreshNode: actual runtime subscriptions must reconcile original M14 terminal, budget + released admission, then current gate.
      f.store.upsertItem({taskId,runId:nativeRunId,turnId:turn.turn_id,nativeKey:'controlled-original-direct-reply',type:'assistant_message',payload:{text:'Private document completed; current validation evidence retained'},terminalState:'completed'});
      if(mode==='paused'){
        const decision=control.decide({...f.scope,workRunId:f.runId,clientRequestId:'original-user-pause',expectedVersion:f.plans.hostRun(f.runId).run.version,action:'pause',reason:'User pauses the original Work'});
        expect(decision.state).toBe('paused');
      }
      if(mode==='recovered')await runtime.close();
      const status=mode==='unknown'?'unknown':'completed';
      f.store.endTurn(turn.turn_id,status);f.store.finishRun(nativeRunId,taskId,'stopped',null);
      if(mode==='recovered'){({runtime,control}=createRuntime());runtime.reconcile(f.work.id);}
      const terminal=originalM14TurnTerminal(f.store,taskId,turn.turn_id)!;expect(terminal.turn.status).toBe(status);
      if(mode==='unknown'){
        for(let i=0;i<50&&f.attempts.row(attempt.id).state!=='unknown';i++)await new Promise(r=>setTimeout(r,5));
        expect(f.attempts.row(attempt.id).state).toBe('unknown');expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
        expect(f.store.queuedTurns(taskId)).toHaveLength(0);expect(f.db.prepare('SELECT COUNT(*) FROM agent_turns WHERE task_id=?').pluck().get(taskId)).toBe(beforeCount);expect(nativeLaunchRequests).toBe(0);expect(projectCommands).toBe(0);return;
      }
      for(let i=0;i<50&&!f.quality.deliveryReadiness(f.runId).ready;i++)await new Promise(r=>setTimeout(r,5));await new Promise(r=>setTimeout(r,20));
      runtime.reconcile(f.work.id);runtime.reconcile(f.work.id);
      const settled=f.attempts.row(attempt.id),gate=f.quality.nodeGate(f.runId,'one'),ready=f.quality.deliveryReadiness(f.runId),released=admissions.listForWork(f.work.id).find(a=>a.input.turnId===turn.turn_id)!;
      expect(settled.state).toBe('completed');expect(settled.settled_at).not.toBeNull();expect(lifecycle.terminal(settled,{task_id:taskId,run_id:nativeRunId,turn_id:turn.turn_id,status:'completed'})).toBe(true);expect(released.state).toBe('released');expect(released.drain?.originalReceiptId).toBe(terminal.receiptId);expect(gate.status).toBe('PASS');expect(ready.ready).toBe(true);expect(ready.artifacts.some(x=>x.artifact?.digest===doc.ref.digest)).toBe(true);expect(gate.validation.some(x=>x.evidenceIds.includes(registered.id)&&x.status==='PASS')).toBe(true);
      if(mode==='live'){
        const request={scope:{...f.scope,workRunId:f.runId},ref:doc.ref};
        const preview=f.repo.previewSource(request);
        expect(readFileSync(join(preview.root,preview.relativePath),'utf8')).toBe(opened.markdown);
        expect(()=>preview.authorize()).not.toThrow();
        expect(()=>f.repo.previewSource({...request,scope:{...request.scope,teamId:randomUUID()}})).toThrow('不属于此 Work');

        // The lead has no node on its binding. A different original turn
        // must still invalidate this direct attempt's preview grant.
        const setSourceTurn=f.db.prepare('UPDATE bot_execution_attempts SET source_turn_id=? WHERE id=?');
        setSourceTurn.run(f.actor.turnId,attempt.id);
        expect(()=>preview.authorize()).toThrow('原成果尝试与实际任务不符');
        expect(()=>f.repo.previewSource(request)).toThrow('原成果尝试与实际任务不符');
        setSourceTurn.run(turn.turn_id,attempt.id);
        expect(()=>preview.authorize()).toThrow('授权或物理身份已变化');
        expect(()=>f.repo.previewSource(request).authorize()).not.toThrow();
      }
      expect(f.db.prepare('SELECT state FROM bot_budget_operations WHERE id=?').pluck().get(released.budgetOperationId)).toBe('settled');
      const current=f.works.getWork(f.originScope),workEvents=f.db.prepare('SELECT seq,id,kind,authority,causation_id,payload_json FROM bot_work_events WHERE work_id=? ORDER BY seq').all(f.work.id) as {seq:number;id:string;kind:string;authority:string;causation_id:string;payload_json:string}[],agentTurns=f.db.prepare('SELECT turn_id,task_id,run_id,client_input_id,source_kind,status,input_ref FROM agent_turns WHERE task_id=? ORDER BY rowid').all(taskId) as {turn_id:string;task_id:string;run_id:string|null;client_input_id:string;source_kind:string;status:string;input_ref:string}[];
      const follow=agentTurns.filter(t=>![f.actor.turnId,turn.turn_id].includes(t.turn_id));
      expect(f.db.prepare('SELECT COUNT(*) FROM bot_work_runs WHERE work_id=?').pluck().get(f.work.id)).toBe(1);expect(f.db.prepare("SELECT COUNT(*) FROM tasks WHERE project_id='project'").pluck().get()).toBe(1);expect(f.db.prepare('SELECT COUNT(*) FROM agent_delegations').pluck().get()).toBe(0);expect(f.attempts.listInternal(f.runId)).toHaveLength(1);expect(f.db.prepare('SELECT COUNT(*) FROM bot_review_receipts').pluck().get()).toBe(0);expect(readdirSync(f.dir)).toEqual([]);expect(projectCommands).toBe(0);expect(nativeLaunchRequests).toBe(0);
      expect(follow).toHaveLength(notices);
      if(notices){
        expect(['system','notification']).toContain(follow[0].source_kind);expect(follow[0].task_id).toBe(taskId);expect(follow[0].status).toBe('accepted');expect(follow[0].run_id).toBeNull();
        const linkage=follow[0].client_input_id+' '+follow[0].input_ref;
        expect(linkage.includes(turn.turn_id)||linkage.includes(terminal.receiptId)||linkage.includes(attempt.id)).toBe(true);
      }
      expect(workEvents.filter(e=>e.kind==='work-delivery-requested')).toHaveLength(0);
      expect(current.run?.state).not.toBe('delivered'); // actual new original follow-up has not issued/terminated in this fixture
    }finally{await runtime.close();await delegations.close();await runs.closeAll();}
  });
});

describe('M17 A036 original committed delegation result wake',()=>{
  it('reconciles the exact managed Work after the durable result notification, not an unrelated or rolled-back notification',async()=>{
    const f=executionFixture({withReview:false}),attempt=f.reserve('one'),parent=f.actor.taskId;
    expect(f.attempts.beginDispatch({taskId:parent,runId:f.actor.runId,turnId:f.actor.turnId},attempt.id).mayIssueNative).toBe(true);
    const selection={driverId:'codex-app-server' as const,profileId:'profile',model:'sample',effort:'high',tier:'ask' as const};
    const createChild=(managed:boolean,requestKey:string)=>{
      const taskId=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,parentTaskId:parent,title:'Local receipt fixture',selection});
      const delegationId=randomUUID(),agentAttemptId=randomUUID(),turn=f.store.acceptTurn({taskId,clientInputId:'delegate-'+agentAttemptId,text:'Original local receipt fixture',sourceKind:'delegation'}).turn;
      f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'running',?,?)")
        .run(delegationId,parent,taskId,f.actor.runId,JSON.stringify({managed}),requestKey,'2026-12-07','2026-12-07');
      f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,1,'initial',?,?,?)")
        .run(agentAttemptId,delegationId,'{}',turn.turn_id,'2026-12-07');
      return {taskId,delegationId,agentAttemptId,turn};
    };
    const original=createChild(true,attempt.requestKey);
    expect(f.attempts.reconcileDelegation(attempt.id).actual.taskId).toBe(original.taskId);
    f.store.endTurn(original.turn.turn_id,'failed','TIMEOUT');
    // An ordinary/unbound child is not a managed Work, even if its parent
    // still has a historical Work binding when its result is delivered.
    const ordinary=createChild(false,'ordinary-receipt-fixture');
    f.store.endTurn(ordinary.turn.turn_id,'failed','TIMEOUT');
    const unrelated=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,title:'Unrelated local notification',selection});
    const seen:string[]=[];
    class WakeObserver extends BotHostWorkRuntime {
      override reconcile(workId:string){seen.push(workId);}
    }
    // The unit tests routing; the full actual M14/Host result-accounting
    // integration is independently exercised by the A036 retry fixture.
    const runtime=new WakeObserver({store:f.store} as ConstructorParameters<typeof BotHostWorkRuntime>[0]);
    const commit=(c:typeof original,rollback=false)=>f.store.tx(()=>{
      f.db.prepare('UPDATE agent_delegations SET result_revision=1,delivery_state=? WHERE delegation_id=?').run('failed',c.delegationId);
      f.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07',c.agentAttemptId);
      f.store.addHostItem(parent,null,'notification',{sourceKind:'child_result',delegationId:c.delegationId,childTaskId:c.taskId,attemptId:c.agentAttemptId,status:'failed',summary:'Original local terminal',sourceItemIds:[],commits:null,title:'Local receipt fixture'});
      const notification=f.store.acceptTurn({taskId:parent,clientInputId:'result-'+c.agentAttemptId,text:'Original local result notification',sourceKind:'notification'});
      if(rollback)throw Error('fixture rollback before receipt commit');
      return notification;
    });
    try{
      f.store.acceptTurn({taskId:parent,clientInputId:'ordinary-system-note',text:'Ordinary local system note',sourceKind:'system'});
      f.store.acceptTurn({taskId:parent,clientInputId:'ordinary-notification',text:'Ordinary local notification',sourceKind:'notification'});
      f.store.acceptTurn({taskId:parent,clientInputId:'result-missing-original',text:'Unrelated local result label',sourceKind:'notification'});
      commit(ordinary);
      f.store.acceptTurn({taskId:unrelated,clientInputId:'result-'+original.agentAttemptId,text:'Unrelated local notification',sourceKind:'notification'});
      expect(()=>commit(original,true)).toThrow('fixture rollback before receipt commit');
      expect(f.store.turnByClientInput(parent,'result-'+original.agentAttemptId)).toBeUndefined();
      await Promise.resolve();
      expect(seen).toEqual([]);
      const accepted=commit(original);
      expect(accepted.duplicate).toBe(false);
      await Promise.resolve();
      expect(seen).toEqual([f.work.id]);
      expect(f.store.acceptTurn({taskId:parent,clientInputId:'result-'+original.agentAttemptId,text:'Original local result notification',sourceKind:'notification'}).duplicate).toBe(true);
      await Promise.resolve();
      expect(seen).toEqual([f.work.id]);
    }finally{await runtime.close();}
  });
});

describe('M17 A056 original cancellation drain wake',()=>{
  it('routes the exact terminal wake only to a still-pending original Work cancellation and restores that wake after reopening',async()=>{
    const f=admissionFixture(),original=f.store.run(f.actor.runId)!;
    expect(original.state).toBe('stopped');expect(original.ended_at).toBeTruthy();
    const seen:string[]=[];
    class WakeObserver extends BotHostWorkRuntime { override reconcile(workId:string){seen.push(workId);} }
    const makeRuntime=()=>new WakeObserver({store:f.store} as ConstructorParameters<typeof BotHostWorkRuntime>[0]);
    let runtime=makeRuntime();
    const wake=()=>f.store.tx(emit=>emit(f.actor.taskId,'delegation.drain.reconciled',{runId:f.actor.runId,endedAt:original.ended_at}));
    try{
      wake();await Promise.resolve();expect(seen).toEqual([]);
      const decision=f.control.decide({projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId,clientRequestId:'exact-pending-drain-cancel',
        expectedVersion:f.plans.hostRun(f.runId).run.version,action:'cancel',reason:'Cancel only this original Work'});
      expect(decision.pendingDrain).toBe(true);
      await Promise.resolve();expect(seen).toEqual([]);
      wake();wake();await Promise.resolve();expect(seen).toEqual([f.work.id]);
      await runtime.close();seen.length=0;runtime=makeRuntime();
      // No active admission remains, but the original cancellation may still
      // await reconciliation after an otherwise safe host shutdown.
      expect(f.admissions.activeForRun(f.runId)).toHaveLength(0);
      runtime.recover();await Promise.resolve();expect(seen).toEqual([f.work.id]);
      expect(f.control.finalizeCancellation(f.runId,decision.id).state).toBe('cancelled');
      await Promise.resolve();seen.length=0;wake();runtime.recover();await Promise.resolve();expect(seen).toEqual([]);
    }finally{await runtime.close();}
  });
  it.each(['committed-live','recover-existing'] as const)('retires only an exact late, never-issued result notice for an already cancelled Work (%s)',async mode=>{
    const f=executionFixture({withReview:false}),attempt=f.reserve('one'),parent=f.actor.taskId;
    expect(f.attempts.beginDispatch({taskId:parent,runId:f.actor.runId,turnId:f.actor.turnId},attempt.id).mayIssueNative).toBe(true);
    const selection={driverId:'codex-app-server' as const,profileId:'profile',model:'sample',effort:'high',tier:'ask' as const};
    const childTask=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,parentTaskId:parent,title:'Original local queued child',selection}),
      delegationId=randomUUID(),agentAttemptId=randomUUID();
    const childTurn=f.store.acceptTurn({taskId:childTask,clientInputId:'delegate-'+agentAttemptId,text:'One original queued local child',sourceKind:'delegation'}).turn;
    f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'running',?,?)")
      .run(delegationId,parent,childTask,f.actor.runId,JSON.stringify({managed:true}),attempt.requestKey,'2026-12-07','2026-12-07');
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,1,'initial',?,?,?)")
      .run(agentAttemptId,delegationId,'{}',childTurn.turn_id,'2026-12-07');
    expect(f.attempts.reconcileDelegation(attempt.id).actual.taskId).toBe(childTask);
    f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,parent,'stopped',null);
    const queue=new DirectoryQueue(f.store),budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store),()=>timestamp);
    const resources:AdmissionResourceAuthority={inspect:()=>({ready:false,reason:'no native issuance in this fixture'}),verifyCurrent:()=>false,resolveDrain:()=>{throw Error('no live drain in this fixture');}};
    const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,'fixture-host',resources,()=>timestamp);
    const control=new BotWorkControl(f.works,f.plans,admissions,f.quality,{
      canContinue:()=>({ready:false,reason:'fixture closed'}),verifyCancellation:()=>({receiptId:'original-cancel-proof',digest:'a'.repeat(64)}),verifyDelivery:()=>null,
    },()=>timestamp);
    const decision=control.decide({projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId,clientRequestId:'cancel-queued-child',
      expectedVersion:f.plans.hostRun(f.runId).run.version,action:'cancel',reason:'Cancel original queued Work only'});
    expect(control.finalizeCancellation(f.runId,decision.id).state).toBe('cancelled');
    const originalRun=f.plans.hostRun(f.runId).run;
    expect(f.store.turn(childTurn.turn_id)?.status).toBe('canceled');
    expect(f.attempts.row(attempt.id)).toMatchObject({state:'cancelled',agent_attempt_id:agentAttemptId,agent_task_id:childTask,agent_turn_id:childTurn.turn_id});
    expect(f.attempts.row(attempt.id).settled_at).not.toBeNull();
    const unrelated=f.store.acceptTurn({taskId:parent,clientInputId:'ordinary-history-note',text:'Separate local history',sourceKind:'notification'}).turn;
    const cancelCalls:string[]=[];
    const makeRuntime=()=>new BotHostWorkRuntime({store:f.store,plans:f.plans,admissions,attempts:f.attempts,budget,quality:f.quality,results:f.results,
      tasks:{cancelQueued:(taskId:string,turnId:string)=>{expect(taskId).toBe(parent);expect(f.store.turn(turnId)?.status).toBe('accepted');cancelCalls.push(turnId);f.store.endTurn(turnId,'canceled','USER_CANCELED');}}
    } as unknown as ConstructorParameters<typeof BotHostWorkRuntime>[0]);
    let runtime:BotHostWorkRuntime|null=mode==='committed-live'?makeRuntime():null;
    try{
      const late=f.store.tx(()=>{
        const item=f.store.addHostItem(parent,null,'notification',{sourceKind:'child_result',delegationId,childTaskId:childTask,attemptId:agentAttemptId,status:'canceled',summary:'Original queued child cancelled',sourceItemIds:[],commits:null,title:'Original local queued child'});
        f.db.prepare("UPDATE agent_delegations SET target_json=?,result_revision=1,delivery_state='canceled' WHERE delegation_id=?").run(JSON.stringify({managed:true,resultItemId:item}),delegationId);
        f.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07',agentAttemptId);
        return {item,turn:f.store.acceptTurn({taskId:parent,clientInputId:'result-'+agentAttemptId,text:'Original child cancellation result, no new authority',sourceKind:'notification'}).turn};
      });
      if(!runtime){runtime=makeRuntime();runtime.recover();}
      await Promise.resolve();await Promise.resolve();
      expect(f.store.inputForTurn(late.turn.turn_id)).toMatchObject({status:'canceled',run_id:null,native_turn_id:null,started_at:null});
      expect(cancelCalls).toEqual([late.turn.turn_id]);
      expect(f.store.turn(unrelated.turn_id)?.status).toBe('accepted');
      expect(f.plans.hostRun(f.runId).run).toEqual(originalRun);
      const retained=f.db.prepare('SELECT result_revision,target_json FROM agent_delegations WHERE delegation_id=?').get(delegationId);
      expect(retained).toMatchObject({result_revision:1});expect(JSON.parse((retained as {target_json:string}).target_json).resultItemId).toBe(late.item);
      expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-late-cancel-result-notification-retired'").pluck().get(f.runId)).toBe(1);
      runtime.reconcile(f.work.id);runtime.recover();await Promise.resolve();
      expect(cancelCalls).toEqual([late.turn.turn_id]);expect(f.store.turn(unrelated.turn_id)?.status).toBe('accepted');
      expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-late-cancel-result-notification-retired'").pluck().get(f.runId)).toBe(1);
    }finally{await runtime?.close();}
  });
});
