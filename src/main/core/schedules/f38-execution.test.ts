import { afterEach,describe,expect,it } from 'vitest';
import Database from 'better-sqlite3';
import { mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync } from 'node:fs';
import {execFileSync} from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { runBundledMigrations } from '@main/db/migrations';
import { AgentStore } from '@main/core/agent/agent-store';
import { AgentRunService } from '@main/core/agent/agent-run-service';
import { AgentTaskService,type LaunchResolver } from '@main/core/agent/agent-task-service';
import { ScheduleService } from '@main/core/schedules/service';
import type { AgentWorkspace } from '@main/core/agent/wiring';
import type { AgentDriver } from '@main/core/agent/driver';
import type { DriverId } from '@main/core/agent/capabilities';
import type { ScheduleSave,SchedulePlan } from '@shared/schedule';
import { tick,until } from '@main/core/agent/test-doubles';
import { nativeProbe,candidatePrompt,candidatePrompt2,type Action,type Probe,type RealProtocol } from './f38-native-fixture';

const ORIGINAL='  # 合成开源分析\n\n保留此提示词原文；只读取合成结果。\n';
const MISSING='FIXTURE INCOMPLETE: missing first-run scope rule';
const TASK_RESULT='FIXTURE FINAL: read-only analysis produced a local synthetic report.';
const endStates=['completed','partial','failed','stopped','unknown'];
const clean:Array<()=>Promise<void>>=[];
afterEach(async()=>{for(const c of clean.splice(0))await c();});

