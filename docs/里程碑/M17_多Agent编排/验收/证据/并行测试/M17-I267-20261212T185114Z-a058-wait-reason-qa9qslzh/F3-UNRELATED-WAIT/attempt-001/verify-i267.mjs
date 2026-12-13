import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
assert.equal(root,'/private/tmp/willyou-a058-wait-reason.qa9qslzh');
assert.equal(realpathSync(root),root);
assert.equal(lstatSync(root).mode&0o777,0o700);
const evidence='/private/tmp/willyou-a071-f3-start.5ceuwt4k/live-evidence';
const frozen='/private/tmp/willyou-supplement-package.ms1rdqtf/source';
const contract='/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/测试用例.md';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const phases=['before-exit','closed','cold-start','cold-after-window','after-first-continue','after-repeat'];
const original={};
const inputs={};
for(const phase of phases) {
  const file=join(evidence,phase+'.json');
  assert.equal(realpathSync(file),file);
  const bytes=readFileSync(file);
  const doc=JSON.parse(bytes);
  assert.equal(doc.phase,phase);
  original[phase]=doc;
  inputs[phase]={file,sha256:sha(bytes),observedAt:new Date(doc.observedAtUnixMs).toISOString()};
}
const [base,closed,cold,window,first,repeat]=phases.map(k=>original[k]);
function differences(a,b,prefix='') {
  if(isDeepStrictEqual(a,b)) return [];
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)||Array.isArray(b)) return [prefix];
  return [...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>differences(a[k],b[k],prefix?prefix+'.'+k:k));
}
const causalId=(lane)=>base.work[lane].original.admissionId;
const stableIdentity=['admissionId','admissionSequence','commonSequence','queueSource','memberId','taskId','turnId','attemptId','admissionDigest','clientInputId','sourceKind','acceptedAt','inputDigest','requestDigest'];
const identity=x=>Object.fromEntries(stableIdentity.map(k=>[k,x.original[k]]));
const frozenWork=x=>Object.fromEntries(Object.entries(x.work).filter(([k])=>!['state','version'].includes(k)));
const turn=(x,lane)=>x.work[lane].starts.filter(s=>s.turnId===base.work[lane].original.turnId);
const starts=(x,lane)=>{
  const rows=turn(x,lane);assert.equal(rows.length,1);
  return rows[0].originalNativeStarts;
};
const state=(x,lane)=>x.work[lane].work.state;
const reasons=(x,lane)=>x.work[lane].original.reason;
const untouched=(x,lane)=>{
  const w=x.work[lane];
  assert.equal(w.original.admissionState,'queued');
  assert.equal(w.original.turnState,'accepted');
  for(const col of ['admissionRunId','budgetId','startedAt','endedAt','nativeTurnId','nativeRunId','driverId','nativeSession']) assert.equal(w.original[col],null,col);
  assert.equal(starts(x,lane),0);
  assert.deepEqual(w.decisions,[]);
  assert.deepEqual(w.budgets,[]);
  assert.deepEqual(w.sealed,[]);
};
for(const x of Object.values(original)) {
  assert.deepEqual(x.work.X,base.work.X,'already delivered X must have exact immutable business projection');
  assert.equal(state(x,'X'),'delivered');
  assert.equal(x.work.X.ledger.filter(e=>e.kind==='work-delivery-verified').length,1);
  for(const lane of ['Y','Z']) {
    assert.deepEqual(identity(x.work[lane]),identity(base.work[lane]),lane+' original row/request identity');
    assert.deepEqual(frozenWork(x.work[lane]),frozenWork(base.work[lane]),lane+' original confirmed request and plan');
    assert.deepEqual(x.work[lane].attempts,base.work[lane].attempts,lane+' original attempt and request key');
  }
  assert.equal(x.work.Y.original.memberId,x.work.Z.original.memberId);
  assert.deepEqual([x.work.Y.original.admissionSequence,x.work.Z.original.admissionSequence],[14,15]);
  assert.deepEqual([x.work.Y.original.commonSequence,x.work.Z.original.commonSequence],[14,15]);
  untouched(x,'Z');
}
for(const x of [base,closed,cold,window]) untouched(x,'Y');
assert.deepEqual(differences(base.work,closed.work),['Z.ledger']);
const release=closed.work.Z.ledger.at(-1);
assert.deepEqual(closed.work.Z.ledger.slice(0,-1),base.work.Z.ledger);
assert.equal(release.kind,'member-admission-released');
assert.notEqual(release.causalKey,causalId('Z'));
for(const lane of ['Y','Z']) {
  assert.equal(state(closed,lane),'running');
  assert.equal(state(cold,lane),'awaiting-continue');
  assert.equal(state(window,lane),'awaiting-continue');
  assert.equal(cold.work[lane].work.version,closed.work[lane].work.version+1);
  assert.equal(cold.work[lane].ledger.at(-1).kind,'work-waits-explicit-continue');
  assert.equal(reasons(cold,lane),'work-paused-or-terminal');
}
const coldWindowMs=window.observedAtUnixMs-cold.observedAtUnixMs;
assert.equal(coldWindowMs,2403);
assert.deepEqual(window.work,cold.work);
assert.deepEqual(differences(window.work.Z,first.work.Z),['original.reason']);
assert.deepEqual([reasons(window,'Z'),reasons(first,'Z')],['work-paused-or-terminal','stable-member-busy-or-unknown']);
assert.equal(state(first,'Z'),'awaiting-continue');
assert.equal(state(first,'Y'),'running');
const y=first.work.Y;
assert.equal(y.original.admissionState,'claimed');
assert.equal(y.original.turnState,'started');
assert.equal(y.original.reason,'complete-admission');
assert.equal(y.work.version,window.work.Y.work.version+1);
assert.equal(y.decisions.length,1);
assert.equal(y.decisions[0].action,'continue');
assert.equal(y.decisions[0].authority,'local-user');
const decision=JSON.parse(y.decisions[0].receipt);
assert.equal(decision.id,y.decisions[0].id);
assert.equal(decision.workRunId,y.work.runId);
assert.equal(decision.version,y.work.version);
assert(Date.parse(y.original.startedAt)>decision.createdAt);
assert.equal(y.budgets.length,1);
assert.equal(y.budgets[0].state,'issued');
assert.equal(y.budgets[0].id,y.original.budgetId);
assert.equal(starts(first,'Y'),1);
assert.deepEqual(turn(first,'Y'),[{turnId:y.original.turnId,startedAt:y.original.startedAt,nativeTurnId:y.original.nativeTurnId,runId:y.original.nativeRunId,originalNativeStarts:1}]);
for(const path of ['nativeTurnId','nativeRunId','nativeSession']) assert(y.original[path]);
assert.equal(y.original.nativeRunId,y.original.admissionRunId);
const additional=y.starts.filter(s=>!window.work.Y.starts.some(t=>t.turnId===s.turnId));
assert.equal(additional.length,1);
assert.deepEqual({...additional[0],turnId:null},{turnId:null,startedAt:null,nativeTurnId:null,runId:null,originalNativeStarts:0});
assert.equal(y.attempts.length,1);
assert.deepEqual(first.work,repeat.work,'repeated operation did not add decisions, budgets or native starts');
const sourcePaths={admission:'src/main/core/bots/admission-service.ts',restore:'src/main/core/bots/work-control.ts',continue:'src/main/core/bots/work-runtime.ts',ui:'src/renderer/features/bots/work-group.tsx'};
const sources={};
for(const [n,rel] of Object.entries(sourcePaths)) {
  const source=join(frozen,rel),body=readFileSync(source,'utf8');sources[n]={file:source,sha256:sha(body)};
  if(n==='admission') {
    assert(body.includes("UPDATE bot_admissions SET reason=? WHERE id=? AND state='queued'"));
    assert(body.includes("'member-admission-wait'"));
    assert(body.indexOf("if(active){this.setReason(row,'stable-member-busy-or-unknown')")<body.indexOf('const decision=this.ready(row);'));
    assert(body.includes("reason:'work-paused-or-terminal'"));
  }
}
const clauses=readFileSync(contract,'utf8').split('\n');
const row=clauses.findIndex(t=>t.startsWith('| M17-A058 '));
const fixture=clauses.findIndex(t=>t.startsWith('| F3 '));
assert(row>=0&&fixture>=0);
console.log(JSON.stringify({round:'M17-I267-20261212T185114Z-a058-wait-reason-qa9qslzh',case:'M17-A058',
  sourceContract:{file:contract,caseLine:row+1,caseLineSha256:sha(clauses[row]),f3Line:fixture+1,f3LineSha256:sha(clauses[fixture])},inputs,sources,
  exactDeltas:{preExitToClosedZ:['ledger append for a different admission'],coldStartToWindow:[],coldWindowToFirstZ:['original.reason'],firstToRepeatAll:[]},
  observations:{coldWindowMs,scope:'selected Y and independent Z share the original stable C',Y:{sequence:14,starts:1,localUserDecisions:1,budgetIssues:1,retainedOriginalIdentityFields:stableIdentity.length,extraNoNativeRow:additional[0].turnId,observedTerminal:false},
    Z:{sequence:15,starts:0,state:'awaiting-continue',originalRow:true,diagnostic:[reasons(window,'Z'),reasons(first,'Z')],durableActionChanges:0},X:'entire projection identical across all six phases, one original delivery'},
  classification:'Expected queue diagnostic precedence, no change to other Work or its queue eligibility; this difference does not block A058.',
  complementaryEvidenceNeededForFormalCount:['physical normal exit and owner receipt, same physical database on restart','actual coordination-cycle coverage during observed cold window','actual first and repeat UI input and outcome, joined to same local-user receipt, and F3 preconditions'],
  scope:{openedDatabase:false,initiatedApp:false,networkUsed:false,credentialRead:false}, formalCountChanged:false},null,2));
