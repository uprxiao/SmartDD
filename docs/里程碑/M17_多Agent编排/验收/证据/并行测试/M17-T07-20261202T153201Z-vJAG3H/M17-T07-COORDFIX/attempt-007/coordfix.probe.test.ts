import Database from 'better-sqlite3';
import { afterEach, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runBundledMigrations } from '../src/main/db/migrations';
import { AgentStore } from '../src/main/core/agent/agent-store';
import { AgentRunService } from '../src/main/core/agent/agent-run-service';
import { AgentTaskService } from '../src/main/core/agent/agent-task-service';
import { DelegationService } from '../src/main/core/agent/delegation-service';
import { GitWorkspaces } from '../src/main/core/agent/git-workspaces';
import { DirectoryQueue, directoryIdentity } from '../src/main/core/agent/directory-queue';
import { Emitter, type AgentDriver, type DriverInstance, type DriverOpenOptions, type TurnInput } from '../src/main/core/agent/driver';
import type { TaskCoordination } from '../src/main/core/agent/task-coordination';
import { until, tick } from '../src/main/core/agent/test-doubles';
import { ScheduleService } from '../src/main/core/schedules/service';

const checks: object[] = [];
const working = process.env.M17_ATTEMPT!;
function fact(id:string, outcome:string, fields:object) { const record={id,outcome,...fields}; checks.push(record); writeFileSync(join(working,'checks.json'), JSON.stringify(checks,null,2)+'\n'); console.log(JSON.stringify(record)); }
if(!working || !realpathSync(working).startsWith(realpathSync(join(tmpdir(),'..'))+'/attempt-')) throw Error('private attempt required');

let fakePid=1200000;
class FixtureDriver implements DriverInstance {
  events=new Emitter(); on=this.events.on.bind(this.events);
  turns:TurnInput[]=[]; nativeId=''; options!:DriverOpenOptions; delayedExit=false; exited=false; interrupts=0; terminal=new Set<string>();
  constructor(readonly driverId='codex-app-server' as const) {}
  async open(o:DriverOpenOptions){this.options=o; this.nativeId=o.resumeNativeId??randomUUID(); this.events.emit({type:'process',pid:++fakePid});if(o.env.FIXTURE_FAIL_AFTER_FORK){this.delayedExit=true;throw Error('fixture refused after process event');}return {nativeId:this.nativeId,confirmed:true,defaultModel:'fixture-model'};}
  async startTurn(t:TurnInput){this.turns.push(t);const id='turn-'+this.turns.length;this.events.emit({type:'turn.started',nativeTurnId:id,clientInputId:t.clientInputId});return {nativeTurnId:id};}
  async injectHistory() {}
  finish(text='fixture-completed'){const id='turn-'+this.turns.length;if(this.terminal.has(id))return;this.terminal.add(id);this.events.emit({type:'item.completed',nativeItemId:id,itemType:'agentMessage',payload:{id,type:'agentMessage',text}});this.events.emit({type:'turn.completed',nativeTurnId:id,status:'completed'});}
  async interrupt(){this.interrupts++;const id='turn-'+this.turns.length;if(this.turns.length&&!this.terminal.has(id)){this.terminal.add(id);this.events.emit({type:'turn.completed',nativeTurnId:id,status:'interrupted'});}}
  async respond() {}
  async steer() {}
  async close(){if(!this.delayedExit)this.exit();}
  exit(){if(this.exited)return;this.exited=true;this.events.emit({type:'exit',code:0,signal:null});}
}

