import { randomUUID } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync,realpathSync } from 'node:fs';
import {execFileSync} from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import { afterEach,describe,expect,it } from 'vitest';
import { bundledMigrations,runMigrations,runBundledMigrations } from '../../db/migrations';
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
function fixture({unconfirmed=false,officialMethod=false,privateLead=false,legacyMigrations=false}:{unconfirmed?:boolean;officialMethod?:boolean;privateLead?:boolean;legacyMigrations?:boolean}={}){
  const root=mkdtempSync(join(tmpdir(),'wy-plan-'));roots.push(root);
  const dir=join(root,'project');mkdirSync(dir);const db=new Database(join(root,'state.sqlite'));dbs.push(db);db.pragma('foreign_keys=ON');if(legacyMigrations)runMigrations(db,bundledMigrations().filter(v=>v.idx<=52));else runBundledMigrations(db);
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
    const leadRoot=join(root,'controlled-leader-private');
    if(privateLead&&member.id===leader.id)mkdirSync(leadRoot,{recursive:true});
    const cwd=privateLead&&member.id===leader.id?leadRoot:dir;
    const taskId=store.createTask({projectId:'project',dirId:'dir',cwd,title:'Synthetic M14 actor '+member.id,...(parentTaskId?{parentTaskId}:{}),selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
    const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:join(root,'fixture-state'),cwd_identity:cwd});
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

function executionFixture({withReview=true,privateLead=false,authorAccess,lifecycleHooks,legacyMigrations=false}:{withReview?:boolean;privateLead?:boolean;authorAccess?:TaskInput['access'];lifecycleHooks?:{life?:M14AttemptLifecycleAuthority};legacyMigrations?:boolean}={}){
  const f=fixture({privateLead,legacyMigrations});
  if(withReview)f.teams.updateMember({projectId:f.scope.projectId,teamId:f.scope.teamId,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,
    config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const author=f.task('one',f.author,authorAccess?{access:authorAccess}:{}),review=f.task('review',f.reviewer,{dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
    inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
    outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],validation:[{key:'check',criterionIds:[],expected:'actual review report evidence'}]});
  const after=f.task('after',f.tester,{dependsOn:[{itemId:'one'}],inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}]});
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id},target={node:{itemId:'one'},outputKey:'out'};
  const checked=f.submit(f.doc(withReview?[author,review,after]:[author],{delivery:[{node:{itemId:withReview?'after':'one'},outputKey:'out'}],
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
    authorizeDispatch:()=>authority.dispatch,authorizeAction:()=>authority.actions,verifyTerminal:(attempt,turn)=>lifecycleHooks?.life?lifecycleHooks.life.terminal(attempt,turn):authority.drain&&['completed','failed','canceled','interrupted'].includes(turn.status),
    authorizeReattempt:(row,reason)=>lifecycleHooks?.life?lifecycleHooks.life.authorizeBusinessRework(row,reason):authority.reattempt,
    verifyReattemptReceipt:(old,next,actual)=>lifecycleHooks?.life?lifecycleHooks.life.verifyReattempt(old,next,actual):old.delegation_id===actual.delegationId&&old.agent_task_id===actual.childTaskId&&next.previous_attempt_id===old.id,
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

function admissionFixture({legacyMigrations=false}:{legacyMigrations?:boolean}={}){
  const f=executionFixture({withReview:false,legacyMigrations});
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
    f.store.endTurn(turn.turn_id,'completed');f.store.finishRun(runId,taskId,'stopped',null);
    const terminal={task_id:taskId,run_id:runId,turn_id:turn.turn_id,status:'completed'};
    expect(life.terminal(f.attempts.row(a.id),terminal)).toBe(false);
    const original=originalM14TurnTerminal(f.store,taskId,turn.turn_id)!;
    admissions.release(taskId,turn.turn_id,original.receiptId);
    expect(life.terminal(f.attempts.row(a.id),terminal)).toBe(true);
    expect(life.terminal(f.attempts.row(a.id),{...terminal,run_id:randomUUID()})).toBe(false);
    const completed=f.attempts.settleTerminal(a.id);expect(completed.state).toBe('completed');
    expect(life.authorizeBusinessRework(f.attempts.row(a.id),'business-rework')).toBe(true);
    expect(life.authorizeBusinessRework(f.attempts.row(a.id),'transient-retry')).toBe(false);
    f.db.prepare("DELETE FROM agent_events WHERE task_id=? AND event_type='bot.admission.released'").run(taskId);
    expect(life.terminal(f.attempts.row(a.id),terminal)).toBe(false);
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
    const firstInput=send('Actual first exact question'),first=groups.send(firstInput),second=groups.send(send('Actual second exact question'));
    expect(first,first.detail).toMatchObject({state:'queued',workId:null,recipient:{id:f.leader.id,revisionId:f.leader.revision.id}});expect(first.taskId).toBeTruthy();
    expect(second.taskId).toBe(first.taskId);expect(second.turnId).not.toBe(first.turnId);expect(groups.send(firstInput)).toEqual(first);
    expect(f.count('bot_work_runs')).toBe(baseline);expect(f.count('agent_tasks')).toBe(taskBaseline+2);
    expect(tasks.list().find(t=>t.taskId===first.taskId)).toMatchObject({managedHidden:true});
    expect(conv.claim(first.taskId!,first.turnId!)).toBe(false);
    const workRun=f.issue(active);f.store.endTurn(active.turnId,'completed');f.store.finishRun(workRun,active.taskId,'stopped',null);
    f.admissions.release(active.taskId,active.turnId,originalM14TurnTerminal(f.store,active.taskId,active.turnId)!.receiptId);
    expect(conv.claim(first.taskId!,first.turnId!)).toBe(true);
    const other=f.pending(f.makeWork(),f.leader);expect(f.claim(other).granted).toBe(false);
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

// DEV12 independent group service path with actual AgentRunService and
// actual host group tools. Native protocol and physical drain proof remain
// controlled fixtures. There is never an external provider or OS process.
it('DEV12 independent group A001 A002 A048: exact two questions on one hidden M14 Task, actual host read/answer and stable slot; issued unknown persists through new SQLite owner',async()=>{
 const f=admissionFixture(),{Emitter}=await import('../agent/driver'),{describeManagedTransport}=await import('../agent/managed-context'),{BotHostTools}=await import('./host-tools'),{createHash}=await import('node:crypto');
 const sha=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
 class GroupDriver{
  readonly driverId='codex-app-server' as const;events=new Emitter();on=this.events.on.bind(this.events);turns:any[]=[];nativeId='';options:any;
  async open(o:any){this.options=o;this.nativeId=o.resumeNativeId??randomUUID();this.events.emit({type:'process',pid:45678});return {nativeId:this.nativeId,confirmed:true,defaultModel:'sample',managedContextTransport:describeManagedTransport(o.managedContext,'developer-instructions','request-accepted')};}
  async startTurn(t:any){this.turns.push(t);const nativeTurnId='local-turn-'+this.turns.length;this.events.emit({type:'turn.started',nativeTurnId,clientInputId:t.clientInputId});return {nativeTurnId};}
  finish(answer:string){const id='local-turn-'+this.turns.length;this.events.emit({type:'item.completed',nativeItemId:'answer-'+id,itemType:'agentMessage',payload:{id,type:'agentMessage',text:answer}});this.events.emit({type:'turn.completed',nativeTurnId:id,status:'completed'});}
  unknown(){this.events.emit({type:'turn.completed',nativeTurnId:'local-turn-'+this.turns.length,status:'unknown',error:'controlled original transport loss'});}
  async respond(){}async interrupt(){}async close(){this.events.emit({type:'exit',code:0,signal:null});}
 }
 const instances:GroupDriver[]=[];const runs=new AgentRunService({store:f.store,drivers:new Map([['codex-app-server',{id:'codex-app-server',command:'local-fixture-only',create:()=>{const x=new GroupDriver();instances.push(x);return x as never;}}]]),processes:{read:pid=>({pid,startedAt:'controlled-local-driver'}),state:()=> 'unknown'},host:{instanceId:f.owner,pid:process.pid,startedAt:null}});
 const tasks=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('No automatic model/native in this isolated fixture');}});
 const kicks:string[]=[],groupRoot=join(realpathSync(f.root),'group-private-owned'),groupScope={projectId:'project',teamId:f.team.id,groupId:f.team.groupId};let clock=timestamp+100,drain=false;
 const realUnavailable=new BotNativeQualification({agents:{configs:()=>[],tools:()=>[],providers:()=>[]} as never,registry:{list:()=>({items:[]})} as never,methods:new OfficialBotMethods(f.db,f.root),plans:f.plans,budget:f.budget});
 const prep=new BotPreparationService({store:f.store,tasks,works:f.works,teams:f.teams,actors:f.actors});
 const convMissing=new BotGroupConversationService({store:f.store,tasks:{kick:id=>kicks.push(id)},runs,teams:f.teams,works:f.works,root:groupRoot,ownerEpoch:f.owner},realUnavailable.group,()=>clock);
 const scope=(text:string)=>({...groupScope,kind:'question' as const,requestId:randomUUID(),text,directoryId:'dir'});
 let conv:BotGroupConversationService|undefined,rebuilt:BotGroupConversationService|undefined,runs2:AgentRunService|undefined;
 try{
  const before={tasks:f.count('agent_tasks'),works:f.db.prepare('SELECT count(*) FROM bot_works').pluck().get(),runs:f.count('bot_work_runs'),nativeRuns:f.db.prepare('SELECT count(*) FROM capability_runs').pluck().get()};
  const blockedGroup=new BotGroupService(f.works,f.teams,f.store,prep,()=>clock,convMissing),blockedInput=scope('普通问题不创建Work：当前状态是什么？'),blocked=blockedGroup.send(blockedInput);
  expect(blocked).toMatchObject({state:'blocked',workId:null,taskId:null,turnId:null,reply:null});expect(blockedGroup.send(blockedInput)).toEqual(blocked);expect(kicks).toEqual([]);expect(f.count('agent_tasks')).toBe(before.tasks);expect(f.count('bot_work_runs')).toBe(before.runs);expect(f.db.prepare('SELECT count(*) FROM bot_works').pluck().get()).toBe(before.works);expect(f.db.prepare('SELECT count(*) FROM capability_runs').pluck().get()).toBe(before.nativeRuns);
  convMissing.close();
  const cap=(target:any,spec:any)=>({proofId:'controlled-group-capability',proofDigest:sha('capability'),driverId:'codex-app-server',executableDigest:sha('local-exec'),version:'0.169.0',configurationDigest:botCanonicalDigest(target.model),channel:'developer-instructions' as const,continuity:'native-persistent' as const,staticProof:sha(spec.payloadDigest),manualCompressionProof:sha('controlled manual'),automaticCompressionProof:sha('controlled auto'),currentReadProof:sha('controlled read'),effectBoundaryProof:sha('controlled read only'),frozenRestoreProof:sha('controlled restore'),notification:{kind:'none' as const}});
  let permission=true;const native:BotGroupNativeAuthority={available:()=>true,inspect:(target,spec)=>permission?{ready:true,qualification:{driverId:'codex-app-server',tier:'ask',proof:{id:'controlled-qualified-answer',digest:botCanonicalDigest({target,role:spec.payloadDigest})}}}:{ready:false,reason:'controlled authorization absent'},
    capabilityForLaunch:(target,spec)=>cap(target,spec),currentCapability:(target,spec)=>permission?cap(target,spec):null,authorize:()=>permission,
    drain:(_target,original)=>drain?{originalReceiptId:original.receiptId,digest:botCanonicalDigest(original),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true}:null};
  const admissions=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,f.budget,f.owner,f.resource,()=>clock);
  conv=new BotGroupConversationService({store:f.store,tasks:{kick:id=>kicks.push(id)},runs,teams:f.teams,works:f.works,root:groupRoot,ownerEpoch:f.owner,earlierWorkReady:(id,time)=>admissions.hasEarlierReady(id,time)},native,()=>clock);
  admissions.attachGroupQueue((id,time)=>conv!.earlierReady(id,time));
  tasks.attachManagedWork({isManagedTask:id=>conv!.owns(id)||f.actors.isManagedTask(id),isWorkOwnedTask:id=>conv!.owns(id)||f.actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,readOnlyTask:id=>conv!.owns(id),conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
  const groups=new BotGroupService(f.works,f.teams,f.store,prep,()=>clock,conv),active=f.pending(f.makeWork(),f.leader);
  const firstWork=admissions.tryClaim(active.taskId,active.turnId);expect(firstWork.granted).toBe(true);
  // Project material is never copied into the private group carrier, and is
  // never presented as question-context input.
  writeFileSync(join(f.dir,'fixture-private-project.md'),'private sample outside group material root');
  clock++;const firstInput=scope('第一条普通问题：原文与事实？'),first=groups.send(firstInput);clock++;const secondInput=scope('第二条普通问题：仅这个输入'),second=groups.send(secondInput);
  expect(first.state).toBe('queued');expect(second.state).toBe('queued');expect(first.taskId).toBe(second.taskId);expect(first.turnId).not.toBe(second.turnId);
  expect(f.store.inputForTurn(first.turnId!)?.input_ref).toBe(JSON.stringify({text:firstInput.text}));expect(JSON.parse(f.store.inputForTurn(second.turnId!)!.input_ref).text).toBe(secondInput.text);
  expect(groups.send(firstInput)).toEqual(first);expect(()=>groups.send({...firstInput,text:'different local input'})).toThrow('其他意图');
  expect(f.count('bot_work_runs')).toBe(before.runs);expect(f.db.prepare('SELECT count(*) FROM bot_group_conversations').pluck().get()).toBe(1);
  const carrier=first.taskId!,carrierRoot=f.store.task(carrier)!.cwd;expect(carrierRoot).not.toBe(f.dir);expect((await import('node:fs')).readdirSync(carrierRoot)).toEqual([]);
  expect(tasks.list().find(t=>t.taskId===carrier)).toMatchObject({managedHidden:true});
  await expect(tasks.submit(carrier,{clientInputId:randomUUID(),expectedSelectionRevision:tasks.snapshot(carrier).selectionRevision,text:'ordinary route should not modify group carrier'})).rejects.toThrow();
  expect(conv.claim(carrier,first.turnId!)).toBe(false);expect(conv.claim(carrier,second.turnId!)).toBe(false);
  clock++;const later=f.pending(f.makeWork(),f.leader),laterGrant=admissions.tryClaim(later.taskId,later.turnId);expect(laterGrant.granted).toBe(false);
  const workRun=f.issue(active);f.store.endTurn(active.turnId,'completed');f.store.finishRun(workRun,active.taskId,'stopped',null);admissions.release(active.taskId,active.turnId,originalM14TurnTerminal(f.store,active.taskId,active.turnId)!.receiptId);
  expect(conv.claim(carrier,first.turnId!)).toBe(true);expect(admissions.tryClaim(later.taskId,later.turnId).granted).toBe(false);expect(conv.claim(carrier,second.turnId!)).toBe(false);
  const executable={path:'/fixture/local-group-driver',version:'0.169.0'},open=async(turnId:string)=>{
   const role=conv!.contextForLaunch(carrier,executable),result=await runs.open({taskId:carrier,driverId:'codex-app-server',profileId:'profile',executable,cwd:carrierRoot,env:{},stateRoot:join(f.root,'controlled-group-native-state'),compatibility:{},tier:'ask',model:'sample',readOnly:true,managedContext:role});
   const stored=f.store.inputForTurn(turnId)!;expect(await runs.dispatch(result.runId,turnId,{clientInputId:stored.client_input_id,text:JSON.parse(stored.input_ref).text,model:'sample',effort:'high',tier:'ask'},async()=>conv!.beforeNativeIssue(carrier,turnId,result.runId,{model:'sample',effort:'high',tier:'ask'}))).toBeTruthy();
   return {result,instance:instances.at(-1)!};
  };
  const one=await open(first.turnId!);
  const dummyDelegation={list:()=>[],call:async()=>{throw Error('ordinary delegate must not be called for group');}};
  const tools=new BotHostTools({actors:f.actors,runs,runtime:{} as never,plans:f.plans,attempts:f.attempts,artifacts:f.artifacts,evidence:f.evidence,quality:f.quality,delegations:dummyDelegation as never,memory:{} as never,groups:conv});
  const sig=new AbortController().signal,ctx=(runId:string)=>({run:{taskId:carrier,runId},signal:sig}) as never,c1=ctx(one.result.runId);
  expect(tools.list(c1).map(v=>v.name)).toEqual(['wy_work_context','wy_work_input']);
  const current=await tools.call(c1,'wy_work_context',{},sig) as any;expect(current.inputs).toEqual([{ref:'group-question:'+first.id,digest:sha(firstInput.text),mime:'text/plain',fullReadRequired:true}]);
  const body=await tools.call(c1,'wy_work_input',{ref:current.inputs[0].ref},sig) as any;expect(Buffer.from(body.base64,'base64').toString()).toBe(firstInput.text);
  await expect(tools.call(c1,'wy_work_input',{ref:'other-local-question'},sig)).rejects.toThrow('获准输入');
  await expect(tools.call(c1,'wy_work_submit_plan',{},sig)).rejects.toThrow('只允许读取');expect(f.count('bot_work_runs')).toBe(before.runs);
  one.instance.finish('原真实本地协议答复一');await new Promise(r=>setTimeout(r,0));
  expect(groups.receipt({...groupScope,requestId:firstInput.requestId})?.reply?.text).toBe('原真实本地协议答复一');
  expect(f.db.prepare('SELECT state FROM bot_group_question_admissions WHERE message_id=?').pluck().get(first.id)).toBe('claimed');expect(conv.claim(carrier,second.turnId!)).toBe(false);
  drain=true;await runs.close(one.result.runId);await new Promise(r=>setTimeout(r,0));
  expect(f.db.prepare('SELECT state FROM bot_group_question_admissions WHERE message_id=?').pluck().get(first.id)).toBe('released');
  // Same timestamps are avoided in this deterministic cross-lane FIFO
  // check. Both requests were created against one shared local clock.
  expect(admissions.tryClaim(later.taskId,later.turnId).granted).toBe(false);expect(conv.claim(carrier,second.turnId!)).toBe(true);
  drain=false;const two=await open(second.turnId!);expect(two.result.bindingId).toBe(one.result.bindingId);expect(two.instance.nativeId).toBe(one.instance.nativeId);
  const c2=ctx(two.result.runId),doc2=await tools.call(c2,'wy_work_context',{},sig) as any;expect(doc2.inputs).toEqual([{ref:'group-question:'+second.id,digest:sha(secondInput.text),mime:'text/plain',fullReadRequired:true}]);
  expect(Buffer.from((await tools.call(c2,'wy_work_input',{ref:doc2.inputs[0].ref},sig) as any).base64,'base64').toString()).toBe(secondInput.text);
  permission=false;await expect(tools.call(c2,'wy_work_context',{},sig)).rejects.toThrow();permission=true;
  two.instance.unknown();await runs.close(two.result.runId);await new Promise(r=>setTimeout(r,0));expect(f.store.turn(second.turnId!)?.status).toBe('unknown');
  const actualCount=instances.reduce((n,i)=>n+i.turns.length,0);expect(actualCount).toBe(2);
  conv.close();const db2=new Database(join(f.root,'state.sqlite'));dbs.push(db2);db2.pragma('foreign_keys=ON');const store2=new AgentStore(db2),works2=new BotWorkService(db2,join(f.root,'work-content')),
   teams2=new BotTeamService(new BotConfigurationService(db2,join(f.root,'config-content'))),owner='controlled-new-db-owner';
  runs2=new AgentRunService({store:store2,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:owner,pid:process.pid,startedAt:null}});
  rebuilt=new BotGroupConversationService({store:store2,tasks:{kick:id=>kicks.push(id)},runs:runs2,teams:teams2,works:works2,root:groupRoot,ownerEpoch:owner},native,()=>clock);
  rebuilt.recover();expect(rebuilt.claim(carrier,second.turnId!)).toBe(false);expect(db2.prepare('SELECT state FROM bot_group_question_admissions WHERE message_id=?').pluck().get(second.id)).toBe('unknown');
  expect(admissions.tryClaim(later.taskId,later.turnId).granted).toBe(false);
  const restarted=new BotGroupService(works2,teams2,store2,prep,()=>clock,rebuilt);
  expect(restarted.receipt({...groupScope,requestId:firstInput.requestId})?.reply?.text).toBe('原真实本地协议答复一');expect(restarted.send(secondInput)).toMatchObject({taskId:carrier,turnId:second.turnId,reply:null});
  expect(instances.reduce((n,i)=>n+i.turns.length,0)).toBe(actualCount);expect(f.count('bot_work_runs')).toBe(before.runs);
  console.info('DEV12-group-original-data',JSON.stringify({blocked,before,first:groups.receipt({...groupScope,requestId:firstInput.requestId}),second:restarted.receipt({...groupScope,requestId:secondInput.requestId}),sameCarrier:carrier,root:carrierRoot,actualHidden:true,groupTaskBinding:one.result.bindingId,oldNativeId:one.instance.nativeId,exactRawHashes:[sha(firstInput.text),sha(secondInput.text)],sameMemberWorkLater:laterGrant.admission?.id,stableSlots:true,actualProtocolCalls:actualCount,newSQLiteOwner:true,unknownOriginalState:'unknown',actualNative:false,actualACL:false}));
 }finally{rebuilt?.close();conv?.close();convMissing.close();await runs2?.closeAll();await runs.closeAll();}
},20000);

// DEV12 independent exact lifecycle and private-document ledger checks.
// All SQLite rows, content versions, physical roots and DirectoryQueue are
// production implementations. Native acceptance, driver identity and drain
// inputs are explicitly controlled; this cannot qualify an actual ACL.
function exactLifecycleFixture(f:ReturnType<typeof executionFixture>,hooks:{life?:M14AttemptLifecycleAuthority}){
 const queue=new DirectoryQueue(f.store),owner='controlled-exact-lifecycle-owner',budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store)),
  privateRoot=new BotPrivateWorkspaceService(join(realpathSync(f.root),'exact-private-documents'),f.db,f.attempts,f.plans,()=>timestamp);
 let permission=true,drained=true;const resource=new M14BotResourceAuthority(f.store,queue,{
   inspect:(input,observed)=>{
    if(!permission)return {ready:false,reason:'controlled current ACL proof unavailable'};
    const row=f.attempts.row(input.attemptId!),contract=f.plans.hostNode(row.work_run_id,row.node_key).node.contract.task.access;
    if(contract.workspace==='shared-directory'){
      const id=directoryIdentity(observed.cwd,observed.projectRoots).identity;
      return {ready:true,proof:{id:'controlled-shared-physical-policy',digest:botCanonicalDigest(id),kind:'shared-write',allowedIdentity:id,immutableInputs:false}};
    }
    const w=privateRoot.current(row);
    return observed.cwd===w.path?{ready:true,proof:{id:'controlled-private-physical-policy',digest:botCanonicalDigest(w),kind:'private-documents',allowedIdentity:w.identity,immutableInputs:true}}:{ready:false,reason:'private path drift'};
   },
   drain:(input,_proof,_run,receipt)=>{
    const original=originalM14TurnTerminal(f.store,input.taskId,input.turnId),ok=drained&&original?.receiptId===receipt;
    return {originalReceiptId:receipt,originalDigest:original?.digest??botCanonicalDigest(receipt),nativeSafe:ok,descendantsSafe:ok,businessSafe:ok,admissionFrozen:ok,actualQueueReleased:ok};
   }
  });
 const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,resource,()=>timestamp),
  life=new M14AttemptLifecycleAuthority(f.store,queue,admissions);hooks.life=life;
 type PrivateRoot=ReturnType<BotPrivateWorkspaceService['prepare']>;
 type Resident={taskId:string;runId:string;turnId:string;bindingId:string;delegationId:string;agentAttemptId:string;ordinal:number;queueId:string|null;workspace:PrivateRoot|null;admissionId:string;operationId:string};
 function begin(id:string,previous?:Resident){
  const row=f.attempts.row(id),contract=f.plans.hostNode(row.work_run_id,row.node_key).node.contract.task.access;
  expect(f.attempts.beginDispatch({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},id).mayIssueNative).toBe(true);
  const workspace=contract.workspace==='private-work-documents'?privateRoot.prepare(f.attempts.row(id)):null;
  if(workspace)expect(privateRoot.prepare(f.attempts.row(id))).toEqual(workspace);
  const cwd=workspace?.path??f.dir;
  const taskId=previous?.taskId??f.store.createTask({projectId:'project',dirId:workspace?null:'dir',cwd,parentTaskId:f.actor.taskId,title:'Same local document result',
    selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
  const delegationId=previous?.delegationId??randomUUID(),agentAttemptId=randomUUID(),ordinal=(previous?.ordinal??0)+1;
  const turn=f.store.acceptTurn({taskId,clientInputId:'delegate-'+agentAttemptId,text:'Read exact governed host contract',sourceKind:'delegation'}).turn;
  if(!previous)f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'queued',?,?)")
    .run(delegationId,f.actor.taskId,taskId,f.actor.runId,JSON.stringify({managed:true,strategy:workspace?'private':'serial',...(workspace?{privateWorkspace:workspace}:{})}),row.request_key,'2026-12-07','2026-12-07');
  const request={sourceKind:'delegation',requestKey:row.request_key,sourceTaskId:row.source_task_id,parentRunId:row.source_run_id,parentTurnId:row.source_turn_id,text:'Current exact accepted host contract'};
  f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,?,?,?,?,?)")
    .run(agentAttemptId,delegationId,ordinal,previous?'rework':'initial',JSON.stringify(request),turn.turn_id,'2026-12-07');
  if(previous){
    const old=f.attempts.row(row.previous_attempt_id!),match={delegationId,agentAttemptId,childTaskId:taskId,ordinal};
    expect(life.verifyReattempt(old,f.attempts.row(id),match)).toBe(true);
    expect(life.verifyReattempt(old,f.attempts.row(id),{...match,agentAttemptId:previous.agentAttemptId})).toBe(false);
    expect(life.verifyReattempt(old,f.attempts.row(id),{...match,ordinal:ordinal+1})).toBe(false);
  }
  expect(f.attempts.reconcileDelegation(id).actual).toMatchObject({taskId,delegationId,attemptId:agentAttemptId});
  return {taskId,turnId:turn.turn_id,delegationId,agentAttemptId,ordinal,workspace,cwd,previous};
 }
 function issue(pending:ReturnType<typeof begin>):Resident{
  permission=false;const missing=admissions.tryClaim(pending.taskId,pending.turnId);expect(missing.granted).toBe(false);expect(queue.forTask(pending.taskId)).toBeUndefined();
  permission=true;const claim=admissions.tryClaim(pending.taskId,pending.turnId);expect(claim.granted,claim.admission?.reason).toBe(true);
  const queueId=claim.admission!.resource!.actualQueueId;
  const bindingId=pending.previous?.bindingId??f.store.createBinding({task_id:pending.taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(pending.taskId),state_root:join(f.root,'fixture-native-state'),cwd_identity:pending.cwd});
  if(!pending.previous)f.store.confirmNative(bindingId,'controlled-native-'+pending.taskId);
  const runId=randomUUID(),generation=f.store.nextGeneration(bindingId);
  f.store.insertRun({runId,taskId:pending.taskId,projectId:'project',driverId:'codex-app-server',bindingId,generation,owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(runId)});
  f.store.attachRunProcess(runId,pending.taskId,1234,null);
  expect(admissions.beforeNativeIssue(pending.taskId,pending.turnId,runId,{model:'sample',effort:'high',tier:'ask'})).toBe(true);
  if(queueId)queue.bind(queueId,runId);
  f.store.dispatchTurn(pending.turnId,runId);f.store.startTurn(pending.turnId,'controlled-native-turn-'+randomUUID());
  return {taskId:pending.taskId,runId,turnId:pending.turnId,bindingId,delegationId:pending.delegationId,agentAttemptId:pending.agentAttemptId,ordinal:pending.ordinal,queueId,workspace:pending.workspace,admissionId:claim.admission!.id,operationId:claim.admission!.budgetOperationId!};
 }
 function complete(id:string,child:Resident){
  f.store.endTurn(child.turnId,'completed');f.store.finishRun(child.runId,child.taskId,'stopped',null);
  const terminal={task_id:child.taskId,run_id:child.runId,turn_id:child.turnId,status:'completed'},original=originalM14TurnTerminal(f.store,child.taskId,child.turnId)!;
  expect(original).toBeTruthy();expect(life.terminal(f.attempts.row(id),terminal)).toBe(false);
  expect(()=>f.attempts.settleTerminal(id)).toThrow('仍不可核');
  // Original terminal receipt alone is not safe native/business drain.
  drained=false;expect(()=>admissions.release(child.taskId,child.turnId,original.receiptId)).toThrow('仍未安全');drained=true;
  expect(()=>admissions.release(child.taskId,child.turnId,'different-local-receipt')).toThrow('仍未安全');
  if(child.queueId){
    expect(queue.get(child.queueId)).toMatchObject({state:'active',task_id:child.taskId,run_id:child.runId});
    expect(()=>admissions.release(child.taskId,child.turnId,original.receiptId)).toThrow('仍未安全');
    expect(()=>queue.release(child.queueId!,{nativeExited:true,descendantsDrained:false,businessDrained:true,admissionFrozen:true})).toThrow('仍未排空');
    expect(queue.get(child.queueId)?.state).toBe('active');
    expect(queue.release(child.queueId,{nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true})).toBe(true);
    expect(life.terminal(f.attempts.row(id),terminal)).toBe(false);
  }
  const release=admissions.release(child.taskId,child.turnId,original.receiptId);
  expect(release).toMatchObject({state:'released',drain:{originalReceiptId:original.receiptId,actualQueueReleased:true}});
  expect(life.terminal(f.attempts.row(id),terminal)).toBe(true);
  expect(f.attempts.settleTerminal(id).state).toBe('completed');expect(life.completed(f.attempts.row(id))).toBe(true);
  expect(life.authorizeBusinessRework(f.attempts.row(id),'business-rework')).toBe(true);
  expect(life.authorizeBusinessRework(f.attempts.row(id),'transient-retry')).toBe(false);
  budget.settle(child.operationId,original.receiptId);
  // This row is the explicitly controlled acceptance/notification boundary;
  // the actual DelegationService is separately exercised with scripted
  // driver events in the independent delegation-service test.
  f.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07T06:00:00.000Z',child.agentAttemptId);
  return {terminal,original,release,quality:f.quality.refreshNode(f.runId,f.attempts.row(id).node_key)};
 }
 return {queue,budget,admissions,life,privateRoot,begin,issue,complete};
}
it('DEV12 independent M14 lifecycle: actual shared-directory queue and exact terminal/run/admission release events are jointly required',()=>{
 const hooks:{life?:M14AttemptLifecycleAuthority}={},f=executionFixture({withReview:false,privateLead:true,lifecycleHooks:hooks,
   authorAccess:{mode:'write',workspace:'shared-directory',policyRef:'controlled-local-policy',paths:[{path:'sample.md',operation:'write'}]}});
 const x=exactLifecycleFixture(f,hooks),a=f.reserve('one'),pending=x.begin(a.id),child=x.issue(pending);
 expect(child.queueId).toBeTruthy();expect(f.dir===f.store.task(child.taskId)?.cwd).toBe(true);
 const other=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.dir,title:'Ordinary actual next writer',selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}});
 const later=x.queue.enter(other,directoryIdentity(f.dir,[f.dir]).identity);expect(x.queue.canAcquire(later.queue_id)).toBe(false);
 expect(x.queue.forTask(other)?.state).toBe('queued');
 const artifact=f.publish(a.id,child);f.validation(a.id,child,artifact.ref);
 const exact=x.complete(a.id,child);expect(exact.quality.status).toBe('PASS');
 expect(x.queue.get(child.queueId!)?.state).toBe('released');
 expect(x.queue.acquire(later.queue_id)).toBe(true);expect(x.queue.get(later.queue_id)?.state).toBe('active');
 expect(x.life.terminal(f.attempts.row(a.id),{...exact.terminal,task_id:other})).toBe(false);
 expect(x.life.terminal(f.attempts.row(a.id),{...exact.terminal,run_id:randomUUID()})).toBe(false);
 expect(x.life.terminal(f.attempts.row(a.id),{...exact.terminal,turn_id:randomUUID()})).toBe(false);
 expect(x.life.terminal(f.attempts.row(a.id),{...exact.terminal,status:'failed'})).toBe(false);
 // Loss of individual retained evidence is independently tested against
 // the original private SQLite, via rolled-back isolated integrity states.
 const invalidate=(sql:string,params:unknown[])=>{
  const rollback=new Error('restore original local integrity evidence');
  expect(()=>f.db.transaction(()=>{expect(f.db.prepare(sql).run(...params).changes).toBe(1);expect(x.life.terminal(f.attempts.row(a.id),exact.terminal)).toBe(false);
   expect(x.life.authorizeBusinessRework(f.attempts.row(a.id),'business-rework')).toBe(false);throw rollback;})()).toThrow(rollback.message);
  expect(x.life.completed(f.attempts.row(a.id))).toBe(true);
 };
 invalidate("DELETE FROM agent_events WHERE task_id=? AND event_type='turn.ended' AND json_extract(payload,'$.turnId')=?",[child.taskId,child.turnId]);
 invalidate("DELETE FROM agent_events WHERE task_id=? AND event_type='bot.admission.released' AND json_extract(payload,'$.admissionId')=?",[child.taskId,child.admissionId]);
 invalidate("DELETE FROM bot_work_events WHERE work_id=? AND kind='member-admission-released' AND causation_id=?",[f.work.id,child.admissionId]);
 invalidate('UPDATE agent_directory_queue SET ended_at=NULL WHERE queue_id=?',[child.queueId]);
 invalidate("UPDATE agent_delegation_attempts SET child_turn_id=? WHERE attempt_id=?",[f.actor.turnId,child.agentAttemptId]);
 expect(x.queue.release(later.queue_id,{nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true})).toBe(true);
 console.info('DEV12-lifecycle-data',JSON.stringify({workRun:f.runId,attempt:a.id,actualQueue:child.queueId,queue:f.db.prepare('SELECT * FROM agent_directory_queue WHERE queue_id=?').get(child.queueId),laterQueue:later.queue_id,child,originalReceipt:exact.original,actualRelease:exact.release,releaseWorkEvent:f.db.prepare("SELECT id,seq,payload_json FROM bot_work_events WHERE kind='member-admission-released' AND causation_id=?").get(child.admissionId),releaseM14Event:f.db.prepare("SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='bot.admission.released'").get(child.taskId),allIndependentEvidenceRequired:true,actualACL:false,controlledDrain:true}));
});
it('DEV12 independent private-workspace ledger: same-name role drafts are different actual roots; business rework uses the exact previous root, Task and M14 attempt receipt',async()=>{
 const hooks:{life?:M14AttemptLifecycleAuthority}={},f=executionFixture({privateLead:true,lifecycleHooks:hooks}),x=exactLifecycleFixture(f,hooks),{readFileSync,readdirSync,lstatSync}=await import('node:fs'),{createHash}=await import('node:crypto');
 const hash=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
 writeFileSync(join(f.dir,'project-private-original.md'),'ordinary project sample must not be copied');
 const author=f.reserve('one'),first=x.begin(author.id),rootA=first.workspace!;
 expect(rootA.path).not.toBe(f.dir);expect(readdirSync(rootA.path)).toEqual(['drafts']);
 const draftA=join(rootA.path,'drafts','same-name.md');writeFileSync(draftA,'Author original draft bytes');const aHash=hash(draftA);
 const a=x.issue(first),v1=f.publish(author.id,a);f.validation(author.id,a,v1.ref);
 expect(()=>f.attempts.reserveReattempt({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},f.input('one','premature'),author.id,'business-rework')).toThrow('安全');
 const doneA=x.complete(author.id,a);expect(doneA.quality.status).toBe('WAITING');
 const review=f.reserve('review'),second=x.begin(review.id),rootB=second.workspace!;
 expect(rootB.path).not.toBe(rootA.path);expect(rootB.identity).not.toBe(rootA.identity);expect(readdirSync(rootB.path)).toEqual(['drafts']);
 const draftB=join(rootB.path,'drafts','same-name.md');writeFileSync(draftB,'Reviewer separate draft bytes');const bHash=hash(draftB);
 const b=x.issue(second);expect(f.store.task(a.taskId)?.title).toBe(f.store.task(b.taskId)?.title);expect(f.store.task(a.taskId)?.cwd).toBe(rootA.path);expect(f.store.task(b.taskId)?.cwd).toBe(rootB.path);
 const report=f.publish(review.id,b,'report','review');f.validation(review.id,b,report.ref);f.reviewOutcome(review.id,b,v1.ref,report.ref,'FAIL');x.complete(review.id,b);
 expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');
 const rework=f.attempts.reserveReattempt({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId},f.input('one','Original authorized business rework'),author.id,'business-rework'),same=x.begin(rework.id,a);
 expect(same.workspace).toEqual(rootA);expect(same.taskId).toBe(a.taskId);expect(same.delegationId).toBe(a.delegationId);expect(same.agentAttemptId).not.toBe(a.agentAttemptId);
 expect(()=>x.privateRoot.current(f.attempts.row(author.id))).toThrow('不属于当前');
 expect(x.privateRoot.current(f.attempts.row(rework.id))).toEqual(rootA);
 expect(hash(draftA)).toBe(aHash);expect(hash(draftB)).toBe(bHash);
 const records=f.db.prepare('SELECT * FROM bot_private_workspaces ORDER BY node_key').all() as any[];
 expect(records).toHaveLength(2);expect(records.find(r=>r.node_key==='one')).toMatchObject({first_attempt_id:author.id,current_attempt_id:rework.id,physical_path:rootA.path,device:rootA.device,inode:rootA.inode});
 expect(records.find(r=>r.node_key==='review')).toMatchObject({first_attempt_id:review.id,current_attempt_id:review.id,physical_path:rootB.path});
 const next=x.issue(same);expect(next.bindingId).toBe(a.bindingId);expect(next.runId).not.toBe(a.runId);expect(next.turnId).not.toBe(a.turnId);
 const v2=f.publish(rework.id,next);expect(v2.ref.ordinal).toBe(2);expect(f.repo.exact(f.runId,v1.ref).markdown).toBe(v1.markdown);expect(f.repo.history(f.runId,v1.artifactId)).toHaveLength(2);
 f.validation(rework.id,next,v2.ref);x.complete(rework.id,next);
 expect(hash(draftA)).toBe(aHash);expect(hash(draftB)).toBe(bHash);
 expect(lstatSync(join(rootA.path,'drafts')).isSymbolicLink()).toBe(false);
 // Controlled local directory identity substitution check, no real ACL.
 rmSync(join(rootA.path,'drafts'),{recursive:true});symlinkSync(join(rootB.path,'drafts'),join(rootA.path,'drafts'),'dir');
 expect(()=>x.privateRoot.current(f.attempts.row(rework.id))).toThrow('身份变化');expect(hash(draftB)).toBe(bHash);
 console.info('DEV12-private-ledger-data',JSON.stringify({recordedRoots:records,oldAttempt:author.id,newAttempt:rework.id,oldM14Child:a,newM14Child:next,independentReviewer:b,oldVersion:v1.ref,newVersion:v2.ref,draftHashes:[aHash,bHash],sameTitle:true,originalTask:true,originalRoot:true,originalBinding:true,symlinkRejected:true,controlledAcceptanceDrain:true,actualACL:false}));
});

