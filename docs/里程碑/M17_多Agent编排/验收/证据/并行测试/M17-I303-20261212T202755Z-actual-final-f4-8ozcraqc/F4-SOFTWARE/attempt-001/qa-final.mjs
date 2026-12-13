import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {incrementCounter,readCounter} from './counter.mjs';
const criterion=process.argv[2];
assert(['AC1','AC2'].includes(criterion));
const dir=mkdtempSync(join(process.cwd(),'qa-final-'));
const file=join(dir,'counter.txt');
try {
  if(criterion==='AC1') {
    assert.equal(readCounter(file),0);
    assert.equal(incrementCounter(file),1);
    assert.equal(readCounter(file),1);
    assert.equal(incrementCounter(file),2);
    assert.equal(readCounter(file),2);
    assert.equal(readFileSync(file,'utf8'),'2\n');
  } else {
    writeFileSync(file,'corrupt!\n');
    assert.throws(()=>readCounter(file),{code:'INVALID_COUNTER'});
    assert.throws(()=>incrementCounter(file),{code:'INVALID_COUNTER'});
    assert.equal(readFileSync(file,'utf8'),'corrupt!\n');
  }
} finally {
  rmSync(dir,{force:true,recursive:true});
}
assert(!existsSync(dir));
console.log(criterion+'-verified-and-clean');
