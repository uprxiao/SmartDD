import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,renameSync,lstatSync,readdirSync } from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import { join,relative,dirname } from 'node:path';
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
import { BotGroupService } from './group-service';
import { BotPreparationService } from './preparation-service';
import {BotDocumentLinks} from './document-links';
import {FileSourceResolver} from '../files/sources';
import * as dbSchema from '../../db/schema';
import {M14ManagedTurnBudget,originalM14NeverIssued,originalM14TurnTerminal} from './m14-budget-authority';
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
import {BotPrivateWorkspaceService} from './private-workspace';
import {DocumentEvidenceAuthority,observeDocumentText} from './document-evidence-authority';
import {resolveCurrentAttemptRequest} from './host-tools';
import {BotPrivateLeadWorkspace} from './private-lead-workspace';
import {NativeDocumentWorkRuntime} from './native-document-work';
import {BotProjectTextWorktree,projectTextWorktreePolicyId,PROJECT_TEXT_CHECKOUT_PROFILE,projectTextEditIntent,type ProjectTextWriteGrant,type ProjectTextCandidate} from './project-text-worktree';
import {BotProjectSnapshotInputs} from './project-snapshot-inputs';
import {BotProjectTextCandidateLedger} from './project-text-candidate-ledger';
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
afterEach(()=>{
 for(const db of dbs.splice(0))if(db.open)db.close();
 for(const root of roots.splice(0)){
  if(!root.startsWith('/private/tmp/willyou-dev37-text-b-'))throw Error('private fixture root required');
  writeFileSync(join(root,'cleanup-receipt.json'),JSON.stringify({root,workerPid:process.pid,sqliteClosed:true,walExists:existsSync(join(root,'state.sqlite-wal')),shmExists:existsSync(join(root,'state.sqlite-shm')),actualSupplierProcesses:0},null,2)+'\n');
 }
});
const timestamp=1796652000000;
type PlanInput=z.input<typeof botPlanDocumentSchema>;
type TaskInput=z.input<typeof import('@shared/bot-plan').botPlanTaskSchema>;
type Member=ReturnType<BotTeamService['getTeam']>['members'][number];
const md={kind:'generic' as const,version:1 as const};
const output=(key='out',artifactType='document',template:TaskInput['outputs'][number]['template']=md,purpose:TaskInput['outputs'][number]['purpose']='deliverable')=>({key,artifactType,template,purpose});
function fixture({unconfirmed=false,officialMethod=false}:{unconfirmed?:boolean;officialMethod?:boolean}={}){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'wy-plan-')));if(!root.startsWith('/private/tmp/willyou-dev37-text-b-'))throw Error('private fixture root required');roots.push(root);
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
  const templates=['lead','author','reviewer','tester'].map(roleKey=>bots.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],skills:roleKey==='author'&&methodStore?['grilling','code-review'].map(key=>({kind:'catalog' as const,capabilityId:methodStore.officialId(key)})):[]}}));
  const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
  const team=teams.createTeam({projectId:'project',name:'Team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const other=teams.createTeam({projectId:'other',name:'Other team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const member=(role:string)=>{const m=team.members.find(m=>m.revision.config.roleKeys.includes(role));if(!m)throw Error('member missing');return m;};
  const leader=member('lead'),author=member('author'),reviewer=member('reviewer'),tester=member('tester');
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
    const taskId=store.createTask({projectId:'project',dirId:'dir',cwd:dir,title:'Synthetic M14 actor '+member.id,...(parentTaskId?{parentTaskId}:{}),selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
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
    dependsOn:[],acceptanceCriteriaIds:['AC1','AC2'],inputs:[requirementInput],outputs:[output()],
    access:{mode:'write',policyRef:'fixture-only-policy-reference',workspace:'private-work-documents',paths:[]},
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
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,deferredFlow=false,documentFlow=false,textCandidateFlow=false,textPaths=['local.txt']}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;textPaths?:string[]}={}){
  const f=fixture({officialMethod});
  if(withReview)f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,
    config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const documentValidation=(criteria:string[],outputKey='out',section='result')=>[{key:'check',criterionIds:criteria,expected:'精确段落核对',documentCheck:{kind:'section-text' as const,outputKey,section,match:'equals' as const,text:'Actual fixture text for '+section}}];
  const methodId=f.methodStore?.officialId('grilling'),method=methodId&&f.methodStore?.status(methodId);
  const gitAccess={mode:'write' as const,policyRef:textCandidateFlow?projectTextWorktreePolicyId:'fixture-git-scope',workspace:'isolated-worktree' as const,paths:(textCandidateFlow?textPaths:['local.txt']).map(path=>({path,operation:'write' as const}))};
  const author=f.task('one',f.author,{...(documentFlow?{validation:documentValidation(['AC1','AC2'])}:{}),...(methodId&&method?{methods:[{capabilityId:methodId,packageDigest:method.packageDigest,reason:'Exact selected method'}]}:{}),...(gitFlow?{access:gitAccess,outputs:[output('out','document',{kind:'implementation',version:1})]}:{})}),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
    inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
    outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:documentFlow?documentValidation([],'report','verdict'):[{key:'check',criterionIds:[],expected:'actual review report evidence'}]});
  const after=f.task('after',f.tester,{...(documentFlow?{validation:documentValidation(['AC1','AC2'])}:{}),dependsOn:gitFlow?[{itemId:'one'},{itemId:'review'}]:[{itemId:'one'}],inputs:gitFlow?[{kind:'output',source:{node:{itemId:'review'},outputKey:'report'},artifactType:'review-report',versionPolicy:'current'}]:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],...(gitFlow?{access:gitAccess}: {})});
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id},target={node:{itemId:'one'},outputKey:'out'};
  const checked=f.submit(deferredFlow?deferredPlan(f).document:f.doc(withReview?[author,review,after]:[author],{delivery:[{node:{itemId:withReview?'after':'one'},outputKey:'out'}],
    checks:withReview?[{binding,target,reviewer:{itemId:'review'},dimensions:documentFlow?['check']:['技术','业务']}]:[]}));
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
const sha=(bytes:string|Buffer)=>createHash('sha256').update(bytes).digest('hex');
function record(root:string,name:string,value:any){
 const dir=realpathSync(process.env.DEV37_B_EVIDENCE!);
 if(!dir.startsWith('/private/tmp/willyou-dev37-text-b-')||!root.startsWith(dirname(dir)+'/tmp/'))throw Error('exact private evidence root required');
 writeFileSync(join(dir,name+'.json'),JSON.stringify({fixtureRoot:root,softwareOnly:true,...value},null,2)+'\n',{mode:0o600});
}
const ordinaryEnv=(home:string)=>({PATH:'/usr/bin:/bin',LANG:'C',HOME:home,TMPDIR:tmpdir(),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_ATTR_NOSYSTEM:'1'});
function treeFiles(root:string,{skipGit=false}:{skipGit?:boolean}={}){
 const result:any[]=[];
 const walk=(dir:string)=>{
  for(const entry of readdirSync(dir).sort()){
   const path=join(dir,entry),rel=relative(root,path);
   if(skipGit&&(rel==='.git'||rel.startsWith('.git/')))continue;
   const s=lstatSync(path,{bigint:true});
   if(s.isDirectory()){result.push({rel,kind:'dir',inode:String(s.ino),mode:String(s.mode)});walk(path);}
   else if(s.isFile())result.push({rel,kind:'file',bytes:Number(s.size),inode:String(s.ino),mode:String(s.mode),mtime:String(s.mtimeNs),digest:sha(readFileSync(path))});
   else throw Error('fixture tree only ordinary files');
  }
 };
 walk(root);return result;
}
function candidateFixture({twoFiles=true,advanced=true}:{twoFiles?:boolean;advanced?:boolean}={}){
 const paths=twoFiles?['local.txt','notes/inventory.txt']:['local.txt'];
 const f=executionFixture({withReview:false,gitFlow:true,textCandidateFlow:true,textPaths:paths}),repo=realpathSync(f.dir);
 const git=(cwd:string,...args:string[])=>{
  if(!realpathSync(cwd).startsWith(f.root+'/'))throw Error('Git confined to exact benign fixture');
  return execFileSync('/usr/bin/git',['-C',cwd,'-c','protocol.allow=never','-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false','--no-pager',...args],{encoding:'utf8',timeout:10000,env:ordinaryEnv(f.root),stdio:['ignore','pipe','pipe']}).trim();
 };
 git(repo,'init','--initial-branch=main','-q');git(repo,'config','user.name','Independent local inert fixture');git(repo,'config','user.email','fixture@example.invalid');
 mkdirSync(join(repo,'notes'));
 const bytes:Record<string,string>={'local.txt':'stock=17\n','notes/inventory.txt':'类别 A\nquantity=3\n','untouched.txt':'ORIGINAL FROZEN REFERENCE\n','notes/other.txt':'Never selected for edit\n'};
 for(const [name,text] of Object.entries(bytes))writeFileSync(join(repo,name),text,{mode:0o600});
 git(repo,'add','--all');git(repo,'commit','-qm','Original inert text base');
 const base=git(repo,'rev-parse','HEAD'),snapshots=new BotProjectSnapshotInputs('/usr/bin/git'),capture=()=>snapshots.capture(repo,[{nodeKey:'one',paths}]),
  snapshot=capture(),grant:ProjectTextWriteGrant={policy:projectTextWorktreePolicyId,snapshot,nodeKey:'one',writePaths:paths};
 const byPath=Object.fromEntries(snapshots.inputs(snapshot,'one',paths).map(x=>[x.path,x]));
 const edits=paths.map(path=>({path,expectedDigest:byPath[path].digest,text:path==='local.txt'?'stock=18\n':'类别 A\nquantity=4\n'}));
 // Later live HEAD, staged plus unstaged original files, and untracked
 // data are distinct harmless physical inputs. They must NEVER become
 // candidate bytes, move HEAD, or have their index rewritten.
 if(advanced){
  writeFileSync(join(repo,'untouched.txt'),'LATER LIVE REFERENCE\n');git(repo,'add','--','untouched.txt');git(repo,'commit','-qm','Later live HEAD');
  writeFileSync(join(repo,'local.txt'),'staged original user text\n');git(repo,'add','--','local.txt');
  writeFileSync(join(repo,'local.txt'),'unstaged original user text\n');writeFileSync(join(repo,'user-note.txt'),'UNTRACKED ORIGINAL PRIVATE FIXTURE\n');
 }
 const home=join(f.root,'candidates');mkdirSync(home,{mode:0o700});
 const witness=join(f.root,'excluded-witness');mkdirSync(witness,{mode:0o700});writeFileSync(join(witness,'sentinel.txt'),'outside candidate scope, same private test root\n');
 const rootBefore=()=>({head:git(repo,'rev-parse','HEAD'),headSymbolic:git(repo,'symbolic-ref','HEAD'),mainRef:git(repo,'rev-parse','refs/heads/main'),
  status:git(repo,'status','--porcelain=v1','--untracked-files=all'),indexSHA256:sha(readFileSync(join(repo,'.git/index'))),headBytes:sha(readFileSync(join(repo,'.git/HEAD'))),configSHA256:sha(readFileSync(join(repo,'.git/config'))),files:treeFiles(repo,{skipGit:true}),witness:treeFiles(witness)});
 const original=rootBefore(),managedRefs=()=>git(repo,'for-each-ref','--format=%(refname) %(objectname)','refs/heads/willyou-managed-');
 const attempt=f.reserve('one'),lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
 expect(f.attempts.beginDispatch(lead,attempt.id).mayIssueNative).toBe(true);
 const privateWorkspaces=new BotPrivateWorkspaceService(join(f.root,'private-carriers'),f.db,f.attempts,f.plans),carrier=privateWorkspaces.prepare(f.attempts.row(attempt.id));
 // This preview's actual currently active M14 durable identity has
 // controlled native authorization; the new text policy is NOT connected
 // to the production Native runtime, and no process/model is launched.
 const taskId=f.store.createTask({projectId:'project',dirId:null,cwd:carrier.path,parentTaskId:f.actor.taskId,title:'Independent controlled text writer',
  selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask',model:'sample',effort:'high'}});
 const binding=f.store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(taskId),state_root:join(f.root,'controlled-native'),cwd_identity:carrier.path});
 f.store.confirmNative(binding,'synthetic-original-text-carrier');const runId=randomUUID();f.store.insertRun({runId,taskId,projectId:'project',driverId:'codex-app-server',bindingId:binding,generation:1,owner:{instanceId:'controlled-software-only',pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
 f.store.attachRunProcess(runId,taskId,2345,null);const delegationId=randomUUID(),m14Attempt=randomUUID(),
  turn=f.store.acceptTurn({taskId,clientInputId:'delegate-'+m14Attempt,text:'Exact approved inert text replacement',sourceKind:'delegation'}).turn;
 f.store.dispatchTurn(turn.turn_id,runId);f.store.startTurn(turn.turn_id,'controlled-native-turn-no-process');
 f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'running',?,?)")
  .run(delegationId,f.actor.taskId,taskId,f.actor.runId,JSON.stringify({managed:true,strategy:'private',privateWorkspace:carrier}),attempt.requestKey,'2026-12-08','2026-12-08');
 f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,1,'initial',?,?,?)").run(m14Attempt,delegationId,JSON.stringify({sourceKind:'delegation',parentRunId:f.actor.runId,parentTurnId:f.actor.turnId}),turn.turn_id,'2026-12-08');
 const accepted=f.attempts.reconcileDelegation(attempt.id);expect(accepted.actual).toMatchObject({taskId,delegationId,attemptId:m14Attempt});
 const source={taskId,runId,turnId:turn.turn_id};
 let granted=grant,permission=true,checks=0;
 const authority=(s:BotPlanActor,id:string)=>{checks++;if(!permission)throw Error('Original controlled approval withdrawn');return {...f.attempts.verifyActor(s,id,'create-project-candidate'),grant:granted};};
 const counts=()=>({intent:Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='project-text-candidate-intent'").pluck().get()),physical:Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='project-text-candidate-physical'").pluck().get()),done:Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='project-text-candidate-completed'").pluck().get()),workspaces:Number(f.db.prepare('SELECT count(*) FROM agent_workspaces WHERE child_task_id=?').pluck().get(taskId)),provenance:Number(f.db.prepare("SELECT count(*) FROM agent_commit_provenance WHERE attempt_id=?").pluck().get(m14Attempt)),m14Attempts:Number(f.db.prepare('SELECT count(*) FROM agent_delegation_attempts WHERE delegation_id=?').pluck().get(delegationId))});
 const ledger=(service:BotProjectTextWorktree)=>new BotProjectTextCandidateLedger(f.store,f.plans,privateWorkspaces,service,authority);
 const req={attemptId:attempt.id,clientRequestId:'exact-original-text-request',edits};const query={attemptId:attempt.id,clientRequestId:req.clientRequestId};
 return {f,repo,home,witness,base,snapshots,snapshot,grant,bytes,edits,source,attempt,req,query,git,rootBefore,original,managedRefs,privateWorkspaces,carrier,m14Attempt,delegationId,ledger,counts,
  setGrant:(v:ProjectTextWriteGrant)=>{granted=v;},setPermission:(v:boolean)=>{permission=v;},checks:()=>checks,capture};
}
type C=ReturnType<typeof candidateFixture>;
class ObservedWorktree extends BotProjectTextWorktree{
 createCalls=0;observeCalls=0;verifyCalls=0;physical?:Parameters<NonNullable<Parameters<BotProjectTextWorktree['create']>[4]>>[0];
 override create(...args:Parameters<BotProjectTextWorktree['create']>){this.createCalls++;return super.create(args[0],args[1],args[2],args[3],facts=>{this.physical=facts;args[4]?.(facts);});}
 override observe(...args:Parameters<BotProjectTextWorktree['observe']>){this.observeCalls++;return super.observe(...args);}
 override verify(...args:Parameters<BotProjectTextWorktree['verify']>){this.verifyCalls++;return super.verify(...args);}
}
function originalLedger(x:C){
 return x.f.db.prepare("SELECT id,kind,causation_id,payload_json FROM bot_work_events WHERE kind LIKE 'project-text-candidate-%' ORDER BY seq").all() as {id:string;kind:string;causation_id:string;payload_json:string}[];
}
function checkCandidate(x:C,r:ProjectTextCandidate){
 expect(r.baseCommit).toBe(x.base);expect(r.commit).not.toBe(x.base);expect(r.grantDigest).toBe(botCanonicalDigest(x.grant));
 expect(r.projectRoot.path).toBe(x.repo);expect(r.worktree.path.startsWith(x.home+'/')).toBe(true);expect(r.checkoutAuthority.path.startsWith(x.home+'/')).toBe(true);
 expect(r.worktree.path).not.toBe(r.checkoutAuthority.path);expect(Number(lstatSync(r.worktree.path).mode)&0o077).toBe(0);
 expect(x.git(r.worktree.path,'rev-parse','HEAD')).toBe(r.commit);expect(x.git(r.worktree.path,'show','-s','--format=%P',r.commit)).toBe(x.base);
 expect(x.git(r.worktree.path,'status','--porcelain=v1','--untracked-files=all')).toBe('');
 expect(x.git(r.worktree.path,'diff-tree','--no-commit-id','--name-only','-r',r.baseCommit,r.commit).split('\n').sort()).toEqual(x.edits.map(x=>x.path).sort());
 const byPath=new Map(r.edits.map(e=>[e.path,e]));
 for(const edit of x.edits){const e=byPath.get(edit.path)!;expect(e.oldDigest).toBe(edit.expectedDigest);expect(e.digest).toBe(sha(edit.text));
  expect(readFileSync(join(r.worktree.path,edit.path),'utf8')).toBe(edit.text);
  expect(sha(readFileSync(join(r.worktree.path,edit.path)))).toBe(e.digest);}
 for(const [name,text] of Object.entries(x.bytes))if(!x.edits.some(e=>e.path===name))expect(readFileSync(join(r.worktree.path,name),'utf8')).toBe(text);
 expect(x.rootBefore()).toEqual(x.original);
 expect(x.f.store.task(x.source.taskId)?.cwd).toBe(x.carrier.path);expect(x.carrier.path).not.toBe(r.worktree.path);
 // Ledger M14 candidate is bound to original actual stored authority, not
 // native cwd access or an already submitted author self-test.
 const workspace=x.f.db.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=?').get(r.intentId) as any;
 const intent=x.f.db.prepare('SELECT * FROM agent_intents WHERE intent_id=?').get(r.intentId) as any;
 const provenance=x.f.db.prepare('SELECT * FROM agent_commit_provenance WHERE workspace_id=?').get(r.intentId) as any;
 expect(workspace).toMatchObject({workspace_id:r.intentId,task_id:x.f.actor.taskId,child_task_id:x.source.taskId,kind:'git_worktree',repo_root:x.repo,path:r.worktree.path,branch:r.branch,base_commit:x.base,state:'ready'});
 expect(intent).toMatchObject({intent_id:r.intentId,task_id:x.source.taskId,action:'child_result_commit',target_ref:r.worktree.path,head_before:x.base,expected_parent:x.base,state:'done'});
 expect(JSON.parse(intent.result_json)).toMatchObject({workspaceId:r.intentId,attemptId:x.m14Attempt,head:r.commit,managedProjectText:true});
 expect(provenance).toMatchObject({workspace_id:r.intentId,commit_sha:r.commit,attempt_id:x.m14Attempt,intent_id:r.intentId,kind:'child_result'});
 expect(x.f.db.prepare('SELECT count(*) FROM bot_artifact_versions').pluck().get()).toBe(0);
 return {workspace,intent,provenance,projectOriginal:x.original,candidateFiles:treeFiles(r.worktree.path),physicalCandidate:r,carrier:x.carrier};
}
function postFiles(x:C){return {candidateTree:treeFiles(x.home),source:x.rootBefore(),refs:x.managedRefs(),counts:x.counts(),events:originalLedger(x)};}
const deny=(f:()=>unknown,pattern?:RegExp)=>{let e='';try{f();}catch(err){e=(err as Error).message;}expect(e).not.toBe('');if(pattern)expect(e).toMatch(pattern);return e;};
describe('DEV37 independent exact inert text candidate and original receipt',()=>{
 it('software: unapproved benign path, read-only grant, original stale digest, no-op, duplicate and withdrawn authority are rejected before any durable intent/candidate effect',()=>{
  const x=candidateFixture(),w=new ObservedWorktree(x.home,x.snapshots),ledger=x.ledger(w),bad=[];
  // No traversal or shell payloads: only ordinary local wrong business paths.
  bad.push(deny(()=>w.inspect(x.grant.snapshot as any,x.edits)));
  bad.push(deny(()=>ledger.execute(x.source,{...x.req,edits:[{path:'untouched.txt',expectedDigest:sha(x.bytes['untouched.txt']),text:'ordinary unrelated replacement'}]}),/原获准写入路径/));
  bad.push(deny(()=>ledger.execute(x.source,{...x.req,edits:[{...x.edits[0],expectedDigest:'a'.repeat(64)}]}),/原获准写入路径/));
  bad.push(deny(()=>ledger.execute(x.source,{...x.req,edits:[{...x.edits[0],text:x.bytes[x.edits[0].path]}]}),/原获准写入路径/));
  bad.push(deny(()=>ledger.execute(x.source,{...x.req,edits:[x.edits[0],x.edits[0]]})));
  x.setGrant({...x.grant,writePaths:['local.txt']});bad.push(deny(()=>ledger.execute(x.source,x.req),/原明确项目文本写入范围/));x.setGrant(x.grant);
  // Legitimate different actual original leader turn is not this delegated writer.
  bad.push(deny(()=>ledger.execute({taskId:x.f.actor.taskId,runId:x.f.actor.runId,turnId:x.f.actor.turnId},x.req)));
  x.setPermission(false);bad.push(deny(()=>ledger.execute(x.source,x.req),/approval withdrawn/));x.setPermission(true);
  expect(x.counts()).toEqual({intent:0,physical:0,done:0,workspaces:0,provenance:0,m14Attempts:1});expect(x.managedRefs()).toBe('');expect(readdirSync(x.home)).toEqual([]);
  expect(x.rootBefore()).toEqual(x.original);expect(w.createCalls).toBe(0);
  record(x.f.root,'software-negative',{bad,counts:x.counts(),sourceBeforeAfter:x.original,createCalls:w.createCalls});
 });

 it('software: original authority lost before physical effect keeps one UNKNOWN original key; same receipt checks never create another candidate',()=>{
  const x=candidateFixture(),normal=new ObservedWorktree(x.home,x.snapshots);
  class Boundary extends BotProjectTextWorktree{attempted=0;override create(..._args:Parameters<BotProjectTextWorktree['create']>):never{this.attempted++;throw Error('Controlled response lost before original physical registration');}}
  const stopped=new Boundary(x.home,x.snapshots);
  expect(()=>x.ledger(stopped).execute(x.source,x.req)).toThrow('Controlled response lost');
  const ledger=x.ledger(normal),unknown=ledger.receipt(x.source,x.query);expect(unknown.state).toBe('unknown');expect(stopped.attempted).toBe(1);
  expect(ledger.execute(x.source,x.req)).toEqual(unknown);expect(ledger.execute(x.source,{...x.req,edits:[...x.edits].reverse()})).toEqual(unknown);
  expect(()=>ledger.execute(x.source,{...x.req,clientRequestId:'independent-wrong-key'})).toThrow('原候选请求键');
  expect(()=>ledger.execute(x.source,{...x.req,edits:[{...x.edits[0],text:'different benign intent text'}]})).toThrow('原候选请求键');
  expect(normal.createCalls).toBe(0);expect(normal.observeCalls).toBe(0);expect(x.counts()).toMatchObject({intent:1,physical:0,done:0,workspaces:0,provenance:0});
  expect(x.managedRefs()).toBe('');expect(readdirSync(x.home)).toEqual([]);expect(x.rootBefore()).toEqual(x.original);
  record(x.f.root,'software-unknown-before-physical',{unknown,counts:x.counts(),events:originalLedger(x),physicalPaths:readdirSync(x.home),createCallsAfterLoss:normal.createCalls});
 });

 it('software: loss immediately after actual persisted physical identities and before checkout cannot adopt unfinished worktree or repeat effect',()=>{
  const x=candidateFixture(),normal=new ObservedWorktree(x.home,x.snapshots);
  class InterruptedAfterPhysical extends BotProjectTextWorktree{
   override create(raw:Parameters<BotProjectTextWorktree['create']>[0],id:string,edits:unknown,before:()=>void,physical?:Parameters<BotProjectTextWorktree['create']>[4]){
    return super.create(raw,id,edits,before,p=>{physical?.(p);throw Error('Controlled interruption just after original physical receipt, before checkout/commit');});
   }
  }
  expect(()=>x.ledger(new InterruptedAfterPhysical(x.home,x.snapshots)).execute(x.source,x.req)).toThrow('Controlled interruption just after original physical receipt');
  const events=originalLedger(x),id=JSON.parse(events.find(v=>v.kind==='project-text-candidate-intent')!.payload_json).id;
  const ledger=x.ledger(normal),unknown=ledger.receipt(x.source,x.query);
  expect(unknown).toEqual({state:'unknown',intentId:id});
  expect(x.counts()).toMatchObject({intent:1,physical:1,done:0,workspaces:0,provenance:0});
  expect(readdirSync(x.home).sort()).toEqual([id,id+'.checkout'].sort());
  expect(x.git(join(x.home,id),'rev-parse','HEAD')).toBe(x.base);
  const original=postFiles(x);expect(ledger.execute(x.source,x.req)).toEqual(unknown);expect(ledger.receipt(x.source,x.query)).toEqual(unknown);
  expect(normal.createCalls).toBe(0);expect(normal.observeCalls).toBe(3);expect(postFiles(x)).toEqual(original);expect(x.rootBefore()).toEqual(x.original);
  record(x.f.root,'software-interrupted-physical',{unknown,counts:x.counts(),originalEvents:events,afterRead:original,observerCalls:normal.observeCalls,noCreateCalls:true});
 });

 it('software: benign checkout config drift during approved guard refuses a new write and leaves original request UNKNOWN',()=>{
  const x=candidateFixture(),w=new ObservedWorktree(x.home,x.snapshots);
  // Directly exercise primitive guard using a harmless local user
  // name edit after its read-only preflight, before first worktree write.
  const old=x.git(x.repo,'config','user.name'),id=randomUUID();let called=0;
  expect(()=>w.create(x.grant,id,x.edits,()=>{if(++called===1)x.git(x.repo,'config','user.name','Independent fixture name changed during preflight');})).toThrow(/原候选授权目录或 Git 配置已变化/);
  expect(called).toBe(1);expect(readdirSync(x.home)).toEqual([]);expect(x.managedRefs()).toBe('');
  x.git(x.repo,'config','user.name',old);expect(x.git(x.repo,'rev-parse','HEAD')).toBe(x.original.head);expect(x.git(x.repo,'status','--porcelain=v1','--untracked-files=all')).toBe(x.original.status);
  record(x.f.root,'software-config-drift',{called,createCalls:w.createCalls,managedRefs:x.managedRefs(),head:x.original.head,fixtureMutationOnly:true});
 });

 it('native: actual isolated Git two exact text replacements with dirty original preserved, one real M14 receipt, repeated keys are read-only and drift refuses',()=>{
  const x=candidateFixture(),w=new ObservedWorktree(x.home,x.snapshots),ledger=x.ledger(w);
  const created=ledger.execute(x.source,x.req);expect(created.state).toBe('completed');if(created.state!=='completed')throw Error('missing real candidate');
  const r=created.candidate,proof=checkCandidate(x,r);expect(x.counts()).toEqual({intent:1,physical:1,done:1,workspaces:1,provenance:1,m14Attempts:1});
  const first=postFiles(x);
  expect(ledger.receipt(x.source,x.query)).toEqual(created);expect(ledger.execute(x.source,{...x.req,edits:[...x.edits].reverse()})).toEqual(created);
  expect(w.createCalls).toBe(1);expect(w.observeCalls).toBe(0);expect(postFiles(x)).toEqual(first);
  expect(()=>ledger.execute(x.source,{...x.req,clientRequestId:'wrong-independent-key'})).toThrow('原候选请求键');
  expect(()=>ledger.execute(x.source,{...x.req,edits:x.edits.map(e=>({...e,text:e.text+'different inert version\n'}))})).toThrow('原候选请求键');
  const newer={...x.grant,snapshot:x.capture()};expect(newer.snapshot.commit).toBe(x.original.head);expect(newer.snapshot.commit).not.toBe(x.base);
  x.setGrant(newer);expect(()=>ledger.receipt(x.source,x.query)).toThrow('原候选请求的实际归属或摘要不符');x.setGrant(x.grant);
  expect(postFiles(x)).toEqual(first);
  // Harmless physical drift in this private candidate: no automatic
  // repair, no new branch. Restore the original bytes exactly afterwards.
  const file=join(r.worktree.path,x.edits[0].path),original=readFileSync(file);writeFileSync(file,'Controlled later inert text\n');
  try{expect(()=>ledger.receipt(x.source,x.query)).toThrow();expect(()=>ledger.execute(x.source,x.req)).toThrow();expect(w.createCalls).toBe(1);}
  finally{writeFileSync(file,original);}
  expect(ledger.receipt(x.source,x.query)).toEqual(created);
  // Missing original checkout authority is a read-only rejection;
  // never reconstruct an object with the same name.
  const authorityHeld=r.checkoutAuthority.path+'.held';
  renameSync(r.checkoutAuthority.path,authorityHeld);
  try{expect(()=>ledger.receipt(x.source,x.query)).toThrow();expect(w.createCalls).toBe(1);}
  finally{renameSync(authorityHeld,r.checkoutAuthority.path);}
  expect(ledger.receipt(x.source,x.query)).toEqual(created);expect(x.counts()).toEqual(first.counts);expect(x.rootBefore()).toEqual(x.original);
  // This is a fixed benign OS policy probe, no model/shell command. Invoke
  // the exact production policy and the same fixed Git checkout-index
  // against an excluded sibling inside THIS synthetic private root. It
  // must refuse writing the inert files; no network/external target used.
  const witnessBefore=treeFiles(x.witness),confined=spawnSync('/usr/bin/sandbox-exec',
   ['-D','PROJECT_ROOT='+r.worktree.path,'-D','RECOVERY_ROOT='+r.checkoutAuthority.path,'-p',PROJECT_TEXT_CHECKOUT_PROFILE,
    '/usr/bin/git','-C',r.checkoutAuthority.path,'-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false','-c','protocol.allow=never',
    '--git-dir='+r.checkoutAuthority.path,'--work-tree='+x.witness,'checkout-index','--all'],
   {env:ordinaryEnv(x.f.root),encoding:'utf8',timeout:10000,maxBuffer:1024*1024});
  expect(confined.error).toBeUndefined();expect(confined.status).not.toBe(0);expect(treeFiles(x.witness)).toEqual(witnessBefore);
  // Ensure this is file write denial, not merely nested sandbox failure.
  expect(confined.stderr).not.toContain('sandbox_apply');expect(confined.stderr).toMatch(/Operation not permitted|Permission denied|unable to create|cannot create/i);
  const gitWitness={code:confined.status,signal:confined.signal,stdout:confined.stdout,stderr:confined.stderr,profileSha256:sha(PROJECT_TEXT_CHECKOUT_PROFILE),witnessBefore,witnessAfter:treeFiles(x.witness)};
  expect(x.git(r.worktree.path,'rev-parse','HEAD')).toBe(r.commit);expect(x.rootBefore()).toEqual(x.original);
  expect(ledger.receipt(x.source,x.query)).toEqual(created);
  // Existing native-cwd artifact authority is not wired to this host-only
  // carrier; fail closed rather than mark actual author proof/self-test.
  const active=x.f.attempts.verifyActor(x.source,x.attempt.id,'create-project-candidate');
  expect(()=>new M14GitArtifactAuthority(x.f.store,'/usr/bin/git').verifyGit(active.actor,active.row,{workspaceId:r.intentId,commitSha:r.commit})).toThrow('物理身份不符');
  record(x.f.root,'native-direct',{candidate:created,proof,counts:x.counts(),createCalls:w.createCalls,observeCalls:w.observeCalls,verifyCalls:w.verifyCalls,authorityChecks:x.checks(),rawEvents:originalLedger(x),differentFrozenGrantDenied:true,candidateDriftAndOriginalRecovery:true,fixedGitOutsideAllowedSiblingProbe:gitWitness,actualNativeAuthorArtifactAuthority:'not wired; actual controlled carrier cwd remains private and old native verifier rejects'});
 },60000);

 it('native: lost response after real confined checkout/commit only observes original physical candidate before unique M14 provenance completion',()=>{
  const x=candidateFixture({advanced:true}),normal=new ObservedWorktree(x.home,x.snapshots);
  class LostResponse extends ObservedWorktree{
   retained?:ProjectTextCandidate;
   override create(...args:Parameters<BotProjectTextWorktree['create']>):never{this.retained=super.create(...args);throw Error('Controlled response lost after actual original commit');}
  }
  const lost=new LostResponse(x.home,x.snapshots);
  expect(()=>x.ledger(lost).execute(x.source,x.req)).toThrow('Controlled response lost after actual original commit');
  expect(lost.createCalls).toBe(1);expect(lost.retained).toBeTruthy();const r=lost.retained!;
  expect(x.counts()).toEqual({intent:1,physical:1,done:0,workspaces:0,provenance:0,m14Attempts:1});expect(x.git(r.worktree.path,'rev-parse','HEAD')).toBe(r.commit);
  const before=postFiles(x),l=x.ledger(normal),recovered=l.receipt(x.source,x.query);expect(recovered).toEqual({state:'completed',intentId:r.intentId,candidate:r});
  expect(normal.createCalls).toBe(0);expect(normal.observeCalls).toBe(1);expect(x.counts()).toEqual({intent:1,physical:1,done:1,workspaces:1,provenance:1,m14Attempts:1});
  expect(treeFiles(x.home)).toEqual(before.candidateTree);expect(x.managedRefs()).toBe(before.refs);expect(x.rootBefore()).toEqual(x.original);
  const p=checkCandidate(x,r),after=postFiles(x);
  expect(l.execute(x.source,x.req)).toEqual(recovered);expect(l.receipt(x.source,x.query)).toEqual(recovered);expect(normal.createCalls).toBe(0);expect(postFiles(x)).toEqual(after);
  // Same physical original, no replacement native process or current party:
  // actual original turn becomes UNKNOWN; observing candidate does not
  // manufacture resumable native history or authorize another effect.
  const nodeBefore=x.f.plans.hostNode(x.f.runId,'one').node.row;
  x.f.store.endTurn(x.source.turnId,'unknown');const unknown=x.f.attempts.settleTerminal(x.attempt.id);
  expect(unknown.state).toBe('unknown');const unknownNode=x.f.plans.hostNode(x.f.runId,'one').node.row;
  for(let i=0;i<3;i++){expect(x.f.attempts.settleTerminal(x.attempt.id)).toEqual(unknown);expect(x.f.attempts.reconcileDelegation(x.attempt.id)).toEqual(unknown);}
  expect(x.f.plans.hostNode(x.f.runId,'one').node.row).toEqual(unknownNode);
  expect(()=>l.receipt(x.source,x.query)).toThrow();expect(()=>l.execute(x.source,x.req)).toThrow();expect(normal.createCalls).toBe(0);
  expect(x.counts()).toEqual(after.counts);expect(x.managedRefs()).toBe(after.refs);expect(treeFiles(x.home)).toEqual(after.candidateTree);
  record(x.f.root,'native-lost-response',{expectedOriginal:r,beforeLostObservation:before,afterRecovery:after,proof:p,createCallsAfterLoss:0,observationCalls:normal.observeCalls,oldCurrentBefore:nodeBefore,unknownNode,finalUnknownNode:x.f.plans.hostNode(x.f.runId,'one').node.row,unknown,staleTurnDenied:true,noActualNativeResume:true});
 },60000);
});