const cleanups:(()=>Promise<void>)[]=[];afterEach(async()=>{for(const close of cleanups.splice(0))await close();});
type FixtureOptions={policy?:'strict'|'conditional', restartQueued?:boolean, restartUnknown?:boolean,reopen?:{dir:string,dbFile:string}};
function fixture(label:string,opts:FixtureOptions={}) {
  const dir=opts.reopen?.dir??realpathSync(mkdtempSync(join(tmpdir(),label+'-'))),root=join(dir,'root'),other=join(dir,'other'),inner=join(root,'inner'),alias=join(root,'alias');
  if(!opts.reopen){mkdirSync(root);mkdirSync(other);mkdirSync(inner);symlinkSync(inner,alias);}
  const dbFile=opts.reopen?.dbFile??join(working,label+'.sqlite');
  let db=new Database(dbFile); db.pragma('foreign_keys=ON'); runBundledMigrations(db);
  let restartRow:any;
  if(opts.restartQueued||opts.restartUnknown){
    const s=new AgentStore(db);const q=new DirectoryQueue(s);const t=s.createTask({projectId:null,dirId:null,title:'future-workflow',cwd:root,selection:{driverId:'codex-app-server',profileId:'main',tier:'ask'}});
    const accepted=s.acceptTurn({taskId:t,clientInputId:'restart-stable-key',text:'durable candidate turn',sourceKind:'system'}); const row=q.enter(t,directoryIdentity(root,[root]).identity);if(opts.restartUnknown)q.acquire(row.queue_id);db.close();db=new Database(dbFile);db.pragma('foreign_keys=ON');restartRow={row,taskId:t,turnId:accepted.turn.turn_id,reopened:new DirectoryQueue(new AgentStore(db)).get(row.queue_id)};
  }
  const store=new AgentStore(db), instances:FixtureDriver[]=[], drain=new Map<string,boolean>(), drainChecks:string[]=[], launchFails=new Set<string>(), launchHolds=new Map<string,Promise<void>>(), forkFails=new Set<string>();
  const agent:AgentDriver={id:'codex-app-server',command:'offline-fixture',create:()=>{const inst=new FixtureDriver();instances.push(inst);return inst;}};
  const runs=new AgentRunService({store,drivers:new Map([['codex-app-server',agent]]),processes:{read:p=>({pid:p,startedAt:'fixture-birth'}),state:()=> 'unknown'},host:{instanceId:'fixture-'+label,pid:process.pid,startedAt:null}});
  const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async ({taskId})=>{await launchHolds.get(taskId);if(launchFails.has(taskId))throw Error('fixture denied launch before run creation');return {driverId:'codex-app-server',executable:{path:'/private-fixture-no-execution',version:'0.169.0'},env:forkFails.has(taskId)?{FIXTURE_FAIL_AFTER_FORK:'1'}:{},stateRoot:join(dir,'state'),compatibility:{},extraArgs:[]};}});
  const git=new GitWorkspaces({store,home:dir});
  const profile=(id:string)=>({profileId:id,driverId:'codex-app-server' as const, name:id,revision:'r1',available:true,trustedRead:false,models:['fixture-model']});
  const roots=()=>[root,inner,other];
  const co=new DelegationService({store,runs,tasks,git,profile,profiles:()=>[profile('main'),profile('child')],roots,project:()=>({id:'fixture-project',name:'fixture'}),drained:async id=>{drainChecks.push(id);return drain.get(id)??true;},
    admissionPolicy:opts.policy??'strict'} as ConstructorParameters<typeof DelegationService>[0]);
  const create=(title:string,cwd=root)=>tasks.create({projectId:null,dirId:null,cwd,title,profileId:'main',tier:'ask'}).taskId;
  const send=async(id:string,text:string,key=randomUUID())=>tasks.submit(id,{text,clientInputId:key,expectedSelectionRevision:tasks.snapshot(id).selectionRevision});
  const host=(id:string,label:string,key=randomUUID())=>tasks.enqueueHost(id,key,label,'system',true);
  const instFor=(turnId:string)=>instances.find(inst=>inst.turns.some(t=>t.clientInputId===store.turn(turnId)?.client_input_id));
  const started=async(turnId:string)=>{await until(()=>!!instFor(turnId),5000);return instFor(turnId)!};
  const active=(taskId:string)=>co.queue.forTask(taskId);
  let schedule:ScheduleService|undefined;
  const startSchedule=async(taskId:string)=>{schedule=new ScheduleService({agent:{store,runs,tasks,delegations:co} as unknown as import('../src/main/core/agent/wiring').AgentWorkspace,home:dir,userData:dir,profile:()=>({available:true,compatibility:'fixture'}),changed:()=>{}});schedule.start();const plan=await schedule.save({schedule:{type:'interval',zone:'UTC',minutes:60},config:{title:'scheduled-owner',prompt:'scheduled fixture',projectId:null,dirId:null,cwd:root,workspace:'directory',baseRef:null,destination:'existing',boundTask:taskId,profileId:'main',tier:'ask',delegation:false,notifyCompleted:false},grace:60,enabled:false});const claim=schedule.runNow(plan.id,plan.revision,'schedule-fixture-request');if(!('run' in claim))throw Error('schedule claim '+JSON.stringify(claim));await until(()=>!!schedule!.store.run(claim.run.id)?.turnId,5000);return {plan,claim,svc:schedule,run:schedule.store.run(claim.run.id)!};};
  let restarted=false;const closeForRestart=async()=>{await schedule?.stop();await co.close();await runs.closeAll();await tick(20);db.close();restarted=true;};
  cleanups.push(async()=>{if(restarted)return;await schedule?.stop();await co.close();for(const id of store.tasksWithQueue())for(const q of store.queuedTurns(id)){try{tasks.cancelQueued(id,q.turn_id);}catch{}};instances.forEach(i=>{i.delayedExit=false;});await runs.closeAll();await tick(50);const integrity=db.pragma('integrity_check');const eventCount=(db.prepare('SELECT count(*) as n FROM agent_events').get() as any).n;writeFileSync(join(working,label+'.cleanup.json'),JSON.stringify({offlineDriverAllClosed:instances.every(i=>i.exited),fixtureInstances:instances.length,integrity,eventCount,dbFile},null,2)+'\n');expect(integrity).toEqual([{integrity_check:'ok'}]);expect(instances.every(i=>i.exited)).toBe(true);db.close();});
  return {db,store,runs,tasks,co,root,inner,alias,other,instances,create,send,host,started,instFor,active,drain,drainChecks,launchFails,launchHolds,forkFails,restartRow,startSchedule,closeForRestart,dir,dbFile};
}