async function fixture(protocol:RealProtocol,actionSets:Action[][]){
  const root=mkdtempSync(join(tmpdir(),'willyou-f38-execution-'));
  const db=new Database(':memory:');db.pragma('foreign_keys=ON');runBundledMigrations(db);
  const store=new AgentStore(db);
  const probes:Probe[]=[];
  const driverId:DriverId=protocol==='claude'?'claude-sdk':'codex-app-server';
  const driver:AgentDriver={id:driverId,command:driverId,create(){const p=nativeProbe(protocol,actionSets[probes.length]??actionSets.at(-1)??[]);probes.push(p);return p.driver;}};
  const runs=new AgentRunService({store,drivers:new Map([[driverId,driver]]),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture-host',pid:process.pid,startedAt:null}});
  const launch:LaunchResolver=async()=>({driverId,executable:{path:'/synthetic/no-real-executable',version:protocol==='claude'?'2.1.326':'0.169.0'},env:{HOME:root,TMPDIR:root,PATH:'/usr/bin:/bin'},stateRoot:root,compatibility:{},extraArgs:[]});
  const svc=new AgentTaskService({store,runs,resolveLaunch:launch,profileDriver:()=>driverId,userData:root});
  const agent={store,tasks:svc,runs,delegations:{setMode:()=>{}}} as unknown as AgentWorkspace;
  const notices:any[]=[];
  const schedule=new ScheduleService({agent,home:root,userData:root,profile:()=>({available:true,compatibility:'f38-fixture',kind:protocol==='claude'?'claude':'codex',providerBacked:true}),changed:()=>{},notify:n=>{notices.push(n);}});
  clean.push(async()=>{try{await schedule.stop();await runs.closeAll();}finally{db.close();rmSync(root,{recursive:true,force:true});}});
  const config:ScheduleSave['config']={title:'F38 fixture',prompt:ORIGINAL,projectId:null,dirId:null,cwd:root,workspace:'directory',baseRef:null,destination:'reuse',boundTask:null,profileId:'fixture-profile',tier:'ask',delegation:false,notifyCompleted:true};
  const planInput={config,schedule:{type:'interval' as const,minutes:60,zone:'UTC'},grace:60 as const,enabled:false};
  schedule.start();
  async function formal(trigger:'scheduled'|'manual'='manual'){
    let plan:SchedulePlan;
    if(trigger==='scheduled'){
      // Fixture writes a *due* plan through the real store only; actual trigger
      // is production ScheduleService.tick(), not a fabricated occurrence row.
      plan=schedule.store.save({...planInput,config:{...config,compatibility:'f38-fixture'},enabled:true},Date.now()-3600000);
      schedule.tick();
      await until(()=>schedule.store.history(plan.id).length===1);
      return {plan,id:schedule.store.history(plan.id)[0].id};
    }
    plan=await schedule.save(planInput);
    const c=schedule.runNow(plan.id,plan.revision,randomUUID());
    if(!('run' in c))throw Error('expected accepted manual occurrence');
    return {plan,id:c.run.id};
  }
  const waitStarted=async(id:string)=>{await until(()=>!!schedule.store.run(id)?.turnId&&probes.some(p=>p.turnCount>0),5000);const row=schedule.store.run(id)!;return {...row,taskId:row.taskId!,turnId:row.turnId!};};
  const waitEnd=async(id:string)=>{await until(()=>endStates.includes(schedule.store.run(id)?.status??''),5000);return schedule.detail(id);};
  return {root,db,store,runs,svc,schedule,probes,notices,planInput,formal,waitStarted,waitEnd};
}

const answerFor=(protocol:RealProtocol,text:string='全部已有 Fork')=>protocol==='claude'?{behavior:'allow',updatedInput:{answers:{'首次运行是否纳入已有的 Fork 项目？':text}}}:{answers:{forkScope:{answers:[text]}}};
function isRefusal(protocol:RealProtocol,response:any){if(protocol==='claude'){expect(response).toMatchObject({behavior:'deny',message:expect.any(String)});expect(response.updatedInput).toBeUndefined();}else expect(response).toEqual({answers:{}});}
function assertNoPending(f:Awaited<ReturnType<typeof fixture>>,taskId:string){
  expect(f.store.pendingRequests(taskId)).toEqual([]);
  expect(f.notices.filter(n=>n.taskId===taskId&&(n.status==='waiting'||n.requestId))).toEqual([]);
}
function assertOriginText(f:Awaited<ReturnType<typeof fixture>>,taskId:string,turnId:string){
  expect(JSON.parse(f.store.inputForTurn(turnId)!.input_ref).text).toBe(ORIGINAL);
  const item=f.store.items(taskId).find(i=>i.turnId===turnId&&i.type==='user_message');
  expect(item?.payload.text).toBe(ORIGINAL);
}
function actualNativeContexts(probe:Probe){
  return probe.hostContexts.join('\n');
}

describe.each(['claude','codex'] as const)('F38 actual %s native protocol through scheduled execution services',protocol=>{
  it.each(['manual','scheduled'] as const)('E1 %s has fixed host context, no prompt mutation, known scheduling question refused without a user todo',async trigger=>{
    const f=await fixture(protocol,[[{kind:'known'},'receipt','result-marker']]);
    const {id}=await f.formal(trigger);const row=await f.waitStarted(id);
    await until(()=>f.probes[0]?.nativeResponses.length===1,5000);
    isRefusal(protocol,f.probes[0].nativeResponses[0].result);
    const detail=await f.waitEnd(id);
    const p=f.probes[0];const context=actualNativeContexts(p);
    expect(context).toMatch(/WillYou/);
    expect(context).toMatch(/定时|调度|schedule/i);
    expect(context).toMatch(/结果|汇报|result/i);
    expect(context).toMatch(/本人|用户|无人|unattended/i);
    expect(p.nativeInputs).toEqual([ORIGINAL]);
    assertOriginText(f,row.taskId,row.turnId);
    expect(detail.run.snapshot.config.prompt).toBe(ORIGINAL);
    expect(detail.run.trigger).toBe(trigger);
    expect(detail.run.status).toBe('completed');
    expect(detail.report.succeeded).toBeGreaterThanOrEqual(1);
    assertNoPending(f,row.taskId);
    expect(f.store.turns(row.taskId)).toHaveLength(1);
  });
  it('E2 unresolved real business question refuses without invented answer, retains actual receipt and unfinished report',async()=>{
    const f=await fixture(protocol,[['receipt',{kind:'business'},'result']]);
    const {id}=await f.formal();const row=await f.waitStarted(id);
    await until(()=>f.probes[0]?.nativeResponses.length===1,5000);
    isRefusal(protocol,f.probes[0].nativeResponses[0].result);
    const d=await f.waitEnd(id);expect(['partial','failed']).toContain(d.run.status);
    expect(d.report.succeeded).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(d)).toContain(MISSING);
    assertNoPending(f,row.taskId);
    expect(f.store.turns(row.taskId)).toHaveLength(1);expect(f.probes[0].turnCount).toBe(1);
    expect(d.run.reason).toBeTruthy();
  });
  it('E3 a status marker without actual results cannot certify an unresolved formal business question',async()=>{
    const f=await fixture(protocol,[[{kind:'business'},'marker-only']]);
    const {id}=await f.formal();const row=await f.waitStarted(id);const d=await f.waitEnd(id);
    expect(['failed','partial']).toContain(d.run.status);expect(d.report.succeeded).toBe(0);
    expect(f.probes[0].nativeResponses).toHaveLength(1);
    isRefusal(protocol,f.probes[0].nativeResponses[0].result);
    assertNoPending(f,row.taskId);
  });
  it('E4 evidence and explicit completion marker permit success if existing rules suffice despite a rejected business question',async()=>{
    const f=await fixture(protocol,[[{kind:'business'},'receipt','result-marker']]);
    const {id}=await f.formal();const row=await f.waitStarted(id);const d=await f.waitEnd(id);
    expect(d.run.status).toBe('completed');expect(d.report.succeeded).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(d.result)).toContain(TASK_RESULT);
    isRefusal(protocol,f.probes[0].nativeResponses[0].result);
    assertNoPending(f,row.taskId);
  });
  it('E5 repeated unanswered business requests stop the original accepted turn without replay',async()=>{
    const f=await fixture(protocol,[[{kind:'business'},'repeat-business']]);
    const {id}=await f.formal();const row=await f.waitStarted(id);
    const d=await f.waitEnd(id);
    expect(['partial','failed']).toContain(d.run.status);
    const p=f.probes[0];expect(p.interrupts).toBeGreaterThanOrEqual(1);expect(p.nativeResponses.length).toBeLessThanOrEqual(2);expect(p.turnCount).toBe(1);
    assertNoPending(f,row.taskId);expect(f.store.turns(row.taskId)).toHaveLength(1);
  });
  it('E12 formal multi-question native request cannot hide unresolved business rules behind a known scheduling question',async()=>{
    const f=await fixture(protocol,[[{kind:'mixed'},'receipt','result']]);
    const {id}=await f.formal();const row=await f.waitStarted(id);const d=await f.waitEnd(id);
    expect(['failed','partial']).toContain(d.run.status);
    expect(d.report.succeeded).toBeGreaterThanOrEqual(1);
    const recorded=d.items.filter(i=>i.type==='system_notice'&&i.payload?.code==='schedule_question_handled');
    expect(recorded.some(i=>i.payload.kind==='business')).toBe(true);
    expect(recorded.map(i=>i.payload.question).join('\n')).toContain('首次运行');
    expect(f.probes[0].nativeResponses).toHaveLength(1);
    const response=f.probes[0].nativeResponses[0].result;
    isRefusal(protocol,response);
    if(protocol==='claude')expect(response.message).toContain('WillYou');
    assertNoPending(f,row.taskId);
  });
  it('E6 actual command approval remains a native pending request and waits for human approval',async()=>{
    const f=await fixture(protocol,[[{kind:'approval'},'receipt','result-marker']]);
    const {id}=await f.formal();const row=await f.waitStarted(id);
    await until(()=>f.schedule.store.run(id)?.status==='waiting',5000);
    const req=f.store.pendingRequests(row.taskId)[0];
    expect(req.kind).toBe('command_approval');expect(req.origin.turnId).toBe(row.turnId);
    expect(f.probes[0].nativeResponses).toEqual([]);expect(f.notices.some(n=>n.requestId===req.requestId&&n.status==='waiting')).toBe(true);
    await f.svc.respond(row.taskId,req.requestId,req.revision,protocol==='claude'?{behavior:'allow'}:{decision:'accept'});
    const d=await f.waitEnd(id);expect(d.run.status).toBe('completed');
    expect(f.probes[0].nativeResponses).toHaveLength(1);
  });
  it('E7 actual secret form is not auto-answered/suppressed by the unattended business question policy',async()=>{
    const f=await fixture(protocol,[[{kind:'secret'},'receipt','result-marker']]);
    const {id}=await f.formal();const row=await f.waitStarted(id);
    await until(()=>f.schedule.store.run(id)?.status==='waiting',5000);
    const req=f.store.pendingRequests(row.taskId)[0];expect(req.kind).toBe('user_input');expect(f.probes[0].nativeResponses).toEqual([]);
    expect(f.notices.some(n=>n.requestId===req.requestId&&n.status==='waiting')).toBe(true);
    // Do not enter even a synthetic secret; normal cleanup retires the request.
  });
  it('E8 an ordinary task asking the same known scheduling question is unchanged and accepts a real user answer',async()=>{
    const f=await fixture(protocol,[[{kind:'known'},'result-marker']]);
    const task=f.svc.create({projectId:null,dirId:null,cwd:f.root,title:'Ordinary fixture',profileId:'fixture-profile',tier:'ask'});
    const accepted=await f.svc.submit(task.taskId,{clientInputId:randomUUID(),text:ORIGINAL,expectedSelectionRevision:1});
    await until(()=>f.store.pendingRequests(task.taskId).length===1,5000);
    const req=f.store.pendingRequests(task.taskId)[0];expect(req.kind).toBe('user_input');expect(f.probes[0].nativeResponses).toEqual([]);
    expect(actualNativeContexts(f.probes[0])).not.toMatch(/WillYou.*(?:唯一|内置定时|无人值守)/);
    const result=protocol==='claude'?{behavior:'allow',updatedInput:{answers:{'本项目的每日自动运行如何触发？请选择 WillYou 内置定时任务还是使用外部 launchd/cron。':'WillYou 内置定时任务'}}}:{answers:{trigger:{answers:['WillYou 内置定时任务']}}};
    await f.svc.respond(task.taskId,req.requestId,req.revision,result);
    await until(()=>f.store.turn(accepted.turnId)?.status==='completed',5000);
    expect(JSON.stringify(f.probes[0].nativeResponses[0]?.result)).toContain('WillYou 内置定时任务');
    expect(f.store.turns(task.taskId)).toHaveLength(1);assertOriginText(f,task.taskId,accepted.turnId);
    expect(f.schedule.list()).toHaveLength(0);
  });
});

