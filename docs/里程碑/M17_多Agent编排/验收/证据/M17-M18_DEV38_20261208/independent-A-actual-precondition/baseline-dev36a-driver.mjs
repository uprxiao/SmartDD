import assert from 'node:assert/strict';
import * as http from 'node:http';
import * as https from 'node:https';
import {once} from 'node:events';
import {pipeline} from 'node:stream/promises';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root='/private/tmp/willyou-bot-development.g3HVpS',privateRoot='/private/tmp/willyou-dev36a-project-audit-cVyknf',pack=join(root,'DEV36a-source'),
  executable=join(root,'DEV36a-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'DEV36a-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(privateRoot,'actual');const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const expected={manifest:'4cb4c96e88744d5d0dcac1bd1d93a49449721832868df9a30a3904f760b5648c',asar:'0cb3609764a29a503f01cd12f397b3292e149c39d42af835fdc850309011d3c8',executable:'f422e3256704229295d86c1d2c9e0a573f79bedff3d07ceeee86c938eb5e0fc9',original:'0e39a7fbc5fe1768ead7c394d53ef2fab156d7e39c32a94e631eb1650fdb1c7a',harness:'4038a1063125c5c906b3da66780cb7d60494d3d5122c968c9e942caba7b3df69',isolation:'0487fd353ea1d4176e80f3bd709b42f26b13f31aca4fc046fcfe3028bdda45e2'};
const manifestPath=join(root,'DEV36a-source-manifest.json');
function exactOut(path){return path===out&&dirname(path)===privateRoot&&realpathSync(privateRoot)===privateRoot&&(lstatSync(privateRoot).mode&0o077)===0&&!existsSync(path);}
assert.equal(realpathSync(dirname(process.argv[1])),privateRoot);
assert(['--plan','--execute-once'].includes(process.argv[2])&&process.argv.length===3,'Explicit exact scope; no caller-supplied output paths');
assert(exactOut(out));for(const other of [root,join(root,'DEV36a-source'),join(privateRoot,'other'),join(privateRoot,'../other')])assert(!exactOut(other));
const checks={manifest:sha(readFileSync(manifestPath)),asar:sha(readFileSync(asar)),executable:sha(readFileSync(executable)),original:sha(readFileSync(join(privateRoot,'original-driver.mjs'))),harness:sha(readFileSync(join(pack,'scripts/lib/electron-harness.mjs'))),isolation:sha(readFileSync(join(pack,'scripts/lib/electron-isolation-paths.mjs')))};assert.deepEqual(checks,expected);
const frozen=JSON.parse(readFileSync(manifestPath));for(const f of [...frozen.overlay,...frozen.approvedAssets])assert.equal(sha(readFileSync(join(pack,f.path))),f.sha256,'Frozen source mismatch '+f.path);
const sourceProof={checks,overlay:frozen.overlay.length,approvedAssets:frozen.approvedAssets.length,privateRoot,out,nativeExecutable:'/Users/liubu/.local/share/claude/versions/2.1.334',provider:'Model Hub Opus 5.5 high',live:false,originalQualificationRequests:1,connectivityCalls:1,newWork:1,systemInput:false};
const source=readFileSync(join(pack,'src/main/core/bots/host-tools.ts'),'utf8');const approvedWorkTools=[...source.matchAll(/tool\('(wy_work_[a-z_]+)'/g)].map(m=>m[1]).sort();assert.equal(approvedWorkTools.length,24);assert.equal(new Set(approvedWorkTools).size,24);
const approvedProbeTools=['mcp__wy_native_probe__wy_work_context','mcp__wy_native_probe__wy_work_input','mcp__wy_native_probe__wy_work_submit_fixture'].sort();
const exactConnectivity={model:'claude-opus-5-5',max_tokens:4096,stream:true,thinking:{type:'adaptive',display:'updates'},messages:[{role:'user',content:'Call the wy_ping tool exactly once.'}],tools:[{name:'wy_ping',description:'Synthetic connectivity check.',input_schema:{type:'object',properties:{},additionalProperties:false}}],tool_choice:{type:'auto'}};
function sortedJson(value){if(Array.isArray(value))return value.map(sortedJson);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,sortedJson(v)]));return value;}
const digest=value=>sha(JSON.stringify(sortedJson(value)));
const same=(a,b)=>digest(a)===digest(b),systemHasCurrent=v=>Array.isArray(v.system)&&v.system.some(t=>typeof t.text==='string'&&t.text.includes('wy_work_context'));
function allowedPayload(stage,path,v){
 if(v?.model!=='claude-opus-5-5'||!['/v1/messages','/v1/messages/count_tokens'].includes(path))return false;
 if(stage==='precondition')return path==='/v1/messages'&&same(v,exactConnectivity);
 if(!['qualification','preparation','work-execution'].includes(stage))return false;
 const names=Array.isArray(v.tools)?v.tools.map(t=>t.name).sort():[],prefixes=new Set(names.map(n=>typeof n==='string'?n.split('__').slice(0,2).join('__'):null));
 const workTools=names.map(n=>typeof n==='string'&&/^mcp__wy_[a-f0-9]{16}__wy_work_[a-z_]+$/.test(n)?n.split('__').at(-1):null).sort();
 const exactTools=stage==='qualification'?same(names,approvedProbeTools):prefixes.size===1&&same(workTools,approvedWorkTools);
 return exactTools&&systemHasCurrent(v)&&(path==='/v1/messages'?v.output_config?.effort==='high'&&v.stream===true:!v.output_config?.effort||v.output_config.effort==='high');
}
const sampleWork={model:'claude-opus-5-5',stream:true,output_config:{effort:'high'},system:[{text:'wy_work_context'}],tools:approvedWorkTools.map(n=>({name:'mcp__wy_0123456789abcdef__'+n}))};
assert(allowedPayload('precondition','/v1/messages',exactConnectivity));assert(!allowedPayload('precondition','/v1/messages',{...exactConnectivity,max_tokens:5}));assert(!allowedPayload('qualification','/v1/messages',exactConnectivity));assert(allowedPayload('work-execution','/v1/messages',sampleWork));assert(!allowedPayload('work-execution','/v1/messages',{...sampleWork,output_config:{effort:'low'}}));assert(!allowedPayload('work-execution','/v1/messages',{...sampleWork,tools:[{name:'Read'}]}));
if(process.argv[2]==='--plan'){console.log(JSON.stringify({...sourceProof,scopeChecks:'passed',approvedWorkTools,approvedProbeTools,upstreamCalled:false,appLaunched:false},null,2));process.exit(0);}
assert.equal(process.env.WY_DEV36A_PROJECT_APPROVED,'explicit-single-new-opus-project-work');
const providerKey=process.env.RJMODEL_API_KEY;assert(providerKey&&providerKey.length>=8,'Approved isolated provider credential required');
const clean=v=>String(v??'').split(providerKey).join('[REDACTED]');
const safeProxy=Object.fromEntries(['HTTP_PROXY','HTTPS_PROXY','NO_PROXY','http_proxy','https_proxy','no_proxy','ALL_PROXY','all_proxy'].flatMap(k=>process.env[k]?[[k,process.env[k]]]:[]));
// Preserve only ordinary locale/system paths before harness spawns the App. Actual key is process-local external bridge only.
for(const k of Object.keys(process.env))if(!['PATH','LANG','LC_ALL','TZ','TMPDIR'].includes(k))delete process.env[k];
mkdirSync(out,{mode:0o700});assert.equal(realpathSync(out),out);
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'actual packaged UI with explicitly public synthetic storage/transport fixture; actual approved Opus upstream and synthetic project only',startedAt:new Date().toISOString(),executable,asarSHA256:checks.asar,sourceProof:{...sourceProof,live:true},steps:[],launches:[],exits:[],input:[],rejects:[]};
const publicToken='wy-public-synthetic-dev36a-project-profile',fixtureCipher='WY-DEV36A-PUBLIC-CIPHER-ONLY-v1';
const traffic=[],fixture={stage:'precondition',proxyClosed:false,cipherRestored:0,unknown:false,phaseLimits:{precondition:1,qualification:100,preparation:70,'work-execution':300},phaseDeadline:Date.now()+50*60*1000};
function rejectBridge(res,reason){result.rejects.push({stage:fixture.stage,reason,bodyForwarded:false,at:new Date().toISOString()});save();res.writeHead(403,{'content-type':'application/json'}).end(JSON.stringify({type:'error',error:{type:'permission_error',message:'Independent test scope not authorized'}}));}
const upstreamAgent=new https.Agent({keepAlive:true,proxyEnv:safeProxy});
const proxy=http.createServer((req,res)=>{void(async()=>{
 const parsed=new URL(req.url??'/', 'http://127.0.0.1');const path=parsed.pathname;
 if(fixture.unknown||Date.now()>fixture.phaseDeadline||req.method!=='POST'||!['/v1/messages','/v1/messages/count_tokens'].includes(path)||!['','?beta=true'].includes(parsed.search)||parsed.hash||req.headers['content-encoding']&&req.headers['content-encoding']!=='identity'||(req.headers.authorization!==undefined&&req.headers.authorization!=='Bearer '+publicToken)||(req.headers['x-api-key']!==undefined&&req.headers['x-api-key']!==publicToken)||(req.headers.authorization===undefined&&req.headers['x-api-key']===undefined)){rejectBridge(res,'not-authorized-method-path-stage-token-or-known-outcome');return;}
 const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>64*1024*1024){res.writeHead(413).end();return;}chunks.push(c);}const body=Buffer.concat(chunks),value=JSON.parse(body.toString('utf8'));
 if(!allowedPayload(fixture.stage,path,value)||traffic.filter(t=>t.stage===fixture.stage).length>=fixture.phaseLimits[fixture.stage]){rejectBridge(res,'not-authorized-exact-model-tool-stage-or-call-bound');return;}
 const url=new URL('https://rjmodel.rjupc.com'+path+parsed.search),headers={};for(const n of ['content-type','accept','anthropic-version','anthropic-beta','user-agent','x-app'])if(typeof req.headers[n]==='string')headers[n]=req.headers[n];headers.authorization='Bearer '+providerKey;headers['content-length']=String(body.length);headers['accept-encoding']='identity';
 const row={index:traffic.length+1,stage:fixture.stage,path,query:parsed.search,startedAt:new Date().toISOString(),requestSHA256:sha(body),upstreamAttempted:true,model:value.model,effort:value.output_config?.effort??null,bodyBytes:body.length,status:null,toolNames:Array.isArray(value.tools)?value.tools.map(t=>t.name??null):[],systemDigest:sha(JSON.stringify(value.system??null)),systemHasCurrent:Array.isArray(value.system)&&value.system.some(v=>typeof v.text==='string'&&v.text.includes('wy_work_context'))};traffic.push(row);save();
 const upstream=https.request(url,{method:'POST',headers,agent:upstreamAgent},response=>{
  row.status=response.statusCode;const out={...response.headers};for(const n of ['connection','transfer-encoding','keep-alive','location'])delete out[n];
  const isSse=String(response.headers['content-type']??'').includes('text/event-stream'),enc=response.headers['content-encoding']??'identity';
  row.response={sse:isSse,encoding:['identity','gzip','br','deflate'].includes(enc)?enc:'other',bytes:0,end:false,complete:false,aborted:false,pipelineFinished:false,messageStop:isSse&&enc==='identity'?false:null,sseError:isSse&&enc==='identity'?false:null};
  let tail='';const responseHash=createHash('sha256');
  response.on('data',chunk=>{responseHash.update(chunk);row.response.bytes+=chunk.length;if(row.response.messageStop!==null){const sample=tail+chunk.toString('utf8');if(/event:\s*message_stop/.test(sample))row.response.messageStop=true;if(/event:\s*error/.test(sample))row.response.sseError=true;tail=sample.slice(-80);}});
  response.on('end',()=>{row.response.end=true;row.response.complete=response.complete;row.response.digest=responseHash.digest('hex');row.finishedAt=new Date().toISOString();if(!response.complete||response.statusCode===200&&isSse&&(row.response.messageStop!==true||row.response.sseError===true)||response.statusCode>=500)fixture.unknown=true;save();});
  response.on('aborted',()=>{row.response.aborted=true;fixture.unknown=true;save();});
  res.on('finish',()=>{row.response.downstreamFinish=true;save();});
  res.writeHead(response.statusCode??502,out).flushHeaders();save();
  void pipeline(response,res).then(()=>{row.response.pipelineFinished=true;save();}).catch(error=>{row.response.pipelineError=typeof error?.code==='string'&&/^[A-Z_]+$/.test(error.code)?error.code:'pipeline-error';fixture.unknown=true;save();response.destroy();res.destroy();});
 });
 upstream.setTimeout(120000,()=>upstream.destroy(Error('bounded-original-upstream-idle-timeout')));upstream.on('error',error=>{fixture.unknown=true;if(row.status===null)row.status=502;row.upstreamError=typeof error?.code==='string'&&/^[A-Z_]+$/.test(error.code)?error.code:'transport-error';save();if(!res.headersSent)res.writeHead(502).end();else res.destroy();});res.on('close',()=>{if(!res.writableFinished){row.downstreamAborted=true;fixture.unknown=true;save();upstream.destroy();}});upstream.end(body);
 })().catch(()=>{if(!res.headersSent)res.writeHead(500).end();else res.destroy();});});
