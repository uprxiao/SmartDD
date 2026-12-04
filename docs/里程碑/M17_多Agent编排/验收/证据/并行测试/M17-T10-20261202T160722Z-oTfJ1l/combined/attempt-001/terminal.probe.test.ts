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


import { MacProcessIdentityReader, type ProcessIdentity } from '../src/main/core/applications/process-identity';
import { resolve } from 'node:path';

function actualTerminalHarness(f:ReturnType<typeof fixture>,opts:{groupOnly?:boolean;failSpawn?:boolean;unconfirmedBirth?:boolean}={}){
 const ptys=new PtyManager(),reader=new MacProcessIdentityReader(resolve('out/native/willyou-process-identity'));
 const unknown=new Set<number>(),spawnFacts:object[]=[],pids:ProcessIdentity[]=[],native=new Map<string,ProcessIdentity>();
 let beforeFork:()=>void=()=>{};
 const spawn=ptys.spawnInteractiveShell.bind(ptys);
 ptys.spawnInteractiveShell=(options)=>{
  beforeFork();
  if(opts.failSpawn)throw Error('controlled fixture spawn exception, no actual fork');
  return spawn(options);
 };
 const processes={read:(p:number)=>opts.unconfirmedBirth?null:reader.read(p),state:(p:ProcessIdentity)=>reader.state(p),ownedGroup:(p:ProcessIdentity)=>unknown.has(p.pid)?null:reader.ownedGroup(p)};
 const admission=f.co.candidateTerminalAdmission({roots:()=>[f.root,f.inner,f.other],native:ptys,processes,fixtureGroupOnly:opts.groupOnly??true});
 const env=()=>({HOME:f.dir,ZDOTDIR:f.dir,PATH:'/usr/bin:/bin',SHELL:'/bin/zsh',USER:'fixture'});
 const terminals=new AgentManualTerminals({ptys,taskCwd:id=>{f.tasks.assertWritable(id);return f.store.task(id)!.cwd;},baseEnv:env,admission});
 const open=(key:string,cwd?:string)=>{
  beforeFork=()=>{const row=admission.byKey(key);expect(row).toMatchObject({state:'preparing',pty_id:null,pid:null});spawnFacts.push({key,owner:row!.owner_id,preFork:true});};
  const result=cwd?terminals.openAt(key,cwd):terminals.open(key);
  const id=reader.read(ptys.nativePid(result.ptyId)!);expect(id).not.toBeNull();
  pids.push(id!);native.set(result.ptyId,id!);
  return {ptyId:result.ptyId,identity:id!,owner:admission.byKey(key)!};
 };
 const close=async(key:string,handle:{ptyId:string;identity:ProcessIdentity;owner:{owner_id:string}})=>{
  terminals.close(key,handle.ptyId);await until(()=>!ptys.has(handle.ptyId),5000);
  await until(()=>reader.state(handle.identity)==='stopped',5000);
  const group=reader.ownedGroup(handle.identity);
  return {group,row:admission.get(handle.owner.owner_id)};
 };
 const finish=async()=>{terminals.closeAll();for(const id of native.keys())if(ptys.has(id)){ptys.kill(id);await until(()=>!ptys.has(id),5000);}
   const identities=pids.map(id=>({id,state:reader.state(id),group:reader.ownedGroup(id)}));
   writeFileSync(join(working,'terminal-native-'+f.dbFile.split('/').at(-1)+'.cleanup.json'),JSON.stringify({identities,spawnFacts},null,2)+'\n');
   expect(identities.every(x=>x.state==='stopped'&&x.group?.state==='stopped'&&x.group.processes.length===0)).toBe(true);};
 return {ptys,reader,unknown,admission,terminals,open,close,finish,spawnFacts};
}

