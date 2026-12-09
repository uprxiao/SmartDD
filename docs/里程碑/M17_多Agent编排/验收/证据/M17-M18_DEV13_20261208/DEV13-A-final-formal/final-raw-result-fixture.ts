import { randomUUID } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync } from 'node:fs';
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
import {BotMemoryRuntimeAuthority} from './memory-runtime-authority';
import {BotMemoryService} from './memory-service';
import {BotGroupConversationService,type BotGroupNativeAuthority} from './group-conversation';
import {M14AttemptLifecycleAuthority} from './m14-attempt-lifecycle-authority';
import {BotPrivateWorkspaceService} from './private-workspace';
import {botDocumentLinks,renderBotDocument} from '@shared/bot-document-links';
import { AgentTaskService } from '../agent/agent-task-service';
import { AgentRunService } from '../agent/agent-run-service';
import { DirectoryQueue,directoryIdentity } from '../agent/directory-queue';
import type { BotBudgetUsageProof,BotAdmissionProof } from '@shared/bot-admission';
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
  const templates=['lead','author','reviewer','tester'].map(roleKey=>bots.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],skills:roleKey==='author'&&methodStore?[{kind:'catalog',capabilityId:methodStore.officialId('grilling')}]:[]}}));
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
    const taskId=store.createTask({projectId:'project',dirId:'dir',cwd:dir,title:'Synthetic M14 actor '+member.id,...(parentTaskId?{parentTaskId}:{}),selection:{driverId:'codex-app-server',profileId,tier:'ask',model:'sample',effort:'high'}});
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

