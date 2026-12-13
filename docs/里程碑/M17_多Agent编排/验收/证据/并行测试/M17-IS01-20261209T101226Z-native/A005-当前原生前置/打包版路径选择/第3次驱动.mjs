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
const bundle=realpathSync(join(parent,'a005-fixed-package/mac-arm64/WillYou.app'));
const binary=realpathSync(join(bundle,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(bundle,'Contents/Resources/app.asar'));
const build=read(join(parent,'a005-fixed-package-verification.json'));
assert.equal(sha(asar),build.asarSha256);
assert.equal(sha(binary),build.executableSha256);
const userData=realpathSync(join(root,'userData'));
const home=realpathSync(join(root,'home'));
const cliHome=realpathSync(join(root,'cli-home'));
const trustedRenderer=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const cli=realpathSync('/private/tmp/willyou-claude-2.1.334-c5DgDg7h/claude');
const installed=read(join(dirname(cli),'install-result.json'));
assert.equal(sha(cli),installed.executableSha256);
assert.equal(installed.version,'2.1.334');
const userDataIdentity=fileId(userData);
const resultPath=join(root,'actual.json');
assert(!existsSync(resultPath));
const result={caseId:'M17-A005',layer:'real packaged App executable-selection precondition only',commit:build.commit,asarSha256:build.asarSha256,sourcePatchSha256:build.sourcePatchSha256,start:new Date().toISOString(),status:'running',inputs:[],checks:[]};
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
  assert.deepEqual(fileId(userData),userDataIdentity);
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

try{
  app=await openElectron({userData,executable:binary,cwd:join(parent,'source'),inspectMain:true,
    env:{HOME:home,CFFIXED_USER_HOME:home,SMARTDD_CLI_HOME:cliHome,USERPROFILE:cliHome,CODEX_HOME:join(cliHome,'.codex'),CLAUDE_CONFIG_DIR:join(cliHome,'.claude'),XDG_CONFIG_HOME:join(cliHome,'config'),XDG_DATA_HOME:join(cliHome,'data'),XDG_CACHE_HOME:join(cliHome,'cache'),ZDOTDIR:cliHome,TMPDIR:join(root,'tmp')}});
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

  await click({selector:'[data-testid="nav-settings"]'});
  await click({selector:'.settings-nav button',text:'智能体'});
  await click({selector:'.m10-head-actions button',text:'新建智能体'});
  const row=await until(()=>obs(()=>Array.from(document.querySelectorAll('.m13-ts-item')).find(e=>e.querySelector('b')?.textContent==='Claude Code')?.getAttribute('data-tool')??null),Boolean,'identified Claude Code row');
  const claudeRow='.m13-ts-item[data-tool='+JSON.stringify(row)+']';
  const pathButton={selector:claudeRow+' button',text:'自定义路径…'};
  await click(pathButton);
  const field='.m13-field input';
  await click({selector:field});
  const selected=await obs(()=>{const e=document.activeElement;return e?.matches('.m13-field input')?e.value:null;});
  assert.equal(typeof selected,'string','custom path textbox is active');
  if(selected) {
    const select={key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,modifiers:4};
    await input('dispatchKeyEvent',{type:'keyDown',...select,commands:['selectAll']});
    await input('dispatchKeyEvent',{type:'keyUp',...select});
    const range=await obs(()=>{const e=document.activeElement;return [e.selectionStart,e.selectionEnd,e.value.length];});
    result.initialSelection=range;
    save();
    assert.deepEqual(range,[0,selected.length,selected.length],'the whole current executable path is selected');
  }
  await input('insertText',{text:cli});
  assert.equal(await obs(()=>document.activeElement?.value),cli);
  await click(button('检测并保存'));
  const version=await until(()=>obs(selector=>document.querySelector(selector)?.innerText??null,claudeRow),v=>v?.includes('2.1.334')&&v.includes('程序可启动'),'actual detected version');
  assert.match(version,/Claude Code/);
  await click(pathButton);
  assert(await until(()=>obs(path=>Array.from(document.querySelectorAll('.m13-field input')).some(e=>e.value===path),cli),Boolean,'reopen reports saved custom path'));
  await click(button('取消'));
  assert.deepEqual(app.rendererErrors,[]);
  result.checks.push({id:'current-build-saved-and-redetected-pinned-cli',version:'2.1.334',exeSha256:installed.executableSha256,providerRequestsIssued:0});
  result.status='passed';
}catch(error){
  result.status='failed';result.error=String(error);result.failureStack=error.stack?.split('\n').slice(0,5);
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
