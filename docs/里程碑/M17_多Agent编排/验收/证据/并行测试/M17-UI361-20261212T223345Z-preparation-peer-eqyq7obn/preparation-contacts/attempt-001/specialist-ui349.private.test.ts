import {botWorkIdSchema} from '@shared/bot-work';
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
import {BotPreparationService} from './preparation-service';
import {BotPlanService} from './plan-service';
import {BotContextRuntime} from './context-runtime';
import {BotNativeQualification} from './native-qualification';
import {NativeDocumentWorkRuntime} from './native-document-work';
import {BotHostTools} from './host-tools';
import {BotBudgetService} from './budget-service';
import {BotHostWorkRuntime} from './work-runtime';
import {AGENT_HOST_OPERATIONS} from '../applications/agent-host-tools';
import {BotAdmissionService} from './admission-service';
import {M14BotResourceAuthority} from './m14-resource-authority';
import {M14ManagedTurnBudget,originalM14TurnTerminal} from './m14-budget-authority';
import {describeManagedTransport,type ManagedContextCapability} from '../agent/managed-context';
import {DirectoryQueue} from '../agent/directory-queue';
import {BotContentStore} from './content-store';
import {BotAttemptService} from './attempt-service';
import {BotArtifactRepository} from './artifact-repository';
import type {RunContext} from '../applications/run-registry';
import {createBotWorkController} from './work-controller';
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
  const store=new AgentStore(db),works=new BotWorkService(db,join(root,'content'),{now:clock,monotonic:()=>1000});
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
  let configured=true,qualified=true;
  const owner='draft-local';
  const runner=new AgentRunService({store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:owner,pid:process.pid,startedAt:null}});
  const byRun=new Map<string,any>();
  vi.spyOn(runner,'active').mockImplementation(id=>byRun.get(id));
  const plans=new BotPlanService(works,teams,actors,clock);
  const artifacts=new BotArtifactRepository(db,new BotContentStore(db,join(root,'actual-artifacts-read'),clock),plans);
  const attempts=new BotAttemptService(works,actors,plans,works.content,artifacts,undefined,clock,store);
  const budget=new BotBudgetService(works,new M14ManagedTurnBudget(store));
  const knownProofs=Object.fromEntries(['draft-lead','draft-pm'].map(id=>[id,{id:randomUUID(),digest:sha('proof-'+id),driverId:mode,
    tier:'ask' as const,profileDigest:sha('profile-'+id),runtimeFingerprint:sha('runtime-'+id),executableDigest:sha('exec-'+id),version:'controlled-1'}]));
  const authorities=new Map<string,ManagedContextCapability>();
  const fakeCapability=(profileId:string):ManagedContextCapability=>{
    const pin=knownProofs[profileId],d=pin.digest;
    return {proofId:pin.id,proofDigest:d,driverId:mode,version:pin.version,executableDigest:pin.executableDigest,configurationDigest:d,
      channel:'verified-native-channel',continuity:'controlled-reload',staticProof:d,manualCompressionProof:d,automaticCompressionProof:d,
      currentReadProof:d,effectBoundaryProof:d,frozenRestoreProof:d,notification:{kind:'none'}};
  };
  const profiles={
    profileProof:(model:any)=>model.kind==='profile'&&(qualified||model.profileId!=='draft-pm')?knownProofs[model.profileId]:null,
    status:()=>({detail:'Controlled real qualification unavailable'}),
    capabilityForHostOnly:(scope:any)=>scope.root.startsWith(root+'/private-lead/')?fakeCapability(scope.model.profileId):null,
    verifyHostOnlyProjection:(scope:any,actualProject:string,owned:(id:string)=>boolean,names:readonly string[],_spec:any,cap:ManagedContextCapability,
      observed:{taskId:string},_options:any)=>scope.root.startsWith(root+'/private-lead/')&&actualProject===projectId&&owned(observed.taskId)&&
        names.includes('wy_work_context')&&cap.proofId===knownProofs[scope.model.profileId].id,
    currentHostOnlyRun:(_scope:any,_spec:any,_task:string,run:string)=>authorities.get(run)??null,
  };
  const methods={owns:()=>false};
  const native=new NativeDocumentWorkRuntime({store,runs:runner,works,teams,actors,plans,attempts,methods,budget,profiles,
    privateLeads:leadDirectory,businessBusy:()=>false} as unknown as ConstructorParameters<typeof NativeDocumentWorkRuntime>[0]);
  const catalog={
    configs:()=>['draft-lead','draft-pm'].filter(id=>configured||id!=='draft-pm').map(id=>({id,available:true,kind:'codex',toolId:'fixture-codex',
      source:'provider',providerId:'fictional',models:['fixture-model'],defaultModel:'fixture-model'})),
    tools:()=>[{id:'fixture-codex',installed:true,kind:'codex',version:'controlled-1',executable:'/private/tmp/no-executable-opened'}],
    providers:()=>[{id:'fictional',preset:'generic',endpoints:{},identityRevision:'fixture',
      models:[{id:'fixture-model',offline:false,availability:{codex:'available'},codex:{reasoningLevels:['high']}}]}],
  };
  const qualification=new BotNativeQualification({agents:catalog,methods,plans,budget} as unknown as ConstructorParameters<typeof BotNativeQualification>[0],native);
  const prep=new BotPreparationService({store,tasks,works,teams,actors,privateLeads:leadDirectory},qualification.preparation);
  const queue=new DirectoryQueue(store),resources=new M14BotResourceAuthority(store,queue,native.resources);
  const admissions=new BotAdmissionService(store,queue,actors,plans,attempts,{} as never,budget,owner,resources);
  const lifecycle=new BotHostWorkRuntime({preparation:prep,store,runs:runner,tasks,plans,admissions,attempts,budget} as unknown as ConstructorParameters<typeof BotHostWorkRuntime>[0]);
  cleanups.push(()=>{void lifecycle.close();});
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
  const context=new BotContextRuntime({store,actors,teams,works,plans,attempts,artifacts,admissions,runs:runner,privateLeads:leadDirectory,preparation:prep},qualification.context);
  const hosted=new BotHostTools({preparation:prep,actors,runs:runner,runtime:context,plans,attempts,groups:normal,
    delegations:{call:()=>{throw Error('Must not fall back to ordinary delegation');}}} as never);
  const signal=new AbortController().signal;
  const invoke=(source:{runId:string},name:string,args={})=>hosted.call({run:byRun.get(source.runId),signal} as RunContext,name,args,signal);
  const active=(taskId:string,turnId:string,profileId:string)=>{
    const claim=admissions.tryClaim(taskId,turnId);
    expect(claim,JSON.stringify(claim)).toMatchObject({granted:true,admission:{input:{workRunId:null,attemptId:null,taskId,turnId,profileId},resource:{kind:'private-documents'}}});
    const runId=randomUUID(),nativeId=randomUUID();
    const bindingId=store.createBinding({task_id:taskId,driver_id:mode,profile_id:profileId,
      continuation_hash:sha(taskId),state_root:join(root,'simulated-state'),cwd_identity:store.task(taskId)!.cwd});
    store.confirmNative(bindingId,nativeId);
    store.insertRun({runId,taskId,projectId,driverId:mode,bindingId,generation:1,owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:sha(runId)});
    store.attachRunProcess(runId,taskId,1234,'controlled process identity');
    // Physical native launch is outside this fixture. Every check around
    // the original M14 issue and actual usage proceeds in production code.
    const source={taskId,runId,turnId};
    const observed={taskId,executablePath:'/private/tmp/no-executable-opened',version:'controlled-1'};
    const launch=context.contextForLaunch(taskId,{path:'/private/tmp/no-executable-opened',version:'controlled-1'},observed as never);
    const {spec,capability:cap,managedMcpTools:tools}=launch;
    expect(tools).toContain('wy_work_context');
    expect(tools?.every(name=>(AGENT_HOST_OPERATIONS as readonly string[]).includes(name))).toBe(true);
    expect(launch.verifyEffectiveLaunch?.(observed as never,{} as never)).toBe(true);
    authorities.set(runId,cap);
    byRun.set(runId,{...source,bindingId,generation:1,closing:false,managedContext:{spec,capability:cap,managedMcpTools:tools,
      transport:describeManagedTransport(spec,'verified-native-channel','request-accepted')}});
    expect(context.verifyIssue(taskId,runId)).toBe(true);
    expect(admissions.beforeNativeIssue(taskId,turnId,runId,{tier:'ask',model:'fixture-model',effort:'high'})).toBe(true);
    store.dispatchTurn(turnId,runId);store.startTurn(turnId,randomUUID());
    expect(context.staticRole(context.identity(source))).toEqual(spec);
    expect(admissions.currentEffect(taskId,turnId,runId)).toBe(true);
    return source;
  };
  const finish=(source:{taskId:string,turnId:string,runId:string},status:'completed'|'failed'='completed')=>{
    store.endTurn(source.turnId,status,status==='failed'?'UI349_CONTROLLED_ORIGINAL_FAILURE':undefined);
    store.finishRun(source.runId,source.taskId,'stopped',null);
    byRun.delete(source.runId);
    const receipt=originalM14TurnTerminal(store,source.taskId,source.turnId)!;
    const workId=actors.hostBindingForTask(source.taskId)!.binding.work_id;
    lifecycle.reconcile(workId);
    const row=admissions.listForWork(workId).find(a=>a.input.taskId===source.taskId&&a.input.turnId===source.turnId);
    expect(row?.drain?.originalReceiptId).toBe(receipt.receiptId);
    return row;
  };
  const open=async(origin:'group'|'task')=>{
    const entry=await opening(origin);
    const source=active(entry.taskId,entry.turnId,'draft-lead');
    const input={requestId:randomUUID(),memberId:pm.id,memberRevisionId:pm.revision.id,
      requirementRevisionId:entry.work.requirement.id,roleKey:'product',template:'requirements',instruction:'整理已知需求、原型范围和需要澄清的事项'};
    return {entry,source,input};
  };
  const reader=(source:{runId:string})=>hosted.list({run:byRun.get(source.runId),signal} as RunContext).map(t=>t.name);
  return {db,store,prep,actors,project,open,active,finish,projectFact,audit,kicks,works,lead,pm,context,plans,native,qualification,
    admissions,invoke,reader,charge:budget,disableOffering:()=>{configured=false;},block:()=>{qualified=false;}};
}

