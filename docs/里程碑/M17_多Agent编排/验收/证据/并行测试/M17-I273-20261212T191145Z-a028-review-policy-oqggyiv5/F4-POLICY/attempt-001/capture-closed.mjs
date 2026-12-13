import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const old='/private/tmp/willyou-a028-cycles.b7l5759h';
assert.equal(root,'/private/tmp/willyou-a028-review-policy.oqggyiv5');
for(const path of [root,old]) {assert.equal(realpathSync(path),path);assert.equal(lstatSync(path).mode&0o777,0o700);}
const manifestSha256='4a34db24111c4549aaafddef66b1901b7fee56c8bab22a4a71b75b0a2b34562b';
const planIntent=join(old,'proof','plan-start-intent.json');
const exitArtifact=join(old,'live-evidence','owned-app-result.json');
const db=join(old,'owned-node-a028','userData','smartdd.db');
for(const path of [planIntent,exitArtifact,db]) {assert.equal(realpathSync(path),path);assert(lstatSync(path).isFile());}
for(const suffix of ['-wal','-shm','-journal']) assert(!existsSync(db+suffix));
const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
const before=hash(readFileSync(db));
const outcome=JSON.parse(readFileSync(exitArtifact));
assert.equal(outcome.caseId,'M17-A028');
assert.equal(outcome.build.verificationSha256,manifestSha256);
assert.deepEqual(outcome.cleanup.exit,{pid:7451,code:0,signal:null});
assert.equal(outcome.cleanup.quitAcknowledged,true);
assert.equal(outcome.cleanup.stopped.state,'stopped');
assert.equal(Object.values(outcome.cleanup.ports).length,2);
assert(Object.values(outcome.cleanup.ports).every(mark=>mark==='ECONNREFUSED'));
assert(outcome.cleanup.stoppedNative.every(owner=>owner.after.state==='stopped'));
assert.equal(outcome.cleanup.wal,false);
assert.equal(outcome.cleanup.shm,false);
const rejectionPhrase='必要软件复核须由独立成员在受准私有范围读取当前 Git 候选';
assert.match(outcome.error.message,new RegExp(rejectionPhrase));
const intent=JSON.parse(readFileSync(planIntent));
const workId=intent.origin.workId;
assert.match(workId,/^[0-9a-f-]{36}$/);
const row=(sql)=>{
  const output=execFileSync('/usr/bin/sqlite3',['-bail','-readonly','-json','-cmd','PRAGMA query_only=ON','file:'+db+'?mode=ro&immutable=1',sql],
    {encoding:'utf8',env:{PATH:'/usr/bin:/bin'},timeout:4000});
  return JSON.parse(output||'[]');
};
assert.deepEqual(row('PRAGMA quick_check'),[{quick_check:'ok'}]);
assert.deepEqual(row('PRAGMA foreign_key_check'),[]);
const plans=row(`SELECT id,ordinal,state,plan_digest,source_task_id,source_turn_id,document_json FROM bot_plan_revisions WHERE work_id='${workId}' ORDER BY ordinal`);
assert.equal(plans.length,2);
assert.deepEqual(plans.map(p=>[p.ordinal,p.state]),[[1,'rejected'],[2,'validated']]);
const plan=plans[1];
assert.equal(plan.state,'validated');
const document=JSON.parse(plan.document_json);
assert.equal(document.entries.length,2);
const review=document.entries.find(n=>n.id==='review'),author=document.entries.find(n=>n.id==='implement');
assert(review&&author);
assert.equal(review.access.workspace,'private-work-documents');
assert.equal(review.access.mode,'enforced-read-only');
assert.deepEqual(review.access.paths,[]);
assert.match(review.access.policyRef,/^requirement:/);
assert.notEqual(review.ownerInstanceId,author.ownerInstanceId);
const launches=row(`SELECT id,client_request_id,receipt_id,state,reject_reason,work_run_id,checks_json FROM bot_launch_preparations WHERE work_id='${workId}' ORDER BY prepared_at,id`);
assert.equal(launches.length,1);
const launch=launches[0];
assert.equal(launch.state,'rejected');
assert.equal(launch.work_run_id,null);
assert(launch.receipt_id);
const checks=JSON.parse(launch.checks_json);
assert(checks.some(c=>c.state==='blocked'&&c.actual.includes(rejectionPhrase)));
assert.deepEqual(row(`SELECT (SELECT count(*) FROM bot_work_runs WHERE work_id='${workId}') AS runs,(SELECT count(*) FROM bot_execution_attempts WHERE work_id='${workId}') AS attempts,(SELECT count(*) FROM bot_admissions WHERE work_id='${workId}' AND attempt_id IS NOT NULL) AS nodeAdmissions`),[{runs:0,attempts:0,nodeAdmissions:0}]);
assert.equal(hash(readFileSync(db)),before);
for(const suffix of ['-wal','-shm','-journal']) assert(!existsSync(db+suffix));
const snapshot={caseId:'M17-A028',actualSource:'M17-IES271',signingManifest:manifestSha256,original:{exit:outcome.cleanup.exit,workId,requirementRevisionId:intent.requirementId,requirementDigest:intent.requirementDigest,
  plan:{id:plan.id,ordinal:plan.ordinal,state:plan.state,digest:plan.plan_digest,sourceTaskId:plan.source_task_id,sourceTurnId:plan.source_turn_id,document,retainedFirstRejection:{id:plans[0].id,ordinal:plans[0].ordinal,state:plans[0].state}},
  launch:{id:launch.id,requestId:launch.client_request_id,receiptId:launch.receipt_id,reason:launch.reject_reason,state:launch.state,blockedKeys:checks.filter(c=>c.state==='blocked').map(c=>c.key)},
  rejectedAt:rejectionPhrase,counts:{runs:0,attempts:0,nodeAdmissions:0}},evidence:{closedDbSha256:before,dbMode:'mode=ro&immutable=1',closeReceiptSha256:hash(readFileSync(exitArtifact)),planIntentSha256:hash(readFileSync(planIntent)),candidateDocumentSha256:hash(plan.document_json)}};
const copy=join(root,'ies271-closed-plan.json');
if(existsSync(copy)) assert.deepEqual(JSON.parse(readFileSync(copy)),snapshot);
else writeFileSync(copy,JSON.stringify(snapshot,null,2)+'\n',{flag:'wx',mode:0o600});
console.log(JSON.stringify({actualOldWork:workId,planId:plan.id,policyRef:review.access.policyRef,launchState:launch.state,hostReason:launch.reject_reason,dbSha256:before,bodySha256:hash(readFileSync(copy))}));
