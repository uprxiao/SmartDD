import { afterEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runBundledMigrations } from '@main/db/migrations';
import { AgentStore } from '@main/core/agent/agent-store';
import { AgentRunService } from '@main/core/agent/agent-run-service';
import { AgentTaskService, type LaunchResolver } from '@main/core/agent/agent-task-service';
import { antigravityAcpDriver } from '@main/core/agent/drivers/antigravity-acp';
import { ScheduleService } from '@main/core/schedules/service';
import type { AgentWorkspace } from '@main/core/agent/wiring';
import type { DriverEvent } from '@main/core/agent/driver';
import { until, tick } from '@main/core/agent/test-doubles';
import { fileURLToPath } from 'node:url';

const fixture=fileURLToPath(new URL('./fake-acp.cjs',import.meta.url));
const roots: Array<() => Promise<void>>=[];
afterEach(async()=>{while(roots.length)await roots.shift()!();});

async function host(scenario:string,recovery?:{retryGit:import('./git-recovery').GitRecoveryExecutor}){
  const root=mkdtempSync(join(tmpdir(),'willyou-schedule-acp-red-'));
  const db=new Database(':memory:');db.pragma('foreign_keys=ON');runBundledMigrations(db);
  let native:Database.Database|undefined;
  if(scenario==='native-only'){
    const nativeDir=join(root,'.gemini','antigravity-acp','conversations');mkdirSync(nativeDir,{recursive:true});
    native=new Database(join(nativeDir,'fixture-schedule-session.db'));
    native.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY,step_type INTEGER,status INTEGER,step_format INTEGER,step_payload BLOB)');
    native.prepare('INSERT INTO steps VALUES(1,14,3,0,?)').run(Buffer.alloc(0));
  }
  const store=new AgentStore(db);
  const events:DriverEvent[]=[];
  const provider={...antigravityAcpDriver,create(){const driver=antigravityAcpDriver.create();driver.on(e=>events.push(e));return driver;}};
  const runs=new AgentRunService({store,drivers:new Map([['antigravity-acp',provider]]),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'local-fixture',pid:process.pid,startedAt:null}});
  const resolveLaunch:LaunchResolver=async()=>({
    driverId:'antigravity-acp',executable:{path:process.execPath,version:'1.5.14'},env:{HOME:root,TMPDIR:root,PATH:'/usr/bin:/bin',FIXTURE_ROOT:root,FIXTURE_SCENARIO:scenario,ELECTRON_RUN_AS_NODE:'1',GEMINI_API_KEY:'WY-FIXTURE-NOT-A-REAL-KEY'},
    compatibility:{},stateRoot:root,extraArgs:[fixture,'--gemini-dir',join(root,'.gemini')],model:'gemini-4-neon'
  });
  const svc=new AgentTaskService({store,runs,resolveLaunch,profileDriver:()=> 'antigravity-acp'});
  const agent={store,tasks:svc,runs,delegations:{setMode:()=>{}}} as unknown as AgentWorkspace;
  const notices:unknown[]=[];
  const schedule=new ScheduleService({agent,home:root,userData:root,profile:()=>({available:true,compatibility:'fixture-agent',kind:'antigravity',providerBacked:true,models:['gemini-4-neon']}),changed:()=>{},notify:n=>notices.push(n),...(recovery?{retryGit:recovery.retryGit,retryDelayMs:5}:{})});
  roots.push(async()=>{try{await schedule.stop();await runs.closeAll();}finally{native?.close();db.close();rmSync(root,{recursive:true,force:true});}});
  schedule.start();
  const plan=await schedule.save({schedule:{type:'interval',minutes:60,zone:'UTC'},config:{title:'定时更新合成夹具',prompt:'ONLY SCRIPTED ACP FIXTURE',projectId:null,dirId:null,cwd:root,workspace:'directory',baseRef:null,destination:'reuse',boundTask:null,profileId:'fixture-profile',model:'gemini-4-neon',tier:recovery?'full':'ask',retrySafeGit:!!recovery,delegation:false,notifyCompleted:true},grace:60,enabled:false},!!recovery);
  const claim=schedule.runNow(plan.id,plan.revision,'fixture-first');if(!('run' in claim))throw Error('claim missing');
  const id=claim.run.id;
  await until(()=>existsSync(join(root,'prompt-ended')),6000);
  await tick(20); // after-script barrier; do not release actual pending commands yet.
  return{root,db,native,store,svc,runs,schedule,events,notices,id,plan,claim,release(){writeFileSync(join(root,'release'),'yes');}};
}

