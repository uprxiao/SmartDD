import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,statSync,realpathSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash} from 'node:crypto';
import {requireDeliveredSoftware} from './selected-verify.mjs';
const root='/private/tmp/willyou-a071-f3-start.5ceuwt4k',q=root+'/live-evidence/',rd=n=>JSON.parse(readFileSync(q+n+'.json')),save=(n,x)=>writeFileSync(q+n+'.json',JSON.stringify(x,null,2)+'\n',{flag:'wx',mode:384});
const app=rd('after-unlock-cold-result'),o=app.owned,db=o.exact.userData+'/smartdd.db';
function check(){
 assert.equal(o.identity.pid,85481);assert.equal(o.identity.startedAt,'darwin-proc-v1:1797101343:126262');
 assert.deepEqual(JSON.parse(execFileSync('/private/tmp/willyou-supplement-package.ms1rdqtf/package/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity',[String(o.identity.pid)])),o.identity);
 assert.equal(realpathSync(db),root+'/owned-node-a058/userData/smartdd.db');assert.equal(statSync(db).ino,122831564);
}
const dbRead=sql=>JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 1500',db,sql],{encoding:'utf8',timeout:4000})||'[]');
const obs=(...args)=>execFileSync('/usr/bin/python3',['-IB',root+'/observe-node.py',...args],{timeout:6000,encoding:'utf8'});
const first=rd('after-first-continue'),repeat=rd('after-repeat'),before=rd('cold-after-window');
const witness=rd('a65-first-software-work-original-accepted');
const repeated=rd('repeat-check');
assert(repeated.ok&&repeated.owner.pid===o.identity.pid);
assert.deepEqual(first.work,repeat.work);
const f=JSON.parse(readFileSync(root+'/node-f3-inputs.json'));
const records=Object.fromEntries(Object.entries(f).map(([label,row])=>[label,{id:witness.work[label].id,label,runId:repeat.work[label].work.runId,nodeId:row.nodeId,reviewerId:witness.members[row.reviewer]}]));
function verify(m){
 assert.deepEqual(m.work.X,before.work.X);
 const z=m.work.Z,prior=before.work.Z;
 for(const key of Object.keys(z))if(key!=='original')assert.deepEqual(z[key],prior[key]);
 for(const key of Object.keys(prior.original))if(key!=='reason')assert.deepEqual(z.original[key],prior.original[key]);
 assert(['stable-member-busy-or-unknown','work-paused-or-terminal'].includes(z.original.reason));
 const y=m.work.Y;assert.deepEqual(y.decisions,first.work.Y.decisions);
 for(const k of ['admissionId','admissionSequence','commonSequence','queueSource','memberId','taskId','turnId','attemptId','admissionDigest','requestDigest','clientInputId','inputDigest','sourceKind','acceptedAt','nativeTurnId'])assert.deepEqual(y.original[k],first.work.Y.original[k]);
 for(const k of ['workId','runId','confirmationId','requirementDigest','launchReceiptId','planId','planDigest'])assert.deepEqual(y.work[k],before.work.Y.work[k]);
 assert.equal(y.starts.find(i=>i.turnId===y.original.turnId).originalNativeStarts,1);assert.equal(y.budgets.filter(i=>i.issuedAt).length,1);
}
check();assert.deepEqual(requireDeliveredSoftware({dbRead,root},records.X),rd('a71-origin-x-actual-software-gate-and-delivery'));
verify(first);verify(repeat);
if(process.argv[2]==='--offline'){
 const z=structuredClone(first);z.work.Z.original.reason='invalid';assert.throws(()=>verify(z));
 for(const key of ['admissionSequence','turnId','requestDigest','taskId','commonSequence']){
 const n=structuredClone(first);n.work.Z.original[key]='wrong';assert.throws(()=>verify(n));
 }
 console.log('Z clock-independent check on original error and 6 negative controls');process.exit(0)
}
assert.equal(process.argv[2],'--observe');
const start=Date.now();let last='',at=start;
while(Date.now()-start<1260000){
 check();const m=JSON.parse(obs('--live-observation'));verify(m);
 const y=m.work.Y;
 const update=JSON.stringify([y.work.state,y.original.turnState,y.attempts.map(a=>[a.node,a.state]),y.ledger.length,dbRead("select max(rowid) id from agent_items where task_id in (select task_id from bot_work_actor_bindings where work_id='"+y.work.workId+"')")[0].id]);
 if(last!==update){last=update;at=Date.now();console.log(new Date().toISOString(),last);}
 if(y.work.state==='delivered'&&y.original.turnState==='completed'&&y.original.admissionState==='released'){
  check();obs('--snapshot','selected-terminal');verify(rd('selected-terminal'));const data=requireDeliveredSoftware({dbRead,root},records.Y);
  save('a71-origin-y-actual-software-gate-and-delivery',data);console.log('verified Y and original Z');process.exit(0);
 }
 if(['blocked','failed','cancelled'].includes(y.work.state)||Date.now()-at>420000){save('y-postrepeat-stop',m);throw Error(update)}
 await delay(2200)
}
throw Error('Original observation maximum reached, inspect in place')
