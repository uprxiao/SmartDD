import {realpathSync,mkdirSync,writeFileSync,appendFileSync,readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {spawn, type ChildProcessWithoutNullStreams, execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {randomUUID, createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {openDbClient} from '@main/db/client';
import {runBundledMigrations} from '@main/db/migrations';
import {ProjectService} from '@main/core/projects/project-service';
import {SecretsStore} from '@main/secrets';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {DelegationService} from '@main/core/agent/delegation-service';
import {GitWorkspaces} from '@main/core/agent/git-workspaces';
import {MacProcessIdentityReader, type ProcessIdentity} from '@main/core/applications/process-identity';
import {Emitter,DriverError,type AgentDriver,type DriverInstance,type DriverOpenOptions,type TurnInput,type TurnStatus} from '@main/core/agent/driver';
import type {DriverId} from '@main/core/agent/capabilities';

const own='/private/tmp/d15-stability';
export const repo='/Users/liubu/hx/4.uprxiao/SmartDD';
const fixtureScript=join(own,'fixture-native.py');
const helper=join(repo,'out/native/willyou-process-identity');
export const sha=(buffer:Buffer|string)=>createHash('sha256').update(buffer).digest('hex');
export const delay=(ms:number)=>new Promise<void>(ok=>setTimeout(ok,ms));
export async function until<T>(label:string,fn:()=>T|Promise<T>,ms=15000):Promise<T>{
  const start=performance.now();let current;
  while(performance.now()-start<ms){current=await fn();if(current)return current;await delay(25);}
  throw Error('timeout '+label+' after '+Math.round(performance.now()-start)+'ms; last='+JSON.stringify(current));
}
type Events={at:number;nativeId:string;pid:number;kind:string;message?:any};
export class Instance implements DriverInstance {
  driverId='codex-app-server' as const; events=new Emitter();on=this.events.on.bind(this.events);
  nativeId='';child!:ChildProcessWithoutNullStreams;turns:TurnInput[]=[];history:string[]=[];options!:DriverOpenOptions;
  born:ProcessIdentity|null=null;live=false;exitPromise!:Promise<{code:number|null;signal:string|null}>;
  private pending=new Map<string,{ok:(m:any)=>void;no:(e:Error)=>void}>();
  private readyResolve!:(m:any)=>void; private readyReject!:(e:Error)=>void;
  constructor(private inspector:MacProcessIdentityReader,private eventLog:string){}
  private log(kind:string,message?:any){appendFileSync(this.eventLog,JSON.stringify({at:Date.now(),nativeId:this.nativeId,pid:this.child?.pid??-1,kind,...message===undefined?{}:{message}} satisfies Events)+'\n')}
  private onLine(line:string){
    const m=JSON.parse(line);this.log(m.kind,m);
    if(m.kind==='ready'){this.readyResolve(m);return;}
    if(m.kind==='started'){this.events.emit({type:'turn.started',nativeTurnId:m.nativeTurnId,clientInputId:m.clientInputId});}
    else if(m.kind==='done'){
      if(m.status==='completed')this.events.emit({type:'item.completed',nativeItemId:'message-'+m.nativeTurnId,itemType:'agentMessage',payload:{id:'message-'+m.nativeTurnId,type:'agentMessage',text:m.text}});
      this.events.emit({type:'turn.completed',nativeTurnId:m.nativeTurnId,status:m.status as TurnStatus});
    }
    const p=this.pending.get(m.request);if(p){this.pending.delete(m.request);if(m.kind==='error')p.no(Error(m.error));else p.ok(m);}
  }
  async open(o:DriverOpenOptions){
    assert(realpathSync(o.cwd).startsWith(own+'/'),'private fixture cwd only');this.options=o;this.nativeId=o.resumeNativeId??randomUUID();
    const ready=new Promise<any>((ok,no)=>{this.readyResolve=ok;this.readyReject=no;});
    this.child=spawn('/usr/bin/python3',['-u',fixtureScript,this.nativeId],{cwd:o.cwd,env:{PATH:'/usr/bin:/bin',HOME:join(own,'home'),PYTHONUNBUFFERED:'1'},detached:true,stdio:['pipe','pipe','pipe']});
    this.child.stdin.on('error',e=>this.log('stdin-error',String(e)));this.child.stderr.on('data',x=>this.log('fixture-stderr',x.toString()));
    createInterface({input:this.child.stdout}).on('line',l=>{try{this.onLine(l)}catch(e){this.log('parse-error',String(e));}});
    this.exitPromise=new Promise(resolve=>this.child.once('exit',(code,signal)=>{
      this.live=false;this.log('process-exited',{code,signal});for(const p of this.pending.values())p.no(Error('fixture process exited'));this.pending.clear();
      this.readyReject?.(Error('worker exited'));this.events.emit({type:'exit',code,signal});resolve({code,signal});
    }));
    await new Promise<void>((ok,no)=>{this.child.once('spawn',ok);this.child.once('error',no)});
    assert(this.child.pid);this.live=true;this.born=await until('native process identity',()=>this.inspector.read(this.child.pid!),3000);
    this.events.emit({type:'process',pid:this.child.pid});
    const timeout=setTimeout(()=>this.readyReject(Error('fixture ready timeout')),5000);
    try{const m=await ready;assert.equal(m.nativeId,this.nativeId);assert.equal(m.pid,this.child.pid);assert.equal(realpathSync(m.cwd),realpathSync(o.cwd));}finally{clearTimeout(timeout)}
    await o.beforeInitialize?.();o.assertStarting?.();
    return {nativeId:this.nativeId,confirmed:true,defaultModel:'d15-fixture-model'};
  }
  private request(kind:string,data:object={}){
    if(!this.live)throw new DriverError('EXITED','fixture is not live');
    const request=randomUUID();
    return new Promise<any>((ok,no)=>{
      const timer=setTimeout(()=>{this.pending.delete(request);no(Error('fixture request timeout '+kind))},5000);
      this.pending.set(request,{ok:m=>{clearTimeout(timer);ok(m)},no:e=>{clearTimeout(timer);no(e)}});
      this.child.stdin.write(JSON.stringify({kind,request,...data})+'\n');
    });
  }
  async startTurn(input:TurnInput){this.turns.push(input);const m=await this.request('start',{input});return {nativeTurnId:m.nativeTurnId};}
  async injectHistory(text:string){this.history.push(text);}
  async respond(){}
  async interrupt(){if(this.live)await this.request('interrupt');}
  async finish(text='fixture completed',artifact?:{filename:string;text:string}){return this.request('finish',{text,artifact});}
  async crash(){if(this.live)this.child.kill('SIGKILL');return this.exitPromise}
  async close(){if(!this.live)return;try{await this.request('close')}catch{};await Promise.race([this.exitPromise,delay(5000).then(()=>{if(this.live)this.child.kill('SIGTERM')})]);await this.exitPromise;}
}
export async function runtime(base:string, options:{recover?:boolean}={}){
  assert(realpathSync(base).startsWith(own+'/'));
  const db=openDbClient(join(base,'host.sqlite'));
  const migrations=runBundledMigrations(db.sqlite);
  const store=new AgentStore(db.sqlite),processes=new MacProcessIdentityReader(helper);
  const host={instanceId:randomUUID(),pid:process.pid,startedAt:processes.read(process.pid)?.startedAt??null};
  assert(host.startedAt);
  const oldRuns=options.recover?store.recoverOrphanRuns(host.instanceId):[];
  const instances:Instance[]=[];
  const driver:AgentDriver={id:'codex-app-server',command:'fixture-native',create:()=>{const i=new Instance(processes,join(base,'fixture-events.jsonl'));instances.push(i);return i;}};
  const runs=new AgentRunService({store,drivers:new Map([[driver.id,driver]]),processes,host});
  const secrets=new SecretsStore(db.db,{isAvailable:()=>false,encrypt:()=>{throw Error('no secret')},decrypt:()=>{throw Error('no secret')}});
  const projects=new ProjectService(db.db,secrets);
  const profile=(id:string)=>{assert(['main','worker'].includes(id),'fixture profile only');return {profileId:id,driverId:'codex-app-server' as const,name:id,revision:'d15-r1',available:true,trustedRead:true,models:['d15-fixture-model']};};
  const tasks=new AgentTaskService({store,runs,profileDriver:()=>driver.id,resolveLaunch:async x=>({driverId:driver.id,executable:{path:realpathSync('/usr/bin/python3'),version:'0.173.0'},env:{},stateRoot:join(base,'state'),compatibility:{fixture:true},extraArgs:[],model:'d15-fixture-model'})});
  const git=new GitWorkspaces({store,home:join(base,'home')});const blockedDrain=new Set<string>(),drainObservations:any[]=[];
  const co=new DelegationService({store,runs,tasks,git,profile,profiles:()=>[profile('main'),profile('worker')],roots:id=>[store.task(id)!.cwd],project:id=>({id:id??'fixture',name:'D15 fixture'}),drained:async runId=>{
    const row=store.run(runId);const groupStopped=await runs.drainNativeGroup(runId);
    const allowed=groupStopped&&!blockedDrain.has(runId);
    drainObservations.push({at:Date.now(),taskId:row?.task_id,runId,groupStopped,fixtureBusinessBlocked:blockedDrain.has(runId),allowed});
    return allowed;
  }});
  const createProject=(name:string,roots:string[])=>{
    for(const root of roots)mkdirSync(root,{recursive:true});
    return projects.createProject({name,aliases:[],description:'D15 synthetic fixture',rulesPath:null},roots.map((path,i)=>({path,label:'root'+i})));
  };
  const create=(title:string,cwd:string,projectId:string,mode=true)=>{
    const t=tasks.create({projectId,dirId:null,cwd,title,profileId:'main',tier:'ask'}).taskId;
    if(mode)co.setMode(t,true);return t;
  };
  const submit=async(id:string,text:string,key=randomUUID())=>{
    const before=performance.now();const receipt=await tasks.submit(id,{clientInputId:key,text,expectedSelectionRevision:tasks.snapshot(id).selectionRevision});
    return {receipt,ms:performance.now()-before,key};
  };
  function current(id:string){const r=runs.runForTask(id);if(!r)return;const bound=store.binding(r.bindingId)?.native_id;return instances.findLast(x=>x.live&&x.nativeId===bound);}
  async function active(id:string,text?:string,ms=20000){return until('active task '+id,()=>{
    const r=runs.runForTask(id),i=current(id);
    if(!r?.turnId||!i)return;
    const t=store.turn(r.turnId);if(t?.status!=='started'||(text&&!i.turns.some(x=>x.clientInputId===t.client_input_id&&x.text.includes(text))))return;
    return {runId:r.runId,turnId:r.turnId,instance:i,identity:i.born!,nativeId:i.nativeId,bindingId:r.bindingId,generation:r.generation};
  },ms);}
  const send=async(id:string,text:string,key=randomUUID())=>{const s=await submit(id,text,key);const a=await active(id,text);return {...s,...a};};
  const delegate=(parent:string,key:string,title:string,instructions:string,access:'read'|'write'='write')=>
    co.delegate(runs.runForTask(parent)!.runId,{requestKey:key,profileId:'worker',profileRevision:'d15-r1',model:'d15-fixture-model',title,instructions,access});
  async function finishParentNotifications(parents:string[]){
    // Only fixture parent notification turns can close here. No business operations.
    for(const task of parents){const r=runs.runForTask(task);const i=current(task);const t=r?.turnId?store.turn(r.turnId):undefined;
      if(r?.turnId&&i&&t?.status==='started'&&t.source_kind==='notification'){
        await i.finish('fixture parent acknowledges result');
      }}
  }
  async function waitChild(id:string,text:string,parents:string[]){
    return until('child ready '+id,async()=>{
      const r=runs.runForTask(id),i=current(id),t=r?.turnId?store.turn(r.turnId):undefined;
      if(r?.turnId&&i&&t?.status==='started'&&i.turns.some(x=>x.clientInputId===t.client_input_id&&x.text.includes(text)))return{runId:r.runId,turnId:r.turnId,instance:i,identity:i.born!,nativeId:i.nativeId,bindingId:r.bindingId,generation:r.generation};
      await finishParentNotifications(parents);return undefined;
    },20000);
  }
  async function close(){await co.close();for(const task of store.tasksWithQueue())for(const q of store.queuedTurns(task))tasks.cancelQueued(task,q.turn_id);await runs.closeAll();await Promise.all(instances.filter(i=>i.live).map(i=>i.close()));const identities=instances.map(i=>i.born).filter((x):x is ProcessIdentity=>!!x);
    await until('all worker identities stopped',()=>identities.every(i=>processes.state(i)==='stopped'),10000);
    const integrity=db.sqlite.pragma('integrity_check',{simple:true});db.close();return {integrity,identities,allStopped:true};}
  return {db,dbFile:join(base,'host.sqlite'),migrations: migrations.length,store,runs,tasks,instances,processes,host,oldRuns,co,createProject,create,submit,current,active,send,delegate,close,waitChild,finishParentNotifications,blockedDrain,drainObservations};
}
export type Runtime = Awaited<ReturnType<typeof runtime>>;
export function observeReceipt(f:Runtime,parent:string,child:string,rev?:number){
  const r=f.co.observe(parent,child)[0];if(rev!==undefined)assert.equal(r.resultRevision,rev);
  const proof=f.db.sqlite.prepare(`SELECT d.child_task_id AS taskId,a.attempt_id AS attemptId,a.child_turn_id AS turnId,t.run_id AS runId,b.binding_id AS bindingId,b.native_id AS nativeId, r.pid AS pid, r.process_started_at AS processStartedAt, a.ordinal AS ordinal,t.status AS status,a.notified_at AS notifiedAt FROM agent_delegations d JOIN agent_delegation_attempts a ON a.delegation_id=d.delegation_id JOIN agent_turns t ON t.turn_id=a.child_turn_id JOIN capability_runs r ON r.run_id=t.run_id JOIN agent_bindings b ON b.binding_id=r.binding_id WHERE d.child_task_id=? AND a.attempt_id=? AND b.task_id=d.child_task_id AND t.task_id=d.child_task_id AND b.native_confirmed_at IS NOT NULL`).get(child,r.attemptId);
  return {receipt:r,payload:r.body?.chunk?JSON.parse(r.body.chunk):null,proof};
}
export function activeSample(f:Runtime,label:string){
  const owned=f.instances.filter(i=>i.live&&i.born&&f.processes.state(i.born)==='running');
  const rss=owned.map(i=>({pid:i.born!.pid,startedAt:i.born!.startedAt,rssKiB:Number(execFileSync('/bin/ps',['-p',String(i.born!.pid),'-o','rss='],{encoding:'utf8'}).trim())}));
  return {label,at:new Date().toISOString(),hostRssMiB:process.memoryUsage().rss/(1024*1024),hostHeapMiB:process.memoryUsage().heapUsed/(1024*1024),workerCount:owned.length,workers:rss,workerTotalRssMiB:rss.reduce((n,p)=>n+p.rssKiB,0)/1024,activeDbRows:(f.db.sqlite.prepare("SELECT count(*) n FROM capability_runs WHERE state='active'").get() as any).n};
}
