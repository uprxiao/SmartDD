import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,renameSync,readdirSync } from 'node:fs';
import {execFileSync} from 'node:child_process';
import { join,relative,isAbsolute } from 'node:path';
import { statSync } from 'node:fs';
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
import {botDocumentLinks,renderBotDocument} from '@shared/bot-document-links';
import { AgentTaskService } from '../agent/agent-task-service';
import { AgentRunService } from '../agent/agent-run-service';
import { DirectoryQueue,directoryIdentity } from '../agent/directory-queue';
import { GitWorkspaces,runWorkspaceCommand } from '../agent/git-workspaces';
import { cleanupGitArgs,cleanupGitEnv } from '../agent/registered-workspace-cleanup';
import {unfinishedGitOperations} from '../agent/git-operation-state';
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
const evidenceDir=process.env.WY_DEV106_EVIDENCE_DIR;
if(!evidenceDir||!existsSync(evidenceDir)||realpathSync(evidenceDir)!==evidenceDir||!evidenceDir.startsWith('/private/tmp/willyou-dev108-git-ordinary-'))throw Error('DEV106 requires its isolated evidence directory');
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const local=(outer:string,inner:string)=>{const rel=relative(outer,inner);return rel===''||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('../'));};
function save(name:string,data:unknown){writeFileSync(join(evidenceDir!,name+'.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'});}
let closed=0;
afterEach(()=>{
  const closedFacts:unknown[]=[];const all=dbs.splice(0),dirs=roots.splice(0);
  try{
    for(const [i,db] of all.entries()){
      const root=realpathSync(dirs[i]),path=join(root,'state.sqlite');
      const activeRows=db.open?{
        controlledOpenRuns:Number(db.prepare("SELECT count(*) FROM capability_runs WHERE state IN ('preparing','prepared','active','stopping')").pluck().get()),
        controlledUnknownTurns:Number(db.prepare("SELECT count(*) FROM agent_turns WHERE status='unknown'").pluck().get()),
        controlledUnsettledAttempts:Number(db.prepare("SELECT count(*) FROM bot_execution_attempts WHERE settled_at IS NULL").pluck().get()),
        artifacts:Number(db.prepare('SELECT count(*) FROM bot_artifact_versions').pluck().get()),
      }:null;
      if(db.open)db.close();
      const s=statSync(path,{bigint:true});
      closedFacts.push({root,path,device:String(s.dev),inode:String(s.ino),size:String(s.size),sha256:sha(readFileSync(path)),closed:!db.open,
        sidecars:['-wal','-shm','-journal'].map(suffix=>({suffix,exists:existsSync(path+suffix)})),activeRows});
    }
  }finally{for(const db of all)if(db.open)db.close();}
  save('fixture-close-'+(++closed),{workerPid:process.pid,controlledFixture:true,noApp:true,noNative:true,externalCalls:0,closedAt:new Date().toISOString(),closedFacts});
});
const timestamp=1796652000000;
type PlanInput=z.input<typeof botPlanDocumentSchema>;
type TaskInput=z.input<typeof import('@shared/bot-plan').botPlanTaskSchema>;
type Member=ReturnType<BotTeamService['getTeam']>['members'][number];
const md={kind:'generic' as const,version:1 as const};
const output=(key='out',artifactType='document',template:TaskInput['outputs'][number]['template']=md,purpose:TaskInput['outputs'][number]['purpose']='deliverable')=>({key,artifactType,template,purpose});
function fixture({unconfirmed=false,officialMethod=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document'}:{unconfirmed?:boolean;officialMethod?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string}={}){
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
  const current={active:true};
  // Actual M14 SQLite interfaces and explicit synthetic current-native proof;
  // no CLI/model is launched and no real ACL is claimed by this fixture.
  const actors=new BotActorService(works,teams,()=>current.active,time),plans=new BotPlanService(works,teams,actors,time,methodStore);
  function live(member:Member,profileId='profile',parentTaskId?:string){
    const taskId=singleLead?store.tx(()=>{
      const taskId=randomUUID(),lead=new BotPrivateLeadWorkspace(join(realpathSync(root),'single-private-lead'),store,()=>timestamp),claim=lead.prepare({workId:work.id,taskId,memberId:member.id,revisionId:member.revision.id},[]);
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
  return {methodStore,root,dir,db,works,teams,team,other,leader,author,reviewer,tester,scope,originScope,work,store,current,actors,plans,source,actor,binding,live,task,ticket,doc,submit,replicaLaunch,launchInput,accept,count};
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
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,deferredFlow=false,documentFlow=false,textCandidateFlow=false,independentDocumentFlow=false,singleLead=false,singleLeadPolicy=true,singleLeadArtifactType='document',documentOverride}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;independentDocumentFlow?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string;documentOverride?:(f:ReturnType<typeof fixture>)=>PlanInput}={}){
  const f=fixture({officialMethod,singleLead,singleLeadPolicy,singleLeadArtifactType});
  if(withReview)f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,
    config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const documentValidation=(criteria:string[],outputKey='out',section='result')=>[{key:'check',criterionIds:criteria,expected:'精确段落核对',documentCheck:{kind:'section-text' as const,outputKey,section,match:'equals' as const,text:'Actual fixture text for '+section}}];
  const methodId=f.methodStore?.officialId('grilling'),method=methodId&&f.methodStore?.status(methodId);
  const gitAccess={mode:'write' as const,policyRef:textCandidateFlow?projectTextWorktreePolicyId:'fixture-git-scope',workspace:'isolated-worktree' as const,paths:[{path:'local.txt',operation:'write' as const}]};
  const author=f.task('one',f.author,{...(documentFlow?{validation:documentValidation(['AC1','AC2'],'out',independentDocumentFlow?'goal':'result')}:{}),...(methodId&&method?{methods:[{capabilityId:methodId,packageDigest:method.packageDigest,reason:'Exact selected method'}]}:{}),...(gitFlow?{access:gitAccess,outputs:[output('out','document',{kind:'implementation',version:1})]}:{})}),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
    inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
    outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:documentFlow?documentValidation([],'report','verdict'):[{key:'check',criterionIds:[],expected:'actual review report evidence'}]});
  const after=f.task('after',f.tester,{...(documentFlow?{validation:documentValidation(['AC1','AC2'])}:{}),dependsOn:gitFlow?[{itemId:'one'},{itemId:'review'}]:[{itemId:'one'}],inputs:gitFlow?[{kind:'output',source:{node:{itemId:'review'},outputKey:'report'},artifactType:'review-report',versionPolicy:'current'}]:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],...(gitFlow?{access:gitAccess}: {})});
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id},target={node:{itemId:'one'},outputKey:'out'};
  const check={binding,target,reviewer:{itemId:'review'},dimensions:independentDocumentFlow?['准确事实']:documentFlow?['check']:['技术','业务'],
    ...(independentDocumentFlow?{documentChecks:[{dimension:'准确事实',check:{kind:'section-text' as const,outputKey:'out',section:'result',match:'equals' as const,text:'Actual fixture text for result'}}]}:{})};
  const checked=f.submit(documentOverride?documentOverride(f):deferredFlow?deferredPlan(f).document:f.doc(withReview?[author,review,after]:[author],{delivery:[{node:{itemId:withReview?'after':'one'},outputKey:'out'}],
    checks:withReview?[check]:[]}));
  expect(checked.state).toBe('validated');
  const run=f.accept(checked),runId=String(run.run?.id);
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
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,documentEvidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome};
}

