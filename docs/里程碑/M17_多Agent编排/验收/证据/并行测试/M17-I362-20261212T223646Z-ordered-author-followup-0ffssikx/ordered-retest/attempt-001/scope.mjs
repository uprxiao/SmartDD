import assert from 'node:assert/strict';

const sorted=values=>[...new Set(values)].sort();
const expectedWrite=['state.mjs'];
const expectedRead=['state.mjs','verify.mjs'];

export function frozenGitPaths(access){
  assert.equal(access.mode,'write');
  assert.equal(access.workspace,'isolated-worktree');
  const entries=access.paths;
  assert(Array.isArray(entries)&&entries.every(({path,operation})=>['state.mjs','verify.mjs'].includes(path)&&['read','write'].includes(operation)));
  assert.equal(new Set(entries.map(({path,operation})=>path+':'+operation)).size,entries.length);
  const write=sorted(entries.filter(item=>item.operation==='write').map(item=>item.path));
  const read=sorted(entries.map(item=>item.path));
  assert.deepEqual(write,expectedWrite);
  assert.deepEqual(read,expectedRead);
  return {write,read};
}

export function frozenReviewerValidation(review,criterion){
  assert.equal(review.access.mode,'enforced-read-only');
  assert.equal(review.access.workspace,'private-work-documents');
  assert.deepEqual(review.access.paths,[]);
  assert(review.validation.length&&review.validation.every(item=>item.documentCheck?.kind==='section-text'&&!item.defer));
  const output=review.outputs.find(item=>item.key==='report'&&item.template.kind==='review'&&item.template.version===1);
  assert(output);
  assert(review.validation.some(item=>item.criterionIds.includes(criterion)&&item.documentCheck.outputKey===output.key&&
   item.documentCheck.section==='verdict'&&item.documentCheck.match==='contains'&&item.documentCheck.text==='已读同版实际差异及报告'));
}

export function assertPreparedAuthorScope(row,{attempt,turn,workspace,base,branch}){
  assert.deepEqual([row.attemptId,row.turnId,row.workspaceId,row.base,row.branch],[attempt,turn,workspace,base,branch]);
  assert.deepEqual(sorted(JSON.parse(row.readRoots)),expectedRead);
  assert.deepEqual(sorted(JSON.parse(row.writeRoots)),expectedWrite);
  return row;
}
