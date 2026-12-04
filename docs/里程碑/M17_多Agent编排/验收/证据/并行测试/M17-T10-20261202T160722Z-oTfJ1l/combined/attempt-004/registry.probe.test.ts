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
 co=new DelegationService({store,runs,tasks:service,git:new GitWorkspaces({store,home:dir}),roots:()=>roots,profile,profiles:()=>[profile('a'),profile('b')],project:()=>({id:'fixture',name:'fixture'}),admissionPolicy:'conditional',drained:async()=>closeProof} as ConstructorParameters<typeof DelegationService>[0]);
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
 const cleanup=async()=>{terminals.closeAll();for(const [key,id] of native){if(ptys.has(key)){ptys.kill(key);await until(()=>!ptys.has(key),5000);}await until(()=>reader.state(id)==='stopped',5000);}const nativeFacts=[...native].map(([key,id])=>({key,id,state:reader.state(id),group:reader.ownedGroup(id)}));file(join(root,label+'.native-cleanup.json'),JSON.stringify(nativeFacts,null,2));controls.resolve?.open();controls.integrate?.open();closeProof=true;for(const i of instances){i.delayedExit=false;}await service.closePrewarms();await co.close();await runs.closeAll();await tick(80);const integrity=db.pragma('integrity_check'),foreign=db.pragma('foreign_key_check');file(join(root,label+'.cleanup.json'),JSON.stringify({integrity,foreign,sourceSHA:sha(source),instances:instances.length},null,2));db.close();git(work,'worktree','remove','--force',linked);rmSync(dir,{recursive:true,force:true});};
 cleanups.push(cleanup);
 return {dir,db,store,work,linked,other,home,source,skills,roots,service,tasks:service,runs,co,registry,projection,skillId,prepare,exclude,row,placements,managementEffects, setRevokeFault:(id:string|null)=>revokeFault=id,ptys,reader,admission,openTerminal,closeTerminal,instances,create,selectedIdle,send,change,instFor,switching,wClaim,owners,ownerHeld,resolving,projecting,controls,setProof:(value:boolean)=>{closeProof=value;}};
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
