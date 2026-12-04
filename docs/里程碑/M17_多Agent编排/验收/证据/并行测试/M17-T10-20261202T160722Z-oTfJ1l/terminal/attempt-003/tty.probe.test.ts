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

import { execFileSync } from 'node:child_process';
type TtyMember={pid:number;ppid:number;birth:string;sessionId:number;pgid:number;ttyDev:number};
type TtySnapshot={schema:1;state:'observed_live_tty';scope:'live-controlling-tty-members-only';rootPid:number;rootBirth:string;sessionId:number;ttyDev:number;foregroundPgid:number;members:TtyMember[]};
type Unknown={schema:1;state:'unknown';reason:string};
function observe(identity:ProcessIdentity):TtySnapshot|Unknown{
 return JSON.parse(execFileSync(resolve('out/native/owned-tty-observer'),[String(identity.pid),identity.startedAt],{encoding:'utf8',timeout:2000,maxBuffer:64*1024,stdio:['ignore','pipe','pipe']}));
}
async function liveSnapshot(identity:ProcessIdentity,check:(s:TtySnapshot)=>boolean=()=>true):Promise<TtySnapshot>{
 let result:TtySnapshot|Unknown;await until(()=>{result=observe(identity);return result.state==='observed_live_tty'&&check(result);},5000);return result! as TtySnapshot;
}
async function foreground(h:ReturnType<typeof actualTerminalHarness>,shell:{ptyId:string;identity:ProcessIdentity}){
 const initial=await liveSnapshot(shell.identity,s=>s.foregroundPgid===shell.identity.pid&&s.members.some(m=>m.pid===shell.identity.pid));
 // A normal short-lived foreground job in this private screenless PTY; no
 // detached process, no background job, no command related to external files.
 h.ptys.writeControlled(shell.ptyId,"/bin/sleep 1.5\n");
 const running=await liveSnapshot(shell.identity,s=>s.foregroundPgid!==shell.identity.pid&&s.members.some(m=>m.pid===s.foregroundPgid&&m.ppid===shell.identity.pid));
 const job=running.members.find(m=>m.pid===running.foregroundPgid)!;
 const group=h.reader.ownedGroup(shell.identity);
 return {initial,running,job,group};
}

it('R8-B0 original pgrp scope is not the entire ordinary terminal session',async()=>{
 const f=fixture('r8-baseline',{policy:'conditional'}),task=f.create('manual'),h=actualTerminalHarness(f,{groupOnly:false});
 try{
  const shell=h.open(task),x=await foreground(h,shell);
  expect(x.group?.state).toBe('running');
  expect(x.job.sessionId).toBe(shell.identity.pid);expect(x.job.ttyDev).toBe(x.initial.ttyDev);
  fact('R8-B0','observed-red',{root:shell.identity,initial:x.initial,foreground:x.running,ordinaryForegroundJob:x.job,originalPgrp:x.group});
  // Desired but overbroad assertion on the existing helper: it is only pgrp.
  expect(x.running.members.every(m=>x.group?.processes.some(p=>p.pid===m.pid&&p.startedAt===m.birth))).toBe(true);
 }finally{
  // The normal foreground command must finish; then close this private shell.
  // The test cleanup in h.finish verifies exact root group stopped thereafter.
  await h.finish();
 }
});

it('R8-T01 live native-owned terminal birth, session, tty and ordinary foreground membership are observable but only live controlling TTY',async()=>{
 const f=fixture('r8-live',{policy:'conditional'}),a=f.create('task'),h=actualTerminalHarness(f,{groupOnly:false});
 try{
  const shell=h.open(a),x=await foreground(h,shell);
  expect(x.initial).toMatchObject({state:'observed_live_tty',scope:'live-controlling-tty-members-only',rootPid:shell.identity.pid,rootBirth:shell.identity.startedAt,sessionId:shell.identity.pid,foregroundPgid:shell.identity.pid});
  expect(x.running.ttyDev).toBe(x.initial.ttyDev);
  expect(x.job).toMatchObject({ppid:shell.identity.pid,sessionId:shell.identity.pid,pgid:x.running.foregroundPgid,ttyDev:x.initial.ttyDev});
  expect(x.job.pgid).not.toBe(shell.identity.pid);
  expect(h.reader.read(x.job.pid)).toEqual({pid:x.job.pid,startedAt:x.job.birth});
  expect(x.group?.processes.some(p=>p.pid===shell.identity.pid&&p.startedAt===shell.identity.startedAt)).toBe(true);
  expect(x.group?.processes.some(p=>p.pid===x.job.pid)).toBe(false);
  const jobIdentity={pid:x.job.pid,startedAt:x.job.birth};
  await until(()=>h.reader.state(jobIdentity)==='stopped',5000);
  const completed=await liveSnapshot(shell.identity,s=>s.foregroundPgid===shell.identity.pid&&!s.members.some(m=>m.pid===x.job.pid&&m.birth===x.job.birth));
  expect(h.ptys.has(shell.ptyId)).toBe(true);expect(h.admission.get(shell.owner.owner_id)?.state).toBe('held');expect(h.reader.state(shell.identity)).toBe('running');
  fact('R8-T01','passed-live-observation-not-drain',{initial:x.initial,foreground:x.running,ordinaryForegroundJob:x.job,rootPgrp:x.group,jobState:h.reader.state(jobIdentity),afterJob:completed,liveOwner:h.admission.get(shell.owner.owner_id)?.state});
  h.terminals.close(a,shell.ptyId);await until(()=>!h.ptys.has(shell.ptyId),5000);
 }finally{await h.finish();}
});

