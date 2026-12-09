import { it, expect, vi, afterAll } from 'vitest';
import Database from 'better-sqlite3';
import { writeFileSync, mkdirSync, realpathSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { catalogAccount, type CatalogObserver } from './drivers/codex-catalog';
import { SubscriptionCatalogs } from './subscription-catalog';
import { CodexAppServerInstance } from './drivers/codex-app-server';
import type { JsonlRpcPeer } from './jsonl-rpc';
import { FakeChild,FakeAppServer,until,tick } from './test-doubles';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore } from './agent-store';
import { AgentRunService,type OpenRunInput } from './agent-run-service';
import { DriverError, Emitter, type AgentDriver, type DriverInstance, type DriverOpenOptions, type TurnInput, type DriverEvent } from './driver';
import type { ProcessIdentityReader } from '../applications/process-identity';

// Pure controlled, schema-shaped account/catalog observations only. No
// credential, native executable, tool, endpoint or externally-issued request.
const root=realpathSync(process.env.WY_DEV111_SCOPE_ROOT!);
const observations:Record<string,unknown>[]=[];
const record=(id:string,value:Record<string,unknown>)=>observations.push({id,...value});
const account=(userId:string|null,email:string|null)=>({requiresOpenaiAuth:true,userId,account:{type:'chatgpt',email,planType:'pro',workspaceName:null}});
const fixtureModelA={id:'fixture-slate',name:'Slate',efforts:['high']};
const fixtureModelB={id:'fixture-moss',name:'Moss',efforts:['medium']};
const readAccount=(body:unknown)=>{const call=vi.fn(async()=>body);return {call,promise:catalogAccount({call} as unknown as JsonlRpcPeer)};};
function memoryCatalog(){const db=new Database(':memory:');db.exec('CREATE TABLE app_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL,updated_at INTEGER NOT NULL)');return {db,catalog:new SubscriptionCatalogs(db)};}
afterAll(()=>writeFileSync(join(root,'evidence','controlled-observations.json'),JSON.stringify({kind:'pure test protocol observations, not actual native/account/permission',pid:process.pid,observations,actualNativeCalls:0,actualAccountCalls:0,actualProviderCalls:0,externalRequests:0},null,2)+'\n',{mode:0o600}));

it('DEV111 existing account query uses proactive refresh false and reports only known account metadata (green observation)',async()=>{
 expect(root).toMatch(/^\/private\/tmp\/willyou-dev111-codex-scope-review\.[A-Za-z0-9]+$/);
 expect(process.env.HOME).toBe(join(root,'home'));expect(process.env.CODEX_HOME).toBe(join(root,'codex-home'));
 expect(lstatSync(root).mode&0o077).toBe(0);
 const known=readAccount(account('fixture-user-a','a@example.invalid'));const digest=await known.promise;
 const empty=readAccount({requiresOpenaiAuth:true,account:null,userId:null});
 const unverified=await empty.promise;
 record('existing-account-read',{method:'account/read',refreshToken:false,nonsecretDigestPresent:typeof digest==='string'&&digest.length===64,unknownRecognized:unverified===undefined});
 expect(known.call).toHaveBeenCalledExactlyOnceWith('account/read',{refreshToken:false},3500);
 expect(empty.call).toHaveBeenCalledExactlyOnceWith('account/read',{refreshToken:false},3500);
 expect(digest).toMatch(/^[a-f0-9]{64}$/);expect(unverified).toBeUndefined();
});

it('DEV111 proposed scoped identity: distinct schema userId must remain distinct (red until precise identity contract)',async()=>{
 // Both official chatgpt Account shapes have nullable email; userId is the
 // explicitly named top-level value. Same display metadata is not identity.
 const a=await readAccount(account('fixture-user-a','same@example.invalid')).promise;
 const b=await readAccount(account('fixture-user-b','same@example.invalid')).promise;
 const idOnly=await readAccount(account('fixture-user-c',null)).promise;
 record('schema-userId',{distinctIdentity:a!==b,validUserIdWithNullableEmailObserved:!!idOnly});
 expect(a).toBeTruthy();expect(b).toBeTruthy();
 expect({distinctIdentity:a!==b,validUserIdWithNullableEmailObserved:!!idOnly}).toEqual({distinctIdentity:true,validUserIdWithNullableEmailObserved:true});
});

