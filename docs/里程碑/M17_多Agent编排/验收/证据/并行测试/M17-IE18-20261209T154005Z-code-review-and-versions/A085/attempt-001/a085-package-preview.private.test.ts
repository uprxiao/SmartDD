import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,renameSync,readdirSync,cpSync,lstatSync } from 'node:fs';
import {execFileSync} from 'node:child_process';
import { dirname,join,relative as relativePathFrom } from 'node:path';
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
  const isolated=process.env.WILLYOU_A085_E_ROOT;
  if(isolated)expect(realpathSync(isolated)).toBe('/private/tmp/willyou-a085-package-preview.w6X9bfQs');
  const root=isolated?join(isolated,'fixture-data'):mkdtempSync(join(tmpdir(),'wy-plan-'));
  if(isolated){expect(existsSync(root)).toBe(false);mkdirSync(root,{mode:0o700});}else roots.push(root);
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
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,gitPaths=['local.txt'],gitAfterPath,gitMiddlePath,deferredFlow=false,documentFlow=false,textCandidateFlow=false,approveTextCandidate=true,independentDocumentFlow=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document',templateMatrix=false,unaffectedOutput=false}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;gitPaths?:string[];gitAfterPath?:string;gitMiddlePath?:string;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;approveTextCandidate?:boolean;independentDocumentFlow?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string;templateMatrix?:boolean;unaffectedOutput?:boolean}={}){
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
  const side=unaffectedOutput ? f.task('side',f.tester,{outputs:[output('side')],validation:documentValidation(['AC1','AC2'],'side','goal')}) : null;
  const candidate=deferredFlow?deferredPlan(f).document:f.doc(withReview?[author,review,...(middle?[middle]:[]),after,...(side?[side]:[])]:[author],{delivery:[{node:{itemId:withReview?'after':'one'},outputKey:'out'},...(side?[{node:{itemId:'side'},outputKey:'side'}]:[])],checks:withReview?[check]:[]});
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
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,documentEvidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome,textCandidate,rejectedPlans,rawM14};
}

const box=process.env.WILLYOU_A085_I_EVIDENCE;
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

