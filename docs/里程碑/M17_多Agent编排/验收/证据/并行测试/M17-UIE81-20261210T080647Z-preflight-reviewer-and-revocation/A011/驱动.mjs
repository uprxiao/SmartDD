import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,renameSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';

const root=realpathSync(dirname(process.argv[1]));
assert.match(root,/^\/private\/tmp\/willyou-a011-matrix\.[A-Za-z0-9]+$/);
assert.equal(statSync(root).mode&0o077,0);
const pinned='/private/tmp/willyou-a011-diagnostic-build.St3pTL8N';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const fileId=p=>{const s=statSync(p,{bigint:true});return {dev:String(s.dev),ino:String(s.ino)};};
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const fixture=read(join(root,'fixture-result.json'));
assert.equal(readFileSync(join(root,'fixture.exit'),'utf8').trim(),'0');
const bundle=realpathSync(join(pinned,'package/mac-arm64/WillYou.app'));
const binary=realpathSync(join(bundle,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(bundle,'Contents/Resources/app.asar'));
const build=read(join(pinned,'package-verified.json'));
assert.equal(sha(asar),build.after);
assert.equal(build.before,'61057bc0539883fde45a0db5103062129fac2703b04687948f09ad45f831d000');
assert.notEqual(build.before,build.after);
assert.equal(build.sourceMatches,true);
const userData=realpathSync(join(root,'userData'));
const db=realpathSync(join(userData,'smartdd.db'));
const home=realpathSync(join(root,'home'));
const cliHome=realpathSync(join(root,'cli-home'));
const trustedRenderer=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const dbIdentity=fileId(db);
assert.equal(fixture.physicalData,userData);
assert.deepEqual(fileId(userData),fixture.dataIdentity);
assert(fixture.cases.length===5&&fixture.counts.prepRows===0&&fixture.counts.workRuns===0&&fixture.counts.attempts===0);
const projects=Object.fromEntries(fixture.projects.map(p=>[p.label,p]));
const cases=Object.fromEntries(fixture.cases.map(c=>[c.label,c]));
const resultPath=join(root,'actual.json');
assert(!existsSync(resultPath));
const replayExisting=process.argv[2]==='--read-original-read-only-rejection';
const observed=replayExisting?read(join(root,'first-signed-assertion.json')):null;
if(observed){
  assert.equal(observed.asarSha256,build.after);
  assert.equal(observed.exit.code,0);
  assert.equal(observed.checks.length,4);
  assert.equal(observed.originalReceiptReplays.length,7);
  assert.match(observed.error,/当前实际宿主专用文档权限与合同/);
}
const result={caseId:'M17-A011',layer:'E negative preflight',commit:'8acea80a7f27a85499dd20c9b18f88c815c0c067',asarSha256:build.after,executableSha256:sha(binary),start:new Date().toISOString(),status:'running',physicalFault:null,inputs:[],checks:[],
  ...(observed?{checks:observed.checks,inputs:observed.inputs,physicalFault:observed.physicalFault,method:observed.method,reviewer:observed.reviewer,
    originalReceiptReplays:observed.originalReceiptReplays,originalAppExit:observed.exit,originalKeyboardActivations:observed.keyboardActivations,
    historyAndTerminalShowExactHostFacts:observed.historyAndTerminalShowExactHostFacts}:{}),
};
const save=()=>writeFileSync(resultPath,JSON.stringify(result,null,2)+'\n',{mode:0o600});
save();
for(const key of Object.keys(process.env)){
  if(!['PATH','LANG','LC_ALL','TZ'].includes(key))delete process.env[key];
}
const {openElectron,pause}=await import(pathToFileURL(join(pinned,'build-source/scripts/lib/electron-harness.mjs')));
let app,targetId;

async function guard(){
  assert(app?.processId===result.processId);
  const info=(await app.cdp('Target.getTargetInfo')).targetInfo;
  assert.equal(info.targetId,targetId);
  assert.equal(info.url,trustedRenderer);
  assert.deepEqual(fileId(userData),fixture.dataIdentity);
  assert.deepEqual(fileId(db),dbIdentity);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(method,params){await guard();return app.cdp('Input.'+method,params);}
async function until(readValue,predicate,label,ms=18000){
  const deadline=Date.now()+ms;
  do{
    const value=await readValue();
    if(predicate(value))return value;
    await pause(100);
  }while(Date.now()<deadline);
  throw Error('Timed out: '+label);
}
const button=text=>({selector:'button',text});
async function keyboard(spec){
  const key=async(value,windows,native)=>{
    for(const type of ['keyDown','keyUp'])await input('dispatchKeyEvent',{type,key:value,code:value,windowsVirtualKeyCode:windows,nativeVirtualKeyCode:native});
  };
  const exact=spec=> {
    const normalize=v=>(v??'').trim();
    const list=[...document.querySelectorAll(spec.selector)].filter(el=>el.getClientRects().length>0&&
      (spec.text===undefined||normalize(el.textContent)===spec.text)&&
      (spec.contains===undefined||normalize(el.textContent).includes(spec.contains))&&
      (spec.label===undefined||normalize(el.closest('label')?.querySelector(':scope > span')?.textContent)===spec.label));
    return {matches:list.length,focused:list.length===1&&document.activeElement===list[0],tag:list[0]?.tagName??null,
      active:document.activeElement?.tagName+':'+normalize(document.activeElement?.textContent).slice(0,55)};
  };
  const origin=await obs(exact,spec);
  assert.equal(origin.matches,1,'Exact keyboard action target required');
  let position=origin,tabs=0;
  for(;!position.focused&&tabs<90;tabs++){await key('Tab',9,48);position=await obs(exact,spec);}
  assert(position.focused,'Keyboard focus did not reach the precise target '+JSON.stringify(spec)+' from '+origin.active);
  assert(position.tag==='BUTTON'||position.tag==='SUMMARY'||position.tag==='INPUT');
  const measured=await obs(locate,spec);
  assert(measured.clickable,'Focused control still outside the real viewport or covered '+JSON.stringify(measured));
  (result.keyboard??=[]).push({spec,tabs,origin:origin.active,focused:position.active});
  result.inputs.push(spec);
  save();
  if(position.tag!=='INPUT'){
    await input('dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32,text:' ',unmodifiedText:' '});
    await input('dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});
    (result.keyboardActivations??=[]).push({spec,activation:'Space'});
    save();
  }
}
async function click(spec){
  const point=await until(()=>obs(locate,spec),p=>p.found,'locate '+JSON.stringify(spec));
  if(!point.clickable&&!point.hover)return keyboard(spec);
  if(!point.clickable&&point.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:point.x,y:point.y});
  const stable=await stableHoverPoint({initial:point,measure:p=>obs(locate,spec,p),move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
  assertFinalStablePoint(stable,await obs(locate,spec,stable.point));
  assert.notEqual(point.tag,'SELECT');
  const {x,y}=stable.point;
  result.inputs.push(spec);
  save();
  const trace={spec,press:false,release:false};
  (result.clicks??=[]).push(trace);
  try{
    await input('dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
    trace.press=true;
    await input('dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
    trace.release=true;
  }finally{save();}
}
const history=async c=>{await guard();return app.invoke('botWorks.launchHistory',c.scope);};
const budget=async c=>{await guard();return app.invoke('botControls.budget',c.scope);};
const original=async(c,id)=>{await guard();return app.invoke('botWorks.launchReceipt',{...c.scope,clientRequestId:id});};
async function shown(text){return until(()=>obs(text=>document.body.innerText.includes(text),text),Boolean,'visible '+text);}
async function openWork(c){
  const project=projects[c.label],row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(project.projectId)+']';
  await click({selector:'[data-testid="nav-home"]'});
  await click({selector:row+' [data-testid="sidebar-project-team"]'});
  await shown(project.teamName);
  await click({selector:'.wy-bot-work-list button',contains:c.title});
  await shown(c.title);
  const tabSelected=await obs(()=>{
    const button=[...document.querySelectorAll('button[role="tab"]')].find(b=>b.textContent.trim()==='计划');
    return button?.getAttribute('aria-selected')==='true';
  });
  if(!tabSelected)await click({selector:'button[role="tab"]',text:'计划'});
  await shown('启动前核验');
}
async function readVisibleReceipt(r){
  const card=await until(()=>obs(id=>{
    const cards=[...document.querySelectorAll('.wy-bot-card')];
    const card=cards.find(el=>el.querySelector('h3')?.textContent==='启动前核验');
    if(!card||![...card.querySelectorAll('small[title]')].some(el=>el.title===id))return null;
    const heading=[...card.querySelectorAll('h4')].find(el=>el.textContent==='终结时实际诊断');
    const list=heading?.nextElementSibling;
    const checks=Array.from(list?.children??[]).map(row=>({
      key:row.querySelector('b')?.textContent,
      facts:[...row.querySelectorAll('small')].map(fact=>({label:fact.firstChild?.textContent.trim(),value:fact.querySelector('span')?.textContent})),
    }));
    return {text:card.innerText,checks,accept:[...card.querySelectorAll('button')].some(b=>b.textContent.trim()==='确认启动')};
  },r.clientRequestId),Boolean,'visible original receipt');
  assert(card.text.includes('终结时实际诊断')&&!card.accept);
  assert(card.text.includes(r.receipt.id.slice(0,12)));
  assert.deepEqual(card.checks,r.settlementChecks.map(check=>({key:check.key,facts:[
    {label:'期望行为',value:check.expected},{label:'实际结果',value:check.actual},
  ]})));
  return card;
}
async function preflight(c,count){
  const label=count===1?'运行启动预检':'按原拒绝收据重新预检';
  await click(button(label));
  const rows=await until(()=>history(c),r=>r.length===count&&r[0].state==='rejected',label+' terminal original receipt');
  const r=rows[0];
  assert(r.receipt&&r.receipt.workRunId===null&&r.run===null);
  assert.deepEqual(await original(c,r.clientRequestId),r);
  const card=await readVisibleReceipt(r);
  // The blocked card exposes no acceptance button. Exercise the original
  // receipt request as a separate packaged IPC integration assertion.
  const oldAccept=await app.invoke('botWorks.accept',{...c.scope,clientRequestId:r.clientRequestId,prepareId:r.prepareId,intentDigest:r.intentDigest});
  assert.deepEqual(oldAccept,r);
  (result.originalReceiptReplays??=[]).push({label:c.label,key:r.clientRequestId,receiptId:r.receipt.id,state:oldAccept.state});
  return {receipt:r,card,previous:rows[1]??null,oldAccept:'same-original-rejection'};
}
async function fill(label,value){
  await click({selector:'.wy-bot-card input',label});
  const actual=()=>obs(label=>{
    const el=document.activeElement;
    return el instanceof HTMLInputElement&&el.closest('label')?.querySelector(':scope > span')?.textContent===label?el.value:null;
  },label);
  assert.equal(await actual(),'');
  await input('insertText',{text:value});
  assert.equal(await actual(),value);
}
const screenshot=async name=>{await guard();await app.screenshot(join(root,name+'.png'));};
async function revealTerminalField(key){
  const position=await obs(locate,{selector:'.wy-bot-card h4 + .wy-bot-checklist b',text:key});
  (result.diagnosticViewport??=[]).push({key,visibleInCapture:position.clickable===true});
  assert(position.found,'Exact diagnostic row absent');
}



try{
  app=await openElectron({userData,executable:binary,cwd:join(pinned,'build-source'),inspectMain:true,
    env:{HOME:home,CFFIXED_USER_HOME:home,SMARTDD_CLI_HOME:cliHome,TMPDIR:join(root,'tmp')}});
  result.processId=app.processId;
  targetId=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
  const identityExpr=expression((target)=>{
    const e=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    const web=e.webContents.fromDevToolsTargetId(target);
    const contains=view=>view instanceof e.WebContentsView&&view.webContents===web||view.children.some(contains);
    const windows=e.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&contains(w.contentView));
    return {pid:process.pid,exe:process.execPath,home:process.env.HOME,userData:e.app.getPath('userData'),url:web?.getURL(),
      ownWindows:windows.map(w=>w.getBounds()),displays:e.screen.getAllDisplays().map(d=>d.bounds)};
  },targetId);
  const id=await app.mainEvaluate(identityExpr,{label:'a011-owned-app',synchronous:true});
  assert(id.pid===app.processId&&id.userData===userData&&id.home===home&&await Promise.resolve(realpathSync(id.exe))===binary);
  assert.equal(id.url,trustedRenderer);
  assert.equal(id.ownWindows.length,1);
  const [w]=id.ownWindows;
  assert(id.displays.some(d=>w.x<d.x+d.width&&w.x+w.width>d.x&&w.y<d.y+d.height&&w.y+w.height>d.y));
  result.targetId=targetId;
  result.displayCount=id.displays.length;
  if(observed){
    // The preceding process posted all seven receipts. Verify its physical
    // read-only rejection on the same closed database without issuing a new request.
    await openWork(cases.P);
    const rows=await until(()=>history(cases.P),v=>v.length===1&&v[0].state==='rejected','persisted original read-only rejection');
    const receipt=rows[0],same=observed.originalReceiptReplays.find(x=>x.label==='P');
    assert.equal(receipt.clientRequestId,same.key);
    assert.equal(receipt.receipt.id,same.receiptId);
    assert.deepEqual(await original(cases.P,same.key),receipt);
    const card=await readVisibleReceipt(receipt);
    const plan=await app.invoke('botPlans.current',{projectId:cases.P.scope.projectId,teamId:cases.P.scope.teamId,workId:cases.P.workId});
    assert.deepEqual(plan.candidate.document.entries[0].access,{mode:'enforced-read-only',policyRef:'a011-canonical-read-only-request',workspace:'shared-directory',paths:[{path:'README.md',operation:'read'}]});
    const access=receipt.settlementChecks.find(c=>c.key==='enforced-access');
    assert.equal(access?.state,'blocked');
    assert.equal(access.expected,'当前实际宿主专用文档权限与合同');
    assert.equal(access.actual,'原负责人私有目录记录不存在');
    assert.deepEqual(access.evidence,[]);
    assert(card.text.includes(access.actual));
    await screenshot('P01-enforced-read-only-unproven');
    result.checks.push({id:'requested-exact-read-only-policy-does-not-grant-physical-access',receipt,access,coldOriginal:true});
  }else{
  const dir=realpathSync(projects.R.projectRoot);
  const moved=join(root,'project-R-owned-offline');
  assert.equal(dirname(dir),root);
  assert.equal(dir,join(root,'project-R'));
  const initial=fileId(dir);
  await openWork(cases.R);
  assert.deepEqual(await history(cases.R),[]);
  assert(!existsSync(moved));
  renameSync(dir,moved);
  try{
    assert(!existsSync(dir));
    const first=await preflight(cases.R,1);
    const check=first.receipt.settlementChecks.find(c=>c.key==='resources');
    assert.equal(check?.state,'blocked');
    assert.match(check.actual,/ENOENT|登记.*目录|目录.*不可/);
    assert(first.card.text.includes(check.actual));
    result.physicalFault={receipt:first.receipt,directoryIdentity:initial,check,restored:false};
    await revealTerminalField('resources');
    await screenshot('R01-directory-blocked');
  }finally{
    assert(!existsSync(dir)&&existsSync(moved));
    renameSync(moved,dir);
    assert.deepEqual(fileId(dir),initial);
    if(result.physicalFault)result.physicalFault.restored=true;
    save();
  }
  const second=await preflight(cases.R,2);
  const first=result.physicalFault.receipt;
  assert.notEqual(second.receipt.clientRequestId,first.clientRequestId);
  assert.deepEqual(second.previous,first);
  assert.deepEqual(await original(cases.R,first.clientRequestId),first);
  assert.match(second.receipt.settlementChecks.find(c=>c.key==='profile-and-model').actual,/Profile.*不可用/);
  assert.notEqual(second.receipt.settlementChecks.find(c=>c.key==='resources').actual,result.physicalFault.check.actual);
  await click({selector:'.wy-bot-card details > summary',text:'原准备检查（历史，不代表当前已核）'});
  const priorFacts=await obs(()=>{
    const summary=[...document.querySelectorAll('.wy-bot-card details > summary')].find(s=>s.textContent==='原准备检查（历史，不代表当前已核）');
    if(!summary?.parentElement.open)return null;
    return [...summary.parentElement.querySelectorAll('.wy-bot-checklist > div')].map(row=>({
      key:row.querySelector('b')?.textContent,
      facts:[...row.querySelectorAll('small')].map(el=>({label:el.firstChild?.textContent.trim(),value:el.querySelector('span')?.textContent})),
    }));
  });
  assert.deepEqual(priorFacts,second.receipt.checks.map(check=>({key:check.key,facts:[
    {label:'期望行为',value:check.expected},{label:'实际结果',value:check.actual},
  ]})));
  result.historyAndTerminalShowExactHostFacts=true;
  await screenshot('R02-original-retained-retry');
  result.checks.push({id:'actual-directory-removed-restored-original-receipt-immutable',first,second:second.receipt});
  save();

  await openWork(cases.H);
  assert.deepEqual(await history(cases.H),[]);
  assert.equal((await budget(cases.H)).policy.policy.hardMoneyLimit,null);
  await click({selector:'button[aria-label="工作信息"]'});
  await click(button('调整预算'));
  await fill('硬金额上限（需要实际强制证明）','0.01');
  await fill('调整原因','A011 隔离合成 Work 硬金额上限验证');
  await click(button('确认预算调整'));
  const budgetSaved=await until(()=>budget(cases.H),b=>b.policy.policy.hardMoneyLimit?.maxMicros===10000,'hard USD amount persisted');
  assert.deepEqual(budgetSaved.policy.policy.hardMoneyLimit,{currency:'USD',maxMicros:10000});
  assert.equal(budgetSaved.policy.policy.estimateLimit,null);
  await click({selector:'button[aria-label="工作信息"]'});
  const hard=await preflight(cases.H,1);
  const hardCheck=hard.receipt.settlementChecks.find(c=>c.key==='budget');
  assert.equal(hardCheck?.state,'blocked');
  assert.match(hardCheck.actual,/硬金额|硬限/);
  assert(hard.card.text.includes(hardCheck.actual));
  assert.equal((await budget(cases.H)).reservedManagedTurns,0);
  await revealTerminalField('budget');
  await screenshot('H01-budget-blocked');
  result.checks.push({id:'actual-hard-usd-budget-saves-but-preflight-blocks',policy:budgetSaved.policy,receipt:hard.receipt});
  await openWork(cases.S);
  assert.deepEqual(await history(cases.S),[]);
  const method=fixture.method;
  const file=realpathSync(method.file),methodRoot=realpathSync(method.root);
  assert(methodRoot.startsWith(userData+'/')&&dirname(file)===methodRoot&&file.endsWith('/CHECKS.md'));
  assert.equal(sha(file),method.digest);
  const originalMethodIdentity=fileId(file);
  const held=join(root,'owned-checks-md-held');
  assert(!existsSync(held));
  renameSync(file,held);
  try{
    assert(!existsSync(file)&&sha(held)===method.digest);
    const missing=await preflight(cases.S,1);
    const methodCheck=missing.receipt.settlementChecks.find(c=>c.key==='required-methods');
    assert.equal(methodCheck?.state,'blocked');
    assert.match(methodCheck.actual,/官方完整方法包不可用/);
    assert(methodCheck.actual.includes(method.id));
    result.method={missing,methodCheck,originalMethodIdentity,restored:false};
    await revealTerminalField('required-methods');
    await screenshot('S01-method-file-missing');
  }finally{
    assert(!existsSync(file)&&existsSync(held));
    renameSync(held,file);
    assert.deepEqual(fileId(file),originalMethodIdentity);
    assert.equal(sha(file),method.digest);
    if(result.method)result.method.restored=true;
    save();
  }
  const restored=await preflight(cases.S,2);
  const restoredCheck=restored.receipt.settlementChecks.find(c=>c.key==='required-methods');
  assert.equal(restoredCheck?.state,'blocked');
  assert.doesNotMatch(restoredCheck.actual,/官方完整方法包不可用/);
  assert.match(restoredCheck.actual,/原负责人私有目录记录不存在|原生完整加载、实际消费和权限尚未核证/);
  assert.deepEqual(restored.previous,result.method.missing.receipt);
  result.checks.push({id:'exercised-missing-and-restored-complete-method-with-native-proof-still-missing',missing:result.method.missing.receipt,restored:restored.receipt});
  save();

  await openWork(cases.B);
  assert.deepEqual(await history(cases.B),[]);
  const review=await preflight(cases.B,1);
  assert.equal(cases.B.reviewerState.before,'active');
  assert.equal(cases.B.reviewerState.after,'disabled');
  const plan=review.receipt.settlementChecks.find(c=>c.key==='goal-and-plan');
  const independence=review.receipt.settlementChecks.find(c=>c.key==='independent-review');
  assert.equal(plan?.state,'blocked');
  assert.equal(independence?.state,'blocked');
  assert.match(plan.actual,/独立复核配置不可用/);
  assert(independence.actual.includes(cases.B.reviewerState.name));
  assert.match(independence.actual,/独立复核者未启用/);
  assert(review.card.text.includes(cases.B.reviewerState.name)&&review.card.text.includes('独立复核者未启用'));
  result.reviewer={plan,independence,reviewer:cases.B.reviewerState,receipt:review.receipt,confirmedByUi:review.card,oldAccept:review.oldAccept};
  await revealTerminalField('independent-review');
  await screenshot('B01-required-reviewer-disabled');
  result.checks.push({id:'disabled-original-required-reviewer-blocks',receipt:review.receipt,exactReasonNamesReviewer:independence.actual.includes(cases.B.reviewerState.id)||independence.actual.includes(cases.B.reviewerState.name)});

  await openWork(cases.P);
  assert.deepEqual(await history(cases.P),[]);
  const physical=await preflight(cases.P,1);
  const access=physical.receipt.settlementChecks.find(c=>c.key==='enforced-access');
  assert.equal(access?.state,'blocked');
  assert.match(access.actual,/ACL|实际原生|只读|原负责人私有目录记录不存在/);
  assert.equal(access.expected,'当前实际宿主专用文档权限与合同');
  assert.equal(access.evidence.length,0);
  await revealTerminalField('enforced-access');
  await screenshot('P01-enforced-read-only-unproven');
  result.checks.push({id:'requested-exact-read-only-policy-does-not-grant-physical-access',receipt:physical.receipt,access});
  }
  assert.deepEqual(app.rendererErrors,[]);
  result.status='passed';
}catch(error){
  result.status='failed';result.error=String(error);
  if(app)await screenshot('actual-failure').catch(()=>{});
  if(error.electronStartupLogs)writeFileSync(join(root,'startup.log'),error.electronStartupLogs,{mode:0o600});
}finally{
  if(app){
    writeFileSync(join(root,'electron.log'),app.logs(),{mode:0o600});
    const quit=expression((isolated)=>{
      const e=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
      if(e.app.getPath('userData')!==isolated)throw Error('Exact private userData required');
      setTimeout(()=>e.app.quit(),50);
      return true;
    },userData);
    try{
      await app.mainEvaluate(quit,{label:'a011-owned-quit',synchronous:true});
      result.exit=await app.waitForExit(25000);
      assert.equal(result.exit.code,0);
      assert.equal(result.exit.signal,null);
    }catch(error){
      result.status='failed';result.exitError=String(error);
      await app.close().catch(()=>{});
    }
  }
  result.finished=new Date().toISOString();
  save();
  console.log(JSON.stringify({status:result.status,checks:result.checks.map(c=>c.id),inputs:result.inputs.length,exit:result.exit,error:result.error,exitError:result.exitError}));
  process.exitCode=result.status==='passed'?0:1;
}
