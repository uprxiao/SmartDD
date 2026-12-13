import assert from 'node:assert/strict';
import {mkdirSync,lstatSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {root,ownPrivate,sha} from './guards.mjs';
import {spec,specName,specDigest} from './scenario.mjs';
export function project(tag){
  assert(/^[a-z0-9-]{1,42}$/.test(tag));
  const proj=ownPrivate(join(root,'project-'+tag),false);
  assert.deepEqual(readdirSync(proj),[specName]);
  const p=ownPrivate(join(proj,specName),true);
  const text=readFileSync(p,'utf8');
  assert.equal(sha(text),specDigest);
  return {path:proj,file:p,sha256:specDigest,bytes:Buffer.byteLength(text),identity:[lstatSync(proj).dev,lstatSync(proj).ino]};
}
export function prepare(tag){
  assert(/^[a-z0-9-]{1,42}$/.test(tag));
  const proj=join(root,'project-'+tag);
  mkdirSync(proj,{mode:0o700});
  writeFileSync(join(proj,specName),spec,{flag:'wx',mode:0o600});
  return project(tag);
}
if(process.argv[1]?.endsWith('/seed.mjs')){
  assert.equal(process.argv.length,3);
  console.log(JSON.stringify(prepare(process.argv[2])));
}
