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
  async open(o:DriverOpenOptions){this.options=o; this.nativeId=o.resumeNativeId??randomUUID(); this.events.emit({type:'process',pid:++fakePid});return {nativeId:this.nativeId,confirmed:true,defaultModel:'fixture-model'};}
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
type FixtureOptions={candidate?:boolean, restartQueued?:boolean};
function fixture(label:string,opts:FixtureOptions={}) {
  const dir=realpathSync(mkdtempSync(join(tmpdir(),label+'-'))),root=join(dir,'root'),other=join(dir,'other'),inner=join(root,'inner'),alias=join(root,'alias');
  mkdirSync(root);mkdirSync(other);mkdirSync(inner);symlinkSync(inner,alias);
  const dbFile=join(working,label+'.sqlite');
  let db=new Database(dbFile); db.pragma('foreign_keys=ON'); runBundledMigrations(db);
  let restartRow:any;
  if(opts.restartQueued){
    const s=new AgentStore(db);const q=new DirectoryQueue(s);const t=s.createTask({projectId:null,dirId:null,title:'future-workflow',cwd:root,selection:{driverId:'codex-app-server',profileId:'main',tier:'ask'}});
    const row=q.enter(t,directoryIdentity(root,[root]).identity);db.close();db=new Database(dbFile);db.pragma('foreign_keys=ON');restartRow={row,taskId:t,reopened:new DirectoryQueue(new AgentStore(db)).get(row.queue_id)};
  }
  const store=new AgentStore(db), instances:FixtureDriver[]=[], drain=new Map<string,boolean>(), drainChecks:string[]=[], launchFails=new Set<string>();
  const agent:AgentDriver={id:'codex-app-server',command:'offline-fixture',create:()=>{const inst=new FixtureDriver();instances.push(inst);return inst;}};
  const runs=new AgentRunService({store,drivers:new Map([['codex-app-server',agent]]),processes:{read:p=>({pid:p,startedAt:'fixture-birth'}),state:()=> 'unknown'},host:{instanceId:'fixture-'+label,pid:process.pid,startedAt:null}});
  const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async ({taskId})=>{if(launchFails.has(taskId))throw Error('fixture denied launch before run creation');return {driverId:'codex-app-server',executable:{path:'/private-fixture-no-execution',version:'0.169.0'},env:{},stateRoot:join(dir,'state'),compatibility:{},extraArgs:[]};}});
  const git=new GitWorkspaces({store,home:dir});
  const profile=(id:string)=>({profileId:id,driverId:'codex-app-server' as const, name:id,revision:'r1',available:true,trustedRead:false,models:['fixture-model']});
  const roots=()=>[root,inner,other];
  const co=new DelegationService({store,runs,tasks,git,profile,profiles:()=>[profile('main'),profile('child')],roots,project:()=>({id:'fixture-project',name:'fixture'}),drained:async id=>{drainChecks.push(id);return drain.get(id)??true;}});
  if(opts.candidate){
    // Narrow research adapter: no new production implementation or persisted workflow ownership.
    // The legacy service remains responsible for its own delegates and drain reconciliation.
    // This wrapper must acquire standalone task slots BEFORE legacy admitWrite can discard them.
    const candidate:TaskCoordination=new Proxy(co,{
      get(target,key){ if(key==='beforeDispatch') return async (taskId:string)=>{
        if(target.blocked(taskId))return false;
        const task=store.task(taskId);
        if(!task||task.parent_task_id)return target.beforeDispatch(taskId);
        const identity=directoryIdentity(task.cwd,roots()).identity;
        const q=target.queue.enter(taskId,identity,false);
        if(!target.queue.acquire(q.queue_id))return false;
        return target.beforeDispatch(taskId);
      };
      const value=Reflect.get(target,key,target);
      return typeof value==='function'?value.bind(target):value;
    }});
    tasks.attachCoordination(candidate);
  }
  const create=(title:string,cwd=root)=>tasks.create({projectId:null,dirId:null,cwd,title,profileId:'main',tier:'ask'}).taskId;
  const send=async(id:string,text:string,key=randomUUID())=>tasks.submit(id,{text,clientInputId:key,expectedSelectionRevision:tasks.snapshot(id).selectionRevision});
  const host=(id:string,label:string,key=randomUUID())=>tasks.enqueueHost(id,key,label,'system',true);
  const instFor=(turnId:string)=>instances.find(inst=>inst.turns.some(t=>t.clientInputId===store.turn(turnId)?.client_input_id));
  const started=async(turnId:string)=>{await until(()=>!!instFor(turnId),5000);return instFor(turnId)!};
  const active=(taskId:string)=>co.queue.forTask(taskId);
  let schedule:ScheduleService|undefined;
  const startSchedule=async(taskId:string)=>{schedule=new ScheduleService({agent:{store,runs,tasks,delegations:co} as unknown as import('../src/main/core/agent/wiring').AgentWorkspace,home:dir,userData:dir,profile:()=>({available:true,compatibility:'fixture'}),changed:()=>{}});schedule.start();const plan=await schedule.save({schedule:{type:'interval',zone:'UTC',minutes:60},config:{title:'scheduled-owner',prompt:'scheduled fixture',projectId:null,dirId:null,cwd:root,workspace:'directory',baseRef:null,destination:'existing',boundTask:taskId,profileId:'main',tier:'ask',delegation:false,notifyCompleted:false},grace:60,enabled:false});const claim=schedule.runNow(plan.id,plan.revision,'schedule-fixture-request');if(!('run' in claim))throw Error('schedule claim '+JSON.stringify(claim));await until(()=>!!schedule!.store.run(claim.run.id)?.turnId,5000);return {plan,claim,svc:schedule,run:schedule.store.run(claim.run.id)!};};
  cleanups.push(async()=>{await schedule?.stop();await co.close();for(const id of store.tasksWithQueue())for(const q of store.queuedTurns(id)){try{tasks.cancelQueued(id,q.turn_id);}catch{}};instances.forEach(i=>{i.delayedExit=false;});await runs.closeAll();await tick(50);const integrity=db.pragma('integrity_check');const eventCount=(db.prepare('SELECT count(*) as n FROM agent_events').get() as any).n;writeFileSync(join(working,label+'.cleanup.json'),JSON.stringify({offlineDriverAllClosed:instances.every(i=>i.exited),fixtureInstances:instances.length,integrity,eventCount,dbFile},null,2)+'\n');expect(integrity).toEqual([{integrity_check:'ok'}]);expect(instances.every(i=>i.exited)).toBe(true);db.close();});
  return {db,store,runs,tasks,co,root,inner,alias,other,instances,create,send,host,started,instFor,active,drain,drainChecks,launchFails,restartRow,startSchedule};
}

