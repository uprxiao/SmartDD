// Isolated SQLite candidate contract tests; deterministic, no model/production App run.
import test from 'node:test';
import assert from 'node:assert/strict';
import DB from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { D21Ledger } from './ledger.mjs';
const config={
  projectId:'isolated-project',teamId:'team-1',workId:'work-1',planRevision:'r1',specRef:'spec.md',specDigest:'a'.repeat(64),
  members:[
    {profileId:'head',role:'lead',engine:'codex',model:'one',revision:'r1',scope:[],access:'read',reviewer:null},
    {profileId:'maker',role:'author',engine:'codex',model:'one',revision:'r2',scope:['repair/**','tests/**','README.md'],access:'write',reviewer:'checker'},
    {profileId:'peer',role:'author',engine:'claude',model:'two',revision:'r3',scope:['repair/**','tests/**'],access:'write',reviewer:'checker-2'},
    {profileId:'checker',role:'reviewer',engine:'codex',model:'one',revision:'r1',scope:[],access:'read',reviewer:null},
    {profileId:'checker-2',role:'reviewer',engine:'codex',model:'one',revision:'r1',scope:[],access:'read',reviewer:null},
    {profileId:'not-member',role:'outsider',engine:'codex',model:'one',revision:'r1',scope:['repair/**'],access:'write',reviewer:'checker'},
  ]
};
const caller={projectId:config.projectId,teamId:config.teamId,workId:config.workId,planRevision:config.planRevision,profileId:'head',runId:'run-1',taskId:'owner-task'};
const fixture=()=>{
  const db=new DB(':memory:'),l=new D21Ledger(db,config);return {db,l};
};
const raw=(ticket='first',id='maker',body={},extra={})=>{
 const target=config.members.find(m=>m.profileId===id);
 return {requestKey:'request-'+ticket,profileId:id,profileRevision:target.revision,model:target.model,
    title:'Work on '+ticket,access:'write',workspaceMode:'worktree',
    instructions:JSON.stringify({ticket,goal:'Deliver the requested module',inputs:[{ref:'spec.md',version:config.specDigest}],
      outputs:['repair/'+ticket+'.py'],acceptance:['Actual behavior meets specification'],reviewer:target.reviewer,dependencies:[],...body}),...extra};
};
const change=(r,b)=>({...r,instructions:JSON.stringify({...JSON.parse(r.instructions),...b})});
const accept=(l,r)=>{
  const i=l.prepare(r,caller);assert.equal(i.action,'new');let t=i.contract.ticket;
  return l.accept(r.requestKey,{childTaskId:'child-'+t,delegationId:'dg-'+t});
};
const proof={drained:true,processStopped:true,nativeGroup:'synthetic evidence for unit test only'};
const review=(l,t,sha,verdict,receiptId=t+'-'+sha,reviewer=l.readTicket(t).reviewer_id)=>l.review(t,{reviewer,sha,verdict,receiptId,findings:['bounded']});
const write=(l,t,sha,kind='author')=>{
  const r=l.readTicket(t);const queue=l.enqueue(r.member_id,r.task_id,kind,t);assert.ok(l.admit(r.task_id));assert.ok(l.admit(r.task_id));
  l.release(r.task_id,proof);let v=l.submitCommit(t,sha,{changedPaths:[r.contract.outputs[0]],synthetic:true});return {v,queue};
};
const pass=(l,t,sha)=>{
  let r=l.readTicket(t),rt='review-'+t+'-'+r.version;l.enqueue(r.reviewer_id,rt,'reviewer',t);assert.ok(l.admit(rt));l.release(rt,proof);
  assert.equal(review(l,t,sha,'PASS').state,'passed');assert.equal(l.markIntegrated(t,sha).state,'integrated');
};
const sig=n=>n.toString(16).padStart(40,'0');
const reject=(fn,code)=>assert.throws(fn,e=>e.code===code,code);

