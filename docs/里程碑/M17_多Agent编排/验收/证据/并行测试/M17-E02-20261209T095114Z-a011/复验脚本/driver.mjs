import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,renameSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';

const root=realpathSync(dirname(process.argv[1]));
assert.match(root,/^\/private\/tmp\/willyou-m17-full-cd4lle9o\/a011-[A-Za-z0-9_]+$/);
assert.equal(statSync(root).mode&0o077,0);
const parent=dirname(root);
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const fileId=p=>{const s=statSync(p,{bigint:true});return {dev:String(s.dev),ino:String(s.ino)};};
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const fixture=read(join(root,'fixture-result.json'));
assert.equal(readFileSync(join(root,'fixture.exit'),'utf8').trim(),'0');
const bundle=realpathSync(join(parent,'a011-fixed-package/mac-arm64/WillYou.app'));
const binary=realpathSync(join(bundle,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(bundle,'Contents/Resources/app.asar'));
const build=read(join(parent,'a011-fixed-package-verification.json'));
assert.equal(sha(asar),build.asarSha256);
assert.equal(sha(binary),build.executableSha256);
const userData=realpathSync(join(root,'userData'));
const db=realpathSync(join(userData,'smartdd.db'));
const home=realpathSync(join(root,'home'));
const cliHome=realpathSync(join(root,'cli-home'));
const trustedRenderer=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const dbIdentity=fileId(db);
assert.equal(fixture.physicalData,userData);
assert.deepEqual(fileId(userData),fixture.dataIdentity);
assert(fixture.cases.length===2&&fixture.counts.prepRows===0&&fixture.counts.workRuns===0&&fixture.counts.attempts===0);
const projects=Object.fromEntries(fixture.projects.map(p=>[p.label,p]));
const cases=Object.fromEntries(fixture.cases.map(c=>[c.label,c]));
const resultPath=join(root,'actual.json');
assert(!existsSync(resultPath));
const result={caseId:'M17-A011',layer:'E negative preflight',commit:build.commit,asarSha256:build.asarSha256,sourcePatchSha256:build.sourcePatchSha256,start:new Date().toISOString(),status:'running',physicalFault:null,inputs:[],checks:[]};
const save=()=>writeFileSync(resultPath,JSON.stringify(result,null,2)+'\n',{mode:0o600});
save();
for(const key of Object.keys(process.env)){
  if(!['PATH','LANG','LC_ALL','TZ'].includes(key))delete process.env[key];
}
const {openElectron,pause}=await import(pathToFileURL(join(parent,'source/scripts/lib/electron-harness.mjs')));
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
async function click(spec){
  const point=await until(async()=>{
    const pos=await obs(locate,spec);
    if(!pos.clickable&&pos.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:pos.scroll.x,y:pos.scroll.y,deltaX:0,deltaY:pos.scroll.delta});
    if(!pos.clickable&&pos.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:pos.x,y:pos.y});
    return pos;
  },p=>p.clickable,'clickable '+JSON.stringify(spec));
  const stable=await stableHoverPoint({initial:point,measure:p=>obs(locate,spec,p),move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
  assertFinalStablePoint(stable,await obs(locate,spec,stable.point));
  assert.notEqual(point.tag,'SELECT');
  const {x,y}=stable.point;
  result.inputs.push(spec);
  save();
  await input('dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
  await input('dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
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
  await click({selector:'button[role="tab"]',text:'计划'});
  await shown('启动前核验');
}
async function preflight(c,count){
  const label=count===1?'运行启动预检':'按原拒绝收据重新预检';
  await click(button(label));
  const rows=await until(()=>history(c),r=>r.length===count&&r[0].state==='rejected',label+' terminal original receipt');
  const r=rows[0];
  assert(r.receipt&&r.receipt.workRunId===null&&r.run===null);
  assert.deepEqual(await original(c,r.clientRequestId),r);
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
  return {receipt:r,card,previous:rows[1]??null};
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
  const spec={selector:'.wy-bot-card h4 + .wy-bot-checklist b',text:key};
  await until(async()=>{
    const pos=await obs(locate,spec);
    if(!pos.clickable&&pos.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:pos.scroll.x,y:pos.scroll.y,deltaX:0,deltaY:pos.scroll.delta});
    return pos;
  },pos=>pos.clickable,'visible diagnostic '+key);
}


try{
  app=await openElectron({userData,executable:binary,cwd:join(parent,'source'),inspectMain:true,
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
