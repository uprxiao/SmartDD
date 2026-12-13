const workRoot='[data-testid="bot-group"]';
const titleSelector=workRoot+' .wy-bot-detail-head h2';
const statusSelector=workRoot+' .wy-bot-detail-head .wy-bot-status';
const requirement='[data-testid="bot-requirement-card"]';
const groupMessages='[data-testid="bot-group-messages"]';
const names={project:'A010 Team A',other:'A010 Team B'};
const reason='A010 仅暂停 W1 的独立宿主决策。';
const confirmation='取消此未受理 Work？原需求和历史会保留。';
const workRecords=[W1,W2,W3,WB];
const snapRows=()=>Promise.all(workRecords.map(exactRow));

async function goTeam(w){
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(w.projectId)+'] [data-testid="sidebar-project-team"]'});
 await textAt(workRoot+' h1',names[w.projectId]);
}
async function chooseWork(w,expected=w.state){
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:w.title});
 await until(()=>obs((s,wanted,id)=>{
   const h=document.querySelector(s),active=document.querySelector('.wy-bot-work-list button[data-active="true"] strong');
   return h?.textContent?.trim()===wanted&&active?.textContent?.trim()===wanted&&h.parentElement.innerText.includes(id.slice(0,12));
 },titleSelector,w.title,w.id),Boolean,'visible exact Work '+w.title);
 const row=await exactRow(w);
 assert.equal(row.id,w.id);assert.equal(row.projectId,w.projectId);assert.equal(row.teamId,w.teamId);
 assert.equal(row.requirement.id,w.requirementId);assert.equal(row.requirement.digest,w.requirementDigest);
 assert.equal(row.run?.id??null,w.runId);assert.equal(row.state,expected);
 return row;
}
async function oneMessage(w){
 const body=await until(()=>obs(s=>{
   const card=document.querySelector(s),items=[...(card?.querySelectorAll('article.wy-bot-real-message .wy-bot-message-text')??[])].map(e=>e.innerText.trim());
   return {heading:card?.querySelector('h3')?.textContent,items};
 },groupMessages),v=>v.heading==='当前 Work 消息'&&v.items.includes(w.text),'actual scoped Work messages '+w.title);
 assert.deepEqual(body.items,[w.text]);
 assert.deepEqual((await readOnly('botGroup.list',{...listScope(w),workId:w.id})).items,[w.message]);
 return body;
}
async function viewStatus(state){
 return until(()=>obs(s=>{
  const x=document.querySelector(s);return {state:x?.dataset.state,text:x?.innerText};
 },statusSelector),x=>x.state===state,'Actual displayed Work status '+state);
}
async function pauseOnlyW1(before){
 assert.equal(before.id,W1.id);
 if(before.run.state!=='awaiting-continue'){
  step('Pause not attempted: original Work is not in awaiting-continue',{state:before.run.state,expected:'awaiting-continue'});
  return false;
 }
 await chooseWork(W1);
 const current=await viewStatus('awaiting-continue');
 await click({selector:workRoot+' .wy-bot-detail-head button[aria-label="工作信息"]'});
 const field={selector:workRoot+' .wy-bot-work-detail input',label:'控制原因（真实宿主决策）'};
 await click(field);
 const active=()=>obs(label=>{
  const a=document.activeElement;
  return a instanceof HTMLInputElement&&a.closest('label')?.querySelector(':scope > span')?.textContent===label?a.value:null;
 },field.label);
 assert.equal(await active(),'');
 await input('insertText',{text:reason});
 assert.equal(await active(),reason);
 result.input.push({pid:owner.pid,method:'insertText',label:field.label,reason});save();
 await screenshot('01-w1-awaiting-before-explicit-pause');
 await btn('暂停',workRoot+' .wy-bot-work-detail button');
 const after=await until(()=>exactRow(W1),x=>x.run?.state==='paused','Only W1 durable transition to paused');
 assert.deepEqual(after,{...before,run:{...before.run,state:'paused',version:before.run.version+1}});
 await viewStatus('paused');
 const msg=await oneMessage(W1);await screenshot('02-w1-explicit-pause');
 step('A010 step3 real W1 pause while awaiting continue creates distinct updated version and state',{original:current,workId:W1.id,runId:before.run.id,before:before.run,after:after.run,msg});
 return true;
}
async function confirmOriginalDraft(){
 const box=await chooseWork(W3);assert.equal(box.run,null);assert.equal(box.confirmation,null);
 await viewStatus('draft');await oneMessage(W3);
 await screenshot('03-w3-before-original-confirm');
 await guard();await app.cdp('Page.enable');
 const ownPage=target,ownPid=owner.pid;
 let received=false, unsubscribe, timeout;
 const submitted=new Promise((resolve,reject)=>{
  timeout=setTimeout(()=>reject(Error('No matching JS confirmation event from this owned target')),8000);
  unsubscribe=app.onCDP('Page.javascriptDialogOpening',async event=>{
   if(received)return;
   received=true;
   clearTimeout(timeout);
   const payload={event,target:ownPage,pid:ownPid};
   result.dialog=payload;save();
   try{
    assert.equal(event.type,'confirm');assert.equal(event.message,confirmation);
    assert.equal(event.url,trusted);
    assert.equal(target,ownPage);assert.equal(owner.pid,ownPid);
    await guard();
    await app.cdp('Page.handleJavaScriptDialog',{accept:true});
    payload.accepted=true;save();
    resolve(payload);
   }catch(e){payload.error=String(e);save();reject(e);}
  });
 });
 try{
  await Promise.all([btn('取消工作',requirement+' button'),submitted]);
 }finally{clearTimeout(timeout);unsubscribe?.();}
 const after=await until(()=>exactRow(W3),x=>x.state==='cancelled','W3 cancellation must persist');
 assert.deepEqual(after,{...box,state:'cancelled'});
 await viewStatus('cancelled');
 await oneMessage(W3);
 const launch=await readOnly('botWorks.launchHistory',workScope(W3));assert.deepEqual(launch,[]);
 await screenshot('04-w3-cancelled-retains-original-demand-and-message');
 step('A010 step3 real W3 cancelled on its exact scoped browser dialog and original Work', {before:box,after,dialog:result.dialog,launch});
 return after;
}
async function cancelledHistory(){
 await goTeam(W3);
 await chooseWork(W3,'cancelled');
 await viewStatus('cancelled');
 await textAt(requirement,'需求确认稿 · V1');
 await textAt(requirement,W3.title);
 await textAt(requirement,W3.requirementDigest.slice(0,14));
 await btn('历史',requirement+' button');
 const original=await until(()=>obs(s=>{
  const card=document.querySelector(s),sel=card?.querySelector('label:has(> select) select');
  return sel?{selected:sel.selectedOptions[0]?.textContent,edit:[...card.querySelectorAll('button')].some(x=>['修改需求','取消工作','确认此需求版本'].includes(x.textContent.trim()))}:null;
 },requirement),v=>v?.selected==='当前 V1','cancelled exact read-only demand history selector');
 assert.equal(original.edit,false);
 const history=await readOnly('botWorks.requirementHistory',workScope(W3));
 assert.equal(history.length,1);assert.equal(history[0].id,W3.requirementId);assert.equal(history[0].digest,W3.requirementDigest);
 assert.deepEqual(await readOnly('botWorks.launchHistory',workScope(W3)),[]);
 const msg=await oneMessage(W3);await screenshot('05-cold-w3-original-cancelled-and-v1-history');
 step('Cold process reads original cancelled W3 exact historical revision, body and its one group message',{history,original,msg});
}
function checkClosed(after,paused){
 const {bot_works:_,bot_work_decisions:__,...untouched}=after.protected;
 const {bot_works:___,bot_work_decisions:____,...baseline}=preflight.protected;
 assert.deepEqual(untouched,baseline);
 assert.deepEqual(after.markers,preflight.markers);
 assert.deepEqual(after.workRows,preflight.workRows.map(row=>row.id===W3.id?{...row,state:'cancelled'}:row));
 assert.deepEqual(after.decisionRows.slice(0,preflight.decisionRows.length),preflight.decisionRows);
 const decisions=after.decisionRows.slice(preflight.decisionRows.length);
 assert.equal(decisions.length,paused?1:0);
 if(paused){
  const [d]=decisions,k=JSON.parse(d.input_json),r=JSON.parse(d.receipt_json);
  assert.equal(d.work_run_id,W1.runId);assert.equal(d.action,'pause');
  assert.equal(k.workId,W1.id);assert.equal(k.workRunId,W1.runId);assert.equal(k.clientRequestId,d.request_key);
  assert.equal(r.id,d.id);assert.equal(r.state,'paused');assert.equal(r.reason,reason);assert.equal(r.pendingDrain,false);
  const original=preflight.runs.find(x=>x.id===W1.runId);
  assert.equal(r.version,original.version+2);assert.equal(k.expectedVersion,original.version+1);
 }
 assert.deepEqual(after.runs,preflight.runs.map(r=>r.state!=='running'?r:{...r,state:paused&&r.id===W1.runId?'paused':'awaiting-continue',version:r.version+(paused&&r.id===W1.runId?2:1)}));
 assert.equal(after.runs.some(x=>x.work_id===W3.id),false);
 assert.deepEqual(after.events.slice(0,preflight.events.length),preflight.events);
 const additions=after.events.slice(preflight.events.length);
 const startup=additions.filter(x=>x.kind==='work-waits-explicit-continue');
 const cancel=additions.filter(x=>x.kind==='draft-cancelled');
 const pauseEvents=additions.filter(x=>x.kind==='work-user-decision');
 assert.equal(startup.length,preflight.runs.filter(r=>r.state==='running').length);
 assert(startup.every(x=>x.authority==='host'&&x.causation_id==='restart:'+x.work_run_id));
 assert.equal(cancel.length,1);assert.equal(cancel[0].work_id,W3.id);assert.equal(cancel[0].work_run_id,null);
 assert.equal(cancel[0].authority,'local-user');assert.equal(cancel[0].causation_id,W3.requirementId);
 assert.deepEqual(JSON.parse(cancel[0].payload_json),{revisionId:W3.requirementId});
 assert.equal(pauseEvents.length,paused?1:0);
 if(paused){
  assert.equal(pauseEvents[0].authority,'local-user');assert.equal(pauseEvents[0].work_id,W1.id);
  assert.equal(pauseEvents[0].work_run_id,W1.runId);assert.equal(pauseEvents[0].causation_id,decisions[0].id);
  assert.equal(JSON.parse(pauseEvents[0].payload_json).action,'pause');
 }
 assert.equal(additions.length,startup.length+cancel.length+pauseEvents.length);
 return {immutableTables:Object.keys(untouched),startup,cancel,pauseEvents,decisions};
}
save();
try{
 await start('original-user-control');
 const before=await snapRows();
 await goTeam(W1);
 const paused=await pauseOnlyW1(before[0]);
 const afterPause=await snapRows();
 assert.deepEqual(afterPause.slice(1),before.slice(1));
 const canceled=await confirmOriginalDraft();
 const after=await snapRows();
 assert.deepEqual(after,[afterPause[0],before[1],canceled,before[3]]);
 await goTeam(WB);await chooseWork(WB);await oneMessage(WB);
 await stop();
 const separated=inspect(),first=checkClosed(separated,paused);saveJSON('closed-first',separated);
 step('Closed first test process, only W3 Cancel and authorized W1 Pause after automatic recovery',first);
 await start('cold-read-unchanged-cancel-and-pause');
 assert.notEqual(result.sessions[0].owner.pid,result.sessions[1].owner.pid);
 assert.notEqual(result.sessions[0].owner.startedAt,result.sessions[1].owner.startedAt);
 await cancelledHistory();
 const actual=await snapRows();assert.deepEqual(actual,after);
 if(paused){await chooseWork(W1);await viewStatus('paused');await screenshot('06-cold-w1-same-explicit-pause');}
 await stop();
 const cold=inspect();checkClosed(cold,paused);assert.deepEqual(cold,separated);saveJSON('closed-cold',cold);
 result.status='passed-observed-partial-e';
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot('failure');}catch(e){result.screenshotError=String(e);}
 throw error;
}finally{
 if(app)try{await stop();}catch(e){result.cleanupError=String(e);process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
