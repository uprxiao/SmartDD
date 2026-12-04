'use strict';
/* Research only: genuine application-domain coordinator gate + candidate business owner contract. */
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const cp=require('node:child_process');
const readline=require('node:readline');
const assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const ts=require('typescript');
const DB=require('better-sqlite3');
const {realpathSync:real}=fs;
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const fail=code=>Object.assign(Error(code),{code});
const gatePath=root=>path.join(root,'locks','.resource.lock.gate.sqlite');
const ownerPath=root=>path.join(root,'locks','resource.lock','owner.json');
const gateIdentity=root=>{
  const s=fs.statSync(gatePath(root));return {dev:s.dev,ino:s.ino};
};
const productionFiles=['src/main/core/applications/coordinator-lock.ts','src/main/core/applications/process-identity.ts','src/main/db/gate-binding.ts','src/shared/applications.ts'];
function loadSource(B) {
  const d=path.join(B,'compiled'), f=path.join(B,'freeze');
  if (!fs.existsSync(d)) {
    for (const name of productionFiles) {
      const src=fs.readFileSync(path.join(f,name),'utf8');
      // Only module alias resolution is adapted; source body stays byte-identical.
      const result=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true},fileName:name});
      let output=result.outputText;
      if(name.endsWith('/coordinator-lock.ts')) output=output.replace('require("@shared/applications")','require("../../../shared/applications")');
      const target=path.join(d,name.replace(/\.ts$/,'.js'));fs.mkdirSync(path.dirname(target),{recursive:true});
      fs.writeFileSync(target,output);
    }
  }
  const req=createRequire(path.join(d,'src/main/core/applications/coordinator-lock.js'));
  const {withCoordinatorLock}=req('./coordinator-lock.js');
  const {MacProcessIdentityReader}=req('./process-identity.js');
  return {withCoordinatorLock,reader:new MacProcessIdentityReader(path.join(B,'bin','willyou-process-identity'))};
}
function open(root,name='business.sqlite',options={}){const db=new DB(path.join(root,name),options);db.pragma('foreign_keys=ON');db.pragma('busy_timeout=1000');return db;}
function initialize(root) {
 fs.mkdirSync(path.join(root,'locks'),{recursive:true});
 let db=open(root);db.exec(`CREATE TABLE fixture_schema(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL); INSERT INTO fixture_schema VALUES(1,43);
 CREATE TABLE old_history(id TEXT PRIMARY KEY, note TEXT NOT NULL); INSERT INTO old_history VALUES('old','old-data-kept');
 CREATE TABLE owner(id INTEGER PRIMARY KEY CHECK(id=1),epoch INTEGER NOT NULL,token TEXT NOT NULL,pid INTEGER NOT NULL,birth TEXT NOT NULL,clean INTEGER NOT NULL);
 CREATE TABLE attempt(id TEXT PRIMARY KEY,operation TEXT UNIQUE NOT NULL,epoch INTEGER NOT NULL,token TEXT NOT NULL,state TEXT CHECK(state IN ('running','unknown','dispatch-confirmed','completed')) NOT NULL,worker_pid INTEGER,worker_birth TEXT);
 CREATE TABLE guarded_writes(id TEXT PRIMARY KEY,owner_epoch INTEGER NOT NULL,body TEXT NOT NULL);`);db.close();
 db=open(root,'proof.sqlite');db.exec(`CREATE TABLE dispatch(operation TEXT PRIMARY KEY,attempt TEXT NOT NULL,epoch INTEGER NOT NULL,token TEXT NOT NULL,body TEXT NOT NULL);
 CREATE TABLE completion(operation TEXT PRIMARY KEY,attempt TEXT NOT NULL,epoch INTEGER NOT NULL,token TEXT NOT NULL,artifact TEXT NOT NULL);`);db.close();
}
function snap(root) {
 const db=open(root,'business.sqlite',{readonly:true});try {
  return {schema:db.prepare('SELECT version FROM fixture_schema').pluck().get(),old:db.prepare('SELECT * FROM old_history ORDER BY id').all(),
   ownership:db.prepare('SELECT epoch,token,pid,birth,clean FROM owner').get()??null,
   attempts:db.prepare('SELECT * FROM attempt ORDER BY id').all(),writes:db.prepare('SELECT * FROM guarded_writes ORDER BY id').all(),
   candidate:!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='m17_candidate'").get(),integrity:db.pragma('integrity_check',{simple:true})};
 }finally{db.close();}
}
const expectedArtifact=id=>sha('synthetic fixture terminal artifact:'+id);
function checkLease(db,lease) {
 const old=db.prepare('SELECT * FROM owner WHERE id=1').get();
 if(!old || old.epoch!==lease.epoch || old.token!==lease.token || old.clean!==0) throw fail('STALE_OWNER_EPOCH');
}
function claim(db,reader,id) {
 return db.transaction(()=>{
  const prev=db.prepare('SELECT * FROM owner WHERE id=1').get();
  let proof=null;
  if(prev&&!prev.clean){
    proof=reader.state({pid:prev.pid,startedAt:prev.birth});
    if(proof!=='stopped')throw fail('PREVIOUS_OWNER_UNVERIFIED');
    db.prepare("UPDATE attempt SET state='unknown' WHERE state='running' AND epoch=? AND token=?").run(prev.epoch,prev.token);
  }
  const lease={epoch:(prev?.epoch??0)+1,token:crypto.randomUUID(),pid:id.pid,birth:id.startedAt};
  db.prepare('INSERT OR REPLACE INTO owner VALUES(1,?,?,?,?,0)').run(lease.epoch,lease.token,lease.pid,lease.birth);
  return {lease,previous:prev??null,previousExactState:proof};
 })();
}
function activeAttempt(db){return db.prepare("SELECT * FROM attempt WHERE state<>'completed' ORDER BY id").all();}
function doCommand(root,db,lease,cmd,reader) {
 if(cmd.op==='state')return snap(root);
 if(cmd.op==='write')return db.transaction(()=>{
  checkLease(db,cmd.lease??lease);
  db.prepare('INSERT INTO guarded_writes VALUES(?,?,?)').run(cmd.id,lease.epoch,cmd.body);
  return {ok:true};
 })();
 if(cmd.op==='begin') {
  const a=db.transaction(()=>{
   checkLease(db,lease);if(activeAttempt(db).length)throw fail('ATTEMPT_UNRESOLVED');
   if(cmd.workerIdentity&&reader.state(cmd.workerIdentity)!=='running')throw fail('WORKER_IDENTITY_UNVERIFIED');
   db.prepare("INSERT INTO attempt VALUES(?,?,?,?,'running',?,?)").run(cmd.id,cmd.operation,lease.epoch,lease.token,cmd.workerIdentity?.pid??null,cmd.workerIdentity?.startedAt??null);
   return db.prepare('SELECT * FROM attempt WHERE id=?').get(cmd.id);
  })();
  const external=open(root,'proof.sqlite');try{external.prepare('INSERT INTO dispatch VALUES(?,?,?,?,?)').run(a.operation,a.id,a.epoch,a.token,'fixture tool action accepted once');}
  finally{external.close();}
  return {attempt:a,dispatchProof:true};
 }
 if(cmd.op==='reconcileDispatch'||cmd.op==='reconcileCompletion')return db.transaction(()=>{
  checkLease(db,lease);
  const a=db.prepare('SELECT * FROM attempt WHERE id=?').get(cmd.id);
  if(!a||a.operation!==cmd.operation||a.epoch!==cmd.epoch||a.token!==cmd.token)throw fail('RECEIPT_IDENTITY_MISMATCH');
  const ext=open(root,'proof.sqlite',{readonly:true});try {
    const row=ext.prepare('SELECT * FROM '+(cmd.op==='reconcileDispatch'?'dispatch':'completion')+' WHERE operation=?').get(a.operation);
    if(!row||row.attempt!==a.id||row.epoch!==a.epoch||row.token!==a.token)throw fail('RECEIPT_NOT_PROVED');
    if(cmd.op==='reconcileDispatch'){
      if(a.state!=='unknown')throw fail('RECEIPT_STATE_MISMATCH');
      db.prepare("UPDATE attempt SET state='dispatch-confirmed' WHERE id=?").run(a.id);
    } else {
      if(a.state!=='dispatch-confirmed'||row.artifact!==expectedArtifact(a.id))throw fail('COMPLETION_NOT_PROVED');
      if(a.worker_pid!==null&&reader.state({pid:a.worker_pid,startedAt:a.worker_birth})!=='stopped')throw fail('WORKER_NOT_DRAINED');
      db.prepare("UPDATE attempt SET state='completed' WHERE id=?").run(a.id);
    }
    return {state:db.prepare('SELECT state FROM attempt WHERE id=?').pluck().get(a.id),externalReceipt:row};
  }finally{ext.close();}
 })();
 if(cmd.op==='migrate')return db.transaction(()=>{
  checkLease(db,lease);if(activeAttempt(db).length)throw fail('ATTEMPT_UNRESOLVED');
  if(db.prepare('SELECT version FROM fixture_schema').pluck().get()!==43)throw fail('WRONG_SCHEMA_VERSION');
  db.exec('CREATE TABLE m17_candidate(id TEXT PRIMARY KEY); UPDATE fixture_schema SET version=44');
  return {version:44,oldHistory:db.prepare('SELECT * FROM old_history').all()};
 })();
 throw fail('BAD_COMMAND');
}
const emit=x=>process.stdout.write(JSON.stringify(x)+'\n');
async function host(B,root,timeout,cancel) {
 const {withCoordinatorLock,reader}=loadSource(B);
 const id=reader.read(process.pid);assert(id);
 emit({event:'boot',identity:id});
 let ctl=null;if(cancel){ctl=new AbortController();setTimeout(()=>ctl.abort(),150);}
 try{
  await withCoordinatorLock(path.join(root,'locks'),'resource',async()=>{
   // Only open business DB after acquiring actual native SQLite gate.
   const db=open(root);
   try{
    const ownership=claim(db,reader,id);
    emit({event:'entered',...ownership,gate:gateIdentity(root)});
    const lines=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
    for await(const line of lines){
     const cmd=JSON.parse(line);
     if(cmd.op==='exit'){
      try{
       db.transaction(()=>{checkLease(db,ownership.lease);if(activeAttempt(db).length)throw fail('ATTEMPT_UNRESOLVED');db.prepare('UPDATE owner SET clean=1 WHERE id=1').run();})();
       emit({event:'reply',seq:cmd.seq,result:{closed:true}});break;
      }catch(e){emit({event:'reply',seq:cmd.seq,error:e.code??e.message});continue;}
     }
     try{emit({event:'reply',seq:cmd.seq,result:doCommand(root,db,ownership.lease,cmd,reader)});}
     catch(e){emit({event:'reply',seq:cmd.seq,error:e.code??e.message});}
    }
    lines.close();
   }finally{db.close();}
  },{timeoutMs:timeout,signal:ctl?.signal,processes:reader},id);
  emit({event:'released'});
 }catch(e){emit({event:'refused',code:e.code??e.message});}
}
async function idleChild(B) {
 const {reader}=loadSource(B),identity=reader.read(process.pid);assert(identity);emit({event:'boot',identity});
 const timeout=setTimeout(()=>process.exit(3),20000);
 const lines=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
 for await(const line of lines){if(line==='stop')break;}
 clearTimeout(timeout);lines.close();emit({event:'idle-finished'});
}
function proofChild(B,root,a) {
 const {reader}=loadSource(B),identity=reader.read(process.pid);assert(identity);emit({event:'boot',identity});
 const db=open(root,'proof.sqlite');
 try{db.prepare('INSERT INTO completion VALUES(?,?,?,?,?)').run(a.operation,a.id,a.epoch,a.token,expectedArtifact(a.id));}
 finally{db.close();}
 emit({event:'proof-committed',operation:a.operation,id:a.id});
}
let children=[];
async function main(B,repo) {
 const out=path.dirname(__filename),runtime=fs.mkdtempSync(path.join(B,'owned-gate-fixture-')),reader=loadSource(B).reader;
 const checks=[],cleanup=[],error=null;
 process.on('SIGTERM',()=>{for(const h of children)if(h.child.exitCode===null&&h.child.signalCode===null){try{h.child.kill('SIGTERM')}catch{}}});
 const trace=[];
 function check(id,description,fn){
  const promise=(async()=>{try{const facts=await fn();checks.push({id,description,status:'passed',facts}); console.log(id+' PASS '+JSON.stringify(facts));}
  catch(e){checks.push({id,description,status:'failed',error:String(e),stack:e.stack});throw e;}})();return promise;
 }
 const spawn=(label,args)=>{
  const child=cp.spawn(process.execPath,[__filename,...args],{env:process.env,stdio:['pipe','pipe','pipe']});
  const h={label,child,messages:[],stderr:'',exit:null};children.push(h);
  child.stderr.on('data',b=>h.stderr+=b.toString());
  const rl=readline.createInterface({input:child.stdout});
  rl.on('line',line=>{try{const data=JSON.parse(line);h.messages.push(data);trace.push({label,direction:'in',data});}catch{h.messages.push({event:'invalid',line});}});
  child.on('exit',(code,signal)=>{h.exit={code,signal};});return h;
 };
 async function wait(h,match,ms=7000){
  const end=Date.now()+ms;
  while(Date.now()<end){const val=h.messages.find(match);if(val)return val;
   if(h.exit)throw Error(h.label+' exited without expected message '+JSON.stringify(h.messages)+' '+h.stderr);await sleep(15);}
  throw Error('timeout '+h.label+' '+JSON.stringify(h.messages));
 }
 async function exited(h,ms=6000){const end=Date.now()+ms;while(!h.exit&&Date.now()<end)await sleep(15);assert(h.exit,h.label+' failed to exit');return h.exit;}
 let seq=0;
 async function request(h,cmd){
  const n=++seq,data={...cmd,seq:n};trace.push({label:h.label,direction:'out',data});
  h.child.stdin.write(JSON.stringify(data)+'\n');return wait(h,m=>m.event==='reply'&&m.seq===n);
 }
 function hstart(root,label,timeout=3500,cancel=false){return spawn(label,['host',B,root,String(timeout),cancel?'1':'0']);}
 let oldH,oldLease,newH,oldGate,crashH,crashOwned,crashLease,oldA,newC,crashGate,intermediate;
 const root1=path.join(runtime,'normal'),root2=path.join(runtime,'crash'),root3=path.join(runtime,'cold-start');initialize(root1);initialize(root2);initialize(root3);
 let worker,workerIdentity;
 let err=null;
 try{
  await check('G01','actual coordinator gate and exact owned process identity while owner holds business connection',async()=>{
   oldH=hstart(root1,'normal-owner');const entered=await wait(oldH,m=>m.event==='entered');
   oldLease=entered.lease;oldGate=entered.gate;
   assert.equal(reader.state({pid:oldLease.pid,startedAt:oldLease.birth}),'running');
   const owner=json(ownerPath(root1));assert.equal(owner.pid,oldLease.pid);assert.equal(owner.startedAt,oldLease.birth);
   assert.equal(owner.protocol,'sqlite-exclusive-v1');assert.equal(owner.gate.ino,oldGate.ino);
   const identity={pid:oldLease.pid,startedAt:oldLease.birth};
   const nativeHeld=reader.sqliteFiles(identity,real(process.execPath));
   // Existing helper is intentionally restricted to Codex native DB filenames, not arbitrary app SQLite.
   assert.deepEqual(nativeHeld,[]);
   const expectedFiles=[gatePath(root1),path.join(root1,'business.sqlite')].map(p=>{const st=fs.statSync(p);return {path:real(p),dev:String(st.dev),ino:String(st.ino)};});
   // Scoped observation of this probe's exact child and only its two private fixture paths.
   const lsof=cp.execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(identity.pid),'-F','pfin',...expectedFiles.map(x=>x.path)],{encoding:'utf8',timeout:4000,maxBuffer:16384});
   assert.equal(reader.state(identity),'running');assert(lsof.split('\n').includes('p'+identity.pid));
   const records=[];for(const l of lsof.trim().split('\n')){if(l[0]==='f')records.push({fd:l.slice(1)});else if(records.length&&l[0]==='i')records.at(-1).ino=l.slice(1);else if(records.length&&l[0]==='n')records.at(-1).path=l.slice(1);}
   for(const f of expectedFiles)assert(records.some(x=>x.path===f.path&&x.ino===f.ino),JSON.stringify({records,expected:f}));
   assert.deepEqual(await request(oldH,{op:'write',id:'owner1',body:'pre-maintenance'}).then(x=>x.result),{ok:true});
   return {ownerIdentity:{pid:oldLease.pid,birth:oldLease.birth},epoch:oldLease.epoch,gate:oldGate,protocol:owner.protocol,nativeHelperSqliteFiles:nativeHeld,nativeHelperScope:'known Codex native DB filenames only',scopedLsof:lsof,observedHeldPrivateFiles:expectedFiles,logical:snap(root1)};
  });
  await check('G02','competing live host cannot enter recovery or migrate, unchanged old schema/data/ownership',async()=>{
   const before=snap(root1),h=hstart(root1,'blocked-contender',400);
   const refused=await wait(h,m=>m.event==='refused');const e=await exited(h);
   assert.equal(refused.code,'RESOURCE_BUSY');assert.equal(h.messages.some(m=>m.event==='entered'),false);
   assert.deepEqual(snap(root1),before);assert.equal(before.schema,43);
   assert.equal(reader.state({pid:oldLease.pid,startedAt:oldLease.birth}),'running');
   return {refused:refused.code,exit:e,entered:false,unchanged:sha(JSON.stringify(before)),schema:before.schema,oldStillRunning:true};
  });
  await check('G03','canceling a waiting process does not steal owner or mutate business',async()=>{
   const before=snap(root1),h=hstart(root1,'canceled-waiter',2000,true);
   const refusal=await wait(h,m=>m.event==='refused');await exited(h);
   assert.equal(refusal.code,'CANCELED');assert(!h.messages.some(m=>m.event==='entered'));
   assert.deepEqual(snap(root1),before);
   return {refused:refusal.code,ownerStillRunning:reader.state({pid:oldLease.pid,startedAt:oldLease.birth})==='running',unchanged:sha(JSON.stringify(before))};
  });
  await check('G04','real waiting host acquires only after orderly old owner closes and releases identical gate',async()=>{
   newH=hstart(root1,'waiting-contender',4500);
   const boot=await wait(newH,m=>m.event==='boot');
   assert.equal(reader.state(boot.identity),'running');
   await sleep(200);assert(!newH.messages.some(m=>m.event==='entered'));
   const end=await request(oldH,{op:'exit'});assert.equal(end.result.closed,true);
   await wait(oldH,m=>m.event==='released');await exited(oldH);
   const next=await wait(newH,m=>m.event==='entered');assert.equal(next.lease.epoch,oldLease.epoch+1);
   assert.deepEqual(next.gate,oldGate);assert.equal(next.previous.clean,1);
   assert.equal(reader.state({pid:oldLease.pid,startedAt:oldLease.birth}),'stopped');
   return {oldExit:oldH.exit,newEpoch:next.lease.epoch,oldEpoch:oldLease.epoch,oldIdentity:'stopped',ordinaryOwnerClosed:true,waitingBeforeRelease:true,gate:next.gate};
  });
  await check('G05','new live owner rejects stale callback epoch and migrates only in new ownership while preserving old data',async()=>{
   const before=snap(root1);
   const stale=await request(newH,{op:'write',lease:oldLease,id:'stale-after-normal-exit',body:'invalid'});
   assert.equal(stale.error,'STALE_OWNER_EPOCH');assert.deepEqual(snap(root1),before);
   const mig=await request(newH,{op:'migrate'});assert.equal(mig.result.version,44);
   const after=snap(root1);assert.equal(after.schema,44);assert(after.candidate);assert.deepEqual(after.old,before.old);assert.deepEqual(after.writes,before.writes);
   await request(newH,{op:'exit'});await wait(newH,m=>m.event==='released');await exited(newH);
   assert.equal(fs.existsSync(ownerPath(root1)),false);assert.deepEqual(gateIdentity(root1),oldGate);
   return {stale:stale.error,after:mig.result,oldRowsPreserved:true,guardedWritesPreserved:true,gateStillSame:true,ownerDirRemoved:true};
  });
  await check('G06','crash fixture commits distinct business attempt and external dispatch receipt under genuine gate',async()=>{
   crashH=hstart(root2,'crash-owner');crashOwned=await wait(crashH,m=>m.event==='entered');
   crashLease=crashOwned.lease;crashGate=crashOwned.gate;
   worker=spawn('independent-fixture-actor',['idle',B]);workerIdentity=(await wait(worker,m=>m.event==='boot')).identity;
   assert.equal(reader.state(workerIdentity),'running');
   const start=await request(crashH,{op:'begin',id:'ticket-001',operation:'stable-op-001',workerIdentity});oldA=start.result.attempt;
   assert.equal(oldA.worker_pid,workerIdentity.pid);assert.equal(oldA.worker_birth,workerIdentity.startedAt);
   assert.equal(oldA.state,'running');assert(start.result.dispatchProof);
   const closeRefusal=await request(crashH,{op:'exit'});assert.equal(closeRefusal.error,'ATTEMPT_UNRESOLVED');
   assert.equal(reader.state({pid:crashLease.pid,startedAt:crashLease.birth}),'running');
   const h=hstart(root2,'crash-live-contender',350);const refusal=await wait(h,m=>m.event==='refused');await exited(h);
   assert.equal(refusal.code,'RESOURCE_BUSY');assert.equal(snap(root2).attempts[0].state,'running');
   return {fixtureAttempt:oldA,externalDispatchCommitted:true,cleanExitWhileActiveRefused:closeRefusal.error,independentFixtureActor:workerIdentity,stillRunning:reader.state({pid:crashLease.pid,startedAt:crashLease.birth}),refusal:refusal.code,gate:crashGate};
  });
  await check('G07','exact SIGKILL owner death releases kernel gate; durable running attempt remains until explicit new owner reconciliation',async()=>{
   const observed={pid:crashLease.pid,startedAt:crashLease.birth};assert.equal(reader.state(observed),'running');
   assert.equal(crashH.child.pid,observed.pid);assert(crashH.child.kill('SIGKILL'));const e=await exited(crashH);
   assert.equal(e.signal,'SIGKILL');assert.equal(reader.state(observed),'stopped');assert(fs.existsSync(ownerPath(root2)));
   assert.equal(snap(root2).attempts[0].state,'running');assert.deepEqual(gateIdentity(root2),crashGate);
   newC=hstart(root2,'recovery-owner');intermediate=await wait(newC,m=>m.event==='entered');
   assert.equal(intermediate.previousExactState,'stopped');assert.equal(intermediate.lease.epoch,crashLease.epoch+1);
   assert.deepEqual(intermediate.gate,crashGate);const current=json(ownerPath(root2));assert.equal(current.pid,newC.child.pid);
   assert.equal(snap(root2).attempts[0].state,'unknown');assert.equal(reader.state(workerIdentity),'running');
   return {exit:e,oldExactState:'stopped',oldOwnerRecordSurvivedCrash:true,oldReceiptBeforeClaim:'running',newEpoch:intermediate.lease.epoch,afterClaim:'unknown',independentActorStillRunning:true,sameGate:true};
  });
  await check('G08','unknown business attempt blocks migration/new dispatch and stale-owner mutation with old schema unchanged',async()=>{
   const before=snap(root2);const mig=await request(newC,{op:'migrate'});
   const begin=await request(newC,{op:'begin',id:'new-ticket',operation:'new-op'});
   const stale=await request(newC,{op:'write',lease:crashLease,id:'stale-after-crash',body:'invalid'});
   assert.equal(mig.error,'ATTEMPT_UNRESOLVED');assert.equal(begin.error,'ATTEMPT_UNRESOLVED');
   assert.equal(stale.error,'STALE_OWNER_EPOCH');assert.deepEqual(snap(root2),before);assert.equal(before.schema,43);
   return {migration:mig.error,dispatch:begin.error,staleWrite:stale.error,unchanged:sha(JSON.stringify(before)),version:before.schema,oldState:before.attempts[0].state};
  });
  await check('G09','mismatched receipt is rejected; exact independent dispatch receipt only confirms dispatch (no terminal success)',async()=>{
   const bad=await request(newC,{op:'reconcileDispatch',...oldA,operation:'wrong-op'});
   assert.equal(bad.error,'RECEIPT_IDENTITY_MISMATCH');assert.equal(snap(root2).attempts[0].state,'unknown');
   const good=await request(newC,{op:'reconcileDispatch',...oldA});
   assert.equal(good.result.state,'dispatch-confirmed');
   const mig=await request(newC,{op:'migrate'});assert.equal(mig.error,'ATTEMPT_UNRESOLVED');
   const complete=await request(newC,{op:'reconcileCompletion',...oldA});assert.equal(complete.error,'RECEIPT_NOT_PROVED');
   return {bad:bad.error,confirmed:good.result.state,dispatchProof:good.result.externalReceipt,completionMissing:complete.error,migrationStillBlocked:mig.error,version:snap(root2).schema};
  });
  await check('G10','separate fixture proof subprocess commits exact terminal receipt; only then may recovery complete and migrate',async()=>{
   const proof=spawn('terminal-proof-producer',['proof',B,root2,JSON.stringify(oldA)]);
   const receipt=await wait(proof,m=>m.event==='proof-committed');const proofExit=await exited(proof);
   assert.equal(proofExit.code,0);assert.equal(receipt.operation,oldA.operation);
   const tooSoon=await request(newC,{op:'reconcileCompletion',...oldA});
   assert.equal(tooSoon.error,'WORKER_NOT_DRAINED');assert.equal(snap(root2).attempts[0].state,'dispatch-confirmed');
   assert.equal(reader.state(workerIdentity),'running');assert.equal(worker.child.pid,workerIdentity.pid);
   worker.child.stdin.write('stop\n');await wait(worker,m=>m.event==='idle-finished');const workerExit=await exited(worker);
   assert.equal(workerExit.code,0);assert.equal(reader.state(workerIdentity),'stopped');
   const done=await request(newC,{op:'reconcileCompletion',...oldA});assert.equal(done.result.state,'completed');
   const mig=await request(newC,{op:'migrate'});assert.equal(mig.result.version,44);
   const old=snap(root2);assert.equal(old.attempts.length,1);assert.equal(old.attempts[0].state,'completed');assert.equal(old.schema,44);
   assert.deepEqual(old.old,[{id:'old',note:'old-data-kept'}]);assert.equal(old.integrity,'ok');
   return {proofExit,whileActorAlive:tooSoon.error,actorExactStopped:reader.state(workerIdentity),workerExit,fixtureTerminal:done.result.externalReceipt,reconciled:done.result.state,migration:mig.result.version,exactlyOneOriginalAttempt:old.attempts.length,oldHistory:old.old,integrity:old.integrity};
  });
  await check('G11','clean recovered owner closes gate and a fresh startup preserves data/receipt and exact gate inode',async()=>{
   await request(newC,{op:'exit'});await wait(newC,m=>m.event==='released');await exited(newC);
   assert(!fs.existsSync(ownerPath(root2)));assert.deepEqual(gateIdentity(root2),crashGate);
   const again=hstart(root2,'fresh-startup');const own=await wait(again,m=>m.event==='entered');
   assert.equal(own.previous.clean,1);const s=await request(again,{op:'state'});
   assert.equal(s.result.schema,44);assert.equal(s.result.attempts.length,1);assert.equal(s.result.attempts[0].state,'completed');
   assert.deepEqual(own.gate,crashGate);
   await request(again,{op:'exit'});await wait(again,m=>m.event==='released');await exited(again);
   assert(!fs.existsSync(ownerPath(root2)));assert.deepEqual(gateIdentity(root2),crashGate);
   return {newEpoch:own.lease.epoch,finalVersion:s.result.schema,finalReceipt:s.result.attempts[0].state,gateIdentityPreserved:true,oldHistory:s.result.old,ownerDirRemoved:true};
  });
  await check('G12','two actual processes racing the brand-new gate split into a single first owner and later owner',async()=>{
   assert(!fs.existsSync(gatePath(root3)));
   const first=hstart(root3,'cold-a',6000),second=hstart(root3,'cold-b',6000);
   await wait(first,m=>m.event==='boot');await wait(second,m=>m.event==='boot');
   const end=Date.now()+5000;
   while(![first,second].some(h=>h.messages.some(m=>m.event==='entered'))&&Date.now()<end)await sleep(15);
   const initial=[first,second].filter(h=>h.messages.some(m=>m.event==='entered'));assert.equal(initial.length,1);
   const winner=initial[0],loser=winner===first?second:first;
   const initialOwner=winner.messages.find(m=>m.event==='entered');assert.equal(initialOwner.lease.epoch,1);
   await sleep(200);assert(!loser.messages.some(m=>m.event==='entered'));assert(!loser.exit);
   await request(winner,{op:'exit'});await wait(winner,m=>m.event==='released');await exited(winner);
   const next=await wait(loser,m=>m.event==='entered');assert.equal(next.lease.epoch,2);assert.deepEqual(next.gate,initialOwner.gate);
   await request(loser,{op:'exit'});await wait(loser,m=>m.event==='released');await exited(loser);
   assert(!fs.existsSync(ownerPath(root3)));assert.deepEqual(gateIdentity(root3),initialOwner.gate);
   return {firstOwner:winner.label,secondOwner:loser.label,epochs:[initialOwner.lease.epoch,next.lease.epoch],samePersistentInode:true,ownerDirRemoved:true};
  });
 }catch(e){err={message:String(e),stack:e.stack};console.error(e);}
 finally{
  for(const h of children){
   if(!h.exit){
    // Only act on exact child handles created by this run, never discover or signal daily processes.
    const identity=reader.read(h.child.pid);if(identity&&reader.state(identity)==='running')h.child.kill('SIGTERM');
    try{await exited(h,1500)}catch{const exact=reader.read(h.child.pid);if(exact&&reader.state(exact)==='running')h.child.kill('SIGKILL');try{await exited(h,1500)}catch{}}
   }
   const initial=h.messages.find(m=>m.event==='boot')?.identity;
   cleanup.push({label:h.label,pid:h.child.pid,exit:h.exit,exactIdentity:initial,exactState:initial?reader.state(initial):'not observed; child exit handle'});
  }
  const facts={normal:snap(root1),crash:snap(root2),coldStart:snap(root3)};
  const clean=cleanup.every(x=>x.exit&&(!x.exactIdentity||x.exactState==='stopped'));
  write(path.join(out,'trace.json'),trace);write(path.join(out,'db-final-facts.json'),facts);
  assert(clean);fs.rmSync(runtime,{recursive:true,force:true});
  write(path.join(out,'cleanup.json'),{allObservedOwnedChildrenExited:clean,children:cleanup,runtimeRemoved:!fs.existsSync(runtime)});
  const results={scope:'actual frozen application-domain gate process primitive and candidate guarded business contract, not M17 production integration',
   platform:process.platform,arch:process.arch,node:process.version,electron:process.versions.electron,typescript:ts.version,checks,error:err,
   limitations:['Not actual Agent host startup or dual Electron App; no GUI/model/real user production DB.',
      'Persistent SQLite gate only excludes compliant peers; all supported versions must obtain one identity-scoped gate before opening writable DB. This does not force unrelated legacy writers to obey.',
      'Fixture migration is candidate additive DDL, not M17 final production schema.',
      'Stale fence and actor-drain proof are candidate contract; independent actor is a benign actual local fixture, not M17 worker. Receipt is synthetic business evidence, not a real model or production operation.']};
  write(path.join(out,'result.json'),results);if(err||!clean)process.exitCode=1;
 }
}
(async()=>{
 if(process.argv[2]==='host') {await host(process.argv[3],process.argv[4],Number(process.argv[5]),process.argv[6]==='1');return;}
 if(process.argv[2]==='idle') {await idleChild(process.argv[3]);return;}
 if(process.argv[2]==='proof') {proofChild(process.argv[3],process.argv[4],JSON.parse(process.argv[5]));return;}
 const B=real(process.argv[2]),repo=real(process.argv[3]);
 const input=path.join(B,'../input'),out=path.dirname(__filename);
 for(const l of fs.readFileSync(path.join(out,'production-frozen-source-sha256.txt'),'utf8').trim().split('\n')){
  const [digest,name]=l.trim().split(/\s+/);assert.equal(sha(fs.readFileSync(path.join(B,'freeze',name))),digest);
 }
 const [nativeHash]=fs.readFileSync(path.join(out,'helper-sha256.txt'),'utf8').trim().split(/\s+/);assert.equal(sha(fs.readFileSync(path.join(B,'bin','willyou-process-identity'))),nativeHash);
 for(const l of fs.readFileSync(path.join(input,'SHA256.txt'),'utf8').trim().split('\n')){const [expected,name]=l.trim().split(/\s+/);assert.equal(sha(fs.readFileSync(path.join(input,name))),expected);}
 await main(B,repo);
})().catch(e=>{console.error(e);process.exitCode=1;});
