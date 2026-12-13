import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { contents } from './review-proof.mjs';
import { root } from './fixed-roots.mjs';

assert.equal(realpathSync(root),root);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const receiptPath=join(root,'synthetic-fixture.json');
assert(!existsSync(receiptPath));
const home=join(root,'git-home');
mkdirSync(home,{mode:0o700});
mkdirSync(join(root,'proof'),{mode:0o700});
const projects={};
const physicalFixtureNonce=randomUUID();
for(const group of ['P1','P2']) {
  const path=join(root,'project-'+group.toLowerCase());
  mkdirSync(path,{mode:0o700});
  mkdirSync(join(path,'docs'),{mode:0o700});
  const files={'docs/spec.md':group==='P1'?`# ${contents.SPEC}\n批准结果为 ${contents.VALUE}，独立复核同版后下游输出 ${contents.AFTER}。\n`:'# A029_B037_P2_SPEC_UNRELATED\nUnrelated control.\n',
    'docs/result.txt':group==='P1'?'Original P1 unchanged control\n':'Independent P2, different unchanged content\n'};
  for(const [name,text] of Object.entries(files)) writeFileSync(join(path,name),text+'本轮隔离夹具 '+physicalFixtureNonce+' '+group+'\n',{flag:'wx',mode:0o600});
  const git=(...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',path,'-c','core.hooksPath=/dev/null',...args],{encoding:'utf8',timeout:4000,
    env:{PATH:'/usr/bin:/bin',HOME:home,TMPDIR:home,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',GIT_AUTHOR_NAME:'A029 B037 Fixture',GIT_AUTHOR_EMAIL:'fixture@example.invalid',GIT_COMMITTER_NAME:'A029 B037 Fixture',GIT_COMMITTER_EMAIL:'fixture@example.invalid'}}).trim();
  git('init','--quiet','--template=','--initial-branch=main');git('add','--',...Object.keys(files));git('commit','--quiet','-m','Frozen '+group+' synthetic fixture');
  assert.equal(git('status','--porcelain=v1'),'');assert.equal(git('remote'),'');
  const spec=join(path,'docs/spec.md'), head=git('rev-parse','HEAD');
  const fileHashes=Object.fromEntries(Object.keys(files).map(key=>[key,sha(readFileSync(join(path,key)))]));
  projects[group]={path,head,tree:git('rev-parse','HEAD^{tree}'),spec,specSha256:fileHashes['docs/spec.md'],fileHashes,digest:sha(JSON.stringify({head,fileHashes}))};
}
assert.notEqual(projects.P1.specSha256,projects.P2.specSha256);
assert.notEqual(projects.P1.fileHashes['docs/result.txt'],projects.P2.fileHashes['docs/result.txt']);
writeFileSync(receiptPath,JSON.stringify({projects,physicalFixtureNonce,synthetic:true,realAppStarted:false},null,2)+'\n',{mode:0o600,flag:'wx'});
console.log(receiptPath);
