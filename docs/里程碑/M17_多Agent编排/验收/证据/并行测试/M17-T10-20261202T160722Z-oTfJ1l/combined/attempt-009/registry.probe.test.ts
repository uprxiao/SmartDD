import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { afterEach, expect, it } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { runBundledMigrations } from '../src/main/db/migrations';
import * as schema from '../src/main/db/schema';
import { AgentStore } from '../src/main/core/agent/agent-store';
import { AgentRunService } from '../src/main/core/agent/agent-run-service';
import { AgentTaskService, type LaunchResolver } from '../src/main/core/agent/agent-task-service';
import { DelegationService } from '../src/main/core/agent/delegation-service';
import { GitWorkspaces } from '../src/main/core/agent/git-workspaces';
import { Emitter, type AgentDriver, type DriverInstance, type DriverOpenOptions, type TurnInput } from '../src/main/core/agent/driver';
import type { DriverId } from '../src/main/core/agent/capabilities';
import { CapabilityRegistryService } from '../src/main/core/capabilities/capability-registry';
import { SkillProjectionService } from '../src/main/core/capabilities/skill-projection';
import { AgentManualTerminals } from '../src/main/core/agent/manual-terminal';
import { PtyManager } from '../src/main/pty-manager';
import { MacProcessIdentityReader, type ProcessIdentity } from '../src/main/core/applications/process-identity';
import { directoryIdentity } from '../src/main/core/agent/directory-queue';
import { tick,until } from '../src/main/core/agent/test-doubles';
const root=realpathSync(process.env.M17_ATTEMPT!);if(!root.startsWith('/private/tmp/m17-t10-r8.'))throw Error('isolated root required');
const facts: any[]=[]; const log=(id:string,x:unknown)=>{facts.push({id,...x as object});writeFileSync(join(root,'checks.json'),JSON.stringify(facts,null,2)+'\n');};
const sha=(x:string)=>createHash('sha256').update(readFileSync(x)).digest('hex');
const file=(x:string,t:string)=>{mkdirSync(dirname(x),{recursive:true});writeFileSync(x,t)};
const gate=()=>{let open!:()=>void;const promise=new Promise<void>(r=>open=r);return {promise,open};};
const git=(cwd:string,...args:string[])=>{const r=spawnSync('git',['-C',cwd,...args],{encoding:'utf8',env:{PATH:'/usr/bin:/bin',HOME:cwd,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'}});if(r.status!==0)throw Error(r.stderr);return r.stdout.trim()};
class Inst implements DriverInstance {
 readonly events=new Emitter(); on=this.events.on.bind(this.events);
 turns:TurnInput[]=[]; opened?:DriverOpenOptions; nativeId=''; delayedExit=false; closed=0;
 constructor(readonly driverId:DriverId){}
 async open(o:DriverOpenOptions){this.opened=o;this.nativeId=o.resumeNativeId??randomUUID();return {nativeId:this.nativeId,confirmed:true,defaultModel:'fixture'};}
 async modelCatalog(){return[{id:'fixture',name:'fixture',efforts:['low'],defaultEffort:'low'}];}
 async injectHistory(_s:string){}
 async startTurn(t:TurnInput){this.turns.push(t);const nativeTurnId='t'+this.turns.length;this.events.emit({type:'turn.started',nativeTurnId,clientInputId:t.clientInputId});return {nativeTurnId};}
 finish(){this.events.emit({type:'turn.completed',nativeTurnId:'t'+this.turns.length,status:'completed'});}
 async respond(){} async interrupt(){}
 async close(){this.closed++;if(!this.delayedExit)this.events.emit({type:'exit',code:0,signal:null});}
}
let cleanups:(()=>Promise<void>)[]=[];
afterEach(async()=>{for(const f of cleanups.splice(0))await f()});
function setup(label:string) {
 const dir=mkdtempSync(join(root,label+'-')); const work=join(dir,'project'),linked=join(dir,'linked'),other=join(dir,'other'),home=join(dir,'home');[work,other,home].forEach(x=>mkdirSync(x));
 for (const repo of [work,other]) {git(repo,'init','-q','-b','main');git(repo,'-c','user.name=fixture','-c','user.email=fixture@invalid','commit','--allow-empty','-m','seed');file(join(repo,'.git/info/exclude'),'# USER\nkeep-me\n');}
 git(work,'worktree','add','--detach',linked);
 const roots=[work,linked,other],skills=roots.map((cwd,index)=>{const name='m17-fixture-'+index,source=join(cwd,'.claude/skills',name,'SKILL.md');file(source,'---\nname: '+name+'\ndescription: fixture\n---\nSynthetic marker\n');return {cwd,name,source};});
 const source=skills[0].source;
 const db=new Database(join(dir,'db.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const store=new AgentStore(db);let revokeFault:string|null=null;const managementEffects:any[]=[];
 const registry=new CapabilityRegistryService(drizzle(db,{schema}),()=>roots.map(cwd=>({runner:'claude' as const,home,stateRoot:join(home,'.claude'),cwd,projectRoot:cwd,path:''})),()=>Date.now(),{
   revoke:id=>{projection.revoke(id);managementEffects.push({id,event:'revoke-returned'});if(revokeFault===id)throw Error('fixture lost management receipt after actual projection revoke');},
   afterScan:()=>projection.reconcileSources()
 });
 const projection=new SkillProjectionService(drizzle(db,{schema}),registry);registry.scan();registry.adoptAll();
 const skillId=(index:number)=>registry.list().items.find(x=>x.name===skills[index].name&&x.projectRoot===skills[index].cwd)!.id;
 const prepare=(index:number)=>projection.prepare({runner:'codex',home,stateRoot:join(home,'.codex'),cwd:skills[index].cwd,runRoot:join(dir,'prepare-'+index),nativeLogin:false});
 const exclude=(cwd:string)=>{const path=resolve(cwd,git(cwd,'rev-parse','--git-path','info/exclude'));return readFileSync(path,'utf8');};
 const row=(n:number)=>registry.list().items.find(x=>x.id===skillId(n));
 const placements=(id:string)=>db.prepare('SELECT * FROM capability_skill_placements WHERE capability_id=? ORDER BY id').all(id);
 const instances:Inst[]=[]; const make=(id:DriverId):AgentDriver=>({id,command:'offline fixture',create:()=>{const i=new Inst(id);instances.push(i);return i;}});
 const runs=new AgentRunService({store,drivers:new Map([['codex-app-server',make('codex-app-server')],['claude-sdk',make('claude-sdk')]]),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'r7',pid:process.pid,startedAt:null}});
 const driver=(p:string):DriverId=>p==='a'?'codex-app-server':'claude-sdk';
 let controls: {target?:string,resolve?:ReturnType<typeof gate>,integrate?:ReturnType<typeof gate>,denyResolve?:boolean,doProject?:boolean}={};
 const resolving:string[]=[],projecting:any[]=[],drainChecks:string[]=[],drain=new Map<string,boolean>();let closeProof=true,co:DelegationService;
 const owners=(id:string)=>db.prepare("SELECT owner_id,run_id,state FROM agent_candidate_shared_owners WHERE task_id=? ORDER BY rowid").all(id) as any[];
 const resolver:LaunchResolver=async i=>{
  const target=controls.target===i.taskId&&i.profileId==='a';
  if(target){resolving.push(i.taskId!);if(controls.resolve)await controls.resolve.promise;if(controls.denyResolve)throw Error('local fixture rejected before run');}
  return {driverId:driver(i.profileId),executable:{path:'/synthetic',version:i.profileId==='a'?'0.169.0':'2.1.326'},env:{},stateRoot:join(dir,'state',i.profileId),compatibility:{account:i.profileId},extraArgs:[],settingSources:['project'],
   integrate:async c=>{if(target&&controls.doProject){
    const item=skills.find(x=>x.cwd===i.cwd)!;const old=exclude(i.cwd);
    const r=projection.prepare({runner:'codex',home,stateRoot:join(home,'.codex'),cwd:i.cwd,runRoot:join(dir,'runs',c.runId),nativeLogin:false});
    const now=exclude(i.cwd);
    projecting.push({taskId:i.taskId,cwd:i.cwd,runId:c.runId,configured:r.configured,issues:r.issues,sourceSHA:sha(item.source),excludeBefore:old,excludeAfter:now,owners:owners(i.taskId!),settled:false});
    if(controls.integrate)await controls.integrate.promise;projecting.at(-1).settled=true;
   }return undefined;}
  };
 };
 const service=new AgentTaskService({store,runs,profileDriver:driver,resolveLaunch:resolver});
 const profile=(p:string)=>({profileId:p,driverId:driver(p),name:p,revision:'r1',available:true,trustedRead:false,models:['fixture']});
 co=new DelegationService({store,runs,tasks:service,git:new GitWorkspaces({store,home:dir}),roots:()=>roots,profile,profiles:()=>[profile('a'),profile('b')],project:()=>({id:'fixture',name:'fixture'}),admissionPolicy:'conditional',drained:async id=>{drainChecks.push(id);drain.set(id,closeProof);return closeProof;}} as ConstructorParameters<typeof DelegationService>[0]);
 const create=(title:string,cwd=work)=>service.create({projectId:null,dirId:null,cwd,title,profileId:'a',tier:'ask'}).taskId;
 const instFor=(id:string)=>instances.find(x=>x.turns.some(t=>t.clientInputId===store.turn(id)?.client_input_id));
 const send=async (id:string,text:string)=>{const r=await service.submit(id,{clientInputId:randomUUID(),text,expectedSelectionRevision:service.snapshot(id).selectionRevision});await until(()=>!!instFor(r.turnId),5000);return instFor(r.turnId)!};
 const change=(id:string,p:string)=>service.switchProfile(id,p,service.snapshot(id).selectionRevision);
 const selectedIdle=async(id:string)=>{const orig=await send(id,'first');orig.finish();await until(()=>service.status(id)==='completed');await change(id,'b');const claude=await send(id,'second');claude.finish();await until(()=>service.status(id)==='completed');return {orig,claude};};
 const switching=(id:string)=>!!db.prepare("SELECT json_extract(payload,'$.switching') FROM agent_events WHERE task_id=? AND event_type='selection.switching' ORDER BY seq DESC LIMIT 1").pluck().get(id);
 const wClaim=(id:string)=>co.acceptCandidateWorkflow(id,randomUUID(),'private workflow');
 const ownerHeld=(id:string)=>owners(id).find(x=>x.state==='held');
 const ptys=new PtyManager(),reader=new MacProcessIdentityReader(resolve('out/native/willyou-process-identity'));const native=new Map<string,ProcessIdentity>();
 const admission=co.candidateTerminalAdmission({roots:()=>roots,native:ptys,processes:reader,fixtureGroupOnly:true});
 const terminals=new AgentManualTerminals({ptys,taskCwd:id=>{service.assertWritable(id);return store.task(id)!.cwd;},baseEnv:()=>({HOME:home,ZDOTDIR:home,PATH:'/usr/bin:/bin',SHELL:'/bin/zsh',USER:'fixture'}),admission});
 const openTerminal=(key:string,cwd:string)=>{const r=terminals.openAt(key,cwd);const id=reader.read(ptys.nativePid(r.ptyId)!);expect(id).not.toBeNull();native.set(r.ptyId,id!);return{...r,identity:id!,owner:admission.byKey(key)!};};
 const closeTerminal=async(key:string,p:{ptyId:string;identity:ProcessIdentity;owner:{owner_id:string}})=>{terminals.close(key,p.ptyId);await until(()=>!ptys.has(p.ptyId)&&reader.state(p.identity)==='stopped',5000);const group=reader.ownedGroup(p.identity);expect(group?.state).toBe('stopped');await until(()=>{admission.reconcile(p.owner.owner_id);return admission.get(p.owner.owner_id)?.state==='released'},5000);return group;};
 const cleanup=async()=>{terminals.closeAll();for(const [key,id] of native){if(ptys.has(key)){ptys.kill(key);await until(()=>!ptys.has(key),5000);}await until(()=>reader.state(id)==='stopped',5000);}const nativeFacts=[...native].map(([key,id])=>({key,id,state:reader.state(id),group:reader.ownedGroup(id)}));file(join(root,label+'.native-cleanup.json'),JSON.stringify(nativeFacts,null,2));expect(nativeFacts.every(x=>x.state==='stopped'&&x.group?.state==='stopped'&&x.group.processes.length===0)).toBe(true);controls.resolve?.open();controls.integrate?.open();closeProof=true;for(const i of instances){i.delayedExit=false;}await service.closePrewarms();await co.close();await runs.closeAll();await tick(80);const integrity=db.pragma('integrity_check'),foreign=db.pragma('foreign_key_check');file(join(root,label+'.cleanup.json'),JSON.stringify({integrity,foreign,sourceSHA:existsSync(source)?sha(source):null,sourceExists:existsSync(source),instances:instances.length},null,2));const tables=['r7_meta','r7_workflow_meta_wait','agent_candidate_shared_owners','agent_candidate_terminal_owners','agent_directory_queue','capability_skill_placements','capability_registry'];file(join(root,label+'.sqlite-facts.json'),JSON.stringify(Object.fromEntries(tables.filter(t=>db.prepare('SELECT 1 FROM sqlite_master WHERE type=? AND name=?').get('table',t)).map(t=>[t,db.prepare('SELECT * FROM '+t).all()])),null,2));db.close();git(work,'worktree','remove','--force',linked);rmSync(dir,{recursive:true,force:true});};
 cleanups.push(cleanup);
 return {active:(taskId:string)=>co.queue.forTask(taskId),dir,db,store,work,linked,other,home,source,skills,roots,service,tasks:service,runs,co,registry,projection,skillId,prepare,exclude,row,placements,managementEffects, setRevokeFault:(id:string|null)=>revokeFault=id,ptys,reader,admission,openTerminal,closeTerminal,instances,create,selectedIdle,send,change,instFor,switching,wClaim,owners,ownerHeld,resolving,projecting,controls,drainChecks,drain,setProof:(value:boolean)=>{closeProof=value;}};
}

function common(cwd:string) {const path=realpathSync(resolve(cwd,git(cwd,'rev-parse','--path-format=absolute','--git-common-dir'))),st=statSync(path);return {path,identity:path+':'+st.dev+':'+st.ino};}
it('C00 real uncoordinated registry setManaged callback mutates shared exclude while candidate W is active; negative observation only',async()=>{
 const f=setup('c00'),w=f.create('workflow'),id=f.skillId(1);
 expect(f.prepare(1).configured).toEqual([id]);const before=f.exclude(f.linked),source=sha(f.skills[1].source),placement=f.placements(id);expect(placement).toHaveLength(1);expect(before).toContain(f.skills[1].name);
 const receipt=f.wClaim(w);await until(()=>!!f.instFor(receipt.turn.turn_id),5000);
 f.registry.setManaged(id,false);
 const after=f.exclude(f.work);
 expect(common(f.work).identity).toBe(common(f.linked).identity);expect(after).not.toContain(f.skills[1].name);expect(await f.row(1)?.managed).toBe(false);expect(f.placements(id)).toHaveLength(0);expect(sha(f.skills[1].source)).toBe(source);
 log('C00',{status:'uncoordinated-entrypoint-confirmed',sameCommon:common(f.work).identity,actualQueue:f.co.queue.forTask(w)?.state,before,after,placement,sourceUnchanged:true,flag:f.row(1)?.managed});
 expect(f.co.queue.forTask(w)?.state).toBe('active');f.instFor(receipt.turn.turn_id)!.finish();
});

type F=ReturnType<typeof setup>;const commandLog:any[]=[];function gitState(_cwd:string){throw Error('general-only registry fixture; not Git transport');}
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

const regState=(f:F,n:number)=>({item:f.row(n),placements:f.placements(f.skillId(n)),exclude:f.exclude(f.skills[n].cwd),sourceExists:existsSync(f.skills[n].source)});
const stateReceipt=(f:F,n:number,expected:{managed?:boolean,enabled?:boolean})=>{
 const s=regState(f,n);
 if(expected.managed!==undefined)expect(s.item?.managed).toBe(expected.managed);
 if(expected.enabled!==undefined)expect(s.item?.enabled).toBe(expected.enabled);
 expect(s.placements).toHaveLength(0);expect(s.exclude).not.toContain(f.skills[n].name);
 return {item:s.item?.id,managed:s.item?.managed,enabled:s.item?.enabled,placements:s.placements.length,excludeSHA:createHash('sha256').update(s.exclude).digest('hex'),sourceExists:s.sourceExists};
};
async function finishWorkflow(f:F,lane:MetaLane,id:string,turnId:string){
 const inst=f.instFor(turnId)!;inst.finish();await until(()=>f.store.turn(turnId)?.status==='completed',5000);
 const run=f.runs.runForTask(id);expect(run).toBeTruthy();const rid=run!.runId;await f.runs.close(rid);
 await until(()=>f.active(id)?.state==='released'||f.db.prepare("SELECT state FROM agent_directory_queue WHERE task_id=? ORDER BY accepted_order DESC LIMIT 1").pluck().get(id)==='released',5000);
 return lane.releaseWorkflow(id,x=>x===rid&&f.drainChecks.includes(x)&&f.drain.get(x)===true);
}
// Shared r7_meta FIFO with actual host workflow acceptance. General effects require explicit readback, never infer no-effect from Git command list.
function one(f:F,lane:MetaLane,id:string,n:number,operation:'disable'|'unmanage',barrier?:ReturnType<typeof gate>,before?:()=>void){
 const skill=f.skillId(n),cwd=f.skills[n].cwd;
 return lane.run(id,cwd,'registry-'+operation+':'+skill,async()=>{
  before?.();if(operation==='disable')f.registry.setEnabled(skill,false);else f.registry.setManaged(skill,false);
  if(barrier)await barrier.promise;
  return stateReceipt(f,n,operation==='disable'?{enabled:false}:{managed:false});
 },r=>r,{effectMode:'general',readState:()=>regState(f,n),waitMs:16000});
}
it('C01 combined PTY + prior warm + prior registry receipt + M17 + later linked registry effect, exact FIFO and independent repo',async()=>{
 const f=setup('c01'),lane=new MetaLane(f),t=f.create('ordinary warm'),w=f.create('workflow');
 const id1=f.skillId(1),id2=f.skillId(2);expect(f.prepare(1).configured).toEqual([id1]);expect(f.prepare(2).configured).toEqual([id2]);
 const shell=f.openTerminal('home-key',f.work);expect(shell.owner.state).toBe('held');await f.selectedIdle(t);
 f.controls.target=t;f.controls.doProject=true;await f.change(t,'a');await until(()=>f.projecting.length===1&&!!f.instances[2]?.opened,5000);
 const warm=f.ownerHeld(t);expect(warm?.run_id).toBe(f.projecting[0].runId);f.setProof(false);
 const boundary=gate();const older=one(f,lane,'older',1,'unmanage',boundary);await until(()=>f.row(1)?.managed===false&&lane.ledger('older')?.state==='held',5000);
 const receipt=lane.claim(w,f.work,'combined-c01','private workflow');
 const later=one(f,lane,'later',0,'disable');
 const independent=await one(f,lane,'independent',2,'unmanage');await tick(150);
 try{
  const during={old:lane.ledger('older'),workflow:lane.workflow(w),late:lane.ledger('later'),terminal:f.admission.get(shell.owner.owner_id),warm:f.ownerHeld(t),queue:f.active(w),independent};
  log('C01-phase1',during);
  expect(during.old.state).toBe('held');expect(during.workflow.state).toBe('queued');expect(during.late.state).toBe('queued');expect(during.terminal?.state).toBe('held');expect(during.warm?.run_id).toBe(warm.run_id);expect(f.instFor(receipt.turn.turn_id)).toBeFalsy();
  expect(f.row(0)?.enabled).toBe(true);expect(()=>f.openTerminal('new-key',f.work)).toThrow(/工作流/);
 }finally{boundary.open();}
 await older;await until(()=>lane.workflow(w)?.state==='held',5000);expect(f.active(w)?.state).toBe('queued');expect(lane.ledger('later').state).toBe('queued');
 const group=await f.closeTerminal('home-key',shell);
 expect(f.active(w)?.state).toBe('queued');expect(f.ownerHeld(t)?.run_id).toBe(warm.run_id);
 log('C01-phase2',{older:lane.ledger('older'),workflow:lane.workflow(w),terminal:f.admission.get(shell.owner.owner_id),group,warm:f.ownerHeld(t),late:lane.ledger('later')});
 f.setProof(true);await until(()=>!!f.instFor(receipt.turn.turn_id),5000);expect(lane.workflow(w).state).toBe('held');expect(lane.ledger('later').state).toBe('queued');expect(f.row(0)?.enabled).toBe(true);expect(()=>lane.releaseWorkflow(w,()=>true)).toThrow(/not proven/);
 const release=await finishWorkflow(f,lane,w,receipt.turn.turn_id);const late=await later;
 await expect(one(f,lane,'later',0,'disable')).rejects.toThrow(/already recorded/);
 log('C01-phase3',{release,late,meta:lane.ledger('later'),old:lane.ledger('older'),independent:lane.ledger('independent'),sameCommon:common(f.work).identity===common(f.linked).identity,sourcePreserved:f.skills.every(x=>existsSync(x.source))});
});
it('C03 general Registry callback applies real revoke then loses receipt before managed flag: unknown, no replay, independent root works',async()=>{
 const f=setup('c03'),lane=new MetaLane(f),id=f.skillId(1);expect(f.prepare(1).configured).toEqual([id]);f.setRevokeFault(id);
 const received=one(f,lane,'lost-registry',1,'unmanage');await expect(received).rejects.toThrow(/receipt/);
 const r=lane.ledger('lost-registry'),current=regState(f,1);
 expect(r.state).toBe('unknown');expect(current.item?.managed).toBe(true);expect(current.placements).toHaveLength(0);expect(current.exclude).not.toContain(f.skills[1].name);
 const resets=f.managementEffects.length;await expect(one(f,lane,'lost-registry',1,'unmanage')).rejects.toThrow(/already recorded/);expect(f.managementEffects.length).toBe(resets);
 const w=f.create('blocked workflow'),outside=f.create('independent',f.other),blocked=lane.claim(w,f.work,'unknown','private workflow'),independent=lane.claim(outside,f.other,'independent','private workflow');
 await until(()=>!!f.instFor(independent.turn.turn_id),5000);await tick(100);expect(f.instFor(blocked.turn.turn_id)).toBeFalsy();expect(lane.workflow(w).state).toBe('queued');
 const second=new Database(join(f.dir,'db.sqlite'),{readonly:true});const persisted=second.prepare('SELECT state,receipt FROM r7_meta WHERE id=?').get('lost-registry');second.close();
 log('C03',{unknown:r,current,persisted,blocked:lane.workflow(w),outside:lane.workflow(outside),noDuplicateEffect:f.managementEffects.length===resets});
 await finishWorkflow(f,lane,outside,independent.turn.turn_id);
});

// R7 combined physical-only launch admission cannot qualify the shared Git effect on a different linked tree.
it('C02raw physical-only prewarm can still project related common Git metadata while W owns it; negative observation',async()=>{
 const f=setup('c02raw'),lane=new MetaLane(f),t=f.create('linked idle',f.linked),w=f.create('M17 main');
 await f.selectedIdle(t);const receipt=lane.claim(w,f.work,'raw-w','private workflow');await until(()=>!!f.instFor(receipt.turn.turn_id),5000);
 f.controls.target=t;f.controls.doProject=true;await f.change(t,'a');await until(()=>f.projecting.length===1,5000);
 expect(common(f.work).identity).toBe(common(f.linked).identity);expect(f.projecting[0].configured).toEqual([f.skillId(1)]);expect(f.exclude(f.work)).toContain(f.skills[1].name);
 log('C02raw',{metadataWorkflow:lane.workflow(w),actualQueue:f.active(w),projected:f.projecting[0],scope:'physical-only-launch-is-insufficient'});
 expect(f.active(w)?.state).toBe('active');await finishWorkflow(f,lane,w,receipt.turn.turn_id);
});
// Test-local shared ledger bridge, same r7_meta FIFO. It reserves only the fixture launch's known common metadata intent;
// production must freeze resource intents before materialization and handle arbitrary native commands separately.
function connectSpecMeta(f:F,lane:MetaLane){
 const start=f.co.tryBeginSpeculative.bind(f.co),current=f.co.speculativeCurrent.bind(f.co),finish=f.co.finishSpeculative.bind(f.co);
 const operations=new Map<string,{id:string;identity:string;before:string;cwd:string;projecting:number}>();
 const all: any[]=[];
 f.co.tryBeginSpeculative=(taskId:string)=>{
  const cwd=f.store.task(taskId)!.cwd,identity=common(cwd).identity;
  return f.store.tx(()=>{
   if(lane.blockers(identity).length||operations.has(taskId))return false;
   if(!start(taskId))return false;
   const id='spec:'+taskId+':'+randomUUID();f.db.prepare("INSERT INTO r7_meta(id,identity,source,operation,state) VALUES(?,?,?,'speculative-projection','held')").run(id,identity,cwd);
   operations.set(taskId,{id,identity,before:f.exclude(cwd),cwd,projecting:f.projecting.length});all.push({taskId,id,identity});return true;
  });
 };
 f.co.speculativeCurrent=(taskId:string)=>{
  const op=operations.get(taskId);return !!op&&current(taskId)&&!lane.blockers(op.identity).some(x=>x.id!==op.id&&x.operation==='m17-exclusive');
 };
 f.co.finishSpeculative=(taskId:string)=>{
  const op=operations.get(taskId);finish(taskId);if(!op)return;
  const effect=f.projecting.slice(op.projecting).find(x=>x.taskId===taskId),after=f.exclude(op.cwd);
  const proven=effect?effect.settled&&effect.issues.length===0&&effect.excludeAfter===after:op.before===after;
  // Fixture resolver is known to have no project write unless the actual projection callback was called.
  // No generic source/image comparison is sufficient to prove no effect; any unverified real operation stays unknown.
  f.db.prepare("UPDATE r7_meta SET state=?,receipt=? WHERE id=? AND state='held'").run(proven?'done':'unknown',JSON.stringify({taskId,effect:effect??null,scope:'known fixture resolver/projection callback',proven,after}),op.id);
  operations.delete(taskId);lane.wake();
 };
 return {all};
}
it('C02a shared metadata guard skips same common-dir background launch before resolver, independent repo still prewarms',async()=>{
 const f=setup('c02a'),lane=new MetaLane(f),t=f.create('linked idle',f.linked),u=f.create('other idle',f.other),w=f.create('M17 main');
 await f.selectedIdle(t);await f.selectedIdle(u);const spec=connectSpecMeta(f,lane);const receipt=lane.claim(w,f.work,'guard-w','private workflow');await until(()=>!!f.instFor(receipt.turn.turn_id),5000);
 f.controls.target=t;f.controls.doProject=true;await f.change(t,'a');await until(()=>!f.switching(t),5000);
 expect(f.resolving).toHaveLength(0);expect(f.projecting).toHaveLength(0);expect(f.ownerHeld(t)).toBeFalsy();expect(f.active(t)).toBeFalsy();
 f.controls.target=u;await f.change(u,'a');await until(()=>f.projecting.some(x=>x.taskId===u)&&f.instances.some(x=>x.opened?.cwd===f.other&&!!x.opened.resumeNativeId),5000);
 expect(spec.all.map(x=>x.taskId)).toEqual([u]);expect(f.projecting.find(x=>x.taskId===u).configured).toEqual([f.skillId(2)]);expect(f.active(w)?.state).toBe('active');
 log('C02a',{workflow:lane.workflow(w),sameCommonBlocked:true,independentProjection:f.projecting,meta:spec.all.map(x=>lane.ledger(x.id))});
 await finishWorkflow(f,lane,w,receipt.turn.turn_id);
});
it('C02b earlier linked prewarm reserves shared metadata before resolver and holds through real projection receipt; W waits despite independent physical tree',async()=>{
 const f=setup('c02b'),lane=new MetaLane(f),t=f.create('linked idle',f.linked),w=f.create('M17 main');await f.selectedIdle(t);
 const sp=connectSpecMeta(f,lane);f.controls.target=t;f.controls.doProject=true;const barrier=gate();f.controls.integrate=barrier;
 await f.change(t,'a');await until(()=>f.projecting.length===1,5000);
 expect(sp.all).toHaveLength(1);const id=sp.all[0].id;expect(lane.ledger(id).state).toBe('held');expect(f.projecting[0].settled).toBe(false);
 const r=lane.claim(w,f.work,'earlier-projection','private workflow');await tick(100);
 try{expect(f.instFor(r.turn.turn_id)).toBeFalsy();expect(lane.workflow(w).state).toBe('queued');expect(f.active(w)?.state).toBe('queued');expect(lane.ledger(id).state).toBe('held');log('C02b-before',{projection:f.projecting[0],meta:lane.ledger(id),workflow:lane.workflow(w),physicalRootsDistinct:directoryIdentity(f.work,f.roots).identity!==directoryIdentity(f.linked,f.roots).identity});}
 finally{barrier.open();}
 await until(()=>lane.ledger(id).state==='done'&&!!f.instFor(r.turn.turn_id),5000);
 expect(f.projecting[0].settled).toBe(true);expect(f.ownerHeld(t)?.run_id).toBe(f.projecting[0].runId);
 log('C02b-after',{oldMeta:lane.ledger(id),workflow:lane.workflow(w),ordinaryOwner:f.ownerHeld(t)});await finishWorkflow(f,lane,w,r.turn.turn_id);
});
async function batchScan(f:F,lane:MetaLane,id:string){
 const plan=()=>f.db.prepare("SELECT id,project_root FROM capability_skill_placements WHERE project_root IS NOT NULL ORDER BY id").all() as {id:string,project_root:string}[];
 const planned=plan();const pairs=[...new Map(planned.map(r=>[common(r.project_root).identity,r.project_root])).entries()].sort((a,b)=>a[0].localeCompare(b[0]));
 const members=pairs.map(([identity,cwd],i)=>({id:id+':'+i,identity,cwd}));
 if(!members.length)throw Error('no verified fixture scope');
 f.store.tx(()=>{for(const m of members)f.db.prepare("INSERT INTO r7_meta(id,identity,source,operation,state) VALUES(?,?,?,'registry-batch-scan','queued')").run(m.id,m.identity,m.cwd);});
 await until(()=>members.every(m=>lane.mayAcquire(m.id,m.identity)),15000);
 f.store.tx(()=>{
  if(!members.every(m=>lane.mayAcquire(m.id,m.identity)))throw Error('batch grant changed');
  for(const m of members)if(f.db.prepare("UPDATE r7_meta SET state='held' WHERE id=? AND state='queued'").run(m.id).changes!==1)throw Error('batch grant invalid');
 });
 try{
  expect(plan()).toEqual(planned);const view=f.registry.scan();
  const observed={scopedRows:planned,members:members.map(m=>lane.ledger(m.id)),statuses:view.items.map(x=>({name:x.name,status:x.status})),placements:plan(),excludes:f.roots.map(x=>f.exclude(x))};
  expect(observed.placements).toEqual([]);expect(observed.excludes.every(x=>x==='# USER\nkeep-me\n')).toBe(true);
  f.store.tx(()=>{for(const m of members)f.db.prepare("UPDATE r7_meta SET state='done',receipt=? WHERE id=? AND state='held'").run(JSON.stringify(observed),m.id);});
  lane.wake();return observed;
 }catch(e){f.store.tx(()=>{for(const m of members)f.db.prepare("UPDATE r7_meta SET state='unknown',receipt=? WHERE id=? AND state='held'").run(JSON.stringify({error:String(e),scope:planned}),m.id);});lane.wake();throw e;}
}
it('C04 actual registry scan/reconcile of two independent projected roots, one active W prevents any partial batch grant',async()=>{
 const f=setup('c04'),lane=new MetaLane(f);expect(f.prepare(0).configured).toEqual([f.skillId(0)]);expect(f.prepare(2).configured).toEqual([f.skillId(2)]);
 // Missing sources are prior fixture inputs, not concurrent writes by Agent or an external process.
 rmSync(f.skills[0].source);rmSync(f.skills[2].source);const w=f.create('W other',f.other);const r=lane.claim(w,f.other,'batch-w','private workflow');await until(()=>!!f.instFor(r.turn.turn_id),5000);
 const p=batchScan(f,lane,'multi-scan');
 await until(()=>f.db.prepare("SELECT COUNT(*) FROM r7_meta WHERE operation='registry-batch-scan' AND state='queued'").pluck().get()===2,5000);await tick(80);
 expect(f.placements(f.skillId(0))).toHaveLength(1);expect(f.placements(f.skillId(2))).toHaveLength(1);expect(f.exclude(f.work)).toContain(f.skills[0].name);expect(f.exclude(f.other)).toContain(f.skills[2].name);
 const before=f.db.prepare("SELECT * FROM r7_meta WHERE operation='registry-batch-scan' ORDER BY rowid").all();log('C04-before',{before,workflow:lane.workflow(w),noPartialGrant:true});
 await finishWorkflow(f,lane,w,r.turn.turn_id);const result=await p;expect(result.statuses.filter(x=>x.status==='missing')).toHaveLength(2);
 log('C04-after',{result,final:f.db.prepare("SELECT * FROM r7_meta WHERE operation='registry-batch-scan' ORDER BY rowid").all()});
});
function releaseCanceledUnstarted(f:F,lane:MetaLane,taskId:string,turnId:string){
 const result=f.store.tx(()=>{
  const meta=lane.workflow(taskId);if(!meta||!['queued','held'].includes(meta.state))throw Error('unfinished metadata claim required');
  const q=f.db.prepare("SELECT * FROM agent_directory_queue WHERE task_id=? ORDER BY accepted_order DESC LIMIT 1").get(taskId) as any, t=f.store.turn(turnId);
  const runCount=f.db.prepare('SELECT COUNT(*) FROM capability_runs WHERE task_id=?').pluck().get(taskId),events=f.db.prepare("SELECT event_type FROM agent_events WHERE task_id=? AND event_type IN ('run.preparing','run.active','turn.dispatching','turn.started')").all(taskId);
  const claim=f.db.prepare('SELECT input_key FROM agent_candidate_workflow_claims WHERE task_id=?').get(taskId) as any;
  if(q?.state!=='canceled'||q.run_id!==null||t?.status!=='canceled'||t.run_id!==null||t.task_id!==taskId||!claim||t.client_input_id!==claim.input_key||runCount!==0||events.length||f.runs.runForTask(taskId)||f.runs.closingForTask(taskId))throw Error('exact no-start/cancellation not proven');
  // This fixture has no production Workflow effect beyond the candidate task acceptance, and no native launch.
  // A production release also needs the actual complete operation set and side-effect receipt boundary.
  const receipt={taskId,turnId,queueId:q.queue_id,claimId:meta.id,tag:'explicitly-canceled-before-any-fixture-run',runCount,events};
  if(f.db.prepare("UPDATE r7_meta SET state='no_effect',receipt=? WHERE id=? AND state IN ('queued','held')").run(JSON.stringify(receipt),meta.id).changes!==1)throw Error('no-effect update mismatch');
  return receipt;
 });lane.wake();return result;
}
it('C05 explicitly canceled never-started workflow can release precisely identified metadata claim; no blind release of active or unknown',async()=>{
 const f=setup('c05'),lane=new MetaLane(f),w=f.create('waiting workflow');expect(f.prepare(1).configured).toEqual([f.skillId(1)]);
 const shell=f.openTerminal('existing',f.work);const r=lane.claim(w,f.work,'cancel-no-native','private workflow');
 await until(()=>lane.workflow(w)?.state==='held',5000);expect(f.active(w)?.state).toBe('queued');expect(f.instFor(r.turn.turn_id)).toBeFalsy();
 expect(()=>releaseCanceledUnstarted(f,lane,w,r.turn.turn_id)).toThrow(/not proven/);
 const late=one(f,lane,'after-cancel',1,'unmanage');
 f.service.cancelQueued(w,r.turn.turn_id);await f.service.stop(w);
 expect(f.store.turn(r.turn.turn_id)?.status).toBe('canceled');expect(lane.workflow(w).state).toBe('held');expect(lane.ledger('after-cancel').state).toBe('queued');
 const group=await f.closeTerminal('existing',shell);expect(group?.state).toBe('stopped');expect(f.instFor(r.turn.turn_id)).toBeFalsy();
 const release=releaseCanceledUnstarted(f,lane,w,r.turn.turn_id);expect(lane.workflow(w).state).toBe('no_effect');
 await late;expect(lane.ledger('after-cancel').state).toBe('done');expect(()=>releaseCanceledUnstarted(f,lane,w,r.turn.turn_id)).toThrow(/unfinished/);
 log('C05',{release,workflow:lane.workflow(w),actualQueue:f.db.prepare('SELECT * FROM agent_directory_queue WHERE task_id=?').get(w),late:lane.ledger('after-cancel'),noDuplicateNative:!f.instFor(r.turn.turn_id),terminal:f.admission.get(shell.owner.owner_id)});
});