it('A085 all approved v1 template kinds persist with host-owned metadata; wrong template, required sections and actual author fail atomically',async()=>{
  const f=executionFixture({withReview:false,templateMatrix:true});
  const {attempts,repo,store,db}=f;
  expect(f.rejectedPlans).toHaveLength(2);
  expect(f.checked.document?.entries[0]).toMatchObject({outputs:expect.any(Array)});
  const planNode=f.plans.hostNode(f.runId,'one').node;
  expect(planNode.contract.task.outputs.map(o=>o.template.kind)).toEqual(botMarkdownTemplateKindSchema.options);
  expect(planNode.contract.task.outputs).toHaveLength(16);
  const a=f.reserve('one'),child=f.childFor(a.id,f.author),source=f.source(child);
  const project=realpathSync(f.dir),git=(cwd:string,...args:string[])=>jobGit(f.root,cwd,...args);
  git(project,'init','--initial-branch=main');git(project,'config','user.name','A085 synthetic');git(project,'config','user.email','fixture@example.invalid');
  writeFileSync(join(project,'local.txt'),'original fixture');git(project,'add','--','local.txt');git(project,'commit','-m','actual isolated source base');
  const base=git(project,'rev-parse','HEAD');
  const workspaceService=new GitWorkspaces({store,home:f.root,command:async(cwd,command,args,timeout,options)=>{
    if(command!=='git')throw Error('Only bounded local git commands are authorized');
    return runWorkspaceCommand(cwd,'/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','protocol.allow=never',...args],timeout,{...options,strictLocalGit:true});
  }});
  const tree=await workspaceService.create({parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:'project',projectName:'A085 fixture',
    title:'original matrix implementation',cwd:project,expectedBranch:'main',expectedRoot:project,baseCommit:base});
  if(!tree)throw Error('Implementation matrix no real git checkout');
  db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree.cwd,child.taskId);
  writeFileSync(join(tree.cwd,'local.txt'),'actual fixture authorized path');
  git(tree.cwd,'add','--','local.txt');git(tree.cwd,'commit','-m','actual current candidate only');
  const sha=git(tree.cwd,'rev-parse','HEAD');
  const service=new BotArtifactService(attempts,repo,new M14GitArtifactAuthority(store,'/usr/bin/git'));
  const guard=new M14GitInputAuthority({store,attempts,artifacts:repo,plans:f.plans});
  service.attachGitInputs((row,proof)=>guard.verifyCandidate(row,proof));
  const owner=repo.owner(f.work.id),baseline=currentProjection(db,f.runId),errors:Record<string,string>={};
  const intended=(outputKey:string,sections:Record<string,string>,clientRequestId:string)=>({attemptId:a.id,clientRequestId,outputKey,sections,gitCandidate:null});
  const reject=(label:string,re:RegExp,fn:()=>unknown)=>{
    expectReject(fn,re,errors,label);
    expect(currentProjection(db,f.runId)).toEqual(baseline);
  };
  const requirements=f.sections('requirements'),design=f.sections('design'),noAcceptance={...requirements};
  delete noAcceptance.acceptance;
  reject('requirements missing mandatory acceptance',/缺少冻结模板的必要段落/,()=>service.submit(source,intended('requirements',noAcceptance,'omit-required-acceptance')));
  reject('design wrong body for an otherwise legitimate requirements contract',/缺少冻结模板的必要段落/,()=>service.submit(source,intended('requirements',design,'wrong-v1-template-body')));
  reject('known keys but empty acceptance facts',/MD 正文编码或内容无效/,()=>service.submit(source,intended('requirements',{...requirements,acceptance:'   '},'empty-acceptance')));
  reject('request attempts to override template v2',/unrecognized_keys/,()=>service.submit(source,{...intended('requirements',requirements,'override-template-version'),template:{kind:'requirements',version:2}}));
  reject('request attempts to override specific template type',/unrecognized_keys/,()=>service.submit(source,{...intended('requirements',requirements,'override-template-type'),template:{kind:'design',version:1}}));
  reject('request attempts to override author and exact inputs',/unrecognized_keys/,()=>service.submit(source,{...intended('requirements',requirements,'override-metadata'),authorInstanceId:f.reviewer.id,inputs:[],artifactType:'pretend-other-type'}));
  const leadSource={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
  reject('real other accepted lead identities do not authorize original writer action',/不是该尝试获准的实际执行者/,()=>service.submit(leadSource,intended('requirements',requirements,'wrong-actual-source')));
  reject('real author task carrying another run and turn',/原生 Task\/Run\/turn 当前身份不可核/,()=>service.submit({...leadSource,taskId:source.taskId},intended('requirements',requirements,'mismatched-task-run-turn')));
  reject('implementation with no structured Git receipt',/缺实现产物真实 Git 候选/,()=>service.submit(source,intended('implementation',f.sections('implementation'),'no-actual-implementation-proof')));
  const packed=[];
  const originalFiles=join(box!,'authored-artifacts');
  mkdirSync(originalFiles,{recursive:true,mode:0o700});
  for(const o of planNode.contract.task.outputs){
    const template=markdownTemplate(o.template.kind),out=service.submit(source,{
      ...intended(o.key,f.sections(template.kind),'legal-'+o.key),
      gitCandidate:template.kind==='implementation'?{workspaceId:tree.workspace.workspace_id,commitSha:sha}:null,
    });
    expect(out.template).toEqual({kind:template.kind,version:1,schemaDigest:template.schemaDigest});
    expect(out.artifactType).toBe(o.artifactType);
    const location=repo.content.artifactLocation(owner,out.content),path=join(location.root,location.relativePath),bytes=readFileSync(path);
    const markdown=bytes.toString('utf8');
    expect(hash(bytes)).toBe(out.ref.digest);
    expect(markdown).toBe(out.markdown);
    const headerEnd=markdown.indexOf(String.fromCharCode(10)+'---'+String.fromCharCode(10),4);
    expect(headerEnd).toBeGreaterThan(4);
    const metadata=JSON.parse(markdown.slice(4,headerEnd)).metadata;
    expect(metadata).toMatchObject({projectId:f.scope.projectId,teamId:f.scope.teamId,workId:f.work.id,workRunId:f.runId,
      planRevisionId:f.checked.id,attemptId:a.id,outputKey:o.key,artifactType:o.artifactType,actualTaskId:child.taskId,actualRunId:child.runId,actualTurnId:child.turnId,
      authorInstanceId:f.author.id,template:{kind:template.kind,version:1},contractDigest:a.contractDigest,inputDigest:a.inputDigest,versionId:out.ref.versionId});
    expect(metadata.inputs).toEqual(a.inputs);
    expect(template.sections.every(([,title])=>markdown.includes('## '+title))).toBe(true);
    expect(repo.exact(f.runId,out.ref,true)).toEqual(out);
    if(template.kind==='implementation')expect(out.gitProof).toMatchObject({workspaceId:tree.workspace.workspace_id,commitSha:sha,baseCommit:base});
    else expect(out.gitProof).toBeNull();
    const evidenceFile=join(originalFiles,template.kind+'.md');
    writeFileSync(evidenceFile,bytes,{mode:0o600});
    packed.push({kind:template.kind,version:out.template.version,schemaDigest:out.template.schemaDigest,storageSha256:hash(bytes),ref:out.ref,evidenceFile,
      ownerId:out.authorId,relativePath:out.relativePath,gitProof:out.gitProof,metadata,path});
  }
  expect(currentProjection(db,f.runId).versions).toHaveLength(16);
  expect(git(project,'rev-parse','HEAD')).toBe(base);
  // Fail closed if an independently isolated database row presents a template
  // identity not matching the original immutable markdown. Restore exact bytes.
  const req=packed.find(p=>p.kind==='requirements')!;
  const beforeRead=currentProjection(db,f.runId),rowRaw=db.prepare('SELECT template_json FROM bot_artifact_versions WHERE id=?').pluck().get(req.ref.versionId) as string;
  const expectedRow=JSON.parse(rowRaw);
  for(const [key,template,re] of [
    ['old-proof impossible version', {...expectedRow,version:2}, /invalid_value|expected 1/],
    ['wrong template v1 physically valid schema', {kind:'design',version:1,schemaDigest:markdownTemplate('design').schemaDigest}, /产物模板、归属或字节引用不一致/],
  ] as const){
    db.prepare('UPDATE bot_artifact_versions SET template_json=? WHERE id=?').run(JSON.stringify(template),req.ref.versionId);
    try{expectReject(()=>service.getExactForUser(f.runId,req.ref),re,errors,key);}
    finally{db.prepare('UPDATE bot_artifact_versions SET template_json=? WHERE id=?').run(rowRaw,req.ref.versionId);}
  }
  expect(currentProjection(db,f.runId)).toEqual(beforeRead);
  expect(hash(readFileSync(req.path))).toBe(req.ref.digest);
  expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
  save('template-matrix.json',{case:'M17-A085',scope:'all 16 production artifact template service kinds, controlled actor, real Git candidate for implementation',
    source:f.source(child),workId:f.work.id,workRunId:f.runId,wrongTemplatePlans:f.rejectedPlans.map(p=>({id:p.id,diagnostics:p.diagnostics})),errors,physicalArtifacts:packed,
    actualCandidate:{head:sha,base,workingPath:tree.cwd,mainHeadUnchanged:true,changedPaths:git(tree.cwd,'diff','--name-only',base,sha),candidateObject:git(tree.cwd,'cat-file','-p',sha)},negativeLedgerUnchanged:true,isolatedCorruptionRestored:true,deliveryReady:false});
},30000);

