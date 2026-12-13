import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from './same-name-live.mjs';
import { signalSql, waitForProgress, waitForOriginalPlanning } from './workflow-progress.mjs';

const drizzle=join(bundle,'source','drizzle');
const migrations=JSON.parse(readFileSync(join(drizzle,'meta','_journal.json'))).entries;
const ddl=migrations.map(m=>readFileSync(join(drizzle,m.tag+'.sql'),'utf8')).join('\n');
const checked=[signalSql('fixture-work','fixture-lead'),signalSql('fixture-work',null)];
for(const sql of checked) {
  const rows=JSON.parse(execFileSync('/usr/bin/sqlite3',['-bail','-json',':memory:'],{
    input:ddl+'\n'+sql+';',encoding:'utf8',timeout:5000,
  }));
  assert.deepEqual(rows,[{workSeq:null,planRow:null,itemRow:null,nativeOpen:0,started:0,terminalCount:0}]);
}
assert.throws(()=>signalSql("fixture'; SELECT * FROM unrelated;"));
const original={id:'actual-test-turn',status:'started'};
const status=(state=original.status,turnId=original.id)=>({taskId:'original-test-task',originalTurn:{id:turnId,status:state}});
const rejected={id:'rejected-test-v1',state:'rejected',source:{turnId:original.id},diagnostics:[{code:'root',path:'entries.0'}]};
const accepted={id:'accepted-test-v2',state:'validated',source:{turnId:original.id}};
function testPath(pairs) {
  let index=-1;
  const recorded=[];
  const promised=waitForOriginalPlanning({
    wait:async(read,done)=>{
      for(let i=0;i<pairs.length;i++){
        const x=await read();
        if(done(x))return x;
      }
      throw Error('No known original terminal sample');
    },
    planning:async()=>pairs[++index][0],
    planRead:async()=>pairs[index][1],
    recordRejected:x=>recorded.push(x),
  });
  return {promised,recorded};
}
const correct=testPath([
  [status(),{candidate:null,latest:rejected}],
  [status(),{candidate:null,latest:rejected}],
  [status(),{candidate:accepted,latest:accepted}],
  [status('completed'),{candidate:accepted,latest:accepted}],
]);
const actual=await correct.promised;
assert.equal(actual.originalTurnId,original.id);
assert.equal(actual.proposal.candidate,accepted);
assert.deepEqual(correct.recorded,[rejected]);
assert.deepEqual(actual.retainedRejectedIds,[rejected.id]);
const ended=testPath([[status('completed'),{candidate:null,latest:rejected}]]);
assert.equal((await ended.promised).proposal.candidate,null);
assert.deepEqual(ended.recorded,[rejected]);
await assert.rejects(testPath([
  [status(),{candidate:null,latest:rejected}],
  [status('completed','different-turn'),{candidate:accepted,latest:accepted}],
]).promised,/one original planning turn/);
await assert.rejects(testPath([[status(),{candidate:accepted,latest:accepted}]]).promised,/No known original terminal sample/);
await assert.rejects(testPath([[status(),{candidate:null,latest:{...rejected,source:{turnId:'outside-turn'}}}]]).promised);

async function clockPath({moves,deadline,target}) {
  let ms=0;
  const steps=[];
  const result=waitForProgress({
    read:async()=>ms,done:latest=>latest>=target,
    readSignal:async()=>[{sequence:moves?Math.floor(ms/1800):0}],
    now:()=>ms,sleep:async delta=>{ms+=delta;},deadline,idleMs:2000,
    label:'exact fake-time workflow',record:sample=>steps.push(sample),
  });
  return {result,steps};
}
const active=await clockPath({moves:true,deadline:10000,target:7300});
assert.equal(await active.result,7650);
assert(active.steps.length>3);
const stuck=await clockPath({moves:false,deadline:10000,target:7300});
await assert.rejects(stuck.result,/no new exact workflow activity/);
assert.equal(stuck.steps.length,1);
const bounded=await clockPath({moves:true,deadline:5500,target:7300});
await assert.rejects(bounded.result,/shared 25-minute workflow bound/);
assert(bounded.steps.every(sample=>sample.at<5500));
console.log(JSON.stringify({status:'passed',actualFrozenSqlCompile:checked.length,syntheticProgressGuards:8,executionMode:'offline reasoning of exact package schema and fabricated samples only'},null,2));
