import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { currentRejectedCard, assertPriorReceiptLinked, retryLabel, ordinaryLabel, confirmationLabel } from './retry-witness.mjs';

const prior='/private/tmp/willyou-ordered-policy-correction.fnq4fr0g/evidence';
function sealed(name,sha256) {
  const bytes=readFileSync(prior+'/'+name);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha256);
  return JSON.parse(bytes);
}
const proof=sealed('actual-v8-before-preflight.json','f62fe98070ffbaa7fc815ece7f0e39255035c8d4668e2b94125bb14b5856eda3');
const original=proof.rejectedOriginalPrepare;
const candidate={id:proof.candidate.id,digest:proof.candidate.plan_digest};
const base={history:[],links:[original.client_request_id,original.receipt_id],controls:[{text:retryLabel,disabled:false}]};
assert(currentRejectedCard(base,original));
assert(currentRejectedCard({...base,history:['']},original));
for(const panel of [null,{...base,links:[original.client_request_id]}, {...base,controls:[{text:retryLabel,disabled:true}]}, {...base,controls:[]}])
  assert.equal(currentRejectedCard(panel,original),false);
for(const [panel,reason] of [
  [{...base,history:[original.client_request_id]},/historical/],
  [{...base,controls:[{text:'查询原收据',disabled:false}]},/unresolved/],
  [{...base,controls:[{text:ordinaryLabel,disabled:false}]},/Unexpected action/],
  [{...base,controls:[{text:confirmationLabel,disabled:false}]},/Unexpected action/],
  [{...base,controls:[...base.controls,...base.controls]},/Ambiguous retry/],
]) assert.throws(()=>currentRejectedCard(panel,original),reason);
const prepare={prepareId:'new-fixture-prepare',clientRequestId:'new-fixture-request'};
const raw={id:prepare.prepareId,key:prepare.clientRequestId,previous:original.receipt_id,plan:candidate.id,digest:candidate.digest};
assert.doesNotThrow(()=>assertPriorReceiptLinked(raw,prepare,original,candidate));
for(const field of ['id','key','previous','plan','digest'])assert.throws(()=>assertPriorReceiptLinked({...raw,[field]:'wrong'},prepare,original,candidate),field);
assert.throws(()=>assertPriorReceiptLinked({...raw,key:original.client_request_id},{...prepare,clientRequestId:original.client_request_id},original,candidate));
const renderer=readFileSync('/private/tmp/willyou-review-runtime-bundle.g46zw5o3/source/src/renderer/features/bots/work-group.tsx','utf8');
assert.match(renderer,/receipt\?\.state==='rejected'\?'按原拒绝收据重新预检':'运行启动预检'/);
assert.match(renderer,/previousRejectedReceiptId:receipt\?\.state==='rejected'\?receipt\.receipt\?\.id\?\?null:null/);
const host=readFileSync('/private/tmp/willyou-review-runtime-bundle.g46zw5o3/source/src/main/core/bots/launch-service.ts','utf8');
assert.match(host,/d.previousRejectedReceiptId!==settled.receipt_id/);
console.log(JSON.stringify({originalReceipt:original.receipt_id,actualValidatedCandidate:candidate.id,realFrozenRendererAndHostContract:true,
  pureControls:{expectedVisibleRetry:2,notReady:4,failClosed:5,exactLink:1,linkRejections:6},appStarted:false,networkOpened:false},null,2));