function executionFixture({withReview=true,makeDocument,sharedOutput=false,retainedOutput}:{withReview?:boolean;makeDocument?:(f:ReturnType<typeof fixture>)=>PlanInput;sharedOutput?:boolean;retainedOutput?:(proof:BotEvidenceProof)=>boolean}={}){
  const f=fixture();
  if(withReview)f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,
    config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const sharedAccess:TaskInput['access']={mode:'write',policyRef:'fixture-only-policy-reference',workspace:'shared-directory',paths:[{path:'ordered.txt',operation:'write'}]};
  const author=f.task('one',f.author,sharedOutput?{access:sharedAccess}:{}),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
    inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
    outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:[{key:'check',criterionIds:[],expected:'actual review report evidence'}]});
  const after=f.task('after',f.tester,{dependsOn:[{itemId:'one'}],inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}]});
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id},target={node:{itemId:'one'},outputKey:'out'};
  const checked=f.submit(makeDocument?makeDocument(f):f.doc(withReview?[author,review,after]:[author],{delivery:[{node:{itemId:withReview?'after':'one'},outputKey:'out'}],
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
    verifyRetained:(_source,_attempt,proof)=>authority.retained&&[...proofs.values()].some(p=>botCanonicalDigest(p)===botCanonicalDigest(proof))&&(!retainedOutput||retainedOutput(proof)),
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
  function publish(attemptId:string,child:Child,key='out',kind:'generic'|'review'='generic'){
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
  it('A042/A105/B080: raw nonzero and zero exits stay separate from all business gates, retained completeness and original scope',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author);
    const artifact=f.publish(a.id,child),actor=f.actors.resolve(f.source(child)),actualStore=new AgentStore(f.db,{artifactDir:join(f.root,'native-receipts')});
    const projector=new TimelineProjector('codex-app-server',Date.now,true,true),authority=new M14EvidenceAuthority(actualStore),
      evidence=new BotEvidenceService(f.attempts,f.repo,composeM14Evidence(authority,{resolve:()=>{throw Error('semantic source unavailable');}}));
    const operation=(name:string,exitCode:number,output:string,more:Record<string,unknown>={})=>{
      const [item]=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:name,
        payload:{id:name,type:'commandExecution',command:'ordinary fixture test',cwd:f.dir,status:'completed',exitCode,aggregatedOutput:output,...more}});
      return 'm14-item:'+actualStore.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:'+item.key,type:item.type,payload:item.payload,terminalState:item.terminal});
    };
    const large=operation('native-red',17,'x'.repeat(1100000)+'EXACT FINAL BYTE MARKER'),good=operation('native-green',0,'actual exit 0'),incomplete=operation('native-truncated',0,'partial',{outputTruncated:true});
    const catalogue=evidence.originalOperations(actor);
    expect(catalogue.entries.map(r=>r.operationRef)).toEqual([incomplete,good,large]);
    const negative=evidence.register(f.source(child),{attemptId:a.id,operationRef:large});
    const positive=evidence.register(f.source(child),{attemptId:a.id,operationRef:good});
    const partial=evidence.register(f.source(child),{attemptId:a.id,operationRef:incomplete});
    expect(negative.proof).toMatchObject({fullOutput:{complete:true},observations:[{kind:'other',status:'fail',target:null}]});
    expect(positive.proof).toMatchObject({fullOutput:{complete:true},observations:[{kind:'other',status:'pass',target:null}]});
    expect(partial.proof).toMatchObject({fullOutput:{complete:false},observations:[{kind:'other',status:'unknown',target:null}]});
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

// DEV13 final independent actual managed M14 runtime. Only the driver,
// current-native/ACL/drain supplier and initial launch qualification are
// controlled. No provider, real process or App is used.
async function finalActualRuntime(opts:{childOpenErrors?:string[];makeDocument?:(f:ReturnType<typeof fixture>)=>PlanInput;semantic?:(source:any,attempt:any,ref:string)=>BotEvidenceProof;semanticRetained?:(source:any,attempt:any,proof:BotEvidenceProof)=>boolean}={}){
 const f=executionFixture({withReview:false,makeDocument:opts.makeDocument});
 const {Emitter,DriverError}=await import('../agent/driver'),{describeManagedTransport}=await import('../agent/managed-context'),{DelegationService}=await import('../agent/delegation-service'),
  {GitWorkspaces}=await import('../agent/git-workspaces'),{BotContextRuntime}=await import('./context-runtime'),{BotHostTools}=await import('./host-tools'),
  {BotHostWorkRuntime}=await import('./work-runtime'),{until}=await import('../agent/test-doubles'),{createHash}=await import('node:crypto');
 const owner='DEV13-private-controlled-runtime',sourceRoot=join(f.root,'original-native-receipts'),store=new AgentStore(f.db,{artifactDir:sourceRoot}),
  marker=join(f.root,'inert-local-scripted-native');writeFileSync(marker,'No actual executable; controlled native protocol only');
 const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex'),executable={path:marker,version:'0.169.0'};
 f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);
 expect(store.updateSelection(f.actor.taskId,{model:'sample',effort:'high'},store.task(f.actor.taskId)!.selection_revision).ok).toBe(true);
 let pid=41000,opens=0,starts=0,permissions=true,drain=true,admissionDrain=true;const errors=[...(opts.childOpenErrors??[])];
 class LocalDriver{
  driverId='codex-app-server' as const;events=new Emitter();on=this.events.on.bind(this.events);cwd='';turns:any[]=[];nativeId='';opened=false;nativeTurnId='';
  async open(o:any){
   this.cwd=o.cwd;this.nativeId=o.resumeNativeId??randomUUID();
   if(o.cwd!==f.dir){opens++;const code=errors.shift();if(code)throw new DriverError(code as never,'controlled original pre-issue '+code);}
   this.opened=true;this.events.emit({type:'process',pid:++pid});
   return {nativeId:this.nativeId,confirmed:true,defaultModel:'sample',nativeSelection:{model:'sample',effort:'high'},managedContextTransport:describeManagedTransport(o.managedContext,'developer-instructions','request-accepted')};
  }
  async startTurn(input:any){this.turns.push(input);starts++;this.nativeTurnId='controlled-native-turn-'+starts;this.events.emit({type:'turn.started',nativeTurnId:this.nativeTurnId,clientInputId:input.clientInputId});return {nativeTurnId:this.nativeTurnId};}
  item(name:string,itemType:string,payload:any){this.events.emit({type:'item.completed',nativeItemId:name,itemType,payload});}
  finish(status:'completed'|'failed'|'unknown'='completed'){this.events.emit({type:'turn.completed',nativeTurnId:this.nativeTurnId,status});}
  async respond(){}async interrupt(){}async close(){this.events.emit({type:'exit',code:0,signal:null});}
 }
 const instances:LocalDriver[]=[],runs=new AgentRunService({store,drivers:new Map([['codex-app-server',{id:'codex-app-server',command:'fixture-only',create:()=>{const d=new LocalDriver();instances.push(d);return d as never;}}]]),
  processes:{read:id=>({pid:id,startedAt:'controlled-fixture-process-birth'}),state:()=> 'unknown'},host:{instanceId:owner,pid:process.pid,startedAt:null}});
 const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>({driverId:'codex-app-server',executable,env:{},stateRoot:join(f.root,'controlled-native-state'),compatibility:{},model:'sample',extraArgs:[]})});
 const actorStore=new BotActorService(f.works,f.teams,actual=>{const r=runs.active(actual.runId);return !!r&&!r.closing&&r.taskId===actual.taskId&&r.turnId===actual.turnId&&r.bindingId===actual.nativeBindingId&&r.generation===actual.generation;});
 const profile=(id:string)=>({profileId:id,driverId:'codex-app-server' as const,name:id,revision:'fixture-profile-v1',available:true,models:['sample']});
 const home=join(f.root,'git-home');mkdirSync(home);const git=new GitWorkspaces({store,home}),co=new DelegationService({store,runs,tasks,git,profile,profiles:()=>[profile('profile')],roots:()=>[f.dir],project:()=>({id:'project',name:'Private fixture'}),drained:async()=>drain});
 const content=new BotContentStore(f.db,join(f.root,'work-content')),repo=new BotArtifactRepository(f.db,content,f.plans),attempts=new BotAttemptService(f.works,actorStore,f.plans,content,repo,undefined,Date.now,store),artifacts=new BotArtifactService(attempts,repo),
  raw=new M14EvidenceAuthority(store),evidence=new BotEvidenceService(attempts,repo,composeM14Evidence(raw,{resolve:(actor,attempt,ref)=>{if(!opts.semantic)throw Error('No professional semantic validator qualified in this test');return opts.semantic(actor,attempt,ref);},verifyRetained:(actor,attempt,proof)=>opts.semanticRetained?.(actor,attempt,proof)===true})),quality=new BotQualityService(attempts,repo,evidence,actorStore,f.plans);
 const budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(store)),privateWorkspaces=new BotPrivateWorkspaceService(join(realpathSync(f.root),'private-members'),f.db,attempts,f.plans);
 const resources=new M14BotResourceAuthority(store,co.queue,{
   inspect:(input,observed)=>{
    if(!permissions&&input.taskId!==f.actor.taskId)return {ready:false,reason:'controlled current permission not available'};
    if(input.attemptId&&privateWorkspaces.current(attempts.row(input.attemptId)).path!==observed.cwd)return {ready:false,reason:'actual private workspace differs'};
    return {ready:true,proof:{kind:'private-documents',id:'controlled-private-policy',digest:botCanonicalDigest([input.taskId,observed.cwd]),allowedIdentity:directoryIdentity(observed.cwd,[observed.cwd]).identity,immutableInputs:true}};
   },
   drain:(input,_p,_r,receipt)=>{
    const original=originalM14TurnTerminal(store,input.taskId,input.turnId),closed=drain&&admissionDrain&&!runs.runForTask(input.taskId)&&!runs.closingForTask(input.taskId)&&!tasks.isDispatching(input.taskId)&&!co.blocked(input.taskId)&&original?.receiptId===receipt&&original.turn.status!=='unknown';
    return {originalReceiptId:receipt,originalDigest:original?.digest??botCanonicalDigest(receipt),nativeSafe:closed,descendantsSafe:closed,businessSafe:closed,admissionFrozen:closed,actualQueueReleased:closed};
   }
 });
 const admissions=new BotAdmissionService(store,co.queue,actorStore,f.plans,attempts,quality,budget,owner,resources),life=new M14AttemptLifecycleAuthority(store,co.queue,admissions);
 const capability:any={proofId:'controlled-local-native-context',proofDigest:sha('controlled fixture only'),driverId:'codex-app-server',executableDigest:sha('inert fixture'),version:executable.version,configurationDigest:sha('fixed sample'),channel:'developer-instructions',continuity:'native-persistent',
  staticProof:sha('controlled static'),manualCompressionProof:sha('controlled manual'),automaticCompressionProof:sha('controlled auto'),currentReadProof:sha('controlled read'),effectBoundaryProof:sha('controlled effect'),frozenRestoreProof:sha('controlled restore'),notification:{kind:'none'}};
 const runtime=new BotContextRuntime({store,runs,actors:actorStore,teams:f.teams,works:f.works,plans:f.plans,attempts,artifacts:repo,admissions,quality,lifecycle:life,privateWorkspaces},{capabilityForLaunch:()=>capability,currentCapability:()=>capability,authorize:()=>permissions,dispatchAllowed:()=>permissions,terminal:()=>false});
 attempts.attachAuthority(runtime);
 const memoryAuthority=new BotMemoryRuntimeAuthority({actors:actorStore,runtime,plans:f.plans,artifacts:repo,attempts,evidence,quality}),memory=new BotMemoryService(f.db,join(f.root,'fixture-memory'),memoryAuthority),
  terminalConsumer=new M14TerminalResultConsumerAuthority(store,life),resultAuthority=new M14ResultAuthority(store,terminalConsumer.verify),results=new BotResultService(f.works,attempts,resultAuthority),
  hostRuntime=new BotHostWorkRuntime({store,runs,tasks,delegations:co,plans:f.plans,admissions,attempts,budget,quality,results,memory,memoryAuthority}),
  host=new BotHostTools({actors:actorStore,runs,runtime,plans:f.plans,attempts,artifacts,evidence,quality,results,delegations:co,memory,workRuntime:hostRuntime,privateWorkspaces});
 const boundary={isManagedTask:(id:string)=>actorStore.isManagedTask(id),isWorkOwnedTask:(id:string)=>actorStore.isManagedTask(id),claim:(id:string,turnId:string)=>admissions.tryClaim(id,turnId).granted,hasCurrentClaim:(id:string)=>admissions.hasCurrentClaim(id),readOnlyTask:()=>false,
  contextForLaunch:(id:string,e:any)=>runtime.contextForLaunch(id,e),conflictsWithIdentity:(id:string,identity:string)=>admissions.conflictsWithIdentity(id,identity),beforeNativeIssue:(id:string,turnId:string,runId:string,choice:any)=>admissions.beforeNativeIssue(id,turnId,runId,choice)};
 tasks.attachManagedWork(boundary);co.attachManagedWork(boundary);
 const close=async()=>{await hostRuntime.close();await co.close();await runs.closeAll();await new Promise(r=>setTimeout(r,20));};
 try{
  const live=await runs.open({taskId:f.actor.taskId,driverId:'codex-app-server',profileId:'profile',executable,cwd:f.dir,env:{},stateRoot:join(f.root,'controlled-native-state'),compatibility:{},tier:'ask',model:'sample',managedContext:runtime.contextForLaunch(f.actor.taskId,executable)});
  const leadTurn=store.acceptTurn({taskId:f.actor.taskId,clientInputId:'DEV13-lead-current',text:'Authorized local fixture coordination only',sourceKind:'system'}).turn;
  expect(admissions.tryClaim(f.actor.taskId,leadTurn.turn_id).granted).toBe(true);
  expect(await runs.dispatch(live.runId,leadTurn.turn_id,{clientInputId:leadTurn.client_input_id,text:'Authorized local fixture coordination only',model:'sample',effort:'high',tier:'ask'},async()=>admissions.beforeNativeIssue(f.actor.taskId,leadTurn.turn_id,live.runId,{model:'sample',effort:'high',tier:'ask'}))).toBeTruthy();
  const lead={taskId:f.actor.taskId,runId:live.runId,turnId:leadTurn.turn_id},sig=new AbortController().signal;
  const call=(source:BotPlanActor,name:string,args:Record<string,unknown>={})=>host.call({run:{taskId:source.taskId,runId:source.runId},signal:sig} as never,name,args,sig);
  const readAll=async(source=lead)=>{
   const ctx=await call(source,'wy_work_context') as any;const data:Record<string,string>={};
   for(const v of ctx.inputs){let offset=0;const chunks:Buffer[]=[];for(;;){const p=await call(source,'wy_work_input',{ref:v.ref,offset}) as any;chunks.push(Buffer.from(p.base64,'base64'));if(p.nextOffset===null)break;offset=p.nextOffset;}data[v.ref]=Buffer.concat(chunks).toString();}
   return {ctx,data};
  };
  const effect=async(source:BotPlanActor,name:string,args:Record<string,unknown>={})=>{await readAll(source);return call(source,name,args);};
  const dispatch=async(attemptId:string)=>effect(lead,'wy_work_dispatch',{attemptId});
  const prep=async(nodeKey='one',instruction?:string)=>effect(lead,'wy_work_prepare_attempt',f.input(nodeKey,instruction)) as Promise<ReturnType<BotAttemptService['reserve']>>;
  const status=(attemptId:string)=>attempts.row(attemptId);
  const waitStatus=async(id:string,state:string)=>until(()=>{hostRuntime.reconcile(f.work.id);return attempts.row(id).state===state;},7000);
  const waitChild=async(id:string)=>{await until(()=>{const row=status(id);const r=row.agent_task_id?runs.runForTask(row.agent_task_id):undefined;return !!r?.turnId&&store.turn(r.turnId)?.status==='started';},7000);const row=status(id),r=runs.runForTask(row.agent_task_id!)!;const ch={taskId:r.taskId,runId:r.runId,turnId:r.turnId!};return {row,source:ch,instance:instances.find(v=>v.cwd===store.task(ch.taskId)?.cwd&&v.turns.some(t=>t.clientInputId===store.turn(ch.turnId)?.client_input_id))!};};
  return {...f,store,actors:actorStore,runs,tasks,co,admissions,life,budget,privateWorkspaces,attempts,artifacts,repo,raw,evidence,quality,results,resultAuthority,terminalConsumer,runtime,hostRuntime,host,lead,sig,call,readAll,effect,dispatch,prep,status,waitStatus,waitChild,close,sourceRoot,sha,until,instances,
   counters:()=>({childOpenRequests:opens,turnStarts:starts,childTurns:instances.filter(v=>v.cwd!==f.dir).flatMap(v=>v.turns).length}),setPermission:(b:boolean)=>{permissions=b;},setDrain:(b:boolean)=>{drain=b;},setAdmissionDrain:(b:boolean)=>{admissionDrain=b;}};
 }catch(e){await close();throw e;}
}
it.each(['TIMEOUT','EXITED'] as const)('DEV13 independent A036 actual M14 controlled pre-issue %s: exact terminal budget/drain notification then only one actual original child reattempt',async(code)=>{
 const f=await finalActualRuntime({childOpenErrors:[code,code==='TIMEOUT'?'EXITED':'TIMEOUT']});
 try{
  const first=await f.prep(),dispatch=await f.dispatch(first.id) as {childTaskId:string;delegationId:string};
  await f.waitStatus(first.id,'failed');
  await f.until(()=>{f.hostRuntime.reconcile(f.work.id);return !!f.attempts.safeTransientRetryInput(first.id);},7000);
  const row=f.status(first.id),old=f.store.inputForTurn(row.agent_turn_id!)!,original=originalM14TurnTerminal(f.store,dispatch.childTaskId,old.turn_id)!;
  expect(old).toMatchObject({status:'failed',error_code:code,run_id:null,native_turn_id:null,started_at:null});expect(f.counters()).toMatchObject({childOpenRequests:1,childTurns:0});
  const originalAdmission=f.admissions.listForWork(f.work.id).find(a=>a.input.attemptId===first.id)!,op=f.budget.summary(f.work.id).operations.find(o=>o.id===originalAdmission.budgetOperationId)!;
  expect(originalAdmission).toMatchObject({state:'released',drain:{originalReceiptId:original.receiptId}});expect(op).toMatchObject({state:'cancelled',issuedAt:null,usage:{outcome:'not-issued',originalReceiptId:original.receiptId,originalDigest:original.digest}});
  expect(f.life.neverIssuedTerminal(row,JSON.parse(row.terminal_json!))).toBe(true);expect(f.life.authorizeSafeTransientRetry(row,'transient-retry')).toBe(true);
  const raw=f.db.prepare("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type IN ('turn.dispatching','turn.started')").pluck().get(old.task_id);expect(raw).toBe(0);
  expect(f.db.prepare("SELECT count(*) FROM agent_delegation_attempts WHERE delegation_id=? AND notified_at IS NOT NULL").pluck().get(dispatch.delegationId)).toBe(1);
  const safe=f.attempts.safeTransientRetryInput(first.id)!,current=await f.readAll(),doc=JSON.parse(current.data['current-runtime-state']);
  expect(doc.attempts.find((x:any)=>x.id===first.id)?.safeTransientRetry).toEqual(safe);
  expect(()=>f.attempts.reserveReattempt(f.lead,{...f.input('one'),instruction:'different original intent'},first.id,'transient-retry')).toThrow('相同输入');
  const second=await f.effect(f.lead,'wy_work_prepare_reattempt',safe) as ReturnType<BotAttemptService['reserve']>;
  expect(second).toMatchObject({ordinal:2,previousAttemptId:first.id,reason:'transient-retry',inputDigest:first.inputDigest});
  const d2=await f.dispatch(second.id) as {childTaskId:string;delegationId:string;attemptId:string};expect(d2.childTaskId).toBe(dispatch.childTaskId);expect(d2.delegationId).toBe(dispatch.delegationId);expect(d2.attemptId).not.toBe(row.agent_attempt_id);
  await f.waitStatus(second.id,'failed');
  await f.until(()=>!!f.db.prepare('SELECT notified_at FROM agent_delegation_attempts WHERE attempt_id=? AND notified_at IS NOT NULL').get(d2.attemptId),5000);
  f.hostRuntime.reconcile(f.work.id);const next=f.status(second.id),secondTurn=f.store.inputForTurn(next.agent_turn_id!)!;
  expect(secondTurn.status).toBe('failed');expect(secondTurn.run_id).toBeNull();expect(secondTurn.turn_id).not.toBe(old.turn_id);
  expect(f.attempts.safeTransientRetryInput(second.id)).toBeNull();expect(()=>f.attempts.reserveReattempt(f.lead,f.input('one'),second.id,'transient-retry')).toThrow('最多自动重试一次');
  expect(f.counters()).toMatchObject({childOpenRequests:2,childTurns:0});expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(1);
  expect(f.db.prepare('SELECT count(*) FROM agent_delegation_attempts WHERE delegation_id=?').pluck().get(dispatch.delegationId)).toBe(2);expect(f.db.prepare('SELECT count(*) FROM bot_review_receipts').pluck().get()).toBe(0);
  const data=f.budget.summary(f.work.id).operations.filter(x=>x.input.taskId===dispatch.childTaskId);expect(data).toHaveLength(2);expect(data.every(x=>x.state==='cancelled'&&x.issuedAt===null&&x.usage?.outcome==='not-issued')).toBe(true);
  console.info('DEV13-final-preissue-data',JSON.stringify({code,one:row,two:next,sameChild:d2.childTaskId,oldTurn:old,newTurn:secondTurn,originalReceipt:original,admission:originalAdmission,childBudgets:data,counters:f.counters(),actualM14Scheduler:true,actualAutonomousModel:false,actualACL:false}));
 }finally{await f.close();}
},25000);
it.each(['REJECTED','BUDGET','UNKNOWN'] as const)('DEV13 independent A036/A106 actual %s original boundary cannot become another managed submission or safe transient retry',async(code)=>{
 const f=await finalActualRuntime({childOpenErrors:code==='REJECTED'?['REJECTED']:[]});
 try{
  if(code==='BUDGET')f.budget.savePolicy({...f.originScope,expectedRevisionId:null,policy:{maxManagedTurns:1,estimateLimit:null,hardMoneyLimit:null},reason:'Private local managed turn bound'});
  const a=await f.prep(),issued=await f.dispatch(a.id) as {childTaskId:string;delegationId:string};
  if(code==='REJECTED')await f.waitStatus(a.id,'failed');
  if(code==='BUDGET')await f.until(()=>f.admissions.listForWork(f.work.id).some(v=>v.input.attemptId===a.id&&v.state==='queued'&&v.reason.includes('已到限')),7000);
  if(code==='UNKNOWN'){const child=await f.waitChild(a.id);child.instance.finish('unknown');await f.waitStatus(a.id,'unknown');
   await f.until(()=>{f.hostRuntime.reconcile(f.work.id);const row=f.status(a.id);return !f.runs.runForTask(child.source.taskId)&&!f.runs.closingForTask(child.source.taskId)&&!f.co.blocked(child.source.taskId)&&!!f.db.prepare('SELECT notified_at FROM agent_delegation_attempts WHERE attempt_id=? AND notified_at IS NOT NULL').get(row.agent_attempt_id);},7000);
   f.hostRuntime.reconcile(f.work.id);}

  const row=f.status(a.id),admission=f.admissions.listForWork(f.work.id).find(x=>x.input.attemptId===a.id)!;
  expect(f.attempts.safeTransientRetryInput(a.id)).toBeNull();expect(()=>f.attempts.reserveReattempt(f.lead,f.input('one'),a.id,'transient-retry')).toThrow('安全终态');
  const before=f.counters();const repeated=await f.dispatch(a.id) as {mayIssueNative:boolean};expect(repeated.mayIssueNative).toBe(false);expect(f.counters()).toEqual(before);
  expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(1);expect(f.db.prepare('SELECT count(*) FROM agent_delegation_attempts').pluck().get()).toBe(1);
  if(code==='REJECTED'){expect(f.store.inputForTurn(row.agent_turn_id!)).toMatchObject({status:'failed',error_code:'REJECTED',run_id:null});expect(before.childTurns).toBe(0);}
  if(code==='BUDGET'){expect(admission.state).toBe('queued');expect(admission.budgetOperationId).toBeNull();expect(before.childOpenRequests).toBe(0);expect(before.childTurns).toBe(0);}
  if(code==='UNKNOWN'){expect(admission.state).toBe('unknown');expect(before.childTurns).toBe(1);}
  console.info('DEV13-final-noretry-data',JSON.stringify({code,row,admission,counters:before,originalTask:issued.childTaskId,exactOriginalKey:a.requestKey,activeOriginalNoNewRequest:true,actualNative:false}));
 }finally{await f.close();}
},25000);

  it('M17-A024 actual M14 managed delegation transaction and Bot original handoff receipt, lost postcommit response',async()=>{
    const f=executionFixture({withReview:false,sharedOutput:true});
    // The prior explicit synthetic preparation row is terminal. Open a new
    // *actual AgentRunService* session using a local scripted adapter; no OS PID
    // or native provider is opened. Child scheduler is intentionally unadmitted.
    f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);
    const {AgentRunService}=await import('../agent/agent-run-service'),{AgentTaskService}=await import('../agent/agent-task-service'),{DelegationService}=await import('../agent/delegation-service'),{GitWorkspaces}=await import('../agent/git-workspaces'),{Emitter}=await import('../agent/driver');
    let adapterCreates=0,starts=0;
    const driver={id:'codex-app-server' as const,command:'fixture-only',create:()=>{
      adapterCreates++;const emitter=new Emitter();return {driverId:'codex-app-server' as const,on:emitter.on.bind(emitter),
        async open(){emitter.emit({type:'process',pid:32123});return {nativeId:'fixture-scripted-current-native',confirmed:true,defaultModel:'sample'};},
        async startTurn(input:{clientInputId:string}){starts++;emitter.emit({type:'turn.started',nativeTurnId:'fixture-scripted-turn-'+starts,clientInputId:input.clientInputId});return {nativeTurnId:'fixture-scripted-turn-'+starts};},
        async respond(){},async interrupt(){},async close(){emitter.emit({type:'exit',code:0,signal:null});}};
    }};
    const runs=new AgentRunService({store:f.store,drivers:new Map([['codex-app-server',driver]]),processes:{read:pid=>({pid,startedAt:'fixture-scripted-birth'}),state:()=> 'running'},host:{instanceId:'formal-fixture-host',pid:process.pid,startedAt:null}});
    const tasks=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('no real native or child authorization in fixture');}});
    const profile=(id:string)=>({profileId:id,driverId:'codex-app-server' as const,name:id,revision:'fixture-profile-revision',available:true,models:['sample']});
    const gitHome=join(f.root,'git-home');mkdirSync(gitHome);const git=new GitWorkspaces({store:f.store,home:gitHome});
    const co=new DelegationService({store:f.store,runs,tasks,git,profile,profiles:()=>[profile('profile')],roots:()=>[f.dir],project:()=>({id:'project',name:'Fixture'}),drained:async()=>true});
    const boundary={isManagedTask:(id:string)=>f.actors.isManagedTask(id),isWorkOwnedTask:(id:string)=>f.actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false};
    tasks.attachManagedWork(boundary);co.attachManagedWork(boundary);
    try{
      const live=await runs.open({taskId:f.actor.taskId,driverId:'codex-app-server',profileId:'profile',executable:{path:'/fixture-no-execution',version:'0.169.0'},cwd:f.dir,env:{},stateRoot:join(f.root,'scripted-state'),compatibility:{},tier:'ask',model:'sample'});
      const turn=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:'formal-lead-current',text:'confirm current handoff',sourceKind:'system'}).turn;
      await runs.dispatch(live.runId,turn.turn_id,{clientInputId:turn.client_input_id,text:'confirm current handoff',model:'sample',tier:'ask'});
      const source={taskId:f.actor.taskId,runId:live.runId,turnId:turn.turn_id},input=f.input('one'),p=f.attempts.reserve(source,input);
      expect(f.attempts.reserve(source,input)).toEqual(p);expect(()=>f.attempts.reserve(source,{...input,instruction:'changed original intent'})).toThrow('异意图');
      f.authority.dispatch=false;expect(()=>f.attempts.beginDispatch(source,p.id)).toThrow('准入');expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(0);
      f.authority.dispatch=true;expect(f.attempts.beginDispatch(source,p.id).mayIssueNative).toBe(true);
      const acceptOriginal=()=>{const original=f.attempts.reconcileDelegation(p.id);expect(original.state).toBe('dispatched');};
      const request={requestKey:p.requestKey,profileId:'profile',profileRevision:'fixture-profile-revision',title:'formal child',instructions:'读取当前宿主交接',model:'sample',access:'write' as const,workspaceMode:'shared' as const};
      let committed:Awaited<ReturnType<typeof co.delegateManaged>>|undefined;
      await expect((async()=>{committed=await co.delegateManaged(source.runId,request,{effort:'high',assertAuthorized:()=>{f.attempts.assertNativeIntent(source,p.id);},acceptOriginal});throw Error('postcommit response lost');})()).rejects.toThrow('postcommit response lost');
      expect(committed).toBeTruthy();const original=f.attempts.reconcileDelegation(p.id);
      expect(original.state).toBe('dispatched');expect(original.actual.taskId).toBe(committed?.childTaskId);expect(original.actual.delegationId).toBe(committed?.delegationId);expect(original.actual.attemptId).toBeTruthy();
      expect(f.attempts.reserve(source,input)).toEqual(original);expect(f.attempts.beginDispatch(source,p.id).mayIssueNative).toBe(false);
      expect(f.attempts.reconcileDelegation(p.id)).toEqual(original);expect(()=>f.attempts.reserve(source,{...input,instruction:'different after receipt'})).toThrow('异意图');
      expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(1);expect(f.db.prepare('SELECT count(*) FROM agent_delegation_attempts').pluck().get()).toBe(1);
      expect(f.db.prepare('SELECT parent_task_id FROM agent_tasks WHERE task_id=?').pluck().get(original.actual.taskId)).toBe(source.taskId);
      expect(f.db.prepare('SELECT count(*) FROM bot_handoffs WHERE attempt_id=?').pluck().get(p.id)).toBe(1);
      expect(f.attempts.handoffForUser(f.runId,p.id).content.digest).toBe(p.handoff.content.digest);
      expect(adapterCreates).toBe(1);expect(starts).toBe(1); // only scripted lead, never child native
      console.info('M17-A024-data',JSON.stringify({source,requestKey:p.requestKey,handoff:p.handoff,actual:original.actual,relationRows:1,attemptRows:1,childNativeStarts:0}));
    }finally{await co.close();await runs.closeAll();}
  });

