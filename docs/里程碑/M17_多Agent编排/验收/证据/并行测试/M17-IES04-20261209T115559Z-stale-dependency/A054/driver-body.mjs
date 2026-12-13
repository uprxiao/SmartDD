const tabs='nav[aria-label="团队工作四页签"] button[role=tab]';
const group='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(seed.projectId)+'] [data-testid="sidebar-project-team"]';
const nodeButton=(nodeKey)=>({selector:'.wy-bot-work-pane button.wy-bot-row-link',childSelector:'strong',childText:nodeKey});
const taskTitle='[data-testid="bot-group"] .wy-bot-detail-head h2';
function workTitle(titleSelector,title,id){
 const header=document.querySelector(titleSelector);
 return header?.textContent?.trim()===title&&header.parentElement.innerText.includes(id.slice(0,12));
}
async function chooseWork(work){
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:work.title});
 await until(()=>obs(workTitle,taskTitle,work.title,work.id),Boolean,'exact Work '+work.title);
}
async function members(work){
 await click({selector:tabs,text:'成员'});
 return until(()=>obs(authorId=>{
   const scope=document.querySelector('.wy-bot-work-pane');
   if(scope?.querySelector('h3')?.textContent!=='成员与实际资源')return null;
   const owner=Array.from(scope.querySelectorAll('.wy-bot-card')).find(c=>Array.from(c.querySelectorAll('small[title]')).some(el=>el.title===authorId));
   if(!owner)return null;
   return {authorId,owner:owner.querySelector('b')?.textContent??null,visible:owner.innerText.split('\n'),frozen:scope.innerText.includes('原 Work 冻结团队'),
     queued:owner.innerText.includes('原准入待派发：0'),unoccupied:owner.innerText.includes('本 Work 实际占用 无已登记占用')};
 },seed.authorId),x=>x?.queued&&x.unoccupied&&x.frozen,'exact released A member in '+work.title);
}
function inspectAttempt(attempt,other){
 const pane=document.querySelector('.wy-bot-work-pane');
 const title=pane&&Array.from(pane.querySelectorAll('h3')).find(h=>h.textContent===attempt.nodeKey+' · 尝试 '+attempt.label);
 const card=title?.closest('.wy-bot-card');
 if(!card)return null;
 const root=card.innerText, timeline=card.querySelector('.wy-bot-attempt-timeline'),timelineText=timeline?.innerText??'';
 const selector=Array.from(pane.querySelectorAll('label.wy-bot-field')).find(l=>l.querySelector('span')?.textContent?.trim()==='历史尝试')?.querySelector('select');
 const operation=Array.from(card.querySelectorAll('p')).find(p=>p.innerText.startsWith('原操作 '))?.innerText??'';
 return {nodeTitle:title.textContent,operation,selector:selector?{focused:document.activeElement===selector,value:selector.value,
   options:Array.from(selector.options).map(o=>({value:o.value,label:o.textContent}))}:null,
   exactTask:operation.includes('实际任务：'+attempt.taskId),exactRequest:operation.includes(attempt.requestKey),
   exactMember:root.includes('原实际成员 '+attempt.memberId),exactNativePair:timelineText.includes('原 Run '+attempt.runId+' · Turn '+attempt.turnId),
   distinctFromOther:!other||(!operation.includes(other.requestKey)&&!timelineText.includes(other.turnId)&&!timelineText.includes(other.runId)),
   retainedItem:timelineText.includes('Controlled result body retained; native execution not claimed'),
   historyNotice:root.includes('这是原历史尝试，不显示当前新版的质量结论作为本次判决。'),
   currentGate:card.querySelector('.wy-bot-checklist')?.innerText??null,
   outcomeLabels:Array.from(card.querySelectorAll('details summary')).map(x=>x.textContent),
   errorText:Array.from(card.querySelectorAll('[role=alert]')).map(x=>x.textContent).slice(0,10)};
}
const verifiedAttempt=(wanted,other,history)=>until(()=>obs(inspectAttempt,wanted,other),
 o=>o?.exactTask&&o.exactRequest&&o.exactMember&&o.exactNativePair&&o.distinctFromOther&&o.retainedItem&&o.historyNotice===history,
 'original persisted attempt '+wanted.attemptId);
