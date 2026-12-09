import Database from 'better-sqlite3';
import {mkdtempSync,realpathSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {afterEach,expect,it} from 'vitest';
import {AgentStore} from '../core/agent/agent-store';
import type {ProcessIdentityReader,ProcessState} from '../core/applications/process-identity';
import {acquireBusinessHostOwnership,acquireDatabaseAccess,type BusinessHostOwnership} from './database-access-gate';
import {registerBusinessHostEpoch} from './business-host-ownership';
import {bundledMigrations,planMigrations,runMigrations,runBundledMigrations} from './migrations';
import {openManagedDatabase} from './managed-client';

const resources:Array<()=>void>=[];
afterEach(()=>{for(const close of resources.splice(0).reverse())close();});
const root=()=>{const dir=realpathSync(mkdtempSync(join(tmpdir(),'willyou-host-owner-')));resources.push(()=>rmSync(dir,{recursive:true,force:true}));return dir;};
const lock=async(dir:string)=>{const gate=await acquireBusinessHostOwnership(dir,{timeoutMs:50});resources.push(()=>gate.release());return gate;};
const reader=(observed:ProcessState):ProcessIdentityReader=>({read:()=>null,state:()=>observed});
const identity=(startedAt:string|null='fixture-process-birth')=>({instanceId:randomUUID(),pid:process.pid,startedAt});
function fixture(dir:string,gate:BusinessHostOwnership,oldGuarded:boolean,startedAt:string|null='fixture-process-birth'){
 const db=new Database(join(dir,'smartdd.db'));resources.push(()=>db.close());db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const old=identity(startedAt),store=new AgentStore(db);
 if(oldGuarded)registerBusinessHostEpoch(db,gate,old,reader('unknown'));
 const taskId=store.createTask({projectId:null,dirId:null,cwd:dir,title:'Private inert host owner fixture',selection:{profileId:'fixture',driverId:'codex-app-server',tier:'ask'}});
 const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:'fixture',continuation_hash:'a'.repeat(64),state_root:dir,cwd_identity:dir});
 const runId=randomUUID();store.insertRun({runId,taskId,projectId:null,driverId:'codex-app-server',generation:1,bindingId,owner:old,launchPlanHash:'b'.repeat(64)});
 const turn=store.acceptTurn({taskId,clientInputId:'private-host-guard-fixture',text:'Inert synthetic note',sourceKind:'user'}).turn;
 store.dispatchTurn(turn.turn_id,runId);store.startTurn(turn.turn_id,'synthetic-native');
 const snapshot=()=>({rows:db.prepare('SELECT * FROM capability_runs ORDER BY run_id').all(),turns:db.prepare('SELECT * FROM agent_turns ORDER BY turn_id').all(),events:db.prepare('SELECT * FROM agent_events ORDER BY seq').all(),epochs:db.prepare('SELECT * FROM business_host_epochs ORDER BY rowid').all()});
 return{db,store,old,runId,turnId:turn.turn_id,snapshot};
}

it('excludes another candidate owner while leaving the independent cooperative database protocol intact',async()=>{
 const dir=root(),other=root(),first=await lock(dir);writeFileSync(join(dir,'private-marker'),'unchanged');
 const shared=await acquireDatabaseAccess(dir,'shared',{timeoutMs:50});resources.push(()=>shared.release());
 await expect(acquireBusinessHostOwnership(dir,{timeoutMs:40})).rejects.toThrow('已有运行中的 WillYou 宿主');
 first.assertHeld();shared.assertHeld();(await lock(other)).assertHeld();
 expect(readFileSync(join(dir,'private-marker'),'utf8')).toBe('unchanged');
 first.release();const next=await lock(dir);next.assertHeld();expect(next.binding).toBe(first.binding);shared.assertHeld();
});

it.each(['running','unknown'] as const)('refuses legacy foreign owner %s before any recovery or new epoch',async observed=>{
 const dir=root(),gate=await lock(dir),f=fixture(dir,gate,false),before=f.snapshot();
 expect(()=>registerBusinessHostEpoch(f.db,gate,identity(),reader(observed))).toThrow('上一业务宿主尚未证明停止');
 expect(f.snapshot()).toEqual(before);
});

it('permits the original recovery only after a proved stopped legacy owner',async()=>{
 const dir=root(),gate=await lock(dir),f=fixture(dir,gate,false),before=f.snapshot(),next=identity();
 registerBusinessHostEpoch(f.db,gate,next,reader('stopped'));
 expect(f.snapshot().rows).toEqual(before.rows);expect(f.snapshot().turns).toEqual(before.turns);expect(f.snapshot().events).toEqual(before.events);
 const recovery=f.store.recoverOrphanRuns(next.instanceId);
 expect(recovery.map(r=>r.runId)).toEqual([f.runId]);expect(f.store.turn(f.turnId)?.status).toBe('unknown');
 expect(f.store.recoverOrphanRuns(next.instanceId)).toEqual([]);
});