const sections={goal:'准确的需求摘要',scenarios:'进入真实的合成业务场景',scope:'仅准备稿',rules:'用户确认前不能研发',
  exceptions:'由负责人澄清边界',acceptance:'请核对本版验收口径',decisions:'待用户选择是否纳入独立验收',sources:'实际上传参考附件'};
const prototypeSections={coverage:'原始需求的页面验收',flows:'打开并查看待定内容',assets:'原参考附件冻结版',limits:'纸面准备',
  decisions:'待用户选择是否纳入独立验收'};
const metadata=(doc:any)=>JSON.parse(doc.markdown.slice(doc.markdown.indexOf('{'))).metadata;
async function cycle(f:ReturnType<typeof fixture>,source:{runId:string}){
  const original=await f.invoke(source,'wy_work_context') as any;
  const inputFiles=[];
  for(const item of original.inputs.filter((v:any)=>v.required!==false)){
    let offset=0,body=[],last:any;
    do{
      last=await f.invoke(source,'wy_work_input',{ref:item.ref,offset});
      assertPage(last,item,offset);
      body.push(Buffer.from(last.base64,'base64'));offset=last.nextOffset;
    }while(offset!==null);
    const bytes=Buffer.concat(body);
    expect(sha(bytes)).toBe(item.digest);
    inputFiles.push({ref:item.ref,sha256:item.digest,bytes:bytes.length,readReceiptId:last.receiptId});
  }
  return {original,info:metadata(original),inputFiles};
}
function assertPage(last:any,item:any,offset:number){
  expect(last).toMatchObject({ref:item.ref,digest:item.digest,offset});
  expect(last.totalBytes).toBeGreaterThan(0);
}
const evidence=(name:string,v:unknown)=>{
  const dir=process.env.UI349_EVIDENCE;
  if(dir)writeFileSync(join(dir,name+'.json'),JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600});
};

