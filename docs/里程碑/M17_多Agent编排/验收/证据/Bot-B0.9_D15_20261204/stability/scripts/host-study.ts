import assert from 'node:assert/strict';
import {join} from 'node:path';
import {realpathSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import Database from 'better-sqlite3';
import {runtime,until,delay,activeSample,observeReceipt,sha,type Runtime} from './runtime';
const [mode,base]=process.argv.slice(2);
assert(['multi','review','burst','crash-ready','crash-recover'].includes(mode)&&realpathSync(base).startsWith('/private/tmp/d15-stability/'));
mkdirSync(join(base,'home'),{recursive:true});mkdirSync(join(base,'state'),{recursive:true});
const report:any={mode,layer:'I: real M14 services + disk SQLite/migrations + real isolated OS process lifecycle; deterministic fixture driver, native session labels/reviews are not real models; member/review policy candidate only',checks:[],metrics:{},samples:[],at:new Date().toISOString()};
const resultPath=join(base,mode+'-result.json');
function record(name:string,observed:any){report.checks.push({name,observed,passed:true});writeFileSync(resultPath,JSON.stringify(report,null,2)+'\n');}
const start=performance.now();function mark(name:string,from=start){report.metrics[name]=Math.round(performance.now()-from);}
const sample=(f:Runtime,name:string)=>report.samples.push(activeSample(f,name));
function rows(f:Runtime){return f.db.sqlite.prepare("SELECT delegation_id,parent_task_id,child_task_id,request_key,delivery_state,result_revision FROM agent_delegations ORDER BY rowid").all() as any[]}
function queue(f:Runtime){return f.db.sqlite.prepare("SELECT task_id,queue_id,directory_identity,state,run_id,accepted_order FROM agent_directory_queue ORDER BY accepted_order").all() as any[]}
const byTask=(f:Runtime,id:string)=>f.co.queue.forTask(id);
async function settled(f:Runtime,parent:string,child:string,rev:number){
  await until('child result '+child+'#'+rev,()=>f.co.observe(parent,child)[0].resultRevision===rev);
  return observeReceipt(f,parent,child,rev);
}
function actualCounts(f:Runtime){
  return Object.fromEntries(['tasks','agent_delegations','agent_delegation_attempts','agent_turns','agent_bindings','capability_runs'].map(table=>[table,(f.db.sqlite.prepare('SELECT count(*) n FROM '+table).get() as any).n]));
}
async function setupThree(f:Runtime,tag:string){
  const shared=join(base,'shared'),ind=join(base,'independent'),p=f.createProject('D15 '+tag,[shared,ind]);
  const parents=[f.create(tag+' W1',shared,p.id),f.create(tag+' W2',shared,p.id),f.create(tag+' W3',ind,p.id)];
  const ordinary=f.create(tag+' ordinary',shared,p.id,false);
  // Launch real parent workers concurrently. The third Work is a different registered dir.
  const roots=await Promise.all([...parents.map((id,i)=>f.send(id,tag+' root-'+(i+1),'root-'+tag+'-'+(i+1))),f.send(ordinary,tag+' ordinary root','normal-'+tag+'-1')]);
  const childKey='delegate-'+tag+'-same-key';
  const children=[];
  // Stable acceptance order intentionally controlled; duplicate keys are scope-local.
  for(let i=0;i<3;i++)children.push(await f.delegate(parents[i],childKey,tag+' Worker '+(i+1),tag+' child-'+(i+1)));
  const ids=children.map(x=>x.childTaskId);
  assert.equal(new Set(ids).size,3);assert.equal(new Set(children.map(x=>x.delegationId)).size,3);
  const q=ids.map(x=>byTask(f,x)!);assert.equal(q[0].state,'queued');assert.equal(q[1].state,'queued');assert.equal(q[2].state,'queued');assert.equal(q[0].directory_identity,q[1].directory_identity);assert.notEqual(q[0].directory_identity,q[2].directory_identity);
  assert(q[0].accepted_order<q[1].accepted_order);assert.equal(byTask(f,ordinary),undefined);
  assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM agent_delegation_attempts').get()!.n,3);
  // Duplicate host calls repeat the original operation only, never new child or process.
  const burstStart=performance.now(),times:number[]=[];
  const repeated=await Promise.all(Array.from({length:90},async(_,j)=>{const i=j%3,t=performance.now();const v=await f.delegate(parents[i],childKey,tag+' Worker '+(i+1),tag+' child-'+(i+1));times.push(performance.now()-t);assert.equal(v.delegationId,children[i].delegationId);return v;}));
  const sorted=times.sort((a,b)=>a-b);
  report.metrics.duplicate90={elapsedMs:Math.round(performance.now()-burstStart),p50Ms:sorted[Math.floor(sorted.length*0.50)],p95Ms:sorted[Math.floor(sorted.length*0.95)],maxMs:sorted.at(-1),uniqueDelegations:3};
  assert.equal(rows(f).length,3);assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM agent_delegation_attempts').get()!.n,3);
  sample(f,'three queued, four parent fixture processes active');
  const begin=performance.now();
  await Promise.all(roots.slice(0,3).map((x,i)=>x.instance.finish('fixture parent '+(i+1)+' yielded')));
  const first=await f.active(ids[0],tag+' child-1'),third=await f.active(ids[2],tag+' child-3');
  mark('rootFinishToTwoChildActiveMs',begin);
  assert.equal(byTask(f,ids[0])?.state,'active');assert.equal(byTask(f,ids[1])?.state,'queued');assert.equal(byTask(f,ids[2])?.state,'active');
  assert.equal(f.runs.runForTask(ids[1]),undefined);assert.equal(f.runs.runForTask(ordinary)?.turnId,roots[3].turnId);
  assert.equal(f.processes.state(first.identity),'running');assert.equal(f.processes.state(third.identity),'running');assert.equal(f.processes.state(roots[3].identity),'running');
  assert.notEqual(first.nativeId,third.nativeId);assert.notEqual(first.identity.pid,third.identity.pid);
  const launchState={parents,ordinary,children,queue:queue(f),first:{runId:first.runId,turnId:first.turnId,identity:first.identity,nativeId:first.nativeId},third:{runId:third.runId,turnId:third.turnId,identity:third.identity,nativeId:third.nativeId},ordinaryRun:{runId:roots[3].runId,turnId:roots[3].turnId,identity:roots[3].identity,nativeId:roots[3].nativeId},ids};
  sample(f,'two independent writer workers + ordinary task active, one write queued');
  record('three actual Work parents, repeat key scoped to parent; writer W1,W3 active, W2 shared-root FIFO waiting, ordinary task still active',launchState);
  return {shared,ind,p,parents,roots,ordinary,children,ids,first,third,childKey,launchState};
}
async function multi(f:Runtime){
  const s=await setupThree(f,'multi');
  const [a,b,c]=s.ids;
  // Candidate resource decision comparison: actual user has not selected member parallelism.
  // These labels are fixture, deliberately same logical Bot key in the disjoint W1 & W3.
  const candidateMember='project:'+s.p.id+'/member-A';
  assert.equal(f.store.task(a)!.project_id,f.store.task(c)!.project_id);
  const candidateDB=new Database(join(base,'member-policy.sqlite'));
  candidateDB.exec("CREATE TABLE permit(attempt TEXT PRIMARY KEY,member TEXT,run TEXT,state TEXT,ordinal INTEGER);");
  const memberAcquire=candidateDB.transaction((attempt:string,member:string,run:string,cap:number)=>{
    const old=candidateDB.prepare('SELECT * FROM permit WHERE attempt=?').get(attempt) as any;
    if(old){assert.equal(old.member,member);assert.equal(old.run,run);return old.state;}
    const n=(candidateDB.prepare("SELECT count(*) n FROM permit WHERE member=? AND state='active'").get(member) as any).n;
    const state=n<cap?'active':'queued';const order=(candidateDB.prepare("SELECT COALESCE(MAX(ordinal),0)+1 n FROM permit").get() as any).n;
    candidateDB.prepare('INSERT INTO permit VALUES(?,?,?,?,?)').run(attempt,member,run,state,order);return state;
  });
  assert.equal(memberAcquire('W1-A1',candidateMember,s.first.runId,1),'active');
  assert.equal(memberAcquire('W3-A1',candidateMember,s.third.runId,1),'queued');
  assert.equal(memberAcquire('W1-A1',candidateMember,s.first.runId,1),'active');
  assert.equal(memberAcquire('other-project-A',candidateMember+'-other',s.third.runId,1),'active');
  assert.equal((candidateDB.prepare('SELECT count(*) n FROM permit').get() as any).n,3);
  const permits=candidateDB.prepare('SELECT * FROM permit ORDER BY ordinal').all();
  // These aren't enforced on existing M14 turns: measure actual discrepancy rather than changing behavior.
  assert.equal(f.processes.state(s.third.identity),'running');
  record('same logical Bot mapped to W1/W3 actually runs separately on distinct cwd/profile-identical M14; optional member cap=1 would queue one, not current production behavior',{candidateMember,actualNativeIds:[s.first.nativeId,s.third.nativeId],actualCwds:[f.store.task(a)!.cwd,f.store.task(c)!.cwd],candidatePermits:permits,candidateIsComparativeOnly:true});
  candidateDB.close();
  const cBefore=performance.now();await f.co.cancel(s.parents[2],c);
  await until('cancel active W3 stopped',()=>f.processes.state(s.third.identity)==='stopped'&&!byTask(f,c));
  const cReceipt=await settled(f,s.parents[2],c,1);
  mark('W3StopAndDrainMs',cBefore);
  assert.equal(cReceipt.payload.status,'canceled');assert.equal(f.processes.state(s.first.identity),'running');assert.equal(f.processes.state(s.roots[3].identity),'running');
  assert.equal(byTask(f,b)?.state,'queued');
  record('stop active W3 interrupts only its real fixture process; W1 and ordinary kept; no releases cross Work',cReceipt);
  // Fault: abrupt exit with no completed event. Actual native group drain observed, business barrier delayed.
  f.blockedDrain.add(s.first.runId);const die=performance.now();
  const exit=await s.first.instance.crash();
  await until('W1 unknown durable turn',()=>f.store.turn(s.first.turnId)?.status==='unknown');
  await until('drain observes native group stopped but no business drain',()=>f.drainObservations.find(x=>x.runId===s.first.runId&&x.groupStopped&&x.fixtureBusinessBlocked));
  mark('W1DriverExitToUnknownMs',die);assert.equal(exit.signal,'SIGKILL');
  assert.equal(byTask(f,a)?.state,'active');assert.equal(byTask(f,b)?.state,'queued');assert.equal(f.runs.runForTask(b),undefined);
  const oldRun=f.store.run(s.first.runId),turn=f.store.turn(s.first.turnId),proof=f.processes.ownedGroup(s.first.identity);
  assert.equal(proof?.state,'stopped');assert.equal(oldRun?.state,'failed');
  record('actual fixture worker crash: no model completion, durable unknown turn, real native group stopped but incomplete business drain conservatively holds W2',{exit,oldRun:{state:oldRun?.state,error:oldRun?.error_code},turn:{id:turn?.turn_id,status:turn?.status,error:turn?.error_code},group:proof,queue:queue(f)});
  const release=performance.now();f.blockedDrain.delete(s.first.runId);
  const bRun=await f.waitChild(b,'multi child-2',s.parents);
  mark('allowBusinessDrainToW2StartMs',release);
  assert.equal(byTask(f,a),undefined);assert.equal(byTask(f,b)?.state,'active');assert.notEqual(bRun.nativeId,s.first.nativeId);
  const aReceipt=await settled(f,s.parents[0],a,1);assert.notEqual(aReceipt.payload.status,'completed');assert.equal(aReceipt.proof.status,'unknown');
  assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM agent_delegation_attempts').get()!.n,3);
  await bRun.instance.finish('W2 good fixture');
  await until('W2 queue released',()=>!byTask(f,b));
  const bReceipt=await settled(f,s.parents[1],b,1);assert.equal(bReceipt.payload.status,'completed');
  await s.roots[3].instance.finish('ordinary still works');await until('ordinary terminal',()=>f.store.turn(s.roots[3].turnId)?.status==='completed');
  const duplicate=await f.submit(s.ordinary,'same original ordinary input, duplicate','normal-multi-1');assert.equal(duplicate.receipt.turnId,s.roots[3].turnId);assert.equal(duplicate.receipt.duplicate,true);
  const ongoing=await f.send(s.ordinary,'ordinary follow-up','normal-multi-2');assert.equal(ongoing.nativeId,s.roots[3].nativeId);await ongoing.instance.finish();
  assert.equal(f.db.sqlite.prepare("SELECT count(*) n FROM agent_delegation_attempts").get()!.n,3);
  // Only explicit new host/user messages created; no duplicate turn after crash.
  record('W2 admitted only after actual native exit and explicit fixture business release; W1 failure/unknown no retry; ordinary same-key replay and later explicit new input retain native session',{aReceipt,bReceipt,queue:queue(f),counts:actualCounts(f),ordinaryNative:ongoing.nativeId,ordinaryDuplicate:duplicate.receipt,drainTrace:f.drainObservations});
  sample(f,'after W2 complete and ordinary follow-up');
}
function reviewLedger(path:string,max:number){
  const db=new Database(path);db.pragma('journal_mode=WAL');db.exec("CREATE TABLE IF NOT EXISTS state(current INTEGER,status TEXT,limit_rounds INTEGER);CREATE TABLE IF NOT EXISTS artifact(version INTEGER PRIMARY KEY,sha TEXT NOT NULL,producer TEXT NOT NULL,reviewer TEXT);CREATE TABLE IF NOT EXISTS verdict(key TEXT PRIMARY KEY,intent TEXT,body TEXT);");
  db.prepare("INSERT INTO state SELECT 0,'produce',? WHERE NOT EXISTS(SELECT 1 FROM state)").run(max);
  const state=()=>db.prepare('SELECT * FROM state').get() as any;
  const add=db.transaction((version:number,digest:string,p:any)=>{
    const old=state();if(old.status!=='produce'||old.current+1!==version||version>old.limit_rounds||p.proof.status!=='completed'||p.proof.ordinal!==version)throw Error('not eligible new version');
    db.prepare('INSERT INTO artifact VALUES(?,?,?,NULL)').run(version,digest,JSON.stringify(p.proof));db.prepare("UPDATE state SET current=?,status='review'").run(version);
  });
  const decide=db.transaction((key:string,version:number,digest:string,decision:'FAIL'|'PASS',proof:any)=>{
    const intent=JSON.stringify({version,digest,decision,proof});const old=db.prepare('SELECT * FROM verdict WHERE key=?').get(key) as any;
    if(old){if(old.intent!==intent)throw Error('same key changed immutable intent');return {history:true,effective:state().current===version&&state().status!=='delivered',currentState:state().status,original:JSON.parse(old.body)};}
    const current=state(),artifact=db.prepare('SELECT * FROM artifact WHERE version=?').get(version) as any;
    if(current.status!=='review'||current.current!==version||artifact.sha!==digest||proof.proof.status!=='completed'||proof.proof.ordinal!==version||proof.proof.nativeId===JSON.parse(artifact.producer).nativeId)throw Error('not current independent review');
    const body={version,digest,decision,reviewAttemptId:proof.proof.attemptId};db.prepare('INSERT INTO verdict VALUES(?,?,?)').run(key,intent,JSON.stringify(body));
    db.prepare('UPDATE artifact SET reviewer=? WHERE version=?').run(JSON.stringify(proof.proof),version);
    const status=decision==='PASS'?'reviewed':version>=current.limit_rounds?'needs-user':'produce';db.prepare('UPDATE state SET status=?').run(status);
    return {history:false,effective:true,currentState:status,original:body};
  });
  const deliver=db.transaction((version:number,digest:string,producer:any)=>{
    const s=state(),a=db.prepare('SELECT * FROM artifact WHERE version=?').get(version) as any;
    if(s.status!=='reviewed'||version!==s.current||digest!==a.sha||JSON.stringify(producer.proof)!==a.producer||!a.reviewer)throw Error('review gate closed');
    db.prepare("UPDATE state SET status='delivered'").run();return {version,digest};
  });
  return {db,state,add,decide,deliver};
}
async function review(f:Runtime){
  const cwd=join(base,'team'),p=f.createProject('D15 three review cycles',[cwd]),parent=f.create('Lead',cwd,p.id),root=await f.send(parent,'prepare controlled artifact');
  const a=await f.delegate(parent,'produce-v1','Producer','produce work version 1','write');
  await root.instance.finish();
  let producer=await f.active(a.childTaskId,'produce work version 1'),reviewer:any,b:any;
  const produceNative=producer.nativeId;
  const path=join(base,'review-policy.sqlite'),gate=reviewLedger(path,3),short=reviewLedger(join(base,'review-policy-alternative-two.sqlite'),2);
  let firstDecision:any;const attemptHistory:any[]=[];
  for(let version=1;version<=3;version++){
    if(version>1){
      await f.active(parent,undefined);
      const key='rework-'+version,text='produce work version '+version;
      const receipt=await f.co.send(f.runs.runForTask(parent)!.runId,a.childTaskId,key,text);
      const dup=await f.co.send(f.runs.runForTask(parent)!.runId,a.childTaskId,key,text);
      assert.equal(dup.attemptId,receipt.attemptId);assert.equal(dup.duplicate,true);
      await f.finishParentNotifications([parent]);
      producer=await f.waitChild(a.childTaskId,text,[parent]);assert.equal(producer.nativeId,produceNative);
    }
    const filename='D15-report-v'+version+'.md',text='# Controlled artifact\nRevision: '+version+'\n'+(['','status: wrong color','status: missing field','status: ready'][version])+'\n';
    const when=performance.now();await producer.instance.finish('fixture produced exact '+filename,{filename,text});
    await until('artifact exists',()=>existsSync(join(cwd,filename)));const digest=sha(readFileSync(join(cwd,filename)));
    assert.equal(digest,sha(text));
    const pp=await settled(f,parent,a.childTaskId,version);assert.equal(pp.proof.status,'completed');assert.equal(pp.proof.nativeId,produceNative);
    gate.add(version,digest,pp);if(version<=2)short.add(version,digest,pp);else assert.throws(()=>short.add(version,digest,pp),/not eligible/);
    assert.throws(()=>gate.deliver(version,digest,pp),/closed/);
    await f.active(parent,undefined);
    if(version===1){b=await f.delegate(parent,'review-v1','Independent reviewer','review exactly '+digest,'read');}
    else{
      const key='review-v'+version,body='review exactly '+digest;
      const r=await f.co.send(f.runs.runForTask(parent)!.runId,b.childTaskId,key,body),again=await f.co.send(f.runs.runForTask(parent)!.runId,b.childTaskId,key,body);
      assert.equal(again.attemptId,r.attemptId);assert.equal(again.duplicate,true);
    }
    const rb=await f.active(b.childTaskId,'review exactly '+digest);
    if(version===1){reviewer=rb.nativeId;assert.notEqual(reviewer,produceNative)}else assert.equal(rb.nativeId,reviewer);
    const decision=version<3?'FAIL':'PASS';
    await rb.instance.finish(decision+': controlled review '+version);
    const bp=await settled(f,parent,b.childTaskId,version);assert.equal(bp.proof.status,'completed');assert.equal(bp.proof.nativeId,reviewer);assert.equal(bp.payload.status,'completed');assert(bp.payload.summary.includes(decision));
    assert.throws(()=>gate.deliver(version,digest,pp),/closed/); // native completion/PASS text is not typed review.
    const d=gate.decide('v'+version,version,digest,decision,bp);assert.equal(d.currentState,version<3?'produce':'reviewed');
    if(version<=2){const v=short.decide('v'+version,version,digest,decision,bp);assert.equal(v.currentState,version===2?'needs-user':'produce');}
    if(version===1)firstDecision={version,digest,proof:bp};
    if(version>1){
      const old=gate.decide('v1',firstDecision.version,firstDecision.digest,'FAIL',firstDecision.proof);
      assert.equal(old.history,true);assert.equal(old.effective,false);assert.equal(old.currentState,d.currentState);
    }
    assert.throws(()=>gate.decide('v'+version,version,digest,decision==='PASS'?'FAIL':'PASS',bp),/immutable/);
    if(version===3){assert.deepEqual(gate.deliver(version,digest,pp),{version,digest});assert.throws(()=>gate.deliver(version,digest,pp),/closed/);assert.throws(()=>short.deliver(2,digest,pp),/closed/);}
    attemptHistory.push({version,filename,digest,pp,bp,typed:d,elapsedRoundMs:Math.round(performance.now()-when)});record('review cycle '+version+' '+decision,{version,digest,typed:d,producer:pp.proof,reviewer:bp.proof});
  }
  const state=gate.state();assert.equal(state.status,'delivered');assert.equal(short.state().status,'needs-user');
  const versions=gate.db.prepare('SELECT * FROM artifact ORDER BY version').all(),verdicts=gate.db.prepare('SELECT * FROM verdict ORDER BY key').all();
  gate.db.close();short.db.close();
  const reopened=reviewLedger(path,3);assert.equal(reopened.state().status,'delivered');assert.equal(reopened.db.prepare('SELECT count(*) n FROM verdict').get()!.n,3);reopened.db.close();
  const attempts=f.db.sqlite.prepare('SELECT delegation_id, ordinal, kind, notified_at FROM agent_delegation_attempts ORDER BY delegation_id,ordinal').all() as any[];
  assert.equal(attempts.length,6);assert(attempts.every(r=>r.notified_at));assert.equal(rows(f).length,2);
  record('actual M14 six attempts over A/B three versions, old immutable receipts not effective, candidate two-round cap refuses V3, V3 delivery after explicit exact PASS persisted', {attemptHistory,versions,verdicts,actualAttempts:attempts,counts:actualCounts(f)});
  await f.finishParentNotifications([parent]);
}
async function burst(f:Runtime){
  const dirs=Array.from({length:6},(_,i)=>join(base,'ind-'+i)),p=f.createProject('D15 bounded burst',dirs);
  const parents=dirs.map((cwd,i)=>f.create('Burst Work '+i,cwd,p.id));
  const roots=await Promise.all(parents.map((id,i)=>f.send(id,'burst parent '+i)));
  const children=[];
  for(let i=0;i<parents.length;i++)children.push(await f.delegate(parents[i],'load-test-'+i,'burst worker '+i,'run bounded fixture work '+i));
  const ids=children.map(c=>c.childTaskId);
  const startLoad=performance.now();await Promise.all(roots.map(r=>r.instance.finish('yield')));
  await until('production four-child cap reached',()=>rows(f).filter(r=>r.delivery_state==='running'&&ids.includes(r.child_task_id)&&f.runs.runForTask(r.child_task_id)?.turnId).length===4,30000);
  const initialActive=ids.filter(id=>!!f.runs.runForTask(id)?.turnId);assert.equal(initialActive.length,4);
  const admitted=Date.now();mark('burstRootYieldToFourChildrenMs',startLoad);sample(f,'burst peak 4 concurrent child workers');
  let peak=4;const waves:any[]=[];const seen=new Set<string>();
  while(seen.size<6){
    await until('next wave with unfinished child',()=>ids.some(id=>!seen.has(id)&&!!f.runs.runForTask(id)?.turnId),15000);
    const active=ids.filter(id=>!seen.has(id)&&!!f.runs.runForTask(id)?.turnId);peak=Math.max(peak,active.length);assert(active.length<=4);
    const id=active[0],r=await f.active(id,undefined);seen.add(id);
    const begun=performance.now();await r.instance.finish('done-' + id);
    const parent=parents[ids.indexOf(id)];const receipt=await settled(f,parent,id,1);assert.equal(receipt.payload.status,'completed');
    waves.push({id,activeBeforeFinish:active.length,finishToReceiptMs:Math.round(performance.now()-begun),pid:r.identity.pid});
    await f.finishParentNotifications(parents);
  }
  await until('all queues released',()=>ids.every(id=>!byTask(f,id)),20000);assert.equal(rows(f).length,6);assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM agent_delegation_attempts').get()!.n,6);
  mark('burstCompleteMs',startLoad);record('six independent Work accepted, production maxChildren default four held, all six complete after slots release, unique attempts',{initialActive,peak,waves,queues:queue(f),counts:actualCounts(f)});
}
async function crashReady(f:Runtime){
 const s=await setupThree(f,'crash');
 // The checkpoint is fsynced by SQLite WAL transaction before the parent observes this file.
 const allWorkers=f.instances.filter(i=>i.live).map(i=>({identity:i.born,nativeId:i.nativeId}));
 const c={...s.launchState,host:f.host,childKey:s.childKey,counts:actualCounts(f),allWorkers};
 writeFileSync(join(base,'crash-ready.json'),JSON.stringify(c,null,2)+'\n');
 record('host process ready for external precisely-owned crash while W1/W3/ordinary live, W2 accepted not launched',c);
 // Parent test driver terminates this exact process. Never self-restart or send new requests.
 await new Promise(()=>{});
}
async function crashRecover(f:Runtime){
  const checkpoint=JSON.parse(readFileSync(join(base,'crash-ready.json'),'utf8'));
  const [a,b,c]=checkpoint.ids;
  assert.notEqual(f.host.instanceId,checkpoint.host.instanceId);assert.notEqual(f.host.pid,checkpoint.host.pid);
  assert.equal(f.processes.state(checkpoint.host),'stopped');
  for(const r of checkpoint.allWorkers){assert.equal(f.processes.state(r.identity),'stopped');}
  for(const r of [checkpoint.first,checkpoint.third,checkpoint.ordinaryRun]){
    assert.equal(f.store.turn(r.turnId)?.status,'unknown');assert.equal(f.store.turn(r.turnId)?.error_code,'HOST_RESTARTED');
    assert(f.oldRuns.some(x=>x.runId===r.runId));
  }
  record('new real OS host process marks old active turns unknown; exact old worker PIDs/groups stopped; no same native child dispatched yet',{oldRuns:f.oldRuns,checkpointHost:checkpoint.host,newHost:f.host,statuses:[checkpoint.first,checkpoint.third,checkpoint.ordinaryRun].map(r=>({turnId:r.turnId,status:f.store.turn(r.turnId)?.status,error:f.store.turn(r.turnId)?.error_code}))});
  await f.runs.recoverPreviousNativeNodes(AbortSignal.timeout(12000),async(runId)=>await f.runs.drainNativeGroup(runId));
  // Revised control based on production AgentTaskService constructor: every accepted queued turn is paused
  // after restart. This is intentional, not a regression. Original auto-resume assertion failed and is retained.
  await until('release old directory leases',()=>[a,c].every(id=>!byTask(f,id)));
  const queuedInput=f.store.queuedTurns(b)[0];const original=f.store.turn(queuedInput.turn_id)!;assert.equal(original.status,'accepted');assert.equal(original.source_kind,'delegation');assert(!f.runs.runForTask(b));
  const heldStart=performance.now();
  // Observe two real reconciliation cycles. Expect no new native launch before explicit user continuation.
  await delay(2200);
  assert(!f.runs.runForTask(b));assert.equal(f.store.turn(original.turn_id)?.status,'accepted');
  assert.equal(byTask(f,b)?.state,'queued');
  record('post-restart known accepted W2 remains intentionally held, after own exact resource drains and two reconciliation cycles; explicit user continuation required (M14 contract)',{originalTurnId:original.turn_id,sourceKind:original.source_kind,queue:queue(f),observedMs:Math.round(performance.now()-heldStart),snapshotStatus:f.tasks.snapshot(b).status});
  const explicit=await f.submit(b,'Explicit synthetic user continuation after restart','crash-explicit-2');
  const resumed=await f.waitChild(b,'crash child-2',checkpoint.parents);
  assert.equal(resumed.turnId,original.turn_id);

  assert.notEqual(resumed.identity.pid,checkpoint.first.identity.pid);assert.notEqual(resumed.identity.pid,checkpoint.third.identity.pid);
  await resumed.instance.finish('recovered queued W2 completed');
  const explicitRun=await f.waitChild(b,'Explicit synthetic user continuation',checkpoint.parents);
  assert.equal(explicitRun.turnId,explicit.receipt.turnId);assert.equal(explicitRun.nativeId,resumed.nativeId);
  assert.equal(f.store.turn(explicitRun.turnId)?.source_kind,'user');
  await explicitRun.instance.finish('explicit continuation completed');
  await until('all selected old directory child leases drained',()=>[a,b,c].every(id=>!byTask(f,id)),20000);
  const results=await Promise.all([settled(f,checkpoint.parents[0],a,1),settled(f,checkpoint.parents[1],b,1),settled(f,checkpoint.parents[2],c,1)]);
  assert.equal(results[0].proof.status,'unknown');assert.equal(results[1].proof.status,'completed');assert.equal(results[2].proof.status,'unknown');assert.notEqual(results[0].payload.status,'completed');assert.notEqual(results[2].payload.status,'completed');
  assert.equal(rows(f).length,3);assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM agent_delegation_attempts').get()!.n,3);
  assert.equal(f.runs.runForTask(checkpoint.ordinary),undefined);
  const dup=await f.submit(checkpoint.ordinary,'repeat original after host restart','normal-crash-1');
  assert.equal(dup.receipt.turnId,checkpoint.ordinaryRun.turnId);assert.equal(dup.receipt.status,'unknown');assert.equal(dup.receipt.duplicate,true);
  const newOrd=await f.send(checkpoint.ordinary,'explicit new ordinary input after unknown','normal-crash-2');assert.equal(newOrd.nativeId,checkpoint.ordinaryRun.nativeId);assert(newOrd.generation>1);await newOrd.instance.finish('new input complete');
  assert.equal(f.db.sqlite.prepare('SELECT count(*) n FROM agent_delegation_attempts').get()!.n,3);
  const n=f.db.sqlite.prepare("SELECT task_id,count(*) n FROM capability_runs WHERE task_id IN (?,?,?) GROUP BY task_id").all(a,b,c) as any[];
  assert.equal(n.length,3);assert.equal(n.find(x=>x.task_id===a).n,1);assert.equal(n.find(x=>x.task_id===c).n,1);
  const startedNative=f.db.sqlite.prepare('SELECT turn_id,native_turn_id,source_kind,status FROM agent_turns WHERE task_id=? ORDER BY rowid').all(b) as any[];
  assert.equal(startedNative.length,2);assert(startedNative.every(t=>t.status==='completed'&&t.native_turn_id));assert.equal(startedNative[0].turn_id,original.turn_id);assert.equal(startedNative[1].turn_id,explicit.receipt.turnId);
  assert.equal(f.instances.flatMap(i=>i.turns.filter(t=>t.clientInputId===original.client_input_id)).length,1);
  record('post actual host restart: W2 original accepted delegation starts once after explicit user continuation, then new user input; W1/W3 unknown retained as unsuccessful, no re-dispatch; ordinary duplicate unknown and explicit new input only, same native session label', {results,queue:queue(f),startedNative,childRunCounts:n,ordinaryDuplicate:dup.receipt,ordinaryNew:{nativeId:newOrd.nativeId,generation:newOrd.generation,identity:newOrd.identity},counts:actualCounts(f)});
}
let f:Runtime|undefined;
(async()=>{
 try{
  f=await runtime(base,{recover:mode==='crash-recover'});report.host=f.host;report.migrations=f.migrations;
  if(mode==='multi')await multi(f);
  if(mode==='review')await review(f);
  if(mode==='burst')await burst(f);
  if(mode==='crash-ready')await crashReady(f);
  if(mode==='crash-recover')await crashRecover(f);
  report.status='passed';
 }catch(e){report.status='failed';report.error=String((e as Error).stack??e);if(f){report.factsAtFailure={rows:rows(f),queue:queue(f),counts:actualCounts(f),drain:f.drainObservations,turns:f.db.sqlite.prepare('SELECT task_id,turn_id,status,source_kind,client_input_id,error_code FROM agent_turns ORDER BY rowid').all()};}
 }finally{
   if(f){try {report.cleanup=await f.close()}catch(e){report.cleanupError=String(e);report.status='failed';}}
   report.totalMs=Math.round(performance.now()-start);writeFileSync(resultPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({mode,status:report.status,error:report.error,cleanupError:report.cleanupError,totalMs:report.totalMs,checks:report.checks.length,metrics:report.metrics}));
   process.exit(report.status==='passed'?0:1);
 }
})();
