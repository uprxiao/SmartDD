import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {root,ownPath,fixture} from './scenario.mjs';

const project=join(root,'formal-project');
const evidence=join(root,'evidence/00-original-file-identity.json');
const projectNames=['.',...Object.keys(fixture.records),'.git/index'];

export function inspectOriginalPhysical(){
  assert.equal(ownPath(project),project);
  return Object.fromEntries(projectNames.map(name=>{
    const path=name==='.'?project:join(project,name);
    assert.equal(realpathSync(path),path);
    const stat=lstatSync(path,{bigint:true});
    assert(name==='.'?stat.isDirectory():stat.isFile());
    assert.equal(stat.uid,BigInt(process.getuid()));
    return [name,{device:String(stat.dev),inode:String(stat.ino),mode:Number(stat.mode)&0o777}];
  }));
}

export function assertOriginalPhysical(){
  const expected=JSON.parse(readFileSync(evidence));
  assert.equal(expected.head,fixture.head);
  assert.deepEqual(inspectOriginalPhysical(),expected.identities);
  return expected.identities;
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
  assert.deepEqual(process.argv.slice(2),['--seal-original']);
  const bytes=readFileSync(join(project,'.git/index'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),fixture.indexDigest);
  const data={head:fixture.head,identities:inspectOriginalPhysical(),modesAreLocalSyntheticFixture:true};
  writeFileSync(evidence,JSON.stringify(data,null,2)+'\n',{mode:0o600,flag:'wx'});
  console.log(JSON.stringify(data));
}
