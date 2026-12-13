import { SoftwareEvidenceAuthority } from './software-evidence-authority';
import { SoftwareVerificationApprovals, softwareVerificationApprovalEvidence } from './software-verification-approvals';
import { assertBundledSoftwareNode, probeBundledSoftwareNode } from './software-node-runtime';
const WILLYOU_PRIVATE_A033_ROOT=process.env.WILLYOU_A033_ROOT!;
if (!WILLYOU_PRIVATE_A033_ROOT.startsWith('/private/tmp/willyou-a033-missing-same-sha.')) throw Error('Private test only');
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
  const root=join(WILLYOU_PRIVATE_A033_ROOT,scenario);
  const dir=join(root,'project');mkdirSync(root,{mode:0o700});mkdirSync(dir,{mode:0o700});mkdirSync(join(root,'userData'),{mode:0o700});const db=new Database(join(root,'userData','smartdd.db'));dbs.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A033 本地冻结 Git',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','Synthetic fixture','codex',1,2),('wrong-profile','Other synthetic','codex',1,2);");
  db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('dir','project',dir,1,2);
  const methodStore=officialMethod?new OfficialBotMethods(db,root):undefined;methodStore?.install();
  const time=()=>timestamp,works=new BotWorkService(db,join(root,'userData','bot-work-content'),{now:time,monotonic:()=>1000000});
  const bots=new BotConfigurationService(db,join(root,'userData','bot-content'),{now:time,officialMethodAvailable:id=>methodStore?.status(id)?.available===true});
  const teams=new BotTeamService(bots,time,undefined,works.clock);
  const configuration:BotConfigInput={name:'Fixture',description:'Synthetic model fixture only',avatar:{kind:'initials',color:'#cccccc'},
    workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'profile',model:'sample',effort:'high'},skills:[],
    soul:'仅已确认目标',scope:'仅已授权输入',sop:'按证据核验'};
  const templates=(singleLead?['lead']:['lead','author','reviewer','tester']).map(roleKey=>bots.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],skills:roleKey==='author'&&methodStore?['grilling','code-review'].map(key=>({kind:'catalog' as const,capabilityId:methodStore.officialId(key)})):[]}}));
  const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
  const team=teams.createTeam({projectId:'project',name:'A033 精确候选独立验证',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const other=teams.createTeam({projectId:'other',name:'Other team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const member=(role:string)=>{const m=team.members.find(m=>m.revision.config.roleKeys.includes(role));if(!m)throw Error('member missing');return m;};
  const leader=member('lead'),author=singleLead?leader:member('author'),reviewer=singleLead?leader:member('reviewer'),tester=singleLead?leader:member('tester');
  const draft=works.createDraft({projectId:'project',teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:'new actual goal',directoryId:'dir',
    requirement:{title:'A033 同一提交 · '+scenario,markdown:'# Goal\nA: fixed behavior.\nAcceptance: clear evidence.',workTypeId:null,
      acceptanceCriteria:[{id:'AC1',description:'约定标准样本应输出 due_count=3'},{id:'AC2',description:'独立边缘输入须按此 Work 已确认的预期核验'}],attachments:[]}});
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
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,gitPaths=['local.txt'],gitAfterPath,gitMiddlePath,deferredFlow=false,documentFlow=false,textCandidateFlow=false,approveTextCandidate=true,independentDocumentFlow=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document',templateMatrix=false,upstreamAfterPass=false,independentDownstreamGate=false,softwareBridge=undefined,caseMode='v1'}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;gitPaths?:string[];gitAfterPath?:string;gitMiddlePath?:string;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;approveTextCandidate?:boolean;independentDocumentFlow?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string;templateMatrix?:boolean;upstreamAfterPass?:boolean;independentDownstreamGate?:boolean;softwareBridge?:SoftwareFixtureBridge;caseMode?:CaseMode}={}){
  const f=fixture({officialMethod,singleLead,singleLeadPolicy,singleLeadArtifactType,privateLead:textCandidateFlow});
  const ruleId=randomUUID(),coverageId=randomUUID();
  const binding=(checkKey:string)=>({kind:'team-rule' as const,ruleId:checkKey==='coverage'?coverageId:ruleId,checkKey});
  const team=f.teams.getTeam({projectId:f.scope.projectId,teamId:f.scope.teamId});
  f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,
    rules:{ordinaryBugReview:{kind:'default-skip'},rules:[
      {id:ruleId,name:'Approved independent verification fixture',enabled:true,when:[{kind:'template-kind',value:'implementation'}],checks:[
        {key:'qa',kind:'test',memberId:f.tester.id,dimensions:['due-count'],independentOf:['author','reviewer'],predecessorKeys:[],waitForKinds:['coverage']}]},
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
  const cases=f.task('cases',f.tester,{acceptanceCriteriaIds:[],outputs:[output('out','qa-cases',{kind:'test-cases',version:1})],validation:documentValidation([],'out','baseline')});
  const coverage=f.task('coverage',f.reviewer,{acceptanceCriteriaIds:[],dependsOn:[{itemId:'cases'}],inputs:[currentInput('cases','qa-cases')],
    outputs:[output('report','coverage-review',{kind:'review',version:1},'review-evidence')],validation:documentValidation([],'report','verdict')});
  const qa=f.task('qa',f.tester,{acceptanceCriteriaIds:[],dependsOn:[{itemId:'one'},{itemId:'coverage'}],
    inputs:[currentInput('one','implementation'),currentInput('cases','qa-cases')],
    outputs:[output('report','qa-report',{kind:'test-report',version:1},'test-evidence')],validation:documentValidation([],'report','results')});
  const document=f.doc([author,cases,coverage,qa],{delivery:[target],checks:[
    {binding:binding('qa'),target,reviewer:{itemId:'qa'},dimensions:['due-count']},
    {binding:binding('coverage'),target:sourceRef('cases'),reviewer:{itemId:'coverage'},dimensions:['coverage-current'],documentChecks:[{
      dimension:'coverage-current',check:{kind:'section-text',outputKey:'out',section:'cases',match:'equals',text:caseSection(caseMode)}}]},
  ]});
  const checked=f.submit(document);
  expect(checked.state,JSON.stringify(checked.diagnostics)).toBe('validated');
  const rejectedPlans:ReturnType<typeof f.submit>[]=[];
  const approvals=softwareBridge?.approvals(f);
  const grants=softwareBridge?[
    {workId:f.work.id,projectId:f.scope.projectId,teamId:f.scope.teamId,confirmationId:f.work.confirmation!.id,
      planId:checked.id,planDigest:checked.digest!,nodeKey:'one',memberId:f.author.id,memberRevisionId:f.author.revision.id,
      target,check:{kind:'author-self-test' as const,key:'check'},recipe:approvedRecipe},
    {workId:f.work.id,projectId:f.scope.projectId,teamId:f.scope.teamId,confirmationId:f.work.confirmation!.id,
      planId:checked.id,planDigest:checked.digest!,nodeKey:'qa',memberId:f.tester.id,memberRevisionId:f.tester.revision.id,
      target,check:{kind:'actual-test' as const,binding:binding('qa'),dimension:'due-count'},recipe:approvedQARecipe},
  ]:[];
  const launch=softwareBridge?new BotLaunchService(f.works,f.teams,{
    inspect: context=>({executionFactsDigest:botCanonicalDigest({grants}),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?f.plans.checkForLaunch(context):
      {key,state:'verified',expected:'controlled actor prerequisites only',actual:'actual frozen software approval fixture',evidence:['authorization','enforced-access'].includes(key)?grants.map(g=>softwareBridge.approvalEvidence(g)):[{id:'fixture-'+key,digest:botCanonicalDigest(key)}]})}),
    accept:(context,runId,snapshotId)=>{f.plans.sealForRun(context,runId);for(const grant of grants)approvals!.registerAccepted(runId,snapshotId,grant);},
  }):null;
  const run=launch?(()=>{const p=launch.prepareWork(f.launchInput(checked));expect(p.state).toBe('prepared');return launch.acceptWork({...f.originScope,clientRequestId:p.clientRequestId,intentDigest:p.intentDigest,prepareId:p.prepareId});})():f.accept(checked);
  const runId=String(run.run?.id);expect(run.state).toBe('accepted');
  const content=new BotContentStore(f.db,join(f.root,'userData','bot-work-content'),()=>timestamp);
  const repo=new BotArtifactRepository(f.db,content,f.plans);
  const authority={dispatch:true,actions:true,drain:true,retained:true,reattempt:true,softwareRetry:undefined as ((old:ReturnType<BotAttemptService['row']>)=>boolean)|undefined,lifecycle:undefined as M14AttemptLifecycleAuthority|undefined};
  const attempts=new BotAttemptService(f.works,f.actors,f.plans,content,repo,{
    authorizeDispatch:()=>authority.dispatch,authorizeAction:()=>authority.actions,verifyTerminal:(attempt,turn)=>authority.lifecycle?authority.lifecycle.terminal(attempt,turn):authority.drain&&['completed','failed','canceled','interrupted'].includes(turn.status),
    verifyNeverIssuedTerminal:(attempt,turn)=>authority.lifecycle?.neverIssuedTerminal(attempt,turn)===true,
    authorizeReattempt:(old,reason)=>reason==='verification-retry'&&authority.softwareRetry?authority.softwareRetry(old):authority.lifecycle?(authority.lifecycle.authorizeSafeTransientRetry(old,reason)||authority.lifecycle.authorizeBusinessRework(old,reason)):authority.reattempt,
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


const box=WILLYOU_PRIVATE_A033_ROOT;
let scenario:'BLOCKED'|'FAIL';
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const save=(name:string,data:unknown)=>writeFileSync(join(box,'evidence',name),JSON.stringify(data,null,2)+'\n',{mode:0o600});
const nativeRoot='/private/tmp/willyou-a033-recovery-code.qGaZtbav/package/mac-arm64/WillYou.app/Contents/Resources/native';
const node=realpathSync(join(nativeRoot,'software-node','arm64','node'));
const approvedRecipe={node,executableDigest:sha(readFileSync(node)),libraries:[] as {path:string;digest:string}[],
  entry:'tally.mjs',requiredFiles:['input.json','rules/limit.txt'],cases:[{id:'due-count',stdin:'',args:[],
  expectedStdout:'{"due_count":3}\n',expectedStderr:'',expectedExitCode:0}]};
type CaseMode='v1';
const originalCases=JSON.parse(readFileSync(join(box,'data','qa-frozen-cases.json'),'utf8')) as typeof approvedRecipe.cases;
function frozenCases(){
  const cases=originalCases.map(c=>scenario==='BLOCKED'&&c.id==='due-from-stdin'?{...c,expectedStdout:'{"due_count":3}\n'}:c);
  const json=JSON.stringify({schema:'willyou-software-cases/v1',cases},null,2);
  return {cases,markdown:'独立冻结用例与实际的验收预期。\n\n```willyou-software-cases\n'+json+'\n```'};
}
const caseSection=(_mode:CaseMode)=>frozenCases().markdown;
const approvedQARecipe={...approvedRecipe,
  get requiredFiles(){return scenario==='BLOCKED'?[...approvedRecipe.requiredFiles,'necessary-fixture.txt']:approvedRecipe.requiredFiles;},
  get cases(){return frozenCases().cases;}};
type Check={kind:'author-self-test';key:string}|{kind:'actual-test';binding:{kind:'team-rule';ruleId:string;checkKey:string};dimension:string};
type ApprovalInput={workId:string;projectId:string;teamId:string;confirmationId:string;planId:string;planDigest:string;nodeKey:string;memberId:string;memberRevisionId:string;target:{node:{itemId:string};outputKey:string};check:Check;recipe:typeof approvedRecipe};
type AcceptedApprovals={registerAccepted(runId:string,snapshotId:string,input:ApprovalInput):unknown};
type SoftwareAuthorityContract=EvidenceAuthority&{
  verify(source:BotPlanActor,input:{attemptId:string;clientRequestId:string;target:BotArtifactRef;check:Check},signal:AbortSignal):Promise<{operationRef:string;status:string;settled:boolean;duplicate:boolean;blockedReason?:string}>;
  receipt(source:BotPlanActor,attemptId:string,clientRequestId:string):unknown;
};
type SoftwareFixtureBridge={
  approvals(f:ReturnType<typeof fixture>):AcceptedApprovals;
  approvalEvidence(input:ApprovalInput):{id:string;digest:string};
  connect(f:ReturnType<typeof fixture>&{attempts:BotAttemptService;repo:BotArtifactRepository;quality:BotQualityService;gitAuthority:M14GitArtifactAuthority;approvals:AcceptedApprovals}):SoftwareAuthorityContract;
};
const privateSoftware=(r:string)=>join(r,'userData','bot-software-verification');
type EvidenceAuthority=import('./evidence-service').EvidenceAuthority;
const bridge:SoftwareFixtureBridge={
  approvals: f=>new SoftwareVerificationApprovals({db:f.db,actors:f.actors,plans:f.plans,
    validateRuntime:recipe=>assertBundledSoftwareNode(nativeRoot,recipe),
    probeEnvironment:recipe=>probeBundledSoftwareNode(nativeRoot,privateSoftware(f.root),recipe)}),
  approvalEvidence: softwareVerificationApprovalEvidence,
  connect: f=>new SoftwareEvidenceAuthority({attempts:f.attempts,artifacts:f.repo,
    approvals:f.approvals as SoftwareVerificationApprovals,quality:f.quality,git:f.gitAuthority,root:privateSoftware(f.root)}),
};

const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',cwd,'-c','core.hooksPath=/dev/null','-c','protocol.allow=never',...args], {
  encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin',HOME:box,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',
    GIT_AUTHOR_DATE:'2026-12-09T13:00:00Z',GIT_COMMITTER_DATE:'2026-12-09T13:00:00Z'},stdio:['ignore','pipe','pipe'],
}).trim();

async function seed(mode:typeof scenario){
  scenario=mode;
  const f=executionFixture({softwareBridge:bridge}),{quality,repo,attempts}=f;
  const baseline=realpathSync(f.dir);
  git(baseline,'init','--initial-branch=main');git(baseline,'config','user.name','A033 local controlled author');git(baseline,'config','user.email','fixture@example.invalid');
  mkdirSync(join(baseline,'rules'));
  writeFileSync(join(baseline,'rules','limit.txt'),'18\n');
  writeFileSync(join(baseline,'input.json'),'{"amounts":[-2,7,18,30,42]}\n');
  const tally=readFileSync(join(box,'data','tally.mjs'),'utf8');
  writeFileSync(join(baseline,'tally.mjs'),tally);
  git(baseline,'add','--','rules/limit.txt','input.json','tally.mjs');git(baseline,'commit','-m','Original exact baseline');
  const base=git(baseline,'rev-parse','HEAD');
  const a=f.reserve('one'),author=f.childFor(a.id,f.author);
  const workspaces=new GitWorkspaces({store:f.store,home:f.root,command:async(cwd,command,args,timeout,options)=>{
    if(command!=='git')throw Error('Only local Git setup is allowed');
    return runWorkspaceCommand(cwd,'/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','protocol.allow=never',...args],timeout,{...options,strictLocalGit:true});
  }});
  const workspace=await workspaces.create({parentTaskId:f.actor.taskId,childTaskId:author.taskId,projectId:'project',projectName:'A033 private',
    title:'Original A033 implementation V1',cwd:baseline,expectedBranch:'main',expectedRoot:baseline,baseCommit:base});
  if(!workspace)throw Error('Original Git worktree not allocated');
  f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(workspace.cwd,author.taskId);
  writeFileSync(join(workspace.cwd,'tally.mjs'),tally+'\n// Exact approved candidate V1 shared by the two scopes.\n');
  git(workspace.cwd,'add','--','tally.mjs');git(workspace.cwd,'commit','-m','Exact approved candidate V1');
  const commit=git(workspace.cwd,'rev-parse','HEAD'),hashBefore=sha(readFileSync(join(workspace.cwd,'tally.mjs')));
  const storeArtifacts=new BotArtifactService(attempts,repo,f.gitAuthority),gitInputs=new M14GitInputAuthority({store:f.store,attempts,artifacts:repo,plans:f.plans});
  storeArtifacts.attachGitInputs((row,proof)=>gitInputs.verifyCandidate(row,proof));
  const artifact=storeArtifacts.submit(f.source(author),{attemptId:a.id,clientRequestId:'candidate-v1',outputKey:'out',sections:f.sections('implementation'),
    gitCandidate:{workspaceId:workspace.workspace.workspace_id,commitSha:commit}});
  expect(artifact.gitProof).toMatchObject({baseCommit:base,commitSha:commit});
  const physicalSource=f.gitAuthority.historicalSource(repo.exact(f.runId,artifact.ref,true),f.scope.projectId,f.scope.teamId).after;
  expect(physicalSource).toMatchObject({cwd:workspace.cwd,ref:commit,commit});
  const software=f.software!;
  async function verify(attemptId:string,child:ReturnType<typeof f.childFor>,check:Check,requestId:string,expected:string){
    const input={attemptId,clientRequestId:requestId,target:artifact.ref,check};
    const receipt=await software.verify(f.source(child),input,new AbortController().signal);
    expect(receipt).toMatchObject({status:expected,duplicate:false,settled:true});
    const indexed=software.receipt(f.source(child),attemptId,requestId);
    expect(indexed).toMatchObject({operationRef:receipt.operationRef,status:expected,settled:true});
    expect(await software.verify(f.source(child),input,new AbortController().signal)).toMatchObject({operationRef:receipt.operationRef,duplicate:true,status:expected});
    const evidence=f.evidence.register(f.source(child),{attemptId,operationRef:receipt.operationRef});
    expect(evidence.proof.observations).toMatchObject([{key:check.kind==='author-self-test'?check.key:check.dimension,status:expected,target:artifact.ref}]);
    return {receipt,evidence,requestId};
  }
  function validate(attemptId:string,child:ReturnType<typeof f.childFor>){
    const observed=f.documentEvidence.verify(f.source(child),{attemptId,clientRequestId:'exact-report-validation',kind:'validation',validationKey:'check'});
    expect(observed.proof.observations[0].status).toBe('pass');
    f.evidence.register(f.source(child),{attemptId,operationRef:observed.operationRef});
  }
  function dimension(attemptId:string,child:ReturnType<typeof f.childFor>,target:BotArtifactRef,binding:ReturnType<typeof f.binding>,name:string){
    const observed=f.documentEvidence.verify(f.source(child),{attemptId,clientRequestId:'verified-criterion-'+name,kind:'review',target,binding,dimension:name});
    expect(observed.proof.observations[0].status).toBe('pass');
    const {id}=f.evidence.register(f.source(child),{attemptId,operationRef:observed.operationRef});
    return {name,verdict:'PASS' as const,evidenceIds:[id],findings:[]};
  }
  const authorTest=await verify(a.id,author,{kind:'author-self-test',key:'check'},'author-exact-v1','pass');
  f.finish(a.id,author);
  const c=f.reserve('cases'),writer=f.childFor(c.id,f.tester),cases=f.artifacts.submit(f.source(writer),{attemptId:c.id,clientRequestId:'same-frozen-cases',outputKey:'out',
    sections:{...f.sections('test-cases'),cases:frozenCases().markdown},gitCandidate:null});
  validate(c.id,writer);f.finish(c.id,writer);
  const k=f.reserve('coverage'),coverer=f.childFor(k.id,f.reviewer),coverReport=f.publish(k.id,coverer,'report','review');
  validate(k.id,coverer);
  const coverBinding=f.binding('coverage');
  const cover=quality.submitReview(f.source(coverer),{attemptId:k.id,clientRequestId:'exact-cases-coverage',target:cases.ref,binding:coverBinding,report:coverReport.ref,
    dimensions:[dimension(k.id,coverer,cases.ref,coverBinding,'coverage-current')]});
  expect(cover.verdict).toBe('PASS');f.finish(k.id,coverer);
  const q=f.reserve('qa'),qa=f.childFor(q.id,f.tester);
  expect(qa.taskId).not.toBe(author.taskId);
  const binding=f.binding('qa'),key='rule:'+binding.ruleId+':'+binding.checkKey;
  const qaCheck:Check={kind:'actual-test',binding,dimension:'due-count'};
  const observed=await verify(q.id,qa,qaCheck,'original-independent-v1',mode.toLowerCase());
  const detail=observed.evidence.proof.observations[0].detail;
  if(mode==='BLOCKED')expect(observed.receipt.blockedReason).toBe('candidate-files-missing');
  else expect(observed.evidence.proof.fullOutput?.complete).toBe(true);
  const report=f.artifacts.submit(f.source(qa),{attemptId:q.id,clientRequestId:'qa-original-report',outputKey:'report',
    sections:{...f.sections('test-report'),environment:detail},gitCandidate:null});
  validate(q.id,qa);
  const findings=mode==='FAIL'?[{id:'A033-EDGE',location:'tally.mjs / due-from-stdin',description:'实际独立边缘输入的输出与已批准预期不符'}]:[];
  const submit={attemptId:q.id,clientRequestId:'review-decision-original',target:artifact.ref,binding,report:report.ref,
    dimensions:[{name:'due-count',verdict:mode,evidenceIds:[observed.evidence.id],findings}]};
  const receipt=quality.submitReview(f.source(qa),submit);
  expect(receipt).toMatchObject({verdict:mode,targetVersionId:artifact.ref.versionId,reportVersionId:report.ref.versionId,reviewerId:f.tester.id});
  const before=quality.failureCycle(artifact.artifactId,key);
  let attemptedReclassificationError:string|null=null;
  if(mode==='FAIL'){
    try{quality.submitReview(f.source(qa),{...submit,clientRequestId:'attempt-reclassify-known-fail',dimensions:submit.dimensions.map(row=>({...row,verdict:'BLOCKED',findings:[]}))});}
    catch(e){attemptedReclassificationError=(e as Error).message;}
    expect(attemptedReclassificationError).toMatch(/已有明确判决|已知明确失败/);
    expect(quality.failureCycle(artifact.artifactId,key)).toEqual(before);
  }
  expect(before).toMatchObject({count:mode==='BLOCKED'?0:1,executionFault:false});
  f.finish(q.id,qa);
  const gate=quality.refreshNode(f.runId,'one');
  expect(gate.status).toBe(mode);
  expect(gate.gates).toContainEqual(expect.objectContaining({key,status:mode,receiptId:receipt.id,targetVersionId:artifact.ref.versionId}));
  expect(quality.deliveryReadiness(f.runId).ready).toBe(false);
  expect(repo.history(f.runId,artifact.artifactId).map(v=>[v.ref.versionId,v.ref.ordinal])).toEqual([[artifact.ref.versionId,1]]);
  expect(git(workspace.cwd,'rev-parse','HEAD')).toBe(commit);
  expect(git(workspace.cwd,'status','--porcelain=v1')).toBe('');
  expect(sha(readFileSync(join(workspace.cwd,'tally.mjs')))).toBe(hashBefore);
  expect(git(baseline,'rev-parse','HEAD')).toBe(base);
  const end=f.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='software-verification-finished' AND causation_id=?").pluck().get(f.runId,observed.receipt.operationRef.slice('software-check:'.length)) as string;
  const termination=JSON.parse(end),actualRawReport=termination.report?JSON.parse(repo.content.read(repo.owner(f.work.id),'evidence',termination.report).toString('utf8')):null;
  if(mode==='FAIL'){
    expect(actualRawReport.snapshot.commit).toBe(commit);
    expect(actualRawReport.cases.find((v:{id:string})=>v.id==='due-from-stdin')).toMatchObject({status:'fail',exitCode:0});
    expect(actualRawReport.isolation).toEqual({snapshotWritable:false,originalReadable:false,scratchRoundTrip:true});
  }
  expect(mode).toBe('BLOCKED');
  expect(commit).toBe('d33908e8878b04caaafc9e6b2e8555662d592c1a');
  const canary=join(workspace.cwd,'necessary-fixture.txt');
  expect(existsSync(canary)).toBe(false);
  const treePaths=()=>git(workspace.cwd,'ls-tree','-r','--name-only',commit).split('\n');
  const frozenPaths=treePaths();
  expect(frozenPaths).toEqual(['input.json','rules/limit.txt','tally.mjs']);
  expect(termination).toMatchObject({status:'blocked',blockedReason:'candidate-files-missing',report:null});
  expect(authorTest.receipt.status).toBe('pass');

  const preflight=probeBundledSoftwareNode(nativeRoot,privateSoftware(f.root),approvedQARecipe);
  expect(preflight).toMatchObject({version:'v24.24.0',isolation:{snapshotWritable:false,originalReadable:false,scratchRoundTrip:true}});
  const original=attempts.row(q.id),blockages=quality.verificationRetryBlockages(original);
  expect(original).toMatchObject({id:q.id,state:'completed'});
  expect(original.settled_at).not.toBeNull();
  expect(blockages).toHaveLength(1);
  expect(blockages?.[0]).toMatchObject({target:artifact.ref,dimension:'due-count'});
  const native=new NativeDocumentWorkRuntime({store:f.store,attempts,softwareEvidence:software as SoftwareEvidenceAuthority} as unknown as ConstructorParameters<typeof NativeDocumentWorkRuntime>[0]);
  const gateCalls:{attemptId:string;allowed:boolean}[]=[];
  f.authority.softwareRetry=old=>{
    const allowed=native.context.reattempt?.(old,'verification-retry')===true;
    gateCalls.push({attemptId:old.id,allowed});
    return allowed;
  };
  const counts=()=>{
    const table=(name:string)=>Number(f.db.prepare('SELECT count(*) FROM '+name).pluck().get());
    return {attempts:table('bot_execution_attempts'),handoffs:table('bot_handoffs'),nativeTurns:table('agent_turns'),
      delegations:table('agent_delegations'),nativeDelegationAttempts:table('agent_delegation_attempts'),
      reviewReceipts:table('bot_review_receipts'),
      explicitRetry:Number(f.db.prepare("SELECT count(*) FROM bot_execution_attempts WHERE work_run_id=? AND reason='verification-retry'").pluck().get(f.runId)),
      nativeIssue:f.db.prepare("SELECT id,causation_id FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent' ORDER BY seq").all(f.runId),
      softwareStart:f.db.prepare("SELECT id,causation_id FROM bot_work_events WHERE work_run_id=? AND kind='software-verification-started' ORDER BY seq").all(f.runId)};
  };
  const originalCounts=counts();
  const lead=f.source(f.actor),request=f.input('qa','Retry original exact QA after current software environment preflight');
  const tryRetry=()=>{
    let error:string|null=null;
    try{attempts.reserveReattempt(lead,request,q.id,'verification-retry');}catch(e){error=(e as Error).message;}
    return error;
  };
  const nativeBeforeUntracked=native.context.reattempt?.(original,'verification-retry');
  const missingError=tryRetry();
  expect(nativeBeforeUntracked).toBe(false);
  expect(missingError).toBe('缺原尝试明确安全终态及受权续接凭据');
  expect(counts()).toEqual(originalCounts);

  const expectedFacts={status:'?? necessary-fixture.txt',gitHead:commit,
    originalCommitStillMissing:true,hostError:missingError,productionNativeGate:false};
  writeFileSync(canary,'A033 synthetic untracked local check only\n',{flag:'wx',mode:0o600});
  let untracked;
  try{
    untracked={status:git(workspace.cwd,'status','--porcelain=v1'),gitHead:git(workspace.cwd,'rev-parse','HEAD'),
      originalCommitStillMissing:!treePaths().includes('necessary-fixture.txt'),
      hostError:tryRetry(),productionNativeGate:native.context.reattempt?.(original,'verification-retry')};
    expect(untracked).toEqual(expectedFacts);
    expect(counts()).toEqual(originalCounts);
  }finally{rmSync(canary,{force:true});}

  expect(gateCalls).toEqual([{attemptId:q.id,allowed:false},{attemptId:q.id,allowed:false}]);
  expect(quality.failureCycle(artifact.artifactId,key)).toEqual(before);
  expect(quality.refreshNode(f.runId,'one').gates).toContainEqual(expect.objectContaining({key,status:'BLOCKED',receiptId:receipt.id,targetVersionId:artifact.ref.versionId}));
  expect(repo.history(f.runId,artifact.artifactId).map(v=>[v.ref.versionId,v.ref.ordinal])).toEqual([[artifact.ref.versionId,1]]);
  const afterGit={commit:git(workspace.cwd,'rev-parse','HEAD'),tree:git(workspace.cwd,'rev-parse','HEAD^{tree}'),status:git(workspace.cwd,'status','--porcelain=v1'),
    originalBaseHead:git(baseline,'rev-parse','HEAD'),candidateFileSha:sha(readFileSync(join(workspace.cwd,'tally.mjs')))};
  expect(afterGit).toEqual({commit,tree:git(workspace.cwd,'rev-parse',commit+'^{tree}'),status:'',originalBaseHead:base,candidateFileSha:hashBefore});
  expect(readdirSync(privateSoftware(f.root))).toEqual([]);
  save('retry-refused.json',{authorVersion:artifact.ref,approvedIndependentRecipeRequired:approvedQARecipe.requiredFiles,originalGitTreePaths:frozenPaths,actualNativePreflight:preflight,
    executable:node,executableSHA256:approvedRecipe.executableDigest,hostWorkerPid:process.pid,originalQualityReceipt:receipt.id,
    originalIndependentSoftwareOperation:observed.receipt,independentAttempt:{id:original.id,state:original.state,settledAt:original.settled_at},
    qualityBlockageCount:blockages?.length,failureCycle:before,nativeBeforeUntracked,hostReserveError:missingError,
    gateCalls,originalCounts,finalCounts:counts(),untracked,finalGit:afterGit,scratchEmpty:true,
    scope:'Real author fixed runner, committed approval/evidence, healthy packaged Node, production native retry gate and reserve. Actor and safe terminal use controlled fixture prerequisites.'});
  f.store.endTurn(f.actor.turnId,'completed');
  const active=f.db.prepare('SELECT run_id,task_id FROM capability_runs WHERE ended_at IS NULL').all() as {run_id:string;task_id:string}[];
  for(const item of active)f.store.finishRun(item.run_id,item.task_id,'stopped',null);
  expect(f.db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()).toBe(0);
  expect(f.db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);
  expect(f.db.pragma('quick_check',{simple:true})).toBe('ok');expect(f.db.pragma('foreign_key_check')).toEqual([]);
  f.db.pragma('wal_checkpoint(TRUNCATE)');f.db.close();
  const evidence={kind:mode,dbSha256:sha(readFileSync(join(f.root,'userData','smartdd.db'))),root:f.root,data:join(f.root,'userData'),project:baseline,
    projectId:f.scope.projectId,teamId:f.team.id,teamName:f.team.name,groupId:f.team.groupId,workId:f.work.id,workRunId:f.runId,title:f.work.requirement.title,
    candidate:{commit,base,tallySha256:hashBefore,path:join(workspace.cwd,'tally.mjs'),workspaceId:workspace.workspace.workspace_id,ref:artifact.ref,author,attemptId:a.id},storedAuthorTest:authorTest,
    review:{caseCoverage:cover,qa:{...observed,actor:qa,attemptId:q.id,report:report.ref,receipt,count:before.count,key,attemptedReclassificationError,detail,findings,termination,actualRawReport}},
    projectedGate:gate.gates.find(entry=>entry.key===key)};
  save('seed-'+mode+'.json',evidence);
  return evidence;
}

it('A033 candidate SHA missing a mandatory file cannot retry despite healthy bundled runtime',async()=>{ await seed('BLOCKED'); },50000);
