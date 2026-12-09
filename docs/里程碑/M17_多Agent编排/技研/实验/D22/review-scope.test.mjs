import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewScope} from './review-scope.mjs';
const metadata={requires:{AC01:['a.py'],AC02:['a.py','b.py'],AC03:['a.py','z.py']}};
const plan={tickets:[{ticket:'A',outputs:['a.py'],dependsOn:[]},{ticket:'B',outputs:['b.py'],dependsOn:['A']}]};
test('planned downstream artifact defers only integration-dependent AC, no false pass',()=>{
 const a=reviewScope({ticket:'A',plan,treePaths:['a.py'],requiredAC:['AC01','AC02'],metadata});
 assert.deepEqual(a.selected,['AC01']);assert.equal(a.deferred[0].ac,'AC02');assert.equal(a.deferred[0].classification,'DEFERRED_INTEGRATION_ONLY');assert.equal(a.finalOracleUnchanged,true);
});
test('missing current/prerequisite/unowned files run and preserve the objective red',()=>{
 const b=reviewScope({ticket:'B',plan,treePaths:['b.py'],requiredAC:['AC02','AC03'],metadata});
 assert.deepEqual(b.selected,['AC02','AC03']);assert.equal(b.deferred.length,0);assert.equal(b.unresolved.length,2);
 const a=reviewScope({ticket:'A',plan,treePaths:['b.py'],requiredAC:['AC01'],metadata});assert.deepEqual(a.selected,['AC01']);assert.equal(a.deferred.length,0);
});
test('full exact source requires no deferral and unknown AC fails closed',()=>{
 const a=reviewScope({ticket:'B',plan,treePaths:['a.py','b.py'],requiredAC:['AC02'],metadata});assert.deepEqual(a.selected,['AC02']);assert.equal(a.deferred.length,0);
 assert.throws(()=>reviewScope({ticket:'A',plan,treePaths:[],requiredAC:['AC99'],metadata}),/unknown frozen AC/);
});
