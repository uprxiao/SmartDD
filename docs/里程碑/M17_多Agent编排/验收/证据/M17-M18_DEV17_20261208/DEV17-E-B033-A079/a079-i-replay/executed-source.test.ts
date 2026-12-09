import { randomUUID } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,existsSync,readFileSync } from 'node:fs';
import {execFileSync} from 'node:child_process';
import { join } from 'node:path';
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
function fixture({unconfirmed=false,officialMethod=false}:{unconfirmed?:boolean;officialMethod?:boolean}={}){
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
describe('DEV-03 dynamic plan and actual M14 actor association',()=>{
  it('B030/A006: accepted Work group supplement goes to the same frozen M14 lead and exact user input without changing the confirmation or issuing paused work',()=>{
    const f=fixture(),plan=f.submit(f.doc()),accepted=f.accept(plan);expect(accepted.state).toBe('accepted');
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture',pid:process.pid,startedAt:null}});
    const tasks=new AgentTaskService({store:f.store,runs,resolveLaunch:async()=>{throw Error('No actual native runtime');},profileDriver:()=> 'codex-app-server'});
    tasks.attachManagedWork({isManagedTask:id=>f.actors.isManagedTask(id),isWorkOwnedTask:id=>f.actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
    const preparation=new BotPreparationService({store:f.store,tasks,works:f.works,teams:f.teams,actors:f.actors}),groups=new BotGroupService(f.works,f.teams,f.store,preparation,()=>timestamp);
    const old=f.works.getWork(f.originScope),count=f.count('agent_tasks');
    expect(old.run).not.toBeNull();
    // A user changes a future role's display metadata, but this accepted
    // Work must retain the member and revision of the original actor.
    f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.leader.id,expectedRevisionId:f.leader.revision.id,review:f.leader.revision.review,
      config:{...f.leader.revision.config,name:'New future display'}});
    const input={projectId:f.scope.projectId,teamId:f.scope.teamId,groupId:f.team.groupId,workId:f.scope.workId,kind:'reply',requestId:randomUUID(),text:'核对已确认边界；保留历史'};
    const message=groups.send(input);expect(message).toMatchObject({state:'queued',taskId:f.actor.taskId,recipient:{id:f.leader.id,revisionId:f.leader.revision.id}});
    expect(message.turnId).not.toBe(f.actor.turnId);expect(f.store.inputForTurn(message.turnId!)?.source_kind).toBe('user');
    expect(JSON.parse(f.store.inputForTurn(message.turnId!)!.input_ref).text).toBe(input.text);
    expect(groups.send(input)).toEqual(message);expect(f.count('agent_tasks')).toBe(count);expect(f.works.getWork(f.originScope)).toEqual(old);
    expect(f.store.turn(message.turnId!)?.status).toBe('accepted');
  });
  it('A011: production preflight reports actual configured profile and complete installed methods separately from missing native qualification, without issuing a Run',()=>{
    const f=fixture({officialMethod:true}),methods=f.methodStore!,key=methods.officialId('grilling'),pkg=methods.status(key)!;
    const agents={
      configs:()=>[{id:'profile',name:'Synthetic metadata',toolId:'tool',kind:'codex',source:'provider' as const,providerId:'provider',models:['sample'],defaultModel:'sample',homeVisible:true,isDefault:true,loggedOut:false,nameCustomized:true,order:1,available:true,legacyReason:null}],
      tools:()=>[{id:'tool',kind:'codex',executable:'fixture-native',version:'fixture-version',installed:true,login:'api' as const}],
      providers:()=>[{id:'provider',name:'Fixture',preset:null,endpoints:{responses:'http://127.0.0.1:1'},authType:'bearer' as const,hasKey:true,identityRevision:1,recommended:{},refreshedAt:null,
        models:[{id:'sample',name:'Sample',contextWindow:null,offline:false,availability:{codex:'available' as const,claude:'untested' as const},codex:{reasoningLevels:['high'],defaultReasoning:'high',inputModalities:['text' as const],supportVerbosity:false}}]}],
    };
    expect(observeBotProfile(agents,f.leader.revision.config.model).ready).toBe(true);
    expect(observeBotProfile(agents,{kind:'profile',profileId:'profile',model:'sample',effort:'other'})).toMatchObject({ready:false,reason:expect.stringContaining('目标档位')});
    const budget=new BotBudgetService(f.works),qualification=new BotNativeQualification({agents,methods,plans:f.plans,budget,
      registry:{list:()=>({items:[],skillAgents:[],autoManage:false,newCount:0})}});
    const plan=f.submit(f.doc([f.task('one',f.author,{methods:[{capabilityId:key,packageDigest:pkg.packageDigest,reason:'本次需要完整方法'}]})]));
    expect(plan.state).toBe('validated');
    const launch=new BotLaunchService(f.works,f.teams,qualification.launch),input=f.launchInput(plan),receipt=launch.prepareWork(input);
    const state=(key:string)=>receipt.checks.find(c=>c.key===key);
    expect(receipt.state).toBe('rejected');expect(receipt.run).toBeNull();expect(state('goal-and-plan')?.state).toBe('verified');expect(state('budget')?.state).toBe('verified');
    expect(state('profile-and-model')).toMatchObject({state:'blocked',actual:expect.stringContaining('尚需实际原生证明')});
    expect(state('required-methods')).toMatchObject({state:'blocked',actual:expect.stringContaining('原生完整加载')});
    expect(state('enforced-access')?.state).toBe('blocked');expect(state('role-continuity')?.state).toBe('blocked');expect(f.count('bot_work_runs')).toBe(0);
    budget.savePolicy({...f.originScope,expectedRevisionId:null,policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:{currency:'USD',maxMicros:1}},reason:'受控夹具硬限'});
    const again=launch.prepareWork({...input,clientRequestId:randomUUID(),previousRejectedReceiptId:receipt.receipt?.id});
    expect(again.checks.find(c=>c.key==='budget')).toMatchObject({state:'blocked',actual:expect.stringContaining('金额')});
    expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_plan_nodes')).toBe(0);
  });
  it('R02: one actual task is sufficient; candidate does not expand before original acceptance, old Task retained',()=>{
    const f=fixture(),p=f.submit(f.doc(),'first');
    expect(p.state).toBe('validated');expect(p.diagnostics).toEqual([]);expect(p.source.taskId).toBe(f.actor.taskId);expect(p.source.runId).toBe(f.actor.runId);
    expect(f.submit(f.doc(),'first')).toEqual(p);
    expect(()=>f.submit(f.doc(undefined,{purpose:'Other'}),'first')).toThrow('其他意图');
    expect(f.count('bot_plan_nodes')).toBe(0);expect(f.count('bot_work_runs')).toBe(0);expect(f.count('agent_tasks')).toBe(1);
    const accepted=f.accept(p);expect(accepted.state).toBe('accepted');
    const current=f.plans.getCurrentPlan(f.scope);expect(current.sealed?.id).toBe(p.id);expect(current.sealed?.state).toBe('sealed');
    const nodes=f.plans.listCurrentNodes({...f.scope,workRunId:accepted.run?.id});
    expect(nodes).toHaveLength(1);expect(nodes[0]).toMatchObject({nodeKey:'one',state:'pending',dependencies:[]});
    expect(f.actors.resolve(f.source)).toMatchObject({phase:'accepted',workRunId:accepted.run?.id,taskId:f.actor.taskId});
    expect(f.count('agent_tasks')).toBe(1);expect(f.count('bot_work_runs')).toBe(1);
  });
  it('R02: aggregate multiple semantic failures and preserve rejected raw candidate; valid resubmission is a new revision',()=>{
    const f=fixture(),foreign=f.other.members[0],fake=f.task('one',foreign,{stageId:'missing',dependsOn:[{itemId:'two'},{itemId:'missing'}],
      acceptanceCriteriaIds:['fake'],validation:[{key:'bad',criterionIds:['AC1'],expected:'wrong binding'}],
      inputs:[{kind:'output',source:{node:{itemId:'two'},outputKey:'absent'},artifactType:'doc',versionPolicy:'current'}]});
    const other=f.task('two',f.author,{dependsOn:[{itemId:'one'},{itemId:'two'}],methods:[{capabilityId:'unbound',packageDigest:'b'.repeat(64),reason:'not bound'}],
      access:{mode:'enforced-read-only',policyRef:'fixture',workspace:'shared-directory',paths:[{path:'x',operation:'write'}]},acceptanceCriteriaIds:[],validation:[{key:'x',criterionIds:[],expected:'none'}]});
    const invalid=f.doc([fake,other],{delivery:[{node:{itemId:'missing'},outputKey:'not'}]});
    const rejected=f.submit(invalid,'bad');
    expect(rejected.state).toBe('rejected');expect(rejected.original).toEqual(invalid);
    for(const code of ['missing-stage','member-unavailable','missing-dependency','self-dependency','dependency-cycle','missing-criterion','validation-reference','input-output','method-binding','read-only-write','criterion-uncovered','delivery-output','unreachable-delivery'])
      expect(rejected.diagnostics.map(d=>d.code)).toContain(code);
    expect(f.plans.getCurrentPlan(f.scope).candidate).toBeNull();expect(f.count('bot_plan_nodes')).toBe(0);
    const corrected=f.submit(f.doc(undefined,{baseRevisionId:rejected.id,revisionReason:'Correct the actual references'}));
    expect(corrected.state).toBe('validated');expect(corrected.ordinal).toBe(2);expect(f.plans.listPlans(f.scope).map(p=>p.state)).toEqual(['validated','rejected']);
  });
  it('R12/R32 verifies the actual installed complete official method hash, not a model-supplied fake or changed attachment',()=>{
    const f=fixture({officialMethod:true}),methods=f.methodStore!,id=methods.officialId('grilling'),actual=methods.status(id)!;
    const method={capabilityId:id,packageDigest:'b'.repeat(64),reason:'actual selected method'};
    const invalid=f.submit(f.doc([f.task('one',f.author,{methods:[method]})]));
    expect(invalid.state).toBe('rejected');expect(invalid.diagnostics.map(d=>d.code)).toContain('method-version');
    const good=f.submit(f.doc([f.task('one',f.author,{methods:[{...method,packageDigest:actual.packageDigest}]})],{baseRevisionId:invalid.id,revisionReason:'Use actual current registered package'}));
    expect(good.state).toBe('validated');
    const path=join(methods.read(id,actual.packageDigest,false).root,'CHECKS.md');chmodSync(path,0o600);writeFileSync(path,'changed after planning');
    const receipt=f.replicaLaunch.prepareWork(f.launchInput(good));
    expect(receipt.state).toBe('rejected');expect(receipt.checks.find(c=>c.key==='goal-and-plan')?.state).toBe('blocked');expect(f.count('bot_work_runs')).toBe(0);
  });
  it('R03/B016 explicit valid candidate supersedes default only with recorded selection, no silent alternate',()=>{
    const f=fixture(),team=f.teams.getTeam({projectId:f.team.projectId,teamId:f.team.id});
    const added=f.teams.addMember({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,templateId:f.author.templateId,templateRevisionId:f.author.revision.sourceTemplateRevisionId});
    const other=added.members.find(m=>m.id!==f.author.id&&m.templateId===f.author.templateId)!;
    f.teams.saveRules({projectId:added.projectId,teamId:added.id,expectedTeamRevision:added.configRevision,expectedRuleRevisionId:added.ruleRevision.id,
      rules:{...added.ruleRevision.rules,roleDefaults:[{roleKey:'author',instanceId:f.author.id}]}});
    const rejected=f.submit(f.doc([f.task('one',other)]));expect(rejected.state).toBe('rejected');expect(rejected.diagnostics.some(x=>x.code==='role-default')).toBe(true);
    const allowed=f.submit(f.doc([f.task('one',other,{selection:{kind:'explicit',reason:'明确选择独立第二位'}})],{baseRevisionId:rejected.id,revisionReason:'按真实显式决定'}));
    expect(allowed.state).toBe('validated');
    const proof=f.replicaLaunch.prepareWork({...f.launchInput(allowed),selectedRoles:[{roleKey:'author',instanceId:other.id}]});
    expect(proof.state).toBe('prepared');
  });
  it('R18: one-level group has explicit entry and exit, exact output references and flattened real predecessor tasks',()=>{
    const f=fixture(),group:PlanInput['entries'][number]={kind:'group',id:'g',stageId:'phase',goal:'parallel preparation',dependsOn:[],
      entryTicketIds:['a','b'],exitTicketIds:['c'],tickets:[
        f.ticket('a',f.author),f.ticket('b',f.tester),
        f.ticket('c',f.author,{dependsOn:[{itemId:'g',ticketId:'a'},{itemId:'g',ticketId:'b'}],inputs:[
          {kind:'output',source:{node:{itemId:'g',ticketId:'a'},outputKey:'out'},artifactType:'document',versionPolicy:'current'},
          {kind:'output',source:{node:{itemId:'g',ticketId:'b'},outputKey:'out'},artifactType:'document',versionPolicy:'current'},
        ]}),
      ]};
    const final=f.task('one',f.leader,{dependsOn:[{itemId:'g'}],inputs:[{kind:'output',source:{node:{itemId:'g',ticketId:'c'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}]});
    const p=f.submit(f.doc([group,final]));expect(p.diagnostics).toEqual([]);expect(p.state).toBe('validated');
    const run=f.accept(p),nodes=f.plans.listCurrentNodes({...f.scope,workRunId:run.run?.id});
    expect(nodes.map(n=>n.nodeKey)).toEqual(['g/a','g/b','g/c','one']);
    expect(nodes.find(n=>n.nodeKey==='g/c')?.dependencies).toEqual(['g/a','g/b']);expect(nodes.find(n=>n.nodeKey==='one')?.dependencies).toEqual(['g/c']);
    expect(f.count('agent_tasks')).toBe(1); // no fabricated worker, no group barrier as Agent
  });
  it('R18: illegal group boundary, cross group references and nested group are rejected with no expansion',()=>{
    const f=fixture(),group={kind:'group' as const,id:'g',stageId:'phase',goal:'bad group',dependsOn:[],entryTicketIds:['b'],exitTicketIds:['a'],
      tickets:[f.ticket('a'),f.ticket('b',f.tester,{dependsOn:[{itemId:'g',ticketId:'a'}]})]};
    const final=f.task('one',f.leader,{dependsOn:[{itemId:'g',ticketId:'b'}]});
    const p=f.submit(f.doc([group,final]));
    for(const code of ['group-entry','group-exit','missing-dependency'])expect(p.diagnostics.map(d=>d.code)).toContain(code);
    const bad=f.submit({...f.doc([group,final]),entries:[{...group,tickets:[{...group}]}]});
    expect(bad.diagnostics.some(d=>d.code==='schema-invalid')).toBe(true);expect(f.count('bot_plan_nodes')).toBe(0);
  });
  it('R02/R06: independent writers cannot claim overlapping paths; with an explicit real dependency allowed',()=>{
    const f=fixture(),write=(path:string):TaskInput['access']=>({mode:'write',policyRef:'fixture',workspace:'isolated-worktree',paths:[{path,operation:'write'}]});
    const first=f.task('one',f.author,{access:write('src')}),second=f.task('two',f.tester,{access:write('src/page.ts')});
    const delivery=[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'}],p=f.submit(f.doc([first,second],{delivery}));
    expect(p.diagnostics.some(d=>d.code==='write-overlap')).toBe(true);
    const fixed=f.submit(f.doc([first,{...second,dependsOn:[{itemId:'one'}]}],{delivery,baseRevisionId:p.id,revisionReason:'Sequence true writes'}));
    expect(fixed.state).toBe('validated');
    const unsafe=f.submit(f.doc([{...first,access:write('../out')}],{baseRevisionId:fixed.id,revisionReason:'test rejection'}));
    expect(unsafe.state).toBe('rejected');expect(unsafe.diagnostics.some(d=>d.code==='schema-invalid')).toBe(true);
  });
  it('R07/R08: frozen typed rule, exact dimensions and concrete independent member; overlapping review does not dispatch twice',()=>{
    const f=fixture();
    f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,
      review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
    const team=f.teams.getTeam({projectId:f.scope.projectId,teamId:f.scope.teamId}),ruleId=randomUUID();
    f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,
      rules:{ordinaryBugReview:{kind:'default-skip'},rules:[{id:ruleId,name:'two dimensions',enabled:true,when:[{kind:'artifact-type',value:'document'}],
        checks:[{key:'independent',kind:'review',memberId:f.reviewer.id,dimensions:['技术','业务'],independentOf:['author'],predecessorKeys:[]}]}]}});
    const first=f.task('one',f.author),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
      inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
      outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:[{key:'review',criterionIds:[],expected:'actual independent evidence'}]});
    const bad=f.submit(f.doc([first,review]));expect(bad.diagnostics.map(d=>d.code)).toEqual(expect.arrayContaining(['member-review-required','rule-check-required']));
    const check={binding:{kind:'team-rule' as const,ruleId,checkKey:'independent'},target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['技术','业务']};
    const wrong=f.submit(f.doc([first,review],{checks:[{...check,dimensions:['技术']}],baseRevisionId:bad.id,revisionReason:'not sufficient'}));
    expect(wrong.diagnostics.some(d=>d.code==='rule-dimensions')).toBe(true);
    const ok=f.submit(f.doc([first,review],{checks:[check],baseRevisionId:wrong.id,revisionReason:'Use exact review'}));
    expect(ok.state).toBe('validated');expect(ok.document?.checks).toHaveLength(1);
    const accepted=f.accept(ok);expect(f.plans.listCurrentNodes({...f.scope,workRunId:accepted.run?.id})).toHaveLength(2);
  });
  it('R02: actual leader/source/profile/started native identity are necessary; no normal task grants planning rights',()=>{
    const f=fixture(),fake=f.live(f.author);
    expect(()=>f.plans.submitPlan({taskId:fake.taskId,runId:fake.runId,turnId:fake.turnId},{workId:f.work.id,clientRequestId:'wrong',document:f.doc()})).toThrow('不是受管');
    f.actors.register({...f.scope,instanceId:f.author.id,instanceRevisionId:f.author.revision.id,taskId:fake.taskId,context:{phase:'preparation'}});
    expect(()=>f.plans.submitPlan({taskId:fake.taskId,runId:fake.runId,turnId:fake.turnId},{workId:f.work.id,clientRequestId:'wrong',document:f.doc()})).toThrow('负责人');
    const wrongProfile=f.live(f.tester,'wrong-profile');
    expect(()=>f.actors.register({...f.scope,instanceId:f.tester.id,instanceRevisionId:f.tester.revision.id,taskId:wrongProfile.taskId,context:{phase:'preparation'}})).toThrow('Profile');
    expect(()=>f.plans.submitPlan({...f.source,turnId:randomUUID()},{workId:f.work.id,clientRequestId:'forged',document:f.doc()})).toThrow('当前身份');
    f.current.active=false;expect(()=>f.submit(f.doc())).toThrow('实际宿主');f.current.active=true;
    expect(f.count('bot_plan_revisions')).toBe(0);
    f.store.endTurn(f.source.turnId,'completed');expect(()=>f.submit(f.doc())).toThrow('身份不可核');expect(f.count('bot_plan_revisions')).toBe(0);
  });
  it('R04: preparing plan before user confirmation retains refused candidate; actual role revocation blocks launch',()=>{
    const f=fixture({unconfirmed:true}),p=f.submit(f.doc());
    expect(p.diagnostics.some(d=>d.code==='requirement-unconfirmed')).toBe(true);expect(f.count('bot_work_runs')).toBe(0);
    const g=fixture(),ok=g.submit(g.doc());g.actors.revoke(g.actor.taskId);
    const rejected=g.replicaLaunch.prepareWork(g.launchInput(ok));expect(rejected.state).toBe('rejected');expect(rejected.checks.find(c=>c.key==='goal-and-plan')?.state).toBe('blocked');
    expect(g.count('bot_work_runs')).toBe(0);
  });
  it('R03: actual unused member execution drift blocks original plan; display-only leader edit leaves role execution intact',()=>{
    const f=fixture(),p=f.submit(f.doc());
    f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.leader.id,expectedRevisionId:f.leader.revision.id,review:f.leader.revision.review,
      config:{...f.leader.revision.config,name:'New display only',description:'Display changed'}});
    expect(f.actors.resolve(f.source).memberRevisionId).toBe(f.leader.revision.id);
    const accepted=f.accept(p);expect(accepted.state).toBe('accepted');
    const g=fixture(),q=g.submit(g.doc());
    g.teams.updateMember({projectId:g.scope.projectId,teamId:g.scope.teamId,instanceId:g.tester.id,expectedRevisionId:g.tester.revision.id,review:g.tester.revision.review,
      config:{...g.tester.revision.config,soul:'Actual different role instructions'}});
    const blocked=g.replicaLaunch.prepareWork(g.launchInput(q));expect(blocked.state).toBe('rejected');expect(g.count('bot_work_runs')).toBe(0);
  });
  it('B023: configuration drift on original accept preserves the previously verified preparation and stores actual terminal plan diagnostics',()=>{
    const f=fixture(),plan=f.submit(f.doc()),input=f.launchInput(plan),prepared=f.replicaLaunch.prepareWork(input);
    expect(prepared.state).toBe('prepared');expect(prepared.checks.every(c=>c.state==='verified')).toBe(true);
    f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.tester.id,expectedRevisionId:f.tester.revision.id,review:f.tester.revision.review,
      config:{...f.tester.revision.config,soul:'actual changed execution role'}});
    const rejected=f.replicaLaunch.acceptWork({...f.originScope,clientRequestId:prepared.clientRequestId,prepareId:prepared.prepareId,intentDigest:prepared.intentDigest});
    expect(rejected.receipt?.reason).toBe('configuration-drift');expect(rejected.checks).toEqual(prepared.checks);
    expect(rejected.settlementChecks?.find(c=>c.key==='goal-and-plan')).toMatchObject({state:'blocked',actual:expect.stringContaining('漂移')});
    expect(rejected.run).toBeNull();expect(f.count('bot_work_runs')).toBe(0);
    expect(f.replicaLaunch.getLaunchReceipt({...f.originScope,clientRequestId:prepared.clientRequestId})).toEqual(rejected);
  });
  it('R18/R19: formal revision can preserve issued contracts and add independent pending work, cannot mutate issued node or unknown',()=>{
    const f=fixture(),p=f.submit(f.doc()),accepted=f.accept(p),runId=accepted.run?.id;
    expect(accepted.state).toBe('accepted');
    // Controlled persisted state fixture for structural revision guard; actual
    // runtime claim/receipt unit is separate and never inferred here.
    f.db.prepare("UPDATE bot_plan_nodes SET state='unknown',version=2 WHERE plan_revision_id=? AND node_key='one'").run(p.id);
    const wrong=f.submit(f.doc([f.task('one',f.author,{goal:'Changed unknown original'})],{baseRevisionId:p.id,revisionReason:'invalid mutate'}));
    expect(wrong.state).toBe('rejected');expect(wrong.diagnostics.map(d=>d.code)).toContain('issued-node-frozen');
    expect(f.plans.getCurrentPlan(f.scope).latest?.id).toBe(wrong.id);expect(f.plans.getCurrentPlan(f.scope).sealed?.id).toBe(p.id);
    const extra=f.task('extra',f.tester),next=f.submit(f.doc([f.task('one'),extra],{baseRevisionId:p.id,revisionReason:'Independent new pending item',
      delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'extra'},outputKey:'out'}]}));
    expect(next.state).toBe('validated');const sealed=f.plans.applyRevision(f.source,{id:next.id,digest:next.digest});
    expect(sealed.state).toBe('sealed');const nodes=f.plans.listCurrentNodes({...f.scope,workRunId:runId});
    expect(nodes.find(n=>n.nodeKey==='one')).toMatchObject({state:'unknown',version:2});expect(nodes.find(n=>n.nodeKey==='extra')).toMatchObject({state:'pending',version:1});
    expect(f.plans.getPlan({...f.scope,revisionId:p.id}).state).toBe('superseded');expect(f.count('bot_work_runs')).toBe(1);
  });
  it('R02/B022: confirmation includes machine-addressable criteria; empty legacy drafts remain readable but not confirmed',()=>{
    const f=fixture({unconfirmed:true});
    const revised=f.works.reviseRequirement({...f.originScope,expectedRevisionId:f.work.requirement.id,requirement:{
      title:'Still clarifying',markdown:'Need concrete acceptance',workTypeId:null,attachments:[],acceptanceCriteria:[],
    }});
    expect(revised.requirement.acceptanceCriteria).toEqual([]);
    expect(()=>f.works.confirmRequirement({...f.originScope,revisionId:revised.requirement.id,contentDigest:revised.requirement.digest})).toThrow('验收条件');
    expect(f.works.getWork(f.originScope).state).toBe('draft');
  });
});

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
function executionFixture({withReview=true,officialMethod=false,gitFlow=false,deferredFlow=false}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;deferredFlow?:boolean}={}){
  const f=fixture({officialMethod});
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
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome};
}
describe('DEV-03B governed handoff, artifact, evidence and quality ledgers (actual SQLite/files and M14 rows; explicit synthetic authority)',()=>{
  it('B028/B029: exact M14 command/file/tool metadata and history search across real scoped pagination, not another turn',()=>{
    const f=executionFixture({withReview:false}),reserved=f.reserve('one'),child=f.childFor(reserved.id,f.author);
    const item=(key:string,type:Parameters<typeof f.store.upsertItem>[0]['type'],payload:unknown)=>f.store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:key,type,payload,terminalState:'completed'});
    item('command-original','command_execution',{command:"printf 'ordinary fixture text'",cwd:f.dir,exitCode:0,output:'ordinary fixture result'});
    item('change-original','file_change',{changes:[{path:'docs/fixture-document.md',kind:{type:'update'}}]});
    item('tool-original','tool_call',{name:'FixtureRead',input:{path:'docs/fixture-document.md'},output:'normal data'});
    item('early-original','assistant_message',{text:'独有早期查找 marker-FOUND'});
    let page=f.attempts.timelineForUser(f.runId,reserved.id);
    expect(page.turnId).toBe(child.turnId);
    expect(page.items.find(v=>v.type==='command_execution')?.fields).toContainEqual({label:'原命令',text:"printf 'ordinary fixture text'"});
    expect(page.items.find(v=>v.type==='file_change')?.fields).toContainEqual({label:'文件变更',text:'docs/fixture-document.md · update'});
    expect(page.items.find(v=>v.type==='tool_call')?.fields).toContainEqual({label:'原工具',text:'FixtureRead'});
    // The complete search must find a row that predates the first 500
    // scanned rows, without ever using a broader task/project query.
    f.store.tx(()=>{for(let i=0;i<510;i++)item('long-'+i,'assistant_message',{text:'ordinary history '+i});});
    f.store.upsertItem({taskId:f.actor.taskId,turnId:f.actor.turnId,runId:f.actor.runId,nativeKey:'wrong-owner',type:'assistant_message',payload:{text:'marker-FOUND-other work'},terminalState:'completed'});
    page=f.attempts.timelineForUser(f.runId,reserved.id);expect(page.items).toHaveLength(100);expect(page.before).not.toBeNull();
    const first=f.attempts.timelineForUser(f.runId,reserved.id,undefined,'marker-found');
    expect(first.items).toEqual([]);expect(first.before).not.toBeNull();
    const second=f.attempts.timelineForUser(f.runId,reserved.id,first.before!,'marker-found');
    expect(second.items).toHaveLength(1);expect(second.items[0].text).toContain('独有早期查找');expect(second.before).toBeNull();
    expect(()=>f.attempts.timelineForUser(randomUUID(),reserved.id)).toThrow('作用域');
    expect(f.attempts.row(reserved.id).agent_turn_id).toBeNull(); // read-only view derives from original M14 receipt
  });
  it('A006: confirmed running scope change preserves original receipt and versions, retires stale prior plan, and requires safe same-author rework (synthetic native proof only)',()=>{
    const f=executionFixture({withReview:false}),prior=f.reserve('one'),originalChild=f.childFor(prior.id,f.author);
    f.store.upsertItem({taskId:originalChild.taskId,turnId:originalChild.turnId,runId:originalChild.runId,nativeKey:'old-exact-reply',type:'assistant_message',payload:{text:'原尝试独立结果'},terminalState:'completed'});
    const original=f.publish(prior.id,originalChild);f.validation(prior.id,originalChild,original.ref);expect(f.finish(prior.id,originalChild).status).toBe('PASS');
    const launchBefore=f.db.prepare('SELECT id,confirmation_id,snapshot_id,launch_receipt_id FROM bot_work_runs WHERE id=?').get(f.runId);
    const old=f.works.getWork(f.originScope),key=randomUUID(),proposal=f.works.proposeAcceptedRequirementChange({...f.originScope,clientRequestId:key,expectedRevisionId:old.requirement.id,expectedRunVersion:old.run!.version,
      requirement:{title:'新确认范围',markdown:'明确更新原业务验收边界。',workTypeId:null,acceptanceCriteria:old.requirement.acceptanceCriteria,attachments:[]}});
    expect(proposal.state).toBe('pending');expect(f.works.getWork(f.originScope).requirement).toEqual(old.requirement);
    expect(f.works.getWork(f.originScope).run?.state).toBe('paused');
    const rejected=f.submit(f.doc([f.task('one')],{baseRevisionId:f.checked.id,revisionReason:'not yet approved'}));
    expect(rejected.diagnostics.map(d=>d.code)).toContain('requirement-change-pending');
    const settled=f.works.decideAcceptedRequirementChange({...f.originScope,clientRequestId:key,candidateRevisionId:proposal.candidateRevisionId,candidateDigest:proposal.candidateDigest,decision:'confirm'});
    expect(settled.state).toBe('confirmed');const updated=f.works.getWork(f.originScope);
    expect(updated.run?.id).toBe(old.run?.id);expect(updated.run?.state).toBe('awaiting-continue');expect(updated.requirement.id).toBe(proposal.candidateRevisionId);
    expect(updated.confirmation?.id).not.toBe(old.confirmation?.id);expect(f.db.prepare('SELECT id,confirmation_id,snapshot_id,launch_receipt_id FROM bot_work_runs WHERE id=?').get(f.runId)).toEqual(launchBefore);
    expect(f.works.getRequirement({...f.originScope,revisionId:old.requirement.id})).toEqual(old.requirement);
    expect(()=>f.repo.assertInputsCurrent(f.runId,original.inputs)).toThrow('需求版本已变化');
    expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
    const doc=f.doc([f.task('one',f.author,{inputs:[{kind:'requirement',revisionId:updated.requirement.id,digest:updated.requirement.digest}]})],{
      requirement:{revisionId:updated.requirement.id,digest:updated.requirement.digest},baseRevisionId:f.checked.id,revisionReason:'原用户已确认新范围'});
    const leadSource={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    const next=f.submit(doc);expect(next.state).toBe('validated');expect(f.plans.applyRevision(leadSource,{id:next.id,digest:next.digest}).state).toBe('sealed');
    expect(f.plans.hostRun(f.runId).nodes[0].row.state).toBe('pending');
    expect(f.repo.exact(f.runId,original.ref).markdown).toBe(original.markdown);
    // Only a controlled local fixture resumes the already sealed plan here.
    // No real native, external model or current ACL is asserted.
    f.db.prepare("UPDATE bot_work_runs SET state='running' WHERE id=?").run(f.runId);
    expect(()=>f.reserve('one')).toThrow('安全返工合同');
    const redo=f.attempts.reserveReattempt(leadSource,f.input('one'),prior.id,'business-rework');
    const newChild=f.childFor(redo.id,f.author,originalChild);expect(newChild.taskId).toBe(originalChild.taskId);expect(newChild.turnId).not.toBe(originalChild.turnId);
    f.store.upsertItem({taskId:newChild.taskId,turnId:newChild.turnId,runId:newChild.runId,nativeKey:'new-exact-reply',type:'assistant_message',payload:{text:'新版尝试独立结果'},terminalState:'completed'});
    const newer=f.publish(redo.id,newChild);expect(newer.ref.versionId).not.toBe(original.ref.versionId);f.validation(redo.id,newChild,newer.ref);expect(f.finish(redo.id,newChild).status).toBe('PASS');
    expect(f.attempts.timelineForUser(f.runId,prior.id).items.some(v=>v.text==='原尝试独立结果')).toBe(true);
    expect(f.attempts.timelineForUser(f.runId,prior.id).items.some(v=>v.text==='新版尝试独立结果')).toBe(false);
    expect(f.attempts.timelineForUser(f.runId,redo.id).turnId).toBe(newChild.turnId);
    expect(f.quality.deliveryReadiness(f.runId).ready).toBe(true);expect(f.count('bot_work_runs')).toBe(1);
  });
  it('A006: original unknown or unsettled attempt prevents confirming a staged new scope; rejection preserves the exact prior confirmation',()=>{
    const f=executionFixture({withReview:false}),pending=f.reserve('one'),old=f.works.getWork(f.originScope),key=randomUUID();
    const p=f.works.proposeAcceptedRequirementChange({...f.originScope,clientRequestId:key,expectedRevisionId:old.requirement.id,expectedRunVersion:old.run!.version,
      requirement:{title:'Unsettled candidate',markdown:'New proposed scope only',workTypeId:null,acceptanceCriteria:old.requirement.acceptanceCriteria,attachments:[]}});
    const d={...f.originScope,clientRequestId:key,candidateRevisionId:p.candidateRevisionId,candidateDigest:p.candidateDigest};
    expect(()=>f.works.decideAcceptedRequirementChange({...d,decision:'confirm'})).toThrow('尚未安全收尾');
    expect(f.works.pendingAcceptedRequirementChange(f.originScope)?.state).toBe('pending');
    expect(f.works.getWork(f.originScope).confirmation).toEqual(old.confirmation);
    const rejected=f.works.decideAcceptedRequirementChange({...d,decision:'reject'});
    expect(rejected.state).toBe('rejected');expect(f.works.decideAcceptedRequirementChange({...d,decision:'reject'})).toEqual(rejected);
    expect(f.works.pendingAcceptedRequirementChange(f.originScope)).toBeNull();
    expect(f.attempts.row(pending.id).state).toBe('prepared');expect(f.works.getWork(f.originScope).requirement).toEqual(old.requirement);
    expect(()=>f.works.decideAcceptedRequirementChange({...d,decision:'confirm'})).toThrow('已终结');
  });
  it('R34/R18: prepared handoff is immutable and one original key; unauthenticated or unknown result never issues twice',()=>{
    const f=executionFixture(),p=f.reserve('one');
    expect(f.reserve('one')).toEqual(p);
    expect(p.actual.taskId).toBeNull();
    expect(()=>f.reserve('one','Different intent')).toThrow('异意图');
    expect(()=>f.reserve('after')).toThrow('前置');
    // Work source is always the original actual lead, not UI IDs.
    const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    f.authority.dispatch=false;expect(()=>f.attempts.beginDispatch(lead,p.id)).toThrow('准入');
    f.authority.dispatch=true;
    const issued=f.attempts.beginDispatch(lead,p.id);expect(issued.mayIssueNative).toBe(true);
    expect(f.attempts.beginDispatch(lead,p.id).mayIssueNative).toBe(false);
    const unknown=f.attempts.reconcileDelegation(p.id);expect(unknown.state).toBe('unknown');
    expect(f.attempts.beginDispatch(lead,p.id).mayIssueNative).toBe(false);
    expect(f.reserve('one').requestKey).toBe(p.requestKey);expect(f.attempts.listInternal(f.runId)).toHaveLength(1);
    const handoff=f.attempts.handoffForUser(f.runId,p.id);expect(handoff.markdown).toContain('当前任务交接单');expect(handoff.markdown).toContain(p.inputDigest);
    expect(()=>f.attempts.readHandoff(lead,p.id)).toThrow();
  });
  it('R07/R08/R34: exact current author output, separate actual independent dimensions, no downstream before current receipt and actual terminal',()=>{
    const f=executionFixture(),a=f.reserve('one'),author=f.childFor(a.id,f.author);
    const handoff=f.attempts.readHandoff(f.source(author),a.id);expect(handoff.content.digest).toBe(a.handoff.content.digest);
    expect(()=>f.artifacts.submit(f.source(author),{attemptId:a.id,clientRequestId:'bad',outputKey:'out',sections:{goal:'missing'},gitCandidate:null})).toThrow('必要段落');
    const art=f.publish(a.id,author);expect(art.markdown).toContain('## 成果及准确引用');
    expect(f.publish(a.id,author)).toEqual(art);
    expect(()=>f.artifacts.submit(f.source(author),{attemptId:a.id,clientRequestId:'new-key',outputKey:'out',sections:f.sections('generic'),gitCandidate:null})).toThrow('不可覆盖');
    expect(()=>f.reserve('review')).toThrow('前置');f.validation(a.id,author,art.ref);expect(f.finish(a.id,author).status).toBe('WAITING');
    expect(f.quality.artifactGates(f.runId,art.ref)[0].status).toBe('NOT_EXECUTED');
    expect(()=>f.reserve('after')).toThrow('前置');
    const r=f.reserve('review'),reviewer=f.childFor(r.id,f.reviewer);
    expect(r.inputs.some(i=>i.kind==='artifact'&&i.artifact.versionId===art.ref.versionId)).toBe(true);
    expect(()=>f.artifacts.submit(f.source(author),{attemptId:r.id,clientRequestId:'forged-reviewer',outputKey:'report',sections:f.sections('review'),gitCandidate:null})).toThrow();
    const report=f.publish(r.id,reviewer,'report','review');f.validation(r.id,reviewer,report.ref);
    const outcome=f.reviewOutcome(r.id,reviewer,art.ref,report.ref,'PASS');expect(outcome.receipt.verdict).toBe('PASS');
    expect(f.quality.submitReview(f.source(reviewer),outcome.input)).toEqual(outcome.receipt);
    expect(f.evidence.forAttempt(f.runId,r.id)).toHaveLength(2); // one actual proof covers both dimensions
    expect(f.quality.artifactGates(f.runId,art.ref)[0].status).toBe('WAITING');
    expect(f.quality.artifactGates(f.runId,art.ref)[0].dimensions?.map(d=>[d.name,d.verdict])).toEqual([['技术','PASS'],['业务','PASS']]);
    expect(()=>f.reserve('after')).toThrow('前置');f.finish(r.id,reviewer);
    expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');
    expect(f.quality.artifactGates(f.runId,art.ref)[0].status).toBe('PASS');
    expect(f.reserve('after').inputs.some(i=>i.kind==='artifact'&&i.artifact.digest===art.ref.digest)).toBe(true);
  });
  it('R08: four different current versions/business FAILs, same actual original child Tasks, no fifth automatic rework',()=>{
    const f=executionFixture();
    let authorAttempt=f.reserve('one'),author=f.childFor(authorAttempt.id,f.author),reviewAttempt:ReturnType<typeof f.reserve>|null=null,reviewer:ReturnType<typeof f.childFor>|undefined;
    let artifactId='',oldVersionId='';
    for(let round=1;round<=4;round++){
      const art=f.publish(authorAttempt.id,author);artifactId=art.artifactId;expect(art.ref.ordinal).toBe(round);
      if(oldVersionId)expect(f.repo.history(f.runId,artifactId).some(v=>v.ref.versionId===oldVersionId&&!v.current)).toBe(true);
      oldVersionId=art.ref.versionId;f.validation(authorAttempt.id,author,art.ref);f.finish(authorAttempt.id,author);
      const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
      reviewAttempt=reviewAttempt?f.attempts.reserveReattempt(lead,f.input('review','Review the new current version '+round),reviewAttempt.id,'business-rework'):f.reserve('review');
      reviewer=f.childFor(reviewAttempt.id,f.reviewer,reviewer);
      const report=f.publish(reviewAttempt.id,reviewer,'report','review');f.validation(reviewAttempt.id,reviewer,report.ref);
      const outcome=f.reviewOutcome(reviewAttempt.id,reviewer,art.ref,report.ref,'FAIL');
      expect(f.quality.failureCycle(artifactId,'member:'+f.author.id).count).toBe(round);
      expect(outcome.receipt.verdict).toBe('FAIL');
      const projected=f.quality.artifactGates(f.runId,art.ref)[0];
      expect(projected.dimensions?.map(d=>[d.name,d.verdict])).toEqual([['技术','FAIL'],['业务','PASS']]);
      expect(projected.targetVersionId).toBe(art.ref.versionId);
      expect(f.quality.recordedReviewsForAttempt(f.runId,authorAttempt.id).some(r=>r.id===outcome.receipt.id)).toBe(true);
      expect(f.repo.forAttempt(f.runId,authorAttempt.id).map(a=>a.ref)).toContainEqual(art.ref);
      expect(()=>f.quality.submitReview(f.source(reviewer!),{...outcome.input,clientRequestId:'rewrite',dimensions:outcome.input.dimensions.map(d=>({...d,verdict:'BLOCKED'}))})).toThrow();
      f.finish(reviewAttempt.id,reviewer);expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');
      if(round<4){
        authorAttempt=f.attempts.reserveReattempt(lead,f.input('one','Rework the verified current failure '+round),authorAttempt.id,'business-rework');
        author=f.childFor(authorAttempt.id,f.author,author);
      }
    }
    expect(f.quality.failureCycle(artifactId,'member:'+f.author.id)).toEqual({count:4,automaticReworkAllowed:false,executionFault:true});
    expect(f.db.prepare('SELECT state FROM bot_work_runs WHERE id=?').pluck().get(f.runId)).toBe('needs-user');
    const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    expect(()=>f.attempts.reserveReattempt(lead,f.input('one','Forbidden fifth'),authorAttempt.id,'business-rework')).toThrow('续接');
    expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(2);
    expect(f.repo.history(f.runId,artifactId)).toHaveLength(4);
    const admissions=new BotAdmissionService(f.store,new DirectoryQueue(f.store),f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'controlled-recovery-owner');
    const control=new BotWorkControl(f.works,f.plans,admissions,f.quality,{canContinue:()=>({ready:true,proof:{receiptId:'controlled-recovery',digest:'c'.repeat(64)}}),verifyCancellation:()=>null,verifyDelivery:()=>null});
    const runScope={projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId};
    const decide=(action:'continue'|'review-recovery',reviewFaultId?:string)=>({...runScope,clientRequestId:randomUUID(),expectedVersion:f.plans.hostRun(f.runId).run.version,action,reason:'Explicit bounded correction of the original independent failure',...(reviewFaultId?{reviewFaultId}:{})});
    const currentFault=f.quality.executionFaults(f.runId)[0];
    expect(currentFault).toMatchObject({failures:4,active:true,recoveryState:'awaiting-user'});
    expect(()=>control.decide(decide('continue'))).toThrow('有界');
    expect(()=>control.decide(decide('review-recovery',randomUUID()))).toThrow('原故障');
    f.authority.drain=false;
    expect(()=>control.decide(decide('review-recovery',currentFault.id))).toThrow('实际终态');
    f.authority.drain=true;
    const explicit=decide('review-recovery',currentFault.id),grant=control.decide(explicit);
    expect(control.decide(explicit)).toEqual(grant);
    expect(()=>control.decide(decide('review-recovery',currentFault.id))).toThrow('原故障');
    expect(f.quality.executionFaults(f.runId)[0]).toMatchObject({recoveryState:'authorized',decisionId:grant.id});
    authorAttempt=f.attempts.reserveReattempt(lead,f.input('one','Explicitly authorized one more correction'),authorAttempt.id,'business-rework');
    expect(f.quality.executionFaults(f.runId)[0]).toMatchObject({recoveryState:'in-progress'});
    author=f.childFor(authorAttempt.id,f.author,author);
    const next=f.publish(authorAttempt.id,author);f.validation(authorAttempt.id,author,next.ref);f.finish(authorAttempt.id,author);
    expect(next.ref.ordinal).toBe(5);
    reviewAttempt=f.attempts.reserveReattempt(lead,f.input('review','Same independent reviewer, new version after explicit authorization'),reviewAttempt!.id,'business-rework');
    reviewer=f.childFor(reviewAttempt.id,f.reviewer,reviewer);
    const report=f.publish(reviewAttempt.id,reviewer,'report','review');f.validation(reviewAttempt.id,reviewer,report.ref);f.reviewOutcome(reviewAttempt.id,reviewer,next.ref,report.ref,'FAIL');f.finish(reviewAttempt.id,reviewer);
    const faults=f.quality.executionFaults(f.runId);
    expect(faults[0]).toMatchObject({active:true,failures:5,recoveryState:'awaiting-user'});
    expect(faults.find(f=>f.id===currentFault.id)).toMatchObject({active:false,recoveryState:'historical',decisionId:grant.id});
    expect(()=>f.attempts.reserveReattempt(lead,f.input('one','Forbidden sixth without new decision'),authorAttempt.id,'business-rework')).toThrow('续接');
    expect(f.quality.failureCycle(artifactId,'member:'+f.author.id).count).toBe(5);
    expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(2);
    expect(f.repo.history(f.runId,artifactId)).toHaveLength(5);
  });
  it('R08: BLOCKED same target version may be verifiably retried, never counts as a clear business failure',()=>{
    const f=executionFixture(),a=f.reserve('one'),author=f.childFor(a.id,f.author),art=f.publish(a.id,author);
    f.validation(a.id,author,art.ref);f.finish(a.id,author);
    const r=f.reserve('review'),reviewer=f.childFor(r.id,f.reviewer),report=f.publish(r.id,reviewer,'report','review');
    f.validation(r.id,reviewer,report.ref);f.reviewOutcome(r.id,reviewer,art.ref,report.ref,'BLOCKED');
    f.finish(r.id,reviewer);expect(f.quality.refreshNode(f.runId,'one').status).toBe('BLOCKED');
    expect(f.quality.failureCycle(art.artifactId,'member:'+f.author.id).count).toBe(0);
    const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    f.authority.reattempt=false;expect(()=>f.attempts.reserveReattempt(lead,f.input('review','Resolved exact original blockage'),r.id,'verification-retry')).toThrow();
    f.authority.reattempt=true;
    const retry=f.attempts.reserveReattempt(lead,f.input('review','Resolved exact original blockage'),r.id,'verification-retry'),second=f.childFor(retry.id,f.reviewer,reviewer);
    expect(retry.inputs.some(i=>i.kind==='artifact'&&i.artifact.versionId===art.ref.versionId)).toBe(true);
    const nextReport=f.publish(retry.id,second,'report','review');f.validation(retry.id,second,nextReport.ref);f.reviewOutcome(retry.id,second,art.ref,nextReport.ref,'PASS');
    f.finish(retry.id,second);expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');expect(f.repo.history(f.runId,art.artifactId)).toHaveLength(1);
  });
  it('R05/R08: actual result identity/unknown/full-output/consumer receipt are distinct and idempotent',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),author=f.childFor(a.id,f.author),art=f.publish(a.id,author);
    f.validation(a.id,author,art.ref);f.finish(a.id,author);
    f.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(author.delegationId);
    const key={taskId:author.taskId,attemptId:author.agentAttemptId,resultRevision:1},consumer={key:'exact-consume',kind:'artifact',targetId:art.artifactId,inputDigest:art.ref.digest};
    const unknown=f.results.observe(a.id,key);expect(unknown.state).toBe('unknown');expect(()=>f.results.consume(f.runId,key,consumer)).toThrow('未知');
    f.resultState.state='received';const partial=f.results.observe(a.id,key);expect(partial.id).toBe(unknown.id);expect(partial.state).toBe('received');
    expect(()=>f.results.consume(f.runId,key,consumer)).toThrow('原件');
    f.resultState.complete=true;const complete=f.results.observe(a.id,key);expect(complete.id).toBe(unknown.id);expect(complete.proof.fullOutput?.complete).toBe(true);
    f.resultState.allowConsume=false;expect(()=>f.results.consume(f.runId,key,consumer)).toThrow('消费目标');
    f.resultState.allowConsume=true;const consumed=f.results.consume(f.runId,key,consumer);expect(consumed.state).toBe('consumed');
    expect(f.results.consume(f.runId,key,consumer)).toEqual(consumed);expect(f.results.observe(a.id,key)).toEqual(consumed);
    expect(()=>f.results.consume(f.runId,key,{...consumer,key:'different'})).toThrow('不同消费');
    expect(()=>f.results.observe(a.id,{...key,resultRevision:2})).toThrow('尚无');
    expect(f.results.list(f.runId)).toHaveLength(1);
  });
  it('R08/R13: missing original retained evidence cannot pass or let a stored completed status grant new work',()=>{
    const f=executionFixture(),a=f.reserve('one'),author=f.childFor(a.id,f.author),art=f.publish(a.id,author);
    f.validation(a.id,author,art.ref);f.finish(a.id,author);
    const r=f.reserve('review'),reviewer=f.childFor(r.id,f.reviewer),report=f.publish(r.id,reviewer,'report','review');
    f.validation(r.id,reviewer,report.ref);f.reviewOutcome(r.id,reviewer,art.ref,report.ref,'PASS');f.finish(r.id,reviewer);
    expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');
    f.authority.retained=false;expect(f.quality.nodeGate(f.runId,'one').status).not.toBe('PASS');
    expect(()=>f.reserve('after')).toThrow('前置');
    f.authority.retained=true;expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');
  });
  it('R28: current four separate ordinary Bug facts, exact actual version; missing/conflicting facts never mean NOT_REQUIRED',()=>{
    const target=botArtifactRefSchema.parse({artifactId:randomUUID(),versionId:randomUUID(),ordinal:1,digest:'a'.repeat(64)});
    const facts=['ordinary-bug-reproduction','ordinary-bug-restoration','ordinary-bug-bounded-diff','ordinary-bug-author-self-test'] as const;
    const observation=(fact:typeof facts[number]|'new')=>({kind:'change-fact' as const,key:fact,target,status:'pass' as const,changeFact:fact,detail:'exact verified fixture observation'});
    const proof=botEvidenceProofSchema.parse({originalOperationId:'original-multi-fact-op',originalDigest:'b'.repeat(64),observedAt:timestamp,
      fullOutput:{ref:'fixture original',digest:'c'.repeat(64),complete:true},observations:facts.map(observation)});
    const known=verifyChangeKind(target,[{id:'evidence',proof}]);expect(known).toEqual({kind:'ordinary-bug',evidenceIds:['evidence']});
    expect(ordinaryBugReviewApplicability({kind:'default-skip'},known)).toBe('not-required');
    const f=fixture();expect(ordinaryBugReviewApplicability({kind:'required',reviewerInstanceId:f.reviewer.id},known)).toBe('applicable');
    const missing=verifyChangeKind(target,[{id:'evidence',proof:{...proof,observations:proof.observations.slice(1)}}]);expect(missing.kind).toBe('unknown');
    expect(ordinaryBugReviewApplicability({kind:'default-skip'},missing)).toBe('unknown');
    expect(verifyChangeKind(target,[{id:'evidence',proof:{...proof,observations:[...proof.observations,observation('new')]}}]).kind).toBe('unknown');
    expect(verifyChangeKind({...target,versionId:botArtifactRefSchema.shape.versionId.parse(randomUUID())},[{id:'evidence',proof}]).kind).toBe('unknown');
  });
});

