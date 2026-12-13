from pathlib import Path
root=Path(__file__).resolve().parent
s=(root/'driver.first.mjs').read_text()
s=s.replace("const save=()=>saveJSON('result',result);","const resume=['--resume-preflight','--resume'].includes(result.mode);\nconst save=()=>saveJSON(resume?'resume-result':'result',result);")
s=s.replace("assert.equal(seed.dbSha256,sha(database));","if(!resume)assert.equal(seed.dbSha256,sha(database));")
s=s.replace("""assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'result.json')),'One run per fresh source');
assert.deepEqual(preflight,JSON.parse(readFileSync(join(evidence,'preflight.json'))).baseline);""","""assert.deepEqual(preflight,JSON.parse(readFileSync(join(evidence,'preflight.json'))).baseline);
if(resume){
 const first=JSON.parse(readFileSync(join(evidence,'result.json'))),[previous]=first.sessions;
 assert.equal(first.input.length,2);assert.equal(first.steps.length,0);
 assert(first.failure.message.includes('hasOriginal":false')&&first.failure.message.includes('composerEditable":true'));
 assert.deepEqual(previous.exit,{pid:previous.owner.pid,code:0,signal:null});
 assert.equal(previous.processAfter.state,'stopped');assert.equal(previous.portAfter,'ECONNREFUSED');assert(previous.noWal);
 if(result.mode==='--resume-preflight'){
  saveJSON('resume-preflight',{root,dbSha256:sha(database),dbIdentity:identity(database),knownCause:'Canceled original user item hidden by renderer; immutable closed item still exact',startedApp:false});
  console.log(JSON.stringify({root,dbSha256:sha(database),startedApp:false}));process.exit(0);
 }
 const pin=JSON.parse(readFileSync(join(evidence,'resume-preflight.json')));
 assert.equal(sha(database),pin.dbSha256);assert.deepEqual(identity(database),pin.dbIdentity);
 assert(!existsSync(join(evidence,'resume-result.json')));
}else{
 assert.equal(result.mode,'--execute');
 assert(!existsSync(join(evidence,'result.json')),'One run per fresh source');
}""")
s=s.replace(""" assert(q.workReadOnly!==true);assert.equal(q.run,null);assert.equal(q.queuedTotal,0);
 return {taskId:q.taskId,projectId:q.projectId,title:q.title,cwd:q.cwd,status:q.status,
   native:q.run,queuedTotal:q.queuedTotal,workReadOnly:q.workReadOnly??false};""",""" assert(q.workReadOnly!==true);assert.equal(q.run,null);assert.equal(q.queuedTotal,0);
 const item=q.items.find(x=>x.itemId===task.itemId),turn=q.turns.find(x=>x.turn_id===task.turnId);
 assert(item&&turn);
 assert.equal(item.type,'user_message');assert.equal(item.turnId,task.turnId);assert.equal(item.revision,task.revision);
 assert.equal(item.payload.text,task.originalText);assert.equal(turn.status,'canceled');assert.equal(turn.started_at,null);assert.equal(turn.run_id,null);
 assert.equal(q.items.filter(x=>x.type==='user_message').length,1);
 return {taskId:q.taskId,projectId:q.projectId,title:q.title,cwd:q.cwd,status:q.status,
   native:q.run,queuedTotal:q.queuedTotal,workReadOnly:q.workReadOnly??false,
   exactStoredItem:{itemId:item.itemId,turnId:item.turnId,text:item.payload.text,revision:item.revision},originalTurnState:turn.status};""")
s=s.replace("v=>v.title===task.title&&v.hasOriginal&&v.composerEditable,'exact ordinary original message and composer '+task.title",
    "v=>v.title===task.title&&v.composerEditable,'exact ordinary original Task and composer '+task.title")
s=s.replace(" assert(!view.foreign&&!view.teamOwner);\n assert.equal(view.message.filter(t=>t.includes(task.originalText)).length,1);",
    " assert(!view.foreign&&!view.teamOwner);\n assert.deepEqual(view.message,[]);assert.equal(view.hasOriginal,false);")
s=s.replace("await screenshot('failure');","await screenshot(resume?'resume-failure':'failure');")
p=root/'driver.mjs'
p.write_text(s)