it.each([['group','requirements'],['group','prototype'],['task','requirements']] as const)
('UI349 production host route, actual M14 preparation, notification and exact original read from %s draft with %s',async (origin,template)=>{
  const f=fixture(),initial=f.projectFact(),{entry,source,input}=await f.open(origin);
  const intro=await cycle(f,source);
  expect(intro.info).toMatchObject({workId:entry.workId,confirmed:false,preparation:{tool:'wy_work_prepare_materials'}});
  expect(f.reader(source)).toContain(intro.info.preparation.tool);
  const payload={...input,template};
  const proposal=template==='prototype'?prototypeSections:sections;
  const issued=await f.invoke(source,intro.info.preparation.tool,payload) as any;
  expect(issued).toMatchObject({workId:entry.workId,memberId:f.pm.id,requirementRevisionId:entry.work.requirement.id,
    source:{taskId:source.taskId,runId:source.runId,turnId:source.turnId,memberId:f.lead.id}});
  expect(f.admissions.currentEffect(source.taskId,source.turnId,source.runId)).toBe(true);
  const reread=await cycle(f,source);
  expect(reread.info.preparationMaterials).toContainEqual(expect.objectContaining({requestId:issued.requestId,resultRef:null}));
  expect(await f.invoke(source,reread.info.preparation.tool,payload)).toEqual(issued);
  expect(f.kicks.filter(i=>i===issued.taskId)).toHaveLength(1);
  expect(f.store.task(issued.taskId)?.cwd).not.toBe(entry.privateClaim.path);
  expect(f.store.task(issued.taskId)?.cwd).not.toBe(f.project);
  expect(f.actors.hostBindingForTask(issued.taskId)?.binding).toMatchObject({
    instance_id:f.pm.id,instance_revision_id:f.pm.revision.id,work_id:entry.workId,work_run_id:null,
    phase:'preparation',node_key:null,task_id:issued.taskId});
  expect(f.finish(source)).toMatchObject({state:'released'});
  const pm=f.active(issued.taskId,issued.turnId,'draft-pm');
  const direct=await cycle(f,pm);
  expect(direct.info).toMatchObject({workId:entry.workId,workRunId:null,requestId:issued.requestId,template:{kind:template,version:1},
    tool:'wy_work_submit_materials',roleKey:'product'});
  expect(f.reader(pm)).toContain(direct.info.tool);
  expect(direct.inputFiles).toContainEqual(expect.objectContaining({ref:'preparation-handoff:'+issued.requestId,sha256:issued.handoff.digest}));
  expect(direct.inputFiles).toContainEqual(expect.objectContaining({ref:'attachment:'+entry.work.requirement.attachments[0].content.id,sha256:sha(spec)}));
  const receipt=await f.invoke(pm,direct.info.tool,{requestId:issued.requestId,sections:proposal}) as any;
  expect(receipt).toMatchObject({workId:entry.workId,requestId:issued.requestId,
    source:{taskId:pm.taskId,runId:pm.runId,turnId:pm.turnId,memberId:f.pm.id}});
  expect(f.finish(pm)).toMatchObject({state:'released'});
  const notices=f.store.queuedTurns(entry.taskId).filter(i=>i.source_kind==='notification');
  expect(notices).toHaveLength(1);
  expect(notices[0]).toMatchObject({turn_id:receipt.notificationTurnId,client_input_id:'preparation-result:'+issued.requestId});
  expect(f.store.turn(receipt.notificationTurnId)?.task_id).toBe(entry.taskId);
  const lAgain=f.active(entry.taskId,receipt.notificationTurnId,'draft-lead');
  const answer=await cycle(f,lAgain);
  expect(answer.inputFiles).toContainEqual(expect.objectContaining({ref:'preparation-result:'+receipt.versionId,sha256:receipt.content.digest}));
  expect(answer.info.preparationMaterials).toContainEqual(expect.objectContaining({memberId:f.pm.id,requestId:issued.requestId,resultRef:'preparation-result:'+receipt.versionId}));
  expect(answer.info.preparation.summaryTool).toBe('wy_work_prepare_confirmation');
  expect(answer.info.preparationMaterials[0].material).toEqual({versionId:receipt.versionId,digest:receipt.content.digest});
  const summary=await f.invoke(lAgain,answer.info.preparation.summaryTool,{
    requirementRevisionId:entry.work.requirement.id,markdown:'目标、范围、原型要点及剩余问题依据本次实际材料。',
    materials:answer.info.preparationMaterials.map((m:any)=>m.material),
    acceptanceCriteria:[{id:'R1',description:'能查看当前范围与确认依据。'}],
  }) as any;
  expect(summary).toMatchObject({workId:entry.workId,confirmed:false});
  expect(summary.revisionId).not.toBe(entry.work.requirement.id);
  expect(f.works.getWork(entry.scope)).toMatchObject({state:'draft',confirmation:null,requirement:{id:summary.revisionId}});
  expect(f.finish(lAgain)).toMatchObject({state:'released'});

  const {registerRPCRouter}=await import('@shared/ipc/rpc');
  const rpcHandlers=new Map<string,Function>(),sender={};
  const ctr=createBotWorkController(f.works,{} as never,e=>e===sender,f.prep);
  registerRPCRouter({botWorks:ctr},{handle:(name:string,method:Function)=>rpcHandlers.set(name,method)} as never);
  const list=rpcHandlers.get('botWorks.preparationMaterials')!(sender,entry.scope);
  expect(list).toEqual([expect.objectContaining({requestId:issued.requestId,taskId:issued.taskId,
    summaryRevisions:[summary.revisionId],result:expect.objectContaining({versionId:receipt.versionId,digest:receipt.content.digest,markdown:expect.stringContaining(proposal.decisions)})})]);
  const counts=f.audit();
  expect(counts).toMatchObject({bot_works:1,agent_tasks:2,bot_work_runs:0,bot_execution_attempts:0,agent_workspaces:0,agent_delegations:0});
  expect(f.works.getWork(entry.scope)).toMatchObject({state:'draft',run:null,confirmation:null});
  expect(f.projectFact()).toEqual(initial);
  evidence('productive-'+origin+'-'+template,{entry:{state:'draft',workId:entry.workId,lead:entry.taskId},pm,notification:{...lAgain,clientInputId:notices[0].client_input_id},
    sources:{preparation:issued.source,pm:receipt.source},requests:{assignment:issued.requestId,version:receipt.versionId},
    pmFullReads:direct.inputFiles,leadNotificationFullReads:answer.inputFiles,confirmedRelease:true,counts,unchangedProject:true,
    qualificationBoundary:'fictional catalog and native capability; real exact host admission, role, context and IPC routing'});
});

