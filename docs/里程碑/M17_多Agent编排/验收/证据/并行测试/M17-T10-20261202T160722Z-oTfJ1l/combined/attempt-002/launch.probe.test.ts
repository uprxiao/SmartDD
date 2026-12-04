import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { afterEach, expect, it } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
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
 const dir=mkdtempSync(join(root,label+'-')); const work=join(dir,'project'),other=join(dir,'other'),home=join(dir,'home');[work,other,home].forEach(x=>mkdirSync(x));
 git(work,'init','-q');file(join(work,'.git/info/exclude'),'# USER\nkeep-me\n');
 const source=join(work,'.claude/skills/m17-safe/SKILL.md');file(source,'---\nname: m17-safe\ndescription: fixture\n---\nSynthetic marker\n');
 const db=new Database(join(dir,'db.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const store=new AgentStore(db);const registry=new CapabilityRegistryService(drizzle(db,{schema}),()=>[{runner:'claude',home,stateRoot:join(home,'.claude'),cwd:work,projectRoot:work,path:''}],()=>Date.now());
 const projection=new SkillProjectionService(drizzle(db,{schema}),registry);registry.scan();registry.adoptAll();
 const instances:Inst[]=[]; const make=(id:DriverId):AgentDriver=>({id,command:'offline fixture',create:()=>{const i=new Inst(id);instances.push(i);return i;}});
 const runs=new AgentRunService({store,drivers:new Map([['codex-app-server',make('codex-app-server')],['claude-sdk',make('claude-sdk')]]),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'r7',pid:process.pid,startedAt:null}});
 const driver=(p:string):DriverId=>p==='a'?'codex-app-server':'claude-sdk';
 let controls: {target?:string,resolve?:ReturnType<typeof gate>,integrate?:ReturnType<typeof gate>,denyResolve?:boolean,doProject?:boolean}={};
 const resolving:string[]=[],projecting:any[]=[];let closeProof=true,co:DelegationService;
 const owners=(id:string)=>db.prepare("SELECT owner_id,run_id,state FROM agent_candidate_shared_owners WHERE task_id=? ORDER BY rowid").all(id) as any[];
 const resolver:LaunchResolver=async i=>{
  const target=controls.target===i.taskId&&i.profileId==='a';
  if(target){resolving.push(i.taskId!);if(controls.resolve)await controls.resolve.promise;if(controls.denyResolve)throw Error('local fixture rejected before run');}
  return {driverId:driver(i.profileId),executable:{path:'/synthetic',version:i.profileId==='a'?'0.169.0':'2.1.326'},env:{},stateRoot:join(dir,'state',i.profileId),compatibility:{account:i.profileId},extraArgs:[],settingSources:['project'],
   integrate:async c=>{if(target&&controls.doProject){
    const old=readFileSync(join(work,'.git/info/exclude'),'utf8');
    const r=projection.prepare({runner:'codex',home,stateRoot:join(home,'.codex'),cwd:work,runRoot:join(dir,'runs',c.runId),nativeLogin:false});
    const now=readFileSync(join(work,'.git/info/exclude'),'utf8');
    projecting.push({runId:c.runId,configured:r.configured,issues:r.issues,sourceSHA:sha(source),excludeBefore:old,excludeAfter:now,owners:owners(i.taskId!)});
    if(controls.integrate)await controls.integrate.promise;
   }return undefined;}
  };
 };
 const service=new AgentTaskService({store,runs,profileDriver:driver,resolveLaunch:resolver});
 const profile=(p:string)=>({profileId:p,driverId:driver(p),name:p,revision:'r1',available:true,trustedRead:false,models:['fixture']});
 co=new DelegationService({store,runs,tasks:service,git:new GitWorkspaces({store,home:dir}),roots:()=>[work,other],profile,profiles:()=>[profile('a'),profile('b')],project:()=>({id:'fixture',name:'fixture'}),admissionPolicy:'conditional',drained:async()=>closeProof} as ConstructorParameters<typeof DelegationService>[0]);
 const create=(title:string,cwd=work)=>service.create({projectId:null,dirId:null,cwd,title,profileId:'a',tier:'ask'}).taskId;
 const instFor=(id:string)=>instances.find(x=>x.turns.some(t=>t.clientInputId===store.turn(id)?.client_input_id));
 const send=async (id:string,text:string)=>{const r=await service.submit(id,{clientInputId:randomUUID(),text,expectedSelectionRevision:service.snapshot(id).selectionRevision});await until(()=>!!instFor(r.turnId),5000);return instFor(r.turnId)!};
 const change=(id:string,p:string)=>service.switchProfile(id,p,service.snapshot(id).selectionRevision);
 const selectedIdle=async(id:string)=>{const orig=await send(id,'first');orig.finish();await until(()=>service.status(id)==='completed');await change(id,'b');const claude=await send(id,'second');claude.finish();await until(()=>service.status(id)==='completed');return {orig,claude};};
 const switching=(id:string)=>!!db.prepare("SELECT json_extract(payload,'$.switching') FROM agent_events WHERE task_id=? AND event_type='selection.switching' ORDER BY seq DESC LIMIT 1").pluck().get(id);
 const wClaim=(id:string)=>co.acceptCandidateWorkflow(id,randomUUID(),'private workflow');
 const ownerHeld=(id:string)=>owners(id).find(x=>x.state==='held');
 const cleanup=async()=>{controls.resolve?.open();controls.integrate?.open();closeProof=true;for(const i of instances){i.delayedExit=false;}await service.closePrewarms();await co.close();await runs.closeAll();await tick(80);const integrity=db.pragma('integrity_check'),foreign=db.pragma('foreign_key_check');file(join(root,label+'.cleanup.json'),JSON.stringify({integrity,foreign,sourceSHA:sha(source),instances:instances.length},null,2));db.close();rmSync(dir,{recursive:true,force:true});};
 cleanups.push(cleanup);
 return {dir,db,store,work,other,home,source,service,runs,co,registry,projection,instances,create,selectedIdle,send,change,instFor,switching,wClaim,owners,ownerHeld,resolving,projecting,controls,setProof:(value:boolean)=>{closeProof=value;}};
}
it('L01 preserves speculative resume with no workflow and binds owner; foreground reuses original session',async()=>{
 const f=setup('l01'),t=f.create('ordinary');
 const {orig}=await f.selectedIdle(t);f.controls.target=t;
 await f.change(t,'a');await until(()=>!f.switching(t),5000);
 const bound=()=>f.ownerHeld(t)?.run_id;
 const warmed=await until(()=>f.instances.length===3&&!!f.instances[2].opened&&!!bound(),2000).then(()=>true,()=>false);
 log('L01',{warmed,instances:f.instances.length,resolving:f.resolving.length,owners:f.owners(t)});
 expect(warmed).toBe(true);const warm=f.instances[2];expect(warm.opened?.resumeNativeId).toBe(orig.nativeId);expect(warm.turns).toEqual([]);
 expect(await f.send(t,'third')).toBe(warm);expect(warm.turns.map(t=>t.text)).toEqual(['third']);warm.finish();
});
it('L02 pending/active workflow prevents new background resolve on same root but not independent root; no speculative queue row',async()=>{
 const f=setup('l02'),t=f.create('ordinary'),u=f.create('unrelated',f.other),w=f.create('workflow');
 await f.selectedIdle(t);await f.selectedIdle(u);
 const wReceipt=f.wClaim(w);await until(()=>!!f.instFor(wReceipt.turn.turn_id),5000);
 f.controls.target=t;await f.change(t,'a');await until(()=>!f.switching(t),5000);
 const sameRootCalls=f.resolving.length,sameQueue=f.co.queue.forTask(t),sameOwner=f.ownerHeld(t);
 f.controls.target=u;await f.change(u,'a');await until(()=>!f.switching(u),5000);
 const unrelated=await until(()=>f.instances.some(i=>!!i.opened?.resumeNativeId&&i.opened.cwd===f.other)&&!!f.ownerHeld(u)?.run_id,2000).then(()=>true,()=>false);
 log('L02',{sameRootCalls,sameQueue,sameOwner,unrelated,independentResolve:f.resolving.filter(x=>x===u).length});
 expect(sameRootCalls).toBe(0);expect(sameQueue).toBeFalsy();expect(sameOwner).toBeFalsy();expect(unrelated).toBe(true);f.instFor(wReceipt.turn.turn_id)!.finish();
});
it('L03 pending workflow during pre-run launch resolution retains ownership until resolver settles, then skips new prewarm',async()=>{
 const f=setup('l03'),t=f.create('ordinary'),w=f.create('workflow');
 await f.selectedIdle(t);f.controls.target=t;f.controls.resolve=gate();await f.change(t,'a');await until(()=>f.resolving.length===1,5000);
 const pre=f.ownerHeld(t);const receipt=f.wClaim(w);await tick(150);
 const during={owner:pre,workflow:f.co.queue.forTask(w)?.state,started:!!f.instFor(receipt.turn.turn_id)};
 log('L03-before',{during,instances:f.instances.length});
 try{expect(pre?.run_id).toBeNull();expect(during.workflow).toBe('queued');expect(during.started).toBe(false);}
 finally{f.controls.resolve.open();}
 await until(()=>!!f.instFor(receipt.turn.turn_id),5000);expect(f.ownerHeld(t)).toBeFalsy();expect(f.instances.filter(i=>i.opened?.resumeNativeId).length).toBe(0);
 log('L03-after',{owners:f.owners(t),workflow:f.co.queue.forTask(w)?.state});
 f.instFor(receipt.turn.turn_id)!.finish();
});
it('L04 actual project Skill projection effect and shared Git exclude before receipt: no handover until integration settles and drain is proved',async()=>{
 const f=setup('l04'),t=f.create('ordinary'),w=f.create('workflow');
 await f.selectedIdle(t);f.controls.target=t;f.controls.doProject=true;f.controls.integrate=gate();
 await f.change(t,'a');
 const projected=await until(()=>f.projecting.length===1,3000).then(()=>true,()=>false);
 if(!projected){log('L04',{projected,instanceCount:f.instances.length});expect(projected).toBe(true);return}
 const p=f.projecting[0]; f.setProof(false); const receipt=f.wClaim(w);await tick(150);
 let phase={owners:f.owners(t),workflow:f.co.queue.forTask(w)?.state,started:!!f.instFor(receipt.turn.turn_id),projection:p,closeBeforeReceipt:f.instances[2].closed};
 log('L04-before',phase);
 try{expect(p.configured.length).toBe(1);expect(p.excludeBefore).toBe('# USER\nkeep-me\n');expect(p.excludeAfter).toContain('/.agents/skills/m17-safe');expect(p.owners.at(-1)).toMatchObject({state:'held',run_id:p.runId});expect(phase.workflow).toBe('queued');expect(phase.started).toBe(false);expect(phase.closeBeforeReceipt).toBe(0);}
 finally{f.controls.integrate.open();}
 await until(()=>f.store.run(p.runId)?.state==='stopped'||f.store.run(p.runId)?.state==='failed',5000);
 await tick(100);expect(f.ownerHeld(t)?.run_id).toBe(p.runId);expect(f.co.queue.forTask(w)?.state).toBe('queued');
 const afterReturn={owner:f.ownerHeld(t),workflow:f.co.queue.forTask(w)?.state,run:f.store.run(p.runId)?.state};
 f.setProof(true);await until(()=>!!f.instFor(receipt.turn.turn_id),5000);expect(f.ownerHeld(t)).toBeFalsy();expect(sha(f.source)).toBe(p.sourceSHA);
 log('L04-after',{afterReturn,finalOwners:f.owners(t),workflow:f.co.queue.forTask(w)?.state,sourceUnchanged:sha(f.source)===p.sourceSHA});f.instFor(receipt.turn.turn_id)!.finish();
});
it('L05 failed pre-run resolution releases exact new claim; later foreground different operation starts once',async()=>{
 const f=setup('l05'),t=f.create('ordinary');
 await f.selectedIdle(t);f.controls.target=t;f.controls.denyResolve=true;
 await f.change(t,'a');await until(()=>!f.switching(t),5000);const after=f.owners(t);
 log('L05-before',{after,resolveCount:f.resolving.length});
 expect(after.length).toBe(3);expect(after.at(-1)).toMatchObject({run_id:null,state:'released'});expect(f.ownerHeld(t)).toBeFalsy();
 f.controls.denyResolve=false;const fresh=await f.send(t,'new foreground');expect(fresh.turns.length).toBe(1);fresh.finish();
 log('L05-after',{owners:f.owners(t),foregroundOne:fresh.turns.length});
});

