// A082 controlled local inert TXT integration/authenticated UI precondition; no native model/provider or external App.
import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync,readdirSync,lstatSync } from 'node:fs';
import {execFileSync,spawn,type ChildProcess} from 'node:child_process';
import { join,relative,isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import {migrateAgentProfiles} from '../ai/agent-migration';
import {installOfficialBotDistribution} from './official-seeds';
import {MacProcessIdentityReader,type ProcessIdentity} from '../applications/process-identity';
import {DelegationService} from '../agent/delegation-service';
import {isPersistedWorkOwnedTask,type ManagedWorkBoundary} from '../agent/managed-work-boundary';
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
type Carrier={child:ChildProcess,identity:ProcessIdentity,runId:string,taskId:string,exit:Promise<{code:number|null,signal:string|null}>,closed?:{code:number|null,signal:string|null,state:string}};
const carrierMap=new Map<string,Carrier>();
const nativeHelper='/private/tmp/willyou-bot-development.g3HVpS/DEV72-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity';
const identityReader=new MacProcessIdentityReader(nativeHelper);
const carrierLog:unknown[]=[];
let drainCleanup:(()=>Promise<void>)|undefined;
const waitFor=async(fn:()=>unknown)=>import('vitest').then(v=>v.vi.waitFor(fn,{interval:30,timeout:15000}));
async function finishPhysicalCarrier(runId:string){
 const rec=carrierMap.get(runId);if(!rec)throw Error('Missing original controlled physical carrier');
 if(rec.closed)return rec.closed;
 rec.child.stdin!.end();const exited=await rec.exit;expect(exited).toEqual({code:0,signal:null});
 const state=identityReader.state(rec.identity);expect(state).toBe('stopped');
 rec.closed={...exited,state};carrierLog.push({taskId:rec.taskId,runId,identity:rec.identity,exit:rec.closed,controlled:'/bin/cat empty pipe only, no native model/CLI'});
 return rec.closed;
}
afterEach(async()=>{
 try{await drainCleanup?.();for(const rec of carrierMap.values())if(!rec.closed)await finishPhysicalCarrier(rec.runId);}
 finally{for(const db of dbs.splice(0))if(db.open)db.close();writeFileSync(join(own,'evidence','controlled-carrier-lifetime.json'),JSON.stringify({carrierLog,allTestCarriersPhysicallyExited:[...carrierMap.values()].every(r=>r.closed?.state==='stopped'),actualProviderCalls:0,actualAppLaunches:0,scope:'Only exact own benign /bin/cat empty stdin pipes, actual birth and close; no native model or ACL claimed'},null,2)+'\n');}
});
const timestamp=1796652000000;
type PlanInput=z.input<typeof botPlanDocumentSchema>;
type TaskInput=z.input<typeof import('@shared/bot-plan').botPlanTaskSchema>;
type Member=ReturnType<BotTeamService['getTeam']>['members'][number];
const md={kind:'generic' as const,version:1 as const};
const output=(key='out',artifactType='document',template:TaskInput['outputs'][number]['template']=md,purpose:TaskInput['outputs'][number]['purpose']='deliverable')=>({key,artifactType,template,purpose});
const own=realpathSync(process.env.A082_INTEGRATION_ROOT!);
if(!own.startsWith('/private/tmp/willyou-a082-integrated-dev72-')||realpathSync(process.env.TMPDIR!)!==join(own,'tmp'))throw Error('exact isolated A082 integration fixture root required');
const privateRoot=join(own,'userData'),home=join(own,'home'),hooks=join(own,'empty-git-hooks');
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
    const project=db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)');project.run(projectId,'A082 真实本地集成项目 P1',1,2);project.run(otherProjectId,'A082 独立项目 P2',1,2);
    db.exec("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','No real model — controlled native fixture','codex',1,2),('wrong-profile','Other controlled fixture','codex',1,2);");
    migrateAgentProfiles(drizzle(db,{schema:dbSchema}));
    const d=db.prepare('INSERT INTO project_dirs(id,project_id,path,label,is_default,created_at,updated_at) VALUES(?,?,?,?,?,?,?)');d.run(dirId,projectId,dir,'原私有 Git 主目录',1,1,2);d.run(otherDirId,otherProjectId,otherDir,'第二独立项目目录',1,1,2);
  }
  const methodStore=shared?.methodStore??new OfficialBotMethods(db,root);if(!shared)methodStore?.install();
  const time=()=>timestamp,works:BotWorkService=shared?.works??new BotWorkService(db,join(root,'bot-work-content'),{now:time,monotonic:()=>1000000});
  const bots=new BotConfigurationService(db,join(root,'bot-content'),{now:time,officialMethodAvailable:id=>methodStore?.status(id)?.available===true});
  const teams:BotTeamService=shared?.teams??new BotTeamService(bots,time,undefined,works.clock);
  if(!shared)installOfficialBotDistribution(bots,teams,methodStore);
  const configuration:BotConfigInput={name:'Fixture',description:'Synthetic model fixture only',avatar:{kind:'initials',color:'#cccccc'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'profile',model:'sample',effort:'high'},skills:[],soul:'仅已确认目标',scope:'仅已授权输入',sop:'按证据核验'};
  let team:ReturnType<BotTeamService['getTeam']>,other:ReturnType<BotTeamService['getTeam']>;
  if(shared){team=teams.getTeam({projectId,teamId:shared.team.id});other=teams.getTeam({projectId:otherProjectId,teamId:shared.other.id});}
  else{
    const templates=['lead','author','reviewer','tester'].map(roleKey=>bots.createTemplate({config:{...configuration,name:'本地夹具 '+roleKey,roleKeys:[roleKey],skills:roleKey==='author'&&methodStore?['grilling','code-review'].map(key=>({kind:'catalog' as const,capabilityId:methodStore.officialId(key)})):[]}}));
    const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
    team=teams.createTeam({projectId,name:'A082 原集成团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
    other=teams.createTeam({projectId:otherProjectId,name:'A082 独立对照团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  }
  const member=(role:string)=>{const m=team.members.find(m=>m.revision.config.roleKeys.includes(role));if(!m)throw Error('member missing');return m;};
  const leader=member('lead'),author=member('author'),reviewer=member('reviewer'),tester=member('tester');
  const draft=works.createDraft({projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:dirId,
    requirement:{title:shared?'A082 Independent B':'A082 实际两来源集成 Work',markdown:'# Goal\nA: fixed behavior.\nAcceptance: clear evidence.',workTypeId:null,
      acceptanceCriteria:[{id:'AC1',description:'准确目标'},{id:'AC2',description:'可检查的结果'}],attachments:[]}});
  const scope={workId:draft.id,projectId:draft.projectId,teamId:draft.teamId};
  const originScope={...scope,origin:draft.origin};
  const work=unconfirmed?draft:works.confirmRequirement({...originScope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
  const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')});
  const current={active:true};
  // Actual M14 SQLite interfaces and explicit synthetic current-native proof;
  // no CLI/model is launched and no real ACL is claimed by this fixture.
  const actors=new BotActorService(works,teams,a=>{
    const c=carrierMap.get(a.runId),r=store.run(a.runId),t=store.turn(a.turnId);
    return current.active&&!!c&&!c.closed&&c.taskId===a.taskId&&identityReader.state(c.identity)==='running'&&r?.binding_id===a.nativeBindingId&&r?.generation===a.generation&&r?.task_id===a.taskId&&t?.task_id===a.taskId&&t?.run_id===a.runId&&t?.status==='started';
  },time),plans=new BotPlanService(works,teams,actors,time,methodStore);
  function live(member:Member,profileId='profile',parentTaskId?:string,existingTaskId?:string,actualCwd=dir){
    const taskId=existingTaskId??store.createTask({projectId,dirId,cwd:actualCwd,title:'Synthetic M14 actor '+member.id,...(parentTaskId?{parentTaskId}:{}),selection:{driverId:'codex-app-server',profileId,model:'sample',effort:'high',tier:'ask'}});
    const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:join(root,'fixture-state'),cwd_identity:actualCwd});
    store.confirmNative(bindingId,'fixture-session-'+taskId);
    const runId=randomUUID(),generation=store.nextGeneration(bindingId);
    expect(inside(own,realpathSync(actualCwd))).toBe(true);
    // A physically real harmless test carrier, never a native model executable.
    const cp=spawn('/bin/cat',[],{cwd:actualCwd,stdio:['pipe','ignore','pipe'],env:{PATH:'/usr/bin:/bin'},shell:false});
    const exit=new Promise<{code:number|null,signal:string|null}>((ok,fail)=>{cp.once('exit',(code,signal)=>ok({code,signal}));cp.once('error',fail);});
    const identity=identityReader.read(cp.pid!);
    if(!identity){cp.stdin!.end();throw Error('Actual controlled carrier birth could not be observed');}
    const ownIdentity=identityReader.read(process.pid);
    if(!ownIdentity){cp.stdin!.end();throw Error('Actual local test host birth could not be observed');}
    carrierMap.set(runId,{child:cp,identity,runId,taskId,exit});
    store.insertRun({runId,taskId,projectId,driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'f5-controlled-local-'+projectId,pid:process.pid,startedAt:ownIdentity.startedAt},launchPlanHash:botCanonicalDigest({taskId,controlled:'No native model; own inert cat pipe only'})});
    store.attachRunProcess(runId,taskId,identity.pid,identity.startedAt);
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
function exactIntegrationPlan(f:ReturnType<typeof fixture>){
 const ref=(itemId:string)=>({node:{itemId},outputKey:'out'});
 const artifact=(id:string)=>({kind:'output' as const,source:ref(id),artifactType:'document',versionPolicy:'current' as const});
 const outputSpec=()=>[output('out','document',{kind:'implementation',version:1})];
 const write=(paths:string[])=>({mode:'write' as const,policyRef:'fixture-git-scope',workspace:'isolated-worktree' as const,paths:paths.map(path=>({path,operation:'write' as const}))});
 const one=f.task('one',f.author,{goal:'Produce exact benign file local.txt only',acceptanceCriteriaIds:['AC1'],access:write(['local.txt']),outputs:outputSpec(),validation:[{key:'check',criterionIds:['AC1'],expected:'exact actual local.txt bytes in this private commit'}]});
 const two=f.task('two',f.tester,{goal:'Produce exact benign file service.txt only',acceptanceCriteriaIds:['AC2'],access:write(['service.txt']),outputs:outputSpec(),validation:[{key:'check',criterionIds:['AC2'],expected:'exact actual service.txt bytes in this private commit'}]});
 const integrate=f.task('integrate',f.reviewer,{goal:'Merge only both exact registered private TXT source commits and add benign integration.txt',dependsOn:[{itemId:'one'},{itemId:'two'}],
  acceptanceCriteriaIds:['AC1','AC2'],inputs:[artifact('one'),artifact('two')],access:write(['local.txt','service.txt','integration.txt']),outputs:outputSpec(),
  validation:[{key:'check',criterionIds:['AC1','AC2'],expected:'both exact source text bytes in current actual integrated commit'}],
  integration:{outputKey:'out',sources:[ref('one'),ref('two')]}});
 return f.doc([one,two,integrate],{delivery:[ref('integrate')],checks:[]});
}
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,deferredFlow=false,integrationOnly=false,shared}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;deferredFlow?:boolean;integrationOnly?:boolean;shared?:any}={}){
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
  const checked=f.submit(integrationOnly?exactIntegrationPlan(f):deferredFlow?deferredPlan(f).document:f.doc(withReview?[author,review,after]:[author],{delivery:[{node:{itemId:withReview?'after':'one'},outputKey:'out'}],
    checks:withReview?[{binding,target,reviewer:{itemId:'review'},dimensions:['技术','业务']}]:[]}));
  expect(checked.state).toBe('validated');
  const run=f.accept(checked),runId=String(run.run?.id);
  expect(run.state).toBe('accepted');
  // Explicit synthetic continuation/drain/admission inputs for this host
  // U/I unit. No real driver, process, account or ACL is asserted.
  expect(f.plans.hostRun(runId).run.state).toBe('awaiting-continue');
  const content=new BotContentStore(f.db,join(f.root,'bot-work-content'),()=>timestamp);
  const repo=new BotArtifactRepository(f.db,content,f.plans);
  const authority={dispatch:true,actions:true,drain:true,retained:true,reattempt:true,lifecycle:undefined as M14AttemptLifecycleAuthority|undefined};
  const attempts=new BotAttemptService(f.works,f.actors,f.plans,content,repo,{
    authorizeDispatch:(actor,row)=>authority.dispatch&&actor.taskId===f.actor.taskId&&actor.workRunId===runId&&row.work_run_id===runId,
    authorizeAction:(actor,row)=>authority.actions&&actor.workRunId===runId&&actor.taskId===row.agent_task_id&&actor.memberId===row.member_id&&row.work_run_id===runId,
    verifyTerminal:(attempt,turn)=>{const c=carrierMap.get(turn.run_id!);const rr=f.store.run(turn.run_id!);const relation=attempt.delegation_id&&f.db.prepare('SELECT delivery_state FROM agent_delegations WHERE delegation_id=?').pluck().get(attempt.delegation_id);
     return authority.drain&&!!c?.closed&&c.closed.state==='stopped'&&c.taskId===turn.task_id&&rr?.state==='stopped'&&turn.status==='completed'&&relation==='delivered';},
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
  const queue=new DirectoryQueue(f.store),budget=new BotBudgetService(f.works),admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,attempts,quality,budget,'f5-controlled-local-only');
  const control=new BotWorkControl(f.works,f.plans,admissions,quality,{
   canContinue:id=>id===runId&&inside(own,f.dir)&&f.current.active?{ready:true,proof:{receiptId:'f5-explicit-controlled-local-fixture-continuation',digest:botCanonicalDigest({runId,work:f.work.id,scope:f.dir,carrier:'inert physically owned fixture only; not native qualification'})}}:{ready:false,reason:'Not exact F5 controlled fixture'},
   verifyCancellation:()=>null,verifyDelivery:()=>null
  },()=>timestamp);
  const beforeRun=f.plans.hostRun(runId).run;
  const userDecision=control.decide({...f.scope,workRunId:runId,clientRequestId:randomUUID(),expectedVersion:beforeRun.version,action:'continue',reason:'F5 explicit controlled private local TXT integration fixture only; no real native solver or external action.'});
  expect(userDecision.state).toBe('running');
  // All native automation stays deliberately unavailable. Production
  // DelegationService records the actual original terminal notification and
  // AgentStore receives only the explicitly controlled carrier event.
  let forbiddenLaunchCalls=0;
  const actualOwner=identityReader.read(process.pid)!;
  const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:identityReader,host:{instanceId:'f5-local-only',pid:process.pid,startedAt:actualOwner.startedAt}});
  const taskService=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{forbiddenLaunchCalls++;throw Error('Never invoke real native/provider from A082 controlled integration fixture');}});
  const profile=(id:string)=>({profileId:id,driverId:'codex-app-server' as const,name:'Controlled fixture only '+id,revision:'f5-controlled-profile',available:true,trustedRead:false,models:['sample']});
  const gitService=new GitWorkspaces({store:f.store,home,command:async(cwd,command,args,ms,options)=>{
    expect(command).toBe('git');expect(inside(own,realpathSync(cwd))).toBe(true);
    return runWorkspaceCommand(cwd,'/usr/bin/git',args,ms,options);
  }});
  const dService=new DelegationService({store:f.store,runs,tasks:taskService,git:gitService,roots:id=>{const row=f.store.task(id);return row?[row.cwd]:[];},profile,profiles:()=>[profile('profile')],project:id=>({id:id??'none',name:'F5 local only'}),drained:async(id)=>carrierMap.get(id)?.closed?.state==='stopped'});
  const managedBoundary:ManagedWorkBoundary={isManagedTask:id=>f.actors.isManagedTask(id),isWorkOwnedTask:id=>isPersistedWorkOwnedTask(f.db,id),claim:()=>false,hasCurrentClaim:()=>false,
    readOnlyTask:()=>true,contextForLaunch:()=>{throw Error('No actual controlled native launch allowed');},conflictsWithIdentity:()=>false,beforeNativeIssue:()=>{throw Error('Original test must not issue native');}};
  taskService.attachManagedWork(managedBoundary);dService.attachManagedWork(managedBoundary);
  drainCleanup=async()=>{await dService.close();await runs.closeAll();expect(forbiddenLaunchCalls).toBe(0);};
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
        const id=f.store.createTask({projectId:f.projectId,dirId:f.dirId,cwd:f.dir,title:'Controlled local M14 Git author',parentTaskId:f.actor.taskId,selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
        const actualCwd=await prepareChild(id);
        // Same persisted association as production DelegationService after
        // actual GitWorkspaces.create. Synthetic native carrier is not run.
        expect(f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(actualCwd,id).changes).toBe(1);
        live=f.live(member,'profile',f.actor.taskId,id,actualCwd);
      }else live=f.live(member,'profile',f.actor.taskId);
      child={...live,delegationId:randomUUID(),agentAttemptId:randomUUID(),ordinal:1};
      const ws=gitService.workspace(child.taskId);
      const target=ws?{strategy:'git',managed:true,actualAccess:'write',requestedAccess:'write',tier:'ask',parentTier:'ask',profile:profile('profile'),model:'sample',effort:'high',repoRoot:ws.repo_root,baseCommit:ws.base_commit,startHead:ws.base_commit,parentBranch:'main',parentCwd:f.dir,title:'A082 controlled local TXT '+row.node_key,directoryIdentity:directoryIdentity(realpathSync(ws.path),[realpathSync(ws.path)]).identity,uncommittedFiles:0}
        :{strategy:'private',managed:true,actualAccess:'write',requestedAccess:'write',tier:'ask',parentTier:'ask',profile:profile('profile'),model:'sample',effort:'high',parentCwd:f.dir,title:'A082 controlled local review fixture',directoryIdentity:directoryIdentity(f.dir,[f.dir]).identity};
      f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
        .run(child.delegationId,f.actor.taskId,child.taskId,f.actor.runId,JSON.stringify(target),'write',row.request_key,'running','2026-12-08','2026-12-08');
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
  async function finish(attemptId:string,child:Child){
    expect(f.store.turn(child.turnId)?.status).toBe('started');
    f.store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:'a082-controlled-assistant-source-'+randomUUID(),type:'assistant_message',payload:{text:'Local controlled inert TXT candidate; actual Git facts separately retained.'},terminalState:'completed'});
    f.store.endTurn(child.turnId,'completed');await finishPhysicalCarrier(child.runId);f.store.finishRun(child.runId,child.taskId,'stopped',null);
    // Actual host notification from original completed physical controlled carrier.
    await waitFor(()=>expect(f.db.prepare('SELECT notified_at FROM agent_delegation_attempts WHERE attempt_id=?').pluck().get(child.agentAttemptId)).toBeTruthy());
    const notice=f.store.turnByClientInput(f.actor.taskId,'result-'+child.agentAttemptId)!;
    expect(notice.status).toBe('accepted');expect(notice.source_kind).toBe('notification');
    expect(f.store.turn(f.actor.turnId)?.status).toBe('started');f.store.endTurn(f.actor.turnId,'completed');
    // The in-memory controlled carrier receives only this already accepted original notification; no actual driver or supplier.
    f.store.dispatchTurn(notice.turn_id,f.actor.runId);f.store.startTurn(notice.turn_id,'controlled-local-inert-recipient-'+randomUUID());
    f.actor.turnId=notice.turn_id;f.source.turnId=notice.turn_id;
    await waitFor(()=>expect(f.db.prepare('SELECT delivery_state FROM agent_delegations WHERE delegation_id=?').pluck().get(child.delegationId)).toBe('delivered'));
    attempts.settleTerminal(attemptId);expect(attempts.row(attemptId).state).toBe('completed');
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
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome,control,userDecision,gitService,dService,runs,taskService};
}