// A small, synthetic protobuf wire encoder; only the observed native receipt fields
// are encoded, not the original user's actual message or actual database.
function varint(value:number):Buffer{const bytes:number[]=[];do{const more=value>=128;bytes.push((value&127)|(more?128:0));value=Math.floor(value/128);}while(value);return Buffer.from(bytes);}
function field(tag:number,value:string|Buffer):Buffer{const data=Buffer.isBuffer(value)?value:Buffer.from(value);return Buffer.concat([varint(tag*8+2),varint(data.length),data]);}
function nativeReceipt(callId:string, exitCode:number, title:string, owner='fixture-schedule-session', task='fixture-schedule-session/task-12'):Buffer{
  const text=`[Message] timestamp=2026-11-29T00:00:02Z sender=${task} priority=MESSAGE_PRIORITY_HIGH content=Task id "${task}" finished with result:\nCommand exited with code ${exitCode}.\n\nCommand output:\n${title}: ${exitCode===0?'fixture done':'fixture failure'}`;
  // 114.1 is the native message; 114.4.2 names the session, 114.4.3 the task,
  // and 114.4.12.1.3.1 carries the full exact ACP toolCallId.
  return field(114,Buffer.concat([field(1,text),field(4,Buffer.concat([field(2,owner),field(3,task),field(12,field(1,field(3,field(1,callId))))]))]));
}
function receipt(detail:ReturnType<ScheduleService['detail']>){return detail.items.filter(i=>i.type==='tool_call'||i.type==='command_execution');}
function exitCodes(detail:ReturnType<ScheduleService['detail']>){return receipt(detail).map(i=>{const p=i.payload as any;return p.output?.exit_code??p.exitCode??p.exit_code??null;});}