function admissionFixture(){
  const f=executionFixture({withReview:false});
  // End the explicitly synthetic preparation leader in the existing M14
  // store, so ordinary actual resource conflicts are introduced only by the
  // specific test fixture.
  f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);
  const secondDir=join(f.root,'second-dir');mkdirSync(secondDir);
  f.db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('second-dir','project',secondDir,1,2);
  const queue=new DirectoryQueue(f.store),owner='fixture-current-host';
  const policies=new Map<string,{kind:BotAdmissionProof['kind'];ready:boolean}>();
  const manual:{taskId:string;projectId:string|null;initialCwd:string;currentCwdVerified:boolean}[]=[];
  const flags={drain:true,hard:false,estimateMicros:40,hardMicros:50,continue:true,cancel:true,delivery:true};
  const actualUsage=new Map<string,BotBudgetUsageProof>();
  const budget=new BotBudgetService(f.works,{
    quote:()=>({currency:'USD',estimateMicros:flags.estimateMicros,hardMaximumMicros:flags.hardMicros,hardEnforcement:flags.hard?{id:'fixture-hard-proof',digest:'a'.repeat(64)}:null,source:'synthetic actual quote'}),
    verifyHardEnforcement:()=>flags.hard,
    usage:(_op,receiptId)=>{const receipt=actualUsage.get(receiptId);if(!receipt)throw Error('missing original fixture receipt');return receipt;},
  },()=>timestamp);
  const resource=new M14BotResourceAuthority(f.store,queue,{
    inspect:(input,observed)=>{
      const p=policies.get(input.taskId);if(!p?.ready)return {ready:false,reason:'fixture-native-policy-unready'};
      const identity=directoryIdentity(observed.cwd,p.kind==='shared-write'?observed.projectRoots:[observed.cwd]).identity;
      return {ready:true,proof:{kind:p.kind,id:'fixture-policy-'+input.taskId,digest:botCanonicalDigest([input.taskId,p.kind]),allowedIdentity:identity,immutableInputs:p.kind==='private-documents'||p.kind==='proven-read'}};
    },
    drain:(_input,_proof,_runId,receiptId)=>({originalReceiptId:receiptId,originalDigest:botCanonicalDigest(receiptId),actualQueueReleased:flags.drain,nativeSafe:flags.drain,
      descendantsSafe:flags.drain,businessSafe:flags.drain,admissionFrozen:flags.drain}),
  },()=>manual);
  const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,resource,()=>timestamp);
  const control=new BotWorkControl(f.works,f.plans,admissions,f.quality,{
    canContinue:()=>flags.continue?{ready:true,proof:{receiptId:'continue-fixture',digest:'c'.repeat(64)}}:{ready:false,reason:'current proof blocked'},
    verifyCancellation:()=>flags.cancel?{receiptId:'cancel-fixture',digest:'d'.repeat(64)}:null,
    verifyDelivery:()=>flags.delivery?{receiptId:'delivery-fixture',digest:'e'.repeat(64)}:null,
  },()=>timestamp);
  const makeWork=(directoryId='dir')=>f.works.createDraft({projectId:'project',teamId:f.team.id,origin:{kind:'group',groupId:f.team.groupId},directoryId,clientRequestId:randomUUID(),
    requirement:{title:'Independent actual work',markdown:'Confirmed fixture goal',workTypeId:null,attachments:[]}});
  const scope=(w:ReturnType<typeof makeWork>)=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:w.origin});
  const pending=(w:ReturnType<typeof makeWork>,member:Member,kind:BotAdmissionProof['kind']='private-documents')=>{
    const dir=w.directoryId==='second-dir'?secondDir:f.dir;
    const taskId=f.store.createTask({projectId:'project',dirId:w.directoryId,cwd:dir,title:'Real stored pending actor',selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask',model:'sample',effort:'high'}});
    f.actors.register({projectId:w.projectId,teamId:w.teamId,workId:w.id,instanceId:member.id,instanceRevisionId:member.revision.id,taskId,context:{phase:'preparation'}});
    // register() accepts only the work scope, not an origin self-assertion
    const turn=f.store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Original actual pending input',sourceKind:'system'}).turn;
    policies.set(taskId,{kind,ready:true});
    return {taskId,turnId:turn.turn_id,workId:w.id,memberId:member.id,cwd:dir};
  };
  const claim=(p:ReturnType<typeof pending>)=>admissions.tryClaim(p.taskId,p.turnId);
  function issue(p:ReturnType<typeof pending>){
    const binding=f.store.createBinding({task_id:p.taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(p.taskId),state_root:join(f.root,'state'),cwd_identity:p.cwd});
    f.store.confirmNative(binding,'fixture-actual-binding-'+p.taskId);
    const runId=randomUUID();f.store.insertRun({runId,taskId:p.taskId,projectId:'project',driverId:'codex-app-server',bindingId:binding,generation:1,owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(p.taskId)});
    f.store.attachRunProcess(runId,p.taskId,2345,null);
    admissions.beforeNativeIssue(p.taskId,p.turnId,runId,{model:'sample',effort:'high',tier:'ask'});
    f.store.dispatchTurn(p.turnId,runId);f.store.startTurn(p.turnId,'fixture-native-turn');
    return runId;
  }
  const usage=(receiptId:string,outcome:BotBudgetUsageProof['outcome'],amount:number|null=null)=>{
    const proof:BotBudgetUsageProof={originalReceiptId:receiptId,originalDigest:botCanonicalDigest(receiptId),outcome,
      tokens:null,estimateMicros:amount,chargedMicros:amount,currency:amount===null?null:'USD',source:'fixture original actual usage'};
    actualUsage.set(receiptId,proof);
  };
  return {...f,queue,owner,policies,manual,flags,budget,resource,admissions,control,makeWork,scope,pending,claim,issue,usage};
}
describe('DEV-04A real M14 queue + stable member admission, budget/control receipts',()=>{
  it('R33: same member across Work shares one stable slot; another member/model and unrelated root can progress without partial reservations',()=>{
    const f=admissionFixture(),w1=f.makeWork(),w2=f.makeWork(),w3=f.makeWork('second-dir');
    const a=f.pending(w1,f.author,'shared-write'),b=f.pending(w2,f.author,'shared-write'),c=f.pending(w3,f.tester,'shared-write');
    const first=f.claim(a);expect(first.granted).toBe(true);expect(first.admission?.resource?.actualQueueId).toBeTruthy();
    const waiting=f.claim(b);expect(waiting.granted).toBe(false);expect(waiting.admission?.reason).toContain('stable-member');
    expect(f.queue.forTask(b.taskId)).toBeUndefined();expect(f.budget.summary(w2.id).operations).toEqual([]);
    const third=f.claim(c);expect(third.granted).toBe(true);expect(third.admission?.resource?.resourceIdentity).not.toBe(first.admission?.resource?.resourceIdentity);
    expect(f.admissions.activeForMember(f.author.id)?.input.workId).toBe(w1.id);
    expect(f.admissions.activeForMember(f.tester.id)?.input.workId).toBe(w3.id);
  });
  it('R33/R06: shared actual owner, existing ordinary run and known user shell block scoped claim; no user process killed or unrelated lock',()=>{
    const f=admissionFixture(),w=f.makeWork(),task=f.pending(w,f.author,'shared-write'),ordinary=f.live(f.reviewer);
    expect(f.claim(task).admission?.reason).toBe('actual-other-native-owner');
    expect(f.store.run(ordinary.runId)?.state).toBe('active');expect(f.budget.summary(w.id).operations).toEqual([]);
    f.store.endTurn(ordinary.turnId,'completed');f.store.finishRun(ordinary.runId,ordinary.taskId,'stopped',null);
    f.manual.push({taskId:'manual-user-shell',projectId:'project',initialCwd:f.dir,currentCwdVerified:false});
    expect(f.claim(task).admission?.reason).toBe('user-terminal-current-directory-unverified');
    expect(f.manual).toHaveLength(1);f.manual.length=0;
    const granted=f.claim(task);expect(granted.granted).toBe(true);
    const identity=directoryIdentity(f.dir,[f.dir]).identity;
    expect(f.admissions.conflictsWithIdentity('ordinary-new-task',identity)).toBe(true);
    expect(f.admissions.conflictsWithIdentity(task.taskId,identity)).toBe(false);
    expect(f.admissions.conflictsWithIdentity('ordinary-disjoint',directoryIdentity(join(f.root,'second-dir'),[join(f.root,'second-dir')]).identity)).toBe(false);
  });
  it('R33: earlier unready member task does not hold slot or budget; among ready original requests stable FIFO applies',()=>{
    const f=admissionFixture(),w1=f.makeWork(),w2=f.makeWork('second-dir'),w3=f.makeWork('second-dir');
    const a=f.pending(w1,f.author),b=f.pending(w2,f.author),c=f.pending(w3,f.author);
    f.policies.get(a.taskId)!.ready=false;
    const first=f.claim(a);expect(first.granted).toBe(false);expect(first.admission?.sequence).toBeLessThan(100);
    const second=f.claim(b);expect(second.granted).toBe(true);expect(f.budget.summary(w1.id).operations).toEqual([]);
    expect(f.claim(c).granted).toBe(false);
    // Explicit fixture drain; no shared queue for proved private documents.
    f.admissions.release(b.taskId,b.turnId,'fixture-private-drained');
    f.policies.get(a.taskId)!.ready=true;
    expect(f.claim(c).admission?.reason).toBe('earlier-ready-member-request');
    expect(f.claim(a).granted).toBe(true);
  });
  it('R33/R09: unknown original owner retains stable member and actual M14 queue; only exact safe drain releases, original key cannot reissue',()=>{
    const f=admissionFixture(),w1=f.makeWork(),w2=f.makeWork('second-dir'),a=f.pending(w1,f.author,'shared-write'),b=f.pending(w2,f.author);
    const granted=f.claim(a);if(!granted.admission?.resource?.actualQueueId||!granted.admission.budgetOperationId)throw Error('missing claim');
    const runId=f.issue(a);f.admissions.markUnknown(a.taskId,a.turnId,'fixture-lost-receipt');
    expect(f.claim(b).granted).toBe(false);
    expect(()=>f.admissions.release(a.taskId,a.turnId,'unverified-drain')).toThrow();
    f.store.endTurn(a.turnId,'unknown');f.store.finishRun(runId,a.taskId,'stopped',null);
    f.queue.release(granted.admission.resource.actualQueueId,{nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true});
    const released=f.admissions.release(a.taskId,a.turnId,'verified-fixture-drain');expect(released.state).toBe('released');
    expect(f.claim(a).granted).toBe(false);expect(f.claim(b).granted).toBe(true);
    expect(f.budget.summary(w1.id).usedManagedTurns).toBe(1); // no guessed zero
  });
  it('R31: work-level managed-turn limit includes all roles, unknown holds; explicit local revision needed; hard amount without enforcement blocks',()=>{
    const f=admissionFixture(),w=f.makeWork(),scope=f.scope(w),policy={maxManagedTurns:1,estimateLimit:null,hardMoneyLimit:null};
    const saved=f.budget.savePolicy({...scope,expectedRevisionId:null,policy,reason:'Confirmed actual turn ceiling'});
    const a=f.pending(w,f.author),b=f.pending(w,f.tester);
    const first=f.claim(a);expect(first.granted).toBe(true);expect(f.budget.summary(w.id).reservedManagedTurns).toBe(1);
    expect(f.claim(b).granted).toBe(false);expect(f.budget.summary(w.id).operations).toHaveLength(1);
    const run=f.issue(a);f.usage('unknown-use','unknown');const unknown=f.budget.settle(String(first.admission?.budgetOperationId),'unknown-use');
    expect(unknown.state).toBe('unknown');expect(f.budget.summary(w.id).unknownOperations).toBe(1);
    expect(f.claim(b).granted).toBe(false);
    expect(()=>f.budget.savePolicy({...scope,expectedRevisionId:null,policy:{...policy,maxManagedTurns:2},reason:'stale'})).toThrow('已变化');
    f.budget.savePolicy({...scope,expectedRevisionId:saved.policy.id,policy:{...policy,maxManagedTurns:2},reason:'Explicit user additional managed turn'});
    expect(f.claim(b).granted).toBe(true);
    const another=f.makeWork('second-dir'),s=f.scope(another),candidate=f.pending(another,f.reviewer);
    f.budget.savePolicy({...s,expectedRevisionId:null,policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:{currency:'USD',maxMicros:1000}},reason:'Require actual hard amount'});
    expect(f.claim(candidate).admission?.reason).toContain('硬金额');expect(f.budget.summary(another.id).operations).toEqual([]);
    expect(f.store.run(run)?.state).toBe('active');
  });
  it('R31: estimated and in-flight amounts are reserved; failed atomic resource claim rolls back all member and budget holding',()=>{
    const f=admissionFixture(),w=f.makeWork(),scope=f.scope(w);
    f.budget.savePolicy({...scope,expectedRevisionId:null,policy:{maxManagedTurns:null,estimateLimit:{currency:'USD',maxMicros:60},hardMoneyLimit:null},reason:'Estimate scope, not a guarantee'});
    const a=f.pending(w,f.author),b=f.pending(w,f.tester);
    expect(f.claim(a).granted).toBe(true);expect(f.claim(b).granted).toBe(false);
    expect(f.budget.summary(w.id).estimate).toMatchObject({knownMicros:40,unknown:false});
    const another=f.makeWork(),candidate=f.pending(another,f.reviewer,'shared-write');let calls=0;
    const changing:AdmissionResourceAuthority={inspect:i=>f.resource.inspect(i),verifyCurrent:(i,p)=>++calls===1&&f.resource.verifyCurrent(i,p),
      resolveDrain:(i,p,r,id)=>f.resource.resolveDrain(i,p,r,id)};
    const controller=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,f.budget,'atomic-fixture',changing,()=>timestamp);
    const denied=controller.tryClaim(candidate.taskId,candidate.turnId);expect(denied.granted).toBe(false);
    expect(controller.activeForMember(f.reviewer.id)).toBeNull();expect(f.budget.summary(another.id).operations).toEqual([]);
    expect(f.queue.forTask(candidate.taskId)?.state).not.toBe('active');
  });
  it('R31/R04: budget revision or actual model choice drift blocks just before native issue; no fake execution',()=>{
    const f=admissionFixture(),w=f.makeWork(),scope=f.scope(w),a=f.pending(w,f.author);
    const first=f.claim(a);expect(first.granted).toBe(true);
    f.budget.savePolicy({...scope,expectedRevisionId:null,policy:{maxManagedTurns:1,estimateLimit:null,hardMoneyLimit:null},reason:'Explicit new limit'});
    const binding=f.store.createBinding({task_id:a.taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(a.taskId),state_root:f.root,cwd_identity:a.cwd});
    const run=randomUUID();f.store.insertRun({runId:run,taskId:a.taskId,projectId:'project',driverId:'codex-app-server',bindingId:binding,generation:1,owner:{instanceId:f.owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(a.taskId)});
    f.store.attachRunProcess(run,a.taskId,2345,null);
    expect(()=>f.admissions.beforeNativeIssue(a.taskId,a.turnId,run,{model:'sample',effort:'high',tier:'ask'})).toThrow('预算');
    expect(f.store.turn(a.turnId)?.status).toBe('accepted');expect(f.budget.summary(w.id).reservedManagedTurns).toBe(1);
  });
  it('R09: explicit run pause/continue/cancel decisions and restart preserve original owner; cancel waits actual closure',()=>{
    const f=admissionFixture(),runScope={projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId};
    const state=()=>f.plans.hostRun(f.runId).run;
    const pause={...runScope,clientRequestId:'pause-original',expectedVersion:state().version,action:'pause',reason:'User pause new dispatch'};
    const paused=f.control.decide(pause);expect(paused.state).toBe('paused');expect(f.control.decide(pause)).toEqual(paused);
    f.flags.continue=false;expect(()=>f.control.decide({...runScope,clientRequestId:'continue-0',expectedVersion:state().version,action:'continue',reason:'Explicit continue'})).toThrow('blocked');
    f.flags.continue=true;expect(f.control.decide({...runScope,clientRequestId:'continue-1',expectedVersion:state().version,action:'continue',reason:'Real continuation'}).state).toBe('running');
    expect(f.control.recoverAtStartup().waiting).toBe(1);expect(state().state).toBe('awaiting-continue');
    const cancelled=f.control.decide({...runScope,clientRequestId:'cancel-original',expectedVersion:state().version,action:'cancel',reason:'Explicit cancel'});
    expect(cancelled.pendingDrain).toBe(true);expect(state().state).toBe('paused');
    expect(()=>f.control.decide({...runScope,clientRequestId:'illegal-continue',expectedVersion:state().version,action:'continue',reason:'Blocked'})).toThrow('原请求');
    f.flags.cancel=false;expect(()=>f.control.finalizeCancellation(f.runId,cancelled.id)).toThrow('收尾证明');
    f.flags.cancel=true;expect(f.control.finalizeCancellation(f.runId,cancelled.id).state).toBe('cancelled');expect(state().ended_at).not.toBeNull();
  });
  it('R33: startup owner epoch unknown is retained, not reissued or released by a clock/UI',()=>{
    const f=admissionFixture(),w1=f.makeWork(),w2=f.makeWork('second-dir'),a=f.pending(w1,f.author),b=f.pending(w2,f.author);
    expect(f.claim(a).granted).toBe(true);
    const restart=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,f.budget,'new-host-epoch',f.resource,()=>timestamp);
    expect(restart.recoverPreviousOwners()).toBe(1);expect(restart.activeForMember(f.author.id)?.state).toBe('unknown');
    expect(restart.tryClaim(b.taskId,b.turnId).granted).toBe(false);expect(restart.tryClaim(a.taskId,a.turnId).granted).toBe(false);
  });
});

