import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';
const root=realpathSync(dirname(process.argv[1]));
assert.match(root,/^\/private\/tmp\/willyou-m17-full-cd4lle9o\/a005-[A-Za-z0-9]+$/);
assert.equal(statSync(root).mode&0o077,0);
const parent=dirname(root);
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const fileId=p=>{const s=statSync(p,{bigint:true});return {dev:String(s.dev),ino:String(s.ino)};};
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const fixture=read(join(root,'fixture.json'));
assert.equal(readFileSync(join(root,'fixture.exit'),'utf8').trim(),'0');
const bundle=realpathSync(join(parent,'a005-fixed-package/mac-arm64/WillYou.app'));
const binary=realpathSync(join(bundle,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(bundle,'Contents/Resources/app.asar'));
const build=read(join(parent,'a005-fixed-package-verification.json'));
assert.equal(sha(asar),build.asarSha256);
assert.equal(sha(binary),build.executableSha256);
const userData=realpathSync(join(root,'userData'));
const db=realpathSync(join(userData,'smartdd.db'));
const home=realpathSync(join(root,'home'));
const cliHome=realpathSync(join(root,'cli-home'));
const trustedRenderer=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const dbIdentity=fileId(db);
assert.equal(fixture.userData,userData);
assert.deepEqual(fileId(userData),fixture.identity);
assert.equal(fixture.model.kind,'recommendation');
const resultPath=join(root,'actual.json');
assert(!existsSync(resultPath));
const result={caseId:'M17-A005',layer:'E ordinary question and explicit lightweight draft',commit:build.commit,asarSha256:build.asarSha256,sourcePatchSha256:build.sourcePatchSha256,start:new Date().toISOString(),status:'running',inputs:[],checks:[]};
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
  assert.deepEqual(fileId(userData),fixture.identity);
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

const scope={projectId:fixture.projectId,teamId:fixture.teamId,groupId:fixture.groupId};
const question='请概述这句话：今天完成了整理，明天只需校对。';
const goal='把私有文档简报整理成精确两行';
const criterion='输出仅两行，第一行为已完成，第二行为待复核，不修改项目文件。';
const show=text=>until(()=>obs(t=>document.body.innerText.includes(t),text),Boolean,'visible '+text);
const list=async()=>{await guard();return (await app.invoke('botGroup.list',scope)).items;};
const work=async workId=>{await guard();return app.invoke('botWorks.get',{projectId:scope.projectId,teamId:scope.teamId,workId,origin:{kind:'group',groupId:scope.groupId}});};
async function fill(selector,text){
  await click({selector});
  const value=()=>obs(selector=>{const el=document.querySelector(selector);return el===document.activeElement?el.value:null;},selector);
  assert.equal(await value(),'');
  await input('insertText',{text});
  assert.equal(await value(),text);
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
  const id=await app.mainEvaluate(identityExpr,{label:'a005-owned-app',synchronous:true});
  assert(id.pid===app.processId&&id.userData===userData&&id.home===home&&await Promise.resolve(realpathSync(id.exe))===binary);
  assert.equal(id.url,trustedRenderer);
  assert.equal(id.ownWindows.length,1);
  const [w]=id.ownWindows;
  assert(id.displays.some(d=>w.x<d.x+d.width&&w.x+w.width>d.x&&w.y<d.y+d.height&&w.y+w.height>d.y));
  result.targetId=targetId;
  result.displayCount=id.displays.length;

  await click({selector:'[data-testid="nav-home"]'});
  const projectRow='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(fixture.projectId)+']';
  await click({selector:projectRow+' [data-testid="sidebar-project-team"]'});
  await show(fixture.teamName);
  await click(button('普通问答'));
  await fill('textarea[aria-label="给团队发消息"]',question);
  await click({selector:'button[aria-label="发送给团队"]'});
  const q=await until(list,rows=>rows.length===1&&rows[0].text===question,'one original question');
  const [ordinary]=q;
  assert.equal(ordinary.kind,'question');
  assert.equal(ordinary.workId,null);
  assert.equal(ordinary.taskId,null);
  assert.equal(ordinary.turnId,null);
  assert.equal(ordinary.reply,null);
  await show(ordinary.detail);
  assert.equal(await obs(()=>document.querySelector('.wy-bot-work-list .wy-bot-row-link')===null),true);
  await app.screenshot(join(root,'question.png'));
  result.checks.push({id:'actual-ordinary-question-exact-receipt-no-task',state:ordinary.state,detail:ordinary.detail,receipt:ordinary});
  save();

  await click(button('发起独立工作'));
  await fill('textarea[aria-label="给团队发消息"]',goal);
  await click({selector:'button[aria-label="发送给团队"]'});
  const rows=await until(list,l=>l.length===2&&l.some(r=>r.kind==='goal'),'original explicit goal saved');
  const created=rows.find(r=>r.kind==='goal');
  assert.equal(created.text,goal);
  assert.equal(created.taskId,null);
  assert.ok(created.workId);
  assert.ok(created.initialRevisionId);
  const draft=await work(created.workId);
  assert.equal(draft.state,'draft');
  assert.equal(draft.requirement.id,created.initialRevisionId);
  assert.equal(draft.run,null);
  await click(button('修改需求'));
  await click(button('添加验收条件'));
  await fill('input[aria-label="验收条件 1"]',criterion);
  await click(button('保存需求草稿'));
  const revised=await until(()=>work(created.workId),w=>w.requirement.number===2,'v2 explicit criterion saved');
  assert.equal(revised.requirement.markdown,goal);
  assert.deepEqual(revised.requirement.acceptanceCriteria,[{id:'AC1',description:criterion}]);
  await click(button('确认此需求版本'));
  const confirmed=await until(()=>work(created.workId),w=>w.state==='confirmed','same V2 confirmed');
  assert.equal(confirmed.requirement.id,revised.requirement.id);
  assert.equal(confirmed.run,null);
  assert.equal(confirmed.confirmation.revisionId,revised.requirement.id);
  assert.equal(confirmed.confirmation.requirementDigest,revised.requirement.digest);
  await show(criterion);
  await app.screenshot(join(root,'confirmed-doc-draft.png'));
  result.checks.push({id:'actual-explicit-doc-goal-v2-confirmed-no-run',created,draftId:draft.requirement.id,confirmed});
  assert.deepEqual(app.rendererErrors,[]);
  const groupRoot=join(userData,'bot-group-conversations');
  assert.deepEqual(existsSync(groupRoot)?readdirSync(groupRoot):[],[]);
  assert.equal(ordinary.state,'blocked','An unbound recommendation is a known rejection before native issuance');
  assert.match(ordinary.detail,/推荐模型未绑定/);
  result.status='passed';
}catch(error){
  result.status='failed';result.error=String(error);
  if(app)await app.screenshot(join(root,'actual-failure.png')).catch(()=>{});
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
      await app.mainEvaluate(quit,{label:'a005-owned-quit',synchronous:true});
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
