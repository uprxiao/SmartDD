import { randomUUID,createHash } from 'node:crypto';
import { cpSync,chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,renameSync,readdirSync } from 'node:fs';
import {execFileSync} from 'node:child_process';
import { dirname,join,relative } from 'node:path';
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
  const root=realpathSync(process.env.WILLYOU_A040_FIXTURE!); expect(root).toBe('/private/tmp/willyou-a040-stale-app.MQWK8iH0/fixture-data');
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
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,gitPaths=['local.txt'],gitAfterPath,gitMiddlePath,deferredFlow=false,documentFlow=false,textCandidateFlow=false,approveTextCandidate=true,independentDocumentFlow=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document',templateMatrix=false,upstreamAfterPass=false}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;gitPaths?:string[];gitAfterPath?:string;gitMiddlePath?:string;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;approveTextCandidate?:boolean;independentDocumentFlow?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string;templateMatrix?:boolean;upstreamAfterPass?:boolean}={}){
  const f=fixture({officialMethod,singleLead,singleLeadPolicy,singleLeadArtifactType,privateLead:textCandidateFlow});
  if(withReview)f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,
    config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const documentValidation=(criteria:string[],outputKey='out',section='result')=>[{key:'check',criterionIds:criteria,expected:'精确段落核对',documentCheck:{kind:'section-text' as const,outputKey,section,match:'equals' as const,text:'Actual fixture text for '+section}}];
  const methodId=f.methodStore?.officialId('grilling'),method=methodId&&f.methodStore?.status(methodId);
  const gitAccess={mode:'write' as const,policyRef:textCandidateFlow?projectTextWorktreePolicyId:'fixture-git-scope',workspace:'isolated-worktree' as const,paths:gitPaths.map(path=>({path,operation:'write' as const}))};
  const author=f.task('one',f.author,{...(templateMatrix?{access:{mode:'write',policyRef:'controlled-a085-software-scope',workspace:'isolated-worktree',paths:[{path:'local.txt',operation:'write'}]},outputs:botMarkdownTemplateKindSchema.options.map(kind=>output(kind==='generic'?'out':kind,'fixture-'+kind,{kind,version:1}))}:{}),...(documentFlow?{validation:documentValidation(['AC1','AC2'],'out',independentDocumentFlow?'goal':'result')}:{}),...(methodId&&method?{methods:[{capabilityId:methodId,packageDigest:method.packageDigest,reason:'Exact selected method'}]}:{}),...(gitFlow?{access:gitAccess,outputs:[output('out','document',{kind:'implementation',version:1})]}:{})}),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
    inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
    outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:documentFlow?documentValidation([],'report','verdict'):[{key:'check',criterionIds:[],expected:'actual review report evidence'}]});
  const after=f.task('after',f.tester,{...(documentFlow?{validation:documentValidation(['AC1','AC2'])}:{}),dependsOn:gitFlow?[{itemId:'one'},{itemId:'review'}]:[{itemId:'one'}],inputs:gitFlow?[{kind:'output',source:{node:{itemId:'review'},outputKey:'report'},artifactType:'review-report',versionPolicy:'current'}]:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],...(gitFlow?{access:gitAccess}: {}),...(gitFlow&&gitAfterPath?{access:{...gitAccess,paths:[{path:gitAfterPath,operation:'write' as const}]},outputs:[output('out','document',{kind:'implementation',version:1})]}:{})});
  const middle=gitFlow&&gitMiddlePath?f.task('middle',f.reviewer,{dependsOn:[{itemId:'one'},{itemId:'review'}],inputs:[{kind:'output',source:{node:{itemId:'review'},outputKey:'report'},artifactType:'review-report',versionPolicy:'current'}],
    access:{...gitAccess,paths:[{path:gitMiddlePath,operation:'write'}]},outputs:[output('out','document',{kind:'implementation',version:1})]}):null;
  if(middle){after.dependsOn=[{itemId:'middle'}];after.inputs=[{kind:'output',source:{node:{itemId:'middle'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}];}
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id},target={node:{itemId:'one'},outputKey:'out'};
  const check={binding,target,reviewer:{itemId:'review'},dimensions:independentDocumentFlow?['准确事实']:documentFlow?['check']:['技术','业务'],
    ...(independentDocumentFlow?{documentChecks:[{dimension:'准确事实',check:{kind:'section-text' as const,outputKey:'out',section:'result',match:'equals' as const,text:'Actual fixture text for result'}}]}:{})};
  const audit=f.task('audit',f.tester,{dependsOn:[{itemId:'after'}],inputs:[{kind:'output',source:{node:{itemId:'after'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
    validation:documentValidation(['AC1','AC2'])});
  const currentAudit={...audit,id:'current-audit',goal:'Current independent downstream check after the historical control'};
  const late={...audit,id:'late',goal:'An already active source-bound dependent with old handoff'};
  const independent=f.task('independent',f.tester,{validation:documentValidation(['AC1','AC2'])});
  const upstreamGraph=f.doc([author,review,after,audit,currentAudit,late,independent],{delivery:['audit','current-audit','late','independent'].map(itemId=>({node:{itemId},outputKey:'out'})),checks:[check]});
  const candidate=upstreamAfterPass?upstreamGraph:deferredFlow?deferredPlan(f).document:f.doc(withReview?[author,review,...(middle?[middle]:[]),after]:[author],{delivery:[{node:{itemId:withReview?'after':'one'},outputKey:'out'}],checks:withReview?[check]:[]});
  const rejectedPlans:ReturnType<typeof f.submit>[]=[];
  if(templateMatrix){
    for(const template of [{kind:'requirements',version:2},{kind:'different-unregistered-markdown-type',version:1}]){
      const d=structuredClone(candidate);
      const task=d.entries[0] as unknown as {outputs:{key:string;template:unknown}[]};
      task.outputs.find(o=>o.key==='requirements')!.template=template;
      const ret=f.submit(d);
      expect(ret.state).toBe('rejected');
      expect(ret.diagnostics.some(x=>x.code==='schema-invalid'&&x.path.includes('outputs'))).toBe(true);
      rejectedPlans.push(ret);
      expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_plan_nodes')).toBe(0);
    }
  }
  const repaired=templateMatrix?{...candidate,baseRevisionId:rejectedPlans.at(-1)!.id,revisionReason:'Correct template metadata after preserved invalid submissions'}:candidate;
  const checked=f.submit(repaired);
  if(templateMatrix&&checked.state!=='validated')save('fixture-plan-diagnostics.json',checked.diagnostics);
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
  // The fixture supplies native qualification below. The lifecycle and graph itself are advanced through production APIs.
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
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,documentEvidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome,textCandidate,rejectedPlans,rawM14,control,start};
}

const box=process.env.WILLYOU_A040_CONTRACT_I_EVIDENCE;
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

it('A040/A085 actual V2 publication invalidates the original settled and running dependents selected before current review, then exported for read-only App observations',async()=>{
  const f=executionFixture({documentFlow:true,independentDocumentFlow:true,upstreamAfterPass:true});
  const {quality,repo,attempts}=f;
  const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
  const ref=(nodeKey:string)=>({node:{itemId:nodeKey},outputKey:'out'});
  type Child=ReturnType<typeof f.childFor>;
  type UpstreamEvidence={downstreamAttemptId:string;evidenceId:string};
  // The runner transpiles this new contract against the pre-fix tree. The old
  // production method receives a fifth argument at runtime and rejects it naturally.
  const prepare=(key:string,previous:string,evidence?:UpstreamEvidence)=>attempts.reserveReattempt(lead,f.input(key,'Correct only the original upstream author output bounded by the real current downstream finding'),previous,'business-rework',evidence);
  const validate=(attemptId:string,child:Child,expected:'pass'|'fail')=>{
    const original=f.documentEvidence.verify(f.source(child),{attemptId,clientRequestId:'observe-retained-actual-literal',kind:'validation',validationKey:'check'});
    expect(original.proof.observations[0].status).toBe(expected);
    return f.evidence.register(f.source(child),{attemptId,operationRef:original.operationRef});
  };
  const publishComplete=(key:string,member:Member)=>{
    const attempt=f.reserve(key),child=f.childFor(attempt.id,member),artifact=f.publish(attempt.id,child);
    const evidence=validate(attempt.id,child,'pass'),gate=f.finish(attempt.id,child);
    return {attempt,artifact,evidence,gate,child};
  };
  function review(attempt:ReturnType<typeof f.reserve>,child:Child,target:BotArtifactRef){
    const report=f.publish(attempt.id,child,'report','review');
    validate(attempt.id,child,'pass');
    const observed=f.documentEvidence.verify(f.source(child),{attemptId:attempt.id,clientRequestId:'actual-original-independent-review',kind:'review',
      target,binding:f.binding,dimension:'准确事实'});
    expect(observed.proof.observations).toMatchObject([{status:'pass',target}]);
    const evidence=f.evidence.register(f.source(child),{attemptId:attempt.id,operationRef:observed.operationRef});
    const receipt=quality.submitReview(f.source(child),{attemptId:attempt.id,clientRequestId:'exact-independent-pass',target,binding:f.binding,
      report:report.ref,dimensions:[{name:'准确事实',verdict:'PASS',evidenceIds:[evidence.id],findings:[]}]});
    f.finish(attempt.id,child);
    expect(quality.refreshNode(f.runId,'one')).toMatchObject({status:'PASS',gates:[{status:'PASS',receiptId:receipt.id}]});
    return receipt;
  }
  const owner=repo.owner(f.work.id);
  const bytes=(artifact:ReturnType<typeof f.publish>)=>{
    const location=repo.content.artifactLocation(owner,artifact.content);
    return readFileSync(join(location.root,location.relativePath));
  };
  const x=publishComplete('one',f.author);
  expect(x.gate.status).toBe('WAITING');
  const reviewV1=f.reserve('review'),reviewer=f.childFor(reviewV1.id,f.reviewer),confirmedX=review(reviewV1,reviewer,x.artifact.ref);
  const y=publishComplete('after',f.tester),z=publishComplete('independent',f.tester);
  expect(y.gate.status).toBe('PASS');expect(z.gate.status).toBe('PASS');
  expect(y.attempt.inputs).toMatchObject([{kind:'artifact',source:ref('one'),artifact:x.artifact.ref}]);
  expect(z.attempt.inputs.every(input=>input.kind==='requirement')).toBe(true);
  const originalZ=attempts.row(z.attempt.id),originalX=bytes(x.artifact),originalY=bytes(y.artifact),originalZBytes=bytes(z.artifact);
  const errors:Record<string,string>={};
  const denied=(name:string,fn:()=>unknown)=>{
    const before=attemptProjection(f);
    expectReject(fn,/续接|返工|失败|输入|证据|另一个|当前|下游|上游|佐证/,errors,name);
    expect(attemptProjection(f)).toEqual(before);
  };
  denied('no-actual-failure',()=>prepare('one',x.attempt.id));
  denied('checked-PASS-evidence-is-not-FAIL',()=>prepare('one',x.attempt.id,{downstreamAttemptId:y.attempt.id,evidenceId:y.evidence.id}));
  const failAudit=(key:'audit'|'current-audit')=>{
    const attempt=f.reserve(key),child=f.childFor(attempt.id,f.tester);
    expect(attempt.inputs).toMatchObject([{kind:'artifact',source:ref('after'),artifact:y.artifact.ref}]);
    const report=f.artifacts.submit(f.source(child),{attemptId:attempt.id,clientRequestId:'actual-audit-bytes',outputKey:'out',gitCandidate:null,
      sections:{...f.sections('generic'),result:'The current exact input chain does not satisfy the frozen diagnostic criterion.',
        evidence:'Examined exact downstream Y '+y.artifact.ref.digest+' derived from X '+x.artifact.ref.digest+'.'}});
    const evidence=validate(attempt.id,child,'fail'),gate=f.finish(attempt.id,child);
    expect(gate).toMatchObject({status:'FAIL',validation:[{key:'check',status:'FAIL',evidenceIds:[evidence.id]}]});
    return {attempt,child,report,evidence,selector:{downstreamAttemptId:attempt.id,evidenceId:evidence.id}};
  };
  const historical=failAudit('audit');
  const renewedAudit=attempts.reserveReattempt(lead,f.input('audit','Correct the output of the real diagnostic'),historical.attempt.id,'business-rework');
  const renewedWorker=f.childFor(renewedAudit.id,f.tester,historical.child);
  f.publish(renewedAudit.id,renewedWorker);validate(renewedAudit.id,renewedWorker,'pass');expect(f.finish(renewedAudit.id,renewedWorker).status).toBe('PASS');
  denied('superseded-known-FAIL',()=>prepare('one',x.attempt.id,historical.selector));
  const current=failAudit('current-audit');
  denied('current-FAIL-does-not-reach-unrelated-Z',()=>prepare('independent',z.attempt.id,current.selector));
  denied('fabricated-evidence-id-does-not-inherit-FAIL',()=>prepare('one',x.attempt.id,{...current.selector,evidenceId:randomUUID()}));
  denied('receipt-from-different-attempt-does-not-inherit-FAIL',()=>prepare('one',x.attempt.id,{...current.selector,evidenceId:historical.evidence.id}));
  denied('no-selector-even-with-real-current-FAIL',()=>prepare('one',x.attempt.id));
  expect(quality.nodeGate(f.runId,'one').status).toBe('PASS');
  expect(quality.nodeGate(f.runId,'after').status).toBe('PASS');
  expect(quality.nodeGate(f.runId,'independent').status).toBe('PASS');
  expect(()=>f.control.finalizeDelivery(f.runId)).toThrow('当前实际成果/必要质量门/资源未全部安全完成');
  const late=f.reserve('late'),lateWorker=f.childFor(late.id,f.tester);
  const originalLateInput=attempts.readHandoff(f.source(lateWorker),late.id);
  expect(originalLateInput.markdown).toContain(y.artifact.ref.digest);
  expect(attempts.row(late.id).state).toBe('active');
  expect(late.inputs).toMatchObject([{kind:'artifact',source:ref('after'),artifact:y.artifact.ref}]);
  const before=f.plans.hostRun(f.runId),beforeGrant=attemptProjection(f);
  let allowed:ReturnType<typeof f.reserve>|null=null,error:string|null=null;
  try{allowed=prepare('one',x.attempt.id,current.selector);}catch(reason){error=(reason as Error).message;}
  if(!allowed)expect(attemptProjection(f)).toEqual(beforeGrant);
  save('contract-grant-probe.json',{caseIds:['M17-A040','M17-A085'],source:lead,scope:f.scope,workRunId:f.runId,requirementId:before.work.requirement.id,planId:before.plan.id,
    currentlyPassedX:{attempt:x.attempt.id,ref:x.artifact.ref,reviewId:confirmedX.id},dependentY:{attempt:y.attempt.id,ref:y.artifact.ref,inputs:y.attempt.inputs},
    independentZ:{attempt:z.attempt.id,ref:z.artifact.ref,inputs:z.attempt.inputs},currentSelector:current.selector,historicalSelector:historical.selector,
    historicalSuccessorAttempt:renewedAudit.id,deniedWithoutDurableSideEffects:errors,granted:allowed?.id??null,error});
  expect(allowed,`Valid same-Work current structured downstream FAIL must authorize its exact X ancestor: ${error}`).toMatchObject({state:'prepared',previousAttemptId:x.attempt.id,memberId:x.attempt.memberId});
  expect(f.plans.hostRun(f.runId).plan.id).toBe(before.plan.id);
  expect(f.plans.hostRun(f.runId).work.requirement.id).toBe(before.work.requirement.id);
  const duplicateSnapshot=attemptProjection(f);
  try{expect(prepare('one',x.attempt.id,current.selector).id).toBe(allowed!.id);}
  catch(reason){if(!(reason instanceof Error)||!/续接|一次|已使用|最新|返工/.test(reason.message))throw reason;}
  expect(attemptProjection(f)).toEqual(duplicateSnapshot);
  const repeatAttemptCount=attempts.listInternal(f.runId).filter(a=>a.nodeKey==='one'&&a.reason==='business-rework').length;
  expect(repeatAttemptCount).toBe(1);
  expect(attempts.row(z.attempt.id)).toEqual(originalZ);
  expect(bytes(x.artifact)).toEqual(originalX);expect(bytes(y.artifact)).toEqual(originalY);expect(bytes(z.artifact)).toEqual(originalZBytes);
  expect(repo.exact(f.runId,z.artifact.ref,true)).toEqual(z.artifact);

  const beforeStale={gates:quality.deliveryReadiness(f.runId),nodes:f.plans.hostRun(f.runId).nodes.map(({row})=>({key:row.node_key,state:row.state})),reviews:quality.recordedReviewsForArtifact(f.runId,x.artifact.ref)};
  const writer=f.childFor(allowed!.id,f.author,x.child);
  expect(writer.taskId).toBe(x.child.taskId);
  expect(writer.bindingId).toBe(x.child.bindingId);
  expect(writer.turnId).not.toBe(x.child.turnId);
  const x2=f.artifacts.submit(f.source(writer),{attemptId:allowed!.id,clientRequestId:'actual-X-version-2',outputKey:'out',gitCandidate:null,
    sections:{...f.sections('generic'),limits:'Revised scope-conforming X content for the retained downstream finding.'}});
  expect(x2.ref).toMatchObject({artifactId:x.artifact.ref.artifactId,ordinal:2});
  expect(x2.ref.digest).not.toBe(x.artifact.ref.digest);
  validate(allowed!.id,writer,'pass');f.finish(allowed!.id,writer);
  expect(quality.nodeGate(f.runId,'one').status).not.toBe('PASS');
  expect(f.plans.hostNode(f.runId,'after').node.row.state).toBe('blocked');
  const staleEvents=f.db.prepare("SELECT causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='artifact-input-stale' ORDER BY seq").all(f.runId) as {causation_id:string;payload_json:string}[];
  expect(staleEvents.map(row=>({cause:row.causation_id,...JSON.parse(row.payload_json)}))).toEqual(expect.arrayContaining([
    expect.objectContaining({cause:x2.ref.versionId,affectedAttemptId:y.attempt.id,blockedSettled:true,oldVersionId:x.artifact.ref.versionId,newVersionId:x2.ref.versionId}),
    expect.objectContaining({cause:x2.ref.versionId,affectedAttemptId:late.id,blockedSettled:false,oldVersionId:x.artifact.ref.versionId,newVersionId:x2.ref.versionId}),
  ]));
  expect(quality.recordedReviewsForArtifact(f.runId,x.artifact.ref)).toEqual([confirmedX]);
  expect(quality.recordedReviewsForArtifact(f.runId,x2.ref)).toEqual([]);
  expect(repo.exact(f.runId,y.artifact.ref).markdown).toBe(y.artifact.markdown);
  expect(()=>repo.assertInputsCurrent(f.runId,y.artifact.inputs)).toThrow('上游产物版本已过期');
  const oldResultProbe=attemptProjection(f);
  expect(()=>f.publish(late.id,lateWorker)).toThrow('上游产物版本已过期');
  expect(attemptProjection(f)).toEqual(oldResultProbe);
  expect(attempts.row(late.id).state).toBe('active');
  expect(attempts.handoffForUser(f.runId,late.id)).toEqual(originalLateInput);
  expect(quality.nodeGate(f.runId,'independent').status).toBe('PASS');
  expect(repo.exact(f.runId,z.artifact.ref,true)).toEqual(z.artifact);
  expect(attempts.row(z.attempt.id)).toEqual(originalZ);
  const waitingProbe=attemptProjection(f);
  let beforeReviewError='';
  try{attempts.reserveReattempt(lead,f.input('after'),y.attempt.id,'business-rework');}
  catch(reason){beforeReviewError=(reason as Error).message;}
  expect(beforeReviewError).toMatch(/续接|前置|质量门|当前版本/);
  expect(attemptProjection(f)).toEqual(waitingProbe);

  const db=f.db;
  const checkpoint=quality.deliveryReadiness(f.runId);
  expect(checkpoint.ready).toBe(false);
  // Finish the two intentionally outstanding synthetic fixture turns before
  // exporting read-only history. This is not a system process or a model run.
  f.finish(late.id,lateWorker);
  f.store.endTurn(f.actor.turnId,'completed');
  const unclosed=db.prepare('SELECT run_id,task_id FROM capability_runs WHERE ended_at IS NULL').all() as {run_id:string;task_id:string}[];
  expect(unclosed.length).toBeGreaterThan(0);
  for(const row of unclosed)f.store.finishRun(row.run_id,row.task_id,'stopped',null);
  expect(db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()).toBe(0);
  expect(db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get()).toBe(0);
  // Closed synthetic M14 delegation carriers use the terminal archival state
  // used by the prior A085 App fixture. Preserve every Work attempt, stale
  // event and code/document review receipt. This is not real native delivery.
  const normalized=db.prepare(`UPDATE agent_delegations SET delivery_state='delivered' WHERE parent_task_id=?
    AND delivery_state='running' AND delegation_id IN (SELECT delegation_id FROM bot_execution_attempts
      WHERE work_run_id=? GROUP BY delegation_id HAVING count(*)=sum(state='completed'))`).run(f.actor.taskId,f.runId);
  expect(db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()).toBe(0);
  for(const t of ['ai_providers','app_secrets'])expect(db.prepare('SELECT count(*) FROM '+t).pluck().get()).toBe(0);
  const userData=realpathSync(join(dirname(f.root),'userData'));
  expect(readdirSync(userData)).toEqual([]);
  const exported=join(userData,'smartdd.db');
  cpSync(join(f.root,'work-content'),join(userData,'bot-work-content'),{recursive:true,errorOnExist:true,force:false});
  cpSync(join(f.root,'config-content'),join(userData,'bot-content'),{recursive:true,errorOnExist:true,force:false});
  const versions=[x.artifact,x2,y.artifact,z.artifact].map(a=>{
    const actual=repo.content.artifactLocation(owner,a.content);
    const sourceContent=realpathSync(join(f.root,'work-content'));
    const sourceFile=realpathSync(join(actual.root,actual.relativePath));
    expect(sourceFile.startsWith(sourceContent+'/')).toBe(true);
    const rel=relative(sourceContent,sourceFile);
    const file=realpathSync(join(userData,'bot-work-content',rel));
    expect(file.startsWith(join(userData,'bot-work-content')+'/')).toBe(true);
    expect(hash(readFileSync(file))).toBe(a.ref.digest);
    return {ref:a.ref,attemptId:a.attemptId,digest:a.ref.digest,outputKey:a.outputKey,artifactType:a.artifactType,path:file,
      authorTaskId:a.source.taskId,relativePath:rel};
  });
  await db.backup(exported);
  const backup=new Database(exported,{readonly:true,fileMustExist:true});
  try{
    expect(backup.pragma('quick_check',{simple:true})).toBe('ok');
    expect(backup.pragma('foreign_key_check')).toEqual([]);
    expect(currentProjection(backup,f.runId)).toEqual(currentProjection(db,f.runId));
  }finally{backup.close();}
  save('app-seed-before.json',{kind:'closed controlled M14 fixture; real app observes original SQLite/version/quality semantics only',scope:f.scope,workRunId:f.runId,
    workTitle:f.work.requirement.title,teamName:f.team.name,groupId:f.team.groupId,projectRoot:f.dir,userData,dbSHA256:hash(readFileSync(exported)),
    versions,originalReview:{id:confirmedX.id,reviewerId:confirmedX.reviewerId,verdict:confirmedX.verdict,exactTargetVersionId:x.artifact.ref.versionId},
    sourceAttempts:{one:allowed!.id,after:y.attempt.id,late:late.id,independent:z.attempt.id,review:reviewV1.id},beforeStale,checkpoint,
    afterStaleNodes:f.plans.hostRun(f.runId).nodes.map(({row})=>({key:row.node_key,state:row.state})),staleEvents,
    archivedSyntheticRuns:unclosed.length,archivedSyntheticDelegations:normalized.changes,nativeDeliveryObserved:false});
});