it('DEV111 proposed strict scoped catalog: model-list confirmed without observed account is still not ready (red)',async()=>{
 const {db,catalog}=memoryCatalog();
 try{
  const observed=await catalog.read('fixture-scope',async()=>({confirmed:true,models:[fixtureModelA]}),'wait','fixture-account-a');
  record('unverified-account-catalog',{status:observed.status,models:observed.models.map(x=>x.id),diskCacheRows:db.prepare('SELECT count(*) n FROM app_settings').pluck().get()});
  expect(observed.status).not.toBe('ready');
 }finally{db.close();}
});

it('DEV111 proposed strict scoped catalog: legitimate account change during deferred refresh invalidates original expected owner (red)',async()=>{
 const {db,catalog}=memoryCatalog();
 try{
  const key='fixture-scope',expected='fixture-account-a';
  await catalog.read(key,async observer=>{observer.account?.(expected);return {confirmed:true,models:[fixtureModelA]};},'wait',expected);
  let release!:()=>void;const hold=new Promise<void>(r=>{release=r;});let entered=false;
  const refresh=catalog.read(key,async observer=>{entered=true;observer.account?.('fixture-account-b');await hold;return {confirmed:true,models:[fixtureModelB]};},'retry',expected);
  await until(()=>entered);const during=await refresh;release();await tick();await tick();
  const result=await catalog.read(key,async()=>{throw Error('No second synthetic observation');},'peek',expected);
  record('changed-expected-account',{initialRefreshStatus:during.status,finalStatus:result.status,models:result.models.map(x=>x.id),expectedOriginalOwnerUnchanged:true});
  expect(result.status).not.toBe('ready');expect(result.models.some(x=>x.id===fixtureModelB.id)).toBe(false);
 }finally{db.close();}
});

it('DEV111 proposed scoped account-update lifecycle: a normal account notification before first catalogue use must not reuse old rows (red)',async()=>{
 const child=new FakeChild();let owner='a';const events:DriverEvent[]=[];
 const server=new FakeAppServer(child,(m,s)=>{
  if(m.method==='initialize')s.reply(m.id,{userAgent:'fixture-only'});
  else if(m.method==='account/read'){expect(m.params).toEqual({refreshToken:false});s.reply(m.id,account('fixture-user-'+owner,owner+'@example.invalid'));}
  else if(m.method==='model/list')s.reply(m.id,{data:[{model:fixtureModelB.id,supportedReasoningEfforts:[{reasoningEffort:'medium'}]}]});
  else if(m.method==='thread/start')s.reply(m.id,{thread:{id:'fixture-thread'}});
  else if(m.method==='skills/list')s.reply(m.id,{data:[]});
 });
 const driver=new CodexAppServerInstance(()=>child.asChild());
 driver.on(e=>events.push(e));
 const first=await readAccount(account('fixture-user-a','a@example.invalid')).promise;
 const read=vi.fn(async(id:string)=>id===first?[fixtureModelA]:undefined);
 try{
  await driver.open({executable:{path:join(root,'not-an-executable'),version:'0.173.0'},cwd:root,env:{},tier:'ask',modelCache:{read,write:()=>{}}});
  await until(()=>read.mock.calls.length===1);owner='b';
  server.notify('account/updated',{authMode:'chatgpt',planType:'pro',reason:'unknown'});
  await until(()=>events.some(e=>e.type==='native'&&e.name==='account/updated'));
  const models=await driver.modelCatalog();
  record('account-update-before-catalog-use',{actualNotificationObserved:true,accountReadCount:server.calls('account/read').length,modelListCount:server.calls('model/list').length,usesPriorFixtureRow:models.some(x=>x.id===fixtureModelA.id),turnStartCount:server.calls('turn/start').length});
  expect(server.calls('turn/start')).toHaveLength(0);
  expect(models.some(x=>x.id===fixtureModelA.id)).toBe(false);
 }finally{await driver.close();}
});

