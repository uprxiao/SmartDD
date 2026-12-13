const tabs='nav[aria-label="团队工作四页签"] button[role=tab]';
const history='section[aria-label="原计划修订历史"]';
async function openWork(work){
 const selector='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(work.projectId)+'] [data-testid="sidebar-project-team"]';
 await click({selector});
 await until(()=>obs(name=>document.querySelector('[data-testid="bot-group"] h1')?.textContent?.trim()===name,work.teamName),Boolean,'exact team '+work.teamName);
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:work.title});
 await until(()=>obs((title,id)=>{
   const h=document.querySelector('[data-testid="bot-group"] .wy-bot-detail-head h2');
   return h?.textContent?.trim()===title&&h.parentElement.innerText.includes(id.slice(0,12));
 },work.title,work.workId),Boolean,'exact Work '+work.title);
 await click({selector:tabs,text:'计划'});
 await until(()=>obs(()=>document.querySelector('.wy-bot-work-pane h3')?.textContent==='当前计划'),Boolean,'real plan pane');
}
async function openHistory(){
 await click({selector:'.wy-bot-work-pane button',text:'计划历史'});
 await until(()=>obs(s=>!!document.querySelector(s),history),Boolean,'actual history area');
}
function historyButton(ordinal){
 return history+' button[aria-label='+JSON.stringify('查看计划 V'+ordinal+'（只读）')+']';
}
async function readHistory(plan){
 await click({selector:historyButton(plan.ordinal)});
 return until(()=>obs((selector,p)=>{
   const section=document.querySelector(selector);
   const detail=Array.from(section?.querySelectorAll('h4')??[]).find(x=>x.textContent==='原计划 V'+p.ordinal)?.closest('.wy-bot-review-record');
   if(!detail)return null;
   const notices=Array.from(detail.querySelectorAll('[role=alert]')).map(x=>x.innerText.trim());
   const full=detail.innerText;
   return {exactId:full.includes('原计划 ID：'+p.id),heading:detail.querySelector('h4')?.innerText,notices,
     exactSource:full.includes('原提交键：'+p.source.clientRequestId)&&full.includes([p.source.taskId,p.source.runId,p.source.turnId].join(' / ')),
     readonlyPolicy:section.innerText.includes('历史不改变当前计划、执行状态或权限，不提供重新启动。'),
     hasStartButton:Array.from(section.querySelectorAll('button')).some(x=>/确认启动|启动预检|派发/.test(x.innerText)),
     options:Array.from(section.querySelectorAll('button')).map(x=>({label:x.getAttribute('aria-label'),text:x.innerText})),
     detail:full.slice(0,15000)};
 },history,plan),v=>v?.exactId&&v.exactSource&&v.readonlyPolicy&&!v.hasStartButton,'exact original plan '+plan.id);
}
async function expandOriginal(plan){
 await click({selector:history+' details summary',text:'原提交内容（只读）'});
 const view=await until(()=>obs(selector=>{
   const details=document.querySelector(selector+' details[open]');
   const pre=details?.querySelector('pre');
   if(!pre)return null;
   return {original:pre.textContent,editable:details.querySelectorAll('[contenteditable=true],textarea:not([readonly])').length};
 },history),o=>o?.original&&o.editable===0,'actual original read-only JSON');
 const original=JSON.parse(view.original);
 assert.deepEqual(original,plan.original);
 return {contentSha256:shaText(view.original),characters:view.original.length,changed:false,editable:view.editable};
}
function inspectMainRejected(preflight,plan){
 const pane=document.querySelector('.wy-bot-work-pane');
 const latest=Array.from(pane?.querySelectorAll('h3')??[]).find(h=>h.textContent==='最近拒绝的候选计划 V'+plan.ordinal)?.closest('.wy-bot-card');
 const launch=Array.from(pane?.querySelectorAll('h3')??[]).find(h=>h.textContent==='启动前核验')?.closest('.wy-bot-card');
 if(!latest||!launch)return null;
 const notices=Array.from(latest.querySelectorAll('[role=alert]')).map(e=>e.innerText.trim());
 return {notices,refusalText:launch.innerText.slice(0,5200),exactOriginalReceipt:Array.from(launch.querySelectorAll('[title]')).some(e=>e.title===preflight.receipt.id),
  exactOriginalRequest:Array.from(launch.querySelectorAll('[title]')).some(e=>e.title===preflight.clientRequestId),
  noStart:!Array.from(pane.querySelectorAll('button')).some(x=>/确认启动|运行启动预检|重新预检/.test(x.innerText)),
  graphNodes:pane.querySelectorAll('.wy-bot-plan-node').length};
}
function inspectGraph(plan,expected){
 const pane=document.querySelector('.wy-bot-work-pane');
 if(!pane)return null;
 const graph=Array.from(pane.querySelectorAll('.wy-bot-plan-node')).map(node=>({
   goal:node.querySelector('b')?.textContent,
   key:node.querySelector('span > small')?.textContent,
   displayedState:node.lastElementChild?.textContent,
 }));
 const exact=graph.length===expected.length&&expected.every(n=>{
   const key=n.id+' · '+(n.dependencies.length?'前置 '+n.dependencies.join(', '):'无任务前置');
   return graph.filter(row=>row.goal===n.goal&&row.key===key).length===1;
 });
 return {exact,graph,summary:pane.innerText.includes(expected.length+' 个封存计划任务节点'),
   digest:pane.innerText.includes('V'+plan.ordinal+' · '+plan.digest.slice(0,14)+' · '+plan.document.purpose),
   frozenRule:pane.innerText.includes('原冻结规则')};
}
async function tasksHaveNoDispatch(){
 await click({selector:tabs,text:'任务'});
 return until(()=>obs(()=>{
   const pane=document.querySelector('.wy-bot-work-pane');
   if(pane?.querySelector('h3')?.textContent!=='实际派发与交接')return null;
   return {empty:pane.innerText.includes('尚无实际任务回执'),rows:pane.querySelectorAll('button.wy-bot-row-link').length};
 }),v=>v?.empty&&v.rows===0,'no actual dispatch rows');
}

