import { randomUUID,createHash } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync,readFileSync,existsSync,readdirSync } from 'node:fs';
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
import {installOfficialBotSeeds} from './official-seeds';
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
import {M14GitArtifactAuthority} from './m14-git-artifact-authority';
import {BotMemoryRuntimeAuthority} from './memory-runtime-authority';
import {BotMemoryService} from './memory-service';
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

// Independent replay of prior private DEV09 fixture, now on frozen DEV11.
type AF09=ReturnType<typeof admissionFixture>;
const lead09=(f:AF09):BotPlanActor=>({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId});
function released09(f:AF09,p:ReturnType<AF09['pending']>,grant:ReturnType<AF09['claim']>,runId:string|null,receipt:string){
  if(runId){f.store.endTurn(p.turnId,'completed');f.store.finishRun(runId,p.taskId,'stopped',null);}
  if(grant.admission?.resource?.actualQueueId)f.queue.release(grant.admission.resource.actualQueueId,{nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true});
  f.usage('usage-'+receipt,runId?'issued-terminal':'not-issued',runId?25:0);
  f.budget.settle(String(grant.admission?.budgetOperationId),'usage-'+receipt);
  return f.admissions.release(p.taskId,p.turnId,receipt);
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
function preexistingPending09(f:AF09,ready=false){
 const w=f.works.getWork(f.originScope),turn=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:randomUUID(),text:'exact original Work queued input',sourceKind:'system'}).turn;
 f.policies.set(f.actor.taskId,{kind:'private-documents',ready});
 return {scope:f.originScope,w,pending:{taskId:f.actor.taskId,turnId:turn.turn_id,workId:w.id,memberId:f.leader.id,cwd:f.dir},accepted:f.launchReceipt,originalInput:turn.input_ref,oldNativeBinding:f.actor.bindingId};
}
function continue09(h:ReturnType<typeof reopen09>,w:ReturnType<BotWorkService['getWork']>,reason:string,key=randomUUID()){
 const d={projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:w.run!.id,clientRequestId:key,expectedVersion:w.run!.version,action:'continue',reason};
 const receipt=h.control.decide(d);expect(h.control.decide(d)).toEqual(receipt);return receipt;
}
const hashNext=(x:Buffer|string)=>createHash('sha256').update(x).digest('hex');
const twoPlanNext=(f:ReturnType<typeof fixture>)=>f.doc([f.task('one'),f.task('two',f.tester)],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'}]});
const threePlanNext=(f:ReturnType<typeof fixture>)=>f.doc([f.task('one'),f.task('two',f.tester),f.task('three',f.reviewer)],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'},{node:{itemId:'three'},outputKey:'out'}]});
async function rpcNext(namespace:string,controller:Record<string,(...args:any[])=>unknown>){
  const {registerRPCRouter}=await import('@shared/ipc/rpc'),handlers=new Map<string,(event:any,...args:any[])=>unknown>();
  registerRPCRouter({[namespace]:controller},{handle:(key:string,fn:any)=>handlers.set(key,fn)} as never);
  return (proc:string,input:unknown,allowed=true)=>handlers.get(namespace+'.'+proc)!({trustedFixture:allowed},input);
}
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
it('DEV11 replay A099 positive complete A077 A098 actual official design gate, product case coverage, two independent engineering/business review versions, and QA current local Git behavior',async()=>{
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
it('DEV11 replay A065 original conflict conflicting value on the SAME original usage receipt must not silently look like valid replay',()=>{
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
  expect(explicitConflict).toBe(true);expect(count).toBe(oldEventCount+1);
  expect(()=>f.budget.settle(op,receipt)).toThrow('异值冲突');
  expect(f.budget.summary(w.id)).toMatchObject({usedManagedTurns:1,unknownOperations:1,conflictingOperations:[op]});
  expect(f.budget.summary(w.id).operations[0].usage).toEqual(first);
  expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='budget-receipt-conflict' AND causation_id=?").pluck().get(op)).toBe(1);
});

it('DEV11 replay A060 original unsent recovery proved never-issued original accepted turn should wake same request and sequence after safe recovery',()=>{
 const f=admissionFixture(),p=preexistingPending09(f,true),grant=f.claim(p.pending);expect(grant.granted).toBe(true);expect(grant.admission?.runId).toBeNull();expect(f.store.turn(p.pending.turnId)?.status).toBe('accepted');
 const h=reopen09(f);expect(h.control.recoverAtStartup()).toEqual({unknown:1,waiting:1});
 const held=h.admissions.listForWork(p.w.id).find(a=>a.id===grant.admission!.id)!;expect(held.state).toBe('unknown');expect(h.store.turn(p.pending.turnId)?.status).toBe('accepted');
 // The controlled host classifier supplies exact not-issued and physical
 // drain proof. This is local state machine validation, not a real crash.
 const exactNotIssued=originalM14NeverIssued(h.store,p.pending.taskId,p.pending.turnId)!;expect(exactNotIssued.turn.input_ref).toBe(p.originalInput);
 f.usage('proved-previous-not-issued','not-issued',0);const budget=h.budget.settle(held.budgetOperationId!,'proved-previous-not-issued');expect(budget.state).toBe('cancelled');expect(h.admissions.release(p.pending.taskId,p.pending.turnId,'proved-original-safe-drain').state).toBe('released');
 expect(h.admissions.tryClaim(p.pending.taskId,p.pending.turnId).granted).toBe(false);
 expect(continue09(h,h.works.getWork(p.scope),'Explicitly wake original proved-unsent input','original-safe-continue').state).toBe('running');
 const wake=h.admissions.tryClaim(p.pending.taskId,p.pending.turnId);console.info('DEV09-A060-unsent-observed',JSON.stringify({originalTurn:p.pending.turnId,originalInput:p.originalInput,originalAdmission:grant.admission?.id,originalSequence:grant.admission?.sequence,oldBudget:budget.state,returned:wake,actualTurn:h.store.turn(p.pending.turnId)?.status,expected:'same original accepted turn and FIFO position can safely wake exactly once after proven not-issued and safe drain'}));
 expect(wake.admission?.id).toBe(grant.admission?.id);expect(wake.admission?.sequence).toBe(grant.admission?.sequence);expect(wake.granted).toBe(true);
 expect(wake.admission?.budgetOperationId).toBe(grant.admission?.budgetOperationId);
 expect(h.budget.summary(p.w.id)).toMatchObject({reservedManagedTurns:1,usedManagedTurns:0});
 expect(h.budget.summary(p.w.id).operations).toHaveLength(1);
 expect(h.store.turn(p.pending.turnId)?.input_ref).toBe(p.originalInput);expect(h.store.turn(p.pending.turnId)?.status).toBe('accepted');
 expect(()=>h.budget.settle(held.budgetOperationId!,'proved-previous-not-issued')).toThrow();
 expect(h.budget.summary(p.w.id).reservedManagedTurns).toBe(1);
 const historical=h.db.prepare("SELECT kind,payload_json FROM bot_work_events WHERE work_id=? AND kind IN ('member-admission-rearmed-original','budget-rearmed-after-not-issued') ORDER BY seq").all(p.w.id);
 expect(historical).toHaveLength(2);
 console.info('DEV11-A060-exact-data',JSON.stringify({exactNotIssued,originalInput:p.originalInput,oldAdmission:held.id,rearmed:wake.admission,oldBudget:budget,history:historical,stableOriginal:true,nativeStarted:0}));
});
it('DEV11 replay A056 original queued child cancel canceled accepted unissued original M14 turn must not remain in live queue after formal cancellation',()=>{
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
 expect(actual?.status).toBe('canceled');expect(actual?.run_id).toBeNull();expect(actual?.native_turn_id).toBeNull();expect(queued.map(x=>x.turn_id)).not.toContain(pending.turnId);
 expect(attempt.state).toBe('cancelled');expect(attempt.settled_at).not.toBeNull();expect(attempt.request_key).toBe(b.requestKey);
 expect(f.control.finalizeCancellation(f.runId,cancel.id).state).toBe('cancelled');
});

it('DEV11 replay A099 exact formerly accepted plan omitting every QA case and coverage must now reject before WorkRun or formal QA reservation',()=>{
 const p=fixture({officialTeam:true,typeName:'功能开发'}),plan=officialPlanNext(p,{primary:false,bugOff:false});
 // SAME transformations as original DEV09 negative. No change to goal,
 // implementation, actor roles, review dimensions, test task or contract.
 plan.entries=plan.entries.filter(e=>!['cases','coverage'].includes(e.id)).map(e=>e.kind==='task'&&e.id==='actual-qa'?{...e,dependsOn:e.dependsOn.filter(d=>!['cases','coverage'].includes(d.itemId)),inputs:e.inputs.filter(i=>i.kind!=='output'||i.source.node.itemId!=='cases')}:e);
 plan.checks=plan.checks.filter(c=>c.reviewer.itemId!=='coverage');
 const before={tasks:p.count('agent_tasks'),nodes:p.count('bot_plan_nodes'),runs:p.count('bot_work_runs')},rejected=p.submit(plan,'formerly-omitted-case-coverage');
 console.info('DEV11-A099-exact-input',JSON.stringify({originalCondition:'DEV09 same omitted cases+coverage nodes/checks/QA inputs and dependencies, primary=false, feature Work',rawPlan:plan,canonicalInputDigest:botCanonicalDigest(plan),diagnostics:rejected.diagnostics,state:rejected.state,before,after:{tasks:p.count('agent_tasks'),nodes:p.count('bot_plan_nodes'),runs:p.count('bot_work_runs')}}));
 expect(rejected.state).toBe('rejected');expect(rejected.diagnostics.map(d=>d.code)).toContain('required-coverage-input');expect(rejected.original).toEqual(plan);
 expect(p.plans.getCurrentPlan(p.scope).candidate).toBeNull();expect(p.count('bot_plan_nodes')).toBe(0);expect(p.count('bot_work_runs')).toBe(0);expect(p.count('agent_tasks')).toBe(before.tasks);
 // Additional specific order negative with the original selected cases.
 const full=officialPlanNext(p,{primary:false}),wrongOrder={...full,baseRevisionId:rejected.id,revisionReason:'Same case version but missing actual coverage dependency',entries:full.entries.map(e=>e.kind==='task'&&e.id==='actual-qa'?{...e,dependsOn:e.dependsOn.filter(d=>d.itemId!=='coverage')}:e)};
 const order=p.submit(wrongOrder,'invalid-coverage-order');
 expect(order.state).toBe('rejected');expect(order.diagnostics.map(d=>d.code)).toContain('required-coverage-order');expect(p.count('bot_work_runs')).toBe(0);
 const fixed=p.submit({...full,baseRevisionId:order.id,revisionReason:'Restore actual exact cases and independent coverage'},'corrected-exact-input');expect(fixed.state).toBe('validated');expect(p.accept(fixed).state).toBe('accepted');
 console.info('DEV11-A099-order-data',JSON.stringify({sameOmittedOriginal:rejected.id,missingOrder:order.diagnostics,corrected:fixed.id,acceptedPlan:fixed.id,newFormalNodes:p.count('bot_plan_nodes'),nativeCalls:0}));
});
it('DEV11 replay A102 same new-feature previous actual FAIL and exact four ordinary facts on V2 preserve frozen required review and same independent reviewer',async()=>{
 const f=officialExecutionNext({primary:false}),cases=casesAndCoverageNext(f),a=f.reserve('one'),author=f.childFor(a.id,f.author),git=await gitFixtureNext(f),w=await git.workspace(author),v1=await git.publish(a,author,w,'NOT YET GOOD\n');
 changeNext(f,a,author,v1.artifact,['new'],'Original confirmed new-feature fact');f.validation(a.id,author,v1.artifact.ref);f.finish(a.id,author);
 const rr=f.reserve('impl-review'),rev=f.childFor(rr.id,f.reviewer),r=reviewNext(f,rr,rev,v1.artifact,'impl-review',['PASS','FAIL']),originalFail=r.submit();f.finish(rr.id,rev);expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');
 const redo=f.attempts.reserveReattempt(leadNext(f),f.input('one','Rework same independent observed failure'),a.id,'business-rework'),author2=f.childFor(redo.id,f.author,author),v2=await git.publish(redo,author2,w,'GOOD\n');
 const ordinary=changeNext(f,redo,author2,v2.artifact,[...bugFactsNext],'Controlled proposed local ordinary classification after new-feature review FAIL (negative acceptance fixture)');
 f.validation(redo.id,author2,v2.artifact.ref);f.finish(redo.id,author2);
 const gates=f.quality.artifactGates(f.runId,v2.artifact.ref),binding=checkNext(f,'impl-review').binding;if(binding.kind!=='team-rule')throw Error('fixture expected review rule');
 const exact=gates.find(g=>g.key==='rule:'+binding.ruleId+':'+binding.checkKey);
 expect(exact?.status).not.toBe('NOT_REQUIRED');expect(exact?.applicability).toBe('applicable');expect(exact?.receiptId).toBeNull();expect(()=>f.reserve('actual-qa')).toThrow('前置');
 expect(f.quality.recordedReviewsForArtifact(f.runId,v1.artifact.ref).some(x=>x.id===originalFail.id&&x.verdict==='FAIL')).toBe(true);
 expect(f.repo.history(f.runId,v1.artifact.artifactId).map(x=>x.ref)).toEqual([v2.artifact.ref,v1.artifact.ref]);expect(author2.taskId).toBe(author.taskId);
 const rev2=f.attempts.reserveReattempt(leadNext(f),f.input('impl-review','Same independent review of exact revised version'),rr.id,'business-rework'),ch=f.childFor(rev2.id,f.reviewer,rev),review2=reviewNext(f,rev2,ch,v2.artifact,'impl-review');
 expect(ch.taskId).toBe(rev.taskId);expect(()=>f.quality.submitReview(f.source(ch),{...review2.input,target:v1.artifact.ref})).toThrow();
 const currentPass=review2.submit();f.finish(rev2.id,ch);const after=f.quality.artifactGates(f.runId,v2.artifact.ref).find(g=>g.key===exact!.key);expect(after).toMatchObject({status:'PASS',receiptId:currentPass.id});
 const qa=await completeQaNext(f,v2.artifact,()=>git.oracle(w.cwd),ordinary.id);
 console.info('DEV11-A102-exact-relabel',JSON.stringify({workType:f.work.requirement.workTypeId,frozenRule:binding,originalFail:originalFail.id,originalVersion:v1.artifact.ref,revisedVersion:v2.artifact.ref,sameAuthor:author.taskId,originalFourFacts:ordinary.proof.observations,unwaivedGate:exact,afterCurrentReview:after,sameReviewer:rev.taskId,qa:qa.receipt.id,oldFailPreserved:true,actualGit:[v1.candidate,v2.candidate],actualQACommand:qa.raw,nativeAndReviewerAuthority:'controlled only'}));
},30000);
it('DEV11 independent A034 four actual FAIL versions require trusted exact user one recovery, original same author/reviewer, fifth fail cannot issue sixth',async()=>{
 const f=admissionFixture(executionFixture()),lead=leadNext(f),versions:AVNext[]=[],reviewReceipts:unknown[]=[],authorTaskIds:string[]=[],reviewTaskIds:string[]=[],authorTurns:string[]=[],reviewTurns:string[]=[];
 let a=f.reserve('one'),author=f.childFor(a.id,f.author),rr:ANext|undefined,reviewer:CNext|undefined;
 function failRound(n:number){
  const v=f.artifacts.submit(f.source(author),{attemptId:a.id,clientRequestId:'artifact-round-'+n,outputKey:'out',sections:{...f.sections('generic'),result:'Exact controlled local nonconforming revision '+n},gitCandidate:null});versions.push(v);
  f.validation(a.id,author,v.ref);f.finish(a.id,author);authorTaskIds.push(author.taskId);authorTurns.push(author.turnId);
  rr=rr?f.attempts.reserveReattempt(lead,f.input('review','Same original reviewer version '+n),rr.id,'business-rework'):f.reserve('review');reviewer=f.childFor(rr.id,f.reviewer,reviewer);
  const report=f.publish(rr.id,reviewer,'report','review');f.validation(rr.id,reviewer,report.ref);const fail=f.reviewOutcome(rr.id,reviewer,v.ref,report.ref,'FAIL');reviewReceipts.push(fail.receipt);reviewTaskIds.push(reviewer.taskId);reviewTurns.push(reviewer.turnId);
  f.finish(rr.id,reviewer);expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');expect(f.quality.failureCycle(v.artifactId,'member:'+f.author.id).count).toBe(n);
  return v;
 }
 for(let i=1;i<=4;i++){failRound(i);if(i<4){a=f.attempts.reserveReattempt(lead,f.input('one','Exact original rework '+i),a.id,'business-rework');author=f.childFor(a.id,f.author,author);}}
 const oldFault=f.quality.executionFaults(f.runId)[0];expect(oldFault).toMatchObject({active:true,failures:4,recoveryState:'awaiting-user'});
 const {createBotControlController}=await import('./control-controller'),rpc=await rpcNext('control',createBotControlController({works:f.works,budget:f.budget,admissions:f.admissions,control:f.control},e=>(e as any).trustedFixture));
 const scope={projectId:f.work.projectId,teamId:f.work.teamId,workId:f.work.id,workRunId:f.runId},base=()=>({...scope,clientRequestId:randomUUID(),expectedVersion:f.plans.hostRun(f.runId).run.version,action:'review-recovery',reviewFaultId:oldFault.id,reason:'Exact bounded corrective action for this fault'});
 expect(()=>f.attempts.reserveReattempt(lead,f.input('one','Forbidden fifth automatic'),a.id,'business-rework')).toThrow('续接');
 expect(()=>rpc('decide',base(),false)).toThrow('可信主界面');expect(()=>rpc('decide',{...base(),reviewFaultId:randomUUID()})).toThrow('原故障');expect(()=>rpc('decide',{...base(),action:'continue',reviewFaultId:undefined})).toThrow('有界');
 f.flags.continue=false;expect(()=>rpc('decide',base())).toThrow('blocked');f.flags.continue=true;
 const input=base(),grant=rpc('decide',input) as ReturnType<BotWorkControl['decide']>;
 expect(rpc('decide',input)).toEqual(grant);expect(()=>rpc('decide',base())).toThrow('原故障');
 const expectedVersion=versions[3].ref.versionId;expect(f.quality.executionFaults(f.runId)[0]).toMatchObject({recoveryState:'authorized',decisionId:grant.id});
 const fourth=a.id;a=f.attempts.reserveReattempt(lead,f.input('one','One explicitly authorized bounded correction'),fourth,'business-rework');expect(f.quality.executionFaults(f.runId)[0]).toMatchObject({recoveryState:'in-progress'});
 expect(()=>f.attempts.reserveReattempt(lead,f.input('one','Unexpected second correction'),fourth,'business-rework')).toThrow();
 author=f.childFor(a.id,f.author,author);const fifth=failRound(5),fault=f.quality.executionFaults(f.runId)[0];expect(fault).toMatchObject({active:true,failures:5,recoveryState:'awaiting-user'});
 const old=f.quality.executionFaults(f.runId).find(x=>x.id===oldFault.id);expect(old).toMatchObject({active:false,recoveryState:'historical',decisionId:grant.id});
 expect(fifth.ref.ordinal).toBe(5);expect(f.quality.failureCycle(fifth.artifactId,'member:'+f.author.id).count).toBe(5);
 expect(new Set(authorTaskIds).size).toBe(1);expect(new Set(reviewTaskIds).size).toBe(1);expect(new Set(authorTurns).size).toBe(5);expect(new Set(reviewTurns).size).toBe(5);expect(authorTaskIds[0]).not.toBe(reviewTaskIds[0]);
 expect(f.repo.history(f.runId,fifth.artifactId)).toHaveLength(5);expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(2);
 expect(()=>f.attempts.reserveReattempt(lead,f.input('one','Forbidden sixth automatic'),a.id,'business-rework')).toThrow('续接');expect(()=>f.reserve('after')).toThrow('前置');
 console.info('DEV11-A034-evidence',JSON.stringify({allOriginalArtifacts:versions.map(x=>x.ref),reviews:reviewReceipts,originalAuthorTask:authorTaskIds[0],originalReviewTask:reviewTaskIds[0],authorTurns,reviewTurns,previousFourthVersion:expectedVersion,priorFault:oldFault,explicitDecision:grant,fifthFault:fault,oldHistory:old,actualNative:false}));
});
it('DEV11 complementary A065 known actual receipt replay, estimate and unknown amounts are separate in real persisted budget summary',()=>{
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
it('DEV11 complementary A060 issued unknown after new owner blocks same original and newer stable resource until verified physical safety',()=>{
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
it('DEV11 complementary A102 A100 A101 local Bug OFF/ON same bounded real Git and Node repro/fix; missing evidence not NOT_REQUIRED and configured independent reviewer required',async()=>{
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

