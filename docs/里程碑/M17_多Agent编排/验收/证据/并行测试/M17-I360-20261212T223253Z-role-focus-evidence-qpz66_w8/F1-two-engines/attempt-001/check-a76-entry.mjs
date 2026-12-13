import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {approvedPublicPair,executeA76A007,offlineBoundary,ownerReadMethods} from './a76-a007-runner.mjs';
import {root,source} from './qualify-a76.mjs';

const c={kind:'profile',profileId:'f0f0f0f0-aabb-4b0e-8888-0123456789aa',model:'gpt-6.1-sol',effort:'high'};
const a={kind:'profile',profileId:'f0f0f0f0-aabb-4b0e-8888-0123456789bb',model:'claude-opus-5-5',effort:'high'};
const pair={codex:c,claude:a};
assert.deepEqual(approvedPublicPair(pair),pair);
let actions=0;
const never=new Proxy({}, {get(){actions++;throw Error('owner must not be touched on blocked input');}});
const rejects=[
  undefined,{codex:c},{codex:c,claude:{...a,profileId:c.profileId}},{codex:c,claude:{...a,model:'gemini-4-neon'}},
  {codex:c,claude:{...a,effort:null}},{codex:c,claude:{...a,additional:'unexpected'}},{codex:{...c,model:'default'},claude:a},
];
for(const input of rejects)await assert.rejects(()=>executeA76A007(never,input));
assert.equal(actions,0);
assert(ownerReadMethods.has('botPlans.history'));
const current=readFileSync(join(source,'src/main/core/bots/native-profile-qualification.ts'),'utf8');
assert.match(current,/p\?\.source==='provider'&&p\.kind==='claude'/);
assert.match(current,/profile\?\.source!=='login'\|\|profile\.kind!=='codex'/);
const journal=JSON.parse(readFileSync(join(source,'drizzle/meta/_journal.json'),'utf8')).entries;
const schema=journal.map(x=>readFileSync(join(source,'drizzle',x.tag+'.sql'),'utf8')).join('\n');
const id="'f0f0f0f0-aabb-4b0e-8888-0123456789aa'";
execFileSync('/usr/bin/sqlite3',['-bail',':memory:'],{input:schema+'\n'+
 `SELECT (SELECT count(*) FROM agent_turns WHERE task_id=${id}) AS turns,
   (SELECT count(*) FROM bot_work_actor_bindings WHERE task_id=${id} AND state='active') AS actors;`,timeout:5000});
const obs=offlineBoundary();
console.log(JSON.stringify({appStarted:false,realProviderCalls:0,isolationRoot:root,fixturePositive:1,blockedInputBeforeOwnerContact:rejects.length,
  inMemoryMigrations:journal.length,secondExecutorInA76Scope:'unproven',...obs},null,2));
