import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {assertActualSoftwarePlan,fixturePlan} from './plan-contract.mjs';
import {parseOriginalSoftwareReport,softwareRowsSql} from './observe-software.mjs';

const testRoot='/private/tmp/willyou-transfer-turn-snapshots.mpkfdj96';
const frozen='/private/tmp/willyou-ordered-base-build.4czt_dhr';
const sha=data=>createHash('sha256').update(data).digest('hex');
assert.equal(sha(readFileSync(join(frozen,'package-verification.json'))),'79b3d51dfe88da820eec883bd5f8454e3bf31534f05cb7885df4af0fdc6e7741');
const {scope,plan}=fixturePlan();
assertActualSoftwarePlan(plan,scope);

const read=file=>readFileSync(join(frozen,'source/src',file),'utf8');
const folder='main/core/bots/';
const runtime=read(folder+'native-document-work.ts');
const policy=read(folder+'private-lead-workspace.ts');
const shared=read('shared/bot-plan.ts');
const snapshot=read(folder+'project-snapshot-inputs.ts');
const line=(text,prefix)=>{
  const found=text.split('\n').filter(line=>line.startsWith(prefix));
  assert.equal(found.length,1);
  return found[0].replace(/^export /,'');
};
function part(source,start,end){
  const i=source.indexOf(start),j=source.indexOf(end,i+start.length);
  assert(i>=0&&j>i);
  return source.slice(i,j);
}
const actual=`
${line(shared,'export const botPlanNodeKey=')}
${part(shared,'export function botPlanDeferredFinalTests(','export type BotPlanTask=').replace('export ','')}
${line(snapshot,'export const projectSnapshotReadPolicyId=')}
${line(snapshot,'export const projectTextWorktreePolicyId=')}
${line(snapshot,'export const projectSnapshotReadAccess=')}
${line(snapshot,'export const projectTextWorktreeAccess=')}
${line(policy,'export const documentWorkPolicyId=')}
${part(runtime,'const planTasks=','const projectRequests=')}
class Gate {
  d={nativeAuthor:{},projectInputs:{}};
  ${part(runtime,'  private taskContract(','  private captureProjectReads(')}
}
new Gate();`;
const gate=runInNewContext(stripTypeScriptTypes(actual),{},{timeout:1000});
assert.equal(gate.supportedPlan(plan,[],false).length,0);
assert.equal(gate.supportedPlan(plan,[],true).length,0);
const other={
  oldPolicy:p=>{p.entries[1].access.policyRef='willyou-host-private-documents';},
  readIntent:p=>{p.entries[1].access.mode='read-intent';},
  noAuthority:p=>{p.entries[0].access.paths=p.entries[0].access.paths.filter(item=>item.operation==='read');},
  noIndependentMember:p=>{p.entries[1].ownerInstanceId=p.entries[0].ownerInstanceId;},
};
for(const [label,edit] of Object.entries(other)){
  const bad=structuredClone(plan);edit(bad);
  assert.throws(()=>gate.supportedPlan(bad,[],false),undefined,label);
}
const run=randomUUID(),operation=randomUUID(),version=randomUUID(),commit='a'.repeat(40);
const start=JSON.stringify({input:{check:{kind:'author-self-test',key:'self'},target:{versionId:version}},commit});
const finish=JSON.stringify({status:'pass',report:{id:randomUUID(),bytes:256,digest:'e'.repeat(64)}});
const row={id:operation,start,finish};
const stmt=softwareRowsSql(run);
assert.equal([...stmt.matchAll(new RegExp(run,'g'))].length,2);
assert.match(stmt,/s.id=f.causation_id/);
assert.throws(()=>softwareRowsSql('not-a-uuid'));
const winner=parseOriginalSoftwareReport([row],version,commit);
assert.equal(winner.id,operation);
assert.equal(parseOriginalSoftwareReport([row],randomUUID(),commit),null);
assert.throws(()=>parseOriginalSoftwareReport([row],version,'b'.repeat(40)));
assert.throws(()=>parseOriginalSoftwareReport([row,row],version,commit));
assert.throws(()=>parseOriginalSoftwareReport([{...row,finish:'{"status":"unknown","report":null}'}],version,commit));
console.log(JSON.stringify({productionScopeSourceSha256:sha(runtime),supportedPlanPositive:{preflight:true,frozen:true},
  productionGateNegatives:Object.keys(other),hostJournalSqlStatic:{bothRunBindings:true,sameOriginalCausation:true,sqliteExecuted:false},
  originalReceiptParserControls:{valid:1,negatives:4},appStarted:false,listenerOpened:false,providerCalls:0}));
