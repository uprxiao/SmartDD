import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {assertActualSoftwarePlan,fixturePlan} from './plan-contract.mjs';
import {parseOriginalSoftwareReport,softwareRowsSql} from './observe-software.mjs';

const testRoot='/private/tmp/willyou-task-handover-a75.akl_28hz';
const frozen='/private/tmp/willyou-reviewed-integration-build.qb5t2j_q';
const sha=data=>createHash('sha256').update(data).digest('hex');
assert.equal(sha(readFileSync(join(frozen,'package-verification.json'))),'f6c1693cdd4ea29f40744b78e6c6a6deffe16964b7513ceddcfff47d9c0c88fc');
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
const run=randomUUID(),differentRun=randomUUID(),operation=randomUUID(),version=randomUUID(),commit='a'.repeat(40);
const start=JSON.stringify({input:{check:{kind:'author-self-test',key:'self'},target:{versionId:version}},commit});
const finish=JSON.stringify({status:'pass',report:{id:randomUUID(),bytes:256,digest:'e'.repeat(64)}});
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const q=(...args)=>execFileSync('/usr/bin/sqlite3',['-json',':memory:',args.join('\n')],{
  encoding:'utf8',timeout:2500,cwd:testRoot,env:{PATH:'/usr/bin:/bin',HOME:join(testRoot,'offline-home'),TMPDIR:join(testRoot,'offline-tmp')},
});
const sql=`CREATE TABLE bot_work_events(seq INTEGER PRIMARY KEY,id TEXT,work_run_id TEXT,kind TEXT,payload_json TEXT,causation_id TEXT);
INSERT INTO bot_work_events VALUES(1,'${operation}','${run}','software-verification-started',${quote(start)},NULL);
INSERT INTO bot_work_events VALUES(2,'${randomUUID()}','${differentRun}','software-verification-finished',${quote(finish)},'${operation}');
INSERT INTO bot_work_events VALUES(3,'${randomUUID()}','${run}','software-verification-finished',${quote(finish)},'${operation}');`;
const rows=JSON.parse(q(sql,softwareRowsSql(run)));
assert.equal(rows.length,1);
const winner=parseOriginalSoftwareReport(rows,version,commit);
assert.equal(winner.id,operation);
assert.equal(parseOriginalSoftwareReport(rows,randomUUID(),commit),null);
assert.throws(()=>parseOriginalSoftwareReport(rows,version,'b'.repeat(40)));
assert.throws(()=>parseOriginalSoftwareReport([...rows,...rows],version,commit));
assert.throws(()=>parseOriginalSoftwareReport([{...rows[0],finish:'{"status":"unknown","report":null}'}],version,commit));
console.log(JSON.stringify({productionScopeSourceSha256:sha(runtime),supportedPlanPositive:{preflight:true,frozen:true},
  productionGateNegatives:Object.keys(other),hostJournalSql:{sameRunRows:rows.length,crossRunExcluded:true},
  actualReceiptParserControls:{valid:1,negatives:4},appStarted:false,listenerOpened:false,providerCalls:0}));
