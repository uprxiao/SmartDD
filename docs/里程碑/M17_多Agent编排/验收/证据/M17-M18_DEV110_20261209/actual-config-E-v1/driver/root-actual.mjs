import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,realpathSync,existsSync,statSync,lstatSync,renameSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {runB006Edit,runB006Reopen,lexicalPreflight} from './b006-ui.mjs';
const root=realpathSync(dirname(dirname(fileURLToPath(import.meta.url))));assert.equal(root,'/private/tmp/willyou-dev110-b006-config.nWgWij');
const base=readFileSync('/private/tmp/willyou-bot-development-current-root','utf8').trim(),source=join(base,'DEV110-source'),manifest=join(base,'DEV110-source-manifest.json'),appPath=join(base,'DEV110-release/mac-arm64/WillYou.app'),asar=join(appPath,'Contents/Resources/app.asar'),exe=join(appPath,'Contents/MacOS/WillYou'),harness=join(source,'scripts/lib/electron-harness.mjs'),data=join(root,'userData'),home=join(root,'actual-ui-home'),tmp=join(root,'actual-ui-tmp'),db=join(data,'smartdd.db'),out=join(root,'actual-orchestration');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');assert.equal(sha(manifest),'0210b76f11d7ef2bcc045a00ee44687de3ffaae6f308cfed2e8282962332bbcb');assert.equal(sha(asar),'74a5b77cba7c0a046fdb937df1f1d96d8e4935ddc8377fc6b5fc7a045eeeb26b');assert.equal(sha(exe),'e443fe14bfd5836469e948910df2500861b397de69604e67b814a45b7969b630');
const fixture=JSON.parse(readFileSync(join(root,'evidence/fixture-closure.json'),'utf8'));assert(fixture.closed&&fixture.complete&&fixture.sidecars.length===0&&fixture.data===data&&fixture.database===db);assert.equal(sha(db),fixture.sha256);
const fileId=p=>{const s=statSync(p,{bigint:true});return {dev:String(s.dev),ino:String(s.ino)};};assert.deepEqual(fileId(db),{dev:fixture.dev,ino:fixture.ino});
for(const p of [root,data,home,tmp]){assert(p===realpathSync(p)&&!lstatSync(p).isSymbolicLink()&&!(lstatSync(p).mode&0o077));}
for(const x of ['-wal','-shm','-journal'])assert(!existsSync(db+x));
assert(!existsSync(out)&&!existsSync(join(root,'actual-edit-ui'))&&!existsSync(join(root,'actual-reopen-ui')));
const lexical=lexicalPreflight();
if(process.argv[2]==='--plan'){console.log(JSON.stringify({kind:'controlled local fixture exact isolated UI',sourceManifest:sha(manifest),asarSha256:sha(asar),exeSha256:sha(exe),dbSha256:sha(db),home,data,fixtureOnly:true,lexical,actions:['actual native B','search/explicit model/effort/save once','normal exit/reopen','actual native history V1 and V2'],noProviderRequest:true}));process.exit(0);}
assert(process.argv[2]==='--actual-once'&&process.env.WY_DEV110_B006_UI==='approved-local-synthetic-config-ui-only');
for(const k of Object.keys(process.env))if(!['PATH','LANG','LC_ALL','TZ','TMPDIR'].includes(k))delete process.env[k];
mkdirSync(out,{mode:0o700});for(const p of ['config','data','cache','tmp','.codex','.claude'])mkdirSync(join(home,p),{mode:0o700,recursive:true});
const result={schema:1,sourceManifest:sha(manifest),asarSha256:sha(asar),exeSha256:sha(exe),fixtureSha256:sha(join(root,'evidence/fixture-result.json')),startedAt:new Date().toISOString(),kind:'actual controlled synthetic configuration E; no actual provider/managed qualification',stages:[],nativeHandoffs:[]};
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});save();
const {openElectron,pause}=await import(pathToFileURL(harness).href);
const ps=pid=>{try{return execFileSync('/bin/ps',['-p',String(pid),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();}catch{return null;}};
const json=(p,o)=>{const temp=p+'.tmp';assert(!existsSync(temp)&&!existsSync(p));writeFileSync(temp,JSON.stringify(o,null,2)+'\n',{mode:0o600});renameSync(temp,p);};
const proxy='http://127.0.0.1:1',env={HOME:home,SMARTDD_CLI_HOME:home,SMARTDD_USER_DATA:data,TMPDIR:tmp,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:proxy,HTTPS_PROXY:proxy,ALL_PROXY:proxy,NO_PROXY:'localhost,127.0.0.1',http_proxy:proxy,https_proxy:proxy,all_proxy:proxy,no_proxy:'localhost,127.0.0.1'};
let seq=0; const renderer=pathToFileURL(asar+'/out/renderer/index.html').href;
async function actualPhase(phase){
 const stage={phase,startedAt:new Date().toISOString()};result.stages.push(stage);save();
 let app,owner,target,identity,windowId;
 try{
  app=await openElectron({userData:data,executable:exe,cwd:source,inspectMain:true,env});stage.pid=app.processId;
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exe:process.execPath,data:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,cwd:process.cwd(),packaged:E.app.isPackaged}})()",{label:'own-dev110-actual-identity',synchronous:true});
  assert.deepEqual(info,{pid:app.processId,exe,data,home,cliHome:home,cwd:source,packaged:true});
  owner=ps(app.processId);
  const helper=join(appPath,'Contents/Resources/native/willyou-process-identity');
  assert.equal(sha(helper),'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
  const birth=JSON.parse(execFileSync(helper,[String(app.processId)],{encoding:'utf8',timeout:5000}));
  assert(birth.schema===1&&birth.state==='running'&&birth.pid===app.processId&&/^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/.test(birth.startedAt));stage.birth=birth.startedAt;
  target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.url,renderer);identity=fileId(data);stage.identity=info;stage.owner=owner;stage.targetId=target.targetId;save();
  const guard=async()=>{assert(app&&owner&&target&&identity);assert.equal(ps(app.processId),owner);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,renderer);assert.equal(await app.evaluate('location.href'),renderer);assert.deepEqual(fileId(data),identity);};
  async function windowDetails(){
   await guard();
   const script="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');const c=E.webContents.fromDevToolsTargetId("+JSON.stringify(target.targetId)+");if(!c)throw Error('no own WebContents');const children=(v)=>v.children.map(x=>({visible:x.getVisible(),bounds:x.getBounds(),web:x instanceof E.WebContentsView?{id:x.webContents.id,url:x.webContents.getURL()}:null,children:children(x)}));return {targetWebContentsId:c.id,targetUrl:c.getURL(),focusedId:E.BaseWindow.getFocusedWindow()?.id??null,windows:E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()).map(w=>({id:w.id,title:w.getTitle(),visible:w.isVisible(),minimized:w.isMinimized(),focused:w.isFocused(),bounds:w.getBounds(),contentBounds:w.getContentBounds(),children:children(w.contentView)})),displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea,scaleFactor:d.scaleFactor}))}})()";
   new Function('return '+script);return app.mainEvaluate(script,{label:'own-dev110-base-window-read',synchronous:true});
  }
  function boundWindow(d){
   const match=v=>v.visible&&((v.web?.id===d.targetWebContentsId&&v.web?.url===renderer)||v.children.some(match));
   assert.equal(d.targetUrl,renderer);
   const w=d.windows.filter(x=>x.visible&&!x.minimized&&x.children.some(match));assert.equal(w.length,1,'one native visible base window containing exact page');
   assert(d.displays.some(disp=>{const b=w[0].bounds,r=disp.bounds;return Math.min(b.x+b.width,r.x+r.width)>Math.max(b.x,r.x)&&Math.min(b.y+b.height,r.y+r.height)>Math.max(b.y,r.y);}));
   if(windowId===undefined)windowId=w[0].id;else assert.equal(w[0].id,windowId);
   return w[0];
  }
  async function nativeSelect(request){
   await guard();const n=++seq,dir=join(out,'native-'+n);mkdirSync(dir,{mode:0o700});
   const details=await windowDetails(),w=boundWindow(details);
   const ready={schema:1,index:n,phase,pid:app.processId,owner,targetId:target.targetId,renderer,appPath,identity:info,windowId:w.id,window:w,request,at:new Date().toISOString()};
   const hand={index:n,phase,request,ready:true};result.nativeHandoffs.push(hand);save();
   json(join(dir,'ready.json'),ready);console.log('NATIVE_READY',n,phase,app.processId,request.label,request.targetText);
   const start=Date.now();let since=0,focusProof=null;
   while(Date.now()-start<180000){
    await guard();const d=await windowDetails(),cur=boundWindow(d),focused=cur.focused&&d.focusedId===cur.id,now=Date.now();
    if(focused){if(!since)since=now;if(!focusProof&&now-since>=3000){focusProof={schema:1,index:n,pid:app.processId,owner,targetId:target.targetId,windowId:cur.id,stableForegroundMs:now-since,at:new Date().toISOString(),details:d};json(join(dir,'focus.json'),focusProof);hand.focusStableMs=focusProof.stableForegroundMs;save();console.log('NATIVE_FOCUS_STABLE',n,focusProof.stableForegroundMs);}}
    else{since=0;if(focusProof)throw Error('actual owned native foreground lost after stable handoff; no queued input');}
    if(existsSync(join(dir,'stop.txt')))throw Error('native tester stopped without further input');
    const file=join(dir,'receipt.json');if(existsSync(file)){
     assert(focusProof&&focused&&now-since>=3000,'continuous foreground');
     const r=JSON.parse(readFileSync(file,'utf8'));assert(r.actualNative===true&&r.index===n&&r.label===request.label&&r.targetValue===request.targetValue&&r.observedOption===request.targetText&&r.owner===owner&&r.pid===app.processId&&r.targetId===target.targetId&&r.windowId===cur.id&&r.appPath===appPath&&r.tool==='cua'&&r.menuClosed===true&&r.focusLoss===false&&r.toolDenied===false&&r.stableForegroundMs>=3000);
     hand.confirmed=true;hand.receipt=r;save();return r;
    }
    await pause(250);
   }
   throw Error('bounded native handoff waiting without real system choice');
  }
  const audit=async(stageName,version)=>{await guard();const end=Date.now()+15000;let v;do{v=await readonlyAudit(stageName,version,false,stage);if(v.ready)return v;await pause(200);}while(Date.now()<end);return v;};
  const options={app,guard,audit,nativeSelect,output:join(root,phase==='edit'?'actual-edit-ui':'actual-reopen-ui')};
  if(phase==='edit')await runB006Edit(options);else await runB006Reopen(options);
  stage.businessPassed=true;
 }catch(e){stage.failure=String(e);save();}
 finally{
  if(app){
   let normal=null,err=null;try{const quit="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+"||process.execPath!=="+JSON.stringify(exe)+")throw Error('Not own App');setTimeout(()=>E.app.quit(),50);return true})()";new Function('return '+quit);await app.mainEvaluate(quit,{label:'own-dev110-normal-quit',synchronous:true});normal=await app.waitForExit(45000);}catch(e){err=String(e);}
   const pid=app.processId;stage.exit={pid,normal,error:err,rendererErrorsCount:app.rendererErrors.length};await app.close();stage.exit.pidAfter=ps(pid);save();
  }
  if(stage.businessPassed&&stage.exit?.normal?.code===0&&stage.exit?.pidAfter===null&&stage.exit.rendererErrorsCount===0){
   try{stage.closedAudit=await readonlyAudit(phase+'-closed',2,true,stage);assert(stage.closedAudit?.ready);}catch(e){stage.closedAuditError=String(e);}
  }
  stage.finishedAt=new Date().toISOString();save();
 }
 return !!stage.businessPassed&&stage.exit?.normal?.code===0&&stage.exit?.pidAfter===null&&stage.exit?.rendererErrorsCount===0&&!stage.closedAuditError;
}
// Readonly audit is bound to the exact seeded private userData; adapter implementation supplied by independent executor.
async function readonlyAudit(stageName,version,closed,stage){
 const adapter=join(root,'driver','audit-config-v2.py');
 assert.equal(sha(adapter),'6d211aecad94bca901c5eed765c5c1b04fc0c59710e721d2cdb5a7377d7b9fc9');
 assert.equal(sha(join(root,'driver','known-catalog-contract-v2.json')),'b6fa48bc1a2fb6aecfcad7822a61754de54db5332eaed41f55b7877a5316ab88');
 const args=[adapter,'verify',String(version),'--pid',String(stage.pid),'--birth',stage.birth,'--epochs',stage.phase==='edit'?'1':'2',...(closed?['--closed']:[])];
 return JSON.parse(execFileSync('/Library/Frameworks/Python.framework/Versions/3.11/bin/python3',args,{encoding:'utf8',timeout:12000,maxBuffer:8*1024*1024}));
}
try{
 const ok=await actualPhase('edit');if(ok)await actualPhase('reopen');
 result.success=result.stages.length===2&&result.stages.every(s=>s.businessPassed&&s.exit?.normal?.code===0&&s.exit?.pidAfter===null&&s.exit?.rendererErrorsCount===0&&!s.closedAuditError)&&result.nativeHandoffs.length===3&&result.nativeHandoffs.every(h=>h.confirmed);
}catch(e){result.failure=String(e);result.success=false;}
finally{result.finishedAt=new Date().toISOString();save();}
console.log(JSON.stringify({success:result.success,stages:result.stages.map(s=>({phase:s.phase,passed:s.businessPassed,failure:s.failure,exit:s.exit,closedAuditError:s.closedAuditError})),nativeHandoffs:result.nativeHandoffs.map(h=>({index:h.index,confirmed:h.confirmed,label:h.request.label}))}));if(!result.success)process.exitCode=1;
