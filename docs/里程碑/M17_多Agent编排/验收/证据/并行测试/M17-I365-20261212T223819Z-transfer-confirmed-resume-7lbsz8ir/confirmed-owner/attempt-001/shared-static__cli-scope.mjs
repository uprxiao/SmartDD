import assert from 'node:assert/strict';

const approved='/private/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home';

export function approvedCliPath(candidate=approved){
 assert.equal(candidate,approved,'Only the previously authorized standalone test enrollment may be used');
 return candidate;
}

export function rejectUnapprovedCli(){
 assert.equal(approvedCliPath(approved),approved);
 const denied=['/private/tmp/willyou-a71-shared-path.qojrrrb9/home','/private/tmp/willyou-a73-shared-path.l6ymtr50/home',
  approved+'/../home','/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home','/private/tmp',approved+'/codex-state'];
 for(const path of denied)assert.throws(()=>approvedCliPath(path));
 return {allowedPriorIsolatedEnrollment:true,denied:denied.length,fileSystemCalls:0};
}