it('L06 stop during pre-run resolver retains exact owner until pending host operation returns; no speculative native run',async()=>{
 const f=setup('l06'),t=f.create('ordinary'),w=f.create('workflow');
 await f.selectedIdle(t);f.controls.target=t;f.controls.resolve=gate();await f.change(t,'a');await until(()=>f.resolving.length===1,5000);
 const owner=f.ownerHeld(t);expect(owner?.run_id).toBeNull();const receipt=f.wClaim(w);
 const stopped=f.service.stop(t);await tick(100);
 const during={owner:f.ownerHeld(t),workflow:f.co.queue.forTask(w)?.state,started:!!f.instFor(receipt.turn.turn_id),instances:f.instances.length};
 log('L06-before',during);
 try{expect(during.owner?.owner_id).toBe(owner.owner_id);expect(during.workflow).toBe('queued');expect(during.started).toBe(false);expect(during.instances).toBe(2);}
 finally{f.controls.resolve.open();}
 await stopped;await until(()=>!!f.instFor(receipt.turn.turn_id),5000);
 expect(f.ownerHeld(t)).toBeFalsy();expect(f.instances.filter(i=>i.opened?.resumeNativeId).length).toBe(0);
 log('L06-after',{owners:f.owners(t),workflow:f.co.queue.forTask(w)?.state});f.instFor(receipt.turn.turn_id)!.finish();
});

