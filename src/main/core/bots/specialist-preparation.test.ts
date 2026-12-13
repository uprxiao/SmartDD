import {botWorkIdSchema} from '@shared/bot-work';
import Database from 'better-sqlite3';
import {afterEach,expect,it} from 'vitest';
import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {AgentRunService} from '../agent/agent-run-service';
import {DirectoryQueue} from '../agent/directory-queue';
import {BotAdmissionService,type AdmissionResourceAuthority} from './admission-service';
import {BotBudgetService} from './budget-service';
import {M14ManagedTurnBudget,originalM14TurnTerminal} from './m14-budget-authority';
import type {AgentTaskService} from '../agent/agent-task-service';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotWorkService} from './work-service';
import {BotActorService} from './actor-service';
import {BotPreparationService} from './preparation-service';
import {BotPlanService} from './plan-service';
import {BotContextRuntime} from './context-runtime';
import {BotPrivateLeadWorkspace} from './private-lead-workspace';
import {BotGroupService} from './group-service';
import {BotGroupConversationService,type BotGroupNativeAuthority} from './group-conversation';

const cleanups:(()=>void)[]=[];
afterEach(()=>{for(const close of cleanups.splice(0).reverse())close();});
const sha=(s:Buffer|string)=>createHash('sha256').update(s).digest('hex');
const ask='请整理产品需求和原型，先由产品经理明确业务限制。需求暂不确认。';
const spec='# 原始参考\n确认业务约束前只整理交接需求与原型。';
const mode='codex-app-server' as const;
function fixture(){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'draft-direct-'))),project=join(root,'project');
  mkdirSync(project,{mode:0o700});const sentinel=join(project,'original.txt');writeFileSync(sentinel,'original project content');
  const db=new Database(join(root,'state.sqlite'));
  db.pragma('foreign_keys=ON');runBundledMigrations(db);
  cleanups.push(()=>{db.close();rmSync(root,{recursive:true,force:true});});
  const projectId='draft-project',directoryId='draft-dir',clock=()=>Date.now();
  db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,'Only synthetic project',1,1);
  db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,project,1,1);
  db.exec("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('draft-lead','Synthetic lead','codex',1,1),('draft-pm','Synthetic PM','codex',1,1)");
  const store=new AgentStore(db),works=new BotWorkService(db,join(root,'content'),{now:clock,monotonic:()=>Math.floor(performance.now())});
  const config=new BotConfigurationService(db,join(root,'members'),{now:clock}),teams=new BotTeamService(config,clock,undefined,works.clock);
  const slots=['lead','product','design'].map((role,i)=>{
    const template=config.createTemplate({config:{name:role,description:'Synthetic scoped test only',avatar:{kind:'initials',color:'#226677'},
      roleKeys:[role],workTypeIds:[],model:{kind:'profile',profileId:i?'draft-pm':'draft-lead',model:'fixture-model',effort:'high'},
      skills:[],soul:'按原目标准备需求。',scope:'只读明确资料，不动正式项目。',sop:'按需由原负责人委派产品经理。'}});
    return {slotId:randomUUID(),templateId:template.id,templateRevisionId:template.revision.id};
  });
  const team=teams.createTeam({projectId,name:'Draft synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const lead=team.members.find(x=>x.id===team.leadInstanceId)!;
  const pm=team.members.find(x=>x.revision.config.roleKeys.includes('product'))!;
  const design=team.members.find(m=>m.revision.config.roleKeys.includes('design'))!;
  const actors=new BotActorService(works,teams,()=>true,clock);
  const leadDirectory=new BotPrivateLeadWorkspace(join(root,'private-lead'),store,clock);
  const proof={id:'Draft controlled test qualification',digest:sha('Draft reference permission boundary')};
  const kicks:string[]=[];
  const tasks={kick:(id:string)=>{kicks.push(id);},assertOrdinaryWorkDrained:()=>undefined,drainOrdinaryWorkRun:async()=>{},wakeNewWorkPreparation:()=>{}} as unknown as AgentTaskService;
  const st=lstatSync(project,{bigint:true}),source={directoryId,path:project,device:String(st.dev),inode:String(st.ino)};
  let qualified=true;
  const prep=new BotPreparationService({store,tasks,works,teams,actors,privateLeads:leadDirectory},{inspect:(work,member,cwd)=>{
    expect(member.id).toBe(lead.id);expect(cwd).toBe(project);
    return {ready:true,driverId:mode,tier:'ask',proof,privateDocuments:{methods:[],...(work.origin.kind==='task'?{source}:{})}};
  },inspectSpecialist:(_work,member,cwd)=>{
    expect([pm.id,design.id]).toContain(member.id);expect(cwd).toBe(project);
    return qualified?{ready:true,driverId:mode,tier:'ask',proof,privateDocuments:{methods:[]}}:{ready:false,reason:'准备成员不可用'};
  }});
  const runner=new AgentRunService({store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'draft-local',pid:process.pid,startedAt:null}});
  const groupNative:BotGroupNativeAuthority={available:()=>true,inspect:()=>({ready:true,qualification:{driverId:mode,tier:'ask',proof}}),
    capabilityForLaunch:()=>null,currentCapability:()=>null,authorize:()=>false,drain:()=>null,drainUnissued:()=>null};
  const normal=new BotGroupConversationService({store,tasks,runs:runner,teams,works,root:join(root,'private-group'),ownerEpoch:'draft-local'},groupNative);
  cleanups.push(()=>normal.close());
  const group=new BotGroupService(works,teams,store,prep,clock,normal),
    groupScope={projectId,teamId:team.id,groupId:team.groupId},
    attachment={kind:'upload' as const,name:'reference.md',mime:'text/markdown',base64:Buffer.from(spec).toString('base64')};
  const count=(name:string)=>Number(db.prepare('SELECT count(*) FROM '+name).pluck().get());
  const audit=()=>Object.fromEntries(['bot_works','bot_work_runs','bot_execution_attempts','bot_handoffs','bot_artifacts','agent_delegations','agent_tasks','agent_workspaces'].map(n=>[n,count(n)]));
  const projectFact=()=>({bytes:sha(readFileSync(sentinel)),paths:readdirSync(project)});
  const opening=async(origin:'group'|'task')=>{
    let taskId:string,workId:string,turnId:string;
    if(origin==='group'){
      const goal=await group.send({...groupScope,kind:'goal',text:ask,requestId:randomUUID(),directoryId,attachments:[attachment]});
      expect(goal).toMatchObject({kind:'goal',recipient:{id:lead.id},state:'queued'});
      taskId=goal.taskId!;workId=goal.workId!;
      const reply=await group.send({...groupScope,kind:'reply',workId,text:'一期只整理纸面验收，不允许开始研发。',requestId:randomUUID()});
      expect(reply).toMatchObject({taskId,workId,recipient:{id:lead.id},state:'queued'});
      expect(reply.turnId).not.toBe(goal.turnId);turnId=reply.turnId!;
    }else{
      taskId=store.createTask({projectId,dirId:directoryId,cwd:project,title:'Original ordinary task',
        selection:{driverId:mode,profileId:'draft-lead',model:'fixture-model',effort:'high',tier:'ask',carryExtensions:false}});
      const draft=works.createDraft({projectId,teamId:team.id,directoryId,origin:{kind:'task',taskId},clientRequestId:'draft-own-task-origin',
        requirement:{title:'Draft from original ordinary Task',markdown:ask,workTypeId:null,attachments:[attachment],acceptanceCriteria:[]}});
      workId=draft.id;
      const started=await prep.startByUser({projectId,teamId:team.id,workId,origin:{kind:'task',taskId}});
      expect(started).toMatchObject({state:'queued',taskId});
      turnId=store.queuedTurns(taskId)[0].turn_id;
    }
    const ownedOrigin=origin==='group'?{kind:'group' as const,groupId:team.groupId}:{kind:'task' as const,taskId};
    const scope={projectId,teamId:team.id,workId:botWorkIdSchema.parse(workId),origin:ownedOrigin};
    const work=works.getWork(scope);
    expect(work).toMatchObject({state:'draft',confirmation:null,run:null});
    const owner=actors.hostBindingForTask(taskId)!.binding;
    expect(owner).toMatchObject({work_id:workId,task_id:taskId,instance_id:lead.id,phase:'preparation',work_run_id:null,node_key:null});
    const privateClaim=leadDirectory.current({workId:work.id,taskId,memberId:lead.id,revisionId:owner.instance_revision_id});
    expect(privateClaim.path).not.toBe(project);
    expect(lstatSync(privateClaim.path).mode&0o777).toBe(0o700);
    expect(store.task(taskId)?.cwd).toBe(origin==='task'?project:privateClaim.path);
    expect(work.requirement.attachments[0].content.digest).toBe(sha(spec));
    return {workId,taskId,turnId,scope,work,privateClaim};
  };
  const active=(taskId:string,turnId:string,profileId:string)=>{
    const runId=randomUUID(),nativeId=randomUUID();
    const bindingId=store.createBinding({task_id:taskId,driver_id:mode,profile_id:profileId,
      continuation_hash:sha(taskId),state_root:join(root,'simulated-state'),cwd_identity:store.task(taskId)!.cwd});
    store.confirmNative(bindingId,nativeId);
    store.insertRun({runId,taskId,projectId,driverId:mode,bindingId,generation:1,owner:{instanceId:'fixture',pid:1,startedAt:null},launchPlanHash:sha(runId)});
    store.attachRunProcess(runId,taskId,1234,'test process');
    store.dispatchTurn(turnId,runId);store.startTurn(turnId,randomUUID());
    return {taskId,runId,turnId};
  };
  const open=async(origin:'group'|'task')=>{
    const entry=await opening(origin);
    const source=active(entry.taskId,entry.turnId,'draft-lead');
    const input={requestId:randomUUID(),memberId:pm.id,memberRevisionId:pm.revision.id,
      requirementRevisionId:entry.work.requirement.id,roleKey:'product',template:'requirements',instruction:'整理已知需求、原型范围和需要澄清的事项'};
    return {entry,source,input};
  };
  const context=new BotContextRuntime({store,actors,teams,works,plans:new BotPlanService(works,teams,actors,clock),
    attempts:{hostCurrentAttempt:()=>null} as never,artifacts:{} as never,admissions:{} as never,runs:runner,
    privateLeads:leadDirectory,preparation:prep});
  return {db,store,prep,actors,project,open,active,projectFact,audit,kicks,works,lead,pm,design,context,block:()=>{qualified=false;}};
}

