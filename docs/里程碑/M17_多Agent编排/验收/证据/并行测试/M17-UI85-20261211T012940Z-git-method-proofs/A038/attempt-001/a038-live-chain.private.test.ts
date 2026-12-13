import { once } from 'node:events';
import { compileManagedContext } from '../agent/managed-context';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { parse,stringify } from 'smol-toml';
import { CodexAppServerInstance } from '../agent/drivers/codex-app-server';
import { observeManagedNativeLaunch } from '../agent/managed-launch';
import type { DriverEvent,NativeGitAuthorExecutor,NativeGitAuthorPermit } from '../agent/driver';
import { MacProcessIdentityReader,type ProcessIdentity } from '../applications/process-identity';
import { openCodexAuthorExecutor } from './codex-author-executor';
import { startMacCodexAuthorWorker } from './mac-codex-author-worker';
import { fixedCandidateCommand,nativeGitAuthorExecutable } from './native-git-author-command';
import { projectNativeGitAuthorPolicy } from './native-git-author-policy';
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
    workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'profile',model:'gpt-5.4',effort:'high'},skills:[],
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
      return store.createTask({taskId,projectId:'project',dirId:null,cwd:claim.path,title:'Synthetic original single-lead private document actor',selection:{driverId:'codex-app-server',profileId,model:'gpt-5.4',effort:'high',tier:'ask',carryExtensions:false}});
    }):store.createTask({projectId:'project',dirId:'dir',cwd:dir,title:'Synthetic M14 actor '+member.id,...(parentTaskId?{parentTaskId}:{}),
      selection:{driverId:'codex-app-server',profileId,tier:'ask',...(pendingTurn?{model:'gpt-5.4',effort:'high'}:{})}});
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
  it('A038 physical Codex successor begins once on the original reviewed and integrated Git base',async()=>{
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
    const beforeIndependentReview=f.count('agent_tasks');
    expect(()=>f.reserve('after')).toThrow(/前置|复核|依赖|成果|产物/);
    expect(f.count('agent_tasks')).toBe(beforeIndependentReview);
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
    expect(child.taskId).not.toBe(author.taskId);
    expect(downstream.id).not.toBe(first.id);
    const input=botAdmissionRequestSchema.parse({workId:f.work.id,workRunId:f.runId,attemptId:downstream.id,memberId:f.tester.id,taskId:child.taskId,turnId:child.turnId,profileId:'profile',model:'gpt-5.4',effort:'high'});
    const ready=guard.admission(input);expect(ready).toMatch(/^[a-f0-9]{64}$/);
    const reportRoot=realpathSync(process.env.WILLYOU_A038_AUTHOR_ISSUE_ROOT!);
    expect(reportRoot).toMatch(/^\/private\/tmp\/willyou-a038-live-chain\.[A-Za-z0-9]+$/);
    expect(realpathSync(f.root)).toMatch(/^\/private\/tmp\/willyou-a038-live-chain\.[A-Za-z0-9]+\/tmp\//);
    const queue=new DirectoryQueue(f.store);
    let drainFixture: ((taskId:string, runId:string|null, receiptId:string)=>import('@shared/bot-admission').BotAdmissionDrain)|undefined;
    const resource=new M14BotResourceAuthority(f.store,queue,{
      inspect:(_input,observed)=>({ready:true,proof:{kind:'isolated-worktree',id:'A038 controlled policy',digest:botCanonicalDigest('controlled native qualification'),
        allowedIdentity:directoryIdentity(observed.cwd,[observed.cwd]).identity,immutableInputs:false}}),
      drain:(input,_proof,runId,receiptId)=>{if(!drainFixture)throw Error('no proven terminal on this fixture');return drainFixture(input.taskId,runId,receiptId);},
    },()=>[],v=>guard.admission(v));
    const authorRoot=join(f.root,'bot-native-git'),writer=join(authorRoot,downstream.id,'writer.git');
    const registration=new BotNativeGitRegistration(f.store,authorRoot,f.attempts,nativeGitAuthorExecutable.path);
    const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'fixture-only',resource);
    let signedCallbackCalls=0,receiptDigest='';
    let permit:NativeGitAuthorPermit|undefined,host:AgentRunService|undefined;
    const pinned='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
    const executable={path:pinned,version:'0.173.0'};
    const executableDigest=createHash('sha256').update(readFileSync(pinned)).digest('hex');
    expect(executableDigest).toBe('c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
    const actualDriver={driverId:'codex-app-server' as const,version:executable.version,executableDigest};
    admissions.attachNativeGit({
      prepare:request=>registration.prepare(request),
      issue:(request,run)=>{
        signedCallbackCalls++;
        const physical=host?.active(run.runId)?.managedEffectiveLaunch;
        if(!physical||!permit)throw Error('Missing current physical managed launch');
        expect(physical).toMatchObject({runId:run.runId,bindingId:run.bindingId,generation:run.generation,environmentUnchanged:true});
        registration.issue(request,permit,{...run,turnId:request.turnId,effectiveDigest:physical.effectiveConfigurationDigest},actualDriver);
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
    const initialTurn=f.store.turn(child.turnId)!;
    expect(initialTurn).toMatchObject({status:'accepted',run_id:null,native_turn_id:null});
    f.store.finishRun(child.runId,child.taskId,'stopped',null); // retire the fixture-only carrier
    const portServer=createServer();
    portServer.listen(0,'127.0.0.1');await once(portServer,'listening');
    const address=portServer.address();
    if(!address||typeof address==='string')throw Error('owned listener missing');
    let nativeFacts:unknown;
    const physicalSession=join(f.root,'physical-codex');
    for(const d of [physicalSession,join(physicalSession,'home'),join(physicalSession,'state'),join(physicalSession,'tmp')])mkdirSync(d,{mode:0o700});
    const stateRoot=join(physicalSession,'state');
    const env={RUST_LOG:'warn,codex_core::mcp_connection_manager=debug,codex_app_server=debug',PATH:'/usr/bin:/bin',HOME:join(physicalSession,'home'),CODEX_HOME:stateRoot,TMPDIR:join(physicalSession,'tmp'),
      LANG:'C.UTF-8',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost'};
    const choice={model:'gpt-5.4',effort:'high',tier:'ask' as const};
    const spec=compileManagedContext({soul:'Independent fixture writer',scope:'Only original isolated result.txt',sop:'Observe the approved successor and finish the isolated test',common:'Test inputs only'});
    const physical=projectNativeGitAuthorPolicy({
      workspaceId:pre.workspaceId,checkout:pre.checkout.path,writerGit:dirname(pre.objects.path),sharedGit:pre.sharedGit.path,
      readRoots:pre.readRoots,writeRoots:pre.writeRoots,receiptDigest:pre.receiptDigest,
      commandDigest:fixedCandidateCommand({
        platform:process.platform,arch:process.arch,version:executable.version,codexExecutableDigest:executableDigest,
        gitExecutable:nativeGitAuthorExecutable.path,writerGit:dirname(pre.objects.path),checkout:pre.checkout.path,sourceHead:pre.sourceHead,privateWorkdir:true,
      }).expected.commandDigest,
    });
    const fixed=fixedCandidateCommand({platform:process.platform,arch:process.arch,version:executable.version,codexExecutableDigest:executableDigest,
      gitExecutable:nativeGitAuthorExecutable.path,writerGit:dirname(pre.objects.path),checkout:pre.checkout.path,sourceHead:pre.sourceHead,privateWorkdir:true});
    const python='/usr/bin/python3',bridgeArgs=[join(reportRoot,'local-mcp.py'),join(physicalSession,'mcp.jsonl')];
    const {isolatedCodexProviderConfig}=await import(pathToFileURL(join(reportRoot,'responses-base.mjs')).href);
    const config=parse(isolatedCodexProviderConfig('http://127.0.0.1:'+address.port+'/v1',{...choice,mode:'control'}));
    Object.assign(config,parse(physical.toml));
    config.mcp_servers={hostfixture:{command:python,args:bridgeArgs,enabled:true,required:true,default_tools_approval_mode:'approve',startup_timeout_sec:30,tool_timeout_sec:10}};
    const configText=stringify(config);
    writeFileSync(join(stateRoot,'config.toml'),configText,{flag:'wx',mode:0o600});
    writeFileSync(join(stateRoot,'environments.toml'),physical.environmentsToml,{flag:'wx',mode:0o600});
    permit={receiptDigest:pre.receiptDigest,commandDigest:fixed.expected.commandDigest,
      codex:{profile:physical.profile,filesystem:physical.filesystem,configSha256:createHash('sha256').update(configText).digest('hex')}};
    const wire:{startRecorded:string|null;actualHead:string;privateHead:string;model:string;role:boolean;bodySha:string}[]=[];
    const wireErrors:string[]=[];
    let releaseWire!:()=>void;
    const holdWire=new Promise<void>(resolve=>{releaseWire=resolve;});
    const frame=(event:string,fields:Record<string,unknown>)=>'event: '+event+'\ndata: '+JSON.stringify({type:event,...fields})+'\n\n';
    portServer.on('request',(request,response)=>{void(async()=>{
      if(request.socket.remoteAddress!=='127.0.0.1'||request.method!=='POST'||request.url!=='/v1/responses'||request.headers.authorization)
        throw Error('Unexpected fixture transport');
      const chunks:Buffer[]=[];let quantity=0;for await(const chunk of request){quantity+=chunk.length;if(quantity>512000)throw Error('Excess request');chunks.push(chunk);}
      const data=Buffer.concat(chunks),body=JSON.parse(data.toString('utf8'));
      wire.push({startRecorded:f.store.turn(child.turnId)?.native_turn_id??null,actualHead:git(tree.root,'rev-parse','HEAD'),
        privateHead:git(writer,'rev-parse','HEAD'),model:body.model,role:JSON.stringify(body).includes('Independent fixture writer'),
        bodySha:createHash('sha256').update(data).digest('hex')});
      const message={type:'message',id:'item_fixture_a038',role:'assistant',status:'completed',content:[{type:'output_text',text:'The isolated successor started.',annotations:[]}]};
      const id='resp_fixture_a038',base={id,object:'response',model:body.model};
      const packet=frame('response.created',{response:{...base,status:'in_progress',output:[]}})
        +frame('response.output_item.added',{output_index:0,item:{...message,status:'in_progress',content:[]}})
        +frame('response.content_part.added',{item_id:message.id,output_index:0,content_index:0,part:{...message.content[0],text:''}})
        +frame('response.output_text.delta',{item_id:message.id,output_index:0,content_index:0,delta:message.content[0].text})
        +frame('response.content_part.done',{item_id:message.id,output_index:0,content_index:0,part:message.content[0]})
        +frame('response.output_item.done',{output_index:0,item:message})
        +frame('response.completed',{response:{...base,status:'completed',output:[message],usage:{input_tokens:5,output_tokens:4,total_tokens:9}}});
      await holdWire;
      response.writeHead(200,{'Content-Type':'text/event-stream',Connection:'close'}).end(packet);
    })().catch(error=>{wireErrors.push(String(error));response.writeHead(409).end('Loopback fixture only');});});
    const processes=new MacProcessIdentityReader(process.env.WY_AUTHOR_NATIVE_HELPER!);
    const native=new CodexAppServerInstance(),events:DriverEvent[]=[],nativePids:ProcessIdentity[]=[];
    native.on(event=>{events.push(event);if(event.type==='process'){const id=processes.read(event.pid);if(id)nativePids.push(id);}});
    const cold=new CodexAppServerInstance(),coldEvents:DriverEvent[]=[],coldPids:ProcessIdentity[]=[];
    cold.on(event=>{coldEvents.push(event);if(event.type==='process'){const id=processes.read(event.pid);if(id)coldPids.push(id);}});
    let retiring=false;
    host=new AgentRunService({store:f.store,drivers:new Map([['codex-app-server',{id:'codex-app-server',command:executable.path,create:()=>retiring?cold:native}]]),processes,
      host:{instanceId:'fixture-only',pid:process.pid,startedAt:processes.read(process.pid)?.startedAt??null}});
    let executor:NativeGitAuthorExecutor|undefined;
    try{
      const input={taskId:child.taskId,driverId:'codex-app-server' as const,profileId:'profile',executable,cwd:tree.root,stateRoot,env,
        compatibility:{source:'provider',privateSynthetic:true},...choice,managedEffort:choice.effort};
      const observation=observeManagedNativeLaunch(input),fixtureProof=botCanonicalDigest('private explicit physical qualification fixture');
      const capability={driverId:'codex-app-server' as const,proofId:'private-physical-qualification',proofDigest:fixtureProof,version:executable.version,
        executableDigest,configurationDigest:observation.configurationDigest,channel:'developer-instructions' as const,continuity:'native-persistent' as const,
        staticProof:fixtureProof,manualCompressionProof:fixtureProof,automaticCompressionProof:fixtureProof,currentReadProof:fixtureProof,effectBoundaryProof:fixtureProof,
        frozenRestoreProof:fixtureProof,notification:{kind:'verified' as const,evidence:fixtureProof}};
      const launch={...input,managedContext:{spec,capability,nativeGitAuthor:permit,
        managedMcpTools:['wy_work_context','wy_work_input'],verifyEffectiveLaunch:(effective,options)=>
          effective.target.configurationDigest===observation.configurationDigest&&effective.target.cwd.path===pre.checkout.path&&options.nativeGitAuthor?.receiptDigest===pre.receiptDigest,
        prepareNativeGitExecutor:async scope=>{
          const worker=await startMacCodexAuthorWorker({root:join(physicalSession,'workers'),processes,observation,prepared:pre,scope,arm:()=>registration.armWorker(pre,scope)});
          executor=await openCodexAuthorExecutor({worker,threadId:scope.nativeSessionId,checkout:tree.root,beginEffect:()=>{throw Error('This native-start fixture has no file or process effects');}});
          return executor;
        }},integrate:async()=>({codexCliPermissions:physical.profile,mcpServers:{hostfixture:{command:python,args:bridgeArgs}}})} satisfies import('../agent/agent-run-service').OpenRunInput;
      const handle=await host.open(launch);
      const issue=()=>admissions.beforeNativeIssue(child.taskId,child.turnId,handle.runId,choice);
      const dispatch=()=>host!.dispatch(handle.runId,child.turnId,{clientInputId:initialTurn.client_input_id,text:'Private synthetic A038 successor fixture.',...choice},async()=>issue());
      expect(f.store.binding(handle.bindingId)?.native_id).toBeTruthy();
      expect(wire).toHaveLength(0);
      git(f.dir,'update-ref','refs/heads/main',originalBase,verifiedSha);
      let rejected='';
      try{issue();}catch(error){rejected=String(error);}
      expect(rejected).toContain('实际资源/权限/预算或 Work 在原生动作前已变化');
      expect(phase()).toEqual(afterPrepare);
      expect(wire).toHaveLength(0);
      git(f.dir,'update-ref','refs/heads/main',verifiedSha,originalBase);
      expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toEqual(pre);
      const issued=await dispatch();
      expect(issued?.nativeTurnId).toEqual(expect.any(String));
      await vi.waitFor(()=>expect(wire).toHaveLength(1),{timeout:10000});
      expect(f.store.turn(child.turnId)).toMatchObject({status:'started',native_turn_id:issued!.nativeTurnId});
      const countsBeforeOldCandidate=f.count('bot_artifact_versions');
      let staleCandidateRejection='';
      try {
        service.submit({taskId:child.taskId,runId:handle.runId,turnId:child.turnId},{
          attemptId:downstream.id,clientRequestId:'isolated-stale-candidate',outputKey:'out',sections:f.sections('implementation'),
          gitCandidate:{workspaceId:tree.id,commitSha:originalBase},
        });
      }catch(error){staleCandidateRejection=String(error);}
      expect(git(tree.root,'rev-parse','HEAD')).toBe(verifiedSha);
      expect(git(tree.root,'status','--porcelain=v1','--untracked-files=all')).toBe('');
      expect(staleCandidateRejection).toBe('Error: 实际提交、基准、工作副本分支或干净状态不符');
      expect(f.count('bot_artifact_versions')).toBe(countsBeforeOldCandidate);
      releaseWire();
      await vi.waitFor(()=>expect(f.store.turn(child.turnId)?.status).toBe('completed'),{timeout:10000});
      const ended=f.store.inputForTurn(child.turnId)!;
      expect(ended).toMatchObject({status:'completed',run_id:handle.runId,native_turn_id:issued!.nativeTurnId});
      expect(ended.started_at).toEqual(expect.any(String));
      expect(wire).toHaveLength(1);
      expect(wire[0]).toMatchObject({actualHead:verifiedSha,privateHead:verifiedSha,role:true,model:choice.model});
      const afterIssue=phase();
      expect(afterIssue).toMatchObject({state:{runId:handle.runId,budget:'issued',turnState:'completed'},preparations:1,scopes:1,issue:1,signedCallbackCalls:1});
      expect(issue).toThrow('已有发行意图');
      expect(phase()).toEqual(afterIssue);
      const storedScope=JSON.parse(scopeEvents()[0].payload_json);
      expect(storedScope).toMatchObject({workspaceId:tree.id,sourceHead:verifiedSha,taskId:child.taskId,
        issued:{runId:handle.runId,bindingId:handle.bindingId,generation:handle.generation,turnId:child.turnId}});
      expect(f.attempts.inputs(f.attempts.row(downstream.id))).toEqual(downstream.inputs);
      expect(f.attempts.row(downstream.id).request_key).toBe(downstream.requestKey);
      expect(f.count('bot_artifact_versions')).toBe(2);
      expect(await executor?.drained).toBe(true);
      const custody=readEvents('native-git-author-worker-closed').filter(r=>r.causation_id===downstream.id);
      expect(custody).toHaveLength(1);
      expect(JSON.parse(custody[0].payload_json)).toMatchObject({kind:'drained'});
      const sessionId=events.find(e=>e.type==='session')?.nativeId;
      expect(sessionId).toEqual(expect.any(String));
      const peer=(native as unknown as {rpc:{call(method:string,params:Record<string,unknown>,timeout:number):Promise<{thread:{id:string;environments:{environmentId:string;cwd:string}[]}}>}}).rpc;
      const readThread=async()=>{
        const reply=await peer.call('thread/read',{threadId:sessionId,includeTurns:false},5000);
        expect(reply.thread.id).toBe(sessionId);
        return reply.thread.environments;
      };
      const retiredEnvironment=await readThread();
      expect(retiredEnvironment).toHaveLength(1);
      expect(retiredEnvironment[0]).toMatchObject({environmentId:expect.stringMatching(/^wy-author-/),cwd:tree.root});
      const claimTimeline:unknown[]=[];
      const gate=vi.fn((originalTaskId:string,nextTurnId:string,runId:string,choice:{model?:string;effort?:string;tier:string})=>
        admissions.beforeNativeIssue(originalTaskId,nextTurnId,runId,choice));
      const tasks=new AgentTaskService({store:f.store,runs:host,profileDriver:()=> 'codex-app-server',
        resolveLaunch:async()=>({driverId:launch.driverId,executable:launch.executable,stateRoot:launch.stateRoot,env:launch.env,
          compatibility:launch.compatibility,model:choice.model,integrate:launch.integrate})});
      tasks.attachCoordination({
        beforeDispatch:async(taskId,turnId)=>{
          if(!turnId)return false;
          const outcome=admissions.tryClaim(taskId,turnId);
          claimTimeline.push({turnId,granted:outcome.granted,admission:outcome.admission});
          return outcome.granted;
        },
        opened(){},settleClosedRun:async()=>{},assertTargetCurrent(){},
        blocked:()=>false,waitingChildren:()=>false,userContinued(){},userStopped:async()=>{},hasUnfinishedChildren:()=>false,
      });
      const prepare=vi.fn((originalTaskId:string,nextTurnId:string)=>admissions.prepareNativeGit(originalTaskId,nextTurnId));
      const productReject=vi.fn(()=>{throw Error('No legitimate second capsule is available on the same attempt');});
      tasks.attachManagedWork({isManagedTask:id=>admissions.isManagedTask(id),isWorkOwnedTask:id=>id===child.taskId,
        claim:(id,turn)=>admissions.tryClaim(id,turn).granted,hasCurrentClaim:id=>admissions.hasCurrentClaim(id),
        conflictsWithIdentity:(id,identity)=>admissions.conflictsWithIdentity(id,identity),beforeNativeIssue:gate,
        prepareNativeGit:prepare,contextForLaunch:productReject});
      const second=tasks.enqueueHost(child.taskId,'real-authority-next-through-task-service','An isolated pending input for the same original Task.', 'system').turn;
      const secondAdmission=()=>admissions.listForWork(f.work.id).find(row=>row.input.turnId===second.turn_id);
      await vi.waitFor(()=>expect(secondAdmission()).toMatchObject({state:'queued',reason:'stable-member-busy-or-unknown',runId:null}),{timeout:6000});
      expect(f.store.turn(second.turn_id)).toMatchObject({status:'accepted',run_id:null,native_turn_id:null});
      expect(prepare).not.toHaveBeenCalled();
      expect(gate).not.toHaveBeenCalled();
      const waiting=secondAdmission()!;
      const priorIssueError = '原回合已有发行意图';
      expect(issue).toThrow(priorIssueError);
      await host.close(handle.runId);
      expect(processes.state(nativePids[0])).toBe('stopped');
      expect(f.store.run(handle.runId)?.state).toBe('stopped');
      expect(await executor?.drained).toBe(true);
      const exactDrain='fixture-witnessed-native-and-writer-drain';
      drainFixture=(taskId,runId,receiptId)=>{
        expect({taskId,runId,receiptId}).toEqual({taskId:child.taskId,runId:handle.runId,receiptId:exactDrain});
        expect(processes.state(nativePids[0])).toBe('stopped');
        expect(f.store.turn(child.turnId)?.status).toBe('completed');
        expect(host!.runForTask(child.taskId)).toBeUndefined();
        expect(custody).toHaveLength(1);
        return {originalReceiptId:receiptId,originalDigest:botCanonicalDigest({native:nativePids[0],completed:ended.native_turn_id,
          worker:JSON.parse(custody[0].payload_json)}),actualQueueReleased:true,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true};
      };
      const released=admissions.release(child.taskId,child.turnId,exactDrain);
      expect(released.state).toBe('released');
      tasks.kick(child.taskId);
      await vi.waitFor(()=>expect(f.store.turn(second.turn_id)?.status).toBe('failed'),{timeout:8000});
      const failureRows=f.db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='task.error' AND json_extract(payload,'$.turnId')=?").pluck().all(child.taskId,second.turn_id) as string[];
      const expectedRejection='原作者对象准备不属于当前冻结回合和路径授权';
      expect(failureRows.map(row=>JSON.parse(row).message)).toEqual([expectedRejection]);
      const newClaim=secondAdmission()!;
      expect(newClaim).toMatchObject({id:waiting.id,state:'claimed',runId:null,input:{taskId:child.taskId,turnId:second.turn_id,attemptId:downstream.id}});
      expect(newClaim.id).not.toBe(released.id);
      expect(newClaim.budgetOperationId).not.toBe(released.budgetOperationId);
      expect(prepare).toHaveBeenCalledExactlyOnceWith(child.taskId,second.turn_id);
      expect(gate).not.toHaveBeenCalled();
      expect(productReject).not.toHaveBeenCalled();
      expect(preparations()).toHaveLength(1);
      expect(preparations()[0].payload_json).toContain(child.turnId);
      expect(scopeEvents()).toHaveLength(1);
      expect(issueEvents()).toHaveLength(1);
      expect(signedCallbackCalls).toBe(1);
      expect(f.store.turn(second.turn_id)).toMatchObject({status:'failed',native_turn_id:null,run_id:null,started_at:null});
      expect(f.store.binding(handle.bindingId)?.native_id).toBe(sessionId);
      expect(host.runForTask(child.taskId)).toBeUndefined();
      expect(coldPids).toHaveLength(0);
      expect(wire).toHaveLength(1);
      const summary={retiredEnvironment,sessionId,claimTimeline,firstDrain:released.drain,firstAdmissionId:released.id,
        secondInput:{id:second.turn_id,nativeIssued:false,receipt:expectedRejection,waiting,newClaim},
        first:{runId:handle.runId,taskId:child.taskId,bindingId:handle.bindingId,generation:handle.generation,process:nativePids[0],nativeTurnId:ended.native_turn_id},
        firstTicket:{taskId:author.taskId,attemptId:first.id},
        successor:{taskId:child.taskId,attemptId:downstream.id,worktreeBase:verifiedSha,staleCandidateRejection},
        oldIssueReplayRejection:priorIssueError,preparationEventCount:preparations().length,writerScopeCount:scopeEvents().length,
        nativeIssueReceiptCount:issueEvents().length,endpointRequestCount:wire.length};
      writeFileSync(join(reportRoot,'transport-observation.json'),JSON.stringify(summary,null,2)+'\n',{mode:0o600});
      nativeFacts={...summary,end:ended,gitAtWire:wire[0],handle,afterIssue,rejected,workerClosed:JSON.parse(custody[0].payload_json),recordedScope:storedScope};
      expect(wireErrors).toEqual([]);
      expect(f.db.pragma('integrity_check',{simple:true})).toBe('ok');
      await f.db.backup(join(reportRoot,'closed-review.sqlite'));
    }finally{
      releaseWire();
      await host.closeAll();
      executor?.revoke();
      await native.close();
      const mcpFile=join(physicalSession,'mcp.jsonl');
      if(existsSync(mcpFile))writeFileSync(join(reportRoot,'mcp-lifecycle.jsonl'),readFileSync(mcpFile),{mode:0o600});
      const diagnostics=events.filter(e=>e.type==='diagnostic').map(e=>e.message).join('\n');
      writeFileSync(join(reportRoot,'private-native-diagnostics.log'),diagnostics,{mode:0o600});
      await new Promise<void>(resolve=>{portServer.close(()=>resolve());portServer.closeAllConnections();});
      writeFileSync(join(reportRoot,'result.json'),JSON.stringify({completesNativeStart:!!nativeFacts,physical:{originalBase,verifiedSha,blobDigest,expectedParent:git(f.dir,'show','-s','--format=%P','HEAD')},
        retained:{originalEvent,reviewReport:report.ref,firstArtifact:artifact.ref,expectedInputs:downstream.inputs,requestKey:downstream.requestKey},
        nativeFacts,wire,wireErrors,nativePids,events:events.filter(e=>e.type==='exit'||e.type==='turn.completed'||e.type==='turn.started'),
        listenerClosed:!portServer.listening, scope:'One isolated real Codex successor and OS writer with a fixture-qualified profile and local deterministic protocol response. Controlled author/review/terminal evidence. Real second waiting and admission on original task; same-attempt writer continuation denied before launch.'},null,2)+'\n',{mode:0o600});
    }
  },120000);
