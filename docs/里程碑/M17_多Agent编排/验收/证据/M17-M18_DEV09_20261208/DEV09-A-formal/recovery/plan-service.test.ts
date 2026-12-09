import { randomUUID } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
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

function executionFixture({withReview=true,makeDocument}:{withReview?:boolean;makeDocument?:(f:ReturnType<typeof fixture>)=>PlanInput}={}){
  const f=fixture();
  if(withReview)f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,
    config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const author=f.task('one',f.author),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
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
  const authority={dispatch:true,actions:true,drain:true,retained:true,reattempt:true};
  const attempts=new BotAttemptService(f.works,f.actors,f.plans,content,repo,{
    authorizeDispatch:()=>authority.dispatch,authorizeAction:()=>authority.actions,verifyTerminal:(_attempt,turn)=>authority.drain&&['completed','failed','canceled','interrupted'].includes(turn.status),
    authorizeReattempt:()=>authority.reattempt,verifyReattemptReceipt:(old,next,actual)=>old.delegation_id===actual.delegationId&&old.agent_task_id===actual.childTaskId&&next.previous_attempt_id===old.id,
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
  return {...f,runId,launchReceipt:run,checked,content,repo,attempts,artifacts,evidence,quality,results,proofs,authority,resultState,binding,target,input,reserve,childFor,source,sections,publish,record,validation,finish,reviewOutcome};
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

function admissionFixture(original?:ReturnType<typeof executionFixture>){
  const f=original??executionFixture({withReview:false});
  // End the explicitly synthetic preparation leader in the existing M14
  // store, so ordinary actual resource conflicts are introduced only by the
  // specific test fixture.
  if(!original){f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);}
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
    const dir=String(f.db.prepare('SELECT path FROM project_dirs WHERE id=? AND project_id=?').pluck().get(w.directoryId,w.projectId));
    const taskId=f.store.createTask({projectId:w.projectId,dirId:w.directoryId,cwd:dir,title:'Real stored pending actor',selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask',model:'sample',effort:'high'}});
    f.actors.register({projectId:w.projectId,teamId:w.teamId,workId:w.id,instanceId:member.id,instanceRevisionId:member.revision.id,taskId,context:{phase:'preparation'}});
    // register() accepts only the work scope, not an origin self-assertion
    const turn=f.store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Original actual pending input',sourceKind:'system'}).turn;
    policies.set(taskId,{kind,ready:true});
    return {taskId,turnId:turn.turn_id,workId:w.id,memberId:member.id,cwd:dir};
  };
  const claim=(p:ReturnType<typeof pending>)=>admissions.tryClaim(p.taskId,p.turnId);
  function issue(p:ReturnType<typeof pending>){
    const hash=botCanonicalDigest(p.taskId),prior=f.store.findBinding(p.taskId,'codex-app-server',hash);const binding=prior?.binding_id??f.store.createBinding({task_id:p.taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:hash,state_root:join(f.root,'state'),cwd_identity:p.cwd});
    f.store.confirmNative(binding,'fixture-actual-binding-'+p.taskId);
    const runId=randomUUID();f.store.insertRun({runId,taskId:p.taskId,projectId:f.store.task(p.taskId)!.project_id,driverId:'codex-app-server',bindingId:binding,generation:f.store.nextGeneration(binding),owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(p.taskId)});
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
  return {...f,queue,owner,policies,manual,flags,budget,resource,admissions,control,makeWork,scope,pending,claim,issue,usage,actualUsage,secondDir};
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

// Formal DEV09 local service-only evidence. Actual SQLite, actual queue and
// physical private paths; native/resource supplier remains explicit fixture.
type AF09=ReturnType<typeof admissionFixture>;
const lead09=(f:AF09):BotPlanActor=>({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId});
function released09(f:AF09,p:ReturnType<AF09['pending']>,grant:ReturnType<AF09['claim']>,runId:string|null,receipt:string){
  if(runId){f.store.endTurn(p.turnId,'completed');f.store.finishRun(runId,p.taskId,'stopped',null);}
  if(grant.admission?.resource?.actualQueueId)f.queue.release(grant.admission.resource.actualQueueId,{nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true});
  f.usage('usage-'+receipt,runId?'issued-terminal':'not-issued',runId?25:0);
  f.budget.settle(String(grant.admission?.budgetOperationId),'usage-'+receipt);
  return f.admissions.release(p.taskId,p.turnId,receipt);
}
it('DEV09 formal A048 stable member across two Work revisions and new session queues once; other same-model member proceeds',()=>{
  const f=admissionFixture(),w1=f.makeWork(),p1=f.pending(w1,f.author,'shared-write'),first=f.claim(p1);
  expect(first.granted).toBe(true);const run1=f.issue(p1);
  const edited=f.teams.updateMember({projectId:'project',teamId:f.team.id,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:{...f.author.revision.config,name:'Changed display only'},review:f.author.revision.review});
  expect(edited.id).toBe(f.author.id);expect(edited.revision.id).not.toBe(f.author.revision.id);
  const w2=f.makeWork('second-dir'),w3=f.makeWork('second-dir'),p2=f.pending(w2,edited),p3=f.pending(w3,edited);
  const second=f.claim(p2),third=f.claim(p3);expect(second.granted).toBe(false);expect(third.granted).toBe(false);
  expect(second.admission?.reason).toContain('stable-member');expect(third.admission?.sequence).toBeGreaterThan(second.admission!.sequence);
  expect(f.claim(p2).admission?.id).toBe(second.admission?.id);expect(f.queue.forTask(p2.taskId)).toBeUndefined();expect(f.budget.summary(w2.id).operations).toEqual([]);
  const other=f.makeWork('second-dir'),p4=f.pending(other,f.tester,'shared-write'),otherGrant=f.claim(p4);expect(otherGrant.granted).toBe(true);const run4=f.issue(p4);
  expect(f.store.run(run1)?.state).toBe('active');expect(f.store.run(run4)?.state).toBe('active');
  expect(f.db.prepare("SELECT count(*) FROM bot_admissions WHERE member_id=? AND state='claimed'").pluck().get(f.author.id)).toBe(1);
  f.flags.drain=false;expect(()=>f.admissions.release(p1.taskId,p1.turnId,'not-safe-yet')).toThrow();expect(f.claim(p2).granted).toBe(false);f.flags.drain=true;
  expect(released09(f,p1,first,run1,'first-exact-drain').state).toBe('released');
  expect(f.claim(p3).admission?.reason).toBe('earlier-ready-member-request');const replay=f.claim(p2);expect(replay.granted).toBe(true);expect(replay.admission?.id).toBe(second.admission?.id);
  expect(f.claim(p3).granted).toBe(false);expect(f.store.run(run4)?.state).toBe('active');
  expect(released09(f,p4,otherGrant,run4,'other-exact-drain').state).toBe('released');expect(released09(f,p2,replay,null,'prepared-not-issued-drain').state).toBe('released');
  const last=f.claim(p3);expect(last.granted).toBe(true);expect(last.admission?.id).toBe(third.admission?.id);released09(f,p3,last,null,'third-not-issued');
  console.info('DEV09-A048-data',JSON.stringify({stableMember:f.author.id,versions:[f.author.revision.id,edited.revision.id],works:[w1.id,w2.id,w3.id],originalQueue:[first.admission?.id,second.admission?.id,third.admission?.id],sequence:[first.admission?.sequence,second.admission?.sequence,third.admission?.sequence],peakSameMember:1,otherClaim:otherGrant.admission?.id,physicalQueue:true,syntheticNative:true}));
});
it('DEV09 formal A050 A052 physical equivalent directory respects ordinary owner and registered manual terminal, independent eligible work continues',async()=>{
  const f=admissionFixture(),{symlinkSync}=await import('node:fs'),alias=join(f.root,'physical-alias');symlinkSync(f.dir,alias,'dir');
  f.db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('alias-dir','project',alias,1,2);
  expect(directoryIdentity(alias,[alias]).identity).toBe(directoryIdentity(f.dir,[f.dir]).identity);
  const w=f.makeWork('alias-dir'),a=f.pending(w,f.author,'shared-write'),ordinary=f.live(f.reviewer),otherWork=f.makeWork('second-dir'),q=f.pending(otherWork,f.tester,'private-documents');
  expect(f.admissions.isManagedTask(ordinary.taskId)).toBe(false);
  const blocked=f.claim(a);expect(blocked.granted).toBe(false);expect(blocked.admission?.reason).toBe('actual-other-native-owner');expect(f.budget.summary(w.id).operations).toEqual([]);
  const other=f.claim(q);expect(other.granted).toBe(true);const qRun=f.issue(q);expect(f.store.run(ordinary.runId)?.state).toBe('active');
  f.store.endTurn(ordinary.turnId,'completed');f.store.finishRun(ordinary.runId,ordinary.taskId,'stopped',null);
  const terminal={taskId:'fixture-registered-terminal',projectId:'project',initialCwd:f.dir,currentCwdVerified:false};f.manual.push(terminal);
  expect(f.claim(a).admission?.reason).toBe('user-terminal-current-directory-unverified');expect(f.store.run(qRun)?.state).toBe('active');expect(f.manual).toEqual([terminal]);
  terminal.currentCwdVerified=true;expect(f.claim(a).admission?.reason).toBe('user-terminal-resource-conflict');
  // Controlled observation of this registered fixture shell leaving the
  // conflicting domain; no terminal process or OS activation involved.
  terminal.initialCwd=f.secondDir;const grant=f.claim(a);expect(grant.granted).toBe(true);expect(grant.admission?.id).toBe(blocked.admission?.id);
  const identity=directoryIdentity(f.dir,[f.dir]).identity;expect(f.admissions.conflictsWithIdentity('ordinary-next',identity)).toBe(true);expect(f.admissions.conflictsWithIdentity('disjoint-ordinary',directoryIdentity(f.secondDir,[f.secondDir]).identity)).toBe(false);
  const run=f.issue(a);expect(f.store.run(qRun)?.state).toBe('active');expect(f.manual).toHaveLength(1);
  released09(f,a,grant,run,'a-physical-safe');released09(f,q,other,qRun,'q-safe');
  expect(f.admissions.conflictsWithIdentity('ordinary-next',identity)).toBe(false);
  console.info('DEV09-A050-A052-data',JSON.stringify({ordinary:ordinary.taskId,bot:a.taskId,independent:q.taskId,rootIdentity:identity,sameAlias:alias,originalQueue:grant.admission?.resource?.actualQueueId,registeredShell:terminal.taskId,actualNativeProcess:false,actualPTY:false}));
});
it('DEV09 formal A055 and A066 missing hard-money/physical qualification leaves no partial owner; explicit turn ceiling and not-issued proof',()=>{
  const f=admissionFixture(),w=f.makeWork(),scope=f.scope(w),hard={maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:{currency:'USD',maxMicros:100}};
  const old=f.budget.savePolicy({...scope,expectedRevisionId:null,policy:hard,reason:'explicit hard amount requiring actual qualification'});
  const a=f.pending(w,f.author,'shared-write'),other=f.makeWork('second-dir'),q=f.pending(other,f.tester,'shared-write');
  const denied=f.claim(a);expect(denied.granted).toBe(false);expect(denied.admission?.reason).toContain('硬金额');expect(f.admissions.activeForMember(f.author.id)).toBeNull();expect(f.budget.summary(w.id).operations).toEqual([]);expect(f.queue.forTask(a.taskId)).toBeUndefined();
  const next=f.claim(q);expect(next.granted).toBe(true);
  const saved=f.budget.savePolicy({...scope,expectedRevisionId:old.policy.id,policy:{maxManagedTurns:1,estimateLimit:null,hardMoneyLimit:null},reason:'explicit enforceable managed-turn ceiling'});
  expect(saved.policy.policy.hardMoneyLimit).toBeNull();f.policies.get(a.taskId)!.ready=false;
  expect(f.claim(a).admission?.reason).toContain('unready');expect(f.budget.summary(w.id).operations).toEqual([]);f.policies.get(a.taskId)!.ready=true;
  const ready=f.claim(a);expect(ready.granted).toBe(true);expect(ready.admission?.id).toBe(denied.admission?.id);expect(f.budget.summary(w.id).reservedManagedTurns).toBe(1);
  const otherMember=f.pending(w,f.reviewer),blocked=f.claim(otherMember);expect(blocked.granted).toBe(false);expect(blocked.admission?.reason).toContain('次数');
  // Actual original pre-run debit remains reserved until trusted not-issued
  // receipt, no driver opened and no native start.
  f.flags.drain=false;expect(()=>f.admissions.release(a.taskId,a.turnId,'unsafe')).toThrow();expect(f.claim(otherMember).granted).toBe(false);f.flags.drain=true;
  const safe=released09(f,a,ready,null,'proven-pre-native-not-issued');expect(safe.state).toBe('released');expect(f.budget.summary(w.id).operations[0].state).toBe('cancelled');expect(f.budget.summary(w.id).usedManagedTurns).toBe(0);
  const receiver=f.claim(otherMember);expect(receiver.granted).toBe(true);expect(receiver.admission?.id).toBe(blocked.admission?.id);const run=f.issue(otherMember);
  released09(f,otherMember,receiver,run,'one-allowed-turn');expect(f.budget.summary(w.id).usedManagedTurns).toBe(1);expect(f.budget.summary(w.id).reservedManagedTurns).toBe(0);
  const last=f.pending(w,f.author);expect(f.claim(last).admission?.reason).toContain('次数');expect(f.budget.summary(w.id).operations).toHaveLength(2);expect(f.store.turn(a.turnId)?.status).toBe('accepted');
  released09(f,q,next,null,'other-work-independent');
  console.info('DEV09-A055-A066-data',JSON.stringify({work:w.id,oldHardPolicy:old.policy.id,actualTurnPolicy:saved.policy.id,preIssueCancelled:ready.admission?.budgetOperationId,used:f.budget.summary(w.id).usedManagedTurns,reserved:f.budget.summary(w.id).reservedManagedTurns,rejectedOriginal:denied.admission?.id,next:receiver.admission?.id,qualifiedNative:false}));
});
it('DEV09 formal A065 known actual receipt replay, estimate and unknown amounts are separate in real persisted budget summary',()=>{
  const f=admissionFixture(),w=f.makeWork(),scope=f.scope(w);f.budget.savePolicy({...scope,expectedRevisionId:null,policy:{maxManagedTurns:null,estimateLimit:{currency:'USD',maxMicros:400},hardMoneyLimit:null},reason:'client estimate only, not charged limit'});
  const a=f.pending(w,f.author),b=f.pending(w,f.tester),first=f.claim(a);expect(first.granted).toBe(true);
  const op=first.admission!.budgetOperationId!,native=f.issue(a),known:BotBudgetUsageProof={originalReceiptId:'fixture-known-usage',originalDigest:botCanonicalDigest('actual recorded fixture payload'),outcome:'issued-terminal',tokens:111,estimateMicros:22,chargedMicros:33,currency:'USD',source:'synthetic original provider receipt'};
  f.actualUsage.set(known.originalReceiptId,known);const settled=f.budget.settle(op,known.originalReceiptId);expect(settled.state).toBe('settled');expect(settled.usage).toEqual(known);expect(f.budget.settle(op,known.originalReceiptId)).toEqual(settled);
  f.store.endTurn(a.turnId,'completed');f.store.finishRun(native,a.taskId,'stopped',null);f.admissions.release(a.taskId,a.turnId,'known-safe-drain');
  expect(f.budget.summary(w.id).estimate).toEqual({knownMicros:22,unknown:false,currency:'USD'});expect(f.budget.summary(w.id).hard).toBeNull();
  const second=f.claim(b);expect(second.granted).toBe(true);expect(f.budget.summary(w.id).estimate?.knownMicros).toBe(62);const run2=f.issue(b);
  f.usage('fixture-unknown-usage','unknown');const unknown=f.budget.settle(second.admission!.budgetOperationId!,'fixture-unknown-usage');expect(unknown.state).toBe('unknown');expect(unknown.usage?.chargedMicros).toBeNull();expect(f.budget.settle(second.admission!.budgetOperationId!,'fixture-unknown-usage')).toEqual(unknown);
  const summary=f.budget.summary(w.id);expect(summary.usedManagedTurns).toBe(2);expect(summary.unknownOperations).toBe(1);expect(summary.estimate).toEqual({knownMicros:22,unknown:true,currency:'USD'});
  expect(summary.operations.map(o=>[o.id,o.state])).toEqual([[op,'settled'],[second.admission!.budgetOperationId,'unknown']]);expect(f.claim(f.pending(w,f.reviewer)).granted).toBe(false);
  f.store.endTurn(b.turnId,'unknown');f.store.finishRun(run2,b.taskId,'stopped',null);f.admissions.markUnknown(b.taskId,b.turnId,'original usage unknown');
  console.info('DEV09-A065-local-data',JSON.stringify({work:w.id,known:summary.operations[0].usage,unknown:summary.operations[1].usage,estimate:summary.estimate,used:summary.usedManagedTurns,unknownCount:summary.unknownOperations,defaultHardSetting:summary.hard}));
});
it('DEV09 formal RED A065 conflicting value on the SAME original usage receipt must not silently look like valid replay',()=>{
  const f=admissionFixture(),w=f.makeWork(),p=f.pending(w,f.author),g=f.claim(p);expect(g.granted).toBe(true);const run=f.issue(p),op=g.admission!.budgetOperationId!;
  const receipt='same-original-usage',first:BotBudgetUsageProof={originalReceiptId:receipt,originalDigest:botCanonicalDigest('fixture value one'),outcome:'issued-terminal',tokens:111,estimateMicros:10,chargedMicros:11,currency:'USD',source:'synthetic original provider receipt'};
  f.actualUsage.set(receipt,first);const accepted=f.budget.settle(op,receipt);expect(accepted.state).toBe('settled');expect(f.budget.settle(op,receipt)).toEqual(accepted);
  const conflicting={...first,originalDigest:botCanonicalDigest('different observed original value'),tokens:222,chargedMicros:44};f.actualUsage.set(receipt,conflicting);
  const oldEventCount=Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind LIKE 'budget%'").pluck().get(w.id));
  let explicitConflict=false,result:unknown=null,error:string|null=null;
  try{result=f.budget.settle(op,receipt);explicitConflict=(result as {state?:string})?.state==='unknown';}catch(e){explicitConflict=true;error=String(e);}
  const count=Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind LIKE 'budget%'").pluck().get(w.id));
  console.info('DEV09-A065-conflict-observed',JSON.stringify({original:accepted.usage,conflictingFixture:conflicting,returned:result,error,eventsBefore:oldEventCount,eventsAfter:count,explicitConflict,formalExpected:'same receipt with different observed value must be flagged for reconciliation, not silently treated as an ordinary valid duplicate'}));
  expect(f.budget.summary(w.id).operations).toHaveLength(1);f.store.endTurn(p.turnId,'completed');f.store.finishRun(run,p.taskId,'stopped',null);
  expect(explicitConflict||count>oldEventCount).toBe(true);
});

async function localGit09(f:AF09){
  const {GitWorkspaces,runWorkspaceCommand}=await import('../agent/git-workspaces'),{readFileSync}=await import('node:fs');
  const call=async(cwd:string,args:string[])=>{const v=await runWorkspaceCommand(cwd,'git',args,10000);if(v.code!==0)throw Error('private fixture git '+args.join(' ')+': '+v.stderr);return v.stdout.trim();};
  await call(f.dir,['init','-b','fixture-main']);await call(f.dir,['config','user.name','Private Test']);await call(f.dir,['config','user.email','fixture@example.invalid']);
  writeFileSync(join(f.dir,'baseline.txt'),'exact baseline bytes');await call(f.dir,['add','baseline.txt']);await call(f.dir,['commit','-m','fixture baseline']);
  const head=await call(f.dir,['rev-parse','HEAD']);writeFileSync(join(f.dir,'user-dirty.txt'),'private fixture user bytes must survive');
  const parent=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,title:'Local Git fixture parent',selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}});
  const home=join(f.root,'private-git-home');mkdirSync(home);
  const child=()=>f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,title:'Local Git fixture child',parentTaskId:parent,selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}});
  const create=(git:InstanceType<typeof GitWorkspaces>,taskId:string)=>git.create({parentTaskId:parent,childTaskId:taskId,projectId:'project',projectName:'Fixture',title:'same-name-task',cwd:f.dir,expectedRoot:f.dir,expectedBranch:'fixture-main',baseCommit:head});
  return {GitWorkspaces,runWorkspaceCommand,call,readFileSync,parent,home,head,child,create};
}
it('DEV09 git A049 A053 actual two independent M14 worktrees, metadata add serialized; stable same-model members hold separate slots',async()=>{
  const f=admissionFixture(),g=await localGit09(f),w1=f.makeWork(),w2=f.makeWork(),a=f.pending(w1,f.author,'isolated-worktree'),b=f.pending(w2,f.tester,'isolated-worktree');
  let entering=0,peak=0,detects=0,release!:()=>void,entered!:()=>void,secondDetected!:()=>void;
  const waitFirst=new Promise<void>(r=>{entered=r;}),firstGate=new Promise<void>(r=>{release=r;}),waitSecond=new Promise<void>(r=>{secondDetected=r;});
  const observed:{task?:string;phase:string;at:number}[]=[];
  const git=new g.GitWorkspaces({store:f.store,home:g.home,command:async(cwd,command,args,timeout,options)=>{
    if(command!=='git')throw Error('no dependency install or other command in local Git fixture');
    if(args[0]==='rev-parse'&&args[1]==='--show-toplevel'){detects++;if(detects===2)secondDetected();}
    if(args[0]==='worktree'&&args[1]==='add'){entering++;peak=Math.max(peak,entering);observed.push({task:options?.taskId,phase:'metadata add entered',at:Date.now()});if(observed.filter(x=>x.phase==='metadata add entered').length===1){entered();await firstGate;}
      try{return await g.runWorkspaceCommand(cwd,command,args,timeout,options);}finally{entering--;observed.push({task:options?.taskId,phase:'metadata add settled',at:Date.now()});}}
    return g.runWorkspaceCommand(cwd,command,args,timeout,options);
  }});
  const tasks=[a,b];let pa:ReturnType<typeof g.create>|undefined,pb:ReturnType<typeof g.create>|undefined;
  try{
    pa=g.create(git,a.taskId);await waitFirst;pb=g.create(git,b.taskId);await waitSecond;
    expect(entering).toBe(1);expect(observed.filter(x=>x.phase==='metadata add entered')).toHaveLength(1);release();
    const results=await Promise.all([pa,pb]);expect(peak).toBe(1);expect(results.every(x=>x?.workspace.state==='ready')).toBe(true);
    const roots=results.map(x=>x!.workspace.path);expect(new Set(roots).size).toBe(2);expect(results.map(x=>x!.workspace.base_commit)).toEqual([g.head,g.head]);
    for(let i=0;i<2;i++){tasks[i].cwd=results[i]!.cwd;f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tasks[i].cwd,tasks[i].taskId);}
    const ca=f.claim(a),cb=f.claim(b);expect(ca.granted).toBe(true);expect(cb.granted).toBe(true);expect(ca.admission?.resource?.resourceIdentity).not.toBe(cb.admission?.resource?.resourceIdentity);
    const ra=f.issue(a),rb=f.issue(b);expect(f.store.run(ra)?.state).toBe('active');expect(f.store.run(rb)?.state).toBe('active');
    writeFileSync(join(a.cwd,'a.txt'),'private A only');writeFileSync(join(b.cwd,'b.txt'),'private B only');
    expect(g.readFileSync(join(f.dir,'user-dirty.txt'),'utf8')).toBe('private fixture user bytes must survive');
    expect(await g.call(f.dir,['rev-parse','HEAD'])).toBe(g.head);
    await g.call(a.cwd,['add','a.txt']);await g.call(a.cwd,['-c','user.name=Private Test','-c','user.email=fixture@example.invalid','commit','-m','A fixture only']);
    await g.call(b.cwd,['add','b.txt']);await g.call(b.cwd,['-c','user.name=Private Test','-c','user.email=fixture@example.invalid','commit','-m','B fixture only']);
    expect(await g.call(a.cwd,['rev-parse','HEAD'])).not.toBe(await g.call(b.cwd,['rev-parse','HEAD']));
    released09(f,a,ca,ra,'independent-a-release');expect(f.store.run(rb)?.state).toBe('active');released09(f,b,cb,rb,'independent-b-release');
    expect(await g.call(f.dir,['rev-parse','HEAD'])).toBe(g.head);
    expect(g.readFileSync(join(f.dir,'user-dirty.txt'),'utf8')).toBe('private fixture user bytes must survive');
    console.info('DEV09-A049-A053-data',JSON.stringify({worktrees:roots,originalHead:g.head,metadataPeak:peak,metadataEvents:observed,admissionIds:[ca.admission?.id,cb.admission?.id],sameModel:'sample',actualLocalGit:true,syntheticNativeOverlap:true,mainDirtyPreserved:true}));
  }finally{release?.();await Promise.allSettled([pa,pb].filter(Boolean));}
},20000);
it('DEV09 git A047 exact registered clean private worktree removal preserves branches, dirty held and independent paths',async()=>{
 const f=admissionFixture(),g=await localGit09(f),{existsSync}=await import('node:fs'),git=new g.GitWorkspaces({store:f.store,home:g.home});
 const safe=(await g.create(git,g.child()))!,held=(await g.create(git,g.child()))!,other=(await g.create(git,g.child()))!;
 writeFileSync(join(held.cwd,'untested.txt'),'unsettled fixture content');
 await expect(git.removeRegistered(randomUUID())).rejects.toThrow('登记');
 await expect(git.removeRegistered(held.workspace.workspace_id)).rejects.toThrow();expect(existsSync(join(held.cwd,'untested.txt'))).toBe(true);
 const branch=safe.workspace.branch!,receiptCount=f.db.prepare('SELECT count(*) FROM agent_intents').pluck().get();
 // ONLY this independent clean fixture worktree, not any real user path.
 await git.removeRegistered(safe.workspace.workspace_id);expect(existsSync(safe.workspace.path)).toBe(false);expect((await g.call(f.dir,['show-ref','--verify','refs/heads/'+branch])).length).toBeGreaterThan(0);
 expect(f.db.prepare('SELECT state FROM agent_workspaces WHERE workspace_id=?').pluck().get(safe.workspace.workspace_id)).toBe('archived');
 expect(f.db.prepare('SELECT count(*) FROM agent_intents').pluck().get()).toBe(receiptCount);
 expect(existsSync(other.cwd)).toBe(true);expect(g.readFileSync(join(f.dir,'user-dirty.txt'),'utf8')).toBe('private fixture user bytes must survive');expect(await g.call(f.dir,['rev-parse','HEAD'])).toBe(g.head);
 const reopened=new Database(join(f.root,'state.sqlite'));dbs.push(reopened);expect(reopened.prepare('SELECT state FROM agent_workspaces WHERE workspace_id=?').pluck().get(safe.workspace.workspace_id)).toBe('archived');
 console.info('DEV09-A047-data',JSON.stringify({safe:safe.workspace.workspace_id,branch,held:held.workspace.workspace_id,other:other.workspace.workspace_id,mainHead:g.head,cleanupPrimitiveOnly:true,originalRegisteredIntentCount:receiptCount}));
},20000);
it('DEV09 pressure A057 actual local SQLite queue gradient 2/4/8 works two projects, no double stable member admission or loses original requests',()=>{
 const samples=[];
 for(const n of [2,4,8]){
  const f=admissionFixture(),started=Date.now(),mem0=process.memoryUsage().rss,otherDir=join(f.root,'other-project-dir');mkdirSync(otherDir);f.db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('other-dir','other',otherDir,1,2);
  const otherPrimary=f.other.members[0],otherSide=f.other.members[1],requests:ReturnType<AF09['pending']>[]=[];
  const workIds:string[]=[];
  for(let i=0;i<n;i++){
   const w=i%2?f.works.createDraft({projectId:'other',teamId:f.other.id,origin:{kind:'group',groupId:f.other.groupId},clientRequestId:randomUUID(),directoryId:'other-dir',requirement:{title:'Independent other project '+i,markdown:'Fixture objective',workTypeId:null,attachments:[]}}):f.makeWork();
   workIds.push(w.id);const one=i%2?otherPrimary:f.author,two=i%2?otherSide:f.tester;
   for(let extra=0;extra<3;extra++)requests.push(f.pending(w,one));requests.push(f.pending(w,two));
  }
  const original=new Map<string,string>(),waiting=requests.slice(),maxByMember=new Map<string,number>();let peakTotal=0,completed=0;
  while(waiting.length){
   const active:{p:ReturnType<AF09['pending']>;g:ReturnType<AF09['claim']>;run:string}[]=[];
   for(const p of waiting){const g=f.claim(p);const id=g.admission!.id;if(original.has(p.turnId))expect(id).toBe(original.get(p.turnId));else original.set(p.turnId,id);
    if(g.granted){active.push({p,g,run:f.issue(p)});}else expect(f.budget.summary(p.workId).operations.filter(o=>o.input.turnId===p.turnId)).toHaveLength(0);}
   expect(active.length).toBeGreaterThan(0);peakTotal=Math.max(peakTotal,active.length);
   for(const a of active){const count=Number(f.db.prepare("SELECT count(*) FROM bot_admissions WHERE member_id=? AND state='claimed'").pluck().get(a.p.memberId));maxByMember.set(a.p.memberId,Math.max(maxByMember.get(a.p.memberId)??0,count));expect(count).toBe(1);}
   for(const a of active){released09(f,a.p,a.g,a.run,'pressure-'+a.p.turnId);waiting.splice(waiting.findIndex(p=>p.turnId===a.p.turnId),1);completed++;}
  }
  expect(completed).toBe(requests.length);expect(peakTotal).toBeGreaterThan(1);expect(new Set(original.values()).size).toBe(requests.length);expect(workIds.every(id=>f.admissions.listForWork(id).every(a=>a.state==='released'))).toBe(true);
  samples.push({works:n,projects:2,admitted:completed,totalRequests:requests.length,distinctOriginal:original.size,simultaneousClaimPeak:peakTotal,memberPeaks:[...maxByMember.values()],elapsedMs:Date.now()-started,rssDelta:process.memoryUsage().rss-mem0,sqlitePages:f.db.pragma('page_count',{simple:true}),sqlitePageSize:f.db.pragma('page_size',{simple:true})});
 }
 console.info('DEV09-A057-local-pressure-data',JSON.stringify({samples,syntheticNativeAndUsage:true,actual60sNativeWindow:false,notProductCapacityClaim:true}));
},20000);