it.each(['group','task'] as const)('keeps the manager and a private specialist task on the same unconfirmed %s work',async origin=>{
  const f=fixture(),before=f.projectFact(),{entry,source,input}=await f.open(origin);
  const issued=f.prep.requestMaterials(source,input);
  expect(issued.taskId).not.toBe(entry.taskId);
  expect(issued.workId).toBe(entry.workId);
  expect(f.actors.hostBindingForTask(issued.taskId)?.binding).toMatchObject({
    work_id:entry.workId,phase:'preparation',instance_id:f.pm.id,work_run_id:null,node_key:null});
  const cwd=f.store.task(issued.taskId)!.cwd;
  expect([entry.privateClaim.path,f.project]).not.toContain(cwd);
  expect(lstatSync(cwd).mode&0o777).toBe(0o700);
  expect(f.prep.requestMaterials(source,input)).toEqual(issued);
  expect(f.store.queuedTurns(issued.taskId)).toHaveLength(1);
  expect(f.kicks.filter(id=>id===issued.taskId)).toHaveLength(1);
  expect(()=>f.prep.requestMaterials(source,{...input,instruction:'changed'})).toThrow();
  expect(f.prep.preparationLeadIdentity(entry.scope)?.memberId).toBe(f.lead.id);
  expect(f.prep.status(entry.scope).taskId).toBe(entry.taskId);
  const specialist=f.active(issued.taskId,issued.turnId,'draft-pm');
  const pmIdentity=f.context.identity(specialist),leadIdentity=f.context.identity(source);
  const current=f.context.current(pmIdentity);
  expect(current.ref).toBe('preparation-handoff:'+input.requestId);
  expect(current.inputs.find(x=>x.ref===current.ref)).toMatchObject({digest:issued.handoff.digest,fullReadRequired:true});
  expect(current.inputs.some(x=>x.ref==='role-directory')).toBe(false);
  expect(f.context.readInput(pmIdentity,current.ref).bytes.toString()).toContain(input.instruction);
  expect(()=>f.prep.requestMaterials(specialist,{...input,requestId:randomUUID()})).toThrow();
  const sections={goal:'整理原始需求',scenarios:'接收工作',scope:'仅建议稿',rules:'确认前不执行',exceptions:'边界待定',acceptance:'复核确认',decisions:'待用户选择',sources:'对应用户确认前的需求草案'};
  const response={requestId:issued.requestId,sections};
  expect(()=>f.prep.submitMaterials(source,response)).toThrow();
  expect(()=>f.prep.submitMaterials(specialist,{...response,sections:{goal:'incomplete'}})).toThrow();
  const receipt=f.prep.submitMaterials(specialist,response);
  expect(f.prep.submitMaterials(specialist,response)).toEqual(receipt);
  expect(()=>f.prep.submitMaterials(specialist,{...response,sections:{...sections,goal:'已变更'}})).toThrow();
  const materials=f.prep.materials(entry.scope);
  expect(materials).toHaveLength(1);
  expect(materials[0].instruction).toBe(input.instruction);
  expect(materials[0].result?.markdown).toContain('待用户选择');
  expect(materials[0].result?.content.digest).toBe(receipt.content.digest);
  const resultRef='preparation-result:'+receipt.versionId;
  expect(f.context.current(leadIdentity).inputs.find(x=>x.ref===resultRef)).toMatchObject({digest:receipt.content.digest,fullReadRequired:true});
  expect(f.context.readInput(leadIdentity,resultRef).bytes.toString()).toBe(materials[0].result?.markdown);
  expect(f.prep.materialViews(entry.scope)[0]).toMatchObject({memberName:'product',taskId:issued.taskId,result:{digest:receipt.content.digest}});
  expect(f.store.queuedTurns(entry.taskId).filter(t=>t.source_kind==='notification')).toHaveLength(1);
  expect(f.works.getWork(entry.scope)).toMatchObject({state:'draft',run:null,confirmation:null});
  expect(f.audit()).toMatchObject({bot_works:1,agent_tasks:2,bot_work_runs:0,bot_execution_attempts:0,agent_workspaces:0});
  expect(f.projectFact()).toEqual(before);
});