// Exercise the actual plan sealing + actor promotion in the same true SQLite
// admission transaction, with the declared synthetic preflight remainder.
it('M17 A2.0 supplemental M17-A013 actual plan seal, nodes and actor promotion roll back on precommit fault then original only accepts',()=>{
  const f=fixture(),plan=f.submit(f.doc()),d=f.launchInput(plan),prepared=f.replicaLaunch.prepareWork(d);
  expect(plan.state).toBe('validated');expect(prepared.state).toBe('prepared');
  const settle={...f.originScope,clientRequestId:prepared.clientRequestId,prepareId:prepared.prepareId,intentDigest:prepared.intentDigest};
  const originalEventCount=Number(f.db.prepare('SELECT count(*) FROM bot_work_events').pluck().get()),originalTasks=f.count('agent_tasks');
  f.db.exec("CREATE TRIGGER formal_accept_fail BEFORE UPDATE OF state ON bot_launch_preparations WHEN NEW.state='accepted' BEGIN SELECT RAISE(ABORT,'formal controlled commit-boundary rollback'); END");
  expect(()=>f.replicaLaunch.acceptWork(settle)).toThrow('formal controlled commit-boundary rollback');
  expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_plan_nodes')).toBe(0);expect(f.db.prepare('SELECT count(*) FROM bot_team_execution_snapshots').pluck().get()).toBe(0);
  expect(f.db.prepare('SELECT count(*) FROM bot_work_events').pluck().get()).toBe(originalEventCount);
  expect(f.plans.getCurrentPlan(f.scope)).toMatchObject({candidate:{id:plan.id,state:'validated'},sealed:null});expect(f.actors.hostBindingForTask(f.actor.taskId)?.binding.phase).toBe('preparation');
  expect(f.works.getWork(f.originScope).state).toBe('confirmed');expect(f.replicaLaunch.getLaunchReceipt({...f.originScope,clientRequestId:prepared.clientRequestId})).toEqual(prepared);
  f.db.exec('DROP TRIGGER formal_accept_fail');
  const accepted=f.replicaLaunch.acceptWork(settle);expect(accepted.state).toBe('accepted');expect(f.replicaLaunch.acceptWork(settle)).toEqual(accepted);
  expect(f.count('bot_work_runs')).toBe(1);expect(f.count('bot_plan_nodes')).toBe(1);expect(f.count('agent_tasks')).toBe(originalTasks);
  expect(f.plans.getCurrentPlan(f.scope).sealed).toMatchObject({id:plan.id,state:'sealed',workRunId:accepted.run?.id});
  expect(f.actors.hostBindingForTask(f.actor.taskId)?.binding.phase).toBe('accepted');expect(f.db.prepare('SELECT count(*) FROM bot_team_execution_snapshots').pluck().get()).toBe(1);
  console.info('M17-A013-plan-data',JSON.stringify({prepare:prepared.prepareId,plan:plan.id,run:accepted.run?.id,receipt:accepted.receipt?.id,childTasksAdded:0,nodes:1}));
});

