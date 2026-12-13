import assert from 'node:assert/strict';
import {model,planIdentity,roles} from './scenario.mjs';
const order=items=>[...items].sort();
const sameSet=(actual,expected)=>assert.deepEqual(order(actual),order(expected));
export function assertActualPlan(actual,config,confirmed){
  const identity=planIdentity(config.team,confirmed.requirement,{projectId:config.projectId,teamId:config.teamId});
  assert.equal(new Set(Object.keys(roles).map(k=>identity[k])).size,8);
  const expected=model(identity).plan;
  assert.deepEqual(actual.requirement,expected.requirement);
  assert.equal(actual.baseRevisionId,null);
  assert(actual.stages.length>0&&actual.stages.every(stage=>Object.keys(stage).sort().join(',')==='id,title'));
  sameSet(actual.entries.map(n=>n.id),expected.entries.map(n=>n.id));
  const nById=new Map(actual.entries.map(n=>[n.id,n]));
  function before(first,later,seen=new Set()){
    if(first===later||seen.has(later))return false;
    const visited=new Set([...seen,later]);
    return (nById.get(later)?.dependsOn??[]).some(d=>d.itemId===first||before(first,d.itemId,visited));
  }
  for(const node of expected.entries){
    const observed=nById.get(node.id);
    assert.equal(observed.kind,'task');assert.equal(observed.roleKey,node.roleKey);
    assert.equal(observed.ownerInstanceId,node.ownerInstanceId);
    sameSet(observed.acceptanceCriteriaIds,node.acceptanceCriteriaIds);
    assert(node.dependsOn.every(d=>before(d.itemId,observed.id)),'missing original independent prerequisite '+node.id);
    assert.equal(observed.access.mode,node.access.mode);assert.equal(observed.access.workspace,node.access.workspace);
    assert.equal(typeof observed.access.policyRef,'string');assert(observed.access.policyRef.trim());
    assert.deepEqual(observed.methods,[]);
    if(node.access.mode==='write'){
      const ops=observed.access.paths.map(i=>i.operation+':'+i.path);
      assert(ops.includes('write:counter.mjs')&&ops.includes('read:author-check.mjs'));
      assert(ops.every(p=>['write:counter.mjs','read:author-check.mjs','read:counter.mjs'].includes(p)));
    }else assert.deepEqual(observed.access,node.access);
    assert.equal(observed.validation.length,node.validation.length);
    for(const required of node.validation){
      const current=observed.validation.find(v=>v.key===required.key);
      assert(current&&!current.defer);sameSet(current.criterionIds,required.criterionIds);
      assert.deepEqual(current.documentCheck,required.documentCheck);
    }
    assert.equal(observed.outputs.length,1);
    const out=observed.outputs[0],want=node.outputs[0];
    assert.deepEqual([out.key,out.artifactType,out.template,out.purpose],[want.key,want.artifactType,want.template,want.purpose]);
    assert.deepEqual(observed.integration,node.integration);
    for(const needed of node.inputs){
      if(needed.kind==='requirement')assert(observed.inputs.some(v=>v.kind==='requirement'&&v.revisionId===needed.revisionId&&v.digest===needed.digest));
      if(needed.kind==='output')assert(observed.inputs.some(v=>v.kind==='output'&&v.source.node.itemId===needed.source.node.itemId&&
         v.source.outputKey===needed.source.outputKey&&v.artifactType===needed.artifactType&&v.versionPolicy==='current'));
    }
  }
  assert.equal(actual.checks.length,expected.checks.length);
  for(const c of expected.checks){
    const row=actual.checks.find(v=>v.target.node.itemId===c.target.node.itemId&&v.target.outputKey===c.target.outputKey&&v.reviewer.itemId===c.reviewer.itemId);
    assert(row);
    assert.deepEqual(row.binding,c.binding);
    sameSet(row.dimensions.map(x=>c.binding.kind==='member-review'?({'技术':'technical','业务':'business'}[x]??x):x),c.dimensions);
    assert.deepEqual(row.documentChecks,c.documentChecks);
  }
  assert.deepEqual(actual.delivery,expected.delivery);
  return {identity,entries:actual.entries.length,checks:actual.checks.length,delivery:actual.delivery};
}