it('F01 strict candidate blocks an ordinary host writer while actual M14 serial child owns the root',async()=>{
  const f=fixture('strict-fifo');
  const parent=f.create('M14 parent');f.co.setMode(parent,true);const first=await f.send(parent,'legacy parent');const parentDriver=await f.started(first.turnId);
  const rec=await f.co.delegate(f.runs.runForTask(parent)!.runId,{requestKey:'legacy-proof-001',profileId:'child',profileRevision:'r1',title:'legacy child',instructions:'offline fixture'});
  parentDriver.finish();const childTurn=f.store.turns(rec.childTaskId)[0];const childDriver=await f.started(childTurn.turn_id);const lease=f.active(rec.childTaskId)!;expect(lease.state).toBe('active');
  const workflow=f.create('standalone-host',f.alias);const request=f.host(workflow,'offline workflow-like input','workflow-input-001');
  await tick(150);
  fact('F01','observed-before-assert',{ordinaryTurn:f.store.turn(request.turn.turn_id)?.status,ordinaryQueue:f.active(workflow)?.state??null,childLease:f.active(rec.childTaskId)?.state,driverDispatched:!!f.instFor(request.turn.turn_id)});
  expect(f.active(workflow)?.state).toBe('queued');expect(f.instFor(request.turn.turn_id)).toBeFalsy();expect(f.active(rec.childTaskId)?.state).toBe('active');
  childDriver.finish();const worker=await f.started(request.turn.turn_id);expect(f.co.queue.get(lease.queue_id)?.state).toBe('released');worker.finish();
});