it('DEV08 host I A020 A023 A025 actual route and current contract read gate, six illegal plan inputs, original scoped M14 acceptance',async()=>{
  const f=executionFixture({withReview:false,makeDocument:x=>x.doc([x.task('one',x.author,{access:{mode:'write',workspace:'shared-directory',policyRef:'local-fixture-only',paths:[{path:'authorized-document.md',operation:'write'}]}})])});
  f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);
  const {AgentRunService}=await import('../agent/agent-run-service'),{AgentTaskService}=await import('../agent/agent-task-service'),{DelegationService}=await import('../agent/delegation-service'),{GitWorkspaces}=await import('../agent/git-workspaces'),{Emitter}=await import('../agent/driver');
  const {BotContextRuntime}=await import('./context-runtime'),{BotHostTools}=await import('./host-tools'),{BotMemoryService}=await import('./memory-service'),{describeManagedTransport}=await import('../agent/managed-context');
  type RunContext=import('../applications/run-registry').RunContext;
  let created=0,starts=0,authorization=true;const version='0.169.0',marker=join(f.root,'inert-scripted-driver');writeFileSync(marker,'fixture only, never executed');
  const driver={id:'codex-app-server' as const,command:'fixture-only',create:()=>{
    created++;const emitter=new Emitter();return {driverId:'codex-app-server' as const,on:emitter.on.bind(emitter),
      async open(opts:import('../agent/driver').DriverOpenOptions){emitter.emit({type:'process',pid:32123});return {nativeId:'synthetic-current-lead',confirmed:true,defaultModel:'sample',...(opts.managedContext?{managedContextTransport:describeManagedTransport(opts.managedContext,'developer-instructions','request-accepted')}: {})};},
      async startTurn(input:{clientInputId:string}){starts++;const nativeTurnId='synthetic-current-turn-'+starts;emitter.emit({type:'turn.started',nativeTurnId,clientInputId:input.clientInputId});return {nativeTurnId};},
      async respond(){},async interrupt(){},async close(){emitter.emit({type:'exit',code:0,signal:null});}};
  }};
  const owner='formal-managed-host-fixture',runs=new AgentRunService({store:f.store,drivers:new Map([['codex-app-server',driver]]),processes:{read:pid=>({pid,startedAt:'synthetic-process-identity'}),state:()=> 'running'},host:{instanceId:owner,pid:process.pid,startedAt:null}});
  const tasks=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('Never issue child/native in fixture');}});
  const profile=(id:string)=>({profileId:id,driverId:'codex-app-server' as const,name:id,revision:'fixture-current-profile-revision',available:true,models:['sample']});
  const gitHome=join(f.root,'git-home');mkdirSync(gitHome);const git=new GitWorkspaces({store:f.store,home:gitHome});
  const co=new DelegationService({store:f.store,runs,tasks,git,profile,profiles:()=>[profile('profile')],roots:()=>[f.dir],project:()=>({id:'project',name:'Fixture'}),drained:async()=>true});
  const boundary={isManagedTask:(id:string)=>f.actors.isManagedTask(id),isWorkOwnedTask:(id:string)=>f.actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false};
  tasks.attachManagedWork(boundary);co.attachManagedWork(boundary);
  const content=new BotContentStore(f.db,join(f.root,'work-content'),()=>timestamp),repo=new BotArtifactRepository(f.db,content,f.plans),attempts=new BotAttemptService(f.works,f.actors,f.plans,content,repo);
  const artifacts=new BotArtifactService(attempts,repo),evidence=new BotEvidenceService(attempts,repo),quality=new BotQualityService(attempts,repo,evidence,f.actors,f.plans);
  const queue=new DirectoryQueue(f.store),budget=new BotBudgetService(f.works),resources=new M14BotResourceAuthority(f.store,queue,{
    inspect:(input,observed)=>input.taskId!==f.actor.taskId?{ready:false,reason:'No child native permission in fixture'}:{ready:true,proof:{id:'synthetic-current-lead-policy',digest:botCanonicalDigest(input.taskId),kind:'private-documents',allowedIdentity:directoryIdentity(observed.cwd,[observed.cwd]).identity,immutableInputs:true}},
    drain:(_input,_proof,_run,id)=>({originalReceiptId:id,originalDigest:botCanonicalDigest(id),actualQueueReleased:true,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true}),
  });
  const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,attempts,quality,budget,owner,resources,()=>timestamp);
  const capability:import('../agent/managed-context').ManagedContextCapability={proofId:'local-synthetic-structural-proof',proofDigest:botCanonicalDigest('synthetic qualification only'),driverId:'codex-app-server',executableDigest:botCanonicalDigest('inert scripted fixture'),version,configurationDigest:botCanonicalDigest('fixed test configuration'),channel:'developer-instructions',continuity:'native-persistent',
     staticProof:botCanonicalDigest('synthetic static'),manualCompressionProof:botCanonicalDigest('synthetic manual'),automaticCompressionProof:botCanonicalDigest('synthetic auto'),currentReadProof:botCanonicalDigest('synthetic read'),effectBoundaryProof:botCanonicalDigest('synthetic effect'),frozenRestoreProof:botCanonicalDigest('synthetic restore'),notification:{kind:'none'}};
  const runtime=new BotContextRuntime({store:f.store,runs,actors:f.actors,teams:f.teams,works:f.works,plans:f.plans,attempts,artifacts:repo,admissions},{
    capabilityForLaunch:()=>capability,currentCapability:()=>capability,authorize:()=>authorization,dispatchAllowed:()=>authorization,terminal:()=>false,
  });attempts.attachAuthority(runtime);
  const memory=new BotMemoryService(f.db,join(f.root,'memory')),host=new BotHostTools({actors:f.actors,runs,runtime,plans:f.plans,attempts,artifacts,evidence,quality,delegations:co,memory});
  try{
    const executable={path:marker,version};
    const live=await runs.open({taskId:f.actor.taskId,driverId:'codex-app-server',profileId:'profile',executable,cwd:f.dir,env:{},stateRoot:join(f.root,'scripted-state'),compatibility:{},tier:'ask',model:'sample',managedContext:runtime.contextForLaunch(f.actor.taskId,executable)});
    const turn=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:'formal-lead-live',text:'Current governed work',sourceKind:'system'}).turn;
    expect(admissions.tryClaim(f.actor.taskId,turn.turn_id).granted).toBe(true);
    await runs.dispatch(live.runId,turn.turn_id,{clientInputId:turn.client_input_id,text:'Current governed work',model:'sample',effort:'high',tier:'ask'},async()=>admissions.beforeNativeIssue(f.actor.taskId,turn.turn_id,live.runId,{model:'sample',effort:'high',tier:'ask'}));
    const source={taskId:f.actor.taskId,runId:live.runId,turnId:turn.turn_id},signal=new AbortController().signal;
    const ctx={run:{runId:source.runId,taskId:source.taskId},signal} as RunContext;
    const call=(name:string,args:Record<string,unknown>={})=>host.call(ctx,name,args,signal);
    const readAll=async()=>{
      const d=await call('wy_work_context') as {inputs:{ref:string;digest:string}[]};
      for(const input of d.inputs){let offset=0;while(true){const page=await call('wy_work_input',{ref:input.ref,offset}) as {nextOffset:number|null};if(page.nextOffset===null)break;offset=page.nextOffset;}}
      return d;
    };
    const count=()=>Number(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get());
    expect(host.list(ctx).map(x=>x.name)).toContain('wy_work_prepare_attempt');expect(host.list(ctx).map(x=>x.name)).not.toContain('wy_delegate');
    await expect(call('wy_work_prepare_attempt',f.input('one'))).rejects.toThrow('重新读取');await call('wy_work_context');
    await expect(call('wy_work_prepare_attempt',f.input('one'))).rejects.toThrow('尚未实际读取');expect(count()).toBe(0);
    const original=f.plans.getCurrentPlan(f.scope).sealed!,base={baseRevisionId:original.id,revisionReason:'same sealed original contrast'};
    const one=f.task('one',f.author,{access:{mode:'write',workspace:'shared-directory',policyRef:'local-fixture-only',paths:[{path:'authorized-document.md',operation:'write'}]}});
    const cases:[unknown,string][]=[
      [f.doc([{...one,dependsOn:[{itemId:'one'}]}],base),'self-dependency'],
      [f.doc([{...one,dependsOn:[{itemId:'two'}]},f.task('two',f.tester,{dependsOn:[{itemId:'one'}]})],base),'dependency-cycle'],
      [f.doc([{...one,dependsOn:[{itemId:'missing'}]}],base),'missing-dependency'],
      [f.doc([one],{...base,delivery:[{node:{itemId:'missing'},outputKey:'out'}]}),'delivery-output'],
      [f.doc([one,f.task('unrelated-orphan',f.tester)],base),'unreachable-delivery'],
      [f.doc([one],{...base,delivery:[]}),'schema-invalid'],
      [f.doc([{...one,acceptanceCriteriaIds:[],validation:[{key:'check',criterionIds:[],expected:'no criteria'}]}],base),'criterion-uncovered'],
      [f.doc([{...one,validation:[]}],base),'schema-invalid'],
      [f.doc([{...one,ownerInstanceId:f.other.members[0].id}],base),'member-unavailable'],
      [f.doc([{...one,roleKey:'reviewer'}],base),'role-unavailable'],
      [f.doc([{...one,modelAssertedScore:100} as unknown as TaskInput],base),'schema-invalid'],
    ];
    const rejections=[];
    for(const [document,expected] of cases){
      await readAll();const receipt=await call('wy_work_submit_plan',{workId:f.work.id,clientRequestId:randomUUID(),document}) as ReturnType<BotPlanService['submitPlan']>;
      expect(receipt.state).toBe('rejected');expect(receipt.diagnostics.map(d=>d.code)).toContain(expected);expect(f.plans.getPlan({...f.scope,revisionId:receipt.id}).original).toEqual(document);expect(f.plans.getCurrentPlan(f.scope).sealed).toEqual(original);
      rejections.push({id:receipt.id,expected,codes:receipt.diagnostics.map(d=>d.code)});
    }
    await readAll();await expect(call('wy_work_prepare_attempt',{...f.input('one'),node:{itemId:'missing'}})).rejects.toThrow('不属于当前正式 Work 计划');expect(count()).toBe(0);expect(attempts.listInternal(f.runId)).toHaveLength(0);
    await readAll();const newValid=await call('wy_work_submit_plan',{workId:f.work.id,clientRequestId:randomUUID(),document:f.doc([one],base)}) as ReturnType<BotPlanService['submitPlan']>;
    expect(newValid.state).toBe('validated');expect(f.plans.applyRevision(source,{id:newValid.id,digest:newValid.digest}).state).toBe('sealed');
    await readAll();await expect(call('wy_work_prepare_attempt',{...f.input('one'),profileId:'not-specified-by-model'})).rejects.toThrow();expect(attempts.listInternal(f.runId)).toHaveLength(0);
    authorization=false;await expect(call('wy_work_context')).rejects.toThrow();authorization=true;
    await readAll();const p=await call('wy_work_prepare_attempt',f.input('one')) as ReturnType<BotAttemptService['reserve']>;
    expect(p.memberId).toBe(f.author.id);expect(p.source.taskId).toBe(source.taskId);expect(p.contractDigest).toBe(f.input('one').contractDigest);
    expect(count()).toBe(0);await readAll();
    const accepted=await call('wy_work_dispatch',{attemptId:p.id}) as {childTaskId:string;delegationId:string};
    const reconciled=attempts.reconcileDelegation(p.id);expect(reconciled.state).toBe('dispatched');expect(reconciled.actual.taskId).toBe(accepted.childTaskId);
    const target=JSON.parse(String(f.db.prepare('SELECT target_json FROM agent_delegations WHERE delegation_id=?').pluck().get(accepted.delegationId)));
    expect(target).toMatchObject({profile:{profileId:'profile',revision:'fixture-current-profile-revision'},model:'sample',effort:'high',actualAccess:'write',strategy:'serial'});
    expect(f.actors.hostBindingForTask(accepted.childTaskId)?.binding).toMatchObject({work_id:f.work.id,instance_id:f.author.id,instance_revision_id:p.memberRevisionId});
    expect(f.store.task(accepted.childTaskId)?.parent_task_id).toBe(source.taskId);
    const originalReceipt=await call('wy_work_dispatch_receipt',{attemptId:p.id});expect(originalReceipt).toEqual(reconciled);
    // A different work identity or an ordinary task cannot reuse this
    // regulated host call; this is normal scope checking, not OS testing.
    const other=f.live(f.tester);const foreignCtx={...ctx,run:{runId:source.runId,taskId:other.taskId}} as RunContext;
    await expect(host.call(foreignCtx,'wy_work_dispatch',{attemptId:p.id},signal)).rejects.toThrow();
    await readAll();const repeat=await call('wy_work_dispatch',{attemptId:p.id}) as {mayIssueNative:boolean};expect(repeat.mayIssueNative).toBe(false);
    expect(count()).toBe(1);expect(f.db.prepare('SELECT count(*) FROM agent_delegation_attempts').pluck().get()).toBe(1);expect(created).toBe(1);expect(starts).toBe(1);
    const receipts=f.db.prepare("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt'").pluck().get(source.taskId);expect(Number(receipts)).toBeGreaterThan(10);
    console.info('DEV08-host-A020-023-025-data',JSON.stringify({source,originalPlan:original.id,currentPlan:newValid.id,rejections,child:accepted.childTaskId,actual:reconciled.actual,requestKey:reconciled.requestKey,hostHandoff:reconciled.handoff.content,target,relationRows:1,scriptedLeadStarts:1,childNativeStarts:0,managedReadReceiptCount:receipts,syntheticQualification:true}));
  }finally{await co.close();await runs.closeAll();}
},20000);


