import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {openElectron} from './package-source/scripts/lib/electron-harness.mjs';

const base='/private/tmp/willyou-a041-run.NuTGnpmv',root=path.join(base,'package-boot-v2');
assert.equal(realpathSync(base),base);
mkdirSync(root,{mode:0o700});
const userData=path.join(root,'userData'),home=path.join(root,'home'),tmp=path.join(root,'tmp');
for(const directory of [userData,home,tmp])mkdirSync(directory,{mode:0o700});
const pin=JSON.parse(readFileSync(path.join(base,'package-verification.json'),'utf8'));
const appPath=path.join(base,'package-final/mac-arm64/WillYou.app');
assert.equal(pin.appPath,appPath);
const executable=path.join(appPath,'Contents/MacOS/WillYou'),resources=path.join(appPath,'Contents/Resources');
const archive=path.join(resources,'app.asar'),helper=path.join(resources,'native/willyou-process-identity');
const hash=name=>createHash('sha256').update(readFileSync(name)).digest('hex');
assert.equal(hash(executable),pin.executableSha256);
assert.equal(hash(archive),pin.asarSha256);
assert.equal(hash(helper),pin.native['native/willyou-process-identity']);
const identity=pid=>JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:3000,stdio:['ignore','pipe','ignore']}));
const url=pathToFileURL(archive+'/out/renderer/index.html').href;
const observation={at:new Date().toISOString(),asarSha256:pin.asarSha256,checks:[]};
const save=()=>writeFileSync(path.join(root,'actual-boot.json'),JSON.stringify(observation,null,2)+'\n',{mode:0o600});
let app,owner,target,devInode;
async function guard(){
  assert.equal(hash(helper),pin.native['native/willyou-process-identity']);
  const current=identity(app.processId),directory=lstatSync(userData);
  assert.equal(current.state,'running');
  assert.equal(current.startedAt,owner.startedAt);
  assert.equal(directory.dev+':'+directory.ino,devInode);
  const info=(await app.cdp('Target.getTargetInfo')).targetInfo;
  assert.equal(info.targetId,target.targetId);
  assert.equal(info.url,url);
}
try{
  const env={HOME:home,CFFIXED_USER_HOME:home,SMARTDD_CLI_HOME:home,USERPROFILE:home,TMPDIR:tmp,DISABLE_AUTOUPDATER:'1',
    HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',NO_PROXY:'127.0.0.1,localhost'};
  app=await openElectron({userData,executable,env,cwd:root,inspectMain:true});
  owner=identity(app.processId);
  assert.equal(owner.pid,app.processId);
  assert.equal(owner.state,'running');
  const layout=lstatSync(userData);
  devInode=layout.dev+':'+layout.ino;
  target=(await app.cdp('Target.getTargetInfo')).targetInfo;
  const processInfo=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');return{home:process.env.HOME,userData:E.app.getPath('userData'),pid:process.pid,executable:process.execPath,packaged:E.app.isPackaged};})()",{label:'a041-interrupted-package-boot-identity',synchronous:true});
  assert.deepEqual(processInfo,{home,userData,pid:owner.pid,executable,packaged:true});
  observation.checks.push('isolated-packaged-app-started');
  await app.waitFor("document.querySelector('[data-testid=nav-bots]')?.getBoundingClientRect().width>0",25000);
  await guard();
  const geometryExpr=`(()=>{
    const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
    const windows=E.BrowserWindow.getAllWindows();
    const previous=windows.map(w=>({usable:!!w.webContents,matched:w.webContents?.getURL().endsWith('/out/renderer/index.html')===true}));
    const contents=E.webContents.fromDevToolsTargetId(${JSON.stringify(target.targetId)});
    if(!contents||contents.getURL()!==${JSON.stringify(url)})return {previous,error:'exact bound WebContents missing'};
    const window=E.BrowserWindow.fromWebContents(contents);
    if(!window)return {previous,error:'bound WebContents has no browser window'};
    const bounds=window.getBounds();
    const display=E.screen.getDisplayMatching(bounds);
    return {previous,bounds,displayId:display.id,displays:E.screen.getAllDisplays().map(({id,bounds})=>({id,bounds}))};
  })()`;
  new Function('return '+geometryExpr);
  const geometry=await app.mainEvaluate(geometryExpr,{label:'a041-bound-test-window-geometry',synchronous:true});
  observation.geometry=geometry;
  assert(geometry?.bounds?.width>0&&geometry.bounds.height>0&&geometry.displays.some(display=>display.id===geometry.displayId));
  await guard();
  const position=await app.evaluate("(()=>{const button=document.querySelector('[data-testid=nav-bots]');const box=button?.getBoundingClientRect();if(!box||button.disabled)return null;const x=box.left+box.width/2,y=box.top+box.height/2;return button.contains(document.elementFromPoint(x,y))?{x,y}:null;})()");
  assert(position);
  for(const [type,button] of [['mouseMoved','none'],['mousePressed','left'],['mouseReleased','left']]){
    await guard();
    await app.cdp('Input.dispatchMouseEvent',{type,button,...position,clickCount:button==='left'?1:0});
  }
  await app.waitFor("!!document.querySelector('[data-testid=bot-library]')?.getBoundingClientRect().width",25000);
  await guard();
  assert.equal(await app.evaluate("document.querySelector('[data-testid=bot-library] h1')?.textContent?.trim()"),'Bots');
  observation.checks.push('actual-bots-navigation-visible');
  await app.screenshot(path.join(root,'bots-navigation.png'));
} catch(error) {
  observation.failure=String(error.message??error).slice(0,220);
  process.exitCode=1;
} finally {
  if(app){
    if(owner){
      const quitExpr=`(()=>{const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==${owner.pid}||E.app.getPath('userData')!==${JSON.stringify(userData)}||process.execPath!==${JSON.stringify(executable)})throw Error('wrong app');setTimeout(()=>E.app.quit(),60);return true})()`;
      try{new Function('return '+quitExpr);await app.mainEvaluate(quitExpr,{label:'a041-interrupted-package-boot-quit',synchronous:true,timeoutMs:10000});}
      catch{observation.quitRequestLost=true;}
      try{observation.exit=await app.waitForExit(45000);assert.equal(observation.exit.code,0);}
      catch{process.exitCode=1;}
    }
    await app.close();
    if(owner)observation.processAfter=identity(owner.pid).state;
    const db=path.join(userData,'smartdd.db');
    observation.dbSidecars=['-wal','-shm'].map(suffix=>existsSync(db+suffix));
    if(!observation.dbSidecars.every(found=>!found))process.exitCode=1;
  }
  observation.completedAt=new Date().toISOString();
  save();
  console.log(JSON.stringify(observation));
}