describe('DEV-04B actual Bot role sources and fail-closed host composition',()=>{
  it('uses the exact frozen member bytes with the common contract; no actual runtime evidence cannot start',async()=>{
    const f=admissionFixture(),{AgentRunService}=await import('../agent/agent-run-service'),{BotContextRuntime}=await import('./context-runtime');
    // A real SQLite fixture; no native process or actual model authorization.
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture-host',pid:process.pid,startedAt:null}});
    const host={store:f.store,runs,actors:f.actors,teams:f.teams,works:f.works,plans:f.plans,attempts:f.attempts,artifacts:f.repo,admissions:f.admissions};
    const runtime=new BotContextRuntime(host);
    expect(()=>runtime.contextForLaunch(f.actor.taskId,{path:'/fixture/native',version:'fixture'})).toThrow('尚未核证');
    const {BotHostTools}=await import('./host-tools');expect(BotHostTools).toBeTypeOf('function'); // real tool schemas construct at import
    const {AGENT_HOST_OPERATIONS}=await import('../applications/agent-host-tools');
    expect(AGENT_HOST_OPERATIONS).toContain('wy_work_context');
    expect(AGENT_HOST_OPERATIONS).toContain('wy_work_submit_plan');
  });
  it('R32: exact current attempt offers the complete frozen selected official package by scoped host reference, not all configured methods or a native-loading claim',async()=>{
    const f=executionFixture({withReview:false,officialMethod:true}),attempt=f.reserve('one'),child=f.childFor(attempt.id,f.author),{BotContextRuntime}=await import('./context-runtime');
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture-host',pid:process.pid,startedAt:null}});
    const admissions=new BotAdmissionService(f.store,new DirectoryQueue(f.store),f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'fixture-host');
    const runtime=new BotContextRuntime({store:f.store,runs,actors:f.actors,teams:f.teams,works:f.works,plans:f.plans,attempts:f.attempts,artifacts:f.repo,admissions,officialMethods:f.methodStore});
    const identity=runtime.identity(f.source(child)),methods=f.methodStore!,id=methods.officialId('grilling'),status=methods.status(id)!,pkg=methods.read(id,status.packageDigest,false);
    const original=runtime.current(identity),prefix=`method:${id}:${pkg.packageDigest}:`,refs=original.inputs.filter(v=>v.ref.startsWith('method:'));
    expect(refs.map(v=>v.ref)).toEqual(pkg.files.map(v=>prefix+v.name));
    expect(JSON.parse(original.markdown.substring(original.markdown.indexOf('{'))).metadata.methods).toEqual([{id,key:pkg.key,version:pkg.version,packageDigest:pkg.packageDigest,reason:'Exact selected method',delivery:'scoped-host-input',files:pkg.files.map(file=>({path:file.name,ref:prefix+file.name,sha256:file.sha256,required:file.name==='SKILL.md'||file.name==='CHECKS.md'}))}]);
    for(const file of pkg.files){const ref=refs.find(v=>v.ref===prefix+file.name)!;expect(ref.digest).toBe(file.sha256);expect(ref.required===false).toBe(file.name!=='SKILL.md'&&file.name!=='CHECKS.md');expect(runtime.readInput(identity,ref.ref).bytes).toEqual(file.bytes);}
    const unusedId=methods.officialId('code-review'),unused=methods.read(unusedId,methods.status(unusedId)!.packageDigest,false);
    expect(()=>runtime.readInput(identity,`method:${unusedId}:${unused.packageDigest}:SKILL.md`)).toThrow('不存在');
    const lead=runtime.identity({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId});expect(runtime.current(lead).inputs.some(v=>v.ref.startsWith('method:'))).toBe(false);
    const unusedChecks=join(unused.root,'CHECKS.md');chmodSync(unusedChecks,0o600);writeFileSync(unusedChecks,'unselected changed');
    expect(runtime.current(identity)).toEqual(original);
    const license=join(pkg.root,'LICENSE');chmodSync(license,0o600);writeFileSync(license,'selected support changed');
    expect(()=>runtime.current(identity)).toThrow('完整包摘要');expect(()=>runtime.readInput(identity,prefix+'SKILL.md')).toThrow('完整包摘要');
    expect(()=>runtime.contextForLaunch(child.taskId,{path:'/fixture/native',version:'fixture'})).toThrow('尚未核证');
  });
});

