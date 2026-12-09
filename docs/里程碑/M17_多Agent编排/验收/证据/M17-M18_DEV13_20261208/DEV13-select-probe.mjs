import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,existsSync,realpathSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),out=join(root,'DEV13-select-probe'),source=join(root,'DEV13-source'),executable=join(root,'DEV13-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),data=join(out,'data'),home=join(out,'home');
assert(root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out));
mkdirSync(data,{recursive:true});mkdirSync(home);
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex'),asar=join(root,'DEV13-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
assert.equal(sha(asar),'68fa2f4bb33b386df6bdfea7271af7c958bf5118f1fbb9b411b78b67cbaf8b4e');
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
const result={startedAt:new Date().toISOString(),asarSha256:sha(asar),executable,data,inputs:[],steps:[]};let app,target,pidIdentity;
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
const expr=(f,...v)=>'('+f.toString()+')('+v.map(x=>JSON.stringify(x)).join(',')+')';
async function guard(){assert(app&&target);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),pidIdentity);}
async function click(selector){
 const coords=await app.evaluate(expr(s=>{const e=document.querySelector(s);if(!e||e.matches(':disabled'))return null;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);return h&&(h===e||e.contains(h))?{x,y}:null;},selector));
 assert(coords,'exact real control not interactable: '+selector);await guard();
 for(const type of ['mouseMoved','mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...coords,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});
 result.inputs.push({kind:'click',selector,...coords});
}
const keys={Tab:[9,48],ArrowDown:[40,125],ArrowUp:[38,126],Home:[36,115],End:[35,119],Enter:[13,36],Escape:[27,53],Space:[32,49]};
async function key(name,modifiers=0){
 await guard();const [windowsVirtualKeyCode,nativeVirtualKeyCode]=keys[name],key=name==='Space'?' ':name,code=name==='Space'?'Space':name;
 for(const type of ['rawKeyDown','keyUp'])await app.cdp('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,nativeVirtualKeyCode,modifiers});
 result.inputs.push({kind:'page-key',name,modifiers,windowsVirtualKeyCode,nativeVirtualKeyCode});await pause(120);
}
async function active(){return app.evaluate("(()=>{const e=document.activeElement;return {tag:e?.tagName,label:e?.getAttribute('aria-label'),placeholder:e?.getAttribute('placeholder'),value:e?.value}})()");}
async function state(){return app.evaluate("(()=>{const e=document.querySelector('select[aria-label=\"模型筛选\"]');return {value:e?.value,index:e?.selectedIndex,options:[...(e?.options??[])].map(o=>({value:o.value,text:o.text})),rows:[...document.querySelectorAll('.wy-bot-library-list .wy-bot-row-link')].map(x=>x.getAttribute('aria-label')),focus:document.hasFocus()}})()");}
try{
 app=await openElectron({userData:data,executable,cwd:source,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,SMARTDD_USER_DATA:data,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()})),home:process.env.HOME}})()",{label:'original-private-probe',synchronous:true});
 assert.equal(info.pid,app.processId);assert.equal(info.exec,executable);assert.equal(info.data,data);assert.equal(info.home,home);assert(info.packaged);target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert(target.url.includes('/DEV13-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));pidIdentity=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();result.identity={info,target,pidIdentity};save();
 await app.waitFor('Boolean(document.querySelector("[data-testid=nav-bots]"))',12000);await click('[data-testid=nav-bots]');await app.waitFor("Boolean(document.querySelector('select[aria-label=\"模型筛选\"]')?.options?.length>1)",12000);
 await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});result.focusEmulation=true;result.before=await state();
 await click('.wy-bot-library-list input');
 for(let i=0;i<12;i++){
  const a=await active();result.steps.push({stage:'closed-keyboard-focus',a});
  if(a.label==='模型筛选'&&a.tag==='SELECT')break;
  await key('Tab');
 }
 const focused=await active();assert.equal(focused.label,'模型筛选');assert.equal(focused.tag,'SELECT');
 await key('ArrowDown');result.steps.push({stage:'closed-ArrowDown',state:await state()});
 if((await state()).value===result.before.value){await key('Enter');result.steps.push({stage:'closed-enter',state:await state()});}
 let after=await state();
 if(after.value===result.before.value){
  await key('Escape');result.steps.push({stage:'escape',state:await state(),active:await active()});
  // Actual closed keyboard with Option+Down followed by native navigation.
  if((await active()).label==='模型筛选'){
    await key('ArrowDown',1);await key('ArrowDown');await key('Enter');result.steps.push({stage:'option-down-enter',state:await state()});
  }
 }
 after=await state();result.after=after;result.result=after.value!==result.before.value&&after.rows.length<result.before.rows.length?'observed-pass':'observed-fail';await app.screenshot(join(out,'after.png'));
 await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});save();
}catch(error){result.error=String(error);result.result='observed-fail';save();if(app)try{await app.screenshot(join(out,'failure.png'));}catch{}}
finally{if(app){let error=null,exit=null;try{await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Not this isolated App');setTimeout(()=>E.app.quit(),50);return true})()",{label:'private-normal-quit'});exit=await app.waitForExit(25000);}catch(e){error=String(e);}result.exit={exit,error,rendererErrors:app.rendererErrors};writeFileSync(join(out,'instance.log'),app.logs());await app.close();}result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({result:result.result,error:result.error,before:result.before,after:result.after,steps:result.steps,exit:result.exit},null,2));}
