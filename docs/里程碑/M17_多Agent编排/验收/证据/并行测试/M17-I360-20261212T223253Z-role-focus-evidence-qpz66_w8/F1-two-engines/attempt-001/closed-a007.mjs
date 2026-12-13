import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { captureResult, sql } from './a007-ui.mjs';
import { asar, main, recordRoot, root, sha, userDataPath, withinRoot } from './qualify-a76.mjs';

assert(process.argv[2]==='--closed'&&process.argv.length===4,'Use --closed with the expected controlled close receipt SHA256');
const closePath=withinRoot(recordRoot,join(recordRoot,'normal-owner-exit.json'));
const closureBody=readFileSync(closePath);
assert.equal(sha(closureBody),process.argv[3]);
const stop=JSON.parse(closureBody);
const handoffPath=withinRoot(recordRoot,join(recordRoot,'actual-complete-before-close.json'));
const handoffBody=readFileSync(handoffPath);
assert.equal(sha(handoffBody),stop.handoffSha256);
const handoff=JSON.parse(handoffBody);
assert.equal(handoff.caseId,'M17-A007');
assert.equal(handoff.asar,asar);
assert.equal(stop.asarSha256,asar);
assert.equal(handoff.main,main);
assert.equal(stop.mainSha256,main);
assert.deepEqual(stop.owner,handoff.owner);
assert.equal(stop.quitAcknowledged,true);
assert.equal(stop.ownerStopped,true);
assert.deepEqual(stop.exit,{pid:handoff.owner.pid,code:0,signal:null});
assert.equal(stop.activeNativeCount,0);
assert(Array.isArray(stop.loopbackListeners)&&stop.loopbackListeners.length>=1);
assert(stop.loopbackListeners.every(x=>x.state==='closed'&&Number.isSafeInteger(x.port)&&x.port>0));
const database=withinRoot(userDataPath,join(userDataPath,'smartdd.db'));
assert.equal(stop.databasePath,database);
const stat=lstatSync(database,{bigint:true});
assert(stat.isFile());
assert.deepEqual(stop.databaseIdentity,{device:String(stat.dev),inode:String(stat.ino)});
for(const side of ['-wal','-shm','-journal']) assert(!existsSync(database+side));
assert.equal(sha(readFileSync(database)),stop.databaseSha256);
const dbRead=query=>{
  assert(query.startsWith('SELECT ')||query==='PRAGMA quick_check'||query==='PRAGMA foreign_key_check');
  const output=execFileSync('/usr/bin/sqlite3',['-bail','-readonly','-json','-cmd','PRAGMA query_only=ON','file:'+database+'?mode=ro&immutable=1',query],{
    encoding:'utf8',timeout:5000,stdio:['ignore','pipe','pipe'],env:{PATH:'/usr/bin:/bin'},
  });
  return JSON.parse(output||'[]');
};
assert.deepEqual(dbRead('PRAGMA quick_check'),[{quick_check:'ok'}]);
assert.deepEqual(dbRead('PRAGMA foreign_key_check'),[]);
const verified=[];
for(const lane of ['oldDefault','explicit','reselected']) {
  const old=handoff[lane];
  const fresh=captureResult({dbRead},old.stage,old.workRunId,handoff.ids,old.proof);
  assert.deepEqual(fresh,old);
  verified.push({id:fresh.workRunId,case:fresh.stage.lane,author:fresh.author.memberId,driver:fresh.author.driverId,versionId:fresh.produced.versionId,historyDigest:fresh.historyDigest});
}
assert.deepEqual(dbRead(sql.rejected(handoff.revoked.key.workId)),[handoff.oldRejection]);
assert.deepEqual(dbRead(sql.rejectedCounts(handoff.revoked.key.workId)),[{runs:0,attempts:0,nodeAdmissions:0}]);
assert.equal(sha(readFileSync(database)),stop.databaseSha256);
console.log(JSON.stringify({root,caseId:handoff.caseId,layer:'E closed cross-check',sourcePackage:asar,databaseSha256:stop.databaseSha256,
  closureSha256:process.argv[3],handoffSha256:stop.handoffSha256,verified,originalRejectedNoSubstitute:handoff.oldRejection,readOnly:true},null,2));
