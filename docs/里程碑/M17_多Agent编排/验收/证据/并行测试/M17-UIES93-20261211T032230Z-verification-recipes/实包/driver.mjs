import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.equal(root,'/private/tmp/willyou-verification-recipes.nzhbNL8d/app');
const workRoot=dirname(root);
const userData=join(root,'userData'),home=join(root,'home'),tmp=join(root,'tmp');
assert.deepEqual([realpathSync(userData),realpathSync(home),realpathSync(tmp)],[userData,home,tmp]);
const pack=join(workRoot,'package/mac-arm64/WillYou.app');
const executable=realpathSync(join(pack,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(pack,'Contents/Resources/app.asar'));
const processIdentity=realpathSync(join(pack,'Contents/Resources/native/willyou-process-identity'));
const packedUrl=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const manifest=JSON.parse(readFileSync(join(workRoot,'package-verified.json'),'utf8'));
assert.equal(sha(asar),manifest.after);assert.equal(sha(executable),manifest.executableSha256);
assert.equal(sha(processIdentity),manifest.native['native/willyou-process-identity'].after);
const seed=JSON.parse(readFileSync(join(root,'seed.json'),'utf8'));
const source=join(workRoot,'build-source'),{openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
const fingerprint=pid=>JSON.parse(execFileSync(processIdentity,[String(pid)],{encoding:'utf8',timeout:4000}));
const dbFile=join(userData,'smartdd.db');
const packedIdentity=targetId=>{
  const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
  const web=E.webContents.fromDevToolsTargetId(targetId);
  const contains=view=>view instanceof E.WebContentsView&&view.webContents===web||view.children.some(contains);
  return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),home:process.env.HOME,
    packaged:E.app.isPackaged,url:web?.getURL(),displays:E.screen.getAllDisplays().map(d=>d.bounds),
    windows:E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&contains(w.contentView)).map(w=>({bounds:w.getBounds(),visible:w.isVisible()}))};
};
const text=selector=>document.querySelector(selector)?.innerText??'';
const quit=expected=>{
  const {app}=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
  if(app.getPath('userData')!==expected)throw Error('Wrong isolated App before quit');
  setTimeout(()=>app.quit(),80);
  return true;
};
const card='[data-testid="bot-requirement-card"]',scope={projectId:seed.projectId,teamId:seed.teamId,workId:seed.workId,origin:seed.origin};
const body={packageAsar:manifest.after,actions:[],passed:false,sourceFixture:'actual F2 requirement and controlled settled preparation plan staged before launch'};
const persist=()=>writeFileSync(join(root,'ui-result.json'),JSON.stringify(body,null,2)+'\n',{mode:0o600});
let app,owner,target,own,focus=false;
async function guard(){
  assert(own&&target&&owner);
  assert.deepEqual(fingerprint(app.processId),owner);
  const found=(await app.cdp('Target.getTargetInfo')).targetInfo;
  assert.equal(found.targetId,target);assert.equal(found.url,packedUrl);
}
async function until(action,valid,label){
  let actual;
  const deadline=Date.now()+12000;
  while(Date.now()<deadline){actual=await action();if(valid(actual))return actual;await pause(85);}
  throw Error(label+' timed out: '+JSON.stringify(actual).slice(0,650));
}
async function measure(spec,point=null){await guard();return app.evaluate(expression(locate,spec,point));}
async function input(name,data){await guard();await app.cdp('Input.'+name,data);}
async function click(spec){
  const first=await until(async()=>{
    const p=await measure(spec);
    if(!p.clickable&&p.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:p.scroll.x,y:p.scroll.y,deltaX:0,deltaY:p.scroll.delta});
    if(p.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
    return p;
  },p=>p.clickable,'exact visible control '+JSON.stringify(spec));
  const stable=await stableHoverPoint({initial:first,measure:p=>measure(spec,p),
    move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
  assertFinalStablePoint(stable,await measure(spec,stable.point));
  for(const type of ['mousePressed','mouseReleased'])
    await input('dispatchMouseEvent',{type,x:stable.point.x,y:stable.point.y,button:'left',clickCount:1});
  body.actions.push({spec,point:stable.point,pid:owner.pid});persist();
}
const button=(selector,label)=>click({selector,text:label});
const read=async(selector)=>{await guard();return app.evaluate(expression(text,selector));};
try{
  app=await openElectron({userData,executable,cwd:source,inspectMain:true,env:{HOME:home,CFFIXED_USER_HOME:home,SMARTDD_CLI_HOME:home,USERPROFILE:home,
    TMPDIR:tmp,ZDOTDIR:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),DISABLE_AUTOUPDATER:'1',
    HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',NO_PROXY:'127.0.0.1,localhost',
    http_proxy:'http://127.0.0.1:9',https_proxy:'http://127.0.0.1:9',all_proxy:'http://127.0.0.1:9',no_proxy:'127.0.0.1,localhost'}});
  owner=fingerprint(app.processId);assert.equal(owner.state,'running');
  target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
  own=await app.mainEvaluate(expression(packedIdentity,target),{label:'a043-isolated-package-identity',synchronous:true});
  assert(own.packaged&&own.pid===owner.pid&&realpathSync(own.exe)===executable&&own.url===packedUrl&&own.userData===userData&&own.home===home);
  assert(own.windows.length===1&&own.windows[0].visible);
  const {bounds:b}=own.windows[0];
  assert(own.displays.some(d=>b.x<d.x+d.width&&b.x+b.width>d.x&&b.y<d.y+d.height&&b.y+b.height>d.y));
  body.target={owner,target,userData,home,window:b,verifiedDisplay:true};
  await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});focus=true;
  await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(seed.projectId)+'] [data-testid="sidebar-project-team"][aria-label^="进入 " ]'});
  const group='[data-testid="bot-group"]';
  await button(group+' .wy-bot-work-list button strong',seed.title);
  await click({selector:group+' button[aria-label="工作信息"]'});
  const materials=card+' .wy-bot-file-list';
  const before=await until(()=>read(materials),t=>t.includes('F2-verification.json'),'verified recipe attachment label');
  assert.equal([...before.matchAll(/独立验证专用/g)].length,9);
  assert(before.includes('验证配方'));
  await guard();const beforeWork=await app.invoke('botWorks.get',scope);
  assert.equal(beforeWork.state,'confirmed');assert.deepEqual(beforeWork.confirmation,seed.confirmation);
  await button(group+' button','运行启动预检');
  const list=async()=>{await guard();return app.invoke('botWorks.launchHistory',scope);};
  const receipts=await until(list,rows=>rows.length===1&&rows[0].state==='rejected','original blocked preflight');
  const receipt=receipts[0],authorization=receipt.checks.find(check=>check.key==='authorization');
  assert.equal(receipt.receipt.reason,'preflight-blocked');
  assert(receipt.checks.some(check=>check.key==='goal-and-plan'&&check.state==='verified'));
  assert.equal(authorization.state,'blocked');
  assert(authorization.actual.includes('当前确认稿已绑定 6 项软件验证配方'));
  assert(authorization.evidence.some(s=>s.id===seed.recipeSource.id&&s.digest===seed.recipeSource.digest));
  assert.equal(receipt.run,null);
  await until(()=>read(group),t=>t.includes('当前实际准入存在硬性受阻'),'actual rejected preflight in UI');
  if(!(await read(group)).includes('当前确认稿已绑定 6 项软件验证配方'))
    await button(group+' summary','原准备检查（历史，不代表当前已核）');
  await until(()=>read(group),t=>t.includes('当前确认稿已绑定 6 项软件验证配方'),'six original bound recipes in UI');
  const screenshot=join(root,'preflight.png');await guard();await app.screenshot(screenshot);
  body.confirmation=beforeWork.confirmation;body.recipeSource=seed.recipeSource;body.preflight={authorization,state:receipt.state,reason:receipt.receipt.reason,receiptId:receipt.receipt.id,run:receipt.run};
  body.evidenceScreenshotSha256=sha(screenshot);body.passed=true;persist();
}catch(error){body.error=String(error);persist();throw error;}
finally{
  if(app&&own){
    await guard();
    if(focus)await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});
    assert.equal(await app.mainEvaluate(expression(quit,userData),{label:'a043-quit-only-isolated-instance',synchronous:true}),true);
    const exit=await app.waitForExit(25000);
    assert.deepEqual(exit,{pid:owner.pid,code:0,signal:null});
    assert.equal(fingerprint(owner.pid).state,'stopped');
    await app.close();
    body.cleanup={exit,systemFocusEmulationRestored:true};persist();
    body.cleanup.sqlite=execFileSync('/opt/homebrew/bin/python3',['-c',
      'import sqlite3,sys; db=sqlite3.connect(sys.argv[1],uri=True); print(db.execute("PRAGMA integrity_check").fetchone()[0]); [print(db.execute("SELECT count(*) FROM "+t).fetchone()[0]) for t in ("bot_work_confirmations","bot_work_runs","agent_turns","bot_launch_preparations")]',
      pathToFileURL(dbFile).href+'?mode=ro&immutable=1'],{encoding:'utf8'}).trim().split('\n');
    assert.equal(body.cleanup.sqlite[0],'ok');
    if(body.passed)assert.deepEqual(body.cleanup.sqlite,['ok','1','0','1','1']);
    persist();
  }
}
