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
it('R7 real M14/M16 Git lifecycle, canonical repository metadata lane vs independent worktree execution, post-effect receipts and unknown',async()=>{
 const f=fixture('r7-git',{policy:'conditional',command:actualCommand}),lane=new MetaLane(f);
 const a=makeRepo(f,'repo-a'),b=makeRepo(f,'repo-b');
 async function mk(repo:string,title:string,base:string,key:string){
  const x=createArgs(f,repo,title,base);const v=await lane.run(key,repo,'m14-create',()=>f.git.create(x),r=>creationProof(f,x.childTaskId,r));if(!v)throw Error('expected actual worktree');f.extraRoots.push(v.cwd);return {x,v};
 }
 const a1=await mk(a.repo,'seed one',a.base,'seed-a1'),a2=await mk(a.repo,'seed two',a.base,'seed-a2'),b1=await mk(b.repo,'seed other',b.base,'seed-b1');
 const initialList=treeList(a.repo),replay=await lane.run('m14-ready-replay',a.repo,'m14-create-reuse',()=>f.git.create(a1.x),r=>creationProof(f,a1.x.childTaskId,r));
 expect(replay?.workspace.workspace_id).toBe(a1.v.workspace.workspace_id);expect(treeList(a.repo)).toBe(initialList);
 const rootA=common(a.repo),linkedA=common(a1.v.cwd),linkedA2=common(a2.v.cwd),rootB=common(b.repo);
 expect(rootA.identity).toBe(linkedA.identity);expect(rootA.identity).toBe(linkedA2.identity);expect(rootA.identity).not.toBe(rootB.identity);
 const wa=directoryIdentity(a1.v.cwd,f.extraRoots),wb=directoryIdentity(a2.v.cwd,f.extraRoots);expect(wa.identity).not.toBe(wb.identity);
 const alias=join(f.dir,'link-a1');symlinkSync(a1.v.cwd,alias);expect(directoryIdentity(alias,f.extraRoots).identity).toBe(wa.identity);expect(common(alias).identity).toBe(rootA.identity);
 fact('G01','physical worktree identity separate from shared common metadata identity',{rootA,linkedA,linkedA2,rootB,wa,wb,alias:directoryIdentity(alias,f.extraRoots)});
 // Actual M14 add has returned from native Git, but its workspace.ready and intent.done receipts have not happened.
 const x=createArgs(f,a.repo,'held create',a.base);const gate={...deferred(),before:deferred()};observed.set(x.childTaskId,gate);
 const p=lane.run('held-add',a.repo,'m14-create',()=>f.git.create(x),r=>creationProof(f,x.childTaskId,r));
 await until(()=>gate.before.reached,5000);
 const pre=f.git.workspace(x.childTaskId)!;expect(pre.state).toBe('preparing');expect(!existsSync(pre.path)).toBe(true);expect(lane.ledger('held-add').state).toBe('held');
 const workflow=f.create('M17 waits for common repo',a1.v.cwd),wr=lane.claim(workflow,a1.v.cwd,'m17-common','M17 candidate');await tick(80);
 expect(f.instFor(wr.turn.turn_id)).toBeFalsy();expect(f.active(workflow)?.state).toBe('queued');
 fact('G02a','metadata owner held before actual Git call; existing workflow claim blocked',{held:lane.ledger('held-add'),preparing:pre,pathNotYetCreated:true,workflow:f.active(workflow)});
 gate.before.unlock();await until(()=>gate.reached,5000);
 const pending=f.git.workspace(x.childTaskId)!;expect(pending.state).toBe('preparing');expect(existsSync(pending.path)).toBe(true);expect(treeList(a.repo)).toContain(pending.path);expect(lane.ledger('held-add').state).toBe('held');
 expect(f.db.prepare("SELECT state FROM agent_intents WHERE target_ref=?").get(pending.path)).toEqual({state:'intended'});
 const s=scheduleFixture(f,a2.v.cwd),sr=s.claim('schedule-one');const sg=deferred();observed.set('schedule-add',sg);s.hook('schedule-add');
 const sp=lane.run('schedule-prepare',a2.v.cwd,'m16-prepare',()=>s.sw.prepare(sr),path=>{const link=s.sw.listForPlan(s.plan.id)[0];expect(link.path).toBe(path);expect(link.status).toBe('ready');expect(s.store.run(sr.id)?.workspaceId).toBe(link.id);return {link,occurrence:s.store.run(sr.id)};});
 await until(()=>lane.ledger('schedule-prepare')?.state==='queued',3000);expect(s.sw.listForPlan(s.plan.id)).toHaveLength(0);
 // Independent ordinary worktrees of the same Git repo must not be serialized merely because common-dir matches.
 const ordinary2=f.create('ordinary same repo 2',a2.v.cwd);
 // Ordinary 1 must not share the workflow's queued canonical root. Choose source root as separate worktree.
 const ordinary3=f.create('ordinary source repo',a.repo);
 const or2=f.host(ordinary2,'non-metadata ordinary 2','ordinary-two'),or3=f.host(ordinary3,'non-metadata ordinary 3','ordinary-three');
 const od2=await f.started(or2.turn.turn_id),od3=await f.started(or3.turn.turn_id);
 expect(f.instFor(wr.turn.turn_id)).toBeFalsy();expect(f.active(workflow)?.state).toBe('queued');
 const other=await mk(b1.v.cwd,'independent repo while held',b.base,'independent-add');expect(other.v.workspace.state).toBe('ready');expect(lane.ledger('held-add').state).toBe('held');expect(!sg.reached).toBe(true);
 expect(f.runs.busy(f.runs.runForTask(ordinary2)!.runId)&&f.runs.busy(f.runs.runForTask(ordinary3)!.runId)).toBe(true);
 fact('G02','actual add effect exists, old receipt pending, M16 queued and M17 blocked, independent worktrees+repo proceed',{pending,meta:lane.ledger('held-add'),schedule:lane.ledger('schedule-prepare'),workflow:f.active(workflow),ordinaryRuns:[f.runs.runForTask(ordinary2)!.runId,f.runs.runForTask(ordinary3)!.runId],independentWorkspace:other.v.workspace});
 gate.unlock();const held=await p;expect(held?.workspace.state).toBe('ready');await until(()=>sg.reached,5000);
 const sl=s.sw.listForPlan(s.plan.id)[0];expect(sl.status).toBe('preparing');expect(existsSync(sl.path)).toBe(true);expect(s.store.run(sr.id)?.workspaceId).toBeNull();
 expect(lane.ledger('schedule-prepare').state).toBe('held');expect(f.instFor(wr.turn.turn_id)).toBeFalsy();
 fact('G03','M16 real add effect also held through occurrence link receipt',{linkBefore:sl,occurrenceBefore:s.store.run(sr.id),workflowQueued:f.active(workflow),actualWorktreeExists:true});
 sg.unlock();const schedulePath=await sp;f.extraRoots.push(schedulePath);const wd=await f.started(wr.turn.turn_id);
 expect(lane.ledger('schedule-prepare').state).toBe('done');expect(s.store.run(sr.id)?.workspaceId).toBe(sl.id);
 wd.finish();od2.finish();od3.finish();await until(()=>f.store.turn(wr.turn.turn_id)?.status==='completed',5000);
 // M16 plan reuses same exact receipt, never new worktree. Reference/dirty failure is known no effect.
 s.store.finish(sr.id,'completed',Date.now());const sr2=s.claim('schedule-two');s.hook('schedule-reuse');const beforeReuse=treeList(a.repo);
 const reused=await lane.run('schedule-reuse',a2.v.cwd,'m16-prepare-reuse',()=>s.sw.prepare(sr2),path=>{expect(path).toBe(schedulePath);expect(s.store.run(sr2.id)?.workspaceId).toBe(sl.id);return {path,linkId:sl.id};});
 expect(reused).toBe(schedulePath);expect(treeList(a.repo)).toBe(beforeReuse);s.store.finish(sr2.id,'completed',Date.now());
 const ref=f.store.createTask({projectId:'j',dirId:'j1',cwd:schedulePath,title:'referenced fixture',selection:{profileId:'p',driverId:'codex-app-server',tier:'ask'}});
 s.hook('schedule-cleanup-ref');await expect(lane.run('schedule-cleanup-ref',a2.v.cwd,'m16-cleanup',()=>s.sw.cleanup(s.plan.id,sl.id),()=>({}))).rejects.toThrow(/引用/);
 expect(lane.ledger('schedule-cleanup-ref').state).toBe('no_effect');expect(existsSync(schedulePath)).toBe(true);
 f.store.deleteTask(ref,()=>{f.db.prepare('DELETE FROM agent_events WHERE task_id=?').run(ref);f.db.prepare('DELETE FROM agent_tasks WHERE task_id=?').run(ref);});
 // GitWorkspaces actual dirty cleanup fails before effect. Branch/path preserved. Then actual clean remove with post-effect barrier.
 writeFileSync(join(held!.cwd,'do-not-delete.txt'),'private dirty fixture');
 await expect(lane.run('dirty-remove',a.repo,'m14-cleanup',()=>f.git.removeRegistered(held!.workspace.workspace_id),()=>({}))).rejects.toThrow();
 expect(lane.ledger('dirty-remove').state).toBe('no_effect');expect(JSON.parse(lane.ledger('dirty-remove').receipt).noEffectProof).toBe('exact_git_dirty_refusal');expect(existsSync(join(held!.cwd,'do-not-delete.txt'))).toBe(true);rmSync(join(held!.cwd,'do-not-delete.txt'));
 const rg=deferred();observed.set(x.childTaskId,{...rg,mutation:'remove'});const actualRg=observed.get(x.childTaskId)!;
 const rp=lane.run('held-remove',a.repo,'m14-cleanup',()=>f.git.removeRegistered(held!.workspace.workspace_id),()=>{const row=f.db.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=?').get(held!.workspace.workspace_id) as any;expect(row.state).toBe('archived');expect(existsSync(row.path)).toBe(false);expect(git(a.repo,'rev-parse',row.branch)).toBe(a.base);return row;});
 await until(()=>actualRg.reached,5000);expect(existsSync(held!.cwd)).toBe(false);expect(f.db.prepare('SELECT state FROM agent_workspaces WHERE workspace_id=?').get(held!.workspace.workspace_id)).toEqual({state:'ready'});
 const wf2=f.create('M17 waits during actual remove',a1.v.cwd),w2=lane.claim(wf2,a1.v.cwd,'m17-remove','wait for cleanup receipt');await tick(100);expect(f.instFor(w2.turn.turn_id)).toBeFalsy();
 fact('G04a','physical remove completed with M14 receipt still ready; M17 held',{meta:lane.ledger('held-remove'),pathAbsent:true,statusBefore:f.db.prepare('SELECT state FROM agent_workspaces WHERE workspace_id=?').get(held!.workspace.workspace_id),workflowQueued:f.active(wf2)});
 actualRg.unlock();await rp;const w2d=await f.started(w2.turn.turn_id);w2d.finish();

 const scg=deferred();observed.set('schedule-cleanup',scg);s.hook('schedule-cleanup');
 const scp=lane.run('schedule-cleanup',a.repo,'m16-cleanup',()=>s.sw.cleanup(s.plan.id,sl.id),()=>{const row=s.sw.listForPlan(s.plan.id)[0];expect(row.status).toBe('archived');expect(!existsSync(row.path)).toBe(true);expect(git(a.repo,'rev-parse',row.branch!)).toBe(a.base);return row;});
 await until(()=>scg.reached,5000);expect(!existsSync(schedulePath)).toBe(true);expect(s.sw.listForPlan(s.plan.id)[0].status).toBe('ready');
 const wf3=f.create('M17 waits during schedule cleanup',a1.v.cwd),w3=lane.claim(wf3,a1.v.cwd,'m17-schedule-cleanup','wait for schedule cleanup');await tick(100);expect(f.instFor(w3.turn.turn_id)).toBeFalsy();
 fact('G04b','physical M16 remove completed with link still ready; M17 held',{meta:lane.ledger('schedule-cleanup'),pathAbsent:true,statusBefore:s.sw.listForPlan(s.plan.id)[0].status,workflowQueued:f.active(wf3)});
 scg.unlock();await scp;const w3d=await f.started(w3.turn.turn_id);w3d.finish();
 fact('G04','real completed M14/M16 cleanup+reference/dirty refusal, barriers kept M17 queued until archive receipt',{dirty:lane.ledger('dirty-remove'),reference:lane.ledger('schedule-cleanup-ref'),m14:lane.ledger('held-remove'),m16:lane.ledger('schedule-cleanup'),planReuse:lane.ledger('schedule-reuse')});
 // No-effect failed preflight before any durable add; then an actual applied effect with deliberately lost return.
 const no=createArgs(f,a.repo,'invalid branch',a.base);await expect(lane.run('branch-no-effect',a.repo,'m14-create',()=>f.git.create({...no,expectedBranch:'wrong'}),()=>({}))).rejects.toThrow();
 expect(lane.ledger('branch-no-effect').state).toBe('no_effect');expect(f.git.workspace(no.childTaskId)).toBeUndefined();
 const ux=createArgs(f,a.repo,'lost receipt after real effect',a.base);const ug={...deferred(),lose:true};observed.set(ux.childTaskId,ug);
 const up=lane.run('unknown-effect',a.repo,'m14-create',()=>f.git.create(ux),r=>creationProof(f,ux.childTaskId,r));const rejection=expect(up).rejects.toThrow(/fixture result lost/);
 await until(()=>ug.reached,5000);const unknown=f.git.workspace(ux.childTaskId)!;expect(unknown.state).toBe('preparing');expect(existsSync(unknown.path)).toBe(true);ug.unlock();await rejection;
 expect(lane.ledger('unknown-effect').state).toBe('unknown');expect(f.git.workspace(ux.childTaskId)?.state).toBe('failed');expect(f.db.prepare('SELECT state FROM agent_intents WHERE target_ref=?').get(unknown.path)).toEqual({state:'needs_review'});
 await expect(f.git.create(ux)).rejects.toThrow(/核实/);expect(treeList(a.repo).split(unknown.path).length).toBe(2);
 const blocked=f.create('M17 blocked on unknown metadata receipt',a1.v.cwd),bk=lane.claim(blocked,a1.v.cwd,'unknown-m17','blocked');
 const independent=f.create('M17 independent after unknown',b1.v.cwd),ik=lane.claim(independent,b1.v.cwd,'independent-m17','allowed');const idr=await f.started(ik.turn.turn_id);idr.finish();await tick(100);expect(f.instFor(bk.turn.turn_id)).toBeFalsy();expect(f.active(blocked)?.state).toBe('queued');
 const reopened=new Database(f.dbFile,{readonly:true});expect(reopened.prepare("SELECT state FROM r7_meta WHERE id='unknown-effect'").get()).toEqual({state:'unknown'});reopened.close();
 fact('G05','before-effect refusal vs actual effect with lost receipt, no guessed replay',{noEffect:lane.ledger('branch-no-effect'),unknown:lane.ledger('unknown-effect'),actualUnknownWorkspace:f.git.workspace(ux.childTaskId),blocked:f.active(blocked),otherTurn:f.store.turn(ik.turn.turn_id),sameDbReopen:true});
 expect(git(a.repo,'status','--porcelain')).toBe(a.dirty);expect(git(b.repo,'status','--porcelain')).toBe(b.dirty);expect(git(a.repo,'rev-parse','HEAD')).toBe(a.base);expect(git(b.repo,'rev-parse','HEAD')).toBe(b.base);
 sqlFacts(f,'before-cleanup');
 // Fixture teardown only: all registered Git worktrees except actual source repos can be disposed, including intentionally unknown one.
 for(const repo of [a.repo,b.repo]){for(const p of treeList(repo).split('\n').filter(x=>x.startsWith('worktree ')).map(x=>x.slice(9)).filter(x=>x!==repo))git(repo,'worktree','remove','--force',p);}
 expect(treeList(a.repo).split('\n').filter(x=>x.startsWith('worktree '))).toHaveLength(1);expect(treeList(b.repo).split('\n').filter(x=>x.startsWith('worktree '))).toHaveLength(1);
 fact('G06','fixture-only physical teardown and source dirty preservation',{repoA:treeList(a.repo),repoB:treeList(b.repo),dirtyA:git(a.repo,'status','--porcelain'),dirtyB:git(b.repo,'status','--porcelain')});
},45000);
