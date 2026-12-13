import Database from 'better-sqlite3';
import {afterEach,expect,it} from 'vitest';
import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {AgentRunService} from '../agent/agent-run-service';
import type {AgentTaskService} from '../agent/agent-task-service';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotWorkService} from './work-service';
import {BotActorService} from './actor-service';
import {BotPreparationService} from './preparation-service';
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
  const store=new AgentStore(db),works=new BotWorkService(db,join(root,'content'),{now:clock});
  const config=new BotConfigurationService(db,join(root,'members'),{now:clock}),teams=new BotTeamService(config,clock,undefined,works.clock);
  const slots=['lead','product'].map((role,i)=>{
    const template=config.createTemplate({config:{name:role,description:'Synthetic scoped test only',avatar:{kind:'initials',color:'#226677'},
      roleKeys:[role],workTypeIds:[],model:{kind:'profile',profileId:i?'draft-pm':'draft-lead',model:'fixture-model',effort:'high'},
      skills:[],soul:'按原目标准备需求。',scope:'只读明确资料，不动正式项目。',sop:'按需由原负责人委派产品经理。'}});
    return {slotId:randomUUID(),templateId:template.id,templateRevisionId:template.revision.id};
  });
  const team=teams.createTeam({projectId,name:'Draft synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const lead=team.members.find(x=>x.id===team.leadInstanceId)!;
  const pm=team.members.find(x=>x.revision.config.roleKeys.includes('product'))!;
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
    expect(member.id).toBe(pm.id);expect(cwd).toBe(project);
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
    const scope={projectId,teamId:team.id,workId,origin:ownedOrigin};
    const work=works.getWork(scope);
    expect(work).toMatchObject({state:'draft',confirmation:null,run:null});
    const owner=actors.hostBindingForTask(taskId)!.binding;
    expect(owner).toMatchObject({work_id:workId,task_id:taskId,instance_id:lead.id,phase:'preparation',work_run_id:null,node_key:null});
    const privateClaim=leadDirectory.current({workId,taskId,memberId:lead.id,revisionId:owner.instance_revision_id});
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
  return {db,store,prep,actors,project,open,active,projectFact,audit,kicks,works,lead,pm,block:()=>{qualified=false;}};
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
  expect(()=>f.prep.requestMaterials(specialist,{...input,requestId:randomUUID()})).toThrow();
  const sections={goal:'整理原始需求',scenarios:'接收工作',scope:'仅建议稿',rules:'确认前不执行',exceptions:'边界待定',acceptance:'复核确认',decisions:'待用户选择'};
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
  expect(f.works.getWork(entry.scope)).toMatchObject({state:'draft',run:null,confirmation:null});
  expect(f.audit()).toMatchObject({bot_works:1,agent_tasks:2,bot_work_runs:0,bot_execution_attempts:0,agent_workspaces:0});
  expect(f.projectFact()).toEqual(before);
});

it('rejects changed or unqualified members, stale input, and unrelated roles without preparing another task',async()=>{
  const f=fixture(),{source,input}=await f.open('group');
  for(const diff of [{memberId:f.lead.id},{memberRevisionId:randomUUID()},{requirementRevisionId:randomUUID()},{roleKey:'other'},{template:'implementation'}])
    expect(()=>f.prep.requestMaterials(source,{...input,...diff})).toThrow();
  f.block();
  expect(()=>f.prep.requestMaterials(source,input)).toThrow(/准备成员不可用/);
  expect(f.audit()).toMatchObject({agent_tasks:1,bot_work_runs:0,agent_workspaces:0});
});
