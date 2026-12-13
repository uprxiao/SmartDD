import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {bundle} from './fixed-roots.mjs';
import {deliveryQueries,checkDeliverySubset} from './a045-receipt-audit.mjs';
import {nodes} from './review-proof.mjs';

const migrations=join(bundle,'source','drizzle');
const journal=JSON.parse(readFileSync(join(migrations,'meta','_journal.json'))).entries;
const ddl=journal.map(row=>readFileSync(join(migrations,row.tag+'.sql'),'utf8')).join('\n');
const runId='actual-work-run';
const sql=Object.fromEntries(Object.entries(deliveryQueries).map(([name,query])=>[name,query(runId)]));
execFileSync('/usr/bin/sqlite3',['-bail',':memory:'],{input:ddl+'\n'+Object.values(sql).join(';\n')+';',timeout:5000,stdio:['pipe','pipe','pipe']});
assert.throws(()=>deliveryQueries.rows("invalid'; DROP table;"));

const hash='a'.repeat(64);
const json=x=>JSON.stringify(x);
const lead={request:'original-delivery-request',taskId:'original-lead-task',turnId:'lead-delivery-turn',runId:'lead-delivery-run',nativeTurn:'lead-native-turn',status:'completed',ended:'2',admission:'released',
  nativeSafe:1,descendantsSafe:1,businessSafe:1,admissionFrozen:1};
const issued={seq:11,id:lead.request,kind:'work-delivery-requested',authority:'host',ref:'original-same-key',payload:json({source:lead})};
const sealed={seq:19,id:'original-unique-delivery',kind:'work-delivery-verified',authority:'host',ref:lead.request,payload:json({proof:{receiptId:lead.request,digest:hash}})};
const rows=Object.values(nodes).map((node,index)=>({node,businessState:'completed',childStatus:'completed',resultState:'consumed',fullOutput:1,
  botAttempt:'bot-attempt-'+index,child:'child-task-'+index,childTurn:'child-turn-'+index,childNativeTurn:'child-native-'+index,childRun:'child-run-'+index,
  delegation:'m14-rel-'+index,m14Attempt:'m14-attempt-'+index,notice:'orig-notice-'+index,resultId:'result-item-'+index,consumer:'result-consumer-'+index,
  state:'delivered',parent:lead.taskId,relationChild:'child-task-'+index,m14ChildTurn:'child-turn-'+index,resultAttempt:'m14-attempt-'+index,revision:1,resultRevision:1,
  notified:'1',childEnded:'1',noticeEnded:'2',noticeKey:'result-m14-attempt-'+index,originalDigest:hash,
  noticeStatus:index===0?'canceled':index===1?'failed':'completed',noticeError:index===0?'BOT_RESULT_ALREADY_DELIVERED':index===1?'OPEN_FAILED':null,
  noticeRun:index===2?'notice-run':null,noticeNativeTurn:index===2?'notice-native':null,noticeStarted:index===2?'1':null}));
const events=rows.map((r,idx)=>({seq:idx+3,id:'consume-event-'+idx,kind:'actual-result-consumed',authority:'host',ref:r.consumer,payload:json({resultReceiptId:r.resultId})}));
const reconciliation=rows.slice(0,2).map((r,idx)=>({seq:idx+13,id:'host-reconcile-'+idx,kind:'work-result-delivery-reconciled',authority:'host',ref:r.notice,
  payload:json({priorNoticeStatus:idx===0?'accepted':'failed',deliveryReceiptId:lead.request,delegationId:r.delegation,attemptId:r.m14Attempt,childTurnId:r.childTurn,resultId:r.resultId,consumerReceiptId:r.consumer,originalDigest:r.originalDigest})}));
const scopes=[{pendingTurns:0,directoryQueue:0,admissions:0,pendingManaged:0,activeCapsules:0}];
const s={rows,events:[...events,issued,...reconciliation,sealed],scopes,trueLead:[lead]};
const run=test=>checkDeliverySubset(q=>{
  const lookup=Object.keys(sql).find(key=>sql[key]===q);
  assert(lookup);
  return test[lookup];
},runId,{delivery:sealed.id});
assert.deepEqual(run(s).scope,scopes[0]);
assert.equal(run(s).actualReconciliations,2);
assert.equal(run(s).checkedRelations.length,3);
const cases=[
  ['missing original relation',s=>s.rows.pop()],
  ['early final receipt',s=>s.events.at(-1).seq=2],
  ['another terminal carrier',s=>s.trueLead[0].turnId='other-lead-turn'],
  ['unknown pending relation',s=>s.scopes[0].pendingManaged=1],
  ['active capsule remains',s=>s.scopes[0].activeCapsules=1],
  ['unconsumed output',s=>s.rows[0].resultState='received'],
  ['partial original result',s=>s.rows[0].fullOutput=0],
  ['swapped notice',s=>s.rows[0].noticeKey=s.rows[1].noticeKey],
  ['issued notification reported as never started',s=>s.rows[0].noticeNativeTurn='started-real'],
  ['prior failed lost',s=>s.rows[1].noticeStatus='completed'],
  ['missing reconciliation',s=>s.events=s.events.filter(e=>e.kind!=='work-result-delivery-reconciled')],
  ['duplicate final event',s=>s.events.push({...sealed})],
  ['wrong same request key receipt',s=>s.events.at(-1).ref='another-delivery-attempt'],
];
for(const [label,mutate] of cases) {
  const sample=structuredClone(s);
  mutate(sample);
  assert.throws(()=>run(sample),undefined,label);
}
console.log(JSON.stringify({compiledRealFrozenSql:Object.keys(sql).length,frozenMigrations:journal.length,syntheticPositive:1,syntheticNegatives:cases.map(row=>row[0]),formalRun:false},null,2));
