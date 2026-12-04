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

import { existsSync, readFileSync } from 'node:fs';
import { AgentManualTerminals } from '../src/main/core/agent/manual-terminal';
import { PtyManager } from '../src/main/pty-manager';
import { runWorkspaceCommand } from '../src/main/core/agent/git-workspaces';

it('W01 business admission: two leases before workflow, late business FIFO, unrelated root, idempotent release', async()=>{
 const f=fixture('business-order',{policy:'conditional'});
 const a=f.create('ordinary-business'), b=f.create('late-business'), w=f.create('workflow'), other=f.create('other-root',f.other);
 const signal=new AbortController(), lease1=await f.co.acquireBusiness(a,signal.signal),lease2=await f.co.acquireBusiness(a,signal.signal);
 const shared=()=>f.db.prepare('SELECT owner_id,state,run_id FROM agent_candidate_shared_owners WHERE task_id=? ORDER BY rowid').all(a);
 const accepted=f.co.acceptCandidateWorkflow(w,'workflow-business-1','offline workflow');
 let acquiredLate=false;const late=f.co.acquireBusiness(b,signal.signal).then(release=>{acquiredLate=true;return release});
 const outside=await f.co.acquireBusiness(other,signal.signal);outside();
 try{
  await until(()=>f.active(b)?.state==='queued',5000);
  expect(f.active(w)?.state).toBe('queued');expect(acquiredLate).toBe(false);expect(f.co.businessBusy(a)).toBe(true);expect(shared()).toEqual([expect.objectContaining({state:'held',run_id:null})]);
  lease1();lease1();await tick(150);
  expect(f.co.businessBusy(a)).toBe(true);expect(f.active(w)?.state).toBe('queued');expect(acquiredLate).toBe(false);
  const firstRelease={busy:f.co.businessBusy(a),shared:shared(),workflow:f.active(w)?.state,late:acquiredLate};
  lease2();
  const work=await f.started(accepted.turn.turn_id);
  expect(shared()).toEqual([expect.objectContaining({state:'released',run_id:null})]);
  expect(f.active(w)?.state).toBe('active');expect(acquiredLate).toBe(false);
  work.finish();const releaseLate=await late;const lateId=f.active(b)!.queue_id;expect(f.active(b)?.state).toBe('active');
  releaseLate();releaseLate();expect(f.co.queue.get(lateId)?.state).toBe('released');
  fact('W01','passed',{firstRelease,finalShared:shared(),lateQueue:f.co.queue.get(lateId)?.state,otherBusinessAdmitted:true,lateAcquiredAfterWorkflow:true});
 }finally{signal.abort();lease1();lease2();await late.then(release=>release(),()=>{});}
});

it('W02 recovered unbound business owner preserves uncertainty after simulated restart',async()=>{
 const f=fixture('business-unknown',{policy:'conditional'});
 const a=f.create('prior-business'),w=f.create('workflow'),other=f.create('other',f.other);
 const control=new AbortController();await f.co.acquireBusiness(a,control.signal);
 const claim=f.co.acceptCandidateWorkflow(w,'workflow-business-2','offline workflow');
 expect(f.active(w)?.state).toBe('queued');
 await f.closeForRestart();
 const g=fixture('business-unknown-reopened',{policy:'conditional',reopen:{dir:f.dir,dbFile:f.dbFile}});
 await tick(150);
 let reassigned=false;const cancel=new AbortController();
 const waiting=g.co.acquireBusiness(a,cancel.signal).then(release=>{reassigned=true;release()},()=>{});
 try {
  const outside=await g.co.acquireBusiness(other,new AbortController().signal);outside();
  await tick(150);
  const row=g.db.prepare("SELECT state,run_id FROM agent_candidate_shared_owners WHERE task_id=?").get(a);
  fact('W02','observed-before-assert',{priorOwner:row,reassigned,workflowState:g.active(w)?.state,workflowStarted:!!g.instFor(claim.turn.turn_id),unrelatedAdmission:true});
  expect(row).toEqual({state:'held',run_id:null});expect(reassigned).toBe(false);expect(g.active(w)?.state).toBe('queued');expect(g.instFor(claim.turn.turn_id)).toBeFalsy();
 }finally{cancel.abort();await waiting;}
});