test('D21-U01 frozen config, input contract and same-owner replay',()=>{
 const {db,l}=fixture();try{
   const r=raw();const first=l.prepare(r,caller);assert.equal(first.action,'new');
   assert.equal(l.prepare(r,{...caller,runId:'restarted'}).action,'query-original');
   assert.equal(l.accept(r.requestKey,{childTaskId:'real-child',delegationId:'real-dg'}).member_id,'maker');
   const rr=l.prepare(r,{...caller,runId:'restarted'});assert.equal(rr.action,'reuse-original');assert.equal(rr.receipt.childTaskId,'real-child');
   reject(()=>new D21Ledger(db,{...config,planRevision:'different'}),'E_CONFIG');
   assert.equal(l.snapshot().requests.length,1);assert.equal(l.snapshot().tickets.length,1);
 }finally{db.close();}
});
test('D21-U02 fixed project/team/Work/plan owner binding and non-lead deny',()=>{
 const {db,l}=fixture();try{
   for(const k of ['projectId','teamId','workId','planRevision'])reject(()=>l.prepare(raw(),{...caller,[k]:'forged'}),'E_CALLER');
   reject(()=>l.prepare(raw(),{...caller,profileId:'maker'}),'E_CALLER');
   reject(()=>l.prepare(raw(),{...caller,profileId:'not-member'}),'E_CALLER');
   assert.equal(l.snapshot().requests.length,0);
 }finally{db.close();}
});
test('D21-U03 N1-N5 self review/outsider/wrong reviewer/input/scope all reject',()=>{
 const {db,l}=fixture();try{
   reject(()=>l.prepare(raw('first','maker',{reviewer:'maker'}),caller),'E_SELF_REVIEW');
   reject(()=>l.prepare(raw('first','maker',{reviewer:'head'}),caller),'E_SELF_REVIEW');
   reject(()=>l.prepare(raw('first','not-member'),caller),'E_MEMBER');
   reject(()=>l.prepare(raw('first','maker',{reviewer:'checker-2'}),caller),'E_REVIEW_REQUIRED');
   reject(()=>l.prepare(raw('first','maker',{reviewer:null}),caller),'E_REVIEW_REQUIRED');
   reject(()=>l.prepare(raw('first','maker',{inputs:[{ref:'spec.md',version:'b'.repeat(64)}]}),caller),'E_INPUT_VERSION');
   for(const path of ['../repair/x.py','repair/../../escape','/tmp/test','repair2/x.py','repair//x.py','.git/config','elsewhere/foo.py','spec.md'])reject(()=>l.prepare(raw('first','maker',{outputs:[path]}),caller),'E_SCOPE');
   reject(()=>l.prepare(raw('first','maker',{}, {profileRevision:'changed'}),caller),'E_PROFILE_REVISION');
   reject(()=>l.prepare(raw('first','maker',{}, {model:'changed'}),caller),'E_MODEL');
   assert.equal(l.snapshot().requests.length,0);
 }finally{db.close();}
});
test('D21-U04 unknown request conflict, renamed ticket cannot replace original, exact replay awaits original',()=>{
 const {db,l}=fixture();try{
   const r=raw();l.prepare(r,caller);
   reject(()=>l.prepare(change(r,{goal:'different goal'}),caller),'E_REPLAY_CONFLICT');
   reject(()=>l.prepare({...r,requestKey:'replaced-key'},caller),'E_UNKNOWN_ORIGINAL');
   reject(()=>l.prepare(raw('renamed','maker',{outputs:['repair/first.py']}),caller),'E_UNKNOWN_ORIGINAL');
   const rr=l.prepare(r,caller);assert.equal(rr.action,'query-original');assert.equal(rr.receipt,null);
   assert.equal(l.snapshot().requests.length,1);
 }finally{db.close();}
});
test('D21-U05 actual changed paths and pre-integration dependencies gate dispatch',()=>{
 const {db,l}=fixture();try{
   accept(l,raw('first'));accept(l,raw('second','peer',{dependencies:['first'],inputs:[{ref:'spec.md',version:config.specDigest},{ref:'ticket:first',version:'pending'}]}));
   reject(()=>l.prepare(raw('forged','peer',{dependencies:['first'],inputs:[{ref:'spec.md',version:config.specDigest},{ref:'first',version:sig(1)}]}),caller),'E_INPUT_VERSION');
   l.enqueue('peer','child-second','author','second');assert.equal(l.admit('child-second'),false);
   l.enqueue('maker','child-first','author','first');assert.ok(l.admit('child-first'));
   reject(()=>l.submitCommit('first',sig(1),{changedPaths:['repair/other.py']}),'E_SCOPE');
   l.release('child-first',proof);l.submitCommit('first',sig(1),{changedPaths:['repair/first.py']});
   assert.equal(l.admit('child-second'),false);review(l,'first',sig(1),'PASS');
   assert.equal(l.admit('child-second'),false);
   l.markIntegrated('first',sig(1),sig(101));assert.ok(l.ready('second').ready);assert.ok(l.admit('child-second'));
   assert.equal(l.readTicket('second').startInputs['ticket:first'],sig(1));
 }finally{db.close();}
});
test('D21-U06 stable member FIFO, cross-instance overlap, duplicate admit idempotency and drain required',()=>{
 const {db,l}=fixture();try{
   accept(l,raw('first'));accept(l,raw('second'));accept(l,raw('third','peer'));
   const q1=l.enqueue('maker','child-first','author','first');const q2=l.enqueue('maker','child-second','author','second');l.enqueue('peer','child-third','author','third');
   assert.ok(q1.ordinal<q2.ordinal);assert.equal(l.admit('child-second'),false);assert.ok(l.admit('child-first'));assert.ok(l.admit('child-first'));
   assert.ok(l.admit('child-third'));assert.equal(l.admit('child-second'),false);
   reject(()=>l.release('child-first',{drained:true,processStopped:false}),'E_LEASE');
   l.release('child-first',proof);assert.ok(l.admit('child-second'));
   assert.equal(l.snapshot().queue.filter(q=>q.state==='active'&&q.member_id==='maker').length,1);
 }finally{db.close();}
});
test('D21-U07 true SQLite reopen preserves paused state, queue order and unknown member lease',()=>{
 const dir=mkdtempSync(join(tmpdir(),'d21-persistent-unit-')),path=join(dir,'ledger.sqlite');let db;
 try{
   db=new DB(path);let l=new D21Ledger(db,config);
   accept(l,raw('first'));accept(l,raw('second'));accept(l,raw('third','peer'));
   l.enqueue('maker','child-first','author','first');l.enqueue('maker','child-second','author','second');l.enqueue('peer','child-third','author','third');
   assert.ok(l.admit('child-first'));assert.ok(l.admit('child-third'));l.release('child-third',proof);l.submitCommit('third',sig(3));
   l.enqueue('checker-2','review-third','reviewer','third');
   l.pause('before reopen');l.markUnknown('child-first');const prior=l.snapshot().queue;db.close();db=new DB(path);l=new D21Ledger(db);
   assert.deepEqual(l.snapshot().queue,prior);assert.equal(l.state().paused,1);assert.equal(l.admit('child-second'),false);assert.equal(l.admit('review-third'),false);
   l.continue();assert.equal(l.admit('child-second'),false);assert.ok(l.admit('review-third'));reject(()=>l.release('child-first',{drained:true}),'E_LEASE');
   l.release('child-first',proof);assert.ok(l.admit('child-second'));assert.equal(l.snapshot().queue.length,4);
 }finally{db?.close();rmSync(dir,{recursive:true,force:true});}
});
test('D21-U08 real review contract current SHA, old version expired, original author requeues, duplicates not counted',()=>{
 const {db,l}=fixture();try{
   accept(l,raw('first'));let a=write(l,'first',sig(1));
   reject(()=>review(l,'first',sig(1),'PASS','wrong','checker-2'),'E_REVIEW_REQUIRED');
   reject(()=>review(l,'first',sig(2),'PASS','wrong-sha'),'E_STALE_VERSION');
   const rr=review(l,'first',sig(1),'FAIL','first-review');
   assert.equal(rr.state,'rework');assert.equal(rr.failCount,1);
   const duplicate=review(l,'first',sig(1),'FAIL','first-review');assert.equal(duplicate.duplicate,true);assert.equal(duplicate.failCount,1);
   reject(()=>review(l,'first',sig(1),'FAIL','another-receipt'),'E_STALE_VERSION');
   let b=write(l,'first',sig(2),'rework');assert.ok(b.queue.ordinal>a.queue.ordinal);assert.equal(a.queue.task_id,b.queue.task_id);
   assert.equal(l.snapshot().reviews[0].state,'expired');
   reject(()=>review(l,'first',sig(1),'PASS','old-pass'),'E_STALE_VERSION');
   assert.equal(review(l,'first',sig(2),'PASS','new-pass').state,'passed');l.markIntegrated('first',sig(2));assert.ok(l.canDeliver().ready);
 }finally{db.close();}
});
test('D21-U09 four distinct explicit FAILs, no fifth auto rework; unknown/duplicate not counted',()=>{
 const {db,l}=fixture();try{
   accept(l,raw('first'));
   for(let n=1;n<=4;n++){
     write(l,'first',sig(n),n===1?'author':'rework');
     reject(()=>review(l,'first',sig(n),'UNKNOWN','unknown-'+n),'E_REVIEW_REQUIRED');
     const r=review(l,'first',sig(n),'FAIL','fail-'+n);assert.equal(r.failCount,n);assert.equal(r.state,n===4?'fault':'rework');
     assert.equal(review(l,'first',sig(n),'FAIL','fail-'+n).failCount,n);
   }
   l.enqueue('maker','child-first','rework','first');assert.equal(l.admit('child-first'),false);
   reject(()=>l.submitCommit('first',sig(5)),'E_FAULT');
   assert.equal(l.snapshot().versions.length,4);assert.equal(l.snapshot().reviews.length,4);assert.equal(l.snapshot().events.filter(e=>e.kind==='execution-fault').length,1);
   assert.equal(l.canDeliver().ready,false);
 }finally{db.close();}
});
test('D21-U10 upstream real review invalidates downstream current evidence; unrelated integrated ticket retained',()=>{
 const {db,l}=fixture();try{
   accept(l,raw('up'));write(l,'up',sig(1));pass(l,'up',sig(1));
   accept(l,raw('down','peer',{dependencies:['up'],inputs:[{ref:'spec.md',version:config.specDigest},{ref:'ticket:up',version:sig(1)}]}));write(l,'down',sig(2));pass(l,'down',sig(2));
   accept(l,raw('independent'));write(l,'independent',sig(3));pass(l,'independent',sig(3));
   assert.ok(l.canDeliver().ready);
   const stale=l.requestReReview('up','explicit changed acceptance evidence');assert.deepEqual(stale,['down']);
   assert.equal(l.readTicket('down').state,'stale');assert.equal(l.readTicket('independent').state,'integrated');assert.equal(l.canDeliver().ready,false);
   assert.equal(review(l,'up',sig(1),'FAIL','actual-rereview').state,'rework');
   write(l,'up',sig(4),'rework');pass(l,'up',sig(4));assert.ok(l.ready('down').ready);
   write(l,'down',sig(5),'rework');assert.equal(l.readTicket('down').startInputs['ticket:up'],sig(4));pass(l,'down',sig(5));
   assert.equal(l.snapshot().reviews.filter(x=>x.ticket==='down'&&x.state==='expired').length,1);
   assert.equal(l.snapshot().reviews.filter(x=>x.ticket==='independent'&&x.state==='current').length,1);
   assert.ok(l.canDeliver().ready);
 }finally{db.close();}
});
test('D21-U11 current integration oracle gate blocks old PASS and changed integration SHA',()=>{
 const {db,l}=fixture();try{
   accept(l,raw('first'));write(l,'first',sig(1));pass(l,'first',sig(1));
   assert.equal(l.canDeliver({oracle:true,integrationSha:sig(10)}).ready,false);
   l.recordOracle(sig(10),{pass:true,ac:29});assert.equal(l.canDeliver({oracle:true,integrationSha:sig(10)}).ready,true);
   assert.equal(l.canDeliver({oracle:true,integrationSha:sig(11)}).ready,false);
   l.requestReReview('first','actual followup review');assert.equal(l.canDeliver({oracle:true,integrationSha:sig(10)}).ready,false);
   assert.equal(l.snapshot().oracle,null);
 }finally{db.close();}
});
test('D21-U12 duplicate output ownership and same stable profile name reconfiguration denied',()=>{
 const {db,l}=fixture();try{
   accept(l,raw('first','maker',{outputs:['repair/mod']}));reject(()=>l.prepare(raw('second','peer',{outputs:['repair/mod/sub.py']}),caller),'E_OUTPUT_CONFLICT');
   assert.equal(l.snapshot().requests.length,1);
   reject(()=>new D21Ledger(db,{...config,members:config.members.map(x=>x.profileId==='maker'?{...x,reviewer:'checker-2'}:x)}),'E_CONFIG');
 }finally{db.close();}
});