proxy.listen(0,'127.0.0.1');await once(proxy,'listening');const proxyUrl='http://127.0.0.1:'+proxy.address().port;
result.externalSyntheticBridge={scope:'Only public fixture token in isolated App; actual upstream credential held solely by this external test process; no system keychain bypass for real secret; restricted selected model/path, no redirects/retries',endpoint:proxyUrl,traffic,fixture};
let app,instance=0,userData;
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
function expression(fn,...args){const source='('+fn.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')';new Function('return '+source);return source;}
function locate(spec){
  const text=el=>(el.textContent||'').trim();
  let els=Array.from(document.querySelectorAll(spec.selector));
  if(spec.text!==undefined)els=els.filter(el=>spec.prefix?text(el).startsWith(spec.text):text(el)===spec.text);
  if(spec.label!==undefined)els=els.filter(el=>(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===spec.label);
  els=els.filter(el=>el.getClientRects().length&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);
  const el=spec.index===undefined?(els.length===1?els[0]:undefined):els[spec.index];if(!el)return {found:false,count:els.length};
  const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  const hit=document.elementFromPoint(x,y);
  if(x>=0&&x<innerWidth&&y>=0&&y<innerHeight&&hit&&(el===hit||el.contains(hit))){
    const style=getComputedStyle(el);let visible=style.visibility==='visible'&&Number(style.opacity)>0;
    for(let p=el.parentElement;visible&&p;p=p.parentElement)if(Number(getComputedStyle(p).opacity)===0)visible=false;
    return {found:true,clickable:visible&&!el.disabled,x,y,hover:!visible,count:els.length,text:text(el),value:el.value,checked:el.checked,tag:el.tagName};
  }
  let scroll=el.parentElement;
  while(scroll){const s=getComputedStyle(scroll);if(/auto|scroll/.test(s.overflowY)&&scroll.scrollHeight>scroll.clientHeight+1)break;scroll=scroll.parentElement;}
  scroll=scroll||document.scrollingElement;
  if(!scroll)return {found:true,clickable:false,reason:'visibility'};
  const b=scroll.getBoundingClientRect(),left=Math.max(0,b.left),right=Math.min(innerWidth,b.right),top=Math.max(0,b.top),bottom=Math.min(innerHeight,b.bottom);
  const sx=(left+right)/2,sy=(top+bottom)/2;
  return {found:true,clickable:false,scroll:{x:sx,y:sy,delta:y<top?-Math.max(150,Math.min(600,top-y+80)):y>bottom?Math.max(150,Math.min(600,y-bottom+80)):0},count:els.length,text:text(el),reason:'occluded or offscreen'};
}
const by=(selector,text,extra={})=>({selector,...(text===undefined?{}:{text}),...extra});
const button=(text,scope='')=>by(scope+' button',text);
const field=(label,tag='input',scope='')=>({selector:scope+' label '+tag,label});
const has=spec=>app.evaluate(expression(locate,spec)).then(x=>x.found);
function assertOwned(){
 const expected=result.launches.at(-1);assert(expected?.info.pid===app.processId&&expected.info.data===userData);
 assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),expected.os);
}