async function focusHistoryDropdown(){
 const trace=[];
 for(let i=0;i<12;i++){
   const focus=await obs(()=>{
    const el=document.activeElement;
    return {tag:el?.tagName,label:el?.closest('label')?.querySelector('span')?.textContent??null,text:el?.textContent?.trim()?.slice(0,80)};
   });
   trace.push(focus);
   if(focus.tag==='SELECT'&&focus.label==='历史尝试'){
     step('actual-history-selector-focus',trace);return;
   }
   await key('Tab','Tab',9);
 }
 step('history-selector-focus-not-confirmed',trace);
 throw Error('The closed history selector could not be reached by actual keyboard focus');
}

try{
 app=await openElectron({userData,executable:exe,cwd:source,env:onlyLocalEnv,inspectMain:true});
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 owner=ownerStatus(app.processId);assert.equal(owner.state,'running');result.owner=owner;save();
 const identity=await app.mainEvaluate(expression(targetId=>{
   const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
   const wc=E.webContents.fromDevToolsTargetId(targetId);
   return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,
     windows:E.BaseWindow.getAllWindows().length,url:wc?.getURL(),packaged:E.app.isPackaged};
 },target),{label:'a054-private-app-identity',synchronous:true});
 assert.deepEqual(identity,{pid:app.processId,exe,userData,home,cliHome,windows:1,url,packaged:true});
 step('real-packaged-app-owner',{identity,owner,target});
 await guard();
 await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});focusEmulation=true;
 await click({selector:group});
 await until(()=>obs(name=>document.querySelector('[data-testid="bot-group"] h1')?.textContent?.trim()===name,seed.teamName),Boolean,'real private team');
 for(const [work,attempt] of [[w2,seed.attempts['sibling-two-author']],[w3,seed.attempts['sibling-three-author']]]){
   await chooseWork(work);
   step('member-vacancy-'+work.title,await members(work));
   await click({selector:tabs,text:'任务'});
   await click(nodeButton(attempt.nodeKey));
   step('scope-correct-attempt-'+work.title,await verifiedAttempt(attempt,newAuthor,false));
   await snap(work.title+'-original-identity');
 }
 await chooseWork(w1);
 step('first-work-member-vacancy',await members(w1));
 await snap('work-one-released-member');
 await click({selector:tabs,text:'任务'});
 await click(nodeButton(newAuthor.nodeKey));
 const current=await verifiedAttempt(newAuthor,initialAuthor,false);
 assert.equal(current.selector?.value,'');
 assert.equal(current.selector?.options.find(o=>o.value===initialAuthor.attemptId)?.label,'原尝试 1 · completed');
 step('current-rework-own-run-turn-form',current);
 await snap('work-one-current-attempt');
 await focusHistoryDropdown();
 // Selection happens on a closed renderer select via real keyboard text,
 // without opening a native menu or setting any DOM/state value.
 await key('原','KeyY',89,'原');
 const history=await verifiedAttempt(initialAuthor,newAuthor,true);
 assert.equal(history.selector?.value,initialAuthor.attemptId);
 assert.equal(history.currentGate,null);
 step('historical-original-same-task-distinct-run-turn',history);
 await snap('work-one-original-attempt');
 await click({selector:'.wy-bot-work-pane button',text:'打开原 M14 会话（只读）'});
 const readonly=await until(()=>obs(()=>{
    const area=document.querySelector('.agent-task-view [aria-label="团队工作原会话输入"]');
    return area?{disabled:area.disabled,notice:area.getAttribute('placeholder')}:null;
 }),o=>o?.disabled&&o.notice.includes('只读'),'opening actual managed read-only M14 view');
 step('real-readonly-m14-opened-from-original-attempt',readonly);
 await snap('work-one-readonly-m14');
 result.status='observed-pass';