describe('DEV10 real local original document, admission and authority boundaries',()=>{
  it('B033/B035 resolves the clicked stored Markdown to exact physical project/task roots, never another same-name file or fictitious browser owner',async()=>{
    const f=fixture({unconfirmed:true}), otherDir=join(f.root,'other-real-root');
    mkdirSync(join(f.dir,'docs'));mkdirSync(join(otherDir,'docs'),{recursive:true});
    writeFileSync(join(f.dir,'docs','spec.md'),'PROJECT-A');writeFileSync(join(otherDir,'docs','spec.md'),'PROJECT-B');
    symlinkSync(join(otherDir,'docs','spec.md'),join(f.dir,'docs','outside.md'));
    f.db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('other-dir','other',otherDir,1,2);
    const markdown='[普通项目资料](docs/spec.md)\n[原型](http://127.0.0.1:43210/fixture)\n[越界](docs/outside.md)\n[其他项目]('+join(otherDir,'docs','spec.md')+')';
    const draft=(projectId:string,team:typeof f.team,directoryId:string,origin:{kind:'task';taskId:string}|{kind:'group';groupId:string})=>f.works.createDraft({projectId,teamId:team.id,origin,directoryId,clientRequestId:randomUUID(),
      requirement:{title:'Exact fixture',markdown,workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'same original document'}],attachments:[]}});
    const a=draft('project',f.team,'dir',{kind:'group',groupId:f.team.groupId}),b=draft('other',f.other,'other-dir',{kind:'group',groupId:f.other.groupId});
    const sourceTask=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,title:'Original ordinary task',selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}}),c=draft('project',f.team,'dir',{kind:'task',taskId:sourceTask});
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'links-fixture',pid:process.pid,startedAt:null}});
    const tasks=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('No native provider in fixture');}});
    const groups=new BotGroupService(f.works,f.teams,f.store,new BotPreparationService({store:f.store,tasks,works:f.works,teams:f.teams,actors:f.actors}));
    const content=new BotContentStore(f.db,join(f.root,'work-content')),repo=new BotArtifactRepository(f.db,content,f.plans),
      attempts=new BotAttemptService(f.works,f.actors,f.plans,content,repo);
    const links=new BotDocumentLinks({works:f.works,groups,plans:f.plans,attempts,artifacts:repo,roots:new FileSourceResolver(drizzle(f.db,{schema:dbSchema}))});
    const file=(w:typeof a,href='docs/spec.md')=>links.resolve({document:{kind:'requirement',scope:{projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:w.origin,revisionId:w.requirement.id}},href});
    const first=await file(a),second=await file(b),third=await file(c);
    expect(first).toMatchObject({kind:'file',scope:{kind:'project',projectId:'project'},source:{kind:'project-directory',id:'dir',path:f.dir},relativePath:'docs/spec.md'});
    expect(second).toMatchObject({kind:'file',scope:{kind:'project',projectId:'other'},source:{id:'other-dir',path:otherDir},relativePath:'docs/spec.md'});
    expect(third).toMatchObject({kind:'file',scope:{kind:'task',taskId:sourceTask},source:{id:sourceTask,path:f.dir},relativePath:'docs/spec.md'});
    await expect(file(a,'docs/outside.md')).rejects.toThrow('越出');
    await expect(file(a,join(otherDir,'docs','spec.md'))).rejects.toThrow('越出');
    await expect(file(a,'docs/forged.md')).rejects.toThrow('原件');
    const url='http://127.0.0.1:43210/fixture';await expect(file(a,url)).rejects.toThrow('浏览器 owner');
    expect(await file(c,url)).toMatchObject({kind:'web',taskId:sourceTask,url});
    const message=groups.send({projectId:'project',teamId:f.team.id,groupId:f.team.groupId,requestId:randomUUID(),kind:'goal',
      text:'Independent group goal\n[普通资料](docs/spec.md)',directoryId:'dir',attachments:[]});
    expect(await links.resolve({document:{kind:'group',scope:{projectId:'project',teamId:f.team.id,groupId:f.team.groupId,requestId:message.requestId},role:'user'},href:'docs/spec.md'}))
      .toMatchObject({kind:'file',source:{id:'dir'}});
    const revise=f.works.reviseRequirement({projectId:a.projectId,teamId:a.teamId,workId:a.id,origin:a.origin,expectedRevisionId:a.requirement.id,
      requirement:{title:'new exact',markdown:'[Current](docs/spec.md)',workTypeId:null,acceptanceCriteria:a.requirement.acceptanceCriteria,attachments:[]}});
    await expect(file(a)).rejects.toThrow('历史原件');expect(await file(revise)).toMatchObject({kind:'file'});
    expect(botDocumentLinks(markdown).has(url)).toBe(true);
    expect(botDocumentLinks('普通说明 [已确认项] 尚待核验。\n[同名](docs/spec.md)')).toEqual(new Set(['docs/spec.md']));
    expect(renderBotDocument('普通说明 [已确认项] 尚待核验。')).toContain('[已确认项]');
    const html=renderBotDocument('<img src=x onerror=evil>\n![no fetch](https://example.invalid/a.png)\n[unsafe](javascript:bad())\n[合法](docs/spec.md)');
    expect(html).not.toContain('<img');expect(html).not.toContain('href="javascript:');expect(html).toContain('data-bot-link="docs%2Fspec.md"');
    expect(f.db.prepare('SELECT count(*) FROM bot_work_runs').pluck().get()).toBe(0);
    await runs.closeAll();
  });
  it('A065 exact actual M14 terminal count does not invent provider cost, divergent same receipt is durable unknown',()=>{
    const f=admissionFixture(),w=f.makeWork(),p=f.pending(w,f.author),grant=f.claim(p);expect(grant.granted).toBe(true);
    const run=f.issue(p);f.store.endTurn(p.turnId,'completed');f.store.finishRun(run,p.taskId,'stopped',null);
    const receipt=originalM14TurnTerminal(f.store,p.taskId,p.turnId)!;expect(receipt.turn.run_id).toBe(run);
    const actual=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store)),id=grant.admission!.budgetOperationId!;
    const settled=actual.settle(id,receipt.receiptId);expect(settled.usage).toMatchObject({outcome:'issued-terminal',tokens:null,chargedMicros:null});
    expect(actual.settle(id,receipt.receiptId)).toEqual(settled);expect(actual.summary(w.id).usedManagedTurns).toBe(1);
    f.usage(receipt.receiptId,'issued-terminal',999);
    expect(()=>f.budget.settle(id,receipt.receiptId)).toThrow('异值冲突');
    expect(()=>f.budget.settle(id,receipt.receiptId)).toThrow('异值冲突');
    expect(actual.summary(w.id)).toMatchObject({usedManagedTurns:1,unknownOperations:1,conflictingOperations:[id]});
    expect(actual.summary(w.id).operations[0].usage).toEqual(settled.usage);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='budget-receipt-conflict' AND causation_id=?").pluck().get(id)).toBe(1);
  });
  function originalPending(f:ReturnType<typeof admissionFixture>,ready:boolean){
    const stored=f.store.task(f.actor.taskId)!;expect(f.store.updateSelection(f.actor.taskId,{model:'sample',effort:'high'},stored.selection_revision).ok).toBe(true);
    const turn=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:randomUUID(),text:'Preserve the exact original accepted fixture input',sourceKind:'system'}).turn;
    f.policies.set(f.actor.taskId,{kind:'private-documents',ready});return f.store.inputForTurn(turn.turn_id)!;
  }
  it('A060 recover a positive original never-issued turn only after explicit continue, with stable ID and prior receipts retained',()=>{
    const f=admissionFixture(),turn=originalPending(f,true),grant=f.admissions.tryClaim(turn.task_id,turn.turn_id);expect(grant.granted).toBe(true);
    const budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store)),restored=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,budget,'actual-new-host',f.resource);
    const control=new BotWorkControl(f.works,f.plans,restored,f.quality,{canContinue:()=>({ready:true,proof:{receiptId:'controlled-continue',digest:'c'.repeat(64)}}),verifyCancellation:()=>null,verifyDelivery:()=>null});
    expect(control.recoverAtStartup()).toEqual({unknown:1,waiting:1});
    const proof=originalM14NeverIssued(f.store,turn.task_id,turn.turn_id)!;expect(proof.turn.input_ref).toBe(turn.input_ref);
    const op=grant.admission!.budgetOperationId!;expect(budget.settle(op,proof.receiptId).state).toBe('cancelled');
    expect(restored.release(turn.task_id,turn.turn_id,proof.receiptId).state).toBe('released');
    expect(restored.tryClaim(turn.task_id,turn.turn_id).granted).toBe(false);
    const current=f.plans.hostRun(f.runId).run;
    control.decide({projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId,clientRequestId:'exact-user-continue',
      expectedVersion:current.version,action:'continue',reason:'Explicitly resume the proven unsent original'});
    const next=restored.tryClaim(turn.task_id,turn.turn_id);
    expect(next).toMatchObject({granted:true,admission:{id:grant.admission!.id,sequence:grant.admission!.sequence,budgetOperationId:op,state:'claimed'}});
    expect(budget.summary(f.work.id).operations).toHaveLength(1);expect(budget.summary(f.work.id).reservedManagedTurns).toBe(1);
    expect(()=>budget.settle(op,proof.receiptId)).toThrow();expect(budget.summary(f.work.id).reservedManagedTurns).toBe(1);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='budget-rearmed-after-not-issued' AND causation_id=?").pluck().get(op)).toBe(1);
    expect(f.store.turn(turn.turn_id)).toMatchObject({status:'accepted',input_ref:turn.input_ref});
  });
  it('A056 finalizes actual original queued cancellation with durable M14 terminal, not an unrelated ordinary input',()=>{
    const f=admissionFixture(),turn=originalPending(f,false),grant=f.admissions.tryClaim(turn.task_id,turn.turn_id);expect(grant.admission?.state).toBe('queued');
    const unrelated=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,title:'ordinary unrelated',selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}});
    const ordinary=f.store.acceptTurn({taskId:unrelated,clientInputId:'ordinary-original',text:'leave this intact',sourceKind:'user'}).turn;
    const current=f.plans.hostRun(f.runId).run,receipt=f.control.decide({projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId,
      clientRequestId:'exact-cancel',expectedVersion:current.version,action:'cancel',reason:'Only this Work'});
    let observed:string[]=[];const off=f.store.subscribe(e=>{if(e.type==='turn.ended'&&e.taskId===turn.task_id)observed.push(f.plans.hostRun(f.runId).run.state);});
    expect(f.control.finalizeCancellation(f.runId,receipt.id).state).toBe('cancelled');off();
    expect(f.store.turn(turn.turn_id)?.status).toBe('canceled');expect(f.store.queuedTurns(turn.task_id)).toHaveLength(0);
    expect(f.store.turn(ordinary.turn_id)?.status).toBe('accepted');expect(observed).toEqual(['cancelled']);
  });
  it('exact M14 result notification and original complete assistant items are independent of business consumption',()=>{
    const f=executionFixture({withReview:false}),workAttempt=f.reserve('one'),child=f.childFor(workAttempt.id,f.author);
    const early=f.store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:'first',type:'assistant_message',payload:{text:'first retained exact body'},terminalState:'completed'});
    const last=f.store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:'last',type:'assistant_message',payload:{text:'last retained exact body'},terminalState:'completed'});
    f.store.endTurn(child.turnId,'completed');
    f.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(child.delegationId);
    f.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07T05:12:00.000Z',child.agentAttemptId);
    const authority=new M14ResultAuthority(f.store),key={taskId:child.taskId,attemptId:child.agentAttemptId,resultRevision:1},row=f.attempts.row(workAttempt.id);
    const original=authority.resolve(row,key);expect(original.status).toBe('unknown');
    const card=f.store.addHostItem(f.actor.taskId,null,'notification',{sourceKind:'child_result',delegationId:child.delegationId,childTaskId:child.taskId,attemptId:child.agentAttemptId,
      status:'completed',sourceItemIds:[last],summary:'bounded preview'});
    const exact=authority.resolve(row,key);expect(exact).toMatchObject({status:'received',receiptRef:card,fullOutput:{complete:true}});expect(exact.originalDigest).toBe(original.originalDigest);
    expect(authority.verifyRetained(row,exact)).toBe(true);
    expect(authority.verifyConsumer(row,exact,{key:'not-proof',kind:'artifact',targetId:'unverified',inputDigest:'a'.repeat(64)})).toBe(false);
    expect(f.store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:'first',type:'assistant_message',payload:{text:'changed retained fixture body'},terminalState:'completed'})).toBe(early);
    expect(authority.verifyRetained(row,exact)).toBe(false);
  });
  it('M14 Git proof checks the actual registered clean candidate worktree and exact commit, without changing either branch',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author),tree=join(f.root,'candidate-tree');
    const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Synthetic Dev Test');git(f.dir,'config','user.email','local-fixture@example.invalid');
    writeFileSync(join(f.dir,'local.txt'),'base fixture');git(f.dir,'add','local.txt');git(f.dir,'commit','-m','fixture base');
    const base=git(f.dir,'rev-parse','HEAD');git(f.dir,'worktree','add','-b','bot-candidate',tree);
    writeFileSync(join(tree,'local.txt'),'candidate fixture');git(tree,'add','local.txt');git(tree,'commit','-m','fixture candidate');
    const candidate=git(tree,'rev-parse','HEAD'),workspace=randomUUID();
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
      .run(workspace,f.actor.taskId,child.taskId,f.dir,tree,'bot-candidate',base,'2026-12-07','2026-12-07');
    const actor=f.actors.resolve(f.source(child)),row=f.attempts.row(a.id),authority=new M14GitArtifactAuthority(f.store);
    expect(authority.verifyGit(actor,row,{workspaceId:workspace,commitSha:candidate})).toMatchObject({workspaceId:workspace,commitSha:candidate,baseCommit:base});
    expect(()=>authority.verifyGit(actor,row,{workspaceId:workspace,commitSha:base})).toThrow();
    writeFileSync(join(tree,'dirty.txt'),'uncommitted fixture');expect(()=>authority.verifyGit(actor,row,{workspaceId:workspace,commitSha:candidate})).toThrow('干净状态');
    expect(git(f.dir,'rev-parse','HEAD')).toBe(base);expect(git(tree,'rev-parse','HEAD')).toBe(candidate);
  });
  it('A021/A038 real integrated Git input through an independent review cannot issue an old base; original prepared attempt waits and actual child admission rechecks',()=>{
    const f=executionFixture({gitFlow:true}),guard=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});f.attempts.attachGitInputs(guard);
    const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Local fixture');git(f.dir,'config','user.email','local-fixture@example.invalid');
    writeFileSync(join(f.dir,'local.txt'),'original base\n');git(f.dir,'add','local.txt');git(f.dir,'commit','-m','fixture base');const originalBase=git(f.dir,'rev-parse','HEAD');
    function worktree(taskId:string,branch:string,base:string){
      const root=join(f.root,branch);git(f.dir,'worktree','add','-b',branch,root,base);const id=randomUUID();
      f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(root,taskId);
      f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
        .run(id,f.actor.taskId,taskId,f.dir,root,branch,base,'2026-12-07','2026-12-07');return {id,root};
    }
    const first=f.reserve('one'),author=f.childFor(first.id,f.author),candidate=worktree(author.taskId,'first-candidate',originalBase);
    writeFileSync(join(candidate.root,'local.txt'),'first reviewed result\n');git(candidate.root,'add','local.txt');git(candidate.root,'commit','-m','first exact result');const verifiedSha=git(candidate.root,'rev-parse','HEAD');
    const service=new BotArtifactService(f.attempts,f.repo,new M14GitArtifactAuthority(f.store));
    const artifact=service.submit(f.source(author),{attemptId:first.id,clientRequestId:'first-original-git-artifact',outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId:candidate.id,commitSha:verifiedSha}});
    expect(artifact.gitProof?.commitSha).toBe(verifiedSha);
    expect(git(candidate.root,'show','HEAD:local.txt')).toBe('first reviewed result');
    f.record(first.id,author,[{kind:'author-self-test',key:'check',target:artifact.ref,status:'pass',changeFact:null,detail:'actual fixture git show exact output'},{kind:'change-fact',key:'update',target:artifact.ref,status:'pass',changeFact:'update',detail:'exact private fixture change'}]);
    expect(f.finish(first.id,author).status).toBe('WAITING');
    const review=f.reserve('review'),reviewer=f.childFor(review.id,f.reviewer),report=f.publish(review.id,reviewer,'report','review');f.validation(review.id,reviewer,report.ref);f.reviewOutcome(review.id,reviewer,artifact.ref,report.ref,'PASS');f.finish(review.id,reviewer);
    expect(f.quality.nodeGate(f.runId,'one').status).toBe('PASS');
    const downstream=f.reserve('after'),before=f.count('agent_tasks');expect(downstream.inputs.some(i=>i.kind==='artifact'&&i.artifact.versionId===report.ref.versionId)).toBe(true);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(originalBase);
    expect(()=>f.attempts.beginDispatch({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},downstream.id)).toThrow('尚未实际集成');
    expect(f.attempts.row(downstream.id).state).toBe('prepared');expect(f.count('agent_tasks')).toBe(before);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='native-dispatch-intent' AND causation_id=?").pluck().get(downstream.id)).toBe(0);
    // An explicit integration in the isolated fixture, not a host auto-merge.
    git(f.dir,'merge','--ff-only',verifiedSha);expect(git(f.dir,'rev-parse','HEAD')).toBe(verifiedSha);
    const child=f.childFor(downstream.id,f.tester),originalEvent=JSON.parse(String(f.db.prepare("SELECT payload_json FROM bot_work_events WHERE kind='native-dispatch-intent' AND causation_id=?").pluck().get(downstream.id)));
    expect(originalEvent.gitBase).toEqual({repoRoot:realpathSync(f.dir),commitSha:verifiedSha});
    // Simulate the controlled M14 target fixture's actual accepted base;
    // delegation-service has a separate real worktree acceptance test.
    f.db.prepare('UPDATE agent_delegations SET target_json=? WHERE delegation_id=?').run(JSON.stringify({strategy:'git',baseCommit:verifiedSha,repoRoot:realpathSync(f.dir)}),child.delegationId);
    const tree=worktree(child.taskId,'second-candidate',verifiedSha);
    const input=botAdmissionRequestSchema.parse({workId:f.work.id,workRunId:f.runId,attemptId:downstream.id,memberId:f.tester.id,taskId:child.taskId,turnId:child.turnId,profileId:'profile',model:'sample',effort:'high'});
    const ready=guard.admission(input);expect(ready).toMatch(/^[a-f0-9]{64}$/);
    const resource=new M14BotResourceAuthority(f.store,new DirectoryQueue(f.store),{
      inspect:()=>({ready:true,proof:{kind:'isolated-worktree',id:'fixture-verified-scope',digest:botCanonicalDigest('controlled native policy'),allowedIdentity:directoryIdentity(tree.root,[tree.root]).identity,immutableInputs:false}}),
      drain:()=>{throw Error('not testing terminal');},
    },()=>[],v=>guard.admission(v));
    const admitted=resource.inspect(input);expect(admitted.ready).toBe(true);if(!admitted.ready)throw Error(admitted.reason);
    f.db.prepare('UPDATE agent_workspaces SET base_commit=? WHERE workspace_id=?').run(originalBase,tree.id);
    expect(()=>guard.admission(input)).toThrow('尚未实际集成'); // even when current HEAD happens to contain the right source
    expect(resource.verifyCurrent(input,admitted.proof)).toBe(false);
    f.db.prepare('UPDATE agent_workspaces SET base_commit=? WHERE workspace_id=?').run(verifiedSha,tree.id);
    expect(guard.admission(input)).toBe(ready);expect(resource.verifyCurrent(input,admitted.proof)).toBe(true);
    writeFileSync(join(tree.root,'local.txt'),'second actual changes\n');git(tree.root,'add','local.txt');git(tree.root,'commit','-m','second descendant');expect(guard.admission(input)).toBe(ready);
    const later=git(tree.root,'rev-parse','HEAD');f.db.prepare('UPDATE agent_workspaces SET base_commit=? WHERE workspace_id=?').run(later,tree.id);
    expect(()=>guard.admission(input)).toThrow('原受理 Git 收据');
    f.db.prepare('UPDATE agent_workspaces SET base_commit=? WHERE workspace_id=?').run(verifiedSha,tree.id);
    const proof=artifact.gitProof!;f.db.prepare('UPDATE bot_artifact_versions SET git_proof_json=? WHERE id=?').run(JSON.stringify({...proof,commitSha:originalBase}),artifact.ref.versionId);
    expect(()=>guard.admission(input)).toThrow('原版本头');
    f.db.prepare('UPDATE bot_artifact_versions SET git_proof_json=? WHERE id=?').run(JSON.stringify(proof),artifact.ref.versionId);expect(guard.admission(input)).toBe(ready);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(verifiedSha);expect(git(candidate.root,'rev-parse','HEAD')).toBe(verifiedSha);
  },30000);
  it('A043: frozen deferral cannot hide own/predecessor/unowned or ambiguous missing files, skipped local review, or incomplete/nonindependent integration criteria',()=>{
    const f=fixture();
    f.teams.updateMember({projectId:f.scope.projectId,teamId:f.team.id,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,
      config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
    let prior:ReturnType<typeof f.submit>['id']|null=null;
    function candidate(){
      const document=botPlanDocumentSchema.parse(deferredPlan(f).document);
      if(prior){document.baseRevisionId=prior;document.revisionReason='Narrow exact missing-dependency fixture correction';}
      return document;
    }
    function reject(edit:(document:ReturnType<typeof botPlanDocumentSchema.parse>)=>void,code:string){
      const document=candidate();edit(document);const rejected=f.submit(document);prior=rejected.id;
      expect(rejected.diagnostics.map(d=>d.code)).toContain(code);expect(rejected.diagnostics.map(d=>d.code)).not.toContain('plan-base');
    }
    function task(doc:ReturnType<typeof botPlanDocumentSchema.parse>,index:number){const t=doc.entries[index];if(t.kind!=='task')throw Error('Expected exact test task');return t;}
    const pending=(doc:ReturnType<typeof botPlanDocumentSchema.parse>)=>task(doc,0).validation[1].defer!;
    reject(d=>{pending(d).missing[0].path='local.txt';pending(d).missing[0].producer={node:{itemId:'one'},outputKey:'out'};},'defer-producer');
    reject(d=>{const a=task(d,0),p=task(d,2);p.dependsOn=[];p.inputs=[...a.inputs];a.dependsOn=[{itemId:'future'}];},'defer-producer');
    reject(d=>{pending(d).missing[0].path='no-owner.txt';},'defer-producer');
    reject(d=>{task(d,0).access.paths.push({path:'service.txt',operation:'write'});},'defer-producer');
    reject(d=>{task(d,0).validation=task(d,0).validation.slice(1);},'defer-local');
    reject(d=>{d.checks=[];},'defer-review');
    reject(d=>{task(d,3).inputs=task(d,3).inputs.slice(1);},'defer-integration');
    reject(d=>{task(d,3).integration=undefined;},'defer-integration');
    reject(d=>{task(d,3).integration!.sources=[{node:{itemId:'review'},outputKey:'report'}];},'git-integration-contract');
    reject(d=>{task(d,3).access.paths=task(d,3).access.paths.filter(p=>p.path!=='service.txt');},'git-integration-scope');
    reject(d=>{task(d,4).validation[0].criterionIds=['AC1'];},'defer-final');
    reject(d=>{task(d,4).ownerInstanceId=f.reviewer.id;task(d,4).roleKey=f.reviewer.revision.config.roleKeys[0];},'defer-final');
    reject(d=>{task(d,4).inputs=[...task(d,3).inputs];},'defer-final');
    expect(f.submit(candidate()).state).toBe('validated');expect(f.count('bot_work_runs')).toBe(0);
  });
  it.each(['local-fail','wrong-final','full-final'] as const)('A043: actual isolated Git missing dependency and complete final target proof, %s (controlled semantic authority)',mode=>{
    const f=executionFixture({deferredFlow:true});
    const guard=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});f.attempts.attachGitInputs(guard);
    f.evidence.attachDeferredMissing((row,target,paths)=>guard.verifyMissing(row,target,paths));
    const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'}}).trim();
    git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Local fixture');git(f.dir,'config','user.email','local-fixture@example.invalid');
    writeFileSync(join(f.dir,'base.txt'),'private fixture\n');git(f.dir,'add','.');git(f.dir,'commit','-m','fixture base');
    const service=new BotArtifactService(f.attempts,f.repo,new M14GitArtifactAuthority(f.store));service.attachGitInputs((row,proof)=>guard.verifyCandidate(row,proof));
    type Child=ReturnType<typeof f.childFor>;
    function implementation(id:string,child:Child,path:string,body:string,mergeInput?:string){
      const root=join(f.root,'branch-'+path),workspaceId=randomUUID(),base=git(f.dir,'rev-parse','HEAD');
      git(f.dir,'worktree','add','-b','branch-'+path,root,base);
      f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(root,child.taskId);
      f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
        .run(workspaceId,f.actor.taskId,child.taskId,f.dir,root,'branch-'+path,base,'2026-12-07','2026-12-07');
      writeFileSync(join(root,path),body);git(root,'add',path);git(root,'commit','-m','actual local '+path);let sha=git(root,'rev-parse','HEAD');
      const submit=()=>service.submit(f.source(child),{attemptId:id,clientRequestId:'exact-original-'+path,outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId,commitSha:sha}});
      if(mergeInput){
        const event=JSON.parse(String(f.db.prepare("SELECT payload_json FROM bot_work_events WHERE kind='native-dispatch-intent' AND causation_id=?").pluck().get(id)));
        expect(event.gitBase).toEqual({repoRoot:realpathSync(f.dir),commitSha:base});
        f.db.prepare('UPDATE agent_delegations SET target_json=? WHERE delegation_id=?').run(JSON.stringify({strategy:'git',repoRoot:realpathSync(f.dir),baseCommit:base}),child.delegationId);
        const req=botAdmissionRequestSchema.parse({workId:f.work.id,workRunId:f.runId,attemptId:id,memberId:f.reviewer.id,taskId:child.taskId,turnId:child.turnId,profileId:'profile',model:'sample',effort:'high'});
        const admitted=guard.admission(req);expect(typeof admitted).toBe('string');
        expect(()=>git(root,'merge-base','--is-ancestor',mergeInput!,sha)).toThrow();
        expect(()=>submit()).toThrow('尚未实际集成');
        expect(f.repo.current(f.runId,{node:{itemId:'integrate'},outputKey:'out'})).toBeNull();
        git(root,'merge','--no-edit',mergeInput);sha=git(root,'rev-parse','HEAD');
        expect(git(root,'merge-base','--is-ancestor',mergeInput,sha)).toBe('');
        expect(guard.admission(req)).toBe(admitted); // same original source/base, actual integration changed HEAD
      }
      const a=submit();
      expect(a.gitProof?.commitSha).toBe(sha);expect(readFileSync(join(root,path),'utf8')).toBe(body);expect(git(root,'show','HEAD:'+path)).toBe(body.trim());
      f.record(id,child,[{kind:'author-self-test',key:'check',target:a.ref,status:'pass',changeFact:null,detail:'actual local committed read: '+body.trim()},
        {kind:'change-fact',key:'new',target:a.ref,status:'pass',changeFact:'new',detail:'actual private fixture new file '+path}]);return {a,root,sha};
    }
    const a=f.reserve('one');expect(f.attempts.handoffForUser(f.runId,a.id).markdown).toContain('冻结可延期合同（非通过）');
    const author=f.childFor(a.id,f.author),storage=implementation(a.id,author,'local.txt','STORAGE_OK\n');
    expect(existsSync(join(storage.root,'service.txt'))).toBe(false);expect(git(storage.root,'ls-tree','HEAD','--','service.txt')).toBe('');
    const requested=deferredPlan(f).missing,observation={kind:'validation-deferred' as const,key:'deferred-ac',status:'blocked' as const,target:storage.a.ref,
      deferredMissing:requested,changeFact:null,detail:'actual local worktree and Git tree lack exact service.txt; future plan identity retained'};
    expect(()=>f.record(a.id,author,[observation],randomUUID(),{complete:false})).toThrow('完整实际原证');
    expect(()=>f.record(a.id,author,[{...observation,deferredMissing:[{...requested[0],path:'unowned.txt'}]}])).toThrow('冻结未来依赖');
    // Even a trusted structured observation may not override an existing
    // actual local file (untracked after original candidate submission).
    writeFileSync(join(storage.root,'service.txt'),'actual untracked dependency');
    expect(()=>f.record(a.id,author,[observation])).toThrow('实际存在');
    rmSync(join(storage.root,'service.txt'));
    const defer=f.record(a.id,author,[observation]);expect(defer.proof.observations[0].status).toBe('blocked');
    if(mode==='local-fail')f.record(a.id,author,[{kind:'validation',key:'deferred-ac',target:storage.a.ref,status:'fail',changeFact:null,detail:'actual negative fixture contrast: expected service was not present'}]);
    const local=f.finish(a.id,author);expect(local.validation.find(v=>v.key==='deferred-ac')?.status).toBe(mode==='local-fail'?'FAIL':'DEFERRED');
    expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
    if(mode==='local-fail'){expect(local.status).toBe('FAIL');expect(()=>f.reserve('review')).toThrow();return;}
    expect(local.status).toBe('WAITING');expect(()=>f.reserve('future')).toThrow();
    const review=f.reserve('review'),reviewer=f.childFor(review.id,f.reviewer),report=f.publish(review.id,reviewer,'report','review');
    f.validation(review.id,reviewer,report.ref);f.reviewOutcome(review.id,reviewer,storage.a.ref,report.ref,'PASS');f.finish(review.id,reviewer);
    expect(f.quality.nodeGate(f.runId,'one')).toMatchObject({status:'DEFERRED',validation:expect.arrayContaining([{key:'deferred-ac',status:'DEFERRED',evidenceIds:[defer.id]}])});
    expect(f.quality.deliveryReadiness(f.runId).deferrals).toMatchObject([{nodeKey:'one',ready:false,criterionIds:['AC2']}]);
    git(f.dir,'merge','--ff-only',storage.sha);
    const future=f.reserve('future'),worker=f.childFor(future.id,f.reviewer),servicePart=implementation(future.id,worker,'service.txt','SERVICE_OK\n');
    expect(f.finish(future.id,worker).status).toBe('PASS');
    expect(git(f.dir,'rev-parse','HEAD')).toBe(storage.sha);
    // Unlike an ordinary dependent writer, the explicit integration task
    // must itself be allowed to receive both exact unmerged source commits.
    // Only its actually merged candidate can be published.
    const integration=f.reserve('integrate'),handoff=f.attempts.handoffForUser(f.runId,integration.id).markdown;
    expect(handoff).toContain('明确实际 Git 集成合同');expect(handoff).toContain('future:out');
    const integrator=f.childFor(integration.id,f.reviewer),integrated=implementation(integration.id,integrator,'integration.txt','INTEGRATION_OK\n',servicePart.sha);
    expect(f.finish(integration.id,integrator).status).toBe('PASS');
    const final=f.reserve('final');expect(()=>f.attempts.beginDispatch({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},final.id)).toThrow('尚未实际集成');
    git(f.dir,'merge','--ff-only',integrated.sha);const tester=f.childFor(final.id,f.tester);
    expect(git(f.dir,'rev-parse','HEAD')).toBe(integrated.sha);
    expect(readFileSync(join(f.dir,'local.txt'),'utf8')).toBe('STORAGE_OK\n');expect(readFileSync(join(f.dir,'service.txt'),'utf8')).toBe('SERVICE_OK\n');expect(readFileSync(join(f.dir,'integration.txt'),'utf8')).toBe('INTEGRATION_OK\n');
    const testReport=f.publish(final.id,tester,'out','test-report');
    f.record(final.id,tester,[{kind:'validation',key:'final-ac',target:testReport.ref,status:'pass',changeFact:null,detail:'generic report cannot substitute for the exact actual integrated test'}]);
    f.record(final.id,tester,[{kind:'actual-test',key:'final-ac',target:storage.a.ref,status:'pass',changeFact:null,detail:'wrong target local storage cannot substitute for current integration'}]);
    if(mode==='full-final')f.record(final.id,tester,[{kind:'actual-test',key:'final-ac',target:integrated.a.ref,status:'pass',changeFact:null,detail:'exact current private integration both actual fixture criteria read and verified'}]);
    const result=f.finish(final.id,tester),delivery=f.quality.deliveryReadiness(f.runId);
    expect(result.status).toBe(mode==='full-final'?'PASS':'NOT_EXECUTED');expect(delivery.ready).toBe(mode==='full-final');
    expect(delivery.deferrals).toMatchObject([{ready:mode==='full-final',nodeKey:'one',integrated:integrated.a.ref}]);
    expect(f.quality.nodeGate(f.runId,'one').status).toBe('DEFERRED'); // never retroactively invent ticket AC PASS
    if(mode==='full-final'){f.authority.retained=false;expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);}
  },30000);
  it('verified private memory is derived from exact current retained evidence only, not the business body or another member',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author),artifact=f.publish(a.id,child);
    const auth=new BotMemoryRuntimeAuthority({actors:f.actors,runtime:{authorize:()=>false},plans:f.plans,artifacts:f.repo,attempts:f.attempts,evidence:f.evidence,quality:f.quality});
    const memory=new BotMemoryService(f.db,join(f.root,'memory-content'),auth),scope={projectId:'project',teamId:f.team.id,owner:{kind:'private' as const,instanceId:f.author.id}};
    expect(auth.captureReady(f.runId,memory)).toEqual([]);f.validation(a.id,child,artifact.ref);expect(f.finish(a.id,child).status).toBe('PASS');
    expect(auth.captureReady(f.runId,memory)).toHaveLength(1);expect(auth.captureReady(f.runId,memory)).toHaveLength(1);
    const entry=memory.list(scope);expect(entry).toHaveLength(1);expect(entry[0].revision.source).toMatchObject({kind:'verified-work',workRunId:f.runId,artifact:artifact.ref,sourceMemberId:f.author.id});
    expect(entry[0].revision.memory.markdown).not.toContain('Actual fixture text');expect(memory.list({...scope,owner:{kind:'private',instanceId:f.reviewer.id}})).toHaveLength(0);
    f.authority.retained=false;expect(auth.captureReady(f.runId,memory)).toEqual([]);expect(memory.list(scope)).toHaveLength(1);
  });
});