it('T01 task/home owners registered before native fork; M17 waits for both, later same-root writes wait, other root proceeds',async()=>{
 const f=fixture('terminal-fifo',{policy:'conditional'}),a=f.create('ordinary task'),w=f.create('candidate workflow'),late=f.create('late writer'),other=f.create('other',f.other),h=actualTerminalHarness(f);
 const home='home-shell-fixture',newHome='home-shell-new',otherHome='home-shell-other';
 try{
  const t=h.open(a),s=h.open(home,f.alias);
  for(const x of [t,s]){expect(x.owner).toMatchObject({state:'held',pty_id:x.ptyId,pid:x.identity.pid,birth:x.identity.startedAt,group_bound:1});expect(h.reader.ownedGroup(x.identity)?.state).toBe('running');}
  expect(h.terminals.open(a).ptyId).toBe(t.ptyId);expect(h.spawnFacts).toHaveLength(2);
  h.ptys.writeControlled(t.ptyId,"printf 'manual-fixture\\n' > manual.txt\n");
  await until(()=>existsSync(join(f.root,'manual.txt')),5000);
  const claim=f.co.acceptCandidateWorkflow(w,'terminal-wf-claim','offline workflow');
  const lateTurn=f.host(late,'later ordinary','terminal-late-turn');
  await until(()=>f.active(late)?.state==='queued',5000);
  expect(f.active(w)?.state).toBe('queued');expect(f.instFor(claim.turn.turn_id)).toBeFalsy();
  expect(()=>h.open(newHome,f.inner)).toThrow('尚未取得写入资格');
  expect(h.admission.byKey(newHome)).toBeUndefined();expect(h.ptys.has(t.ptyId)&&h.ptys.has(s.ptyId)).toBe(true);
  const independent=h.open(otherHome,f.other),o=f.host(other,'unrelated','terminal-other');
  const outside=await f.started(o.turn.turn_id);outside.finish();expect(h.ptys.has(independent.ptyId)).toBe(true);
  const first=await h.close(a,t);expect(first.group).toEqual({state:'stopped',processes:[]});
  await until(()=>h.admission.get(t.owner.owner_id)?.state==='released'||h.admission.reconcile(t.owner.owner_id),5000);
  expect(f.active(w)?.state).toBe('queued');expect(h.ptys.has(s.ptyId)).toBe(true);
  h.unknown.add(s.identity.pid);const second=await h.close(home,s);
  expect(second.group).toEqual({state:'stopped',processes:[]});expect(h.admission.get(s.owner.owner_id)).toMatchObject({state:'unknown',exit_seen:1});
  await tick(150);expect(f.active(w)?.state).toBe('queued');expect(f.instFor(lateTurn.turn.turn_id)).toBeFalsy();
  const retained=h.admission.get(s.owner.owner_id);
  h.unknown.delete(s.identity.pid);expect(h.admission.reconcile(s.owner.owner_id)).toBe(true);
  expect(h.admission.reconcile(s.owner.owner_id)).toBe(false);
  const workflow=await f.started(claim.turn.turn_id);
  expect(f.active(w)?.state).toBe('active');expect(f.instFor(lateTurn.turn.turn_id)).toBeFalsy();
  expect(()=>h.open(newHome,f.inner)).toThrow('尚未取得写入资格');
  workflow.finish();const next=await f.started(lateTurn.turn.turn_id);next.finish();
  fact('T01','passed',{preFork:h.spawnFacts,taskOwner:t.owner,homeOwner:s.owner,manualUnknownRetained:retained,exactGroupFirst:first.group,exactGroupAfterUnknown:second.group,laterOrdinaryAfterWorkflow:true,unrelatedTerminalAndTurn:true,rootShellNotSilentlyKilled:true});
 }finally{await h.finish();}
});

it('T02 exact old generation and duplicate close cannot retire successor terminal',async()=>{
 const f=fixture('terminal-generation',{policy:'conditional'}),a=f.create('ordinary'),h=actualTerminalHarness(f);
 try{
  const first=h.open(a);
  await h.close(a,first);await until(()=>h.admission.get(first.owner.owner_id)?.state==='released'||h.admission.reconcile(first.owner.owner_id),5000);
  expect(h.terminals.close(a,first.ptyId)).toBe(false);
  const second=h.open(a);expect(second.ptyId).not.toBe(first.ptyId);expect(second.owner.owner_id).not.toBe(first.owner.owner_id);
  expect(h.terminals.close(a,first.ptyId)).toBe(false);
  h.admission.exited(first.owner.owner_id,first.ptyId);
  expect(h.admission.reconcile(first.owner.owner_id)).toBe(false);
  expect(h.ptys.has(second.ptyId)).toBe(true);expect(h.admission.get(second.owner.owner_id)?.state).toBe('held');
  const final=await h.close(a,second);expect(final.group).toEqual({state:'stopped',processes:[]});await until(()=>h.admission.get(second.owner.owner_id)?.state==='released'||h.admission.reconcile(second.owner.owner_id),5000);
  fact('T02','passed',{firstOwner:h.admission.get(first.owner.owner_id),secondOwner:h.admission.get(second.owner.owner_id),staleCloseRejected:true,staleExitIdempotent:true});
 }finally{await h.finish();}
});

