import {fixedCandidateCommand,nativeGitAuthorExecutable} from './native-git-author-command';
import {projectNativeGitAuthorPolicy} from './native-git-author-policy';
import type {NativeGitAuthorPermit} from '../agent/driver';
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

it('A027/A038 binds private Git command directory and digest to the original issued writer turn',async()=>{
  const f=executionFixture({withReview:false,gitFlow:true,gitPaths:['note.md']});
  const attempt=f.reserve('one'),child=f.childFor(attempt.id,f.author,undefined,true);
  const root=join(f.root,'private author objects'),queue=new DirectoryQueue(f.store),gitExecutable=nativeGitAuthorExecutable.path;
  const env={PATH:'/usr/bin:/bin',HOME:f.root,
    GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0',
    GIT_AUTHOR_NAME:'Controlled fixture',GIT_AUTHOR_EMAIL:'fixture@example.invalid',
    GIT_COMMITTER_NAME:'Controlled fixture',GIT_COMMITTER_EMAIL:'fixture@example.invalid'};
  const git=(cwd:string,...args:string[])=>execFileSync(gitExecutable,['-C',cwd,...args],{env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  const sha=(input:Buffer|string)=>createHash('sha256').update(input).digest('hex');
  git(f.dir,'init','--initial-branch=main');
  writeFileSync(join(f.dir,'note.md'),'earlier authorized version\n');
  writeFileSync(join(f.dir,'restricted.md'),'unapproved private fixture marker\n');
  git(f.dir,'add','--','note.md','restricted.md');git(f.dir,'commit','-m','original private version');
  const old=git(f.dir,'rev-parse','HEAD');
  writeFileSync(join(f.dir,'note.md'),'current authorized version\n');
  git(f.dir,'add','--','note.md');git(f.dir,'commit','-m','current private version');
  const head=git(f.dir,'rev-parse','HEAD');

  const gitInputs=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
  const resources=new M14BotResourceAuthority(f.store,queue,{
    inspect:(_input,observed)=>({ready:true,proof:{kind:'isolated-worktree',id:'synthetic-scoped-permission',
      digest:botCanonicalDigest('controlled role authorization'),allowedIdentity:directoryIdentity(observed.cwd,[observed.cwd]).identity,immutableInputs:false}}),
    drain:()=>{throw Error('No CLI or native resource launched in this fixture');},
  },()=>[],input=>gitInputs.admission(input));
  const registration=new BotNativeGitRegistration(f.store,root,f.attempts,gitExecutable);
  const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'fixture-only',resources);
  const runtime={driverId:'codex-app-server',version:'0.173.0',
    executableDigest:'c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2'} as const;
  const effectiveDigest=sha('exact controlled process launch identity');
  const choice={model:'sample',effort:'high',tier:'ask'};

  let offered:NativeGitAuthorPermit|undefined;
  let prepared:ReturnType<BotNativeGitRegistration['prepare']>|undefined;
  admissions.attachNativeGit({
    prepare:target=>{prepared=registration.prepare(target);return prepared;},
    issue:(target,run)=>{
      if(!offered)throw Error('Test did not supply an approved native permit');
      registration.issue(target,offered,{...run,turnId:target.turnId,effectiveDigest},runtime);
    },
  });

  // Use the production GitWorkspaces path, so the prepared objects, checkout,
  // shared .git and original M14 registration all have real filesystem identity.
  const worktree=await new GitWorkspaces({store:f.store,home:f.root}).create({
    parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:'project',
    projectName:'Private command binding',title:'Scoped writer',cwd:f.dir,
  });
  if(!worktree)throw Error('Original physical worktree missing');
  f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(worktree.cwd,child.taskId);
  const claim=admissions.tryClaim(child.taskId,child.turnId);
  expect(claim.granted,JSON.stringify(claim.admission)).toBe(true);
  const receipt=admissions.prepareNativeGit(child.taskId,child.turnId);
  const prep=prepared;
  if(!receipt||!prep)throw Error('Original fixed command preparation missing its physical identity');
  expect(receipt.receiptDigest).toBe(prep.receiptDigest);
  expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toEqual(prep);
  const writerGit=realpathSync(dirname(prep.objects.path));
  const checkout=realpathSync(prep.checkout.path);
  expect(checkout).toBe(realpathSync(worktree.cwd));
  expect(writerGit).toBe(join(realpathSync(root),attempt.id,'writer.git'));
  expect(prep.sourceHead).toBe(head);
  expect(git(writerGit,'rev-parse','HEAD')).toBe(head);
  expect(git(writerGit,'show','HEAD:note.md')).toBe('current authorized version');
  const restrictedBlob=git(f.dir,'rev-parse','HEAD:restricted.md');
  expect(()=>git(writerGit,'cat-file','-e',restrictedBlob)).toThrow();
  expect(()=>git(writerGit,'cat-file','-e',old+'^{commit}')).toThrow();
  expect(existsSync(join(writerGit,'objects','info','alternates'))).toBe(false);

  const recipe={
    platform:process.platform,arch:process.arch,version:runtime.version,codexExecutableDigest:runtime.executableDigest,
    gitExecutable,writerGit,checkout,sourceHead:head,
  };
  const fixed=fixedCandidateCommand({...recipe,privateWorkdir:true});
  expect(fixed.expected.commandDigest).toBe(sha(fixed.nativeCommand));
  expect(fixed.expected.cwdDigest).toBe(sha(writerGit));
  expect(fixed.toolInput.workdir).toBe(writerGit);
  expect(fixed.toolInput.workdir).not.toBe(checkout);
  const legacyRecipe=fixedCandidateCommand(recipe);
  expect(legacyRecipe.expected.cwdDigest).toBe(sha(checkout));
  expect(legacyRecipe.toolInput).not.toHaveProperty('workdir');
  expect(fixed.toolInput.cmd).toContain('--git-dir="'+writerGit+'"');
  expect(fixed.toolInput.cmd).not.toContain('--work-tree=');
  expect(legacyRecipe.toolInput.cmd).toContain('--work-tree='+checkout);
  expect(fixed.toolInput.cmd).toContain(head);
  const sharedGit=realpathSync(git(checkout,'rev-parse','--path-format=absolute','--git-common-dir'));
  expect(sharedGit).toBe(join(realpathSync(f.dir),'.git'));
  expect(sharedGit).not.toBe(writerGit);
  const policy=projectNativeGitAuthorPolicy({
    workspaceId:worktree.workspace.workspace_id,checkout,writerGit,sharedGit,
    readRoots:prep.readRoots,writeRoots:prep.writeRoots,receiptDigest:prep.receiptDigest,commandDigest:fixed.expected.commandDigest,
  });
  expect(policy.filesystem).toMatchObject({
    ':root':'deny',':minimal':'read',':tmpdir':'deny',':slash_tmp':'deny',[join(checkout,'note.md')]:'write',
  });
  expect(policy.filesystem[checkout]).not.toBe('write');
  expect(policy.filesystem).toMatchObject({[sharedGit]:'deny',[writerGit]:'write',[join(checkout,'.git')]:'deny',
    [join(writerGit,'config')]:'read',[join(writerGit,'objects','info','alternates')]:'deny'});
  expect(policy.filesystem[join(checkout,'restricted.md')]).not.toBe('write');
  const configRoot=join(f.root,'fixture-codex-home'),configPath=join(configRoot,'config.toml');
  mkdirSync(configRoot,{mode:0o700});
  writeFileSync(configPath,policy.toml,{mode:0o600});
  const codexPolicy={profile:policy.profile,configSha256:sha(readFileSync(configPath)),filesystem:policy.filesystem};
  const approved:NativeGitAuthorPermit={receiptDigest:prep.receiptDigest,commandDigest:fixed.expected.commandDigest,codex:codexPolicy};

  const count=(kind:string)=>f.db.prepare('SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind=?').pluck().get(f.runId,kind);
  const effects=()=>({prepared:count('native-git-registration-prepared'),scope:count('native-git-registration-scope'),
    issuance:count('native-turn-issue-authorized'),ledger:f.db.prepare(
      'SELECT a.run_id AS runId,b.id AS budgetId,b.state AS budget FROM bot_admissions a JOIN bot_budget_operations b ON b.id=a.budget_operation_id WHERE a.turn_id=?',
    ).get(child.turnId)});
  const physical=()=>({
    parentHead:git(f.dir,'rev-parse','HEAD'),checkoutHead:git(checkout,'rev-parse','HEAD'),writerHead:git(writerGit,'rev-parse','HEAD'),
    projectIndex:sha(readFileSync(git(f.dir,'rev-parse','--path-format=absolute','--git-path','index'))),
    checkoutIndex:sha(readFileSync(git(checkout,'rev-parse','--path-format=absolute','--git-path','index'))),
    privateIndex:sha(readFileSync(join(writerGit,'index'))),
    originalApprovedBytes:sha(readFileSync(join(checkout,'note.md'))),
    originalRestrictedBytes:sha(readFileSync(join(checkout,'restricted.md'))),
  });
  const prepareOriginal=effects(),gitOriginal=physical(),turnOriginal=f.store.turn(child.turnId);
  expect(prepareOriginal).toMatchObject({prepared:1,scope:0,issuance:0,ledger:{runId:null,budget:'reserved'}});
  expect(turnOriginal?.status).toBe('accepted');
  const issue=(runId=child.runId)=>admissions.beforeNativeIssue(child.taskId,child.turnId,runId,choice);

  offered={...approved,commandDigest:sha('A different digest only. This string is never executed nor sent.')};
  expect(offered.commandDigest).not.toBe(approved.commandDigest);
  expect(()=>issue()).toThrow(/命令|command.*digest/i);
  const rejectedState=effects();
  expect(rejectedState).toEqual(prepareOriginal);
  expect(physical()).toEqual(gitOriginal);
  expect(f.store.turn(child.turnId)).toEqual(turnOriginal);
  expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toEqual(prep);

  // Every mutation preserves the exact receipt, command, profile and config
  // digest. Only the named filesystem entry differs from the formal projection.
  const originalPermit=JSON.stringify(approved),policyRejections=[];
  for(const [kind,key] of [['checkout-root-write',checkout],['temporary-root-write',':tmpdir']] as const){
    offered={...approved,codex:{...codexPolicy,filesystem:{...codexPolicy.filesystem,[key]:'write'}}};
    expect(offered.commandDigest).toBe(approved.commandDigest);
    expect(offered.receiptDigest).toBe(approved.receiptDigest);
    expect(offered.codex!.configSha256).toBe(codexPolicy.configSha256);
    expect(offered.codex!.profile).toBe(codexPolicy.profile);
    expect(Object.keys(offered.codex!.filesystem).filter(path=>offered!.codex!.filesystem[path]!==codexPolicy.filesystem[path])).toEqual([key]);
    expect(()=>issue()).toThrow('原生 Git 作者权限与实际工作副本和冻结授权不符');
    const after=effects();
    expect(after).toEqual(prepareOriginal);
    expect(f.store.turn(child.turnId)).toEqual(turnOriginal);
    expect(physical()).toEqual(gitOriginal);
    expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toEqual(prep);
    policyRejections.push({kind,key,originalTurn:f.store.turn(child.turnId)?.status,state:after});
  }
  expect(JSON.stringify(approved)).toBe(originalPermit);
  expect(sha(readFileSync(configPath))).toBe(codexPolicy.configSha256);

  offered=approved;
  expect(()=>issue(f.actor.runId)).toThrow('实际原生 Run 归属不符');
  expect(effects()).toEqual(prepareOriginal);
  expect(issue()).toBe(true);
  const issuedState=effects();
  expect(issuedState).toMatchObject({prepared:1,scope:1,issuance:1,ledger:{runId:child.runId,budget:'issued'}});
  const event=JSON.parse(String(f.db.prepare("SELECT payload_json FROM bot_work_events WHERE kind='native-git-registration-scope' AND causation_id=?").pluck().get(attempt.id)));
  expect(event).toMatchObject({workspaceId:worktree.workspace.workspace_id,sourceHead:head,commandDigest:approved.commandDigest,
    issued:{runId:child.runId,turnId:child.turnId,bindingId:child.bindingId,generation:1,effectiveDigest},
    author:{preparedDigest:prep.receiptDigest,policy:{profile:policy.profile,filesystemDigest:botCanonicalDigest(policy.filesystem),
      configSha256:codexPolicy.configSha256,commandCwdDigest:fixed.expected.cwdDigest}}});
  expect(()=>issue()).toThrow('已有发行意图');
  expect(effects()).toEqual(issuedState);
  expect(physical()).toEqual(gitOriginal);
  // A durable host grant leaves the original turn still unsent. For the
  // next isolated assertion only, drive the normal AgentStore state updates
  // with a controlled native id; no actual Codex, transport or command runs.
  expect(f.store.turn(child.turnId)).toEqual(turnOriginal);
  f.store.dispatchTurn(child.turnId,child.runId);
  f.store.startTurn(child.turnId,'controlled-fixture-native-turn');
  const actor=f.actors.resolve(f.source(child)), row=f.attempts.row(attempt.id);
  expect(actor).toMatchObject({phase:'accepted',workRunId:f.runId,taskId:child.taskId,runId:child.runId,
    turnId:child.turnId,nativeBindingId:child.bindingId,memberId:f.author.id});
  const shown=registration.authorInput(actor,row);
  expect(shown).toEqual({workspaceId:worktree.workspace.workspace_id,checkout,privateGit:writerGit,baseCommit:head,
    readPaths:['note.md'],writePaths:['note.md'],candidateFile:join(writerGit,'willyou-candidate'),toolInput:fixed.toolInput,...fixed.expected});
  const differentTurn=randomUUID();
  expect(()=>registration.authorInput({...actor,turnId:differentTurn},row)).toThrow('原固定 Git 命令不属于当前已发行作者尝试');
  expect(registration.authorInput(actor,row)).toEqual(shown);
  const projector=new TimelineProjector('codex-app-server',Date.now,true,true);
  const evidence=new M14EvidenceAuthority(f.store);
  function observe(label:string,cwd:string,command:string){
    const [item]=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:label,
      payload:{id:label,type:'commandExecution',cwd,command,status:'completed',exitCode:0,aggregatedOutput:head+'\n'}});
    const operationRef='m14-item:'+f.store.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,
      nativeKey:child.bindingId+':1:'+item.key,type:item.type,payload:item.payload,terminalState:item.terminal});
    return evidence.commandObservation(actor,row,operationRef);
  }
  const same=observe('fixture-original-fixed-command',writerGit,fixed.nativeCommand);
  const wrongCwd=observe('fixture-original-directory-mismatch',checkout,fixed.nativeCommand);
  const wrongCommand=observe('fixture-original-command-mismatch',writerGit,fixed.nativeCommand+' ');
  expect(same.source).toMatchObject({taskId:child.taskId,runId:child.runId,turnId:child.turnId,bindingId:child.bindingId,
    generation:1,driverId:'codex-app-server',nativeTurnId:actor.nativeTurnId});
  expect(same.reported).toMatchObject({cwdDigest:fixed.expected.cwdDigest,commandDigest:fixed.expected.commandDigest,
    fieldProvenance:'codex-native-fields-v1',exitCode:0});
  expect(wrongCwd.reported).toEqual({...same.reported,cwdDigest:sha(checkout)});
  expect(wrongCommand.reported).toEqual({...same.reported,commandDigest:sha(fixed.nativeCommand+' ')});
  const directoryMatches={
    exact:registration.matchesAuthorCommandDirectory(actor,row,same),
    wrongCwd:registration.matchesAuthorCommandDirectory(actor,row,wrongCwd),
    wrongCommand:registration.matchesAuthorCommandDirectory(actor,row,wrongCommand),
    wrongActorTurn:registration.matchesAuthorCommandDirectory({...actor,turnId:differentTurn},row,same),
    wrongCommandTurn:registration.matchesAuthorCommandDirectory(actor,row,{...same,source:{...same.source,turnId:differentTurn}}),
  };
  expect(directoryMatches).toEqual({exact:true,wrongCwd:false,wrongCommand:false,wrongActorTurn:false,wrongCommandTurn:false});

  expect(effects()).toEqual(issuedState);
  expect(physical()).toEqual(gitOriginal);
  console.info(JSON.stringify({case:'A027/A038-author-command-cwd',sourceHead:head,workRun:f.runId,taskId:child.taskId,
    runId:child.runId,turnId:child.turnId,receiptDigest:prep.receiptDigest,expectedCommandDigest:approved.commandDigest,
    rejectedState,policyRejections,issuedState,policyProfile:policy.profile,policyFilesystem:policy.filesystem,policyConfigDigest:codexPolicy.configSha256,persistedAuthorPolicy:event.author.policy,originalTurnStatus:turnOriginal?.status,unchangedPhysicalDigests:gitOriginal,nativeSends:0,directoryMatches,writerCwdDigest:fixed.expected.cwdDigest,legacyCheckoutCwdDigest:legacyRecipe.expected.cwdDigest,exactOriginalOperation:same.originalOperationId,controlledActorHandoff:{readOnlyLookup:true,commandDigest:shown?.commandDigest,wrongTurnDenied:true}}));
},30000);
