import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {incrementCounter,readCounter} from './counter.mjs';
const dir=mkdtempSync(join(process.cwd(),'author-'));
try {
  const file=join(dir,'counter.txt');
  assert.equal(readCounter(file),0);
  assert.equal(incrementCounter(file),1);
  assert.equal(readCounter(file),1);
  writeFileSync(file,'bad\n');
  assert.throws(()=>incrementCounter(file),{code:'INVALID_COUNTER'});
  assert.equal(readFileSync(file,'utf8'),'bad\n');
  console.log('author-local-pass');
} finally {
  rmSync(dir,{force:true,recursive:true});
}