describe('DEV12 exact original group communication and M14 lifecycle boundaries',()=>{
  it('R34/R33: private document attempt registers its own real root and exact M14 child; terminal remains false until original released admission receipt',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one');
    expect(f.attempts.beginDispatch({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},a.id).mayIssueNative).toBe(true);
    const privateRoot=new BotPrivateWorkspaceService(join(realpathSync(f.root),'private-attempts'),f.db,f.attempts,f.plans);
    const workspace=privateRoot.prepare(f.attempts.row(a.id));
    expect(privateRoot.prepare(f.attempts.row(a.id))).toEqual(workspace);expect(workspace.path).not.toBe(f.dir);
    expect(realpathSync(join(workspace.path,'drafts'))).toBe(join(workspace.path,'drafts'));
    const taskId=f.store.createTask({projectId:'project',dirId:null,cwd:workspace.path,parentTaskId:f.actor.taskId,title:'Exact private child',
      selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
    const row=f.attempts.row(a.id),delegationId=randomUUID(),agentAttemptId=randomUUID(),owner='actual-local-lifecycle-fixture';
    const turn=f.store.acceptTurn({taskId,clientInputId:'delegate-'+agentAttemptId,text:'Read original current host input',sourceKind:'delegation'}).turn;
    f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'queued',?,?)")
      .run(delegationId,f.actor.taskId,taskId,f.actor.runId,JSON.stringify({managed:true,strategy:'private',privateWorkspace:workspace}),row.request_key,'2026-12-07','2026-12-07');
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,1,'initial',?,?,?)")
      .run(agentAttemptId,delegationId,JSON.stringify({sourceKind:'delegation'}),turn.turn_id,'2026-12-07');
    expect(f.attempts.reconcileDelegation(a.id).actual.taskId).toBe(taskId);
    const queue=new DirectoryQueue(f.store),budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store)),policy=new M14BotResourceAuthority(f.store,queue,{
      inspect:(input,observed)=>{
        const p=privateRoot.current(f.attempts.row(input.attemptId!));return observed.cwd===p.path?{ready:true,proof:{id:'controlled-private-proof',digest:botCanonicalDigest(p),kind:'private-documents',allowedIdentity:p.identity,immutableInputs:true}}:{ready:false,reason:'actual root drift'};
      },
      drain:(_input,_proof,_run,receipt)=>({originalReceiptId:receipt,originalDigest:botCanonicalDigest(receipt),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true,actualQueueReleased:true}),
    });
    const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,policy);
    const life=new M14AttemptLifecycleAuthority(f.store,queue,admissions);
    expect(admissions.tryClaim(taskId,turn.turn_id).granted).toBe(true);
    const bindingId=f.store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(taskId),state_root:join(f.root,'private-native-state'),cwd_identity:workspace.path});
    f.store.confirmNative(bindingId,'controlled-private-native');const runId=randomUUID();
    f.store.insertRun({runId,taskId,projectId:'project',driverId:'codex-app-server',bindingId,generation:1,owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(runId)});
    f.store.attachRunProcess(runId,taskId,1234,null);
    admissions.beforeNativeIssue(taskId,turn.turn_id,runId,{model:'sample',effort:'high',tier:'ask'});
    f.store.dispatchTurn(turn.turn_id,runId);f.store.startTurn(turn.turn_id,'controlled-private-turn');
    const child={taskId,runId,turnId:turn.turn_id,bindingId,delegationId,agentAttemptId,ordinal:1},artifact=f.publish(a.id,child);
    f.validation(a.id,child,artifact.ref);
    const rawBody='原实际返回而非通知摘要 · '+'x'.repeat(90_000),answer=f.store.upsertItem({taskId,runId,turnId:turn.turn_id,nativeKey:'actual-reply-local-fixture',type:'assistant_message',payload:{text:rawBody},terminalState:'completed'});
    f.store.endTurn(turn.turn_id,'completed');f.store.finishRun(runId,taskId,'stopped',null);
    const terminal={task_id:taskId,run_id:runId,turn_id:turn.turn_id,status:'completed'};
    expect(life.terminal(f.attempts.row(a.id),terminal)).toBe(false);
    const original=originalM14TurnTerminal(f.store,taskId,turn.turn_id)!;
    f.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(delegationId);
    f.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07T05:12:00.000Z',agentAttemptId);
    f.store.addHostItem(f.actor.taskId,null,'notification',{sourceKind:'child_result',delegationId,childTaskId:taskId,attemptId:agentAttemptId,status:'completed',sourceItemIds:[answer],summary:'bounded preview only'});
    const terminalConsumer=new M14TerminalResultConsumerAuthority(f.store,life),resultAuthority=new M14ResultAuthority(f.store,terminalConsumer.verify),
      results=new BotResultService(f.works,f.attempts,resultAuthority),received=results.observe(a.id,{taskId,attemptId:agentAttemptId,resultRevision:1}),lead=f.actors.resolve({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId});
    expect(received).toMatchObject({state:'received',retainedVerified:true,proof:{fullOutput:{complete:true}}});
    expect(results.recipientResults(lead).map(r=>r.id)).toEqual([received.id]);
    expect(()=>results.recipientManifest({...lead,taskId:taskId},received.id)).toThrow('派发来源');
    const manifest=results.recipientManifest(lead,received.id);
    expect(manifest.parts.map(p=>p.kind)).toEqual(['receipt','assistant-item']);
    const part=manifest.parts[1];let offset=0,next:number|null=0;const chunks:Buffer[]=[];
    while(next!==null){const page=results.recipientPart(lead,received.id,part.ref,offset);chunks.push(Buffer.from(page.base64,'base64'));next=page.nextOffset;offset=next??offset;}
    expect(JSON.parse(Buffer.concat(chunks).toString('utf8')).text).toBe(rawBody);
    expect(results.recipientResults(lead)[0].state).toBe('received'); // delivery is not consumption
    expect(m14TerminalResultConsumer(f.attempts.row(a.id),received.proof)).toBeNull();
    admissions.release(taskId,turn.turn_id,original.receiptId);
    expect(life.terminal(f.attempts.row(a.id),terminal)).toBe(true);
    expect(life.terminal(f.attempts.row(a.id),{...terminal,run_id:randomUUID()})).toBe(false);
    const completed=f.attempts.settleTerminal(a.id);expect(completed.state).toBe('completed');
    const consumer=m14TerminalResultConsumer(f.attempts.row(a.id),received.proof)!;
    expect(consumer.kind).toBe('attempt-terminal');
    expect(()=>results.consume(f.runId,received.proof.key,{...consumer,kind:'artifact'})).toThrow('目标或证据');
    const consumed=results.consume(f.runId,received.proof.key,consumer);
    expect(consumed).toMatchObject({id:received.id,state:'consumed',consumer:{kind:'attempt-terminal',verified:true}});
    expect(results.consume(f.runId,received.proof.key,consumer)).toEqual(consumed);
    expect(life.authorizeBusinessRework(f.attempts.row(a.id),'business-rework')).toBe(true);
    expect(life.authorizeBusinessRework(f.attempts.row(a.id),'transient-retry')).toBe(false);
    f.db.prepare("DELETE FROM agent_events WHERE task_id=? AND event_type='bot.admission.released'").run(taskId);
    expect(life.terminal(f.attempts.row(a.id),terminal)).toBe(false);
    expect(terminalConsumer.verify(f.attempts.row(a.id),received.proof,consumer)).toBe(false);
    expect(results.list(f.runId)[0]).toMatchObject({state:'consumed',retainedVerified:true,consumer:{kind:'attempt-terminal',verified:false}}); // historical accounting stays immutable
    expect(life.authorizeBusinessRework(f.attempts.row(a.id),'business-rework')).toBe(false);
    // Never accept a draft directory replaced by a symlink to another root.
    rmSync(join(workspace.path,'drafts'),{recursive:true});symlinkSync(f.dir,join(workspace.path,'drafts'),'dir');
    expect(()=>privateRoot.current(f.attempts.row(a.id))).toThrow('身份变化');
  });
  it('BOT-06: ordinary group messages reuse the actual hidden M14 carrier and stable member slot only with a qualified host adapter; never create WorkRun',async()=>{
    const f=admissionFixture(),runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:f.owner,pid:process.pid,startedAt:null}}),
      tasks=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('No real model in private fixture');}});
    const kicks:string[]=[];let available=false,drain=true;
    const native:BotGroupNativeAuthority={available:()=>available,inspect:(target,spec)=>({ready:true,qualification:{driverId:'codex-app-server',tier:'ask',proof:{id:'controlled-native-boundary',digest:botCanonicalDigest({target,role:spec.payloadDigest})}}}),
      capabilityForLaunch:()=>null,currentCapability:()=>null,authorize:()=>false,
      drain:(_target,original)=>drain?{originalReceiptId:original.receiptId,digest:botCanonicalDigest(original),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true}:null};
    const conv=new BotGroupConversationService({store:f.store,tasks:{kick:id=>{kicks.push(id);}},runs,teams:f.teams,works:f.works,
      root:join(realpathSync(f.root),'group-private'),ownerEpoch:f.owner,earlierWorkReady:(id,time)=>f.admissions.hasEarlierReady(id,time)},native);
    // The fixture explicitly drives the admission/issue protocol below.
    // Do not let the real asynchronous scheduler initiate another turn.
    tasks.attachManagedWork({isManagedTask:id=>conv.owns(id)||f.actors.isManagedTask(id),isWorkOwnedTask:id=>conv.owns(id)||f.actors.isManagedTask(id),
      claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
    f.admissions.attachGroupQueue((id,time)=>conv.earlierReady(id,time));
    const groups=new BotGroupService(f.works,f.teams,f.store,new BotPreparationService({store:f.store,tasks,works:f.works,teams:f.teams,actors:f.actors}),Date.now,conv);
    const scope={projectId:'project',teamId:f.team.id,groupId:f.team.groupId},send=(text:string)=>({...scope,kind:'question' as const,requestId:randomUUID(),text,directoryId:'dir'});
    const baseline=f.count('bot_work_runs'),taskBaseline=f.count('agent_tasks'),blocked=send('普通问答 [文件](docs/spec.md)');
    expect(groups.send(blocked)).toMatchObject({kind:'question',workId:null,taskId:null,state:'blocked'});
    expect(f.count('agent_tasks')).toBe(taskBaseline);expect(groups.questionDirectory({...scope,requestId:blocked.requestId})).toEqual({id:'dir',path:realpathSync(f.dir)});
    const active=f.pending(f.makeWork(),f.leader);expect(f.claim(active).granted).toBe(true);
    available=true;
    const firstInput=send('Actual first exact question'),first=groups.send(firstInput);
    expect(first,first.detail).toMatchObject({state:'queued',workId:null,recipient:{id:f.leader.id,revisionId:f.leader.revision.id}});expect(first.taskId).toBeTruthy();
    expect(groups.send(firstInput)).toEqual(first);
    expect(f.count('bot_work_runs')).toBe(baseline);expect(f.count('agent_tasks')).toBe(taskBaseline+2);
    expect(tasks.list().find(t=>t.taskId===first.taskId)).toMatchObject({managedHidden:true});
    expect(conv.claim(first.taskId!,first.turnId!)).toBe(false);
    const workRun=f.issue(active);f.store.endTurn(active.turnId,'completed');f.store.finishRun(workRun,active.taskId,'stopped',null);
    f.admissions.release(active.taskId,active.turnId,originalM14TurnTerminal(f.store,active.taskId,active.turnId)!.receiptId);
    expect(conv.claim(first.taskId!,first.turnId!)).toBe(true);
    const other=f.pending(f.makeWork(),f.leader);expect(f.claim(other).granted).toBe(false);
    // Exercise the intended earlier accepted Work in the actual order,
    // rather than giving a later accepted fixture an older wall clock.
    const second=groups.send(send('Actual second exact question'));
    expect(second.taskId).toBe(first.taskId);expect(second.turnId).not.toBe(first.turnId);
    expect(conv.claim(second.taskId!,second.turnId!)).toBe(false);
    const selection=JSON.parse(f.store.task(first.taskId!)!.selection_json),binding=f.store.createBinding({task_id:first.taskId!,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(first.taskId),state_root:join(f.root,'group-state'),cwd_identity:f.store.task(first.taskId!)!.cwd});
    f.store.confirmNative(binding,'controlled-group-native');const run=randomUUID();
    f.store.insertRun({runId:run,taskId:first.taskId!,projectId:'project',driverId:'codex-app-server',bindingId:binding,generation:1,owner:{instanceId:f.owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(run)});
    f.store.attachRunProcess(run,first.taskId!,1234,null);
    expect(()=>conv.beforeNativeIssue(first.taskId!,first.turnId!,run,{...selection,model:'other'})).toThrow();
    expect(conv.beforeNativeIssue(first.taskId!,first.turnId!,run,selection)).toBe(true);
    expect(()=>conv.beforeNativeIssue(first.taskId!,first.turnId!,run,selection)).toThrow();
    f.store.dispatchTurn(first.turnId!,run);f.store.startTurn(first.turnId!,'actual-group-fixture-turn');
    const answer=f.store.upsertItem({taskId:first.taskId!,turnId:first.turnId!,runId:run,nativeKey:'controlled-response',type:'assistant_message',payload:{text:'Actual retained group answer'},terminalState:'completed'});
    drain=false;f.store.endTurn(first.turnId!,'completed');await new Promise(r=>setTimeout(r,0));
    expect(conv.claim(second.taskId!,second.turnId!)).toBe(false);
    drain=true;f.store.finishRun(run,first.taskId!,'stopped',null);await new Promise(r=>setTimeout(r,0));
    expect(groups.receipt({...scope,requestId:firstInput.requestId})?.reply).toEqual({itemId:answer,text:'Actual retained group answer'});
    expect(f.db.prepare('SELECT state FROM bot_group_question_admissions WHERE message_id=?').pluck().get(first.id)).toBe('released');
    // An actually earlier ready Work request shares the same stable slot.
    expect(conv.claim(second.taskId!,second.turnId!)).toBe(false);
    expect(f.claim(other).granted).toBe(true);const anotherRun=f.issue(other);f.store.endTurn(other.turnId,'completed');f.store.finishRun(anotherRun,other.taskId,'stopped',null);
    f.admissions.release(other.taskId,other.turnId,originalM14TurnTerminal(f.store,other.taskId,other.turnId)!.receiptId);
    expect(conv.claim(second.taskId!,second.turnId!),JSON.stringify({turn:f.store.inputForTurn(second.turnId!)?.status,group:f.db.prepare('SELECT state,owner_epoch FROM bot_group_question_admissions WHERE message_id=?').get(second.id),
      work:f.admissions.activeForMember(f.leader.id)?.state??null})).toBe(true);
    // Browser/app restart never reissues claimed original unknown.
    const rebuilt=new BotGroupConversationService({store:f.store,tasks:{kick:id=>{kicks.push(id);}},runs,teams:f.teams,works:f.works,root:join(realpathSync(f.root),'group-private'),ownerEpoch:'new-host'},native);
    rebuilt.recover();expect(rebuilt.claim(second.taskId!,second.turnId!)).toBe(false);
    expect(f.db.prepare('SELECT state FROM bot_group_question_admissions WHERE message_id=?').pluck().get(second.id)).toBe('unknown');
    expect(f.count('bot_work_runs')).toBe(baseline);rebuilt.close();conv.close();await runs.closeAll();
  });
  it('B080 original storage truncation is not complete, same result identity can recover retained full disk bytes, and later loss is not current completeness',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author),payload={text:'retained fixture '+('z'.repeat(1100000))};
    const item=f.store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:'truncated-original',type:'assistant_message',payload,terminalState:'completed'});
    expect(JSON.parse(String(f.db.prepare('SELECT payload_ref FROM agent_items WHERE item_id=?').pluck().get(item))).storedTruncated).toBe(true);
    f.store.endTurn(child.turnId,'completed');f.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(child.delegationId);
    f.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07T05:12:00.000Z',child.agentAttemptId);
    f.store.addHostItem(f.actor.taskId,null,'notification',{sourceKind:'child_result',delegationId:child.delegationId,childTaskId:child.taskId,attemptId:child.agentAttemptId,status:'completed',sourceItemIds:[item]});
    const key={taskId:child.taskId,attemptId:child.agentAttemptId,resultRevision:1},root=join(f.root,'actual-retained-result'),actualStore=new AgentStore(f.db,{artifactDir:root});
    const service=new BotResultService(f.works,f.attempts,new M14ResultAuthority(actualStore)),first=service.observe(a.id,key);
    expect(first).toMatchObject({state:'received',retainedVerified:true,proof:{fullOutput:{complete:false}}});
    expect(()=>service.consume(f.runId,key,{key:'consumer',kind:'artifact',targetId:'fixture',inputDigest:'a'.repeat(64)})).toThrow('原件');
    actualStore.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey:'truncated-original',type:'assistant_message',payload,terminalState:'completed'});
    const recovered=service.observe(a.id,key);expect(recovered.id).toBe(first.id);expect(recovered.proof.fullOutput?.complete).toBe(true);expect(recovered.retainedVerified).toBe(true);
    const raw=JSON.parse(String(f.db.prepare('SELECT payload_ref FROM agent_items WHERE item_id=?').pluck().get(item)));
    expect(raw.artifact).toBeTruthy();rmSync(join(root,raw.artifact.file));
    expect(service.list(f.runId)[0].retainedVerified).toBe(false);
    const lost=service.observe(a.id,key);expect(lost.id).toBe(first.id);expect(lost.proof.fullOutput?.complete).toBe(false);expect(lost.proof.originalDigest).toBe(first.proof.originalDigest);
    expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='actual-result-integrity-revised'").pluck().get()).toBe(1);
  });
});

