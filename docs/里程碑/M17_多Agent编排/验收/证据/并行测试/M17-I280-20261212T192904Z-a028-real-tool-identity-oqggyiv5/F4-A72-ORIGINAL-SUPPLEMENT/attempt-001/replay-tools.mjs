import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,realpathSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {evidenceRoot as p,readQueries,sha,validateOmission} from './observe-retained.mjs';
const f=join(p,'owned-node-a028/userData/smartdd.db');
assert.equal(realpathSync(f),f);assert.equal(statSync(f).ino,122929457);
const {scope,role}=JSON.parse(readFileSync(join(p,'proof/actual-start-receipt.json')));
assert.equal(scope.workRunId,'af51ce5d-75fc-4d58-a344-ce722c255115');
const read=q=>JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 1500',f,q],{encoding:'utf8',maxBuffer:8e6})||'[]');
const a=read(readQueries.attempts(scope.workRunId)).filter(x=>x.node_key==='implement'&&x.ordinal===1);
assert.equal(a.length,1);assert.equal(a[0].state,'completed');assert.equal(a[0].member_id,role.author);
const items=read(readQueries.items(a[0]));
const old=items.filter(x=>x.type==='tool_call'&&x.payload_ref.includes('wy_work_submit_artifact'));
assert(old.length>0);
const counts={};
for(const n of validateOmission(items))counts[n]=(counts[n]||0)+1;
for(const name of ['wy_work_submit_artifact','correct/wy_work_submit_artifact','',null,'wrapped/wrong/wy_work_submit_artifact']){
 assert.throws(()=>validateOmission([...items,{type:'tool_call',payload_ref:JSON.stringify({name,input:{},output:'summary'})}]));
}
const commands=items.filter(x=>x.type==='command_execution');
const contract=read(readQueries.events(scope.workRunId)).find(e=>e.kind==='native-git-registration-scope');
const approved=commands.map(x=>JSON.parse(x.payload_ref)).filter(c=>sha(c.command)===JSON.parse(contract.payload_json).commandDigest);
assert.equal(approved.length,1);assert.equal(approved[0].exitCode,0);assert.match(approved[0].output,/^[0-9a-f]{40}\n$/);
const tail=items.filter(x=>x.type==='assistant_message'&&x.terminal_state==='completed'&&x.payload_ref.includes('A028_ORIGINAL_TAIL'));
assert(tail.length>0);
const summary={scope,attempt:a[0],counters:counts,itemsDigest:sha(JSON.stringify(items)),legacyHits:old.length,negatives:5,tailDigest:sha(tail[0].payload_ref),candidate:approved[0].output.trim(),commands:commands.length,matchingFixed:approved.length};
console.log(JSON.stringify({counts,legacyHits:old.length,commands:commands.length,candidate:summary.candidate}));
writeFileSync(join(p,'actual-read-cycle.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx',mode:0o600});
