import Database from 'better-sqlite3';
import { afterEach, expect, it } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, realpathSync, symlinkSync, writeFileSync, readFileSync, existsSync, statSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runBundledMigrations } from '../src/main/db/migrations';
import { AgentStore } from '../src/main/core/agent/agent-store';
import { AgentRunService } from '../src/main/core/agent/agent-run-service';
import { AgentTaskService } from '../src/main/core/agent/agent-task-service';
import { DelegationService } from '../src/main/core/agent/delegation-service';
import { GitWorkspaces, runWorkspaceCommand } from '../src/main/core/agent/git-workspaces';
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
type FixtureOptions={command?:typeof runWorkspaceCommand,policy?:'strict'|'conditional', restartQueued?:boolean, restartUnknown?:boolean,reopen?:{dir:string,dbFile:string}};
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
  const git=new GitWorkspaces({store,home:dir,command:opts.command});
  const profile=(id:string)=>({profileId:id,driverId:'codex-app-server' as const, name:id,revision:'r1',available:true,trustedRead:false,models:['fixture-model']});
  const extraRoots:string[]=[]; const roots=()=>[root,inner,other,...extraRoots];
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
  return {db,store,runs,tasks,co,root,inner,alias,other,instances,create,send,host,started,instFor,active,drain,drainChecks,launchFails,launchHolds,forkFails,restartRow,startSchedule,closeForRestart,dir,dbFile,extraRoots,git};
}

