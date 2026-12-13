from pathlib import Path

root=Path(__file__).resolve().parent
s=(root/'driver.first.mjs').read_text()
s=s.replace("const save=()=>saveJSON('result',result);","const coldOnly=['--cold-preflight','--cold-only'].includes(result.mode);\nconst save=()=>saveJSON(coldOnly?'cold-result':'result',result);")
s=s.replace("const preflight=inspect();","""const diskAtStart=inspect();
const initialEvidence=JSON.parse(readFileSync(join(evidence,'preflight.json')));
const preflight=coldOnly?initialEvidence.closedReadonlyBaseline:diskAtStart;
const actualFirst=coldOnly?JSON.parse(readFileSync(join(evidence,'result.json'))):null;
const closedFirst=coldOnly?JSON.parse(readFileSync(join(evidence,'closed-first-original.json'))):null;""")
s=s.replace("assert.equal(seed.dbSha256,sha(database));","if(!coldOnly)assert.equal(seed.dbSha256,sha(database));")
needle="""assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'result.json')),'One actual App execution per test copy');
assert.deepEqual(preflight,JSON.parse(readFileSync(join(evidence,'preflight.json'))).closedReadonlyBaseline);"""
assert needle in s
s=s.replace(needle,"""if(coldOnly){
 const past=actualFirst.sessions[0];
 assert.equal(actualFirst.sessions.length,1);assert.equal(actualFirst.steps.length,2);assert.equal(actualFirst.input.length,10);
 assert.equal(actualFirst.failure.message.includes('7 !== 5'),true);
 assert.deepEqual(past.exit,{pid:past.owner.pid,code:0,signal:null});
 assert.equal(past.processAfter.state,'stopped');assert.equal(past.portAfter,'ECONNREFUSED');assert(past.noWal);
 assert.equal(actualFirst.dialog.accepted,true);assert.equal(actualFirst.dialog.event.frameId,past.target);
 assert.deepEqual(diskAtStart,closedFirst);
 if(result.mode==='--cold-only'){
  const pin=JSON.parse(readFileSync(join(evidence,'cold-preflight.json')));
  assert.equal(sha(database),pin.databaseSha256);assert.deepEqual(identity(database),pin.identity);
  assert(!existsSync(join(evidence,'cold-result.json')),'Do not overwrite a previous cold attempt');
 }
}else{
 assert.equal(result.mode,'--execute');
 assert(!existsSync(join(evidence,'result.json')),'One actual App execution per test copy');
 assert.deepEqual(preflight,initialEvidence.closedReadonlyBaseline);
}""")
needle=" assert.equal(additions.length,startup.length+cancel.length+pauseEvents.length);"
assert needle in s
s=s.replace(needle,""" const observations=additions.filter(x=>x.kind==='node-gate-observed');
 assert.equal(observations.length,paused?2:0);
 if(paused){
  const a=seed.attempts['independent-reviewer'];
  for(const observation of observations){
   assert.equal(observation.authority,'host');assert.equal(observation.work_id,W1.id);assert.equal(observation.work_run_id,W1.runId);
   const payload=JSON.parse(observation.payload_json);
   assert.deepEqual(payload.validation,[]);assert.deepEqual(payload.artifacts,[]);assert.deepEqual(payload.gates,[]);
   if(payload.nodeKey==='after'){
    assert.equal(observation.causation_id,'after');assert.equal(payload.attemptId,null);
    assert.equal(payload.status,'NOT_EXECUTED');assert.equal(payload.reason,'尚无实际尝试');
   }else{
    assert.equal(payload.nodeKey,'review');assert.equal(observation.causation_id,a.attemptId);assert.equal(payload.attemptId,a.attemptId);
    assert.equal(payload.status,'BLOCKED');assert.equal(payload.reason,'上游产物版本已过期');
   }
  }
  assert.deepEqual(observations.map(x=>JSON.parse(x.payload_json).nodeKey).sort(),['after','review']);
 }
 assert.equal(additions.length,startup.length+cancel.length+pauseEvents.length+observations.length);""")
s=s.replace("return {immutableTables:Object.keys(untouched),startup,cancel,pauseEvents,decisions};","return {immutableTables:Object.keys(untouched),startup,cancel,pauseEvents,observations,decisions};")
needle="save();\ntry{\n await start('original-user-control');"
assert needle in s
s=s.replace(needle,"""if(result.mode==='--cold-preflight'){
 const verified=checkClosed(closedFirst,true);
 saveJSON('cold-preflight',{root,identity:identity(database),databaseSha256:sha(database),verified,startedApp:false});
 console.log(JSON.stringify({root,databaseSha256:sha(database),actualFirstExit:actualFirst.sessions[0].exit,startedApp:false}));process.exit(0);
}
save();
try{
 if(coldOnly){
  const verified=checkClosed(closedFirst,true);saveJSON('first-compared',verified);
  await start('cold-read-only-after-actual-pause-and-cancel');
  assert.notEqual(result.sessions[0].owner.pid,actualFirst.sessions[0].owner.pid);
  assert.notEqual(result.sessions[0].owner.startedAt,actualFirst.sessions[0].owner.startedAt);
  await cancelledHistory();
  const [w1,w2,w3,wb]=await snapRows();
  assert.deepEqual(w3,actualFirst.steps[1].payload.after);
  assert.deepEqual(w1.run,actualFirst.steps[0].payload.after);
  assert.equal(w2.run.id,W2.runId);assert.equal(w2.run.state,'awaiting-continue');
  assert.equal(wb.id,WB.id);assert.equal(wb.state,WB.state);assert.equal(wb.run,null);
  await chooseWork(W1);await viewStatus('paused');await screenshot('06-cold-w1-same-explicit-pause');
  await stop();
  const closed=inspect();assert.deepEqual(closed,closedFirst);checkClosed(closed,true);saveJSON('closed-cold',closed);
  step('Cold read retained exact original W1 pause decision and W3 cancellation with no additional writes',{work:W1.id,pauseRun:w1.run,otherRun:w2.run,cancelledOriginal:w3,otherProject:wb.id});
  result.status='passed-observed-partial-e';
 }else{
 await start('original-user-control');""")
s=s.replace(" result.status='passed-observed-partial-e';\n}catch(error){"," result.status='passed-observed-partial-e';\n }\n}catch(error){")
(root/'driver.mjs').write_text(s)