// Run the full production schedule→AgentTaskService→AgentRunService→real ACP driver→synthetic child boundary.
// This tests behavior, not code strings or a mocked ScheduleService.
describe('BUG-20261129 scheduled ACP completion and late receipts',()=>{
  it('does not certify a run while seven commands still have no final receipt, nor release its reused task',async()=>{
    const f=await host('all-success');
    expect(f.schedule.store.run(f.id)?.status).toBe('running');
    expect(f.schedule.detail(f.id).result).toBeNull();
    expect(receipt(f.schedule.detail(f.id))).toHaveLength(7);
    expect(exitCodes(f.schedule.detail(f.id))).toEqual([null,null,null,null,null,null,null]);
    expect(f.schedule.runNow(f.plan.id,f.schedule.store.plan(f.plan.id)!.revision,'fixture-repeat').kind).toBe('busy');
    f.release();
    await until(()=>receipt(f.schedule.detail(f.id)).every(i=>i.terminal==='completed'),5000);
    await until(()=>f.schedule.store.run(f.id)?.status==='completed',5000);
    expect(exitCodes(f.schedule.detail(f.id))).toEqual([0,0,0,0,0,0,0]);
    expect(f.schedule.detail(f.id).result?.payload).toMatchObject({text:expect.stringContaining('FINAL REPORT')});
    expect(f.schedule.detail(f.id).report).toMatchObject({total:7,succeeded:7,failed:0,unconfirmed:0,running:0,incomplete:false});
    expect(f.store.turns(f.claim.run.taskId!)).toHaveLength(1);
    expect(readFileSync(join(f.root,'turn-count'),'utf8')).toBe('1');
  },20000);

  it('attributes all seven late outcomes to the original occurrence, refuses false success, and never repeats the accepted input',async()=>{
    const f=await host('mixed');
    const before=f.schedule.store.run(f.id)!;
    f.release();await until(()=>existsSync(join(f.root,'results-sent')),5000);
    await until(()=>exitCodes(f.schedule.detail(f.id)).every(value=>value!==null),5000);
    const detail=f.schedule.detail(f.id);
    expect(detail.run.taskId).toBe(before.taskId);expect(detail.run.turnId).toBe(before.turnId);expect(detail.run.inputId).toBe(before.inputId);
    expect(receipt(detail)).toHaveLength(7);expect(exitCodes(detail)).toEqual([0,0,0,1,1,1,1]);
    await until(()=>!['claimed','dispatching','running','waiting'].includes(f.schedule.store.run(f.id)!.status),5000);
    expect(f.schedule.store.run(f.id)?.status).toBe('partial');
    expect(JSON.stringify(f.schedule.detail(f.id).result)).not.toContain('PROGRESS ONLY');
    expect(f.schedule.detail(f.id).report).toMatchObject({total:7,succeeded:3,failed:4,unconfirmed:0,running:0,incomplete:false});
    expect(f.store.turns(f.claim.run.taskId!)).toHaveLength(1);
    expect(readFileSync(join(f.root,'turn-count'),'utf8')).toBe('1');
  },20000);

  it('uses only exact native SQLite receipts when ACP omits every late tool update',async()=>{
    const f=await host('native-only');
    expect(f.schedule.store.run(f.id)?.status).toBe('running');
    const native=f.native!;
    const insert=(idx:number,callId:string,exitCode:number,title:string,stepType=101,status=3,format=0)=>native.prepare('INSERT INTO steps VALUES(?,?,?,?,?)').run(idx,stepType,status,format,nativeReceipt(callId,exitCode,title));
    f.release();await until(()=>existsSync(join(f.root,'results-sent')),5000);
    // A similar command title and partial id match are not proof of this seventh call.
    insert(2,'call_fixture_6_suffix',0,'eta');
    insert(3,'call_fixture_6',0,'eta',101,2); // Nonterminal native step cannot prove completion.
    insert(4,'call_fixture_6',0,'eta',101,3,1); // Unknown receipt format must not be trusted.
    insert(5,'call_fixture_6',0,'eta',100,3); // Wrong step type must not be trusted either.
    native.prepare('INSERT INTO steps VALUES(6,101,3,0,?)').run(nativeReceipt('call_fixture_6',0,'eta','some-other-session','some-other-session/task-12'));
    native.prepare('INSERT INTO steps VALUES(7,101,3,0,?)').run(nativeReceipt('call_fixture_6',0,'eta','fixture-schedule-session','some-other-session/task-12'));
    for(let i=0;i<6;i++)insert(10+i,`call_fixture_${i}`,i<3?0:1,['alpha','beta','gamma','delta','epsilon','zeta'][i]);
    await until(()=>exitCodes(f.schedule.detail(f.id)).slice(0,6).every(value=>value!==null),5000);
    expect(exitCodes(f.schedule.detail(f.id))).toEqual([0,0,0,1,1,1,null]);
    expect(f.schedule.store.run(f.id)?.status).toBe('running');
    expect(f.schedule.detail(f.id).result).toBeNull();
    insert(20,'call_fixture_6',1,'eta');
    await until(()=>exitCodes(f.schedule.detail(f.id)).every(value=>value!==null),5000);
    expect(exitCodes(f.schedule.detail(f.id))).toEqual([0,0,0,1,1,1,1]);
    expect(receipt(f.schedule.detail(f.id))).toHaveLength(7);
    await until(()=>!['claimed','dispatching','running','waiting'].includes(f.schedule.store.run(f.id)!.status),5000);
    expect(f.schedule.store.run(f.id)?.status).toBe('partial');
    expect(JSON.stringify(f.schedule.detail(f.id).result)).not.toContain('PROGRESS ONLY');
    expect(f.schedule.detail(f.id).report).toMatchObject({total:7,succeeded:3,failed:4,unconfirmed:0,running:0,incomplete:false});
    expect(f.store.turns(f.claim.run.taskId!)).toHaveLength(1);
    expect(readFileSync(join(f.root,'turn-count'),'utf8')).toBe('1');
  },20000);

  it('retains uncertainty if the process goes away before a finite command resolves; never invents success or resubmits',async()=>{
    const f=await host('lost');
    f.release();await until(()=>f.events.some(e=>e.type==='exit'),5000);
    await until(()=>!['claimed','dispatching','running','waiting'].includes(f.schedule.store.run(f.id)!.status),5000);
    const run=f.schedule.store.run(f.id)!;
    expect(run.status).toMatch(/unknown|failed/);expect(run.attempts).toBe(1);
    expect(f.schedule.detail(f.id).result).toBeNull();
    expect(receipt(f.schedule.detail(f.id))).toHaveLength(7);
    expect(exitCodes(f.schedule.detail(f.id))).toEqual([null,null,null,null,null,null,null]);
    expect(f.schedule.detail(f.id).report).toMatchObject({total:7,succeeded:0,failed:0,unconfirmed:7,running:0,incomplete:false});
    expect(f.store.turns(f.claim.run.taskId!)).toHaveLength(1);
  },20000);

  it('preserves a real final response and distinguishes partial success from a completed conversation',async()=>{
    const f=await host('mixed-final');
    expect(f.schedule.store.run(f.id)?.status).toBe('running');
    f.release();
    await until(()=>!['claimed','dispatching','running','waiting'].includes(f.schedule.store.run(f.id)!.status),5000);
    const d=f.schedule.detail(f.id);
    expect(d.report).toMatchObject({total:7,succeeded:3,failed:4,unconfirmed:0,running:0,incomplete:false});
    expect(d.report.entries.map(e=>e.outcome)).toEqual(['succeeded','succeeded','succeeded','failed','failed','failed','failed']);
    expect(d.report.entries.map(e=>e.exitCode)).toEqual([0,0,0,1,1,1,1]);
    expect(d.run.status).toBe('partial');
    expect(d.result?.payload).toMatchObject({text:expect.stringContaining('three confirmed updates and four failed operations')});
    expect(f.schedule.history(f.plan.id)[0]?.summary).toContain('3 成功，4 失败');
    expect(f.schedule.list().find(p=>p.id===f.plan.id)?.recent?.summary).toContain('3 成功，4 失败');
    expect(f.store.turns(f.claim.run.taskId!)).toHaveLength(1);
  },20000);

  it('does not rewrite a legacy completed occurrence as proven success when its finite tools have no receipts',async()=>{
    const f=await host('lost');
    f.release();await until(()=>f.events.some(e=>e.type==='exit'),5000);
    await until(()=>!['claimed','dispatching','running','waiting'].includes(f.schedule.store.run(f.id)!.status),5000);
    const real=f.schedule.store.run(f.id)!;
    // Construct only legacy on-disk state. No user data is read and no production mutation.
    // This reproduces the original premature completion: a legacy parent reply marked final,
    // all seven tool items unconfirmed, and schedule occurrence terminal "completed".
    f.db.prepare("UPDATE agent_turns SET status='completed',error_code=NULL WHERE turn_id=?").run(real.turnId);
    f.db.prepare("UPDATE schedule_occurrences SET status='completed',reason=NULL,finished_at=? WHERE id=?").run(Date.now(),f.id);
    f.db.prepare("UPDATE agent_items SET terminal_state='unconfirmed' WHERE turn_id=? AND type IN ('tool_call','command_execution')").run(real.turnId);
    f.db.prepare("UPDATE agent_items SET payload_ref=json_remove(payload_ref,'$.phase') WHERE turn_id=? AND type='assistant_message'").run(real.turnId);
    expect(f.schedule.store.run(f.id)?.status).toBe('completed');
    const d=f.schedule.detail(f.id);
    expect(d.historicalUnverified).toBe(true);
    expect(d.run.status).toBe('unknown');
    expect(d.result).toBeNull();
    expect(d.report).toMatchObject({total:7,succeeded:0,failed:0,unconfirmed:7,running:0,incomplete:false});
    expect(f.schedule.history(f.plan.id)[0]).toMatchObject({id:f.id,status:'unknown',summary:expect.stringContaining('未核对')});
    expect(f.schedule.list().find(p=>p.id===f.plan.id)?.recent).toMatchObject({id:f.id,status:'unknown',summary:expect.stringContaining('未核对')});
    expect(f.schedule.store.run(f.id)?.status).toBe('completed'); // Historical ledger is not silently rewritten.
    expect(f.store.turns(f.claim.run.taskId!)).toHaveLength(1);
  },20000);
});


