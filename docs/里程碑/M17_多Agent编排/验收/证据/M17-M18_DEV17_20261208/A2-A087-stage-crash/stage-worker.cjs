'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const [mode,data]=process.argv.slice(2);
const q=JSON.parse(fs.readFileSync(data,'utf8'));
const Database=require(q.databaseModule);
const db=new Database(q.db); db.pragma('foreign_keys=ON');
try{
  if(mode==='interrupt-before-final-link'){
    const link=fs.linkSync;
    fs.linkSync=(stage,destination)=>{
      assert.equal(path.dirname(path.dirname(stage)),path.join(q.root,'stage'));
      assert.equal(path.dirname(path.dirname(destination)),path.join(q.root,'objects'));
      assert.equal(path.basename(stage),path.basename(destination));
      assert.ok(fs.existsSync(stage)); assert.ok(!fs.existsSync(destination));
      fs.writeFileSync(q.marker,JSON.stringify({pid:process.pid,stage,destination,at:'after production stage write/fsync/readExact before production linkSync',observedBytes:fs.readFileSync(stage).toString('hex')}),{flag:'wx'});
      // Parent will terminate only this exact private child after verifying the real stage.
      // A bounded fallback causes normal production abort if parent unavailable.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,15000);
      throw Error('owned test interruption not completed within bound');
    };
    const {BotContentStore}=require(q.bundle);
    new BotContentStore(db,q.root).prepare(q.owner,[{kind:'artifact',bytes:Buffer.from(q.payload,'hex')}]);
    fs.linkSync=link;
    throw Error('stage barrier returned unexpectedly');
  }
  if(mode==='restart-check'){
    const {BotContentStore}=require(q.bundle);
    const store=new BotContentStore(db,q.root);
    const op=db.prepare("SELECT id,state,manifest_json FROM bot_content_operations WHERE id=?").get(q.operation);
    assert.equal(op.state,'prepared');
    const manifest=JSON.parse(op.manifest_json);
    const ref=manifest.objects[0].ref;
    const marker=JSON.parse(fs.readFileSync(q.marker,'utf8'));
    assert.equal(fs.readFileSync(marker.stage).toString('hex'),q.payload);
    assert.ok(!fs.existsSync(marker.destination));
    assert.equal(db.prepare('SELECT count(*) FROM bot_content_objects WHERE id=? OR operation_id=?').pluck().get(ref.id,op.id),0);
    assert.throws(()=>store.read(q.owner,'artifact',ref),/提交/);
    // A stage-only file must not be accepted as the committed object.
    assert.throws(()=>db.transaction(()=>store.register(manifest))());
    assert.equal(db.prepare('SELECT state FROM bot_content_operations WHERE id=?').pluck().get(op.id),'prepared');
    assert.deepEqual(store.recoverAborted(['work']),[]);
    assert.ok(fs.existsSync(marker.stage)); assert.ok(!fs.existsSync(marker.destination));
    assert.equal(store.read(q.owner,'requirement',q.baseline.ref).toString('hex'),q.baseline.bytes);
    fs.writeFileSync(q.restartObservation,JSON.stringify({pid:process.pid,operation:op.id,unsettled:store.unsettled(),stageHex:fs.readFileSync(marker.stage).toString('hex'),registrationAttemptRejected:true,readRejected:true,recoverAbortedPreservedUnknown:true,otherCommittedBytesUntouched:true}));
    return;
  }
  throw Error('unexpected mode');
}finally{db.close()}
