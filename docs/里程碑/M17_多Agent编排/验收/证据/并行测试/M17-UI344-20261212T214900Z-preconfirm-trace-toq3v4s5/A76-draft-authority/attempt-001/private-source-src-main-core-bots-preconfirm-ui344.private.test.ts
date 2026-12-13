import Database from 'better-sqlite3';
import {afterEach,expect,it,vi} from 'vitest';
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
import {BotPlanService} from './plan-service';
import {BotPreparationService} from './preparation-service';
import {BotPrivateLeadWorkspace} from './private-lead-workspace';
import {BotGroupService} from './group-service';
import {BotGroupConversationService,type BotGroupNativeAuthority} from './group-conversation';
import {NativeDocumentWorkRuntime} from './native-document-work';
import {BotContextRuntime} from './context-runtime';
import {BotHostTools,managedHostToolNames} from './host-tools';
import {botCanonicalDigest} from './content-store';

const cleanups:(()=>void)[]=[];
afterEach(()=>{for(const close of cleanups.splice(0).reverse())close();});
const sha=(s:Buffer|string)=>createHash('sha256').update(s).digest('hex');
const ask='请整理产品需求和原型，先由产品经理明确业务限制。需求暂不确认。';
const spec='# 原始参考\n确认业务约束前只整理交接需求与原型。';
const mode='codex-app-server' as const;
function fixture(){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'ui344-direct-'))),project=join(root,'project');
  mkdirSync(project,{mode:0o700});const sentinel=join(project,'original.txt');writeFileSync(sentinel,'original project content');
  const db=new Database(join(root,'state.sqlite'));
  db.pragma('foreign_keys=ON');runBundledMigrations(db);
  cleanups.push(()=>{db.close();rmSync(root,{recursive:true,force:true});});
  const projectId='ui344-project',directoryId='ui344-dir',clock=()=>Date.now();
  db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,'Only synthetic project',1,1);
  db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,project,1,1);
  db.exec("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('ui344-lead','Synthetic lead','codex',1,1),('ui344-pm','Synthetic PM','codex',1,1)");
  const store=new AgentStore(db),works=new BotWorkService(db,join(root,'content'),{now:clock});
  const config=new BotConfigurationService(db,join(root,'members'),{now:clock}),teams=new BotTeamService(config,clock,undefined,works.clock);
  const slots=['lead','product'].map((role,i)=>{
    const template=config.createTemplate({config:{name:role,description:'Synthetic scoped test only',avatar:{kind:'initials',color:'#226677'},
      roleKeys:[role],workTypeIds:[],model:{kind:'profile',profileId:i?'ui344-pm':'ui344-lead',model:'fixture-model',effort:'high'},
      skills:[],soul:'按原目标准备需求。',scope:'只读明确资料，不动正式项目。',sop:'按需由原负责人委派产品经理。'}});
    return {slotId:randomUUID(),templateId:template.id,templateRevisionId:template.revision.id};
  });
  const team=teams.createTeam({projectId,name:'UI344 synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const lead=team.members.find(x=>x.id===team.leadInstanceId)!;
  const pm=team.members.find(x=>x.revision.config.roleKeys.includes('product'))!;
  const actors=new BotActorService(works,teams,()=>true,clock),plans=new BotPlanService(works,teams,actors,clock);
  const leadDirectory=new BotPrivateLeadWorkspace(join(root,'private-lead'),store,clock);
  const proof={id:'UI344 controlled test qualification',digest:sha('UI344 reference permission boundary')};
  const kicks:string[]=[];
  const tasks={kick:(id:string)=>{kicks.push(id);},assertOrdinaryWorkDrained:()=>undefined,drainOrdinaryWorkRun:async()=>{},wakeNewWorkPreparation:()=>{}} as unknown as AgentTaskService;
  const st=lstatSync(project,{bigint:true}),source={directoryId,path:project,device:String(st.dev),inode:String(st.ino)};
  const prep=new BotPreparationService({store,tasks,works,teams,actors,privateLeads:leadDirectory},{inspect:(work,member,cwd)=>{
    expect(member.id).toBe(lead.id);expect(cwd).toBe(project);
    return {ready:true,driverId:mode,tier:'ask',proof,privateDocuments:{methods:[],...(work.origin.kind==='task'?{source}:{})}};
  }});
  const runner=new AgentRunService({store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'ui344-local',pid:process.pid,startedAt:null}});
  const groupNative:BotGroupNativeAuthority={available:()=>true,inspect:()=>({ready:true,qualification:{driverId:mode,tier:'ask',proof}}),
    capabilityForLaunch:()=>null,currentCapability:()=>null,authorize:()=>false,drain:()=>null,drainUnissued:()=>null};
  const normal=new BotGroupConversationService({store,tasks,runs:runner,teams,works,root:join(root,'private-group'),ownerEpoch:'ui344-local'},groupNative);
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
        selection:{driverId:mode,profileId:'ui344-lead',model:'fixture-model',effort:'high',tier:'ask',carryExtensions:false}});
      const draft=works.createDraft({projectId,teamId:team.id,directoryId,origin:{kind:'task',taskId},clientRequestId:'ui344-own-task-origin',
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
  const observedCarrier=(entry:Awaited<ReturnType<typeof opening>>)=>{
    const {taskId,turnId}=entry,runId=randomUUID();
    // Controlled active identity rows. No model, native executable, or owner
    // from the live system is started or touched by this fixture.
    const bindingId=store.createBinding({task_id:taskId,driver_id:mode,profile_id:'ui344-lead',
      continuation_hash:sha(taskId),state_root:join(root,'simulated-state'),cwd_identity:entry.privateClaim.path});
    store.confirmNative(bindingId,'ui344-fixture-native-session');
    store.insertRun({runId,taskId,projectId,driverId:mode,bindingId,generation:1,owner:{instanceId:'ui344-local',pid:1,startedAt:null},launchPlanHash:sha(runId)});
    store.attachRunProcess(runId,taskId,1234,'ui344 controlled fixture');
    store.dispatchTurn(turnId,runId);store.startTurn(turnId,'ui344 fixture native turn');
    const actualSource={taskId,runId,turnId};
    const actor=actors.resolve(actualSource);
    const active={...actualSource,managedContext:{managedMcpTools:managedHostToolNames},closing:false};
    const runs={active:(id:string)=>id===runId?active:undefined};
    const native=new NativeDocumentWorkRuntime({store,works,teams,actors} as never);
    // Qualification and process identity are isolated fixtures. The action
    // table in production authorize is executed as written.
    vi.spyOn(native as unknown as {active:()=>unknown},'active').mockReturnValue({});
    const context=new BotContextRuntime({store,runs:runs as never,actors,teams,works,plans,privateLeads:leadDirectory,
      attempts:{hostCurrentAttempt:()=>null} as never,artifacts:{} as never,admissions:{} as never});
    const doc=context.current(context.identity(actualSource));
    const metadata=JSON.parse(doc.markdown.slice(doc.markdown.indexOf('{'))).metadata;
    const host=new BotHostTools({actors,runs:runs as never,runtime:context,groups:normal} as never);
    const catalog=host.list({run:active,signal:new AbortController().signal} as never).map(t=>t.name);
    return {actor,active,native,metadata,catalog,host};
  };
  return {root,project,db,store,lead,pm,work:works,group,normal,groupScope,directoryId,prep,opening,observedCarrier,audit,projectFact,proof};
}
const save=(name:string,value:unknown)=>{
  const output=process.env.UI344_EVIDENCE;
  if(output)writeFileSync(join(output,name+'.json'),JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
};

it('UI344 current A76 routes normal question to L, and a distinct unconfirmed group goal plus clarification to one real L preparation Task',async()=>{
  const f=fixture(),oldProject=f.projectFact();
  const ordinary=await f.group.send({...f.groupScope,kind:'question',requestId:randomUUID(),text:'目前有什么公开流程？',directoryId:f.directoryId});
  expect(ordinary).toMatchObject({kind:'question',workId:null,recipient:{id:f.lead.id},state:'queued'});
  expect(f.audit()).toMatchObject({bot_works:0,bot_work_runs:0,agent_tasks:1,agent_delegations:0});
  const origin=await f.opening('group'),observed=f.observedCarrier(origin);
  expect(origin.taskId).not.toBe(ordinary.taskId);
  const list=observed.host.list({run:{taskId:ordinary.taskId},signal:new AbortController().signal} as never).map(t=>t.name);
  expect(list).toEqual(['wy_work_context','wy_work_input']);
  expect(observed.metadata).toMatchObject({phase:'preparation',confirmed:false,workId:origin.workId,workRunId:null,candidatePlanning:{tool:null}});
  const allow=Object.fromEntries(['read-current','read-input','submit-plan','prepare-attempt','dispatch','propose-handoff','submit-artifact','request-delivery']
    .map(a=>[a,observed.native.context.authorize(observed.actor,a)]));
  expect(allow).toEqual({'read-current':true,'read-input':true,'submit-plan':true,'prepare-attempt':false,dispatch:false,
    'propose-handoff':false,'submit-artifact':false,'request-delivery':false});
  expect(observed.catalog).toContain('wy_work_prepare_attempt');
  expect(f.audit()).toMatchObject({bot_works:1,bot_work_runs:0,agent_tasks:2,agent_delegations:0,bot_handoffs:0,bot_artifacts:0,agent_workspaces:0});
  expect(f.projectFact()).toEqual(oldProject);
  save('ordinary-and-distinct-group-preparation',{ordinary:{workId:ordinary.workId,taskId:ordinary.taskId,scopedCatalog:list},
    group:{work:origin.workId,leadTask:origin.taskId,pm:f.pm.id,draftStatus:origin.work.state,privateClaim:origin.privateClaim.receipt.id},
    scopedLeadRead:{draft:observed.metadata.confirmed,planEntry:observed.metadata.candidatePlanning},catalog:observed.catalog,allow,actualCounts:f.audit(),projectUnchanged:true});
});

it('UI344 task-origin preserves original M14 Task and private preparation contract without creating PM, formal Run or workspace',async()=>{
  const f=fixture(),oldProject=f.projectFact(),origin=await f.opening('task'),observed=f.observedCarrier(origin);
  expect(observed.metadata).toMatchObject({phase:'preparation',confirmed:false,workId:origin.workId,workRunId:null,candidatePlanning:{tool:null}});
  expect(observed.actor.taskId).toBe(origin.taskId);
  expect(f.audit()).toMatchObject({bot_works:1,bot_work_runs:0,agent_tasks:1,agent_delegations:0,bot_handoffs:0,bot_artifacts:0,agent_workspaces:0});
  expect(f.projectFact()).toEqual(oldProject);
  save('task-origin-same-preparation',{originalTaskId:origin.taskId,originalWorkId:origin.workId,pm:f.pm.id,privateClaim:origin.privateClaim.receipt.id,
    readPhase:observed.metadata.phase,scopedPlanEnabled:observed.metadata.candidatePlanning.tool!==null,actualCounts:f.audit(),projectUnchanged:true});
});

it('UI344 unmet acceptance: L has a normal scoped specialist-preparation action for a bound product manager before confirmation',async()=>{
  const f=fixture(),entry=await f.opening('group'),view=f.observedCarrier(entry);
  expect(entry.work).toMatchObject({state:'draft',confirmation:null,run:null});
  expect(view.actor).toMatchObject({memberId:f.lead.id,workId:entry.workId,workRunId:null});
  expect(f.pm.id).not.toBe(f.lead.id);expect(f.pm.revision.config.model).toMatchObject({kind:'profile',profileId:'ui344-pm'});
  // Authorization is inspected without attempting to invoke a denied tool.
  // The current generic candidate-plan action cannot do preparation.
  const preparationDispatch=view.catalog.filter(name=>/_(prepare|dispatch)/.test(name))
    .map(name=>({tool:name,action:name==='wy_work_dispatch_receipt'?'read-dispatch-receipt':name.replace(/^wy_work_/,'').replaceAll('_','-')}))
    .map(route=>({...route,allowed:view.native.context.authorize(view.actor,route.action)}));
  expect(f.audit()).toMatchObject({bot_work_runs:0,agent_delegations:0,bot_execution_attempts:0});
  save('required-specialist-action-missing',{caseIds:['M17-A002','M17-A084','M18-B021'],workId:entry.workId,
    lead:{id:f.lead.id,taskId:entry.taskId},product:{id:f.pm.id,retainedProfile:'ui344 fixture only'},preparationDispatch,actualCounts:f.audit()});
  expect(preparationDispatch.some(route=>route.allowed),'No normal pre-confirmation specialist dispatch is authorized by A76').toBe(true);
});
