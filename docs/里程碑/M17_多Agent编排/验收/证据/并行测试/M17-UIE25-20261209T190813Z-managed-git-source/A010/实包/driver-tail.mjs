const tabs='nav[aria-label="团队工作四页签"] button[role=tab]';
const taskTitle='[data-testid="bot-group"] .wy-bot-detail-head h2';
const groupMessages='[data-testid="bot-group-messages"]';
const names={project:'A010 Team A',other:'A010 Team B'};
const allMarkers=Object.values(scope).map(w=>w.text);
async function goTeam(w){
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(w.projectId)+'] [data-testid="sidebar-project-team"]'});
 await textAt('[data-testid="bot-group"] h1',names[w.projectId]);
 const rows=await until(()=>obs(()=>[...document.querySelectorAll('.wy-bot-work-list button.wy-bot-row-link strong')].map(x=>x.textContent)),xs=>xs.includes(w.title),'right project work list');
 for(const foreign of Object.values(scope).filter(x=>x.projectId!==w.projectId))assert(!rows.includes(foreign.title));
 return rows;
}
async function chooseWork(w){
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:w.title});
 const exact=await until(()=>obs((selector,title,id)=>{
   const h=document.querySelector(selector);
   const active=document.querySelector('.wy-bot-work-list button[data-active="true"] strong');
   return h?.textContent?.trim()===title&&active?.textContent?.trim()===title&&h.parentElement.innerText.includes(id.slice(0,12))?{title,id}:null;
 },taskTitle,w.title,w.id),Boolean,'visible exact Work '+w.title);
 const state=await exactRow(w);
 assert.equal(state.id,w.id);assert.equal(state.projectId,w.projectId);assert.equal(state.teamId,w.teamId);assert.equal(state.state,w.state);
 assert.equal(state.requirement.id,w.requirementId);assert.equal(state.requirement.digest,w.requirementDigest);
 assert.equal(state.run?.id??null,w.runId);
 return {exact,state:{id:state.id,run:state.run,state:state.state,requirement:{id:state.requirement.id,digest:state.requirement.digest}}};
}
async function oneMessage(w){
 const body=await until(()=>obs((s,text,all)=>{
   const card=document.querySelector(s),items=[...(card?.querySelectorAll('article.wy-bot-real-message .wy-bot-message-text')??[])].map(e=>e.innerText.trim());
   return {heading:card?.querySelector('h3')?.textContent,items,foreign:all.filter(x=>x!==text&&items.includes(x))};
 },groupMessages,w.text,allMarkers),v=>v.heading==='当前 Work 消息'&&v.items.includes(w.text),'actual scoped Work messages '+w.title);
 assert.deepEqual(body.items,[w.text]);assert.deepEqual(body.foreign,[]);
 assert.deepEqual((await readOnly('botGroup.list',{...listScope(w),workId:w.id})).items,[w.message]);
 return body;
}
async function verifyGroupAll(w,expected){
 await btn('全部消息','.wy-bot-work-list button');
 const cards=await until(()=>obs((s,expected)=>{
   const node=document.querySelector(s);
   const items=[...(node?.querySelectorAll('article.wy-bot-real-message')??[])].map(m=>({text:m.querySelector('.wy-bot-message-text')?.innerText.trim(),hasLink:[...m.querySelectorAll('button')].some(b=>b.innerText==='查看原 Work')}));
   return node?.querySelector('h3')?.textContent==='长期群全部消息'&&expected.every(text=>items.some(i=>i.text===text))?items:null;
 },groupMessages,expected.map(x=>x.text)),Boolean,'entire exact group message scope');
 assert(cards.every(x=>x.hasLink));
 assert(expected.every(x=>cards.some(i=>i.text===x.text)));
 for(const outsider of Object.values(scope).filter(x=>x.projectId!==w.projectId))assert(!cards.some(i=>i.text===outsider.text));
 const echoes=(await readOnly('botGroup.list',listScope(w))).items;
 assert.deepEqual(echoes.map(e=>e.text),cards.map(c=>c.text));
 return cards;
}
function originalAttempt(wanted,outsider,historyExpected){
 const pane=document.querySelector('.wy-bot-work-pane');
 const header=[...(pane?.querySelectorAll('h3')??[])].find(h=>h.textContent===wanted.nodeKey+' · 尝试 '+wanted.label);
 const card=header?.closest('.wy-bot-card');
 if(!card)return null;
 const operation=[...card.querySelectorAll('p')].find(p=>p.innerText.startsWith('原操作 '))?.innerText??'';
 const timeline=card.querySelector('.wy-bot-attempt-timeline')?.innerText??'';
 const dropdown=[...pane.querySelectorAll('label.wy-bot-field')].find(l=>l.querySelector('span')?.textContent?.trim()==='历史尝试')?.querySelector('select');
 return {label:header.textContent,operation,exactTask:operation.includes('实际任务：'+wanted.taskId),
  exactRequest:operation.includes(wanted.requestKey),
  exactOriginalNativeIds:timeline.includes('原 Run '+wanted.runId+' · Turn '+wanted.turnId),
  originalReadOnlyMarker:timeline.includes('Controlled result body retained; native execution not claimed'),
  foreign:operation.includes(outsider.requestKey)||timeline.includes(outsider.turnId),
  history:card.innerText.includes('这是原历史尝试，不显示当前新版的质量结论作为本次判决。'),
  historyValue:dropdown?.value??null,currentGate:card.querySelector('.wy-bot-checklist')?.innerText??null,historyExpected};
}
async function confirmAttempt(a,foreign,old=false){
 const actual=await until(()=>obs(originalAttempt,a,foreign,old),v=>v?.exactTask&&v.exactRequest&&v.exactOriginalNativeIds&&v.originalReadOnlyMarker&&v.history===old,'accurate visible attempt '+a.attemptId);
 assert(!actual.foreign);
 if(old){assert.equal(actual.historyValue,a.attemptId);assert.equal(actual.currentGate,null);}
 return actual;
}
async function node(attempt){await btn('任务',tabs);await click({selector:'.wy-bot-work-pane button.wy-bot-row-link',childSelector:'strong',childText:attempt.nodeKey});}
async function key(k,code,virtual,text){
 await input('dispatchKeyEvent',{type:'keyDown',key:k,code,windowsVirtualKeyCode:virtual,nativeVirtualKeyCode:virtual,...(text?{text,unmodifiedText:text}:{})});
 await input('dispatchKeyEvent',{type:'keyUp',key:k,code,windowsVirtualKeyCode:virtual,nativeVirtualKeyCode:virtual});
 result.input.push({pid:owner.pid,key:k,code});save();
}
async function chooseOriginalHistory(){
 await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});current.pageFocusEmulated=true;save();
 const focus=()=>obs(()=>{const e=document.activeElement;return e?.tagName==='SELECT'&&e.closest('label')?.querySelector('span')?.textContent==='历史尝试';});
 for(let n=0;n<12&&!await focus();n++)await key('Tab','Tab',9);
 assert(await focus(),'Do not send text unless the original visible selector has focus');
 await key('原','KeyY',89,'原');
}
const snapRows=async()=>Promise.all([W1,W2,W3,WB].map(exactRow));
function checkClosed(after){
 assert.deepEqual(after.protected,preflight.protected);
 assert.deepEqual(after.markers,preflight.markers);
 assert.equal(after.active,0);assert(after.withoutCredentials);
 const originalIds=preflight.runs.map(x=>x.id);
 assert.deepEqual(after.runs.map(x=>x.id),originalIds);
 const transitioned=new Set();
 for(const run of after.runs){
   const prev=preflight.runs.find(x=>x.id===run.id);
   if(prev.state===run.state)assert.deepEqual(run,prev);
   else{
    assert.equal(prev.state,'running');assert.equal(run.state,'awaiting-continue');
    assert.deepEqual(run,{...prev,state:'awaiting-continue',version:prev.version+1});transitioned.add(run.id);
   }
 }
 assert(transitioned.has(W1.runId)&&transitioned.has(W2.runId));
 assert.deepEqual(after.events.slice(0,preflight.events.length),preflight.events);
 const startup=after.events.slice(preflight.events.length);
 assert.equal(startup.length,transitioned.size);
 for(const event of startup){
   assert.equal(event.kind,'work-waits-explicit-continue');assert.equal(event.authority,'host');
   assert(transitioned.has(event.work_run_id));assert.equal(event.causation_id,'restart:'+event.work_run_id);
 }
 return {immutableTableCount:Object.keys(after.protected).length,startup,originalState:'running',recoveredState:'awaiting-continue'};
}
save();
try{
 await start('background-focus-and-original-history');
 const rowsBefore=await snapRows();
 assert.equal(rowsBefore[0].run.state,'awaiting-continue');assert.equal(rowsBefore[1].run.state,'awaiting-continue');
 const aRows=await goTeam(W1);
 await chooseWork(W1);const msg1=await oneMessage(W1);
 await node(rework);const currentA=await confirmAttempt(rework,w2Attempt);await screenshot('01-w1-current-and-own-messages');
 await chooseWork(W2);const msg2=await oneMessage(W2);
 await node(w2Attempt);const currentB=await confirmAttempt(w2Attempt,rework);await screenshot('02-w2-distinct-task-and-message');
 step('Two accepted independent same-team Work have independently projected M14 identities and exact original messages',{aRows,msg1,msg2,currentA,currentB});
 await chooseWork(W1);await node(rework);await confirmAttempt(rework,w2Attempt);
 await chooseOriginalHistory();
 const history=await confirmAttempt(initial,rework,true);await screenshot('03-w1-exact-old-attempt');
 await btn('打开原 M14 会话（只读）','.wy-bot-work-pane button');
 const readonly=await until(()=>obs(()=>{
   const v=document.querySelector('.agent-task-view [aria-label="团队工作原会话输入"]');
   return v?{disabled:v.disabled,notice:v.getAttribute('placeholder'),hasPriorBody:document.querySelector('.agent-task-view')?.innerText.includes('Controlled result body retained')}:null;
 }),v=>v?.disabled&&v.notice.includes('只读'),'exact history opens actual original M14 readonly');
 await screenshot('04-w1-readonly-original-m14');
 if(current.pageFocusEmulated){await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});current.pageFocusEmulated=false;save();}
 const bRows=await goTeam(WB);
 await chooseWork(WB);const bMsg=await oneMessage(WB);
 await screenshot('05-project-b-isolated-scope');
 const aReturn=await goTeam(W1);
 const aGroup=await verifyGroupAll(W1,[W1,W2,W3]);await screenshot('06-project-a-all-and-own-origin-links');
 const msgArticle='.wy-bot-real-message:has(.wy-bot-message-text)';
 // Use the exact rendered group record as a forward link to its original Work.
 await click({selector:msgArticle+' button',text:'查看原 Work',ancestor:msgArticle,ancestorChild:".wy-bot-message-text",ancestorChildText:W2.text});
 const w2Focused=await until(()=>obs((s,title)=>document.querySelector(s)?.textContent?.trim()===title,taskTitle,W2.title),Boolean,'W2 original Work link focuses W2');
 const w2MessageAfter=await oneMessage(W2);
 await chooseWork(W3);const w3=await oneMessage(W3);await screenshot('07-draft-w3-has-own-original-message');
 assert.deepEqual(await snapRows(),rowsBefore);
 step('Real history opens readonly, project B and return A remain isolated; actual group link restores original focused W2',{history,readonly,bRows,bMsg,aReturn,aGroup,w2Focused,w2MessageAfter,w3,allWorkRowsUnchangedDuringFocus:true});
 await stop();
 const after=inspect(),closed=checkClosed(after);
 saveJSON('closed',after);step('Closed persistent original branches, receipts and project bytes',closed);
 result.status='passed-observed-partial-e';
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot('failure');}catch(e){result.screenshotError=String(e);}
 throw error;
}finally{
 if(app){if(current?.pageFocusEmulated)try{await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});current.pageFocusEmulated=false;}catch(e){result.focusCleanup=String(e);}
  try{await stop();}catch(e){result.cleanupError=String(e);process.exitCode=1;}}
 result.finishedAt=new Date().toISOString();save();
}
