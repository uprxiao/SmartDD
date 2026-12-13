import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,readdirSync,lstatSync } from 'node:fs';
import {execFileSync} from 'node:child_process';
import { join,relative,isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import { afterEach,describe,expect,it } from 'vitest';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore } from '../agent/agent-store';
import {GitWorkspaces,runWorkspaceCommand} from '../agent/git-workspaces';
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
import {botDocumentLinks,renderBotDocument} from '@shared/bot-document-links';
import { AgentTaskService } from '../agent/agent-task-service';
import { AgentRunService } from '../agent/agent-run-service';
import { DirectoryQueue,directoryIdentity } from '../agent/directory-queue';
import {botAdmissionRequestSchema,type BotBudgetUsageProof,type BotAdmissionProof} from '@shared/bot-admission';
import { markdownTemplate } from './work-markdown';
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
const own=realpathSync(process.env.WY_DEV21_ROOT!);
if(own!=='/private/tmp/willyou-b034-objects.lNHCXUFP')throw Error('exact new private fixture root required');
const privateRoot=join(own,'userData'),home=join(own,'home'),hooks=join(own,'empty-git-hooks');
const preparedSourceSha=process.env.WY_B034_FROZEN_SOURCE_SHA256;
if(!preparedSourceSha||!/^[a-f0-9]{64}$/.test(preparedSourceSha))throw Error('exact frozen source digest required');
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const inside=(r:string,p:string)=>{const x=relative(r,p);return !isAbsolute(x)&&x!=='..'&&!x.startsWith('../')};
const gitEnv={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_SYSTEM:'/dev/null',GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'',GIT_CONFIG_COUNT:'0'};
function git(cwd:string,...args:string[]){if(!inside(own,realpathSync(cwd)))throw Error('private Git only');return execFileSync('/usr/bin/git',args,{cwd,env:gitEnv,encoding:'utf8',timeout:15000,maxBuffer:8*1024*1024}).trim();}
function fixture({unconfirmed=false,officialMethod=false,shared}:{unconfirmed?:boolean;officialMethod?:boolean;shared?:any}={}){
  const root=privateRoot,dir=join(root,'project-P1'),otherDir=join(root,'project-P2');
  const projectId=shared?.scope.projectId??randomUUID(),otherProjectId=shared?.other.projectId??randomUUID(),dirId=shared?.work.directoryId??randomUUID(),otherDirId=shared?.otherDirId??randomUUID();
  if(!shared){if(existsSync(root)||!existsSync(home)||!existsSync(hooks))throw Error('new actual physical private root only');mkdirSync(root,{mode:0o700});mkdirSync(dir);mkdirSync(otherDir);}
  const db:Database.Database=shared?.db??new Database(join(root,'smartdd.db'));
  if(!shared){dbs.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
    const project=db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)');project.run(projectId,'B034 Git 原封存项目 P1',1,2);project.run(otherProjectId,'B034 Git 独立项目 P2',1,2);
    db.exec("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','No real model — controlled native fixture','codex',1,2),('wrong-profile','Other controlled fixture','codex',1,2);");
    const d=db.prepare('INSERT INTO project_dirs(id,project_id,path,label,is_default,created_at,updated_at) VALUES(?,?,?,?,?,?,?)');d.run(dirId,projectId,dir,'原私有 Git 主目录',1,1,2);d.run(otherDirId,otherProjectId,otherDir,'第二独立项目目录',1,1,2);
  }
  const methodStore=shared?.methodStore??(officialMethod?new OfficialBotMethods(db,root):undefined);if(!shared)methodStore?.install();
  const time=()=>timestamp,works:BotWorkService=shared?.works??new BotWorkService(db,join(root,'bot-work-content'),{now:time,monotonic:()=>1000000});
  const bots=new BotConfigurationService(db,join(root,'bot-content'),{now:time,officialMethodAvailable:id=>methodStore?.status(id)?.available===true});
  const teams:BotTeamService=shared?.teams??new BotTeamService(bots,time,undefined,works.clock);
  const configuration:BotConfigInput={name:'Fixture',description:'Synthetic model fixture only',avatar:{kind:'initials',color:'#cccccc'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'profile',model:'sample',effort:'high'},skills:[],soul:'仅已确认目标',scope:'仅已授权输入',sop:'按证据核验'};
  let team:ReturnType<BotTeamService['getTeam']>,other:ReturnType<BotTeamService['getTeam']>;
  if(shared){team=teams.getTeam({projectId,teamId:shared.team.id});other=teams.getTeam({projectId:otherProjectId,teamId:shared.other.id});}
  else{
    const templates=['lead','author','reviewer','tester'].map(roleKey=>bots.createTemplate({config:{...configuration,name:'本地夹具 '+roleKey,roleKeys:[roleKey],skills:roleKey==='author'&&methodStore?['grilling','code-review'].map(key=>({kind:'catalog' as const,capabilityId:methodStore.officialId(key)})):[]}}));
    const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
    team=teams.createTeam({projectId,name:'B034 Git 原工作团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
    other=teams.createTeam({projectId:otherProjectId,name:'B034 Git 第二独立团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  }
  const member=(role:string)=>{const m=team.members.find(m=>m.revision.config.roleKeys.includes(role));if(!m)throw Error('member missing');return m;};
  const leader=member('lead'),author=member('author'),reviewer=member('reviewer'),tester=member('tester');
  const draft=works.createDraft({projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:dirId,
    requirement:{title:shared?'B034 已撤权 Work B':'B034 历史成果 Work A',markdown:'# Goal\nA: fixed behavior.\nAcceptance: clear evidence.',workTypeId:null,
      acceptanceCriteria:[{id:'AC1',description:'准确目标'},{id:'AC2',description:'可检查的结果'}],attachments:[]}});
  const scope={workId:draft.id,projectId:draft.projectId,teamId:draft.teamId};
  const originScope={...scope,origin:draft.origin};
  const work=unconfirmed?draft:works.confirmRequirement({...originScope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
  const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')});
  const current={active:true};
  // Actual M14 SQLite interfaces and explicit synthetic current-native proof;
  // no CLI/model is launched and no real ACL is claimed by this fixture.
  const actors=new BotActorService(works,teams,()=>current.active,time),plans=new BotPlanService(works,teams,actors,time,methodStore);
  function live(member:Member,profileId='profile',parentTaskId?:string,existingTaskId?:string,actualCwd=dir){
    const taskId=existingTaskId??store.createTask({projectId,dirId,cwd:actualCwd,title:'Synthetic M14 actor '+member.id,...(parentTaskId?{parentTaskId}:{}),selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
    const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:join(root,'fixture-state'),cwd_identity:actualCwd});
    store.confirmNative(bindingId,'fixture-session-'+taskId);
    const runId=randomUUID(),generation=store.nextGeneration(bindingId);
    store.insertRun({runId,taskId,projectId,driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'fixture-only',pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
    store.attachRunProcess(runId,taskId,process.pid,null); // synthetic fixture row, no OS process control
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
  return {methodStore,root,dir,otherDir,otherDirId,projectId,otherProjectId,dirId,db,works,teams,team,other,leader,author,reviewer,tester,scope,originScope,work,store,current,actors,plans,source,actor,binding,live,task,ticket,doc,submit,replicaLaunch,launchInput,accept,count};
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
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,deferredFlow=false,shared}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;deferredFlow?:boolean;shared?:any}={}){
  const f=fixture({officialMethod,shared});
  if(withReview)f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,
    config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const methodId=f.methodStore?.officialId('grilling'),method=methodId&&f.methodStore?.status(methodId);
  const gitAccess={mode:'write' as const,policyRef:'fixture-git-scope',workspace:'isolated-worktree' as const,paths:[{path:'local.txt',operation:'write' as const}]};
  const author=f.task('one',f.author,{...(methodId&&method?{methods:[{capabilityId:methodId,packageDigest:method.packageDigest,reason:'Exact selected method'}]}:{}),...(gitFlow?{access:gitAccess,outputs:[output('out','document',{kind:'implementation',version:1})]}:{})}),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
    inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
    outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:[{key:'check',criterionIds:[],expected:'actual review report evidence'}]});
  const after=f.task('after',f.tester,{dependsOn:gitFlow?[{itemId:'one'},{itemId:'review'}]:[{itemId:'one'}],inputs:gitFlow?[{kind:'output',source:{node:{itemId:'review'},outputKey:'report'},artifactType:'review-report',versionPolicy:'current'}]:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],...(gitFlow?{access:gitAccess}: {})});
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id},target={node:{itemId:'one'},outputKey:'out'};
  const checked=f.submit(deferredFlow?deferredPlan(f).document:f.doc(withReview?[author,review,after]:[author],{delivery:[{node:{itemId:withReview?'after':'one'},outputKey:'out'}],
    checks:withReview?[{binding,target,reviewer:{itemId:'review'},dimensions:['技术','业务']}]:[]}));
  expect(checked.state).toBe('validated');
  const run=f.accept(checked),runId=String(run.run?.id);
  expect(run.state).toBe('accepted');
  // Explicit synthetic continuation/drain/admission inputs for this host
  // U/I unit. No real driver, process, account or ACL is asserted.
  f.db.prepare("UPDATE bot_work_runs SET state='running' WHERE id=?").run(runId);
  const content=new BotContentStore(f.db,join(f.root,'bot-work-content'),()=>timestamp);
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
  const evidence=new BotEvidenceService(attempts,repo,{
    resolve:(_actor,_attempt,operationRef)=>{const p=proofs.get(operationRef);if(!p)throw Error('no fixture original');return p;},
    verifyRetained:(_source,_attempt,proof)=>authority.retained&&[...proofs.values()].some(p=>botCanonicalDigest(p)===botCanonicalDigest(proof)),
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
  async function childFor(attemptId:string,member:Member,previous?:Child,prepareChild?:(id:string)=>Promise<string>):Promise<Child>{
    const row=attempts.row(attemptId),issued=attempts.beginDispatch(f.source,attemptId);
    expect(issued.mayIssueNative).toBe(true);expect(attempts.beginDispatch(f.source,attemptId).mayIssueNative).toBe(false);
    let child:Child;
    if(previous){
      const accepted=f.store.acceptTurn({taskId:previous.taskId,clientInputId:'fixture-rework-'+randomUUID(),text:'Current authorized rework',sourceKind:'delegation'});
      f.store.dispatchTurn(accepted.turn.turn_id,previous.runId);f.store.startTurn(accepted.turn.turn_id,'fixture-native-'+randomUUID());
      child={...previous,turnId:accepted.turn.turn_id,agentAttemptId:randomUUID(),ordinal:previous.ordinal+1};
      expect(row.previous_attempt_id).not.toBeNull();
    }else{
      let live:ReturnType<typeof f.live>;
      if(prepareChild){
        const id=f.store.createTask({projectId:f.projectId,dirId:f.dirId,cwd:f.dir,title:'Controlled local M14 Git author',parentTaskId:f.actor.taskId,selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}});
        const actualCwd=await prepareChild(id);
        // Same persisted association as production DelegationService after
        // actual GitWorkspaces.create. Synthetic native carrier is not run.
        expect(f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(actualCwd,id).changes).toBe(1);
        live=f.live(member,'profile',f.actor.taskId,id,actualCwd);
      }else live=f.live(member,'profile',f.actor.taskId);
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
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome};
}

it('DEV21 E precondition — actual independent local Git worktrees and immutable artifact versions, all native rows controlled and drained',async()=>{
  const f=executionFixture({gitFlow:true}),baseBytes='B034 GIT EXACT ORIGINAL BASE\n'+Array.from({length:16},(_,i)=>'Unchanged local context '+(i+1)+'\n').join('');
  git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Formal local QA');git(f.dir,'config','user.email','qa-fixture@example.invalid');git(f.dir,'config','core.hooksPath',hooks);git(f.dir,'config','commit.gpgsign','false');
  expect(git(f.dir,'remote')).toBe('');writeFileSync(join(f.dir,'local.txt'),baseBytes);git(f.dir,'add','--','local.txt');git(f.dir,'commit','-m','isolated original base');const base=git(f.dir,'rev-parse','HEAD');
  const commands:unknown[]=[],mkGit=(x:typeof f)=>new GitWorkspaces({store:x.store,home,command:async(cwd,command,args,ms,options)=>{
    expect(command).toBe('git');expect(inside(own,realpathSync(cwd))).toBe(true);
    expect(['rev-parse','show-ref','check-ref-format','worktree','ls-files','status','rev-list','diff'].includes(args[0])||JSON.stringify(args)===JSON.stringify(['--no-optional-locks','status','--porcelain=v1','-uall'])).toBe(true);
    if(args[0]==='worktree'){expect(args.slice(0,3)).toEqual(['worktree','add','-b']);expect(inside(join(home,'.willyou/worktrees'),args[4])).toBe(true);expect(args[5]).toBe(base);}
    const res=await runWorkspaceCommand(cwd,'/usr/bin/git',args,ms,options);commands.push({cwd,args,result:res});return res;
  }});
  const artifactAuthority=new M14GitArtifactAuthority(f.store);
  function submissions(x:typeof f){const guard=new M14GitInputAuthority({store:x.store,attempts:x.attempts,artifacts:x.repo,plans:x.plans});x.attempts.attachGitInputs(guard);
    const s=new BotArtifactService(x.attempts,x.repo,new M14GitArtifactAuthority(x.store),()=>timestamp);s.attachGitInputs((row,proof)=>guard.verifyCandidate(row,proof));return s;}
  const authorA=submissions(f),workspaceA=mkGit(f),first=f.reserve('one');
  const child=await f.childFor(first.id,f.author,undefined,async id=>{
    const p=await workspaceA.create({parentTaskId:f.actor.taskId,childTaskId:id,projectId:f.projectId,projectName:'git-p1',title:'A-version-author',cwd:f.dir,expectedBranch:'main',expectedRoot:f.dir,baseCommit:base});
    expect(p?.workspace.state).toBe('ready');expect(JSON.parse(p!.workspace.deps_result!).state).toBe('skipped');return p!.cwd;
  });
  const wa=workspaceA.workspace(child.taskId)!;expect(wa.state).toBe('ready');const tree=realpathSync(wa.path);expect(git(tree,'rev-parse','HEAD')).toBe(base);
  const version=async(x:typeof f,s:BotArtifactService,w:GitWorkspaces,a:any,c:any,number:number,kind:string,startHead:string)=>{
    const registered=w.workspace(c.taskId)!;const wt=realpathSync(registered.path),marker='B034 '+kind+' SEALED GIT V'+number+' EXACT ORIGINAL',bytes=marker+'\n'+baseBytes.split('\n').slice(1).join('\n');
    writeFileSync(join(wt,'local.txt'),bytes);
    // Simulate the already-authorized local author action before submitting
    // the candidate. Finalize must observe a clean committed version.
    git(wt,'add','--','local.txt');git(wt,'commit','-m','private author sealed '+kind+' V'+number);
    const authored=git(wt,'rev-parse','HEAD');
    const range=await w.finalize(c.taskId,c.agentAttemptId,'sealed '+kind+' V'+number,startHead);
    expect(git(wt,'rev-parse','HEAD')).toBe(authored);
    expect(range?.base).toBe(startHead);expect(git(wt,'status','--porcelain')).toBe('');expect(range?.commits.length).toBe(1);const commit=git(wt,'rev-parse','HEAD');expect(range?.head).toBe(commit);
    const stored=x.db.prepare('SELECT commit_range FROM agent_delegation_attempts WHERE attempt_id=?').pluck().get(c.agentAttemptId);
    expect(typeof stored).toBe('string');const provenance=JSON.parse(String(stored));
    expect(provenance).toEqual(range);expect(provenance.commits).toEqual([authored]);
    expect(x.db.prepare('SELECT count(*) FROM agent_commit_provenance WHERE commit_sha=?').pluck().get(authored)).toBe(0);
    const sections=x.sections('implementation');sections.baseline=marker+' — base '+base+' / exact commit '+commit+'\n';sections.changes='独立原文件 local.txt · '+marker+'\n';
    const artifact=s.submit(x.source(c),{attemptId:a.id,clientRequestId:'immutable-'+kind+'-V'+number,outputKey:'out',sections,gitCandidate:{workspaceId:registered.workspace_id,commitSha:commit}});
    expect(artifact.ref.ordinal).toBe(number);expect(artifact.gitProof).toMatchObject({workspaceId:registered.workspace_id,baseCommit:base,commitSha:commit});expect(sha(artifact.markdown)).toBe(artifact.ref.digest);
    const raw=execFileSync('/usr/bin/git',['show',commit+':local.txt'],{cwd:wt,env:gitEnv});expect(raw).toEqual(Buffer.from(bytes));
    return {artifact,marker,bytes,fileHash:sha(raw),base,commit,range,provenance,workspace:registered};
  };
  const v1=await version(f,authorA,workspaceA,first,child,1,'A',base);
  f.record(first.id,child,[{kind:'author-self-test',key:'check',target:v1.artifact.ref,status:'pass',changeFact:null,detail:'Controlled author prerequisite evidence only'},{kind:'change-fact',key:'update',target:v1.artifact.ref,status:'pass',changeFact:'update',detail:'Actual local Git commit'}]);
  f.finish(first.id,child);const review=f.reserve('review'),reviewer=await f.childFor(review.id,f.reviewer),report=f.publish(review.id,reviewer,'report','review');
  f.validation(review.id,reviewer,report.ref);f.reviewOutcome(review.id,reviewer,v1.artifact.ref,report.ref,'FAIL');f.finish(review.id,reviewer);expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');
  const second=f.attempts.reserveReattempt({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},f.input('one','Controlled reviewed exact V2 fixture'),first.id,'business-rework'),again=await f.childFor(second.id,f.author,child),v2=await version(f,authorA,workspaceA,second,again,2,'A',v1.commit);
  expect(v1.artifact.ref.artifactId).toBe(v2.artifact.ref.artifactId);expect(v1.commit).not.toBe(v2.commit);expect(v1.fileHash).not.toBe(v2.fileHash);expect(f.repo.exact(f.runId,v1.artifact.ref).current).toBe(false);
  f.record(second.id,again,[{kind:'author-self-test',key:'check',target:v2.artifact.ref,status:'pass',changeFact:null,detail:'Controlled exact V2 prerequisite only'},{kind:'change-fact',key:'update',target:v2.artifact.ref,status:'pass',changeFact:'update',detail:'Actual local Git commit'}]);
  f.finish(second.id,again);
  // Independent Work B with own real workspace, sealed artifact and explicit PRODUCT owner revocation.
  const B=executionFixture({gitFlow:true,shared:f}),submitB=submissions(B),workspaceB=mkGit(B),bFirst=B.reserve('one');
  const bChild=await B.childFor(bFirst.id,B.author,undefined,async id=>{const p=await workspaceB.create({parentTaskId:B.actor.taskId,childTaskId:id,projectId:B.projectId,projectName:'git-p1',title:'B-independent-author',cwd:B.dir,expectedBranch:'main',expectedRoot:B.dir,baseCommit:base});expect(p?.workspace.state).toBe('ready');return p!.cwd;});
  const b1=await version(B,submitB,workspaceB,bFirst,bChild,1,'B',base);
  B.record(bFirst.id,bChild,[{kind:'author-self-test',key:'check',target:b1.artifact.ref,status:'pass',changeFact:null,detail:'Controlled prerequisite only'},{kind:'change-fact',key:'update',target:b1.artifact.ref,status:'pass',changeFact:'update',detail:'Actual separate Git commit'}]);B.finish(bFirst.id,bChild);B.actors.revoke(bChild.taskId);
  expect(f.db.prepare('SELECT state FROM bot_work_actor_bindings WHERE task_id=?').pluck().get(bChild.taskId)).toBe('revoked');
  // Today's mutable worktree HEAD and main same-name bytes MUST differ from both sealed revisions.
  const laterBytes='B034 UNSEALED TODAY WORKTREE HEAD — NOT V1 OR V2\n',mainBytes='B034 LIVE MAIN SAME NAME — NOT SEALED\n',otherBytes='B034 P2 SAME NAME — FOREIGN\n';
  writeFileSync(join(tree,'local.txt'),laterBytes);git(tree,'add','--','local.txt');git(tree,'commit','-m','private unsealed later HEAD');const later=git(tree,'rev-parse','HEAD');
  writeFileSync(join(f.dir,'local.txt'),mainBytes);writeFileSync(join(f.otherDir,'local.txt'),otherBytes);
  expect(new Set([sha(baseBytes),v1.fileHash,v2.fileHash,sha(mainBytes),sha(laterBytes),b1.fileHash,sha(otherBytes)]).size).toBe(7);
  const C=f.works.createDraft({projectId:f.otherProjectId,teamId:f.other.id,origin:{kind:'group',groupId:f.other.groupId},directoryId:f.otherDirId,clientRequestId:randomUUID(),requirement:{title:'B034 跨项目 Work C',markdown:'# Independent project\n\n[原另一项目文件](local.txt)',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'Independent project; no model action'}],attachments:[]}});
  const c=f.works.confirmRequirement({projectId:C.projectId,teamId:C.teamId,workId:C.id,origin:C.origin,revisionId:C.requirement.id,contentDigest:C.requirement.digest});expect(c.state).toBe('confirmed');expect(c.run).toBeNull();
  // Controlled native carrier rows are ONLY a fixture prerequisite. Close each
  // exact synthetic run and active turn through AgentStore before real App.
  const open=f.db.prepare("SELECT turn_id FROM agent_turns WHERE status IN ('dispatching','started')").all() as {turn_id:string}[];
  for(const t of open)f.store.endTurn(t.turn_id,'completed');
  const active=f.db.prepare("SELECT run_id,task_id FROM capability_runs WHERE state IN ('preparing','prepared','active','stopping')").all() as {run_id:string,task_id:string}[];
  for(const r of active)f.store.finishRun(r.run_id,r.task_id,'stopped',null);
  f.current.active=false;B.current.active=false;
  function pause(x:typeof f){const queue=new DirectoryQueue(x.store),budget=new BotBudgetService(x.works),admission=new BotAdmissionService(x.store,queue,x.actors,x.plans,x.attempts,x.quality,budget,'controlled-fixture-closed');
    const control=new BotWorkControl(x.works,x.plans,admission,x.quality,undefined,()=>timestamp),r=x.plans.hostRun(x.runId).run;
    const receipt=control.decide({projectId:x.projectId,teamId:x.team.id,workId:x.work.id,workRunId:x.runId,clientRequestId:randomUUID(),expectedVersion:r.version,action:'pause',reason:'E fixture closed: no model, no active or resumed task. Only read sealed history.'});expect(receipt.state).toBe('paused');return receipt;}
  const pauses=[pause(f),pause(B)];
  // Close only the synthetic fixture carriers left as 'running' by DEV22 setup.
  // There is no live turn/child. This is staged test data to avoid an unrelated
  // native quit confirmation, not a finding about delivery or the product UI.
  const carriers=f.db.prepare("SELECT d.delegation_id, d.child_task_id, r.owner_instance_id, r.ended_at FROM agent_delegations d JOIN capability_runs r ON r.task_id=d.child_task_id WHERE d.delivery_state='running'").all() as {delegation_id:string,child_task_id:string,owner_instance_id:string,ended_at:string|null}[];
  expect(carriers).toHaveLength(3);
  for(const carrier of carriers){
    expect(carrier.owner_instance_id).toBe('fixture-only');expect(carrier.ended_at).not.toBeNull();
    expect(f.db.prepare("UPDATE agent_delegations SET delivery_state='canceled' WHERE delegation_id=? AND child_task_id=? AND delivery_state='running'").run(carrier.delegation_id,carrier.child_task_id).changes).toBe(1);
  }
  expect(f.db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()).toBe(0);
  const mkScope=(x:typeof f)=>({projectId:x.projectId,teamId:x.team.id,workId:x.work.id,workRunId:x.runId});
  const diff=new TurnDiffs({store:f.store,storage:join(f.root,'unused-diff-storage'),changed:()=>{throw Error('Historical read must not create turn diff');},execute:job=>runDiffJob(job)}),service=new BotArtifactDiffService(f.plans,f.repo,artifactAuthority,diff);
  const reads=[];try{for(const v of [v1,v2]){const request={scope:mkScope(f),ref:v.artifact.ref};const files=await service.files({...request,offset:0});expect(files).toMatchObject({files:[{path:'local.txt',added:1,removed:1,binary:false}],total:1});const patch=await service.patch({...request,path:'local.txt'});expect(patch).toMatchObject({beforeText:baseBytes,afterText:v.bytes,patch:expect.stringContaining('+'+v.marker)});expect(patch.patch).not.toContain(laterBytes.trim());expect(patch.patch).not.toContain(mainBytes.trim());reads.push({request,files,patch});}
    await expect(service.files({scope:mkScope(B),ref:b1.artifact.ref,offset:0})).rejects.toThrow('授权已失效');
    await expect(service.files({scope:mkScope(B),ref:v2.artifact.ref,offset:0})).rejects.toThrow();
  }finally{await diff.close();}
  const tables=['tasks','agent_tasks','agent_workspaces','agent_intents','agent_commit_provenance','agent_delegation_attempts','bot_works','bot_work_runs','bot_artifact_versions','bot_artifacts','bot_execution_attempts','capability_runs','agent_turns','agent_requests','bot_admissions','bot_group_question_admissions','ai_profiles','ai_providers','app_secrets','application_connections','application_invocations','plugin_ui_reads','plugin_write_approvals','agent_turn_changes'];
  const counts=Object.fromEntries(tables.map(t=>[t,Number(f.db.prepare('SELECT count(*) FROM '+t).pluck().get())]));
  expect(counts.bot_works).toBe(3);expect(counts.bot_work_runs).toBe(2);expect(counts.agent_workspaces).toBe(2);expect(counts.agent_commit_provenance).toBe(0);expect(f.db.prepare('SELECT count(*) FROM agent_delegation_attempts WHERE commit_range IS NOT NULL').pluck().get()).toBe(3);expect(counts.agent_turn_changes).toBe(0);
  for(const k of ['ai_providers','app_secrets','application_connections','application_invocations','plugin_ui_reads','plugin_write_approvals','bot_admissions','bot_group_question_admissions','agent_requests'])expect(counts[k]).toBe(0);
  expect(Number(f.db.prepare("SELECT count(*) FROM capability_runs WHERE state IN ('preparing','prepared','active','stopping') OR ended_at IS NULL").pluck().get())).toBe(0);expect(Number(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('queued','dispatching','started','unknown')").pluck().get())).toBe(0);
  expect(f.db.pragma('foreign_key_check')).toEqual([]);expect(git(f.dir,'remote')).toBe('');expect(git(tree,'rev-parse','HEAD')).toBe(later);
  const shape=(x:typeof f)=>({scope:mkScope(x),workId:x.work.id,projectId:x.projectId,teamName:x.team.name,teamId:x.team.id,dirId:x.dirId,root:x.dir,title:x.work.requirement.title});
  const contentRoot=join(f.root,'bot-work-content','objects'),contentFile=(v:typeof v1)=>{const matches=readdirSync(contentRoot).map(n=>join(contentRoot,n,v.artifact.content.id)).filter(existsSync);expect(matches.length).toBe(1);expect(sha(readFileSync(matches[0]))).toBe(v.artifact.ref.digest);return matches[0];};
  const evidence={sourceManifestSHA256:preparedSourceSha,privateData:realpathSync(f.root),home:realpathSync(home),A:shape(f),B:shape(B),C:{workId:c.id,projectId:c.projectId,teamId:c.teamId,teamName:f.other.name,dirId:c.directoryId,scope:{projectId:c.projectId,teamId:c.teamId,workId:c.id},root:f.otherDir,title:c.requirement.title},v1:{...v1,markdownPath:contentFile(v1)},v2:{...v2,markdownPath:contentFile(v2)},b1:{...b1,markdownPath:contentFile(b1)},tree,base,later,baseBytes,laterBytes,mainBytes,otherBytes,previewReads:reads,gitCommands:commands,registered:git(f.dir,'worktree','list','--porcelain'),mainStatus:git(f.dir,'status','--porcelain'),treeStatus:git(tree,'status','--porcelain'),counts,pauses,controlledCarrierClosure:{settledSyntheticCarriers:carriers,runRows:active,openTurnRows:open,alsoEarlierFinished:[first.id,review.id,second.id,bFirst.id],noActiveNative:true},revokedB:{taskId:bChild.taskId,binding:xrow()},fileHashes:{main:sha(mainBytes),later:sha(laterBytes),other:sha(otherBytes)},boundary:'Production SQLite migrations, BotWork/Team/Plan/Attempt/Artifact, actual Git author commits, GitWorkspaces.create and exact read-only finalize (durable commit_range), actual M14GitArtifactAuthority sealed proofs; synthetic original Test actor/dispatch/quality only as data precondition, no native CLI/model process/account/ACL claim. All exact synthetic carrier rows stopped, WorkRuns paused, independent third confirmed Work has no run. Actual parent root and both git worktree commits remain on owned physical paths.'};
  function xrow(){return f.db.prepare('SELECT * FROM bot_work_actor_bindings WHERE task_id=?').get(bChild.taskId);}
  writeFileSync(join(own,'prepared.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx',mode:0o600});
},90000);
