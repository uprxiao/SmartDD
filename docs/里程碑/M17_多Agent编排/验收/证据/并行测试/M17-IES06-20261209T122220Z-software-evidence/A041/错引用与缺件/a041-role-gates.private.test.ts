import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,renameSync,readdirSync } from 'node:fs';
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
import { BotEvidenceService,type EvidenceAuthority } from './evidence-service';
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
import { GitWorkspaces,runWorkspaceCommand } from '../agent/git-workspaces';
import {botAdmissionRequestSchema,type BotBudgetUsageProof,type BotAdmissionProof} from '@shared/bot-admission';
import { markdownTemplate,renderArtifact } from './work-markdown';
import { verifyChangeKind,ordinaryBugReviewApplicability,consecutiveReviewFailures } from './quality-engine';
import { botArtifactRefSchema,botEvidenceProofSchema,type BotArtifactRef,type BotEvidenceProof,type BotActualResultProof } from '@shared/bot-execution';
import type { BotPlanActor } from '@shared/bot-plan';
import { botLaunchCheckKeys } from '@shared/bot-work';
import type { BotConfigInput } from '@shared/bot-config';
import { botPlanDocumentSchema,botMarkdownTemplateKindSchema } from '@shared/bot-plan';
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
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,gitPaths=['local.txt'],gitAfterPath,gitMiddlePath,deferredFlow=false,documentFlow=false,textCandidateFlow=false,approveTextCandidate=true,independentDocumentFlow=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document',templateMatrix=false,upstreamAfterPass=false,independentDownstreamGate=false,softwareBridge=undefined,softwareRecipe=approvedRecipe}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;gitPaths?:string[];gitAfterPath?:string;gitMiddlePath?:string;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;approveTextCandidate?:boolean;independentDocumentFlow?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string;templateMatrix?:boolean;upstreamAfterPass?:boolean;independentDownstreamGate?:boolean;softwareBridge?:SoftwareFixtureBridge;softwareRecipe?:typeof approvedRecipe}={}){
  const f=fixture({officialMethod,singleLead,singleLeadPolicy,singleLeadArtifactType,privateLead:textCandidateFlow});
  const ruleId=randomUUID(),coverageId=randomUUID();
  const binding=(checkKey:string)=>({kind:'team-rule' as const,ruleId:checkKey==='coverage'?coverageId:ruleId,checkKey});
  const team=f.teams.getTeam({projectId:f.scope.projectId,teamId:f.scope.teamId});
  f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,
    rules:{ordinaryBugReview:{kind:'default-skip'},rules:[
      {id:ruleId,name:'Approved independent verification fixture',enabled:true,when:[{kind:'template-kind',value:'implementation'}],checks:[
        {key:'code-review',kind:'review',memberId:f.reviewer.id,dimensions:['engineering','business'],independentOf:['author'],predecessorKeys:[]},
        {key:'qa',kind:'test',memberId:f.tester.id,dimensions:['due-count'],independentOf:['author','reviewer'],predecessorKeys:['code-review'],waitForKinds:['review','coverage']}]},
      {id:coverageId,name:'Separate frozen case coverage',enabled:true,when:[{kind:'template-kind',value:'test-cases'}],checks:[
        {key:'coverage',kind:'coverage',memberId:f.reviewer.id,dimensions:['coverage-current'],independentOf:['author'],predecessorKeys:[]}]}]}});
  if(independentDownstreamGate)f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.tester.id,expectedRevisionId:f.tester.revision.id,
    config:f.tester.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const documentValidation=(criteria:string[],outputKey='out',section='result')=>[{key:'check',criterionIds:criteria,expected:'精确段落核对',documentCheck:{kind:'section-text' as const,outputKey,section,match:'equals' as const,text:'Actual fixture text for '+section}}];
  const sourceRef=(itemId:string,outputKey='out')=>({node:{itemId},outputKey});
  const currentInput=(itemId:string,artifactType:string,outputKey='out')=>({kind:'output' as const,source:sourceRef(itemId,outputKey),artifactType,versionPolicy:'current' as const});
  const target=sourceRef('one');
  const author=f.task('one',f.author,{access:{mode:'write',policyRef:'isolated-a041-writer',workspace:'isolated-worktree',paths:[{path:'tally.mjs',operation:'write'}]},
    outputs:[output('out','implementation',{kind:'implementation',version:1})],validation:[{key:'check',criterionIds:['AC1','AC2'],expected:'Host software verification of the current exact implementation'}]});
  const codeReview=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],inputs:[currentInput('one','implementation')],acceptanceCriteriaIds:[],
    outputs:[output('report','implementation-review',{kind:'review',version:1},'review-evidence')],validation:documentValidation([],'report','verdict')});
  const cases=f.task('cases',f.tester,{acceptanceCriteriaIds:[],outputs:[output('out','qa-cases',{kind:'test-cases',version:1})],validation:documentValidation([],'out','cases')});
  const coverage=f.task('coverage',f.reviewer,{acceptanceCriteriaIds:[],dependsOn:[{itemId:'cases'}],inputs:[currentInput('cases','qa-cases')],
    outputs:[output('report','coverage-review',{kind:'review',version:1},'review-evidence')],validation:documentValidation([],'report','verdict')});
  const qa=f.task('qa',f.tester,{acceptanceCriteriaIds:[],dependsOn:[{itemId:'one'},{itemId:'review'},{itemId:'coverage'}],
    inputs:[currentInput('one','implementation'),currentInput('cases','qa-cases')],
    outputs:[output('report','qa-report',{kind:'test-report',version:1},'test-evidence')],validation:documentValidation([],'report','results')});
  const document=f.doc([author,codeReview,cases,coverage,qa],{delivery:[target],checks:[
    {binding:binding('code-review'),target,reviewer:{itemId:'review'},dimensions:['engineering','business']},
    {binding:binding('qa'),target,reviewer:{itemId:'qa'},dimensions:['due-count']},
    {binding:binding('coverage'),target:sourceRef('cases'),reviewer:{itemId:'coverage'},dimensions:['coverage-current'],documentChecks:[{
      dimension:'coverage-current',check:{kind:'section-text',outputKey:'out',section:'cases',match:'equals',text:'Actual fixture text for cases'}}]},
  ]});
  const checked=f.submit(document);
  expect(checked.state,JSON.stringify(checked.diagnostics)).toBe('validated');
  const rejectedPlans:ReturnType<typeof f.submit>[]=[];
  const approvals=softwareBridge?.approvals(f);
  const grants=softwareBridge?[
    {workId:f.work.id,projectId:f.scope.projectId,teamId:f.scope.teamId,confirmationId:f.work.confirmation!.id,
      planId:checked.id,planDigest:checked.digest!,nodeKey:'one',memberId:f.author.id,memberRevisionId:f.author.revision.id,
      target,check:{kind:'author-self-test' as const,key:'check'},recipe:softwareRecipe},
    {workId:f.work.id,projectId:f.scope.projectId,teamId:f.scope.teamId,confirmationId:f.work.confirmation!.id,
      planId:checked.id,planDigest:checked.digest!,nodeKey:'qa',memberId:f.tester.id,memberRevisionId:f.tester.revision.id,
      target,check:{kind:'actual-test' as const,binding:binding('qa'),dimension:'due-count'},recipe:softwareRecipe},
  ]:[];
  const launch=softwareBridge?new BotLaunchService(f.works,f.teams,{
    inspect: context=>({executionFactsDigest:botCanonicalDigest({grants}),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?f.plans.checkForLaunch(context):
      {key,state:'verified',expected:'controlled actor prerequisites only',actual:'actual frozen software approval fixture',evidence:['authorization','enforced-access'].includes(key)?grants.map(g=>softwareBridge.approvalEvidence(g)):[{id:'fixture-'+key,digest:botCanonicalDigest(key)}]})}),
    accept:(context,runId,snapshotId)=>{f.plans.sealForRun(context,runId);for(const grant of grants)approvals!.registerAccepted(runId,snapshotId,grant);},
  }):null;
  const run=launch?(()=>{const p=launch.prepareWork(f.launchInput(checked));expect(p.state).toBe('prepared');return launch.acceptWork({...f.originScope,clientRequestId:p.clientRequestId,intentDigest:p.intentDigest,prepareId:p.prepareId});})():f.accept(checked);
  const runId=String(run.run?.id);expect(run.state).toBe('accepted');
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
  const rawM14=new M14EvidenceAuthority(f.store);
  let software:SoftwareAuthorityContract|undefined;
  const evidence=new BotEvidenceService(attempts,repo,{
    resolve:(actor,row,operationRef)=>{
      if(rawM14.owns(operationRef))return rawM14.resolve(actor,row,operationRef);
      const p=proofs.get(operationRef);if(p)return p;
      return operationRef.startsWith('document-check:')?documentEvidence.resolve(actor,row,operationRef):software!.resolve(actor,row,operationRef);
    },
    verifyRetained:(source,row,proof)=>{
      if(rawM14.owns(proof.originalOperationId))return rawM14.verifyRetained(source,row,proof);
      if(proof.originalOperationId.startsWith('document-check:'))return documentEvidence.verifyRetained(source,row,proof);
      if([...proofs.values()].some(p=>botCanonicalDigest(p)===botCanonicalDigest(proof)))return true;
      return software?.verifyRetained?.(source,row,proof)===true;
    },
  },()=>timestamp);
  const quality=new BotQualityService(attempts,repo,evidence,f.actors,f.plans,()=>timestamp);
  const gitAuthority=new M14GitArtifactAuthority(f.store,'/usr/bin/git');
  if(softwareBridge)software=softwareBridge.connect({...f,attempts,repo,quality,gitAuthority,approvals:approvals!});
  const budget=new BotBudgetService(f.works);
  const admissions=new BotAdmissionService(f.store,new DirectoryQueue(f.store),f.actors,f.plans,attempts,quality,budget,'controlled-a040-host',undefined,()=>timestamp);
  const control=new BotWorkControl(f.works,f.plans,admissions,quality,{
    canContinue:()=>({ready:true,proof:{receiptId:'controlled-continuation-native-authority',digest:botCanonicalDigest('local fixture no native')}}),
    verifyCancellation:()=>null,verifyDelivery:()=>null,
  },()=>timestamp);
  const beforeStart=f.plans.hostRun(runId);
  const start=control.decide({...f.scope,workRunId:runId,clientRequestId:'actual-initial-continue',expectedVersion:beforeStart.run.version,action:'continue',reason:'Activate controlled private local integration'});
  expect(start.state).toBe('running');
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
  function childFor(attemptId:string,member:Member,previous?:Child):Child{
    const row=attempts.row(attemptId),issued=attempts.beginDispatch(f.source,attemptId);
    expect(issued.mayIssueNative).toBe(true);expect(attempts.beginDispatch(f.source,attemptId).mayIssueNative).toBe(false);
    let child:Child;
    if(previous){
      const accepted=f.store.acceptTurn({taskId:previous.taskId,clientInputId:'fixture-rework-'+randomUUID(),text:'Current authorized rework',sourceKind:'delegation'});
      f.store.dispatchTurn(accepted.turn.turn_id,previous.runId);f.store.startTurn(accepted.turn.turn_id,'fixture-native-'+randomUUID());
      child={...previous,turnId:accepted.turn.turn_id,agentAttemptId:randomUUID(),ordinal:previous.ordinal+1};
      expect(row.previous_attempt_id).not.toBeNull();
    }else{
      const live=f.live(member,'profile',f.actor.taskId);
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
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,documentEvidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome,rejectedPlans,rawM14,control,start,software,gitAuthority};
}