it('A082 real registered worktrees and actual two-source integrated sealed artifact, drained private local F5 controlled carrier only',async()=>{
 const f=executionFixture({withReview:false,gitFlow:true,integrationOnly:true});
 expect(f.checked.state).toBe('validated');expect(f.plans.hostRun(f.runId).plan.document?.entries.length).toBe(3);
 git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','A082 private fixture author');git(f.dir,'config','user.email','a082-local-fixture@example.invalid');git(f.dir,'config','core.hooksPath',hooks);git(f.dir,'config','commit.gpgsign','false');
 const initial='A082 private inert base.\n';writeFileSync(join(f.dir,'base.txt'),initial);git(f.dir,'add','--','base.txt');git(f.dir,'commit','-m','A082 isolated base');
 const base=git(f.dir,'rev-parse','HEAD');expect(git(f.dir,'remote')).toBe('');
 const guard=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});f.attempts.attachGitInputs(guard);
 const gitAuthority=new M14GitArtifactAuthority(f.store);
 const service=new BotArtifactService(f.attempts,f.repo,gitAuthority,()=>timestamp);service.attachGitInputs((row,proof)=>guard.verifyCandidate(row,proof));
 const actualGit:Record<string,unknown>[]=[];
 const contentBodies={one:'A082-PRIVATE-SOURCE-ONE-EXACT\n',two:'A082-PRIVATE-SOURCE-TWO-EXACT\n',integrate:'A082-PRIVATE-INTEGRATED-FILE-EXACT\n'};
 type Child=Awaited<ReturnType<typeof f.childFor>>;
 async function register(nodeKey:'one'|'two'|'integrate',member:Member){
  const attempt=f.reserve(nodeKey);
  const child=await f.childFor(attempt.id,member,undefined,async id=>{
   const created=await f.gitService.create({parentTaskId:f.actor.taskId,childTaskId:id,projectId:f.projectId,projectName:'A082-integration-p1',title:nodeKey,cwd:f.dir,expectedBranch:'main',expectedRoot:f.dir,baseCommit:base});
   expect(created?.workspace.state).toBe('ready');expect(JSON.parse(created!.workspace.deps_result!).state).toBe('skipped');return created!.cwd;
  });
  const ws=f.gitService.workspace(child.taskId)!;
  expect(ws.state).toBe('ready');expect(ws.base_commit).toBe(base);expect(git(ws.path,'rev-parse','HEAD')).toBe(base);
  expect(git(ws.path,'remote')).toBe('');
  return {attempt,child,ws};
 }
 async function seal(x:Awaited<ReturnType<typeof register>>,key:'one'|'two'|'integrate',file:string){
  const cwd=realpathSync(x.ws.path);expect(inside(own,cwd)).toBe(true);
  const before=git(cwd,'rev-parse','HEAD');writeFileSync(join(cwd,file),contentBodies[key],{mode:0o600});
  git(cwd,'add','--',file);git(cwd,'commit','-m','A082 controlled local exact '+key);
  const head=git(cwd,'rev-parse','HEAD');
  expect(head).not.toBe(before);expect(git(cwd,'status','--porcelain=v1')).toBe('');
  // Managed candidate is precommitted by this explicit local synthetic
  // author. Production finalize reads the already-clean commit range only;
  // it does not make an automatic host commit or write fake provenance.
  const range=await f.gitService.finalize(x.child.taskId,x.child.agentAttemptId,'A082 '+key,base);
  expect(range?.base).toBe(base);expect(range?.head).toBe(head);expect(range?.commits).toContain(head);
  const sections=f.sections('implementation');sections.baseline='Original base '+base+' and exact '+head+'\n';sections.changes='Physical owned harmless TXT only: '+file+'\n';
  const artifact=service.submit(f.source(x.child),{attemptId:x.attempt.id,clientRequestId:'a082-exact-'+key,outputKey:'out',sections,gitCandidate:{workspaceId:x.ws.workspace_id,commitSha:head}});
  expect(artifact.gitProof).toMatchObject({workspaceId:x.ws.workspace_id,baseCommit:base,commitSha:head});
  expect(artifact.gitProof?.actualReceiptId).toBe('m14-git:'+artifact.gitProof?.receiptDigest);
  expect(sha(artifact.markdown)).toBe(artifact.ref.digest);
  expect(execFileSync('/usr/bin/git',['show',head+':'+file],{cwd,env:gitEnv})).toEqual(Buffer.from(contentBodies[key]));
  actualGit.push({key,file,bodySHA:sha(contentBodies[key]),base,head,tree:git(cwd,'rev-parse',head+'^{tree}'),parent:git(cwd,'rev-parse',head+'^'),workspace:x.ws,range,gitProof:artifact.gitProof,artifactRef:artifact.ref});
  f.record(x.attempt.id,x.child,[{kind:'author-self-test',key:'check',target:artifact.ref,status:'pass',changeFact:null,detail:'Harmless local fixture actual committed text exact SHA '+sha(contentBodies[key])},
   {kind:'change-fact',key:'new',target:artifact.ref,status:'pass',changeFact:'new',detail:'Actual private local test new inert '+file}]);
  return {artifact,head,range,cwd};
 }
 const x1=await register('one',f.author),a1=await seal(x1,'one','local.txt');
 const g1=await f.finish(x1.attempt.id,x1.child);expect(g1.status).toBe('PASS');
 const x2=await register('two',f.tester),a2=await seal(x2,'two','service.txt');
 const g2=await f.finish(x2.attempt.id,x2.child);expect(g2.status).toBe('PASS');
 expect(git(f.dir,'rev-parse','HEAD')).toBe(base);
 const xi=await register('integrate',f.reviewer);
 // Actual integration authority accepts the two exact *unmerged* registered
 // source commits only for this explicit selected integration node.
 const request=botAdmissionRequestSchema.parse({workId:f.work.id,workRunId:f.runId,attemptId:xi.attempt.id,memberId:f.reviewer.id,taskId:xi.child.taskId,turnId:xi.child.turnId,profileId:'profile',model:'sample',effort:'high'});
 const proof=guard.admission(request);expect(typeof proof).toBe('string');
 const oldHead=git(xi.ws.path,'rev-parse','HEAD');expect(oldHead).toBe(base);
 git(xi.ws.path,'merge','--no-ff','--no-edit',a1.head);
 git(xi.ws.path,'merge','--no-ff','--no-edit',a2.head);
 const merged=git(xi.ws.path,'rev-parse','HEAD');
 expect(git(xi.ws.path,'merge-base','--is-ancestor',a1.head,merged)).toBe('');
 expect(git(xi.ws.path,'merge-base','--is-ancestor',a2.head,merged)).toBe('');
 expect(guard.admission(request)).toBe(proof);
 expect(readFileSync(join(xi.ws.path,'local.txt'),'utf8')).toBe(contentBodies.one);
 expect(readFileSync(join(xi.ws.path,'service.txt'),'utf8')).toBe(contentBodies.two);
 const ai=await seal(xi,'integrate','integration.txt');
 expect(git(ai.cwd,'merge-base','--is-ancestor',a1.head,ai.head)).toBe('');
 expect(git(ai.cwd,'merge-base','--is-ancestor',a2.head,ai.head)).toBe('');
 expect(git(ai.cwd,'show',ai.head+':local.txt')).toBe(contentBodies.one.trim());
 expect(git(ai.cwd,'show',ai.head+':service.txt')).toBe(contentBodies.two.trim());
 expect(git(ai.cwd,'show',ai.head+':integration.txt')).toBe(contentBodies.integrate.trim());
 expect(f.plans.hostRun(f.runId).nodes.find(n=>n.row.node_key==='integrate')?.contract.task.integration?.sources).toEqual([{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'}]);
 const gi=await f.finish(xi.attempt.id,xi.child);expect(gi.status).toBe('PASS');
 const runScope={projectId:f.projectId,teamId:f.team.id,workId:f.work.id,workRunId:f.runId};
 // Real original fresh version after verified integration, then only read.
 const diff=new TurnDiffs({store:f.store,storage:join(f.root,'unused-diff-storage'),changed:()=>{throw Error('Artifact historical read must not create a turn diff');},execute:job=>runDiffJob(job)});
 const diffService=new BotArtifactDiffService(f.plans,f.repo,gitAuthority,diff);
 let files:any,patches:any[]=[];
 try{
   const exact={scope:runScope,ref:ai.artifact.ref};
   files=await diffService.files({...exact,offset:0});
   expect(files.files.map((x:any)=>x.path).sort()).toEqual(['integration.txt','local.txt','service.txt']);
   for(const [path,bytes] of [['local.txt',contentBodies.one],['service.txt',contentBodies.two],['integration.txt',contentBodies.integrate]]){
    const patch=await diffService.patch({...exact,path});expect(patch.beforeText===null||patch.beforeText==='').toBe(true);expect(patch.afterText).toBe(bytes);expect(patch.patch).toContain('+'+bytes.trim());patches.push({path,patch});
   }
 }finally{await diff.close();}
 const current=f.plans.hostRun(f.runId).run;
 const pause=f.control.decide({...f.scope,workRunId:f.runId,clientRequestId:randomUUID(),expectedVersion:current.version,action:'pause',reason:'Only read current actual integrated sealed Git artifact in future isolated App; no continue or native effects.'});
 expect(pause.state).toBe('paused');
 f.store.endTurn(f.actor.turnId,'completed');await finishPhysicalCarrier(f.actor.runId);f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);f.current.active=false;
 const tables=['tasks','agent_tasks','agent_workspaces','agent_intents','agent_commit_provenance','agent_delegations','agent_delegation_attempts','bot_works','bot_work_runs','bot_artifact_versions','bot_artifacts','bot_execution_attempts','capability_runs','agent_turns','agent_requests','bot_admissions','bot_group_question_admissions','ai_profiles','ai_providers','app_secrets','application_connections','application_invocations'];
 const counts=Object.fromEntries(tables.map(t=>[t,Number(f.db.prepare('SELECT count(*) FROM '+t).pluck().get())]));
 const safe={activeRuns:Number(f.db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()),openTurns:Number(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get()),openDelegations:Number(f.db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()),unknownAttempts:Number(f.db.prepare("SELECT count(*) FROM bot_execution_attempts WHERE state IN ('dispatching','active','dispatched','unknown','prepared','waiting-resource')").pluck().get()),secretCount:counts.app_secrets,providerCount:counts.ai_providers,requests:counts.agent_requests,queue:Number(f.db.prepare("SELECT count(*) FROM agent_directory_queue WHERE state IN ('queued','active')").pluck().get())};
 expect(Object.values(safe).every(v=>v===0)).toBe(true);
 expect(counts.agent_workspaces).toBe(3);expect(counts.bot_execution_attempts).toBe(3);expect(counts.bot_artifact_versions).toBe(3);
 expect([...carrierMap.values()].every(c=>c.closed?.state==='stopped')).toBe(true);
 expect(f.db.pragma('foreign_key_check')).toEqual([]);
 const receipt={workId:f.work.id,runScope,projectId:f.projectId,teamId:f.team.id,teamName:f.team.name,workTitle:f.work.requirement.title,privateData:f.root,home,actualIntegratedNode:'integrate',base,head:ai.head,integratedRef:ai.artifact.ref,integratedArtifact:ai.artifact,sourceRefs:[a1.artifact.ref,a2.artifact.ref],sourceCommits:[a1.head,a2.head],actualGit,proof,merged,files,patches,counts,safe,pause,userDecision:f.userDecision,carrierLog,ancestors:{one:true,two:true},controlledBoundary:'Actual local Git, registered worktrees, author commits by explicit local benign fixture (not managed native model), exact GitArtifactAuthority/M14GitInputAuthority production, actual AgentStore/DelegationService original controlled result and physical pipe-carrier close, no actual native model/profile qualification or external service; no production acceptance claimed beyond F5 controlled precondition. A082 E must use true packaged UI, not performed yet.',actualProviderCalls:0,actualAppLaunches:0,actualNativeModelProcesses:0};
 writeFileSync(join(own,'evidence','integrated-app-precondition.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});
},90000);