it('F02 strict unified admission coordinates actual M14 and M16 contracts, FIFO, unknown drainage, alias and independent root',async()=>{
  const f=fixture('candidate-live', {policy:'strict'});
  const parent=f.create('M14 parent');f.co.setMode(parent,true);const first=await f.send(parent,'legacy parent');const parentDriver=await f.started(first.turnId);
  const parentRun=f.runs.runForTask(parent)!.runId;const parentLease=f.active(parent)!;expect(parentLease.state).toBe('active');
  parentDriver.delayedExit=true;f.drain.set(parentRun,false);
  const delegationInput={requestKey:'candidate-delegate-001',profileId:'child',profileRevision:'r1',title:'legacy child',instructions:'offline fixture'};
  const child=await f.co.delegate(parentRun,delegationInput);expect(await f.co.delegate(parentRun,delegationInput)).toEqual(child);
  const childLease=f.active(child.childTaskId)!;expect(childLease.state).toBe('queued');
  const wf=f.create('standalone workflow',f.alias),cancel=f.create('cancel queued',f.inner),scheduled=f.create('M16 scheduled',f.root),other=f.create('independent root',f.other);
  const w=f.host(wf,'candidate workflow fixture','workflow-stable-key');const duplicate=f.host(wf,'candidate workflow fixture','workflow-stable-key');
  expect(duplicate.duplicate).toBe(true);expect(duplicate.turn.turn_id).toBe(w.turn.turn_id);expect(f.store.turns(wf)).toHaveLength(1);
  await until(()=>f.active(wf)?.state==='queued',3000);
  const c=f.host(cancel,'queued cancellation','cancel-stable-key');await until(()=>f.active(cancel)?.state==='queued',3000);const cancelLease=f.active(cancel)!;
  const occurrence=await f.startSchedule(scheduled);await until(()=>f.active(scheduled)?.state==='queued',3000);
  expect(occurrence.run.status).toBe('running');expect(f.store.turn(occurrence.run.turnId!)?.status).toBe('accepted');expect(f.store.scheduledOrigin(occurrence.run.turnId!)?.occurrence_id).toBe(occurrence.run.id);
  expect(f.active(wf)?.directory_identity).toBe(parentLease.directory_identity);expect(f.active(scheduled)?.directory_identity).toBe(parentLease.directory_identity);
  const independent=f.host(other,'other physical root','independent-key');const independentDriver=await f.started(independent.turn.turn_id);
  expect(f.active(other)?.state).toBe('active');expect(f.active(other)?.directory_identity).not.toBe(parentLease.directory_identity);
  fact('E01-R3-02a','candidate-observed',{sameRootFIFO:[childLease.accepted_order,f.active(wf)!.accepted_order,cancelLease.accepted_order,f.active(scheduled)!.accepted_order],duplicateDelegationReceipt:child.delegationId,duplicateHostReceipt:w.turn.turn_id,independentRootDispatched:true,scheduleAcceptedBeforeNativeDispatch:occurrence.run.turnId});
  expect(childLease.accepted_order).toBeLessThan(f.active(wf)!.accepted_order);expect(f.active(wf)!.accepted_order).toBeLessThan(cancelLease.accepted_order);expect(cancelLease.accepted_order).toBeLessThan(f.active(scheduled)!.accepted_order);
  await f.tasks.stop(cancel);f.tasks.cancelQueued(cancel,c.turn.turn_id);expect(f.co.queue.get(cancelLease.queue_id)?.state).toBe('canceled');expect(f.store.turn(c.turn.turn_id)?.status).toBe('canceled');expect(f.instFor(c.turn.turn_id)).toBeFalsy();
  parentDriver.finish();await tick(100);expect(f.active(parent)?.state).toBe('active');expect(f.instFor(f.store.turns(child.childTaskId)[0].turn_id)).toBeFalsy();
  parentDriver.exit();await until(()=>f.drainChecks.includes(parentRun),5000);expect(f.active(parent)?.state).toBe('active');expect(f.active(wf)?.state).toBe('queued');expect(f.active(scheduled)?.state).toBe('queued');
  fact('E03-R3-02b','candidate-observed',{nativeExitReceived:true,drainEvidence:false,ownerRetained:f.active(parent)?.state,waiterRetained:f.active(wf)?.state,queuedCancel:f.co.queue.get(cancelLease.queue_id)?.state,scheduleStillWaiting:true,otherRootUnaffected:!independentDriver.exited});
  f.drain.set(parentRun,true);
  const childTurn=f.store.turns(child.childTaskId)[0];const childDriver=await f.started(childTurn.turn_id);expect(f.active(child.childTaskId)?.state).toBe('active');expect(f.active(wf)?.state).toBe('queued');expect(f.instFor(w.turn.turn_id)).toBeFalsy();
  childDriver.finish('legacy delegated receipt');
  const workflowDriver=await f.started(w.turn.turn_id);expect(f.active(wf)?.state).toBe('active');expect(f.active(scheduled)?.state).toBe('queued');expect(f.instFor(occurrence.run.turnId!)).toBeFalsy();
  workflowDriver.finish('offline workflow step complete');
  const scheduleDriver=await f.started(occurrence.run.turnId!);expect(f.active(scheduled)?.state).toBe('active');
  scheduleDriver.finish('scheduled receipt');await until(()=>occurrence.svc.store.run(occurrence.run.id)?.status==='completed',5000);
  const parentNotification=await (async()=>{await until(()=>f.store.turns(parent).some(t=>t.source_kind==='notification'&&!!f.instFor(t.turn_id)),5000);return f.store.turns(parent).find(t=>t.source_kind==='notification')!})();
  const parentNotificationDriver=await f.started(parentNotification.turn_id);expect(parentNotificationDriver.turns.at(-1)?.text).toContain('结果通知');parentNotificationDriver.finish('legacy parent final');
  independentDriver.finish('independent root completed');
  fact('E08-R3-02c','candidate-observed',{nativeStartOrder:[childTurn.turn_id,w.turn.turn_id,occurrence.run.turnId,parentNotification.turn_id],scheduledFinal:occurrence.svc.store.run(occurrence.run.id)?.status,canceledNeverDispatched:!f.instFor(c.turn.turn_id),legacyParentNotificationSource:parentNotification.source_kind,distinctRootCompleted:f.store.turn(independent.turn.turn_id)?.status});
});

it('F03 strict startup preserves durable nondelegated queue and resumes same accepted turn once',async()=>{
  const f=fixture('startup-reconcile',{policy:'strict',restartQueued:true});const r=f.restartRow;
  fact('F03','observed-before-assert',{before:r.reopened.state,after:f.co.queue.get(r.row.queue_id)?.state,turnStatus:f.store.turn(r.turnId)?.status});
  expect(r.reopened.state).toBe('queued');expect(f.co.queue.get(r.row.queue_id)?.state).toBe('queued');
  const repeated=f.host(r.taskId,'durable candidate turn','restart-stable-key');expect(repeated.duplicate).toBe(true);expect(repeated.turn.turn_id).toBe(r.turnId);
  const driver=await f.started(r.turnId);expect(f.active(r.taskId)?.queue_id).toBe(r.row.queue_id);expect(f.store.turns(r.taskId)).toHaveLength(1);expect(driver.turns).toHaveLength(1);driver.finish();
});