describe('F38 independent workbench trial (Claude native question callback)',()=>{
  it('E9 trial known scheduling fact is refused without counting human participation; real business answer resumes the same independent turn',async()=>{
    const f=await fixture('claude',[[{kind:'known'},{kind:'business'},'receipt','result-marker']]);
    const plan=await f.schedule.save({...f.planInput,enabled:true});
    const before=f.schedule.store.plan(plan.id)!;
    const draft=await f.schedule.saveWorkbenchDraft({...f.planInput,basePlanId:plan.id,baseRevision:before.revision});
    const start=await f.schedule.startWorkbenchTrial(draft.id,draft.revision,randomUUID(),'directory');
    await until(()=>f.probes[0]?.nativeResponses.some(r=>r.kind==='known')??false,5000);
    const p=f.probes[0];isRefusal('claude',p.nativeResponses[0].result);
    await until(()=>f.schedule.workbenchDetail(start.runId).questionCount===1,5000);
    const d=f.schedule.workbenchDetail(start.runId);
    const taskId=d.record.run.taskId!,turnId=d.record.run.turnId!;
    const request=f.store.pendingRequests(taskId)[0];expect(request.kind).toBe('user_input');
    expect(d.questionCount).toBe(1);expect(d.approvalCount).toBe(0);expect(d.pendingQuestions.map(q=>q.requestId)).toEqual([request.requestId]);
    expect(d.questions.some(q=>q.kind==='fixed_context')).toBe(true);
    assertOriginText(f,taskId,turnId);
    expect(p.nativeInputs).toEqual([ORIGINAL]);expect(actualNativeContexts(p)).toContain('WillYou');
    expect(f.schedule.list()).toHaveLength(1);expect(f.schedule.history(plan.id)).toHaveLength(0);
    expect(f.schedule.store.plan(plan.id)).toEqual(before);
    expect(f.svc.list().filter(t=>t.taskId===taskId&&!(t as any).scheduleOwned)).toHaveLength(0);
    expect(f.schedule.listWorkbench().runs.map((r:any)=>r.id??r.runId)).toContain(start.runId);
    await f.svc.respond(taskId,request.requestId,request.revision,answerFor('claude'));
    await until(()=>f.store.turn(turnId)?.status==='completed',5000);
    await until(()=>f.schedule.workbenchDetail(start.runId).questionCount===1&&endStates.includes(f.schedule.workbenchDetail(start.runId).record.run.status),5000);
    const end=f.schedule.workbenchDetail(start.runId);
    expect(end.adoptable).toBe(false);
    expect(end.record.run.taskId).toBe(taskId);expect(end.record.run.turnId).toBe(turnId);
    expect(end.questionCount).toBe(1);expect(end.approvalCount).toBe(0);expect(end.pendingQuestions).toHaveLength(0);expect(end.decisions).toHaveLength(1);
    expect(f.store.turns(taskId)).toHaveLength(1);expect(p.turnCount).toBe(1);
    expect(f.schedule.store.plan(plan.id)).toEqual(before);expect(f.schedule.history(plan.id)).toHaveLength(0);
  });
  it('E10 a successful unattended trial preserves original formal due/history and never appends to a bound existing task',async()=>{
    const f=await fixture('claude',[[{kind:'known'},'receipt','result-marker']]);
    const task=f.svc.create({projectId:null,dirId:null,cwd:f.root,title:'Original manual task',profileId:'fixture-profile',tier:'ask'});
    const input={...f.planInput,config:{...f.planInput.config,destination:'existing' as const,boundTask:task.taskId}};
    const draft=await f.schedule.saveWorkbenchDraft(input);
    const a=await f.schedule.startWorkbenchTrial(draft.id,draft.revision,'idempotent-trial','directory');
    expect(await f.schedule.startWorkbenchTrial(draft.id,draft.revision,'idempotent-trial','directory')).toEqual(a);
    await until(()=>endStates.includes(f.schedule.workbenchDetail(a.runId).record.run.status),5000);
    const d=f.schedule.workbenchDetail(a.runId);
    expect(d.record.run.taskId).not.toBe(task.taskId);
    expect(d.questionCount).toBe(0);expect(d.approvalCount).toBe(0);expect(d.adoptable).toBe(true);
    expect(f.store.turns(task.taskId)).toHaveLength(0);
    expect(f.store.turns(d.record.run.taskId!)).toHaveLength(1);
    expect(f.schedule.list()).toHaveLength(0);
    expect(f.schedule.listWorkbench().runs).toHaveLength(1);
    expect(f.probes[0].turnCount).toBe(1);
  });

  it.each(['claude','codex'] as const)('E13 %s mixed trial question is refused once, then only actual business question is presented',async protocol=>{
    const f=await fixture(protocol,[[{kind:'mixed'},{kind:'business'},'receipt','result-marker']]);
    const draft=await f.schedule.saveWorkbenchDraft(f.planInput);
    const started=await f.schedule.startWorkbenchTrial(draft.id,draft.revision,randomUUID(),'directory');
    await until(()=>f.probes[0]?.nativeResponses.some(r=>r.kind==='mixed')??false,5000);
    isRefusal(protocol,f.probes[0].nativeResponses[0].result);
    await until(()=>f.schedule.workbenchDetail(started.runId).pendingQuestions.length===1,5000);
    const d=f.schedule.workbenchDetail(started.runId);
    expect(d.questionCount).toBe(1);expect(d.approvalCount).toBe(0);
    const taskId=d.record.run.taskId!,turnId=d.record.run.turnId!;
    const request=d.pendingQuestions[0];
    expect(JSON.stringify(request.payload)).toContain('首次运行');
    expect(JSON.stringify(request.payload)).not.toContain('每日定时触发方式');
    // Only answer the actual business question, never a schedule choice.
    await f.svc.respond(taskId,request.requestId,request.revision,answerFor(protocol));
    await until(()=>f.store.turn(turnId)?.status==='completed',5000);
    const end=f.schedule.workbenchDetail(started.runId);
    expect(end.questionCount).toBe(1);expect(end.approvalCount).toBe(0);expect(end.adoptable).toBe(false);
    expect(end.decisions).toHaveLength(1);expect(f.store.turns(taskId)).toHaveLength(1);
  });
});