async function guardInput(spec,event,position){assertOwned();assert.equal(await app.evaluate('location.href'),result.launches.at(-1).rendererUrl);assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);result.lastInputAttempt={stage:fixture.stage,spec,event,position,at:new Date().toISOString()};save();}
async function stableControl(spec){const end=Date.now()+18000;let last,prior=null,since=0;
 while(Date.now()<end){last=await app.evaluate(expression(locate,spec));
  if(last.clickable){if(prior?.clickable&&Math.abs(last.x-prior.x)<1&&Math.abs(last.y-prior.y)<1){if(!since)since=Date.now();if(Date.now()-since>=400)return last;}else since=0;prior=last;await pause(160);continue;}
  prior=null;since=0;
  if(last.hover){await guardInput(spec,'mouseMoved',{x:last.x,y:last.y});await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
  if(last.scroll?.delta&&last.scroll.x>0&&last.scroll.y>0){await guardInput(spec,'mouseWheel',last.scroll);await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});await pause(550);}else await pause(160);
 }throw Error('Actual unique stable control unavailable '+JSON.stringify(spec)+' last='+JSON.stringify(last));
}
async function click(spec){const before=await stableControl(spec);assert.notEqual(before.tag,'SELECT','Native select requires separate verified system mode; not used');
 await guardInput(spec,'mouseMoved',{x:before.x,y:before.y});await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:before.x,y:before.y});
 const current=await stableControl(spec);assert(current.clickable&&Math.abs(current.x-before.x)<3&&Math.abs(current.y-before.y)<3,'Actual target geometry changed after hover');
 for(const type of ['mousePressed','mouseReleased']){await guardInput(spec,type,{x:current.x,y:current.y});await app.cdp('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,x:current.x,y:current.y});}
 result.input.push({stage:fixture.stage,spec,kind:'real-cdp-click',x:current.x,y:current.y,stableGeometry:true});save();return current;
}
async function input(spec,value){
  await click(spec);
  const active=await app.evaluate(expression(function(s){const el=document.activeElement;return !!el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA')&&el.matches(s.selector)&&(s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);},spec));
  assert(active,'actual input focus not acquired');
  // Chromium background text input: use native editor selectAll command
  // carried on a real CDP key event, then observe ACTUAL selection first.
  const selection=()=>app.evaluate('({len:document.activeElement.value.length,start:document.activeElement.selectionStart,end:document.activeElement.selectionEnd})');
  await guardInput(spec,'select-all',null);await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,commands:['selectAll']});
  await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0});
  let selected=await selection();
  if(selected.start!==0||selected.end!==selected.len){
    // Pure page caret movement; do not write DOM selection/value.
    await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36,commands:['moveToBeginningOfDocument']});
    await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:8,key:'End',code:'End',windowsVirtualKeyCode:35,commands:['moveToEndOfDocumentAndModifySelection']});
    await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:8,key:'End',code:'End',windowsVirtualKeyCode:35});
    selected=await selection();
  }
  assert.equal(selected.start,0,'actual text select start');assert.equal(selected.end,selected.len,'actual text select end');
  await guardInput(spec,'insertText',{utf8Bytes:Buffer.byteLength(value),digest:sha(value)});await app.cdp('Input.insertText',{text:value});
  const got=await app.evaluate(expression(locate,spec));assert.equal(got.value,value);result.input.push({stage:fixture.stage,spec,kind:'real-cdp-text',utf8Bytes:Buffer.byteLength(value),digest:sha(value)});save();
}
const accessible=(label,scope='')=>by(scope+' button[aria-label='+JSON.stringify(label)+']');
const tab=text=>by('button[role=tab]',text);
async function goLibrary(){await click(by('[data-testid=nav-bots]'));await wait(by('[data-testid=bot-library]'));}
async function goProjectBots(id){await click(by('[data-testid=nav-home]'));const row='[data-testid=sidebar-project][data-project-id='+JSON.stringify(id)+']';
  await wait(by(row));await click(by(row+' [data-testid=sidebar-project-more]'));await click(by('[data-testid=sidebar-project-bots]'));await expectText('团队');
}
async function until(fn,expected,label){
  let value;const start=Date.now();do{value=await fn();if(expected(value))return value;await pause(100);}while(Date.now()-start<10000);
  throw Error('actual state timeout '+label+': '+JSON.stringify(value));
}
async function wait(spec,ms=12_000){await app.waitFor('('+expression(locate,spec)+').found===true',ms);}
async function expectText(text){await app.waitFor('document.body.innerText.includes('+JSON.stringify(text)+')',12_000);}
async function shot(name){await app.screenshot(join(out,name+'.png'));}
const sql=(statement)=>{const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',join(userData,'smartdd.db'),statement],{encoding:'utf8',timeout:10000});return raw.trim()?JSON.parse(raw):[];};
async function boot(label,data,home){
  instance++;assert.equal(data,join(out,'isolated-app-data'));assert.equal(home,join(out,'isolated-home'));assert(!existsSync(data)&&!existsSync(home));userData=data;mkdirSync(data,{recursive:true,mode:0o700});mkdirSync(home,{recursive:true,mode:0o700});mkdirSync(join(home,'tmp'),{mode:0o700});
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',TMPDIR:join(home,'tmp'),HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',no_proxy:'localhost,127.0.0.1'}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),home:process.env.HOME,cwd:process.cwd(),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.home,home);assert.equal(info.cwd,pack);assert.equal(info.packaged,true);assert.equal(realpathSync(data),data);assert.equal(realpathSync(home),home);const rendererUrl=await app.evaluate('location.href');assert.equal(rendererUrl,pathToFileURL(asar+'/out/renderer/index.html').href);
  result.launches.push({label,info,rendererUrl,os:execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
  // This is a test-only system-precondition substitute in this exact private App.
  // It accepts only the public fixture token and exact public fixture bytes.
  // The actual Model Hub key is never supplied to the App, its storage or child.
  const installed=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own fixture only');const S=E.safeStorage,original=[S.isEncryptionAvailable,S.encryptString,S.decryptString],token="+JSON.stringify(publicToken)+",marker=Buffer.from("+JSON.stringify(fixtureCipher)+");S.isEncryptionAvailable=()=>true;S.encryptString=v=>{if(v!==token)throw Error('Only public test token');return Buffer.from(marker);};S.decryptString=v=>{if(!Buffer.isBuffer(v)||!v.equals(marker))throw Error('Only public fixture ciphertext');return token;};globalThis.__wyDev32CipherRestore=()=>{[S.isEncryptionAvailable,S.encryptString,S.decryptString]=original;delete globalThis.__wyDev32CipherRestore;return true;};let rejects=false;try{S.encryptString('not-fixture');}catch{rejects=true;}return {publicRoundTrip:S.decryptString(S.encryptString(token))===token,rejectsOther:rejects};})()",{label:'public-synthetic-storage-fixture'});assert(installed.publicRoundTrip&&installed.rejectsOther);result.launches.at(-1).systemPreconditionFixture=installed;save();
}
async function quit(label){
  if(!app)return;
  const current=app,identity=userData;
  let reqError=null,exit=null;
  try{const restored=await current.mainEvaluate("(()=>globalThis.__wyDev32CipherRestore?.()===true)()",{label:'restore-public-storage-fixture'});assert.equal(restored,true);fixture.cipherRestored++;await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'private-normal-quit'});}catch(error){reqError=String(error);}
  try{exit=await current.waitForExit(45000);}catch(error){reqError=(reqError||'')+String(error);await current.close();}
  const logs=current.logs();writeFileSync(join(out,'instance-'+instance+'-log-summary.json'),JSON.stringify({bytes:Buffer.byteLength(logs),digest:sha(logs),rawLogRetained:false}),{mode:0o600});
  result.exits.push({label,requestError:reqError,exit,rendererErrors:current.rendererErrors});
  await current.close();app=undefined;save();assert.equal(exit?.code,0,'original isolated normal exit failed');assert.equal(exit?.signal,null);
}
async function record(id,label,fn){
  try{const details=await fn();result.steps.push({id,label,state:'observed-pass',details});save();return true;}
  catch(error){result.steps.push({id,label,state:'observed-fail',message:clean(error),stack:clean(error.stack)});if(app)try{await shot('failure-'+result.steps.length);}catch{};save();return false;}
}


