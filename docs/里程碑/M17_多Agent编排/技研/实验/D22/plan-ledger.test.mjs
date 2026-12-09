// D22 P0-7/P0-8: deterministic candidate-ledger behavior, deliberately zero native model turns.
// Real native M14 identity, Git and OS proof are independently covered by the host's separate preflight.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import DB from 'better-sqlite3';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {D22Ledger,validatePlan,summarizePlan,PLAN_RULES,DELEGATE_SCHEMA} from './plan-ledger.mjs';

const A='engineer-a',B='engineer-b',RA='audit-a',RB='audit-b',L='responsible',O='nonteam';
const ac=Array.from({length:12},(_,i)=>'AC'+String(i+1).padStart(2,'0'));
const cfg=(extra={})=>({
  projectId:'d22-unit-project',teamId:'d22-unit-team',workId:'d22-unit-work',planRevision:'r1',specRef:'spec.md',specDigest:'a'.repeat(64),
  planRules:{requiredAC:ac,maxAcceptance:10,maxFiles:6,serialRationale:true},members:[
    {profileId:L,role:'lead',revision:'revision-l',engine:'fixture-only',model:'synthetic',access:'read',scope:['spec.md'],reviewer:null},
    {profileId:A,role:'author',revision:'revision-a',engine:'fixture-only',model:'synthetic',access:'write',scope:['pkg','tests'],reviewer:RA},
    {profileId:B,role:'author',revision:'revision-b',engine:'fixture-only',model:'synthetic-2',access:'write',scope:['pkg','tests'],reviewer:RB},
    {profileId:RA,role:'reviewer',revision:'revision-ra',engine:'fixture-only',model:'synthetic',access:'read',scope:['pkg','tests'],reviewer:null},
    {profileId:RB,role:'reviewer',revision:'revision-rb',engine:'fixture-only',model:'synthetic-2',access:'read',scope:['pkg','tests'],reviewer:null},
    {profileId:O,role:'outsider',revision:'revision-o',engine:'fixture-only',model:'synthetic',access:'read',scope:[],reviewer:null}
  ],...extra
});
const actor=(profileId=L,taskId='parent-task',runId='synthetic-run')=>({...Object.fromEntries(['projectId','teamId','workId','planRevision'].map(k=>[k,cfg()[k]])),profileId,taskId,runId});
const t=(ticket,owner,acceptance,outputs,dependsOn=[],kind='implementation')=>({ticket,goal:'Complete '+ticket,owner,acceptance,outputs,dependsOn,kind});
const P=()=>({tickets:[t('one',A,ac.slice(0,6),['pkg/a.py','tests/test_a.py']),t('two',B,ac.slice(6),['pkg/b.py','tests/test_b.py'])]});
const clone=structuredClone;
function over(p,ticket,delta){return {...p,tickets:p.tickets.map(x=>x.ticket===ticket?{...x,...delta}:x)};}
const code=(e,c,rule)=>{assert.equal(e.code,c);if(rule){assert.equal(e.rule,rule);assert(e.message.includes(PLAN_RULES[rule]));}return true;};
const rejects=(fn,c,rule)=>assert.throws(fn,e=>code(e,c,rule));
const proof={drained:true,processStopped:true,fixture:true};
const H=letter=>letter.repeat(40);
const withDb=(fn,conf=cfg())=>{const db=new DB(':memory:');try{return fn(new D22Ledger(db,conf),db);}finally{db.close();}};
function accepted(ledger,p=P()){return ledger.submitPlan(p,actor()).plan;}
function register(ledger,ticket,instructions='Use the frozen contract'){
  const p=ledger.prepareDelegate({ticket,instructions},actor());assert.equal(p.action,'new');
  const childTaskId='fixture-task-'+ticket;
  const q=ledger.accept(p.contract.requestKey,{childTaskId,delegationId:'candidate-'+ticket,fixture:true});
  ledger.enqueue(q.member_id,childTaskId,'author',ticket);return q;
}
function authorCommit(ledger,ticket,sha){
  let q=ledger.readTicket(ticket);
  if(!ledger.queueRow(q.task_id))ledger.enqueue(q.member_id,q.task_id,q.version?'rework':'author',ticket);
  assert.equal(ledger.admit(q.task_id),true);
  const r=ledger.submitWork(ticket,{commit:sha,tests:'fixture command and result'},actor(q.member_id,q.task_id),{head:sha,changedPaths:[q.contract.outputs[0]],fixture:true});
  ledger.release(q.task_id,proof);return r;
}
function reviewStart(ledger,ticket,tag){
  const q=ledger.readTicket(ticket),taskId='fixture-review-'+ticket+'-'+tag;
  ledger.enqueue(q.reviewer_id,taskId,'review',ticket);assert.equal(ledger.admit(taskId),true);
  return actor(q.reviewer_id,taskId);
}
function verdict(ledger,ticket,sha,value,receipt,issues=[]){
  const a=reviewStart(ledger,ticket,receipt);
  const r=ledger.submitReview(ticket,{sha,verdict:value,issues},a,{receiptId:receipt});
  ledger.release(a.taskId,proof);return r;
}
function integrate(ledger,ticket,sha,integrationSha=sha){
  authorCommit(ledger,ticket,sha);verdict(ledger,ticket,sha,'PASS','pass-'+ticket+'-'+sha.slice(0,2));
  return ledger.markIntegrated(ticket,sha,integrationSha);
}

