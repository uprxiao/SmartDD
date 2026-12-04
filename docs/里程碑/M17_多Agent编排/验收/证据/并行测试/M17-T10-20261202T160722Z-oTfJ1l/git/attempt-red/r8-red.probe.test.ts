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
type Barrier=ReturnType<typeof deferred>&{lose?:boolean;mutation?:'add'|'remove';before?:ReturnType<typeof deferred>};
const observed=new Map<string,Barrier>();
const actualCommand:typeof runWorkspaceCommand=async(cwd,cmd,args,timeout,options={})=>{
 guardCwd(cwd);if(cmd!=='git')throw Error('only private git, no dependencies/network');
 const mutation=args[0]==='worktree'&&['add','remove'].includes(args[1]);const barrier=options.taskId?observed.get(options.taskId):undefined;
 if(mutation&&barrier?.before){record({kind:'pre-effect-hold',cwd,args,taskId:options.taskId??null});barrier.before.reached=true;await barrier.before.wait;}
 const result=await runWorkspaceCommand(cwd,'git',args,timeout,options);
 record({kind:'production-command',cwd,cmd,args,taskId:options.taskId??null,result,mutation});
 if(mutation&&barrier&&(!barrier.mutation||barrier.mutation===args[1])){if(result.code!==0)throw Error('expected actual Git effect success before barrier');barrier.reached=true;await barrier.wait;if(barrier.lose){record({kind:'injected-loss-after-real-effect',cwd,args,actualExit:result.code,deliveredExit:-1});return {...result,code:-1,stderr:'fixture result lost after real effect'};}}
 return result;
};
class MetaLane {
 private readonly waiting=new Map<string,string>();
 private readonly before;
 constructor(private f:F){
  f.db.exec(`CREATE TABLE r7_meta (id TEXT PRIMARY KEY,identity TEXT NOT NULL,source TEXT NOT NULL,operation TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('queued','held','done','no_effect','unknown')),receipt TEXT);
  CREATE TABLE r7_workflow_meta_wait(task_id TEXT PRIMARY KEY,identity TEXT NOT NULL);`);
  this.before=f.co.beforeDispatch.bind(f.co);
  f.co.beforeDispatch=async(taskId:string)=>{
   const wait=f.db.prepare('SELECT identity FROM r7_workflow_meta_wait WHERE task_id=?').get(taskId) as {identity:string}|undefined;
   if(wait&&this.blockers(wait.identity).length)return false;
   return this.before(taskId);
  };
 }
 ledger(id:string){return this.f.db.prepare('SELECT * FROM r7_meta WHERE id=?').get(id) as any;}
 blockers(identity:string){return this.f.db.prepare("SELECT * FROM r7_meta WHERE identity=? AND state IN ('queued','held','unknown') ORDER BY rowid").all(identity) as any[];}
 claim(taskId:string,cwd:string,key:string,text:string){
  const identity=common(cwd).identity;
  return this.f.store.tx(()=>{this.f.db.prepare('INSERT INTO r7_workflow_meta_wait(task_id,identity) VALUES(?,?)').run(taskId,identity);return this.f.co.acceptCandidateWorkflow(taskId,key,text);});
 }
 async run<T>(id:string,cwd:string,operation:string,fn:()=>Promise<T>,verify:(r:T)=>any){
  const i=common(cwd).identity;this.f.db.prepare("INSERT INTO r7_meta(id,identity,source,operation,state) VALUES(?,?,?,?,'queued')").run(id,i,cwd,operation);
  await until(()=>this.blockers(i)[0]?.id===id,7000);
  expect(this.f.db.prepare("SELECT COUNT(*) n FROM r7_meta WHERE identity=? AND state IN ('held','unknown')").get(i)).toEqual({n:0});
  this.f.db.prepare("UPDATE r7_meta SET state='held' WHERE id=?").run(id);
  const before=gitState(cwd),commandStart=commandLog.length;
  try{
    const r=await fn(),receipt=verify(r); // verify actual durable API rows while holding metadata ownership
    this.f.db.prepare("UPDATE r7_meta SET state='done',receipt=? WHERE id=?").run(JSON.stringify(receipt),id);
    this.wake();return r;
  }catch(e:any){
    const after=gitState(cwd);
    // Only exact read-back of unchanged durable metadata + absence/declined effect in captured command trace
    // permits a no-effect result in this isolated fixture. Known real effect + missing receipt remains unknown.
    const recent=commandLog.slice(commandStart),effects=recent.filter(x=>x.kind==='production-command'&&x.mutation);
    const lost=recent.some(x=>x.kind==='injected-loss-after-real-effect');
    const noEffectProof=effects.length===0?'no_mutating_command_observed':effects.length===1&&effects[0].args[1]==='remove'&&effects[0].result.code===128&&effects[0].result.stderr.includes('contains modified or untracked files')?'exact_git_dirty_refusal':'none';
    const noEffect=!lost&&noEffectProof!=='none'&&JSON.stringify(before)===JSON.stringify(after);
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
function scheduleFixture(f:F,repo:string){
 f.db.prepare("INSERT INTO projects(id,name,created_at,updated_at) VALUES('j','private fixture',1,1)").run();
 f.db.prepare("INSERT INTO project_dirs(id,project_id,label,path,created_at,updated_at) VALUES('j1','j','linked source',?,1,1)").run(repo);
 const store=new ScheduleStore(f.db);
 const plan=store.save({config:{title:'private M16 plan',prompt:'fixture',projectId:'j',dirId:'j1',cwd:null,workspace:'plan-worktree',baseRef:'main',destination:'new',boundTask:null,profileId:'p',tier:'ask',delegation:false,notifyCompleted:false},schedule:{type:'interval',minutes:60,zone:'UTC'},grace:60,enabled:false});
 function claim(key:string){const x=store.claim(plan.id,{now:Date.now(),trigger:'manual',expected:plan.revision,requestId:key});if(!('run'in x))throw Error('schedule claim failed');return store.begin(x.run.id,Date.now());}
 const sw=new ScheduleWorkspaces(f.db,f.dir,f.dir);
 // Exact production prepare/cleanup bodies; observation hook replaces only private Git transport, whose original delegates to runWorkspaceCommand.
 const hook=(key:string)=>{(sw as any).git=async(cwd:string,args:string[])=>{const r=await actualCommand(cwd,'git',args,120000,{taskId:key});if(r.code!==0)throw Error('Git 工作区准备失败：'+r.stderr.slice(-500));return r.stdout.trim();};};
 return{store,plan,claim,sw,hook};
}
function sqlFacts(f:F,label:string){
 const tables=['agent_workspaces','agent_intents','agent_directory_queue','agent_candidate_workflow_claims','agent_candidate_shared_owners','agent_turns','capability_runs','schedule_workspace_links','schedule_occurrences','r7_meta','r7_workflow_meta_wait'];
 const data=Object.fromEntries(tables.map(t=>[t,f.db.prepare('SELECT * FROM '+t).all()]));
 const integrity=f.db.pragma('integrity_check'),foreignKey=f.db.pragma('foreign_key_check');expect(integrity).toEqual([{integrity_check:'ok'}]);expect(foreignKey).toEqual([]);
 writeFileSync(join(working,label+'.sqlite-facts.json'),JSON.stringify({...data,integrity,foreignKey},null,2)+'\n');
}
it('R8 red against unchanged R7 MetaLane: active M17 must prevent actual later M14 create',async()=>{
 const f=fixture('r8-old-red',{policy:'conditional',command:actualCommand}),lane=new MetaLane(f),a=makeRepo(f,'repo-a');
 const seed=createArgs(f,a.repo,'seed',a.base),v=await lane.run('seed',a.repo,'m14-create',()=>f.git.create(seed),r=>creationProof(f,seed.childTaskId,r));f.extraRoots.push(v!.cwd);
 const wf=f.create('M17 active in linked tree',v!.cwd),wr=lane.claim(wf,v!.cwd,'wf-active','offline');
 const wd=await f.started(wr.turn.turn_id);expect(f.active(wf)?.state).toBe('active');
 const later=createArgs(f,a.repo,'legacy metadata after M17',a.base);
 const pr=lane.run('later',a.repo,'m14-create',()=>f.git.create(later),r=>creationProof(f,later.childTaskId,r));
 await until(()=>lane.ledger('later').state==='done',5000);
 const violation=f.git.workspace(later.childTaskId)!;
 const blocked=f.active(wf)!;const early=violation.state==='ready'&&existsSync(violation.path)&&blocked.state==='active';
 fact('RED-R7','observed actual M14 action before M17 release against unchanged R7 adapter',{earlyMetadataEffect:early,actualWorkspace:violation,m17Queue:blocked,hostRun:f.store.run(blocked.run_id!),metadata:lane.ledger('later')});
 sqlFacts(f,'red-before-cleanup');await pr;wd.finish();await until(()=>f.store.turn(wr.turn.turn_id)?.status==='completed',5000);
 for(const p of treeList(a.repo).split('\n').filter(x=>x.startsWith('worktree ')).map(x=>x.slice(9)).filter(x=>x!==a.repo))git(a.repo,'worktree','remove','--force',p);
 expect(early,'M17 active permitted actual later M14 metadata effect—R7 reverse seam unprotected').toBe(false);
},20000);
