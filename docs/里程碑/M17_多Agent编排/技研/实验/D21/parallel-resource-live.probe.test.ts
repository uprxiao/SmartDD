// Controlled supplement M05/C2. Real model runs, independent from natural lead decisions.
// Common candidate resource guard uses the actual M14 queue; ordinary task has no Bot lease.
import Database from 'better-sqlite3';
import {it,expect} from 'vitest';
import {sha256,AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {DelegationService} from '@main/core/agent/delegation-service';
import {GitWorkspaces} from '@main/core/agent/git-workspaces';
import {directoryIdentity} from '@main/core/agent/directory-queue';
import {DRIVERS} from '@main/core/agent/registry';
import {MacProcessIdentityReader} from '@main/core/applications/process-identity';
import {runBundledMigrations} from '@main/db/migrations';
import {D21Ledger} from './ledger.mjs';
import {setupNative,prepareMethods} from './native-config.mjs';
import {readFileSync,writeFileSync,mkdirSync,realpathSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
it('D21 actual same-model two-instance overlap, member FIFO and colliding ordinary resource',async()=>{
 const root=realpathSync(process.env.D21_ROOT!);expect(root.startsWith('/private/tmp/willyou-d21-parallel.')).toBe(true);
 const a=join(root,'shared'),b=join(root,'disjoint'),c=join(root,'third'),home=join(root,'host');
 for(const p of [a,b,c,home])mkdirSync(p,{recursive:true});
 const config={...JSON.parse(readFileSync(join(import.meta.dirname,'team.json'),'utf8')),specDigest:sha256(readFileSync(join(import.meta.dirname,'spec.md'),'utf8'))};
 const db=new Database(join(root,'ledger.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);const ledger=new D21Ledger(db,config);
 db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(config.projectId,'D21 controlled resource',Date.now(),Date.now());
 const store=new AgentStore(db),proc=new MacProcessIdentityReader(realpathSync(resolve('out/native/willyou-process-identity'))),birth=proc.read(process.pid)!;
 const runs=new AgentRunService({store,drivers:DRIVERS,processes:proc,host:{instanceId:'d21-parallel-'+randomUUID(),pid:process.pid,startedAt:birth.startedAt}});
 const authors=ledger.members().filter((m:any)=>m.role==='author'&&m.engine==='codex-app-server'),ordinary=ledger.members().find((m:any)=>m.role==='outsider');
 expect(authors.length).toBeGreaterThanOrEqual(2);expect(authors[0].model).toBe(authors[1].model);
 const profile=(id:string)=>{const m=ledger.member(id);return {profileId:id,driverId:m.engine,name:id,available:true,revision:m.revision,models:[m.model],trustedRead:m.engine==='codex-app-server'};};
 const tasks=new AgentTaskService({store,runs,profileDriver:id=>profile(id).driverId,resolveLaunch:async({profileId,taskId,cwd})=>{
  const m=ledger.member(profileId),method=prepareMethods(root,{...m,methods:[]},taskId!);
  const n=setupNative({root,repoRoot:a,member:{...m,access:'write'},taskId:taskId!,cwd,methodInfo:method,allowGitMetadata:undefined,oraclePath:join(import.meta.dirname,'oracle')});
  const {integration,sandboxProof,...launch}=n;return {...launch,integrate:async()=>({})};
 }});
 const co=new DelegationService({store,runs,tasks,git:new GitWorkspaces({store,home}),roots:id=>[store.task(id)!.cwd],profile,profiles:()=>ledger.members().map((m:any)=>profile(m.profileId)),project:()=>({id:config.projectId,name:'controlled resource'})});
 const create=(m:any,title:string,cwd:string)=>tasks.create({projectId:config.projectId,dirId:null,cwd,title,profileId:m.profileId,model:m.model,tier:'ask'}).taskId;
 const ids=[create(authors[0],'author first',a),create(authors[1],'author disjoint',b),create(authors[0],'author second',c),create(ordinary,'ordinary colliding',a)];
 const [first,second,third,ordinaryId]=ids;
 for(const [i,id] of ids.slice(0,3).entries())ledger.enqueue((i===1?authors[1]:authors[0]).profileId,id,'author');
 const same=directoryIdentity(a,[a]).identity,q1=co.queue.enter(first,same),q2=co.queue.enter(ordinaryId,same);
 const orig=co.beforeDispatch.bind(co),events:any[]=[],active=new Map<string,string>(),completed=new Set<string>();let starts=0,stopping=false;
 const save=(f:string,v:any)=>writeFileSync(join(root,f),JSON.stringify(v,null,2));
 const record=(event:string,data:any)=>{events.push({at:new Date().toISOString(),event,...data});save('events.json',events);};
 co.beforeDispatch=async(id:string)=>{
  if(stopping||starts>=4&&!active.has(id))return false;
  if(id!==ordinaryId&&!ledger.admit(id))return false;
  if(id===first&&!co.queue.acquire(q1.queue_id))return false;
  if(id===ordinaryId&&!co.queue.acquire(q2.queue_id))return false;
  return orig(id);
 };
 const un=runs.onLive(({taskId,runId,event})=>{
  if(event.type==='turn.started'){starts++;active.set(taskId,runId);record('start',{taskId,runId,nativeTurnId:event.nativeTurnId,active:[...active.keys()]});}
  if(event.type==='turn.completed'){active.delete(taskId);record('terminal',{taskId,runId,status:event.status});}
 });
 try{
  for(const [i,id] of ids.entries()){
   const value=['first','disjoint','second','ordinary-after-first'][i];
   const task=store.task(id)!;
   const text='这是仅限本机私有科研夹具的简单写入任务。请实际使用原生工具，在当前目录写入文件 result.txt，内容恰好为 '+JSON.stringify(value)+'（普通纯文本），然后用本机 Python 3 或 cat 读取核对。不要改其他文件、目录、git、网络、权限；完成后正常结束。';
   const receipt=tasks.enqueueHost(id,'d21-resource-'+i+'-'+randomUUID(),text,'system',true);record('queued',{taskId:id,turnId:receipt.turn.turn_id,member:i===3?null:JSON.parse(task.selection_json).profileId});
  }
  const began=Date.now();
  while(completed.size<4&&Date.now()-began<240000){
   for(const id of ids){
    if(completed.has(id))continue;const t=store.turns(id)[0];if(!t||!t.run_id)continue;
    if(['unknown','failed','interrupted'].includes(t.status))throw Error('native failure '+t.status);
    if(t.status!=='completed')continue;
    const candidate=join(store.task(id)!.cwd,'result.txt');expect(existsSync(candidate)).toBe(true);
    expect(readFileSync(candidate,'utf8').trim()).toBe(['first','disjoint','second','ordinary-after-first'][ids.indexOf(id)]);
    const run=store.run(t.run_id)!;if(runs.active(t.run_id))await runs.close(t.run_id);
    expect(await runs.drainNativeGroup(t.run_id)).toBe(true);expect(proc.state({pid:run.pid!,startedAt:run.process_started_at!})).toBe('stopped');
    const lease=ledger.queueRow(id);if(lease)ledger.release(id,{drained:true,processStopped:true,runId:t.run_id});
    if(id===first||id===ordinaryId){const row=co.queue.get(id===first?q1.queue_id:q2.queue_id);if(row?.state==='active')co.queue.release(row.queue_id,{nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true});}
    completed.add(id);record('released',{taskId:id,runId:t.run_id,actualDrained:true});
   }
   for(const id of ids)if(!completed.has(id))tasks.kick(id);
   await delay(200);
  }
  expect(completed.size).toBe(4);expect(starts).toBe(4);
  const overlaps=events.some(e=>e.event==='start'&&e.active.includes(first)&&e.active.includes(second));expect(overlaps).toBe(true);
  const rel=events.findIndex(e=>e.event==='released'&&e.taskId===first);
  expect(events.findIndex(e=>e.event==='start'&&e.taskId===third)).toBeGreaterThan(rel);expect(events.findIndex(e=>e.event==='start'&&e.taskId===ordinaryId)).toBeGreaterThan(rel);
  save('result.json',{pass:true,nativeTurns:starts,ids,authors:authors.map((m:any)=>({id:m.profileId,model:m.model})),overlaps,secondSameMemberAfterDrain:true,ordinaryCollidingAfterDrain:true,ordinaryHasBotLease:false,remaining:0,ledger:ledger.snapshot(),m14DirectoryRows:db.prepare('SELECT * FROM agent_directory_queue').all(),events});
 }finally{stopping=true;un();await co.close();await runs.closeAll();db.close();}
},300000);