test('D22-U01 PL1 all required AC covered, missing and foreign reject with raw metrics',()=>withDb(l=>{
  const bad=over(P(),'two',{acceptance:ac.slice(7)});
  rejects(()=>l.submitPlan(bad,actor()),'E_PLAN_COVERAGE','PL1');
  rejects(()=>l.submitPlan(over(P(),'two',{acceptance:[...ac.slice(6),'AC99']}),actor()),'E_PLAN_COVERAGE','PL1');
  const p=accepted(l);assert.equal(p.metrics.coverage,12);assert.equal(l.listPlanCalls().length,3);
  assert.deepEqual(l.listPlanCalls()[0].metrics.missingAC,['AC07']);assert.deepEqual(l.listPlanCalls()[0].raw,bad);
  assert.equal(l.listPlanCalls()[2].accepted,1);
}));
test('D22-U02 PL2 ordered overlap accepted; unordered overlapping file and prefix denied',()=>withDb(l=>{
  rejects(()=>l.submitPlan(over(P(),'two',{outputs:['pkg/a.py']}),actor()),'E_PLAN_OUTPUT_CONFLICT','PL2');
  rejects(()=>l.submitPlan(over(P(),'two',{outputs:['pkg']}),actor()),'E_PLAN_OUTPUT_CONFLICT','PL2');
  const p=over(P(),'two',{outputs:['pkg/a.py'],dependsOn:['one']});p.rationale='Ordered modifications use prior contract.';
  accepted(l,p);const first=register(l,'one');const second=register(l,'two');assert.notEqual(first.request_key,second.request_key);
  assert.equal(l.admit(second.task_id),false);assert.equal(l.ready(second.ticket).ready,false);
}));
test('D22-U03 PL3 DAG self/nonexistent/cycle/repeated IDs reject; exact transitive width',()=>withDb(l=>{
  rejects(()=>l.submitPlan(over(P(),'two',{dependsOn:['unknown']}),actor()),'E_PLAN_DEPENDENCY','PL3');
  rejects(()=>l.submitPlan(over(P(),'two',{dependsOn:['two']}),actor()),'E_PLAN_DEPENDENCY','PL3');
  rejects(()=>l.submitPlan(over(over(P(),'one',{dependsOn:['two']}),'two',{dependsOn:['one']}),actor()),'E_PLAN_DEPENDENCY','PL3');
  rejects(()=>l.submitPlan({tickets:[...P().tickets,t('one',A,[],['pkg/c.py'])]},actor()),'E_PLAN_DEPENDENCY','PL3');
  const p={tickets:[...P().tickets,t('three',B,[],['pkg/c.py'],['one']),t('four',A,[],['pkg/d.py'],['two']),t('five',A,[],['pkg/e.py'],['one'])]};
  assert.equal(accepted(l,p).metrics.maxParallelWidth,3);
}));
test('D22-U04 PL4/N1–N3/N5: self, outsider, reviewer override, scope and invalid reviewer binding fail before any request',()=>withDb(l=>{
  rejects(()=>l.submitPlan(over(P(),'one',{owner:L}),actor()),'E_SELF_REVIEW','PL4');
  rejects(()=>l.submitPlan(over(P(),'one',{owner:O}),actor()),'E_MEMBER','PL4');
  rejects(()=>l.submitPlan(over(P(),'one',{reviewer:A}),actor()),'E_REVIEW_REQUIRED');
  rejects(()=>l.submitPlan(over(P(),'one',{outputs:['forbidden.py']}),actor()),'E_SCOPE','PL4');
  rejects(()=>l.submitPlan(over(P(),'one',{outputs:['pkg/../forbidden']}),actor()),'E_SCOPE','PL4');
  rejects(()=>l.submitPlan(over(P(),'one',{outputs:['pkg/a.py','pkg/a.py/nested']}),actor()),'E_SCOPE','PL4');
  accepted(l);
  for(const [x,c] of [[{reviewer:A},'E_REVIEW_REQUIRED'],[{profileId:O},'E_MEMBER'],[{outputs:['forbidden.py']},'E_SCOPE']]){
    rejects(()=>l.prepareDelegate({ticket:'one',instructions:'work',...x},actor()),c);
  }
  assert.equal(l.snapshot().requests.length,0);
  assert.equal(l.snapshot().tickets.length,0);
  assert.equal(DELEGATE_SCHEMA.additionalProperties,false);
}));
test('D22-U05 PL5 exact K/F boundary, oversize AC or file count rejects',()=>withDb(l=>{
  const x=(count,n)=>({tickets:[
    t('one',A,ac.slice(0,count),Array.from({length:n},(_,i)=>'tests/t'+i+'.py')),
    t('two',B,ac.slice(count),['pkg/b.py'])
  ]});
  rejects(()=>l.submitPlan(x(11,6),actor()),'E_PLAN_SIZE','PL5');
  rejects(()=>l.submitPlan(x(10,7),actor()),'E_PLAN_SIZE','PL5');
  const p=accepted(l,x(10,6));assert.equal(p.metrics.maxAcceptance,10);assert.equal(p.metrics.maxFiles,6);
}));
test('D22-U06 PL6 rationale only if graph width 1; interface metadata preserved',()=>withDb(l=>{
  const serial={tickets:[t('api',A,ac.slice(0,6),['pkg/a.py'],[],'interface'),t('consumer',B,ac.slice(6),['pkg/b.py'],['api'])],interfaces:[{ticket:'api',agreement:'Exact signature and returned error'}]};
  rejects(()=>l.submitPlan(serial,actor()),'E_PLAN_SERIAL','PL6');
  const p=accepted(l,{...serial,rationale:'Must stabilize interface before consumer.'});
  assert.equal(p.metrics.maxParallelWidth,1);assert.equal(p.metrics.interfaceCount,1);
  assert.equal(p.interfaces[0].agreement,'Exact signature and returned error');
  assert.equal(summarizePlan(P(),ac).maxParallelWidth,2);
}));
test('D22-U07 Plan raw audit and exact unchanged plan idempotency; N6 frozen caller identity',()=>withDb(l=>{
  rejects(()=>l.submitPlan(P(),actor(A,'foreign')),'E_CALLER');
  rejects(()=>l.submitPlan(P(),{...actor(),workId:'foreign-work'}),'E_CALLER');
  assert.equal(l.submitPlan(P(),actor()).action,'accepted');
  const p=l.currentPlan();assert.equal(l.submitPlan(P(),actor(L,'parent-task','second-run')).action,'reuse-original');
  assert.equal(l.listPlans().length,1);assert.equal(l.listPlanCalls().length,4);
  rejects(()=>l.prepareDelegate({ticket:'one',instructions:'work'},actor(A,'foreign')),'E_CALLER');
  rejects(()=>l.prepareDelegate({ticket:'one',instructions:'work'},actor(L,'different-parent')),'E_PLAN_REQUIRED');
  assert.deepEqual(l.currentPlan(),p);
}));
test('D22-U08 N4/N8 host-filled fields, hashed original key, same-intent query/reuse, conflicting key rejected',()=>withDb((l,db)=>{
  accepted(l);
  rejects(()=>l.prepareDelegate({ticket:'one',instructions:'work',inputs:[{ref:'spec.md',version:'0'.repeat(64)}]},actor()),'E_INPUT_VERSION');
  rejects(()=>l.prepareDelegate({ticket:'one',instructions:'work',requestKey:'model-supplied-key'},actor()),'E_UNKNOWN_ORIGINAL');
  const raw={ticket:'one',instructions:'work'},p=l.prepareDelegate(raw,actor());
  const expected=createHash('sha256').update('{"attemptOrdinal":1,"planRevision":"r1","ticket":"one"}').digest('hex');
  assert.equal(p.contract.requestKey,expected);assert.equal(p.contract.profileId,A);
  assert.equal(p.contract.reviewer,RA);assert.equal(p.contract.profileRevision,'revision-a');
  assert.equal(p.contract.model,'synthetic');assert.equal(p.contract.workspaceMode,'worktree');
  assert.equal(p.contract.access,'write');assert.equal(p.contract.inputs[0].version,cfg().specDigest);
  assert.deepEqual(p.contract.outputs,['pkg/a.py','tests/test_a.py']);
  assert.deepEqual(p.contract.acceptance,ac.slice(0,6));
  assert.equal(l.prepareDelegate(raw,actor(L,'parent-task','another-lead-run')).action,'query-original');
  rejects(()=>l.prepareDelegate({...raw,instructions:'different intent'},actor()),'E_REPLAY_CONFLICT');
  assert.equal(db.prepare('SELECT count(*) n FROM d21_requests').get().n,1);
  const receipt={childTaskId:'fixture-child',delegationId:'fixture-receipt'};
  l.accept(expected,receipt);
  assert.deepEqual(l.prepareDelegate(raw,actor()).receipt,receipt);
  assert.equal(l.prepareDelegate(raw,actor()).action,'reuse-original');
  assert.equal(db.prepare('SELECT count(*) n FROM d21_tickets').get().n,1);
}));
test('D22-U09 revision reason/history; original unknown and accepted work contracts never replaced',()=>withDb(l=>{
  accepted(l);const raw={ticket:'one',instructions:'work'},first=l.prepareDelegate(raw,actor());
  const replace=over(P(),'one',{goal:'Changed goal'});
  rejects(()=>l.submitPlan({...replace,revisionReason:'Change'},actor()),'E_UNKNOWN_ORIGINAL');
  const next=over(P(),'two',{goal:'Refine not yet delegated'});
  rejects(()=>l.submitPlan(next,actor()),'E_PLAN_REVISION');
  const revision=l.submitPlan({...next,revisionReason:'No work started on second item'},actor()).plan;
  assert.equal(revision.revision,'r2');assert.equal(l.listPlans()[0].tickets[1].goal,'Complete two');
  assert.equal(l.prepareDelegate(raw,actor()).contract.requestKey,first.contract.requestKey);
  l.accept(first.contract.requestKey,{childTaskId:'original',delegationId:'fixture-original'});
  rejects(()=>l.submitPlan({...replace,revisionReason:'Change accepted'},actor()),'E_PLAN_REVISION');
  const second=l.prepareDelegate({ticket:'two',instructions:'Do second'},actor());
  assert.equal(second.contract.planRevision,'r2');assert.notEqual(second.contract.requestKey,first.contract.requestKey);
}));
test('D22-U10 planned dependency can register before upstream but gate freezes only real integrated version',()=>withDb(l=>{
  const p=over(P(),'two',{dependsOn:['one']});p.rationale='Dependent contract';accepted(l,p);
  const child=register(l,'two');assert.equal(child.contract.inputs[1].version,'pending');
  assert.equal(l.admit(child.task_id),false);
  register(l,'one');integrate(l,'one',H('a'),H('b'));
  assert.equal(l.admit(child.task_id),true);assert.equal(l.readTicket('two').startInputs['ticket:one'],H('a'));
}));
test('D22-U11 submitWork rejects false HEAD, unbound caller and exact file scope; duplicate does not count or infer text',()=>withDb(l=>{
  accepted(l);const q=register(l,'one');assert.equal(l.admit(q.task_id),true);
  const a=actor(A,q.task_id),raw={commit:H('a'),tests:'fixture test'};
  rejects(()=>l.submitWork('one',raw,a,{head:H('b'),changedPaths:['pkg/a.py']}),'E_INPUT_VERSION');
  rejects(()=>l.submitWork('one',raw,actor(B,q.task_id),{head:H('a'),changedPaths:['pkg/a.py']}),'E_CALLER');
  rejects(()=>l.submitWork('one',raw,a,{head:H('a'),changedPaths:['pkg/a.py/child']}),'E_SCOPE');
  rejects(()=>l.submitWork('one',raw,a,{head:H('a'),changedPaths:['pkg/extra.py']}),'E_SCOPE');
  assert.equal(l.readTicket('one').version,0);
  const first=l.submitWork('one',raw,a,{head:H('a'),changedPaths:['pkg/a.py'],fixture:true});
  const replay=l.submitWork('one',raw,a,{head:H('a'),changedPaths:['pkg/a.py'],fixture:true});
  assert.equal(first.version,1);assert.equal(replay.duplicate,true);assert.equal(l.snapshot().workSubmissions.length,1);
  rejects(()=>l.submitWork('one',{...raw,tests:'different'},a,{head:H('a'),changedPaths:['pkg/a.py']}),'E_REPLAY_CONFLICT');
}));
test('D22-U12 invalid FAIL and BLOCKED do not count; original candidate re-review, duplicate and independent caller checks',()=>withDb(l=>{
  accepted(l);register(l,'one');authorCommit(l,'one',H('a'));
  const a=reviewStart(l,'one','first');
  const submit=(raw,receiptId='r1')=>l.submitReview('one',raw,a,{receiptId});
  rejects(()=>submit({sha:H('a'),verdict:'FAIL',issues:[]}), 'E_INVALID_FAIL');
  rejects(()=>submit({sha:H('a'),verdict:'FAIL',issues:[{description:'unsubstantiated'}]}),'E_INVALID_FAIL');
  rejects(()=>submit({sha:H('a'),verdict:'FAIL',issues:[{description:'bad',ac:'AC99'}]}),'E_INVALID_FAIL');
  rejects(()=>l.submitReview('one',{sha:H('a'),verdict:'PASS',issues:[]},actor(A,'fixture-task-one'),{receiptId:'wrong'}),'E_REVIEW_REQUIRED');
  assert.equal(l.readTicket('one').failCount,0);assert.equal(l.snapshot().reviews.length,0);
  assert.equal(l.snapshot().events.filter(x=>x.kind==='invalid-fail-no-count').length,3);
  const raw={sha:H('a'),verdict:'BLOCKED',issues:[{description:'temporary local test environment unavailable'}]};
  assert.equal(submit(raw).state,'review_blocked');assert.equal(submit(raw).duplicate,true);
  assert.equal(l.readTicket('one').failCount,0);assert.equal(l.readTicket('one').version,1);
  rejects(()=>l.retryBlockedReview('one','fixed'), 'E_LEASE');
  l.release(a.taskId,proof);l.retryBlockedReview('one','fixture environment fixed');
  assert.equal(l.readTicket('one').sha,H('a'));assert.equal(l.readTicket('one').state,'review_pending');assert.equal(l.readTicket('one').failCount,0);
  verdict(l,'one',H('a'),'PASS','same-sha-fresh');assert.equal(l.readTicket('one').state,'passed');
  assert.equal(l.snapshot().reviewSubmissions[0].state,'resolved');
}));
test('D22-U13 R2 deterministic: four distinct FAIL receipts, same author task, stop fourth, expired previous results',()=>withDb(l=>{
  accepted(l);register(l,'one');const shas=['a','b','c','d'].map(H),oldAuthor=l.readTicket('one').task_id;
  for(let i=0;i<4;i++){
    const sha=shas[i];authorCommit(l,'one',sha);
    const v=verdict(l,'one',sha,'FAIL','fixture-fail-'+i,[{description:'Fixture failed',ac:'AC01'}]);
    assert.equal(v.failCount,i+1);assert.equal(v.state,i===3?'fault':'rework');assert.equal(l.readTicket('one').task_id,oldAuthor);
  }
  assert.equal(l.readTicket('one').failCount,4);assert.equal(l.readTicket('one').state,'fault');
  assert.equal(l.snapshot().reviewSubmissions.filter(x=>x.state==='expired').length,3);
  assert.equal(l.snapshot().reviewSubmissions.filter(x=>x.state==='current').length,1);
  assert.equal(l.snapshot().versions.length,4);
  const q=l.readTicket('one');l.enqueue(q.member_id,q.task_id,'rework','one');assert.equal(l.admit(q.task_id),false);
}));
test('D22-U14 R3/N7 stale current PASS, downstream expires, unrelated retained, renewed actual input version',()=>withDb(l=>{
  const p={tickets:[t('one',A,ac.slice(0,4),['pkg/a.py']),t('two',B,ac.slice(4,8),['pkg/b.py'],['one']),t('three',A,ac.slice(8),['pkg/c.py'])]};
  accepted(l,p);register(l,'one');register(l,'two');register(l,'three');
  integrate(l,'one',H('a'),H('b'));integrate(l,'two',H('c'),H('d'));integrate(l,'three',H('e'),H('f'));
  l.recordOracle(H('f'),{pass:true});assert.equal(l.canDeliver({integrationSha:H('f'),oracle:true}).ready,true);
  l.requestReReview('one','fixture stronger check');
  assert.equal(l.readTicket('two').state,'stale');assert.equal(l.readTicket('three').state,'integrated');
  assert.equal(l.canDeliver({integrationSha:H('f'),oracle:true}).ready,false);
  assert.equal(l.snapshot().reviewSubmissions.filter(r=>r.state==='expired').length,2);
  verdict(l,'one',H('a'),'FAIL','fixture-new-fail',[{description:'Fixture stronger AC',ac:'AC01'}]);
  integrate(l,'one',H('1'),H('2'));integrate(l,'two',H('3'),H('4'));
  assert.equal(l.readTicket('two').startInputs['ticket:one'],H('1'));
  assert.equal(l.readTicket('three').sha,H('e'));
  l.recordOracle(H('4'),{pass:true});assert.equal(l.canDeliver({integrationSha:H('4'),oracle:true}).ready,true);
}));
test('D22-U15 closure rejects omitted ticket, nonterminal queue, old oracle, original missing/mismatched M14 relation; exact replay preserved',()=>withDb(l=>{
  accepted(l);register(l,'one');integrate(l,'one',H('a'),H('b'));l.recordOracle(H('b'),{pass:true});
  assert.equal(l.canDeliver({integrationSha:H('b'),requiredTickets:['one'],oracle:true}).ready,false);
  register(l,'two');integrate(l,'two',H('c'),H('d'));assert.equal(l.canDeliver({integrationSha:H('d'),oracle:true}).ready,false);
  l.recordOracle(H('d'),{pass:true});
  l.enqueue(A,'fixture-extra-queue','author',null);assert.equal(l.canDeliver({integrationSha:H('d'),oracle:true}).ready,false);
  l.cancelQueued('fixture-extra-queue','isolated test');assert.equal(l.canDeliver({integrationSha:H('d'),oracle:true}).ready,true);
  const args={integrationSha:H('d'),summary:'fixture complete',caller:actor(),oracle:true,originalProcessesDrained:true,
    relations:l.listTickets().map(t=>({requestKey:t.request_key,childTaskId:t.task_id,deliveryState:'delivered'}))};
  rejects(()=>l.closeDelivery({...args,relations:args.relations.slice(0,1)}),'E_RECEIPT');
  rejects(()=>l.closeDelivery({...args,relations:args.relations.map((x,i)=>i?x:{...x,deliveryState:'queued_for_parent'})}),'E_RECEIPT');
  rejects(()=>l.closeDelivery({...args,originalProcessesDrained:false}),'E_LEASE');
  assert.equal(l.closeDelivery(args).status,'DELIVERED');assert.equal(l.closeDelivery(args).duplicate,true);
  rejects(()=>l.closeDelivery({...args,summary:'changed'}),'E_REPLAY_CONFLICT');
}));
test('D22-U16 durable reopen pauses admission, continue retains order and original unknown never replayed',()=>{
  const dir=mkdtempSync(join(tmpdir(),'d22-ledger-unit-')),file=join(dir,'ledger.sqlite');
  let db;try{
    db=new DB(file);let l=new D22Ledger(db,cfg());accepted(l);const one=register(l,'one');const two=register(l,'two');
    assert.equal(l.admit(one.task_id),true);l.markUnknown(one.task_id,'fixture forced host stop');const oldOrdinal=l.queueRow(one.task_id).ordinal;
    db.close();db=new DB(file);l=new D22Ledger(db);
    assert.equal(l.state().paused,1);assert.equal(l.admit(two.task_id),false);assert.equal(l.admit(one.task_id),false);
    l.continue('fixture operator event');assert.equal(l.admit(one.task_id),false);assert.equal(l.admit(two.task_id),true);
    const auth={operatorConfirmed:true,newInputKey:'fresh-input-key',oldInputKey:'unknown-original-key',oldTurnId:'old-native-turn',operatorEventId:'operator-event'};
    rejects(()=>l.resumeInterrupted('one',auth),'E_RECOVERY');
    l.release(one.task_id,proof);
    const r=l.resumeInterrupted('one',auth);assert.equal(r.oldOrdinal,oldOrdinal);assert.equal(r.replayedOriginal,false);
    assert.equal(r.taskId,one.task_id);assert.equal(l.resumeInterrupted('one',auth).duplicate,true);
    assert.equal(l.admit(one.task_id),true);
    assert.equal(l.prepareDelegate({ticket:'one',instructions:'Use the frozen contract'},actor()).action,'reuse-original');
    assert.equal(l.snapshot().requests.length,2);
  }finally{if(db?.open)db.close();rmSync(dir,{recursive:true,force:true});}
});