it('UI349 configured offering and current native PM qualification are separate normal prerequisites',async()=>{
  for(const kind of ['offering','native']){
    const f=fixture(),{entry,source,input}=await f.open('group');
    if(kind==='offering')f.disableOffering();else f.block();
    const current=await cycle(f,source);
    await expect(f.invoke(source,current.info.preparation.tool,input)).rejects.toThrow(kind==='offering'?/Profile 不存在或不可用/:/Controlled real qualification unavailable/);
    expect(f.prep.materials(entry.scope)).toEqual([]);
    expect(f.audit()).toMatchObject({agent_tasks:1,bot_work_runs:0,agent_delegations:0,agent_workspaces:0});
    expect(f.finish(source)).toMatchObject({state:'released'});
  }
  evidence('two-separate-qualification-facts',{expectedRejects:2,actualNoExtraTask:true,noFormalRun:true});
});

it('UI349 regression finding: a superseded original PM job must leave the runnable queue without losing its old handoff',async()=>{
  const f=fixture(),{entry,source,input}=await f.open('group'),a=await cycle(f,source),physicalBefore=f.projectFact();
  const issued=await f.invoke(source,a.info.preparation.tool,input) as any;
  const original=f.prep.materials(entry.scope)[0];
  expect(f.finish(source)).toMatchObject({state:'released'});
  f.block();
  const queued=f.admissions.tryClaim(issued.taskId,issued.turnId);
  expect(queued.granted).toBe(false);
  expect(queued.admission?.state).toBe('queued');
  const newDraft=f.works.reviseRequirement({...entry.scope,expectedRevisionId:entry.work.requirement.id,
    requirement:{title:'明确改到新一期范围',markdown:'一期仅需要核实需求。',workTypeId:null,attachments:[],acceptanceCriteria:[]}});
  expect(newDraft.requirement.id).not.toBe(original.requirementRevisionId);
  const historical=f.prep.materials(entry.scope)[0];
  expect(historical).toMatchObject({requestId:issued.requestId,current:false,handoff:original.handoff,result:null});
  expect(f.admissions.listForWork(entry.workId).find(a=>a.input.turnId===issued.turnId)?.state).toBe('cancelled');
  const turnBefore=f.store.turn(issued.turnId);
  const admission=turnBefore?.status==='accepted'?f.admissions.tryClaim(issued.taskId,issued.turnId):null;
  expect(admission?.granted??false).toBe(false);
  const turn=f.store.inputForTurn(issued.turnId);
  expect(turn?.run_id).toBeNull();
  expect(turn?.native_turn_id).toBeNull();
  expect(f.audit()).toMatchObject({bot_work_runs:0,agent_delegations:0,agent_workspaces:0});
  expect(f.projectFact()).toEqual(physicalBefore);
  evidence('defect-superseded-job-still-queued',{caseIds:['M17-A002','M17-A084','M18-B021'],currentRequirement:newDraft.requirement.id,
    originalRequirement:original.requirementRevisionId,requestId:issued.requestId,previousBytesPreserved:true,
    turn:{id:turn?.turn_id,status:turn?.status,error:turn?.error_code},admission:admission?.admission&&{state:admission.admission.state,reason:admission.admission.reason},
    noRealNativeIssue:true,projectUnchanged:true});
  expect(turn?.status,'A permanently superseded preparation must leave the accepted runnable queue').not.toBe('accepted');
});

