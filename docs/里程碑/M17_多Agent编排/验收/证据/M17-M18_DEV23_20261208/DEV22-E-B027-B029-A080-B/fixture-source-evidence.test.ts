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
const own=realpathSync(process.env.WY_DEV22_TIMELINE_ROOT!);
if(!own.endsWith('/DEV22-E-B027-B029-A080-B')||!own.startsWith('/private/tmp/willyou-bot-development.'))throw Error('exact exclusive private fixture root required');
const privateRoot=join(own,'private-data-replay2'),home=join(own,'app-home-replay2'),hooks=join(own,'empty-git-hooks');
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
    const project=db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)');project.run(projectId,'B027 原任务历史项目 P1',1,2);project.run(otherProjectId,'B029 独立对照项目 P2',1,2);
    db.exec("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','No real model — controlled native fixture','codex',1,2),('wrong-profile','Other controlled fixture','codex',1,2);");
    const d=db.prepare('INSERT INTO project_dirs(id,project_id,path,label,is_default,created_at,updated_at) VALUES(?,?,?,?,?,?,?)');d.run(dirId,projectId,dir,'原普通任务项目目录',1,1,2);d.run(otherDirId,otherProjectId,otherDir,'第二独立项目目录',1,1,2);
  }
  const methodStore=shared?.methodStore??(officialMethod?new OfficialBotMethods(db,root):undefined);if(!shared)methodStore?.install();
  const time=()=>timestamp,works:BotWorkService=shared?.works??new BotWorkService(db,join(root,'bot-work-content'),{now:time,monotonic:()=>1000000});
  const bots=new BotConfigurationService(db,join(root,'bot-content'),{now:time,officialMethodAvailable:id=>methodStore?.status(id)?.available===true});
  const teams:BotTeamService=shared?.teams??new BotTeamService(bots,time,undefined,works.clock);
  const configuration:BotConfigInput={name:'Fixture',description:'Synthetic model fixture only',avatar:{kind:'initials',color:'#cccccc'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'profile',model:'sample',effort:'high'},skills:[],soul:'仅已确认目标',scope:'仅已授权输入',sop:'按证据核验'};
  let team:ReturnType<BotTeamService['getTeam']>,other:ReturnType<BotTeamService['getTeam']>;
  if(shared){team=teams.getTeam({projectId,teamId:shared.team.id});other=teams.getTeam({projectId:otherProjectId,teamId:shared.other.id});}
  else{
    const templates=['lead','author','reviewer','tester','coverage'].map(roleKey=>bots.createTemplate({config:{...configuration,name:'本地夹具 '+roleKey,roleKeys:[roleKey],skills:roleKey==='author'&&methodStore?['grilling','code-review'].map(key=>({kind:'catalog' as const,capabilityId:methodStore.officialId(key)})):[]}}));
    const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
    team=teams.createTeam({projectId,name:'B027 原四页签团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
    other=teams.createTeam({projectId:otherProjectId,name:'B029 独立现实对照团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  }
  const member=(role:string)=>{const m=team.members.find(m=>m.revision.config.roleKeys.includes(role));if(!m)throw Error('member missing');return m;};
  const leader=member('lead'),author=member('author'),reviewer=member('reviewer'),tester=member('tester'),coverage=member('coverage');
  const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')});
  const ordinaryOriginTask=shared?store.createTask({projectId,dirId,cwd:dir,title:'B029 原普通 Task 独立对照入口',selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}}):null;
  const draft=works.createDraft({projectId,teamId:team.id,origin:ordinaryOriginTask?{kind:'task',taskId:ordinaryOriginTask}:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:dirId,
    requirement:{title:shared?'B029 同名任务对照 Work B':'B027 多阶段历史 Work A',markdown:'# Goal\nA: fixed behavior.\nAcceptance: clear evidence.',workTypeId:null,
      acceptanceCriteria:[{id:'AC1',description:'准确目标'},{id:'AC2',description:'可检查的结果'}],attachments:[]}});
  const scope={workId:draft.id,projectId:draft.projectId,teamId:draft.teamId};
  const originScope={...scope,origin:draft.origin};
  const work=unconfirmed?draft:works.confirmRequirement({...originScope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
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
  return {methodStore,root,dir,otherDir,otherDirId,projectId,otherProjectId,dirId,db,works,bots,teams,team,other,leader,author,reviewer,tester,coverage,ordinaryOriginTask,requirementInput,scope,originScope,work,store,current,actors,plans,source,actor,binding,live,task,ticket,doc,submit,replicaLaunch,launchInput,accept,count};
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
  const frozenRulesTeam=f.teams.getTeam({projectId:f.projectId,teamId:f.team.id});
  const makeRule=(name:string,template:'test-cases'|'design',member:Member,kind:'coverage'|'test',dimensions:string[],waitForKinds?:('review'|'test'|'coverage')[])=>({id:randomUUID(),name,enabled:true,when:[{kind:'template-kind' as const,value:template}],checks:[{key:kind+'-exact',kind,memberId:member.id,dimensions,independentOf:kind==='coverage'?['author' as const]:['author' as const,'reviewer' as const],predecessorKeys:[],...(waitForKinds?{waitForKinds}:{})}]});
  const rules=frozenRulesTeam.ruleRevision.rules.rules.length?frozenRulesTeam.ruleRevision.rules.rules:[makeRule('原独立用例业务覆盖','test-cases',f.coverage,'coverage',['业务覆盖','验收预期']),makeRule('当前实际验收独立 QA','design',f.tester,'test',['实际验收'],['review','coverage'])];
  if(!frozenRulesTeam.ruleRevision.rules.rules.length)f.teams.saveRules({projectId:f.projectId,teamId:f.team.id,expectedTeamRevision:frozenRulesTeam.configRevision,expectedRuleRevisionId:frozenRulesTeam.ruleRevision.id,rules:{...frozenRulesTeam.ruleRevision.rules,rules}});
  const ref=(itemId:string,outputKey='out')=>({node:{itemId},outputKey}),inputOf=(itemId:string,artifactType:string,outputKey='out')=>({kind:'output' as const,source:ref(itemId,outputKey),artifactType,versionPolicy:'current' as const});
  const coverageRule=rules.find(r=>r.name==='原独立用例业务覆盖')!,qaRule=rules.find(r=>r.name==='当前实际验收独立 QA')!;
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id},target=ref('one');
  const review=f.task('review',f.reviewer,{stageId:'review-stage',goal:'独立技术和业务复核原目标',dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],inputs:[inputOf('one','design')],outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:[{key:'check',criterionIds:[],expected:'独立精确复核原证据'}]});
  const cases=f.task('cases',f.tester,{stageId:'case-stage',goal:'独立业务用例与清晰验收预期',outputs:[output('out','test-cases',{kind:'test-cases',version:1})]});
  const covered=f.task('coverage',f.coverage,{stageId:'case-stage',goal:'独立业务覆盖与验收预期复核',dependsOn:[{itemId:'cases'}],acceptanceCriteriaIds:[],inputs:[inputOf('cases','test-cases')],outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:[{key:'check',criterionIds:[],expected:'业务覆盖独立复核原件'}]});
  const author=f.task('one',f.author,{stageId:'work-stage',goal:'原精确作者目标：交付普通设计文档',outputs:[output('out','design',{kind:'design',version:1})]});
  const qa=f.task('qa',f.tester,{stageId:'qa-stage',goal:'独立实际验收当前目标及精确用例',dependsOn:['one','review','cases','coverage'].map(itemId=>({itemId})),acceptanceCriteriaIds:[],inputs:[inputOf('one','design'),inputOf('cases','test-cases')],outputs:[output('report','test-report',{kind:'test-report',version:1},'test-evidence')],validation:[{key:'check',criterionIds:[],expected:'原具体实际测试回执'}]});
  const after=f.task('after',f.coverage,{stageId:'qa-stage',goal:'未派发独立后续交付整理',dependsOn:[{itemId:'qa'}],inputs:[inputOf('qa','test-report','report')],outputs:[output()]});
  const checks=[{binding,target,reviewer:{itemId:'review'},dimensions:['技术','业务']},{binding:{kind:'team-rule' as const,ruleId:coverageRule.id,checkKey:coverageRule.checks[0].key},target:ref('cases'),reviewer:{itemId:'coverage'},dimensions:['业务覆盖','验收预期']},{binding:{kind:'team-rule' as const,ruleId:qaRule.id,checkKey:qaRule.checks[0].key},target,reviewer:{itemId:'qa'},dimensions:['实际验收']}];
  const document=f.doc([cases,covered,author,review,qa,after],{stages:[{id:'case-stage',title:'阶段一：独立用例和覆盖'},{id:'work-stage',title:'阶段二：原目标执行与自测'},{id:'review-stage',title:'阶段三：技术和业务复核'},{id:'qa-stage',title:'阶段四：实际验收与交付'}],checks,delivery:[ref('after')],purpose:'原四板块真实持久合同；可见未派发后续不冒充已执行'});
  const checked=f.submit(document);if(checked.state!=='validated')console.log('ACTUAL PLAN DIAGNOSTICS',JSON.stringify(checked.diagnostics));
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
  const evidence=new BotEvidenceService(attempts,repo,composeM14Evidence(new M14EvidenceAuthority(f.store),{
    resolve:(_actor,_attempt,operationRef)=>{const p=proofs.get(operationRef);if(!p)throw Error('no fixture original');return p;},
    verifyRetained:(_source,_attempt,proof)=>authority.retained&&[...proofs.values()].some(p=>botCanonicalDigest(p)===botCanonicalDigest(proof)),
  }),()=>timestamp);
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
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,quality,results,proofs,authority,resultState,binding,target,checks,document,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome};
}


it('B027/28/29/A080 E precondition: actual multistage persisted services, exact two original same-Task attempts, independent fail/pass and 525 item original history',async()=>{
  const f=executionFixture(),lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},early='B029 EXACT UNIQUE EARLY HISTORY MARKER-FOUND';
  const leaf=join(f.dir,'docs');mkdirSync(leaf);writeFileSync(join(leaf,'original-fixture.md'),'# Ordinary synthetic local original document\n');const skill=join(f.root,'owned-fixture-skill');mkdirSync(skill);writeFileSync(join(skill,'SKILL.md'),'---\nname: controlled-local-fixture\ndescription: local ordinary test prerequisite\n---\n# Controlled local test skill\n');
  const put=(x:typeof f,c:any,key:string,type:string,payload:any)=>x.store.upsertItem({taskId:c.taskId,runId:c.runId,turnId:c.turnId,nativeKey:key,type,payload,terminalState:'completed'});
  const projector=new TimelineProjector('codex-app-server',Date.now,true,true);
  const rawCommand=(x:typeof f,a:any,c:any,key:string,exitCode:number,text:string)=>{
    const [item]=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:key,payload:{id:key,type:'commandExecution',command:"printf 'ordinary local QA fixture'",cwd:x.dir,status:'completed',exitCode,aggregatedOutput:text}});
    const id=put(x,c,c.bindingId+':1:'+item.key,item.type,item.payload),proof=x.evidence.register(x.source(c),{attemptId:a.id,operationRef:'m14-item:'+id});expect(proof.proof.fullOutput?.complete).toBe(true);expect(proof.proof.observations[0].kind).toBe('other');expect(proof.proof.observations[0].status).toBe(exitCode?'fail':'pass');return {id,proof};
  };
  const publish=async(x:typeof f,a:any,c:any,key:string,kind:Parameters<typeof markdownTemplate>[0],marker:string)=>{const sections=x.sections(kind);for(const k of Object.keys(sections))sections[k]=marker+' / '+k+'\n';const art=x.artifacts.submit(x.source(c),{attemptId:a.id,clientRequestId:randomUUID(),outputKey:key,sections,gitCandidate:null});expect(sha(art.markdown)).toBe(art.ref.digest);x.validation(a.id,c,art.ref);return art;};
  const independent=async(x:typeof f,node:string,member:Member,target:any,check:any,verdicts:('PASS'|'FAIL')[],prior?:any,reportKind:'review'|'test-report'='review')=>{
    const source={taskId:x.actor.taskId,runId:x.actor.runId,turnId:x.actor.turnId};const a=prior?x.attempts.reserveReattempt(source,x.input(node,'精确独立复核新原目标 '+target.ref.ordinal),prior.attempt.id,'business-rework'):x.reserve(node),c=await x.childFor(a.id,member,prior?.child);
    const report=await publish(x,a,c,'report',reportKind,'B027 独立 '+node+' 对原版本 '+target.ref.ordinal+' '+verdicts.join('/'));
    const observationKind=reportKind==='test-report'?'actual-test':'review-observation';const evidence=x.record(a.id,c,check.dimensions.map((name:string,i:number)=>({kind:observationKind,key:name,status:verdicts[i]==='PASS'?'pass':'fail',target:target.ref,changeFact:null,detail:'Controlled qualification prerequisite, ordinary independent check '+name+' '+verdicts[i]})));
    const review=x.quality.submitReview(x.source(c),{attemptId:a.id,clientRequestId:randomUUID(),target:target.ref,binding:check.binding,report:report.ref,dimensions:check.dimensions.map((name:string,i:number)=>({name,verdict:verdicts[i],evidenceIds:[evidence.id],findings:verdicts[i]==='FAIL'?[{id:'ISSUE-'+i,location:'AC1 exact old version',description:'Original known ordinary fixture defect '+name}]:[]}))});
    expect(review.verdict).toBe(verdicts.includes('FAIL')?'FAIL':'PASS');expect(review.dimensions.map((d:any)=>d.verdict)).toEqual(verdicts);x.finish(a.id,c);return {attempt:a,child:c,report,receipt:review,evidence};
  };
  const aCases=f.reserve('cases'),cCases=await f.childFor(aCases.id,f.tester),cases=await publish(f,aCases,cCases,'out','test-cases','B027 原独立用例 V1 精确内容');f.finish(aCases.id,cCases);
  const covered=await independent(f,'coverage',f.coverage,cases,f.checks.find((c:any)=>c.reviewer.itemId==='coverage'),['PASS','PASS']);expect(f.quality.refreshNode(f.runId,'cases').status).toBe('PASS');
  const a1=f.reserve('one','原第一次精确交接任务'),c1=await f.childFor(a1.id,f.author),raw1=rawCommand(f,a1,c1,'old-exact-command',17,'Original stored negative command output; not business verdict');
  const oldItems=[raw1.id,put(f,c1,'old-file','file_change',{changes:[{path:'docs/original-fixture.md',kind:{type:'update'}}]}),put(f,c1,'old-tool','tool_call',{name:'FixtureRead',input:{path:'docs/original-fixture.md'},output:'Original controlled tool result'}),put(f,c1,'old-skill','tool_call',{name:'SkillRead',input:{path:'owned-fixture-skill/SKILL.md'},output:'Controlled original Skill file read event; not actual model'}),put(f,c1,'old-early','assistant_message',{text:early})];
  f.store.tx(()=>{for(let i=0;i<520;i++)oldItems.push(put(f,c1,'old-long-'+i,'assistant_message',{text:'B029 OLD ORIGINAL HISTORY ROW '+String(i).padStart(3,'0')}));});expect(oldItems.length).toBe(525);
  const v1=await publish(f,a1,c1,'out','design','B029 ORIGINAL AUTHOR ARTIFACT V1 — actual sealed ordinary content');f.finish(a1.id,c1);
  const firstReview=await independent(f,'review',f.reviewer,v1,f.checks[0],['FAIL','PASS']);expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');
  const a2=f.attempts.reserveReattempt(lead,f.input('one','原独立FAIL后准确返工新版本'),a1.id,'business-rework'),c2=await f.childFor(a2.id,f.author,c1);
  expect(c2.taskId).toBe(c1.taskId);expect(c2.turnId).not.toBe(c1.turnId);const raw2=rawCommand(f,a2,c2,'new-exact-command',0,'Original stored V2 command output');const newItems=[raw2.id,put(f,c2,'new-original','assistant_message',{text:'B029 CURRENT V2 EXACT ORIGINAL TURN '+early+' FOREIGN-TO-OLD'}),put(f,c2,'new-file','file_change',{changes:[{path:'docs/original-fixture.md',kind:{type:'update'}}]})];
  const v2=await publish(f,a2,c2,'out','design','B029 CURRENT AUTHOR ARTIFACT V2 — actual sealed corrected ordinary content');f.finish(a2.id,c2);
  const secondReview=await independent(f,'review',f.reviewer,v2,f.checks[0],['PASS','PASS'],firstReview);expect(v1.ref.artifactId).toBe(v2.ref.artifactId);expect(f.repo.exact(f.runId,v1.ref).current).toBe(false);
  const aQA=f.reserve('qa','精确当前V2及独立覆盖的原用例实际验收'),cQA=await f.childFor(aQA.id,f.tester),singleItems=[rawCommand(f,aQA,cQA,'qa-single-exact',0,'B028 SINGLE RAW COMMAND RECEIPT exact observed output').id,put(f,cQA,'qa-single-file','file_change',{changes:[{path:'docs/original-fixture.md',kind:{type:'update'}}]}),put(f,cQA,'qa-single-tool','tool_call',{name:'FixtureRead',input:{path:'docs/original-fixture.md'},output:'B028 single exact stored tool output'}),put(f,cQA,'qa-single-skill','tool_call',{name:'SkillRead',input:{path:'owned-fixture-skill/SKILL.md'},output:'B028 controlled original stored skill read; not actual model'}),put(f,cQA,'qa-single-message','assistant_message',{text:'B028 SINGLE EXACT ORIGINAL QA MESSAGE'})];
  const qaReport=await publish(f,aQA,cQA,'report','test-report','B028 CURRENT SINGLE QA EXACT REPORT');const check=f.checks.find((c:any)=>c.reviewer.itemId==='qa')!,qaEvidence=f.record(aQA.id,cQA,[{kind:'actual-test',key:'实际验收',target:v2.ref,status:'pass',changeFact:null,detail:'Controlled independent actual-test qualification prerequisite only'}]);
  const qaReceipt=f.quality.submitReview(f.source(cQA),{attemptId:aQA.id,clientRequestId:randomUUID(),target:v2.ref,binding:check.binding,report:qaReport.ref,dimensions:[{name:'实际验收',verdict:'PASS',evidenceIds:[qaEvidence.id],findings:[]}]});expect(qaReceipt.verdict).toBe('PASS');f.finish(aQA.id,cQA);
  expect(f.plans.hostRun(f.runId).nodes.length).toBe(6);expect(f.attempts.listInternal(f.runId).every(x=>x.nodeKey!=='after')).toBe(true);
  const latestAfter=f.plans.hostRun(f.runId).run.current_plan_revision_id;const bad=f.submit({...f.document,baseRevisionId:latestAfter,revisionReason:'试图将已执行的精确条件无效替换',entries:f.document.entries.map(e=>e.id==='one'?{...e,dependsOn:[{itemId:'absent-node'}]}:e)});expect(bad.state).toBe('rejected');expect(f.plans.hostRun(f.runId).run.current_plan_revision_id).toBe(latestAfter);
  const B=executionFixture({shared:f}),b1=B.reserve('one','同名节点但另一真实 Work'),bc=await B.childFor(b1.id,B.author);put(B,bc,'foreign-early','assistant_message',{text:early+' FOREIGN-WORK-ONLY'});const bArt=await publish(B,b1,bc,'out','design','B029 FOREIGN WORK SAME NODE SEPARATE ORIGINAL');B.finish(b1.id,bc);
  expect(B.ordinaryOriginTask);expect(B.work.origin).toEqual({kind:'task',taskId:B.ordinaryOriginTask});expect(B.work.id).not.toBe(f.work.id);
  const frozen=f.actors.snapshot(f.runId,f.work.id),member=f.teams.getTeam({projectId:f.projectId,teamId:f.team.id}).members.find(m=>m.id===f.author.id)!,template=f.bots.getTemplate({templateId:member.templateId}),templateNext=f.bots.updateTemplate({templateId:template.id,expectedRevisionId:template.revision.id,config:{...template.revision.config,name:'B027 CURRENT TEMPLATE RENAMED V2'}});
  expect(templateNext.revision.number).toBe(template.revision.number+1);const nextMember=f.teams.updateMember({projectId:f.projectId,teamId:f.team.id,instanceId:member.id,expectedRevisionId:member.revision.id,config:{...member.revision.config,name:'B027 CURRENT MEMBER RENAMED'},review:member.revision.review});
  const actualFrozen=f.actors.snapshot(f.runId,f.work.id);expect(actualFrozen).toEqual(frozen);
  const currentPage=f.attempts.timelineForUser(f.runId,a1.id);expect(currentPage.items).toHaveLength(100);expect(currentPage.before).not.toBeNull();const search1=f.attempts.timelineForUser(f.runId,a1.id,undefined,early);expect(search1.items).toEqual([]);expect(search1.before).not.toBeNull();const search2=f.attempts.timelineForUser(f.runId,a1.id,search1.before!,early);expect(search2.items.map(i=>i.itemId)).toEqual([oldItems[4]]);expect(search2.before).toBeNull();
  const originalInput=(child:any,text:string,sourceKind:string)=>{const rows=f.db.prepare("SELECT item_id,type,task_id,turn_id,run_id,payload_ref FROM agent_items WHERE task_id=? AND turn_id=? AND type='user_message'").all(child.taskId,child.turnId) as any[];expect(rows).toHaveLength(1);expect(rows[0].run_id).toBeNull();expect(JSON.parse(rows[0].payload_ref)).toMatchObject({text,sourceKind});return rows[0].item_id;};
  const oldFullIds=[originalInput(c1,'Create a governed work plan','system'),...oldItems],newFullIds=[originalInput(c2,'Current authorized rework','delegation'),...newItems],singleFullIds=[originalInput(cQA,'Create a governed work plan','system'),...singleItems];
  const pages=[];let cursor:number|undefined=undefined;for(let i=0;i<8;i++){const page=f.attempts.timelineForUser(f.runId,a1.id,cursor);pages.unshift(...page.items);if(!page.before)break;cursor=page.before;}expect(pages.map(i=>i.itemId)).toEqual(oldFullIds);
  const single=f.attempts.timelineForUser(f.runId,aQA.id);expect(single.items.map(i=>i.itemId)).toEqual(singleFullIds);expect(single.before).toBeNull();expect(f.attempts.timelineForUser(f.runId,a2.id).items.map(i=>i.itemId)).toEqual(newFullIds);
  expect(f.quality.recordedReviewsForAttempt(f.runId,a1.id).map(r=>r.verdict)).toEqual(['FAIL']);expect(f.quality.recordedReviewsForAttempt(f.runId,a2.id).some(r=>r.verdict==='PASS')).toBe(true);expect(f.repo.forAttempt(f.runId,a1.id)[0].ref).toEqual(v1.ref);expect(f.repo.forAttempt(f.runId,a2.id)[0].ref).toEqual(v2.ref);
  // Explicit synthetic live carrier closure; preserve actual original
  // delegation delivery rows and their lack of real native notification.
  const open=f.db.prepare("SELECT turn_id FROM agent_turns WHERE status IN ('dispatching','started')").all() as {turn_id:string}[];for(const t of open)f.store.endTurn(t.turn_id,'completed');const active=f.db.prepare("SELECT run_id,task_id FROM capability_runs WHERE state IN ('preparing','prepared','active','stopping')").all() as {run_id:string;task_id:string}[];for(const r of active)f.store.finishRun(r.run_id,r.task_id,'stopped',null);f.current.active=false;B.current.active=false;
  const scope=(x:typeof f)=>({projectId:x.projectId,teamId:x.team.id,workId:x.work.id,workRunId:x.runId});
  function pause(x:typeof f){const a=new BotAdmissionService(x.store,new DirectoryQueue(x.store),x.actors,x.plans,x.attempts,x.quality,new BotBudgetService(x.works),'closed-controlled-fixture');const c=new BotWorkControl(x.works,x.plans,a,x.quality,undefined,()=>timestamp),r=x.plans.hostRun(x.runId).run;return c.decide({...scope(x),clientRequestId:randomUUID(),expectedVersion:r.version,action:'pause',reason:'Prepared prior read-only formal UI fixture; no model or actual live execution'});}
  const pauses=[pause(f),pause(B)];expect(pauses.every(p=>p.state==='paused')).toBe(true);
  expect(Number(f.db.prepare("SELECT count(*) FROM capability_runs WHERE ended_at IS NULL OR state IN ('preparing','prepared','active','stopping')").pluck().get())).toBe(0);expect(Number(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','queued','dispatching','started','unknown')").pluck().get())).toBe(0);
  const counts=Object.fromEntries(['tasks','agent_tasks','bot_works','bot_work_runs','bot_plan_revisions','bot_plan_nodes','bot_execution_attempts','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_operation_evidence','agent_items','agent_turns','agent_delegations','agent_delegation_attempts','capability_runs','agent_requests','bot_admissions','bot_group_question_admissions','ai_providers','app_secrets','application_connections','application_invocations','plugin_write_approvals'].map(t=>[t,Number(f.db.prepare('SELECT count(*) FROM '+t).pluck().get())]));for(const k of ['agent_requests','bot_admissions','bot_group_question_admissions','ai_providers','app_secrets','application_connections','application_invocations','plugin_write_approvals'])expect(counts[k]).toBe(0);expect(f.db.pragma('foreign_key_check')).toEqual([]);
  const shape=(x:typeof f)=>({scope:scope(x),originScope:x.originScope,projectId:x.projectId,teamId:x.team.id,teamName:x.team.name,workId:x.work.id,title:x.work.requirement.title,root:x.dir,ordinaryOriginTask:x.ordinaryOriginTask});
  const identity=(x:typeof f,a:any,c:any,artifact?:any)=>({attemptId:a.id,requestKey:a.requestKey,contractDigest:a.contractDigest,inputDigest:a.inputDigest,memberId:a.memberId,child:c,handoff:x.attempts.handoffForUser(x.runId,a.id),actualAttempt:x.attempts.listInternal(x.runId).find(v=>v.id===a.id),artifact});
  const obj={manifestSHA256:'6a92778df8171104a690911de387370afe3f90b2fb9d8fe217d1b7a5d5d08fe2',privateData:realpathSync(f.root),home:realpathSync(home),A:shape(f),B:shape(B),counts,plan:{document:f.document,accepted:f.checked,rejected:bad,actualNodes:f.plans.hostRun(f.runId).nodes.map(n=>({row:n.row,contract:n.contract})),checks:f.checks,frozen,templateBefore:template,templateAfter:templateNext,memberBefore:member,memberAfter:nextMember},old:{...identity(f,a1,c1,v1),items:oldFullIds,controlledAdditionalItems:oldItems,exactFullTimeline:pages,earlyItemId:oldItems[4],rawReceipt:raw1,review:firstReview.receipt,early},latest:{...identity(f,a2,c2,v2),items:newFullIds,controlledAdditionalItems:newItems,rawReceipt:raw2,review:secondReview.receipt,exactFullTimeline:f.attempts.timelineForUser(f.runId,a2.id)},single:{...identity(f,aQA,cQA,qaReport),items:singleFullIds,controlledAdditionalItems:singleItems,fullTimeline:single,qaReceipt,qaEvidence,cases:cases.ref,coverageReceipt:covered.receipt},foreign:{...identity(B,b1,bc,bArt),timeline:B.attempts.timelineForUser(B.runId,b1.id)},pauses,delegations:f.db.prepare('SELECT delegation_id,parent_task_id,child_task_id,delivery_state FROM agent_delegations ORDER BY rowid').all(),nativeBoundary:'Actual product Plan/Work/Artifact/Evidence/Quality services persist real host receipts and immutable bytes. ALL original native/carrier/qualification/semantic observations are explicitly controlled test input, not actual model or actual independent QA/ACL proof; raw M14 command receipts use actual TimelineProjector/M14EvidenceAuthority over stored controlled events. Native runs are closed; synthetic delegation delivery remains unresolved and actual App may properly need native exit confirmation. Current live quality must fail closed if qualification unavailable; historical receipts remain exact.'};
  writeFileSync(join(own,'prepared.json'),JSON.stringify(obj,null,2)+'\n',{flag:'wx',mode:0o600});
},90000);