const box=process.env.WILLYOU_A041_WIRED_I_EVIDENCE;
if(!box)throw Error('No explicit private evidence root');
const save=(name:string,data:unknown)=>writeFileSync(join(box!,name),JSON.stringify(data,null,2)+String.fromCharCode(10),{mode:0o600});
const hash=(bytes:string|Buffer)=>createHash('sha256').update(bytes).digest('hex');
function currentProjection(db:Database.Database,workRunId:string){
  const scoped=['bot_artifacts','bot_operation_evidence','bot_review_receipts'] as const;
  const content=['bot_content_objects','bot_content_operations'] as const;
  return {scoped:Object.fromEntries(scoped.map(table=>[table,db.prepare('SELECT * FROM '+table+' WHERE work_run_id=? ORDER BY rowid').all(workRunId)])),
    versions:db.prepare('SELECT v.* FROM bot_artifact_versions v JOIN bot_artifacts a ON a.id=v.artifact_id WHERE a.work_run_id=? ORDER BY v.rowid').all(workRunId),
    content:Object.fromEntries(content.map(table=>[table,db.prepare('SELECT count(*) FROM '+table).pluck().get()])),
    events:db.prepare('SELECT kind,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? ORDER BY seq').all(workRunId)};
}
function expectReject(call:()=>unknown,regex:RegExp,errorMap:Record<string,string>,key:string){
  let error:string|undefined;
  try{call();}catch(e){error=e instanceof Error?e.message:String(e);}
  expect(error).toMatch(regex);
  errorMap[key]=error!;
}
const jobGit=(root:string,cwd:string,...args:string[])=>execFileSync('/usr/bin/git',['--no-optional-locks','-c','core.hooksPath=/dev/null','-C',cwd,...args],
  {encoding:'utf8',env:{PATH:'/usr/bin:/bin',HOME:root,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',GIT_NO_LAZY_FETCH:'1'},stdio:['ignore','pipe','pipe']}).trim();

function attemptProjection(f:ReturnType<typeof executionFixture>){
  return {
    content:currentProjection(f.db,f.runId),
    nodes:f.db.prepare('SELECT * FROM bot_plan_nodes WHERE work_run_id=? ORDER BY rowid').all(f.runId),
    attempts:f.db.prepare('SELECT * FROM bot_execution_attempts WHERE work_run_id=? ORDER BY rowid').all(f.runId),
    handoffs:f.db.prepare('SELECT h.* FROM bot_handoffs h JOIN bot_execution_attempts a ON a.id=h.attempt_id WHERE a.work_run_id=? ORDER BY h.rowid').all(f.runId),
  };
}

type Check={kind:'author-self-test';key:string}|{kind:'actual-test';binding:{kind:'team-rule';ruleId:string;checkKey:string};dimension:string};
type ApprovalInput={workId:string;projectId:string;teamId:string;confirmationId:string;planId:string;planDigest:string;nodeKey:string;memberId:string;memberRevisionId:string;target:{node:{itemId:string};outputKey:string};check:Check;recipe:typeof approvedRecipe};
type AcceptedApprovals={registerAccepted(runId:string,snapshotId:string,input:ApprovalInput):unknown};
type SoftwareAuthorityContract=EvidenceAuthority&{
  verify(source:BotPlanActor,input:{attemptId:string;clientRequestId:string;target:BotArtifactRef;check:Check},signal:AbortSignal):Promise<{operationRef:string;status:string;settled:boolean;duplicate:boolean}>;
  receipt(source:BotPlanActor,attemptId:string,clientRequestId:string):unknown;
};
type SoftwareFixtureBridge={
  approvals(f:ReturnType<typeof fixture>):AcceptedApprovals;
  approvalEvidence(input:ApprovalInput):{id:string;digest:string};
  diagnose?(directory:string,candidate:ReturnType<M14GitArtifactAuthority['historicalSource']>['after'],recipe:typeof approvedRecipe):Promise<unknown>;
  connect(f:ReturnType<typeof fixture>&{attempts:BotAttemptService;repo:BotArtifactRepository;quality:BotQualityService;gitAuthority:M14GitArtifactAuthority;approvals:AcceptedApprovals}):SoftwareAuthorityContract;
};
const recipeSource='/private/tmp/willyou-a041-exact-fixture-gAC8Jo/node-fixture';
const nodeRuntime=JSON.parse(readFileSync(join(recipeSource,'result.json'),'utf8'));
const approvedRecipe={node:nodeRuntime.nodePath as string,executableDigest:nodeRuntime.nodeExecutableSha256 as string,
  libraries:JSON.parse(readFileSync('/private/tmp/willyou-a041-run.NuTGnpmv/evidence/runtime-libraries.json','utf8')) as {path:string;digest:string}[],
  entry:'tally.mjs',requiredFiles:['input.json','rules/limit.txt'],cases:[{id:'due-count',stdin:'',args:[],expectedStdout:'{"due_count":3}\n',expectedStderr:'',expectedExitCode:0}]};
export type ConstructorParametersOfFixture={
  fixture:Parameters<SoftwareFixtureBridge['approvals']>[0];
  connection:Parameters<SoftwareFixtureBridge['connect']>[0];
};
const skippedConnector=()=>!process.env.WILLYOU_A041_CONNECTOR;
async function exercise(bridge?:SoftwareFixtureBridge,expectManagedFailure=false,missingInExactCommit=false){
  const missing='rules/required-extra-fixture.txt';
  const softwareRecipe=missingInExactCommit?{...approvedRecipe,requiredFiles:[...approvedRecipe.requiredFiles,missing]}:approvedRecipe;
  const f=executionFixture({softwareBridge:bridge,softwareRecipe}),{quality,repo,attempts}=f;
  const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
  const baselineRoot=realpathSync(f.dir);
  const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',['-C',cwd,'-c','core.hooksPath=/dev/null','-c','protocol.allow=never',...args],{encoding:'utf8',timeout:5000,
    env:{PATH:'/usr/bin:/bin',HOME:f.root,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1'},stdio:['ignore','pipe','pipe']}).trim();
  git(baselineRoot,'init','--initial-branch=main');git(baselineRoot,'config','user.name','A041 local controlled author');git(baselineRoot,'config','user.email','fixture@example.invalid');
  const known=join(recipeSource,'snapshots','pass');
  mkdirSync(join(baselineRoot,'rules'));writeFileSync(join(baselineRoot,'rules','limit.txt'),readFileSync(join(known,'rules','limit.txt')));
  writeFileSync(join(baselineRoot,'input.json'),readFileSync(join(known,'input.json')));writeFileSync(join(baselineRoot,'tally.mjs'),readFileSync(join(known,'tally.mjs')));
  git(baselineRoot,'add','--','rules/limit.txt','input.json','tally.mjs');git(baselineRoot,'commit','-m','Original exact nonempty baseline');
  const base=git(baselineRoot,'rev-parse','HEAD');
  const a1=f.reserve('one'),author1=f.childFor(a1.id,f.author);
  const workspaces=new GitWorkspaces({store:f.store,home:f.root,command:async(cwd,command,args,timeout,options)=>{
    if(command!=='git')throw Error('Only approved local Git setup in this fixture');
    return runWorkspaceCommand(cwd,'/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','protocol.allow=never',...args],timeout,{...options,strictLocalGit:true});
  }});
  const tree=await workspaces.create({parentTaskId:f.actor.taskId,childTaskId:author1.taskId,projectId:'project',projectName:'A041 private',
    title:'Original A041 candidate',cwd:baselineRoot,expectedBranch:'main',expectedRoot:baselineRoot,baseCommit:base});
  if(!tree)throw Error('No physical original isolated Git worktree');
  f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree.cwd,author1.taskId);
  const storeArtifacts=new BotArtifactService(attempts,repo,f.gitAuthority),gitInputs=new M14GitInputAuthority({store:f.store,attempts,artifacts:repo,plans:f.plans});
  storeArtifacts.attachGitInputs((row,proof)=>gitInputs.verifyCandidate(row,proof));
  const softwareEvents=()=>f.db.prepare("SELECT kind,authority,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind GLOB 'software-verification-*' ORDER BY rowid").all(f.runId);
  const ledger=(attemptId:string)=>f.db.prepare('SELECT id,operation_ref,original_operation_id,proof_digest FROM bot_operation_evidence WHERE attempt_id=? ORDER BY rowid').all(attemptId);
  const publish=(attemptId:string,child:ReturnType<typeof f.childFor>,version:number)=>{
    const program=readFileSync(join(known,'tally.mjs'),'utf8')+`\n// Original synthetic architecture marker V${version}\n`;
    writeFileSync(join(tree.cwd,'tally.mjs'),program);
    git(tree.cwd,'add','--','tally.mjs');git(tree.cwd,'commit','-m','Original author V'+version);
    const sha=git(tree.cwd,'rev-parse','HEAD'),artifact=storeArtifacts.submit(f.source(child),{attemptId,clientRequestId:'physical-candidate-v'+version,outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId:tree.workspace.workspace_id,commitSha:sha}});
    expect(artifact.gitProof).toMatchObject({commitSha:sha,baseCommit:base});
    const physical=f.gitAuthority.historicalSource(repo.exact(f.runId,artifact.ref,true),f.scope.projectId,f.scope.teamId).after;
    expect(physical).toMatchObject({cwd:tree.cwd,ref:sha,commit:sha});
    f.record(attemptId,child,[{kind:'change-fact',key:'fixture-confirmed-update',target:artifact.ref,status:'pass',changeFact:'update',detail:'Controlled approved fixture Git change (not the software test)'}]);
    return {artifact,sha,physical};
  };
  const label='due-count',authorCheck:Check={kind:'author-self-test',key:'check'},qaCheck:Check={kind:'actual-test',binding:f.binding('qa'),dimension:label};
  const checkInput=(attemptId:string,target:BotArtifactRef,check:Check,clientRequestId:string)=>({attemptId,target,check,clientRequestId});
  const run=async(child:ReturnType<typeof f.childFor>,req:ReturnType<typeof checkInput>)=>{
    if(f.software){
      const approved=await f.software.verify(f.source(child),req,new AbortController().signal);
      expect(approved).toMatchObject({operationRef:expect.stringMatching(/^software-check:/),settled:true,duplicate:false});
      const reserved=softwareEvents();
      expect(f.software.receipt(f.source(child),req.attemptId,req.clientRequestId)).toMatchObject({
        operationRef:approved.operationRef,status:approved.status,settled:true,
      });
      await expect(f.software.verify(f.source(child),req,new AbortController().signal)).resolves.toMatchObject({
        operationRef:approved.operationRef,status:approved.status,settled:true,duplicate:true,
      });
      await expect(f.software.verify(f.source(child),{...req,clientRequestId:req.clientRequestId+'-duplicate-key'},new AbortController().signal)).rejects.toThrow('已有原请求');
      expect(softwareEvents()).toEqual(reserved);
      const proof=f.evidence.register(f.source(child),{attemptId:req.attemptId,operationRef:approved.operationRef});
      expect(proof.proof.fullOutput?.complete).toBe(expectManagedFailure?undefined:true);
      expect(proof.proof.observations).toMatchObject([{kind:req.check.kind,key:req.check.kind==='author-self-test'?req.check.key:req.check.dimension,target:req.target,status:expectManagedFailure?'unknown':'pass'}]);
      return proof;
    }
    // Only for exercising fixture construction on a build lacking the adapter.
    return f.record(req.attemptId,child,[{kind:req.check.kind,key:req.check.kind==='author-self-test'?req.check.key:req.check.dimension,
      target:req.target,status:'pass',changeFact:null,detail:'Controlled role-routing fixture; no software command or independent proof performed'}]);
  };
  const reportValidation=(id:string,child:ReturnType<typeof f.childFor>)=>{
    const actual=f.documentEvidence.verify(f.source(child),{attemptId:id,clientRequestId:'original-personal-report-verification',kind:'validation',validationKey:'check'});
    expect(actual.proof.observations[0].status).toBe('pass');
    return f.evidence.register(f.source(child),{attemptId:id,operationRef:actual.operationRef});
  };
  const withReview=(id:string,reviewer:ReturnType<typeof f.childFor>,target:BotArtifactRef,verdict:'FAIL'|'PASS')=>{
    const report=f.publish(id,reviewer,'report','review');reportValidation(id,reviewer);
    const dims=['engineering','business'];
    const controlled=f.record(id,reviewer,dims.map((key,i)=>({kind:'review-observation',key,target,status:verdict==='FAIL'&&!i?'fail':'pass',changeFact:null,detail:'Controlled report prerequisite for the actual software gate'})));
    return quality.submitReview(f.source(reviewer),{attemptId:id,clientRequestId:'original-independent-code-review',target,binding:f.binding('code-review'),report:report.ref,
      dimensions:dims.map((name,i)=>({name,verdict:verdict==='FAIL'&&!i?'FAIL':'PASS',evidenceIds:[controlled.id],findings:verdict==='FAIL'&&!i?[{id:'AN-1',location:'tally.mjs',description:'Scope fixture correction marker requires revision'}]:[]}))});
  };
  const v1=publish(a1.id,author1,1);
  if(f.software){
    const before=ledger(a1.id),reserved=softwareEvents();
    await expect(f.software.verify(f.source(author1),checkInput(a1.id,v1.artifact.ref,qaCheck,'actual-author-tries-qa'),new AbortController().signal)).rejects.toThrow();
    expect(ledger(a1.id)).toEqual(before);
    expect(softwareEvents()).toEqual(reserved);
  }
  if(missingInExactCommit){
    if(!f.software)throw Error('Actual software authority is required');
    const approvedScope=softwareEvents(),ref=v1.artifact.ref,req=checkInput(a1.id,ref,authorCheck,'first-required-files-request-key');
    let exactRefRejection:string|null=null;
    try{
      await f.software.verify(f.source(author1),{...req,target:{...ref,digest:'0'.repeat(64)}},new AbortController().signal);
    }catch(error){ exactRefRejection=String(error); }
    expect(exactRefRejection).toMatch(/(?:成果|产物|摘要)/);
    expect(softwareEvents()).toEqual(approvedScope);
    expect(ledger(a1.id).length).toBe(1); // only the explicitly controlled change-fact
    expect(f.software.receipt(f.source(author1),a1.id,req.clientRequestId)).toBeNull();
    expect(git(tree.cwd,'ls-tree','--name-only',v1.sha,'--',missing)).toBe('');
    const reply=await f.software.verify(f.source(author1),req,new AbortController().signal);
    expect(reply).toMatchObject({status:'blocked',settled:true,duplicate:false});
    const recorded=softwareEvents();
    await expect(f.software.verify(f.source(author1),req,new AbortController().signal)).resolves.toMatchObject({
      status:'blocked',settled:true,duplicate:true,operationRef:reply.operationRef,
    });
    expect(softwareEvents()).toEqual(recorded);
    expect(softwareEvents().slice(approvedScope.length).map((event:any)=>event.kind)).toEqual(['software-verification-started','software-verification-finished']);
    const proof=f.evidence.register(f.source(author1),{attemptId:a1.id,operationRef:reply.operationRef});
    expect(proof.proof.fullOutput).toBeNull();
    expect(proof.proof.observations).toMatchObject([{kind:'author-self-test',key:'check',target:ref,status:'blocked'}]);
    const gate=f.finish(a1.id,author1);
    expect(gate.validation).toEqual(expect.arrayContaining([expect.objectContaining({key:'author-self-test:out',status:'BLOCKED'})]));
    expect(quality.deliveryReadiness(f.runId).ready).toBe(false);
    expect(()=>f.reserve('qa')).toThrow('前置');
    expect(git(tree.cwd,'rev-parse','HEAD')).toBe(v1.sha);
    expect(git(tree.cwd,'status','--porcelain=v1')).toBe('');
    const remainingScratchNames=readdirSync(join(f.root,'software-validation-private-root'));
    expect(remainingScratchNames).toEqual([]);
    save('exact-missing-and-false-ref.json',{workId:f.work.id,runId:f.runId,exactRefRejection,missing,
      scope:'Actual frozen approval, Git exact source, SQLite operation receipts and quality gate; controlled M14 actor transport and change applicability',ref,source:v1.physical,
      accepted:reply,remainingScratchNames,proof,gate,events:recorded,qaNotDispatched:true,deliveryReady:false,gitUnchanged:true});
    return;
  }
  const e1=await run(author1,checkInput(a1.id,v1.artifact.ref,authorCheck,'v1-author-software'));
  if(expectManagedFailure){
    if(!bridge?.diagnose)throw Error('No actual software diagnostic supplied');
    let directRunnerFailure:string|null=null;
    try {
      await bridge.diagnose(join(f.root,'separate-direct-runner-diagnostic'),v1.physical,approvedRecipe);
    }catch(error){ directRunnerFailure=String(error); }
    const gate=f.finish(a1.id,author1);
    const evidence={scope:'actual software authority, actual host SQLite receipts and physical Git with controlled transport/configuration fixture',
      directRunnerFailure, candidate:v1.physical,workRunId:f.runId,target:v1.artifact.ref,gate,caseReceipt:e1,
      events:softwareEvents(),remainingScratchNames:readdirSync(join(f.root,'software-validation-private-root'))};
    save('managed-seatbelt-unknown.json',evidence);
    expect(directRunnerFailure).toContain('系统拒绝加载隔离策略');
    expect(gate.validation).toEqual(expect.arrayContaining([expect.objectContaining({key:'author-self-test:out',status:'BLOCKED'})]));
    expect(gate.status).not.toBe('PASS');
    expect(quality.deliveryReadiness(f.runId).ready).toBe(false);
    expect(evidence.remainingScratchNames).toEqual([]);
    expect(()=>f.reserve('qa')).toThrow('前置');
    return;
  }
  expect(f.finish(a1.id,author1).validation).toEqual(expect.arrayContaining([expect.objectContaining({key:'author-self-test:out',status:'PASS',evidenceIds:[e1.id]})]));
  expect(()=>f.reserve('qa')).toThrow('前置');
  const r1=f.reserve('review'),reviewer1=f.childFor(r1.id,f.reviewer),failedReview=withReview(r1.id,reviewer1,v1.artifact.ref,'FAIL');
  expect(failedReview.verdict).toBe('FAIL');f.finish(r1.id,reviewer1);
  expect(quality.refreshNode(f.runId,'one').status).toBe('FAIL');
  const a2=attempts.reserveReattempt(lead,f.input('one','Resolve the exact original review finding'),a1.id,'business-rework');
  const author2=f.childFor(a2.id,f.author,author1),v2=publish(a2.id,author2,2);
  expect(author2.taskId).toBe(author1.taskId);expect(v2.sha).not.toBe(v1.sha);
  if(f.software)await expect(f.software.verify(f.source(author2),checkInput(a2.id,v1.artifact.ref,authorCheck,'old-v1-target-direct'),new AbortController().signal)).rejects.toThrow();
  expect(f.gitAuthority.historicalSource(repo.exact(f.runId,v1.artifact.ref),f.scope.projectId,f.scope.teamId).after.commit).toBe(v1.sha);
  expect(()=>repo.exact(f.runId,v1.artifact.ref,true)).toThrow('当前版本');
  const e2=await run(author2,checkInput(a2.id,v2.artifact.ref,authorCheck,'v2-author-software'));
  expect(f.finish(a2.id,author2).validation).toEqual(expect.arrayContaining([expect.objectContaining({key:'author-self-test:out',status:'PASS',evidenceIds:[e2.id]})]));
  const r2=attempts.reserveReattempt(lead,f.input('review','Independently assess only the current V2 implementation'),r1.id,'business-rework');
  const reviewer2=f.childFor(r2.id,f.reviewer,reviewer1);
  if(f.software){
    const before=ledger(r2.id);
    await expect(f.software.verify(f.source(reviewer2),checkInput(r2.id,v2.artifact.ref,qaCheck,'actual-code-reviewer-tries-qa'),new AbortController().signal)).rejects.toThrow();
    expect(ledger(r2.id)).toEqual(before);
  }
  const approvedCode=withReview(r2.id,reviewer2,v2.artifact.ref,'PASS');f.finish(r2.id,reviewer2);expect(approvedCode.verdict).toBe('PASS');
  expect(()=>f.reserve('qa')).toThrow('前置');
  const c=f.reserve('cases'),caseWriter=f.childFor(c.id,f.tester);
  const cases=f.artifacts.submit(f.source(caseWriter),{attemptId:c.id,clientRequestId:'original-cases',outputKey:'out',sections:f.sections('test-cases'),gitCandidate:null});
  reportValidation(c.id,caseWriter);f.finish(c.id,caseWriter);
  const b=f.reserve('coverage'),product=f.childFor(b.id,f.reviewer),coverageReport=f.publish(b.id,product,'report','review');reportValidation(b.id,product);
  const verified=f.documentEvidence.verify(f.source(product),{attemptId:b.id,clientRequestId:'original-coverage',kind:'review',target:cases.ref,binding:f.binding('coverage'),dimension:'coverage-current'});
  expect(verified.proof.observations[0].status).toBe('pass');
  const coverage=f.evidence.register(f.source(product),{attemptId:b.id,operationRef:verified.operationRef});
  const covered=quality.submitReview(f.source(product),{attemptId:b.id,clientRequestId:'coverage-current-pass',target:cases.ref,binding:f.binding('coverage'),report:coverageReport.ref,
    dimensions:[{name:'coverage-current',verdict:'PASS',evidenceIds:[coverage.id],findings:[]}]});
  f.finish(b.id,product);expect(covered.verdict).toBe('PASS');
  const qa=f.reserve('qa'),tester=f.childFor(qa.id,f.tester),qaReport=f.publish(qa.id,tester,'report','test-report');reportValidation(qa.id,tester);
  expect(qa.inputs.map(i=>i.kind==='artifact'?i.artifact:null)).toEqual([v2.artifact.ref,cases.ref]);
  expect(tester.taskId).not.toBe(author2.taskId);expect(tester.taskId).not.toBe(reviewer2.taskId);
  if(f.software)await expect(f.software.verify(f.source(tester),checkInput(qa.id,v1.artifact.ref,qaCheck,'qa-tries-old-exact-git'),new AbortController().signal)).rejects.toThrow();
  const submit=(evidenceId:string)=>quality.submitReview(f.source(tester),{attemptId:qa.id,clientRequestId:'qa-current-gate',target:v2.artifact.ref,binding:f.binding('qa'),
    report:qaReport.ref,dimensions:[{name:label,verdict:'PASS',evidenceIds:[evidenceId],findings:[]}]});
  expect(()=>submit(e2.id)).toThrow('复核证据不属于实际独立尝试');
  const qaProof=await run(tester,checkInput(qa.id,v2.artifact.ref,qaCheck,'qa-v2-software'));
  const qaReceipt=submit(qaProof.id);expect(qaReceipt.verdict).toBe('PASS');
  f.finish(qa.id,tester);expect(quality.refreshNode(f.runId,'one').status).toBe('PASS');
  expect(quality.deliveryReadiness(f.runId).ready).toBe(true);
  expect(quality.recordedReviewsForArtifact(f.runId,v1.artifact.ref).map(x=>x.id)).toEqual([failedReview.id]);
  expect(git(baselineRoot,'rev-parse','HEAD')).toBe(base);
  expect(git(tree.cwd,'rev-parse','HEAD')).toBe(v2.sha);
  expect(git(tree.cwd,'status','--porcelain=v1')).toBe('');
  save(bridge?'live-software-role-gates.json':'fixture-role-gates.json',{scope:bridge?'actual new software authority against true Git, with controlled carrier and applicable fixture-review facts':'fixture only; software evidence controlled',workId:f.work.id,workRunId:f.runId,currentPlan:f.checked.id,
    v1:{ref:v1.artifact.ref,source:v1.physical,authorReceipt:e1.id,review:failedReview.id},v2:{ref:v2.artifact.ref,source:v2.physical,authorReceipt:e2.id,approvedCode:approvedCode.id,qaReceipt:qaReceipt.id,qaEvidence:qaProof.id},
    cases:cases.ref,independentCoverage:covered.id,roles:[author2.taskId,reviewer2.taskId,tester.taskId],deliveryGateReady:true,originalMain:base,physicalTreeUnchangedAfterQA:true});
}

it('A041 production actor, ordinary Git and author / code-review / audited case-coverage / actual QA gate fixture preflight',async()=>exercise(),20000);
const connectedBridge=()=>{
  const supplied=import.meta.glob('./a041-testing-connector.private.ts',{eager:true})['./a041-testing-connector.private.ts'] as {bridge:SoftwareFixtureBridge}|undefined;
  if(!supplied)throw Error('SoftwareVerificationApprovals and SoftwareEvidenceAuthority bridge not installed in the private source');
  return supplied.bridge;
};
it.skipIf(skippedConnector())('A041 actual software adapter accepts author and current independent QA; wrong exact roles and historical SHA never launch',async()=>{
  await exercise(connectedBridge());
},25000);
it.skipIf(skippedConnector())('A041 managed Seatbelt refusal preserves exact request receipts and refuses a false software PASS',async()=>{
  await exercise(connectedBridge(),true);
},25000);

it.skipIf(skippedConnector())('A041 exact false reference leaves no request and frozen required file missing settles BLOCKED',async()=>{
  await exercise(connectedBridge(),false,true);
},25000);