// B080 timeline view uses actual projected original M14 facts, never
// inventing completeness from a short preview.
it.each(['native-receipt-incomplete','output-truncated','stream-partial','stream-truncated','unconfirmed'] as const)('DEV13 independent B080 timeline %s is explicitly truncated and search cannot certify complete original',kind=>{
 const f=executionFixture({withReview:false}),a=f.reserve('one'),ch=f.childFor(a.id,f.author),projector=new TimelineProjector('codex-app-server',Date.now,true,true);
 let item:any;
 if(kind==='native-receipt-incomplete'){
  [item]=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:'raw-no-output',payload:{id:'raw-no-output',type:'commandExecution',command:'ordinary test',cwd:f.dir,status:'completed',exitCode:0}});
 }else if(kind==='output-truncated'){
  [item]=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:'raw-partial-output',payload:{id:'raw-partial-output',type:'commandExecution',command:'ordinary test',cwd:f.dir,status:'completed',exitCode:0,aggregatedOutput:'short retained prefix',outputTruncated:true}});
 }else if(kind==='stream-partial'||kind==='stream-truncated'){
  projector.project({type:'turn.started',nativeTurnId:'local-projector-original'});
  projector.project({type:'message.delta',nativeItemId:'ordinary-assistant-draft',nativeTurnId:'local-projector-original',text:kind==='stream-partial'?'short actual partial text':'x'.repeat(8*1024*1024+50)});
  const settled=projector.project({type:'turn.completed',nativeTurnId:'local-projector-original',status:'completed'});
  item=settled.find(v=>v.type==='assistant_message');
  expect(item.terminal).toBe('unconfirmed');expect(item.payload.streamPartial).toBe(true);if(kind==='stream-truncated')expect(item.payload.streamTruncated).toBe(true);
  // Use a real retained small preview with exact projector markers even
  // for the >8 MiB stream limit; the original projector demonstrated it.
  if(kind==='stream-truncated')item={...item,payload:{...item.payload,text:'bounded retained stream prefix'}};
 }else{
  [item]=projector.project({type:'native',name:'item/started',payload:{turnId:'local-projector-original',item:{id:'unfinished-file',type:'fileChange',status:'inProgress',changes:[{path:'ordinary-local-file.md',kind:{type:'update'}}]}}});
  expect(item.type).toBe('file_change');expect(item.terminal).toBeNull();
 }
 const id=f.store.upsertItem({taskId:ch.taskId,runId:ch.runId,turnId:ch.turnId,nativeKey:ch.bindingId+':1:'+item.key,type:item.type,payload:item.payload,terminalState:item.terminal});
 if(kind==='unconfirmed'){f.store.endTurn(ch.turnId,'completed');expect(f.db.prepare('SELECT terminal_state FROM agent_items WHERE item_id=?').pluck().get(id)).toBe('unconfirmed');}
 const timeline=f.attempts.timelineForUser(f.runId,a.id),visible=timeline.items.find(v=>v.itemId===id),search=f.attempts.timelineForUser(f.runId,a.id,Number.MAX_SAFE_INTEGER,'definitely unavailable original suffix');
 console.info('DEV13-final-timeline-incomplete-data',JSON.stringify({kind,itemId:id,payload:item.payload,state:item.terminal,view:visible,search:{searchIncomplete:search.searchIncomplete,items:search.items.length},expectedTruncated:true,expectedSearchIncomplete:true}));
 expect(visible?.truncated,'Known incomplete retained native/stream original must not present as full').toBe(true);
 expect(search.searchIncomplete,'Search across an incomplete original cannot attest the missing suffix does not exist').toBe(true);
});
it('DEV13 independent B080 timeline complete raw native and actual large artifact keep preview truncation distinct from full search and actual loss/restoration',async()=>{
 const f=executionFixture({withReview:false}),a=f.reserve('one'),ch=f.childFor(a.id,f.author),projector=new TimelineProjector('codex-app-server',Date.now,true,true),
  {readFileSync}=await import('node:fs'),store=new AgentStore(f.db,{artifactDir:join(f.root,'timeline-native-bodies')});
 const small=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:'complete-small',payload:{id:'complete-small',type:'commandExecution',command:'ordinary test',cwd:f.dir,status:'completed',exitCode:0,aggregatedOutput:'exact complete small'}})[0];
 const payload='x'.repeat(1_100_000)+'COMPLETE TAIL MARKER',large=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:'complete-large',payload:{id:'complete-large',type:'commandExecution',command:'ordinary local output',cwd:f.dir,status:'completed',exitCode:0,aggregatedOutput:payload}})[0];
 const add=(item:any)=>store.upsertItem({taskId:ch.taskId,runId:ch.runId,turnId:ch.turnId,nativeKey:ch.bindingId+':1:'+item.key,type:item.type,payload:item.payload,terminalState:item.terminal});
 const smallId=add(small),largeId=add(large),content=new BotContentStore(f.db,join(f.root,'work-content')),repo=new BotArtifactRepository(f.db,content,f.plans);
 // Separate reader using the same real original artifact-backed store.
 const attempts=new BotAttemptService(f.works,f.actors,f.plans,content,repo,undefined,Date.now,store);
 const page=attempts.timelineForUser(f.runId,a.id),sv=page.items.find(v=>v.itemId===smallId),lv=page.items.find(v=>v.itemId===largeId);
 expect(sv?.truncated).toBe(false);expect(lv?.truncated).toBe(true);
 const first=attempts.timelineForUser(f.runId,a.id,Number.MAX_SAFE_INTEGER,'complete tail marker');expect(first.items.map(v=>v.itemId)).toEqual([largeId]);expect(first.searchIncomplete).toBe(false);
 const ref=JSON.parse(String(f.db.prepare('SELECT payload_ref FROM agent_items WHERE item_id=?').pluck().get(largeId))),file=join(f.root,'timeline-native-bodies',ref.artifact.file),raw=readFileSync(file);
 writeFileSync(file,Buffer.from(raw.toString().replace('COMPLETE TAIL MARKER','CHANGED TAIL MARKER!')));
 const lost=attempts.timelineForUser(f.runId,a.id,Number.MAX_SAFE_INTEGER,'complete tail marker');expect(lost.searchIncomplete).toBe(true);expect(lost.items).toHaveLength(0);
 writeFileSync(file,raw);expect(attempts.timelineForUser(f.runId,a.id,Number.MAX_SAFE_INTEGER,'complete tail marker')).toEqual(first);
 console.info('DEV13-final-timeline-complete-data',JSON.stringify({smallId,largeId,fullBytes:raw.length,prior:ref.artifact.sha256,smallPreviewTruncated:sv?.truncated,largePreviewTruncated:lv?.truncated,trueFullSearch:first.searchIncomplete,loss:lost.searchIncomplete,restored:true}));
});