it.each(['revise','cancel'] as const)('keeps the original handoff after %s but declines any late draft',async kind=>{
  const f=fixture(),{entry,source,input}=await f.open('group');
  const ticket=f.prep.requestMaterials(source,{...input,template:'prototype'});
  const specialist=f.active(ticket.taskId,ticket.turnId,'draft-pm');
  const previous=f.prep.materials(entry.scope)[0];
  const original={...entry.scope,expectedRevisionId:entry.work.requirement.id};
  if(kind==='cancel')f.works.cancelDraft(original);
  else f.works.reviseRequirement({...original,requirement:{title:'补充范围',workTypeId:null,markdown:'只需核实需求',attachments:[],acceptanceCriteria:[]}});
  expect(()=>f.prep.submitMaterials(specialist,{requestId:ticket.requestId,sections:{
    coverage:'仅核实',flows:'流程',assets:'原版本',limits:'无开发',decisions:'待决策'}})).toThrow();
  expect(f.prep.materials(entry.scope)[0]).toMatchObject({requestId:ticket.requestId,
    handoffMarkdown:previous.handoffMarkdown,result:null});
  expect(f.audit()).toMatchObject({bot_work_runs:0,agent_workspaces:0});
});

it('rejects changed or unqualified members, stale input, and unrelated roles without preparing another task',async()=>{
  const f=fixture(),{source,input}=await f.open('group');
  for(const diff of [{memberId:f.lead.id},{memberRevisionId:randomUUID()},{requirementRevisionId:randomUUID()},{roleKey:'other'},{template:'implementation'}])
    expect(()=>f.prep.requestMaterials(source,{...input,...diff})).toThrow();
  f.block();
  expect(()=>f.prep.requestMaterials(source,input)).toThrow(/准备成员不可用/);
  expect(f.audit()).toMatchObject({agent_tasks:1,bot_work_runs:0,agent_workspaces:0});
});