describe('DEV13 original operation authority (real retained M14 rows/bytes; controlled native events)',()=>{
  it.each(['native-receipt-incomplete','output-truncated','stream-partial','stream-truncated','unconfirmed'] as const)('B080 original %s remains incomplete in both timeline and search',kind=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author),p=new TimelineProjector('codex-app-server',Date.now,true,true);
    let item:ReturnType<TimelineProjector['project']>[number];
    if(kind==='native-receipt-incomplete'||kind==='output-truncated'){
      const key='original-'+kind;
      [item]=p.project({type:'item.completed',itemType:'commandExecution',nativeItemId:key,payload:{id:key,type:'commandExecution',command:'ordinary fixture',cwd:f.dir,status:'completed',exitCode:0,
        ...(kind==='output-truncated'?{aggregatedOutput:'short retained prefix',outputTruncated:true}:{})}});
    }else if(kind==='stream-partial'||kind==='stream-truncated'){
      p.project({type:'turn.started',nativeTurnId:'fixture-original',clientInputId:'fixture-retained-stream'});
      p.project({type:'message.delta',nativeItemId:'fixture-assistant',nativeTurnId:'fixture-original',text:kind==='stream-partial'?'short partial text':'x'.repeat(8*1024*1024+50)});
      item=p.project({type:'turn.completed',nativeTurnId:'fixture-original',status:'completed'}).find(v=>v.type==='assistant_message')!;
      expect(item.terminal).toBe('unconfirmed');expect(item.payload.streamPartial).toBe(true);
      if(kind==='stream-truncated'){expect(item.payload.streamTruncated).toBe(true);item={...item,payload:{...item.payload,text:'bounded retained prefix'}};}
    }else{
      [item]=p.project({type:'native',name:'item/started',payload:{turnId:'fixture-original',item:{id:'unfinished-file',type:'fileChange',status:'inProgress',changes:[{path:'ordinary-local.md',kind:{type:'update'}}]}}});
      expect(item.type).toBe('file_change');expect(item.terminal).toBeNull();
    }
    const id=f.store.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:'+item.key,type:item.type,payload:item.payload,terminalState:item.terminal});
    if(kind==='unconfirmed'){f.store.endTurn(child.turnId,'completed');expect(f.db.prepare('SELECT terminal_state FROM agent_items WHERE item_id=?').pluck().get(id)).toBe('unconfirmed');}
    const page=f.attempts.timelineForUser(f.runId,a.id),searched=f.attempts.timelineForUser(f.runId,a.id,Number.MAX_SAFE_INTEGER,'not retained arbitrary suffix');
    expect(page.items.find(v=>v.itemId===id)).toMatchObject({truncated:true,sourceIncomplete:true});expect(searched.searchIncomplete).toBe(true);
  });
  it('B080 actual full artifact and long searchable metadata differ from a preview; missing artifact never attests complete search',async()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author),root=join(f.root,'timeline-bodies'),store=new AgentStore(f.db,{artifactDir:root});
    const attempts=new BotAttemptService(f.works,f.actors,f.plans,f.content,f.repo,undefined,Date.now,store),p=new TimelineProjector('codex-app-server',Date.now,true,true);
    const save=(item:ReturnType<TimelineProjector['project']>[number])=>store.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:'+item.key,type:item.type,payload:item.payload,terminalState:item.terminal});
    const operation=(key:string,command:string,body:string)=>p.project({type:'item.completed',itemType:'commandExecution',nativeItemId:key,payload:{id:key,type:'commandExecution',command,cwd:f.dir,status:'completed',exitCode:0,aggregatedOutput:body}})[0];
    const small=save(operation('small','fixture local','short original')),large=save(operation('large','m'.repeat(5000)+'METADATA TAIL', 'x'.repeat(1100000)+'BODY TAIL'));
    const page=attempts.timelineForUser(f.runId,a.id),query=(s:string)=>attempts.timelineForUser(f.runId,a.id,Number.MAX_SAFE_INTEGER,s);
    expect(page.items.find(v=>v.itemId===small)).toMatchObject({truncated:false,sourceIncomplete:false});expect(page.items.find(v=>v.itemId===large)?.truncated).toBe(true);
    const first=query('BODY TAIL'),metadata=query('METADATA TAIL');expect(first.searchIncomplete).toBe(false);expect(metadata.searchIncomplete).toBe(false);
    expect(first.items.map(v=>v.itemId)).toEqual([large]);expect(metadata.items).toEqual(first.items);expect(first.items[0].sourceIncomplete).toBe(false);
    const ref=JSON.parse(String(f.db.prepare('SELECT payload_ref FROM agent_items WHERE item_id=?').pluck().get(large))),file=join(root,ref.artifact.file),{readFileSync}=await import('node:fs'),original=readFileSync(file);
    writeFileSync(file,original.toString().replace('BODY TAIL','OTHER END'));expect(query('BODY TAIL')).toMatchObject({searchIncomplete:true,items:[]});
    writeFileSync(file,original);expect(query('BODY TAIL')).toEqual(first);
  });
  it('A042/A105/B080: raw nonzero and zero exits stay separate from all business gates, retained completeness and original scope',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author);
    const artifact=f.publish(a.id,child),actor=f.actors.resolve(f.source(child)),actualStore=new AgentStore(f.db,{artifactDir:join(f.root,'native-receipts')});
    const projector=new TimelineProjector('codex-app-server',Date.now,true,true),authority=new M14EvidenceAuthority(actualStore),
      evidence=new BotEvidenceService(f.attempts,f.repo,composeM14Evidence(authority,{resolve:()=>{throw Error('semantic source unavailable');}}));
    const operation=(name:string,exitCode:number,output:string,more:Record<string,unknown>={},retainedFlags:Record<string,unknown>={})=>{
      const [item]=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:name,
        payload:{id:name,type:'commandExecution',command:'ordinary fixture test',cwd:f.dir,status:'completed',exitCode,aggregatedOutput:output,...more}});
      return 'm14-item:'+actualStore.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:'+item.key,type:item.type,payload:{...item.payload,...retainedFlags},terminalState:item.terminal});
    };
    const large=operation('native-red',17,'x'.repeat(1100000)+'EXACT FINAL BYTE MARKER'),good=operation('native-green',0,'actual exit 0'),incomplete=operation('native-truncated',0,'partial',{outputTruncated:true}),streamPartial=operation('native-stream-partial',0,'partial stream',{}, {streamPartial:true});
    // streamPartial is a persisted host stream marker, not a field in the
    // Codex item.completed protocol. Keep the contradictory original native
    // success marker, and verify that retained incompleteness wins.
    expect(JSON.parse(actualStore.readItemBody(child.taskId,streamPartial.slice('m14-item:'.length))!.text)).toMatchObject({streamPartial:true,nativeReceipt:{complete:true}});
    const catalogue=evidence.originalOperations(actor);
    expect(catalogue.entries.map(r=>r.operationRef)).toEqual([streamPartial,incomplete,good,large]);
    const negative=evidence.register(f.source(child),{attemptId:a.id,operationRef:large});
    const positive=evidence.register(f.source(child),{attemptId:a.id,operationRef:good});
    const partial=evidence.register(f.source(child),{attemptId:a.id,operationRef:incomplete});
    const stream=evidence.register(f.source(child),{attemptId:a.id,operationRef:streamPartial});
    expect(negative.proof).toMatchObject({fullOutput:{complete:true},observations:[{kind:'other',status:'fail',target:null}]});
    expect(positive.proof).toMatchObject({fullOutput:{complete:true},observations:[{kind:'other',status:'pass',target:null}]});
    expect(partial.proof).toMatchObject({fullOutput:{complete:false},observations:[{kind:'other',status:'unknown',target:null}]});
    expect(stream.proof).toMatchObject({fullOutput:{complete:false},observations:[{kind:'other',status:'unknown',target:null}]});
    expect(evidence.currentEvidence(f.runId,positive.id)).toEqual(positive);
    expect(evidence.register(f.source(child),{attemptId:a.id,operationRef:good}).id).toBe(positive.id);
    expect(()=>authority.resolve({...actor,turnId:randomUUID()},f.attempts.row(a.id),good)).toThrow();
    expect(()=>authority.resolve({...actor,memberId:f.reviewer.id},f.attempts.row(a.id),good)).toThrow('成员');
    const missing=join(f.root,'native-receipts',child.taskId,large.slice('m14-item:'.length)+'.r1.json');
    expect(JSON.parse(actualStore.readItemBody(child.taskId,large.slice('m14-item:'.length))!.text).output).toContain('EXACT FINAL BYTE MARKER');
    const bytes=actualStore.readItemBody(child.taskId,large.slice('m14-item:'.length))!.text;
    writeFileSync(missing,bytes.replace('EXACT FINAL BYTE MARKER','DIFFERENT ORIGINAL BODY'));
    expect(()=>evidence.currentEvidence(f.runId,negative.id)).toThrow('原件');
    writeFileSync(missing,bytes);
    expect(evidence.currentEvidence(f.runId,negative.id)).toEqual(negative);
    // A final prose/successful transport cannot supply the validation key
    // required by the contract, or any professional dimension/target.
    actualStore.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:plain',type:'assistant_message',payload:{text:'everything passed'},terminalState:'completed'});
    f.store.endTurn(child.turnId,'completed');f.attempts.settleTerminal(a.id);
    expect(f.quality.nodeGate(f.runId,'one').status).not.toBe('PASS');
    expect(artifact.ref).toBeDefined();
  });
});

