import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,renameSync,readdirSync } from 'node:fs';
import {execFileSync} from 'node:child_process';
import { dirname,join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import { afterEach,describe,expect,it } from 'vitest';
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
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,gitPaths=['local.txt'],gitAfterPath,gitMiddlePath,deferredFlow=false,documentFlow=false,textCandidateFlow=false,approveTextCandidate=true,independentDocumentFlow=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document',ruleScenario}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;gitPaths?:string[];gitAfterPath?:string;gitMiddlePath?:string;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;approveTextCandidate?:boolean;independentDocumentFlow?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string;ruleScenario?:'related'|'unrelated'}={}){
  const f=fixture({officialMethod,singleLead,singleLeadPolicy,singleLeadArtifactType,privateLead:textCandidateFlow||ruleScenario!==undefined});
  if(withReview)f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,
    config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const documentValidation=(criteria:string[],outputKey='out',section='result')=>[{key:'check',criterionIds:criteria,expected:'精确段落核对',documentCheck:{kind:'section-text' as const,outputKey,section,match:'equals' as const,text:'Actual fixture text for '+section}}];
  const methodId=f.methodStore?.officialId('grilling'),method=methodId&&f.methodStore?.status(methodId);
  const gitAccess={mode:'write' as const,policyRef:textCandidateFlow?projectTextWorktreePolicyId:'fixture-git-scope',workspace:'isolated-worktree' as const,paths:gitPaths.map(path=>({path,operation:'write' as const}))};
  const author=f.task('one',ruleScenario?f.leader:f.author,{...(ruleScenario?{access:{mode:'write',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]}}:{}),...(documentFlow?{validation:documentValidation(['AC1','AC2'],'out',independentDocumentFlow?'goal':'result')}:{}),...(methodId&&method?{methods:[{capabilityId:methodId,packageDigest:method.packageDigest,reason:'Exact selected method'}]}:{}),...(gitFlow?{access:gitAccess,outputs:[output('out','document',{kind:'implementation',version:1})]}:{})}),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
    inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
    outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:documentFlow?documentValidation([],'report','verdict'):[{key:'check',criterionIds:[],expected:'actual review report evidence'}]});
  const after=f.task('after',f.tester,{...(documentFlow?{validation:documentValidation(['AC1','AC2'])}:{}),dependsOn:gitFlow?[{itemId:'one'},{itemId:'review'}]:[{itemId:'one'}],inputs:gitFlow?[{kind:'output',source:{node:{itemId:'review'},outputKey:'report'},artifactType:'review-report',versionPolicy:'current'}]:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],...(gitFlow?{access:gitAccess}: {}),...(gitFlow&&gitAfterPath?{access:{...gitAccess,paths:[{path:gitAfterPath,operation:'write' as const}]},outputs:[output('out','document',{kind:'implementation',version:1})]}:{})});
  const middle=gitFlow&&gitMiddlePath?f.task('middle',f.reviewer,{dependsOn:[{itemId:'one'},{itemId:'review'}],inputs:[{kind:'output',source:{node:{itemId:'review'},outputKey:'report'},artifactType:'review-report',versionPolicy:'current'}],
    access:{...gitAccess,paths:[{path:gitMiddlePath,operation:'write'}]},outputs:[output('out','document',{kind:'implementation',version:1})]}):null;
  if(middle){after.dependsOn=[{itemId:'middle'}];after.inputs=[{kind:'output',source:{node:{itemId:'middle'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}];}
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id},target={node:{itemId:'one'},outputKey:'out'};
  const check={binding,target,reviewer:{itemId:'review'},dimensions:independentDocumentFlow?['准确事实']:documentFlow?['check']:['技术','业务'],
    ...(independentDocumentFlow?{documentChecks:[{dimension:'准确事实',check:{kind:'section-text' as const,outputKey:'out',section:'result',match:'equals' as const,text:'Actual fixture text for result'}}]}:{})};
  let checked:ReturnType<typeof f.submit>,ruleTrace:undefined|{ruleId:string;revisionId:string;related:boolean;omitted:ReturnType<typeof f.submit>|null;selfSigned:ReturnType<typeof f.submit>|null};
  if(ruleScenario){
    const related=ruleScenario==='related',ruleId=randomUUID();
    const team=f.teams.getTeam({projectId:f.scope.projectId,teamId:f.scope.teamId});
    const saved=f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,
      rules:{...team.ruleRevision.rules,rules:[{id:ruleId,name:'Independent literal review only for the chosen artifact type',enabled:true,
        when:[{kind:'artifact-type',value:related?'document':'unrelated-doc-type'}],
        checks:[{key:'frozen-second-person',kind:'review',memberId:f.reviewer.id,dimensions:['exact-text'],independentOf:['author'],predecessorKeys:[]}]}]}});
    const second=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
      inputs:[{kind:'output',source:target,artifactType:'document',versionPolicy:'current'}],
      outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:documentValidation([],'report','verdict')});
    const hostCheck={target,reviewer:{itemId:'review'},binding:{kind:'team-rule' as const,ruleId,checkKey:'frozen-second-person'},dimensions:['exact-text'],
      documentChecks:[{dimension:'exact-text',check:{kind:'section-text' as const,outputKey:'out',section:'result',match:'equals' as const,text:'Actual fixture text for result'}}]};
    let omitted:null|ReturnType<typeof f.submit>=null,selfSigned:null|ReturnType<typeof f.submit>=null;
    if(related){
      omitted=f.submit(f.doc([author]),'a005-omit-applicable-review');
      expect(omitted.state).toBe('rejected');expect(omitted.diagnostics.map(x=>x.code)).toContain('rule-check-required');
      selfSigned=f.submit(f.doc([author,{...second,ownerInstanceId:f.leader.id,roleKey:'lead'}],{checks:[hostCheck],baseRevisionId:omitted.id,revisionReason:'same author negative probe'}),'a005-author-forged-as-reviewer');
      expect(selfSigned.state).toBe('rejected');
      expect(selfSigned.diagnostics.map(x=>x.code)).toEqual(expect.arrayContaining(['rule-reviewer','independent-review','review-document-independent']));
      expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_plan_nodes')).toBe(0);
    }
    checked=f.submit(f.doc(related?[author,second]:[author],{checks:related?[hostCheck]:[],
      ...(selfSigned?{baseRevisionId:selfSigned.id,revisionReason:'carry required independent reviewer on original contract'}:{})}),'a005-valid-controlled-plan');
    ruleTrace={ruleId,revisionId:saved.ruleRevision.id,related,omitted,selfSigned};
  }else{
    checked=f.submit(deferredFlow?deferredPlan(f).document:f.doc(withReview?[author,review,...(middle?[middle]:[]),after]:[author],{delivery:[{node:{itemId:withReview?'after':'one'},outputKey:'out'}],
    checks:withReview?[check]:[]}));
  }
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
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,documentEvidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome,textCandidate,ruleTrace};
}
describe('A005 R22 frozen independent review versus unrelated rule',()=>{
  it.each(['related','unrelated'] as const)('%s actual team rule evaluated by Plan/Quality/Work/SQLite',async(ruleScenario)=>{
    const evidenceDir=process.env.WILLYOU_A005_I_EVIDENCE;
    if(!evidenceDir)throw new Error('Missing private evidence root');
    const f=executionFixture({documentFlow:true,withReview:false,ruleScenario});
    const trace=f.ruleTrace!;
    const hostRun=f.plans.hostRun(f.runId),node=f.plans.hostNode(f.runId,'one').node;
    const frozen=f.actors.snapshot(f.runId,f.work.id);
    expect(frozen.team.ruleRevision.id).toBe(trace.revisionId);
    expect(frozen.team.ruleRevision.rules.rules).toEqual([expect.objectContaining({id:trace.ruleId,enabled:true,
      when:[{kind:'artifact-type',value:trace.related?'document':'unrelated-doc-type'}],
      checks:[expect.objectContaining({memberId:f.reviewer.id,kind:'review',independentOf:['author']})]})]);
    expect(node.row.instance_id).toBe(f.leader.id);
    expect(hostRun.nodes).toHaveLength(trace.related?2:1);
    expect(hostRun.plan.document?.checks).toHaveLength(trace.related?1:0);
    const taskId=f.actor.taskId,originalTask=f.store.task(taskId)!;
    const leadPin=new BotPrivateLeadWorkspace(join(realpathSync(f.root),'single-private-lead'),f.store,()=>timestamp);
    const leadOwner={workId:f.work.id,taskId,memberId:f.leader.id,revisionId:f.leader.revision.id};const claim=leadPin.current(leadOwner);
    expect(originalTask.cwd).toBe(claim.path);expect(originalTask.dir_id).toBeNull();expect(originalTask.cwd).not.toBe(f.dir);expect(readdirSync(f.dir)).toEqual([]);
    // Existing controlled preparation fixture has an accepted/sealed real Work. End its original preparation turn before formal execution;
    // continuation reuses the exact one original Task/native binding, never a new delegation or general project authority.
    f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,taskId,'stopped',null);
    const owner='a005-private-controlled-host',runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:owner,pid:process.pid,startedAt:null}});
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
    const nativeControl={canContinue:(runId:string)=>runId!==f.runId?{ready:false as const,reason:'controlled current qualification unavailable'}:{ready:true as const,proof:{receiptId:claim.receipt.id,digest:botCanonicalDigest({plan:hostRun.plan.digest,workspace:leadPin.current(leadOwner),qualification:'controlled document only'})}},verifyCancellation:()=>null,verifyDelivery:()=>null};
    const createRuntime=()=>{const runtime=new BotHostWorkRuntime({store:f.store,runs,tasks,delegations,plans:f.plans,admissions,attempts:f.attempts,budget,quality:f.quality,results:f.results,memory,memoryAuthority},nativeControl);
      const control=new BotWorkControl(f.works,f.plans,admissions,f.quality,runtime,()=>timestamp);runtime.attachControl(control);control.attachDecisionListener(r=>runtime.decision(r));return {runtime,control};};
    const {runtime,control}=createRuntime();
    const bad=(operation:()=>unknown)=>{
      try{operation();}catch(error){if(error instanceof Error)return error.message;throw error;}
      throw Error('Expected explicit real host rejection');
    };
    const originalSubmissionCount=()=>Number(f.db.prepare('SELECT COUNT(*) FROM bot_review_receipts WHERE work_run_id=?').pluck().get(f.runId));
    const eventRows=(kind:string)=>f.db.prepare('SELECT id,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind=? ORDER BY seq').all(f.runId,kind) as {id:string;causation_id:string;payload_json:string}[];
    const dispatch=(clientRequestId:string,turnId?:string)=>{
      const actualTurn=turnId?f.store.turn(turnId):f.store.acceptTurn({taskId,clientInputId:clientRequestId,text:'Controlled original host-only document turn',sourceKind:'system'}).turn;
      if(!actualTurn)throw Error('Original controlled Turn is missing');
      expect(admissions.tryClaim(taskId,actualTurn.turn_id).granted).toBe(true);
      const runId=randomUUID(),generation=f.store.nextGeneration(f.actor.bindingId);
      f.store.insertRun({runId,taskId,projectId:'project',driverId:'codex-app-server',bindingId:f.actor.bindingId,generation,owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest([f.runId,actualTurn.turn_id])});
      f.store.attachRunProcess(runId,taskId,1234,null);
      admissions.beforeNativeIssue(taskId,actualTurn.turn_id,runId,{model:'sample',effort:'high',tier:'ask'});
      f.store.dispatchTurn(actualTurn.turn_id,runId);f.store.startTurn(actualTurn.turn_id,'fixture-native-'+clientRequestId);
      return {taskId,runId,turnId:actualTurn.turn_id};
    };
    const finish=(source:ReturnType<typeof dispatch>)=>{
      f.store.upsertItem({taskId,runId:source.runId,turnId:source.turnId,nativeKey:'controlled-'+source.turnId,type:'assistant_message',payload:{text:'Private document host-only fixture'},terminalState:'completed'});
      f.store.endTurn(source.turnId,'completed');f.store.finishRun(source.runId,taskId,'stopped',null);
      runtime.reconcile(f.work.id);
      const terminal=originalM14TurnTerminal(f.store,taskId,source.turnId)!;
      expect(terminal.turn.status).toBe('completed');
      const released=admissions.listForWork(f.work.id).find(a=>a.input.turnId===source.turnId)!;
      expect(released.state).toBe('released');expect(released.drain?.originalReceiptId).toBe(terminal.receiptId);
      expect(f.db.prepare('SELECT state FROM bot_budget_operations WHERE id=?').pluck().get(released.budgetOperationId)).toBe('settled');
      return {terminal:{receiptId:terminal.receiptId,digest:terminal.digest},admissionId:released.id,budgetOperationId:released.budgetOperationId};
    };
    try{
      const source=dispatch('a005-original-author'),actor=f.actors.resolve(source);
      const attempt=f.attempts.reserve(source,f.input('one','Author private document under frozen team rules'));
      expect(f.attempts.beginDispatch(source,attempt.id)).toMatchObject({direct:true,mayIssueNative:false});
      const doc=f.artifacts.submit(source,{attemptId:attempt.id,clientRequestId:'a005-author-document',outputKey:'out',sections:f.sections('generic'),gitCandidate:null});
      const actual=f.documentEvidence.verify(source,{attemptId:attempt.id,clientRequestId:'a005-author-text-self-validation',kind:'validation',validationKey:'check'});
      expect(actual.proof.observations).toMatchObject([{kind:'validation',key:'check',target:doc.ref,status:'pass'}]);
      const registered=f.evidence.register(source,{attemptId:attempt.id,operationRef:actual.operationRef});
      expect(f.evidence.currentEvidence(f.runId,registered.id).proof).toEqual(actual.proof);
      const retained=f.repo.exact(f.runId,doc.ref,true);
      expect(createHash('sha256').update(retained.markdown).digest('hex')).toBe(doc.ref.digest);
      const early=bad(()=>runtime.requestDelivery(actor,'a005-before-author-drain','original author self verified'));
      expect(early).toContain('当前必要成果或复核/验收未完');
      expect(eventRows('work-delivery-requested')).toHaveLength(0);
      const binding={kind:'team-rule' as const,ruleId:trace.ruleId,checkKey:'frozen-second-person'};
      const attemptedSelfSign=trace.related?bad(()=>f.quality.submitReview(source,{attemptId:attempt.id,clientRequestId:'a005-author-cannot-sign',target:doc.ref,binding,report:doc.ref,
        dimensions:[{name:'exact-text',verdict:'PASS',evidenceIds:[registered.id],findings:[]}]})):null;
      expect(originalSubmissionCount()).toBe(0);
      const authorEnd=finish(source);
      expect(f.attempts.row(attempt.id).state).toBe('completed');
      const gates=f.quality.artifactGates(f.runId,doc.ref);
      const nodeGate=f.quality.nodeGate(f.runId,'one');
      expect(nodeGate.validation.some(v=>v.status==='PASS'&&v.evidenceIds.includes(registered.id))).toBe(true);
      const readiness=f.quality.deliveryReadiness(f.runId);
      const notices=f.store.queuedTurns(taskId);
      const closureTrace:{request?:unknown;confirmed?:unknown;closureEnd?:unknown;lateRejection?:string;directFinalizeRejection?:string}={};
      const stableKey='bot-direct-document-completed:'+attempt.id;
      if(trace.related){
        expect(attemptedSelfSign).toMatch(/复核|作者/);
        expect(gates).toEqual([expect.objectContaining({key:'rule:'+trace.ruleId+':frozen-second-person',applicability:'applicable',status:'NOT_EXECUTED',receiptId:null,reason:'当前目标缺独立检查原收据'})]);
        expect(readiness.ready).toBe(false);expect(f.plans.hostNode(f.runId,'review').node.row.instance_id).toBe(f.reviewer.id);
        expect(f.attempts.latestForNode(f.runId,'review')).toBeNull();
        expect(notices).toHaveLength(0);
        const closure=dispatch('a005-attempt-bypass-after-author-drain');
        closureTrace.lateRejection=bad(()=>runtime.requestDelivery(f.actors.resolve(closure),'a005-late-self-deliver','original author claims independent approval without review'));
        expect(closureTrace.lateRejection).toContain('当前必要成果或复核/验收未完');
        finish(closure);
        closureTrace.directFinalizeRejection=bad(()=>control.finalizeDelivery(f.runId));
        expect(closureTrace.directFinalizeRejection).toContain('当前实际成果/必要质量门/资源未全部安全完成');
        expect(runtime.verifyDelivery(f.runId)).toBeNull();
        expect(eventRows('work-delivery-requested')).toHaveLength(0);
        expect(eventRows('work-delivery-verified')).toHaveLength(0);
        expect(f.works.getWork(f.originScope).run?.state).toBe('running');
      }else{
        expect(gates).toEqual([]);
        expect(nodeGate.status).toBe('PASS');
        expect(readiness.ready).toBe(true);
        expect(notices).toHaveLength(1);
        const notice=f.store.turnByClientInput(taskId,stableKey)!;
        expect(notice).toMatchObject({source_kind:'notification',status:'accepted',run_id:null,task_id:taskId});
        const closure=dispatch('a005-original-closure',notice.turn_id),lead=f.actors.resolve(closure);
        const receipt=runtime.requestDelivery(lead,'a005-original-delivery','Accurate original author public summary');
        expect(receipt.state).toBe('awaiting-original-drain');
        expect(runtime.requestDelivery(lead,'a005-original-delivery','Accurate original author public summary')).toEqual(receipt);
        expect(runtime.verifyDelivery(f.runId)).toBeNull();
        expect(eventRows('work-delivery-requested')).toHaveLength(1);
        const requested=eventRows('work-delivery-requested')[0];
        expect(requested.id).toBe(receipt.receiptId);
        const payload=JSON.parse(requested.payload_json);
        expect(payload.source).toEqual({...closure,memberId:f.leader.id,actorBindingId:lead.bindingId});
        const {intentDigest,...exactIntent}=payload;
        expect(intentDigest).toBe(botCanonicalDigest(exactIntent));
        closureTrace.request=requested;
        closureTrace.closureEnd=finish(closure);
        closureTrace.confirmed=runtime.verifyDelivery(f.runId);
        expect(closureTrace.confirmed).toMatchObject({receiptId:receipt.receiptId,digest:expect.stringMatching(/^[a-f0-9]{64}$/)});
        expect(eventRows('work-delivery-verified')).toEqual([expect.objectContaining({causation_id:receipt.receiptId})]);
        expect(f.works.getWork(f.originScope).run?.state).toBe('delivered');
      }
      expect(originalSubmissionCount()).toBe(0);
      expect(f.db.prepare('SELECT COUNT(*) FROM agent_delegations').pluck().get()).toBe(0);
      expect(f.attempts.listInternal(f.runId)).toHaveLength(1);
      expect(readdirSync(f.dir)).toEqual([]);
      expect(projectCommands).toBe(0);expect(nativeLaunchRequests).toBe(0);
      const state=f.plans.hostRun(f.runId).run.state;
      const originalTables={run:f.db.prepare('SELECT state,ended_at FROM bot_work_runs WHERE id=?').get(f.runId),
        nodes:f.db.prepare('SELECT node_key,instance_id,state FROM bot_plan_nodes WHERE work_run_id=? ORDER BY node_key').all(f.runId),
        reviews:originalSubmissionCount(),requested:eventRows('work-delivery-requested'),verified:eventRows('work-delivery-verified')};
      const cold=new Database(join(f.root,'state.sqlite'),{readonly:true,fileMustExist:true});
      try{
        expect(cold.prepare('SELECT state,ended_at FROM bot_work_runs WHERE id=?').get(f.runId)).toEqual(originalTables.run);
        expect(cold.prepare('SELECT node_key,instance_id,state FROM bot_plan_nodes WHERE work_run_id=? ORDER BY node_key').all(f.runId)).toEqual(originalTables.nodes);
        expect(cold.prepare("SELECT id,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested' ORDER BY seq").all(f.runId)).toEqual(originalTables.requested);
        expect(cold.prepare("SELECT id,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified' ORDER BY seq").all(f.runId)).toEqual(originalTables.verified);
      }finally{cold.close();}
      writeFileSync(join(evidenceDir,ruleScenario+'.json'),JSON.stringify({
        case:'M17-A005/R22',scenario:ruleScenario,scope:'Current production local services, controlled preconditions and M14 emission/terminal/drain fixtures only',
        noNativeDriverOrExternalModel:true,noProjectCommand:true,noRealQualificationOrNativeExecutionReceipt:true,workId:f.work.id,workRunId:f.runId,planId:f.checked.id,
        controlledRunStateSetBySharedFixture:true,rule:frozen.team.ruleRevision,planChecks:hostRun.plan.document?.checks,leadId:f.leader.id,reviewerId:f.reviewer.id,
        preSealNegative:{omitted:trace.omitted?.diagnostics,selfSigned:trace.selfSigned?.diagnostics},artifact:doc.ref,authorValidation:actual.proof,registeredEvidence:registered.id,
        early,attemptedSelfSign,authorEnd,quality:{nodeStatus:nodeGate.status,validation:nodeGate.validation,gates,ready:readiness.ready},state,closureTrace,originalTables,
        independentReadOnlyDatabaseProjectionMatched:true,modelLaunchAttempts:nativeLaunchRequests,projectCommandAttempts:projectCommands
      },null,2)+String.fromCharCode(10),{mode:0o600});
    }finally{await runtime.close();await delegations.close();await runs.closeAll();}
  });
});