const peerSetup=async()=>{
  const f=fixture(),{entry,source,input}=await f.open('group');
  const product=f.prep.requestMaterials(source,input);
  const design=f.prep.requestMaterials(source,{...input,template:'prototype',requestId:randomUUID(),
    roleKey:'design',memberId:f.design.id,memberRevisionId:f.design.revision.id});
  const pm=f.active(product.taskId,product.turnId,'draft-pm');
  const designer=f.active(design.taskId,design.turnId,'draft-pm');
  const question={requestId:randomUUID(),kind:'question',targetRequestId:design.requestId,text:'已有关闭提醒的状态吗？'};
  const productDoc={requestId:product.requestId,sections:{goal:'设置',scenarios:'保存',scope:'只读',rules:'提醒',
    exceptions:'未设置',acceptance:'可关闭',decisions:'待用户确认',sources:'原始资料'}};
  return {f,entry,source,product,design,pm,designer,question,productDoc};
};

it('delivers bounded professional questions and replies to the same two draft tasks only',async()=>{
  const {f,entry,source,product,design,pm,designer,question}=await peerSetup();
  const before=f.projectFact();
  const peer=f.prep.preparationNote(pm,question);
  expect(f.prep.preparationNote(pm,question)).toEqual(peer);
  expect(f.store.queuedTurns(design.taskId).map(t=>t.turn_id)).toEqual([peer.notificationTurnId]);
  expect(()=>f.prep.preparationNote(pm,{...question,text:'changed'})).toThrow();
  const noteRef='preparation-note:'+question.requestId;
  for(const actor of [designer,source]){
    const identity=f.context.identity(actor);
    expect(f.context.current(identity).inputs.find(i=>i.ref===noteRef)).toMatchObject({fullReadRequired:true});
    expect(f.context.readInput(identity,noteRef).bytes.toString()).toContain(question.text);
  }
  const reply={requestId:randomUUID(),kind:'answer',replyTo:question.requestId,targetRequestId:product.requestId,text:'已有未开启状态，默认值由负责人核实。'};
  expect(()=>f.prep.preparationNote(designer,{...reply,replyTo:randomUUID()})).toThrow();
  expect(()=>f.prep.preparationNote(pm,{...reply,targetRequestId:design.requestId})).toThrow();
  const answer=f.prep.preparationNote(designer,reply);
  expect(()=>f.prep.preparationNote(designer,{...reply,requestId:randomUUID()})).toThrow();
  expect(f.store.queuedTurns(product.taskId).map(t=>t.turn_id)).toEqual([answer.notificationTurnId]);
  expect(f.prep.materialViews(entry.scope).find(j=>j.requestId===product.requestId)?.sent).toMatchObject([
    {recipient:'design',text:question.text,kind:'question'}]);
  expect(f.projectFact()).toEqual(before);
  expect(f.audit()).toMatchObject({agent_tasks:3,bot_work_runs:0,agent_workspaces:0});
});

it('keeps peer handoff linked to the exact submitted document and retires only unissued notes',async()=>{
  const {f,entry,source,product,design,pm,designer,question,productDoc}=await peerSetup();
  const note={...question,kind:'handoff',text:'请据此核对交互范围。'};
  expect(()=>f.prep.preparationNote(pm,note)).toThrow();
  const saved=f.prep.submitMaterials(pm,productDoc);
  const done=f.prep.preparationNote(pm,note);
  expect(done.material).toEqual({versionId:saved.versionId,digest:saved.content.digest});
  const identity=f.context.identity(designer);
  expect(f.context.current(identity).inputs).toContainEqual(expect.objectContaining({
    ref:'preparation-result:'+saved.versionId,digest:saved.content.digest,fullReadRequired:true}));
  for(const sender of [source,designer])expect(()=>f.prep.preparationNote(sender,{...question,requestId:randomUUID()})).toThrow();
  for(const targetRequestId of [product.requestId,randomUUID()])expect(()=>f.prep.preparationNote(pm,{...question,requestId:randomUUID(),targetRequestId})).toThrow();
  const ask=f.prep.preparationNote(pm,{...question,requestId:randomUUID()});
  f.works.cancelDraft({...entry.scope,expectedRevisionId:entry.work.requirement.id});
  for(const n of [done,ask])expect(f.store.turn(n.notificationTurnId)?.status).toBe('canceled');
  expect(f.store.turn(design.turnId)?.status).toBe('started');
  expect(()=>f.prep.preparationNote(pm,{...question,requestId:randomUUID()})).toThrow();
  expect(f.prep.materialViews(entry.scope).find(j=>j.requestId===product.requestId)?.sent).toHaveLength(2);
});