try{
 app=await openElectron({userData,executable:exe,cwd:source,env:onlyLocalEnv,inspectMain:true});
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 owner=ownerStatus(app.processId);assert.equal(owner.state,'running');result.owner=owner;save();
 const identity=await app.mainEvaluate(expression(targetId=>{
   const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
   return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,
     windows:E.BaseWindow.getAllWindows().length,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),packaged:E.app.isPackaged};
 },target),{label:'a097-process-and-window',synchronous:true});
 assert.deepEqual(identity,{pid:app.processId,exe,userData,home,cliHome,windows:1,url,packaged:true});
 step('real-packaged-app-owner',{identity,owner,target});
 await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});focusEmulation=true;
 await openWork(seed.main);
 if(scenario==='rejected'){
   const expected=seed.rejected.diagnostics.map(x=>x.path+'：'+x.message);
   const blocked=await until(()=>obs(inspectMainRejected,seed.preflight,seed.rejected),m=>m?.exactOriginalRequest&&m.exactOriginalReceipt&&m.noStart&&m.graphNodes===0&&m.notices.length===expected.length,'rejected original diagnostics and absent start');
   assert.deepEqual(blocked.notices,expected);
   assert(blocked.refusalText.includes(seed.preflight.settlementChecks.find(c=>c.key==='goal-and-plan').actual));
   step('actual-rejected-plan-diagnostics-and-original-launch-refusal',blocked);
   await snap('01-real-rejection-and-original-check');
   await openHistory();
   const historyV1=await readHistory(seed.rejected);
   assert.deepEqual(historyV1.notices,seed.rejected.diagnostics.map(x=>x.code+' · '+x.path+'：'+x.message));
   step('actual-rejected-v1-history-original-id-and-source',historyV1);
   step('actual-v1-original-json',await expandOriginal(seed.rejected));
   await snap('02-original-v1-opened-readonly');
   step('actual-rejected-task-tab-has-no-dispatch',await tasksHaveNoDispatch());
   await snap('03-rejected-plan-no-dispatch');
 }else{
   const check=plan=>until(()=>obs(inspectGraph,plan,seed.fixedNodes),r=>r?.exact&&r.digest&&r.summary&&r.frozenRule,'real sealed graph '+plan.id);
   step('actual-repaired-v2-current-three-exact-nodes',await check(seed.current));
   await snap('01-repaired-v2-actual-graph');
   await openHistory();
   const current=await readHistory(seed.current);
   assert.equal(current.notices.length,0);
   assert(current.detail.includes('原基础版本：'+seed.rejected.id));
   assert(current.options.some(r=>r.label==='查看计划 V2（只读）'&&r.text.includes('当前版本')&&r.text.includes(seed.current.id)));
   step('actual-v2-history-matches-current-and-v1-base',current);
   const prior=await readHistory(seed.rejected);
   assert.deepEqual(prior.notices,seed.rejected.diagnostics.map(x=>x.code+' · '+x.path+'：'+x.message));
   step('actual-v1-still-exact-after-repair',prior);
   step('actual-v1-original-json-preserved',await expandOriginal(seed.rejected));
   step('current-graph-remains-v2-while-v1-history-open',await check(seed.current));
   await snap('02-v1-readonly-with-v2-current');
   await openWork(seed.side);
   const sideGraph=await until(()=>obs(inspectGraph,seed.side.plan,[{id:seed.side.node.name,goal:seed.side.node.goal,dependencies:[]}]),
     o=>o?.exact&&o.digest&&o.summary,'independent project sealed V1');
   await openHistory();
   const sideHistory=await readHistory(seed.side.plan);
   assert.equal(sideHistory.options.length,1);
   assert(!sideHistory.options.some(r=>r.text.includes(seed.current.id)||r.text.includes(seed.rejected.id)));
   assert.equal(sideHistory.notices.length,0);
   step('other-project-sealed-v1-has-own-scope-and-no-diagnostic-leakage',{sideGraph,sideHistory});
   await snap('03-independent-other-project-sealed-v1');
 }
 result.status='observed-pass';