describe('F38 durable workbench through actual Agent services',()=>{
  it('E14 text optimization and refinement retain source until explicit application; previous candidates cannot be applied',async()=>{
    const f=await fixture('claude',[['candidate'],['candidate2']]);
    const draft=f.schedule.saveWorkbenchDraft(f.planInput);
    const first=await f.schedule.startWorkbenchOptimization(draft.id,draft.revision,'optimizer-one');
    expect(await f.schedule.startWorkbenchOptimization(draft.id,draft.revision,'optimizer-one')).toEqual(first);
    await until(()=>f.schedule.workbenchDetail(first.runId).candidate!==null,5000);
    const result=f.schedule.workbenchDetail(first.runId);
    expect(result.candidate?.prompt).toBe(candidatePrompt);expect(result.canApply).toBe(true);
    expect(f.schedule.workbench.draft(draft.id)?.config.prompt).toBe(ORIGINAL);
    expect(f.schedule.list()).toHaveLength(0);expect(f.schedule.store.plan(result.record.run.planId)).toBeUndefined();
    const task=f.store.task(result.record.run.taskId!)!;expect(JSON.parse(task.selection_json).carryExtensions).toBe(false);
    expect(f.svc.list().find(t=>t.taskId===task.id)?.scheduleOwned).toBe(true);
    expect(task.project_id).toBeNull();expect(f.probes[0].nativeInputs[0]).toContain(JSON.stringify(ORIGINAL));
    const second=await f.schedule.startWorkbenchOptimization(draft.id,draft.revision,'optimizer-two','汇报失败原因',first.runId);
    await until(()=>f.schedule.workbenchDetail(second.runId).candidate!==null,5000);
    expect(f.probes[1].nativeInputs[0]).toContain(JSON.stringify(candidatePrompt));
    expect(f.probes[1].nativeInputs[0]).toContain('汇报失败原因');
    expect(()=>f.schedule.applyWorkbenchOptimization(draft.id,draft.revision,first.runId)).toThrow();
    const applied=f.schedule.applyWorkbenchOptimization(draft.id,draft.revision,second.runId);
    expect(applied.config.prompt).toBe(candidatePrompt2);expect(applied.revision).toBe(draft.revision+1);
    expect(f.schedule.workbenchDetail(second.runId).current).toBe(false);
    expect(f.schedule.listWorkbench().runs).toHaveLength(2);expect(f.schedule.list()).toHaveLength(0);
  });
  it('E15 malformed output or unsupported profile leaves original unchanged; changing draft invalidates an otherwise good candidate',async()=>{
    const f=await fixture('claude',[['bad-candidate'],['candidate']]);
    const draft=f.schedule.saveWorkbenchDraft(f.planInput);
    const bad=await f.schedule.startWorkbenchOptimization(draft.id,draft.revision,'bad-output');
    await f.waitEnd(bad.runId);
    expect(f.schedule.workbenchDetail(bad.runId).candidate).toBeNull();
    expect(f.schedule.workbench.draft(draft.id)?.config.prompt).toBe(ORIGINAL);
    const good=await f.schedule.startWorkbenchOptimization(draft.id,draft.revision,'good-output');
    await until(()=>f.schedule.workbenchDetail(good.runId).candidate!==null,5000);
    const changed=f.schedule.saveWorkbenchDraft({...f.planInput,id:draft.id,revision:draft.revision,config:{...f.planInput.config,prompt:'修改后的原提示词'}});
    expect(f.schedule.workbenchDetail(good.runId).canApply).toBe(false);
    expect(()=>f.schedule.applyWorkbenchOptimization(changed.id,changed.revision,good.runId)).toThrow();
    const other=await fixture('codex',[['candidate']]);
    const unsupported=other.schedule.saveWorkbenchDraft(other.planInput);
    await expect(other.schedule.startWorkbenchOptimization(unsupported.id,unsupported.revision,'unsupported-codex')).rejects.toThrow(/纯文本/);
    expect(other.probes).toHaveLength(0);expect(other.schedule.listWorkbench().runs).toHaveLength(0);
    expect(other.store.listTasks().filter(t=>t.schedule_owned)).toHaveLength(0);
  });
  it('E16 a real answer only changes the prompt when added; rerun succeeds and adoption creates exactly one active formal plan with no formal run',async()=>{
    const f=await fixture('claude',[[{kind:'business'},'receipt','result-marker'],['receipt','result-marker']]);
    const draft=f.schedule.saveWorkbenchDraft(f.planInput);
    const first=await f.schedule.startWorkbenchTrial(draft.id,draft.revision,'trial-human','directory');
    await until(()=>f.schedule.workbenchDetail(first.runId).pendingQuestions.length===1,5000);
    const q=f.schedule.workbenchDetail(first.runId).pendingQuestions[0];
    const revision=f.store.task(q.taskId)!.selection_revision;
    expect(()=>f.svc.setSelection(q.taskId,{model:'different'},revision)).toThrow(/配置已冻结/);
    await expect(f.svc.submit(q.taskId,{clientInputId:'manual-injected-trial',text:'不属于草稿的额外输入',expectedSelectionRevision:revision})).rejects.toThrow(/固定使用草稿快照/);
    await f.svc.respond(q.taskId,q.requestId,q.revision,answerFor('claude'));
    await f.waitEnd(first.runId);
    expect(f.schedule.workbench.draft(draft.id)?.config.prompt).toBe(ORIGINAL);
    expect(f.schedule.workbenchDetail(first.runId).adoptable).toBe(false);
    await expect(f.schedule.publishWorkbenchDraft(draft.id,draft.revision,first.runId,true)).rejects.toThrow();
    const improved=f.schedule.applyWorkbenchDecision(draft.id,draft.revision,first.runId,q.requestId);
    expect(improved.config.prompt).toContain('全部已有 Fork');
    const second=await f.schedule.startWorkbenchTrial(improved.id,improved.revision,'trial-no-human','directory');
    await until(()=>f.schedule.workbenchDetail(second.runId).adoptable,5000);
    const a=f.schedule.workbenchDetail(first.runId),b=f.schedule.workbenchDetail(second.runId);
    expect(a.record.run.taskId).not.toBe(b.record.run.taskId);expect(a.record.run.turnId).not.toBe(b.record.run.turnId);
    expect(f.schedule.list()).toHaveLength(0);
    const plan=await f.schedule.publishWorkbenchDraft(improved.id,improved.revision,second.runId,true);
    expect(plan.enabled).toBe(true);expect(plan.nextDue).toBeGreaterThan(Date.now());expect(plan.config.prompt).toBe(improved.config.prompt);
    expect(f.schedule.list()).toHaveLength(1);expect(f.schedule.history(plan.id)).toHaveLength(0);
    expect(f.schedule.workbench.draft(draft.id)).toMatchObject({publishedPlanId:plan.id,adoptedTrialId:second.runId});
    await expect(f.schedule.publishWorkbenchDraft(improved.id,improved.revision,second.runId,true)).rejects.toThrow();
    expect(f.schedule.list()).toHaveLength(1);
  });
  it('E17 stale evidence cannot enable silently, direct confirmed unverified publication edits only the original plan',async()=>{
    const f=await fixture('claude',[['receipt','result-marker']]);
    const plan=await f.schedule.save({...f.planInput,enabled:true});
    const draft=f.schedule.saveWorkbenchDraft({...f.planInput,enabled:true,basePlanId:plan.id,baseRevision:plan.revision});
    const trial=await f.schedule.startWorkbenchTrial(draft.id,draft.revision,'trial-stale','directory');
    await until(()=>f.schedule.workbenchDetail(trial.runId).adoptable,5000);
    const edited=f.schedule.saveWorkbenchDraft({...f.planInput,id:draft.id,revision:draft.revision,enabled:true,config:{...draft.config,prompt:'不同执行内容'}});
    expect(f.schedule.workbenchDetail(trial.runId).adoptable).toBe(false);
    await expect(f.schedule.publishWorkbenchDraft(edited.id,edited.revision,trial.runId,true)).rejects.toThrow();
    await expect(f.schedule.publishWorkbenchDraft(edited.id,edited.revision,null,true)).rejects.toThrow(/未经验证/);
    expect(f.schedule.store.plan(plan.id)).toEqual(plan);
    const saved=await f.schedule.publishWorkbenchDraft(edited.id,edited.revision,null,true,true);
    expect(saved).toMatchObject({id:plan.id,revision:plan.revision+1,nextDue:plan.nextDue,config:{prompt:'不同执行内容'}});
    expect(f.schedule.history(plan.id)).toHaveLength(0);expect(f.schedule.list()).toHaveLength(1);
  });
  it('E18 a real Git worktree uses the selected commit and never mutates the original project directory; full trial needs confirmation',async()=>{
    const f=await fixture('claude',[['result-marker']]);
    const repo=join(f.root,'fixture-repo');mkdirSync(repo);
    const git=(cwd:string,...args:string[])=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
    git(repo,'init','-b','main');git(repo,'config','user.name','Fixture');git(repo,'config','user.email','fixture@example.invalid');
    writeFileSync(join(repo,'readme.txt'),'committed');git(repo,'add','.');git(repo,'commit','-m','fixture base');const commit=git(repo,'rev-parse','HEAD');writeFileSync(join(repo,'readme.txt'),'dirty original');
    f.db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('fixture-project','Fixture',1,1)");
    f.db.prepare('INSERT INTO project_dirs(id,project_id,label,path,created_at,updated_at) VALUES(?,?,?,?,1,1)').run('fixture-dir','fixture-project','repo',repo);
    const draft=f.schedule.saveWorkbenchDraft({...f.planInput,config:{...f.planInput.config,projectId:'fixture-project',dirId:'fixture-dir',cwd:null,tier:'full',destination:'new'}});
    await expect(f.schedule.startWorkbenchTrial(draft.id,draft.revision,'trial-worktree','worktree')).rejects.toThrow(/完全访问/);
    expect(f.schedule.listWorkbench().runs).toHaveLength(0);
    const run=await f.schedule.startWorkbenchTrial(draft.id,draft.revision,'trial-worktree-confirmed','worktree',true);
    await f.waitEnd(run.runId);
    const record=f.schedule.workbenchDetail(run.runId);
    const actual=record.detail.workspace?.path;
    expect(record.detail.run.status).toBe('completed');expect(actual).toBeTruthy();expect(actual).not.toBe(repo);
    expect(git(actual!,'rev-parse','HEAD')).toBe(commit);
    expect(readFileSync(join(actual!,'readme.txt'),'utf8')).toBe('committed');expect(readFileSync(join(repo,'readme.txt'),'utf8')).toBe('dirty original');
    expect(f.schedule.list()).toHaveLength(0);
  });
});