it('W03 manual terminal service: existing legitimate task shell has a separate lifecycle, no candidate ownership receipt',async()=>{
 const f=fixture('manual-shell',{policy:'conditional'}),task=f.create('manual'),w=f.create('workflow');
 const ptys=new PtyManager(),terminals=new AgentManualTerminals({ptys,taskCwd:id=>{f.tasks.assertWritable(id);return f.store.task(id)!.cwd;},baseEnv:()=>({HOME:f.dir,ZDOTDIR:f.dir,PATH:'/usr/bin:/bin',SHELL:'/bin/zsh',USER:'fixture'})});
 let ptyId='';try{
  ptyId=terminals.open(task).ptyId;
  const pid=ptys.nativePid(ptyId);expect(pid).toBeGreaterThan(0);
  // A fixed benign command executed only in a fresh isolated test directory.
  const marker=join(f.root,'manual-fixture.txt');expect(existsSync(marker)).toBe(false);
  ptys.writeControlled(ptyId,"printf 'private fixture\\n' > manual-fixture.txt\n");
  await until(()=>existsSync(marker),5000);expect(readFileSync(marker,'utf8')).toBe('private fixture\n');
  const owners=f.db.prepare('SELECT state FROM agent_candidate_shared_owners WHERE task_id=?').all(task);
  const a=f.co.acceptCandidateWorkflow(w,'workflow-shell-1','offline workflow');
  const drv=await f.started(a.turn.turn_id);
  fact('W03','unsupported-manual-terminal-lifecycle',{manualPid:pid,manualLive:ptys.has(ptyId),fixtureFileVerified:true,manualOwnerCount:owners.length,workflowState:f.active(w)?.state});
  expect(ptys.has(ptyId)).toBe(true);expect(owners).toEqual([]);expect(f.active(w)?.state).toBe('active');
  // No concurrent write or exploit: close the independently tracked shell then finish the offline turn.
  terminals.close(task);await until(()=>!ptys.has(ptyId),5000);drv.finish();
 }finally{terminals.closeAll();if(ptyId&&ptys.has(ptyId)){ptys.kill(ptyId);await until(()=>!ptys.has(ptyId),5000);}}
});

it('W04 Git preparation service: actual isolated worktree effect completed, pending preparation receipt is not in candidate ownership ledger', async()=>{
 const f=fixture('git-prepare',{policy:'conditional'}),parent=f.create('parent'),child=f.create('child'),w=f.create('workflow');
 const git=(...args:string[])=>runWorkspaceCommand(f.root,'git',args);
 for(const args of [['init','-q','-b','main'],['config','user.email','fixture@example.invalid'],['config','user.name','Private Fixture']]){
  const r=await git(...args);expect(r.code,r.stderr).toBe(0);
 }
 writeFileSync(join(f.root,'base.txt'),'local fixture\n');
 for(const args of [['add','base.txt'],['commit','-qm','local fixture']]){const r=await git(...args);expect(r.code,r.stderr).toBe(0);}
 let effectDone=false,path='',resume!:()=>void;
 const barrier=new Promise<void>(resolve=>{resume=resolve});
 const service=new GitWorkspaces({store:f.store,home:f.dir,command:async(cwd,command,args,timeout,options)=>{
  expect(command).toBe('git'); // no dependency installs/network
  const r=await runWorkspaceCommand(cwd,command,args,timeout,options);
  if(args[0]==='worktree'&&args[1]==='add'){
   expect(r.code,r.stderr).toBe(0);path=args.at(-2)!;effectDone=true;await barrier;
  }
  return r;
 }});
 const preparation=service.create({parentTaskId:parent,childTaskId:child,cwd:f.root,title:'fixture-preparation',projectId:'fixture',projectName:'fixture'});
 try {
  await until(()=>effectDone,5000);
  expect(existsSync(join(path,'base.txt'))).toBe(true);
  expect(service.workspace(child)?.state).toBe('preparing');
  const a=f.co.acceptCandidateWorkflow(w,'workflow-git-01','offline workflow');
  const drv=await f.started(a.turn.turn_id);
  const owned=f.db.prepare('SELECT state FROM agent_candidate_shared_owners WHERE task_id IN (?,?)').all(parent,child);
  fact('W04','unsupported-direct-Git-preparation-receipt',{effectCompleted:effectDone,prepState:service.workspace(child)?.state,workflowState:f.active(w)?.state,ownerCount:owned.length,worktreeFileVerified:true,barrier:'after actual private Git write completed, before preparation receipt'});
  expect(owned).toEqual([]);expect(service.workspace(child)?.state).toBe('preparing');expect(f.active(w)?.state).toBe('active');
  drv.finish();resume();const created=await preparation;expect(created?.workspace.state).toBe('ready');expect(JSON.parse(created!.workspace.deps_result!).state).toBe('skipped');
 }finally {resume(); await preparation;}
});
