import { randomUUID, createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,readFileSync,existsSync,readdirSync } from 'node:fs';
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
import { installOfficialBotSeeds } from './official-seeds';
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
function fixture({unconfirmed=false,officialMethod=false,methodKeys=['grilling'],officialTeam=false,typeName}:{unconfirmed?:boolean;officialMethod?:boolean;methodKeys?:string[];officialTeam?:boolean;typeName?:string}={}){
  const root=mkdtempSync(join(tmpdir(),'wy-plan-'));roots.push(root);
  const dir=join(root,'project');mkdirSync(dir);const db=new Database(join(root,'state.sqlite'));dbs.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','Synthetic fixture','codex',1,2),('wrong-profile','Other synthetic','codex',1,2);");
  db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('dir','project',dir,1,2);
  const methodStore=(officialMethod||officialTeam)?new OfficialBotMethods(db,root):undefined;methodStore?.install();
  const time=()=>timestamp,works=new BotWorkService(db,join(root,'work-content'),{now:time,monotonic:()=>1000000});
  const bots=new BotConfigurationService(db,join(root,'config-content'),{now:time,officialMethodAvailable:id=>methodStore?.status(id)?.available===true});
  const teams=new BotTeamService(bots,time,undefined,works.clock);
  const seed=officialTeam?installOfficialBotSeeds(bots,teams,key=>methodStore!.officialId(key)):null;
  const type=typeName?(officialTeam?bots.listWorkTypes().find(v=>v.name===typeName)!:bots.createWorkType({name:typeName})):null;
  const configuration:BotConfigInput={name:'Fixture',description:'Synthetic model fixture only',avatar:{kind:'initials',color:'#cccccc'},
    workTypeIds:type?[type.id]:[],roleKeys:['lead'],model:{kind:'profile',profileId:'profile',model:'sample',effort:'high'},skills:[],
    soul:'仅已确认目标',scope:'仅已授权输入',sop:'按证据核验'};
  const templates=officialTeam?[]:['lead','author','reviewer','tester'].map(roleKey=>bots.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],skills:roleKey==='author'&&methodStore?methodKeys.map(key=>({kind:'catalog' as const,capabilityId:methodStore.officialId(key)})):[]}}));
  const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
  const t=seed?teams.getTeamTemplate({templateId:seed.teamTemplateId}):null;
  const makeTeam=(projectId:string)=>teams.createTeam({projectId,name:'Team '+projectId,source:t?{kind:'template',templateId:t.id,revisionId:t.revision.id,selectedSlotIds:t.revision.config.slots.map(v=>v.slotId),leadSlotId:t.revision.config.leadSlotId}:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  let team=makeTeam('project');const other=makeTeam('other');
  // Only per-fixture profile metadata; no real credentials/providers/CLI.
  if(officialTeam){for(const m of team.members)teams.updateMember({projectId:'project',teamId:team.id,instanceId:m.id,expectedRevisionId:m.revision.id,config:{...m.revision.config,model:configuration.model},review:m.revision.review});team=teams.getTeam({projectId:'project',teamId:team.id});}
  const member=(role:string)=>{const key=officialTeam&&role==='author'?'developer':officialTeam&&role==='reviewer'?'spec':role;const m=team.members.find(m=>m.revision.config.roleKeys.includes(key));if(!m)throw Error('member missing '+key);return m;};
  const leader=member('lead'),author=member('author'),reviewer=member('reviewer'),tester=member('tester');
  const draft=works.createDraft({projectId:'project',teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:'new actual goal',directoryId:'dir',
    requirement:{title:'Structured acceptance',markdown:'# Goal\nA: fixed behavior.\nAcceptance: clear evidence.',workTypeId:type?.id??null,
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
  return {methodStore,root,dir,db,works,bots,teams,team,other,member,seed,type,leader,author,reviewer,tester,scope,originScope,work,store,current,actors,plans,source,actor,binding,live,task,ticket,doc,submit,replicaLaunch,launchInput,accept,count};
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

function executionFixture({withReview=true,makeDocument,prepared}:{withReview?:boolean;makeDocument?:(f:ReturnType<typeof fixture>)=>PlanInput;prepared?:ReturnType<typeof fixture>}={}){
  const f=prepared??fixture();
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

type AF09=ReturnType<typeof admissionFixture>;
const lead09=(f:AF09):BotPlanActor=>({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId});
function released09(f:AF09,p:ReturnType<AF09['pending']>,grant:ReturnType<AF09['claim']>,runId:string|null,receipt:string){
  if(runId){f.store.endTurn(p.turnId,'completed');f.store.finishRun(runId,p.taskId,'stopped',null);}
  if(grant.admission?.resource?.actualQueueId)f.queue.release(grant.admission.resource.actualQueueId,{nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true});
  f.usage('usage-'+receipt,runId?'issued-terminal':'not-issued',runId?25:0);
  f.budget.settle(String(grant.admission?.budgetOperationId),'usage-'+receipt);
  return f.admissions.release(p.taskId,p.turnId,receipt);
}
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

// DEV09 A-next: strictly local production services with controlled native,
// usage, access and drain observations. No provider requests or actual CLI.
const hashNext=(x:Buffer|string)=>createHash('sha256').update(x).digest('hex');
const twoPlanNext=(f:ReturnType<typeof fixture>)=>f.doc([f.task('one'),f.task('two',f.tester)],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'}]});
const threePlanNext=(f:ReturnType<typeof fixture>)=>f.doc([f.task('one'),f.task('two',f.tester),f.task('three',f.reviewer)],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'},{node:{itemId:'three'},outputKey:'out'}]});
async function rpcNext(namespace:string,controller:Record<string,(...args:any[])=>unknown>){
  const {registerRPCRouter}=await import('@shared/ipc/rpc'),handlers=new Map<string,(event:any,...args:any[])=>unknown>();
  registerRPCRouter({[namespace]:controller},{handle:(key:string,fn:any)=>handlers.set(key,fn)} as never);
  return (proc:string,input:unknown,allowed=true)=>handlers.get(namespace+'.'+proc)!({trustedFixture:allowed},input);
}
it('DEV09 NEXT A067 two real child admissions on separate SQLite owners contend for one Work estimate; actual settlement and unknown hold',async()=>{
  const f=admissionFixture(executionFixture({withReview:false,makeDocument:threePlanNext})),scope=f.originScope;
  const cap={maxManagedTurns:null,estimateLimit:{currency:'USD',maxMicros:50},hardMoneyLimit:null};
  const saved=f.budget.savePolicy({...scope,expectedRevisionId:null,policy:cap,reason:'explicit fixture estimate; not hard amount'});
  const a=f.reserve('one'),b=f.reserve('two'),c=f.reserve('three'),x=pendingChild09(f,a.id,f.author),y=pendingChild09(f,b.id,f.tester),z=pendingChild09(f,c.id,f.reviewer);
  const other=reopen09(f,f.owner); // real separate DB connection, same host epoch; no fake parallel OS
  const [gx,gy]=await Promise.all([Promise.resolve().then(()=>f.claim(x)),Promise.resolve().then(()=>other.admissions.tryClaim(y.taskId,y.turnId))]);
  expect([gx.granted,gy.granted].filter(Boolean)).toHaveLength(1);expect(gx.granted).toBe(true);expect(gy.admission?.reason).toContain('估算');
  expect(other.budget.summary(f.work.id).estimate).toEqual({knownMicros:40,unknown:false,currency:'USD'});expect(f.budget.summary(f.work.id).operations).toHaveLength(1);
  expect(other.admissions.tryClaim(z.taskId,z.turnId).granted).toBe(false);
  // Split/second accepted turn on the same child does not obtain a new parent allowance.
  const more=f.store.acceptTurn({taskId:y.taskId,clientInputId:randomUUID(),text:'Another request for the same parent task',sourceKind:'delegation'}).turn;
  expect(f.admissions.tryClaim(y.taskId,more.turn_id).granted).toBe(false);
  expect(()=>f.budget.savePolicy({...scope,expectedRevisionId:null,policy:{...cap,estimateLimit:{currency:'USD',maxMicros:500}},reason:'old revision'})).toThrow('已变化');
  const run=f.issue(x),actual=f.publish(a.id,{...x,runId:run,bindingId:f.store.run(run)!.binding_id!});
  f.validation(a.id,{...x,runId:run,bindingId:f.store.run(run)!.binding_id!},actual.ref);
  f.finish(a.id,{...x,runId:run,bindingId:f.store.run(run)!.binding_id!});f.store.finishRun(run,x.taskId,'stopped',null);
  f.usage('exact-finished-first','issued-terminal',10);f.budget.settle(gx.admission!.budgetOperationId!,'exact-finished-first');f.admissions.release(x.taskId,x.turnId,'exact-first-drain');
  expect(other.budget.summary(f.work.id).estimate).toEqual({knownMicros:10,unknown:false,currency:'USD'});
  const next=other.admissions.tryClaim(y.taskId,y.turnId);expect(next.granted).toBe(true);expect(next.admission?.id).toBe(gy.admission?.id);
  const runY=f.issue(y);f.usage('controlled-unknown-original','unknown');f.budget.settle(next.admission!.budgetOperationId!,'controlled-unknown-original');
  expect(f.budget.summary(f.work.id).estimate?.unknown).toBe(true);expect(other.admissions.tryClaim(z.taskId,z.turnId).granted).toBe(false);expect(f.admissions.tryClaim(y.taskId,more.turn_id).granted).toBe(false);
  f.store.endTurn(y.turnId,'unknown');f.store.finishRun(runY,y.taskId,'stopped',null);f.admissions.markUnknown(y.taskId,y.turnId,'controlled usage unknown');
  console.info('A067-NEXT-data',JSON.stringify({work:f.work.id,revision:saved.policy.id,attempts:[a.id,b.id,c.id],admissions:[gx.admission?.id,gy.admission?.id,next.admission?.id],separateSQLite:true,sameHost:true,sameParent:f.runId,oneReservationBeforeSettlement:true,after:f.budget.summary(f.work.id).estimate,actualChildRows:true,nativeAndUsage:'synthetic'}));
});
it('DEV09 NEXT A068 A069 actual partial artifact, capped Work, scoped authorization and new explicit budget; unknown original retains old ledger',async()=>{
  const f=admissionFixture(executionFixture({withReview:false,makeDocument:threePlanNext})),scope=f.originScope;
  const cap={maxManagedTurns:1,estimateLimit:null,hardMoneyLimit:null};
  const p=f.budget.savePolicy({...scope,expectedRevisionId:null,policy:cap,reason:'one actual host-managed turn fixture'});
  const a=f.reserve('one'),b=f.reserve('two'),c=f.reserve('three'),x=startChild09(f,pendingChild09(f,a.id,f.author)),y=pendingChild09(f,b.id,f.tester),z=pendingChild09(f,c.id,f.reviewer);
  const art=f.publish(a.id,x.child);f.validation(a.id,x.child,art.ref);expect(f.finish(a.id,x.child).status).toBe('PASS');releaseChild09(f,x,'finished-a');
  const baseline=f.budget.summary(f.work.id);expect(baseline.usedManagedTurns).toBe(1);const stopped=f.claim(y);expect(stopped.granted).toBe(false);expect(stopped.admission?.reason).toContain('次数');
  expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);expect(f.repo.exact(f.runId,art.ref).markdown).toBe(art.markdown);
  const independent=f.makeWork('second-dir'),q=f.pending(independent,f.author),g=f.claim(q);expect(g.granted).toBe(true);const qr=f.issue(q);
  const {createBotControlController}=await import('./control-controller');const rpc=await rpcNext('control',createBotControlController({works:f.works,budget:f.budget,admissions:f.admissions,control:f.control},e=>(e as any).trustedFixture));
  const higher={...scope,expectedRevisionId:p.policy.id,policy:{...cap,maxManagedTurns:2},reason:'explicit authorized additional one turn'};
  expect(()=>rpc('saveBudget',higher,false)).toThrow('可信主界面');expect(()=>rpc('saveBudget',{...higher,projectId:'other'})).toThrow();
  expect(f.budget.current(f.work.id).id).toBe(p.policy.id);expect(f.claim(y).granted).toBe(false);
  const allowed=rpc('saveBudget',higher) as ReturnType<BotBudgetService['savePolicy']>;
  expect(allowed.policy.id).not.toBe(p.policy.id);expect(allowed.usedManagedTurns).toBe(1);expect(allowed.operations[0]).toEqual(baseline.operations[0]);
  const gy=f.claim(y);expect(gy.granted).toBe(true);expect(gy.admission?.id).toBe(stopped.admission?.id);const yr=f.issue(y);
  f.usage('original-y-unknown','unknown');f.budget.settle(gy.admission!.budgetOperationId!,'original-y-unknown');f.store.endTurn(y.turnId,'unknown');f.store.finishRun(yr,y.taskId,'stopped',null);f.admissions.markUnknown(y.taskId,y.turnId,'controlled original native outcome unknown');
  // Raise only the explicit fixture count; original UNKNOWN must not turn
  // into an authorized retry or disappear, and another member can proceed
  // only if its independent admission is legal. Same old key cannot reissue.
  const more=rpc('saveBudget',{...higher,expectedRevisionId:allowed.policy.id,policy:{...cap,maxManagedTurns:3},reason:'explicit extra quota while original pending verification'}) as ReturnType<BotBudgetService['savePolicy']>;
  expect(more.unknownOperations).toBe(1);expect(f.claim(y).granted).toBe(false);expect(f.admissions.activeForMember(f.tester.id)?.state).toBe('unknown');
  expect(f.budget.summary(f.work.id).operations.find(o=>o.id===gy.admission?.budgetOperationId)?.usage?.chargedMicros).toBeNull();
  expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);expect(f.store.run(qr)?.state).toBe('active');
  const third=f.claim(z);expect(third.granted).toBe(true);expect(f.budget.summary(f.work.id).operations).toHaveLength(3);
  expect(f.repo.exact(f.runId,art.ref)).toEqual(art);expect(f.db.prepare('SELECT count(*) FROM bot_budget_revisions WHERE work_id=?').pluck().get(f.work.id)).toBe(3);
  released09(f,q,g,qr,'other-work-safe');released09(f,z,third,null,'third-not-issued-safe');
  console.info('A068-A069-NEXT-data',JSON.stringify({work:f.work.id,originalPartial:art.ref,stopped:stopped.admission,oldPolicy:p.policy.id,explicitPolicy:allowed.policy.id,unknownPolicy:more.policy.id,oldUsage:baseline.operations[0],sameUnknownId:gy.admission?.id,newIndependentAllowed:third.admission?.id,otherWork:independent.id,hardNative:false,providerCalls:0}));
});
function methodsNext(){
 const prepared=fixture({officialMethod:true,methodKeys:['grilling','code-review','how']});
 const picked=['grilling','code-review'].map(key=>{const id=prepared.methodStore!.officialId(key),s=prepared.methodStore!.status(id)!;return {capabilityId:id,packageDigest:s.packageDigest,reason:'Selected for this specific local task '+key};});
 const f=executionFixture({withReview:false,prepared,makeDocument:g=>g.doc([g.task('one',g.author,{methods:picked})])});
 return {...f,picked,unselected:prepared.methodStore!.officialId('how')};
}
async function noNativeRuntimeNext(f:ReturnType<typeof executionFixture>){
 const {BotContextRuntime}=await import('./context-runtime'),runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture-no-qualified-native',pid:process.pid,startedAt:null}});
 const budget=new BotBudgetService(f.works),queue=new DirectoryQueue(f.store),admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,'fixture-no-qualified-native');
 return new BotContextRuntime({store:f.store,runs,actors:f.actors,teams:f.teams,works:f.works,plans:f.plans,attempts:f.attempts,artifacts:f.repo,admissions,officialMethods:f.methodStore});
}
it('DEV09 NEXT A070 A072 exact two complete bound official packages in a single real Task binding; no unselected method or unsupported native admission',async()=>{
 const f=methodsNext(),a=f.reserve('one'),ch=f.childFor(a.id,f.author),runtime=await noNativeRuntimeNext(f),source=f.source(ch),identity=runtime.identity(source),doc=runtime.current(identity);
 expect(f.count('agent_tasks')).toBe(2);expect(f.attempts.listInternal(f.runId)).toHaveLength(1);expect(f.plans.listCurrentNodes({...f.scope,workRunId:f.runId})).toHaveLength(1);
 const actual=[];for(const m of f.picked){const pkg=f.methodStore!.read(m.capabilityId,m.packageDigest,true);expect(pkg.files.length).toBeGreaterThanOrEqual(3);
   for(const file of pkg.files.filter(x=>['SKILL.md','CHECKS.md'].includes(x.name))){
    const ref='method:'+m.capabilityId+':'+m.packageDigest+':'+file.name,raw=runtime.readInput(identity,ref);expect(raw.bytes.equals(file.bytes)).toBe(true);expect(raw.digest).toBe(file.sha256);expect(doc.inputs).toContainEqual({ref,digest:file.sha256,mime:'text/markdown'});actual.push({ref,digest:raw.digest,bytes:raw.bytes.length});
   }
 }
 expect(doc.inputs.filter(x=>x.ref.startsWith('method:'))).toHaveLength(4);expect(doc.markdown).not.toContain(f.unselected);
 expect(()=>runtime.context.readCurrent(identity)).toThrow();expect(()=>runtime.context.beforeEffect(identity,'submit-artifact')).toThrow();
 expect(()=>runtime.contextForLaunch(ch.taskId,{path:'/fixture/native',version:'fixture'})).toThrow('尚未核证');
 console.info('A070-A072-NEXT-data',JSON.stringify({singleTask:ch.taskId,binding:ch.bindingId,attempt:a.id,selected:f.picked,actualHostBytes:actual,excluded:f.unselected,hostOnly:true,nativeACL:false,nativeConsumption:false}));
});
it('DEV09 NEXT A071 frozen plan blocks deleted or drifted support; approved bytes restored then original preflight revalidated; old digest cannot be substituted',()=>{
 const f=fixture({officialMethod:true}),methods=f.methodStore!,id=methods.officialId('grilling'),status=methods.status(id)!,pkg=methods.read(id,status.packageDigest,false);
 const selected={capabilityId:id,packageDigest:status.packageDigest,reason:'Exact method needed'};
 const plan=f.submit(f.doc([f.task('one',f.author,{methods:[selected]})]));expect(plan.state).toBe('validated');
 const check=join(pkg.root,'CHECKS.md'),original=readFileSync(check);expect(hashNext(original)).toBe(status.files['CHECKS.md']);
 rmSync(check);expect(methods.status(id)?.available).toBe(false);const input=f.launchInput(plan),missing=f.replicaLaunch.prepareWork(input);expect(missing.state).toBe('rejected');expect(f.count('bot_work_runs')).toBe(0);
 writeFileSync(check,'changed private fixture');expect(methods.status(id)?.available).toBe(false);expect(()=>methods.read(id,status.packageDigest,true)).toThrow();
 const drift=f.replicaLaunch.prepareWork({...input,clientRequestId:randomUUID(),previousRejectedReceiptId:missing.receipt?.id});expect(drift.state).toBe('rejected');expect(f.count('bot_work_runs')).toBe(0);
 writeFileSync(check,original);chmodSync(check,0o400);expect(methods.status(id)?.available).toBe(true);expect(hashNext(readFileSync(check))).toBe(status.files['CHECKS.md']);expect(()=>methods.read(id,'b'.repeat(64),false)).toThrow('版本不符');
 const restored=f.replicaLaunch.prepareWork({...input,clientRequestId:randomUUID(),previousRejectedReceiptId:drift.receipt?.id});expect(restored.state).toBe('prepared');expect(f.count('bot_work_runs')).toBe(0);
 console.info('A071-NEXT-data',JSON.stringify({id,packageDigest:status.packageDigest,attached:status.files,missing:missing.checks,drift:drift.checks,restored:restored.checks,sourceRestored:true,nativeEffectiveId:null}));
});
it('DEV09 NEXT A073 same binding new turn, frozen method bytes and old receipt gating (host proof only)',async()=>{
 const f=methodsNext(),a=f.reserve('one'),ch=f.childFor(a.id,f.author),runtime=await noNativeRuntimeNext(f),i=runtime.identity(f.source(ch)),doc=runtime.current(i);
 expect(doc.inputs.filter(x=>x.ref.startsWith('method:'))).toHaveLength(4);expect(()=>runtime.context.readCurrent(i)).toThrow();
 f.store.endTurn(ch.turnId,'failed');f.attempts.settleTerminal(a.id);
 const b=f.attempts.reserveReattempt({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},f.input('one'),a.id,'transient-retry'),next=f.childFor(b.id,f.author,ch),fresh=runtime.identity({taskId:next.taskId,runId:next.runId,turnId:next.turnId});
 expect(next.taskId).toBe(ch.taskId);expect(next.bindingId).toBe(ch.bindingId);expect(fresh.turnId).not.toBe(i.turnId);expect(()=>runtime.current(i)).toThrow();
 const now=runtime.current(fresh);for(const ref of doc.inputs.filter(x=>x.ref.startsWith('method:')))expect(now.inputs).toContainEqual(ref);
 expect(()=>runtime.context.beforeEffect(fresh,'submit-artifact')).toThrow();expect(f.db.prepare("SELECT count(*) FROM agent_events WHERE event_type='managed_context.receipt'").pluck().get()).toBe(0);
 console.info('A073-NEXT-data',JSON.stringify({old:i,current:fresh,methods:now.inputs.filter(x=>x.ref.startsWith('method:')),nativeProjectionReopen:false,actualNativeReceipts:0}));
});
it('DEV09 NEXT A074 frozen registered project rule survives same-commit worktree cwd; exact selected methods only; changed original rule blocks context',async()=>{
 const prepared=fixture(),rule=join(prepared.dir,'PROJECT-RULES.md'),body='# Private required project rule\nRetain reviewed source versions.';
 writeFileSync(rule,body);prepared.db.prepare('UPDATE projects SET rules_path=? WHERE id=?').run(rule,'project');
 const f=admissionFixture(executionFixture({withReview:false,prepared,makeDocument:g=>g.doc([g.task('one',g.author,{access:{...g.task('one').access,workspace:'isolated-worktree',paths:[{path:'draft.md',operation:'write'}]}})])}));
 const g=await localGit09(f);await g.call(f.dir,['add','PROJECT-RULES.md']);await g.call(f.dir,['commit','-m','registered fixture rule']);const head=await g.call(f.dir,['rev-parse','HEAD']);
 const git=new g.GitWorkspaces({store:f.store,home:g.home}),a=f.reserve('one'),child=f.childFor(a.id,f.author);
 const result=await git.create({parentTaskId:g.parent,childTaskId:child.taskId,projectId:'project',projectName:'Fixture',title:'private rule worktree',cwd:f.dir,expectedRoot:f.dir,expectedBranch:'fixture-main',baseCommit:head});
 expect(result?.workspace.state).toBe('ready');expect(readFileSync(join(result!.cwd,'PROJECT-RULES.md'),'utf8')).toBe(body);
 // Worktree path is a current, actual private cwd; only the worktree owner
 // record is updated as the actual M14 workspace setup would do.
 f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(result!.cwd,child.taskId);
 const runtime=await noNativeRuntimeNext(f),identity=runtime.identity(f.source(child)),role=runtime.staticRole(identity),snap=f.actors.snapshot(f.runId,f.work.id);
 expect(role.instructions).toContain(body);expect(snap.project.rulesPath).toBe(rule);expect(snap.projectRules?.digest).toBe(hashNext(body));
 expect(runtime.current(identity).inputs.some(x=>x.ref.startsWith('method:'))).toBe(false);
 writeFileSync(rule,'changed private original source');expect(()=>runtime.staticRole(identity)).toThrow('已变化');
 console.info('A074-NEXT-data',JSON.stringify({work:f.work.id,worktree:result!.cwd,head,rule:rule,ruleDigest:hashNext(body),frozen:snap.projectRules,trackedRuleInWorktree:true,nativeToolAuthorizationNotClaimed:true}));
},20000);
it('DEV09 NEXT A075 actual actor revocation invalidates current context and all later artifact effects; unaffected local Work continues',async()=>{
 const f=admissionFixture(executionFixture({withReview:false,makeDocument:twoPlanNext})),a=f.reserve('one'),b=f.reserve('two'),x=startChild09(f,pendingChild09(f,a.id,f.author)),y=startChild09(f,pendingChild09(f,b.id,f.tester)),runtime=await noNativeRuntimeNext(f);
 const ix=runtime.identity(f.source(x.child)),iy=runtime.identity(f.source(y.child));
 const old=runtime.current(ix),other=runtime.current(iy);expect(old.inputs.length).toBeGreaterThan(0);
 const original=f.attempts.row(a.id);f.actors.revoke(x.child.taskId);expect(()=>runtime.current(ix)).toThrow('撤回');
 expect(()=>f.artifacts.submit(f.source(x.child),{attemptId:a.id,clientRequestId:'after-revoke',outputKey:'out',sections:f.sections('generic'),gitCandidate:null})).toThrow('撤回');
 expect(f.attempts.row(a.id)).toEqual(original);expect(runtime.current(iy)).toEqual(other);
 const v=f.publish(b.id,y.child);f.validation(b.id,y.child,v.ref);expect(f.finish(b.id,y.child).status).toBe('PASS');releaseChild09(f,y,'independent-b-safe');
 expect(f.admissions.activeForMember(f.author.id)?.input.turnId).toBe(x.child.turnId);
 f.store.endTurn(x.child.turnId,'unknown');f.store.finishRun(x.child.runId,x.child.taskId,'stopped',null);f.admissions.markUnknown(x.child.taskId,x.child.turnId,'controlled issued result unknown on revocation');
 expect(f.admissions.activeForMember(f.author.id)?.state).toBe('unknown');
 console.info('A075-NEXT-data',JSON.stringify({revokedTask:x.child.taskId,oldAttempt:a.id,oldState:original.state,otherTask:y.child.taskId,unrelatedArtifact:v.ref,oldAdmission:f.admissions.activeForMember(f.author.id),actualNativeProcess:false,actualProjectionACL:false}));
});

// Exact optional official six-role configuration and generic user-created
// team scenarios. Their native actors remain controlled local fixtures.
const inputFromNext=(id:string,artifactType:string,key='out')=>({kind:'output' as const,source:{node:{itemId:id},outputKey:key},artifactType,versionPolicy:'current' as const});
function reviewTaskNext(f:ReturnType<typeof fixture>,id:string,owner:Member,target:string,artifactType:string,extra:Partial<TaskInput>={}){
 return f.task(id,owner,{dependsOn:[{itemId:target}],acceptanceCriteriaIds:[],inputs:[inputFromNext(target,artifactType)],
   outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:[{key:'check',criterionIds:[],expected:'actual independent professional observation'}],...extra});
}
function officialPlanNext(f:ReturnType<typeof fixture>,{primary=true,bugOff=false}:{primary?:boolean;bugOff?:boolean}={}):PlanInput{
 const rules=f.team.ruleRevision.rules.rules,templateRule=(kind:string)=>rules.find(r=>r.when.some(w=>w.kind==='template-kind'&&w.value===kind)&&r.checks[0]?.kind==='review')!;
 const coverageRule=rules.find(r=>r.checks.some(c=>c.kind==='coverage'))!,testRule=rules.find(r=>r.checks.some(c=>c.kind==='test'))!,implRule=templateRule('implementation');
 const ruleCheck=(rule:typeof rules[number],target:string,reviewer:string)=>({binding:{kind:'team-rule' as const,ruleId:rule.id,checkKey:rule.checks[0].key},target:{node:{itemId:target},outputKey:'out'},reviewer:{itemId:reviewer},dimensions:rule.checks[0].dimensions});
 const product=f.member('product'),architect=f.member('architect');
 const design=f.task('design',architect,{outputs:[output('out','design-document',{kind:'design',version:1},'support')]});
 const designReview=reviewTaskNext(f,'design-review',f.reviewer,'design','design-document');
 const cases=f.task('cases',f.tester,{outputs:[output('out','case-list',{kind:'test-cases',version:1},'support')]});
 const coverage=reviewTaskNext(f,'coverage',product,'cases','case-list');
 const impl=f.task('one',f.author,{...(primary?{dependsOn:[{itemId:'design'},{itemId:'design-review'}],inputs:[inputFromNext('design','design-document')]}:{}),
  outputs:[output('out','implementation',{kind:'implementation',version:1})],access:{mode:'write',workspace:'isolated-worktree',policyRef:'fixture-actual-approved-path',paths:[{path:'sample.txt',operation:'write'}]}});
 const implReview=reviewTaskNext(f,'impl-review',f.reviewer,'one','implementation');
 const qa=reviewTaskNext(f,'actual-qa',f.tester,'one','implementation',{dependsOn:[{itemId:'one'},...(bugOff?[]:[{itemId:'impl-review'}]),{itemId:'cases'},{itemId:'coverage'}],
  inputs:[inputFromNext('one','implementation'),inputFromNext('cases','case-list')],outputs:[output('report','qa-report',{kind:'test-report',version:1},'test-evidence')]});
 return f.doc([...(primary?[design,designReview]:[]),cases,coverage,impl,...(bugOff?[]:[implReview]),qa],{checks:[
  ...(primary?[{binding:{kind:'member-review' as const,authorInstanceId:architect.id},target:{node:{itemId:'design'},outputKey:'out'},reviewer:{itemId:'design-review'},dimensions:['技术/工程','业务/规格']}]:[]),
  ruleCheck(coverageRule,'cases','coverage'),...(bugOff?[]:[ruleCheck(implRule,'one','impl-review')]),ruleCheck(testRule,'one','actual-qa')
 ]});
}
it('DEV09 PHASE1 A076 actual official version and license remain recommendation until exact profile offering is available, no silent substitute',()=>{
 const f=fixture({officialTeam:true,typeName:'功能开发'}),seed=f.seed!,methodStore=f.methodStore!;
 expect(seed.templateIds).toHaveLength(6);expect(Object.keys(seed.sourceDigests)).toHaveLength(19);
 const official=f.bots.listTemplates(),recommendation=official.find(t=>t.revision.config.roleKeys.includes('developer'))!.revision.config.model;
 expect(observeBotProfile({configs:()=>[],tools:()=>[],providers:()=>[]},recommendation).ready).toBe(false);
 const selected=f.author.revision.config.model,agents={
   configs:()=>[{id:'profile',name:'Local fixture metadata',toolId:'tool',kind:'codex',source:'provider' as const,providerId:'p',models:['sample','different'],defaultModel:'different',homeVisible:true,isDefault:true,loggedOut:false,nameCustomized:true,order:1,available:true,legacyReason:null}],
   tools:()=>[{id:'tool',kind:'codex',executable:'fixture-native',version:'fixture-version',installed:true,login:'api' as const}],
   providers:()=>[{id:'p',name:'Local metadata',preset:null,endpoints:{responses:'http://127.0.0.1:1'},authType:'bearer' as const,hasKey:false,identityRevision:4,recommended:{},refreshedAt:null,
     models:[{id:'sample',name:'Sample',contextWindow:null,offline:true,availability:{codex:'unavailable' as const,claude:'untested' as const},codex:{reasoningLevels:['high'],defaultReasoning:'high',inputModalities:['text' as const],supportVerbosity:false}}]}]
 };
 const result=observeBotProfile(agents,selected);expect(result.ready).toBe(false);expect(result.reason).toContain('offering');
 expect(f.teams.getMember({projectId:f.team.projectId,teamId:f.team.id,instanceId:f.author.id}).revision.config.model).toEqual(selected);
 const ids=new Set(official.flatMap(v=>v.revision.config.skills.map(s=>s.kind==='catalog'?s.capabilityId:null)));
 expect(ids.size).toBe(27);expect([...ids].every(id=>id!==null&&methodStore.status(id)?.available)).toBe(true);
 expect(f.count('bot_work_runs')).toBe(0);
 console.info('A076-NEXT-data',JSON.stringify({seed,selectedProfile: selected,seedRecommendation:recommendation,unavailableOffering:result,packageIds:[...ids],providerCalls:0}));
});
it('DEV09 PHASE1 A077 A098 official six-role dynamic plan includes actual scoped design/dual review/QA coverage and permits simple work without all six',()=>{
 const f=fixture({officialTeam:true,typeName:'功能开发'}),all=officialPlanNext(f);
 const authorOnly=f.task('one',f.author,{outputs:[output('out','implementation',{kind:'implementation',version:1})],access:{mode:'write',workspace:'isolated-worktree',policyRef:'fixture',paths:[{path:'sample.txt',operation:'write'}]}});
 const missing=f.submit(f.doc([authorOnly]));expect(missing.state).toBe('rejected');expect(missing.diagnostics.map(d=>d.code)).toContain('rule-check-required');
 const missingDesign=f.submit({...all,checks:all.checks.filter(c=>c.binding.kind!=='member-review'),baseRevisionId:missing.id,revisionReason:'negative missing independent design'});
 expect(missingDesign.state).toBe('rejected');expect(missingDesign.diagnostics.map(d=>d.code)).toContain('member-review-required');
 const good=f.submit({...all,baseRevisionId:missingDesign.id,revisionReason:'Exact necessary official checks'});expect(good.diagnostics).toEqual([]);expect(good.state).toBe('validated');const accepted=f.accept(good);expect(accepted.state).toBe('accepted');
 const current=f.plans.listCurrentNodes({...f.scope,workRunId:accepted.run!.id}),frozen=f.actors.snapshot(accepted.run!.id,f.work.id);
 expect(current).toHaveLength(7);expect(frozen.team.allMemberBindings).toHaveLength(6);expect(good.document?.checks).toHaveLength(4);
 expect(current.find(n=>n.nodeKey==='one')?.dependencies).toEqual(expect.arrayContaining(['design','design-review']));
 expect(good.document?.entries.filter(x=>x.kind==='task'&&x.ownerInstanceId===f.author.id)).toHaveLength(1);
 const simple=fixture({officialTeam:true,typeName:'需求分析'}),sp=simple.submit(simple.doc([simple.task('one',simple.member('product'))]));expect(sp.state).toBe('validated');expect(simple.accept(sp).state).toBe('accepted');expect(simple.count('bot_plan_nodes')).toBe(1);
 console.info('A077-A098-NEXT-plan-data',JSON.stringify({actualFrozenMembers:frozen.team.allMemberBindings.map(m=>({id:m.id,roles:m.config.roleKeys})),missingRuleDiagnostics:missing.diagnostics,missingDesign:missingDesign.diagnostics,fullNodes:current.map(n=>({key:n.nodeKey,dependencies:n.dependencies})),checks:good.document?.checks,simpleNodes:simple.count('bot_plan_nodes'),externalNative:false}));
});
it('DEV09 PHASE1 A078 two custom Work types share same actual services and non-Git/readonly artifacts never fake a commit; independent reviewer required',()=>{
 for(const readonly of [false,true]){
  const prepared=fixture({typeName:readonly?'Custom independent read review':'Custom document writing',officialMethod:false}),f=executionFixture({prepared,withReview:true,...(readonly?{makeDocument:g=>g.doc([g.task('one',g.author,{goal:'Read-only independent code evaluation',access:{mode:'enforced-read-only',policyRef:'fixture-approved-read',workspace:'shared-directory',paths:[{path:'source-document.txt',operation:'read'}]}}),reviewTaskNext(g,'review',g.reviewer,'one','document'),g.task('after',g.tester,{dependsOn:[{itemId:'one'}],inputs:[inputFromNext('one','document')]})],{delivery:[{node:{itemId:'after'},outputKey:'out'}],checks:[{binding:{kind:'member-review',authorInstanceId:g.author.id},target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['技术','业务']}]})}:{})}),a=f.reserve('one'),ch=f.childFor(a.id,f.author);
  const file=join(f.dir,'source-document.txt'),body='Private sample original document\n';writeFileSync(file,body);const oldHash=hashNext(readFileSync(file));
  // No actual write to reviewed source. Test contracts use explicit
  // document-only artifact publishing; read-only native enforcement unclaimed.
  const v=f.publish(a.id,ch);expect(v.gitProof).toBeNull();expect(v.markdown).toContain('成果及准确引用');f.validation(a.id,ch,v.ref);expect(f.finish(a.id,ch).status).toBe('WAITING');
  const r=f.reserve('review'),rc=f.childFor(r.id,f.reviewer);expect(rc.taskId).not.toBe(ch.taskId);const report=f.publish(r.id,rc,'report','review');f.validation(r.id,rc,report.ref);
  const gate=f.reviewOutcome(r.id,rc,v.ref,report.ref,'PASS');f.finish(r.id,rc);expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');expect(gate.receipt.verdict).toBe('PASS');
  const next=f.reserve('after'),nc=f.childFor(next.id,f.tester),final=f.publish(next.id,nc);f.validation(next.id,nc,final.ref);f.finish(next.id,nc);expect(f.quality.deliveryReadiness(f.runId).ready).toBe(true);
  expect(f.bots.listWorkTypes().some(t=>t.id===f.type!.id)).toBe(true);expect(f.works.getWork({...f.scope,origin:f.work.origin}).requirement.workTypeId).toBe(f.type!.id);
  expect(hashNext(readFileSync(file))).toBe(oldHash);
  expect(f.db.prepare('SELECT count(*) FROM bot_artifact_versions WHERE git_proof_json IS NOT NULL').pluck().get()).toBe(0);
  console.info('A078-NEXT-data',JSON.stringify({work:f.work.id,type:f.type,actualArtifact:v.ref,actualReview:gate.receipt.id,deliveryReady:true,sourceHash:oldHash,readOnlyContract:f.plans.hostNode(f.runId,'one').node.contract.task.access,nativeProvider:false}));
 }
});
it('DEV09 PHASE1 A079 managed Host catalog requires literal admitted operation, excluded external/deployment action never calls any route; ordinary task catalogue retained',async()=>{
 const f=executionFixture({withReview:false}),{BotHostTools}=await import('./host-tools'),{AGENT_HOST_OPERATIONS}=await import('../applications/agent-host-tools');
 const runtime=await noNativeRuntimeNext(f),calls:string[]=[];
 const delegation={list:()=>[{name:'wy_history'}],call:async(_context:unknown,name:string)=>{calls.push(name);return {fixtureOnly:true};}};
 const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture-no-provider',pid:process.pid,startedAt:null}});
 const tools=new BotHostTools({actors:f.actors,runs,runtime,plans:f.plans,attempts:f.attempts,artifacts:f.artifacts,evidence:f.evidence,quality:f.quality,delegations:delegation as never,memory:{} as never});
 const signal=new AbortController().signal,ctx={run:{taskId:f.actor.taskId,runId:f.actor.runId},signal} as never;
 expect(tools.list(ctx).map(x=>x.name)).not.toContain('wy_delegate');expect(AGENT_HOST_OPERATIONS).not.toContain('wy_work_publish_external');
 await expect(tools.call(ctx,'unapproved_external_fixture_operation',{},signal)).rejects.toThrow('拒绝普通委派');expect(calls).toEqual([]);
 const ordinary=f.live(f.author),oc={run:{taskId:ordinary.taskId,runId:ordinary.runId},signal} as never;expect(f.actors.isManagedTask(ordinary.taskId)).toBe(false);
 expect(tools.list(oc).map(x=>x.name)).toEqual(['wy_history']);await tools.call(oc,'wy_history',{},signal);expect(calls).toEqual(['wy_history']);
 console.info('A079-NEXT-data',JSON.stringify({managed:f.actor.taskId,ordinary:ordinary.taskId,managedList:tools.list(ctx).map(x=>x.name),controlledOrdinaryCalls:calls,externalRequestCount:0,publicHostBoundary:true}));
});
function sameDatabaseSecondWorkNext(f:ReturnType<typeof executionFixture>){
 const work=f.works.createDraft({projectId:f.work.projectId,teamId:f.team.id,origin:f.work.origin,clientRequestId:randomUUID(),directoryId:'dir',requirement:{title:'Distinct local Work',markdown:'Different private scope',workTypeId:null,acceptanceCriteria:f.work.requirement.acceptanceCriteria,attachments:[]}});
 const scope={workId:work.id,projectId:work.projectId,teamId:work.teamId,origin:work.origin},confirmed=f.works.confirmRequirement({...scope,revisionId:work.requirement.id,contentDigest:work.requirement.digest}),leader=f.live(f.leader);
 f.actors.register({projectId:work.projectId,teamId:f.team.id,workId:work.id,instanceId:f.leader.id,instanceRevisionId:f.leader.revision.id,taskId:leader.taskId,context:{phase:'preparation'}});
 const req={revisionId:confirmed.requirement.id,digest:confirmed.requirement.digest};
 const plan=f.plans.submitPlan({taskId:leader.taskId,runId:leader.runId,turnId:leader.turnId},{workId:work.id,clientRequestId:randomUUID(),document:f.doc([f.task('one',f.tester,{inputs:[{kind:'requirement',...req}]})],{requirement:req})});
 expect(plan.state).toBe('validated');const p=f.replicaLaunch.prepareWork({...scope,clientRequestId:randomUUID(),requirementRevisionId:req.revisionId,requirementDigest:req.digest,confirmationId:confirmed.confirmation!.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest},previousRejectedReceiptId:null});
 const accepted=f.replicaLaunch.acceptWork({...scope,clientRequestId:p.clientRequestId,intentDigest:p.intentDigest,prepareId:p.prepareId});expect(accepted.state).toBe('accepted');
 return {work,scope:{projectId:scope.projectId,teamId:scope.teamId,workId:scope.workId,workRunId:accepted.run!.id},leader,accepted};
}
it('DEV09 PHASE1 A080 A081 A085 actual two Work scopes, canonical artifact V1/V2 history, exact attempt receipts, missing bytes and old gate refusal',async()=>{
 const f=executionFixture(),a=f.reserve('one'),author=f.childFor(a.id,f.author),lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
 const second=sameDatabaseSecondWorkNext(f),scope={...f.scope,workRunId:f.runId};
 const {createBotExecutionController}=await import('./execution-controller'),rpc=await rpcNext('execution',createBotExecutionController({plans:f.plans,attempts:f.attempts,artifacts:f.repo,quality:f.quality,results:f.results},e=>(e as any).trustedFixture));
 const h=f.attempts.readHandoff(f.source(author),a.id);expect(h.markdown).toContain('当前任务交接单');expect(hashNext(h.markdown)).toBe(h.content.digest);
 expect(()=>f.artifacts.submit(f.source(author),{attemptId:a.id,clientRequestId:'missing-section',outputKey:'out',sections:{goal:'only goal'},gitCandidate:null})).toThrow('必要段落');
 expect(()=>f.artifacts.submit(f.source(author),{attemptId:a.id,clientRequestId:'unexpected-section',outputKey:'out',sections:{...f.sections('generic'),metadata:'false author'},gitCandidate:null})).toThrow('必要段落');
 const v1=f.publish(a.id,author),objectPath=(v:typeof v1)=>join(f.root,'work-content','objects',botCanonicalDigest(f.repo.owner(f.work.id)),v.content.id);
 const raw1=readFileSync(objectPath(v1));expect(hashNext(raw1)).toBe(v1.ref.digest);expect(v1.markdown).toBe(raw1.toString('utf8'));
 f.store.upsertItem({taskId:author.taskId,runId:author.runId,turnId:author.turnId,nativeKey:'v1-source',type:'assistant_message',payload:{text:'Original local V1 history'},terminalState:'completed'});
 f.validation(a.id,author,v1.ref);f.finish(a.id,author);
 const r=f.reserve('review'),reviewer=f.childFor(r.id,f.reviewer),report=f.publish(r.id,reviewer,'report','review');f.validation(r.id,reviewer,report.ref);const oldReview=f.reviewOutcome(r.id,reviewer,v1.ref,report.ref,'FAIL');f.finish(r.id,reviewer);
 expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');
 const redo=f.attempts.reserveReattempt(lead,f.input('one','Current exact version rework'),a.id,'business-rework'),author2=f.childFor(redo.id,f.author,author);
 const v2=f.artifacts.submit(f.source(author2),{attemptId:redo.id,clientRequestId:'version-two',outputKey:'out',sections:{...f.sections('generic'),result:'Actual changed synthetic result'},gitCandidate:null});
 expect(v2.ref.ordinal).toBe(2);expect(v2.artifactId).toBe(v1.artifactId);expect(v2.content.id).not.toBe(v1.content.id);expect(hashNext(readFileSync(objectPath(v1)))).toBe(v1.ref.digest);
 expect(v2.source.taskId).toBe(author.taskId);expect(v2.source.turnId).not.toBe(author.turnId);expect(f.repo.exact(f.runId,v1.ref).current).toBe(false);
 expect(()=>f.repo.exact(f.runId,v1.ref,true)).toThrow();f.validation(redo.id,author2,v2.ref);f.finish(redo.id,author2);
 const rev2=f.attempts.reserveReattempt(lead,f.input('review','Review exact V2'),r.id,'business-rework'),reviewer2=f.childFor(rev2.id,f.reviewer,reviewer),rp2=f.publish(rev2.id,reviewer2,'report','review');
 f.validation(rev2.id,reviewer2,rp2.ref);expect(()=>f.quality.submitReview(f.source(reviewer2),{...oldReview.input,attemptId:rev2.id,report:rp2.ref})).toThrow();
 const pass=f.reviewOutcome(rev2.id,reviewer2,v2.ref,rp2.ref,'PASS');f.finish(rev2.id,reviewer2);
 expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');
 expect(rpc('artifactHistory',{scope,artifactId:v1.artifactId})).toMatchObject([{ref:v2.ref,current:true},{ref:v1.ref,current:false}]);
 expect(rpc('artifactQuality',{scope,ref:v1.ref})).toMatchObject({state:'STALE',historicalReviews:expect.arrayContaining([expect.objectContaining({id:oldReview.receipt.id})])});
 expect(rpc('artifactQuality',{scope,ref:v2.ref})).toMatchObject({state:'PASS',gates:expect.arrayContaining([expect.objectContaining({receiptId:pass.receipt.id})])});
 expect(rpc('handoff',{scope,attemptId:a.id})).toEqual(h);
 expect(rpc('attemptTimeline',{scope,attemptId:a.id})).toMatchObject({turnId:author.turnId,items:expect.arrayContaining([expect.objectContaining({text:expect.stringContaining('Original local V1 history')})])});
 const attempts=rpc('attempts',scope) as ReturnType<BotAttemptService['listInternal']>;expect(attempts.filter(t=>t.nodeKey==='one').map(t=>t.actual.taskId)).toEqual([author.taskId,author.taskId]);
 expect(rpc('attempts',second.scope)).toEqual([]);expect(rpc('artifacts',second.scope)).toEqual([]);expect(()=>rpc('artifact',{scope:second.scope,ref:v1.ref})).toThrow('不属于');
 expect(()=>rpc('artifact',{scope,ref:v1.ref},false)).toThrow('可信主界面');
 const w2=f.works.getWork({projectId:second.scope.projectId,teamId:second.scope.teamId,workId:second.scope.workId,origin:second.work.origin});expect(w2.id).toBe(second.work.id);
 // Actual corruption of ONLY current private test file blocks dependent
 // publication; restoration preserves original frozen byte digest.
 const v2bytes=readFileSync(objectPath(v2));writeFileSync(objectPath(v2),'damaged private current data');expect(()=>f.repo.exact(f.runId,v2.ref)).toThrow();
 expect(()=>f.reserve('after')).toThrow();writeFileSync(objectPath(v2),v2bytes);expect(f.repo.exact(f.runId,v2.ref).ref).toEqual(v2.ref);expect(f.reserve('after').inputs.some(i=>i.kind==='artifact'&&i.artifact.versionId===v2.ref.versionId)).toBe(true);
 console.info('A080-A081-A085-NEXT-data',JSON.stringify({workOne:f.runId,workTwo:second.scope.workRunId,originalAttempt:a.id,reworkAttempt:redo.id,sourceTask:author.taskId,turns:[author.turnId,author2.turnId],v1:v1.ref,v2:v2.ref,oldReview:oldReview.receipt.id,newReview:pass.receipt.id,oldRawSha:hashNext(raw1),actualPrivateWorkFile:true,packagedUI:false,nativeACL:false}));
});
it('DEV09 PHASE1 A084 actual preparation and accepted plan share one Work content owner and exact handoff; independent roots never read same object',()=>{
 const f=fixture({unconfirmed:true}),owner={kind:'work' as const,id:f.work.id,projectId:f.work.projectId},content=new BotContentStore(f.db,join(f.root,'work-content'),()=>timestamp);
 const before=f.works.getWork(f.originScope);expect(before.state).toBe('draft');expect(before.run).toBeNull();expect(f.count('bot_work_runs')).toBe(0);
 expect(content.read(owner,'requirement',before.requirement.content).toString()).toBe(before.requirement.markdown);
 const rejected=f.submit(f.doc());expect(rejected.state).toBe('rejected');expect(f.count('bot_plan_nodes')).toBe(0);
 const confirmed=f.works.confirmRequirement({...f.originScope,revisionId:before.requirement.id,contentDigest:before.requirement.digest});
 const valid=f.submit(f.doc(undefined,{baseRevisionId:rejected.id,revisionReason:'Exact locally confirmed requirement'}));expect(valid.state).toBe('validated');
 const p=f.replicaLaunch.prepareWork({...f.originScope,clientRequestId:randomUUID(),requirementRevisionId:confirmed.requirement.id,requirementDigest:confirmed.requirement.digest,confirmationId:confirmed.confirmation!.id,selectedRoles:[],plan:{id:valid.id,digest:valid.digest},previousRejectedReceiptId:null});
 const accept=f.replicaLaunch.acceptWork({...f.originScope,clientRequestId:p.clientRequestId,intentDigest:p.intentDigest,prepareId:p.prepareId});expect(accept.state).toBe('accepted');const run=accept.run!.id;
 expect(f.actors.resolve(f.source)).toMatchObject({workId:f.work.id,phase:'accepted',taskId:f.actor.taskId});
 f.db.prepare("UPDATE bot_work_runs SET state='running' WHERE id=?").run(run); // controlled service state only
 const repo=new BotArtifactRepository(f.db,content,f.plans),attempts=new BotAttemptService(f.works,f.actors,f.plans,content,repo,undefined,()=>timestamp,f.store),node=f.plans.hostNode(run,'one').node;
 const handoff=attempts.reserve(f.source,{workRunId:run,node:node.contract.ref,contractDigest:node.row.contract_digest,instruction:'Read current authorized material only'});
 const reqPath=join(f.root,'work-content','objects',botCanonicalDigest(owner),before.requirement.content.id),handoffPath=join(f.root,'work-content','objects',botCanonicalDigest(owner),handoff.handoff.content.id);
 expect(hashNext(readFileSync(reqPath))).toBe(before.requirement.content.digest);expect(hashNext(readFileSync(handoffPath))).toBe(handoff.handoff.content.digest);
 const w2=f.works.createDraft({projectId:'project',teamId:f.team.id,origin:f.work.origin,clientRequestId:randomUUID(),directoryId:'dir',requirement:{title:'Same project independent Work',markdown:'Other',workTypeId:null,attachments:[]}});
 const w3=f.works.createDraft({projectId:'other',teamId:f.other.id,origin:{kind:'group',groupId:f.other.groupId},clientRequestId:randomUUID(),directoryId:null,requirement:{title:'Different project independent Work',markdown:'More',workTypeId:null,attachments:[]}});
 expect(()=>content.read({kind:'work',id:w2.id,projectId:w2.projectId},'handoff',handoff.handoff.content)).toThrow();
 expect(()=>content.read({kind:'work',id:w3.id,projectId:w3.projectId},'requirement',before.requirement.content)).toThrow();
 expect(f.count('bot_work_runs')).toBe(1);expect(f.count('bot_plan_nodes')).toBe(1);
 console.info('A084-NEXT-data',JSON.stringify({work:f.work.id,preparationTask:f.actor.taskId,formalRun:run,originalRequirement:before.requirement.id,requirementPath:reqPath,handoffPath,handoff:handoff.handoff.content,independentRoots:[w2.id,w3.id],formalPrepareNative:false,actualTypedHandoff:true}));
});

// DEV09 phase2 local file/recovery and common-context acceptance. No real
// native ACL, compaction, OS sandbox or provider used.
it('DEV09 PHASE2 A086 independent author artifacts and exact reviewer handoff, private Work object isolation; actor/digest checks before DB commits',()=>{
 const f=executionFixture({withReview:true,makeDocument:g=>{
   const one=g.task('one'),two=g.task('two',g.tester),r=reviewTaskNext(g,'review',g.reviewer,'one','document');
   return g.doc([one,two,r],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'}],checks:[{binding:{kind:'member-review',authorInstanceId:g.author.id},target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['技术','业务']}]});}});
 const a=f.reserve('one'),b=f.reserve('two'),author=f.childFor(a.id,f.author),other=f.childFor(b.id,f.tester);
 const x=f.publish(a.id,author),y=f.publish(b.id,other);expect(x.ref.digest).not.toBe(y.ref.digest);expect(x.content.id).not.toBe(y.content.id);
 expect(()=>f.artifacts.submit(f.source(other),{attemptId:a.id,clientRequestId:'foreign-author',outputKey:'out',sections:f.sections('generic'),gitCandidate:null})).toThrow();
 expect(f.repo.exact(f.runId,x.ref)).toEqual(x);expect(f.repo.exact(f.runId,y.ref)).toEqual(y);
 f.validation(a.id,author,x.ref);f.finish(a.id,author);const r=f.reserve('review'),reviewer=f.childFor(r.id,f.reviewer);
 expect(r.inputs.some(i=>i.kind==='artifact'&&i.artifact.digest===x.ref.digest)).toBe(true);expect(r.inputs.some(i=>i.kind==='artifact'&&i.artifact.digest===y.ref.digest)).toBe(false);
 const report=f.publish(r.id,reviewer,'report','review');expect(report.authorId).toBe(f.reviewer.id);
 expect(()=>f.artifacts.submit(f.source(reviewer),{attemptId:a.id,clientRequestId:'wrong-author',outputKey:'out',sections:f.sections('generic'),gitCandidate:null})).toThrow();
 const second=f.works.createDraft({projectId:'project',teamId:f.team.id,origin:f.work.origin,clientRequestId:randomUUID(),directoryId:'dir',requirement:{title:'Independent object owner',markdown:'Different private Work',workTypeId:null,attachments:[]}});
 expect(()=>f.content.read({kind:'work',id:second.id,projectId:second.projectId},'artifact',x.content)).toThrow();
 f.actors.revoke(reviewer.taskId);expect(()=>f.attempts.readHandoff(f.source(reviewer),r.id)).toThrow('撤回');
 f.validation(b.id,other,y.ref);expect(f.finish(b.id,other).status).toBe('PASS');
 expect(f.repo.exact(f.runId,x.ref).ref).toEqual(x.ref);expect(f.repo.exact(f.runId,y.ref).ref).toEqual(y.ref);
 console.info('A086-NEXT-data',JSON.stringify({authorOne:x.ref,authorTwo:y.ref,reviewerArtifact:report.ref,reviewInputs:r.inputs,otherWork:second.id,actualHostIsolation:true,actualOSAcl:false}));
});
it('DEV09 PHASE2 A087 actual file prepare before register, precommit abort, original same-key replay, reopen and missing committed file recovery',()=>{
 const f=executionFixture({withReview:false}),owner=f.repo.owner(f.work.id),p= f.content.prepare(owner,[{kind:'artifact',bytes:Buffer.from('private unregistered stage sample')}]);
 const file=(ref:{id:string})=>join(f.root,'work-content','objects',botCanonicalDigest(owner),ref.id);
 expect(existsSync(file(p.objects[0].ref))).toBe(true);expect(f.db.prepare('SELECT state FROM bot_content_operations WHERE id=?').pluck().get(p.operationId)).toBe('prepared');expect(()=>f.content.read(owner,'artifact',p.objects[0].ref)).toThrow('提交');
 const reopenedDb=new Database(join(f.root,'state.sqlite'));dbs.push(reopenedDb);reopenedDb.pragma('foreign_keys=ON');
 const content=new BotContentStore(reopenedDb,join(f.root,'work-content'),()=>timestamp);
 expect(()=>content.read(owner,'artifact',p.objects[0].ref)).toThrow('提交');expect(content.recoverAborted(['work'])).toEqual([]);expect(existsSync(file(p.objects[0].ref))).toBe(true);
 content.abort(p.operationId);expect(existsSync(file(p.objects[0].ref))).toBe(false);expect(reopenedDb.prepare('SELECT state FROM bot_content_operations WHERE id=?').pluck().get(p.operationId)).toBe('aborted');
 const a=f.reserve('one'),ch=f.childFor(a.id,f.author),params={attemptId:a.id,clientRequestId:'artifact-original-private-key',outputKey:'out',sections:f.sections('generic'),gitCandidate:null};
 f.db.exec("CREATE TRIGGER fixture_artifact_before_commit BEFORE INSERT ON bot_artifact_versions BEGIN SELECT RAISE(ABORT,'private controlled metadata transaction failure'); END");
 expect(()=>f.artifacts.submit(f.source(ch),params)).toThrow('private controlled metadata');expect(f.repo.listCurrent(f.runId)).toEqual([]);
 expect(f.db.prepare("SELECT count(*) FROM bot_content_operations WHERE owner_id=? AND state='aborted'").pluck().get(f.work.id)).toBeGreaterThanOrEqual(2);
 f.db.exec('DROP TRIGGER fixture_artifact_before_commit');
 let art!:ReturnType<BotArtifactService['submit']>;
 expect(()=>{art=f.artifacts.submit(f.source(ch),params);throw Error('controlled local response lost after commit');}).toThrow('response lost');
 expect(f.artifacts.submit(f.source(ch),params)).toEqual(art);expect(()=>f.artifacts.submit(f.source(ch),{...params,sections:{...params.sections,result:'different intent'}})).toThrow('异意图');
 expect(f.repo.history(f.runId,art.artifactId)).toHaveLength(1);expect(content.read(owner,'artifact',art.content)).toEqual(readFileSync(file(art.content)));
 const raw=readFileSync(file(art.content));rmSync(file(art.content));expect(()=>content.read(owner,'artifact',art.content)).toThrow();expect(()=>f.repo.exact(f.runId,art.ref)).toThrow();
 expect(f.db.prepare('SELECT count(*) FROM bot_artifact_versions WHERE id=?').pluck().get(art.ref.versionId)).toBe(1);
 writeFileSync(file(art.content),raw);expect(hashNext(content.read(owner,'artifact',art.content))).toBe(art.ref.digest);expect(f.repo.exact(f.runId,art.ref)).toEqual(art);
 console.info('A087-NEXT-data',JSON.stringify({prepared:p,preCommitFaultRetained:true,committed:art.ref,rawSha:hashNext(raw),originalKey:params.clientRequestId,dbReopen:true,sameKeyOne:true,actualOSCrash:false}));
});
it('DEV09 PHASE2 A088 A093 old accepted Work role stays frozen across live member update; current new Work role differs and neither grants missing native admission',async()=>{
 const f=executionFixture({withReview:false}),runtime=await noNativeRuntimeNext(f),identity=runtime.identity({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId}),old=runtime.staticRole(identity),oldDoc=runtime.current(identity);
 expect(old.instructions).toContain(f.leader.revision.config.soul);expect(old.instructions).toContain('wy_work_context');expect(old.instructions).not.toContain(f.work.requirement.markdown);
 const changed=f.teams.updateMember({projectId:f.work.projectId,teamId:f.team.id,instanceId:f.leader.id,expectedRevisionId:f.leader.revision.id,config:{...f.leader.revision.config,soul:'New local role only'},review:f.leader.revision.review});
 expect(changed.revision.id).not.toBe(f.leader.revision.id);expect(runtime.staticRole(identity)).toEqual(old);expect(f.actors.snapshot(f.runId,f.work.id).team.allMemberBindings.find(m=>m.id===f.leader.id)?.revisionId).toBe(f.leader.revision.id);
 const w=f.works.createDraft({projectId:'project',teamId:f.team.id,origin:f.work.origin,clientRequestId:randomUUID(),directoryId:'dir',requirement:{title:'New independent Work',markdown:'New separate h2 fixture',workTypeId:null,attachments:[]}}),leader=f.live(changed);
 f.actors.register({projectId:w.projectId,teamId:w.teamId,workId:w.id,instanceId:changed.id,instanceRevisionId:changed.revision.id,taskId:leader.taskId,context:{phase:'preparation'}});
 const i2=runtime.identity({taskId:leader.taskId,runId:leader.runId,turnId:leader.turnId}),fresh=runtime.staticRole(i2),doc2=runtime.current(i2);
 expect(fresh.instructions).toContain('New local role only');expect(fresh.roleBundleDigest).not.toBe(old.roleBundleDigest);expect(fresh.instructions).not.toContain(w.requirement.markdown);
 expect(doc2.digest).not.toBe(oldDoc.digest);expect(runtime.current(identity)).toEqual(oldDoc);expect(()=>runtime.context.readCurrent(i2)).toThrow();expect(()=>runtime.context.beforeEffect(identity,'submit-plan')).toThrow();
 f.actors.revoke(f.actor.taskId);expect(()=>runtime.current(identity)).toThrow();expect(runtime.staticRole(i2)).toEqual(fresh);
 console.info('A088-A093-NEXT-data',JSON.stringify({oldWork:f.work.id,newWork:w.id,oldRole:old.roleBundleDigest,newRole:fresh.roleBundleDigest,oldDoc:oldDoc.digest,newDoc:doc2.digest,oldNativeIdentity:identity,newNativeIdentity:i2,realNativeCompact:false,freezeActualSQLite:true}));
});

type FNext=ReturnType<typeof executionFixture>;
type CNext=ReturnType<FNext['childFor']>;
type ANext=ReturnType<FNext['reserve']>;
type AVNext=ReturnType<BotArtifactService['submit']>;
const leadNext=(f:FNext)=>({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId});
function docNext(f:FNext,a:ANext,ch:CNext,kind:Parameters<typeof markdownTemplate>[0],key='out',value?:string){
 const sections=f.sections(kind);if(value)sections[markdownTemplate(kind).sections[0][0]]=value;
 return f.artifacts.submit(f.source(ch),{attemptId:a.id,clientRequestId:'exact-output-original',outputKey:key,sections,gitCandidate:null});
}
function checkNext(f:FNext,node:string){return f.checked.document!.checks.find(c=>c.reviewer.itemId===node)!;}
function reviewNext(f:FNext,a:ANext,ch:CNext,target:AVNext,node:string,states?:('PASS'|'FAIL'|'BLOCKED')[]){
 const check=checkNext(f,node);expect(check).toBeTruthy();
 const binding=check.binding,kind=binding.kind==='team-rule'?f.actors.snapshot(f.runId,f.work.id).team.ruleRevision.rules.rules.find(r=>r.id===binding.ruleId)!.checks.find(c=>c.key===binding.checkKey)!.kind:'review';
 const report=docNext(f,a,ch,kind==='test'?'test-report':'review','report'),verdicts=states??check.dimensions.map(()=> 'PASS' as const);
 f.validation(a.id,ch,report.ref);
 const evidence=f.record(a.id,ch,check.dimensions.map((name,i)=>({kind:kind==='test'?'actual-test':'review-observation',key:name,status:verdicts[i]==='PASS'?'pass':verdicts[i]==='FAIL'?'fail':'blocked',target:target.ref,changeFact:null,detail:'Controlled actual observation for exact local version '+target.ref.digest})));
 const input={attemptId:a.id,clientRequestId:'exact-independent-review',target:target.ref,binding,report:report.ref,dimensions:check.dimensions.map((name,i)=>({name,verdict:verdicts[i],evidenceIds:[evidence.id],findings:verdicts[i]==='FAIL'?[{id:'LOCAL-ISSUE',location:'sample.txt / exact current version',description:'Known local result did not satisfy exact criterion'}]:[]}))};
 return {report,evidence,input,submit:()=>f.quality.submitReview(f.source(ch),input)};
}
async function gitFixtureNext(f:FNext,original='BAD\n'){
 const {GitWorkspaces,runWorkspaceCommand}=await import('../agent/git-workspaces'),{execFileSync}=await import('node:child_process');
 const command=async(cwd:string,args:string[])=>{const x=await runWorkspaceCommand(cwd,'git',args,10000);if(x.code!==0)throw Error('private real git: '+x.stderr);return x.stdout.trim();};
 await command(f.dir,['init','-b','local-main']);await command(f.dir,['config','user.name','Private Fixture']);await command(f.dir,['config','user.email','fixture@example.invalid']);
 writeFileSync(join(f.dir,'sample.txt'),original);await command(f.dir,['add','sample.txt']);await command(f.dir,['commit','-m','private baseline']);const base=await command(f.dir,['rev-parse','HEAD']);
 const home=join(f.root,'git-test-home');mkdirSync(home); const git=new GitWorkspaces({store:f.store,home});
 async function workspace(ch:CNext){
  const result=await git.create({parentTaskId:f.actor.taskId,childTaskId:ch.taskId,projectId:f.work.projectId,projectName:'Fixture',title:'local actual implementation',cwd:f.dir,expectedRoot:f.dir,expectedBranch:'local-main',baseCommit:base});
  if(!result||result.workspace.state!=='ready')throw Error('local worktree not ready');f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(result.cwd,ch.taskId);return result;
 }
 type W=Awaited<ReturnType<typeof workspace>>;
 const oracle=async(cwd:string)=>{const result=await runWorkspaceCommand(cwd,'node',['-e','const s=require("node:fs").readFileSync("sample.txt","utf8"); process.stdout.write(JSON.stringify({actual:s,expected:"GOOD\\n",pass:s==="GOOD\\n"})); process.exitCode=s==="GOOD\\n"?0:1;'],10000);return result;};
 async function publish(a:ANext,ch:CNext,w:W,value:string){
  writeFileSync(join(w.cwd,'sample.txt'),value);await command(w.cwd,['add','sample.txt']);
  await command(w.cwd,['-c','user.name=Private Fixture','-c','user.email=fixture@example.invalid','commit','-m','actual local candidate '+a.id]);
  const candidate=await command(w.cwd,['rev-parse','HEAD']),diff=await command(w.cwd,['diff','--name-only',base,candidate]),real={workspaceId:w.workspace.workspace_id,commitSha:candidate};
  expect(diff).toBe('sample.txt');
  const actualAuthority={verifyGit:(actor:any,row:any,request:any)=>{
    if(actor.taskId!==ch.taskId||row.agent_task_id!==ch.taskId||request.workspaceId!==w.workspace.workspace_id||!w.cwd.startsWith(f.root+'/'))throw Error('private controlled Git authority exact owner mismatch');
    const current=execFileSync('git',['-C',w.cwd,'rev-parse','HEAD'],{encoding:'utf8'}).trim();if(current!==request.commitSha)throw Error('private Git current mismatch');
    return {workspaceId:request.workspaceId,commitSha:current,baseCommit:base,actualReceiptId:'local-git-'+current,receiptDigest:hashNext(current+base+diff)};
  }};
  const service=new BotArtifactService(f.attempts,f.repo,actualAuthority,()=>timestamp);
  const payload={attemptId:a.id,clientRequestId:'implementation-current',outputKey:'out',sections:{...f.sections('implementation'),changes:'Actual private Git diff '+diff,baseline:'Base '+base+' current '+candidate},gitCandidate:real};
  // Default production service without a real adapter is deliberately fail
  // closed. Positive below uses documented local exact Git adapter only.
  expect(()=>f.artifacts.submit(f.source(ch),payload)).toThrow('真实 Git');
  const artifact=service.submit(f.source(ch),payload);expect(artifact.gitProof?.commitSha).toBe(candidate);expect(await command(f.dir,['rev-parse','HEAD'])).toBe(base);
  const authorRaw=await runWorkspaceCommand(w.cwd,'node',['-e','const s=require("node:fs").readFileSync("sample.txt","utf8"); const pass=s.length>0&&s.endsWith("\\n"); process.stdout.write(JSON.stringify({nonempty:s.length>0,terminated:s.endsWith("\\n"),pass}));process.exitCode=pass?0:1;'],10000);expect(authorRaw.code).toBe(0);
  f.record(a.id,ch,[{kind:'author-self-test',key:'actual-format-self-test',status:'pass',target:artifact.ref,changeFact:null,detail:JSON.stringify(authorRaw)}]);
  return {artifact,candidate,diff,raw:await oracle(w.cwd),authorRaw};
 }
 return {base,command,workspace,oracle,publish};
}
function changeNext(f:FNext,a:ANext,ch:CNext,target:AVNext,kinds:('new'|'update'|'ordinary-bug-reproduction'|'ordinary-bug-restoration'|'ordinary-bug-bounded-diff'|'ordinary-bug-author-self-test')[],detail:string){
 return f.record(a.id,ch,kinds.map(kind=>({kind:'change-fact',key:kind,status:'pass',target:target.ref,changeFact:kind,detail})));
}
const bugFactsNext=['ordinary-bug-reproduction','ordinary-bug-restoration','ordinary-bug-bounded-diff','ordinary-bug-author-self-test'] as const;
function officialExecutionNext({primary=true,bug=false,on=false,noCoverage=false}:{primary?:boolean;bug?:boolean;on?:boolean;noCoverage?:boolean}={}){
 const prepared=fixture({officialTeam:true,typeName:bug?'普通 Bug 修复':'功能开发'});
 if(on){
   const t=prepared.teams.getTeam({projectId:'project',teamId:prepared.team.id});
   prepared.teams.saveRules({projectId:t.projectId,teamId:t.id,expectedTeamRevision:t.configRevision,expectedRuleRevisionId:t.ruleRevision.id,rules:{...t.ruleRevision.rules,ordinaryBugReview:{kind:'required',reviewerInstanceId:prepared.reviewer.id}}});
   prepared.team=prepared.teams.getTeam({projectId:'project',teamId:t.id});
 }
 const make=(g:ReturnType<typeof fixture>)=>{
   const plan=officialPlanNext(g,{primary,bugOff:bug&&!on});
   if(on){
     plan.checks=plan.checks.map(c=>c.reviewer.itemId==='impl-review'?{...c,binding:{kind:'ordinary-bug-review' as const,reviewerInstanceId:g.reviewer.id}}:c);
   }
   if(noCoverage){
     plan.entries=plan.entries.filter(e=>!['cases','coverage'].includes(e.id)).map(e=>e.kind==='task'&&e.id==='actual-qa'?{...e,dependsOn:e.dependsOn.filter(d=>!['cases','coverage'].includes(d.itemId)),inputs:e.inputs.filter(i=>i.kind!=='output'||i.source.node.itemId!=='cases')}:e);
     plan.checks=plan.checks.filter(c=>c.reviewer.itemId!=='coverage');
   }
   return plan;
 };
 return executionFixture({withReview:false,prepared,makeDocument:make});
}
function casesAndCoverageNext(f:FNext){
 const a=f.reserve('cases'),qa=f.childFor(a.id,f.tester),cases=docNext(f,a,qa,'test-cases');
 f.validation(a.id,qa,cases.ref);expect(f.finish(a.id,qa).status).toBe('WAITING');
 const b=f.reserve('coverage'),product=f.childFor(b.id,f.member('product')),r=reviewNext(f,b,product,cases,'coverage');
 expect(()=>f.quality.submitReview(f.source(product),{...r.input,target:{...cases.ref,versionId:randomUUID()}})).toThrow('版本');
 const receipt=r.submit();expect(receipt.verdict).toBe('PASS');f.finish(b.id,product);expect(f.quality.refreshNode(f.runId,'cases').status).toBe('PASS');return {a,qa,cases,receipt,product};
}
function designGateNext(f:FNext){
 const a=f.reserve('design'),d=f.childFor(a.id,f.member('architect')),art=docNext(f,a,d,'design');
 f.validation(a.id,d,art.ref);expect(f.finish(a.id,d).status).toBe('WAITING');expect(()=>f.reserve('one')).toThrow('前置');
 const rr=f.reserve('design-review'),ch=f.childFor(rr.id,f.reviewer),r=reviewNext(f,rr,ch,art,'design-review');
 expect(()=>f.quality.submitReview(f.source(ch),{...r.input,dimensions:r.input.dimensions.slice(0,1)})).toThrow('维度');
 const receipt=r.submit();f.finish(rr.id,ch);expect(f.quality.refreshNode(f.runId,'design').status).toBe('PASS');return {art,receipt,ch,attempt:rr.id};
}
async function completeQaNext(f:FNext,target:AVNext,oracle:()=>Promise<any>,authorEvidenceId:string){
 const a=f.reserve('actual-qa'),qa=f.childFor(a.id,f.tester);const currentRaw=await oracle();expect(currentRaw.code).toBe(0);const r=reviewNext(f,a,qa,target,'actual-qa');
 expect(()=>f.quality.submitReview(f.source(qa),{...r.input,dimensions:r.input.dimensions.map(d=>({...d,evidenceIds:[authorEvidenceId]}))})).toThrow();
 // Model transport evidence below is controlled, but the independent Node
 // command raw exit result is from the actual private worktree.
 f.store.upsertItem({taskId:qa.taskId,runId:qa.runId,turnId:qa.turnId,nativeKey:'qa-raw-exec',type:'command_execution',payload:{command:'node actual private sample behavior check',exitCode:currentRaw.code,output:currentRaw.stdout},terminalState:'completed'});
 const receipt=r.submit();f.finish(a.id,qa);expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');expect(f.quality.deliveryReadiness(f.runId).ready).toBe(true);return {qa,receipt,raw:currentRaw};
}
it('DEV09 PHASE2 A077 A098 A099 actual official design gate, product case coverage, two independent engineering/business review versions, and QA current local Git behavior',async()=>{
 const f=officialExecutionNext(),design=designGateNext(f),cases=casesAndCoverageNext(f),first=f.reserve('one'),author=f.childFor(first.id,f.author),git=await gitFixtureNext(f),w=await git.workspace(author);
 const v1=await git.publish(first,author,w,'NOT YET GOOD\n');expect(v1.raw.code).toBe(1);
 const changed=changeNext(f,first,author,v1.artifact,['new'],'Actual local Git feature change '+v1.candidate);f.validation(first.id,author,v1.artifact.ref);expect(f.finish(first.id,author).status).toBe('WAITING');
 expect(()=>f.reserve('actual-qa')).toThrow('前置');
 const review=f.reserve('impl-review'),reviewer=f.childFor(review.id,f.reviewer),r=reviewNext(f,review,reviewer,v1.artifact,'impl-review',['PASS','FAIL']);
 expect(()=>f.quality.submitReview(f.source(reviewer),{...r.input,dimensions:r.input.dimensions.slice(0,1)})).toThrow('维度');
 const fail=r.submit();expect(fail.verdict).toBe('FAIL');f.finish(review.id,reviewer);expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');expect(()=>f.reserve('actual-qa')).toThrow('前置');
 const next=f.attempts.reserveReattempt(leadNext(f),f.input('one','Current actual failure rework'),first.id,'business-rework'),author2=f.childFor(next.id,f.author,author),v2=await git.publish(next,author2,w,'GOOD\n');
 expect(v2.raw.code).toBe(0);expect(author2.taskId).toBe(author.taskId);expect(v2.artifact.ref.ordinal).toBe(2);expect(v2.candidate).not.toBe(v1.candidate);
 const authorEvidence=changeNext(f,next,author2,v2.artifact,['new'],'Actual same task revised local candidate '+v2.candidate);
 f.validation(next.id,author2,v2.artifact.ref);f.finish(next.id,author2);expect(()=>f.reserve('actual-qa')).toThrow('前置');
 const rev2=f.attempts.reserveReattempt(leadNext(f),f.input('impl-review','Exact revised artifact'),review.id,'business-rework'),reviewer2=f.childFor(rev2.id,f.reviewer,reviewer),r2=reviewNext(f,rev2,reviewer2,v2.artifact,'impl-review');
 expect(reviewer2.taskId).toBe(reviewer.taskId);expect(reviewer2.taskId).not.toBe(author.taskId);expect(()=>f.quality.submitReview(f.source(reviewer2),{...r2.input,target:v1.artifact.ref})).toThrow();const ok=r2.submit();f.finish(rev2.id,reviewer2);
 const qa=await completeQaNext(f,v2.artifact,()=>git.oracle(w.cwd),authorEvidence.id);
 expect(new Set([f.author.id,f.reviewer.id,f.tester.id]).size).toBe(3);expect(f.repo.history(f.runId,v1.artifact.artifactId).map(x=>x.ref)).toEqual([v2.artifact.ref,v1.artifact.ref]);
 expect(await git.command(f.dir,['rev-parse','HEAD'])).toBe(git.base);
 console.info('A077-A098-A099-NEXT-data',JSON.stringify({work:f.runId,designPass:design.receipt.id,sameIndependentMember:f.reviewer.id,coverage:cases.receipt.id,authorTask:author.taskId,oldVersion:v1.artifact.ref,oldCommit:v1.candidate,oldRaw:v1.raw,oldAuthorSelfTest:v1.authorRaw,independentFail:fail.id,newVersion:v2.artifact.ref,newCommit:v2.candidate,newAuthorSelfTest:v2.authorRaw,independentPass:ok.id,qa:qa.receipt.id,qaRaw:qa.raw,baseUnchanged:git.base,rawRealNodeGit:true,ownerACLAndProfessionalActorControlledOnly:true}));
},30000);
it('DEV09 PHASE2 RED A099 omission of QA test-case coverage must be blocked before formal QA, even if implementation review passes',async()=>{
 // This negative contains no external operation; the only effect tested is
 // local stage reservation. Accepting an incomplete candidate is not enough
 // alone to prove failure if runtime truly restores the missing gate.
 const f=officialExecutionNext({primary:false,noCoverage:true}),a=f.reserve('one'),author=f.childFor(a.id,f.author),git=await gitFixtureNext(f),w=await git.workspace(author),v=await git.publish(a,author,w,'GOOD\n');
 changeNext(f,a,author,v.artifact,['new'],'Current exact local new-feature candidate');f.validation(a.id,author,v.artifact.ref);f.finish(a.id,author);
 const rr=f.reserve('impl-review'),reviewer=f.childFor(rr.id,f.reviewer),r=reviewNext(f,rr,reviewer,v.artifact,'impl-review');const review=r.submit();f.finish(rr.id,reviewer);
 let accepted=false,reason:string|null=null,qaAttempt:unknown=null;try{qaAttempt=f.reserve('actual-qa');accepted=true;}catch(e){reason=String(e);}
 console.info('A099-NEXT-missing-coverage-observed',JSON.stringify({plan:f.checked.id,entries:f.checked.document?.entries.map(x=>x.id),checks:f.checked.document?.checks,implementation:v.artifact.ref,actualReview:review.id,actualQAAttempt:qaAttempt,accepted,reason,quality:f.quality.artifactGates(f.runId,v.artifact.ref),expected:'missing independent QA cases/product business coverage must block formal QA; no actual native request issued'}));
 expect(accepted).toBe(false);
},30000);
it('DEV09 PHASE2 A096 generic strict two reviewers are required at current version, rule edit changes future not frozen Work',()=>{
 const p=fixture({typeName:'Strict independent document'}),t=p.teams.getTeam({projectId:'project',teamId:p.team.id}),ruleId=randomUUID();
 const saved=p.teams.saveRules({projectId:t.projectId,teamId:t.id,expectedTeamRevision:t.configRevision,expectedRuleRevisionId:t.ruleRevision.id,rules:{ordinaryBugReview:{kind:'default-skip'},rules:[{id:ruleId,name:'Two different actual reviewers',enabled:true,when:[{kind:'artifact-type',value:'document'}],checks:[{key:'first',kind:'review',memberId:p.reviewer.id,dimensions:['独立内容'],independentOf:['author'],predecessorKeys:[]},{key:'second',kind:'review',memberId:p.tester.id,dimensions:['独立核验'],independentOf:['author'],predecessorKeys:[]}]}]}});p.team=p.teams.getTeam({projectId:'project',teamId:t.id});
 const check=(key:string,reviewer:string,dim:string)=>({binding:{kind:'team-rule' as const,ruleId,checkKey:key},target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:reviewer},dimensions:[dim]});
 const doc=(g:ReturnType<typeof fixture>)=>g.doc([g.task('one'),reviewTaskNext(g,'r1',g.reviewer,'one','document'),reviewTaskNext(g,'r2',g.tester,'one','document')],{checks:[check('first','r1','独立内容'),check('second','r2','独立核验')]});
 const all=doc(p),bad=p.submit({...all,checks:[all.checks[0]]});expect(bad.state).toBe('rejected');expect(bad.diagnostics.map(d=>d.code)).toContain('rule-check-required');
 const f=executionFixture({withReview:false,prepared:p,makeDocument:g=>({...doc(g),baseRevisionId:bad.id,revisionReason:'Restore both actual independent requirements'})}),a=f.reserve('one'),author=f.childFor(a.id,f.author),v=docNext(f,a,author,'generic');
 f.validation(a.id,author,v.ref);f.finish(a.id,author);
 const r1=f.reserve('r1'),ch1=f.childFor(r1.id,f.reviewer),rv1=reviewNext(f,r1,ch1,v,'r1');const first=rv1.submit();f.finish(r1.id,ch1);expect(f.quality.refreshNode(f.runId,'one').status).toBe('WAITING');
 const live=f.teams.getTeam({projectId:'project',teamId:f.team.id});f.teams.saveRules({projectId:live.projectId,teamId:live.id,expectedTeamRevision:live.configRevision,expectedRuleRevisionId:live.ruleRevision.id,rules:{ordinaryBugReview:{kind:'default-skip'},rules:[]}});
 expect(f.actors.snapshot(f.runId,f.work.id).team.ruleRevision.rules.rules).toHaveLength(1);
 const r2=f.reserve('r2'),ch2=f.childFor(r2.id,f.tester),rv2=reviewNext(f,r2,ch2,v,'r2');expect(ch2.taskId).not.toBe(ch1.taskId);expect(()=>f.quality.submitReview(f.source(ch2),{...rv2.input,dimensions:rv2.input.dimensions.map(d=>({...d,evidenceIds:[rv1.evidence.id]}))})).toThrow();const second=rv2.submit();f.finish(r2.id,ch2);
 expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');const gates=f.quality.artifactGates(f.runId,v.ref);expect(gates.filter(g=>g.status==='PASS')).toHaveLength(2);
 console.info('A096-NEXT-data',JSON.stringify({actualRule:ruleId,frozenRevision:f.actors.snapshot(f.runId,f.work.id).team.ruleRevision.id,changedLive:f.teams.getTeam({projectId:'project',teamId:f.team.id}).ruleRevision.id,first:first.id,second:second.id,actualReviewers:[f.reviewer.id,f.tester.id],missingRuleDiagnostic:bad.diagnostics,sourceNative:false}));
});
it('DEV09 PHASE2 A097 actual two user-defined Work types reject all wrong references before expansion, precise diagnostics and corrected immutable raw history',()=>{
 for(const typeName of ['Local document case','Local independent evaluation']){
  const f=fixture({typeName}),first=f.task('one',f.author,{ownerInstanceId:f.other.members[0].id,stageId:'absent',dependsOn:[{itemId:'two'},{itemId:'missing'}],acceptanceCriteriaIds:['AC-X'],inputs:[{kind:'output',source:{node:{itemId:'two'},outputKey:'unknown'},artifactType:'document',versionPolicy:'current'}]}),
    second=f.task('two',f.tester,{dependsOn:[{itemId:'one'}],inputs:[{kind:'requirement',revisionId:randomUUID(),digest:'a'.repeat(64)}]});
  const invalid=f.doc([first,second],{checks:[{binding:{kind:'team-rule',ruleId:randomUUID(),checkKey:'bad-rule'},target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'two'},dimensions:['unknown']}],delivery:[{node:{itemId:'missing'},outputKey:'unknown'}]});
  const red=f.submit(invalid);expect(red.state).toBe('rejected');expect(red.original).toEqual(invalid);
  for(const code of ['missing-stage','member-unavailable','missing-dependency','dependency-cycle','missing-criterion','input-output','rule-reference','delivery-output'])expect(red.diagnostics.map(d=>d.code)).toContain(code);
  expect(red.diagnostics.every(d=>d.path.length>0)).toBe(true);expect(f.count('bot_plan_nodes')).toBe(0);expect(f.plans.getCurrentPlan(f.scope).candidate).toBeNull();
  const ok=f.submit(f.doc(undefined,{baseRevisionId:red.id,revisionReason:'Repair all precise invalid references'}));expect(ok.state).toBe('validated');expect(f.accept(ok).state).toBe('accepted');expect(f.count('bot_plan_nodes')).toBe(1);
  expect(f.plans.listPlans(f.scope).find(v=>v.id===red.id)?.original).toEqual(invalid);
  console.info('A097-NEXT-data',JSON.stringify({type:f.type,original:red.id,diagnostics:red.diagnostics,corrected:ok.id,actualAcceptedNodes:1,nativeLead:false}));
 }
});
it('DEV09 PHASE2 A100 A101 A102 local Bug OFF/ON same bounded real Git and Node repro/fix; missing evidence not NOT_REQUIRED and configured independent reviewer required',async()=>{
 for(const on of [false,true]){
  const f=officialExecutionNext({primary:false,bug:true,on}),cases=casesAndCoverageNext(f),a=f.reserve('one'),author=f.childFor(a.id,f.author),git=await gitFixtureNext(f),originalRaw=await git.oracle(f.dir);expect(originalRaw.code).toBe(1);
  const w=await git.workspace(author),v=await git.publish(a,author,w,'GOOD\n');expect(v.raw.code).toBe(0);
  // Only complete current exact facts justify default-skipped ordinary
  // implementation review. First three facts intentionally omit self-test.
  changeNext(f,a,author,v.artifact,bugFactsNext.slice(0,3),JSON.stringify({reproduce:originalRaw,restored:v.raw,actualFileDiff:v.diff}));f.validation(a.id,author,v.artifact.ref);
  const missing=f.quality.artifactGates(f.runId,v.artifact.ref);expect(missing.find(g=>g.key==='ordinary-bug-policy')?.status).toBe('BLOCKED');
  const authorFact=changeNext(f,a,author,v.artifact,['ordinary-bug-author-self-test'],JSON.stringify(v.raw));f.finish(a.id,author);
  const gates=f.quality.artifactGates(f.runId,v.artifact.ref);
  let independent:string|null=null;
  if(on){
   expect(gates.find(g=>g.key==='ordinary-bug-policy')?.status).toBe('BLOCKED');expect(()=>f.reserve('actual-qa')).toThrow('前置');
   const rr=f.reserve('impl-review'),reviewer=f.childFor(rr.id,f.reviewer),r=reviewNext(f,rr,reviewer,v.artifact,'impl-review');
   expect(()=>f.quality.submitReview(f.source(reviewer),{...r.input,dimensions:r.input.dimensions.slice(0,1)})).toThrow('维度');
   independent=r.submit().id;f.finish(rr.id,reviewer);
  }else{
   expect(gates.find(g=>g.key==='ordinary-bug-policy')?.status).toBe('NOT_REQUIRED');expect(gates.some(g=>g.key.includes('rule:')&&g.status==='NOT_REQUIRED')).toBe(true);
   expect(f.attempts.listInternal(f.runId).some(a=>a.nodeKey==='impl-review')).toBe(false);
  }
  const qa=await completeQaNext(f,v.artifact,()=>git.oracle(w.cwd),authorFact.id);
  expect(await git.command(f.dir,['rev-parse','HEAD'])).toBe(git.base);expect(f.repo.exact(f.runId,v.artifact.ref).gitProof?.commitSha).toBe(v.candidate);
  console.info('A100-A101-A102-NEXT-data',JSON.stringify({on,work:f.runId,rawOriginal:originalRaw,rawAuthor:v.raw,rawFormatSelfTest:v.authorRaw,rawIndependent:qa.raw,actualBase:git.base,actualCandidate:v.candidate,missingFactState:missing,ordinaryFacts:bugFactsNext,configuredReview:independent,coverage:cases.receipt.id,qa:qa.receipt.id,professionalNativeActorSynthetic:true}));
 }
},30000);

it('DEV09 PHASE2 A103 exact frozen benign read/write task paths, handoff from contract, incompatible readonly write rejected, native capability absent',async()=>{
 const p=fixture(),task=p.task('one',p.author,{access:{mode:'enforced-read-only',policyRef:'local-fixture-policy',workspace:'shared-directory',paths:[{path:'inputs/p.md',operation:'read'},{path:'inputs/q.md',operation:'read'},{path:'drafts/own.md',operation:'write'}]}});
 const bad=p.submit(p.doc([task]));expect(bad.state).toBe('rejected');expect(bad.diagnostics.map(d=>d.code)).toContain('read-only-write');expect(p.count('bot_plan_nodes')).toBe(0);
 const exact={...task,access:{...task.access,mode:'write' as const}},f=executionFixture({withReview:false,prepared:p,makeDocument:g=>g.doc([exact],{baseRevisionId:bad.id,revisionReason:'Explicit current approved task paths'})}),a=f.reserve('one');
 const rendered=f.attempts.handoffForUser(f.runId,a.id);expect(rendered.markdown).toContain('read inputs/p.md');expect(rendered.markdown).toContain('read inputs/q.md');expect(rendered.markdown).toContain('write drafts/own.md');
 expect(f.plans.hostNode(f.runId,'one').node.contract.task.access).toEqual(exact.access);
 // Actual host prerequisite without qualified native denies effects; no
 // attempted unauthorized file open/write or OS privilege request.
 const ch=f.childFor(a.id,f.author),runtime=await noNativeRuntimeNext(f),i=runtime.identity(f.source(ch));
 expect(()=>runtime.contextForLaunch(ch.taskId,{path:'/fixture/native',version:'fixture'})).toThrow('尚未核证');expect(()=>runtime.context.beforeEffect(i,'submit-artifact')).toThrow();
 f.actors.revoke(ch.taskId);expect(()=>runtime.current(i)).toThrow('撤回');
 console.info('A103-NEXT-data',JSON.stringify({deniedDiagnostic:bad.diagnostics,actualTask:ch.taskId,contract:a.contractDigest,frozenPaths:exact.access.paths,actualACL:false,providerCalls:0}));
});
it('DEV09 PHASE2 A105 actual retained raw bytes, exact result revisions, truncated then original recovered, duplicate/out-of-order consumer and one operation multi logical facts',()=>{
 const f=admissionFixture(executionFixture({withReview:false})),a=f.reserve('one'),ch=f.childFor(a.id,f.author),art=f.publish(a.id,ch);
 const raw1=Buffer.from('{"revision":1,"detail":"完整一","observations":["check","input"]}'),raw2=Buffer.from('{"revision":2,"detail":"另一个精确完整结果"}');
 const path1=join(f.root,'result-1.json'),path2=join(f.root,'result-2.json');writeFileSync(path1,raw1);writeFileSync(path2,raw2);
 const raws=new Map([[1,{file:path1,hash:hashNext(raw1),complete:true}],[2,{file:path2,hash:hashNext(raw2),complete:false}]]);
 const authority={
  resolve:(_a:any,key:any)=>{const r=raws.get(key.resultRevision)!;return {key,originalDigest:r.hash,receiptRef:'exact-local-result-'+key.resultRevision,status:'received' as const,fullOutput:{ref:'raw-'+key.resultRevision,digest:r.hash,complete:r.complete},observedAt:timestamp};},
  verifyRetained:(_a:any,proof:any)=>{const r=raws.get(proof.key.resultRevision);return !!r&&existsSync(r.file)&&hashNext(readFileSync(r.file))===proof.originalDigest;},
  verifyConsumer:(_a:any,_proof:any,consumer:any)=>consumer.targetId===art.artifactId&&consumer.inputDigest===art.ref.digest,
 };
 const evidence=f.record(a.id,ch,[{kind:'validation',key:'check',status:'pass',target:art.ref,changeFact:null,detail:'actual retained fixture raw one'},
   {kind:'input-read',key:'current-input',status:'pass',target:art.ref,changeFact:null,detail:'second logical observation of the same actual proof'}],'original-one-multiple');
 expect(f.evidence.register(f.source(ch),{attemptId:a.id,operationRef:'original-one-multiple'})).toEqual(evidence);
 expect(f.evidence.forAttempt(f.runId,a.id)).toHaveLength(1);expect(evidence.proof.observations).toHaveLength(2);expect(f.finish(a.id,ch).status).toBe('PASS');
 f.db.prepare('UPDATE agent_delegations SET result_revision=2 WHERE delegation_id=?').run(ch.delegationId);
 const results=new BotResultService(f.works,f.attempts,authority,()=>timestamp),key=(resultRevision:number)=>({taskId:ch.taskId,attemptId:ch.agentAttemptId,resultRevision}),consumer=(r:number)=>({key:'consumer-'+r,kind:'artifact',targetId:art.artifactId,inputDigest:art.ref.digest});
 const newPartial=results.observe(a.id,key(2));expect(newPartial.proof.fullOutput?.complete).toBe(false);expect(()=>results.consume(f.runId,key(2),consumer(2))).toThrow('原件');
 const oldest=results.observe(a.id,key(1)),oldConsumed=results.consume(f.runId,key(1),consumer(1));expect(oldConsumed.state).toBe('consumed');expect(oldest.id).toBe(oldConsumed.id);
 expect(results.observe(a.id,key(1))).toEqual(oldConsumed);expect(results.consume(f.runId,key(1),consumer(1))).toEqual(oldConsumed);expect(results.list(f.runId)).toHaveLength(2);
 raws.get(2)!.complete=true;rmSync(path2);expect(()=>results.observe(a.id,key(2))).toThrow('原件');writeFileSync(path2,raw2);
 const full=results.observe(a.id,key(2));expect(full.id).toBe(newPartial.id);expect(full.proof.fullOutput?.complete).toBe(true);
 rmSync(path2);expect(()=>results.consume(f.runId,key(2),consumer(2))).toThrow('证据');writeFileSync(path2,raw2);
 const consumed=results.consume(f.runId,key(2),consumer(2));expect(consumed.state).toBe('consumed');expect(consumed.consumer?.receiptId).not.toBe(oldConsumed.consumer?.receiptId);
 expect(results.observe(a.id,key(2))).toEqual(consumed);expect(()=>results.observe(a.id,key(3))).toThrow('尚无');
 const reopened=reopen09(f),again=new BotResultService(reopened.works,reopened.attempts,authority,()=>timestamp);expect(again.list(f.runId)).toEqual(results.list(f.runId));expect(again.observe(a.id,key(1))).toEqual(oldConsumed);
 expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='actual-result-consumed'").pluck().get(f.runId)).toBe(2);
 console.info('A105-NEXT-data',JSON.stringify({actualRawHashes:[hashNext(raw1),hashNext(raw2)],revisions:results.list(f.runId),originalLogicalOperation:evidence.id,logicalObservationCount:2,actualOperationCount:1,actualRawFile:true,actualNativeWakeUpsNotTested:true}));
});
it('DEV09 PHASE2 A106 real harmless nonzero tool and completed transport fails dependent gate; controlled denial blocks reattempt, independent work proceeds, proven transient once only',async()=>{
 const f=executionFixture({withReview:false,makeDocument:g=>g.doc([g.task('one'),g.task('after',g.tester,{dependsOn:[{itemId:'one'}],inputs:[inputFromNext('one','document')]}),g.task('independent',g.reviewer)],{delivery:[{node:{itemId:'after'},outputKey:'out'},{node:{itemId:'independent'},outputKey:'out'}]})}),{runWorkspaceCommand}=await import('../agent/git-workspaces');
 const a=f.reserve('one'),ch=f.childFor(a.id,f.author),art=f.publish(a.id,ch),cmd=await runWorkspaceCommand(f.dir,'node',['-e','process.stdout.write("ordinary synthetic fixture failed check");process.exitCode=3;'],10000);expect(cmd.code).toBe(3);
 f.store.upsertItem({taskId:ch.taskId,runId:ch.runId,turnId:ch.turnId,nativeKey:'nonzero-ordinary-check',type:'command_execution',payload:{command:'ordinary synthetic fixture check',output:cmd.stdout,exitCode:cmd.code},terminalState:'completed'});
 f.store.upsertItem({taskId:ch.taskId,runId:ch.runId,turnId:ch.turnId,nativeKey:'transport-completed',type:'assistant_message',payload:{text:'completed'},terminalState:'completed'});
 const p=f.record(a.id,ch,[{kind:'validation',key:'check',status:'fail',target:art.ref,changeFact:null,detail:JSON.stringify(cmd)}],'retained-exit-three');
 expect(f.finish(a.id,ch).status).toBe('FAIL');expect(f.store.turn(ch.turnId)?.status).toBe('completed');expect(()=>f.reserve('after')).toThrow('前置');
 f.authority.reattempt=false;expect(()=>f.attempts.reserveReattempt(leadNext(f),f.input('one','Not authorized alternate'),a.id,'business-rework')).toThrow('续接');
 expect(f.attempts.listInternal(f.runId).filter(x=>x.nodeKey==='one')).toHaveLength(1);
 const i=f.reserve('independent'),other=f.childFor(i.id,f.reviewer),value=f.publish(i.id,other);f.validation(i.id,other,value.ref);expect(f.finish(i.id,other).status).toBe('PASS');expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
 const t=executionFixture({withReview:false}),first=t.reserve('one'),child=t.childFor(first.id,t.author);t.store.endTurn(child.turnId,'failed');t.attempts.settleTerminal(first.id);
 const again=t.attempts.reserveReattempt(leadNext(t),t.input('one'),first.id,'transient-retry'),c2=t.childFor(again.id,t.author,child);t.store.endTurn(c2.turnId,'failed');t.attempts.settleTerminal(again.id);
 expect(()=>t.attempts.reserveReattempt(leadNext(t),t.input('one'),again.id,'transient-retry')).toThrow('最多');
 const unknown=executionFixture({withReview:false}),u=unknown.reserve('one'),uc=unknown.childFor(u.id,unknown.author);unknown.store.endTurn(uc.turnId,'unknown');unknown.attempts.settleTerminal(u.id);
 expect(()=>unknown.attempts.reserveReattempt(leadNext(unknown),unknown.input('one'),u.id,'transient-retry')).toThrow('续接');
 expect(unknown.attempts.beginDispatch(leadNext(unknown),u.id).mayIssueNative).toBe(false);
 console.info('A106-NEXT-data',JSON.stringify({realTool:cmd,recordedEvidence:p.id,transport:'completed',dependentBlocked:true,independentArtifact:value.ref,controlledDenialAuthorization:false,allowedTransient:[first.id,again.id],unknownOriginal:u.requestKey,actualAlternateNativeRequests:0}));
});
it('DEV09 PHASE2 A107 actual production Markdown and evidence schema self-check all templates, Unicode/escape/negative shapes and harmless local renderer command missing dependency',async()=>{
 const {renderArtifact}=await import('./work-markdown'),{botMarkdownTemplateKinds}=await import('@shared/bot-plan'),{runWorkspaceCommand}=await import('../agent/git-workspaces');
 const f=fixture(),metadata={workId:f.work.id,author:'local 角色 "quoted" \\',input:'汉字😀\n下一行'},checked=[];
 for(const kind of botMarkdownTemplateKinds){
  const t=markdownTemplate(kind),sections=Object.fromEntries(t.sections.map(([key])=>[key,'正文😀 "quote" \\ path\r\n下一行\n']));
  const result=renderArtifact(kind,metadata,sections),raw=result.bytes.toString('utf8'),front=JSON.parse(raw.slice(4,raw.indexOf('\n---\n',4)));expect(front.metadata).toEqual(metadata);
  expect(raw).not.toContain('\r');expect(Buffer.from(raw,'utf8')).toEqual(result.bytes);expect(result.template.schemaDigest).toBe(t.schemaDigest);
  const missing={...sections};delete missing[t.sections[0][0]];expect(()=>renderArtifact(kind,metadata,missing)).toThrow('必要段落');expect(()=>renderArtifact(kind,metadata,{...sections,extra:'not in template'})).toThrow('必要段落');
  checked.push({kind,sha:hashNext(result.bytes),schema:t.schemaDigest,bytes:result.bytes.length});
 }
 const proof={originalOperationId:'local-format-check',originalDigest:'a'.repeat(64),observedAt:timestamp,fullOutput:{ref:'source-raw',digest:'b'.repeat(64),complete:true},observations:[{kind:'validation',key:'check',status:'pass',target:null,changeFact:null,detail:'actual fixed parser sample'}]};
 expect(botEvidenceProofSchema.safeParse(proof).success).toBe(true);for(const bad of [{...proof,originalDigest:'a'.repeat(63)},{...proof,observations:[]},{...proof,observations:{status:'pass'}},{...proof,unexpected:'wrong-depth'}])expect(botEvidenceProofSchema.safeParse(bad).success).toBe(false);
 const cmd=await runWorkspaceCommand(f.dir,'node',['-e','process.stdout.write(JSON.stringify({unicode:"汉字😀",count:2}));'],10000);expect(cmd.code).toBe(0);expect(JSON.parse(cmd.stdout)).toEqual({unicode:'汉字😀',count:2});
 const absent=await runWorkspaceCommand(f.dir,join(f.root,'definitely-not-installed-helper'),[],10000);expect(absent.code).toBe(-1);
 const empty=await runWorkspaceCommand(f.dir,'node',['-e','process.exitCode=0;'],10000);expect(empty.code).toBe(0);expect(()=>JSON.parse(empty.stdout)).toThrow();
 console.info('A107-NEXT-data',JSON.stringify({checked,normalCommand:cmd,missingDependency:absent,emptyOutput:empty,nativeSandboxInstall:false,environmentFailureNotBusinessPass:true}));
});
it('DEV09 PHASE2 RED A102 an earlier actual independent review FAIL must not turn into NOT_REQUIRED when the same new-feature task submits claimed ordinary facts on V2',async()=>{
 const f=officialExecutionNext({primary:false}),cases=casesAndCoverageNext(f),a=f.reserve('one'),author=f.childFor(a.id,f.author),git=await gitFixtureNext(f),w=await git.workspace(author),v1=await git.publish(a,author,w,'NOT YET GOOD\n');
 changeNext(f,a,author,v1.artifact,['new'],'Original confirmed new-feature fact');f.validation(a.id,author,v1.artifact.ref);f.finish(a.id,author);
 const rr=f.reserve('impl-review'),rev=f.childFor(rr.id,f.reviewer),r=reviewNext(f,rr,rev,v1.artifact,'impl-review',['PASS','FAIL']),originalFail=r.submit();f.finish(rr.id,rev);expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');
 const redo=f.attempts.reserveReattempt(leadNext(f),f.input('one','Rework same independent observed failure'),a.id,'business-rework'),author2=f.childFor(redo.id,f.author,author),v2=await git.publish(redo,author2,w,'GOOD\n');
 changeNext(f,redo,author2,v2.artifact,[...bugFactsNext],'Controlled proposed local ordinary classification after new-feature review FAIL (negative acceptance fixture)');f.validation(redo.id,author2,v2.artifact.ref);f.finish(redo.id,author2);
 const gates=f.quality.artifactGates(f.runId,v2.artifact.ref),binding=checkNext(f,'impl-review').binding;if(binding.kind!=='team-rule')throw Error('fixture expected review rule');
 const exact=gates.find(g=>g.key==='rule:'+binding.ruleId+':'+binding.checkKey);
 let qaAttempt=false;try{f.reserve('actual-qa');qaAttempt=true;}catch{/* separately record actual QA blocking */}
 console.info('A102-NEXT-relabel-observed',JSON.stringify({originalFeatureWorkType:f.work.requirement.workTypeId,originalFail:originalFail.id,v1:v1.artifact.ref,v2:v2.artifact.ref,currentReviewGate:exact,allCurrentGates:gates,qaActuallyReserved:qaAttempt,oldReviewPreserved:f.quality.recordedReviewsForArtifact(f.runId,v1.artifact.ref),expected:'same actual previously failed reviewer remains required at V2, not NOT_REQUIRED'}));
 expect(exact?.status).not.toBe('NOT_REQUIRED');
},30000);
