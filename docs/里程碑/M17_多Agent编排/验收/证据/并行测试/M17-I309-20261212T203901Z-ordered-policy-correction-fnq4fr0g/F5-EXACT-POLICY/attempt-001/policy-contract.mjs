import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { reviewContract } from '/private/tmp/willyou-ordered-cold-inspect.a54h_zpe/plan-contract.mjs';

export const expectedPolicy='willyou-host-private-documents-v1';
export const oldPolicy='willyou-host-private-documents';
const nodes=['review-first','review-second'];
const sha=source=>createHash('sha256').update(source).digest('hex');
const exactNode=(plan,id)=>{const found=plan.entries.filter(entry=>entry.id===id);assert.equal(found.length,1);return found[0];};
export const invalidPolicies=plan=>nodes.flatMap(node=>{
  const actual=exactNode(plan,node).access.policyRef;
  return actual===expectedPolicy?[]:[{node,policyRef:actual,expected:expectedPolicy}];
});
export function assertStrictPlan(document,context){
  const report=reviewContract(document,context);
  assert.deepEqual(report.missing,[]);
  assert.deepEqual(invalidPolicies(document),[]);
  return report;
}
export function projectPolicyOnly(original,base,reason){
  const plan=structuredClone(original);
  for(const node of nodes){
    const entry=exactNode(plan,node);
    assert.equal(entry.access.policyRef,oldPolicy);
    entry.access.policyRef=expectedPolicy;
  }
  plan.baseRevisionId=base;
  plan.revisionReason=reason;
  return plan;
}
export function assertOnlyPolicyCorrection(document,original,base){
  assert.equal(document.baseRevisionId,base);
  assert.equal(typeof document.revisionReason,'string');
  assert(document.revisionReason.trim());
  assert.deepEqual(document,projectPolicyOnly(original,base,document.revisionReason),'Only the two reviewer policy references and required revision metadata may change');
}
// Executes the unchanged frozen plan/contract bodies with a synthetic dependency envelope.
// Actual user permission, current profiles, registered Git and runtime approval remain in App.
export function frozenScope(bundle){
  const root=join(bundle,'source/src');
  const read=relative=>{const path=join(root,relative);assert.equal(realpathSync(path),path);return readFileSync(path,'utf8');};
  const bots=name=>read('main/core/bots/'+name+'.ts');
  const runtime=bots('native-document-work');
  const policy=bots('private-lead-workspace');
  const shared=read('shared/bot-plan.ts');
  assert.equal(sha(runtime),'36e8dd16e853daec6aa6aa684a446c861d23d80ff003cd09e7258e0c8e787c80');
  assert.equal(sha(policy),'85a1d647d7e528dd3dea90227be8ad653eadf664a137652100811267ca983821');
  const snapshot=bots('project-snapshot-inputs');
  const line=(body,prefix)=>{const found=body.split('\n').filter(part=>part.startsWith(prefix));assert.equal(found.length,1);return found[0].replace(/^export /,'');};
  const snippet=(start,end)=>{const from=runtime.indexOf(start),to=runtime.indexOf(end,from);assert(from>=0&&to>from);return runtime.slice(from,to);};
  const fragment=`${line(shared,'export const botPlanNodeKey=')}
${line(snapshot,'export const projectSnapshotReadPolicyId=')}
${line(snapshot,'export const projectTextWorktreePolicyId=')}
${line(snapshot,'export const projectSnapshotReadAccess=')}
${line(snapshot,'export const projectTextWorktreeAccess=')}
${line(policy,'export const documentWorkPolicyId=')}
${snippet('const planTasks=','const projectRequests=')}
class ScopeContract {
  d={nativeAuthor:{},projectInputs:{}};
${snippet('  private taskContract(','  private captureProjectReads(')}
}
({host:new ScopeContract(),documentWorkPolicyId});`;
  const tested=runInNewContext(stripTypeScriptTypes(fragment),{}, {timeout:1000});
  assert.equal(tested.documentWorkPolicyId,expectedPolicy);
  return document=>tested.host.supportedPlan(document,{rules:[]},false);
}
export function assertCorrectedHistory(rows,before,work,actor,turnId){
  assert(rows.length===before.length||rows.length===before.length+1,'Only one correction may be appended');
  assert.deepEqual(rows.slice(0,-1).slice(0,before.length-1),before.slice(0,-1));
  const newest=rows.length>before.length?rows.at(-1):null;
  const old=rows[before.length-1];
  const previous=before.at(-1);
  assert.deepEqual(old,newest?.state==='validated'?{...previous,state:'superseded'}:previous);
  if(!newest)return null;
  assert.deepEqual([newest.ordinal,newest.source_task_id,newest.source_turn_id,newest.source_actor_id,newest.requirement_revision_id,newest.requirement_digest],
    [before.length+1,actor.task_id,turnId,actor.id,work.current_revision_id,work.requirement_digest]);
  if(newest.state==='validated') {
    assert.equal(newest.base_revision_id,previous.id);
    assert.deepEqual(JSON.parse(newest.diagnostics_json),[]);
  }
  return newest;
}
