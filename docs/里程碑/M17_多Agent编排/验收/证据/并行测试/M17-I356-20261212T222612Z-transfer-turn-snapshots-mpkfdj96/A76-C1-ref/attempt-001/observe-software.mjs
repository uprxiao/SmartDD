import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertPrivatePath } from './plan-contract.mjs';

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const hex=/^[0-9a-f]{64}$/;
const sha=data=>createHash('sha256').update(data).digest('hex');

export function softwareRowsSql(runId){
  assert(uuid.test(runId));
  return `SELECT s.id,s.payload_json AS start,f.payload_json AS finish FROM bot_work_events s
    JOIN bot_work_events f ON s.id=f.causation_id
    WHERE s.work_run_id='${runId}' AND f.work_run_id='${runId}'
      AND s.kind='software-verification-started' AND f.kind='software-verification-finished' ORDER BY s.seq`;
}

export function parseOriginalSoftwareReport(dbRows,versionId,commit){
  assert(uuid.test(versionId)&&/^[a-f0-9]{40}$/.test(commit));
  const matched=dbRows.map(r=>({id:r.id,start:JSON.parse(r.start),finish:JSON.parse(r.finish)}))
    .filter(row=>row.start.input.check.kind==='author-self-test'&&row.start.input.check.key==='self'&&row.start.input.target.versionId===versionId);
  assert(matched.length<=1,'Unexpected repeated software execution for the exact current author version');
  if(!matched.length)return null;
  const [row]=matched;
  assert.equal(row.start.commit,commit);
  assert.equal(row.finish.status,'pass','Original sealed candidate requires actual passing host software evidence');
  assert(uuid.test(row.id)&&uuid.test(row.finish.report?.id)&&hex.test(row.finish.report.digest)&&
    row.finish.report.bytes>0&&row.finish.report.bytes<16*1024*1024);
  return row;
}

export function verifyActualReport(runtime,projectId,workId,row){
  assert(uuid.test(projectId)&&uuid.test(workId));
  const ref=row.finish.report;
  const owner=sha(JSON.stringify({id:workId,kind:'work',projectId}));
  const path=assertPrivatePath(runtime,join(runtime,'userData/bot-work-content/objects',owner,ref.id));
  assert(lstatSync(path).isFile());
  const data=readFileSync(path);
  assert.equal(data.length,ref.bytes);
  assert.equal(sha(data),ref.digest);
  const report=JSON.parse(data);
  assert.equal(report.command,'node-permission-macos-seatbelt');
  assert(report.complete&&report.isolation.scratchRoundTrip);
  assert.equal(report.cases.length,1);
  const [entry]=report.cases;
  assert.deepEqual([entry.id,entry.status],['AC1','pass']);
  return {operationId:row.id,commit:row.start.commit,versionId:row.start.input.target.versionId,ref,caseId:entry.id,command:report.command};
}
