import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { planShape, reviewPairs, roles, bindFixture } from '/private/tmp/willyou-verified-release-plan.yw7hdwh0/scenario.mjs';
import { frozenGitPaths, frozenReviewerValidation } from '/private/tmp/willyou-a73-shared-path.l6ymtr50/scope.mjs';
import { bundle, oldRoot } from './retained.mjs';

const key=ref=>ref.node.itemId+'#'+ref.outputKey;
const set=(a,b)=>assert.deepEqual([...a].sort(),[...b].sort());
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const expectedOutputs=new Map(planShape.entries.map(task=>[task.id,task.outputs[0]]));
const exactScope=/^[a-zA-Z0-9][a-zA-Z0-9:._/-]*$/;
export function assertActualPlan(document,work,members){
  assert.deepEqual(document.requirement,{revisionId:work.current_revision_id,digest:work.requirement_digest});
  assert(document.stages.length&&document.stages.every(stage=>Object.keys(stage).sort().join(',')==='id,title'));
  assert.deepEqual(Object.keys(members).sort(),[...roles].sort());
  assert.equal(new Set(Object.values(members).map(member=>member.id)).size,roles.length);
  set(document.entries.map(task=>task.id),planShape.entries.map(task=>task.id));
  const found=new Map(document.entries.map(task=>[task.id,task]));
  const transitive=(before,after,seen=new Set())=>{
    if(before===after||seen.has(after))return false;
    const task=found.get(after);assert(task);
    const visited=new Set([...seen,after]);
    return task.dependsOn.some(parent=>parent.itemId===before||transitive(before,parent.itemId,visited));
  };
  for(const expected of planShape.entries){
    const actual=found.get(expected.id);
    assert.deepEqual([actual.kind,actual.roleKey,actual.ownerInstanceId],['task',expected.roleKey,members[expected.roleKey].id]);
    assert.deepEqual(actual.methods,[]);
    assert.deepEqual(actual.acceptanceCriteriaIds,expected.acceptanceCriteriaIds);
    assert.deepEqual([actual.access.mode,actual.access.workspace],[expected.access.mode,expected.access.workspace]);
    for(const parent of actual.dependsOn)assert(found.has(parent.itemId)&&parent.itemId!==actual.id&&!transitive(actual.id,parent.itemId));
    for(const parent of expected.dependsOn)assert(transitive(parent.itemId,actual.id),'Required original prerequisite '+parent.itemId+' → '+actual.id);
    assert(actual.inputs.some(input=>input.kind==='requirement'&&input.revisionId===work.current_revision_id&&input.digest===work.requirement_digest));
    assert(actual.inputs.every(input=>input.kind==='requirement'||input.kind==='output'));
    assert(actual.inputs.every(input=>input.kind!=='requirement'||input.revisionId===work.current_revision_id&&input.digest===work.requirement_digest));
    const [output]=actual.outputs,approvedOutput=expectedOutputs.get(actual.id);
    assert.equal(actual.outputs.length,1);
    assert.deepEqual([output.key,output.artifactType,output.template.kind,output.template.version],
      [approvedOutput.key,approvedOutput.artifactType,approvedOutput.template.kind,1]);
    const outputs=actual.inputs.filter(input=>input.kind==='output');
    for(const input of outputs){
      assert.equal(input.versionPolicy,'current');
      assert(transitive(input.source.node.itemId,actual.id));
      assert.equal(expectedOutputs.get(input.source.node.itemId)?.artifactType,input.artifactType);
      assert.equal(expectedOutputs.get(input.source.node.itemId)?.key,input.source.outputKey);
    }
    const actualKeys=outputs.map(input=>key(input.source));
    const required=expected.inputs.filter(input=>input.kind==='output').map(input=>key(input.source));
    const extras={ 'integrate-first':['review-first#report'], 'integrate-second':['integrate-first#integrated','review-second#report'] }[actual.id]??[];
    assert.equal(new Set(actualKeys).size,actualKeys.length);
    assert(required.every(input=>actualKeys.includes(input))&&actualKeys.every(input=>required.includes(input)||extras.includes(input)));
    if(expected.access.mode==='write'){
      assert(exactScope.test(actual.access.policyRef));frozenGitPaths(actual.access);
      assert(['support','deliverable'].includes(output.purpose));
      assert.equal(actual.validation.length,1);
      assert.deepEqual([actual.validation[0].key,actual.validation[0].criterionIds,actual.validation[0].documentCheck,actual.validation[0].defer],
        ['self',expected.acceptanceCriteriaIds,undefined,undefined]);
    }else{
      assert.equal(actual.access.policyRef,'willyou-host-private-documents-v1');
      assert.equal(output.purpose,'review-evidence');frozenReviewerValidation(actual,expected.acceptanceCriteriaIds[0]);
    }
    if(expected.integration){
      assert.equal(actual.integration?.outputKey,'integrated');
      const expectedGitSources=actual.id==='integrate-first'?['first#implementation']:['second#implementation',...(actualKeys.includes('integrate-first#integrated')?['integrate-first#integrated']:[])];
      set(actual.integration.sources.map(key),expectedGitSources);
      set(outputs.filter(input=>input.artifactType==='implementation').map(input=>key(input.source)),expectedGitSources);
    }else assert.equal(actual.integration,undefined);
  }
  const second=found.get('second');
  assert(second.inputs.some(input=>input.kind==='output'&&key(input.source)==='integrate-first#integrated'));
  assert(second.inputs.some(input=>input.kind==='output'&&key(input.source)==='review-integrate-first#report'));
  assert.equal(document.checks.length,4);
  for(const [role,producer,reviewer,output] of reviewPairs){
    const matching=document.checks.filter(check=>check.reviewer.itemId===reviewer);
    assert.equal(matching.length,1);
    const check=matching[0];
    assert.deepEqual(check.binding,{kind:'member-review',authorInstanceId:members[role].id});
    assert.equal(key(check.target),producer+'#'+output);
    assert.equal(check.documentChecks,undefined);
    set(check.dimensions.map(d=>({技术:'technical',业务:'business'}[d]??d)),['technical','business']);
  }
  const delivery=document.delivery.map(key);
  assert.equal(new Set(delivery).size,delivery.length);
  assert(delivery.includes('integrate-second#integrated'));
  const allowed=new Set(['first#implementation','integrate-first#integrated','second#implementation','integrate-second#integrated']);
  assert(delivery.every((tag,index)=>allowed.has(tag)&&found.get(document.delivery[index].node.itemId).outputs[0].purpose==='deliverable'));
  const recipes=JSON.parse(Buffer.from(bindFixture().attachments[0].base64,'base64'));
  assert.equal(recipes.recipes.length,4);
  for(const recipe of recipes.recipes){
    const task=found.get(recipe.node.itemId);assert.equal(task.roleKey,recipe.roleKey);
    assert.equal(task.outputs[0].key,recipe.target.outputKey);
    assert.equal(task.validation[0].key,recipe.check.key);
    assert.deepEqual(task.validation[0].criterionIds,recipe.criterionIds);
  }
  return {eightNodes:document.entries.length,members:roles.length,requiredCurrentReviews:document.checks.length,
    exactAncestorSource:found.get('integrate-second').integration.sources.map(key),delivery,allOriginalChecksRetained:true};
}