it('DEV13 independent A042 A106 B080 actual harmless Node exit3/zero-without-checks and original native receipt >16k/1.1MB, exact scope and gate separation',async()=>{
 const {spawnSync}=await import('node:child_process'),{readFileSync}=await import('node:fs'),{createHash}=await import('node:crypto'),{dirname}=await import('node:path'),sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
 const evidenceRoot=join(dirname(process.env.WILLYOU_TEST_CACHE_DIR!),'actual-originals');mkdirSync(evidenceRoot,{recursive:true});
 const docs=(g:ReturnType<typeof fixture>)=>g.doc([g.task('one'),g.task('after',g.tester,{dependsOn:[{itemId:'one'}],inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}]}),g.task('independent',g.reviewer)],{delivery:[{node:{itemId:'after'},outputKey:'out'},{node:{itemId:'independent'},outputKey:'out'}]});
 const f=executionFixture({withReview:false,makeDocument:docs,retainedOutput:proof=>{try{return !!proof.fullOutput&&sha(readFileSync(proof.fullOutput.ref))===proof.fullOutput.digest;}catch{return false;}}});
 const a=f.reserve('one'),ch=f.childFor(a.id,f.author),art=f.publish(a.id,ch),store=new AgentStore(f.db,{artifactDir:join(f.root,'actual-native-body')}),
  raw=new M14EvidenceAuthority(store),authority=new BotEvidenceService(f.attempts,f.repo,composeM14Evidence(raw,{resolve:()=>{throw Error('No alternate proof for wrong original reference');}}));
 const local=(name:string,text:string,l:number)=>{
  const path=join(f.root,name+'.txt');writeFileSync(path,text);
  const script="const s=require('node:fs').readFileSync(process.argv[1],'utf8');process.stdout.write('ACTUAL='+s+'\\n'+'x'.repeat(Number(process.argv[2]))+'EXACT-END-'+s);process.exitCode=s==='EXPECTED'?0:3";
  const result=spawnSync('node',['-e',script,path,String(l)],{cwd:f.root,env:{PATH:process.env.PATH??'/usr/bin:/bin',HOME:f.root,TMPDIR:f.root},maxBuffer:3*1024*1024,timeout:5000,encoding:'utf8'});
  expect(result.error).toBeUndefined();expect(result.status).toBe(text==='EXPECTED'?0:3);
  const record={argv:['node','-e',script,path,String(l)],exitCode:result.status,stdout:result.stdout,stderr:result.stderr,signal:result.signal};
  const file=join(f.root,name+'.original.json'),bytes=Buffer.from(JSON.stringify(record));writeFileSync(file,bytes);writeFileSync(join(evidenceRoot,name+'.original.json'),bytes);
  return {record,file,digest:sha(bytes)};
 };
 const red=local('actual-negative-large','WRONG',1100000),positive=local('actual-positive-medium','EXPECTED',17000);
 const projector=new TimelineProjector('codex-app-server',Date.now,true,true);
 const native=(child:typeof ch,name:string,exitCode:number,output?:string,extra:Record<string,unknown>={})=>{
  const item=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:name,payload:{id:name,type:'commandExecution',command:'Local actual harmless check '+name,cwd:f.dir,status:'completed',exitCode,...(output===undefined?{}:{aggregatedOutput:output}),...extra}})[0];
  const id=store.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:'+item.key,type:item.type,payload:item.payload,terminalState:item.terminal});
  return {id,ref:'m14-item:'+id};
 };
 const large=native(ch,'original-large-nonzero',red.record.exitCode!,red.record.stdout),medium=native(ch,'original-medium-zero',positive.record.exitCode!,positive.record.stdout),
  absent=native(ch,'original-output-absent',0),truncated=native(ch,'original-receipt-truncated',0,'prefix',{outputTruncated:true});
 const empty=spawnSync('node',['-e','process.exitCode=0'],{cwd:f.root,env:{PATH:process.env.PATH??'/usr/bin:/bin',HOME:f.root,TMPDIR:f.root},encoding:'utf8',timeout:3000});expect(empty.status).toBe(0);expect(empty.stdout).toBe('');
 const noTests=native(ch,'original-empty-zero',0,empty.stdout);
 for(let i=0;i<33;i++)native(ch,'controlled-page-'+i,0,'local controlled receipt '+i);
 const actor=f.actors.resolve(f.source(ch)),p1=authority.originalOperations(actor),p2=authority.originalOperations(actor,p1.before!);
 expect(p1.entries).toHaveLength(30);expect(p2.entries).toHaveLength(8);expect(p2.before).toBeNull();expect(new Set([...p1.entries,...p2.entries].map(x=>x.operationRef)).size).toBe(38);
 const first=authority.register(f.source(ch),{attemptId:a.id,operationRef:large.ref}),second=authority.register(f.source(ch),{attemptId:a.id,operationRef:medium.ref}),
  no=authority.register(f.source(ch),{attemptId:a.id,operationRef:absent.ref}),short=authority.register(f.source(ch),{attemptId:a.id,operationRef:truncated.ref}),noCheck=authority.register(f.source(ch),{attemptId:a.id,operationRef:noTests.ref});
 expect(first.proof).toMatchObject({fullOutput:{complete:true},observations:[{kind:'other',status:'fail',target:null}]});
 expect(second.proof).toMatchObject({fullOutput:{complete:true},observations:[{kind:'other',status:'pass',target:null}]});
 expect(noCheck.proof.observations[0].kind).toBe('other');expect(no.proof.fullOutput?.complete).toBe(false);expect(short.proof.fullOutput?.complete).toBe(false);
 expect(authority.register(f.source(ch),{attemptId:a.id,operationRef:medium.ref})).toEqual(second);
 const largeBody=store.readItemBody(ch.taskId,large.id,{verifyFresh:true})!.text,mediumBody=store.readItemBody(ch.taskId,medium.id,{verifyFresh:true})!.text;
 expect(JSON.parse(largeBody).output).toBe(red.record.stdout);expect(JSON.parse(mediumBody).output).toBe(positive.record.stdout);
 expect(Buffer.byteLength(largeBody)).toBeGreaterThan(1_100_000);expect(Buffer.byteLength(mediumBody)).toBeGreaterThan(16000);
 expect(first.proof.fullOutput?.digest).toBe(sha(largeBody));expect(second.proof.fullOutput?.digest).toBe(sha(mediumBody));
 writeFileSync(join(evidenceRoot,'large-native-raw.json'),largeBody);writeFileSync(join(evidenceRoot,'medium-native-raw.json'),mediumBody);
 const pointer=JSON.parse(String(f.db.prepare('SELECT payload_ref FROM agent_items WHERE item_id=?').pluck().get(large.id))),file=join(f.root,'actual-native-body',pointer.artifact.file);
 writeFileSync(file,largeBody.replace('EXACT-END-WRONG','BROKEN-END-RAW!'));expect(()=>authority.currentEvidence(f.runId,first.id)).toThrow('原件');writeFileSync(file,largeBody);expect(authority.currentEvidence(f.runId,first.id)).toEqual(first);
 expect(f.quality.nodeGate(f.runId,'one').status).not.toBe('PASS'); // raw zero/no checks is not professional proof
 const semanticRef='separate-actual-local-oracle-'+randomUUID(),proof:BotEvidenceProof={originalOperationId:semanticRef,originalDigest:red.digest,observedAt:timestamp,fullOutput:{ref:red.file,digest:red.digest,complete:true},observations:[
  {kind:'validation',key:'check',status:'fail',target:art.ref,changeFact:null,detail:'actual local check failed exit3'},
  {kind:'input-read',key:'same-operation-input',status:'pass',target:art.ref,changeFact:null,detail:'same actual retained original file check'}]};
 f.proofs.set(semanticRef,proof);const semantic=f.evidence.register(f.source(ch),{attemptId:a.id,operationRef:semanticRef});expect(f.evidence.register(f.source(ch),{attemptId:a.id,operationRef:semanticRef})).toEqual(semantic);
 expect(semantic.proof.observations).toHaveLength(2);expect(f.db.prepare('SELECT count(*) FROM bot_operation_evidence WHERE original_operation_id=?').pluck().get(semanticRef)).toBe(1);
 store.upsertItem({taskId:ch.taskId,runId:ch.runId,turnId:ch.turnId,nativeKey:ch.bindingId+':1:completed-claim',type:'assistant_message',payload:{text:'All complete, everything passed'},terminalState:'completed'});
 expect(f.finish(a.id,ch).status).toBe('FAIL');expect(store.turn(ch.turnId)?.status).toBe('completed');expect(()=>f.reserve('after')).toThrow('前置');
 f.authority.reattempt=false;expect(()=>f.attempts.reserveReattempt({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},f.input('one','Unauthorized alternate text'),a.id,'business-rework')).toThrow('续接');
 const i=f.reserve('independent'),other=f.childFor(i.id,f.reviewer),v=f.publish(i.id,other);
 expect(()=>authority.register(f.source(other),{attemptId:i.id,operationRef:large.ref})).toThrow();
 expect(authority.originalOperations(f.actors.resolve(f.source(other))).entries).toEqual([]);
 const ref2='exact-independent-oracle-'+randomUUID(),proof2:BotEvidenceProof={originalOperationId:ref2,originalDigest:positive.digest,observedAt:timestamp,fullOutput:{ref:positive.file,digest:positive.digest,complete:true},observations:[{kind:'validation',key:'check',status:'pass',target:v.ref,changeFact:null,detail:'actual independent local check exit0'}]};
 f.proofs.set(ref2,proof2);f.evidence.register(f.source(other),{attemptId:i.id,operationRef:ref2});expect(f.finish(i.id,other).status).toBe('PASS');expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
 console.info('DEV13-final-raw-evidence-data',JSON.stringify({negative:{exit:red.record.exitCode,rawFileDigest:red.digest,native:large,bodySha:sha(largeBody),bytes:Buffer.byteLength(largeBody)},positive:{exit:positive.record.exitCode,rawFileDigest:positive.digest,native:medium,bodySha:sha(mediumBody),bytes:Buffer.byteLength(mediumBody)},rawReceipts:[first,second,no,short,noCheck],pageCounts:[p1.entries.length,p2.entries.length],semantic:semantic.id,oneActualLogicalReceiptTwoObservations:true,completedTransport:'completed',failingGate:'FAIL',dependencyBlocked:true,independentActualGate:'PASS',controlledSemanticValidation:true,realLocalCommands:true,actualNative:false}));
},25000);

