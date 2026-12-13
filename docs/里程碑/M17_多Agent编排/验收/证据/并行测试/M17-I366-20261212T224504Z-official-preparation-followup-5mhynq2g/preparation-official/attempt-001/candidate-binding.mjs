import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {bindA77,candidateRoot,validateTarget} from './shared-static/package-binding.mjs';

export const candidate='/private/tmp/willyou-preparation-peer.eqyq7obn';
export const candidateSha='fc5cdc9f1abb0b88de7d24566e2430cb2a208c8689f48b5a21a78935afede7b7';
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const routes=['src/main/core/bots/preparation-materials.ts','src/main/core/bots/specialist-preparation.test.ts',
  'src/main/core/bots/host-tools.ts','src/main/core/bots/context-runtime.ts','src/main/core/bots/work-controller.ts',
  'src/main/core/bots/native-document-work.ts','src/main/core/bots/preparation-service.ts','src/renderer/features/bots/work-group.tsx'];
export function candidateFiles(){
  const candidateInput=join(candidate,'candidate.json'),source=join(candidate,'source');
  assert.equal(realpathSync(candidateInput),candidateInput);
  assert.equal(sha(candidateInput),candidateSha);
  const pins=JSON.parse(readFileSync(candidateInput,'utf8'));
  assert(routes.every(path=>Object.hasOwn(pins,path)));
  for(const [name,hash] of Object.entries(pins)){
    assert(/^(src\/)\S+\.tsx?$/.test(name)&&!name.split('/').includes('..')&&/^[a-f0-9]{64}$/.test(hash));
    const path=join(source,name);
    assert.equal(realpathSync(path),path);
    assert(lstatSync(path).isFile());
    assert.equal(sha(path),hash,name);
  }
  return {source,pins};
}
export function assertCandidatePack(phase,digest,path=candidateRoot){
  validateTarget(path);
  const local=candidateFiles();
  if(phase==='--offline'){
    assert.equal(digest,undefined);
    return {source:local.source,payloadsMatched:local.pins,build:{candidateSha256:candidateSha,packageVerified:false}};
  }
  const pack=bindA77(phase,digest,path);
  for(const [name,pin] of Object.entries(local.pins).filter(([p])=>!p.endsWith('.test.ts')&&!p.endsWith('.test.tsx'))){
    const file=join(pack.source,name);
    assert.equal(realpathSync(file),file);
    assert.equal(sha(file),pin,name);
  }
  return {...pack,build:{...pack.build,candidateSha256:candidateSha}};
}