export function frozenNativeScope(document){
  const repo=join(bundle,'source/src');
  const folder='main/core/bots/';
  const pinned=JSON.parse(readFileSync(join(oldRoot,'expected-payload-files.json')));
  const read=name=>readFileSync(join(repo,name),'utf8');
  const runtime=read(folder+'native-document-work.ts');
  assert.equal(sha(runtime),pinned['src/'+folder+'native-document-work.ts']);
  const policy=read(folder+'private-lead-workspace.ts');
  const shared=read('shared/bot-plan.ts');
  const snapshot=read(folder+'project-snapshot-inputs.ts');
  const line=(text,prefix)=>{const selected=text.split('\n').filter(l=>l.startsWith(prefix));assert.equal(selected.length,1);return selected[0].replace(/^export /,'');};
  const part=(start,end)=>{const from=runtime.indexOf(start),to=runtime.indexOf(end,from);assert(from>=0&&to>from);return runtime.slice(from,to);};
  const finalStart=shared.indexOf('export function botPlanDeferredFinalTests(');
  const finalEnd=shared.indexOf('export type BotPlanTask=',finalStart);
  assert(finalStart>=0&&finalEnd>finalStart);
  const src=`${line(shared,'export const botPlanNodeKey=')}
${shared.slice(finalStart,finalEnd).replace('export ','')}
${line(snapshot,'export const projectSnapshotReadPolicyId=')}
${line(snapshot,'export const projectTextWorktreePolicyId=')}
${line(snapshot,'export const projectSnapshotReadAccess=')}
${line(snapshot,'export const projectTextWorktreeAccess=')}
${line(policy,'export const documentWorkPolicyId=')}
${part('const planTasks=','const projectRequests=')}
class ScopeContract { d={nativeAuthor:{},projectInputs:{}};
${part('  private taskContract(','  private captureProjectReads(')}
}
new ScopeContract();`;
  const gate=runInNewContext(stripTypeScriptTypes(src),{},{timeout:1000});
  assert.equal(gate.supportedPlan(document,{rules:[]},false).length,0);
}
