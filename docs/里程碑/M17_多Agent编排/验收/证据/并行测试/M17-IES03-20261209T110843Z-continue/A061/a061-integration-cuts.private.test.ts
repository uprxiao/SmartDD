import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,renameSync,readdirSync,statSync,fsyncSync,openSync,closeSync } from 'node:fs';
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
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,gitPaths=['local.txt'],gitAfterPath,gitMiddlePath,deferredFlow=false,documentFlow=false,textCandidateFlow=false,approveTextCandidate=true,independentDocumentFlow=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document'}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;gitPaths?:string[];gitAfterPath?:string;gitMiddlePath?:string;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;approveTextCandidate?:boolean;independentDocumentFlow?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string}={}){
  const f=fixture({officialMethod,singleLead,singleLeadPolicy,singleLeadArtifactType,privateLead:textCandidateFlow});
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
  expect(checked.state).toBe('validated');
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
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,documentEvidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome,textCandidate};
}

const phase=process.env.WILLYOU_A061_PHASE;
const cut=process.env.WILLYOU_A061_CUT;
const evidence=process.env.WILLYOU_A061_EVIDENCE;
if(!evidence||!['cut','resume'].includes(phase??'')||!['before','after'].includes(cut??''))throw Error('Explicit isolated test phase/cut is required');
const marker=join(evidence,'cut.json');
const frozenTime=()=>timestamp;
const file=(name:string,value:unknown)=>{
  const path=join(evidence,name),temp=path+'.pending';
  writeFileSync(temp,JSON.stringify(value,null,2)+String.fromCharCode(10),{mode:0o600,flag:'wx'});
  const fd=openSync(temp,'r');try{fsyncSync(fd);}finally{closeSync(fd);}
  renameSync(temp,path);
};
const phys=(path:string)=>{
  const s=statSync(path,{bigint:true});
  return {path:realpathSync(path),device:String(s.dev),inode:String(s.ino)};
};
const Git=(root:string,cwd:string,...args:string[])=>execFileSync('/usr/bin/git',['--no-optional-locks','-c','core.hooksPath=/dev/null','-C',cwd,...args],
  {encoding:'utf8',env:{PATH:'/usr/bin:/bin',HOME:root,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',GIT_NO_LAZY_FETCH:'1'},stdio:['ignore','pipe','pipe']}).trim();
const rows=(db:Database.Database,workId:string,runId:string,attemptId:string)=>{
  const prep=db.prepare("SELECT a.id,a.client_request_id,a.intent_digest,a.state,a.receipt_id,a.work_run_id FROM bot_launch_preparations a JOIN bot_work_runs r ON r.launch_id=a.id WHERE r.id=?").get(runId);
  const intent=db.prepare("SELECT id,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent' AND causation_id=?").get(runId,attemptId);
  const reviews=db.prepare("SELECT id,attempt_id,target_version_id,target_digest,verdict FROM bot_review_receipts WHERE work_run_id=? ORDER BY rowid").all(runId);
  const artifacts=db.prepare("SELECT v.id,v.attempt_id,v.digest,v.git_proof_json FROM bot_artifact_versions v JOIN bot_artifacts r ON r.id=v.artifact_id WHERE r.work_run_id=? ORDER BY v.rowid").all(runId);
  const attempts=db.prepare('SELECT id,request_key,state,agent_task_id,agent_attempt_id,agent_run_id,agent_turn_id FROM bot_execution_attempts WHERE work_run_id=? ORDER BY rowid').all(runId);
  const budgets=db.prepare("SELECT id,operation_key,state,issued_at,settled_at FROM bot_budget_operations WHERE work_run_id=? ORDER BY rowid").all(runId);
  const admissions=db.prepare("SELECT id,sequence,run_id,attempt_id,state,resource_proof_digest FROM bot_admissions WHERE work_run_id=? ORDER BY rowid").all(runId);
  const queue=db.prepare('SELECT queue_id,task_id,state FROM agent_directory_queue ORDER BY accepted_order').all();
  const scopes=db.prepare("SELECT id,action,state,target_ref,head_before,result_json FROM (SELECT intent_id AS id,action,state,target_ref,head_before,result_json,rowid FROM agent_intents) ORDER BY rowid").all();
  const counts={tasks:db.prepare('SELECT count(*) FROM tasks').pluck().get(),runs:db.prepare('SELECT count(*) FROM capability_runs').pluck().get(),
    turns:db.prepare('SELECT count(*) FROM agent_turns').pluck().get(),delegations:db.prepare('SELECT count(*) FROM agent_delegations').pluck().get(),
    acceptances:db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='launch-accepted'").pluck().get(workId),
    deliveries:db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind IN ('work-delivery-requested','work-delivery-verified')").pluck().get(workId)};
  return {prep,intent,reviews,artifacts,attempts,budgets,admissions,queue,scopes,counts};
};
const physical=(root:string,repo:string,checkout:string)=>({
  source:{head:Git(root,repo,'rev-parse','HEAD'),index:Git(root,repo,'ls-files','-s'),status:Git(root,repo,'status','--porcelain=v1','--untracked-files=all')},
  checkout:{...phys(checkout),head:Git(root,checkout,'rev-parse','HEAD'),tree:Git(root,checkout,'rev-parse','HEAD^{tree}'),
    parents:Git(root,checkout,'rev-list','--parents','-n','1','HEAD'),branch:Git(root,checkout,'symbolic-ref','HEAD'),
    index:Git(root,checkout,'ls-files','-s'),status:Git(root,checkout,'status','--porcelain=v1','--untracked-files=all')},
});
const makeGit=(store:AgentStore,root:string,readOnly?:{cwd:string;args:readonly string[];exit:number}[])=>new GitWorkspaces({
  store,home:root,recoverySafe:async()=>false,command:async(cwd,command,args,timeout,options)=>{
    if(command!=='git')throw Error('No package install/native executable in this fixture');
    if(readOnly&&options)throw Error('Unexpected worktree mutation after crash');
    const r=await runWorkspaceCommand(cwd,'/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','protocol.allow=never',...args],timeout,{...options,strictLocalGit:true});
    if(readOnly)readOnly.push({cwd,args,exit:r.code});
    return r;
  },
});

it('A061 exact before/after native Git integration cut recovers original Work and existing physical SHA without replay',async()=>{
  if(phase==='cut'){
    const f=executionFixture({deferredFlow:true});
    const git=(cwd:string,...args:string[])=>Git(f.root,cwd,...args),ordinary=makeGit(f.store,f.root);
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','A061 Controlled Author');git(f.dir,'config','user.email','a061@example.invalid');
    writeFileSync(join(f.dir,'base.txt'),'fixture original root');
    git(f.dir,'add','--','base.txt');git(f.dir,'commit','-m','fixture root');
    const inputAuthority=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
    f.attempts.attachGitInputs(inputAuthority);
    f.evidence.attachDeferredMissing((row,target,paths)=>inputAuthority.verifyMissing(row,target,paths));
    const service=new BotArtifactService(f.attempts,f.repo,new M14GitArtifactAuthority(f.store,'/usr/bin/git'));
    service.attachGitInputs((row,proof)=>inputAuthority.verifyCandidate(row,proof));
    async function checkout(taskId:string,title:string,base=git(f.dir,'rev-parse','HEAD')){
      const worktree=await ordinary.create({parentTaskId:f.actor.taskId,childTaskId:taskId,projectId:'project',projectName:'A061 private',
        title,cwd:f.dir,expectedBranch:'main',expectedRoot:realpathSync(f.dir),baseCommit:base});
      if(!worktree)throw Error('Missing actual created worktree');
      f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(worktree.cwd,taskId);
      return {path:worktree.cwd,id:worktree.workspace.workspace_id,branch:worktree.workspace.branch!,base};
    }
    type Child=ReturnType<typeof f.childFor>;
    async function sourceCandidate(id:string,child:Child,path:string){
      const tree=await checkout(child.taskId,path);
      writeFileSync(join(tree.path,path),'Controlled original source '+path+String.fromCharCode(10));
      git(tree.path,'add','--',path);git(tree.path,'commit','-m','Controlled original source '+path);
      const sha=git(tree.path,'rev-parse','HEAD');
      const a=service.submit(f.source(child),{attemptId:id,clientRequestId:'submit-'+path,outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId:tree.id,commitSha:sha}});
      expect(a.gitProof).toMatchObject({workspaceId:tree.id,commitSha:sha});
      f.record(id,child,[{kind:'author-self-test',key:'check',target:a.ref,status:'pass',changeFact:null,detail:'Controlled semantic readiness only'},
        {kind:'change-fact',key:'new',target:a.ref,status:'pass',changeFact:'new',detail:'Synthetic fixture source facts'}]);
      return {a,tree,sha};
    }
    const a=f.reserve('one'),author=f.childFor(a.id,f.author),first=await sourceCandidate(a.id,author,'local.txt');
    f.record(a.id,author,[{kind:'validation-deferred',key:'deferred-ac',status:'blocked',target:first.a.ref,
      deferredMissing:deferredPlan(f).missing,changeFact:null,detail:'Controlled author deferral with real physical future source missing'}]);
    expect(f.finish(a.id,author).status).toBe('WAITING');
    f.store.finishRun(author.runId,author.taskId,'stopped',null);
    const review=f.reserve('review'),b=f.childFor(review.id,f.reviewer),report=f.publish(review.id,b,'report','review');
    f.validation(review.id,b,report.ref);const originalPass=f.reviewOutcome(review.id,b,first.a.ref,report.ref,'PASS');
    expect(originalPass.receipt.verdict).toBe('PASS');f.finish(review.id,b);f.store.finishRun(b.runId,b.taskId,'stopped',null);
    expect(f.quality.nodeGate(f.runId,'one').status).toBe('DEFERRED');
    git(f.dir,'merge','--ff-only',first.sha);
    const future=f.reserve('future'),author2=f.childFor(future.id,f.reviewer),second=await sourceCandidate(future.id,author2,'service.txt');
    expect(f.finish(future.id,author2).status).toBe('PASS');
    f.store.finishRun(author2.runId,author2.taskId,'stopped',null);
    // Maintain true, distinct histories so the fixture's merge can produce
    // an actual two-parent commit, including a change already in the target.
    writeFileSync(join(f.dir,'integration.txt'),'Original allowed independent integration marker'+String.fromCharCode(10));
    git(f.dir,'add','--','integration.txt');git(f.dir,'commit','-m','Different controlled target branch');
    const base=git(f.dir,'rev-parse','HEAD');
    expect(()=>git(f.dir,'merge-base','--is-ancestor',second.sha,base)).toThrow();
    const parentSource={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    const integration=f.reserve('integrate');
    const intent=f.attempts.beginDispatch(parentSource,integration.id);
    expect(intent).toMatchObject({mayIssueNative:true,gitBase:{repoRoot:realpathSync(f.dir),commitSha:base}});
    const taskId=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,parentTaskId:f.actor.taskId,title:'Controlled integration original',
      selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
    const tree=await checkout(taskId,'controlled integration',base);
    const delegationId=randomUUID(),actualAttempt=randomUUID();
    const turn=f.store.acceptTurn({taskId,clientInputId:'delegate-'+actualAttempt,text:'Exact controlled integration original',sourceKind:'delegation'}).turn;
    const target={managed:true,strategy:'git',baseCommit:base,repoRoot:realpathSync(f.dir),parentCwd:f.dir};
    f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'running',?,?)")
      .run(delegationId,f.actor.taskId,taskId,f.actor.runId,JSON.stringify(target),integration.requestKey,'2026-12-07','2026-12-07');
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,1,'initial','{}',?,?)")
      .run(actualAttempt,delegationId,turn.turn_id,'2026-12-07');
    expect(f.attempts.reconcileDelegation(integration.id)).toMatchObject({state:'dispatched',actual:{taskId,delegationId,attemptId:actualAttempt}});
    const queue=new DirectoryQueue(f.store),budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store)),owner='controlled-a061-cut';
    const resource=new M14BotResourceAuthority(f.store,queue,{
      inspect:(input,obs)=>input.taskId===taskId&&obs.cwd===tree.path?{ready:true,proof:{kind:'isolated-worktree',id:'controlled-registered-integration-only',
        digest:botCanonicalDigest(tree),allowedIdentity:directoryIdentity(tree.path,[tree.path]).identity,immutableInputs:false}}:{ready:false,reason:'Fixture private integration only'},
      drain:()=>{throw Error('Do not invent native drain')},
    },()=>[],i=>inputAuthority.admission(i));
    const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,resource);
    const allowed=admissions.tryClaim(taskId,turn.turn_id);
    expect(allowed.granted,JSON.stringify(allowed.admission)).toBe(true);
    const bindingId=f.store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(taskId),
      state_root:join(f.root,'fixture-not-native'),cwd_identity:tree.path});
    f.store.confirmNative(bindingId,'controlled-not-a-real-integration-session');
    const runId=randomUUID();
    f.store.insertRun({runId,taskId,projectId:'project',driverId:'codex-app-server',bindingId,generation:f.store.nextGeneration(bindingId),
      owner:{instanceId:owner,pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(integration.requestKey)});
    f.store.attachRunProcess(runId,taskId,process.pid,null); // isolated test worker, no native model/process is opened.
    expect(admissions.beforeNativeIssue(taskId,turn.turn_id,runId,{model:'sample',effort:'high',tier:'ask'})).toBe(true);
    f.store.dispatchTurn(turn.turn_id,runId);f.store.startTurn(turn.turn_id,'controlled-integration-turn-'+turn.turn_id);
    expect(f.repo.current(f.runId,{node:{itemId:'integrate'},outputKey:'out'})).toBeNull();
    const before=physical(f.root,f.dir,tree.path),original=rows(f.db,f.work.id,f.runId,integration.id);
    let actualGitOperation:null|{command:string[];from:string;to:string;exit:number}=null;
    if(cut==='after'){
      const args=['merge','--no-ff','--no-edit',second.sha];
      git(tree.path,...args);
      const head=git(tree.path,'rev-parse','HEAD');
      expect(git(tree.path,'rev-list','--parents','-n','1',head).split(' ')).toEqual([head,base,second.sha]);
      actualGitOperation={command:args,from:base,to:head,exit:0};
    }
    const post=physical(f.root,f.dir,tree.path);
    expect(post.source).toEqual(before.source);
    expect(post.checkout.status).toBe('');
    expect(rows(f.db,f.work.id,f.runId,integration.id)).toEqual(original);
    const dbPath=join(f.root,'state.sqlite');
    expect(f.db.inTransaction).toBe(false);
    expect(realpathSync(evidence!).startsWith('/private/tmp/willyou-a061-i-')).toBe(true);
    const facts={phase:'cut',cut,pid:process.pid,db:phys(dbPath),root:f.root,projectRoot:f.dir,tree,base,
      workScope:f.originScope,workId:f.work.id,workRunId:f.runId,attemptId:integration.id,taskId,turnId:turn.turn_id,runId,delegationId,memberId:f.reviewer.id,
      actualAttempt,launchKey:(original.prep as {client_request_id:string}).client_request_id,reviewId:originalPass.receipt.id,firstSha:first.sha,secondSha:second.sha,
      secondWorkspace:second.tree,secondArtifact:second.a.ref,before,post,actualGitOperation,original};
    file('cut.json',facts);
    console.info('A061_CUT_COMMITTED',cut,process.pid,post.checkout.head);
    process.kill(process.pid,'SIGKILL');
    throw Error('Expected isolated worker to stop');
  }
  const old=JSON.parse(readFileSync(marker,'utf8'));
  expect(old.cut).toBe(cut);expect(old.pid).not.toBe(process.pid);
  // In-process scope validation before touching the independent physical database.
  expect(old.root.startsWith('/private/tmp/willyou-a061-i-')).toBe(true);
  expect(phys(old.db.path)).toEqual(old.db);
  const db=new Database(old.db.path,{fileMustExist:true});
  const store=new AgentStore(db);
  const ownedRoot=old.root as string;
  const works=new BotWorkService(db,join(ownedRoot,'work-content'),{now:frozenTime,monotonic:()=>1000000});
  const config=new BotConfigurationService(db,join(ownedRoot,'config-content'),{now:frozenTime});
  const teams=new BotTeamService(config,frozenTime,undefined,works.clock),actors=new BotActorService(works,teams,()=>false,frozenTime);
  const plans=new BotPlanService(works,teams,actors,frozenTime);
  const content=new BotContentStore(db,join(ownedRoot,'work-content'),frozenTime),repo=new BotArtifactRepository(db,content,plans);
  const attempts=new BotAttemptService(works,actors,plans,content,repo,undefined,frozenTime,store);
  const rawEvidence=new M14EvidenceAuthority(store);
  const evidenceService=new BotEvidenceService(attempts,repo,rawEvidence,frozenTime);
  const quality=new BotQualityService(attempts,repo,evidenceService,actors,plans,frozenTime);
  const readCommands:{cwd:string;args:readonly string[];exit:number}[]=[];
  const ordinary=makeGit(store,ownedRoot,readCommands);
  const owner='a061-current-observation-host';
  const runs=new AgentRunService({store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:owner,pid:process.pid,startedAt:null}});
  let modeledStarts=0;
  const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'codex-app-server',
    resolveLaunch:async()=>{modeledStarts++;throw Error('No native execution from this test');}});
  const delegations=new DelegationService({store,runs,tasks,git:ordinary,roots:()=>[],profiles:()=>[],profile:()=>{throw Error('No live models');},
    project:()=>({id:'project',name:'Controlled evidence only'})});
  const admissions=new BotAdmissionService(store,delegations.queue,actors,plans,attempts,quality,
    new BotBudgetService(works,new M14ManagedTurnBudget(store)),owner,undefined,frozenTime);
  const lifecycle=new M14AttemptLifecycleAuthority(store,delegations.queue,admissions);
  const recoveryBudget=new BotBudgetService(works,new M14ManagedTurnBudget(store));
  const results=new BotResultService(works,attempts,new M14ResultAuthority(store,new M14TerminalResultConsumerAuthority(store,lifecycle).verify));
  const memoryAuthority=new BotMemoryRuntimeAuthority({actors,runtime:{authorize:()=>false},plans,artifacts:repo,attempts,evidence:evidenceService,quality});
  const memory=new BotMemoryService(db,join(ownedRoot,'controlled-reopen-memory'),memoryAuthority,frozenTime);
  const runtime=new BotHostWorkRuntime({store,runs,tasks,delegations,plans,admissions,attempts,budget:recoveryBudget,quality,results,memory,memoryAuthority});
  const control=new BotWorkControl(works,plans,admissions,quality,runtime,frozenTime);
  runtime.attachControl(control);
  try{
    db.pragma('foreign_keys=ON');
    expect(physical(ownedRoot,old.projectRoot,old.tree.path)).toEqual(old.post);
    expect(rows(db,old.workId,old.workRunId,old.attemptId)).toEqual(old.original);
    const ready=plans.hostRun(old.workRunId);
    expect(ready.run.state).toBe('running');
    expect(store.turn(old.turnId)?.status).toBe('started');
    expect(repo.current(old.workRunId,{node:{itemId:'integrate'},outputKey:'out'})).toBeNull();
    const reopenedOwners=store.recoverOrphanRuns(owner);
    expect(reopenedOwners).toEqual(expect.arrayContaining([expect.objectContaining({runId:old.runId,taskId:old.taskId,pid:old.pid})]));
    const recovered=control.recoverAtStartup();
    expect(recovered).toMatchObject({unknown:1,waiting:1});
    await ordinary.recoverIntents();
    expect(readCommands).toEqual([]); // no matching worktree-add or child-result commit needs new effects.
    runtime.reconcile(old.workId);
    runtime.reconcile(old.workId);
    const oldLaunch=new BotLaunchService(works,teams);
    const lookup=oldLaunch.getLaunchReceipt({...old.workScope,clientRequestId:old.launchKey});
    expect(lookup).toMatchObject({state:'accepted',receipt:{id:old.original.prep.receipt_id,workRunId:old.workRunId},run:{id:old.workRunId,state:'awaiting-continue'}});
    expect(oldLaunch.getLaunchReceipt({...old.workScope,clientRequestId:old.launchKey})).toEqual(lookup);
    expect(store.turn(old.turnId)).toMatchObject({status:'unknown',error_code:'HOST_RESTARTED'});
    expect(store.run(old.runId)).toMatchObject({state:'orphaned'});
    expect(attempts.row(old.attemptId)).toMatchObject({agent_run_id:old.runId,agent_turn_id:old.turnId,state:'unknown',settled_at:null});
    const claimed=admissions.listForWork(old.workId);
    expect(claimed).toMatchObject([{id:old.original.admissions[0].id,state:'unknown',runId:old.runId,drain:null}]);
    expect(repo.current(old.workRunId,{node:{itemId:'integrate'},outputKey:'out'})).toBeNull();
    const readiness=quality.deliveryReadiness(old.workRunId);
    expect(readiness.ready).toBe(false);
    const exactAttempt=attempts.row(old.attemptId);
    expect(exactAttempt.request_key).toBe(old.original.attempts.find((a:{id:string})=>a.id===old.attemptId).request_key);
    const isolatedRange={branch:old.secondWorkspace.branch,base:old.secondWorkspace.base,head:old.secondSha,commits:[old.secondSha],files:['service.txt']};
    const observation=await ordinary.checkMerge(old.tree.path,isolatedRange,old.tree.branch,old.tree.path);
    expect(observation).toMatchObject({checkedHead:old.post.checkout.head,branchOk:true,inProgress:[],pass:cut==='after',
      missingCommits:cut==='before'?[old.secondSha]:[]});
    const state=plans.hostRun(old.workRunId).run;
    let continueFailure='';
    try{control.decide({projectId:'project',teamId:state.team_id,workId:old.workId,workRunId:old.workRunId,expectedVersion:state.version,
      action:'continue',clientRequestId:'explicit-consented-but-no-current-qualification',reason:'Try explicit continue without claiming software qualification'});}
    catch(error){continueFailure=(error as Error).message;}
    expect(continueFailure).toContain('原成员占用待按原键核实');
    const final=rows(db,old.workId,old.workRunId,old.attemptId);
    expect(final.counts).toEqual(old.original.counts);
    expect(final.prep).toEqual(old.original.prep);
    expect(final.intent).toEqual(old.original.intent);
    expect(final.reviews).toEqual(old.original.reviews);
    expect(final.artifacts).toEqual(old.original.artifacts);
    expect(final.scopes).toEqual(old.original.scopes);
    expect(final.queue).toEqual(old.original.queue);
    expect(final.budgets.map((x:{id:string})=>x.id)).toEqual(old.original.budgets.map((x:{id:string})=>x.id));
    expect(final.budgets.every((x:{state:string})=>x.state!=='settled')).toBe(true);
    expect(physical(ownedRoot,old.projectRoot,old.tree.path)).toEqual(old.post);
    expect(modeledStarts).toBe(0);
    const destructive=new Set(['merge','cherry-pick','commit','add','fetch','reset','switch','worktree','rebase','checkout','push']);
    expect(readCommands.filter(x=>destructive.has(x.args[0]))).toEqual([]);
    expect(db.pragma('quick_check',{simple:true})).toBe('ok');
    expect(db.pragma('foreign_key_check')).toEqual([]);
    file('resume.json',{case:'M17-A061',cut,pid:process.pid,previousPid:old.pid,databaseIdentity:phys(old.db.path),oldCutStoredAtomicMarker:true,
      physicalRecoverySequence:{reopenedOwners,recovered,actualState:state.state,oldSameReceipt:lookup.receipt,
        attemptState:exactAttempt.state,originalQueue:claimed,checkMergeReadOnly:observation,explicitContinueWithUnknownRejected:continueFailure},
      original:old.original,final,gitAfter:physical(ownedRoot,old.projectRoot,old.tree.path),readCommands,modeledStarts,integratedArtifactCreated:false,
      recordedNativeDispatchIsDelegationScopeOnly:true,noProductionNativeGitMergeIntent:true,noProfessionalProductionQualification:true});
  }finally{
    await runtime.close();await delegations.close();await runs.closeAll();db.close();
  }
},40000);