it('R8-T02 normal job and normal shell exit: exact known identities and root group stop, but session query loses live leader authority; candidate retains owner',async()=>{
 const f=fixture('r8-close',{policy:'conditional'}),a=f.create('task'),w=f.create('workflow'),h=actualTerminalHarness(f,{groupOnly:false});
 try{
  const shell=h.open(a),x=await foreground(h,shell),jobIdentity={pid:x.job.pid,startedAt:x.job.birth};
  const wClaim=f.co.acceptCandidateWorkflow(w,'r8-terminal-close-claim','offline workflow');
  expect(f.active(w)?.state).toBe('queued');expect(h.ptys.has(shell.ptyId)).toBe(true);
  await until(()=>h.reader.state(jobIdentity)==='stopped',5000);
  const last=await liveSnapshot(shell.identity,s=>s.foregroundPgid===shell.identity.pid&&!s.members.some(m=>m.pid===jobIdentity.pid&&m.birth===jobIdentity.startedAt));
  expect(h.admission.get(shell.owner.owner_id)?.state).toBe('held');
  expect(f.active(w)?.state).toBe('queued');expect(f.instFor(wClaim.turn.turn_id)).toBeFalsy();
  // Explicit ordinary logout, not a signal and not an automatic workflow action.
  let receipt:{ptyId:string;code:number}|undefined;
  h.ptys.on('exit',(id,code)=>{if(id===shell.ptyId)receipt={ptyId:id,code};});
  h.ptys.writeControlled(shell.ptyId,"exit\n");
  await until(()=>!!receipt&&!h.ptys.has(shell.ptyId),5000);
  await until(()=>h.reader.state(shell.identity)==='stopped',5000);
  expect(receipt).toEqual({ptyId:shell.ptyId,code:0});
  const group=h.reader.ownedGroup(shell.identity),after=observe(shell.identity);
  expect(group).toEqual({state:'stopped',processes:[]});expect(h.reader.state(jobIdentity)).toBe('stopped');
  expect(after).toEqual({schema:1,state:'unknown',reason:'exact-live-owner-unavailable'});
  expect(h.admission.get(shell.owner.owner_id)).toMatchObject({state:'unknown',exit_seen:1,group_bound:1});
  expect(h.admission.reconcile(shell.owner.owner_id)).toBe(false);
  await tick(100);expect(f.active(w)?.state).toBe('queued');expect(f.instFor(wClaim.turn.turn_id)).toBeFalsy();
  fact('R8-T02','explicit-remaining-general-session-drain-gap',{lastKnownLiveTTY:last,nativeExit:receipt,exactRootStatus:h.reader.state(shell.identity),exactKnownJobStatus:h.reader.state(jobIdentity),exactRootPgrp:group,sessionQueryAfterExit:after,owner:h.admission.get(shell.owner.owner_id),workflowState:f.active(w)?.state});
 }finally{await h.finish();}
});

it('R8-T03 exact scoped observer does not accept missing or stale receipt and sees only the two independently owned TTYs separately',async()=>{
 const f=fixture('r8-scope',{policy:'conditional'}),a=f.create('task'),h=actualTerminalHarness(f,{groupOnly:false});
 try{
  const first=h.open(a),second=h.open('home-shell-other',f.other);
  const one=await liveSnapshot(first.identity),two=await liveSnapshot(second.identity);
  expect(one.sessionId).toBe(first.identity.pid);expect(two.sessionId).toBe(second.identity.pid);expect(one.sessionId).not.toBe(two.sessionId);expect(one.ttyDev).not.toBe(two.ttyDev);
  expect(one.members.some(m=>m.pid===second.identity.pid)).toBe(false);expect(two.members.some(m=>m.pid===first.identity.pid)).toBe(false);
  // Mismatched birth for the same isolated handle is a stale receipt test.
  // No external PID or terminal is ever supplied.
  const mismatch=first.identity.startedAt.replace(/:(\d+)$/,(_all,n)=>':'+(Number(n)+1));
  const old=observe({pid:first.identity.pid,startedAt:mismatch});
  expect(old).toEqual({schema:1,state:'unknown',reason:'exact-live-owner-unavailable'});
  expect(h.ptys.has(first.ptyId)&&h.ptys.has(second.ptyId)).toBe(true);
  fact('R8-T03','passed-exact-scoped-live-observer',{first:one,second:two,staleBirthRejected:old,noCrossTTYMembership:true,onlyHostOwnedHandlesProbed:true});
 }finally{await h.finish();}
});