it('opted-in full-access recovery retries only known failed Git operations twice without resubmitting the original prompt',async()=>{
  const tried:string[]=[];
  const f=await host('retry',{retryGit:async(_cwd,command)=>{tried.push(command);return command.includes('delta')?{exitCode:0,output:'fixture recovered'}:{exitCode:1,output:'error: RPC failed; curl 18 Transferred a partial file'};}});
  f.release();await until(()=>['partial','failed','completed','unknown'].includes(f.schedule.store.run(f.id)!.status),6000);
  expect(tried).toEqual(['git -C delta pull --ff-only','git -C epsilon pull --ff-only','git -C epsilon pull --ff-only','git -C zeta pull --ff-only','git -C zeta pull --ff-only','git -C eta pull --ff-only','git -C eta pull --ff-only']);
  const report=f.schedule.detail(f.id).report;expect(report).toMatchObject({succeeded:4,failed:3,unconfirmed:0});
  expect(f.store.turns(f.claim.run.taskId!)).toHaveLength(1);expect(readFileSync(join(f.root,'turn-count'),'utf8')).toBe('1');
},20000);


it('a daemon does not block a completed occurrence once all finite operations have receipts',async()=>{
  const f=await host('daemon');f.release();await until(()=>f.schedule.store.run(f.id)?.status==='completed',6000);
  expect(f.schedule.detail(f.id).report).toMatchObject({total:8,succeeded:7,failed:0,daemon:1,unconfirmed:0,running:0});
  expect(f.schedule.detail(f.id).result?.payload).toMatchObject({text:expect.stringContaining('FINAL REPORT')});
},20000);

it('a progress message emitted before a finite tool completes is not a final result even when the prompt ends later',async()=>{
  const f=await host('foreground-no-final');f.release();await until(()=>f.schedule.store.run(f.id)?.status==='failed',6000);
  expect(f.schedule.detail(f.id).report).toMatchObject({total:7,succeeded:7,failed:0,unconfirmed:0});
  expect(f.schedule.detail(f.id).result).toBeNull();
},20000);