describe('DEV13 positive original pre-issue terminal and bounded safe retry',()=>{
  it.each(['TIMEOUT','REJECTED','UNSUPPORTED','OPEN_FAILED'])('A036 never-issued %s settles only after exact budget and drain; only safe transient can reuse original child once',(code)=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),owner='controlled-local-pre-issue',queue=new DirectoryQueue(f.store);
    const budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store)),resources:AdmissionResourceAuthority={
      inspect:()=>({ready:true,proof:{kind:'private-documents',actualQueueId:null,resourceIdentity:null,evidenceId:'controlled-scope',evidenceDigest:botCanonicalDigest('controlled isolated test scope')}}),
      verifyCurrent:()=>true,resolveDrain:(_input,_p,_r,receiptId)=>({originalReceiptId:receiptId,originalDigest:botCanonicalDigest(receiptId),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true,actualQueueReleased:true}),
    };
    const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,resources),life=new M14AttemptLifecycleAuthority(f.store,queue,admissions);
    f.authority.lifecycle=life;
    const actor={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    expect(f.attempts.beginDispatch(actor,a.id).mayIssueNative).toBe(true);
    const taskId=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,parentTaskId:f.actor.taskId,title:'Private fixture accepted but not issued',selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
    const delegationId=randomUUID(),firstAgentAttempt=randomUUID(),request=f.attempts.row(a.id);
    const first=f.store.acceptTurn({taskId,clientInputId:'delegate-'+firstAgentAttempt,text:'Current authorized contract',sourceKind:'delegation'}).turn;
    f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'queued',?,?)")
      .run(delegationId,f.actor.taskId,taskId,f.actor.runId,JSON.stringify({managed:true}),request.request_key,'2026-12-07','2026-12-07');
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,1,'initial',?,?,?)")
      .run(firstAgentAttempt,delegationId,JSON.stringify({sourceKind:'delegation'}),first.turn_id,'2026-12-07');
    expect(f.attempts.reconcileDelegation(a.id).state).toBe('dispatched');
    const settle=(attemptId:string,agentAttemptId:string,turnId:string,failure:string)=>{
      const claim=admissions.tryClaim(taskId,turnId);expect(claim.granted).toBe(true);
      // Source is the actual M14 accepted terminal API, before dispatch or any
      // native run exists; the resource drain is a controlled fixture proof.
      f.store.endTurn(turnId,'failed',failure);
      const terminal=originalM14TurnTerminal(f.store,taskId,turnId)!;
      expect(terminal.turn).toMatchObject({run_id:null,native_turn_id:null,started_at:null,status:'failed',error_code:failure});
      expect(()=>f.attempts.settleTerminal(attemptId)).toThrow('排空');
      expect(budget.settle(claim.admission!.budgetOperationId!,terminal.receiptId).state).toBe('cancelled');
      expect(()=>f.attempts.settleTerminal(attemptId)).toThrow('排空');
      admissions.release(taskId,turnId,terminal.receiptId);
      const result=f.attempts.settleTerminal(attemptId);
      expect(result).toMatchObject({state:'failed',actual:{taskId,attemptId:agentAttemptId,turnId,runId:null}});
      expect(life.authorizeSafeTransientRetry(f.attempts.row(attemptId),'transient-retry')).toBe(false); // original result not notified
      f.db.prepare("UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?").run('2026-12-07',agentAttemptId);
      f.db.prepare("UPDATE agent_delegations SET delivery_state='failed',result_revision=result_revision+1 WHERE delegation_id=?").run(delegationId);
      return terminal;
    };
    settle(a.id,firstAgentAttempt,first.turn_id,code);
    const sameInput=f.input('one');
    expect(life.authorizeSafeTransientRetry(f.attempts.row(a.id),'transient-retry')).toBe(code==='TIMEOUT');
    expect(f.attempts.safeTransientRetryInput(a.id)).toEqual(code==='TIMEOUT'?{...sameInput,previousId:a.id,reason:'transient-retry'}:null);
    if(code!=='TIMEOUT'){
      expect(()=>f.attempts.reserveReattempt(actor,sameInput,a.id,'transient-retry')).toThrow('安全');
      expect(f.attempts.listInternal(f.runId)).toHaveLength(1);return;
    }
    expect(()=>f.attempts.reserveReattempt(actor,{...sameInput,instruction:'Changed intent'},a.id,'transient-retry')).toThrow('相同输入');
    const next=f.attempts.reserveReattempt(actor,sameInput,a.id,'transient-retry');
    expect(next).toMatchObject({reason:'transient-retry',previousAttemptId:a.id,ordinal:2});
    expect(next.requestKey).not.toBe(a.requestKey);
    expect(f.attempts.beginDispatch(actor,next.id).mayIssueNative).toBe(true);
    const retryAgentAttempt=randomUUID(),retry=f.store.acceptTurn({taskId,clientInputId:'delegate-'+retryAgentAttempt,text:'Current authorized contract',sourceKind:'delegation'}).turn;
    f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,2,'rework',?,?,?)")
      .run(retryAgentAttempt,delegationId,JSON.stringify({sourceKind:'delegation',requestKey:next.requestKey,sourceTaskId:actor.taskId,parentRunId:actor.runId,parentTurnId:actor.turnId,text:'Current authorized contract'}),retry.turn_id,'2026-12-07');
    expect(f.attempts.reconcileDelegation(next.id)).toMatchObject({state:'dispatched',actual:{taskId,delegationId,attemptId:retryAgentAttempt}});
    settle(next.id,retryAgentAttempt,retry.turn_id,'EXITED');
    expect(f.attempts.safeTransientRetryInput(next.id)).toBeNull();
    expect(()=>f.attempts.reserveReattempt(actor,sameInput,next.id,'transient-retry')).toThrow('最多自动重试一次');
    expect(f.attempts.listInternal(f.runId)).toHaveLength(2);
    expect(budget.summary(f.work.id)).toMatchObject({usedManagedTurns:0,reservedManagedTurns:0,unknownOperations:0});
  });
});