it('T04 current formal revision is verified only by an exact independent trial or its explicit publication, then historical detail stays readable',async()=>{
  const f=await fixture('claude',[['result-marker'],['result-marker'],['result-marker']]);
  const plan=await f.schedule.save(f.planInput);
  const draft=f.schedule.saveWorkbenchDraft({basePlanId:plan.id,baseRevision:plan.revision,config:plan.config,schedule:plan.schedule,grace:plan.grace,enabled:plan.enabled});
  const trial=await f.schedule.startWorkbenchTrial(draft.id,draft.revision,randomUUID(),'directory');
  await until(()=>f.schedule.workbenchDetail(trial.runId).adoptable,5000);
  expect(f.schedule.planVerification(plan)).toMatchObject({runId:trial.runId,revision:plan.revision});
  expect(f.schedule.history(plan.id)).toHaveLength(0);
  const changed=f.schedule.saveWorkbenchDraft({basePlanId:draft.basePlanId,baseRevision:draft.baseRevision,config:{...draft.config,prompt:'新的提示词'},id:draft.id,revision:draft.revision,schedule:draft.schedule,grace:draft.grace,enabled:draft.enabled});
  expect(f.schedule.planVerification(plan)).toMatchObject({runId:trial.runId,revision:plan.revision});expect(f.schedule.workbenchDetail(trial.runId).adoptable).toBe(false);expect(f.schedule.workbenchDetail(trial.runId).record.snapshot.config.prompt).toBe(ORIGINAL);
  const rerun=await f.schedule.startWorkbenchTrial(changed.id,changed.revision,randomUUID(),'directory');
  await until(()=>f.schedule.workbenchDetail(rerun.runId).adoptable,5000);
  const published=await f.schedule.publishWorkbenchDraft(changed.id,changed.revision,rerun.runId,true);
  expect(published.id).toBe(plan.id);expect(f.schedule.planVerification(published)).toMatchObject({runId:rerun.runId,revision:published.revision});
  const nonExecutionEdit=await f.schedule.save({id:published.id,revision:published.revision,config:{...published.config,title:'改名不改变执行',notifyCompleted:!published.config.notifyCompleted},schedule:{type:'interval',minutes:90,zone:'UTC'},grace:published.grace,enabled:published.enabled});
  expect(f.schedule.planVerification(nonExecutionEdit)).toMatchObject({runId:rerun.runId,revision:nonExecutionEdit.revision});
  const updated=await f.schedule.save({id:nonExecutionEdit.id,revision:nonExecutionEdit.revision,config:{...nonExecutionEdit.config,prompt:'另一次修改'},schedule:nonExecutionEdit.schedule,grace:nonExecutionEdit.grace,enabled:nonExecutionEdit.enabled});
  expect(f.schedule.planVerification(updated)).toBeNull();expect(f.schedule.workbenchDetail(rerun.runId).record.snapshot.config.prompt).toBe('新的提示词');
  expect(f.schedule.runHistory({planId:plan.id}).rows.map(r=>r.runId)).toEqual([rerun.runId,trial.runId]);
});
