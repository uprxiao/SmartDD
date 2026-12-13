import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {expression} from '/private/tmp/willyou-a071-f3-start.5ceuwt4k/geometry.mjs';
import {connectIes270} from './reconnect.mjs';
import {confirmOriginalCut,roster,fileIdentity} from './confirm.mjs';
const dir='/private/tmp/willyou-a058-post-continue.i5j9tg6f/',root='/private/tmp/willyou-a071-f3-start.5ceuwt4k/',ev=root+'live-evidence/',traceFile=ev+'after-unlock-cold-result.json';
const digest=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const rd=p=>JSON.parse(readFileSync(p)),save=(n,x)=>writeFileSync(dir+n+'.json',JSON.stringify(x,null,2)+'\n',{flag:'wx',mode:384});
const bundle='/private/tmp/willyou-supplement-package.ms1rdqtf/package/mac-arm64/WillYou.app',executable=bundle+'/Contents/MacOS/WillYou',identityTool=bundle+'/Contents/Resources/native/willyou-process-identity';
const dataPath=root+'owned-node-a058/userData',dbFile=dataPath+'/smartdd.db',asarDigest='91a4a0a4260785f1afeea37c5f2522e6555027beb1a2ee98aa4506047b8c73ac';
const stage=ev+'selected-terminal.json',trace=rd(traceFile),o=trace.owned,owner=o.identity;
assert.equal(digest(traceFile),'2a5f70750eae0ab12757016a8a3fcb022aefddf875eefe8bb54c31f81aa71208');
assert.equal(digest(stage),'d82481a01298fcb69147682f5b5c8d47ae7cc46be906c8d6fcfecda4ff7b8abe');
assert.equal(digest(ev+'a71-origin-y-actual-software-gate-and-delivery.json'),'1cb446a6b2136f7d0f4b2134c26be4c8862e20fd3a321460eb8613e8fb250d15');
assert.equal(digest(bundle+'/Contents/Resources/app.asar'),asarDigest);
assert.equal(digest(identityTool),'9a411649c1ce197276ed73446ad55c1ca418c9a3b46ff5e2f7940f15f51882c5');
const native=pid=>JSON.parse(execFileSync(identityTool,[String(pid)],{timeout:3000}));
const reg=rd(dir+'registered.json');
assert.equal(owner.pid,85481);assert.equal(owner.startedAt,'darwin-proc-v1:1797101343:126262');
assert.equal(o.target,'B5BE13348DA898A8709518ECCFDCE5B2');assert.equal(o.exact.home,'/private/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home');
assert.deepEqual(owner,reg.owner.app);assert(trace.error.message.includes('stable-member-busy-or-unknown'));
assert.equal(trace.stage,'same-db-new-pid-original-reader-and-writer-not-reissued');
const dbRead=sql=>JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 1500',dbFile,sql],{encoding:'utf8',timeout:4000})||'[]');
const hand=rd(root+'owned-node-a058/handoff.json');
assert.equal(digest(root+'owned-node-a058/handoff.json'),'138f329db6242d07a461a45b7e896435e0f2792c1898220e46fe874d1276500c');
const workIds=[...Object.values(hand.targets),hand.holder].map(x=>x.workId).sort();
function check(){
 assert.deepEqual(native(owner.pid),owner);assert.deepEqual(native(85479),reg.owner.parent);assert.equal(native(reg.observerPid).state,'running');
 assert.deepEqual(fileIdentity(dbFile),{device:'16777234',inode:'122831564'});
 assert(!existsSync(dir+'normal-quit.json'));
 assert.deepEqual(dbRead("select distinct work_id from bot_work_actor_bindings order by work_id").map(o=>o.work_id),workIds);
 assert.deepEqual(dbRead("select turn_id from agent_turns where status in ('started','dispatching','unknown') or (status='accepted' and (run_id is not null or started_at is not null or native_turn_id is not null))"),[]);
 assert.deepEqual(dbRead("select turn_id from agent_turns where status='accepted' order by turn_id").map(x=>x.turn_id),['471a07f1-1cf7-428c-8f4d-9c6cc4638b16','d58e92d1-d95a-4d27-8437-cf6a996c2892']);
 assert.deepEqual(dbRead("select state,turn_id,reason from bot_admissions where state!='released'"),[{state:'queued',turn_id:'d58e92d1-d95a-4d27-8437-cf6a996c2892',reason:'work-paused-or-terminal'}]);
 assert.deepEqual(dbRead("select 1 from bot_native_profile_probes where state='running'"),[]);
 const active=dbRead('select pid,task_id,process_started_at from capability_runs where ended_at is null');
 for(const r of active){
  assert.deepEqual(r,{pid:4951,task_id:'20f0edf6-fc67-4bd3-a3f6-692cf407a4ca',process_started_at:'darwin-proc-v1:1797102043:667839'});
  assert.equal(native(4951).startedAt,r.process_started_at);
 }
 const watch=JSON.parse(execFileSync('/usr/bin/python3',['-IB',root+'observe-node.py','--live-observation'],{timeout:5000}));
 assert.deepEqual(watch.work,rd(stage).work);
 return active;
}
check();
const app=await connectIes270({traceFile,executable,identityTool,dataPath,dbFile,trusted:o.exact.url,asarDigest});
try{
 const allowed=new Set(dbRead("select distinct task_id from bot_work_actor_bindings").map(row=>row.task_id));
 const tasks=async()=>roster(await app.invoke('agentTasks.list'),allowed);
 const expectedTaskIds=await tasks(),active=check();await delay(500);assert.deepEqual(await tasks(),expectedTaskIds);
 console.log({expectedTaskIds,active});assert.deepEqual(active,check());
 const mode=process.argv[2];
 if(mode==='--inspect')save('idle',{expectedTaskIds,active,at:new Date().toISOString()});
 else{
  assert.equal(mode,'--normal-quit');
  const idle=rd(dir+'idle.json');assert.deepEqual(idle.expectedTaskIds,expectedTaskIds);
  const nativeSeal={binarySha256:digest(dir+'confirm-final')};
  assert.equal(nativeSeal.binarySha256,'c2a94cf938290e89703954e3690adb8a9011225c21df2d6203aefb931f7879bd');
  const cut={owner,expectedTaskIds,beforeExitSha256:digest(stage),userData:dataPath,dbFile,snapshotDataIdentity:fileIdentity(dbFile),nativeSeal};
  await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});
  assert.deepEqual(await tasks(),expectedTaskIds);check();
  const ack=await app.mainEvaluate(expression((expected)=>{
   const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
   if(!E.app.isPackaged||process.pid!==85481||process.execPath!==expected.exe||E.app.getPath('userData')!==expected.userData||
     process.env.HOME!==expected.home||E.webContents.fromDevToolsTargetId(expected.id)?.getURL()!==expected.url)throw Error('wrong isolated App');
   setTimeout(()=>E.app.quit(),200);return true;
  },{...o.exact,id:o.target}));
  assert.equal(ack,true);save('normal-quit',{ack,at:new Date().toISOString(),owner,ports:[64261,app.inspectorPort],expectedTaskIds,active,focusEmulation:false});
  await app.close();
  if(expectedTaskIds.length)save('confirmation',await confirmOriginalCut(cut,{acknowledged:ack,expectedExitOwner:owner}));
  console.log(await app.waitForExit(40000));
 }
}finally{await app.close()}
