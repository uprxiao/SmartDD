'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const [mode,argument]=process.argv.slice(2),q=JSON.parse(fs.readFileSync(argument,'utf8')),Database=require(q.databaseModule);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const put=(p,x)=>{fs.writeFileSync(p+'.next',JSON.stringify(x,null,2));fs.renameSync(p+'.next',p)};
const exactRef=(db,digest)=> {
 const rows=db.prepare("SELECT id,state,manifest_json FROM bot_content_operations WHERE owner_kind=? AND owner_id=? AND project_id=?").all(q.owner.kind,q.owner.id,q.owner.projectId).map(r=>({...r,manifest:JSON.parse(r.manifest_json)}));
 const matches=rows.filter(r=>r.manifest.objects.length===1&&r.manifest.objects[0].ref.digest===digest);
 assert.equal(matches.length,1,'one exact operation by byte digest');return matches[0];
};
const rawRows=db=>({
 entries:db.prepare('SELECT * FROM bot_memories ORDER BY id').all(),
 revisions:db.prepare('SELECT * FROM bot_memory_revisions ORDER BY id').all(),
 proposals:db.prepare('SELECT * FROM bot_memory_proposals ORDER BY id').all(),
 registeredMemory:db.prepare("SELECT * FROM bot_content_objects WHERE content_kind='memory' ORDER BY id").all()
});
async function main(){
 const api=require(q.bundle);
 // Real production coordinator over this exact private persistent DB gate.
 const acquired=await api.acquireDatabaseAccess(q.userData,'shared',{timeoutMs:1600});acquired.assertHeld();
 const db=new Database(q.db);db.pragma('foreign_keys=ON');
 const service=new api.BotMemoryService(db,q.storage);
 const handlers=new Map();api.registerRPCRouter({botMemory:api.createBotMemoryController(service,e=>e.sender.id===q.localTrustedSender)},{handle:(name,fn)=>handlers.set(name,fn)});
 const call=(n,v,identity=q.localTrustedSender)=>handlers.get('botMemory.'+n)({sender:{id:identity}},v);
 const finalPath=(ref)=>path.join(q.storage,'objects',api.botCanonicalDigest(q.owner),ref.id);
 const checkLive=()=>({
  p1:call('list',q.scope1),p1History:call('history',{...q.scope1,memoryId:q.original.id}),
  p2:call('list',q.scope2),p2History:call('history',{...q.scope2,memoryId:q.other.id}),
  shared1:call('list',q.shared1),shared2:call('list',q.shared2),pending:call('proposals',{projectId:q.scope1.projectId,teamId:q.scope1.teamId}),
  raw:rawRows(db)
 });
 const safeBytes=(p,ref)=>{const bytes=fs.readFileSync(p);assert.equal(bytes.length,ref.bytes);assert.equal(sha(bytes),ref.digest);return {file:p,sha:sha(bytes),bytes:bytes.length}};
 const actualOp=op=>{const ref=op.manifest.objects[0].ref;return {ref,manifest:op.manifest,operationId:op.id,state:op.state,stage:path.join(q.storage,'stage',op.id,ref.id),final:finalPath(ref)}};
 const barrier=(kind,observed)=>{
  const p=q.marker;
  put(p,{pid:process.pid,kind,at:Date.now(),dbInTransaction:db.inTransaction,observed});
  // Bounded barrier; parent terminates only this exact independent test child.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,25000);
  throw Error('own test interruption did not occur in its declared window');
 };
 try {
  if(mode==='crash-stage'||mode==='crash-materialized'||mode==='crash-transaction'){
   // This local event stands in for the trusted user decision at the production
   // controller/RPC boundary; no fake native authority or UI action is claimed.
   assert.throws(()=>call('revise',q.revisionAction,q.localTrustedSender+1),/仅可信/);
   assert.deepEqual(checkLive(),q.baseline);
   const targetSHA=sha(Buffer.from(q.revisionAction.memory.markdown,'utf8'));
   if(mode==='crash-stage'){
    const real=fs.linkSync;fs.linkSync=(stage,final)=>{
      assert.equal(path.dirname(path.dirname(stage)),path.join(q.storage,'stage'));
      const o=actualOp(exactRef(db,targetSHA));assert.equal(stage,o.stage);assert.equal(final,o.final);assert.ok(!fs.existsSync(final));assert.equal(o.state,'prepared');
      barrier(mode,{...o,raw:safeBytes(stage,o.ref),rows:rawRows(db)});
      return real(stage,final);
    };
   }
   if(mode==='crash-materialized'){
    const real=fs.rmdirSync;fs.rmdirSync=(dir,...args)=>{
      const ret=real(dir,...args);
      if(path.dirname(dir)===path.join(q.storage,'stage')){
        const o=actualOp(exactRef(db,targetSHA));assert.equal(dir,path.dirname(o.stage));assert.ok(!fs.existsSync(o.stage));assert.equal(o.state,'prepared');
        barrier(mode,{...o,raw:safeBytes(o.final,o.ref),rows:rawRows(db)});
      }
      return ret;
    };
   }
   if(mode==='crash-transaction'){
    const real=db.transaction.bind(db);
    db.transaction=fn=>real(function(...args){
       const result=fn(...args);
       assert.equal(db.inTransaction,true);
       const o=actualOp(exactRef(db,targetSHA));
       assert.equal(o.state,'committed'); // only the inside-uncommitted connection sees this
       const rows=rawRows(db),entry=rows.entries.find(x=>x.id===q.original.id);
       assert.notEqual(entry.current_revision_id,q.baseline.p1[0].revision.id);
       const revision=rows.revisions.find(x=>x.id===entry.current_revision_id);assert.equal(revision.content_id,o.ref.id);assert.ok(rows.registeredMemory.some(x=>x.id===o.ref.id));
       assert.ok(!fs.existsSync(o.stage));
       barrier(mode,{...o,raw:safeBytes(o.final,o.ref),rows,insideTransactionPointer:entry.current_revision_id,insideTransactionResult:result});
       return result;
    });
   }
   await call('revise',q.revisionAction);
   throw Error('declared crash barrier not reached');
  }
  if(mode==='crash-confirmed-abort'){
    const op=q.operations.find(x=>x.kind==='crash-stage');assert.ok(op);
    const before=actualOp(exactRef(db,op.ref.digest));
    assert.equal(before.state,'prepared');assert.ok(fs.existsSync(before.stage));assert.ok(!fs.existsSync(before.final));
    const real=fs.unlinkSync;fs.unlinkSync=(name,...args)=>{
      if(name===before.stage){
        const afterReceipt=actualOp(exactRef(db,op.ref.digest));
        assert.equal(afterReceipt.state,'aborted');assert.equal(db.inTransaction,false);assert.ok(fs.existsSync(name));
        barrier(mode,{...afterReceipt,raw:safeBytes(name,afterReceipt.ref),rows:rawRows(db)});
      }
      return real(name,...args);
    };
    // Parent has verified this exact owned stage-only operation never linked or
    // registered and original process ended, so only this operation is confirmed abort.
    service.content.abort(op.operationId);
    throw Error('declared abort cleanup barrier not reached');
  }
  if(mode==='inspect'||mode==='move'||mode==='verify-moved'){
    const before=checkLive();assert.deepEqual(before,q.baseline);
    const records=[];
    for(const op of q.operations){
       const fresh=actualOp(exactRef(db,op.ref.digest));assert.equal(fresh.operationId,op.operationId);assert.deepEqual(fresh.ref,op.ref);
       assert.throws(()=>service.content.read(q.owner,'memory',op.ref),/未处于有效提交状态/);
       if(op.confirmedAbort){assert.equal(fresh.state,'aborted');}
       else {assert.equal(fresh.state,'prepared');const raw=safeBytes(op.kind==='crash-stage'?fresh.stage:fresh.final,op.ref);records.push({...fresh,raw});}
    }
    const recovered=service.content.recoverAborted(['memory-private','memory-team']);
    for(const op of q.operations){
       const fresh=actualOp(exactRef(db,op.ref.digest));
       if(op.confirmedAbort){assert.equal(fresh.state,'aborted');assert.ok(!fs.existsSync(fresh.stage)&&!fs.existsSync(fresh.final));const r=recovered.find(x=>x.id===op.operationId);assert.ok(r);assert.equal(r.removed,q.abortJustInterrupted?1:0);assert.deepEqual(r.retained,[]);}
       else {assert.equal(fresh.state,'prepared');safeBytes(op.kind==='crash-stage'?fresh.stage:fresh.final,op.ref);}
    }
    const dr=api.drizzle(db,{schema:api.schema}),svc=new api.ProjectService(dr,new api.SecretsStore(dr,{isAvailable:()=>false,encrypt(){throw Error('no secret operations permitted')},decrypt(){throw Error('no secret operations permitted')}}));
    let moved=null;
    if(mode==='move'){
      assert.ok(!fs.existsSync(q.oldProject));assert.equal(fs.lstatSync(q.newProject).ino,q.p1Inode);
      assert.equal(sha(fs.readFileSync(path.join(q.newProject,'project-note.md'))),q.p1MarkerSha);
      const prior=svc.getProject(q.scope1.projectId);assert.equal(prior.dirs[0].id,q.p1DirId);assert.equal(prior.dirs[0].path,q.oldProject);
      const updated=svc.updateDir(q.p1DirId,{label:q.p1Label,path:q.newProject});assert.equal(updated.id,q.p1DirId);assert.equal(updated.path,q.newProject);moved={prior,updated};
    }
    const current1=svc.getProject(q.scope1.projectId),current2=svc.getProject(q.scope2.projectId);
    const expected=mode==='move'||mode==='verify-moved'?q.newProject:q.oldProject;
    assert.equal(current1.dirs[0].id,q.p1DirId);assert.equal(current1.dirs[0].path,expected);
    assert.equal(fs.lstatSync(expected).ino,q.p1Inode);assert.equal(sha(fs.readFileSync(path.join(expected,'project-note.md'))),q.p1MarkerSha);
    assert.deepEqual(current2,q.p2Project);assert.equal(fs.lstatSync(q.p2Path).ino,q.p2Inode);assert.equal(sha(fs.readFileSync(path.join(q.p2Path,'project-note.md'))),q.p2MarkerSha);
    assert.throws(()=>call('history',{...q.scope2,memoryId:q.original.id}),/不属于/);
    assert.throws(()=>call('list',{projectId:q.scope2.projectId,teamId:q.scope1.teamId,owner:q.scope1.owner}));
    const after=checkLive();assert.deepEqual(after,q.baseline);assert.equal(after.pending[0].proposal.state,'pending');assert.deepEqual(after.shared1,[]);assert.deepEqual(after.shared2,[]);
    const actualPending=service.content.unsettled().map(x=>x.id).sort(), expectedPending=q.operations.filter(x=>!x.confirmedAbort).map(x=>x.operationId).sort();assert.deepEqual(actualPending,expectedPending);
    assert.deepEqual(db.pragma('foreign_key_check'),[]);assert.equal(db.prepare('SELECT count(*) FROM app_secrets').pluck().get(),0);
    put(q.observation,{pid:process.pid,mode,records,recovered,unsettled:actualPending,before,after,current1,current2,moved,sourcePrincipal:after.p1[0].revision.source,physical:{dbInode:fs.lstatSync(q.db).ino,gateInode:fs.lstatSync(path.join(q.userData,'.database-access.sqlite')).ino,project1:{path:expected,inode:fs.lstatSync(expected).ino,sha:q.p1MarkerSha},project2:{path:q.p2Path,inode:fs.lstatSync(q.p2Path).ino,sha:q.p2MarkerSha}},unapprovedAndUnknownPreserved:true,authorizedHistoryStable:true});
    return;
  }
  throw Error('unsupported mode');
 }finally{db.close();acquired.release()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