it('A085 PASS text or raw exits cannot replace original independent evidence, and a retained old input cannot authorize a current review',async()=>{
  const f=executionFixture({documentFlow:true,independentDocumentFlow:true,unaffectedOutput:true});
  const {db,repo,evidence,quality}=f;
  const source=(child:ReturnType<typeof f.childFor>)=>f.source(child);
  const validation=(attemptId:string,child:ReturnType<typeof f.childFor>,key:string)=>{
    const verified=f.documentEvidence.verify(source(child),{attemptId,clientRequestId:key,kind:'validation',validationKey:'check'});
    expect(verified.proof.observations[0].status).toBe('pass');
    return evidence.register(source(child),{attemptId,operationRef:verified.operationRef});
  };
  const scope={...f.scope,workRunId:f.runId},sideMarker='Independent retained artifact body; no dependency on the target under revision.';
  const sideAttempt=f.reserve('side'),sideChild=f.childFor(sideAttempt.id,f.tester);
  const side=f.artifacts.submit(source(sideChild),{attemptId:sideAttempt.id,clientRequestId:'unrelated-source',outputKey:'side',gitCandidate:null,
    sections:{...f.sections('generic'),result:sideMarker}});
  validation(sideAttempt.id,sideChild,'independent-retained-file');
  expect(f.finish(sideAttempt.id,sideChild).status).toBe('PASS');
  const sealedInfo=(ref:typeof side.ref)=>{
    const grant=repo.previewSource({scope,ref}),path=join(grant.root,grant.relativePath),s=lstatSync(path,{bigint:true});
    grant.authorize();
    const bytes=readFileSync(path);
    grant.authorize();
    expect(hash(bytes)).toBe(ref.digest);
    return {path,device:String(s.dev),inode:String(s.ino),sha256:hash(bytes),size:bytes.length};
  };
  const sideBefore=sealedInfo(side.ref);
  const a1=f.reserve('one'),author=f.childFor(a1.id,f.author);
  const v1=f.artifacts.submit(source(author),{attemptId:a1.id,clientRequestId:'v1-actual-content',outputKey:'out',gitCandidate:null,
    sections:{...f.sections('generic'),result:'Synthetic wrong result so only the separate independent check fails'}});
  const authorProof=validation(a1.id,author,'author-retained-self-check');
  const v1Before=sealedInfo(v1.ref);
  expect(f.finish(a1.id,author).status).toBe('WAITING');
  const r1=f.reserve('review'),reviewer=f.childFor(r1.id,f.reviewer),report=f.publish(r1.id,reviewer,'report','review');
  validation(r1.id,reviewer,'reviewer-report-structure');
  const targetInput=r1.inputs.find(i=>i.kind==='artifact');
  expect(targetInput).toMatchObject({artifact:v1.ref,content:v1.content});
  const rawKey='synthetic-exit-0-with-claimed-pass';
  const generation=f.store.sqlite.prepare('SELECT generation FROM capability_runs WHERE run_id=?').pluck().get(reviewer.runId);
  const rawId=f.store.upsertItem({taskId:reviewer.taskId,runId:reviewer.runId,turnId:reviewer.turnId,nativeKey:reviewer.bindingId+':'+generation+':'+rawKey,
    type:'command_execution',terminalState:'completed',payload:{command:'controlled test fixture process was not run',cwd:f.dir,exitCode:0,output:'PASS '+JSON.stringify({professionalProof:true,accepted:true}),
      nativeReceipt:{version:1,source:'codex-item',key:rawKey,status:'completed',complete:true}}});
  const raw=evidence.register(source(reviewer),{attemptId:r1.id,operationRef:'m14-item:'+rawId});
  expect(raw.proof.observations).toMatchObject([{kind:'other',status:'pass',target:null}]);
  const fakeId=f.store.upsertItem({taskId:reviewer.taskId,runId:reviewer.runId,turnId:reviewer.turnId,nativeKey:'actual-controlled-assistant-message-just-pass',
    type:'assistant_message',terminalState:'completed',payload:{text:'PASS '+JSON.stringify({target:v1.ref,kind:'review-observation',key:'准确事实',verdict:'PASS'})}});
  const errors1:Record<string,string>={},base=currentProjection(db,f.runId);
  const negative=(name:string,re:RegExp,fn:()=>unknown)=>{
    expectReject(fn,re,errors1,name);
    expect(currentProjection(db,f.runId)).toEqual(base);
  };
  const honestShape={attemptId:r1.id,clientRequestId:'original-review-receipt',target:v1.ref,binding:f.binding,report:report.ref};
  const positiveDimensions=(evidenceId:string)=>[{name:'准确事实',verdict:'PASS',evidenceIds:[evidenceId],findings:[]}];
  negative('PASS alone is not a structured report or actual receipt',/invalid_type/,()=>quality.submitReview(source(reviewer),{attemptId:r1.id,clientRequestId:'just-a-plain-pass',verdict:'PASS'}));
  negative('PASS-shaped natural language is not a retained native operation',/不是实际原生工具回执/,()=>evidence.register(source(reviewer),{attemptId:r1.id,operationRef:'m14-item:'+fakeId}));
  negative('real-looking opaque operation ID has no current actor receipt',/invalid_type|原操作|不可核/,()=>evidence.register(source(reviewer),{attemptId:r1.id,operationRef:'m14-item:'+randomUUID()}));
  negative('invented evidence cannot support positive review',/证据/,()=>quality.submitReview(source(reviewer),{...honestShape,dimensions:positiveDimensions(randomUUID())}));
  negative('actual author evidence is not evidence of the contemporaneous reviewer',/复核证据不属于实际独立尝试/,()=>quality.submitReview(source(reviewer),{...honestShape,dimensions:positiveDimensions(authorProof.id)}));
  negative('bare raw PASS/exit0 cannot sign the current typed dimension',/缺对应维度及当前目标的真实证据/,()=>quality.submitReview(source(reviewer),{...honestShape,dimensions:positiveDimensions(raw.id)}));
  negative('claimed alternative input digest cannot substitute an exact current reference',/产物引用不是指定准确当前版本/,()=>quality.submitReview(source(reviewer),{...honestShape,target:{...v1.ref,digest:'a'.repeat(64)},dimensions:positiveDimensions(raw.id)}));
  expect(base.scoped.bot_review_receipts).toHaveLength(0);
  expect(quality.deliveryReadiness(f.runId).ready).toBe(false);
  const literal={kind:'review',target:v1.ref,binding:f.binding,dimension:'准确事实'};
  const observed=f.documentEvidence.verify(source(reviewer),{attemptId:r1.id,clientRequestId:'actual-independent-v1-bytes',...literal});
  expect(observed.proof.observations).toMatchObject([{kind:'review-observation',target:v1.ref,status:'fail'}]);
  const originalEvidence=evidence.register(source(reviewer),{attemptId:r1.id,operationRef:observed.operationRef});
  const firstReceipt=quality.submitReview(source(reviewer),{...honestShape,dimensions:[{name:'准确事实',verdict:'FAIL',evidenceIds:[originalEvidence.id],
    findings:[{id:'FACT01',location:'result',description:'The actual immutable V1 section does not match the frozen assertion'}]}]});
  expect(firstReceipt.verdict).toBe('FAIL');
  f.finish(r1.id,reviewer);
  expect(quality.refreshNode(f.runId,'one').status).toBe('FAIL');

  const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
  const a2=f.attempts.reserveReattempt(lead,f.input('one','Safely correct the retained wrong text'),a1.id,'business-rework');
  const writer2=f.childFor(a2.id,f.author,author),v2=f.publish(a2.id,writer2);
  expect(writer2.taskId).toBe(author.taskId);
  expect(writer2.bindingId).toBe(author.bindingId);
  expect(writer2.turnId).not.toBe(author.turnId);
  expect(v2.ref.artifactId).toBe(v1.ref.artifactId);
  expect(sealedInfo(v1.ref)).toEqual(v1Before);
  expect(sealedInfo(side.ref)).toEqual(sideBefore);
  const v2Before=sealedInfo(v2.ref);
  expect(v2Before.inode).not.toBe(v1Before.inode);
  const rejectedPreviews:Record<string,string>={};
  expectReject(()=>repo.previewSource({scope:{...scope,projectId:'other'},ref:v1.ref}),/不属于此 Work/,rejectedPreviews,'cross-project denial');
  expectReject(()=>repo.previewSource({scope:{...scope,workId:randomUUID()},ref:v2.ref}),/不属于此 Work/,rejectedPreviews,'wrong Work denial');
  expectReject(()=>repo.previewSource({scope,ref:{...v2.ref,digest:v1.ref.digest}}),/产物引用/,rejectedPreviews,'digest substitution denial');
  expectReject(()=>repo.previewSource({scope,ref:v2.ref,path:join(f.root,'synthetic-not-approved.md')}),/unrecognized_keys/,rejectedPreviews,'arbitrary path denied by strict request');
  const originalOwner=repo.owner(f.work.id);
  expect(v2.ref.ordinal).toBe(2);
  const firstLocation=repo.content.artifactLocation(originalOwner,v1.content),secondLocation=repo.content.artifactLocation(originalOwner,v2.content);
  const bytes1=join(firstLocation.root,firstLocation.relativePath),bytes2=join(secondLocation.root,secondLocation.relativePath);
  expect(bytes1).not.toBe(bytes2);
  expect(hash(readFileSync(bytes1))).toBe(v1.ref.digest);
  expect(hash(readFileSync(bytes2))).toBe(v2.ref.digest);
  validation(a2.id,writer2,'author-current-v2');
  f.finish(a2.id,writer2);
  const r2=f.attempts.reserveReattempt(lead,f.input('review','Check only the current version'),r1.id,'business-rework');
  const reviewer2=f.childFor(r2.id,f.reviewer,reviewer),report2=f.publish(r2.id,reviewer2,'report','review');
  validation(r2.id,reviewer2,'current-review-v2');
  expect(r2.inputs.find(i=>i.kind==='artifact')).toMatchObject({artifact:v2.ref,content:v2.content});
  repo.assertInputsCurrent(f.runId,r2.inputs);
  const errors2:Record<string,string>={},realCurrent=currentProjection(db,f.runId);
  expectReject(()=>repo.assertInputsCurrent(f.runId,r1.inputs),/上游产物版本已过期/,errors2,'historical exact complete input chain cannot be consumed with V2 current');
  expectReject(()=>quality.submitReview(source(reviewer2),{...honestShape,attemptId:r2.id,clientRequestId:'proof-on-old-input',target:v1.ref,report:report2.ref,
    dimensions:positiveDimensions(originalEvidence.id)}),/产物引用不是指定准确当前版本/,errors2,'real old version refused in original review role');
  expect(currentProjection(db,f.runId)).toEqual(realCurrent);
  expect(repo.exact(f.runId,v1.ref).markdown).toBe(v1.markdown);
  expect(repo.exact(f.runId,v2.ref,true).markdown).toBe(v2.markdown);
  expect(quality.recordedReviewsForArtifact(f.runId,v1.ref).map(x=>x.id)).toEqual([firstReceipt.id]);
  const newVerified=f.documentEvidence.verify(source(reviewer2),{...literal,target:v2.ref,attemptId:r2.id,clientRequestId:'new-current-independent-check'});
  expect(newVerified.proof.observations).toMatchObject([{kind:'review-observation',target:v2.ref,status:'pass'}]);
  const e2=evidence.register(source(reviewer2),{attemptId:r2.id,operationRef:newVerified.operationRef});
  const latest=quality.submitReview(source(reviewer2),{...honestShape,attemptId:r2.id,clientRequestId:'new-exact-current-proof',target:v2.ref,report:report2.ref,dimensions:positiveDimensions(e2.id)});
  expect(latest.verdict).toBe('PASS');f.finish(r2.id,reviewer2);
  expect(quality.refreshNode(f.runId,'one').status).toBe('PASS');
  expect(quality.deliveryReadiness(f.runId).ready).toBe(false);
  const cold=new Database(join(f.root,'state.sqlite'),{readonly:true,fileMustExist:true});
  try{
    expect(currentProjection(cold,f.runId)).toEqual(currentProjection(db,f.runId));
    expect(cold.prepare("SELECT count(*) FROM bot_review_receipts WHERE work_run_id=?").pluck().get(f.runId)).toBe(2);
  }finally{cold.close();}
  writeFileSync(join(box!,'review-v1-original.md'),readFileSync(bytes1),{mode:0o600});
  writeFileSync(join(box!,'review-v2-original.md'),readFileSync(bytes2),{mode:0o600});
  const exportRoot=realpathSync(process.env.WILLYOU_A085_E_ROOT!);
  expect(exportRoot).toBe('/private/tmp/willyou-a085-package-preview.w6X9bfQs');
  expect(realpathSync(f.root)).toBe(join(exportRoot,'fixture-data'));
  const userData=realpathSync(join(exportRoot,'userData'));
  expect(readdirSync(userData)).toEqual([]);
  // Close only this test's explicitly synthetic carriers, not native runs.
  f.store.endTurn(f.actor.turnId,'completed');
  const unclosed=db.prepare('SELECT run_id,task_id FROM capability_runs WHERE ended_at IS NULL').all() as {run_id:string;task_id:string}[];
  expect(unclosed.length).toBeGreaterThan(0);
  for(const row of unclosed)f.store.finishRun(row.run_id,row.task_id,'stopped',null);
  expect(db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()).toBe(0);
  expect(db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get()).toBe(0);
  expect(db.prepare('SELECT count(*) FROM ai_providers').pluck().get()).toBe(0);
  expect(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);
  // These two synthetic rows represent terminal fixture attempts. Export them
  // as closed history without exercising or claiming native result delivery.
  const normalized=db.prepare(`UPDATE agent_delegations SET delivery_state='delivered' WHERE parent_task_id=?
    AND delivery_state='running' AND delegation_id IN (SELECT delegation_id FROM bot_execution_attempts
      WHERE work_run_id=? GROUP BY delegation_id HAVING count(*)=sum(state='completed'))`).run(f.actor.taskId,f.runId);
  expect(normalized.changes).toBe(3);
  expect(db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()).toBe(0);
  const projected=currentProjection(db,f.runId),fixtureDb=join(userData,'smartdd.db');
  cpSync(join(f.root,'work-content'),join(userData,'bot-work-content'),{recursive:true,errorOnExist:true,force:false});
  cpSync(join(f.root,'config-content'),join(userData,'bot-content'),{recursive:true,errorOnExist:true,force:false});
  await db.backup(fixtureDb);
  const backup=new Database(fixtureDb,{readonly:true,fileMustExist:true});
  try{
    expect(backup.pragma('integrity_check',{simple:true})).toBe('ok');
    expect(backup.pragma('foreign_key_check')).toEqual([]);
    expect(currentProjection(backup,f.runId)).toEqual(projected);
  }finally{backup.close();}
  const copyDescription=({artifact,relative,review,marker}:{artifact:typeof v1,relative:string,review:{id:string;verdict:string}|null,marker:string})=>{
      expect(relative.startsWith('objects/')).toBe(true);
      const objectPath=realpathSync(join(userData,'bot-work-content',relative));
      expect(objectPath.startsWith(join(userData,'bot-work-content')+'/')).toBe(true);
      expect(hash(readFileSync(objectPath))).toBe(artifact.ref.digest);
      expect(readFileSync(objectPath,'utf8')).toContain(marker);
      const physical=lstatSync(objectPath,{bigint:true});
      expect(physical.nlink).toBe(1n);
      expect(physical.isFile()).toBe(true);
      return {ref:artifact.ref,path:objectPath,relativePath:artifact.relativePath,markdownSha256:hash(artifact.markdown),marker,
        bytes:readFileSync(objectPath).length,device:String(physical.dev),inode:String(physical.ino),
        authorTaskId:artifact.source.taskId,reviewId:review?.id??null,reviewVerdict:review?.verdict??null};
    };
  const copied=[copyDescription({artifact:v1,relative:relativePathFrom(join(f.root,'work-content'),bytes1),review:firstReceipt,marker:'Synthetic wrong result so only the separate independent check fails'}),
    copyDescription({artifact:v2,relative:relativePathFrom(join(f.root,'work-content'),bytes2),review:latest,marker:'Actual fixture text for result'})];
  const independent=copyDescription({artifact:side,relative:relativePathFrom(join(f.root,'work-content'),sideBefore.path),review:null,marker:sideMarker});
  save('authoritative-physical-before.json',{sameAuthorTask:writer2.taskId,sameAuthorBinding:writer2.bindingId,oldAuthorTurn:author.turnId,newAuthorTurn:writer2.turnId,
    v1Before,v2Before,sideBefore,retainedOriginalAndIndependentAfterRevision:true,rejectedPreviews});
  save('app-seed-before.json',{schema:1,caseId:'M17-A085',kind:'controlled-content fixture, no actual model or system authorization',
    exportRoot,userData,home:join(exportRoot,'home'),db:fixtureDb,dbSHA256:hash(readFileSync(fixtureDb)),
    projectId:f.scope.projectId,projectName:'A',projectRoot:f.dir,teamName:f.team.name,teamId:f.team.id,groupId:f.team.groupId,
    workTitle:f.work.requirement.title,workId:f.work.id,workRunId:f.runId,scope:{...f.scope,workRunId:f.runId},
    copied,independent,otherProjectId:"other",otherTeamName:f.other.name,historySourceClosure:{syntheticRunsClosed:unclosed.length,syntheticDelegationsExportedAsClosed:normalized.changes,nativeDeliveryObserved:false},
    counts:Object.fromEntries(['bot_work_runs','bot_work_decisions','agent_tasks','agent_turns','bot_artifact_versions','bot_review_receipts','ai_providers','app_secrets'].map(
      table=>[table,db.prepare('SELECT count(*) FROM '+table).pluck().get()]))});
  save('proof-and-input.json',{case:'M17-A085/R08/R13/R19/R29/R34',scope:'actual independent document evidence with controlled M14 carrier, official operation registration and current exact artifact inputs',
    workId:f.work.id,workRunId:f.runId,firstErrors:errors1,currentErrors:errors2,firstCaseRejectedLedgerUnchanged:true,staleCaseRejectedLedgerUnchanged:true,coldSqliteMatched:true,
    rawFixtureExitDidNotExecuteCommand:true,rawTransportOnly:{evidenceId:raw.id,kind:raw.proof.observations[0].kind},previous:{ref:v1.ref,review:firstReceipt.id,verdict:'FAIL',input:r1.inputs},
    current:{ref:v2.ref,review:latest.id,verdict:'PASS',input:r2.inputs,evidenceId:e2.id},retainedV1BytesBeforeAfter:v1.ref.digest,retainedV2Bytes:v2.ref.digest,deliveryReady:false});
});