// Distinct requests accepted in the same clock millisecond are still
// ordered by their actual acceptance into the stable member's ready queue.
// No private DB is rewritten to simulate this; the services share one clock
// and receive deliberately ordered requests while an earlier owner holds it.
it.each(['group-first','work-first'] as const)('DEV12 independent group/Work same-ms stable FIFO: %s original request must not be bypassed by later ready request',async(order)=>{
 const f=admissionFixture(),clock=()=>timestamp,runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:f.owner,pid:process.pid,startedAt:null}});
 const tasks=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('No provider or automatic native work in this local fixture');}});
 const native:BotGroupNativeAuthority={available:()=>true,inspect:(target,spec)=>({ready:true,qualification:{driverId:'codex-app-server',tier:'ask',proof:{id:'controlled-fifo-native',digest:botCanonicalDigest({target,role:spec.payloadDigest})}}}),
   capabilityForLaunch:()=>null,currentCapability:()=>null,authorize:()=>false,drain:()=>null};
 const conv=new BotGroupConversationService({store:f.store,tasks:{kick:()=>{}},runs,teams:f.teams,works:f.works,root:join(realpathSync(f.root),'same-ms-group-private'),ownerEpoch:f.owner,earlierWorkReady:(member,time)=>f.admissions.hasEarlierReady(member,time)},native,clock);
 f.admissions.attachGroupQueue((m,time)=>conv.earlierReady(m,time));
 const prep=new BotPreparationService({store:f.store,tasks,works:f.works,teams:f.teams,actors:f.actors}),
   groups=new BotGroupService(f.works,f.teams,f.store,prep,clock,conv);
 try{
  const prior=f.pending(f.makeWork(),f.leader);expect(f.claim(prior).granted).toBe(true);
  const pushGroup=()=>groups.send({projectId:'project',teamId:f.team.id,groupId:f.team.groupId,kind:'question',requestId:randomUUID(),text:'Ordinary same-ms order question',directoryId:'dir'});
  const pushWork=()=>{const p=f.pending(f.makeWork(),f.leader);expect(f.claim(p).granted).toBe(false);return p;};
  let group:ReturnType<typeof pushGroup>,work:ReturnType<typeof pushWork>;
  if(order==='group-first'){group=pushGroup();work=pushWork();}else{work=pushWork();group=pushGroup();}
  expect(group.state).toBe('queued');expect(conv.claim(group.taskId!,group.turnId!)).toBe(false);
  const ga=f.db.prepare('SELECT * FROM bot_group_question_admissions WHERE message_id=?').get(group.id) as any,
    wa=f.db.prepare('SELECT * FROM bot_admissions WHERE task_id=? AND turn_id=?').get(work.taskId,work.turnId) as any;
  expect(ga.created_at).toBe(wa.created_at);expect(ga.state).toBe('queued');expect(wa.state).toBe('queued');
  const gEvent=f.db.prepare("SELECT seq FROM agent_events WHERE task_id=? AND event_type='bot.group.question.accepted'").pluck().get(group.taskId!) as number;
  const wEvent=f.db.prepare("SELECT seq FROM bot_work_events WHERE kind='member-admission-queued' AND causation_id=?").pluck().get(wa.id);
  const oldRun=f.issue(prior);f.store.endTurn(prior.turnId,'completed');f.store.finishRun(oldRun,prior.taskId,'stopped',null);
  f.admissions.release(prior.taskId,prior.turnId,originalM14TurnTerminal(f.store,prior.taskId,prior.turnId)!.receiptId);
  const attemptLater=order==='group-first'?f.claim(work).granted:conv.claim(group.taskId!,group.turnId!);
  const currentGroup=f.db.prepare('SELECT state FROM bot_group_question_admissions WHERE message_id=?').pluck().get(group.id),
    currentWork=f.db.prepare('SELECT state FROM bot_admissions WHERE id=?').pluck().get(wa.id);
  console.info('DEV12-group-same-ms-data',JSON.stringify({actualAcceptanceOrder:order,sharedClock:ga.created_at,groupMessageId:group.id,groupTask:group.taskId,groupTurn:group.turnId,groupEventSeq:gEvent,workAdmissionId:wa.id,workTask:work.taskId,workTurn:work.turnId,workEventSeq:wEvent,firstPriorEnded:true,attemptLater,expectedLaterGranted:false,currentGroup,currentWork,actualNative:false}));
  expect(attemptLater,'A later original request cannot bypass the earlier ready request merely because the clock timestamp is identical').toBe(false);
  const attemptEarlier=order==='group-first'?conv.claim(group.taskId!,group.turnId!):f.claim(work).granted;
  expect(attemptEarlier).toBe(true);
 }finally{conv.close();await runs.closeAll();}
});

