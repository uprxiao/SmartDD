import assert from 'node:assert/strict';
import {hex,sha,uuid} from './guards.mjs';

const exactError='当前必要成果或复核/验收未完，不得交付';
const requestTool='wy_work_request_delivery', manifestTool='wy_work_result_manifest';
const tail=name=>name.split('/').at(-1);
function records(value,depth=0){
  if(depth>8||value===null||value===undefined)return [];
  if(typeof value==='string'){
    const text=value.trim();
    if(text.length>10*1024*1024||!/^[[{]/.test(text))return [];
    try{return records(JSON.parse(text),depth+1);}catch{return [];}
  }
  if(Array.isArray(value))return value.flatMap(x=>records(x,depth+1));
  if(typeof value!=='object')return [];
  return [value,...Object.values(value).flatMap(x=>records(x,depth+1))];
}
const safeString=value=>typeof value==='string'?value:JSON.stringify(value);
function exactlyOne(rows){assert.equal(rows.length,1);return rows[0];}

export async function readToolBody(inspect,row){
  assert(uuid.test(row.task_id)&&uuid.test(row.item_id)&&Number.isSafeInteger(row.revision)&&row.revision>0);
  let cursor=0,out='',bound;
  do{
    const page=await inspect('agentTasks.itemBody',row.task_id,row.item_id,cursor,row.revision);
    assert.equal(page.revision,row.revision);
    assert(Number.isSafeInteger(page.totalBytes)&&page.totalBytes>0&&page.totalBytes<=16*1024*1024);
    if(bound===undefined)bound=page.totalBytes;
    assert.equal(page.totalBytes,bound);
    assert(page.next>cursor&&page.next<=bound&&Buffer.byteLength(page.chunk)===page.next-cursor);
    assert.equal(page.done,page.next===bound);
    out+=page.chunk;cursor=page.next;
  }while(cursor<bound);
  const body=JSON.parse(out);
  assert(!body.storedTruncated&&!body.truncated&&tail(body.name)===tail(row.name));
  return {body,bodySha256:sha(Buffer.from(out))};
}

export function normalizeToolOutput(row,body,bodySha256){
  const name=tail(row.name),args=typeof body.input==='string'?JSON.parse(body.input):body.input;
  if(name===requestTool){
    assert(args&&typeof args.clientRequestId==='string'&&typeof args.summary==='string');
    const expected=records(body.output).filter(x=>uuid.test(x.receiptId)&&x.state==='awaiting-original-drain');
    const receipts=[...new Set(expected.map(v=>v.receiptId))];
    assert(receipts.length<=1);
    const text=safeString(body.output)??'';
    return {tool:name,itemId:row.item_id,originalTaskId:row.task_id,originalTurnId:row.turn_id,originalRunId:row.run_id,
      clientRequestId:args.clientRequestId,summaryDigest:sha(args.summary),receiptId:receipts[0]??null,actualToolError:text.includes(exactError)?exactError:null,
      createdAt:row.created_at,bodySha256,originalStatus:row.terminal_state};
  }
  assert.equal(name,manifestTool);
  const option=records(body.output).find(x=>x.resultId===args?.resultId&&Array.isArray(x.parts));
  if(!option)return null;
  assert(uuid.test(option.resultId)&&option.parts.length);
  const parts=option.parts.map(part=>{
    assert(typeof part.ref==='string'&&hex.test(part.digest)&&Number.isSafeInteger(part.bytes)&&part.bytes>0);
    return {ref:part.ref,digest:part.digest,bytes:part.bytes};
  });
  return {tool:name,itemId:row.item_id,originalTaskId:row.task_id,originalTurnId:row.turn_id,originalRunId:row.run_id,
    resultId:option.resultId,manifestProof:option.proof?.complete===true,parts,bodySha256};
}

export function verifyParts(list,descriptor){
  let cursor=0,last=false;
  const sorted=[...list].sort((a,b)=>a.offset-b.offset||a.bytes-b.bytes);
  assert(sorted.length);
  for(const part of sorted){
    assert.equal(part.partDigest,descriptor.digest);assert.equal(part.totalBytes,descriptor.bytes);
    assert(Number.isSafeInteger(part.offset)&&Number.isSafeInteger(part.bytes)&&part.offset>=0&&part.offset<=cursor&&part.bytes>0&&part.offset+part.bytes<=descriptor.bytes);
    assert.equal(part.nextOffset,part.offset+part.bytes===descriptor.bytes?null:part.offset+part.bytes);
    cursor=Math.max(cursor,part.offset+part.bytes);
    last=last||part.nextOffset===null;
  }
  assert.equal(cursor,descriptor.bytes);assert(last);
  return {ref:descriptor.ref,bytes:cursor,digest:descriptor.digest,pages:sorted.length};
}

export function evaluateOriginalTools(snapshot,observed,runId){
  const author=exactlyOne(snapshot.attempts.filter(a=>a.node_key==='author'&&a.is_current));
  const b=exactlyOne(snapshot.attempts.filter(a=>a.node_key==='review-code'&&a.is_current));
  const original=exactlyOne(snapshot.journal.filter(e=>e.kind==='work-delivery-requested'&&e.authority==='host'));
  const aDone=exactlyOne(snapshot.journal.filter(e=>e.kind==='native-terminal-verified'&&e.causation_id===author.id));
  const bTerminal=exactlyOne(snapshot.journal.filter(e=>e.kind==='native-terminal-verified'&&e.causation_id===b.id));
  const bReview=exactlyOne(snapshot.reviews.filter(r=>r.attempt_id===b.id&&r.verdict==='PASS'));
  const ask=observed.filter(a=>a?.tool===requestTool);
  const early=exactlyOne(ask.filter(a=>a.actualToolError&&a.originalTaskId===snapshot.lead.task_id&&
    Date.parse(a.createdAt)>=aDone.persisted_at&&Date.parse(a.createdAt)<Math.min(bTerminal.persisted_at,bReview.created_at)));
  assert(!early.receiptId);
  const current=ask.filter(a=>a.clientRequestId===original.causation_id&&a.receiptId===original.id);
  assert.equal(current.length,2);
  assert(current.every(a=>a.summaryDigest===sha(original.payload.summary)&&a.originalTurnId===original.payload.source.turnId&&
    a.originalTaskId===original.payload.source.taskId&&a.originalRunId===original.payload.source.runId));
  const contexts=snapshot.reads.filter(r=>r.source==='before-effect'&&r.action==='request-delivery'&&r.turnId===original.payload.source.turnId&&r.runId===original.payload.source.runId);
  assert.equal(contexts.length,2);
  assert(contexts.every(ctx=>uuid.test(ctx.contextReceiptId)&&Number(ctx.fullReadCount)+Number(ctx.reusedCount)>0));
  const originalResultIds=snapshot.results.filter(r=>r.state==='consumed'&&r.retained_verified).map(r=>r.id);
  const delivered=snapshot.journal.filter(e=>e.kind==='actual-result-part-delivered'&&e.authority==='host').map(e=>e.payload);
  const earlier=new Set(snapshot.attempts.filter(a=>a.is_current).map(a=>a.id));
  const originals=snapshot.results.filter(r=>earlier.has(r.attempt_id)&&originalResultIds.includes(r.id));
  assert.equal(originals.length,7);
  const parts=originals.map(result=>{
    const manifest=observed.find(x=>x?.tool===manifestTool&&x.resultId===result.id&&x.originalTaskId===original.payload.source.taskId&&
      x.originalTurnId===original.payload.source.turnId&&x.originalRunId===original.payload.source.runId);
    assert(manifest?.manifestProof,'same actual L must read current result manifest and all original parts in its final turn');
    const reads=delivered.filter(x=>x.resultId===result.id&&x.recipient.taskId===original.payload.source.taskId&&
       x.recipient.turnId===original.payload.source.turnId&&x.recipient.runId===original.payload.source.runId);
    assert(reads.every(x=>x.recipient.bindingId===original.payload.source.actorBindingId));
    return {resultId:result.id,manifestSource:manifest.itemId,parts:manifest.parts.map(part=>verifyParts(reads.filter(r=>r.ref===part.ref),part))};
  });
  return {parts,calls:[{...early,stage:'author-complete-independent-review-waiting',whileIndependentReviewPending:true,authorAttemptId:author.id,workRunId:runId},
    ...current.map((a,i)=>({...a,stage:'same-turn-original-delivery',fullReadReceiptId:contexts[i].contextReceiptId,workRunId:runId}))]};
}
