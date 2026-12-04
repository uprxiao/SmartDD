// Actual existing AgentTaskService, AgentStore, AgentRunService, Codex app-server
// driver + OS detached local fake JSONL peer and real process identity helper.
// None of this is a real model/actual Codex process or a production Workflow Engine.
import Database from 'better-sqlite3';
import {expect,it} from 'vitest';
import {randomUUID} from 'node:crypto';
import {spawn,type ChildProcess} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,realpathSync,readFileSync} from 'node:fs';
import {join,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {CodexAppServerInstance} from '@main/core/agent/drivers/codex-app-server';
import {MacProcessIdentityReader} from '@main/core/applications/process-identity';
import type {AgentDriver} from '@main/core/agent/driver';
import {until,tick} from '@main/core/agent/test-doubles';
import {ownedWorkspaceCommand} from '@main/core/agent/owned-command';
const fixture=join(import.meta.dirname,'e01-local-appserver.fixture.mjs');
function setup(label:string){
  const privateRoot=realpathSync(process.env.M17_PROBE_PRIVATE_ROOT!);
  if(!process.env.WILLYOU_TEST_CACHE_DIR||!realpathSync(tmpdir()).startsWith(privateRoot+sep)
    ||!process.env.M17_NODE||!process.env.M17_PROCESS_HELPER)throw new Error('private context required');
  const root=realpathSync(mkdtempSync(join(tmpdir(),label+'-'))),home=join(root,'home');mkdirSync(home);
  const helper=realpathSync(process.env.M17_PROCESS_HELPER);
  if(!helper.startsWith(privateRoot+sep))throw new Error('helper must be private copy');
  const processes=new MacProcessIdentityReader(helper),hostBirth=processes.read(process.pid);
  expect(hostBirth).not.toBeNull();
  const env={PATH:'/usr/bin:/bin:/usr/sbin:/sbin',HOME:home,TMPDIR:root,LANG:'en_US.UTF-8',M17_LOCAL_CASE_ROOT:root,M17_PROBE_PRIVATE_ROOT:privateRoot};
  const db=new Database(join(root,'ledger.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
  const store=new AgentStore(db);const children:ChildProcess[]=[];
  const driver:AgentDriver={id:'codex-app-server',command:'fixture',create:()=>new CodexAppServerInstance((_cmd,_args,options)=>{
    const c=spawn(process.env.M17_NODE!,[fixture],{...options,env:{...env},detached:true,stdio:['pipe','pipe','pipe']});
    children.push(c);return c;
  },2000)};
  const host={instanceId:'native-probe-'+randomUUID(),pid:process.pid,startedAt:hostBirth!.startedAt};
  const runs=new AgentRunService({store,drivers:new Map([['codex-app-server',driver]]),processes,host});
  const launch={driverId:'codex-app-server' as const,executable:{path:process.env.M17_NODE!,version:'0.171.0'},env,stateRoot:home,compatibility:{},extraArgs:[],model:'fixture-model'};
  const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>launch});
  const create=()=>tasks.create({clientTaskId:randomUUID(),projectId:null,dirId:null,cwd:root,title:'M17 local protocol fixture',profileId:'fixture',tier:'ask',model:'fixture-model'}).taskId;
  const trace=()=>existsSync(join(root,'protocol.jsonl'))?readFileSync(join(root,'protocol.jsonl'),'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)):[];
  const birth=(runId:string)=>{const r=store.run(runId)!;expect(r.pid).toBeGreaterThan(0);expect(r.process_started_at).toMatch(/^darwin-proc-v1:/);return {pid:r.pid!,startedAt:r.process_started_at!}};
  const clean=async()=>{try{await runs.closeAll();await tick(50);
      for(const c of children){expect(c.exitCode!==null||c.signalCode!==null).toBe(true);if(c.pid)expect(processes.read(c.pid)).toBeNull();}
      console.info('M17 cleanup',JSON.stringify({root,pids:children.map(c=>c.pid),exits:children.map(c=>({code:c.exitCode,signal:c.signalCode})),allStopped:true}));
    }finally{db.close();}};
  return {root,env,db,store,processes,runs,tasks,launch,create,trace,birth,children,clean};
}
it('E01-R2-01 real host/driver/OS peer binds pending approval, rejects foreign/stale/duplicate and drains actual process',async()=>{
  const f=setup('approval');
  try{
    const task=f.create(),foreign=f.create();
    const receipt=f.tasks.enqueueHost(task,'workflow-r2-approval','offline command request','system');
    await until(()=>f.store.pendingRequests(task).length===1,6000);
    const req=f.store.request(f.store.pendingRequests(task)[0].requestId)!,turn=f.store.turn(receipt.turn.turn_id)!;
    const runId=turn.run_id!,identity=f.birth(runId);
    expect(f.processes.state(identity)).toBe('running');
    expect(JSON.parse(req.origin_json)).toMatchObject({taskId:task,runId,turnId:turn.turn_id});
    expect(req.kind).toBe('command_approval');expect(f.tasks.status(task)).toBe('waiting');
    await expect(f.tasks.respond(foreign,req.request_id,req.revision,{decision:'accept'})).rejects.toThrow();
    await expect(f.tasks.respond(task,req.request_id,req.revision+1,{decision:'accept'})).rejects.toThrow(/更新/);
    expect(f.trace().filter(x=>x.event==='approval-result')).toHaveLength(0);
    await f.tasks.respond(task,req.request_id,req.revision,{decision:'decline'});
    await until(()=>f.store.turn(turn.turn_id)?.status==='completed',6000);
    expect(f.trace().filter(x=>x.event==='approval-result')).toMatchObject([{decision:{decision:'decline'}}]);
    expect(f.store.request(req.request_id)?.status).toBe('resolved');
    await expect(f.tasks.respond(task,req.request_id,req.revision,{decision:'accept'})).rejects.toThrow();
    const repeat=f.tasks.enqueueHost(task,'workflow-r2-approval','offline command request','system');
    expect(repeat.duplicate).toBe(true);expect(repeat.turn.turn_id).toBe(turn.turn_id);
    expect(f.trace().filter(x=>x.direction==='in'&&x.method==='turn/start')).toHaveLength(1);
    const accepted=f.tasks.enqueueHost(task,'workflow-r2-accept','another offline request','system');
    await until(()=>f.store.pendingRequests(task).length===1,6000);
    const req2=f.store.request(f.store.pendingRequests(task)[0].requestId)!;
    await f.tasks.respond(task,req2.request_id,req2.revision,{decision:'accept'});
    await until(()=>f.store.turn(accepted.turn.turn_id)?.status==='completed',6000);
    expect(f.trace().filter(x=>x.event==='approval-result').map(x=>x.decision.decision)).toEqual(['decline','accept']);
    expect(f.store.turn(turn.turn_id)?.source_kind).toBe('system');
    await f.runs.closeAll();await until(()=>f.processes.state(identity)==='stopped',6000);
    expect(await f.runs.drainNativeGroup(runId)).toBe(true);
    console.info('M17 fact',JSON.stringify({id:'E01-R2-01',task,turn:turn.turn_id,runId,identity,
      receipt:receipt.turn.turn_id,request:req.request_id,origin:JSON.parse(req.origin_json),duplicateDispatch:repeat.duplicate,
      staleAndForeignRejected:true,actualReplies:['decline','accept'],afterClose:f.processes.ownedGroup(identity)}));
  }finally{await f.clean()}
},20000);
it('E01-R2-02 real protocol strict read-only setting refuses approval request before it reaches host pending state',async()=>{
  const f=setup('readonly');
  try{
    const task=f.create(),opened=await f.runs.open({taskId:task,...f.launch,profileId:'fixture',cwd:f.root,tier:'ask',readOnly:true});
    const receipt=f.store.acceptTurn({taskId:task,clientInputId:'workflow-readonly',text:'offline request',sourceKind:'system'});
    await f.runs.dispatch(opened.runId,receipt.turn.turn_id,{clientInputId:'workflow-readonly',text:'offline request',tier:'ask'});
    await until(()=>f.store.turn(receipt.turn.turn_id)?.status==='completed',6000);
    const msgs=f.trace(),start=msgs.find(x=>x.method==='thread/start');
    expect(start.params).toMatchObject({sandbox:'read-only',approvalPolicy:'never'});
    const decided=msgs.filter(x=>x.event==='approval-result');expect(decided).toHaveLength(1);
    expect(decided[0].error?.message).toMatch(/Read-only role/);
    expect(f.store.pendingRequests(task)).toHaveLength(0);
    expect(f.db.prepare('SELECT count(*) n FROM agent_requests').get()).toEqual({n:0});
    const identity=f.birth(opened.runId);
    await f.runs.closeAll();await until(()=>f.processes.state(identity)==='stopped',6000);
    expect(await f.runs.drainNativeGroup(opened.runId)).toBe(true);
    console.info('M17 fact',JSON.stringify({id:'E01-R2-02',runId:opened.runId,identity,sandbox:start.params.sandbox,policy:start.params.approvalPolicy,reply:decided[0],pending:0,actualSandbox:'not proven by offline peer'}));
  }finally{await f.clean()}
},18000);
it('E03-R2-03 actual peer lost while pending, retires authorization and no duplicate turn; unrelated task remains untouched',async()=>{
  const f=setup('disconnect');
  try{
    const task=f.create(),other=f.create();
    const receipt=f.tasks.enqueueHost(task,'worker-interrupted','offline request in progress','system');
    await until(()=>f.store.pendingRequests(task).length===1,6000);
    const req=f.store.request(f.store.pendingRequests(task)[0].requestId)!,turn=f.store.turn(receipt.turn.turn_id)!;
    const runId=turn.run_id!,identity=f.birth(runId);
    const c=f.children[0];expect(c.pid).toBe(identity.pid);expect(f.processes.state(identity)).toBe('running');
    // Fault injection only into the exact child spawned by this probe.
    expect(c.kill('SIGKILL')).toBe(true);
    await until(()=>f.processes.state(identity)==='stopped'&&f.store.pendingRequests(task).length===0,7000);
    await until(()=>!['accepted','dispatching','started'].includes(f.store.turn(turn.turn_id)!.status),6000);
    const ended=f.store.turn(turn.turn_id)!;
    expect(ended.status).not.toBe('completed');
    expect(f.store.request(req.request_id)?.status).toBe('retired');
    await expect(f.tasks.respond(task,req.request_id,req.revision,{decision:'accept'})).rejects.toThrow();
    const repeat=f.tasks.enqueueHost(task,'worker-interrupted','offline request in progress','system');
    expect(repeat.duplicate).toBe(true);await tick(100);
    expect(f.children).toHaveLength(1);expect(f.store.turns(other)).toHaveLength(0);expect(f.store.turns(task)).toHaveLength(1);
    expect(await f.runs.drainNativeGroup(runId)).toBe(true);
    console.info('M17 fact',JSON.stringify({id:'E03-R2-03',runId,identity,signal:c.signalCode,turnStatus:ended.status,
      requestStatus:f.store.request(req.request_id)?.status,duplicate:repeat.duplicate,childCount:f.children.length,unrelatedTurns:0,group:f.processes.ownedGroup(identity)}));
  }finally{await f.clean()}
},18000);
it('E04-R2-04 actual owned command captures true exit and drains descendants; cancellation is not success',async()=>{
  const f=setup('owned-command');
  try{
    const run=ownedWorkspaceCommand({processes:f.processes,env:()=>f.env});
    const ok=await run(f.root,process.env.M17_NODE!,['-e','console.log("fixture-test-pass")'],5000);
    const fail=await run(f.root,process.env.M17_NODE!,['-e','console.error("fixture-test-fail");process.exitCode=7'],5000);
    const cancel=await run(f.root,process.env.M17_NODE!,['-e','setInterval(()=>{},100)'],1500);
    expect(ok).toMatchObject({code:0,stdout:'fixture-test-pass\n'});
    expect(fail).toMatchObject({code:7,stderr:'fixture-test-fail\n'});
    expect(cancel.code).toBe(-1);expect(cancel.stderr).toMatch(/超时/);
    console.info('M17 fact',JSON.stringify({id:'E04-R2-04',ok,fail,cancel}));
  }finally{await f.clean()}
},20000);
it('E04-R2-05 owned host job does not report success until an observed descendant is stopped',async()=>{
  const f=setup('owned-descendant');
  try{
    const run=ownedWorkspaceCommand({processes:f.processes,env:()=>f.env});
    const marker=join(f.root,'child.pid'),allow=join(f.root,'finish');
    const script=`const fs=require('node:fs');const c=require('node:child_process').spawn(process.execPath,['-e','setInterval(()=>{},100)'],{stdio:'ignore'});c.unref();fs.writeFileSync(process.argv[1],String(c.pid));const t=setInterval(()=>{if(fs.existsSync(process.argv[2])){clearInterval(t);console.log('host-test-complete')}},20);`;
    const executing=run(f.root,process.env.M17_NODE!,['-e',script,marker,allow],7500);
    try{
      await until(()=>existsSync(marker),4000);
      const identity=f.processes.read(Number(readFileSync(marker,'utf8')));
      expect(identity).not.toBeNull();expect(f.processes.state(identity!)).toBe('running');
      const {writeFileSync}=await import('node:fs');writeFileSync(allow,'approved local completion');
      const result=await executing;
      expect(result.code).toBe(0);expect(result.stdout.trim()).toBe('host-test-complete');
      expect(f.processes.state(identity!)).toBe('stopped');
      console.info('M17 fact',JSON.stringify({id:'E04-R2-05',descendant:identity,before:'running',after:f.processes.state(identity!),result}));
    }finally{await executing}
  }finally{await f.clean()}
},15000);
it('E03-R2-06 current orphan recovery primitive presupposes exclusive host identity; another connection cannot itself prove host exit',async()=>{
  const f=setup('recovery-boundary');
  let otherDb:Database.Database|undefined;
  try{
    const task=f.create(),receipt=f.tasks.enqueueHost(task,'owner-bound-recovery','offline pending request','system');
    await until(()=>f.store.pendingRequests(task).length===1,6000);
    const turn=f.store.turn(receipt.turn.turn_id)!,runId=turn.run_id!,identity=f.birth(runId);
    expect(f.processes.state(identity)).toBe('running');
    otherDb=new Database(join(f.root,'ledger.sqlite'));otherDb.pragma('foreign_keys=ON');
    const otherStore=new AgentStore(otherDb);
    // A deliberately premature recovery call on the test database only. This is
    // a primitive precondition observation, not proof that two WillYou apps can launch.
    const orphans=otherStore.recoverOrphanRuns('candidate-second-host-'+randomUUID());
    expect(orphans.map(o=>o.runId)).toContain(runId);
    expect(otherStore.turn(turn.turn_id)?.status).toBe('unknown');
    expect(otherStore.run(runId)?.state).toBe('orphaned');
    expect(f.processes.state(identity)).toBe('running');
    expect(otherStore.pendingRequests(task)).toHaveLength(0);
    console.info('M17 fact',JSON.stringify({id:'E03-R2-06',runId,identity,otherConnectionMark:otherStore.run(runId)?.state,turn:otherStore.turn(turn.turn_id)?.status,
      childAtRecovery:f.processes.state(identity),meaning:'owner gate must precede recoverOrphanRuns; not an actual second App'}));
    await f.runs.closeAll();await until(()=>f.processes.state(identity)==='stopped',6000);
    expect(await f.runs.drainNativeGroup(runId)).toBe(true);
  }finally{otherDb?.close();await f.clean()}
},18000);