it('F04 failed resolveLaunch is released only by exact live no-start proof, waiter proceeds and receipt is unchanged',async()=>{
  const f=fixture('prelaunch-release',{policy:'strict'});const owner=f.create('launch fails'),waiter=f.create('next waiter');
  f.launchFails.add(owner);const failed=f.host(owner,'fixture rejects launch','launch-fails-key');
  await until(()=>f.store.turn(failed.turn.turn_id)?.status==='failed',5000);await tick(100);
  const q=f.db.prepare('SELECT * FROM agent_directory_queue WHERE task_id=? ORDER BY rowid DESC LIMIT 1').get(owner) as {queue_id:string,state:string,run_id:string|null}|undefined;
  const native=f.db.prepare('SELECT COUNT(*) AS n FROM capability_runs WHERE task_id=?').get(owner) as {n:number};
  fact('F04','observed-before-assert',{failedTurn:f.store.turn(failed.turn.turn_id)?.status,queue:q??null,runRows:native.n,instances:f.instances.length});
  expect(q?.state).toBe('released');expect(q?.run_id).toBeNull();expect(native.n).toBe(0);expect(f.runs.runForTask(owner)).toBeUndefined();
  const repeated=f.host(owner,'fixture rejects launch','launch-fails-key');expect(repeated.duplicate).toBe(true);expect(repeated.turn.turn_id).toBe(failed.turn.turn_id);expect(f.store.turns(owner)).toHaveLength(1);
  const waiting=f.host(waiter,'candidate waiter','after-failed-key');const worker=await f.started(waiting.turn.turn_id);worker.finish();
});

it('F05 unresolved active/no-run claim on restart blocks own and overlapping writers, preserves unknown without redispatch',async()=>{
  const f=fixture('startup-unknown',{policy:'strict',restartUnknown:true});const r=f.restartRow;
  expect(r.reopened.state).toBe('active');expect(r.reopened.run_id).toBeNull();
  const dup=f.host(r.taskId,'durable candidate turn','restart-stable-key');expect(dup.duplicate).toBe(true);
  const overlap=f.create('blocked waiter',f.alias),independent=f.create('other root',f.other);
  const w=f.host(overlap,'waiting','wait-unknown-key'),other=f.host(independent,'safe','other-unknown-key');
  const worker=await f.started(other.turn.turn_id);await tick(100);
  fact('F05','observed-before-assert',{ownerQueue:f.active(r.taskId)?.state,ownerRun:f.active(r.taskId)?.run_id,ownerTurn:f.store.turn(r.turnId)?.status,waiterQueue:f.active(overlap)?.state??null,waiterStarted:!!f.instFor(w.turn.turn_id),ownerStarted:!!f.instFor(r.turnId),otherStarted:true});
  expect(f.active(r.taskId)?.state).toBe('active');expect(f.active(r.taskId)?.run_id).toBeNull();expect(f.instFor(r.turnId)).toBeFalsy();expect(f.active(overlap)?.state).toBe('queued');expect(f.instFor(w.turn.turn_id)).toBeFalsy();worker.finish();
});

it('F06 stopped during exact pre-run launch does not start a process and safely hands off',async()=>{
 const f=fixture('stop-prelaunch',{policy:'strict'}),owner=f.create('stop prelaunch'),waiter=f.create('waiter');
 let release!:()=>void;const hold=new Promise<void>(resolve=>release=resolve);f.launchHolds.set(owner,hold);
 const a=f.host(owner,'stopped before run','prelaunch-stop-key');await until(()=>f.active(owner)?.state==='active'&&f.tasks.isDispatching(owner),3000);
 const q=f.active(owner)!;const waiting=f.host(waiter,'wait','prelaunch-wait-key');await until(()=>f.active(waiter)?.state==='queued',3000);
 await f.tasks.stop(owner);release();const worker=await f.started(waiting.turn.turn_id);
 expect(f.co.queue.get(q.queue_id)?.state).toBe('released');expect(f.instFor(a.turn.turn_id)).toBeFalsy();expect(f.store.turn(a.turn.turn_id)?.status).toBe('accepted');expect(f.active(waiter)?.state).toBe('active');worker.finish();
 fact('F06','precise-prelaunch-stop',{priorQueue:f.co.queue.get(q.queue_id)?.state,originalTurn:f.store.turn(a.turn.turn_id)?.status,originalNative:false,nextStarted:true});
});

it('F07 post-fork failure cannot use no-start release, exact actual run retained until separate drain receipt',async()=>{
 const f=fixture('postfork-failure',{policy:'strict'}),owner=f.create('fork fails'),waiter=f.create('waiter');
 f.forkFails.add(owner);const a=f.host(owner,'fork failure','fork-fail-key');
 await until(()=>f.instances.length===1&&!!f.active(owner)?.run_id,3000);
 const q=f.active(owner)!;const runId=q.run_id!;f.drain.set(runId,false);
 const b=f.host(waiter,'waiting','after-fork-key');await until(()=>f.active(waiter)?.state==='queued',3000);
 expect(q.run_id).toBeTruthy();expect(f.instFor(b.turn.turn_id)).toBeFalsy();
 f.instances[0].exit();await until(()=>f.drainChecks.includes(runId),6000);
 expect(f.co.queue.get(q.queue_id)?.state).toBe('active');expect(f.instFor(b.turn.turn_id)).toBeFalsy();f.drain.set(runId,true);
 const worker=await f.started(b.turn.turn_id);expect(f.co.queue.get(q.queue_id)?.state).toBe('released');worker.finish();
 fact('F07','postfork-retained',{boundRun:runId,originalTurn:f.store.turn(a.turn.turn_id)?.status,nextStarted:true,drainChecks:f.drainChecks.filter(x=>x===runId).length});
});