class ControlledInstance implements DriverInstance {
 readonly emitter=new Emitter();turns:TurnInput[]=[];closed=false;
 on=this.emitter.on.bind(this.emitter);
 async open(o:DriverOpenOptions){this.emitter.emit({type:'process',pid:777});this.emitter.emit({type:'session',nativeId:'fixture-synthetic-thread'});return {nativeId:'fixture-synthetic-thread',confirmed:true};}
 async startTurn(t:TurnInput){this.turns.push(t);throw Error('Controlled no-issue boundary violated');}
 async respond(){throw Error('No response expected');}
 async interrupt(){}
 async close(){if(this.closed)return;this.closed=true;this.emitter.emit({type:'exit',code:0,signal:null});}
}

it('DEV111 actual local M14 dispatch: authority revoked while awaiting preissue check preserves accepted original, zero controlled native issue (green)',async()=>{
 const db=new Database(':memory:');db.pragma('foreign_keys=ON');runBundledMigrations(db);
 db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('fixture-project','Synthetic local project',1,1)");
 const store=new AgentStore(db),instances:ControlledInstance[]=[];
 const driver:AgentDriver={id:'codex-app-server',command:'no-executable',create:()=>{const i=new ControlledInstance();instances.push(i);return i;}};
 const processes:ProcessIdentityReader={read:pid=>({pid,startedAt:'darwin-proc-v1:'+pid+':1'}),state:()=> 'running'};
 const service=new AgentRunService({store,drivers:new Map([['codex-app-server',driver]]),processes,host:{instanceId:'fixture-host',pid:process.pid,startedAt:'darwin-proc-v1:1:1'}});
 const cwd=join(root,'fixture-cwd'),stateRoot=join(root,'fixture-state');mkdirSync(cwd,{mode:0o700});mkdirSync(stateRoot,{mode:0o700});
 const taskId=store.createTask({projectId:'fixture-project',dirId:null,cwd,title:'Synthetic accepted input',selection:{driverId:'codex-app-server',profileId:'fixture-profile',tier:'ask'}});
 let current=true,entered!:()=>void,release!:()=>void;const waiting=new Promise<void>(r=>{entered=r;}),hold=new Promise<void>(r=>{release=r;});
 const base:OpenRunInput={taskId,driverId:'codex-app-server',profileId:'fixture-profile',executable:{path:join(root,'no-real-cli'),version:'0.173.0'},cwd,env:{PATH:'/bin'},stateRoot,compatibility:{scope:'synthetic-only'},tier:'ask',
  assertCurrent:()=>{if(!current)throw new DriverError('REJECTED','Synthetic current authorization has ended');}};
 try{
  const run=await service.open(base);
  const accepted=store.acceptTurn({taskId,clientInputId:'fixture-original-input',text:'Count three inert paper labels.',sourceKind:'user'});
  const issue=service.dispatch(run.runId,accepted.turn.turn_id,{clientInputId:'fixture-original-input',text:'Count three inert paper labels.'},async()=>{entered();await hold;return true;});
  await waiting;current=false;release();
  await expect(issue).rejects.toThrow('Synthetic current authorization has ended');
  const turn=store.turn(accepted.turn.turn_id);
  record('async-preissue-revoked',{originalTurnState:turn?.status,controlledDriverStartCount:instances[0].turns.length,originalNativeTurn:turn?.native_turn_id??null});
  expect(turn?.status).toBe('accepted');expect(turn?.native_turn_id??null).toBeNull();expect(instances[0].turns).toHaveLength(0);
 }finally{release?.();await service.closeAll();db.close();}
});
