const projectTeam='[data-testid="project-bots"]';
const tab='nav[aria-label="团队管理"] button[role=tab]';
const policyLabel='评审策略',reviewerLabel='指定实际复核成员';
const openGroup=async team=>{
  const selector='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(team.projectId)+'] [data-testid="sidebar-project-team"]';
  await click({selector});
  await until(()=>obs(name=>document.querySelector('[data-testid="bot-group"] h1')?.textContent?.trim()===name,team.teamName),Boolean,'exact team group '+team.teamName);
};
const readFrozen=async ()=>{
 await click({selector:'.wy-bot-work-list button',childSelector:'strong',childText:seed.oldWork.title});
 await until(()=>obs((name,id)=>{
  const h=document.querySelector('.wy-bot-detail-head h2');
  return h?.textContent.trim()===name&&h.parentElement.innerText.includes(id.slice(0,12));
 },seed.oldWork.title,seed.oldWork.id),Boolean,'exact already accepted Work');
 await click({selector:'nav[aria-label="团队工作四页签"] button[role=tab]',text:'计划'});
 return until(()=>obs((ruleId,no)=>{
   const card=document.querySelector('.wy-bot-work-pane [aria-label="计划条件与绑定"]');
   const exact=card?.innerText.includes('原冻结规则 R'+no+' · '+ruleId);
   return {text:card?.innerText??null,exact};
 },seed.oldWork.rule.id,seed.oldWork.rule.number),v=>v.exact,'already accepted Work exact frozen OFF rule id');
};
const openRulesFromWork=async team=>{
 await click({selector:'[data-testid="bot-group"] .wy-bot-page-head button',text:'管理团队'});
 await until(()=>obs((q,t)=>document.querySelector(q+' h2')?.textContent.trim()===t,projectTeam,team.teamName),Boolean,'exact rules team '+team.teamName);
 await click({selector:tab,text:'工作规则'});
 await until(()=>obs(()=>document.querySelector('.wy-bot-rules h3')?.textContent.trim()==='工作规则'),Boolean,'actual project rules editor');
};
function inspectRules(){
 const root=document.querySelector('.wy-bot-rules');
 if(!root)return null;
 const field=(name)=>{
  const select=Array.from(root.querySelectorAll('label.wy-bot-field')).find(f=>f.querySelector('span')?.textContent===name)?.querySelector('select');
  if(!select)return null;
  return {value:select.value,options:Array.from(select.options).map(o=>({value:o.value,label:o.textContent})),focused:document.activeElement===select};
 };
 const line=root.querySelector(':scope > .wy-bot-inline small')?.innerText??'';
 return {version:Number(line.match(/^R([0-9]+)/)?.[1]),policy:field('评审策略'),reviewer:field('指定实际复核成员'),
   errors:Array.from(root.querySelectorAll('[role=alert]')).map(x=>x.innerText),policyScope:root.innerText.includes('规则只影响未来受理的 Work；已有工作保留冻结版本。')};
}
const fromUi=(expectedReviewer,ver)=>until(()=>obs(inspectRules),r=>r?.policy?.value===(expectedReviewer===null?'default-skip':'required')
 &&r.version===ver&&r.policyScope&&(expectedReviewer===null?r.reviewer===null:r.reviewer?.value===expectedReviewer),'actual persisted/editor rules '+ver+':'+expectedReviewer);
async function focusField(name,backwards=false){
 const focusTrace=[];
 for(let i=0;i<18;i++){
  const f=await obs(()=>{
   const a=document.activeElement;
   return {tag:a?.tagName,label:a?.closest('label')?.querySelector('span')?.innerText??null,caption:a?.innerText?.slice(0,100)};
  });
  focusTrace.push(f);
  if(f.tag==='SELECT'&&f.label===name){step('keyboard-focus-'+name,{backwards,focusTrace});return;}
  await key('Tab','Tab',9,undefined,backwards?8:0);
 }
 step('keyboard-focus-failed-'+name,{focusTrace});
 throw Error('keyboard navigation did not reach exact field '+name);
}
async function saveRuleThroughUi(){
 await click({selector:'.wy-bot-rules button',text:'保存规则新版本'});
}
try{
 app=await openElectron({userData,executable:exe,cwd:source,env:onlyLocalEnv,inspectMain:true});
 target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
 owner=ownerStatus(app.processId);assert.equal(owner.state,'running');result.owner=owner;save();
 const identity=await app.mainEvaluate(expression(targetId=>{
   const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
   return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,
     windows:E.BaseWindow.getAllWindows().length,url:E.webContents.fromDevToolsTargetId(targetId)?.getURL(),packaged:E.app.isPackaged};
 },target),{label:'a101-private-owner',synchronous:true});
 assert.deepEqual(identity,{pid:app.processId,exe,userData,home,cliHome,windows:1,url,packaged:true});
 step('real-packaged-app-owner',{identity,owner,target});
 await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});focusEmulation=true;
 await openGroup(seed.team);
 step('actual-old-frozen-work-rule-'+stage,await readFrozen());
 await openRulesFromWork(seed.team);
 if(stage==='save'){
  const off=await fromUi(null,seed.team.rules.number);
  assert(off.policy.options.some(o=>o.value==='required'&&o.label.startsWith('ON')));
  step('initial-rule-off',off);
  await focusField(policyLabel);
  await key('o','KeyO',79,'o');
  await key('n','KeyN',78,'n');
  const unbound=await fromUi('',seed.team.rules.number);
  step('actual-on-edit-with-no-reviewer',unbound);
  await saveRuleThroughUi();
  const rejected=await until(()=>obs(inspectRules),r=>r?.version===seed.team.rules.number&&r.policy?.value==='required'&&r.reviewer?.value===''&&r.errors.length===1,'real missing reviewer rejected without a new revision');
  step('unbound-on-does-not-save',rejected);await snap('save-01-unbound-on');
  await focusField(reviewerLabel,true);
  const offer=(await obs(inspectRules)).reviewer.options;
  assert.deepEqual(offer.filter(o=>o.label.toLowerCase().startsWith('r')), [{value:seed.actors.reviewer.id,label:seed.actors.reviewer.name+' · '+seed.actors.reviewer.id}]);
  await key('r','KeyR',82,'r');
  step('real-ui-specific-independent-reviewer-selected',await fromUi(seed.actors.reviewer.id,seed.team.rules.number));
  await saveRuleThroughUi();
  const kept=await fromUi(seed.actors.reviewer.id,seed.team.rules.number+1);
  assert.equal(kept.errors.length,0);
  step('verified-on-saved-new-rule-revision',kept);await snap('save-02-on-persisted');
  await openGroup(seed.team);
  step('old-accepted-work-keeps-old-frozen-rule-after-save',await readFrozen());await snap('save-03-old-work-still-frozen');
 }else{
  const kept=await fromUi(seed.actors.reviewer.id,seed.team.rules.number+1);
  assert.equal(kept.errors.length,0);
  step('new-physical-process-read-persisted-on-and-same-reviewer',kept);await snap('restart-01-on-and-reviewer-retained');
  await openGroup(seed.other);
  await openRulesFromWork(seed.other);
  step('different-project-independent-rule-off',await fromUi(null,seed.other.rules.number));
  await snap('restart-02-independent-other-project-off');
 }
 result.status='observed-pass';