it('F08 active standalone owner cancellation retains exact slot until drain proof and does not interrupt another root',async()=>{
  const f=fixture('owner-cancel',{policy:'strict'});
  const owner=f.create('candidate active owner'),waiter=f.create('same root waiter',f.alias),independent=f.create('parallel other root',f.other);
  const a=f.host(owner,'active owner','stop-owner-key'),aDriver=await f.started(a.turn.turn_id),run=f.runs.runForTask(owner)!.runId,lease=f.active(owner)!;
  const b=f.host(waiter,'after owner','next-writer-key');await until(()=>f.active(waiter)?.state==='queued',3000);
  const c=f.host(independent,'independent owner','other-writer-key'),cDriver=await f.started(c.turn.turn_id);
  f.drain.set(run,false);aDriver.delayedExit=true;
  await f.tasks.stop(owner,false,run);await until(()=>f.store.turn(a.turn.turn_id)?.status==='interrupted',5000);
  expect(aDriver.interrupts).toBe(1);expect(cDriver.interrupts).toBe(0);expect(f.active(owner)?.state).toBe('active');expect(f.instFor(b.turn.turn_id)).toBeUndefined();
  aDriver.exit();await until(()=>f.drainChecks.includes(run),5000);expect(f.active(owner)?.state).toBe('active');expect(f.active(waiter)?.state).toBe('queued');expect(f.instFor(b.turn.turn_id)).toBeUndefined();
  f.drain.set(run,true);const bDriver=await f.started(b.turn.turn_id);expect(f.co.queue.get(lease.queue_id)?.state).toBe('released');expect(f.active(waiter)?.state).toBe('active');expect(cDriver.interrupts).toBe(0);expect(f.store.turn(c.turn.turn_id)?.status).toBe('started');
  bDriver.finish();cDriver.finish();
  fact('E03-R3-05','candidate-observed',{exactOwnerRun:run,ownerTurn:f.store.turn(a.turn.turn_id)?.status,ownerInterrupts:aDriver.interrupts,releaseAfterDrainProof:f.co.queue.get(lease.queue_id)?.state,waiterDispatched:true,otherRootInterrupts:cDriver.interrupts});
});

function shared(f:ReturnType<typeof fixture>,taskId?:string) {
 return f.db.prepare(`SELECT owner_id,task_id,directory_identity,run_id,state FROM agent_candidate_shared_owners WHERE state='held'${taskId?' AND task_id=?':''} ORDER BY rowid`).all(...(taskId?[taskId]:[])) as {owner_id:string;task_id:string;directory_identity:string;run_id:string|null;state:string}[];
}
it('C01 conditional preserves ordinary same-root overlap then freezes new same-root/M16 behind workflow and waits for every prior owner',async()=>{
 const f=fixture('conditional-boundary',{policy:'conditional'}),a=f.create('legacy1',f.root),b=f.create('legacy2',f.alias),wf=f.create('M17 host',f.inner),later=f.create('new ordinary',f.alias),scheduled=f.create('M16',f.root),other=f.create('different root',f.other);
 const ar=f.host(a,'legacy one','legacy-shared-01'),br=f.host(b,'legacy two','legacy-shared-02');
 const ad=await f.started(ar.turn.turn_id),bd=await f.started(br.turn.turn_id);const aid=f.runs.runForTask(a)!.runId,bid=f.runs.runForTask(b)!.runId;
 expect(f.runs.busy(aid)&&f.runs.busy(bid)).toBe(true);expect(f.co.queue.forTask(a)).toBeUndefined();expect(f.co.queue.forTask(b)).toBeUndefined();
 expect(shared(f).map(o=>o.run_id).sort()).toEqual([aid,bid].sort());
 const r=f.co.acceptCandidateWorkflow(wf,'workflow-owner-key','frozen M17');const duplicate=f.co.acceptCandidateWorkflow(wf,'workflow-owner-key','frozen M17');
 expect(duplicate.duplicate).toBe(true);expect(duplicate.turn.turn_id).toBe(r.turn.turn_id);expect(()=>f.co.acceptCandidateWorkflow(wf,'workflow-owner-key','changed')).toThrow('mismatch');
 const wq=f.active(wf)!;expect(wq.state).toBe('queued');
 const late=f.host(later,'must wait','legacy-new-key');const occurs=await f.startSchedule(scheduled);await until(()=>f.active(later)?.state==='queued'&&f.active(scheduled)?.state==='queued',3000);
 const independent=f.host(other,'other physical root','other-root-key'),od=await f.started(independent.turn.turn_id);
 expect(f.instFor(r.turn.turn_id)).toBeFalsy();expect(f.instFor(late.turn.turn_id)).toBeFalsy();expect(f.instFor(occurs.run.turnId!)).toBeFalsy();
 expect(shared(f).map(o=>o.task_id).sort()).toEqual([a,b,other].sort());
 f.drain.set(aid,false);f.drain.set(bid,false);ad.delayedExit=true;bd.delayedExit=true;
 ad.finish();ad.exit();await until(()=>f.drainChecks.includes(aid),5000);
 expect(shared(f,a)).toHaveLength(1);expect(f.instFor(r.turn.turn_id)).toBeFalsy();
 f.drain.set(aid,true);await until(()=>shared(f,a).length===0,3000);
 expect(shared(f,b)).toHaveLength(1);expect(f.instFor(r.turn.turn_id)).toBeFalsy();
 bd.finish();bd.exit();await until(()=>f.drainChecks.includes(bid),5000);
 expect(shared(f,b)).toHaveLength(1);expect(f.instFor(r.turn.turn_id)).toBeFalsy();
 fact('C01a','old-concurrency-and-exact-fence',{actualOldOwners:[aid,bid],oldNativeOverlap:true,orderedQueue:[wq.accepted_order,f.active(later)!.accepted_order,f.active(scheduled)!.accepted_order],oneOldDrainedOtherRetained:true,workflowNotNative:true,newWriterNotNative:true,independentRootNative:true,duplicateSameReceipt:duplicate.turn.turn_id===r.turn.turn_id});
 f.drain.set(bid,true);const wd=await f.started(r.turn.turn_id);expect(shared(f).map(x=>x.task_id)).toEqual([other]);expect(f.active(wf)?.state).toBe('active');expect(f.instFor(late.turn.turn_id)).toBeFalsy();expect(f.instFor(occurs.run.turnId!)).toBeFalsy();
 wd.finish();const ld=await f.started(late.turn.turn_id);ld.finish();const sd=await f.started(occurs.run.turnId!);sd.finish();await until(()=>occurs.svc.store.run(occurs.run.id)?.status==='completed',5000);od.finish();
 fact('C01b','exclusive-tail-handoff',{oldBothDrained:true,workflowNativeStarted:true,nativeOrder:[r.turn.turn_id,late.turn.turn_id,occurs.run.turnId],scheduleCompleted:occurs.svc.store.run(occurs.run.id)?.status,workflowReceiptCount:f.store.turns(wf).length,otherStillOwned:!!f.runs.runForTask(other)});
});