import {ScheduleStore} from '../src/main/core/schedules/store';
import {ScheduleWorkspaces} from '../src/main/core/schedules/workspace';
type F=ReturnType<typeof fixture>;
const commandLog:any[]=[];
function record(x:any){commandLog.push(x);writeFileSync(join(working,'commands.json'),JSON.stringify(commandLog,null,2)+'\n');}
function guardCwd(cwd:string){if(!realpathSync(cwd).startsWith(realpathSync(tmpdir())+'/'))throw Error('private cwd required');}
function git(cwd:string,...args:string[]){
 guardCwd(cwd);const c=spawnSync('/usr/bin/git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe'],env:{...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0'}});
 record({kind:'fixture-cli-read/setup',cwd,args,stdout:c.stdout,stderr:c.stderr,code:c.status});if(c.status!==0)throw Error('Git failed '+args.join(' ')+' '+c.stderr);return c.stdout.trim();
}
const common=(cwd:string)=>{const p=realpathSync(git(cwd,'rev-parse','--path-format=absolute','--git-common-dir'));const s=statSync(p);return {path:p,identity:p+':'+s.dev+':'+s.ino};};
const treeList=(cwd:string)=>git(cwd,'worktree','list','--porcelain');
const refs=(cwd:string)=>git(cwd,'show-ref','--heads');
const gitState=(cwd:string)=>({trees:treeList(cwd),refs:refs(cwd)});
const deferred=()=>{let unlock!:()=>void;const wait=new Promise<void>(r=>unlock=r);return {wait,unlock,reached:false};};
type Barrier=ReturnType<typeof deferred>&{lose?:boolean;mutation?:'add'|'remove'|'commit';before?:ReturnType<typeof deferred>};
const observed=new Map<string,Barrier>();
const actualCommand:typeof runWorkspaceCommand=async(cwd,cmd,args,timeout,options={})=>{
 guardCwd(cwd);if(cmd!=='git')throw Error('only private git, no dependencies/network');
 const mutationType=args[0]==='worktree'&&['add','remove'].includes(args[1])?args[1]:['add','commit'].includes(args[0])?args[0]:null;const mutation=!!mutationType;const barrier=options.taskId?observed.get(options.taskId):undefined;
 if(mutation&&barrier?.before){record({kind:'pre-effect-hold',cwd,args,taskId:options.taskId??null});barrier.before.reached=true;await barrier.before.wait;}
 const result=await runWorkspaceCommand(cwd,'git',args,timeout,options);
 record({kind:'production-command',cwd,cmd,args,taskId:options.taskId??null,result,mutation});
 if(mutation&&barrier&&(!barrier.mutation||barrier.mutation===mutationType)){if(result.code!==0)throw Error('expected actual Git effect success before barrier');barrier.reached=true;await barrier.wait;if(barrier.lose){record({kind:'injected-loss-after-real-effect',cwd,args,actualExit:result.code,deliveredExit:-1});return {...result,code:-1,stderr:'fixture result lost after real effect'};}}
 return result;
};
// R8 test-local evolution of R7 MetaLane. Dependencies: F fixture, common(cwd), gitState(cwd),
// commandLog, until; no production import or change. Candidate D04 not selected.
type MetaMode={effectMode?:'git'|'general';identity?:string;waitMs?:number;readState?:()=>unknown;noEffectProof?:(ctx:{error:unknown,before:unknown,after:unknown})=>string|null};
class MetaLane {
 private readonly before;
 constructor(private f:F){
  f.db.exec(`CREATE TABLE IF NOT EXISTS r7_meta (id TEXT PRIMARY KEY,identity TEXT NOT NULL,source TEXT NOT NULL,operation TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('queued','held','done','no_effect','unknown')),receipt TEXT);
  CREATE TABLE IF NOT EXISTS r7_workflow_meta_wait(task_id TEXT PRIMARY KEY,identity TEXT NOT NULL);`);
  if(!(f.db.pragma('table_info(r7_workflow_meta_wait)') as {name:string}[]).some(c=>c.name==='meta_id'))f.db.exec('ALTER TABLE r7_workflow_meta_wait ADD COLUMN meta_id TEXT');
  // R7 previous wait table had no FIFO ordering. Migration cannot invent order or release;
  // preserve each unbound old claim as UNKNOWN; actual legacy recovery design remains open.
  f.store.tx(()=>{
   const legacy=f.db.prepare('SELECT task_id,identity FROM r7_workflow_meta_wait WHERE meta_id IS NULL').all() as {task_id:string,identity:string}[];
   for(const row of legacy){const id='legacy-m17:'+row.task_id;const source=f.store.task(row.task_id)?.cwd??'legacy-cwd-unverified';f.db.prepare("INSERT OR IGNORE INTO r7_meta(id,identity,source,operation,state,receipt) VALUES(?,?,?,'m17-exclusive','unknown',?)").run(id,row.identity,source,JSON.stringify({legacyOrderUnknown:true,taskId:row.task_id}));f.db.prepare('UPDATE r7_workflow_meta_wait SET meta_id=? WHERE task_id=?').run(id,row.task_id);}
  });
  this.before=f.co.beforeDispatch.bind(f.co);
  f.co.beforeDispatch=async(taskId:string)=>{
   const wait=this.workflow(taskId);
   if(wait){
    if(wait.state==='unknown'||wait.state==='done'||!this.mayAcquire(wait.id,wait.identity))return false;
    if(wait.state==='queued'&&!this.acquire(wait.id,wait.identity))return false;
   }
   return this.before(taskId);
  };
 }
 ledger(id:string){return this.f.db.prepare('SELECT rowid AS ordinal,* FROM r7_meta WHERE id=?').get(id) as any;}
 workflow(taskId:string){return this.f.db.prepare('SELECT m.rowid AS ordinal,m.* FROM r7_workflow_meta_wait w JOIN r7_meta m ON m.id=w.meta_id WHERE w.task_id=?').get(taskId) as any;}
 blockers(identity:string){return this.f.db.prepare("SELECT rowid AS ordinal,* FROM r7_meta WHERE identity=? AND state IN ('queued','held','unknown') ORDER BY rowid").all(identity) as any[];}
 mayAcquire(id:string,identity:string){const b=this.blockers(identity);return b[0]?.id===id&&!b.some(x=>x.state==='unknown')&&!b.some(x=>x.state==='held'&&x.id!==id);}
 private acquire(id:string,identity:string){return this.f.store.tx(()=>{if(!this.mayAcquire(id,identity))return false;const row=this.ledger(id);if(row?.state==='held')return true;if(row?.state!=='queued')return false;return this.f.db.prepare("UPDATE r7_meta SET state='held' WHERE id=? AND state='queued'").run(id).changes===1;});}
 claim(taskId:string,cwd:string,key:string,text:string,identity=common(cwd).identity){
  return this.f.store.tx(()=>{
   const old=this.workflow(taskId);
   if(old){if(old.identity!==identity||old.source!==cwd)throw Error('workflow resource identity mismatch');return this.f.co.acceptCandidateWorkflow(taskId,key,text);}
   const id='m17:'+taskId;
   this.f.db.prepare("INSERT INTO r7_meta(id,identity,source,operation,state) VALUES(?,?,?,'m17-exclusive','queued')").run(id,identity,cwd);
   this.f.db.prepare('INSERT INTO r7_workflow_meta_wait(task_id,identity,meta_id) VALUES(?,?,?)').run(taskId,identity,id);
   return this.f.co.acceptCandidateWorkflow(taskId,key,text);
  });
 }
 /** Requires existing actual released physical queue and its exact terminal turn/run (stopped OR failed; resource release not business success).
  * Extra drain callback allows the integrated candidate to supply actual lifecycle evidence.
  * Default is the R7 offline fixture proof; not OS/process attestation. */
 releaseWorkflow(taskId:string,drainProof?:(runId:string)=>boolean){
  const meta=this.workflow(taskId);if(!meta||meta.state!=='held')throw Error('workflow not held');
  const q=this.f.db.prepare("SELECT * FROM agent_directory_queue WHERE task_id=? ORDER BY accepted_order DESC LIMIT 1").get(taskId) as any;
  const t=this.f.store.turns(taskId).at(-1);const r=q?.run_id?this.f.store.run(q.run_id):undefined;
  const drained=!!(r&&q.run_id&&(drainProof?drainProof(q.run_id):this.f.drainChecks.includes(q.run_id)&&this.f.drain.get(q.run_id)!==false));
  if(q?.state!=='released'||!r||r.task_id!==taskId||!['stopped','failed'].includes(r.state)||!t||t.run_id!==q.run_id||t.status!=='completed'||!drained)throw Error('actual workflow queue/turn/run/drain receipt not proven');
  const receipt={taskId,queueId:q.queue_id,turnId:t.turn_id,runId:q.run_id,queueState:q.state,turnStatus:t.status,runState:r.state,runErrorCode:r.error_code??null,drained};
  this.f.db.prepare("UPDATE r7_meta SET state='done',receipt=? WHERE id=? AND state='held'").run(JSON.stringify(receipt),meta.id);
  this.wake();return receipt;
 }
 markWorkflowUnknown(taskId:string,reason:string){
  const x=this.workflow(taskId);if(!x||!['queued','held'].includes(x.state))throw Error('not unfinished workflow');
  this.f.db.prepare("UPDATE r7_meta SET state='unknown',receipt=? WHERE id=?").run(JSON.stringify({taskId,reason,actualQueue:this.f.active(taskId),actualTurns:this.f.store.turns(taskId)}),x.id);
  this.wake();
 }
 async run<T>(id:string,cwd:string,operation:string,fn:()=>Promise<T>,verify:(r:T)=>any,options:MetaMode={}){
  const i=options.identity??common(cwd).identity,old=this.ledger(id);
  if(old){if(old.identity!==i||old.source!==cwd||old.operation!==operation)throw Error('metadata operation conflict');throw Error('metadata operation already recorded; no implicit replay');}
  this.f.db.prepare("INSERT INTO r7_meta(id,identity,source,operation,state) VALUES(?,?,?,?,'queued')").run(id,i,cwd,operation);
  await until(()=>this.mayAcquire(id,i),options.waitMs??7000);
  if(!this.acquire(id,i))throw Error('metadata admission changed');
  const gitMode=options.effectMode!=='general';
  const readState=options.readState??(gitMode?()=>gitState(cwd):()=>null);
  const before=readState(),commandStart=commandLog.length;
  try{
    const r=await fn(),receipt=verify(r);
    this.f.db.prepare("UPDATE r7_meta SET state='done',receipt=? WHERE id=?").run(JSON.stringify(receipt),id);
    this.wake();return r;
  }catch(e:any){
    const after=readState(),recent=commandLog.slice(commandStart),effects=recent.filter(x=>x.kind==='production-command'&&x.mutation),lost=recent.some(x=>x.kind==='injected-loss-after-real-effect');
    // Only R7 known Git paths can use observed command proof. General Registry/launch/
    // terminal writes must supply explicit trustworthy no-effect evidence, otherwise unknown.
    const noEffectProof=gitMode?(effects.length===0?'no_mutating_command_observed':effects.length===1&&effects[0].args[1]==='remove'&&effects[0].result.code===128&&effects[0].result.stderr.includes('contains modified or untracked files')?'exact_git_dirty_refusal':null):(options.noEffectProof?.({error:e,before,after})??null);
    const noEffect=!lost&&!!noEffectProof&&JSON.stringify(before)===JSON.stringify(after);
    this.f.db.prepare("UPDATE r7_meta SET state=?,receipt=? WHERE id=?").run(noEffect?'no_effect':'unknown',JSON.stringify({error:e.message,before,after,noEffectProof,lost,observedEffects:effects.map(x=>({args:x.args,result:x.result}))}),id);
    this.wake();throw e;
  }
 }
 wake(){for(const x of this.f.db.prepare('SELECT task_id FROM r7_workflow_meta_wait').all() as {task_id:string}[])this.f.tasks.kick(x.task_id);}
}

function makeRepo(f:F,name:string){
 const repo=join(f.dir,name);mkdirSync(repo);git(repo,'init','-b','main');git(repo,'config','user.name','M17 fixture');git(repo,'config','user.email','fixture@invalid');
 writeFileSync(join(repo,'seed.txt'),'fixture base\n');git(repo,'add','seed.txt');git(repo,'commit','-m','fixture base');const base=git(repo,'rev-parse','HEAD');
 writeFileSync(join(repo,'dirty.txt'),'dirty untouched\n');f.extraRoots.push(repo);
 return{repo,base,dirty:git(repo,'status','--porcelain')};
}
function createArgs(f:F,repo:string,title:string,base:string){
 const parent=f.create('parent '+title,repo),child=f.create('child '+title,repo);
 return {parentTaskId:parent,childTaskId:child,projectId:'fixture-project',projectName:'fixture',title,cwd:repo,baseCommit:base,expectedRoot:realpathSync(repo)};
}
function creationProof(f:F,child:string,v:any){
 const row=f.git.workspace(child)!;const intent=f.db.prepare("SELECT * FROM agent_intents WHERE action='worktree_add' AND target_ref=?").get(row.path) as any;
 expect(row.state).toBe('ready');expect(intent.state).toBe('done');expect(row.workspace_id).toBe(v.workspace.workspace_id);expect(git(row.path,'rev-parse','HEAD')).toBe(row.base_commit);expect(git(row.path,'branch','--show-current')).toBe(row.branch);return {workspace:row,intent};
}
function scheduleFixture(f:F,repo:string,project='j'){
 f.db.prepare("INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,'private fixture',1,1)").run(project);
 f.db.prepare("INSERT INTO project_dirs(id,project_id,label,path,created_at,updated_at) VALUES(?,?,'linked source',?,1,1)").run(project+'1',project,repo);
 const store=new ScheduleStore(f.db);
 const plan=store.save({config:{title:'private M16 plan',prompt:'fixture',projectId:project,dirId:project+'1',cwd:null,workspace:'plan-worktree',baseRef:'main',destination:'new',boundTask:null,profileId:'p',tier:'ask',delegation:false,notifyCompleted:false},schedule:{type:'interval',minutes:60,zone:'UTC'},grace:60,enabled:false});
 function claim(key:string){const x=store.claim(plan.id,{now:Date.now(),trigger:'manual',expected:plan.revision,requestId:key});if(!('run'in x))throw Error('schedule claim failed');return store.begin(x.run.id,Date.now());}
 const sw=new ScheduleWorkspaces(f.db,f.dir,f.dir);
 // Exact production prepare/cleanup bodies; observation hook replaces only private Git transport, whose original delegates to runWorkspaceCommand.
 const hook=(key:string)=>{(sw as any).git=async(cwd:string,args:string[])=>{const r=await actualCommand(cwd,'git',args,120000,{taskId:key});if(r.code!==0)throw Error('Git 工作区准备失败：'+r.stderr.slice(-500));return r.stdout.trim();};};
 return{store,plan,claim,sw,hook};
}
function sqlFacts(f:F,label:string){
 const tables=['agent_workspaces','agent_intents','agent_delegations','agent_delegation_attempts','agent_commit_provenance','agent_directory_queue','agent_candidate_workflow_claims','agent_candidate_shared_owners','agent_turns','capability_runs','schedule_workspace_links','schedule_occurrences','r7_meta','r7_workflow_meta_wait'];
 const data=Object.fromEntries(tables.map(t=>[t,f.db.prepare('SELECT * FROM '+t).all()]));
 const integrity=f.db.pragma('integrity_check'),foreignKey=f.db.pragma('foreign_key_check');expect(integrity).toEqual([{integrity_check:'ok'}]);expect(foreignKey).toEqual([]);
 writeFileSync(join(working,label+'.sqlite-facts.json'),JSON.stringify({...data,integrity,foreignKey},null,2)+'\n');
}
const queueRow=(f:F,id:string)=>f.db.prepare('SELECT * FROM agent_directory_queue WHERE task_id=? ORDER BY accepted_order DESC LIMIT 1').get(id) as any;
const heldState=(f:F,id:string)=>queueRow(f,id)?.state;
function cleanRepos(repos:string[]){for(const repo of repos){for(const p of treeList(repo).split('\n').filter(x=>x.startsWith('worktree ')).map(x=>x.slice(9)).filter(x=>x!==repo))git(repo,'worktree','remove','--force',p);expect(treeList(repo).split('\n').filter(x=>x.startsWith('worktree '))).toHaveLength(1);}}
async function seed(f:F,lane:MetaLane,repo:string,base:string,title:string,key:string){
 const x=createArgs(f,repo,title,base),v=await lane.run(key,repo,'m14-create',()=>f.git.create(x),r=>creationProof(f,x.childTaskId,r));if(!v)throw Error('expected worktree');f.extraRoots.push(v.cwd);return {x,v};
}
function finalizeFixture(f:F,x:any){
 const d=randomUUID(),a=randomUUID(),at=new Date().toISOString();
 f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,result_revision,delivery_state,created_at,updated_at) VALUES(?,?,?,NULL,?,'write',?,0,'running',?,?)")
  .run(d,x.parentTaskId,x.childTaskId,JSON.stringify({strategy:'git',fixture:true}),d,at,at);
 f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,created_at) VALUES(?,?,1,'initial',?,?)").run(a,d,'fixture directly seeded for real finalize API',at);
 return a;
}
function schProof(s:ReturnType<typeof scheduleFixture>,sr:any,path:string){
 const link=s.sw.listForPlan(s.plan.id)[0];expect(link.status).toBe('ready');expect(link.path).toBe(path);expect(s.store.run(sr.id)?.workspaceId).toBe(link.id);return{link,occurrence:s.store.run(sr.id)};
}
async function completeWorkflow(f:F,lane:MetaLane,taskId:string,driver:FixtureDriver){
 const runId=f.runs.runForTask(taskId)!.runId;driver.finish();await until(()=>f.store.turns(taskId).at(-1)?.status==='completed',5000);
 // Existing ordinary/native idle session may stay open after turn complete; explicitly close
 // via real host run service before waiting for actual directory release and drain.
 await f.runs.close(runId);await until(()=>heldState(f,taskId)==='released',5000);return lane.releaseWorkflow(taskId);
}
it('R8 two-way real common-dir ownership across M17, M14 create/finalize/remove and M16 prepare/cleanup',async()=>{
 const f=fixture('r8-git',{policy:'conditional',command:actualCommand}),lane=new MetaLane(f),a=makeRepo(f,'repo-a'),b=makeRepo(f,'repo-b'),c=makeRepo(f,'repo-c');
 const a1=await seed(f,lane,a.repo,a.base,'workflow tree','a1'),a2=await seed(f,lane,a.repo,a.base,'finalize tree','a2'),a3=await seed(f,lane,a.repo,a.base,'remove tree','a3'),a4=await seed(f,lane,a.repo,a.base,'ordinary independent tree','a4'),b1=await seed(f,lane,b.repo,b.base,'independent workflow','b1'),c1=await seed(f,lane,c.repo,c.base,'third repo tree','c1');
 const ai=common(a.repo).identity,bi=common(b.repo).identity,ci=common(c.repo).identity;
 const alias=join(f.dir,'alias-a1');symlinkSync(a1.v.cwd,alias);expect(common(alias).identity).toBe(ai);expect(common(a2.v.cwd).identity).toBe(ai);expect(directoryIdentity(alias,f.extraRoots).identity).toBe(directoryIdentity(a1.v.cwd,f.extraRoots).identity);expect(directoryIdentity(a2.v.cwd,f.extraRoots).identity).not.toBe(directoryIdentity(a1.v.cwd,f.extraRoots).identity);expect(new Set([ai,bi,ci]).size).toBe(3);
 const s0=scheduleFixture(f,a2.v.cwd,'j0'),sr0=s0.claim('old-plan');s0.hook('old-plan');
 const oldPlan=await lane.run('schedule-old-plan',a2.v.cwd,'m16-prepare',()=>s0.sw.prepare(sr0),p=>schProof(s0,sr0,p));const sl0=s0.sw.listForPlan(s0.plan.id)[0];s0.store.finish(sr0.id,'completed',Date.now());
 const s1=scheduleFixture(f,a2.v.cwd,'j1'),sr1=s1.claim('new-plan');s1.hook('new-plan');
 const attempt=finalizeFixture(f,a2.x);writeFileSync(join(a2.v.cwd,'result.txt'),'actual git result\n');const beforeHead=git(a2.v.cwd,'rev-parse','HEAD');
 // Already existing ordinary physical owner + existing common metadata op.
 const oldOrd=f.create('ordinary owns workflow physical root',a1.v.cwd),or=f.host(oldOrd,'offline ordinary','ordinary-prior'),od=await f.started(or.turn.turn_id);
 const priorRun=f.runs.runForTask(oldOrd)!.runId;od.delayedExit=true;f.drain.set(priorRun,false);
 const old=createArgs(f,a.repo,'prior metadata',a.base),oldBarrier=deferred();observed.set(old.childTaskId,oldBarrier);
 const oldP=lane.run('prior-meta',a.repo,'m14-create',()=>f.git.create(old),r=>creationProof(f,old.childTaskId,r));
 await until(()=>oldBarrier.reached,5000);expect(f.git.workspace(old.childTaskId)?.state).toBe('preparing');
 const wf=f.create('M17 first metadata claim',alias),wr=lane.claim(wf,alias,'m17-w1','offline workflow');
 expect(lane.claim(wf,alias,'m17-w1','offline workflow').turn.turn_id).toBe(wr.turn.turn_id);
 expect(()=>lane.claim(wf,alias,'m17-w1','changed')).toThrow(/mismatch/);
 await tick(80);expect(lane.workflow(wf).state).toBe('queued');expect(f.instFor(wr.turn.turn_id)).toBeFalsy();
 // Later conflicting actual service calls accepted into same common-dir FIFO in this exact order.
 const late=createArgs(f,a.repo,'later create',a.base),laterGate=deferred();observed.set(late.childTaskId,laterGate);
 const pCreate=lane.run('later-create',a.repo,'m14-create',()=>f.git.create(late),r=>creationProof(f,late.childTaskId,r));
 const finGate={...deferred(),mutation:'commit' as const};observed.set(a2.x.childTaskId,finGate);
 const pFinal=lane.run('later-finalize',a2.v.cwd,'m14-finalize',()=>f.git.finalize(a2.x.childTaskId,attempt,'actual fixture result'),range=>{
  const head=git(a2.v.cwd,'rev-parse','HEAD'),prov=f.db.prepare('SELECT * FROM agent_commit_provenance WHERE commit_sha=?').get(head) as any,intent=f.db.prepare('SELECT * FROM agent_intents WHERE intent_id=?').get(prov.intent_id) as any,row=f.db.prepare('SELECT commit_range FROM agent_delegation_attempts WHERE attempt_id=?').get(attempt) as any;
  expect(range?.head).toBe(head);expect(prov.attempt_id).toBe(attempt);expect(intent.state).toBe('done');expect(JSON.parse(row.commit_range).head).toBe(head);expect(git(a2.v.cwd,'rev-parse','HEAD^')).toBe(beforeHead);return {range,prov,intent};
 });
 const removeGate={...deferred(),mutation:'remove' as const};observed.set(a3.x.childTaskId,removeGate);
 const pRemove=lane.run('later-remove',a.repo,'m14-cleanup',()=>f.git.removeRegistered(a3.v.workspace.workspace_id),()=>{const w=f.db.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=?').get(a3.v.workspace.workspace_id) as any;expect(w.state).toBe('archived');expect(!existsSync(w.path)).toBe(true);expect(git(a.repo,'rev-parse',w.branch)).toBe(a.base);return w;});
 const schedGate=deferred();observed.set('new-plan',schedGate);
 const pSched=lane.run('later-schedule-prepare',a2.v.cwd,'m16-prepare',()=>s1.sw.prepare(sr1),p=>schProof(s1,sr1,p));
 const scGate=deferred();observed.set('old-plan-cleanup',scGate);s0.hook('old-plan-cleanup');
 const pClean=lane.run('later-schedule-cleanup',a2.v.cwd,'m16-cleanup',()=>s0.sw.cleanup(s0.plan.id,sl0.id),()=>{const w=s0.sw.listForPlan(s0.plan.id)[0];expect(w.status).toBe('archived');expect(!existsSync(w.path)).toBe(true);expect(git(a.repo,'rev-parse',w.branch!)).toBe(a.base);return w;});
 const wf2=f.create('M17 accepted behind later legacy FIFO',a1.v.cwd),wr2=lane.claim(wf2,a1.v.cwd,'m17-w2','next workflow');
 const ids=['prior-meta','m17:'+wf,'later-create','later-finalize','later-remove','later-schedule-prepare','later-schedule-cleanup','m17:'+wf2];
 expect(lane.blockers(ai).map(x=>x.id)).toEqual(ids);
 const untouched=()=>{expect(f.git.workspace(late.childTaskId)).toBeUndefined();expect(git(a2.v.cwd,'rev-parse','HEAD')).toBe(beforeHead);expect(existsSync(a3.v.cwd)).toBe(true);expect(s1.sw.listForPlan(s1.plan.id)).toHaveLength(0);expect(existsSync(oldPlan)).toBe(true);};
 untouched();expect(!laterGate.reached&&!finGate.reached&&!removeGate.reached&&!schedGate.reached&&!scGate.reached).toBe(true);
 fact('H01','earlier real metadata holder, queued W and all later real services in exact common-dir FIFO',{common:ai,aliasIdentity:directoryIdentity(alias,f.extraRoots),blockers:lane.blockers(ai),workflow:queueRow(f,wf),oldNativeRun:priorRun});
 oldBarrier.unlock();await oldP;
 await until(()=>lane.workflow(wf).state==='held',5000);
 expect(f.instFor(wr.turn.turn_id)).toBeFalsy();expect(heldState(f,wf)).toBe('queued');untouched();
 // While W pending on old physical owner, independent ordinary worktrees and independent repo continue.
 const ord2=f.create('ordinary source tree',a.repo),ord3=f.create('ordinary on other tree',a4.v.cwd);
 const rr2=f.host(ord2,'nonmetadata','ordinary-2'),rr3=f.host(ord3,'nonmetadata','ordinary-3');
 const dd2=await f.started(rr2.turn.turn_id),dd3=await f.started(rr3.turn.turn_id);
 const independ=await seed(f,lane,b.repo,b.base,'independent late meta','b-late');expect(independ.v.workspace.state).toBe('ready');untouched();
 od.finish();od.exit();await until(()=>f.drainChecks.includes(priorRun),5000);
 expect(f.instFor(wr.turn.turn_id)).toBeFalsy();expect(lane.workflow(wf).state).toBe('held');untouched();
 fact('H02','pending M17 exclusive metadata owner blocks later effects while physical owner undrained, other roots proceed',{workflowMeta:lane.workflow(wf),actualWorkflowQueue:queueRow(f,wf),independentWorkspace:independ.v.workspace,ordinaryRuns:[f.runs.runForTask(ord2)!.runId,f.runs.runForTask(ord3)!.runId]});
 f.drain.set(priorRun,true);const wd=await f.started(wr.turn.turn_id);expect(heldState(f,wf)).toBe('active');untouched();
 await tick(100);expect(lane.blockers(ai).slice(1).every(x=>x.state==='queued')).toBe(true);
 expect(f.runs.busy(f.runs.runForTask(ord2)!.runId)&&f.runs.busy(f.runs.runForTask(ord3)!.runId)).toBe(true);
 const run=f.runs.runForTask(wf)!.runId;wd.delayedExit=true;f.drain.set(run,false);
 wd.finish();await until(()=>f.store.turn(wr.turn.turn_id)?.status==='completed',5000);expect(()=>lane.releaseWorkflow(wf)).toThrow(/not proven/);untouched();
 wd.exit();await until(()=>f.drainChecks.includes(run),5000);expect(()=>lane.releaseWorkflow(wf)).toThrow(/not proven/);untouched();
 fact('H03','active then completed/exit but undrained M17 blocks all actual later metadata effects',{workflowMeta:lane.workflow(wf),queueBeforeDrain:queueRow(f,wf),actualTurn:f.store.turn(wr.turn.turn_id),run:f.store.run(run),later:lane.blockers(ai).slice(1)});
 f.drain.set(run,true);await until(()=>heldState(f,wf)==='released',5000);const release=lane.releaseWorkflow(wf);
 await until(()=>laterGate.reached,5000);expect(f.git.workspace(late.childTaskId)?.state).toBe('preparing');expect(!finGate.reached&&!removeGate.reached&&!schedGate.reached&&!scGate.reached).toBe(true);expect(f.instFor(wr2.turn.turn_id)).toBeFalsy();
 laterGate.unlock();const laterResult=await pCreate;expect(laterResult!.workspace.state).toBe('ready');
 await until(()=>finGate.reached,5000);const afterHead=git(a2.v.cwd,'rev-parse','HEAD');expect(afterHead).not.toBe(beforeHead);
 expect(f.db.prepare('SELECT commit_range FROM agent_delegation_attempts WHERE attempt_id=?').get(attempt)).toEqual({commit_range:null});
 expect(f.db.prepare('SELECT 1 x FROM agent_commit_provenance WHERE commit_sha=?').get(afterHead)).toBeUndefined();
 expect(!removeGate.reached&&!schedGate.reached&&!scGate.reached).toBe(true);expect(f.instFor(wr2.turn.turn_id)).toBeFalsy();
 fact('H04','real finalize commit effect observed before its provenance/attempt receipt, later FIFO still held',{release,finalizeOwner:lane.ledger('later-finalize'),gitCommit:afterHead,parent:beforeHead,intents:f.db.prepare("SELECT * FROM agent_intents WHERE action='child_result_commit'").all(),next:lane.blockers(ai)});
 finGate.unlock();const range=await pFinal;expect(range?.head).toBe(afterHead);
 await until(()=>removeGate.reached,5000);expect(!existsSync(a3.v.cwd)).toBe(true);expect(f.db.prepare('SELECT state FROM agent_workspaces WHERE workspace_id=?').get(a3.v.workspace.workspace_id)).toEqual({state:'ready'});expect(!schedGate.reached&&!scGate.reached).toBe(true);
 removeGate.unlock();await pRemove;await until(()=>schedGate.reached,5000);
 const sl1=s1.sw.listForPlan(s1.plan.id)[0];expect(sl1.status).toBe('preparing');expect(existsSync(sl1.path)).toBe(true);expect(s1.store.run(sr1.id)?.workspaceId).toBeNull();expect(!scGate.reached).toBe(true);
 schedGate.unlock();const s1Path=await pSched;expect(s1Path).toBe(sl1.path);s1.store.finish(sr1.id,'completed',Date.now());
 await until(()=>scGate.reached,5000);expect(!existsSync(oldPlan)).toBe(true);expect(s0.sw.listForPlan(s0.plan.id)[0].status).toBe('ready');expect(f.instFor(wr2.turn.turn_id)).toBeFalsy();
 scGate.unlock();await pClean;const wd2=await f.started(wr2.turn.turn_id);expect(heldState(f,wf2)).toBe('active');
 const release2=await completeWorkflow(f,lane,wf2,wd2);dd2.finish();dd3.finish();
 expect(ids.every(id=>lane.ledger(id).state==='done')).toBe(true);expect(lane.blockers(ai)).toHaveLength(0);
 fact('H05','real operation effects and durable receipts FIFO after M17, second M17 last',{order:ids.map(id=>lane.ledger(id)),release2,finalizeHead:afterHead,finalizeActualRange:range});
 // Known no-effect failures + exact idempotency: no implicit replay of common lane operation.
 const no=createArgs(f,a.repo,'wrong branch',a.base);await expect(lane.run('no-effect',a.repo,'m14-create',()=>f.git.create({...no,expectedBranch:'wrong'}),()=>({}))).rejects.toThrow();
 expect(lane.ledger('no-effect').state).toBe('no_effect');expect(f.git.workspace(no.childTaskId)).toBeUndefined();
 await expect(lane.run('later-create',a.repo,'m14-create',()=>f.git.create(late),()=>({}))).rejects.toThrow(/already recorded/);
 // Workflow-side unknown: real actual terminal turn and simulated exit but no drain proof, hold persisted.
 const ua=f.create('M17 unknown drain',a1.v.cwd),uar=lane.claim(ua,a1.v.cwd,'unknown-workflow','may have descendant');const uad=await f.started(uar.turn.turn_id);const uarun=f.runs.runForTask(ua)!.runId;uad.delayedExit=true;f.drain.set(uarun,false);uad.finish();uad.exit();await until(()=>f.drainChecks.includes(uarun),5000);
 expect(()=>lane.releaseWorkflow(ua)).toThrow(/not proven/);lane.markWorkflowUnknown(ua,'fixture drain unproved after actual host terminal event');
 const afterUa=createArgs(f,a.repo,'must not start after unknown W',a.base),pAfter=lane.run('after-unknown-W',a.repo,'m14-create',()=>f.git.create(afterUa),r=>creationProof(f,afterUa.childTaskId,r),{waitMs:300});
 await expect(pAfter).rejects.toThrow();expect(f.git.workspace(afterUa.childTaskId)).toBeUndefined();expect(lane.ledger('after-unknown-W').state).toBe('queued');
 // Metadata-side unknown: actual Git success yet result-lost after effect, holds older owner.
 const ub=createArgs(f,b.repo,'lost old metadata reply',b.base),ubg={...deferred(),lose:true};observed.set(ub.childTaskId,ubg);
 const ubp=lane.run('unknown-old-meta',b.repo,'m14-create',()=>f.git.create(ub),r=>creationProof(f,ub.childTaskId,r));const ubReject=expect(ubp).rejects.toThrow(/fixture result lost/);
 await until(()=>ubg.reached,5000);const unknownTree=f.git.workspace(ub.childTaskId)!;expect(existsSync(unknownTree.path)).toBe(true);ubg.unlock();await ubReject;
 expect(lane.ledger('unknown-old-meta').state).toBe('unknown');expect(f.git.workspace(ub.childTaskId)?.state).toBe('failed');await expect(f.git.create(ub)).rejects.toThrow(/核实/);
 const bw=f.create('M17 blocked by unknown old meta',b1.v.cwd),bwr=lane.claim(bw,b1.v.cwd,'unknown-B','blocked');
 const afterUb=createArgs(f,b.repo,'later meta B blocked',b.base);await expect(lane.run('after-unknown-B',b.repo,'m14-create',()=>f.git.create(afterUb),r=>creationProof(f,afterUb.childTaskId,r),{waitMs:300})).rejects.toThrow();expect(f.git.workspace(afterUb.childTaskId)).toBeUndefined();
 const cw=f.create('M17 third unrelated repo',c1.v.cwd),cwr=lane.claim(cw,c1.v.cwd,'independent-C','allowed');const cwd=await f.started(cwr.turn.turn_id);await completeWorkflow(f,lane,cw,cwd);expect(f.instFor(bwr.turn.turn_id)).toBeFalsy();
 fact('H06','both directions unknown are fail-closed, unrelated repo continues',{unknownW:lane.workflow(ua),afterUnknownW:lane.ledger('after-unknown-W'),oldMetaUnknown:lane.ledger('unknown-old-meta'),blockedW:lane.workflow(bw),afterUnknownMeta:lane.ledger('after-unknown-B'),independent:lane.workflow(cw),noEffect:lane.ledger('no-effect')});
 // Actual service and DB reopen from same file. No invented order/exit; original receipts stay exact.
 sqlFacts(f,'pre-reopen');await f.closeForRestart();expect(f.instances.every(x=>x.exited)).toBe(true);
 const next=fixture('r8-git-reopen',{policy:'conditional',command:actualCommand,reopen:{dir:f.dir,dbFile:f.dbFile}}),lanen=new MetaLane(next);next.extraRoots.push(...f.extraRoots.filter(existsSync));
 const dup=lanen.claim(bw,b1.v.cwd,'unknown-B','blocked');expect(dup.duplicate).toBe(true);expect(dup.turn.turn_id).toBe(bwr.turn.turn_id);
 const ud=lanen.claim(ua,a1.v.cwd,'unknown-workflow','may have descendant');expect(ud.duplicate).toBe(true);expect(ud.turn.turn_id).toBe(uar.turn.turn_id);
 expect(lanen.workflow(ua).state).toBe('unknown');expect(lanen.ledger('unknown-old-meta').state).toBe('unknown');expect(lanen.ledger('after-unknown-W').state).toBe('queued');expect(lanen.ledger('after-unknown-B').state).toBe('queued');
 await tick(150);expect(next.instances).toHaveLength(0);expect(next.store.turns(bw)).toHaveLength(1);expect(next.store.turns(ua)).toHaveLength(1);
 const finalIndependent=await seed(next,lanen,c.repo,c.base,'another repo after reopen','reopen-c');expect(finalIndependent.v.workspace.state).toBe('ready');
 expect(()=>lanen.releaseWorkflow(ua)).toThrow(/not held/);expect(next.instFor(bwr.turn.turn_id)).toBeFalsy();
 fact('H07','actual DB/service reopen preserves exact both-direction unknown state and duplicate receipts',{unknownW:lanen.workflow(ua),unknownMeta:lanen.ledger('unknown-old-meta'),blockersA:lanen.blockers(ai),blockersB:lanen.blockers(bi),duplicates:[ud.turn.turn_id,dup.turn.turn_id],unrelated:finalIndependent.v.workspace});
 sqlFacts(next,'after-reopen');
 for(const x of [a,b,c]){expect(git(x.repo,'status','--porcelain')).toBe(x.dirty);expect(git(x.repo,'rev-parse','HEAD')).toBe(x.base);expect(readFileSync(join(x.repo,'dirty.txt'),'utf8')).toBe('dirty untouched\n');}
 cleanRepos([a.repo,b.repo,c.repo]);
 fact('H08','fixture-only physical worktree cleanup',{A:treeList(a.repo),B:treeList(b.repo),C:treeList(c.repo),closedOldDrivers:f.instances.length});
},45000);

it('R8 migration preserves unorderable R7 wait as unknown, no guessed replay or acquisition',async()=>{
 const f=fixture('r8-migration',{policy:'conditional',command:actualCommand}),a=makeRepo(f,'old-repo');
 // Exact old R7 tables and an accepted actual claim held by pre-run ordinary shared resource.
 f.db.exec(`CREATE TABLE r7_meta (id TEXT PRIMARY KEY,identity TEXT NOT NULL,source TEXT NOT NULL,operation TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('queued','held','done','no_effect','unknown')),receipt TEXT);
 CREATE TABLE r7_workflow_meta_wait(task_id TEXT PRIMARY KEY,identity TEXT NOT NULL);`);
 const old=f.create('R7 unknown prior shared owner',a.repo);f.store.acceptTurn({taskId:old,clientInputId:'old',text:'prior accepted',sourceKind:'system'});expect(await f.co.beforeDispatch(old)).toBe(true);
 const w=f.create('R7 old queued workflow',a.repo),wr=f.co.acceptCandidateWorkflow(w,'legacy-wf','old candidate');const i=common(a.repo).identity;
 f.db.prepare('INSERT INTO r7_workflow_meta_wait(task_id,identity) VALUES(?,?)').run(w,i);
 const lane=new MetaLane(f);expect(lane.workflow(w).state).toBe('unknown');expect(JSON.parse(lane.workflow(w).receipt).legacyOrderUnknown).toBe(true);
 const dup=lane.claim(w,a.repo,'legacy-wf','old candidate');expect(dup.duplicate).toBe(true);expect(dup.turn.turn_id).toBe(wr.turn.turn_id);
 const later=createArgs(f,a.repo,'unorderable wait blocks metadata',a.base);await expect(lane.run('migrated-later',a.repo,'m14-create',()=>f.git.create(later),r=>creationProof(f,later.childTaskId,r),{waitMs:200})).rejects.toThrow();
 expect(f.git.workspace(later.childTaskId)).toBeUndefined();expect(f.instances).toHaveLength(0);
 const rows=f.db.prepare('SELECT * FROM r7_meta').all();expect(rows).toHaveLength(2);sqlFacts(f,'migration');
 fact('H09','R7 missing old common FIFO order remains unknown, no inferred order or rerun',{legacy:lane.workflow(w),actualOriginalTurn:f.store.turn(wr.turn.turn_id),blockers:lane.blockers(i),noNative:true});
 cleanRepos([a.repo]);
},15000);