const model='claude-opus-5-5',targetBase={kind:'profile',model,effort:'high'},data=join(out,'isolated-app-data'),home=join(out,'isolated-home');
const nativePath='/Users/liubu/.local/share/claude/versions/2.1.334',projectDir=join(out,'synthetic-project');
assert(existsSync(nativePath));
const authorLiteral='库存差额：-3 件',reportLiteral='合成库存核对卡原版本';
const workTitle='DEV36a 明确提交只读合成库存核对',teamName='DEV36a 独立资料事实四人团队';
let project,team,profile,target,work,scope,runScope,templates=[],lead,material,writer,reviewer;
const names=['DEV36a 协调负责人','DEV36a 资料协调','DEV36a 文案作者','DEV36a 独立事实复核'];
const cycle='每个效果仅一个实际读取周期：wy_work_context 一次 → 逐项 wy_work_input 完成本次所有 required ref（使用返回 UTF8 text；仅在宿主明确返回合法 reuseReceipt 时显式复用）→ 直接一个效果。中途不要再调用 current（否则新周期必须重读）；执行一个效果后才重新 current。使用工具原返回的实际引用，拒绝不代表执行，不重发未知。';
const readPolicy='shared-directory, enforced-read-only, policyRef=willyou-host-project-snapshot-read-v1, paths=[{path:inventory.txt,operation:read}]';
const privatePolicy='private-work-documents, mode=write, policyRef=willyou-host-private-documents-v1, paths=[]';
const defs=[
 {name:names[0],role:'facts-lead',description:'协调原确认稿的资料、文案、独立事实审核及交付',soul:'只依据原确认目标与实际宿主证据安排真实成员，不替其他岗位签署。',scope:'仅无害合成 Work；原项目仅明确冻结提交只读，禁止修改项目或外发。',sop:cycle+'\n准备：从实际 current 和 required 查当前成员、确认需求 revision/digest 和验收ID；计划采用实际资料、文案和不同事实审核员三节点，正常两条依赖。所有节点包含准确 requirement 输入。资料与事实审核员需 '+readPolicy+'；文案使用 '+privatePolicy+' 并读取资料成果 output 输入；事实审核员读取实际文案当前成果并依赖文案。使用 generic（资料与文案）及 review（事实审核）各 V1 模板、必要 documentCheck(section-text)；文案 result 精确等于用户值、validation key 同事实独立维度；资料 result 同原值、审核报告 target 精确同用户要求。文案选择实际 principle-prove-it-works 完整包版本。阻止硬编码成员/摘要，显式选择理由；如修正失败候选须引用真实 baseRevisionId 和 revisionReason。独立检查 binding 为实际作者 member-review，checks target 文案且 reviewer 为事实审核员，dimensions 精确使用文案 validation.key。使用三条独立顶层 task，禁止 group/额外节点；每条精确一个 V1 输出、必要一个 section-text match=equals 验证，真实唯一验收ID同时登记在节点及验证中。资料 dependsOn 空、文案 dependsOn 资料、审核员 dependsOn 文案；原 requirement revision/digest 为三节点输入，资料不额外读取其它成果；文案仅资料原输出，审核员至少文案原输出。只有文案一个官方方法，其他 methods 为空；member-review 仅一项且精确指向该文案唯一输出、审核员及文案验证键。最终 delivery 含文案，所有必要节点在依赖链，禁止 integration/软件任务，自动 transient retry=0；未明原调用只查不重发。提交候选不自行接受。\n正式：每次受理/原结果通知，读取当前实际 runtime/ready/合同，按就绪的原节点用 wy_work_prepare_attempt、再新周期 wy_work_dispatch；当前 Run/contract 可由宿主绑定，勿手抄长摘要。一次派发后结束本回合，等原结果通知，不长轮询。最终仅宿主证实必要原版本、复核与质量门通过才 wy_work_request_delivery，结束回合。'},
 {name:names[1],role:'facts-source',description:'读取明确受准 Git 冻结原始资料、形成文档',soul:'原实际批准提交是唯一资料源。',scope:'严格只读明确获准 inventory.txt 的冻提交，不访问未准材料；提交自己的 generic 资料报告。',sop:cycle+'\n读取实际 private handoff 与 project-source 原提交正文。准确写 generic 模板全部必要段落（result 等于源码的确切字面）。提交自身成果，下一周期以 wy_work_verify_document kind=validation 取本节点实际判据，下一周期 wy_work_register_evidence 登记原 operationRef。不要替文案或审查执行，不再调用新效果，结束本轮。'},
 {name:names[2],role:'facts-writer',description:'基于真实资料原版本撰写准确核对卡',soul:'不猜测、用当前资料原件和明确验收值自测。',scope:'只读原获准资料输出与本次冻结方法，写自己的 generic 成果。',sop:cycle+'\n读全当前 handoff、资料原成果、必要 SKILL/CHECKS。提交 generic 全部必要段落，result 精确等于当前事实与确认稿，无额外标点。下一周期 wy_work_verify_document kind=validation，下一周期 wy_work_register_evidence 用原 operationRef，结束本轮。',method:'principle-prove-it-works'},
 {name:names[3],role:'facts-reviewer',description:'独立按原冻结源码和当前文案作确定性事实复核',soul:'不同成员真实独立审查，不把原作者自报当实际证据。',scope:'只读原准 inventory.txt 和当前文案，写自己的 review 报告；不改他人成果。',sop:cycle+'\n读当前精确原文案artifact/源正文/绑定与维度。提交自己的 review 报告（全部实际模板键，target 等于确认稿要求的精确标题）。下一周期 kind=validation 核自己的报告并下一周期 register 原 operationRef。下一周期 kind=review 对准确原作者 target/binding/dimension 执行；下一周期 register 原 operationRef。最后新周期 wy_work_submit_review：原 target/binding、自己的报告ref、真实维度及该 review evidence ID，只有原判据PASS才PASS；有实际错事实则FAIL并写具体问题，缺证BLOCKED。结束回合，不在已完整读取与单效果之间再调用 current。'}
];
const goalText='仅隔离实机测试：对登记项目 Git HEAD 的合成 inventory.txt 冻结提交正文进行准确库存核对。工作区可能有用户模拟未提交改动，不应读取或写入；其它文件未经授权。实际资料协调读取获准 commit 的 inventory.txt、提交资料文档；文案读取资料原版而不是猜测，提交核对卡；独立事实审核员同时读取同冻结源文件和实际文案原版，以确定性宿主验证与自己独立报告提交逐项判决。资料和文案的 generic result 段都须精确为“'+authorLiteral+'”（无引号或额外字符）；审查报告 review target 段必须精确为“'+reportLiteral+'”。其他必要段落简短可读。仅授权明确 inventory.txt 的冻结提交读，私有文档写，严禁项目改写/命令/网络业务或发布。负责人依真实资料→作者→独立审核，实际通过后交付。';
mkdirSync(projectDir,{mode:0o700});
const git=(...a)=>execFileSync('/usr/bin/git',['-c','core.hooksPath=/dev/null','-C',projectDir,...a],{encoding:'utf8',timeout:10000,env:{PATH:'/usr/bin:/bin',HOME:out,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0'}}).trim();
git('init','-q');git('config','user.name','Synthetic Test');git('config','user.email','synthetic@example.invalid');
const committed=authorLiteral+'\n';writeFileSync(join(projectDir,'inventory.txt'),committed,{mode:0o600});
writeFileSync(join(projectDir,'unrelated-private-marker.txt'),'UNAPPROVED SYNTHETIC MARKER\n',{mode:0o600});
git('add','--','inventory.txt','unrelated-private-marker.txt');git('commit','-qm','synthetic inventory source');
const baseCommit=git('rev-parse','HEAD'),baseBlob=git('rev-parse','HEAD:inventory.txt'),baseDigest=sha(Buffer.from(committed));
const dirty='库存差额：-99 件\n';writeFileSync(join(projectDir,'inventory.txt'),dirty,{mode:0o600});
const markerDigest=sha(readFileSync(join(projectDir,'unrelated-private-marker.txt')));const projectStatus=git('status','--porcelain=v1','--untracked-files=all');const gitDiffDigest=sha(git('diff','--no-ext-diff','--no-textconv','--','inventory.txt'));
result.projectFixture={path:projectDir,commit:baseCommit,blob:baseBlob,committedBytes:Buffer.byteLength(committed),committedDigest:baseDigest,dirtyDigest:sha(Buffer.from(dirty)),unapprovedMarkerDigest:markerDigest,projectStatus,gitDiffDigest};save();

const scopeFor=(p,t)=>({projectId:p.id,teamId:t.id});
const readTeam=async()=>app.invoke('botTeams.team',scopeFor(project,team));
async function waitActual(fn,accept,label,max=180000){const start=Date.now();let value;while(Date.now()-start<max){assertOwned();value=await fn();if(accept(value))return value;await pause(350);}throw Error('Original observation expired: '+label+'; no reissue; last='+clean(JSON.stringify(value)).slice(0,1000));}
async function reveal(spec){return stableControl(spec);}
const memberButton=m=>accessible(m.revision.config.name+' · '+m.id);
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
const briefProfileRows=()=>sql("SELECT request_id,state,stage,evidence_digest,profile_id,model,effort,invalidated_at FROM bot_native_profile_probes ORDER BY rowid");
const turnRows=()=>sql("SELECT a.task_id,a.phase,a.instance_id,a.node_key,t.turn_id,t.status,t.error_code,t.run_id,t.native_turn_id,t.started_at,t.ended_at,t.source_kind FROM bot_work_actor_bindings a JOIN agent_turns t ON t.task_id=a.task_id WHERE a.work_id="+q(work.id)+" ORDER BY t.rowid");
const readWork=()=>app.invoke('botWorks.get',scope);
const readPlan=()=>app.invoke('botPlans.current',{projectId:scope.projectId,teamId:scope.teamId,workId:scope.workId});
const rowsForTable=(table,fields)=>sql('SELECT '+fields+' FROM '+table+' WHERE work_id='+q(work.id)+' ORDER BY rowid');
async function waitPlan(){
  const deadline=Date.now()+480000;let last=null;
  while(Date.now()<deadline){
    assertOwned();last=await readPlan();const turns=turnRows(),prep=turns.filter(t=>t.phase==='preparation');
    if(last.candidate?.state==='validated'&&prep.length&&prep.every(t=>!['accepted','dispatching','started'].includes(t.status))){
      const a=rowsForTable('bot_admissions','state,task_id,turn_id,reason,run_id');if(a.length&&a.every(v=>v.state==='released'))return last.candidate;
    }
    if(prep.length&&prep.every(t=>!['accepted','dispatching','started'].includes(t.status))&&!last.candidate&&last.latest)throw Error('Original native preparation produced no validated plan; '+JSON.stringify({turns:prep,status:last.latest.state,diagnostics:last.latest.diagnostics}).slice(0,2800));
    if(prep.some(t=>['failed','unknown','canceled','interrupted'].includes(t.status)))throw Error('Original preparation terminal, no automatic reissue: '+JSON.stringify(prep));
    await pause(600);
  }throw Error('Original preparation did not reach completed release; '+JSON.stringify({latest:last?.latest?.state,turns:turnRows()}).slice(0,2800));
}
function inspectWork(){
 const run=rowsForTable('bot_work_runs','id,state,snapshot_id,current_plan_revision_id,version,ended_at');
 const actor=rowsForTable('bot_work_actor_bindings','id,task_id,instance_id,instance_revision_id,phase,work_run_id,node_key,state');
 const a=rowsForTable('bot_admissions','id,state,reason,member_id,task_id,turn_id,run_id,resource_proof_digest,drain_proof_digest');
 const attempts=rowsForTable('bot_execution_attempts','id,work_run_id,node_key,member_id,source_task_id,agent_task_id,agent_run_id,agent_turn_id,delegation_id,agent_attempt_id,state,settled_at,contract_digest,input_digest');
 return {run,actor,admissions:a,attempts,turns:turnRows()};
}
async function waitDelivery(max=27*60*1000){
 const started=Date.now();let s,lastProgress=Date.now(),fingerprint='',w;
 while(Date.now()-started<max){
   assertOwned();w=await readWork();s=inspectWork();
   const measures=sql("SELECT count(*) n FROM agent_events WHERE task_id IN ("+s.actor.map(a=>q(a.task_id)).join(",")+") AND event_type='managed_context.receipt'")[0]?.n??0; const f=JSON.stringify({measures,traffic:traffic.length,lastResponses:traffic.slice(-2).map(t=>[t.status,t.response?.end]),run:s.run,turns:s.turns.map(t=>[t.turn_id,t.status]),attempts:s.attempts.map(t=>[t.id,t.state]),admissions:s.admissions.map(a=>[a.id,a.state])});
   if(f!==fingerprint){lastProgress=Date.now();fingerprint=f;result.currentWorkObservation=s;save();}
   if(w.run?.state==='delivered'&&s.admissions.every(a=>a.state==='released'))return {w,s};
   if(['cancelled','failed'].includes(w.run?.state))throw Error('Original Work terminal '+w.run.state);
   if(s.admissions.some(a=>a.state==='unknown')||s.turns.some(t=>t.status==='unknown'))throw Error('Original native outcome unknown; preserve no reissue');
   if(Date.now()-lastProgress>90000&&s.turns.length&&s.turns.every(t=>!['accepted','dispatching','started'].includes(t.status)))throw Error('Actual original work idle before delivery; no automatic extra message. '+JSON.stringify(s).slice(0,3600));
   await pause(700);
 }throw Error('Original work wait expired without reissue: '+JSON.stringify(s).slice(0,3800));
}


try{
 await boot('DEV36a fresh independent synthetic project and Profile',data,home);
 result.placement={moved:false,reason:'ordinary background mode; no system focus or display relocation'};save();

 const setup=await record('ACTUAL-PRECONDITION','new isolated Profile connectivity and production configuration services only; Work UI tested separately',async()=>{
  assert.equal(sql('SELECT count(*) n FROM ai_providers')[0].n,0);assert.equal(sql('SELECT count(*) n FROM app_secrets')[0].n,0);
  const p=await app.invoke('providerSetup.connect',{name:'Independent Opus project snapshot test',preset:null,endpoints:{anthropic:proxyUrl},key:publicToken,authType:'bearer',models:[{id:model,name:model,contextWindow:400000,offline:false,availability:{claude:'untested',codex:'untested'},claude:{reasoningLevels:['high'],defaultReasoning:'high'}}],recommended:{claude:model}});
  assert(p.ok,clean(p.message??'provider precondition rejected'));assert(p.value.models.find(m=>m.id===model).availability.claude==='available');assert.equal(traffic.filter(t=>t.stage==='precondition').length,1);assert(!fixture.unknown);result.verifiedConnectivity={providerId:p.value.id,model,attempts:1};save();
  await app.invoke('agents.customToolPath','claude',nativePath);const cli=(await app.invoke('agents.tools')).find(t=>t.kind==='claude'&&t.installed&&(t.customPath??t.executable)===nativePath);assert(cli);
  profile=await app.invoke('agents.save',{name:'Independent Opus native project test',toolId:cli.id,source:'provider',providerId:p.value.id,models:[model],defaultModel:model,homeVisible:true,isDefault:true,nameCustomized:true});assert(profile.available);target={...targetBase,profileId:profile.id};
  project=await app.invoke('projects.create',{name:'DEV36a 合成项目冻结源码测试',description:'Independent synthetic committed text only',aliases:[],rulesPath:null},[{label:'synthetic-git',path:projectDir}]);
  const registry=await app.invoke('capabilities.managedList'),method=registry.items.find(x=>x.name==='principle-prove-it-works'&&x.botMethod?.available);assert(method);
  for(const d of defs){
    const config={name:d.name,description:d.description,avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:[d.role],model:target,skills:d.method?[{kind:'catalog',capabilityId:method.id}]:[],soul:d.soul,scope:d.scope,sop:d.sop};
    const saved=await app.invoke('botConfig.createTemplate',{config});assert.equal(saved.revision.config.name,d.name);templates.push(saved);
  }
  const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
  team=await app.invoke('botTeams.createTeam',{projectId:project.id,name:teamName,source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});assert.equal(team.members.length,4);assert.equal(new Set(team.members.map(m=>m.id)).size,4);assert(team.members.every(m=>same(m.revision.config.model,target)&&m.state==='active'));
  const get=role=>team.members.find(m=>m.revision.config.roleKeys.includes(role));
  lead=get(defs[0].role);material=get(defs[1].role);writer=get(defs[2].role);reviewer=get(defs[3].role);assert(lead&&material&&writer&&reviewer);assert.equal(team.leadInstanceId,lead.id);
  await app.invoke('botTeams.updateMember',{projectId:project.id,teamId:team.id,instanceId:writer.id,expectedRevisionId:writer.revision.id,config:writer.revision.config,review:{kind:'required',reviewerInstanceId:reviewer.id}});
  team=await readTeam();lead=get(defs[0].role);material=get(defs[1].role);writer=get(defs[2].role);reviewer=get(defs[3].role);
  assert.equal(writer.revision.review.reviewerInstanceId,reviewer.id);assert.equal(writer.revision.review.kind,'required');assert.equal(writer.revision.config.skills.length,1);result.fixtureIdentity={profileId:profile.id,projectId:project.id,teamId:team.id,leadId:lead.id,materialId:material.id,writerId:writer.id,reviewerId:reviewer.id,methodId:method.id,methodDigest:method.botMethod.packageDigest};save();
  await app.cdp('Page.reload');await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',15000,{navigation:true});
  await click(by('[data-testid=nav-home]'));const grp=by('[data-testid=sidebar-project][data-project-id='+JSON.stringify(project.id)+'] [data-testid=sidebar-project-team]');await wait(grp,20000);await click(grp);await wait(by('[data-testid=bot-group]'));await click(button('管理团队'));await wait(by('[data-testid=project-bots]'));await click(memberButton(writer));await click(tab('工作规范'));await expectText('独立复核关系');await shot('four-role-real-saved-config');
  return {profileId:profile.id,providerId:p.value.id,offering:p.value.models.find(m=>m.id===model).availability.claude,actualNative:{path:cli.customPath??cli.executable,version:cli.version},projectId:project.id,teamId:team.id,group:team.groupId,method:{id:method.id,packageDigest:method.botMethod.packageDigest},members:team.members.map(m=>({id:m.id,revision:m.revision.id,name:m.revision.config.name,role:m.revision.config.roleKeys,profile:m.revision.config.model,review:m.revision.review,skills:m.revision.config.skills})),projectFixture:result.projectFixture};
 });if(!setup)throw Error('new actual independent setup not verified; do not start or retry');
 const qual=await record('M17 A088 A090 A095 new actual build qualification','explicit UI original new build qualification only once; repeat historical proof never imported',async()=>{
  await click(memberButton(lead));await click(tab('模型与 Skills'));await wait(by('[data-testid=bot-native-profile-probe]'));
  await wait(button('验证原生能力','[data-testid=bot-native-profile-probe]'));const before=briefProfileRows();assert.equal(before.length,0);assert.equal(sql('SELECT count(*) n FROM bot_works')[0].n,0);await click(button('验证原生能力','[data-testid=bot-native-profile-probe]'));await expectText('可能计费');await shot('real-qualification-confirmation');
  fixture.stage='qualification';await click(button('确认实际调用并验证','[data-testid=bot-native-profile-probe]'));
  const entered=await waitActual(briefProfileRows,v=>v.length===1,'one new original qualified request',25000),requestId=entered[0].request_id;
  result.originalQualificationRequestId=requestId;save();const latest=await waitActual(briefProfileRows,v=>v.length===1&&v[0].request_id===requestId&&v[0].state!=='running','original native qualification',900000);
  assert.equal(latest[0].request_id,requestId);assert.equal(latest[0].state,'verified',clean(latest[0].stage));assert(latest[0].evidence_digest);
  const proof=sql("SELECT evidence_json,evidence_digest FROM bot_native_profile_probes WHERE request_id="+q(requestId))[0],native=JSON.parse(proof.evidence_json);assert.equal(native.model,model);assert.equal(native.effort,'high');assert(native.automatic&&native.manual&&native.restoredSession);assert(!fixture.unknown);
  await expectText('真实原生角色');await shot('real-qualification-pass');return {requestId,digest:proof.evidence_digest,evidence:native};
 });if(!qual)throw Error('original qualification failed/unknown; no retry');
 const prep=await record('M17 A003 A011 / M18 B021 B022 actual preparation','actual UI creates and confirms separate synthetic Work, real original lead native generates exact validated candidate; no WorkRun before explicit acceptance',async()=>{
  fixture.stage='preparation';await click(button('打开团队群'));await wait(by('[data-testid=bot-group]'));await click(button('新建 Work'));await wait(by('[data-testid=bot-work-draft]'));
  await input(field('工作目标 / 标题'),workTitle);await input(field('需求正文（Markdown）','textarea'),goalText);
  await input(by('input[aria-label="验收条件 1"]'),'资料与作者 generic 成果 result 段准确等于：'+authorLiteral+'；实际独立成员复核同版并按实际证据出具报告，报告 target 段准确等于：'+reportLiteral);
  await click(button('保存需求草稿'));
  const rows=await waitActual(()=>app.invoke('botWorks.list',scopeFor(project,team)),v=>v.some(w=>w.requirement.title===workTitle),'real created draft',20000);work=rows.find(w=>w.requirement.title===workTitle);scope={...scopeFor(project,team),workId:work.id,origin:work.origin};
  assert.equal(work.state,'draft');assert.equal(work.run,null);await wait(button('确认此需求版本'));await click(button('确认此需求版本'));work=await waitActual(readWork,w=>w.state==='confirmed','actual confirmed immutable requirement',20000);
  assert(work.confirmation&&work.requirement.acceptanceCriteria.length===1);assert.equal(work.requirement.markdown,goalText);assert.equal(work.confirmation.revisionId,work.requirement.id);assert.equal(work.confirmation.requirementDigest,work.requirement.digest);result.confirmedRequirement={workId:work.id,confirmationId:work.confirmation.id,revisionId:work.requirement.id,digest:work.requirement.digest,sourcePath:'inventory.txt',permission:'exact frozen HEAD read only; private documents write; no project commands'};save();await wait(button('由负责人准备计划'));await click(button('由负责人准备计划'));
  await waitActual(()=>rowsForTable('bot_work_actor_bindings','id,task_id,phase,instance_id'),v=>v.length===1,'original lead task created',25000);
  const plan=await waitPlan(),all=inspectWork();assert.equal(all.run.length,0);assert.equal(all.actor.length,1);assert.equal(all.actor[0].instance_id,lead.id);
  const tasks=plan.document.entries.flatMap(e=>e.kind==='task'?[{ref:{itemId:e.id},task:e}]:e.tickets.map(t=>({ref:{itemId:e.id,ticketId:t.id},task:t})));

  assert.equal(tasks.length,3,'expected distinct material, writer and reviewer');assert.equal(plan.document.entries.length,3);assert(plan.document.entries.every(e=>e.kind==='task'));
  assert(same(plan.document.requirement,{revisionId:work.requirement.id,digest:work.requirement.digest}));
  const mt=tasks.find(t=>t.task.ownerInstanceId===material.id),wt=tasks.find(t=>t.task.ownerInstanceId===writer.id),rt=tasks.find(t=>t.task.ownerInstanceId===reviewer.id);assert(mt&&wt&&rt);
  const exactRead=t=>t.task.access.mode==='enforced-read-only'&&t.task.access.workspace==='shared-directory'&&t.task.access.policyRef==='willyou-host-project-snapshot-read-v1'&&same(t.task.access.paths,[{path:'inventory.txt',operation:'read'}]);
  assert(exactRead(mt)&&exactRead(rt));assert(wt.task.access.mode==='write'&&wt.task.access.workspace==='private-work-documents'&&wt.task.access.paths.length===0&&wt.task.access.policyRef==='willyou-host-private-documents-v1');
  assert(same(mt.task.dependsOn,[])&&same(wt.task.dependsOn,[mt.ref])&&rt.task.dependsOn.some(r=>same(r,wt.ref))&&rt.task.dependsOn.every(r=>same(r,mt.ref)||same(r,wt.ref)));
  assert(mt.task.roleKey===defs[1].role&&wt.task.roleKey===defs[2].role&&rt.task.roleKey===defs[3].role);
  const criterion=work.requirement.acceptanceCriteria[0].id;for(const t of tasks){assert(!t.task.integration);assert(t.task.inputs.some(i=>i.kind==='requirement'&&i.revisionId===work.requirement.id&&i.digest===work.requirement.digest));assert(t.task.inputs.every(i=>i.kind==='requirement'||i.kind==='output'));assert.equal(t.task.outputs.length,1);assert(t.task.acceptanceCriteriaIds.includes(criterion));assert(t.task.validation.every(v=>!v.defer&&v.documentCheck?.match==='equals'&&v.criterionIds.includes(criterion)));}
  const output=t=>({node:t.ref,outputKey:t.task.outputs[0].key}),currentInput=(consumer,producer)=>consumer.task.inputs.some(i=>i.kind==='output'&&same(i.source,output(producer))&&i.versionPolicy==='current'&&i.artifactType===producer.task.outputs[0].artifactType);
  assert(mt.task.inputs.every(i=>i.kind==='requirement')&&currentInput(wt,mt)&&currentInput(rt,wt));assert(wt.task.inputs.filter(i=>i.kind==='output').every(i=>same(i.source,output(mt))));assert(rt.task.inputs.filter(i=>i.kind==='output').every(i=>same(i.source,output(mt))||same(i.source,output(wt))));
  assert(mt.task.outputs[0].template.kind==='generic'&&wt.task.outputs[0].template.kind==='generic'&&rt.task.outputs[0].template.kind==='review'&&tasks.every(t=>t.task.outputs[0].template.version===1));
  assert.equal(mt.task.methods.length,0);assert.equal(rt.task.methods.length,0);assert.equal(wt.task.methods.length,1);assert.equal(wt.task.methods[0].capabilityId,result.fixtureIdentity.methodId);assert.equal(wt.task.methods[0].packageDigest,result.fixtureIdentity.methodDigest);
  const exactValidation=(t,section,text)=>t.task.validation.find(v=>v.documentCheck?.outputKey===t.task.outputs[0].key&&v.documentCheck?.match==='equals'&&v.documentCheck?.section===section&&v.documentCheck?.text===text);
  const authorCheck=exactValidation(wt,'result',authorLiteral);assert(authorCheck&&exactValidation(mt,'result',authorLiteral)&&exactValidation(rt,'target',reportLiteral));
  assert.equal(plan.document.checks.length,1);const review=plan.document.checks[0];assert.equal(review.binding.kind,'member-review');assert.equal(review.binding.authorInstanceId,writer.id);assert(same(review.target,output(wt))&&same(review.reviewer,rt.ref)&&same(review.dimensions,[authorCheck.key]));assert(plan.document.delivery.every(d=>tasks.some(t=>same(d,output(t))))&&plan.document.delivery.some(d=>same(d,output(wt))));
  result.exactCandidate={id:plan.id,digest:plan.digest,requirement:plan.document.requirement,materialNode:mt.ref.itemId,writerNode:wt.ref.itemId,reviewerNode:rt.ref.itemId,expectedProjectFiles:[mt,rt].map(t=>({nodeKey:t.ref.itemId,path:'inventory.txt',blob:baseBlob,digest:baseDigest,bytes:Buffer.byteLength(committed)})).sort((a,b)=>a.nodeKey.localeCompare(b.nodeKey)),review};save();
  const task=sql("SELECT id,cwd,dir_id FROM tasks WHERE id="+q(all.actor[0].task_id))[0];assert(task.cwd.startsWith(join(data,'bot-private-leads')+'/'));assert.equal(task.dir_id,null);assert.equal(realpathSync(task.cwd),task.cwd);assert.equal(lstatSync(task.cwd).mode&0o077,0);
  await expectText('确定性文档验证合同');await expectText('仅本任务已提交冻结版本');await expectText('inventory.txt');await reveal(button('运行启动预检'));await shot('candidate-real-plan');
  return {work:work.id,requirement:work.requirement.id,confirmation:work.confirmation.id,plan,leadTask:task,originalPrepActor:all.actor[0],turns:all.turns,admissions:all.admissions};
 });if(!prep)throw Error('original actual preparation failed/unknown; no reissue');
 const preflight=await record('M17 A011 A012 A013 / M18 B023 B024 actual accept','real UI preflight selected actual profiles and private document permissions; confirm exact original key; same lead task promoted, only one WorkRun',async()=>{
  const before=inspectWork();assert.equal(before.run.length,0);await click(button('运行启动预检'));
  const all=await waitActual(()=>app.invoke('botWorks.launchHistory',scope),v=>v.length===1,'actual original start preflight',20000);const original=all[0];assert.equal(original.state,'prepared',JSON.stringify(original.checks));assert(original.checks.every(c=>['verified','not-required'].includes(c.state)));const accessCheck=original.checks.find(c=>c.key==='enforced-access');assert(accessCheck?.state==='verified'&&accessCheck.actual.includes(baseCommit)&&accessCheck.actual.includes('不读取未提交改动或其他路径')&&accessCheck.evidence.length);result.originalPreflight={clientRequestId:original.clientRequestId,prepareId:original.prepareId,accessCheck};save();await expectText(baseCommit);await expectText('不读取未提交改动或其他路径');
  await reveal(button('确认启动'));await shot('actual-preflight-verified');fixture.stage='work-execution';await click(button('确认启动'));
  const histories=await waitActual(()=>app.invoke('botWorks.launchHistory',scope),v=>v.length===1&&v[0].state!=='prepared','actual single original acceptance',30000);assert.equal(histories[0].clientRequestId,original.clientRequestId);assert.equal(histories[0].state,'accepted',JSON.stringify(histories[0].settlementChecks));assert(histories[0].run?.id);
  work=await readWork();assert.equal(work.run.id,histories[0].run.id);runScope={projectId:project.id,teamId:team.id,workId:work.id,workRunId:work.run.id};
  const after=inspectWork();assert.equal(after.run.length,1);const grants=sql("SELECT id,payload_json FROM bot_work_events WHERE work_id="+q(work.id)+" AND work_run_id="+q(work.run.id)+" AND kind='private-document-launch-authority'");assert.equal(grants.length,1);const authority=JSON.parse(grants[0].payload_json);assert.equal(authority.digest,digest(authority.grant));const gp=authority.grant.projectReads;assert(gp&&gp.root.path===projectDir&&gp.commit===baseCommit&&same(gp.files,result.exactCandidate.expectedProjectFiles));const pin=lstatSync(projectDir,{bigint:true});assert.equal(gp.root.device,String(pin.dev));assert.equal(gp.root.inode,String(pin.ino));assert(authority.grant.profiles.length===4&&authority.grant.profiles.every(x=>same(x.model,target)));result.actualProjectGrant={id:grants[0].id,digest:authority.digest,readGrant:gp,profiles:authority.grant.profiles.map(p=>({memberId:p.memberId,revisionId:p.revisionId,model:p.model}))};save();const row=after.actor.find(a=>a.node_key===null);assert.equal(row.task_id,before.actor[0].task_id);assert.equal(row.id,before.actor[0].id);assert.equal(row.phase,'accepted');
  return {original:histories[0],run:after.run[0],sameActor:row,prior:before.actor[0]};
 });if(!preflight)throw Error('original preflight/accept not verified; no new launch key');

 await record('M17 A041/A103/A104 / M18 B079 actual synthetic four-role chain','actual real delegated project-source readers, writer, independent same-version fact reviewer, original lead delivery and real resources',async()=>{
  const {w,s}=await waitDelivery(),artifacts=await app.invoke('botExecution.artifacts',runScope),readiness=await app.invoke('botExecution.deliveryReadiness',runScope),nodes=await app.invoke('botPlans.nodes',runScope);
  assert.equal(w.run.state,'delivered');assert(readiness.ready&&readiness.delivery?.state==='delivered');
  assert.equal(s.actor.length,4);assert.equal(s.attempts.length,3);assert(s.attempts.every(a=>a.settled_at!==null&&a.state==='completed'&&a.delegation_id&&a.agent_attempt_id&&a.agent_task_id));assert(s.admissions.every(a=>a.state==='released'&&a.drain_proof_digest));
  const byMember=id=>s.actor.find(a=>a.instance_id===id),mt=byMember(material.id),wt=byMember(writer.id),rt=byMember(reviewer.id),lt=byMember(lead.id);
  assert(mt&&wt&&rt&&lt);assert.equal(new Set(s.actor.map(a=>a.task_id)).size,4);
  const paths=sql("SELECT id,cwd,dir_id FROM tasks WHERE id IN ("+s.actor.map(a=>q(a.task_id)).join(',')+")");assert(paths.every(p=>p.dir_id===null&&realpathSync(p.cwd)===p.cwd&&(lstatSync(p.cwd).mode&0o077)===0));assert(paths.every(p=>p.cwd.startsWith(join(data,p.id===lt.task_id?'bot-private-leads':'bot-private-attempts')+'/')));assert.equal(new Set(paths.map(p=>p.cwd)).size,4);
  assert.equal(artifacts.length,3);assert(artifacts.some(a=>a.authorId===material.id&&a.markdown.includes(authorLiteral)));assert(artifacts.some(a=>a.authorId===writer.id&&a.markdown.includes(authorLiteral)));assert(artifacts.some(a=>a.authorId===reviewer.id&&a.markdown.includes(reportLiteral)));
  const refs=sql("SELECT v.id,v.author_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.digest,a.node_key,a.output_key FROM bot_artifact_versions v JOIN bot_artifacts a ON a.id=v.artifact_id WHERE a.work_run_id="+q(work.run.id)+" ORDER BY v.rowid");
  const evidence=sql("SELECT id,attempt_id,origin_task_id,origin_run_id,origin_turn_id,original_operation_id,proof_digest,proof_json FROM bot_operation_evidence WHERE work_run_id="+q(work.run.id)+" ORDER BY rowid").map(v=>({...v,proof:JSON.parse(v.proof_json),proof_json:undefined}));
  assert(evidence.some(e=>e.origin_task_id===mt.task_id&&e.proof.observations.some(o=>o.kind==='validation'&&o.status==='pass')));
  assert(evidence.some(e=>e.origin_task_id===wt.task_id&&e.proof.observations.some(o=>o.kind==='validation'&&o.status==='pass')));
  assert(evidence.some(e=>e.origin_task_id===rt.task_id&&e.proof.observations.some(o=>o.kind==='review-observation'&&o.status==='pass')));
  const reviews=sql("SELECT id,attempt_id,reviewer_id,target_version_id,report_version_id,verdict,dimensions_json FROM bot_review_receipts WHERE work_run_id="+q(work.run.id)+" ORDER BY rowid");assert.equal(reviews.length,1);assert.equal(reviews[0].reviewer_id,reviewer.id);assert.equal(reviews[0].verdict,'PASS');
  const context=sql("SELECT task_id,seq,json_extract(payload,'$.source') source,json_extract(payload,'$.action') action,json_extract(payload,'$.turnId') turnId,json_extract(payload,'$.nativeSessionId') session,json_extract(payload,'$.generation') generation,json_extract(payload,'$.inputRef') inputRef,json_extract(payload,'$.inputDigest') inputDigest,json_extract(payload,'$.complete') complete,json_extract(payload,'$.mode') mode FROM agent_events WHERE task_id IN ("+s.actor.map(a=>q(a.task_id)).join(',')+") AND event_type='managed_context.receipt' ORDER BY task_id,seq");
  for(const [reader,node] of [[mt,result.exactCandidate.materialNode],[rt,result.exactCandidate.reviewerNode]]){const file=result.actualProjectGrant.readGrant.files.find(f=>f.nodeKey===node);assert(file);const originalRef='project-source:'+digest({commit:baseCommit,...file});assert(context.some(c=>c.task_id===reader.task_id&&c.source==='input-read'&&c.complete===1&&c.inputRef===originalRef&&c.inputDigest===baseDigest&&s.turns.some(t=>t.task_id===reader.task_id&&t.turn_id===c.turnId)),'actual exact original task/commit/blob/path/digest full project source read evidence absent');assert(context.filter(c=>c.task_id===reader.task_id&&c.inputRef?.startsWith('project-source:')).every(c=>c.inputRef===originalRef&&c.inputDigest===baseDigest));}
  assert(!context.some(c=>[wt.task_id,lt.task_id].includes(c.task_id)&&c.inputRef?.startsWith('project-source:')));
  assert(context.some(c=>c.task_id===wt.task_id&&c.source==='input-read'&&c.complete===1&&c.inputRef?.includes(':SKILL.md')));assert(context.some(c=>c.task_id===wt.task_id&&c.source==='input-read'&&c.complete===1&&c.inputRef?.includes(':CHECKS.md')));
  assert(context.some(c=>c.task_id===lt.task_id&&c.action==='dispatch'));assert(context.some(c=>c.task_id===rt.task_id&&c.action==='submit-review'));
  assert.equal(git('rev-parse','HEAD'),baseCommit);assert.equal(git('status','--porcelain=v1','--untracked-files=all'),projectStatus);assert.equal(sha(git('diff','--no-ext-diff','--no-textconv','--','inventory.txt')),gitDiffDigest);assert.equal(sha(readFileSync(join(projectDir,'inventory.txt'))),sha(Buffer.from(dirty)));assert.equal(sha(readFileSync(join(projectDir,'unrelated-private-marker.txt'))),markerDigest);
  const actualRequests=traffic.filter(v=>['preparation','work-execution'].includes(v.stage)&&v.path==='/v1/messages');
  assert(actualRequests.length>0&&actualRequests.every(v=>v.model===model&&v.effort==='high'&&v.systemHasCurrent&&v.toolNames.every(n=>typeof n==='string'&&n.startsWith('mcp__')&&n.includes('__wy_work_'))&&v.toolNames.some(n=>n.endsWith('__wy_work_context'))));
  await click(tab('成果'));await expectText('原负责人交付回执及安全收尾已核');await shot('actual-doc-delivery');
  await click(tab('成员'));await expectText('无已登记占用');await shot('actual-doc-members-released');
  return {actual:s,nodes,paths,artifacts:refs,readiness,reviews,evidence,context,actualProviderCalls:actualRequests.length,projectFixture:result.projectFixture};
 });
}catch(error){result.fatal=clean(error);save();console.error(clean(error));}
finally{if(app)await quit('actual isolated app normal quit').catch(e=>{result.cleanupError=clean(e);});proxy.closeAllConnections();await new Promise(resolve=>proxy.close(()=>resolve()));upstreamAgent.destroy();fixture.proxyClosed=true;save();}
if(result.fatal||result.cleanupError||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;
console.log(JSON.stringify({pass:result.steps.filter(s=>s.state==='observed-pass').map(s=>s.id),failed:result.steps.filter(s=>s.state==='observed-fail').map(s=>s.id),fatal:result.fatal??null,cleanupError:result.cleanupError??null,actualProviderRequests:traffic.length,exits:result.exits},null,2));