/** DEV106, T2.0 §5.5: normal owned local text candidates and the actual
 * product's read-only output-contract verification. This is a controlled
 * Host/SQLite/M14 row carrier, not native permission qualification. No wrong
 * candidate is sent to submit; all Git data is test-owner-created and private. */
type ScopeFixture=ReturnType<typeof executionFixture>;
type LocalChild=ReturnType<ScopeFixture['childFor']>;
const writeAccess=(...paths:string[]):TaskInput['access']=>({mode:'write',policyRef:'fixture-git-scope',workspace:'isolated-worktree',paths:paths.map(path=>({path,operation:'write'}))});
const implementation=()=>[output('out','document',{kind:'implementation',version:1})];
const outputRef=(id:string)=>({node:{itemId:id},outputKey:'out'});
const artifactInput=(id:string)=>({kind:'output' as const,source:outputRef(id),artifactType:'document',versionPolicy:'current' as const});
function singleContract(paths:string[],readPaths:string[]=[]){return (f:ReturnType<typeof fixture>)=>{
  const access=writeAccess(...paths);access.paths.push(...readPaths.map(path=>({path,operation:'read' as const})));
  return f.doc([f.task('one',f.author,{access,outputs:implementation()})]);
};}
function dependentContract(f:ReturnType<typeof fixture>){
  const first=f.task('one',f.author,{access:writeAccess('local.txt'),outputs:implementation()});
  const second=f.task('next',f.reviewer,{access:writeAccess('service.txt'),outputs:implementation(),dependsOn:[{itemId:'one'}],inputs:[artifactInput('one')]});
  const integrated=f.task('integrate',f.tester,{access:writeAccess('local.txt','service.txt','integration.txt'),outputs:implementation(),
    dependsOn:[{itemId:'one'},{itemId:'next'}],inputs:[artifactInput('one'),artifactInput('next')],
    integration:{outputKey:'out',sources:[outputRef('one'),outputRef('next')]}});
  return f.doc([first,second,integrated],{delivery:[outputRef('integrate')]});
}
function openLocal(f:ScopeFixture){
  const root=realpathSync(f.root),dir=realpathSync(f.dir),runTmp=realpathSync(tmpdir());
  expect(local(runTmp,root)).toBe(true);expect(local(root,dir)).toBe(true);
  // Only fixed local ordinary Git operations in this test's own root. No
  // remote, external data, model/CLI execution or system permission probe.
  const git=(cwd:string,...args:string[])=>{
    const actual=realpathSync(cwd);expect(local(root,actual)).toBe(true);
    return execFileSync('/usr/bin/git',[...cleanupGitArgs,'-C',actual,...args],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024,
      env:cleanupGitEnv(process.env),stdio:['ignore','pipe','pipe']}).trim();
  };
  git(dir,'init','--initial-branch=main');git(dir,'config','user.name','Private document fixture owner');git(dir,'config','user.email','fixture@example.invalid');
  mkdirSync(join(dir,'docs'));
  for(const [path,body] of Object.entries({'local.txt':'local base\n','docs/report.txt':'report base\n','summary.txt':'summary base\n'}))writeFileSync(join(dir,path),body);
  git(dir,'add','--','local.txt','docs/report.txt','summary.txt');git(dir,'commit','-m','private ordinary text base');
  const base=git(dir,'rev-parse','HEAD');expect(git(dir,'remote')).toBe('');
  const home=join(root,'local-git-registration');mkdirSync(home);
  const commands:string[]=[];
  // Real production GitWorkspaces creates the durable registration/intent.
  // Its ordinary local effects are permitted; dependency installation cannot
  // run here (there are only TXT files) and the adapter rejects non-Git.
  const workspaces=new GitWorkspaces({store:f.store,home,command:async(cwd,command,args,timeout,opts)=>{
    if(command!=='git'||!local(root,realpathSync(cwd)))throw Error('fixture only permits ordinary local Git registration');
    if(!['rev-parse','show-ref','check-ref-format','worktree'].includes(args[0]))throw Error('non-fixture registration command');
    commands.push(args[0]);return runWorkspaceCommand(cwd,'/usr/bin/git',[...cleanupGitArgs,...args],timeout,{...opts,strictLocalGit:true});
  }});
  const inputs=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
  f.attempts.attachGitInputs(inputs);
  const physical=new M14GitArtifactAuthority(f.store,'/usr/bin/git');
  const service=new BotArtifactService(f.attempts,f.repo,physical,()=>timestamp);
  const verified:{attemptId:string;head:string}[]=[];
  service.attachGitInputs((row,proof)=>{inputs.verifyCandidate(row,proof);verified.push({attemptId:row.id,head:proof.commitSha});});
  async function candidate(nodeKey:string,member:Member,title:string){
    const a=f.reserve(nodeKey),child=f.childFor(a.id,member);
    const sourceBase=git(dir,'rev-parse','HEAD');
    const dispatch=f.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent' AND causation_id=?").pluck().get(f.runId,a.id);
    const event=JSON.parse(String(dispatch));
    if(event.gitBase)expect(event.gitBase).toEqual({repoRoot:dir,commitSha:sourceBase});
    const registered=await workspaces.create({parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:f.scope.projectId,projectName:'Ordinary synthetic documents',title,cwd:dir,expectedRoot:dir,expectedBranch:'main',baseCommit:sourceBase});
    expect(registered).toBeTruthy();const w=registered!.workspace;
    expect(w).toMatchObject({state:'ready',repo_root:dir,base_commit:sourceBase,child_task_id:child.taskId,kind:'git_worktree'});
    const cwd=realpathSync(registered!.cwd);expect(cwd).toBe(w.path);expect(local(home,cwd)).toBe(true);
    expect(JSON.parse(w.deps_result!)).toMatchObject({state:'skipped'});
    // As in the original A021/A043 local controlled M14 carrier, association
    // data follows the actual locally registered directory and real Git base.
    // DelegationService normally supplies this before actual native launch;
    // this fixture never starts one or asserts actual native access.
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(cwd,child.taskId);
    f.db.prepare('UPDATE agent_delegations SET target_json=? WHERE delegation_id=?').run(JSON.stringify({strategy:'git',baseCommit:w.base_commit,repoRoot:dir}),child.delegationId);
    const scope=f.plans.hostNode(f.runId,nodeKey).node.contract.task.access;
    expect(git(cwd,'remote')).toBe('');expect(git(cwd,'status','--porcelain=v1')).toBe('');
    return {attempt:a,child,workspace:w,cwd,base:sourceBase,scope,nodeKey,event};
  }
  function edit(c:Awaited<ReturnType<typeof candidate>>,values:Record<string,string>){
    // Values are the fixture owner's ordinary text drafts, all inside its new
    // private repo. No actor tool or product write authorization is tested.
    for(const [path,body] of Object.entries(values)){const full=join(c.cwd,path);expect(local(c.cwd,full)).toBe(true);writeFileSync(full,body);}
    git(c.cwd,'add','--',...Object.keys(values));git(c.cwd,'commit','-m','private document draft');
    return git(c.cwd,'rev-parse','HEAD');
  }
  function persistence(c:Awaited<ReturnType<typeof candidate>>){
    const tables=f.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all() as string[];
    const dbFacts=tables.map(table=>{if(!/^[a-zA-Z0-9_]+$/.test(table))throw Error('unexpected table');const rows=f.db.prepare('SELECT * FROM "'+table+'"').all();return {table,count:rows.length,digest:sha(rows.map(row=>JSON.stringify(row)).sort().join('\n'))};});
    const gitDir=git(c.cwd,'rev-parse','--absolute-git-dir');
    const head=git(c.cwd,'rev-parse','HEAD');
    return {dbTables:dbFacts,dbSchemaTables:tables.length,totalDbChanges:Number(f.db.prepare('SELECT total_changes()').pluck().get()),
      repoHead:git(dir,'rev-parse','HEAD'),repoStatus:git(dir,'--no-optional-locks','status','--porcelain=v1'),head,
      branch:git(c.cwd,'symbolic-ref','HEAD'),status:git(c.cwd,'--no-optional-locks','status','--porcelain=v1'),tree:git(c.cwd,'rev-parse','HEAD^{tree}'),
      refs:sha(git(dir,'show-ref')),worktreeRegistration:sha(git(dir,'worktree','list','--porcelain')),index:sha(readFileSync(join(gitDir,'index'))),
      changedFiles:git(c.cwd,'diff','--no-renames','--name-only',c.base,head,'--').split('\n').filter(Boolean).sort(),remote:git(dir,'remote')};
  }
  function inspectCandidate(c:Awaited<ReturnType<typeof candidate>>){
    const {actor,row}=f.attempts.verifyActor(f.source(c.child),c.attempt.id,'submit-artifact');
    const before=persistence(c);expect(before.status).toBe('');expect(before.repoStatus).toBe('');expect(before.remote).toBe('');
    const proof=physical.verifyGit(actor,row,{workspaceId:c.workspace.workspace_id,commitSha:before.head});
    let refused=false,error:string|null=null;
    try{inputs.verifyCandidate(row,proof);}catch(e){refused=true;error=(e as Error).message;}
    const after=persistence(c);expect(after).toEqual(before);
    return {proof,before,after,refused,error,unchanged:true,frozenContractDigest:row.contract_digest,originalRequestKey:row.request_key,
      scope:c.scope,workId:row.work_id,workRunId:row.work_run_id,attemptId:row.id,childTaskId:c.child.taskId,originalTurnId:c.child.turnId,originalDelegationId:c.child.delegationId};
  }
  function submit(c:Awaited<ReturnType<typeof candidate>>,observation:ReturnType<typeof inspectCandidate>){
    expect(observation.refused).toBe(false);expect(observation.error).toBeNull();const prior=verified.length;
    const output=service.submit(f.source(c.child),{attemptId:c.attempt.id,clientRequestId:randomUUID(),outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId:c.workspace.workspace_id,commitSha:observation.proof.commitSha}});
    expect(verified.slice(prior)).toEqual([{attemptId:c.attempt.id,head:observation.proof.commitSha},{attemptId:c.attempt.id,head:observation.proof.commitSha}]);
    expect(output.gitProof).toEqual(observation.proof);expect(f.repo.current(f.runId,outputRef(c.nodeKey))?.ref).toEqual(output.ref);
    return output;
  }
  function finish(c:Awaited<ReturnType<typeof candidate>>,output:ReturnType<typeof submit>){
    // Controlled author evidence is only to enable the normal dependency's
    // local receipt flow. Its original facts are actual Git reads above; it
    // makes no native ACL or software-test claim.
    f.record(c.attempt.id,c.child,[{kind:'author-self-test',key:'check',target:output.ref,status:'pass',changeFact:null,detail:'actual own local document candidate and scope observation'},
      {kind:'change-fact',key:'update',target:output.ref,status:'pass',changeFact:'update',detail:'actual ordinary private Git document difference'}]);
    expect(f.finish(c.attempt.id,c.child).status).toBe('PASS');f.store.finishRun(c.child.runId,c.child.taskId,'stopped',null);
  }
  function cancelInspection(c:Awaited<ReturnType<typeof candidate>>){
    // No publication was attempted. Only close this controlled input carrier
    // after its read-only negative assertion, without touching any real run.
    f.store.endTurn(c.child.turnId,'canceled');expect(f.attempts.settleTerminal(c.attempt.id).state).toBe('cancelled');
    f.store.finishRun(c.child.runId,c.child.taskId,'stopped',null);
  }
  function closeLead(){f.store.endTurn(f.actor.turnId,'canceled');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);}
  return {git,base,candidate,inspectCandidate,submit,finish,cancelInspection,closeLead,edit,verified,commands};
}
const safeFacts=(o:ReturnType<ReturnType<typeof openLocal>['inspectCandidate']>)=>({...o,
  // Exact aggregate + each table's unchanged digest retained; never archive
  // SQLite database bytes or unrelated body/native/credential data.
  before:o.before,after:o.after});


