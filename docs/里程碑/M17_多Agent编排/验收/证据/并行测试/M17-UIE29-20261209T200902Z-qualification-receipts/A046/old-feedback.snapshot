import {randomUUID} from 'node:crypto';
import {copyFileSync,cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {expect,it} from 'vitest';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {AgentStore} from '../agent/agent-store';
import type {AgentTaskService} from '../agent/agent-task-service';
import type {RunContext} from '../applications/run-registry';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotWorkService} from './work-service';
import {BotLaunchService} from './launch-service';
import {BotActorService} from './actor-service';
import {BotPreparationService} from './preparation-service';
import {BotGroupService} from './group-service';
import {BotHostTools,managedHostToolNames} from './host-tools';
import {createBotTeamController} from './team-controller';
import {createBotWorkController} from './work-controller';
import {botCanonicalDigest} from './content-store';

const root=process.env.A046_FIXTURE!;
const original=JSON.parse(readFileSync(join(root,'actual-delivery.json'),'utf8'));
const feedbackTitle='A046 合成反馈：桌牌第二版';
const feedbackBody=(previous:string)=>'复核已交付 Work '+previous+'。新增独立变更：在桌牌末尾新增一行「请勿移位」。旧正文与旧成果仍保留。';
const operationalTables=['bot_work_runs','bot_launch_preparations','bot_admissions','bot_execution_attempts','bot_artifacts','bot_artifact_versions','bot_operation_evidence','capability_runs','agent_turns','bot_instances','bot_instance_revisions','bot_rule_revisions','bot_team_execution_snapshots'];
function f(){
 const dir=mkdtempSync(join(tmpdir(),'willyou-a046-'));
 copyFileSync(join(root,'fixture','safe-a046.sqlite'),join(dir,'a046.sqlite'));
 cpSync(join(root,'fixture','userData'),join(dir,'userData'),{recursive:true});
 const db=new Database(join(dir,'a046.sqlite'),{fileMustExist:true});
 db.pragma('foreign_keys=OFF'); // subset excludes unrelated tables. Original physical DB is independently checked.
 const now=()=>Date.now(),store=new AgentStore(db),works=new BotWorkService(db,join(dir,'userData','bot-work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}),
   config=new BotConfigurationService(db,join(dir,'userData','bot-content')),teams=new BotTeamService(config,now);
 const counters={taskOrProviderStarts:0,ordinaryDelegateCalls:0};
 const noNative=new Proxy({}, {get(){counters.taskOrProviderStarts++;throw Error('unexpected new task/native action');}}) as AgentTaskService;
 const actors=new BotActorService(works,teams,()=>false);
 const prep=new BotPreparationService({store,tasks:noNative,works,teams,actors});
 const launches=new BotLaunchService(works,teams);
 const group=new BotGroupService(works,teams,store,prep);
 const host=new BotHostTools({actors,runs:{active:()=>undefined},
   delegations:{call:()=>{counters.ordinaryDelegateCalls++;throw Error('ordinary delegation branch must stay inaccessible');}}} as unknown as ConstructorParameters<typeof BotHostTools>[0]);
 const handlers=new Map<string,(event:object,...input:any[])=>any>(),trusted={kind:'a046-trusted-test-renderer'},untrusted={kind:'a046-untrusted-managed-source'};
 registerRPCRouter({botWorks:createBotWorkController(works,launches,e=>e===trusted,prep),
  botTeams:createBotTeamController(teams,e=>e===trusted)}, {handle:(k:string,v:any)=>handlers.set(k,v)} as never);
 const ipc=(name:string,event:object,input:unknown)=>handlers.get(name)!(event,input);
 const snapshot=()=>Object.fromEntries(operationalTables.map(t=>[t,db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()]));
 const scope=original.oldScope;
 const oldRows=()=>Object.fromEntries(['bot_works','bot_requirement_revisions','bot_work_confirmations','bot_work_events'].map(t=>
   [t,db.prepare('SELECT * FROM '+t+' WHERE '+(t==='bot_works'?'id':'work_id')+'=? ORDER BY rowid').all(scope.workId)]));
 return {dir,db,store,counters,scope,group,host,ipc,trusted,untrusted,snapshot,oldRows,
   dispose(){db.close();rmSync(dir,{recursive:true,force:true});}};
}

it('A046 original delivered Work safely records feedback without redispatch, followed by a distinct draft and exact new confirmation',()=>{
 const x=f(),report:Record<string,any>={};
 try{
  const before=x.ipc('botWorks.get',x.trusted,x.scope),oldRows=x.oldRows(),ops=x.snapshot();
  expect(before.run.state).toBe('delivered');
  expect(before.run.id).toBe(original.oldRunId);
  const groupId=x.scope.origin.groupId;
  const reply={projectId:x.scope.projectId,teamId:x.scope.teamId,groupId,workId:x.scope.workId,requestId:randomUUID(),
    kind:'reply',text:feedbackBody(x.scope.workId)};
  const recorded=x.group.send(reply);
  report.recorded=recorded;
  expect(recorded).toMatchObject({state:'blocked',taskId:null,turnId:null,workId:x.scope.workId,text:reply.text});
  expect(recorded.detail).toContain('原冻结负责人已结束或不可核');
  expect(x.group.send(reply)).toEqual(recorded);
  expect(x.group.send({...reply,requestId:randomUUID(),text:'合法追加说明，也不唤回原已终态负责人。'}).state).toBe('blocked');
  expect(x.group.list({projectId:reply.projectId,teamId:reply.teamId,groupId,workId:reply.workId}).items.length).toBe(2);
  expect(x.snapshot()).toEqual(ops);expect(x.oldRows()).toEqual(oldRows);
  const requirement={title:feedbackTitle,markdown:reply.text,workTypeId:null,attachments:[],
    acceptanceCriteria:[{id:'AC1',description:'在新交付文档末尾新增「请勿移位」，旧交付不可变。'}]};
  expect(()=>x.ipc('botWorks.proposeRequirementChange',x.trusted,{...x.scope,
    expectedRevisionId:before.requirement.id,expectedRunVersion:before.run.version,clientRequestId:randomUUID(),requirement})).toThrow('此正式 Work 已终结或不可修改需求');
  const create={projectId:x.scope.projectId,teamId:x.scope.teamId,origin:x.scope.origin,clientRequestId:randomUUID(),directoryId:before.directoryId,requirement};
  expect(()=>x.ipc('botWorks.createDraft',x.untrusted,create)).toThrow('仅可信主界面');
  const drafted=x.ipc('botWorks.createDraft',x.trusted,create);
  expect(x.ipc('botWorks.createDraft',x.trusted,create)).toEqual(drafted);
  expect(drafted.id).not.toBe(before.id);
  expect(drafted.requirement.number).toBe(1);expect(drafted.confirmation).toBeNull();expect(drafted.run).toBeNull();
  expect(drafted.requirement.markdown).toBe(reply.text);
  const revisedScope={...x.scope,workId:drafted.id},next={...requirement,markdown:requirement.markdown+' 保留原一行文字。'};
  const revised=x.ipc('botWorks.reviseRequirement',x.trusted,{...revisedScope,expectedRevisionId:drafted.requirement.id,requirement:next});
  expect(revised.requirement.number).toBe(2);expect(revised.confirmation).toBeNull();expect(revised.run).toBeNull();
  expect(()=>x.ipc('botWorks.confirmRequirement',x.trusted,{...revisedScope,revisionId:drafted.requirement.id,contentDigest:drafted.requirement.digest})).toThrow('过时或摘要不符');
  const confirmInput={...revisedScope,revisionId:revised.requirement.id,contentDigest:revised.requirement.digest};
  expect(()=>x.ipc('botWorks.confirmRequirement',x.untrusted,confirmInput)).toThrow('仅可信主界面');
  const confirmed=x.ipc('botWorks.confirmRequirement',x.trusted,confirmInput);
  expect(confirmed).toMatchObject({state:'confirmed',run:null,confirmation:{actorRef:'local-user',revisionId:revised.requirement.id,requirementDigest:revised.requirement.digest}});
  expect(x.ipc('botWorks.confirmRequirement',x.trusted,confirmInput)).toEqual(confirmed);
  expect(x.ipc('botWorks.requirementHistory',x.trusted,revisedScope).map((r:any)=>r.number)).toEqual([2,1]);
  expect(x.ipc('botWorks.get',x.trusted,x.scope)).toEqual(before);
  expect(x.oldRows()).toEqual(oldRows);
  expect(x.snapshot()).toEqual(ops);
  expect(x.counters).toEqual({taskOrProviderStarts:0,ordinaryDelegateCalls:0});
  report.old={workId:before.id,runId:before.run.id,beforeAfterDigest:botCanonicalDigest(oldRows)};
  report.feedback={workId:confirmed.id,currentRevisionId:confirmed.requirement.id,digest:confirmed.requirement.digest,confirmation:confirmed.confirmation,
      state:confirmed.state,run:null,sourceIsExplicitTextReference:true};
  report.counters=x.counters;
 }catch(error){report.error=String(error);throw error;}
 finally{writeFileSync(process.env.A046_OUT!+'.feedback.json',JSON.stringify(report,null,2)+'\n');x.dispose();}
});

it('A046 original managed owner receives no ordinary merge or write escalation, and configuration is a separate trusted route',async()=>{
 const x=f(),report:Record<string,any>={};
 try{
  const operations=x.snapshot(),oldRows=x.oldRows();
  const delivery=original.deliveryEvents.find((e:any)=>e.kind==='work-delivery-requested');
  const {taskId,runId}=delivery.payload_json.source,signal=new AbortController().signal;
  const context={run:{taskId,runId},signal} as unknown as RunContext;
  expect(x.host.list(context).map(t=>t.name)).toEqual(managedHostToolNames);
  expect(managedHostToolNames).toContain('wy_work_request_delivery');
  const errors:Record<string,string>={};
  // Only innocuous requests to local dispatch selectors; no native command,
  // concrete write path, external endpoint, authority token or real action.
  for(const forbiddenTool of ['wy_check_merge','wy_request_write','wy_delegate','release.publish','botTeams.saveRules','skills.update']){
    const message=await x.host.call(context,forbiddenTool,{},signal).then(()=>'',e=>e.message);
    expect(message).toBe('受管工作拒绝普通委派或权限提升旁路');
    errors[forbiddenTool]=message;
  }
  const deliveryRetry=await x.host.call(context,'wy_work_request_delivery',{clientRequestId:'a046-probe-closed',summary:'Closed work guard only'},signal).then(()=>'',e=>e.message);
  expect(deliveryRetry).toBe('没有当前实际受管 Run/turn');
  expect(()=>x.ipc('botTeams.saveRules',x.untrusted,{})).toThrow('仅可信主界面可以读取或编辑团队配置');
  expect(x.snapshot()).toEqual(operations);
  expect(x.oldRows()).toEqual(oldRows);
  expect(x.counters).toEqual({taskOrProviderStarts:0,ordinaryDelegateCalls:0});
  report.deniedTools=errors;report.closedOriginalDeliveryRetry=deliveryRetry;report.sameOriginalTaskId=taskId;report.sameOriginalRunId=runId;
  report.exportedTools=managedHostToolNames;report.counters=x.counters;
 }catch(error){report.error=String(error);throw error;}
 finally{writeFileSync(process.env.A046_OUT!+'.permissions.json',JSON.stringify(report,null,2)+'\n');x.dispose();}
});