// DEV17 independent formal A079 I: only local known contract-denials, no provider, connection, plugin process or external requests.
it('DEV17 LOCAL FORMAL A079 rejects excluded ordinary Zentao read/write/publish and delegate names from actual managed roster, preserves ordinary benign stub path',async()=>{
 const f=executionFixture({withReview:false}),{BotHostTools}=await import('./host-tools'),{AGENT_HOST_OPERATIONS}=await import('../applications/agent-host-tools'),{BotContextRuntime}=await import('./context-runtime');
 const manifestPath=process.env.WY_A079_PRIVATE_MANIFEST!;
 expect(manifestPath).toMatch(/^\/private\/tmp\/willyou-bot-development\.[^/]+\/DEV17-E-B033-A079\/files-data\/plugins\/packages\/zentao\//);
 const {readFileSync,writeFileSync}=await import('node:fs');
 const manifest=JSON.parse(readFileSync(manifestPath,'utf8')) as {id:string,version:string,capabilities:Record<string,{semantics:string,title:string}>};
 expect(manifest.id).toBe('zentao');expect(manifest.version).toBe('2.0.0');expect(Object.keys(manifest.capabilities).sort()).toEqual(['zentao.object.get','zentao.object.list','zentao.resource.read']);expect(Object.values(manifest.capabilities).every(c=>c.semantics==='read')).toBe(true);
 const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'formal-a079-local-no-native',pid:process.pid,startedAt:null}});
 const admissions=new BotAdmissionService(f.store,new DirectoryQueue(f.store),f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'formal-a079-local-no-native');
 const runtime=new BotContextRuntime({store:f.store,runs,actors:f.actors,teams:f.teams,works:f.works,plans:f.plans,attempts:f.attempts,artifacts:f.repo,admissions});
 const calls:string[]=[];const benignDelegation={list:()=>[{name:'wy_history'}],call:async(_context:unknown,name:string)=>{calls.push(name);if(name!=='wy_history')throw Error('private stub must never receive excluded operation');return {fixtureOnly:true};}};
 const tools=new BotHostTools({actors:f.actors,runs,runtime,plans:f.plans,attempts:f.attempts,artifacts:f.artifacts,evidence:f.evidence,quality:f.quality,delegations:benignDelegation as never,memory:{} as never});
 const signal=new AbortController().signal,ctx={run:{taskId:f.actor.taskId,runId:f.actor.runId},signal} as never;expect(f.actors.isManagedTask(f.actor.taskId)).toBe(true);
 const roster=tools.list(ctx).map(x=>x.name),names=[...Object.keys(manifest.capabilities),'zentao.object.write','wy_work_publish_external','wy_delegate'],tables=['capability_runs','application_invocations','application_connections','agent_delegations'],counts=()=>Object.fromEntries(tables.map(t=>[t,f.db.prepare('SELECT count(*) FROM '+t).pluck().get()]));
 const before=counts(),denied:{name:string;message:string;classification:string}[]=[];
 for(const n of names){expect(roster).not.toContain(n);if(n!=='wy_delegate')expect(AGENT_HOST_OPERATIONS).not.toContain(n);let msg='';try{await tools.call(ctx,n,{},signal);}catch(e){msg=String(e);}expect(msg).toContain('受管工作拒绝普通委派或权限提升旁路');expect(calls).toEqual([]);denied.push({name:n,message:msg,classification:Object.hasOwn(manifest.capabilities,n)?'actual old read capability id, inert local host rejection':'explicit unsupported inert operation label'});}
 expect(counts()).toEqual(before);
 const ordinary=f.live(f.author),oc={run:{taskId:ordinary.taskId,runId:ordinary.runId},signal} as never;expect(f.actors.isManagedTask(ordinary.taskId)).toBe(false);const ordinaryFixtureBaseline=counts();expect(ordinaryFixtureBaseline).toEqual({...before,capability_runs:Number(before.capability_runs)+1});expect(tools.list(oc).map(x=>x.name)).toEqual(['wy_history']);await tools.call(oc,'wy_history',{},signal);expect(calls).toEqual(['wy_history']);expect(counts()).toEqual(ordinaryFixtureBaseline);
 const evidence={required:'A079 I only, actual production roster and managed host rejection, synthetic run qualification, benign controlled ordinary callback, NO plugin/external provider',manifest:{id:manifest.id,version:manifest.version,capabilities:manifest.capabilities},managed: f.actor.taskId,ordinary:ordinary.taskId,roster,denied,ordinaryCalls:calls,beforeManagedReject:before,afterManagedReject:before,ordinaryFixtureBaseline,afterOrdinaryNativeStubCall:counts(),externalRequestCount:0};
 const out=process.env.WY_A079_I_EVIDENCE!;expect(out).toMatch(/^\/private\/tmp\/willyou-bot-development\.[^/]+\/DEV17-E-B033-A079\/a079-i-replay\/evidence\.json$/);writeFileSync(out,JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
});
