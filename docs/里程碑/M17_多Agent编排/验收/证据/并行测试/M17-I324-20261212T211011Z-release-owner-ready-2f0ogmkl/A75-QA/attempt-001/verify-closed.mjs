import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,lstatSync,readFileSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fileSha,hex,pins,root,ownPrivate,verifyPackage,uuid} from './guards.mjs';
import {buildSnapshot,reportBytes,snapshotQueries} from './snapshot.mjs';
import {inspectRelease} from './observe-release.mjs';
import {physicalRelease} from './observe-live.mjs';

const args=process.argv.slice(2);
assert.equal(args.length,2,'pass only exact I324 closed owner receipt path and its sha256');
const [exactOwner,expected]=args;
assert(hex.test(expected));
ownPrivate(exactOwner,true);
assert.equal(exactOwner.split('/').at(-1),'owned-app-result.json');
const proofRoot=dirname(exactOwner),runtime=dirname(proofRoot);
assert.equal(proofRoot,join(runtime,'proof'));assert.equal(dirname(runtime),root);
assert(runtime.split('/').at(-1).startsWith('runtime.'));
assert.equal(fileSha(exactOwner),expected);
const owner=JSON.parse(readFileSync(exactOwner,'utf8'));
const expectedBuild={branch:'feature/0.1.8',commit:pins.commit,asarSha256:pins.asar,mainSha256:pins.main,executableSha256:pins.executable,verificationSha256:pins.manifest};
assert.deepEqual(owner.build,expectedBuild);assert(owner.observation&&owner.closed&&owner.accepted);
assert.equal(owner.runtime,runtime);assert.equal(owner.closed.scope.runId,owner.accepted.runId);
const p=verifyPackage();
const userData=ownPrivate(join(runtime,'userData'),false),dbPath=ownPrivate(join(userData,'smartdd.db'),true);
assert.equal(owner.owned.exact.userData,userData);assert.equal(owner.owned.exact.exe,p.exe);
const pid=owner.owned.identity.pid;
assert(Number.isSafeInteger(pid)&&pid>1);
assert.deepEqual(owner.originalChildExit,{pid,code:0,signal:null});assert.deepEqual(owner.cleanup.exit,owner.originalChildExit);
assert(owner.cleanup.quitAcknowledged&&!owner.cleanup.wal&&!owner.cleanup.shm);
assert(Object.keys(owner.cleanup.ports).length>=2&&Object.values(owner.cleanup.ports).every(x=>x==='ECONNREFUSED'));
const now=JSON.parse(execFileSync(p.identity,[String(pid)],{encoding:'utf8',timeout:4000}));
assert(now.state==='stopped'||now.state==='running'&&now.startedAt!==owner.owned.identity.startedAt,'original physical owner PID birth still active');
const digest=fileSha(dbPath);
const stat0=lstatSync(dbPath),immutable=stat=>({inode:stat.ino,device:stat.dev,size:stat.size,modifiedAt:stat.mtimeMs,changedAt:stat.ctimeMs});
assert.deepEqual({inode:stat0.ino,device:stat0.dev},owner.closed.id);assert.equal(digest,owner.closed.databaseSha256);
assert(['-wal','-shm','-journal'].every(suffix=>!existsSync(dbPath+suffix)));
const uri=pathToFileURL(dbPath).href+'?mode=ro&immutable=1';
function read(sql){
  return JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','PRAGMA query_only=ON',uri,sql],
    {encoding:'utf8',timeout:4500,maxBuffer:32*1024*1024})||'[]');
}
assert.deepEqual(read('PRAGMA quick_check'),[{quick_check:'ok'}]);
assert.deepEqual(read('PRAGMA foreign_key_check'),[]);
const query=(name,params)=>{
  assert(Object.hasOwn(snapshotQueries,name));
  let cursor=0;
  const sql=snapshotQueries[name].replaceAll('?',()=>{const x=params[cursor++];assert(uuid.test(x));return "'"+x+"'";});
  assert.equal(params.length,cursor);
  return read(sql);
};
const prePath=ownPrivate(join(proofRoot,'actual-owned-release-before-normal-exit.json'),true);
const pre=JSON.parse(readFileSync(prePath,'utf8'));
assert.deepEqual(pre.args,owner.accepted);
const snapshot=buildSnapshot(query,owner.accepted,pre.failureHistory);
for(const x of snapshot.results)x.retained_verified=x.retained_verified&&pre.resultProofs.some(([id,ok])=>id===x.id&&ok);
assert.equal(snapshot.activity.openTurns,0);
assert.equal(snapshot.activity.activeAdmissions,0);
assert(snapshot.journal.some(e=>e.kind==='work-result-delivery-reconciled'&&e.payload.priorNoticeStatus==='accepted'));
assert.deepEqual(physicalRelease(snapshot,pre.originalProject.before),pre.physical);
const actual=inspectRelease(snapshot,{workRunId:owner.accepted.runId,member:owner.accepted.members,closed:true,
  readFullReport:ref=>reportBytes(runtime,owner.accepted.projectId,owner.accepted.workId,ref),
  toolCalls:pre.toolEvidence.calls,originalProject:pre.originalProject});
assert.equal(actual.delivery.id,owner.observation.delivery.id);
assert(pre.toolEvidence.calls.filter(x=>x.receiptId===actual.delivery.id).length===2);
assert.equal(fileSha(dbPath),digest);
assert.deepEqual(immutable(lstatSync(dbPath)),immutable(stat0));
const outcome={case:'M17-A045',boundPrivateRuntime:runtime,verifiedAt:new Date().toISOString(),appBuild:expectedBuild,
  receipt:actual.delivery,activity:snapshot.activity,originalClosed:{sha256:expected,dbSha256:digest,exit:owner.originalChildExit,birth:owner.owned.identity.startedAt},
  matchedCurrentReports:actual.independentQA.verified,readResultParts:pre.toolEvidence.parts,retainedOriginalFailUnknown:pre.failureHistory,authoritativeBookkeepingPerformed:false};
writeFileSync(join(proofRoot,'closed-independent-audit.json'),JSON.stringify(outcome,null,2)+'\n',{mode:0o600,flag:'wx'});
console.log(JSON.stringify(outcome));