it('UI349 regression finding: an issued PM failure is retained and visible to L without inventing a draft',async()=>{
  const f=fixture(),{entry,source,input}=await f.open('group'),a=await cycle(f,source);
  const issued=await f.invoke(source,a.info.preparation.tool,input) as any;
  expect(f.finish(source)).toMatchObject({state:'released'});
  const originalQueue=f.store.queuedTurns(entry.taskId).map(t=>t.turn_id);
  expect(originalQueue).toHaveLength(1);
  const pm=f.active(issued.taskId,issued.turnId,'draft-pm');
  await cycle(f,pm);
  expect(f.finish(pm,'failed')).toMatchObject({state:'released'});
  const actual=f.store.inputForTurn(pm.turnId);
  expect(actual).toMatchObject({status:'failed',error_code:'UI349_CONTROLLED_ORIGINAL_FAILURE'});
  const original=f.prep.materials(entry.scope)[0];
  expect(original).toMatchObject({current:true,result:null});
  const views=f.prep.materialViews(entry.scope);
  const notices=f.store.queuedTurns(entry.taskId).filter(t=>t.source_kind==='notification');
  expect(notices).toHaveLength(1);
  expect(notices[0].client_input_id).toBe('preparation-failure:'+issued.requestId);
  expect(views[0].state).toBe('failed');
  f.prep.reconcile(entry.workId);
  expect(f.store.queuedTurns(entry.taskId).map(t=>t.turn_id)).toEqual([...originalQueue,notices[0].turn_id]);
  f.works.cancelDraft({...entry.scope,expectedRevisionId:entry.work.requirement.id});
  expect(f.store.turn(notices[0].turn_id)?.status).toBe('canceled');
  expect(f.store.queuedTurns(entry.taskId).map(t=>t.turn_id)).toEqual(originalQueue);
  const hasFailureProjection=views.some(view=>['failed','blocked','cancelled','canceled'].includes(String((view as Record<string,unknown>).state??(view as Record<string,unknown>).status)));
  evidence('defect-terminal-preparation-without-failure-projection',{caseIds:['M17-A002','M18-B021'],originalRequest:issued.requestId,
    pm:{...pm,status:actual?.status,errorCode:actual?.error_code},formerlyClaimedSafelyReleased:true,
    realResult:null,originalRecipientNotificationCount:notices.length,visiblePreparationFields:Object.keys(views[0]),visibleFailedState:hasFailureProjection});
  expect(hasFailureProjection||notices.length>0,'The original PM failure needs an actual Lead-facing outcome').toBe(true);
});