it.each([false,true])('C02 conditional claim arriving during an existing pre-run legacy admission waits (reject launch=%s)',async(reject)=>{
 const f=fixture('conditional-prestart-'+reject,{policy:'conditional'}),a=f.create('existing pre-run writer'),wf=f.create('M17 claim'),later=f.create('new legacy writer');
 let release!:()=>void;f.launchHolds.set(a,new Promise<void>(r=>release=r));if(reject)f.launchFails.add(a);
 const ar=f.host(a,'prior accepted','prior-prestart-key');await until(()=>shared(f,a)[0]?.run_id===null&&f.tasks.isDispatching(a),3000);
 const old=shared(f,a)[0];const w=f.co.acceptCandidateWorkflow(wf,'conditional-prestart-wf','workflow fixture');
 const lr=f.host(later,'new writer','conditional-new-key');await until(()=>f.active(later)?.state==='queued',3000);
 expect(f.active(wf)?.state).toBe('queued');expect(f.instFor(w.turn.turn_id)).toBeFalsy();expect(f.instFor(lr.turn.turn_id)).toBeFalsy();expect(shared(f,a)[0].owner_id).toBe(old.owner_id);
 release();
 if(reject){await until(()=>f.store.turn(ar.turn.turn_id)?.status==='failed',5000);expect(f.instFor(ar.turn.turn_id)).toBeFalsy();}
 else {const d=await f.started(ar.turn.turn_id);expect(shared(f,a)[0].run_id).toBe(f.runs.runForTask(a)!.runId);expect(f.instFor(w.turn.turn_id)).toBeFalsy();d.finish();}
 const wd=await f.started(w.turn.turn_id);expect(shared(f,a)).toHaveLength(0);expect(f.active(wf)?.state).toBe('active');expect(f.instFor(lr.turn.turn_id)).toBeFalsy();
 wd.finish();const ld=await f.started(lr.turn.turn_id);ld.finish();
 fact('C02-'+reject,'pre-run-holder-fenced',{admissionBeforeRun:old.run_id===null,workflowWaited:true,oldNativeStarted:!reject,oldTurn:f.store.turn(ar.turn.turn_id)?.status,oldLedgerState:(f.db.prepare('SELECT state FROM agent_candidate_shared_owners WHERE owner_id=?').get(old.owner_id) as any).state,workflowThenNext:true});
});