it('restricts an issued question notification to the original reply and waits for the exact answer before summarizing',async()=>{
  const {f,entry,source,product,design,pm,designer,question,productDoc}=await peerSetup();
  const q=f.prep.preparationNote(pm,question);
  const one=f.prep.submitMaterials(pm,productDoc);
  const proposal={requestId:design.requestId,sections:{coverage:'开关',flows:'关闭',assets:'草图',limits:'确认前',decisions:'默认值'}};
  const two=f.prep.submitMaterials(designer,proposal);
  const summary={requirementRevisionId:entry.work.requirement.id,markdown:'请确认提醒关闭范围。',acceptanceCriteria:[{id:'AC1',description:'关闭后生效'}],
    materials:[one,two].map(r=>({versionId:r.versionId,digest:r.content.digest}))};
  expect(()=>f.prep.prepareConfirmation(source,summary)).toThrow(/待答复/);
  f.store.endTurn(designer.turnId,'completed');
  const notify={...designer,turnId:q.notificationTurnId};
  f.store.dispatchTurn(notify.turnId,designer.runId);
  f.store.startTurn(notify.turnId,randomUUID());
  expect(f.context.current(f.context.identity(notify)).inputs.some(i=>i.ref==='preparation-note:'+q.requestId)).toBe(true);
  expect(()=>f.prep.submitMaterials(notify,proposal)).toThrow();
  expect(()=>f.prep.preparationNote(notify,{...question,targetRequestId:product.requestId,requestId:randomUUID()})).toThrow();
  const reply=f.prep.preparationNote(notify,{requestId:randomUUID(),kind:'answer',replyTo:q.requestId,targetRequestId:product.requestId,text:'已支持关闭。'});
  expect(f.store.turn(reply.managerTurnId!)?.task_id).toBe(source.taskId);
  expect(()=>f.prep.prepareConfirmation(source,summary)).toThrow();
  expect(f.works.getWork(entry.scope).requirement.id).toBe(entry.work.requirement.id);
  expect(f.store.turn(reply.managerTurnId!)?.status).toBe('accepted');
  expect(f.store.turn(reply.notificationTurnId)?.status).toBe('accepted');
  expect(f.store.turn(notify.turnId)?.status).toBe('started');
  expect(f.prep.materialViews(entry.scope).every(v=>v.summaryRevisions.length===0)).toBe(true);
  expect(f.audit()).toMatchObject({agent_tasks:3,bot_work_runs:0,agent_workspaces:0});
});

const originalPeerNotes=async()=>{
  const {f,entry,source,product,design,pm,designer,question,productDoc}=await peerSetup();
  const q=f.prep.preparationNote(pm,question),one=f.prep.submitMaterials(pm,productDoc);
  const a=f.prep.preparationNote(designer,{requestId:randomUUID(),kind:'answer',replyTo:q.requestId,targetRequestId:product.requestId,text:'已支持关闭。'});
  const two=f.prep.submitMaterials(designer,{requestId:design.requestId,sections:{coverage:'开关',flows:'关闭',assets:'草图',limits:'确认前',decisions:'默认值'}});
  const h=f.prep.preparationNote(pm,{requestId:randomUUID(),kind:'handoff',targetRequestId:design.requestId,text:'以这份同版需求核对原型。'});
  const notes=[{note:q,target:designer},{note:a,target:pm},{note:h,target:designer}];
  const input={requirementRevisionId:entry.work.requirement.id,markdown:'请确认关闭提醒范围。',acceptanceCriteria:[{id:'AC1',description:'关闭后生效'}],
    materials:[one,two].map(r=>({versionId:r.versionId,digest:r.content.digest}))};
  const statuses=()=>notes.map(({note})=>f.store.inputForTurn(note.notificationTurnId));
  const revisions=()=>f.db.prepare("SELECT seq,causation_id,payload_json FROM bot_work_events WHERE work_id=? AND kind='requirement-revised' ORDER BY seq").all(entry.workId);
  return {f,entry,source,pm,designer,a,notes,input,statuses,revisions};
};