it('E01-R3-01 production legacy queue does not enroll standalone host input',async()=>{
  const f=fixture('legacy-bypass');
  const parent=f.create('M14 parent');f.co.setMode(parent,true);const first=await f.send(parent,'legacy parent');const parentDriver=await f.started(first.turnId);
  const rec=await f.co.delegate(f.runs.runForTask(parent)!.runId,{requestKey:'legacy-proof-001',profileId:'child',profileRevision:'r1',title:'legacy child',instructions:'offline fixture'});
  parentDriver.finish();const childTurn=f.store.turns(rec.childTaskId)[0];await f.started(childTurn.turn_id);const lease=f.active(rec.childTaskId)!;expect(lease.state).toBe('active');
  const workflow=f.create('standalone-host',f.alias);const queued=f.co.queue.enter(workflow,lease.directory_identity,false);
  expect(f.co.queue.acquire(queued.queue_id)).toBe(false);
  const request=f.host(workflow,'offline workflow-like input','workflow-input-001');await f.started(request.turn.turn_id);
  expect(f.co.queue.get(queued.queue_id)?.state).toBe('canceled');
  expect(f.active(rec.childTaskId)?.state).toBe('active');
  expect(f.runs.runForTask(workflow)).toBeTruthy();
  fact('E01-R3-01','observed-existing-boundary',{legacyChildQueue:lease.queue_id,standaloneQueue:f.co.queue.get(queued.queue_id)?.state,legacyChildActive:f.active(rec.childTaskId)?.state,standaloneNativeDispatch:true,classification:'candidate manual queue row canceled before standalone host input dispatch; ordinary agent does not join M14 shared queue by default'});
});

it('E01-R3-02 narrow admission adapter coordinates actual M14 and M16 contracts, FIFO, unknown drainage, alias and independent root',async()=>{
  const f=fixture('candidate-live', {candidate:true});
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

it('E03-R3-03 actual M14 startup cancels persisting standalone queued rows before adapter can attach',()=>{
  const f=fixture('startup-reconcile',{candidate:true,restartQueued:true});const r=f.restartRow;
  expect(r.reopened.state).toBe('queued');expect(f.co.queue.get(r.row.queue_id)?.state).toBe('canceled');
  fact('E03-R3-03','observed-existing-boundary',{diskBeforeLegacyConstructor:r.reopened.state,afterLegacyConstructor:f.co.queue.get(r.row.queue_id)?.state,scope:'requires durable owner kind and startup preservation/reconciliation redesign'});
});

it('E01-R3-04 pre-run launch rejection leaves candidate slot without bound run',async()=>{
  const f=fixture('prelaunch-leak',{candidate:true});const owner=f.create('launch fails'),waiter=f.create('next waiter');
  f.launchFails.add(owner);const failed=f.host(owner,'fixture rejects launch','launch-fails-key');
  await until(()=>f.store.turn(failed.turn.turn_id)?.status==='failed',5000);
  const q=f.active(owner)!;expect(q.state).toBe('active');expect(q.run_id).toBeNull();expect(f.runs.runForTask(owner)).toBeUndefined();
  const waiting=f.host(waiter,'candidate waiter','after-failed-key');await until(()=>f.active(waiter)?.state==='queued',3000);await tick(100);
  expect(f.instFor(waiting.turn.turn_id)).toBeFalsy();expect(f.active(owner)?.state).toBe('active');
  fact('E01-R3-04','candidate-failure-boundary',{failedTurn:f.store.turn(failed.turn.turn_id)?.status,activeQueue:q.queue_id,boundRun:q.run_id,waiterQueue:f.active(waiter)?.state,reason:'admission before resolveLaunch requires explicit pre-run rollback or retained unknown admission reconciliation; no unsafe release by timer'});
});

it('E03-R3-05 active standalone owner cancellation retains exact slot until drain proof and does not interrupt another root',async()=>{
  const f=fixture('owner-cancel',{candidate:true});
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