it('C03 conditional M14 serial child queued before an M17 claim retains FIFO and real M16 follows',async()=>{
 const f=fixture('conditional-m14-m16',{policy:'conditional'}),parent=f.create('old parent'),wf=f.create('M17 owner'),scheduled=f.create('M16');
 f.co.setMode(parent,true);const pr=f.host(parent,'parent input','old-parent-key'),pd=await f.started(pr.turn.turn_id);
 const rec=await f.co.delegate(f.runs.runForTask(parent)!.runId,{requestKey:'old-child-key',profileId:'child',profileRevision:'r1',title:'child',instructions:'fixture'});
 const cq=f.active(rec.childTaskId)!;expect(cq.state).toBe('queued');expect(shared(f,parent)).toHaveLength(1);
 const wr=f.co.acceptCandidateWorkflow(wf,'conditional-fifo-work','workflow');const occurrence=await f.startSchedule(scheduled);
 await until(()=>f.active(scheduled)?.state==='queued',3000);
 expect(cq.accepted_order).toBeLessThan(f.active(wf)!.accepted_order);
 expect(f.active(wf)!.accepted_order).toBeLessThan(f.active(scheduled)!.accepted_order);expect(f.instFor(wr.turn.turn_id)).toBeFalsy();
 pd.finish();await until(()=>!!f.store.turns(rec.childTaskId)[0],5000);const ct=f.store.turns(rec.childTaskId)[0];const cd=await f.started(ct.turn_id);expect(f.instFor(wr.turn.turn_id)).toBeFalsy();cd.finish();
 const wd=await f.started(wr.turn.turn_id);wd.finish();const sd=await f.started(occurrence.run.turnId!);sd.finish();
 await until(()=>occurrence.svc.store.run(occurrence.run.id)?.status==='completed',5000);
 await until(()=>f.store.turns(parent).some(t=>t.source_kind==='notification'&&!!f.instFor(t.turn_id)),5000);
 const notice=f.store.turns(parent).find(t=>t.source_kind==='notification')!;const nd=await f.started(notice.turn_id);nd.finish();
 fact('C03','legacy-and-workflow-conditional-fifo',{nativeOrder:[ct.turn_id,wr.turn.turn_id,occurrence.run.turnId,notice.turn_id],scheduleCompleted:occurrence.svc.store.run(occurrence.run.id)?.status,parentNotification:notice.source_kind});
});

it('C04 conditional SQLite reopen preserves real pre-run shared owner and workflow claim; unknown never redispatches',async()=>{
 const prior=fixture('conditional-recovery',{policy:'conditional'}),owner=prior.create('prior shared owner'),wf=prior.create('pending workflow claim');
 const a=prior.store.acceptTurn({taskId:owner,clientInputId:'restart-shared-key',text:'accepted before native',sourceKind:'system'});
 expect(await prior.co.beforeDispatch(owner)).toBe(true);const held=shared(prior,owner)[0];expect(held.run_id).toBeNull();
 const w=prior.co.acceptCandidateWorkflow(wf,'restart-workflow-key','durable workflow');const wq=prior.active(wf)!;
 await tick(80);expect(prior.instances).toHaveLength(0);expect(wq.state).toBe('queued');
 await prior.closeForRestart();
 const next=fixture('conditional-recovery-after',{policy:'conditional',reopen:{dir:prior.dir,dbFile:prior.dbFile}});
 expect(shared(next,owner)[0]).toMatchObject({owner_id:held.owner_id,run_id:null,state:'held'});
 expect(next.active(wf)?.queue_id).toBe(wq.queue_id);expect(next.active(wf)?.state).toBe('queued');
 const dup=next.co.acceptCandidateWorkflow(wf,'restart-workflow-key','durable workflow');expect(dup.duplicate).toBe(true);expect(dup.turn.turn_id).toBe(w.turn.turn_id);
 const du=next.host(owner,'accepted before native','restart-shared-key');expect(du.duplicate).toBe(true);expect(du.turn.turn_id).toBe(a.turn.turn_id);
 const later=next.create('after restart same root',next.alias),other=next.create('new unrelated root',next.other);
 const l=next.host(later,'queue','restart-later-key'),o=next.host(other,'parallel','restart-other-key');const od=await next.started(o.turn.turn_id);
 await until(()=>next.active(later)?.state==='queued',3000);await tick(100);
 expect(next.instFor(a.turn.turn_id)).toBeFalsy();expect(next.instFor(w.turn.turn_id)).toBeFalsy();expect(next.instFor(l.turn.turn_id)).toBeFalsy();
 expect(shared(next,owner)[0].run_id).toBeNull();expect(next.store.turns(wf)).toHaveLength(1);expect(next.store.turns(owner)).toHaveLength(1);od.finish();
 fact('C04','persisted-unknown-and-claim',{sameUnboundOwner:shared(next,owner)[0].owner_id===held.owner_id,ownerRun:null,workflowOriginalQueue:next.active(wf)?.queue_id===wq.queue_id,workflowReceiptCount:next.store.turns(wf).length,unknownOwnerNotNative:true,laterNotNative:true,otherRootNative:true});
});
