import Database from 'better-sqlite3';
import { afterEach, expect, it } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, realpathSync, symlinkSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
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
  return {db,store,runs,tasks,co,root,inner,alias,other,instances,create,send,host,started,instFor,active,drain,drainChecks,launchFails,launchHolds,forkFails,restartRow,startSchedule,closeForRestart,dir,dbFile,extraRoots};
}

const shared=(f:ReturnType<typeof fixture>,taskId:string)=>f.db.prepare("SELECT * FROM agent_candidate_shared_owners WHERE state='held' AND task_id=?").all(taskId) as any[];
const configAdapter=require('./config-adapter.cjs');
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const commandLog:any[]=[];
function command(cwd:string,exe:string,args:string[],expected=0) {
  if(!cwd.startsWith(realpathSync(tmpdir())+'/'))throw Error('private cwd required');
  const env={...process.env, GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0', GIT_AUTHOR_NAME:'M17 fixture',GIT_AUTHOR_EMAIL:'fixture@invalid',GIT_COMMITTER_NAME:'M17 fixture',GIT_COMMITTER_EMAIL:'fixture@invalid'};
  let stdout='',stderr='',code=0;
  const result=spawnSync(exe,args,{cwd,env,encoding:'utf8',stdio:['ignore','pipe','pipe']});stdout=result.stdout??'';stderr=result.stderr??'';code=result.status??-1;
  commandLog.push({cwd,exe,args,stdout,stderr,code});writeFileSync(join(working,'commands.json'),JSON.stringify(commandLog,null,2)+'\n');
  expect(code).toBe(expected);return {stdout,stderr,code};
}
const git=(cwd:string,...args:string[])=>command(cwd,'/usr/bin/git',args).stdout.trim();
const head=(cwd:string)=>git(cwd,'rev-parse','HEAD');
const ddl=`
CREATE TABLE r6_plan (run_id TEXT PRIMARY KEY REFERENCES r5_runs(id), request_key TEXT UNIQUE NOT NULL, snapshot_hash TEXT NOT NULL, plan_json TEXT NOT NULL CHECK(json_valid(plan_json)), plan_hash TEXT NOT NULL);
CREATE TABLE r6_ticket (run_id TEXT NOT NULL REFERENCES r6_plan(run_id), id TEXT NOT NULL, node_slot TEXT NOT NULL, binding_hash TEXT NOT NULL, deps TEXT NOT NULL CHECK(json_valid(deps)), cwd TEXT NOT NULL, path TEXT NOT NULL, instruction TEXT NOT NULL, attempt INTEGER NOT NULL DEFAULT 1, task_id TEXT UNIQUE, turn_id TEXT UNIQUE REFERENCES agent_turns(turn_id), native_run_id TEXT UNIQUE REFERENCES capability_runs(run_id), queue_id TEXT UNIQUE, base_commit TEXT, result_commit TEXT, state TEXT NOT NULL CHECK(state IN ('pending','accepted','completed','unknown')), PRIMARY KEY(run_id,id), FOREIGN KEY(run_id,node_slot) REFERENCES r5_run_bindings(run_id,node_slot));
CREATE TABLE r6_test_receipts (operation_key TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES r6_plan(run_id), target_commit TEXT NOT NULL, evidence_json TEXT NOT NULL CHECK(json_valid(evidence_json)), evidence_hash TEXT NOT NULL);
CREATE TRIGGER r6_test_receipt_immutable BEFORE UPDATE ON r6_test_receipts BEGIN SELECT RAISE(ABORT,'immutable test receipt'); END;
CREATE TABLE r6_gate (run_id TEXT NOT NULL REFERENCES r6_plan(run_id), target_commit TEXT NOT NULL, snapshot_hash TEXT NOT NULL, plan_hash TEXT NOT NULL, evidence_json TEXT NOT NULL CHECK(json_valid(evidence_json)), evidence_hash TEXT NOT NULL, PRIMARY KEY(run_id,target_commit));
CREATE TRIGGER r6_plan_immutable BEFORE UPDATE ON r6_plan BEGIN SELECT RAISE(ABORT,'immutable plan'); END;
CREATE TRIGGER r6_ticket_spec_immutable BEFORE UPDATE OF id,node_slot,binding_hash,deps,cwd,path,instruction,attempt ON r6_ticket BEGIN SELECT RAISE(ABORT,'immutable ticket spec'); END;
`;
type F=ReturnType<typeof fixture>;
type Spec={id:string;nodeSlot:string;dependencies:string[];cwd:string;path:string;instruction:string};
function substrate(f:F){
  const c=configAdapter(f.dir);
  f.db.exec(readFileSync(join(import.meta.dirname,'candidate-config.sql'),'utf8'));f.db.exec(ddl);
  c.seedBase(f.db); c.role(f.db,'dev','fixture-role',[]);c.team(f.db,'team','fixture team');
  c.row(f.db,'r5_profile_proof',{profile_id:'p1',model:'fixture-model',proof_revision:1,available:1,read_only_proven:0,physical_identity:null});
  c.member(f.db,'team','worker','p1',[]);c.assignment(f.db,'team','dev','worker',true);
  const g={starts:['implementation'],completes:['delivery'],nodes:[
    {id:'implementation',type:'group',roleId:'dev',dependencies:[],instruction:'implement frozen tickets',skillIds:[],strictRead:false},
    {id:'gate',type:'gate',dependencies:['implementation'],instruction:'host independent tests',skillIds:[],strictRead:false},
    {id:'delivery',type:'delivery',dependencies:['gate'],instruction:'record candidate proof',skillIds:[],strictRead:false}]};
  const rev=c.newDef(f.db,'integrated','fixture definition','custom',null,g);
  return {c,request:{teamId:'team',definitionRevision:rev,projectId:'proj',roleChoices:{},nodeChoices:{}}};
}
function acceptPlan(f:F,c:any,runId:string,requestKey:string,specs:Spec[]){
 const sr=c.get(f.db,'SELECT * FROM r5_runs WHERE id=?',runId);const snapshot=JSON.parse(sr.snapshot);
 if(c.digest(snapshot)!==sr.snapshot_hash)throw Error('snapshot hash mismatch');
 const planHash=c.digest({runId,snapshotHash:sr.snapshot_hash,specs});
 return f.db.transaction(()=>{
  const old=c.get(f.db,'SELECT * FROM r6_plan WHERE run_id=?',runId);
  if(old){if(old.request_key!==requestKey||old.plan_hash!==planHash)throw Error('plan changed');return old;}
  const ids=new Set(specs.map(s=>s.id));if(ids.size!==specs.length||!specs.length)throw Error('duplicate ticket');
  const visited=new Set<string>();
  function visit(id:string,stack:Set<string>){if(stack.has(id))throw Error('cycle');if(!ids.has(id))throw Error('dangling');if(visited.has(id))return;const s=specs.find(x=>x.id===id)!;if(new Set(s.dependencies).size!==s.dependencies.length)throw Error('duplicate deps');for(const dep of s.dependencies)visit(dep,new Set([...stack,id]));visited.add(id);}
  for(const s of specs){visit(s.id,new Set());if(!f.extraRoots.includes(s.cwd)||!/^[a-z]+\.txt$/.test(s.path))throw Error('scope invalid');if(!snapshot.bindings.some((b:any)=>b.nodeSlot===s.nodeSlot))throw Error('unbound role');}
  c.row(f.db,'r6_plan',{run_id:runId,request_key:requestKey,snapshot_hash:sr.snapshot_hash,plan_json:c.json(specs),plan_hash:planHash});
  for(const s of specs){const b=c.get(f.db,'SELECT binding_hash FROM r5_run_bindings WHERE run_id=? AND node_slot=?',runId,s.nodeSlot);c.row(f.db,'r6_ticket',{run_id:runId,id:s.id,node_slot:s.nodeSlot,binding_hash:b.binding_hash,deps:c.json(s.dependencies),cwd:s.cwd,path:s.path,instruction:s.instruction,state:'pending'});}
  return c.get(f.db,'SELECT * FROM r6_plan WHERE run_id=?',runId);
 }).immediate();
}
function hostSeam(f:F,c:any,runId:string){
 const row=(id:string)=>c.get(f.db,'SELECT * FROM r6_ticket WHERE run_id=? AND id=?',runId,id);
 const plan=c.get(f.db,'SELECT * FROM r6_plan WHERE run_id=?',runId);
 function dispatch(id:string,failAfterClaim=false){
  return f.store.tx(()=>{
    const t=row(id);if(!t)throw Error('unknown ticket');
    const b=c.get(f.db,'SELECT * FROM r5_run_bindings WHERE run_id=? AND node_slot=?',runId,t.node_slot);const binding=JSON.parse(b.binding_json);
    if(c.digest(binding)!==t.binding_hash||b.binding_hash!==t.binding_hash)throw Error('wrong frozen binding');
    const deps=JSON.parse(t.deps).map(row);if(deps.some((d:any)=>d.state!=='completed'))throw Error('dependency incomplete');
    const key=runId+':'+id+':'+t.attempt;
    const text=c.json({runId,planHash:plan.plan_hash,snapshotHash:plan.snapshot_hash,ticket:id,attempt:t.attempt,bindingHash:t.binding_hash,instruction:t.instruction,path:t.path});
    const taskId=t.task_id??randomUUID(); if(!t.task_id)f.tasks.create({clientTaskId:taskId,projectId:'proj',dirId:null,cwd:t.cwd,title:'fixture-'+id,profileId:binding.profile.profileId,tier:'ask',model:binding.profile.model,effort:binding.profile.effort,carryExtensions:false});
    const claim=f.co.acceptCandidateWorkflow(taskId,key,text);
    if(t.turn_id){if(t.turn_id!==claim.turn.turn_id||!claim.duplicate)throw Error('receipt mismatch');}
    else{
      const queue=f.active(taskId)!;if(!queue)throw Error('queue missing');
      const base=head(t.cwd);for(const d of deps)command(t.cwd,'/usr/bin/git',['merge-base','--is-ancestor',d.result_commit,base]);
      c.run(f.db,"UPDATE r6_ticket SET task_id=?,turn_id=?,queue_id=?,base_commit=?,state='accepted' WHERE run_id=? AND id=?",taskId,claim.turn.turn_id,queue.queue_id,base,runId,id);
      if(failAfterClaim)throw Error('injected after real claim, before commit');
    }
    return row(id);
  });
 }
 const complete=async(id:string,driver:FixtureDriver,value:string)=>{
   const t=row(id);const turn=f.store.turn(t.turn_id)!;const run=f.store.run(turn.run_id!)!;const b=JSON.parse(c.get(f.db,'SELECT binding_json FROM r5_run_bindings WHERE run_id=? AND node_slot=?',runId,t.node_slot).binding_json);
   expect(run.task_id).toBe(t.task_id);expect(f.active(t.task_id)?.run_id).toBe(turn.run_id);expect(driver.options.cwd).toBe(t.cwd);expect(driver.options.model).toBe(b.profile.model);
   expect(JSON.parse(f.store.task(t.task_id)!.selection_json).profileId).toBe(b.profile.profileId);
   expect(driver.turns[0].clientInputId).toBe(turn.client_input_id);expect(driver.turns[0].text).toContain(plan.plan_hash);
   // Deliberately deterministic local fixture writer, not LLM or a native child.
   writeFileSync(join(driver.options.cwd,t.path),value+'\n');git(t.cwd,'add',t.path);git(t.cwd,'commit','-m','fixture '+id);
   const result=head(t.cwd);expect(git(t.cwd,'diff','--name-only',t.base_commit,result)).toBe(t.path);
   driver.finish('fixture-completed '+id);await until(()=>f.store.turn(t.turn_id)?.status==='completed',5000);
   c.run(f.db,"UPDATE r6_ticket SET native_run_id=?,result_commit=?,state='completed' WHERE run_id=? AND id=?",turn.run_id,result,runId,id);
   return row(id);
 };
 return {row,plan,dispatch,complete};
}
function sqliteFacts(f:F,name:string){
 const data:any={};for(const name of ['r5_runs','r5_run_receipts','r5_run_bindings','r6_plan','r6_ticket','r6_gate','r6_test_receipts','agent_tasks','agent_turns','capability_runs','agent_candidate_workflow_claims','agent_candidate_shared_owners','agent_directory_queue']){
  if(f.db.prepare('SELECT 1 FROM sqlite_master WHERE name=?').get(name))data[name]=f.db.prepare('SELECT * FROM "'+name+'"').all();
 }
 data.integrity=f.db.pragma('integrity_check');data.foreignKey=f.db.pragma('foreign_key_check');expect(data.integrity).toEqual([{integrity_check:'ok'}]);expect(data.foreignKey).toEqual([]);
 writeFileSync(join(working,name+'.sqlite-facts.json'),JSON.stringify(data,null,2)+'\n');
}
function initRepo(f:F){
  const repo=f.root;git(repo,'init','-b','main');writeFileSync(join(repo,'seed.txt'),'seed\n');git(repo,'add','seed.txt');git(repo,'commit','-m','base');const base=head(repo);
  writeFileSync(join(repo,'private-dirty.txt'),'unchanged user tree\n');const dirty=git(repo,'status','--porcelain');
  const iw=join(f.dir,'integration');git(repo,'worktree','add','--detach',iw,base);
  const wa=join(f.dir,'work-a'),wb=join(f.dir,'work-b'),wc=join(f.dir,'work-c'),wu=join(f.dir,'work-u');
  git(repo,'worktree','add','--detach',wa,base);git(repo,'worktree','add','--detach',wb,base);git(repo,'worktree','add','--detach',wc,base);git(repo,'worktree','add','--detach',wu,base);
  f.extraRoots.push(wa,wb,wc,wu);return {repo,base,dirty,iw,wa,wb,wc,wu};
}
const spec=(id:string,cwd:string,deps:string[]=[]):Spec=>({id,nodeSlot:'implementation',dependencies:deps,cwd,path:id+'.txt',instruction:'write '+id+' locally'});
it('R6 one frozen real configuration + host tasks/turns/runs + candidate conditional directory claim + Git DAG + target-specific evidence + restart',async()=>{
 const f=fixture('r6-integrated',{policy:'conditional'});const {c,request}=substrate(f);const r=initRepo(f);
 const pf=c.preflight(f.db,request), receipt=c.start(f.db,request,pf.signature,'integrated-one');
 expect(c.start(f.db,request,pf.signature,'integrated-one')).toEqual(receipt);expect(()=>c.start(f.db,request,'wrong','integrated-one')).toThrow('operation-key-conflict');
 const specs=[spec('a',r.wa),spec('b',r.wb),spec('c',r.wc,['a','b'])];
 expect(()=>acceptPlan(f,c,receipt.runId,'plan-one',[...specs,{...specs[2]}])).toThrow('duplicate ticket');
 expect(()=>acceptPlan(f,c,receipt.runId,'plan-one',[...specs.slice(0,2),{...specs[2],dependencies:['gone']}])).toThrow('dangling');
 expect(()=>acceptPlan(f,c,receipt.runId,'plan-one',[{...specs[0],dependencies:['c']},...specs.slice(1)])).toThrow('cycle');
 expect(()=>acceptPlan(f,c,receipt.runId,'plan-one',[{...specs[0],path:'../seed.txt'},...specs.slice(1)])).toThrow('scope');
 const plan=acceptPlan(f,c,receipt.runId,'plan-one',specs);
 expect(acceptPlan(f,c,receipt.runId,'plan-one',specs)).toEqual(plan);
 expect(()=>acceptPlan(f,c,receipt.runId,'plan-one',[{...specs[0],instruction:'changed'},...specs.slice(1)])).toThrow('plan changed');
 c.row(f.db,'r5_profile_proof',{profile_id:'p2',model:'fixture-model',proof_revision:1,available:1,read_only_proven:0,physical_identity:null});
 c.saveMember(f.db,'worker',2,'p2','fixture-model','high',[]);
 expect(c.preflight(f.db,request).signature).not.toBe(pf.signature); // p2 must have proof; inserted below if needed
 const h=hostSeam(f,c,receipt.runId);expect(()=>h.dispatch('c')).toThrow('dependency incomplete');
 fact('X01','frozen config+plan',{receipt,planHash:plan.plan_hash,planRows:c.all(f.db,'SELECT id,binding_hash,deps,state FROM r6_ticket'),staleLiveEdit:true});
 const old=f.create('ordinary previous writer',r.wa);const prior=f.host(old,'older fixture input','older-one');const priorDriver=await f.started(prior.turn.turn_id);
 expect(shared(f,old)).toHaveLength(1);
 const a=h.dispatch('a'),b=h.dispatch('b');expect(h.dispatch('a').turn_id).toBe(a.turn_id);expect(h.dispatch('b').task_id).toBe(b.task_id);
 const db=await f.started(b.turn_id);await tick(50);expect(f.instFor(a.turn_id)).toBeFalsy();expect(f.active(a.task_id)?.state).toBe('queued');
 expect(f.active(b.task_id)?.state).toBe('active');expect(f.active(a.task_id)?.directory_identity).not.toBe(f.active(b.task_id)?.directory_identity);
 const oldRun=f.runs.runForTask(old)!.runId;f.drain.set(oldRun,false);priorDriver.delayedExit=true;priorDriver.finish();priorDriver.exit();await until(()=>f.drainChecks.includes(oldRun),5000);
 expect(f.instFor(a.turn_id)).toBeFalsy();expect(shared(f,old)).toHaveLength(1);
 f.drain.set(oldRun,true);const da=await f.started(a.turn_id);expect(f.active(a.task_id)?.state).toBe('active');expect(f.active(b.task_id)?.state).toBe('active');
 fact('X02','actual legacy handoff + independent actual concurrent tickets',{a:h.row('a'),b:h.row('b'),previousRun:oldRun,queuedBeforeDrain:true,actualSimulatedNativeOverlap:f.runs.busy(f.runs.runForTask(a.task_id)!.runId)&&f.runs.busy(f.runs.runForTask(b.task_id)!.runId)});
 const ar=await h.complete('a',da,'A'),br=await h.complete('b',db,'B');git(r.iw,'merge','--no-edit',ar.result_commit,br.result_commit);const merged=head(r.iw);
 const counts=()=>Object.fromEntries(['tasks','agent_tasks','agent_turns','agent_candidate_workflow_claims','agent_directory_queue','capability_runs'].filter(name=>f.db.prepare('SELECT 1 FROM sqlite_master WHERE name=?').get(name)).map(name=>[name,c.get(f.db,'SELECT count(*) n FROM '+name).n]));
 const beforeRollback=counts(), driverCount=f.instances.length;
 expect(()=>h.dispatch('c')).toThrow(); // actual worktree not updated to dependency commits
 await tick(100);expect(counts()).toEqual(beforeRollback);expect(f.instances.length).toBe(driverCount);
 fact('X02R','real claim transaction rollback on absent dependency commit',{before:beforeRollback,after:counts(),noDuplicateDispatch:true,observedFailedAncestryExit:commandLog.at(-1).code});
 expect(h.row('c').state).toBe('pending');expect(h.row('c').task_id).toBeNull();
 git(r.wc,'checkout','--detach',merged);
 const cr=h.dispatch('c');expect(h.dispatch('c').turn_id).toBe(cr.turn_id);const dc=await f.started(cr.turn_id);const done=await h.complete('c',dc,'C');
 git(r.iw,'merge','--ff-only',done.result_commit);const target=head(r.iw);
 expect(git(r.repo,'status','--porcelain')).toBe(r.dirty);expect(head(r.repo)).toBe(r.base);expect(readFileSync(join(r.repo,'private-dirty.txt'),'utf8')).toBe('unchanged user tree\n');
 const commandArgs=['-c',"from pathlib import Path; assert [Path(x+'.txt').read_text().strip() for x in 'abc'] == ['A','B','C']; print('host tests 3/3')"];
 function executeHostTest(op:string,actualTarget:string,expected:number){
  // Host lane owns the command, cwd, and captured output; a caller cannot submit test results.
  const prior=c.get(f.db,'SELECT * FROM r6_test_receipts WHERE operation_key=?',op);
  if(prior){if(prior.run_id!==receipt.runId||prior.target_commit!==actualTarget)throw Error('test operation conflict');return JSON.parse(prior.evidence_json);}
  if(head(r.iw)!==actualTarget)throw Error('test target changed');
  const tests=command(r.iw,'/usr/bin/python3',commandArgs,expected);
  if(head(r.iw)!==actualTarget||git(r.iw,'status','--porcelain')!=='')throw Error('test target no longer exact');
  const e={runId:receipt.runId,snapshotHash:pf.signature,planHash:plan.plan_hash,target:actualTarget,command:['/usr/bin/python3',...commandArgs],exit:tests.code,stdoutSha256:hash(tests.stdout),stderrSha256:hash(tests.stderr),tickets:['a','b','c'].map(h.row).map(({task_id,turn_id,native_run_id,result_commit}:any)=>({task_id,turn_id,native_run_id,result_commit}))};
  c.row(f.db,'r6_test_receipts',{operation_key:op,run_id:receipt.runId,target_commit:actualTarget,evidence_json:c.json(e),evidence_hash:c.digest(e)});
  return e;
 }
 function acceptGate(op:string,actualTarget:string,claimedHash:string){
  return f.db.transaction(()=>{
    const stored=c.get(f.db,'SELECT * FROM r6_test_receipts WHERE operation_key=?',op);
    if(!stored||stored.run_id!==receipt.runId||stored.target_commit!==actualTarget||stored.evidence_hash!==claimedHash)throw Error('missing or wrong host test receipt');
    const e=JSON.parse(stored.evidence_json);
    if(c.digest(e)!==stored.evidence_hash||e.target!==actualTarget||actualTarget!==head(r.iw)||git(r.iw,'status','--porcelain')!==''||e.snapshotHash!==plan.snapshot_hash||e.planHash!==plan.plan_hash||e.exit!==0)throw Error('stale or failed gate evidence');
    const prior=c.get(f.db,'SELECT * FROM r6_gate WHERE run_id=? AND target_commit=?',receipt.runId,actualTarget);
    if(prior){if(prior.evidence_hash!==stored.evidence_hash)throw Error('gate conflict');return prior;}
    for(const [i,id] of ['a','b','c'].entries()){const t=h.row(id),x=e.tickets[i];if(t.state!=='completed'||t.task_id!==x.task_id||t.turn_id!==x.turn_id||t.native_run_id!==x.native_run_id||t.result_commit!==x.result_commit||f.store.turn(x.turn_id)?.status!=='completed')throw Error('wrong actual receipt');command(r.iw,'/usr/bin/git',['merge-base','--is-ancestor',x.result_commit,actualTarget]);}
    c.row(f.db,'r6_gate',{run_id:receipt.runId,target_commit:actualTarget,snapshot_hash:plan.snapshot_hash,plan_hash:plan.plan_hash,evidence_json:c.json(e),evidence_hash:stored.evidence_hash});c.run(f.db,"UPDATE r5_runs SET state='completed' WHERE id=?",receipt.runId);
    return c.get(f.db,'SELECT * FROM r6_gate WHERE run_id=? AND target_commit=?',receipt.runId,actualTarget);
  })();
 }
 // Produce real failing test at A+B, then pass at A+B+C. No fabricated tokens.
 git(r.iw,'checkout','--detach',merged);
 const red=executeHostTest('host-red',merged,1);
 expect(()=>acceptGate('host-red',merged,c.digest(red))).toThrow('failed gate');
 expect(c.get(f.db,'SELECT state FROM r5_runs WHERE id=?',receipt.runId).state).toBe('accepted');
 git(r.iw,'checkout','--detach',target);
 const evidence=executeHostTest('host-green',target,0), greenHash=c.digest(evidence);
 expect(executeHostTest('host-green',target,0)).toEqual(evidence);
 expect(()=>executeHostTest('host-green',merged,0)).toThrow('test operation conflict');
 expect(()=>acceptGate('host-red',target,c.digest(red))).toThrow('wrong host test receipt');
 expect(()=>acceptGate('nonexistent',target,greenHash)).toThrow('wrong host test receipt');
 const forged={...evidence,tickets:[...evidence.tickets.slice(0,2),{...evidence.tickets[2],turn_id:ar.turn_id}]};
 expect(()=>acceptGate('host-green',target,c.digest(forged))).toThrow('wrong host test receipt');
 expect(()=>acceptGate('host-green',merged,greenHash)).toThrow('wrong host test receipt');
 const gate=acceptGate('host-green',target,greenHash);expect(acceptGate('host-green',target,greenHash)).toEqual(gate);
 fact('X03','actual git results + host-owned red/green command receipts',{base:r.base,merged,target,a:ar.result_commit,b:br.result_commit,c:done.result_commit,red,gate:evidence,wrongCommitRejected:true,wrongTurnHashRejected:true,missingTestReceiptRejected:true,repeatedGateSameReceipt:true,dirtyUserTreePreserved:true});
 sqliteFacts(f,'before-unknown');
 // Actual persisted pre-run shared owner; bounded unknown, no invented exit proof.
 const req2={...request};const pf2=c.preflight(f.db,req2),w=c.start(f.db,req2,pf2.signature,'unknown-two');
 acceptPlan(f,c,w.runId,'unknown-plan',[spec('u',r.wu)]);const hu=hostSeam(f,c,w.runId);const owner=f.create('pre-run legacy owner',r.wu);
 const accepted=f.store.acceptTurn({taskId:owner,clientInputId:'prior-unknown',text:'before native',sourceKind:'system'});expect(await f.co.beforeDispatch(owner)).toBe(true);
 const hold=shared(f,owner)[0];expect(hold.run_id).toBeNull();const u=hu.dispatch('u');await tick(50);expect(f.instFor(u.turn_id)).toBeFalsy();expect(f.active(u.task_id)?.state).toBe('queued');
 // Candidate records unknown as fail-closed; not a production recovery contract.
 c.run(f.db,"UPDATE r5_runs SET state='unknown' WHERE id=?",w.runId);
 sqliteFacts(f,'pre-reopen');await f.closeForRestart();
 const next=fixture('r6-reopen',{policy:'conditional',reopen:{dir:f.dir,dbFile:f.dbFile}});next.extraRoots.push(r.wa,r.wb,r.wc,r.wu);
 const cn=configAdapter(next.dir),hn=hostSeam(next,cn,w.runId);
 expect(cn.start(next.db,req2,pf2.signature,'unknown-two')).toEqual(w);
 expect(hn.dispatch('u')).toEqual(u);expect(shared(next,owner)[0]).toMatchObject({owner_id:hold.owner_id,run_id:null,state:'held'});
 const dup=next.host(owner,'before native','prior-unknown');expect(dup.duplicate).toBe(true);expect(dup.turn.turn_id).toBe(accepted.turn.turn_id);
 const late=next.create('new same root',r.wu),lr=next.host(late,'later','later-unknown');await until(()=>next.active(late)?.state==='queued',3000);
 await tick(80);expect(next.instances).toHaveLength(0);expect(next.active(u.task_id)?.queue_id).toBe(u.queue_id);expect(next.store.turns(u.task_id)).toHaveLength(1);
 const unrelated=next.create('independent after reopen',next.other),un=next.host(unrelated,'unrelated','unrelated-after');const ud=await next.started(un.turn.turn_id);ud.finish();
 expect(next.instFor(u.turn_id)).toBeFalsy();expect(next.instFor(lr.turn.turn_id)).toBeFalsy();
 fact('X04','actual sqlite reopen unknown owner and exact run+plan+ticket claim',{run:w,taskId:u.task_id,turnId:u.turn_id,queueId:u.queue_id,sameUnknown:shared(next,owner)[0].owner_id===hold.owner_id,sameReceipt:true,noDuplicateNative:true,independentAfterReopen:true});
 sqliteFacts(next,'after-reopen');
 for(const wt of [r.iw,r.wa,r.wb,r.wc,r.wu])git(r.repo,'worktree','remove','--force',wt);
 expect(git(r.repo,'worktree','list','--porcelain').split('\n').filter(x=>x.startsWith('worktree '))).toHaveLength(1);
 fact('X05','cleanup real Git worktrees',{remaining:git(r.repo,'worktree','list','--porcelain'),dirtyUnchanged:git(r.repo,'status','--porcelain')===r.dirty});
},30000);