test('D21-U13 FIFO skips older ineligible dependency, then resumes its stable ordinal',()=>{
 const {db,l}=fixture();try{
   accept(l,raw('up','peer'));accept(l,raw('blocked','maker',{dependencies:['up'],inputs:[{ref:'spec.md',version:config.specDigest},{ref:'up',version:'pending'}]}));
   accept(l,raw('independent'));
   const old=l.enqueue('maker','child-blocked','author','blocked');const next=l.enqueue('maker','child-independent','author','independent');
   assert.ok(old.ordinal<next.ordinal);assert.equal(l.admit('child-blocked'),false);assert.ok(l.admit('child-independent'));
   l.release('child-independent',proof);l.submitCommit('independent',sig(3));assert.equal(l.admit('child-blocked'),false);
   write(l,'up',sig(1));pass(l,'up',sig(1));assert.ok(l.admit('child-blocked'));assert.equal(l.queueRow('child-blocked').ordinal,old.ordinal);
 }finally{db.close();}
});
test('D21-U14 explicit interrupted original resume uses fresh key and original task with a new queue ordinal',()=>{
 const {db,l}=fixture();try{
   accept(l,raw('first'));accept(l,raw('second'));
   let q=l.enqueue('maker','child-first','author','first');l.enqueue('maker','child-second','author','second');assert.ok(l.admit('child-first'));
   l.markUnknown('child-first');l.pause();
   const a={operatorConfirmed:true,newInputKey:'resume-input-2',oldInputKey:'original-input-1',oldTurnId:'old-turn',operatorEventId:'confirmed-operator-event'};
   reject(()=>l.resumeInterrupted('first',a),'E_RECOVERY');l.release('child-first',proof);
   reject(()=>l.resumeInterrupted('first',{...a,operatorConfirmed:false}),'E_RECOVERY');
   reject(()=>l.resumeInterrupted('first',{...a,newInputKey:a.oldInputKey}),'E_RECOVERY');
   let next=l.resumeInterrupted('first',a);assert.equal(next.taskId,'child-first');assert.equal(next.replayedOriginal,false);assert.ok(next.queueOrdinal>q.ordinal);
   assert.ok(l.resumeInterrupted('first',a).duplicate);assert.equal(l.snapshot().interruptions.length,1);
   assert.equal(l.admit('child-first'),false);l.continue();assert.equal(l.admit('child-first'),false);assert.ok(l.admit('child-second'));
   l.release('child-second',proof);assert.ok(l.admit('child-first'));assert.equal(l.snapshot().requests.length,2);
 }finally{db.close();}
});