it('L07 stop during real projection integration retains ownership until callback and drain settle',async()=>{
 const f=setup('l07'),t=f.create('ordinary'),w=f.create('workflow');
 await f.selectedIdle(t);f.controls.target=t;f.controls.doProject=true;f.controls.integrate=gate();
 await f.change(t,'a');await until(()=>f.projecting.length===1,5000);
 const p=f.projecting[0];f.setProof(false);
 const receipt=f.wClaim(w);const stopped=f.service.stop(t);await tick(150);
 const during={owner:f.ownerHeld(t),workflow:f.co.queue.forTask(w)?.state,closeBeforeReceipt:f.instances[2].closed,workflowStarted:!!f.instFor(receipt.turn.turn_id)};
 log('L07-before',during);
 try{expect(during.owner?.run_id).toBe(p.runId);expect(during.workflow).toBe('queued');expect(during.closeBeforeReceipt).toBe(0);expect(during.workflowStarted).toBe(false);}
 finally{f.controls.integrate.open();}
 await stopped;await until(()=>['stopped','failed'].includes(f.store.run(p.runId)?.state??''),5000);
 expect(f.ownerHeld(t)?.run_id).toBe(p.runId);expect(f.co.queue.forTask(w)?.state).toBe('queued');
 f.setProof(true);await until(()=>!!f.instFor(receipt.turn.turn_id),5000);expect(f.ownerHeld(t)).toBeFalsy();
 expect(f.instances[2].turns).toEqual([]);log('L07-after',{owners:f.owners(t),workflow:f.co.queue.forTask(w)?.state,sourceUnchanged:sha(f.source)===p.sourceSHA});
 f.instFor(receipt.turn.turn_id)!.finish();
});
it('L08 boundary observation: independent registry revocation also touches the real shared Git exclude; not coordinated by speculative lifecycle',async()=>{
 const f=setup('l08'),w=f.create('workflow');const sourceSHA=sha(f.source);
 const r=f.projection.prepare({runner:'codex',home:f.home,stateRoot:join(f.home,'.codex'),cwd:f.work,runRoot:join(f.dir,'projected'),nativeLogin:false});
 expect(r.configured.length).toBe(1);const path=join(f.work,'.git/info/exclude'),before=readFileSync(path,'utf8');expect(before).toContain('/.agents/skills/m17-safe');
 const receipt=f.wClaim(w);await until(()=>!!f.instFor(receipt.turn.turn_id),5000);
 // Legitimate host-owned capability revocation on isolated repo; the driver fixture writes nothing.
 f.projection.revoke(r.configured[0]);const after=readFileSync(path,'utf8');
 expect(after).toBe('# USER\nkeep-me\n');expect(sha(f.source)).toBe(sourceSHA);
 log('L08',{outcome:'unsupported-independent-registry-mutation',workflow:f.co.queue.forTask(w)?.state,before,after,sourceUnchanged:sha(f.source)===sourceSHA});
 expect(f.co.queue.forTask(w)?.state).toBe('active');f.instFor(receipt.turn.turn_id)!.finish();
});