function controlledPeerAdmission(sample:Awaited<ReturnType<typeof originalPeerNotes>>){
  const {f,entry,notes,pm,designer,source}=sample;
  const paths=new Map([pm.taskId,designer.taskId,source.taskId].map(taskId=>[taskId,f.store.task(taskId)!.cwd]));
  for(const actor of [pm,designer])f.store.endTurn(actor.turnId,'completed');
  const resources:AdmissionResourceAuthority={
    inspect:input=>{
      const cwd=paths.get(input.taskId);
      if(input.workId!==entry.workId||input.workRunId!==null||input.attemptId!==null||!cwd||realpathSync(cwd)!==cwd||lstatSync(cwd).mode%512!==0o700)
        return {ready:false,reason:'Outside exact private preparation fixture'};
      return {ready:true,proof:{kind:'private-documents',actualQueueId:null,resourceIdentity:null,evidenceId:'controlled-preparation-root',evidenceDigest:sha(cwd)}};
    },
    verifyCurrent:(input,proof)=>{const cwd=paths.get(input.taskId);return !!cwd&&input.workId===entry.workId&&proof.evidenceDigest===sha(cwd);},
    resolveDrain:(input,_proof,runId,receiptId)=>{
      const terminal=originalM14TurnTerminal(f.store,input.taskId,input.turnId);
      if(!terminal||terminal.receiptId!==receiptId||terminal.turn.run_id!==runId||terminal.turn.status!=='completed'||!terminal.turn.native_turn_id)
        throw Error('Controlled drain needs the same issued completed turn');
      return {originalReceiptId:receiptId,originalDigest:terminal.digest,actualQueueReleased:true,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true};
    }
  };
  const queue=new DirectoryQueue(f.store),budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store));
  // Preparation has no WorkRun or execution attempt; those services are never called.
  const admission=new BotAdmissionService(f.store,queue,f.actors,null as never,null as never,null as never,budget,'fixture',resources);
  function start(target:{taskId:string;runId:string},turnId:string){
    const {taskId,runId}=target;
    expect(f.store.turn(turnId)).toMatchObject({task_id:taskId,status:'accepted',run_id:null});
    const claimed=admission.tryClaim(taskId,turnId);
    expect(claimed).toMatchObject({granted:true,admission:{state:'claimed',input:{workId:entry.workId,taskId,turnId,workRunId:null}}});
    expect(admission.beforeNativeIssue(taskId,turnId,runId,{model:'fixture-model',effort:'high',tier:'ask'})).toBe(true);
    f.store.dispatchTurn(turnId,runId);f.store.startTurn(turnId,randomUUID());
    return claimed.admission!;
  }
  function settle(index:number,how:'released'|'claimed'|'unknown'){
    const {note,target}=notes[index],turnId=note.notificationTurnId,taskId=target.taskId;
    const claim=start(target,turnId);
    f.store.endTurn(turnId,how==='unknown'?'unknown':'completed',how==='unknown'?'CONTROLLED_UNVERIFIED':null);
    const receipt=originalM14TurnTerminal(f.store,taskId,turnId)!;
    expect(receipt.turn).toMatchObject({task_id:taskId,run_id:target.runId,status:how==='unknown'?'unknown':'completed'});
    if(how==='unknown')admission.markUnknown(taskId,turnId,'controlled-unknown-terminal');
    if(how==='released'){
      expect(budget.settle(claim.budgetOperationId!,receipt.receiptId).state).toBe('settled');
      expect(admission.release(taskId,turnId,receipt.receiptId)).toMatchObject({state:'released',runId:target.runId,drain:{originalReceiptId:receipt.receiptId}});
    }
    return receipt;
  }
  return {settle,start};
}

it.each(['never issued','answer alone never issued','completed awaiting release','unknown'] as const)('I390 refuses manager summation while a peer note is %s',async stage=>{
  const sample=await originalPeerNotes();
  const {f,entry,source,input,statuses,revisions}=sample;
  if(stage!=='never issued'){
    const issue=controlledPeerAdmission(sample);
    issue.settle(0,'released');
    if(stage==='answer alone never issued')issue.settle(2,'released');
    else{issue.settle(1,'released');issue.settle(2,stage==='unknown'?'unknown':'claimed');}
  }
  const before=statuses(),beforeRevisions=revisions(),project=f.projectFact(),counts=f.audit();
  if(stage==='never issued')expect(before.map(t=>[t?.status,t?.run_id,t?.native_turn_id])).toEqual(Array.from({length:3},()=>['accepted',null,null]));
  const attempted=()=>f.prep.prepareConfirmation(source,input);
  let unexpected:null|ReturnType<typeof attempted>=null,error:unknown;
  try{unexpected=attempted();}catch(e){error=e;}
  expect({wroteManagerRevision:unexpected!==null,statuses:statuses().map(t=>[t?.status,t?.error_code]),original:before.map(t=>[t?.status,t?.error_code])})
    .toEqual({wroteManagerRevision:false,statuses:before.map(t=>[t?.status,t?.error_code]),original:before.map(t=>[t?.status,t?.error_code])});
  expect(error).toBeInstanceOf(Error);
  expect(String(error)).not.toMatch(/uv_uptime|EPERM/);
  expect(statuses()).toEqual(before);expect(revisions()).toEqual(beforeRevisions);
  expect(f.works.getWork(entry.scope)).toMatchObject({state:'draft',requirement:{id:input.requirementRevisionId},run:null,confirmation:null});
  expect(f.audit()).toEqual(counts);expect(f.projectFact()).toEqual(project);
  expect(f.prep.materialViews(entry.scope).every(v=>v.summaryRevisions.length===0)).toBe(true);
});

it('I390 accepts completed and released peer notes from the active original manager answer notification',async()=>{
  const sample=await originalPeerNotes();
  const {f,entry,source,input,statuses,revisions,a}=sample;
  const issue=controlledPeerAdmission(sample);
  for(const index of [0,1,2])issue.settle(index,'released');
  const originalTurns=statuses();
  expect(originalTurns.map(t=>t?.status)).toEqual(['completed','completed','completed']);
  f.store.endTurn(source.turnId,'completed');
  const manager={...source,turnId:a.managerTurnId!};
  issue.start(manager,manager.turnId);
  expect(f.store.turn(manager.turnId)).toMatchObject({task_id:source.taskId,status:'started',client_input_id:'preparation-answer:'+a.requestId});
  const updated=f.prep.prepareConfirmation(manager,input);
  expect(updated).toMatchObject({confirmed:false,workId:entry.workId});
  expect(statuses()).toEqual(originalTurns);
  expect(f.store.turn(manager.turnId)?.status).toBe('started');
  expect(f.works.getWork(entry.scope)).toMatchObject({state:'draft',run:null,confirmation:null,requirement:{id:updated.revisionId}});
  expect(revisions()).toHaveLength(1);
  expect(()=>f.prep.prepareConfirmation(manager,input)).toThrow('需求稿已过版');
  expect(f.prep.materialViews(entry.scope).every(v=>v.summaryRevisions.includes(updated.revisionId))).toBe(true);
  expect(f.audit()).toMatchObject({agent_tasks:3,bot_work_runs:0,bot_execution_attempts:0,agent_workspaces:0});
});

