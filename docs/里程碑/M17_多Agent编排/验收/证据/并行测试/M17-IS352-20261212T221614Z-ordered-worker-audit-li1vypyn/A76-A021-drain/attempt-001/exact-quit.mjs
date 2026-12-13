import {state,save,native,dir,identity,db,query} from './audit.mjs';
import {readFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import assert from 'node:assert/strict';
const pin=(f,h)=>assert.equal(createHash('sha256').update(readFileSync(dir+'/'+f)).digest('hex'),h);
pin('audit.mjs','a83da74640c9beb7b42355cb92981f7d5f89d7abf9a6b9dee6df95021a4781ec');
pin('exact','6fbae57e8774add1e2c9522c08ff70f50f7acc3daada219668340d80d18a6d28');
pin('audit-1797113802710.json','ff37598986f3c26967ee0a08caa3a959cb742672b43581464e2665f94f2dd088');
const before=JSON.parse(readFileSync(dir+'/audit-1797113802710.json','utf8'));
function guard(){
 const a=state();
 for(const key of ['identity','turns','terminal','events','admissions','tree','cli','worker','current'])assert.deepEqual(a[key],before[key]);
 assert.equal(a.worker.state,'stopped');assert.equal(a.worker.processes.length,0);
 assert.equal(a.parents.length,4);assert.equal(a.tree.descendants.length,2);
 assert(a.parents.every((l,i)=>l.replace(/ S[s]? [0-9:.]+ /,' ')==before.parents[i].replace(/ S[s]? [0-9:.]+ /,' ')));
 assert.deepEqual(query("select state from agent_directory_queue where state in ('queued','active')"),[]);
 return a;
}
function request(mode){
 const r=JSON.parse(execFileSync(dir+'/parent-and-child',[mode],{encoding:'utf8',timeout:12000}));
 assert.equal(r.pid,identity.pid);console.log(r);return r;
}
assert.equal(request('--check').state,'exact-isolated-app-available');
assert.equal(JSON.parse(readFileSync(dir+'/quit-request.json')).state,'requested-normal-quit');
if(native(identity.pid).state==='running'){
 const parent='48fe8157-4983-40f7-b9a7-9c8b565b61cb';
 const deps=query("select parent_task_id,child_task_id,delivery_state,result_revision from agent_delegations where delivery_state!='delivered'");
 assert.deepEqual(deps,[{parent_task_id:parent,child_task_id:'5311a58c-8692-4480-96a9-b549c2a8dcf1',delivery_state:'running',result_revision:0}]);
 const lead=query("select state,pid,ended_at from capability_runs where task_id='"+parent+"' order by rowid desc limit 1");
 assert.deepEqual(lead,[{state:'stopped',pid:72428,ended_at:'2026-12-12T22:09:14.468Z'}]);
 assert.equal(native(72428).state,'stopped');
 assert.deepEqual(query("select task_id from agent_goals where status='active'"),[]);
 save("exact-parent-and-child",{lead,deps});
 const v=guard();
 assert.equal(request('--observe').state,'observed-only');
 save('before-native-confirm',v);
 assert.equal(request('--confirm').state,'confirmed-original-normal-quit');
}
const stopAt=Date.now()+45000;
const checked=[14357,95145,95615,97679,95851];
while(Date.now()<stopAt&&checked.some(id=>native(id).state!=='stopped'))await pause(500);
const stopped=checked.map(pid=>({pid,after:native(pid)}));
const ended={at:new Date().toISOString(),stopped,wal:existsSync(db+'-wal'),shm:existsSync(db+'-shm')};
save('exit-check',ended);console.log(ended);assert(stopped.every(s=>s.after.state==='stopped')&&!ended.wal&&!ended.shm);
