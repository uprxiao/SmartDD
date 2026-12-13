import { randomUUID,createHash } from 'node:crypto';
import { cpSync,chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,renameSync,readdirSync } from 'node:fs';
import {execFileSync,spawn,type ChildProcessWithoutNullStreams} from 'node:child_process';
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
  const testExport=realpathSync(process.env.WILLYOU_A010_ROOT!);
  expect(testExport).toBe('/private/tmp/willyou-a010-actions.BxgoFyzH');
  const root=join(testExport,'fixture-data');
  expect(existsSync(root)).toBe(false);
  mkdirSync(root,{mode:0o700});
  const dir=join(root,'project');mkdirSync(dir);const leadOnly=join(root,'lead-control');mkdirSync(leadOnly);const db=new Database(join(root,'state.sqlite'));dbs.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A010 Iso Project A',1,2),('other','A010 Iso Project B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','Synthetic fixture','codex',1,2),('wrong-profile','Other synthetic','codex',1,2);");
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
  const team=teams.createTeam({projectId:'project',name:'A010 Team A',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const other=teams.createTeam({projectId:'other',name:'A010 Team B',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const member=(role:string)=>{const m=team.members.find(m=>m.revision.config.roleKeys.includes(role));if(!m)throw Error('member missing');return m;};
  const leader=member('lead'),author=singleLead?leader:member('author'),reviewer=singleLead?leader:member('reviewer'),tester=singleLead?leader:member('tester');
  const draft=works.createDraft({projectId:'project',teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:'new actual goal',directoryId:'dir',
    requirement:{title:'A010 W1 accepted original work',markdown:'# Goal\nA: fixed behavior.\nAcceptance: clear evidence.',workTypeId:null,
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
    }):store.createTask({projectId:'project',dirId:member.id===leader.id?null:'dir',cwd:member.id===leader.id?leadOnly:dir,title:'Synthetic M14 actor '+member.id,...(parentTaskId?{parentTaskId}:{}),selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
    const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:join(root,'fixture-state'),cwd_identity:member.id===leader.id?leadOnly:dir});
    store.confirmNative(bindingId,'fixture-session-'+taskId);
    const runId=randomUUID(),generation=store.nextGeneration(bindingId);
    store.insertRun({runId,taskId,projectId:'project',driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'fixture-only',pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
    store.attachRunProcess(runId,taskId,1234,null); // synthetic fixture row, no OS process control
    const accepted=store.acceptTurn({taskId,clientInputId:'plan-input',text:'Create a governed work plan',sourceKind:'system'});
    store.dispatchTurn(accepted.turn.turn_id,runId);store.startTurn(accepted.turn.turn_id,'fixture-native-turn');
    return {taskId,runId,turnId:accepted.turn.turn_id,bindingId};
  }
  const note=(w:typeof work,key:string)=>{
    const noIssue=()=>{throw Error('Seed note cannot initiate executor');};
    const prep=new BotPreparationService({store,works,teams,actors,tasks:{kick:noIssue} as unknown as AgentTaskService});
    const groups=new BotGroupService(works,teams,store,prep);
    const t=w.projectId===team.projectId?team:other,group={projectId:t.projectId,teamId:t.id,groupId:t.groupId};
    const text='A010 retained group note in '+key+' only.';
    const message=groups.send({...group,kind:'reply',workId:w.id,requestId:randomUUID(),text});
    expect(message).toMatchObject({workId:w.id,kind:'reply',state:'blocked',text});
    expect(groups.list({...group,workId:w.id}).items).toEqual([message]);
    return message;
  };
  const initialNote=note(work,'W1');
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
  return {methodStore,root,dir,db,works,teams,team,other,initialNote,note,leader,author,reviewer,tester,scope,originScope,work,store,current,actors,plans,source,actor,binding,live,task,ticket,doc,submit,replicaLaunch,launchInput,accept,count,privateLeads};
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
  const author=f.task('one',f.author,{access:{mode:'write',policyRef:'fixture-controlled-physical-directory',workspace:'shared-directory',paths:[{path:'authorized-fixture.txt',operation:'write'}]},...(documentFlow?{validation:documentValidation(['AC1','AC2'],'out',independentDocumentFlow?'goal':'result')}:{}),...(methodId&&method?{methods:[{capabilityId:methodId,packageDigest:method.packageDigest,reason:'Exact selected method'}]}:{}),...(gitFlow?{access:gitAccess,outputs:[output('out','document',{kind:'implementation',version:1})]}:{})}),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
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

it('A010 controlled production record graph, genuinely local physical carriers, independent work scope for App preparation',async()=>{
  const evidenceDir=process.env.WILLYOU_A010_EVIDENCE;
  if(!evidenceDir)throw Error('Missing private evidence root');
  const f=executionFixture({documentFlow:true,independentDocumentFlow:true});
  const queue=new DirectoryQueue(f.store),budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store));
  const owner='a054-controlled-admission-host';
  const physicalRoot=realpathSync(f.dir);
  const reviewerRoot=join(realpathSync(f.root),'independent-reviewer-physical');mkdirSync(reviewerRoot);
  const watched:{seq:number;label:string;[key:string]:unknown}[]=[];
  const observe=(label:string,detail:Record<string,unknown>={})=>watched.push({seq:watched.length+1,label,...detail});
  type Close={code:number|null;signal:NodeJS.Signals|null;when:string};
  type Carrier={label:string;process:ChildProcessWithoutNullStreams;pid:number;echo:string;close:Close|null;closed:Promise<Close>};
  const carriers:Carrier[]=[];
  function bounded<T>(p:Promise<T>,name:string){
    return new Promise<T>((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('Inert process timed out: '+name)),3000);
      p.then(x=>{clearTimeout(timeout);resolve(x);},e=>{clearTimeout(timeout);reject(e);});
    });
  }
  async function createCarrier(label:string,cwd:string){
    const proc=spawn('/bin/cat',[],{cwd,env:{PATH:'/usr/bin:/bin',HOME:f.root},stdio:['pipe','pipe','pipe']});
    proc.stderr.resume();
    const owned={label,process:proc,pid:proc.pid??0,echo:'',close:null as Close|null,closed:Promise.resolve(null as unknown as Close)};
    owned.closed=new Promise<Close>((resolve,reject)=>{
      proc.once('error',reject);
      proc.once('close',(code,signal)=>{
        const close={code,signal,when:new Date().toISOString()};owned.close=close;
        observe(label+' closed',{pid:owned.pid,...close});resolve(close);
      });
    });
    carriers.push(owned);
    if(!owned.pid)await bounded(owned.closed,label);
    const marker='A054 physical echo '+label+String.fromCharCode(10);
    const ready=new Promise<string>((resolve,reject)=>{
      proc.once('error',reject);
      proc.stdout.on('data',(bytes:Buffer)=>{
        owned.echo+=bytes.toString();
        if(owned.echo.includes(marker))resolve(owned.echo);
      });
    });
    proc.stdin.write(marker);
    expect(await bounded(ready,label)).toBe(marker);
    expect(owned.close).toBeNull();
    observe(label+' echo',{pid:owned.pid,cwd,markerDigest:createHash('sha256').update(marker).digest('hex')});
    return owned;
  }
  const close=async(c:Carrier)=>{
    if(!c.process.stdin.destroyed)c.process.stdin.end();
    const actual=await bounded(c.closed,c.label);
    expect(actual).toMatchObject({code:0,signal:null});
    return actual;
  };
  type Pending={taskId:string;turnId:string;delegationId:string;agentAttemptId:string;ordinal:number;cwd:string;attemptId:string;workId:string;workRunId:string;memberId:string};
  type Live=Pending&{runId:string;bindingId:string;main:Carrier;business:Carrier|null;admissionId:string;budgetOperationId:string;queueId:string|null};
  const alive=new Map<string,Live>();
  const resource=new M14BotResourceAuthority(f.store,queue,{
    inspect:(input,observed)=>{
      const shared=input.memberId===f.author.id,allowed=shared?physicalRoot:reviewerRoot;
      if(observed.cwd!==allowed)return {ready:false,reason:'unexpected controlled working directory'};
      const identity=directoryIdentity(observed.cwd,shared?observed.projectRoots:[allowed]).identity;
      return {ready:true,proof:{id:'controlled-a054-'+input.taskId,digest:botCanonicalDigest({identity,taskId:input.taskId,shared}),
        kind:shared?'shared-write':'private-documents',allowedIdentity:identity,immutableInputs:!shared}};
    },
    drain:(input,proof,runId,receiptId)=>{
      const carrier=alive.get(input.turnId),original=originalM14TurnTerminal(f.store,input.taskId,input.turnId);
      if(!carrier||carrier.taskId!==input.taskId||carrier.runId!==runId||receiptId!==original?.receiptId||original.turn.run_id!==runId)
        throw Error('Resource release must cite the exact observed original terminal');
      const nativeSafe=carrier.main.close?.code===0&&carrier.main.close.signal===null&&f.store.run(runId!)?.state==='stopped';
      const businessSafe=!carrier.business||(carrier.business.close?.code===0&&carrier.business.close.signal===null);
      const proofOfKnownProcesses=carrier.main.close!==null&&(!carrier.business||carrier.business.close!==null);
      const admissionFrozen=f.store.queuedTurns(input.taskId).length===0;
      if(nativeSafe&&businessSafe&&proofOfKnownProcesses&&admissionFrozen&&proof.actualQueueId){
        expect(queue.get(proof.actualQueueId)).toMatchObject({task_id:input.taskId,run_id:runId,state:'active'});
        expect(queue.release(proof.actualQueueId,{nativeExited:true,descendantsDrained:proofOfKnownProcesses,businessDrained:businessSafe,admissionFrozen})).toBe(true);
      }
      const queueReleased=!proof.actualQueueId||queue.get(proof.actualQueueId)?.state==='released';
      observe('drain observation',{turnId:input.turnId,receiptId,mainPid:carrier.main.pid,mainClose:carrier.main.close,
        businessPid:carrier.business?.pid??null,businessClose:carrier.business?.close??null,nativeSafe,businessSafe,observedControlledProcessesDrained:proofOfKnownProcesses,queueReleased});
      return {originalReceiptId:receiptId,originalDigest:original.digest,nativeSafe,descendantsSafe:proofOfKnownProcesses,businessSafe,admissionFrozen,actualQueueReleased:queueReleased};
    },
  });
  const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,resource,()=>timestamp);
  const life=new M14AttemptLifecycleAuthority(f.store,queue,admissions);f.authority.lifecycle=life;
  const control=new BotWorkControl(f.works,f.plans,admissions,f.quality,{
    canContinue:()=>({ready:true,proof:{receiptId:'controlled local workspace only',digest:botCanonicalDigest(owner)}}),
    verifyCancellation:()=>null,verifyDelivery:()=>null,
  },()=>timestamp);
  type ExistingWork={w:typeof f.work;runId:string;lead:{taskId:string;runId:string;turnId:string};note:ReturnType<typeof f.note>};
  const one:ExistingWork={w:f.work,runId:f.runId,note:f.initialNote,lead:{taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId}};
  function sibling(title:string):ExistingWork{
    const draft=f.works.createDraft({projectId:f.work.projectId,teamId:f.work.teamId,origin:f.work.origin,directoryId:'dir',clientRequestId:'a054-'+title,
      requirement:{title,markdown:'Separate actual confirmed local Work',workTypeId:null,acceptanceCriteria:f.work.requirement.acceptanceCriteria,attachments:[]}});
    const origin={projectId:draft.projectId,teamId:draft.teamId,workId:draft.id,origin:draft.origin};
    const w=f.works.confirmRequirement({...origin,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
    const note=f.note(w,title.includes(' W2 ')?'W2':'closed control');
    const lead=f.live(f.leader);
    f.actors.register({projectId:w.projectId,teamId:w.teamId,workId:w.id,instanceId:f.leader.id,instanceRevisionId:f.leader.revision.id,
      taskId:lead.taskId,context:{phase:'preparation'}});
    if(!f.checked.document||!w.confirmation)throw Error('Missing original fixture Work document');
    const requirement={revisionId:w.requirement.id,digest:w.requirement.digest};
    const doc=structuredClone(f.checked.document);
    doc.requirement=requirement;
    for(const entry of doc.entries){
      if(entry.kind!=='task')throw Error('This fixture uses direct ticket nodes only');
      entry.inputs=entry.inputs.map(input=>input.kind==='requirement'?{kind:'requirement',...requirement}:input);
    }
    const source={taskId:lead.taskId,runId:lead.runId,turnId:lead.turnId};
    const plan=f.plans.submitPlan(source,{workId:w.id,clientRequestId:'candidate-'+title,document:doc});
    expect(plan.state,JSON.stringify(plan.diagnostics)).toBe('validated');
    const prep=f.replicaLaunch.prepareWork({...origin,clientRequestId:'prepare-'+title,requirementRevisionId:w.requirement.id,requirementDigest:w.requirement.digest,
      confirmationId:w.confirmation.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest},previousRejectedReceiptId:null});
    expect(prep.state).toBe('prepared');
    const accepted=f.replicaLaunch.acceptWork({...origin,clientRequestId:prep.clientRequestId,intentDigest:prep.intentDigest,prepareId:prep.prepareId});
    expect(accepted.state).toBe('accepted');
    const runId=accepted.run!.id,host=f.plans.hostRun(runId);
    expect(control.decide({projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:runId,expectedVersion:host.run.version,action:'continue',
      clientRequestId:'enter-'+title,reason:'This original local Work may enter the controlled room'}).state).toBe('running');
    return {w,runId,lead:source,note};
  }
  function dispatch(w:ExistingWork,nodeKey:string,member:Member,previous?:Live){
    const node=f.plans.hostNode(w.runId,nodeKey).node;
    const input={workRunId:w.runId,node:node.contract.ref,contractDigest:node.row.contract_digest,instruction:previous?'Correct the actual independent dissent':'Respect the original exact document contract'};
    const attempt=previous?f.attempts.reserveReattempt(w.lead,input,previous.attemptId,'business-rework'):f.attempts.reserve(w.lead,input);
    expect(f.attempts.beginDispatch(w.lead,attempt.id)).toMatchObject({direct:false,mayIssueNative:true});
    const shared=member.id===f.author.id,cwd=shared?physicalRoot:reviewerRoot;
    const taskId=previous?.taskId??f.store.createTask({projectId:w.w.projectId,dirId:shared?'dir':null,cwd,parentTaskId:w.lead.taskId,title:'Fixture '+nodeKey,
      selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
    const delegationId=previous?.delegationId??randomUUID(),agentAttemptId=randomUUID(),ordinal=previous?previous.ordinal+1:1;
    const text='Original pending M14 exact task/turn contract';
    const turn=f.store.acceptTurn({taskId,clientInputId:'delegate-'+agentAttemptId,text,sourceKind:'delegation'}).turn;
    if(!previous)f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'queued',?,?)")
      .run(delegationId,w.lead.taskId,taskId,w.lead.runId,JSON.stringify({managed:true,strategy:shared?'serial':'private'}),shared?'write':'read',attempt.requestKey,'2026-12-07','2026-12-07');
    const receipt=previous?{sourceKind:'delegation',requestKey:attempt.requestKey,sourceTaskId:w.lead.taskId,parentRunId:w.lead.runId,parentTurnId:w.lead.turnId,text}:{sourceKind:'delegation'};
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,?,?,?,?,?)")
      .run(agentAttemptId,delegationId,ordinal,previous?'rework':'initial',JSON.stringify(receipt),turn.turn_id,'2026-12-07');
    const stored=f.attempts.reconcileDelegation(attempt.id);
    expect(stored).toMatchObject({state:'dispatched',actual:{taskId,delegationId,attemptId:agentAttemptId,runId:null,turnId:null}});
    return {taskId,turnId:turn.turn_id,delegationId,agentAttemptId,ordinal,cwd,attemptId:attempt.id,workId:w.w.id,workRunId:w.runId,memberId:member.id};
  }
  const claim=(p:Pending)=>admissions.tryClaim(p.taskId,p.turnId);
  async function issue(p:Pending,hasBusiness=false,previous?:Live){
    const accepted=claim(p);
    expect(accepted.granted,JSON.stringify(accepted.admission)).toBe(true);
    const a=accepted.admission!;
    const main=await createCarrier('work-'+p.workId.slice(0,7)+'-turn-'+p.ordinal,p.cwd);
    const business=hasBusiness?await createCarrier('independent-inert-business-hold',p.cwd):null;
    const bindingId=previous?.bindingId??f.store.createBinding({task_id:p.taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(p.taskId),
      state_root:join(f.root,'not-a-native-session'),cwd_identity:p.cwd});
    if(!previous)f.store.confirmNative(bindingId,'controlled-storage-binding-'+p.taskId);
    const runId=randomUUID(),generation=f.store.nextGeneration(bindingId),qid=a.resource!.actualQueueId;
    f.store.insertRun({runId,taskId:p.taskId,projectId:'project',driverId:'codex-app-server',bindingId,generation,
      owner:{instanceId:owner,pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest([runId,p.taskId])});
    f.store.attachRunProcess(runId,p.taskId,main.pid,null);
    if(qid)queue.bind(qid,runId);
    expect(admissions.beforeNativeIssue(p.taskId,p.turnId,runId,{model:'sample',effort:'high',tier:'ask'})).toBe(true);
    f.store.dispatchTurn(p.turnId,runId);f.store.startTurn(p.turnId,'synthetic-native-turn-'+p.turnId);
    const live={...p,runId,bindingId,main,business,admissionId:a.id,budgetOperationId:a.budgetOperationId!,queueId:qid};
    alive.set(p.turnId,live);
    observe('admission issued',{turnId:p.turnId,acceptedId:a.id,memberId:p.memberId,workId:p.workId,physicalQueueId:qid,pid:main.pid,generation,commonMemberQueueSequence:
      f.db.prepare('SELECT sequence FROM bot_member_queue_order WHERE work_admission_id=?').pluck().get(a.id)});
    return live;
  }
  const source=(l:Live)=>({taskId:l.taskId,runId:l.runId,turnId:l.turnId});
  function validateOwn(l:Live,key:string){
    const receipt=f.documentEvidence.verify(source(l),{attemptId:l.attemptId,clientRequestId:key,kind:'validation',validationKey:'check'});
    expect(receipt.proof.observations[0].status).toBe('pass');
    return f.evidence.register(source(l),{attemptId:l.attemptId,operationRef:receipt.operationRef});
  }
  function markTerminal(x:Live){
    const item=f.store.upsertItem({taskId:x.taskId,runId:x.runId,turnId:x.turnId,nativeKey:'original-local-result-'+x.turnId,type:'assistant_message',
      payload:{text:'Controlled result body retained; native execution not claimed'},terminalState:'completed'});
    f.store.endTurn(x.turnId,'completed');
    const original=originalM14TurnTerminal(f.store,x.taskId,x.turnId)!;
    expect(original.turn.run_id).toBe(x.runId);
    f.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07T00:00:00.000Z',x.agentAttemptId);
    f.store.addHostItem(x.taskId,null,'notification',{sourceKind:'controlled-terminal-evidence',item,attemptId:x.agentAttemptId});
    return original;
  }
  function release(x:Live,receiptId:string){
    expect(admissions.release(x.taskId,x.turnId,receiptId)).toMatchObject({state:'released',drain:{originalReceiptId:receiptId,actualQueueReleased:true}});
    expect(budget.settle(x.budgetOperationId,receiptId).state).toBe('settled');
    expect(f.attempts.settleTerminal(x.attemptId).state).toBe('completed');
  }
  async function settle(x:Live){
    const original=markTerminal(x);
    await close(x.main);if(x.business)await close(x.business);
    f.store.finishRun(x.runId,x.taskId,'stopped',null);
    release(x,original.receiptId);
    return original;
  }
  const ord=(p:Pending)=>f.db.prepare("SELECT o.sequence FROM bot_member_queue_order o JOIN bot_admissions a ON a.id=o.work_admission_id WHERE a.task_id=? AND a.turn_id=?").pluck().get(p.taskId,p.turnId) as number;
  const allowed=(p:Pending)=>admissions.listForWork(p.workId).find(x=>x.input.taskId===p.taskId&&x.input.turnId===p.turnId);
  try{
    const two=sibling('A010 W2 distinct accepted work'),three=sibling('A010 closed control, not a scenario Work');
    const p1=dispatch(one,'one',f.author),a1=await issue(p1,true);
    const aV1=f.artifacts.submit(source(a1),{attemptId:a1.attemptId,clientRequestId:'original-v1',outputKey:'out',
      sections:{...f.sections('generic'),result:'Deliberate independent review defect'},gitCandidate:null});
    const authorCheck=validateOwn(a1,'author-own-v1');
    expect(f.quality.nodeGate(one.runId,'one').status).toBe('WAITING');
    const p2=dispatch(two,'one',f.author);
    expect(claim(p2)).toMatchObject({granted:false,admission:{state:'queued',budgetOperationId:null}});
    expect(queue.forTask(p2.taskId)).toBeUndefined();
    expect(queue.get(a1.queueId!)?.state).toBe('active');
    const terminal=markTerminal(a1);
    expect(a1.main.close).toBeNull();expect(a1.business?.close).toBeNull();
    expect(()=>admissions.release(a1.taskId,a1.turnId,terminal.receiptId)).toThrow('仍未安全收口');
    expect(life.terminal(f.attempts.row(a1.attemptId),{task_id:a1.taskId,run_id:a1.runId,turn_id:a1.turnId,status:'completed'})).toBe(false);
    expect(()=>f.attempts.settleTerminal(a1.attemptId)).toThrow('仍不可核');
    expect(claim(p2).granted).toBe(false);
    expect(admissions.activeForMember(f.author.id)?.input.turnId).toBe(a1.turnId);
    await close(a1.main);
    f.store.finishRun(a1.runId,a1.taskId,'stopped',null);
    expect(a1.business?.close).toBeNull();
    expect(()=>admissions.release(a1.taskId,a1.turnId,terminal.receiptId)).toThrow('仍未安全收口');
    expect(queue.get(a1.queueId!)?.state).toBe('active');
    expect(claim(p2).granted).toBe(false);
    await close(a1.business!);
    release(a1,terminal.receiptId);
    expect(queue.get(a1.queueId!)).toMatchObject({state:'released',ended_at:expect.any(String)});
    expect(life.authorizeBusinessRework(f.attempts.row(a1.attemptId),'business-rework')).toBe(true);
    expect(f.quality.refreshNode(one.runId,'one').status).toBe('WAITING');
    const a2=await issue(p2),p3=dispatch(three,'one',f.author);
    expect(claim(p3)).toMatchObject({granted:false,admission:{state:'queued',budgetOperationId:null}});
    expect(ord(p3)).toBeGreaterThan(ord(p2));
    expect(queue.forTask(p3.taskId)).toBeUndefined();

    const b=await issue(dispatch(one,'review',f.reviewer));
    expect(a2.main.close).toBeNull();expect(b.main.close).toBeNull();
    expect(admissions.activeForMember(f.author.id)?.input.workId).toBe(two.w.id);
    expect(admissions.activeForMember(f.reviewer.id)?.input.workId).toBe(one.w.id);
    const bReport=f.artifacts.submit(source(b),{attemptId:b.attemptId,clientRequestId:'b-real-report',outputKey:'report',sections:f.sections('review'),gitCandidate:null});
    const checked=f.documentEvidence.verify(source(b),{attemptId:b.attemptId,clientRequestId:'observe-original-wrong-result',kind:'review',target:aV1.ref,binding:f.binding,dimension:'准确事实'});
    expect(checked.proof.observations[0]).toMatchObject({kind:'review-observation',target:aV1.ref,status:'fail'});
    const reviewEvidence=f.evidence.register(source(b),{attemptId:b.attemptId,operationRef:checked.operationRef});
    validateOwn(b,'reviewer-own-report');
    const decision=f.quality.submitReview(source(b),{attemptId:b.attemptId,clientRequestId:'b-independent-confirmed-fail',target:aV1.ref,binding:f.binding,report:bReport.ref,
      dimensions:[{name:'准确事实',verdict:'FAIL',evidenceIds:[reviewEvidence.id],findings:[{id:'ACTUAL-DEFECT',location:'result',description:'Wrong retained text did not match the frozen literal.'}]}]});
    expect(decision.verdict).toBe('FAIL');await settle(b);
    expect(f.quality.refreshNode(one.runId,'one').status).toBe('FAIL');
    const redo=dispatch(one,'one',f.author,a1);
    expect(f.attempts.row(redo.attemptId)).toMatchObject({previous_attempt_id:a1.attemptId,reason:'business-rework',ordinal:2,agent_task_id:a1.taskId,delegation_id:a1.delegationId});
    expect(redo.turnId).not.toBe(a1.turnId);
    expect(claim(redo)).toMatchObject({granted:false,admission:{state:'queued',budgetOperationId:null}});
    expect(ord(redo)).toBeGreaterThan(ord(p3));expect(ord(p3)).toBeGreaterThan(ord(p2));
    expect(queue.forTask(redo.taskId)).toBeUndefined();
    const originalSequence={siblingTwo:ord(p2),siblingThree:ord(p3),rework:ord(redo)};
    const siblingTerminal=await settle(a2);
    const attemptedCut=claim(redo);
    expect(attemptedCut).toMatchObject({granted:false,admission:{reason:'earlier-ready-member-request',budgetOperationId:null}});
    const a3=await issue(p3);
    expect(claim(redo)).toMatchObject({granted:false,admission:{state:'queued',budgetOperationId:null}});
    expect(queue.forTask(redo.taskId)).toBeUndefined();
    const thirdTerminal=await settle(a3);
    const aRework=await issue(redo,false,a1);
    expect(aRework.taskId).toBe(a1.taskId);expect(aRework.bindingId).toBe(a1.bindingId);expect(aRework.delegationId).toBe(a1.delegationId);
    expect(aRework.runId).not.toBe(a1.runId);expect(aRework.queueId).not.toBe(a1.queueId);
    const aV2=f.artifacts.submit(source(aRework),{attemptId:aRework.attemptId,clientRequestId:'original-v2',outputKey:'out',sections:f.sections('generic'),gitCandidate:null});
    expect(aV2.ref.ordinal).toBe(2);
    expect(f.repo.exact(one.runId,aV1.ref).ref).toEqual(aV1.ref);
    validateOwn(aRework,'author-own-v2');
    const redoTerminal=await settle(aRework);
    expect(f.quality.refreshNode(one.runId,'one').status).toBe('WAITING');
    expect(f.quality.artifactGates(one.runId,aV2.ref)).toEqual([expect.objectContaining({status:'NOT_EXECUTED',receiptId:null})]);
    expect(f.quality.deliveryReadiness(one.runId).ready).toBe(false);
    expect(f.quality.deliveryReadiness(one.runId).artifacts.every(x=>!x.artifact)).toBe(true);
    const all=[a1,a2,b,a3,aRework];
    for(const actual of all){expect(allowed(actual)).toMatchObject({state:'released',runId:actual.runId});expect(actual.main.close).not.toBeNull();}
    expect(admissions.activeForMember(f.author.id)).toBeNull();expect(admissions.activeForMember(f.reviewer.id)).toBeNull();
    expect(queue.writeView(new Set([directoryIdentity(physicalRoot,[physicalRoot]).identity]))).toEqual([]);
    const cleanQueue=f.db.prepare('SELECT queue_id,task_id,run_id,state,accepted_order,created_at,ended_at FROM agent_directory_queue ORDER BY accepted_order').all();
    expect(cleanQueue).toHaveLength(4);
    expect(cleanQueue.every((r:{state:string;ended_at:string|null})=>r.state==='released'&&r.ended_at!==null)).toBe(true);
    expect(physicalRoot).toBe(realpathSync(f.dir));
    expect(readdirSync(physicalRoot)).toEqual([]);
    const projectRelease=f.db.prepare("SELECT seq,work_id,causation_id,payload_json FROM bot_work_events WHERE work_id IN (?,?,?) AND kind='member-admission-released' ORDER BY seq").all(one.w.id,two.w.id,three.w.id);
    expect(projectRelease).toHaveLength(5);
    const releases=all.map(x=>({workId:x.workId,attemptId:x.attemptId,taskId:x.taskId,turnId:x.turnId,runId:x.runId,bindingId:x.bindingId,queueId:x.queueId,
      admission:allowed(x),physical:{main:{pid:x.main.pid,close:x.main.close},business:x.business?{pid:x.business.pid,close:x.business.close}:null}}));
    const exportRoot=realpathSync(process.env.WILLYOU_A010_ROOT!);
    expect(exportRoot).toBe('/private/tmp/willyou-a010-actions.BxgoFyzH');
    expect(realpathSync(evidenceDir)).toBe(join(exportRoot,'evidence'));
    const userData=realpathSync(join(exportRoot,'userData')),fixtureDb=join(userData,'smartdd.db');
    const sideProject=join(f.root,'side-project');mkdirSync(sideProject,{mode:0o700});
    writeFileSync(join(sideProject,'marker.txt'),'A010 project B only\n',{mode:0o600});
    writeFileSync(join(f.dir,'marker.txt'),'A010 project A only\n',{mode:0o600});
    f.db.prepare("UPDATE project_dirs SET is_default=1 WHERE id='dir'").run();
    f.db.prepare('INSERT INTO project_dirs(id,project_id,path,is_default,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('b-dir','other',sideProject,1,1,2);
    const createFor=(team:typeof f.team,directoryId:string,title:string)=>f.works.createDraft({
      projectId:team.projectId,teamId:team.id,directoryId,clientRequestId:randomUUID(),origin:{kind:'group',groupId:team.groupId},
      requirement:{title,markdown:'Only '+title+'. Original private fixture scope.',workTypeId:null,
        acceptanceCriteria:[{id:'AC1',description:'Scope is confined to '+title}],attachments:[]}});
    const draft=createFor(f.team,'dir','A010 W3 original unconfirmed draft');
    const side=createFor(f.other,'b-dir','A010 WB independent project work');
    const rec=(w:typeof f.work,message:ReturnType<typeof f.note>)=>{
      const team=w.projectId===f.team.projectId?f.team:f.other,group={projectId:team.projectId,teamId:team.id,groupId:team.groupId};
      const text=message.text;
      expect(message).toMatchObject({workId:w.id,kind:'reply',state:'blocked'});
      return {...group,id:w.id,directoryId:w.directoryId,title:w.requirement.title,runId:w.run?.id??null,
        requirementId:w.requirement.id,requirementDigest:w.requirement.digest,state:w.state,runState:w.run?.state??null,message,text};
    };
    const scenario={W1:rec(f.works.getWork({projectId:one.w.projectId,teamId:one.w.teamId,workId:one.w.id,origin:one.w.origin}),one.note),
      W2:rec(f.works.getWork({projectId:two.w.projectId,teamId:two.w.teamId,workId:two.w.id,origin:two.w.origin}),two.note),W3:rec(draft,f.note(draft,'W3')),WB:rec(side,f.note(side,'WB'))};
    expect(new Set(Object.values(scenario).map(w=>w.message.id)).size).toBe(4);
    expect(readdirSync(userData)).toEqual([]);
    // Close this controlled fixture's bookkeeping-only lead turns before exposing
    // the already completed worker observations to an actual App. These rows do
    // not certify native operation, provider execution or real result delivery.
    const leadSources=[one.lead,two.lead,three.lead];
    for(const lead of leadSources){f.store.endTurn(lead.turnId,'completed');f.store.finishRun(lead.runId,lead.taskId,'stopped',null);}
    const closedDelegations=f.db.prepare(`UPDATE agent_delegations SET delivery_state='delivered'
      WHERE parent_task_id IN (?,?,?) AND delivery_state IN ('queued','running','queued_for_parent')
      AND delegation_id IN (SELECT delegation_id FROM bot_execution_attempts WHERE work_run_id IN (?,?,?)
      GROUP BY delegation_id HAVING count(*)=sum(state='completed'))`).run(...leadSources.map(x=>x.taskId),one.runId,two.runId,three.runId);
    expect(closedDelegations.changes).toBe(4);
    expect(f.db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()).toBe(0);
    expect(f.db.prepare("SELECT count(*) FROM capability_runs WHERE ended_at IS NULL").pluck().get()).toBe(0);
    expect(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get()).toBe(0);
    expect(f.db.prepare("SELECT count(*) FROM ai_providers").pluck().get()).toBe(0);
    expect(f.db.prepare("SELECT count(*) FROM app_secrets").pluck().get()).toBe(0);
    cpSync(join(f.root,'work-content'),join(userData,'bot-work-content'),{recursive:true,errorOnExist:true,force:false});
    cpSync(join(f.root,'config-content'),join(userData,'bot-content'),{recursive:true,errorOnExist:true,force:false});
    await f.db.backup(fixtureDb);
    const backup=new Database(fixtureDb,{readonly:true,fileMustExist:true});
    try{
      expect(backup.pragma('integrity_check',{simple:true})).toBe('ok');
      expect(backup.pragma('foreign_key_check')).toEqual([]);
      expect(backup.prepare('SELECT count(*) FROM bot_execution_attempts').pluck().get()).toBe(5);
    }finally{backup.close();}
    const names=['original-author','sibling-two-author','independent-reviewer','sibling-three-author','rework-author'];
    const attempts=Object.fromEntries(all.map((x,i)=>{
      const row=f.attempts.row(x.attemptId);
      return [names[i],{workId:x.workId,workRunId:x.workRunId,nodeKey:row.node_key,memberId:x.memberId,label:x.ordinal,
        attemptId:x.attemptId,requestKey:row.request_key,taskId:x.taskId,runId:x.runId,turnId:x.turnId,bindingId:x.bindingId,
        delegationId:x.delegationId,agentAttemptId:x.agentAttemptId,admissionId:x.admissionId,queueId:x.queueId}];
    }));
    const sum=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex');
    writeFileSync(join(evidenceDir,'seed.json'),JSON.stringify({caseId:'M17-A010',scenario,groupSide:f.other,projectSideRoot:sideProject,db:fixtureDb,dbSha256:sum(fixtureDb),
      projectId:f.work.projectId,projectRoot:f.dir,teamId:f.team.id,teamName:f.team.name,authorId:f.author.id,
      works:[one,two,three].map(x=>({id:x.w.id,title:x.w.requirement.title,runId:x.runId})),attempts,priorVersion:aV1.ref,currentVersion:aV2.ref,
      originalSequence,review:{receiptId:decision.id,reviewerId:f.reviewer.id},fixtureOnlyClosure:{leadTurns:3,delegations:closedDelegations.changes},
      allPhysicalCarriersClosed:carriers.every(x=>x.close!==null&&x.close.code===0&&x.close.signal===null)
    },null,2)+'\n',{mode:0o600});
    writeFileSync(join(evidenceDir,'result.json'),JSON.stringify({
      case:'M17-A054',layer:'partial I',sameProjectTeamStableMember:true,processBoundary:'direct owned inert /bin/cat with actual echo and close; no model, native driver or OS descendant scan',
      appSecurityBoundary:'controlled M14 carrier identities and private role/resource authority; no production qualification, GUI or OS S claimed',
      originalSequence,original:{workId:one.w.id,author:f.author.id,v1:aV1.ref,authorOwnEvidence:authorCheck.id,terminal:{id:terminal.receiptId,digest:terminal.digest},originalQueueId:a1.queueId},
      siblingTerminal:{workId:two.w.id,id:siblingTerminal.receiptId},thirdTerminal:{workId:three.w.id,id:thirdTerminal.receiptId},
      independentB:{memberId:f.reviewer.id,decision:decision.id,verdict:decision.verdict,evidence:reviewEvidence.id},
      rework:{attemptId:redo.attemptId,previousAttemptId:a1.attemptId,newTurnId:aRework.turnId,sameTask:aRework.taskId,sameBinding:aRework.bindingId,originalQueueWonBeforeRework:true,
        refusedLateTake:attemptedCut.admission?.reason,v2:aV2.ref,oldGitlessArtifactUnchanged:true,terminal:redoTerminal.receiptId,authorNeedsNewReview:true},
      processAndReceiptTimeline:watched,actualDirectoryQueue:cleanQueue,releaseEvents:projectRelease,releases,deliveryReady:false,
    },null,2)+String.fromCharCode(10),{mode:0o600});
  }finally{
    for(const c of carriers){if(!c.process.stdin.destroyed)c.process.stdin.end();}
    await Promise.all(carriers.map(c=>bounded(c.closed,c.label)));
  }
},35000);