type PendingChild09=ReturnType<AF09['pending']>&{delegationId:string;agentAttemptId:string;ordinal:number};
type StartedChild09=PendingChild09&{runId:string;bindingId:string};
function pendingChild09(f:AF09,attemptId:string,member:Member,previous?:StartedChild09):PendingChild09{
 const row=f.attempts.row(attemptId),source=lead09(f);
 expect(f.attempts.beginDispatch(source,attemptId).mayIssueNative).toBe(true);
 const childTaskId=previous?.taskId??f.store.createTask({projectId:f.work.projectId,dirId:'dir',cwd:f.dir,title:'Local admitted M14 child',parentTaskId:f.actor.taskId,selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
 const delegationId=previous?.delegationId??randomUUID(),agentAttemptId=randomUUID(),ordinal=previous?previous.ordinal+1:1;
 if(!previous)f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'running',?,?)").run(delegationId,f.actor.taskId,childTaskId,source.runId,'{}','write',row.request_key,'2026-12-07','2026-12-07');
 const t=f.store.acceptTurn({taskId:childTaskId,clientInputId:'original-child-'+row.request_key,text:'exact local accepted handoff input',sourceKind:'delegation'}).turn;
 f.db.prepare('INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,?,?,?,?,?)').run(agentAttemptId,delegationId,ordinal,previous?'rework':'initial',previous?JSON.stringify({requestKey:row.request_key,sourceTaskId:row.source_task_id,parentRunId:row.source_run_id,parentTurnId:row.source_turn_id}):'{}',t.turn_id,'2026-12-07');
 const original=f.attempts.reconcileDelegation(attemptId);expect(original.state).toBe('dispatched');expect(original.actual.taskId).toBe(childTaskId);
 f.policies.set(childTaskId,{kind:'private-documents',ready:true});
 return {taskId:childTaskId,turnId:t.turn_id,workId:f.work.id,memberId:member.id,cwd:f.dir,delegationId,agentAttemptId,ordinal};
}
const startChild09=(f:AF09,p:PendingChild09):{child:StartedChild09;grant:ReturnType<AF09['claim']>}=>{
 const grant=f.claim(p);expect(grant.granted).toBe(true);const runId=f.issue(p);return {child:{...p,runId,bindingId:f.store.run(runId)!.binding_id!},grant};
};
function releaseChild09(f:AF09,x:{child:StartedChild09;grant:ReturnType<AF09['claim']>},receipt:string){
 const ch=x.child;f.store.finishRun(ch.runId,ch.taskId,'stopped',null);
 f.usage('usage-'+receipt,'issued-terminal',25);f.budget.settle(String(x.grant.admission?.budgetOperationId),'usage-'+receipt);
 return f.admissions.release(ch.taskId,ch.turnId,receipt);
}
function reopen09(f:AF09,epoch='new-synthetic-owner'){
 const db=new Database(join(f.root,'state.sqlite'));dbs.push(db);db.pragma('foreign_keys=ON');const time=()=>timestamp;
 const store=new AgentStore(db),works=new BotWorkService(db,join(f.root,'work-content'),{now:time,monotonic:()=>1000000}),teams=new BotTeamService(new BotConfigurationService(db,join(f.root,'config-content'),{now:time}),time,undefined,works.clock);
 const actors=new BotActorService(works,teams,()=>false,time),plans=new BotPlanService(works,teams,actors,time),content=new BotContentStore(db,join(f.root,'work-content'),time),repo=new BotArtifactRepository(db,content,plans),attempts=new BotAttemptService(works,actors,plans,content,repo,{authorizeDispatch:()=>false,authorizeAction:()=>false,verifyTerminal:(_row,turn)=>f.authority.drain&&['completed','failed','canceled','interrupted'].includes(turn.status)},time,store);
 const evidence=new BotEvidenceService(attempts,repo,{resolve:(_a,_r,key)=>{const p=f.proofs.get(key);if(!p)throw Error('fixture original missing');return p;},verifyRetained:(_a,_r,p)=>f.authority.retained&&[...f.proofs.values()].some(x=>botCanonicalDigest(x)===botCanonicalDigest(p))},time);
 const quality=new BotQualityService(attempts,repo,evidence,actors,plans,time),budget=new BotBudgetService(works,{quote:()=>({currency:'USD',estimateMicros:f.flags.estimateMicros,hardMaximumMicros:f.flags.hardMicros,hardEnforcement:f.flags.hard?{id:'fixture-hard-proof',digest:'a'.repeat(64)}:null,source:'synthetic actual quote'}),verifyHardEnforcement:()=>f.flags.hard,usage:(_op,receipt)=>{const v=f.actualUsage.get(receipt);if(!v)throw Error('fixture original usage missing');return v;}},time);
 const result=new BotResultService(works,attempts,{resolve:(_attempt,key)=>({key,originalDigest:botCanonicalDigest(key),receiptRef:'fixture-original-result',status:f.resultState.state,fullOutput:f.resultState.state==='unknown'?null:{ref:'fixture-complete-output',digest:botCanonicalDigest('fixture result'),complete:f.resultState.complete},observedAt:timestamp}),verifyRetained:()=>f.resultState.retained,verifyConsumer:()=>f.resultState.allowConsume},time);
 const queue=new DirectoryQueue(store),resource=new M14BotResourceAuthority(store,queue,{inspect:(input,observed)=>{const p=f.policies.get(input.taskId);if(!p?.ready)return {ready:false,reason:'controlled native unready'};return {ready:true,proof:{kind:p.kind,id:'fixture-policy-'+input.taskId,digest:botCanonicalDigest([input.taskId,p.kind]),allowedIdentity:directoryIdentity(observed.cwd,p.kind==='shared-write'?observed.projectRoots:[observed.cwd]).identity,immutableInputs:p.kind==='private-documents'||p.kind==='proven-read'}};},drain:(_i,_p,_r,id)=>({originalReceiptId:id,originalDigest:botCanonicalDigest(id),actualQueueReleased:f.flags.drain,nativeSafe:f.flags.drain,descendantsSafe:f.flags.drain,businessSafe:f.flags.drain,admissionFrozen:f.flags.drain})},()=>f.manual);
 const admissions=new BotAdmissionService(store,queue,actors,plans,attempts,quality,budget,epoch,resource,time);
 const control=new BotWorkControl(works,plans,admissions,quality,{canContinue:()=>f.flags.continue?{ready:true,proof:{receiptId:'continue-fixture',digest:'c'.repeat(64)}}:{ready:false,reason:'current proof blocked'},verifyCancellation:()=>f.flags.cancel?{receiptId:'cancel-fixture',digest:'d'.repeat(64)}:null,verifyDelivery:()=>f.flags.delivery?{receiptId:'delivery-fixture',digest:'e'.repeat(64)}:null},time);
 return {db,store,works,teams,actors,plans,repo,attempts,evidence,quality,budget,result,queue,resource,admissions,control,epoch};
}
it('DEV09 workflow A045 A046 A061 transport complete does not deliver; current quality and exact safe drain then unique durable delivery, reopened original receipts',()=>{
 const f=admissionFixture(executionFixture()),a=f.reserve('one'),aa=startChild09(f,pendingChild09(f,a.id,f.author)),v=f.publish(a.id,aa.child);f.validation(a.id,aa.child,v.ref);
 expect(f.finish(a.id,aa.child).status).toBe('WAITING');expect(()=>f.control.finalizeDelivery(f.runId)).toThrow('未全部安全完成');
 expect(releaseChild09(f,aa,'author-drain').state).toBe('released');expect(()=>f.control.finalizeDelivery(f.runId)).toThrow('未全部安全完成');
 // Original partial/unknown result remains queryable. Actual M14 result
 // revision is durable; the provider's complete receipt is synthetic.
 f.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(aa.child.delegationId);
 const originalKey={taskId:aa.child.taskId,attemptId:aa.child.agentAttemptId,resultRevision:1},consumer={key:'consume-current-artifact',kind:'artifact',targetId:v.artifactId,inputDigest:v.ref.digest};
 const initial=f.results.observe(a.id,originalKey);expect(initial.state).toBe('unknown');expect(()=>f.results.consume(f.runId,originalKey,consumer)).toThrow('未知');
 f.resultState.state='received';f.resultState.complete=true;expect(f.results.observe(a.id,originalKey).id).toBe(initial.id);
 const consumed=f.results.consume(f.runId,originalKey,consumer);expect(consumed.state).toBe('consumed');expect(f.results.consume(f.runId,originalKey,consumer)).toEqual(consumed);
 const r=f.reserve('review'),bb=startChild09(f,pendingChild09(f,r.id,f.reviewer)),report=f.publish(r.id,bb.child,'report','review');f.validation(r.id,bb.child,report.ref);
 const review=f.reviewOutcome(r.id,bb.child,v.ref,report.ref,'PASS');expect(review.receipt.verdict).toBe('PASS');expect(()=>f.control.finalizeDelivery(f.runId)).toThrow();
 f.finish(r.id,bb.child);expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');releaseChild09(f,bb,'review-safe-drain');
 const next=f.reserve('after'),cc=startChild09(f,pendingChild09(f,next.id,f.tester)),artifact=f.publish(next.id,cc.child);f.validation(next.id,cc.child,artifact.ref);expect(f.finish(next.id,cc.child).status).toBe('PASS');
 expect(f.quality.deliveryReadiness(f.runId).ready).toBe(true);expect(()=>f.control.finalizeDelivery(f.runId)).toThrow('未全部安全完成');releaseChild09(f,cc,'last-safe-drain');
 expect(f.admissions.activeForRun(f.runId)).toEqual([]);f.flags.delivery=false;expect(()=>f.control.finalizeDelivery(f.runId)).toThrow('交付与原运行收尾回执');
 // Controlled host closing original M14 result relations; no native OS
 // process or external parent delivery is asserted by these callbacks.
 for(const ch of [aa.child,bb.child,cc.child])f.db.prepare("UPDATE agent_delegations SET delivery_state='delivered',result_revision=1 WHERE delegation_id=?").run(ch.delegationId);
 f.flags.delivery=true;
 let delivered:ReturnType<BotWorkControl['finalizeDelivery']>|undefined;expect(()=>{delivered=f.control.finalizeDelivery(f.runId);throw Error('controlled lost delivery response after transaction');}).toThrow('lost delivery response');
 expect(delivered?.state).toBe('delivered');expect(f.control.finalizeDelivery(f.runId)).toEqual(delivered);
 expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified'").pluck().get(f.runId)).toBe(1);
 const priorWork=f.works.getWork(f.originScope),newHost=reopen09(f);
 expect(newHost.control.recoverAtStartup()).toEqual({unknown:0,waiting:0});expect(newHost.works.getWork(f.originScope)).toEqual(priorWork);expect(newHost.control.finalizeDelivery(f.runId)).toEqual(delivered);
 expect(newHost.repo.exact(f.runId,v.ref).markdown).toBe(v.markdown);expect(newHost.repo.exact(f.runId,artifact.ref).markdown).toBe(artifact.markdown);
 expect(newHost.result.list(f.runId)).toEqual(f.results.list(f.runId));expect(newHost.quality.artifactGates(f.runId,v.ref)[0].receiptId).toBe(review.receipt.id);
 expect(newHost.attempts.listInternal(f.runId).map(x=>x.id)).toEqual(f.attempts.listInternal(f.runId).map(x=>x.id));
 // Feedback to terminal Work cannot rewrite its delivered confirmation.
 expect(()=>newHost.works.proposeAcceptedRequirementChange({...f.originScope,clientRequestId:randomUUID(),expectedRevisionId:priorWork.requirement.id,expectedRunVersion:priorWork.run!.version,requirement:{title:'New feedback',markdown:'Changed future objective',workTypeId:null,acceptanceCriteria:priorWork.requirement.acceptanceCriteria,attachments:[]}})).toThrow('已终结');
 const followup=newHost.works.createDraft({projectId:priorWork.projectId,teamId:priorWork.teamId,origin:priorWork.origin,clientRequestId:randomUUID(),directoryId:priorWork.directoryId,requirement:{title:'Explicit independent feedback Work',markdown:'New objective requires its own approval',workTypeId:null,acceptanceCriteria:[],attachments:[]}});
 expect(followup.id).not.toBe(priorWork.id);expect(followup.confirmation).toBeNull();expect(newHost.works.getWork(f.originScope)).toEqual(priorWork);
 console.info('DEV09-A045-A046-A061-data',JSON.stringify({workRun:f.runId,oldWork:priorWork.id,delivery:delivered,reviewReceipt:review.receipt.id,originalUnknownResult:initial.id,consumedResult:consumed.id,currentArtifact:artifact.ref,originalA:v.ref,reopened:true,followup:followup.id,actualGitIntegrated:false,actualNativeFinalReceipt:false}));
});
it('DEV09 workflow A054 author V1 waiting review releases only exact drain, other Work claims, same-task business rework requeues by original stable order',()=>{
 const f=admissionFixture(executionFixture()),a=f.reserve('one'),aa=startChild09(f,pendingChild09(f,a.id,f.author)),v1=f.publish(a.id,aa.child);f.validation(a.id,aa.child,v1.ref);
 const currentAuthor=f.teams.getMember({projectId:f.work.projectId,teamId:f.team.id,instanceId:f.author.id});
 const w2=f.makeWork('second-dir'),second=f.pending(w2,currentAuthor),q2=f.claim(second);expect(q2.granted).toBe(false);
 expect(f.admissions.activeForMember(f.author.id)?.input.turnId).toBe(aa.child.turnId);expect(f.store.run(aa.child.runId)?.state).toBe('active');
 expect(f.finish(a.id,aa.child).status).toBe('WAITING');f.flags.drain=false;expect(()=>f.admissions.release(aa.child.taskId,aa.child.turnId,'not-yet-safe')).toThrow();expect(f.claim(second).granted).toBe(false);f.flags.drain=true;
 releaseChild09(f,aa,'author-safely-idle');const activeOther=f.claim(second);expect(activeOther.granted).toBe(true);const r2=f.issue(second);
 const r=f.reserve('review'),bb=startChild09(f,pendingChild09(f,r.id,f.reviewer)),report=f.publish(r.id,bb.child,'report','review');f.validation(r.id,bb.child,report.ref);
 const fail=f.reviewOutcome(r.id,bb.child,v1.ref,report.ref,'FAIL');expect(fail.receipt.verdict).toBe('FAIL');f.finish(r.id,bb.child);expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');releaseChild09(f,bb,'review-safe-drain');
 const w3=f.makeWork('second-dir'),earlier=f.pending(w3,currentAuthor),earlierQ=f.claim(earlier);expect(earlierQ.granted).toBe(false);
 const redo=f.attempts.reserveReattempt(lead09(f),f.input('one','rework exact failed proof'),a.id,'business-rework'),p=pendingChild09(f,redo.id,f.author,aa.child),queued=f.claim(p);
 expect(p.taskId).toBe(aa.child.taskId);expect(p.turnId).not.toBe(aa.child.turnId);expect(queued.granted).toBe(false);expect(queued.admission?.sequence).toBeGreaterThan(earlierQ.admission!.sequence);
 released09(f,second,activeOther,r2,'other-author-done');expect(f.claim(p).admission?.reason).toBe('earlier-ready-member-request');
 const q3=f.claim(earlier);expect(q3.granted).toBe(true);released09(f,earlier,q3,null,'earlier-empty');
 const resumed=startChild09(f,p);expect(resumed.grant.admission?.id).toBe(queued.admission?.id);expect(resumed.child.bindingId).toBe(aa.child.bindingId);expect(resumed.child.runId).not.toBe(aa.child.runId);
 expect(f.store.binding(resumed.child.bindingId)!.native_id).toBe(f.store.binding(aa.child.bindingId)!.native_id);expect(f.attempts.row(redo.id).previous_attempt_id).toBe(a.id);
 f.store.endTurn(resumed.child.turnId,'failed');f.attempts.settleTerminal(redo.id);releaseChild09(f,resumed,'later-safe-failed-drain');
 console.info('DEV09-A054-data',JSON.stringify({author:f.author.id,originalTask:aa.child.taskId,oldTurn:aa.child.turnId,newTurn:p.turnId,oldAttempt:a.id,redoAttempt:redo.id,otherW2:w2.id,earlierW3:w3.id,queueOrder:[q2.admission?.sequence,earlierQ.admission?.sequence,queued.admission?.sequence],sameBinding:resumed.child.bindingId,reviewFailure:fail.receipt.id,actualNativeRework:false}));
});

function acceptedPending09(f:AF09,ready=false){
 const w=f.works.createDraft({projectId:f.work.projectId,teamId:f.team.id,origin:f.work.origin,clientRequestId:randomUUID(),directoryId:'dir',requirement:{title:'Independent accepted work',markdown:'Exact separate objective',workTypeId:null,acceptanceCriteria:f.work.requirement.acceptanceCriteria,attachments:[]}});
 const scope=f.scope(w),confirmed=f.works.confirmRequirement({...scope,revisionId:w.requirement.id,contentDigest:w.requirement.digest}),leader=f.live(f.leader);
 f.actors.register({projectId:w.projectId,teamId:w.teamId,workId:w.id,instanceId:f.leader.id,instanceRevisionId:f.leader.revision.id,taskId:leader.taskId,context:{phase:'preparation'}});
 const req={revisionId:confirmed.requirement.id,digest:confirmed.requirement.digest},candidate=f.plans.submitPlan({taskId:leader.taskId,runId:leader.runId,turnId:leader.turnId},{workId:w.id,clientRequestId:randomUUID(),document:f.doc([f.task('one',f.author,{inputs:[{kind:'requirement',...req}]})],{requirement:req})});
 expect(candidate.state).toBe('validated');const launch=f.replicaLaunch.prepareWork({...scope,clientRequestId:randomUUID(),requirementRevisionId:confirmed.requirement.id,requirementDigest:confirmed.requirement.digest,confirmationId:confirmed.confirmation!.id,plan:{id:candidate.id,digest:candidate.digest},selectedRoles:[],previousRejectedReceiptId:null});
 const accepted=f.replicaLaunch.acceptWork({...scope,clientRequestId:launch.clientRequestId,prepareId:launch.prepareId,intentDigest:launch.intentDigest});expect(accepted.state).toBe('accepted');
 f.control.decide({projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:accepted.run!.id,clientRequestId:randomUUID(),expectedVersion:accepted.run!.version,action:'continue',reason:'controlled local initial continue'});
 f.store.endTurn(leader.turnId,'completed');f.store.finishRun(leader.runId,leader.taskId,'stopped',null);
 const turn=f.store.acceptTurn({taskId:leader.taskId,clientInputId:randomUUID(),text:'original accepted input to preserve, no reissue or replacement',sourceKind:'system'}).turn;
 f.policies.set(leader.taskId,{kind:'private-documents',ready});
 const pending={taskId:leader.taskId,turnId:turn.turn_id,workId:w.id,memberId:f.leader.id,cwd:f.dir};
 return {scope,w:f.works.getWork(scope),pending,accepted,originalInput:turn.input_ref,oldNativeBinding:leader.bindingId};
}
function preexistingPending09(f:AF09,ready=false){
 const w=f.works.getWork(f.originScope),turn=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:randomUUID(),text:'exact original Work queued input',sourceKind:'system'}).turn;
 f.policies.set(f.actor.taskId,{kind:'private-documents',ready});
 return {scope:f.originScope,w,pending:{taskId:f.actor.taskId,turnId:turn.turn_id,workId:w.id,memberId:f.leader.id,cwd:f.dir},accepted:f.launchReceipt,originalInput:turn.input_ref,oldNativeBinding:f.actor.bindingId};
}
function continue09(h:ReturnType<typeof reopen09>,w:ReturnType<BotWorkService['getWork']>,reason:string,key=randomUUID()){
 const d={projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:w.run!.id,clientRequestId:key,expectedVersion:w.run!.version,action:'continue',reason};
 const receipt=h.control.decide(d);expect(h.control.decide(d)).toEqual(receipt);return receipt;
}
function issueReopened09(h:ReturnType<typeof reopen09>,p:ReturnType<AF09['pending']>){
 const hash=botCanonicalDigest(p.taskId),existing=h.store.findBinding(p.taskId,'codex-app-server',hash),binding=existing?.binding_id??h.store.createBinding({task_id:p.taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:hash,state_root:p.cwd,cwd_identity:p.cwd});
 h.store.confirmNative(binding,existing?.native_id??'synthetic-restored-'+p.taskId);
 const runId=randomUUID();h.store.insertRun({runId,taskId:p.taskId,projectId:h.store.task(p.taskId)!.project_id,driverId:'codex-app-server',bindingId:binding,generation:h.store.nextGeneration(binding),owner:{instanceId:h.epoch,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(p.taskId)});
 h.store.attachRunProcess(runId,p.taskId,2345,null);h.admissions.beforeNativeIssue(p.taskId,p.turnId,runId,{model:'sample',effort:'high',tier:'ask'});h.store.dispatchTurn(p.turnId,runId);h.store.startTurn(p.turnId,'synthetic-reopened-native-turn');
 return runId;
}
it('DEV09 recovery A058 A064 real new SQLite host keeps queued identities and only explicit selected Work continues; ordinary M14 cancel independent',async()=>{
 const f=admissionFixture(),one=preexistingPending09(f,false),two=acceptedPending09(f,false);
 const q1=f.claim(one.pending),q2=f.claim(two.pending);expect(q1.granted).toBe(false);expect(q2.granted).toBe(false);
 const ordinary=f.store.createTask({projectId:f.work.projectId,dirId:'dir',cwd:f.dir,title:'Original ordinary M14 task',selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}}),oldOrd=f.store.acceptTurn({taskId:ordinary,clientInputId:randomUUID(),text:'Ordinary original queue',sourceKind:'user'}).turn;
 const count=()=>Number(f.db.prepare('SELECT count(*) FROM capability_runs').pluck().get()),initialRuns=count(),h=reopen09(f);
 expect(h.control.recoverAtStartup()).toEqual({unknown:0,waiting:2});expect(h.works.getWork(one.scope).run?.state).toBe('awaiting-continue');expect(h.works.getWork(two.scope).run?.state).toBe('awaiting-continue');
 for(const x of [one,two]){expect(h.store.turn(x.pending.turnId)?.input_ref).toBe(x.originalInput);expect(h.store.turn(x.pending.turnId)?.status).toBe('accepted');expect(h.works.getWork(x.scope).confirmation).toEqual(x.w.confirmation);}
 f.policies.get(one.pending.taskId)!.ready=true;f.policies.get(two.pending.taskId)!.ready=true;
 expect(h.admissions.tryClaim(one.pending.taskId,one.pending.turnId).granted).toBe(false);expect(h.admissions.tryClaim(two.pending.taskId,two.pending.turnId).granted).toBe(false);expect(count()).toBe(initialRuns);
 const wake=continue09(h,h.works.getWork(one.scope),'User explicitly resumes only original W1','original-wake');
 expect(wake.state).toBe('running');const original=h.admissions.tryClaim(one.pending.taskId,one.pending.turnId);expect(original.granted).toBe(true);expect(original.admission?.id).toBe(q1.admission?.id);expect(original.admission?.sequence).toBe(q1.admission?.sequence);
 const run=issueReopened09(h,one.pending);expect(h.store.turn(one.pending.turnId)?.status).toBe('started');expect(h.admissions.tryClaim(one.pending.taskId,one.pending.turnId).granted).toBe(false);expect(count()).toBe(initialRuns+1);
 expect(h.works.getWork(two.scope).run?.state).toBe('awaiting-continue');expect(h.admissions.tryClaim(two.pending.taskId,two.pending.turnId).granted).toBe(false);expect(h.store.turn(oldOrd.turn_id)?.status).toBe('accepted');
 const wt=h.works.getWork(two.scope),cancel=h.control.decide({projectId:wt.projectId,teamId:wt.teamId,workId:wt.id,workRunId:wt.run!.id,clientRequestId:'only-W2-cancel',expectedVersion:wt.run!.version,action:'cancel',reason:'Cancel only independent W2'});
 expect(cancel.pendingDrain).toBe(true);expect(h.control.finalizeCancellation(wt.run!.id,cancel.id).state).toBe('cancelled');expect(h.admissions.listForWork(wt.id)[0].state).toBe('cancelled');
 expect(h.store.run(run)?.state).toBe('active');expect(h.store.turn(oldOrd.turn_id)?.status).toBe('accepted');expect(h.admissions.isManagedTask(ordinary)).toBe(false);
 const {AgentTaskService}=await import('../agent/agent-task-service'),{AgentRunService}=await import('../agent/agent-run-service'),runs=new AgentRunService({store:h.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'ordinary-private',pid:process.pid,startedAt:null}});
 const tasks=new AgentTaskService({store:h.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('No actual provider in fixture');}});
 tasks.cancelQueued(ordinary,oldOrd.turn_id);expect(h.store.turn(oldOrd.turn_id)?.status).toBe('canceled');expect(h.store.run(run)?.state).toBe('active');await runs.closeAll();
 h.store.endTurn(one.pending.turnId,'completed');h.store.finishRun(run,one.pending.taskId,'stopped',null);f.usage('original-reopened-usage','issued-terminal',11);h.budget.settle(original.admission!.budgetOperationId!,'original-reopened-usage');expect(h.admissions.release(one.pending.taskId,one.pending.turnId,'reopened-exact-drain').state).toBe('released');
 console.info('DEV09-A058-A064-data',JSON.stringify({oldOwner:f.owner,newOwner:h.epoch,workOne:one.w.id,workTwo:two.w.id,originalTurn:one.pending.turnId,anotherTurn:two.pending.turnId,queueIds:[q1.admission?.id,q2.admission?.id],explicitWake:wake,ordinaryTask:ordinary,ordinaryOriginalTurn:oldOrd.turn_id,reopened:true,beforeWakeNewStarts:0,afterWakeSyntheticStarts:1,cancelledAdmission:h.admissions.listForWork(wt.id)[0].state,cancelledUnderlyingTurn:h.store.turn(two.pending.turnId)?.status,actualAppRestart:false}));
});
it('DEV09 recovery A060 issued unknown after new owner blocks same original and newer stable resource until verified physical safety',()=>{
 const f=admissionFixture(),w1=f.makeWork(),w2=f.makeWork('second-dir'),a=f.pending(w1,f.author,'shared-write'),b=f.pending(w2,f.author);
 const ga=f.claim(a);expect(ga.granted).toBe(true);const oldRun=f.issue(a);const gb=f.claim(b);expect(gb.granted).toBe(false);
 f.usage('old-provider-unknown','unknown');f.budget.settle(ga.admission!.budgetOperationId!,'old-provider-unknown');
 const h=reopen09(f);expect(h.admissions.recoverPreviousOwners()).toBe(1);expect(h.admissions.activeForMember(f.author.id)?.state).toBe('unknown');
 expect(h.admissions.tryClaim(a.taskId,a.turnId).granted).toBe(false);expect(h.admissions.tryClaim(b.taskId,b.turnId).admission?.id).toBe(gb.admission?.id);
 expect(h.admissions.tryClaim(b.taskId,b.turnId).granted).toBe(false);expect(h.queue.get(ga.admission!.resource!.actualQueueId!)?.state).toBe('active');
 f.flags.drain=false;expect(()=>h.admissions.release(a.taskId,a.turnId,'unsafe-old')).toThrow();expect(h.budget.summary(w1.id).unknownOperations).toBe(1);
 h.store.endTurn(a.turnId,'unknown');h.store.finishRun(oldRun,a.taskId,'stopped',null);f.flags.drain=true;h.queue.release(ga.admission!.resource!.actualQueueId!,{nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true});expect(h.admissions.release(a.taskId,a.turnId,'explicit-safe-drain').state).toBe('released');
 expect(h.admissions.tryClaim(a.taskId,a.turnId).granted).toBe(false);const next=h.admissions.tryClaim(b.taskId,b.turnId);expect(next.granted).toBe(true);expect(next.admission?.sequence).toBe(gb.admission?.sequence);expect(h.store.turn(a.turnId)?.status).toBe('unknown');expect(h.budget.summary(w1.id).unknownOperations).toBe(1);
 f.usage('next-not-issued','not-issued',0);h.budget.settle(next.admission!.budgetOperationId!,'next-not-issued');h.admissions.release(b.taskId,b.turnId,'next-safe-drain');
 console.info('DEV09-A060-issued-data',JSON.stringify({oldRun,oldTurn:a.turnId,unknownAdmission:ga.admission?.id,currentUnknownBudget:ga.admission?.budgetOperationId,nextOriginal:gb.admission?.id,queueRetainedUntilSafety:true,actualCrash:false}));
});
it('DEV09 recovery RED A060 proved never-issued original accepted turn should wake same request and sequence after safe recovery',()=>{
 const f=admissionFixture(),p=preexistingPending09(f,true),grant=f.claim(p.pending);expect(grant.granted).toBe(true);expect(grant.admission?.runId).toBeNull();expect(f.store.turn(p.pending.turnId)?.status).toBe('accepted');
 const h=reopen09(f);expect(h.control.recoverAtStartup()).toEqual({unknown:1,waiting:1});
 const held=h.admissions.listForWork(p.w.id).find(a=>a.id===grant.admission!.id)!;expect(held.state).toBe('unknown');expect(h.store.turn(p.pending.turnId)?.status).toBe('accepted');
 // The controlled host classifier supplies exact not-issued and physical
 // drain proof. This is local state machine validation, not a real crash.
 f.usage('proved-previous-not-issued','not-issued',0);const budget=h.budget.settle(held.budgetOperationId!,'proved-previous-not-issued');expect(budget.state).toBe('cancelled');expect(h.admissions.release(p.pending.taskId,p.pending.turnId,'proved-original-safe-drain').state).toBe('released');
 expect(continue09(h,h.works.getWork(p.scope),'Explicitly wake original proved-unsent input','original-safe-continue').state).toBe('running');
 const wake=h.admissions.tryClaim(p.pending.taskId,p.pending.turnId);console.info('DEV09-A060-unsent-observed',JSON.stringify({originalTurn:p.pending.turnId,originalInput:p.originalInput,originalAdmission:grant.admission?.id,originalSequence:grant.admission?.sequence,oldBudget:budget.state,returned:wake,actualTurn:h.store.turn(p.pending.turnId)?.status,expected:'same original accepted turn and FIFO position can safely wake exactly once after proven not-issued and safe drain'}));
 expect(wake.admission?.id).toBe(grant.admission?.id);expect(wake.admission?.sequence).toBe(grant.admission?.sequence);expect(wake.granted).toBe(true);
});
it('DEV09 recovery RED A056 canceled accepted unissued original M14 turn must not remain in live queue after formal cancellation',()=>{
 const f=admissionFixture(executionFixture({withReview:false,makeDocument:x=>x.doc([x.task('one',x.author),x.task('pending',x.author)],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'pending'},outputKey:'out'}]})})),a=f.reserve('one'),aa=startChild09(f,pendingChild09(f,a.id,f.author)),b=f.reserve('pending'),pending=pendingChild09(f,b.id,f.author),q=f.claim(pending);expect(q.granted).toBe(false);
 const other=f.makeWork('second-dir'),q2=f.pending(other,f.tester),otherGrant=f.claim(q2);expect(otherGrant.granted).toBe(true);const otherRun=f.issue(q2);
 const w=f.works.getWork(f.originScope),cancel=f.control.decide({projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:f.runId,clientRequestId:'cancel-exact-work',expectedVersion:w.run!.version,action:'cancel',reason:'Cancel only current controlled Work'});
 expect(cancel.pendingDrain).toBe(true);expect(()=>f.control.finalizeCancellation(f.runId,cancel.id)).toThrow();expect(f.claim(pending).granted).toBe(false);expect(f.store.run(otherRun)?.state).toBe('active');
 f.store.endTurn(aa.child.turnId,'canceled','CONTROLLED_CANCEL');expect(f.attempts.settleTerminal(a.id).state).toBe('cancelled');releaseChild09(f,aa,'active-cancel-discharged');
 f.flags.cancel=false;expect(()=>f.control.finalizeCancellation(f.runId,cancel.id)).toThrow('收尾证明');f.flags.cancel=true;
 expect(f.control.finalizeCancellation(f.runId,cancel.id).state).toBe('cancelled');expect(f.admissions.listForWork(w.id).find(x=>x.id===q.admission?.id)?.state).toBe('cancelled');
 const actual=f.store.turn(pending.turnId),queued=f.store.queuedTurns(pending.taskId),attempt=f.attempts.row(b.id);
 console.info('DEV09-A056-cancel-observed',JSON.stringify({workRun:f.runId,originalQueuedTurn:pending.turnId,attempt:b.id,admission:q.admission?.id,actualTurnStatus:actual?.status,actualQueueIds:queued.map(x=>x.turn_id),attemptStatus:attempt.state,otherRun:otherRun,otherState:f.store.run(otherRun)?.state,formalExpected:'canceled unissued M14 original has no live queue, retains terminal receipt'}));
 expect(f.store.run(otherRun)?.state).toBe('active');released09(f,q2,otherGrant,otherRun,'unrelated-original-drain');
 expect(actual?.status).toBe('canceled');expect(queued.map(x=>x.turn_id)).not.toContain(pending.turnId);
});
