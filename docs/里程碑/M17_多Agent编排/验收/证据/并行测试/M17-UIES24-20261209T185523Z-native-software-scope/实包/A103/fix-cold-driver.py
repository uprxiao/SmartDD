from pathlib import Path

root = Path(__file__).resolve().parent
p = root / 'driver.mjs'
original = (root / 'driver.first.mjs').read_text()
derived = original.replace("const save=()=>saveJSON('result',result);",
    "const isCold=result.mode==='--cold-only'||result.mode==='--cold-preflight';\nconst save=()=>saveJSON(isCold?'cold-result':'result',result);")
derived = derived.replace("const preflight=inspect('before');",
    """const diskAtStart=inspect(isCold?'after-first-closed':'before');
const firstResult=isCold?JSON.parse(readFileSync(join(evidence,'result.json'))):null;
const originalReceipt=isCold?JSON.parse(readFileSync(join(evidence,'original-receipt.json'))):null;
const originalPreflight=isCold?JSON.parse(readFileSync(join(evidence,'preflight.json'))):null;
const preflight=isCold?{...diskAtStart,contracts:originalPreflight.contracts,counts:originalPreflight.counts,launches:originalPreflight.launches}:diskAtStart;""")
derived = derived.replace("if(result.mode==='--preflight'){",
    """if(isCold){
 const session=firstResult.sessions[0];
 assert.equal(firstResult.sessions.length,1);
 assert.equal(firstResult.input.length,9);
 assert.deepEqual(session.exit,{pid:session.owner.pid,code:0,signal:null});
 assert.equal(session.processAfter.state,'stopped');assert.equal(session.portAfter,'ECONNREFUSED');assert.equal(session.noWal,true);
 assert.deepEqual(session.http,[]);
 assert.equal(firstResult.steps.length,3);
 assert.match(firstResult.failure.message,/pid: 7251/);
 assert.equal(originalReceipt.clientRequestId,'0c562858-6076-46f0-a6cd-07fdcd32e168');
 assert.equal(originalReceipt.receipt.id,'b0621063-ea9a-4197-8f51-9d05fac55a20');
 closedEvidence(diskAtStart,originalReceipt);
}
if(result.mode==='--cold-preflight'){
 saveJSON('cold-preflight',{root,database:identity(database),databaseSha256:sha(database),originalRequest:originalReceipt.clientRequestId,originalReceipt:originalReceipt.receipt.id,started:false});
 console.log(JSON.stringify({root,coldPreflight:true,actualPriorExit:firstResult.sessions[0].exit,started:false}));process.exit(0);
}
if(result.mode==='--preflight'){""")
derived = derived.replace("""assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'result.json')),'One execution per fresh fixture, preserve any attempt');
assert.equal(sha(database),JSON.parse(readFileSync(join(evidence,'preflight.json'))).databaseSha256);""",
    """if(isCold){
 assert.equal(result.mode,'--cold-only');
 assert(!existsSync(join(evidence,'cold-result.json')),'Single cold read and retain all evidence');
 const pin=JSON.parse(readFileSync(join(evidence,'cold-preflight.json')));
 assert.deepEqual(identity(database),pin.database);
 assert.equal(sha(database),pin.databaseSha256);
}else{
 assert.equal(result.mode,'--execute');
 assert(!existsSync(join(evidence,'result.json')),'One execution per fresh fixture, preserve any attempt');
 assert.equal(sha(database),JSON.parse(readFileSync(join(evidence,'preflight.json'))).databaseSha256);
}""")
derived = derived.replace("assert.deepEqual(session.exit,{code:0,signal:null});", "assert.deepEqual(session.exit,{pid,code:0,signal:null});")
derived = derived.replace(""" await start('make-original');
 await conflictAndOrdinary();
 const original=await firstBusinessAction();
 await stop();
 const firstClosed=inspect('after-first-closed');closedEvidence(firstClosed,original);saveJSON('closed-first',firstClosed);
 await start('cold-read-same-receipt');
 assert.notEqual(result.sessions[0].owner.pid,result.sessions[1].owner.pid);""",
    """ let original=originalReceipt;
 let firstClosed=diskAtStart;
 if(!isCold){
   await start('make-original');
   await conflictAndOrdinary();
   original=await firstBusinessAction();
   await stop();
   firstClosed=inspect('after-first-closed');
 }
 closedEvidence(firstClosed,original);saveJSON('closed-first',firstClosed);
 await start('cold-read-same-receipt');
 const oldSession=isCold?firstResult.sessions[0]:result.sessions[0];
 const coldSession=result.sessions.at(-1);
 assert.notEqual(oldSession.owner.pid,coldSession.owner.pid);
 assert.notEqual(oldSession.owner.startedAt,coldSession.owner.startedAt);""")
assert "assert.deepEqual(session.exit,{pid,code:0,signal:null});" in derived
assert "closedEvidence(diskAtStart,originalReceipt);" in derived
p.write_text(derived)
