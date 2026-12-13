import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,renameSync,readdirSync } from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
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
const boundEvidence=process.env.WILLYOU_A043_I_EVIDENCE;
if(!boundEvidence)throw Error('Missing exact A043 evidence root');
const d21Spec=readFileSync(join(boundEvidence,'spec.md'),'utf8');
const d21Criteria=[...d21Spec.matchAll(/^\| (AC[0-9]{2}) \| ([^\n|]+) \|$/gm)].map(m=>({id:m[1],description:m[2].trim()}));
const storageCriteria=['AC04','AC10','AC11','AC12','AC13','AC14','AC15'];
function fixture({unconfirmed=false,officialMethod=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document',privateLead=false,d21=false}:{unconfirmed?:boolean;officialMethod?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string;privateLead?:boolean;d21?:boolean}={}){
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
      acceptanceCriteria:d21?d21Criteria:[{id:'AC1',description:'准确目标'},{id:'AC2',description:'可检查的结果'}],attachments:[]}});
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
  const missing=[{path:'repair/service.py',producer:ref('future')}],final={integrated:ref('integrate'),validator:{itemId:'final'},validationKey:'final-ac'};
  const author=f.task('one',f.author,{acceptanceCriteriaIds:storageCriteria,access:{...write('repair/storage.py'),paths:[...write('repair/storage.py').paths,{path:'tests/test_storage.py',operation:'write'}]},outputs:implementation(),validation:[
    {key:'check',criterionIds:[],expected:'Local storage SQLite roundtrip and reopen independently works'},
    {key:'deferred-ac',criterionIds:storageCriteria,expected:'Frozen original seven Storage business checks require the future service',defer:{authoredOutputKey:'out',missing,final}}]});
  const review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],inputs:[input('one')],
    outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:[{key:'check',criterionIds:[],expected:'Independent actual fixture review'}]});
  const future=f.task('future',f.reviewer,{acceptanceCriteriaIds:[],dependsOn:[{itemId:'one'},{itemId:'review'}],access:write('repair/service.py'),inputs:[input('one')],outputs:implementation(),validation:[{key:'check',criterionIds:[],expected:'Service source fixture remains independently observed'}]});
  const integration=f.task('integrate',f.reviewer,{acceptanceCriteriaIds:[],dependsOn:[{itemId:'one'},{itemId:'review'},{itemId:'future'}],access:{...write('integration.txt'),paths:[...write('integration.txt').paths,{path:'repair/storage.py',operation:'write'},{path:'tests/test_storage.py',operation:'write'},{path:'repair/service.py',operation:'write'}]},inputs:[input('one'),input('future')],outputs:implementation(),validation:[{key:'check',criterionIds:[],expected:'Real frozen integrated source bytes'}],
    integration:{outputKey:'out',sources:[ref('one'),ref('future')]}});
  const validator=f.task('final',f.tester,{acceptanceCriteriaIds:d21Criteria.map(x=>x.id),dependsOn:[{itemId:'integrate'}],inputs:[input('integrate')],access:{mode:'enforced-read-only',policyRef:'fixture-read-actual-scope',workspace:'shared-directory',paths:[{path:'.',operation:'read'}]},
    outputs:[output('out','test-report',{kind:'test-report',version:1},'test-evidence')],validation:[{key:'final-ac',criterionIds:d21Criteria.map(x=>x.id),expected:'All 28 original D21 business checks against the exact integrated candidate'}]});
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id},target=ref('one');
  return {document:f.doc([author,review,future,integration,validator],{delivery:[ref('integrate')],checks:[{binding,target,reviewer:{itemId:'review'},dimensions:['技术','业务']}]}),missing,final};
}
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,gitPaths=['local.txt'],gitAfterPath,gitMiddlePath,deferredFlow=false,documentFlow=false,textCandidateFlow=false,approveTextCandidate=true,independentDocumentFlow=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document'}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;gitPaths?:string[];gitAfterPath?:string;gitMiddlePath?:string;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;approveTextCandidate?:boolean;independentDocumentFlow?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string}={}){
  const f=fixture({officialMethod,singleLead,singleLeadPolicy,singleLeadArtifactType,privateLead:textCandidateFlow,d21:true});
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
  const checked=f.submit(deferredFlow?deferredPlan(f).document:f.doc(withReview?[author,review,...(middle?[middle]:[]),after]:[author],{delivery:[{node:{itemId:withReview?'after':'one'},outputKey:'out'}],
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
  const rawM14=new M14EvidenceAuthority(f.store);
  const evidence=new BotEvidenceService(attempts,repo,{
    resolve:(_actor,_attempt,operationRef)=>{if(rawM14.owns(operationRef))return rawM14.resolve(_actor,_attempt,operationRef);if(documentFlow)return documentEvidence.resolve(_actor,_attempt,operationRef);const p=proofs.get(operationRef);if(!p)throw Error('no fixture original');return p;},
    verifyRetained:(_source,_attempt,proof)=>rawM14.owns(proof.originalOperationId)?rawM14.verifyRetained(_source,_attempt,proof):authority.retained&&(documentFlow?documentEvidence.verifyRetained(_source,_attempt,proof):[...proofs.values()].some(p=>botCanonicalDigest(p)===botCanonicalDigest(proof))),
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
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,documentEvidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome,textCandidate,rawM14};
}

it('A043 real frozen D21 commands preserve Storage-only deferral and block an incomplete integrated 28-case candidate without professional issuance',async()=>{
  expect(d21Criteria.map(c=>c.id)).toEqual(Array.from({length:28},(_,i)=>'AC'+String(i+1).padStart(2,'0')));
  const f=executionFixture({deferredFlow:true});
  const guard=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
  f.attempts.attachGitInputs(guard);
  f.evidence.attachDeferredMissing((row,target,paths)=>guard.verifyMissing(row,target,paths));
  const env={PATH:'/opt/homebrew/bin:/usr/bin:/bin',HOME:f.root,TMPDIR:f.root,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',GIT_NO_LAZY_FETCH:'1'};
  const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',['-c','core.hooksPath=/dev/null','-C',cwd,...args],{encoding:'utf8',env,stdio:['ignore','pipe','pipe']}).trim();
  const python='/opt/homebrew/bin/python3',oracle=join(boundEvidence!,'oracle','run_oracle.py');
  const hash=(bytes:string|Buffer)=>createHash('sha256').update(bytes).digest('hex');
  const line=(...s:string[])=>s.join(String.fromCharCode(10))+String.fromCharCode(10);
  const pinned=[hash(readFileSync(oracle)),hash(readFileSync(join(boundEvidence!,'oracle','test_acceptance.py')))];
  expect(pinned).toEqual(['aabeed298e874e38d7690134858b5979aed093d7b6816f6eb444e4cefd368f5e','bae791eb7a3c82beccd6c4d825c7c27824c4de3f87db70082144fc3e553efff2']);
  const save=(name:string,v:unknown)=>writeFileSync(join(boundEvidence!,name),JSON.stringify(v,null,2)+String.fromCharCode(10),{mode:0o600});
  const invocation=(name:string,cwd:string,args:string[])=>{
    const physicalCommit=git(cwd,'rev-parse','HEAD'),physicalTree=git(cwd,'rev-parse','HEAD^{tree}');
    const result=spawnSync(python,args,{cwd,env,encoding:'utf8',timeout:12000,maxBuffer:4*1024*1024});
    if(result.error)throw result.error;
    if(result.status===null)throw Error('Subprocess has no observed exit');
    expect(git(cwd,'rev-parse','HEAD')).toBe(physicalCommit);
    const payload={name,command:[python,...args],cwd,physicalCommit,physicalTree,exitCode:result.status,stdout:result.stdout,stderr:result.stderr,
      outputDigest:hash(result.stdout),externalIndependentHostProcess:true};
    save(name+'.json',payload);
    return payload;
  };
  const rawItem=(child:ReturnType<typeof f.childFor>,attemptId:string,capture:ReturnType<typeof invocation>)=>{
    const key='original-local-observation-'+capture.name;
    const state=capture.exitCode===0?'completed':'failed';
    const gen=f.store.sqlite.prepare('SELECT generation FROM capability_runs WHERE run_id=?').pluck().get(child.runId);
    const item=f.store.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':'+gen+':'+key,type:'command_execution',terminalState:state,
      payload:{command:capture.command.join(' '),cwd:capture.cwd,output:capture.stdout||capture.stderr,exitCode:capture.exitCode,
        nativeReceipt:{version:1,source:'codex-item',key,status:state,complete:true}}});
    const registered=f.evidence.register(f.source(child),{attemptId,operationRef:'m14-item:'+item});
    expect(registered.proof.observations).toEqual([expect.objectContaining({kind:'other',target:null,status:capture.exitCode===0?'pass':'fail'})]);
    const normalized=f.rawM14.commandObservation(f.actors.resolve(f.source(child)),f.attempts.row(attemptId),'m14-item:'+item);
    expect(normalized).toMatchObject({snapshotAuthority:'not-established',softwareVerdict:'not-established'});
    return {evidenceId:registered.id,proof:registered.proof,normalized,syntheticM14Carrier:true};
  };
  git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','A043 Fixture');git(f.dir,'config','user.email','a043@example.invalid');
  mkdirSync(join(f.dir,'repair'));
  writeFileSync(join(f.dir,'repair','__init__.py'),line('# Independent disposable repository'));
  writeFileSync(join(f.dir,'repair','domain.py'),line('# Present prerequisite marker; intentionally not a complete D21 implementation'));
  writeFileSync(join(f.dir,'repair','sla.py'),line('# Present prerequisite marker; intentionally not a complete D21 implementation'));
  git(f.dir,'add','repair');git(f.dir,'commit','-m','new isolated fixture prerequisites');
  const service=new BotArtifactService(f.attempts,f.repo,new M14GitArtifactAuthority(f.store,'/usr/bin/git'));
  service.attachGitInputs((row,proof)=>guard.verifyCandidate(row,proof));
  const ordinary=new GitWorkspaces({store:f.store,home:f.root,command:async(cwd,command,args,timeout,options)=>{
    if(command!=='git')throw Error('No dependency installation or unbounded command authorized');
    return runWorkspaceCommand(cwd,'/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','protocol.allow=never',...args],timeout,{...options,strictLocalGit:true});
  }});
  type Child=ReturnType<typeof f.childFor>;
  async function implementation(id:string,child:Child,files:Record<string,string>,mergeInput?:string){
    const base=git(f.dir,'rev-parse','HEAD'),title=Object.keys(files).join(' ');
    const result=await ordinary.create({parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:f.scope.projectId,projectName:'A043 fixture',
      title,cwd:f.dir,baseCommit:base,expectedBranch:'main',expectedRoot:realpathSync(f.dir)});
    if(!result)throw Error('No actual Git registration');
    const root=result.cwd,workspaceId=result.workspace.workspace_id;
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(root,child.taskId);
    if(mergeInput)git(root,'merge','--no-edit',mergeInput);
    for(const p of Object.keys(files)){mkdirSync(dirname(join(root,p)),{recursive:true});writeFileSync(join(root,p),files[p]);}
    git(root,'add','--',...Object.keys(files));git(root,'commit','-m','actual synthetic fixture '+title);
    const sha=git(root,'rev-parse','HEAD');
    const a=service.submit(f.source(child),{attemptId:id,clientRequestId:'physical-'+workspaceId,outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId,commitSha:sha}});
    expect(a.gitProof).toMatchObject({workspaceId,commitSha:sha,baseCommit:base});
    expect(git(root,'status','--porcelain=v1','--untracked-files=all')).toBe('');
    return {a,root,sha,base,workspaceId};
  }
  const a=f.reserve('one');
  const author=f.childFor(a.id,f.author);
  const storage=await implementation(a.id,author,{
    'repair/storage.py':line('import sqlite3','class Storage:', '    def __init__(self, path):','        self.path = path','    def put(self, value):',
      '        with sqlite3.connect(self.path) as db:','            db.execute("create table if not exists item(value text)")','            db.execute("insert into item values (?)", (value,))',
      '    def values(self):','        with sqlite3.connect(self.path) as db:','            return [x[0] for x in db.execute("select value from item order by rowid")]'),
    'tests/test_storage.py':line('from pathlib import Path','from tempfile import TemporaryDirectory','import unittest','from repair.storage import Storage',
      'class StorageLocal(unittest.TestCase):','    def test_local_sqlite_reopen(self):','        with TemporaryDirectory() as d:',
      '            db = Path(d) / "storage.sqlite"','            Storage(db).put("one")','            self.assertEqual(Storage(db).values(), ["one"])','            self.assertTrue(db.is_file())')
  });
  const storageReport=invocation('actual-storage-author-module',storage.root,['-B','-m','unittest','discover','-s','tests']);
  expect(storageReport.exitCode).toBe(0);expect(storageReport.stderr).toContain('Ran 1 test');
  const authorRaw=rawItem(author,a.id,storageReport);
  expect(git(storage.root,'ls-tree','HEAD','--','repair/service.py')).toBe('');
  expect(existsSync(join(storage.root,'repair','service.py'))).toBe(false);
  const d21Storage=invocation('actual-d21-storage-seven',storage.root,['-B','-I',oracle,'--project',storage.root,'--ac',...storageCriteria]);
  const storageOracle=JSON.parse(d21Storage.stdout);
  expect(d21Storage.exitCode).toBe(1);expect(storageOracle).toMatchObject({selected:storageCriteria,cases:7,passed:0,not_passed:7});
  expect(storageOracle.results.every((r:{detail:string;status:string})=>r.status==='ERROR'&&r.detail.includes("No module named 'repair.service'"))).toBe(true);
  const sevenRaw=rawItem(author,a.id,d21Storage);
  const original=deferredPlan(f).missing,observation={kind:'validation-deferred' as const,key:'deferred-ac',status:'blocked' as const,target:storage.a.ref,
    deferredMissing:original,changeFact:null,detail:'Controlled reason classifier referencing the independently executed raw D21 Storage subset'};
  const errors:{classification:string;exit:number;rejection:string;commit:string}[]=[];
  for(const p of [
    {kind:'own',path:'repair/storage.py',module:'repair.storage',mustPark:true},
    {kind:'current prerequisite',path:'repair/domain.py',module:'repair.domain',mustPark:true},
    {kind:'unowned',path:'repair/unowned.py',module:'repair.unowned',mustPark:false},
  ]){
    const actual=join(storage.root,p.path),parked=join(f.root,'parked-'+p.kind.replaceAll(' ','-'));
    if(p.mustPark)renameSync(actual,parked);
    try{
      const probe=invocation('actual-missing-'+p.kind.replaceAll(' ','-'),storage.root,
        ['-B','-I','-c','import importlib,sys; sys.path.insert(0,sys.argv[1]); importlib.import_module(sys.argv[2])',storage.root,p.module]);
      expect(probe.exitCode).toBe(1);expect(probe.stderr).toContain('ModuleNotFoundError');expect(probe.stderr).toContain(p.module);
      let rejection='';
      try{f.record(a.id,author,[{...observation,deferredMissing:[{...original[0],path:p.path}]}]);}catch(e){rejection=(e as Error).message;}
      expect(rejection).toContain('完全匹配的冻结未来依赖');
      errors.push({classification:p.kind,exit:probe.exitCode,rejection,commit:probe.physicalCommit});
    }finally{if(p.mustPark)renameSync(parked,actual);}
  }
  const ambiguous=join(storage.root,'repair','service.py'),outside=join(f.root,'unrelated-inert.txt');
  writeFileSync(outside,'inert fixture');
  symlinkSync(outside,ambiguous);
  try{expect(()=>f.record(a.id,author,[observation])).toThrow('不是无歧义缺失路径');}finally{rmSync(ambiguous);}
  expect(git(storage.root,'status','--porcelain=v1','--untracked-files=all')).toBe('');
  const deferred=f.record(a.id,author,[observation]);
  expect(deferred.proof.observations[0]).toMatchObject({kind:'validation-deferred',status:'blocked',target:storage.a.ref});
  f.record(a.id,author,[{kind:'author-self-test',key:'check',target:storage.a.ref,status:'pass',changeFact:null,detail:'Controlled semantic gate paired with separately observed Python process; not a production software verifier'},
    {kind:'change-fact',key:'new',target:storage.a.ref,status:'pass',changeFact:'new',detail:'Synthetic Storage fixture files'}]);
  expect(f.finish(a.id,author).status).toBe('WAITING');
  expect(()=>f.reserve('future')).toThrow('前置');
  const review=f.reserve('review'),reviewer=f.childFor(review.id,f.reviewer),report=f.publish(review.id,reviewer,'report','review');
  f.validation(review.id,reviewer,report.ref);f.reviewOutcome(review.id,reviewer,storage.a.ref,report.ref,'PASS');f.finish(review.id,reviewer);
  expect(f.quality.nodeGate(f.runId,'one')).toMatchObject({status:'DEFERRED',validation:expect.arrayContaining([{key:'deferred-ac',status:'DEFERRED',evidenceIds:[deferred.id]}])});
  const beforeIntegration=f.quality.deliveryReadiness(f.runId);
  expect(beforeIntegration.ready).toBe(false);
  expect(beforeIntegration.deferrals).toMatchObject([{nodeKey:'one',ready:false,criterionIds:storageCriteria}]);
  git(f.dir,'merge','--ff-only',storage.sha);

  const future=f.reserve('future'),worker=f.childFor(future.id,f.reviewer);
  const servicePart=await implementation(future.id,worker,{'repair/service.py':line('class RepairService:','    def __init__(self, storage, clock):','        self.storage = storage','        self.clock = clock')});
  const controlledUpstream=(attemptId:string,child:Child,target:BotArtifactRef)=>{
    f.record(attemptId,child,[{kind:'author-self-test',key:'check',target,status:'pass',changeFact:null,detail:'Controlled semantic setup for the host only; candidate is intentionally incomplete'},
      {kind:'change-fact',key:'new',target,status:'pass',changeFact:'new',detail:'Synthetic integration fixture scope'}]);
    expect(f.finish(attemptId,child).status).toBe('PASS');
  };
  controlledUpstream(future.id,worker,servicePart.a.ref);
  const integration=f.reserve('integrate'),integrator=f.childFor(integration.id,f.reviewer);
  const integrated=await implementation(integration.id,integrator,{'integration.txt':line('Actual combined snapshot, intentionally not a conforming D21 application')},servicePart.sha);
  controlledUpstream(integration.id,integrator,integrated.a.ref);
  expect(git(integrated.root,'merge-base','--is-ancestor',storage.sha,integrated.sha)).toBe('');
  expect(git(integrated.root,'merge-base','--is-ancestor',servicePart.sha,integrated.sha)).toBe('');
  git(f.dir,'merge','--ff-only',integrated.sha);
  const final=f.reserve('final'),tester=f.childFor(final.id,f.tester);
  const targetInput=final.inputs.find(i=>i.kind==='artifact'&&i.artifact.versionId===integrated.a.ref.versionId);
  expect(targetInput).toBeTruthy();
  expect(f.plans.hostNode(f.runId,'final').node.contract.task.validation[0].criterionIds).toEqual(d21Criteria.map(c=>c.id));
  const integOracle=invocation('actual-d21-exact-integrated-28',integrated.root,['-B','-I',oracle,'--project',integrated.root]);
  const integrationReport=JSON.parse(integOracle.stdout);
  expect(integOracle.exitCode).toBe(1);
  expect(integrationReport).toMatchObject({cases:28,selected:d21Criteria.map(c=>c.id)});
  expect(integrationReport.results).toHaveLength(28);expect(integrationReport.not_passed).toBeGreaterThan(0);
  expect(integOracle.physicalCommit).toBe(integrated.sha);
  expect(git(integrated.root,'status','--porcelain=v1','--untracked-files=all')).toBe('');
  const integRaw=rawItem(tester,final.id,integOracle);
  f.publish(final.id,tester,'out','test-report');
  const finalGate=f.finish(final.id,tester),delivery=f.quality.deliveryReadiness(f.runId);
  expect(finalGate.status).toBe('NOT_EXECUTED');
  expect(delivery.ready).toBe(false);
  expect(delivery.deferrals).toMatchObject([{ready:false,integrated:integrated.a.ref,criterionIds:storageCriteria}]);
  expect(f.quality.nodeGate(f.runId,'one').status).toBe('DEFERRED');
  expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind IN ('work-delivery-requested','work-delivery-verified')").pluck().get(f.runId)).toBe(0);
  for(const child of [author,reviewer,worker,integrator,tester])f.store.finishRun(child.runId,child.taskId,'stopped',null);
  save('result.json',{case:'M17-A043',contract:'unchanged D21 original 28 IDs, D22 original Storage subset',softwareCandidate:'new deliberately incomplete synthetic project, never a delivery candidate',
    sourceAuthority:'Production Git/SQLite and process-observed external oracle; controlled provider/semantic carriers used only for explicit fixture setup',
    oracleSHA256:pinned,workId:f.work.id,workRunId:f.runId,storage:{commit:storage.sha,workspaceId:storage.workspaceId,independentCommand:storageReport.exitCode,originalSevenOracle:storageOracle.results.map((r:{ac:string;status:string})=>[r.ac,r.status]),authorRaw,sevenRaw},
    actualMissingNegatives:errors,physicalAmbiguousSymlinkRejected:true,deferralBeforeIntegration:beforeIntegration.deferrals,
    integrated:{commit:integrated.sha,tree:integOracle.physicalTree,workspaceId:integrated.workspaceId,target:integrated.a.ref,actualInput:targetInput,oracleExit:integOracle.exitCode,results:integrationReport.results.map((r:{ac:string;status:string})=>[r.ac,r.status]),
      passed:integrationReport.passed,notPassed:integrationReport.not_passed,raw:integRaw,productionGate:finalGate.status,deferral:delivery.deferrals,deliveryReady:delivery.ready},
    noProductionTrustedSoftwareRunnerOrQAIdentity:true,noActualModelNoExternalNetworkNoGUI:true});
},45000);