it('recognizes a previously guarded epoch with no kernel birth after the same physical lease is reacquired, not a guessed new identity',async()=>{
 const dir=root(),first=await lock(dir),f=fixture(dir,first,true,null),before=f.snapshot();first.release();
 const nextGate=await lock(dir),next=identity(null);registerBusinessHostEpoch(f.db,nextGate,next,reader('unknown'));
 expect(f.snapshot().epochs).toHaveLength(2);expect(f.snapshot().rows).toEqual(before.rows);expect(f.snapshot().turns).toEqual(before.turns);
 expect(f.store.recoverOrphanRuns(next.instanceId).map(r=>r.runId)).toEqual([f.runId]);expect(f.store.turn(f.turnId)?.status).toBe('unknown');
});

it('never treats a current gate or another stored epoch as proof that a known live or unbound prior owner stopped',async()=>{
 const dir=root(),gate=await lock(dir),f=fixture(dir,gate,true),before=f.snapshot();
 expect(()=>registerBusinessHostEpoch(f.db,gate,identity(),reader('running'))).toThrow('上一业务宿主尚未证明停止');expect(f.snapshot()).toEqual(before);
 const otherRoot=root(),otherGate=await lock(otherRoot),otherDb=new Database(join(otherRoot,'smartdd.db'));otherDb.close();
 expect(()=>registerBusinessHostEpoch(f.db,otherGate,identity(),reader('unknown'))).toThrow('业务数据库与宿主所有权不一致');expect(f.snapshot()).toEqual(before);
});

it('adds a new migration contract without changing the preceding journal and rejects an older incompatible plan',()=>{
 const db=new Database(':memory:');resources.push(()=>db.close());const all=bundledMigrations(),old=all.slice(0,-1);
 expect(all.at(-1)?.tag).toBe('0055_business_host_epochs');runMigrations(db,old);
 const before=db.prepare('SELECT * FROM __drizzle_migrations ORDER BY id').all();db.exec("CREATE TABLE private_original(value TEXT);INSERT INTO private_original VALUES('unchanged')");
 expect(runBundledMigrations(db)).toEqual(['0055_business_host_epochs']);expect(db.prepare('SELECT * FROM __drizzle_migrations ORDER BY id').all().slice(0,-1)).toEqual(before);
 expect(db.prepare('SELECT * FROM private_original').all()).toEqual([{value:'unchanged'}]);expect(db.prepare('SELECT * FROM business_host_epochs').all()).toEqual([]);
 expect(()=>planMigrations(db,old)).toThrow('请使用更新版本的 WillYou');
});

it.skipIf(process.platform!=='darwin')('keeps the old schema and data while a legacy cooperative lease exists, then migrates under the business owner gate',async()=>{
 const dir=root(),file=join(dir,'smartdd.db'),old=new Database(file),all=bundledMigrations();
 try{runMigrations(old,all.slice(0,-1));old.exec("CREATE TABLE original_note(value TEXT);INSERT INTO original_note VALUES('unchanged')");}finally{old.close();}
 const before=new Database(file,{readonly:true,fileMustExist:true});const oldRows=before.prepare('SELECT * FROM __drizzle_migrations ORDER BY id').all();before.close();
 const legacy=await acquireDatabaseAccess(dir,'shared'),gate=await lock(dir);resources.push(()=>legacy.release());
 await expect(openManagedDatabase(file)).rejects.toThrow('仍有宿主使用数据库');gate.assertHeld();legacy.assertHeld();
 const retained=new Database(file,{readonly:true,fileMustExist:true});try{expect(retained.prepare('SELECT * FROM __drizzle_migrations ORDER BY id').all()).toEqual(oldRows);expect(retained.prepare('SELECT * FROM original_note').all()).toEqual([{value:'unchanged'}]);expect(retained.prepare("SELECT name FROM sqlite_master WHERE name='business_host_epochs'").get()).toBeUndefined();}finally{retained.close();}
 legacy.release();const current=await openManagedDatabase(file);try{
  gate.assertHeld();expect(current.sqlite.prepare('SELECT * FROM __drizzle_migrations ORDER BY id').all().slice(0,-1)).toEqual(oldRows);
  expect(current.sqlite.prepare('SELECT * FROM original_note').all()).toEqual([{value:'unchanged'}]);expect(()=>planMigrations(current.sqlite,all.slice(0,-1))).toThrow('请使用更新版本的 WillYou');
  registerBusinessHostEpoch(current.sqlite,gate,identity(),reader('unknown'));expect(current.sqlite.prepare('SELECT * FROM business_host_epochs').all()).toHaveLength(1);
 }finally{current.close();}
},20000);