it('I390 explicit user revision retires only historical unissued notes and leaves the new draft usable',async()=>{
  const {f,entry,source,input,statuses,revisions}=await originalPeerNotes();
  const next=f.works.reviseRequirement({...entry.scope,expectedRevisionId:input.requirementRevisionId,
    requirement:{title:'调整提醒范围',markdown:'本次由用户主动修订。',workTypeId:null,acceptanceCriteria:[],attachments:[]}});
  expect(next).toMatchObject({state:'draft',confirmation:null,run:null});
  expect(statuses().map(t=>[t?.status,t?.error_code])).toEqual(Array.from({length:3},()=>['canceled','BOT_PREPARATION_CLOSED_BEFORE_ISSUE']));
  expect(()=>f.prep.prepareConfirmation(source,input)).toThrow('需求稿已过版');
  const newDraft=f.prep.prepareConfirmation(source,{...input,requirementRevisionId:next.requirement.id,materials:[]});
  expect(newDraft).toMatchObject({confirmed:false,workId:entry.workId});
  expect(revisions()).toHaveLength(2);
  expect(f.prep.materials(entry.scope).every(job=>!job.current&&job.result)).toBe(true);
  expect(f.audit()).toMatchObject({bot_work_runs:0,bot_execution_attempts:0,agent_workspaces:0});
});

it('retains the original failure and waits for safe release before notifying the manager',async()=>{
  const f=fixture(),{entry,source,input}=await f.open('group');
  const issued=f.prep.requestMaterials(source,input);
  const actual=f.active(issued.taskId,issued.turnId,'draft-pm');
  f.store.endTurn(actual.turnId,'failed','CONTROLLED_FAILURE');
  f.prep.reconcile(entry.workId);
  expect(f.prep.materialViews(entry.scope)[0]).toMatchObject({taskId:actual.taskId,state:'failed',result:null});
  expect(f.store.queuedTurns(entry.taskId).filter(t=>t.source_kind==='notification')).toHaveLength(0);
  expect(f.store.inputForTurn(actual.turnId)?.error_code).toBe('CONTROLLED_FAILURE');
});


it.each(['group','task'] as const)('only the original manager prepares a confirmable revision from the actual %s materials',async origin=>{
  const f=fixture(),{entry,source,input}=await f.open(origin);
  const issued=f.prep.requestMaterials(source,input);
  const specialist=f.active(issued.taskId,issued.turnId,'draft-pm');
  const receipt=f.prep.submitMaterials(specialist,{requestId:input.requestId,sections:lifecycleSections});
  const original=entry.work.requirement;
  const proposal={requirementRevisionId:original.id,materials:[{versionId:receipt.versionId,digest:receipt.content.digest}],
    markdown:'明确范围。仅调整提醒开关。待选择提醒时段。',acceptanceCriteria:[{id:'AC1',description:'重启后设置保留'}]};
  expect(()=>f.prep.prepareConfirmation(specialist,proposal)).toThrow('仅负责人');
  for(const invalid of [{materials:[]},{materials:[{...proposal.materials[0],digest:'0'.repeat(64)}]},
    {requirementRevisionId:randomUUID()},{acceptanceCriteria:[]},{confirmed:true},{attachments:[]}]){
    expect(()=>f.prep.prepareConfirmation(source,{...proposal,...invalid})).toThrow();
  }
  expect(f.works.getWork(entry.scope).requirement.id).toBe(original.id);
  const result=f.prep.prepareConfirmation(source,proposal);
  const revised=f.works.getWork(entry.scope);
  expect(revised).toMatchObject({id:entry.workId,state:'draft',confirmation:null,run:null,
    requirement:{number:original.number+1,title:original.title,markdown:proposal.markdown,attachments:original.attachments,
      workTypeId:original.workTypeId,acceptanceCriteria:proposal.acceptanceCriteria}});
  expect(result).toEqual({workId:entry.workId,revisionId:revised.requirement.id,digest:revised.requirement.digest,confirmed:false});
  const event=f.db.prepare("select authority,payload_json from bot_work_events where work_id=? and kind='requirement-revised' and causation_id=?")
    .get(entry.workId,result.revisionId) as {authority:string;payload_json:string};
  expect(event.authority).toBe('host');
  expect(JSON.parse(event.payload_json)).toMatchObject({previousRevisionId:original.id,preparation:{source:{taskId:source.taskId,turnId:source.turnId,runId:source.runId},materials:proposal.materials}});
  expect(()=>f.prep.prepareConfirmation(source,proposal)).toThrow();
  expect(f.works.getWork(entry.scope).requirement.id).toBe(result.revisionId);
  expect(f.prep.materialViews(entry.scope)[0]).toMatchObject({requirementRevisionId:original.id,result:{versionId:receipt.versionId}});
  expect(f.audit()).toMatchObject({bot_work_runs:0,bot_execution_attempts:0,agent_workspaces:0});
  const confirmed=f.works.confirmRequirement({...entry.scope,revisionId:result.revisionId,contentDigest:result.digest});
  expect(confirmed).toMatchObject({state:'confirmed',confirmation:{actorRef:'local-user',revisionId:result.revisionId},run:null});
  expect(()=>f.prep.prepareConfirmation(source,{...proposal,requirementRevisionId:result.revisionId,materials:[]})).toThrow('准备阶段已结束');
});