// DEV13 narrow independent FIFO boundary tests. Actual group/Work/SQLite
// sequence receipt, controlled native qualification and terminal/drain only.
function independentFifoFixture(clockStart=timestamp){
 const f=admissionFixture(),store=f.store;let clock=clockStart;
 const now=()=>clock,setClock=(value:number)=>{clock=value;};
 const runs=new AgentRunService({store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:f.owner,pid:process.pid,startedAt:null}}),
  tasks=new AgentTaskService({store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('No real provider in private FIFO fixture');}});
 const native:BotGroupNativeAuthority={available:()=>true,inspect:(target,spec)=>({ready:true,qualification:{driverId:'codex-app-server',tier:'ask',proof:{id:'controlled-fifo-qualification',digest:botCanonicalDigest({target,role:spec.payloadDigest})}}}),
  capabilityForLaunch:()=>null,currentCapability:()=>null,authorize:()=>false,
  drain:(_target,original)=>({originalReceiptId:original.receiptId,digest:botCanonicalDigest(original),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true})};
 const admissions=new BotAdmissionService(store,f.queue,f.actors,f.plans,f.attempts,f.quality,f.budget,f.owner,f.resource,now),
   conv=new BotGroupConversationService({store,tasks:{kick:()=>{}},runs,teams:f.teams,works:f.works,root:join(realpathSync(f.root),'controlled-member-fifo'),ownerEpoch:f.owner,
    earlierWorkReady:(member,sequence)=>admissions.hasEarlierReady(member,sequence)},native,now);
 admissions.attachGroupQueue((member,sequence)=>conv.earlierReady(member,sequence));
 // As in the DEV12 actual group fixture, real AgentTaskService automatic pump
 // must not treat controlled group/work turns as ordinary native submissions.
 tasks.attachManagedWork({isManagedTask:id=>conv.owns(id)||f.actors.isManagedTask(id),isWorkOwnedTask:id=>conv.owns(id)||f.actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,readOnlyTask:id=>conv.owns(id),conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
 const groups=new BotGroupService(f.works,f.teams,store,new BotPreparationService({store,tasks,works:f.works,teams:f.teams,actors:f.actors}),now,conv),scope={projectId:'project',teamId:f.team.id,groupId:f.team.groupId};
 const groupInput=(text:string)=>({...scope,kind:'question' as const,requestId:randomUUID(),directoryId:'dir',text});
 const pushGroup=(text:string)=>{const input=groupInput(text),message=groups.send(input);expect(message.state).toBe('queued');return {input,message,taskId:message.taskId!,turnId:message.turnId!,id:message.id};};
 const pushWork=(member=f.leader,dirId='dir')=>{const pending=f.pending(f.makeWork(dirId),member);return {...pending,grant:admissions.tryClaim(pending.taskId,pending.turnId)};};
 const workClaim=(p:ReturnType<typeof pushWork>)=>admissions.tryClaim(p.taskId,p.turnId).granted,
   groupClaim=(p:ReturnType<typeof pushGroup>)=>conv.claim(p.taskId,p.turnId);
 const seq=(lane:'group'|'work',id:string)=>f.db.prepare('SELECT sequence FROM bot_member_queue_order WHERE '+(lane==='group'?'group_message_id':'work_admission_id')+'=?').pluck().get(id) as number|undefined;
 const workSeq=(w:ReturnType<typeof pushWork>)=>seq('work',w.grant.admission!.id),groupSeq=(g:ReturnType<typeof pushGroup>)=>seq('group',g.id);
 const close=async()=>{conv.close();await runs.closeAll();};
 function releaseWork(p:ReturnType<typeof pushWork>){
  const runId=f.issue(p);store.endTurn(p.turnId,'completed');store.finishRun(runId,p.taskId,'stopped',null);
  return admissions.release(p.taskId,p.turnId,originalM14TurnTerminal(store,p.taskId,p.turnId)!.receiptId);
 }
 const groupBindings=new Map<string,string>();
 async function releaseGroup(g:ReturnType<typeof pushGroup>){
  const task=store.task(g.taskId)!,selection=JSON.parse(task.selection_json);
  let binding=groupBindings.get(g.taskId);
  if(!binding){binding=store.createBinding({task_id:g.taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(g.taskId),state_root:join(f.root,'controlled-fifo-native-state'),cwd_identity:task.cwd});store.confirmNative(binding,'controlled-fifo-native-'+g.taskId);groupBindings.set(g.taskId,binding);}
  const runId=randomUUID(),generation=store.nextGeneration(binding);
  store.insertRun({runId,taskId:g.taskId,projectId:'project',driverId:'codex-app-server',bindingId:binding,generation,owner:{instanceId:f.owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(runId)});
  store.attachRunProcess(runId,g.taskId,1234,null);
  expect(conv.beforeNativeIssue(g.taskId,g.turnId,runId,{model:selection.model,effort:selection.effort,tier:selection.tier})).toBe(true);
  store.dispatchTurn(g.turnId,runId);store.startTurn(g.turnId,'controlled-fifo-turn-'+randomUUID());store.endTurn(g.turnId,'completed');store.finishRun(runId,g.taskId,'stopped',null);
  await new Promise(r=>setTimeout(r,0));
  expect(f.db.prepare('SELECT state FROM bot_group_question_admissions WHERE message_id=?').pluck().get(g.id)).toBe('released');
 }
 return {...f,now,setClock,groups,groupInput,pushGroup,pushWork,workClaim,groupClaim,workSeq,groupSeq,seq,admissions,conv,close,releaseWork,releaseGroup};
}
it('DEV13 independent FIFO same-millisecond two questions on one actual hidden group carrier are ordered by original shared sequence',async()=>{
 const f=independentFifoFixture();
 try{
  const first=f.pushGroup('First exact group input'),second=f.pushGroup('Second exact group input');
  expect(first.taskId).toBe(second.taskId);expect(first.turnId).not.toBe(second.turnId);
  expect(f.groupSeq(first)).toBeLessThan(f.groupSeq(second)!);
  expect(f.db.prepare('SELECT DISTINCT created_at FROM bot_group_question_admissions').pluck().all()).toEqual([timestamp]);
  expect(f.groupClaim(second)).toBe(false);expect(f.groupClaim(first)).toBe(true);expect(f.groupClaim(second)).toBe(false);
  await f.releaseGroup(first);
  const secondGrant=f.groupClaim(second);
  console.info('DEV13-group-order-diagnostic',JSON.stringify({secondGrant,first:f.store.inputForTurn(first.turnId),second:f.store.inputForTurn(second.turnId),ownerRows:f.db.prepare('SELECT message_id,state,owner_epoch,run_id FROM bot_group_question_admissions ORDER BY rowid').all(),events:f.db.prepare("SELECT seq,event_type,payload FROM agent_events WHERE task_id=? ORDER BY seq").all(second.taskId)}));
  expect(secondGrant).toBe(true);
  const count=f.db.prepare('SELECT count(*) FROM bot_member_queue_order').pluck().get();
  expect(f.groups.send(first.input)).toMatchObject({id:first.id,taskId:first.taskId,turnId:first.turnId});expect(f.db.prepare('SELECT count(*) FROM bot_member_queue_order').pluck().get()).toBe(count);
  expect(f.db.prepare('SELECT source FROM bot_member_queue_order WHERE group_message_id=?').pluck().get(first.id)).toBe('actual-accepted');
  await f.releaseGroup(second);
  console.info('DEV13-fifo-same-group-data',JSON.stringify({sameCarrier:first.taskId,first: {id:first.id,turn:first.turnId,sequence:f.groupSeq(first)},second:{id:second.id,turn:second.turnId,sequence:f.groupSeq(second)},clock:timestamp,repeatedOriginalDidNotAppend:true,proof:'actual SQLite order, controlled native/drain'}));
 }finally{await f.close();}
});
it.each(['group-first','work-first'] as const)('DEV13 independent FIFO clock rollback cannot reorder original cross-lane %s acceptance',async(order)=>{
 const f=independentFifoFixture(timestamp-1000);
 try{
  const busy=f.pushWork();expect(busy.grant.granted).toBe(true);
  f.setClock(timestamp+100);let g:ReturnType<typeof f.pushGroup>,w:ReturnType<typeof f.pushWork>;
  if(order==='group-first'){g=f.pushGroup('Earlier real group request before clock rollback');f.setClock(timestamp-100);w=f.pushWork();}
  else{w=f.pushWork();f.setClock(timestamp-100);g=f.pushGroup('Later real group request after clock rollback');}
  expect(w.grant.granted).toBe(false);expect(f.groupClaim(g)).toBe(false);
  const times={group:f.db.prepare('SELECT created_at FROM bot_group_question_admissions WHERE message_id=?').pluck().get(g.id),work:f.db.prepare('SELECT created_at FROM bot_admissions WHERE id=?').pluck().get(w.grant.admission!.id)},
   sequences={group:f.groupSeq(g),work:f.workSeq(w)};
  if(order==='group-first'){expect(sequences.group).toBeLessThan(sequences.work!);expect(times.group).toBeGreaterThan(times.work as number);}
  else{expect(sequences.work).toBeLessThan(sequences.group!);expect(times.work).toBeGreaterThan(times.group as number);}
  f.releaseWork(busy);
  if(order==='group-first'){expect(f.workClaim(w)).toBe(false);expect(f.groupClaim(g)).toBe(true);await f.releaseGroup(g);expect(f.workClaim(w)).toBe(true);f.releaseWork(w);}
  else{expect(f.groupClaim(g)).toBe(false);expect(f.workClaim(w)).toBe(true);f.releaseWork(w);expect(f.groupClaim(g)).toBe(true);await f.releaseGroup(g);}
  console.info('DEV13-fifo-rollback-data',JSON.stringify({order,times,sequences,g:{message:g.id,task:g.taskId,turn:g.turnId},w:{id:w.grant.admission!.id,task:w.taskId,turn:w.turnId},lateBlockedBeforePriorRelease:true,actualNative:false}));
 }finally{await f.close();}
});
it('DEV13 independent FIFO stable old same-member Work lease survives actual display-only revision and precedes later Work/group across revisions',async()=>{
 const f=independentFifoFixture();
 try{
  const old=f.leader,w1=f.pushWork(old),w2=f.pushWork(old);expect(w1.grant.granted).toBe(true);expect(w2.grant.granted).toBe(false);
  const updated=f.teams.updateMember({projectId:'project',teamId:f.team.id,instanceId:old.id,expectedRevisionId:old.revision.id,config:{...old.revision.config,name:'Future display name'},review:old.revision.review});
  const member=f.teams.getTeam({projectId:'project',teamId:f.team.id}).members.find(m=>m.id===old.id)!;
  expect(member.id).toBe(old.id);expect(member.revision.id).not.toBe(old.revision.id);
  const w3=f.pushWork(member),g=f.pushGroup('Current role revision group question');
  expect(w3.grant.granted).toBe(false);expect(g.message.recipient?.revisionId).toBe(member.revision.id);expect(f.groupClaim(g)).toBe(false);
  expect(f.workSeq(w1)).toBeLessThan(f.workSeq(w2)!);expect(f.workSeq(w2)).toBeLessThan(f.workSeq(w3)!);expect(f.workSeq(w3)).toBeLessThan(f.groupSeq(g)!);
  expect(f.store.inputForTurn(w2.turnId)?.status).toBe('accepted');
  f.releaseWork(w1);expect(f.groupClaim(g)).toBe(false);expect(f.workClaim(w3)).toBe(false);expect(f.workClaim(w2)).toBe(true);
  f.releaseWork(w2);expect(f.groupClaim(g)).toBe(false);expect(f.workClaim(w3)).toBe(true);f.releaseWork(w3);
  expect(f.groupClaim(g)).toBe(true);await f.releaseGroup(g);
  console.info('DEV13-fifo-stable-member-data',JSON.stringify({member:old.id,oldRevision:old.revision.id,newRevision:member.revision.id,workIds:[w1.workId,w2.workId,w3.workId],orders:[f.workSeq(w1),f.workSeq(w2),f.workSeq(w3),f.groupSeq(g)],group:g.id,actualNative:false,displayOnly:true}));
 }finally{await f.close();}
});
it.each(['group','work'] as const)('DEV13 independent FIFO missing %s shared order receipt blocks only its stable member and never a ready unrelated member',async(missingLane)=>{
 const f=independentFifoFixture();
 try{
  const busy=f.pushWork();expect(busy.grant.granted).toBe(true);const g=f.pushGroup('Original ready group question'),w=f.pushWork();expect(w.grant.granted).toBe(false);f.releaseWork(busy);
  const lost=missingLane==='group'?f.groupSeq(g):f.workSeq(w);expect(lost).toBeTruthy();
  // One private original order record is deliberately missing; test the
  // host fail-closed state directly. No foreign resource or actual system.
  expect(f.db.prepare('DELETE FROM bot_member_queue_order WHERE sequence=?').run(lost).changes).toBe(1);
  expect(f.groupClaim(g)).toBe(false);const blocked=f.admissions.tryClaim(w.taskId,w.turnId);expect(blocked.granted).toBe(false);
  expect(f.db.prepare('SELECT state FROM bot_group_question_admissions WHERE message_id=?').pluck().get(g.id)).toBe('queued');
  expect(f.db.prepare('SELECT state FROM bot_admissions WHERE id=?').pluck().get(w.grant.admission!.id)).toBe('queued');
  expect(f.queue.forTask(w.taskId)).toBeUndefined();expect(f.budget.summary(w.workId).operations).toEqual([]);
  const independent=f.pushWork(f.author,'second-dir');expect(independent.grant.granted).toBe(true);
  expect(f.workSeq(independent)).toBeTruthy();f.releaseWork(independent);
  console.info('DEV13-fifo-missing-data',JSON.stringify({missingLane,lost,member:f.leader.id,ordinaryGroup:g.id,waitingWork:w.grant.admission!.id,blockedReason:blocked.admission?.reason,localQueuedOnly:true,otherMember:f.author.id,otherGranted:true,actualNative:false}));
 }finally{await f.close();}
});

// Missing member-order evidence is a local member-only block. A ready
// unrelated member may use the same registered shared directory because
// the invalid-order task has acquired neither a member slot nor a resource.
it.each(['group','work'] as const)('DEV13 independent FIFO missing %s receipt must not leave an earlier partial shared-write queue that blocks another member',async(missingLane)=>{
 const f=independentFifoFixture();
 try{
  const busy=f.pushWork();expect(busy.grant.granted).toBe(true);
  const group=f.pushGroup('Original same-member good group question'),p=f.pending(f.makeWork(),f.leader,'shared-write'),queued=f.admissions.tryClaim(p.taskId,p.turnId);
  expect(queued.granted).toBe(false);expect(f.queue.forTask(p.taskId)).toBeUndefined();f.releaseWork(busy);
  const lost=f.seq(missingLane,missingLane==='group'?group.id:queued.admission!.id)!;
  expect(f.db.prepare('DELETE FROM bot_member_queue_order WHERE sequence=?').run(lost).changes).toBe(1);
  const failed=f.admissions.tryClaim(p.taskId,p.turnId);expect(failed.granted).toBe(false);
  const partial=f.queue.forTask(p.taskId),other=f.pending(f.makeWork(),f.author,'shared-write'),otherGrant=f.admissions.tryClaim(other.taskId,other.turnId);
  console.info('DEV13-fifo-missing-shared-data',JSON.stringify({missingLane,lost,member:f.leader.id,blockedReason:failed.admission?.reason,blockedTask:p.taskId,chainedQueue:partial??null,other:other.taskId,otherMember:f.author.id,otherGrant:otherGrant.granted,otherReason:otherGrant.admission?.reason,samePhysicalRoot:f.dir,expectedPartialQueue:null,expectedOtherGrant:true,actualNative:false}));
  expect(f.groupClaim(group)).toBe(false);
  expect(f.budget.summary(p.workId).operations).toEqual([]);
  expect(partial,'Missing common order is not eligible for a write-queue position').toBeUndefined();
  expect(otherGrant.granted,'Unrelated ready stable member must not be blocked by missing-order input despite same root').toBe(true);
 }finally{await f.close();}
});

// Genuine legacy 0052 private SQLite, populated by the exact unchanged
// DEV12 admission/group service snapshots (test-only module copies). Use
// the production bundled migration runner, actual reopen and duplicate
// original key; no historical cross-lane timestamp tie is claimed proved.
it('DEV13 independent 0052 to 0053 migration retains actual legacy queue rows, local lane order under rollback/time ties, and idempotent reopen/new acceptance',async()=>{
 const f=admissionFixture({legacyMigrations:true}),store=f.store,legacyAdmission=await import('./legacy-dev12-admission.fixture'),legacyGroup=await import('./legacy-dev12-group-conversation.fixture');
 let clock=timestamp,oldGroup:InstanceType<typeof legacyGroup.BotGroupConversationService>|undefined,newGroup:BotGroupConversationService|undefined;
 const now=()=>clock,root=join(realpathSync(f.root),'legacy-exact-group'),runs=new AgentRunService({store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:f.owner,pid:process.pid,startedAt:null}}),
  tasks=new AgentTaskService({store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('No provider/native in private migration fixture');}});
 const native:BotGroupNativeAuthority={available:()=>true,inspect:(target,spec)=>({ready:true,qualification:{driverId:'codex-app-server',tier:'ask',proof:{id:'controlled-legacy-fifo-proof',digest:botCanonicalDigest({target,role:spec.payloadDigest})}}}),
   capabilityForLaunch:()=>null,currentCapability:()=>null,authorize:()=>false,drain:()=>null};
 const oldAd=new legacyAdmission.BotAdmissionService(store,f.queue,f.actors,f.plans,f.attempts,f.quality,f.budget,f.owner,f.resource,now);
 try{
  expect(bundledMigrations().at(-2)?.tag).toBe('0052_bot_group_conversations');expect(bundledMigrations().at(-1)?.tag).toBe('0053_bot_member_queue_order');
  expect(f.db.prepare('SELECT count(*) FROM __drizzle_migrations').pluck().get()).toBe(bundledMigrations().length-1);
  expect(f.db.prepare("SELECT name FROM sqlite_master WHERE name='bot_member_queue_order'").get()).toBeUndefined();
  oldGroup=new legacyGroup.BotGroupConversationService({store,tasks:{kick:()=>{}},runs,teams:f.teams,works:f.works,root,ownerEpoch:f.owner,earlierWorkReady:(member,time)=>oldAd.hasEarlierReady(member,time)},native,now);
  oldAd.attachGroupQueue((member,time)=>oldGroup!.earlierReady(member,time));
  tasks.attachManagedWork({isManagedTask:id=>(newGroup?.owns(id)??oldGroup?.owns(id))||f.actors.isManagedTask(id),isWorkOwnedTask:id=>(newGroup?.owns(id)??oldGroup?.owns(id))||f.actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,readOnlyTask:id=>!!(newGroup?.owns(id)??oldGroup?.owns(id)),conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
  const prep=new BotPreparationService({store,tasks,works:f.works,teams:f.teams,actors:f.actors}),scope={projectId:'project',teamId:f.team.id,groupId:f.team.groupId},
   oldGroups=new BotGroupService(f.works,f.teams,store,prep,now,oldGroup as never);
  const addWork=()=>{const p=f.pending(f.makeWork(),f.leader);return {...p,claim:oldAd.tryClaim(p.taskId,p.turnId)};};
  const addQuestion=(text:string)=>{const input={...scope,kind:'question' as const,requestId:randomUUID(),directoryId:'dir',text};const message=oldGroups.send(input);expect(message.state).toBe('queued');return {input,message};};
  const busy=addWork();expect(busy.claim.granted).toBe(true);
  clock=timestamp+300;const firstWork=addWork();expect(firstWork.claim.granted).toBe(false);
  clock=timestamp+300;const firstGroup=addQuestion('Legacy original first group');
  clock=timestamp+120;const secondWork=addWork();expect(secondWork.claim.granted).toBe(false);
  clock=timestamp+100;const secondGroup=addQuestion('Legacy original second group');
  expect(firstGroup.message.taskId).toBe(secondGroup.message.taskId);
  expect(oldGroup.claim(firstGroup.message.taskId!,firstGroup.message.turnId!)).toBe(false);
  // One previously issued/released Work and four original queued rows.
  const binding=store.createBinding({task_id:busy.taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(busy.taskId),state_root:join(f.root,'legacy-private-state'),cwd_identity:busy.cwd});
  store.confirmNative(binding,'controlled-legacy-binding');const runId=randomUUID();
  store.insertRun({runId,taskId:busy.taskId,projectId:'project',driverId:'codex-app-server',bindingId:binding,generation:1,owner:{instanceId:f.owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(runId)});
  store.attachRunProcess(runId,busy.taskId,1234,null);oldAd.beforeNativeIssue(busy.taskId,busy.turnId,runId,{model:'sample',effort:'high',tier:'ask'});
  store.dispatchTurn(busy.turnId,runId);store.startTurn(busy.turnId,'controlled-legacy-actual-turn');store.endTurn(busy.turnId,'completed');store.finishRun(runId,busy.taskId,'stopped',null);
  const oldRelease=oldAd.release(busy.taskId,busy.turnId,originalM14TurnTerminal(store,busy.taskId,busy.turnId)!.receiptId);expect(oldRelease.state).toBe('released');
  oldGroup.close();oldGroup=undefined;
  const retained=(db:Database.Database)=>({work:db.prepare('SELECT * FROM bot_admissions ORDER BY sequence').all(),group:db.prepare('SELECT * FROM bot_group_question_admissions ORDER BY rowid').all(),
   messages:db.prepare('SELECT * FROM bot_group_messages ORDER BY sequence').all(),carrier:db.prepare('SELECT * FROM bot_group_conversations ORDER BY rowid').all(),
   turns:db.prepare('SELECT * FROM agent_turns ORDER BY rowid').all(),m14Events:db.prepare('SELECT * FROM agent_events ORDER BY rowid').all(),workEvents:db.prepare('SELECT * FROM bot_work_events ORDER BY rowid').all()});
  const old=retained(f.db),oldDigest=botCanonicalDigest(old),dbPath=join(f.root,'state.sqlite'),peer=new Database(dbPath);dbs.push(peer);peer.pragma('foreign_keys=ON');
  expect(old.work).toHaveLength(3);expect(old.group).toHaveLength(2);expect(botCanonicalDigest(retained(peer))).toBe(oldDigest);
  // Actual migration transaction failure cannot leave half table/trigger.
  expect(()=>runMigrations(peer,bundledMigrations(),{recordCommit:()=>{throw Error('controlled local 0053 commit receipt failure');}})).toThrow('0053 commit receipt failure');
  expect(peer.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'bot_member_queue_order%'").all()).toEqual([]);
  expect(peer.prepare('SELECT count(*) FROM __drizzle_migrations').pluck().get()).toBe(bundledMigrations().length-1);expect(botCanonicalDigest(retained(peer))).toBe(oldDigest);
  expect(runBundledMigrations(peer)).toEqual(['0053_bot_member_queue_order']);expect(botCanonicalDigest(retained(peer))).toBe(oldDigest);
  expect(peer.pragma('foreign_key_check')).toEqual([]);
  const orderRows=()=>peer.prepare('SELECT * FROM bot_member_queue_order ORDER BY sequence').all() as {sequence:number;member_id:string;work_admission_id:string|null;group_message_id:string|null;source:string}[];
  const before=orderRows();expect(before).toHaveLength(5);expect(before.every(row=>row.source==='historical-migration')).toBe(true);
  expect(new Set(before.map(row=>row.sequence)).size).toBe(5);
  const wseq=(id:string)=>before.find(row=>row.work_admission_id===id)!.sequence,gseq=(id:string)=>before.find(row=>row.group_message_id===id)!.sequence;
  expect(wseq(busy.claim.admission!.id)).toBeLessThan(wseq(firstWork.claim.admission!.id));expect(wseq(firstWork.claim.admission!.id)).toBeLessThan(wseq(secondWork.claim.admission!.id));
  expect(gseq(firstGroup.message.id)).toBeLessThan(gseq(secondGroup.message.id));
  // The exact original tie between lanes is unknowable from historical
  // timestamps alone. Verify the provenance is migration, not new acceptance.
  expect(old.work[1]).toMatchObject({created_at:timestamp+300});expect(old.group[0]).toMatchObject({created_at:timestamp+300});
  const originalOrderDigest=botCanonicalDigest(before);expect(runBundledMigrations(peer)).toEqual([]);expect(botCanonicalDigest(orderRows())).toBe(originalOrderDigest);
  const fresh=new BotAdmissionService(store,f.queue,f.actors,f.plans,f.attempts,f.quality,f.budget,f.owner,f.resource,now);
  newGroup=new BotGroupConversationService({store,tasks:{kick:()=>{}},runs,teams:f.teams,works:f.works,root,ownerEpoch:f.owner,earlierWorkReady:(m,seq)=>fresh.hasEarlierReady(m,seq)},native,now);
  fresh.attachGroupQueue((m,seq)=>newGroup!.earlierReady(m,seq));
  const groups=new BotGroupService(f.works,f.teams,store,prep,now,newGroup);
  const repeated=groups.send(firstGroup.input);expect(repeated).toMatchObject({id:firstGroup.message.id,taskId:firstGroup.message.taskId,turnId:firstGroup.message.turnId});
  expect(botCanonicalDigest(orderRows())).toBe(originalOrderDigest);
  const repeatedWork=fresh.tryClaim(secondWork.taskId,secondWork.turnId);expect(repeatedWork.admission?.id).toBe(secondWork.claim.admission!.id);
  expect(repeatedWork.granted).toBe(false);expect(botCanonicalDigest(orderRows())).toBe(originalOrderDigest);
  clock=timestamp-500;const newInput={...scope,kind:'question' as const,requestId:randomUUID(),directoryId:'dir',text:'New acceptance after migration'};
  const newMsg=groups.send(newInput);expect(newMsg.taskId).toBe(firstGroup.message.taskId);
  const newPending=f.pending(f.makeWork(),f.leader);const newWork=fresh.tryClaim(newPending.taskId,newPending.turnId);expect(newWork.granted).toBe(false);
  const after=orderRows();expect(after.slice(0,5)).toEqual(before);expect(after).toHaveLength(7);expect(after[5]).toMatchObject({group_message_id:newMsg.id,source:'actual-accepted'});expect(after[6]).toMatchObject({work_admission_id:newWork.admission!.id,source:'actual-accepted'});
  expect(after[5].sequence).toBeGreaterThan(Math.max(...before.map(v=>v.sequence)));expect(after[6].sequence).toBeGreaterThan(after[5].sequence);
  expect(groups.send(newInput)).toMatchObject({id:newMsg.id,turnId:newMsg.turnId});expect(fresh.tryClaim(newPending.taskId,newPending.turnId).admission?.id).toBe(newWork.admission!.id);expect(orderRows()).toEqual(after);
  newGroup.close();newGroup=undefined;peer.close();
  const restarted=new Database(dbPath);dbs.push(restarted);restarted.pragma('foreign_keys=ON');
  expect(runBundledMigrations(restarted)).toEqual([]);expect(restarted.prepare('SELECT * FROM bot_member_queue_order ORDER BY sequence').all()).toEqual(after);expect(restarted.pragma('foreign_key_check')).toEqual([]);
  console.info('DEV13-fifo-migration-data',JSON.stringify({oldManifestLast:'0052_bot_group_conversations',newLast:'0053_bot_member_queue_order',oldRawIdentityDigest:oldDigest,originalOrders:before,finalOrders:after,oldWorkStates:old.work,oldGroupStates:old.group,actualMigrationRollbackProved:true,allLegacyRowsRetained:true,perLaneBeforeTimeRollbackPreserved:true,historicalCrossLaneTieExactUnknowable:true,newActualSequenceAppend:true,SQLiteReopenIdempotent:true,actualNative:false}));
 }finally{oldGroup?.close();newGroup?.close();await runs.closeAll();}
});