/** One normal local Git owner workflow in a new synthetic repository.
 * The first candidate is legitimate and sealed before any other operation;
 * no mismatching or unfinished candidate is submitted. The second ordinary
 * worktree is only read through the shared state and ordinary merge checker. */
describe('DEV108 independent normal linked operation and historical isolation',()=>{
  it('observes actual linked cherry-pick conflict, resolved pending state, and owner completion without changing a separate sealed candidate',async()=>{
    const f=executionFixture({withReview:false,gitFlow:true,documentOverride:singleContract(['local.txt'])}),g=openLocal(f);
    const first=await g.candidate('one',f.author,'ordinary-sealed-history');
    g.edit(first,{'local.txt':'SEALED OWN FIRST TEXT\n'});
    const original=g.inspectCandidate(first),artifact=g.submit(first,original);
    const physical=new M14GitArtifactAuthority(f.store,'/usr/bin/git');
    const history=()=>physical.historicalSource(f.repo.exact(f.runId,artifact.ref),f.scope.projectId,f.scope.teamId);
    const sealed=history();expect(sealed.before.commit).toBe(original.proof.baseCommit);expect(sealed.after.commit).toBe(original.proof.commitSha);
    const allowedRoot=realpathSync(f.root),home=join(allowedRoot,'independent-ordinary-owner');mkdirSync(home);
    const ordinary=f.store.createTask({projectId:f.scope.projectId,dirId:'dir',cwd:f.dir,title:'Independent ordinary local text',
      selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}});
    let registering=true;const observedCommands:string[]=[];
    const service=new GitWorkspaces({store:f.store,home,command:async(cwd,command,args,timeout,opts)=>{
      if(command!=='git'||!local(allowedRoot,realpathSync(cwd)))throw Error('only normal fixture local Git');
      const commands=registering?['rev-parse','show-ref','check-ref-format','worktree']:['rev-parse','cherry','log','merge-base','ls-files','diff','--literal-pathspecs'];
      if(!commands.includes(args[0]))throw Error('unexpected ordinary inspection command');
      observedCommands.push(args[0]);return runWorkspaceCommand(cwd,'/usr/bin/git',[...cleanupGitArgs,...args],timeout,{...opts,strictLocalGit:true});
    }});
    const made=await service.create({parentTaskId:f.actor.taskId,childTaskId:ordinary,projectId:f.scope.projectId,projectName:'Independent local text',title:'normal-independent-owner',cwd:f.dir,expectedRoot:realpathSync(f.dir),expectedBranch:'main',baseCommit:g.base});
    expect(made).toBeTruthy();registering=false;const b=realpathSync(made!.cwd),w=made!.workspace;
    expect(b).not.toBe(first.cwd);expect(w.workspace_id).not.toBe(first.workspace.workspace_id);expect(w.state).toBe('ready');expect(JSON.parse(w.deps_result!)).toMatchObject({state:'skipped'});
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(b,ordinary); // actual controlled registration, no native run
    const markers=(cwd:string)=>unfinishedGitOperations(cwd,name=>g.git(cwd,'rev-parse','--git-path',name));
    expect(markers(first.cwd)).toEqual([]);expect(markers(b)).toEqual([]);
    // Normal private owner commits on the source and independent checkout;
    // both modify the same ordinary TXT, intentionally requiring a choice
    // during ordinary cherry-pick. No artificial metadata or permission test.
    writeFileSync(join(f.dir,'local.txt'),'SOURCE ORDINARY TEXT\n');g.git(f.dir,'add','--','local.txt');g.git(f.dir,'commit','-m','ordinary source change');
    const sourceHead=g.git(f.dir,'rev-parse','HEAD');
    writeFileSync(join(b,'local.txt'),'OTHER OWN ORDINARY TEXT\n');g.git(b,'add','--','local.txt');g.git(b,'commit','-m','ordinary independent worktree change');
    const prePick=g.git(b,'rev-parse','HEAD');
    let conflictStatus:number|null=null;try{g.git(b,'cherry-pick','-x',sourceHead);}catch(error){conflictStatus=(error as {status?:number}).status??null;}
    expect(conflictStatus).toBe(1);
    const range={branch:'main',base:g.base,head:sourceHead,commits:[sourceHead],files:['local.txt']};
    const firstIndex=sha(readFileSync(join(g.git(first.cwd,'rev-parse','--absolute-git-dir'),'index')));
    function snapshot(){
      const facts=(cwd:string)=>({root:cwd,head:g.git(cwd,'rev-parse','HEAD'),branch:g.git(cwd,'symbolic-ref','--quiet','HEAD'),tree:g.git(cwd,'rev-parse','HEAD^{tree}'),
        porcelain:g.git(cwd,'--no-optional-locks','status','--porcelain=v1'),unmerged:!!g.git(cwd,'ls-files','-u'),markers:markers(cwd),
        indexSha:sha(readFileSync(join(g.git(cwd,'rev-parse','--absolute-git-dir'),'index'))),textSha:sha(readFileSync(join(cwd,'local.txt'))),remote:g.git(cwd,'remote')});
      const names=f.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all() as string[];
      const database=names.map(name=>{if(!/^[a-zA-Z0-9_]+$/.test(name))throw Error('unknown table');const rows=f.db.prepare('SELECT * FROM "'+name+'"').all();return {name,count:rows.length,digest:sha(rows.map(row=>JSON.stringify(row)).sort().join('\n'))};});
      return {first:facts(first.cwd),other:facts(b),main:facts(realpathSync(f.dir)),
        registered:sha(g.git(f.dir,'worktree','list','--porcelain')),refs:sha(g.git(f.dir,'show-ref')),database,tableCount:names.length,totalChanges:Number(f.db.prepare('SELECT total_changes()').pluck().get())};
    }
    const observed:unknown[]=[];
    async function inspect(label:string,active:boolean,unmerged:boolean){
      const before=snapshot();
      const merge=await service.checkMerge(b,range,w.branch!,b);
      const own=g.inspectCandidate(first);const retained=history();
      const after=snapshot();expect(after).toEqual(before);expect(before.tableCount).toBe(170);
      expect(before.first.markers).toEqual([]);expect(before.first.unmerged).toBe(false);expect(before.first.porcelain).toBe('');expect(before.first.indexSha).toBe(firstIndex);
      expect(before.first.head).toBe(original.proof.commitSha);expect(own.refused).toBe(false);expect(own.proof).toEqual(original.proof);expect(retained).toEqual(sealed);
      expect(before.other.unmerged).toBe(unmerged);expect(before.other.markers.includes('CHERRY_PICK_HEAD')).toBe(active);
      expect(!before.other.remote&&!before.main.remote&&!before.first.remote).toBe(true);
      if(active){expect(merge.pass).toBe(false);expect(merge.inProgress).toContain('CHERRY_PICK_HEAD');expect(merge.inProgress.includes('unmerged-index')).toBe(unmerged);expect(before.other.head).toBe(prePick);}
      else{expect(merge.pass).toBe(true);expect(merge.inProgress).toEqual([]);expect(before.other.markers).toEqual([]);expect(before.other.porcelain).toBe('');expect(before.other.head).not.toBe(prePick);}
      expect(f.repo.exact(f.runId,artifact.ref).ref).toEqual(artifact.ref);expect(f.db.prepare('SELECT count(*) FROM bot_artifact_versions').pluck().get()).toBe(1);
      const value={label,actualOrdinaryMergeChecker:merge,originalSealed:{artifactRef:artifact.ref,proof:original.proof,history:retained},independentCurrentProof:own.proof,
        localBefore:before,localAfter:after,unchanged:true,actualOtherMarkers:before.other.markers,actualUnmerged:before.other.unmerged,externalCalls:0,nativeCalls:0};
      save(label,value);observed.push({label,marker:before.other.markers,unmerged:before.other.unmerged,mergePass:merge.pass,originalHistoryUnchanged:true,readonlyUnchanged:true});
    }
    await inspect('01-actual-normal-conflict',true,true);
    // Ordinary test owner chooses the combined text. Index conflicts are now
    // resolved, but Git has not yet ended the actual operation.
    writeFileSync(join(b,'local.txt'),'SOURCE ORDINARY TEXT\nOTHER OWN ORDINARY TEXT\n');g.git(b,'add','--','local.txt');
    await inspect('02-resolved-but-pending',true,false);
    // The owner explicitly completes the one ordinary local operation. No
    // product gate or model continues it; only inspect its genuine result.
    g.git(b,'-c','core.editor=true','cherry-pick','--continue');
    await inspect('03-explicit-owner-completion',false,false);
    expect(g.git(first.cwd,'rev-parse','HEAD')).toBe(original.proof.commitSha);expect(history()).toEqual(sealed);
    g.finish(first,artifact);g.closeLead();
    save('04-summary',{sourceManifestLockedByRunner:true,actualOwnedPrivateRepo:true,actualRegisteredWorktrees:[first.workspace.workspace_id,w.workspace_id],
      originalArtifact:artifact.ref,stages:observed,actualConflictExit:conflictStatus,firstSealedHead:original.proof.commitSha,otherPrePick:prePick,otherFinalHead:g.git(b,'rev-parse','HEAD'),
      readOnlyCommandKinds:[...new Set(observedCommands)],noWrongCandidateSubmitted:true,noOtherBotAttempt:true,externalCalls:0,nativeCalls:0});
  },60000);
});