const lifecycleSections={goal:'确认原始目标',scenarios:'现有需求沟通',scope:'仅准备建议稿',rules:'原范围',exceptions:'边界尚待确认',acceptance:'复核确认',decisions:'待用户选择',sources:'本版需求原件'};

it('settles old unissued preparation turns on revision without replacing the original manager or losing materials',async()=>{
  const f=fixture(),{entry,source,input}=await f.open('group');
  const submitted=f.prep.requestMaterials(source,input);
  const ready=f.active(submitted.taskId,submitted.turnId,'draft-pm');
  const material=f.prep.submitMaterials(ready,{requestId:submitted.requestId,sections:lifecycleSections});
  const pending=f.prep.requestMaterials(source,{...input,requestId:randomUUID(),template:'prototype'});
  const working=f.actors.hostBindingForTask(entry.taskId)?.binding;
  const ver1=f.prep.materials(entry.scope).find(job=>job.requestId===submitted.requestId)!;
  for(const id of [pending.turnId,material.notificationTurnId])expect(f.store.turn(id)).toMatchObject({status:'accepted',run_id:null});
  const revised=f.works.reviseRequirement({...entry.scope,expectedRevisionId:entry.work.requirement.id,
    requirement:{title:'范围补充',workTypeId:null,markdown:'明确第二版业务范围',attachments:[],acceptanceCriteria:[]}});
  expect(revised).toMatchObject({state:'draft',confirmation:null,run:null});
  expect(revised.requirement.id).not.toBe(ver1.requirementRevisionId);
  expect(f.actors.hostBindingForTask(entry.taskId)?.binding).toEqual(working);
  expect(f.prep.materials(entry.scope).find(job=>job.requestId===submitted.requestId)).toEqual({...ver1,current:false});
  expect(f.context.current(f.context.identity(source)).inputs.some(item=>item.ref==='preparation-result:'+material.versionId)).toBe(false);
  expect(f.audit()).toMatchObject({bot_work_runs:0,bot_execution_attempts:0});
  expect([pending.turnId,material.notificationTurnId].map(id=>f.store.turn(id)?.status)).toEqual(['canceled','canceled']);
});

it('settles specialized unissued turns on cancellation without losing the original handoff',async()=>{
  const f=fixture(),{entry,source,input}=await f.open('group');
  const ticket=f.prep.requestMaterials(source,input);
  const before=f.prep.materialViews(entry.scope)[0];
  expect(f.store.turn(ticket.turnId)).toMatchObject({status:'accepted',run_id:null});
  f.works.cancelDraft({...entry.scope,expectedRevisionId:entry.work.requirement.id});
  expect(f.works.getWork(entry.scope)).toMatchObject({state:'cancelled',confirmation:null,run:null});
  expect(f.prep.materialViews(entry.scope)).toEqual([before]);
  expect(f.audit()).toMatchObject({bot_work_runs:0,bot_execution_attempts:0});
  expect(f.store.turn(ticket.turnId)).toMatchObject({status:'canceled',run_id:null});
});

it('preserves current materials and the original manager after explicit confirmation and declines new specialist work',async()=>{
  const f=fixture(),{entry,source,input}=await f.open('group');
  const revised=f.works.reviseRequirement({...entry.scope,expectedRevisionId:entry.work.requirement.id,
    requirement:{title:'待用户确认的范围',workTypeId:null,markdown:'明确业务范围',attachments:[],
      acceptanceCriteria:[{id:'AC01',description:'验证已确认的业务结果'}]}});
  const ticket=f.prep.requestMaterials(source,{...input,requirementRevisionId:revised.requirement.id});
  const receipt=f.prep.submitMaterials(f.active(ticket.taskId,ticket.turnId,'draft-pm'),{requestId:ticket.requestId,sections:lifecycleSections});
  const originalBinding=f.actors.hostBindingForTask(entry.taskId)?.binding;
  expect(()=>f.works.confirmRequirement({...entry.scope,revisionId:entry.work.requirement.id,contentDigest:entry.work.requirement.digest})).toThrow();
  const confirmed=f.works.confirmRequirement({...entry.scope,revisionId:revised.requirement.id,contentDigest:revised.requirement.digest});
  expect(confirmed).toMatchObject({state:'confirmed',run:null,confirmation:{revisionId:revised.requirement.id,requirementDigest:revised.requirement.digest,actorRef:'local-user'}});
  expect(f.actors.hostBindingForTask(entry.taskId)?.binding).toEqual(originalBinding);
  expect(f.prep.preparationLeadIdentity(entry.scope)?.memberId).toBe(f.lead.id);
  expect(f.prep.materialViews(entry.scope)[0]).toMatchObject({requirementRevisionId:revised.requirement.id,result:{digest:receipt.content.digest}});
  expect(f.context.current(f.context.identity(source)).inputs.some(item=>item.ref==='preparation-result:'+receipt.versionId)).toBe(true);
  expect(()=>f.prep.requestMaterials(source,{...input,requestId:randomUUID(),requirementRevisionId:revised.requirement.id})).toThrow('准备阶段已结束');
  expect(f.audit()).toMatchObject({bot_work_runs:0,bot_execution_attempts:0});
});
