import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync,statSync,realpathSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readQueries,provePublished,sha,evidenceRoot as root} from './observe-retained.mjs';
import {loadFixture} from './ui-retained.mjs';
import {setTimeout as pause} from 'node:timers/promises';
assert.equal(dirname(realpathSync(fileURLToPath(import.meta.url))),root);
const read=k=>JSON.parse(readFileSync(join(root,k)));
const save=(k,x)=>writeFileSync(join(root,k),JSON.stringify(x,null,2)+'\n',{mode:0o600,flag:'wx'});
const owner=read('retained-evidence/owned-app-result.json').owned;
const {scope,before}=read('proof/initial-omission-proof.json'),{authorization}=read('proof/authorization-proof.json');
assert.equal(scope.workRunId,'af51ce5d-75fc-4d58-a344-ce722c255115');
const packageRoot='/private/tmp/willyou-review-dispatch-package.pjq2vjfz';
const app=packageRoot+'/package/mac-arm64/WillYou.app/Contents';
const exe=app+'/MacOS/WillYou',program=app+'/Resources/native/willyou-process-identity';
const db=join(root,'owned-node-a028/userData/smartdd.db');
const alias=owner.target;
assert.equal(alias,'C8194A06D62437C48A9B270281279410');
assert.equal(owner.switchPort,53747);assert.equal(owner.identity.pid,48521);
assert.equal(owner.identity.startedAt,'darwin-proc-v1:1797103823:734496');
assert.equal(owner.exact.userData,dirname(db));assert.equal(owner.exact.exe,exe);
assert.equal(owner.exact.url,pathToFileURL(app+'/Resources/app.asar/out/renderer/index.html').href);
assert.equal(sha(readFileSync(app+'/Resources/app.asar')),'abc432d415b4451f75d53ace63e1fedee56f02d18467d6271e4554d7a9a9d9d7');
assert.equal(sha(readFileSync(program)),'9a411649c1ce197276ed73446ad55c1ca418c9a3b46ff5e2f7940f15f51882c5');
const fixture=loadFixture();
const physical=()=>{
 assert.equal(realpathSync(db),db);assert.equal(statSync(db).ino,122929457);assert(existsSync(db+'-wal'));
 assert.deepEqual(JSON.parse(execFileSync(program,['48521'],{timeout:3000})),owner.identity);
};
const dbRead=q=>{assert(/^SELECT /i.test(q));return JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 1200',db,q],{timeout:4000,maxBuffer:8000000,encoding:'utf8'})||'[]')};
const callExpression=arg=>'window.electronAPI.invoke("botExecution.artifactQuality",'+JSON.stringify(arg)+')';
new Function('return '+callExpression({scope,ref:{}}));
assert(process.argv.length===3&&['--offline','--read'].includes(process.argv[2]));
if(process.argv[2]==='--offline'){
 physical();assert.equal(dbRead(readQueries.run(scope.workRunId))[0].work_id,scope.workId);
 console.log('identity, DB, and quality expression ready');process.exit(0);
}
const started=Date.now();const stop=started+12*60*1000;
let previous='';
while(Date.now()<stop){
 physical();
 const state=dbRead(readQueries.attempts(scope.workRunId)).filter(x=>x.node_key==='implement');
 const versions=dbRead(readQueries.artifacts(scope.workRunId)).filter(x=>x.node_key==='implement');
 const status=JSON.stringify([state.map(a=>a.state),versions.length]);if(status!==previous){console.log(status);previous=status;}
 if(versions.length){
  assert.equal(versions.length,1);const v=versions[0],second=state[1];
  assert.equal(v.source_task_id,before.old.agent_task_id);assert.equal(v.ordinal,1);
  const ref={artifactId:v.artifact_id,versionId:v.id,ordinal:v.ordinal,digest:v.digest};
  assert.equal(JSON.parse(v.git_proof_json).commitSha,before.git.candidate);
  if(!existsSync(join(root,'proof/real-quality.json'))){
   const ports=execFileSync('/usr/sbin/lsof',['-nP','-a','-p','48521','-iTCP','-sTCP:LISTEN','-Fn'],{encoding:'utf8',timeout:3000});
   assert(ports.split('\n').includes('n127.0.0.1:53747'));
   const addr='ws://127.0.0.1:53747/devtools/page/'+alias;
   const ws=new WebSocket(addr);let seq=0;
   const req=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq;const timeout=setTimeout(()=>reject(Error('read timeout')),6500);
    ws.onmessage=({data})=>{const msg=JSON.parse(data);if(msg.id!==id)return;clearTimeout(timeout);if(msg.error)reject(Error('Failed receipt: '+method));else resolve(msg.result)};
    ws.send(JSON.stringify({id,method,params}));
   });
   try{
    await new Promise((res,rej)=>{const t=setTimeout(()=>rej(Error('bounded observer')),5000);ws.onopen=()=>{clearTimeout(t);res()};ws.onerror=()=>{clearTimeout(t);rej(Error('observer unavailable'))}});
    const guard=async()=>{physical();const {targetInfo:t}=await req('Target.getTargetInfo');assert.equal(t.targetId,alias);assert.equal(t.type,'page');assert.equal(t.url,owner.exact.url)};
    await guard();
    const got=await req('Runtime.evaluate',{expression:callExpression({scope,ref}),returnByValue:true,awaitPromise:true});
    assert(!got.exceptionDetails);await guard();
    const quality=got.result.value;const gate=quality.gates.find(g=>g.key==='member:'+before.old.member_id);
    assert(gate);const reviews=dbRead(readQueries.reviews(scope.workRunId));
    save('proof/real-quality.json',{time:new Date().toISOString(),ref,scope,gate,qualityState:quality.state,reviews,identity:owner.identity,target:alias,queryDigest:sha(callExpression({scope,ref}))});
    assert.equal(gate.status,'NOT_EXECUTED');assert.equal(gate.receiptId,null);assert.equal(reviews.length,0);
    console.log('V1 real independent gate pending');
   }finally{ws.close();}
  }
  if(second.agent_turn_id&&second.agent_run_id&&second.agent_attempt_id){
   const receipt=read('proof/real-quality.json');
   assert.deepEqual(receipt.ref,ref);assert.deepEqual(receipt.scope,scope);
   const observed={state:receipt.qualityState,gates:[receipt.gate]};
   const d={guard:async()=>{physical();return owner},dbRead,inspect:async (k,input)=>{
    assert.equal(k,'botExecution.artifactQuality');assert.deepEqual(input,{scope,ref});return observed;
   }};
   const original=await provePublished(d,scope,fixture,before,authorization);
   save('proof/verified-original-publication.json',{original,qualityReceipt:sha(readFileSync(join(root,'proof/real-quality.json'))),when:new Date().toISOString()});
   console.log('full original publication assertions passed');break;
  }
 }
 if(!versions.length&&state[1]?.settled_at)throw Error('original supplement ended with no publication');
 await pause(1400);
}
if(Date.now()>=stop)throw Error('no verdict by absolute deadline');