it('DEV13 independent A105 B080 actual M14 result recipient manifest/full byte pagination is not consumption, exact terminal host accounting, original loss/restoration and unconfirmed stream',async()=>{
 const f=await finalActualRuntime({makeDocument:g=>g.doc([g.task('one'),g.task('independent',g.reviewer)],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'independent'},outputKey:'out'}]})}),
  {readFileSync}=await import('node:fs'),{dirname}=await import('node:path'),out=join(dirname(process.env.WILLYOU_TEST_CACHE_DIR!),'actual-originals');
 mkdirSync(out,{recursive:true});
 try{
  const a=await f.prep(),first=await f.dispatch(a.id) as {childTaskId:string;delegationId:string},child=await f.waitChild(a.id);
  const independent=await f.prep('independent'),second=await f.dispatch(independent.id) as {childTaskId:string},other=await f.waitChild(independent.id);
  expect(other.source.taskId).not.toBe(child.source.taskId);
  f.setAdmissionDrain(false);const originalText='原始完整返回😀'+'文'.repeat(400000)+'EXACT-ORIGINAL-TAIL';
  child.instance.item('actual-large-result','agentMessage',{id:'actual-large-result',type:'agentMessage',text:originalText,phase:'final_answer'});
  const item=f.db.prepare("SELECT item_id,payload_ref FROM agent_items WHERE task_id=? AND turn_id=? AND type='assistant_message'").get(child.source.taskId,child.source.turnId) as {item_id:string;payload_ref:string};
  expect(item).toBeTruthy();const pointer=JSON.parse(item.payload_ref).artifact,body=f.store.readItemBody(child.source.taskId,item.item_id,{verifyFresh:true})!.text,bytes=Buffer.from(body);
  expect(pointer).toBeTruthy();expect(bytes.length).toBeGreaterThan(1_100_000);expect(JSON.parse(body).text).toBe(originalText);
  writeFileSync(join(out,'actual-assistant-original.json'),bytes);
  child.instance.finish('completed');
  await f.until(()=>{f.hostRuntime.reconcile(f.work.id);return f.results.list(f.runId).some(r=>r.attemptId===a.id&&r.state==='received'&&r.proof.fullOutput?.complete);},7000);
  const received=f.results.list(f.runId).find(r=>r.attemptId===a.id)!;expect(received.consumer).toBeNull();
  expect(f.admissions.listForWork(f.work.id).find(v=>v.input.attemptId===a.id)?.state).not.toBe('released');expect(f.status(a.id).settled_at).toBeNull();
  const listed=await f.call(f.lead,'wy_work_result_list') as any;expect(listed.results.map((r:any)=>r.id)).toContain(received.id);
  expect((await f.call(other.source,'wy_work_result_list') as any).results).toEqual([]);
  await expect(f.call(other.source,'wy_work_result_manifest',{resultId:received.id})).rejects.toThrow('实际派发来源');
  const manifest=await f.call(f.lead,'wy_work_result_manifest',{resultId:received.id}) as any;expect(manifest.parts.map((v:any)=>v.kind)).toEqual(['receipt','assistant-item']);
  const base=manifest.parts.find((v:any)=>v.kind==='assistant-item');
  expect(base.bytes).toBe(bytes.length);expect(base.digest).toBe(f.sha(bytes));
  const file=join(f.sourceRoot,pointer.file),pages:any[]=[],read:Buffer[]=[];let offset=0;
  while(true){const page=await f.call(f.lead,'wy_work_result_part',{resultId:received.id,ref:base.ref,offset}) as any;expect(page.offset).toBe(offset);expect(page.digest).toBe(base.digest);const chunk=Buffer.from(page.base64,'base64');expect(chunk.length).toBeLessThanOrEqual(32768);read.push(chunk);pages.push({receiptId:page.receiptId,offset:page.offset,next:page.nextOffset,bytes:chunk.length});if(page.nextOffset===null)break;offset=page.nextOffset;}
  expect(Buffer.concat(read)).toEqual(bytes);expect(pages.length).toBeGreaterThan(34);expect(new Set(pages.map(p=>p.receiptId)).size).toBe(pages.length);
  expect(f.results.list(f.runId).find(r=>r.id===received.id)).toMatchObject({state:'received',consumer:null});
  expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='actual-result-part-delivered'").pluck().get()).toBe(pages.length);
  await expect(f.call(f.lead,'wy_work_result_part',{resultId:received.id,ref:'unknown-foreign-local-part',offset:0})).rejects.toThrow('不属于');
  // Alter own retained physical bytes, verify fresh authority marks loss; restore exact original.
  writeFileSync(file,Buffer.from(body.replace('EXACT-ORIGINAL-TAIL','BROKEN-ORIGINAL-END')));
  expect(f.results.list(f.runId).find(r=>r.id===received.id)?.retainedVerified).toBe(false);
  await expect(f.call(f.lead,'wy_work_result_manifest',{resultId:received.id})).rejects.toThrow('当前完整原件');
  f.hostRuntime.reconcile(f.work.id);expect(f.results.list(f.runId).find(r=>r.id===received.id)?.proof.fullOutput?.complete).toBe(false);
  writeFileSync(file,bytes);f.hostRuntime.reconcile(f.work.id);
  expect(f.results.list(f.runId).find(r=>r.id===received.id)).toMatchObject({state:'received',retainedVerified:true,proof:{fullOutput:{complete:true},originalDigest:received.proof.originalDigest}});
  // The original Host runtime may mechanically consume only the exact terminal
  // and release receipt; no consumer assertion came from the scripted model.
  expect(m14TerminalResultConsumer(f.status(a.id),received.proof)).toBeNull();
  f.setAdmissionDrain(true);await f.until(()=>{f.hostRuntime.reconcile(f.work.id);return f.results.list(f.runId).find(r=>r.id===received.id)?.state==='consumed';},7000);
  const consumed=f.results.list(f.runId).find(r=>r.id===received.id)!;expect(consumed.consumer).toMatchObject({kind:'attempt-terminal',verified:true});
  const terminal=f.status(a.id),consumer=m14TerminalResultConsumer(terminal,consumed.proof)!;expect(f.terminalConsumer.verify(terminal,consumed.proof,consumer)).toBe(true);
  expect(f.results.consume(f.runId,consumed.proof.key,consumer)).toEqual(consumed);expect(f.results.observe(a.id,consumed.proof.key)).toEqual(consumed);
  expect(()=>f.results.consume(f.runId,consumed.proof.key,{...consumer,kind:'artifact'})).toThrow('不同消费回执');
  expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='actual-result-consumed'").pluck().get()).toBe(1);
  expect(f.quality.nodeGate(f.runId,'one').status).not.toBe('PASS'); // terminal accounting is not professional evidence
  writeFileSync(file,Buffer.from(body.replace('EXACT-ORIGINAL-TAIL','BROKEN-ORIGINAL-END')));
  expect(f.results.list(f.runId).find(r=>r.id===received.id)).toMatchObject({state:'consumed',retainedVerified:false,consumer:{kind:'attempt-terminal',verified:false}});
  writeFileSync(file,bytes);expect(f.results.list(f.runId).find(r=>r.id===received.id)).toMatchObject({state:'consumed',retainedVerified:true,consumer:{verified:true}});
  const originalEvent=f.db.prepare("SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='bot.admission.released'").get(first.childTaskId);
  expect(originalEvent).toBeTruthy();const rollback=new Error('restore exact local receipt');
  expect(()=>f.db.transaction(()=>{f.db.prepare("DELETE FROM agent_events WHERE task_id=? AND event_type='bot.admission.released'").run(first.childTaskId);expect(f.results.list(f.runId).find(r=>r.id===received.id)).toMatchObject({state:'consumed',retainedVerified:true,consumer:{verified:false}});throw rollback;})()).toThrow(rollback.message);
  // Other original controlled native stream ended without a full final item:
  // actual M14 retains the partial assistant, even though transport says completed.
  other.instance.events.emit({type:'message.delta',nativeItemId:'partial-original',nativeTurnId:other.instance.nativeTurnId,text:'Only the original partial stream prefix'});
  other.instance.finish('completed');
  await f.until(()=>{f.hostRuntime.reconcile(f.work.id);return f.results.list(f.runId).some(r=>r.attemptId===independent.id);},7000);
  const partial=f.results.list(f.runId).find(r=>r.attemptId===independent.id)!;
  expect(partial).toMatchObject({state:'received',consumer:null,proof:{fullOutput:{complete:false}}});
  const rawPartial=f.db.prepare("SELECT item_id,payload_ref,terminal_state FROM agent_items WHERE task_id=? AND turn_id=? AND type='assistant_message'").get(other.source.taskId,other.source.turnId) as any;
  expect(rawPartial.terminal_state).toBe('unconfirmed');expect(JSON.parse(rawPartial.payload_ref).streamPartial).toBe(true);
  await expect(f.call(f.lead,'wy_work_result_manifest',{resultId:partial.id})).rejects.toThrow('当前完整原件');
  expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='actual-result-consumed'").pluck().get()).toBe(1);
  const data={first,second,originalResult:received,consumed,partial,rawPartial,actualLargeBodySha:f.sha(bytes),actualLargeBodyBytes:bytes.length,pages,manifest,originalEvent,actualHostRuntimeReconcile:true,hostAccountingOnly:true,actualNative:false};
  writeFileSync(join(out,'actual-result-records.json'),JSON.stringify(data,null,2));console.info('DEV13-final-result-data',JSON.stringify(data));
 }finally{await f.close();}
},30000);