it('T03 missing spawn receipt persisted unknown; invalid roots fail before reservation; no silent restart or handoff',async()=>{
 const f=fixture('terminal-spawn-unknown',{policy:'conditional'}),a=f.create('ordinary'),w=f.create('workflow'),h=actualTerminalHarness(f,{failSpawn:true});
 try{
  expect(()=>h.open('ungoverned',f.dir)).toThrow('不属于已登记');
  expect(h.admission.byKey('ungoverned')).toBeUndefined();
  expect(()=>h.open(a)).toThrow('spawn exception');
  const row=h.admission.byKey(a)!;expect(row).toMatchObject({state:'unknown',pid:null,pty_id:null,exit_seen:0,group_bound:0});expect(h.ptys.count).toBe(0);
  const claim=f.co.acceptCandidateWorkflow(w,'terminal-fail-claim','offline workflow');
  await tick(150);expect(f.active(w)?.state).toBe('queued');expect(f.instFor(claim.turn.turn_id)).toBeFalsy();expect(()=>h.open(a)).toThrow('仍占用');expect(h.admission.reconcile(row.owner_id)).toBe(false);
  await h.finish();await f.closeForRestart();
  const g=fixture('terminal-spawn-reopen',{policy:'conditional',reopen:{dir:f.dir,dbFile:f.dbFile}}),q=actualTerminalHarness(g);
  try{
   await tick(150);expect(g.active(w)?.state).toBe('queued');expect(q.admission.get(row.owner_id)).toMatchObject({state:'unknown',pid:null});
   expect(()=>q.open(a)).toThrow('仍占用');fact('T03','passed',{unknownAfterRestart:q.admission.get(row.owner_id),workflowWaiting:true,noPtySpawned:true,invalidRootNoReservation:true});
  }finally{await q.finish();}
 }finally{if(h.ptys.count)await h.finish();}
});

it('T04 generic interactive session group proof is insufficient; retain owner even after actual shell exit',async()=>{
 const f=fixture('terminal-general-scope',{policy:'conditional'}),a=f.create('ordinary'),w=f.create('workflow'),h=actualTerminalHarness(f,{groupOnly:false});
 try{
  const sh=h.open(a);const claim=f.co.acceptCandidateWorkflow(w,'terminal-generic-claim','offline workflow');
  const closed=await h.close(a,sh);expect(closed.group).toEqual({state:'stopped',processes:[]});
  expect(h.admission.get(sh.owner.owner_id)).toMatchObject({state:'unknown',exit_seen:1,group_bound:1});expect(h.admission.reconcile(sh.owner.owner_id)).toBe(false);
  await tick(150);expect(f.active(w)?.state).toBe('queued');expect(f.instFor(claim.turn.turn_id)).toBeFalsy();
  fact('T04','intentional-unsupported-general-session',{group:closed.group,owner:h.admission.get(sh.owner.owner_id),workflowState:f.active(w)?.state,limitation:'ordinary login shell may have job-control groups / session members; ownedGroup is not full session drainage'});
 }finally{await h.finish();}
});

it('T05 no Workflow claim: existing same-root independent tasks and manual terminals remain parallel',async()=>{
 const f=fixture('legacy-parallel',{policy:'conditional'}),a=f.create('ordinary-a'),b=f.create('ordinary-b'),ha=f.create('manual-a'),h=actualTerminalHarness(f);
 try{
  const shell=h.open(ha),home=h.open('home-shell-parallel',f.root);
  const x=f.host(a,'ordinary A','ordinary-a'),y=f.host(b,'ordinary B','ordinary-b');
  const dx=await f.started(x.turn.turn_id),dy=await f.started(y.turn.turn_id);
  expect(f.db.prepare("SELECT COUNT(*) AS n FROM agent_candidate_shared_owners WHERE state='held'").get()).toEqual({n:2});
  expect(h.admission.byKey(ha)?.state).toBe('held');expect(h.admission.byKey('home-shell-parallel')?.state).toBe('held');expect(h.ptys.has(shell.ptyId)&&h.ptys.has(home.ptyId)).toBe(true);
  fact('T05','passed',{twoManualOwners:true,twoOrdinaryTurnOwners:true,workflowClaims:0,nativeManualPids:[shell.identity.pid,home.identity.pid]});
  dx.finish();dy.finish();
 }finally{await h.finish();}
});

it('T06 real native shell but unavailable identity receipt: unknown owner, no silent kill, no release on unproven initial binding',async()=>{
 const f=fixture('terminal-binding-unknown',{policy:'conditional'}),a=f.create('ordinary'),w=f.create('workflow'),h=actualTerminalHarness(f,{unconfirmedBirth:true});
 try{
  const shell=h.open(a);
  expect(shell.owner).toMatchObject({state:'unknown',pty_id:shell.ptyId,pid:shell.identity.pid,birth:null,group_bound:0});
  const claim=f.co.acceptCandidateWorkflow(w,'terminal-id-unknown','offline workflow');await tick(150);
  expect(f.active(w)?.state).toBe('queued');expect(h.ptys.has(shell.ptyId)).toBe(true);expect(f.instFor(claim.turn.turn_id)).toBeFalsy();
  const close=await h.close(a,shell);expect(close.group?.state).toBe('stopped');
  expect(h.admission.reconcile(shell.owner.owner_id)).toBe(false);expect(h.admission.get(shell.owner.owner_id)).toMatchObject({state:'unknown',exit_seen:1,birth:null});
  fact('T06','passed-conservative',{owner:h.admission.get(shell.owner.owner_id),fixtureObservedIdentity:shell.identity,separateObserverGroup:close.group,workflowQueued:f.active(w)?.state==='queued',manualNotAutoKilled:true});
 }finally{await h.finish();}
});
