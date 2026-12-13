import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {approvedCli,pins,root,sha} from './guards.mjs';
const denied=join(root,'offline-invalid-live-description.json');
const incoherent=join(root,'offline-controls','owned-app-result.json');
const raw=JSON.stringify({version:1,manifestSha256:pins.manifest,projectTag:'should-never-start',cliHome:approvedCli,independent:null});
const incomplete=JSON.stringify({runtime:join(root,'offline-controls')});
writeFileSync(denied,raw,{mode:0o600});
writeFileSync(incoherent,incomplete,{mode:0o600});
const environment={PATH:'/usr/bin:/bin:/opt/homebrew/bin',HOME:join(root,'fixture-home'),TMPDIR:join(root,'fixture-tmp'),LANG:'C'};
const actions=[
  ['owner-a75.mjs','--live',denied], // valid directory, but missing the distinct approved provider
  ['owner-a75.mjs','--live','/private/tmp/willyou-verified-release-plan.yw7hdwh0/stale.json'],
  ['verify-closed.mjs',incoherent,sha(incomplete)],
];
const results=actions.map(args=>{
  const outcome=spawnSync('/opt/homebrew/bin/node',args,{cwd:root,encoding:'utf8',timeout:30000,env:environment});
  assert.equal(outcome.status,1);
  assert(!outcome.signal&&!outcome.error);
  assert(/AssertionError/.test(outcome.stderr));
  return {script:args[0],exit:1,beforeAnyAppOrAuthentication:true};
});
assert(!readdirSync(root).some(n=>n.startsWith('runtime.')||n.startsWith('issued-')));
console.log(JSON.stringify({results,actualAppStarted:false,openedAnyPort:false,authorizationRead:false},null,2));
