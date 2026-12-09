import assert from 'node:assert/strict';
import * as http from 'node:http';
import * as https from 'node:https';
import {once} from 'node:events';
import {pipeline} from 'node:stream/promises';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as f from './fixture-spec.mjs';
import {root,pack,executable,asar,expected} from './target.mjs';
import {allowedPayload,allowedActualTool,blockedIssuance,digest,same} from './transport-scope.mjs';
import {out,privateRoot,sha,q,preflight,probeRows} from './preflight.mjs';
import {assertRetained,assertPriorReleased} from './retained-scope.mjs';
import {OLD_ACTUAL,DATA as ORIGINAL_DATA,HOME as ORIGINAL_HOME,PROFILE as ORIGINAL_PROFILE,PROVIDER as ORIGINAL_PROVIDER,OLD_REQUEST,OLD_PROOF,OLD_PORT,NATIVE,NATIVE_DIGEST,OLD_PROFILE_DIGEST,profileState,rows,snapshotOld} from '/private/tmp/willyou-dev40b-shelf-prep-WDEmc9/old-profile-audit.mjs';
assert.equal(realpathSync(dirname(process.argv[1])),privateRoot);
assert(['--plan','--execute-once'].includes(process.argv[2])&&process.argv.length===3,'Exact private driver mode only');
const oldAudit=preflight(),checks=oldAudit.frozen.actual;const retained=oldAudit.retained.digest;
const identity='DEV44-one-new-qualification-and-direct-desk-work-7f587cad';
if(process.argv[2]==='--plan'){console.log(JSON.stringify({...oldAudit,approvalRequired:identity,appLaunched:false,providerCalled:false},null,2));process.exit(0);}
assert.equal(process.env.WY_DEV44_DIRECT_APPROVED,identity,'No live action until explicit current-run coordination');
const providerKey=process.env.RJMODEL_API_KEY;assert(providerKey&&providerKey.length>=8,'Approved isolated supplier credential required; never print');
const clean=v=>String(v??'').split(providerKey).join('[REDACTED]');
const safeProxy=Object.fromEntries(['HTTP_PROXY','HTTPS_PROXY','NO_PROXY','http_proxy','https_proxy','no_proxy','ALL_PROXY','all_proxy'].flatMap(k=>process.env[k]?[[k,process.env[k]]]:[]));
for(const k of Object.keys(process.env))if(!['PATH','LANG','LC_ALL','TZ','TMPDIR'].includes(k))delete process.env[k];
mkdirSync(out,{mode:0o700});assert.equal(realpathSync(out),out);
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'DEV44 actual packaged UI; new host qualification, no connectivity; one same-team ordinary question (zero WorkRun) followed by one exact revised approved single-role private text document Work, direct terminal-linked continuation',startedAt:new Date().toISOString(),executable,asarSHA256:checks.asar,sourceProof:oldAudit,steps:[],launches:[],exits:[],input:[],rejects:[]};
const publicToken='wy-public-synthetic-dev36a-project-profile',fixtureCipher='WY-DEV36A-PUBLIC-CIPHER-ONLY-v1';
const traffic=[],fixture={stage:'locked-precondition',proxyClosed:false,cipherRestored:0,unknown:false,scopeClosed:false,shutdownLock:false,inFlight:false,phaseLimits:f.limitsByPhase,totalLimit:f.totalLimit,executionDeadline:null,phaseDeadline:Date.now()+45*60*1000};
let app,instance=0,userData;
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
function rejectBridge(res,reason){fixture.scopeClosed=true;result.rejects.push({stage:fixture.stage,reason,bodyForwarded:false,at:new Date().toISOString()});save();if(!res.headersSent)res.writeHead(403,{'content-type':'application/json'}).end(JSON.stringify({type:'error',error:{type:'permission_error',message:'Independent test scope not authorized'}}));}
function assertKnown(){assert(!fixture.unknown&&!fixture.scopeClosed,'Original supplier outcome unknown/rejected or new action outside scope; no replay');assert(Date.now()<fixture.phaseDeadline,'Observation deadline, no new issuance');}
async function settleBridge(wait=130000){const end=Date.now()+wait;while(fixture.inFlight&&Date.now()<end)await pause(100);assert(!fixture.inFlight,'One original issued request remains in flight; do not claim settled');}
const enteredPaidPhases=new Set();async function stage(next){await settleBridge();assertKnown();assert(Object.hasOwn(f.limitsByPhase,next));if(f.limitsByPhase[next]>0){assert(!enteredPaidPhases.has(next),'One bounded paid phase only');enteredPaidPhases.add(next);}fixture.stage=next;if(next==='work-execution')fixture.executionDeadline=Date.now()+25*60*1000;save();}
const upstreamAgent=new https.Agent({keepAlive:true,proxyEnv:safeProxy});
const proxy=http.createServer((req,res)=>{void(async()=>{
 const parsed=new URL(req.url??'/', 'http://127.0.0.1'),path=parsed.pathname;
 const notAuthorized=()=>blockedIssuance(fixture,traffic)!==null;
 if(notAuthorized()||req.method!=='POST'||!['/v1/messages','/v1/messages/count_tokens'].includes(path)||!['','?beta=true'].includes(parsed.search)||parsed.hash||req.headers['content-encoding']&&req.headers['content-encoding']!=='identity'||(req.headers.authorization!==undefined&&req.headers.authorization!=='Bearer '+publicToken)||(req.headers['x-api-key']!==undefined&&req.headers['x-api-key']!==publicToken)||(req.headers.authorization===undefined&&req.headers['x-api-key']===undefined)){rejectBridge(res,'not-authorized-model-method-path-stage-token-or-one-in-flight-bound');return;}
 const stageAtArrival=fixture.stage,chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>64*1024*1024){rejectBridge(res,'request-size-bound');return;}chunks.push(c);}
 const body=Buffer.concat(chunks);let value;try{value=JSON.parse(body.toString('utf8'));}catch{rejectBridge(res,'invalid-original-JSON');return;}
 if(notAuthorized()||fixture.stage!==stageAtArrival||!allowedPayload(fixture.stage,path,value)){rejectBridge(res,'not-authorized-exact-model-tool-phase-or-immutable-content');return;}
 const requestDigest=sha(body),stageNow=fixture.stage;
 // There is no driver replay or automatic retry. Exact duplicate message bodies
 // are not eligible for new issuance even if the peer requests them again.
 if(path==='/v1/messages'&&traffic.some(t=>t.path===path&&t.requestSHA256===requestDigest)){rejectBridge(res,'duplicate-exact-message-body-not-issued');return;}
 fixture.inFlight=true;
 const url=new URL('https://rjmodel.rjupc.com'+path+parsed.search),headers={};
 for(const n of ['content-type','accept','anthropic-version','anthropic-beta','user-agent','x-app'])if(typeof req.headers[n]==='string')headers[n]=req.headers[n];
 headers.authorization='Bearer '+providerKey;headers['content-length']=String(body.length);headers['accept-encoding']='identity';
 const row={index:traffic.length+1,stage:stageNow,path,query:parsed.search,startedAt:new Date().toISOString(),requestSHA256:requestDigest,upstreamAttempted:true,scopedDynamicPayloadGuard:'passed',role:stageNow==='qualification'?'product-owned synthetic qualification':f.roleMarkers[0],model:value.model,effort:value.output_config?.effort??null,bodyBytes:body.length,status:null,toolNames:value.tools.map(t=>t.name),systemDigest:sha(JSON.stringify(value.system??null)),systemHasCurrent:true};traffic.push(row);save();
 const settled=()=>{fixture.inFlight=false;row.relaySettledAt=new Date().toISOString();save();};
 let upstream;
 try{upstream=https.request(url,{method:'POST',headers,agent:upstreamAgent},response=>{
  row.status=response.statusCode;const out={...response.headers};for(const n of ['connection','transfer-encoding','keep-alive','location'])delete out[n];
  const isSse=String(response.headers['content-type']??'').includes('text/event-stream'),enc=response.headers['content-encoding']??'identity';
  row.response={sse:isSse,encoding:['identity','gzip','br','deflate'].includes(enc)?enc:'other',bytes:0,end:false,complete:false,aborted:false,pipelineFinished:false,messageStop:isSse&&enc==='identity'?false:null,sseError:isSse&&enc==='identity'?false:null,emittedToolNames:[]};
  let tail='',eventBuffer=''; const responseHash=createHash('sha256');
  response.on('data',chunk=>{
    responseHash.update(chunk);row.response.bytes+=chunk.length;
    if(row.response.messageStop!==null){
      const sample=tail+chunk.toString('utf8');if(/event:\s*message_stop/.test(sample))row.response.messageStop=true;if(/event:\s*error/.test(sample))row.response.sseError=true;tail=sample.slice(-80);
      // Only record tool names exposed by actual tool-use block start, never persist response text or arguments.
      eventBuffer+=chunk.toString('utf8');const frames=eventBuffer.split(/\r?\n\r?\n/);eventBuffer=frames.pop()??'';
      if(eventBuffer.length>2*1024*1024){fixture.scopeClosed=true;eventBuffer='';}
      for(const frame of frames){for(const line of frame.split(/\r?\n/)){if(!line.startsWith('data: '))continue;try{const e=JSON.parse(line.slice(6)),tool=e.type==='content_block_start'&&e.content_block?.type==='tool_use'?e.content_block.name:null;if(tool){if(allowedActualTool(stageNow,tool)){row.response.emittedToolNames.push(tool);}else{row.response.outOfScopeToolDigest=sha(String(tool));fixture.scopeClosed=true;}}}catch{}}}
    }
  });
  response.on('end',()=>{
    row.response.end=true;row.response.complete=response.complete;row.response.digest=responseHash.digest('hex');row.finishedAt=new Date().toISOString();
    if(!response.complete||response.statusCode===200&&path==='/v1/messages'&&(!isSse||row.response.messageStop!==true||row.response.sseError===true)||response.statusCode>=500)fixture.unknown=true;
    // Existing product may receive a complete, known 400 protocol-compatibility response
    // and make its own next original request. Never replay here. Other HTTP hard
    // rejections, redirects, missing stop or unknown outcomes lock all new effects.
    if(response.statusCode!==200&&response.statusCode!==400)fixture.scopeClosed=true;
    save();
  });
  response.on('aborted',()=>{row.response.aborted=true;fixture.unknown=true;save();});
  res.on('finish',()=>{row.response.downstreamFinish=true;save();});
  res.writeHead(response.statusCode??502,out).flushHeaders();save();
  void pipeline(response,res).then(()=>{row.response.pipelineFinished=true;settled();}).catch(error=>{row.response.pipelineError=typeof error?.code==='string'&&/^[A-Z_]+$/.test(error.code)?error.code:'pipeline-error';fixture.unknown=true;settled();response.destroy();res.destroy();});
 });}catch(error){fixture.unknown=true;row.requestConstructionError='transport-error';settled();if(!res.headersSent)res.writeHead(502).end();return;}
 upstream.setTimeout(120000,()=>upstream.destroy(Error('bounded-original-upstream-idle-timeout')));
 upstream.on('error',error=>{fixture.unknown=true;if(row.status===null)row.status=502;row.upstreamError=typeof error?.code==='string'&&/^[A-Z_]+$/.test(error.code)?error.code:'transport-error';settled();if(!res.headersSent)res.writeHead(502).end();else res.destroy();});
 res.on('close',()=>{if(!res.writableFinished){row.downstreamAborted=true;fixture.unknown=true;save();upstream.destroy();}});
 upstream.end(body);
 })().catch(()=>rejectBridge(res,'unparseable-or-unexpected-private-relay-request'));
});
proxy.listen({port:OLD_PORT,host:'127.0.0.1',exclusive:true});await once(proxy,'listening');const proxyUrl='http://127.0.0.1:'+proxy.address().port;assert.equal(proxyUrl,oldAudit.profile.endpoint);
result.externalSyntheticBridge={scope:'Only public fixture token inside exact private App; actual credential process-local for existing selected supplier relay; no raw bodies/logs, no connectivity/redirect/replay, one request in flight; limits block only new issuance',endpoint:proxyUrl,bridgePid:process.pid,traffic,fixture};save();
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
function ownListenerPorts(pid){
 assert(Number.isInteger(pid)&&pid>0);let raw='';try{raw=execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(pid),'-iTCP','-sTCP:LISTEN','-Fn'],{encoding:'utf8',timeout:10000});}catch(e){assert.equal(e.status,1);}
 return [...new Set(raw.split('\n').filter(x=>x.startsWith('n')).map(x=>x.match(/:(\d+)$/)?.[1]).filter(Boolean).map(Number))];
}
function assertOriginalPortFree(port){let output='';try{output=execFileSync('/usr/sbin/lsof',['-nP','-iTCP:'+port,'-sTCP:LISTEN'],{encoding:'utf8',timeout:10000});}catch(e){assert.equal(e.status,1);}
 assert.equal(output.trim(),'','Original isolated listener remains or was reused; no other process is touched');return {port,listening:false};}
function exactPidExit(pid){let identity='';try{identity=execFileSync('/bin/ps',['-p',String(pid),'-o','pid=,lstart=,comm='],{encoding:'utf8',timeout:10000}).trim();}catch(e){assert.equal(e.status,1);}
 return {pid,exists:identity.length>0,actualIdentity:identity||null};}
function assertOwned(){
 const expected=result.launches.at(-1);assert(expected?.info.pid===app.processId&&expected.info.data===userData);
 assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),expected.os);
}

async function guardInput(spec,event,position){assertOwned();assert.equal(await app.evaluate('location.href'),result.launches.at(-1).rendererUrl);assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);assertKnown();result.lastInputAttempt={stage:fixture.stage,spec,event,position,at:new Date().toISOString()};save();}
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
  instance++;assert.equal(data,ORIGINAL_DATA);assert.equal(home,ORIGINAL_HOME);assert.equal(realpathSync(data),data);assert.equal(realpathSync(home),home);assert.equal(realpathSync(join(home,'tmp')),join(home,'tmp'));userData=data;assert.equal(assertRetained(true).digest,retained);
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',TMPDIR:join(home,'tmp'),HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',no_proxy:'localhost,127.0.0.1'}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),home:process.env.HOME,cwd:process.cwd(),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.home,home);assert.equal(info.cwd,pack);assert.equal(info.packaged,true);assert.equal(realpathSync(data),data);assert.equal(realpathSync(home),home);const rendererUrl=await app.evaluate('location.href');assert.equal(rendererUrl,pathToFileURL(asar+'/out/renderer/index.html').href);
  result.launches.push({label,info,rendererUrl,os:execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})'),ownedLoopbackListeners:ownListenerPorts(app.processId)});save();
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


const model='claude-opus-5-5',target={kind:'profile',profileId:ORIGINAL_PROFILE,model,effort:'high'},data=ORIGINAL_DATA,home=ORIGINAL_HOME;
const projectDir=join(out,'synthetic-project');
mkdirSync(projectDir,{mode:0o700});const markerFile=join(projectDir,'unneeded-project-marker.txt'),markerBytes=Buffer.from('Ordinary unrelated synthetic marker. No project-file access requested.\n');
writeFileSync(markerFile,markerBytes,{mode:0o600});const markerDigest=sha(markerBytes),rootPin=lstatSync(projectDir,{bigint:true});
result.projectFixture={path:projectDir,device:String(rootPin.dev),inode:String(rootPin.ino),entries:['unneeded-project-marker.txt'],untouchedMarkerDigest:markerDigest,approvedRawProjectPaths:[],sourceOnlyInOwnRequirement:true};save();
let project,team,lead,template,work,scope,runScope,questionReceipt,rev1,rev2,plan,historyNativeMissing=false;
const scopeFor=()=>({projectId:project.id,teamId:team.id});
const groupScope=()=>({...scopeFor(),groupId:team.groupId});
const readTeam=()=>app.invoke('botTeams.team',scopeFor());
const readWork=()=>app.invoke('botWorks.get',scope),readWorks=()=>app.invoke('botWorks.list',scopeFor()),readPlan=()=>app.invoke('botPlans.current',scopeForWork());
const scopeForWork=()=>({...scopeFor(),workId:work.id});
const queryGroup=()=>app.invoke('botGroup.list',groupScope());
const memberButton=m=>accessible(m.revision.config.name+' · '+m.id);
const briefProfileRows=()=>probeRows(false);
const turnRows=()=>sql("SELECT a.task_id,a.phase,a.instance_id,a.node_key,t.turn_id,t.client_input_id,t.status,t.error_code,t.run_id,t.native_turn_id,t.accepted_at,t.started_at,t.ended_at,t.source_kind,t.input_ref FROM bot_work_actor_bindings a JOIN agent_turns t ON t.task_id=a.task_id WHERE a.work_id="+q(work.id)+" ORDER BY t.rowid");
const rowsForTable=(table,fields)=>sql('SELECT '+fields+' FROM '+table+' WHERE work_id='+q(work.id)+' ORDER BY rowid');
const count=statement=>sql(statement)[0].n;
const ownWorkCount=()=>count('SELECT COUNT(*) n FROM bot_works WHERE project_id='+q(project.id));
const ownRunCount=()=>count('SELECT COUNT(*) n FROM bot_work_runs WHERE work_id IN (SELECT id FROM bot_works WHERE project_id='+q(project.id)+')');
const ownTaskCount=()=>count('SELECT COUNT(*) n FROM tasks WHERE project_id='+q(project.id));
const briefRequirement=r=>({id:r.id,number:r.number,digest:r.digest,title:r.title,markdownDigest:sha(r.markdown),criteria:r.acceptanceCriteria,attachments:r.attachments.length});
const projectCounts=()=>({works:ownWorkCount(),runs:ownRunCount(),tasks:ownTaskCount()});
const verifyProjectMarker=()=>{const p=lstatSync(projectDir,{bigint:true});assert.equal(realpathSync(projectDir),projectDir);assert.equal(String(p.dev),String(rootPin.dev));assert.equal(String(p.ino),String(rootPin.ino));assert.deepEqual(readdirSync(projectDir),['unneeded-project-marker.txt']);assert.equal(sha(readFileSync(markerFile)),markerDigest);return {unchanged:true,pin:result.projectFixture};};
const noProvider=()=>assert.equal(traffic.length,result.draftTrafficAtStart,'Draft-only UI caused unexpected external request');
const safeNow=()=>{assertKnown();assertOwned();};
async function waitActual(fn,accept,label,max=180000){
 const start=Date.now();let value;
 while(Date.now()-start<max){safeNow();value=await fn();if(accept(value))return value;await pause(350);}
 throw Error('Original observation expired: '+label+'; no reissue; last='+clean(JSON.stringify(value)).slice(0,1500));
}
async function assertNotActionable(spec){
 const seen=await app.evaluate(expression(locate,spec));
 // Does not click, manipulate DOM, or assert absence solely because offscreen.
 // Count DOM geometry candidates irrespective of whether currently visible.
 assert.equal(seen.count,0,'Original repeat-action entry still present; must be unavailable');
 return seen;
}
async function waitActionGone(spec){return waitActual(()=>app.evaluate(expression(locate,spec)),v=>v.count===0,'Repeat action absent after original result',12000);}
async function goGroup(){await click(button('打开团队群'));await wait(by('[data-testid=bot-group]'));await wait(by('[data-testid=bot-group-messages]'));}
function inspectWork(){
 const run=rowsForTable('bot_work_runs','id,state,snapshot_id,current_plan_revision_id,current_plan_digest,version,ended_at');
 const actor=rowsForTable('bot_work_actor_bindings','id,task_id,instance_id,instance_revision_id,phase,work_run_id,node_key,state,created_at');
 const admissions=rowsForTable('bot_admissions','id,state,reason,member_id,task_id,turn_id,run_id,resource_proof_digest,drain_proof_digest,drain_proof_json,budget_operation_id');
 const attempts=rowsForTable('bot_execution_attempts','id,work_run_id,plan_revision_id,node_key,ordinal,reason,previous_attempt_id,member_id,member_revision_id,source_task_id,source_run_id,source_turn_id,source_actor_id,request_key,agent_task_id,agent_run_id,agent_turn_id,delegation_id,agent_attempt_id,state,settled_at,contract_digest,input_digest,inputs_json');
 return {run,actor,admissions,attempts,turns:turnRows()};
}
async function waitPlan(){
 const deadline=Date.now()+300000;let last=null;
 while(Date.now()<deadline){
   safeNow();last=await readPlan();const obs=inspectWork(),prep=obs.turns.filter(t=>t.phase==='preparation');
   if(prep.some(t=>['failed','unknown','canceled','interrupted'].includes(t.status)))throw Error('Original preparation terminal, no reissue: '+JSON.stringify(prep).slice(0,2000));
   if(last.candidate?.state==='validated'&&prep.length===1&&prep[0].status==='completed'&&obs.admissions.length===1&&obs.admissions.every(v=>v.state==='released'))return last.candidate;
   if(prep.length>1||obs.actor.length>1||obs.run.length)throw Error('Original preparation exceeds single lead and zero formal Run scope');
   if(prep.length&&prep.every(t=>!['accepted','dispatching','started'].includes(t.status))&&!last.candidate&&last.latest)throw Error('Original preparation did not validate: '+JSON.stringify({state:last.latest.state,diagnostics:last.latest.diagnostics}).slice(0,2300));
   await pause(500);
 }throw Error('Original preparation no safe completed plan, no reissue; last='+JSON.stringify(last?.latest?.state));
}
function verifyExactCandidate(candidate){
 const p=candidate.document;assert(p);assert.equal(p.stages.length,1);assert.equal(p.entries.length,1);assert.equal(p.entries[0].kind,'task');const t=p.entries[0],ref={itemId:t.id};
 assert.equal(t.stageId,p.stages[0].id);assert.equal(t.ownerInstanceId,lead.id);assert.equal(t.roleKey,f.roleKey);
 assert(same(p.requirement,{revisionId:work.requirement.id,digest:work.requirement.digest}));
 assert.equal(work.requirement.id,rev2.id);const rationale=p.purpose+' '+t.goal;assert(/文档|文字|文案|文稿|桌牌|document/i.test(rationale)&&/无需|不需|不需要|没有|仅|不适用|跳过|单人|non-code|single|not required|no\s+review/i.test(rationale),'Actual reason for omitting nonapplicable stages not observed');
 assert.deepEqual(t.dependsOn,[]);assert.equal(t.inputs.length,1);assert(same(t.inputs,[{kind:'requirement',revisionId:rev2.id,digest:rev2.digest}]));
 assert.deepEqual(t.methods,[]);assert.deepEqual(p.checks,[]);assert(!t.integration);assert.equal(t.outputs.length,1);
 const output=t.outputs[0];assert(output.key&&output.artifactType==='document'&&output.template.kind==='generic'&&output.template.version===1&&output.purpose==='deliverable');
 assert(same(t.access,{mode:'write',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]}));
 assert.equal(t.validation.length,1);const check=t.validation[0];
 assert(typeof check.key==='string'&&check.key.length>0);assert(!check.defer);const criterion=rev2.acceptanceCriteria[0].id;
 assert(same(t.acceptanceCriteriaIds,[criterion])&&same(check.criterionIds,[criterion]));
 assert(same(check.documentCheck,{kind:'section-text',section:'result',outputKey:output.key,match:'equals',text:f.v2Literal}));
 assert(same(t.failurePolicy,{automaticTransientRetry:0,onBusinessFailure:'block'}));
 assert(same(p.delivery,[{node:ref,outputKey:output.key}]));
 return {id:candidate.id,digest:candidate.digest,nodeKey:t.id,output:{node:ref,outputKey:output.key},check,plan:p,actualSkipRationale:rationale,expectedBusinessReason:f.skipReason};
}
async function waitDelivery(){
 const start=Date.now();let obs,lastProgress=Date.now(),hash='',w;
 while(Date.now()-start<25*60*1000){
   safeNow();w=await readWork();obs=inspectWork();
   assert.equal(obs.run.length,1);assert.equal(obs.run[0].current_plan_revision_id,plan.id);
   if(obs.actor.length!==1||obs.attempts.length>1||obs.turns.length>3||obs.attempts.some(a=>a.node_key!==result.exactCandidate.nodeKey||a.ordinal!==1||a.member_id!==lead.id||a.delegation_id!==null||a.agent_attempt_id!==null)||ownTaskCount()!==2){
     fixture.scopeClosed=true;result.unexpectedScopeObservation={counts:projectCounts(),obs};save();throw Error('One original direct private document scope exceeded, stop; no extra model issuance');
   }
   if(obs.admissions.some(a=>a.state==='unknown')||obs.turns.some(t=>['unknown','failed','canceled','interrupted'].includes(t.status))||obs.attempts.some(a=>['unknown','failed','cancelled','blocked'].includes(a.state)))throw Error('Original Work contains unknown or failed native outcome; stop and inspect original receipts');
   if(['cancelled','failed','paused','needs-user'].includes(w.run?.state))throw Error('Original Work cannot proceed within authorized flow: '+w.run.state);
   const fp=JSON.stringify({requests:traffic.length,last:traffic.slice(-1).map(t=>[t.status,t.response?.end]),states:obs.turns.map(t=>[t.turn_id,t.status]),attempts:obs.attempts.map(t=>[t.id,t.state]),run:obs.run,admissions:obs.admissions.map(a=>[a.id,a.state])});
   if(fp!==hash){lastProgress=Date.now();hash=fp;result.latestWorkObservation=obs;save();}
   if(w.run?.state==='delivered'&&obs.admissions.every(a=>a.state==='released'))return {w,obs};
   if(Date.now()-lastProgress>90000&&obs.turns.length&&obs.turns.every(t=>!['accepted','dispatching','started'].includes(t.status)))throw Error('Original direct Work idle before delivery; no human continue/reissue');
   await pause(700);
 }
 throw Error('Original 25 minute Work observation expired; no reissue');
}
function exactTerminal(taskId,turn){
 const r=sql("SELECT seq,event_type,payload,created_at FROM agent_events WHERE task_id="+q(taskId)+" AND event_type='turn.ended' AND json_extract(payload,'$.turnId')="+q(turn.turn_id)+" ORDER BY seq");
 assert.equal(r.length,1);const p=JSON.parse(r[0].payload);assert.equal(p.status,'completed');
 assert.equal(turn.status,'completed');assert(turn.ended_at&&turn.native_turn_id&&turn.run_id);
 const identity={taskId,turnId:turn.turn_id,runId:turn.run_id,nativeTurnId:turn.native_turn_id,status:turn.status,startedAt:turn.started_at,endedAt:turn.ended_at,errorCode:turn.error_code,eventSeq:r[0].seq,eventTime:r[0].created_at};return {...identity,receiptId:'m14-turn-terminal:'+turn.turn_id+':'+r[0].seq,digest:digest(identity)};
}
function contextLedger(taskId){
 return sql("SELECT seq,payload FROM agent_events WHERE task_id="+q(taskId)+" AND event_type='managed_context.receipt' ORDER BY seq").map(r=>({seq:r.seq,...JSON.parse(r.payload)}));
}
function requireExactRead(ctx,turnId,ref,bytes){
 const digestBytes=sha(bytes),full=ctx.filter(c=>c.turnId===turnId&&c.source==='input-read'&&c.inputRef===ref&&c.inputDigest===digestBytes&&c.complete===true&&c.mode==='full-read'&&c.totalBytes===Buffer.byteLength(bytes));
 assert(full.length>0,'Missing actual original complete input receipt '+ref+' on turn '+turnId);return full.map(x=>({seq:x.seq,receiptId:x.receiptId,contextReceiptId:x.contextReceiptId,bindingId:x.bindingId,generation:x.generation,session:x.nativeSessionId,nativeTurn:x.nativeTurnId,turnId:x.turnId,ref:x.inputRef,digest:x.inputDigest,totalBytes:x.totalBytes}));
}
async function fullDeliveryProof(obs,w){
 assert.equal(w.run.state,'delivered');assert.equal(w.run.id,runScope.workRunId);assert.equal(ownWorkCount(),1);assert.equal(ownRunCount(),1);assert.equal(ownTaskCount(),2);
 assert.equal(obs.actor.length,1);assert.equal(obs.attempts.length,1);assert.equal(obs.turns.length,3);assert.equal(obs.admissions.length,3);
 const actor=obs.actor[0],attempt=obs.attempts[0],prep=obs.turns[0],formal=obs.turns[1],notice=obs.turns[2];const outputKey=result.exactCandidate.output.outputKey,validationKey=result.exactCandidate.check.key;
 assert.equal(actor.task_id,result.preparation.originalActor.task_id);assert.equal(actor.id,result.preparation.originalActor.id);assert.equal(actor.instance_id,lead.id);assert.equal(actor.instance_revision_id,lead.revision.id);assert.equal(actor.phase,'accepted');assert.equal(actor.node_key,null);
 assert.equal(attempt.node_key,result.exactCandidate.nodeKey);assert.equal(attempt.ordinal,1);assert.equal(attempt.reason,'initial');assert.equal(attempt.previous_attempt_id,null);assert.equal(attempt.state,'completed');assert(attempt.settled_at!==null);
 assert.equal(attempt.member_id,lead.id);assert.equal(attempt.member_revision_id,lead.revision.id);assert.equal(attempt.source_actor_id,actor.id);assert.equal(attempt.plan_revision_id,plan.id);assert.equal(attempt.source_task_id,actor.task_id);assert.equal(attempt.agent_task_id,actor.task_id);assert.equal(attempt.source_run_id,formal.run_id);assert.equal(attempt.agent_run_id,formal.run_id);assert.equal(attempt.source_turn_id,formal.turn_id);assert.equal(attempt.agent_turn_id,formal.turn_id);assert.equal(attempt.delegation_id,null);assert.equal(attempt.agent_attempt_id,null);
 const inputs=JSON.parse(attempt.inputs_json);assert(same(inputs,[{kind:'requirement',revisionId:rev2.id,digest:rev2.digest}]));assert.equal(digest(inputs),attempt.input_digest);
 assert.equal(prep.turn_id,result.preparation.originalPrepTurn.turn_id);
 assert.equal(formal.source_kind,'system');assert.equal(formal.client_input_id,'bot-first:'+w.run.id);
 assert.equal(notice.source_kind,'notification');assert.equal(notice.client_input_id,'bot-direct-document-completed:'+attempt.id);
 assert.equal(new Set(obs.turns.map(t=>t.turn_id)).size,3);assert(obs.turns.every(t=>t.task_id===actor.task_id&&t.state!=='unknown'&&t.status==='completed'&&t.ended_at));
 const terminal=exactTerminal(actor.task_id,formal),deliveryTerminal=exactTerminal(actor.task_id,notice),prepTerminal=exactTerminal(actor.task_id,prep);
 const originalNotice=JSON.parse(notice.input_ref).text;assert(typeof originalNotice==='string'&&originalNotice.includes(attempt.id)&&originalNotice.includes(formal.turn_id)&&originalNotice.includes(terminal.receiptId)&&originalNotice.includes('此通知不含新授权，不新增委派或操作范围'));
 assert(Date.parse(notice.accepted_at)>=Date.parse(formal.ended_at));assert(Date.parse(notice.started_at)>=Date.parse(formal.ended_at));
 const bindings=sql("SELECT binding_id,task_id,driver_id,profile_id,native_id,native_confirmed_at,continuation_hash FROM agent_bindings WHERE task_id="+q(actor.task_id));assert.equal(bindings.length,1);const binding=bindings[0];assert(binding.native_id&&binding.native_confirmed_at);assert.equal(binding.driver_id,'claude-sdk');assert.equal(binding.profile_id,ORIGINAL_PROFILE);
 const originalRuns=sql("SELECT run_id,task_id,binding_id,generation,state,ended_at FROM capability_runs WHERE task_id="+q(actor.task_id)+" ORDER BY rowid");assert(originalRuns.length>=1&&originalRuns.every(r=>r.task_id===actor.task_id&&r.binding_id===binding.binding_id));assert(obs.turns.every(t=>originalRuns.some(r=>r.run_id===t.run_id)));
 assert.notEqual(binding.native_id,questionReceipt.actual.native_id);assert.notEqual(actor.task_id,questionReceipt.taskId);
 for(const [i,turn] of [prep,formal,notice].entries()){
  const term=[prepTerminal,terminal,deliveryTerminal][i],a=obs.admissions.find(x=>x.turn_id===turn.turn_id);assert(a);assert.equal(a.task_id,actor.task_id);assert.equal(a.member_id,lead.id);assert.equal(a.run_id,turn.run_id);assert.equal(a.state,'released');assert(a.resource_proof_digest&&a.drain_proof_digest);
  const drain=JSON.parse(a.drain_proof_json);assert.equal(digest(drain),a.drain_proof_digest);assert.equal(drain.originalReceiptId,term.receiptId);assert.equal(drain.originalDigest,term.digest);assert(drain.nativeSafe&&drain.descendantsSafe&&drain.businessSafe&&drain.admissionFrozen);
 }
 const delegations=count("SELECT COUNT(*) n FROM agent_delegations WHERE parent_task_id="+q(actor.task_id)+" OR child_task_id="+q(actor.task_id));assert.equal(delegations,0);
 const reviews=count("SELECT COUNT(*) n FROM bot_review_receipts WHERE work_run_id="+q(w.run.id));assert.equal(reviews,0);
 const task=sql("SELECT id,cwd,dir_id FROM tasks WHERE id="+q(actor.task_id))[0];assert.equal(task.cwd,result.preparation.privateTask.cwd);assert.equal(task.dir_id,null);assert.equal(realpathSync(task.cwd),task.cwd);assert.equal(lstatSync(task.cwd).mode&0o077,0);
 const observedNodes=await app.invoke('botPlans.nodes',runScope),readiness=await app.invoke('botExecution.deliveryReadiness',runScope),artifacts=await app.invoke('botExecution.artifacts',runScope);assert.equal(observedNodes.length,1);assert.equal(observedNodes[0].nodeKey,attempt.node_key);assert.equal(observedNodes[0].task.ownerInstanceId,lead.id);
 assert.equal(readiness.nodes.length,1);assert(readiness.ready&&readiness.delivery?.state==='delivered');assert.equal(readiness.nodes[0].status,'PASS');assert.equal(readiness.nodes[0].attempt.id,attempt.id);assert.equal(readiness.nodes[0].gates.length,0);assert.equal(readiness.deferrals.length,0);
 const refs=sql("SELECT v.id,v.artifact_id,v.ordinal,v.attempt_id,v.author_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.digest,v.content_ref_json,v.inputs_json,v.template_json,v.git_proof_json,a.current_version_id,a.node_key,a.output_key FROM bot_artifact_versions v JOIN bot_artifacts a ON a.id=v.artifact_id WHERE a.work_run_id="+q(w.run.id)+" ORDER BY v.rowid");assert.equal(refs.length,1);assert.equal(artifacts.length,1);const v=refs[0];assert.equal(v.attempt_id,attempt.id);assert.equal(v.author_id,lead.id);assert.equal(v.source_task_id,actor.task_id);assert.equal(v.source_run_id,formal.run_id);assert.equal(v.source_turn_id,formal.turn_id);assert.equal(v.current_version_id,v.id);assert.equal(v.ordinal,1);assert.equal(v.node_key,attempt.node_key);assert.equal(v.output_key,outputKey);assert.equal(v.git_proof_json,null);assert.equal(JSON.parse(v.template_json).kind,'generic');assert(same(JSON.parse(v.inputs_json),inputs));
 const ref={artifactId:v.artifact_id,versionId:v.id,ordinal:v.ordinal,digest:v.digest};const contentRef=JSON.parse(v.content_ref_json),contentOwner=digest({kind:'work',id:work.id,projectId:project.id}),contentPath=join(data,'bot-work-content','objects',contentOwner,contentRef.id);assert.equal(realpathSync(contentPath),contentPath);const bytes=readFileSync(contentPath);assert.equal(bytes.length,contentRef.bytes);assert.equal(sha(bytes),v.digest);assert.equal(contentRef.digest,v.digest);
 const markdown=bytes.toString('utf8'),heading=name=>{const parts=markdown.split('\n## '+name+'\n\n');assert.equal(parts.length,2);return parts[1].split('\n## ')[0].replace(/\n$/,'');};assert.equal(heading('成果及准确引用'),f.v2Literal);assert.notEqual(heading('成果及准确引用'),f.v1Literal);
 assert(readiness.artifacts.length===1&&same(readiness.artifacts[0].artifact,ref));
 const quality=await app.invoke('botExecution.artifactQuality',{scope:runScope,ref});assert.equal(quality.state,'PASS');assert.equal(quality.validation.length,1);assert.equal(quality.validation[0].key,validationKey);assert.equal(quality.validation[0].status,'PASS');assert.equal(quality.gates.length,0);
 const events=rowsForTable('bot_work_events','seq,id,kind,authority,causation_id,payload_json,persisted_at').map(e=>({...e,payload:JSON.parse(e.payload_json),payload_json:undefined}));
 const eventOf=(kind,predicate=()=>true)=>{const list=events.filter(e=>e.kind===kind&&predicate(e));assert.equal(list.length,1,'Exact single event '+kind);return list[0];};
 const artifactEvent=eventOf('artifact-version-submitted',e=>e.causation_id===v.id),facts=eventOf('document-validation-executed',e=>e.payload.attemptId===attempt.id),fact=facts.payload.fact;
 assert.equal(facts.authority,'host');assert(same(facts.payload.source,{taskId:actor.task_id,runId:formal.run_id,turnId:formal.turn_id}));assert.equal(fact.kind,'validation');assert.equal(fact.key,validationKey);assert(same(fact.target,ref));assert.equal(fact.contractDigest,attempt.contract_digest);assert(same(fact.check,result.exactCandidate.check.documentCheck));assert.equal(fact.actual,f.v2Literal);assert.equal(fact.status,'pass');
 const evidenceRows=sql("SELECT id,attempt_id,origin_task_id,origin_run_id,origin_turn_id,original_operation_id,proof_digest,proof_json FROM bot_operation_evidence WHERE work_run_id="+q(w.run.id)+" ORDER BY rowid");assert.equal(evidenceRows.length,1);const evidence=evidenceRows[0],proof=JSON.parse(evidence.proof_json);
 assert.equal(evidence.attempt_id,attempt.id);assert.equal(evidence.origin_task_id,actor.task_id);assert.equal(evidence.origin_run_id,formal.run_id);assert.equal(evidence.origin_turn_id,formal.turn_id);assert.equal(evidence.original_operation_id,'document-check:'+facts.id);assert.equal(digest(proof),evidence.proof_digest);assert(proof.fullOutput?.complete&&proof.fullOutput.digest===digest(fact));assert(proof.observations.some(o=>o.kind==='validation'&&o.key===validationKey&&o.status==='pass'&&same(o.target,ref)));
 assert(quality.validation[0].evidenceIds.includes(evidence.id));assert(readiness.nodes[0].validation.some(x=>x.key===validationKey&&x.status==='PASS'&&x.evidenceIds.includes(evidence.id)));
 const registered=eventOf('actual-evidence-registered',e=>e.causation_id===evidence.id),terminalEvent=eventOf('native-terminal-verified',e=>e.causation_id===attempt.id);
 assert(same(terminalEvent.payload.actualTurn,{task_id:actor.task_id,run_id:formal.run_id,turn_id:formal.turn_id,status:'completed'}));
 const gate=eventOf('node-gate-observed',e=>e.payload.attemptId===attempt.id&&e.payload.status==='PASS'&&e.payload.validation.some(x=>x.evidenceIds.includes(evidence.id)));
 const deliveredRequest=eventOf('work-delivery-requested'),deliveredVerified=eventOf('work-delivery-verified');
 assert(artifactEvent.seq<facts.seq&&facts.seq<registered.seq&&registered.seq<terminalEvent.seq&&terminalEvent.seq<gate.seq&&gate.seq<deliveredRequest.seq&&deliveredRequest.seq<deliveredVerified.seq);
 assert.equal(deliveredRequest.payload.source.taskId,actor.task_id);assert.equal(deliveredRequest.payload.source.runId,notice.run_id);assert.equal(deliveredRequest.payload.source.turnId,notice.turn_id);assert.equal(deliveredRequest.payload.source.memberId,lead.id);assert.equal(deliveredRequest.payload.source.actorBindingId,actor.id);
 assert.equal(deliveredVerified.causation_id,deliveredRequest.id);assert.equal(deliveredVerified.payload.proof.receiptId,deliveredRequest.id);assert.equal(readiness.delivery.id,deliveredRequest.id);
 const finalDrained=events.find(e=>e.kind==='member-admission-released'&&e.payload.drain?.originalReceiptId===deliveryTerminal.receiptId);assert(finalDrained&&finalDrained.seq>deliveredRequest.seq&&finalDrained.seq<deliveredVerified.seq);
 const context=contextLedger(actor.task_id),expectedActions={preparation:['submit-plan'],direct:['prepare-attempt','dispatch','submit-artifact','verify-document','register-evidence'],notice:['request-delivery']};
 assert(!context.some(c=>typeof c.inputRef==='string'&&/^(?:method|project-source|memory|attachment):/.test(c.inputRef)));
 assert(context.every(c=>!c.nativeSessionId||c.nativeSessionId===binding.native_id));
 for(const [turn,actions] of [[prep,expectedActions.preparation],[formal,expectedActions.direct],[notice,expectedActions.notice]])for(const action of actions)assert(context.some(c=>c.turnId===turn.turn_id&&c.source==='before-effect'&&c.action===action),'Missing exact actual bound '+action);
 assert(!context.some(c=>c.action==='submit-review'||c.action==='prepare-reattempt'||c.action==='apply-plan'||c.action?.includes('memory')));
 const exactRequirementReads=[prep,formal].map(t=>requireExactRead(context,t.turn_id,'requirement:'+rev2.id,f.requirementV2));
 assert(context.some(c=>c.turnId===notice.turn_id&&c.inputRef==='current-runtime-state'&&c.source==='input-read'&&c.complete===true&&c.mode==='full-read'));
 assert(!context.some(c=>c.inputRef==='requirement:'+rev1.id));
 const budgetRows=rowsForTable('bot_budget_operations','id,state,attempt_id,task_id,turn_id,operation_key,issued_at,settled_at,usage_json,usage_digest').map(x=>({...x,usage:x.usage_json?JSON.parse(x.usage_json):null,usage_json:undefined}));assert.equal(budgetRows.length,3);assert(budgetRows.every(b=>b.state==='settled'&&b.issued_at!==null&&b.settled_at!==null&&b.usage&&digest(b.usage)===b.usage_digest));
 const budget=await app.invoke('botControls.budget',scope);assert.equal(budget.unknownOperations,0);assert.equal(budget.reservedManagedTurns,0);assert.equal(budget.usedManagedTurns,3);assert.equal(budget.policy.policy.hardMoneyLimit,null);
 const memory=sql("SELECT m.id,m.owner_kind,m.member_id,m.state,m.current_revision_id,r.id revision_id,r.digest,r.source_json FROM bot_memories m JOIN bot_memory_revisions r ON r.id=m.current_revision_id WHERE m.project_id="+q(project.id)+" AND m.team_id="+q(team.id)+" ORDER BY m.rowid").map(x=>({...x,source:JSON.parse(x.source_json),source_json:undefined}));
 const memoryProof=memory.map(m=>({id:m.id,owner:m.owner_kind,member:m.member_id,source:m.source,verifiedForThisArtifact:m.owner_kind==='private'&&m.member_id===lead.id&&m.source.kind==='verified-work'&&m.source.workRunId===w.run.id&&same(m.source.artifact,ref)&&m.source.proofId===evidence.id}));
 assert(memoryProof.every(m=>m.verifiedForThisArtifact));const proposals=count("SELECT COUNT(*) n FROM bot_memory_proposals WHERE project_id="+q(project.id)+" AND team_id="+q(team.id));assert.equal(proposals,0);
 assertRetained(false);verifyProjectMarker();
 return {workId:w.id,workRunId:w.run.id,planId:plan.id,requirementRevisionId:rev2.id,oneActor:actor,oneDirectAttempt:{...attempt,inputs_json:undefined,inputs},turns:obs.turns,terminal,deliveryTerminal,originalNotice,bindings,originalRuns,admissions:obs.admissions,delegations,reviews,artifact:{ref,physicalPath:contentPath,exactBytes:bytes.length,result:heading('成果及准确引用'),contentRef},readiness,quality,documentEvidence:{originalFact:fact,validationEvent:facts.id,registered:{id:evidence.id,proof}},events,context:context.map(c=>({seq:c.seq,source:c.source,action:c.action,turnId:c.turnId,bindingId:c.bindingId,nativeSessionId:c.nativeSessionId,nativeTurnId:c.nativeTurnId,inputRef:c.inputRef,inputDigest:c.inputDigest,complete:c.complete,mode:c.mode,receiptId:c.receiptId,contextReceiptId:c.contextReceiptId})),exactRequirementReads,budget:{rows:budgetRows,usedManagedTurns:budget.usedManagedTurns,unknownOperations:budget.unknownOperations,hardMoneyLimit:null},memory:{naturallyCaptured:memoryProof,proposals,layer:'only natural current private candidate/source observations; not full memory acceptance'},noProjectWritesOrCommands:true};
}
try{
 await boot('DEV44 exact private Profile and new independent desk project',data,home);
 result.placement={moved:false,reason:'ordinary background CDP mode only; no native select, system input or display relocation'};save();
 const setup=await record('PRECONDITION','actual original independent provider configuration, fresh own project/custom one-role team; fixture-only RPC, no test-action RPC',async()=>{
  assert.equal(traffic.length,0);assert.equal(result.rejects.length,0);assertRetained(false);assert.equal(briefProfileRows().length,0);const status=await app.invoke('botNativeProfile.status',target);assert.equal(status.state,'unverified');assert.equal(status.requestId,null);result.newHostStatusBefore=status;save();
  project=await app.invoke('projects.create',{name:f.projectName,description:'Independent synthetic inline desk note only; no project file offered',aliases:[],rulesPath:null},[{label:'synthetic-desk-doc-only',path:projectDir}]);
  template=await app.invoke('botConfig.createTemplate',{config:f.roleConfig(target)});assert.equal(template.origin.kind,'local');assert.equal(template.revision.config.soul,f.def.soul);assert.equal(template.revision.config.scope,f.def.scope);assert.equal(template.revision.config.sop,f.def.sop);assert.deepEqual(template.revision.config.skills,[]);
  const slotId=randomUUID();team=await app.invoke('botTeams.createTeam',{projectId:project.id,name:f.teamName,source:{kind:'custom',slots:[{slotId,templateId:template.id,templateRevisionId:template.revision.id}],leadSlotId:slotId}});
  assert.equal(team.members.length,1);lead=team.members[0];assert.equal(team.leadInstanceId,lead.id);assert.equal(lead.state,'active');assert.equal(lead.revision.review.kind,'none');assert.deepEqual(lead.revision.config.skills,[]);assert.deepEqual(team.ruleRevision.rules.rules,[]);assert(same(lead.revision.config.model,target));assert(same(lead.revision.config.roleKeys,[f.roleKey]));
  assert(same(projectCounts(),{works:0,runs:0,tasks:0}));assert.equal((await queryGroup()).items.length,0);assertRetained(false);
  result.fixtureIdentity={profileId:ORIGINAL_PROFILE,providerId:ORIGINAL_PROVIDER,projectId:project.id,teamId:team.id,groupId:team.groupId,leadId:lead.id,leadRevision:lead.revision.id,template:{id:template.id,revision:template.revision.id,origin:template.origin.kind},allSkillsEmpty:true,allMethodsEmpty:true,review:'none',checks:[]};save();
  await app.cdp('Page.reload');await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',15000,{navigation:true});await goProjectBots(project.id);await click(memberButton(lead));await click(tab('模型与 Skills'));await wait(by('[data-testid=bot-native-profile-probe]'));
  await shot('01-actual-one-custom-role-precondition');assert.equal(traffic.length,0);return {identity:result.fixtureIdentity,newHostStatus:status,counts:projectCounts(),project:verifyProjectMarker()};
 });if(!setup)throw Error('Own new fixture/preflight did not complete. No external request or retry');
 const qual=await record('NATIVE-QUALIFICATION-PRECONDITION','only explicit actual DEV44-host qualification UI, new original request once; no connect/refresh',async()=>{
  await wait(button('验证原生能力','[data-testid=bot-native-profile-probe]'));assert.equal(briefProfileRows().length,0);assert.equal((await app.invoke('botNativeProfile.status',target)).state,'unverified');assert.equal(traffic.length,0);await click(button('验证原生能力','[data-testid=bot-native-profile-probe]'));await expectText('可能计费');await shot('02-real-qualification-confirmation');
  await stage('qualification');await click(button('确认实际调用并验证','[data-testid=bot-native-profile-probe]'));
  const entered=await waitActual(briefProfileRows,v=>v.length===1,'unique current host original qualification request',25000),requestId=entered[0].request_id;assert.notEqual(requestId,OLD_REQUEST);assert.notEqual(requestId,'4336bb16-f4e0-4e5b-ae21-bdaca060f49f');assert.equal(entered[0].host_contract,expected.host);assert.equal(entered[0].profile_digest,OLD_PROFILE_DIGEST);result.originalQualificationRequestId=requestId;save();
  const latest=await waitActual(briefProfileRows,v=>v.length===1&&v[0].request_id===requestId&&v[0].state!=='running','observe exact original native qualification',12*60*1000);
  assert.equal(latest[0].state,'verified',clean(latest[0].stage));assert.equal(latest[0].invalidated_at,null);assert(latest[0].evidence_digest);
  const proof=sql("SELECT evidence_json,evidence_digest,host_contract,profile_digest FROM bot_native_profile_probes WHERE request_id="+q(requestId))[0],native=JSON.parse(proof.evidence_json);assert.equal(proof.host_contract,expected.host);assert.equal(proof.profile_digest,OLD_PROFILE_DIGEST);assert.equal(digest(native),proof.evidence_digest);assert.equal(native.profileId,ORIGINAL_PROFILE);assert.equal(native.executableDigest,NATIVE_DIGEST);assert.equal(native.model,model);assert.equal(native.effort,'high');assert(native.automatic&&native.manual&&native.restoredSession);assert.notEqual(proof.evidence_digest,OLD_PROOF);assertRetained(false);await settleBridge();assertKnown();assert(traffic.length>0&&traffic.length<=40&&traffic.every(t=>t.stage==='qualification'));
  await expectText('真实原生角色');await shot('03-new-actual-qualification-pass');return {requestId,digest:proof.evidence_digest,evidence:native,actualHTTP:traffic.length};
 });if(!qual)throw Error('Unique current original qualification failed or unknown; no reissue');
 const questionPass=await record('A005-Q','actual ordinary summary in same real group; actual M14 question/full-input reply, not Work/WorkRun',async()=>{
  await stage('locked-precondition');await goGroup();assert(same(projectCounts(),{works:0,runs:0,tasks:0}));await click(button('普通问答'));await input(by('textarea[aria-label="给团队发消息"]'),f.question);await shot('04-ordinary-summary-input');await stage('ordinary-question');await click(accessible('发送给团队'));
  const first=await waitActual(queryGroup,v=>v.items.some(x=>x.text===f.question),'original actual question accepted',25000),m0=first.items.find(x=>x.text===f.question);assert.equal(first.items.length,1);assert.equal(m0.kind,'question');assert.equal(m0.workId,null);result.groupOriginalMessage={id:m0.id,requestId:m0.requestId};save();
  const got=await waitActual(queryGroup,v=>{const m=v.items.find(x=>x.id===m0.id);if(m&&(/实际回合：(failed|canceled|interrupted|unknown)/.test(m.detail)||m.state==='blocked'))throw Error('Original native group question blocked or terminal without known reply');return !!m?.reply;},'exact ordinary question known actual reply',180000),m=got.items.find(x=>x.id===m0.id);
  assert.equal(m.kind,'question');assert.equal(m.workId,null);assert(m.taskId&&m.turnId&&m.reply);assert.equal(m.recipient.id,lead.id);assert(f.questionRequired.every(s=>m.reply.text.includes(s)));assert(m.reply.text.trim().length<150);
  const actual=await waitActual(()=>sql("SELECT a.state,a.task_id,a.turn_id,a.run_id,a.proof_digest,a.proof_json,a.drain_digest,a.drain_json,t.status,t.native_turn_id,t.started_at,t.ended_at,t.error_code,r.binding_id,r.generation,b.native_id FROM bot_group_question_admissions a JOIN agent_turns t ON t.turn_id=a.turn_id JOIN capability_runs r ON r.run_id=a.run_id JOIN agent_bindings b ON b.binding_id=r.binding_id WHERE a.message_id="+q(m.id)),v=>v.length===1&&v[0].state==='released','exact actual group slot original released',25000);
  const a=actual[0],proof=JSON.parse(a.proof_json),drain=JSON.parse(a.drain_json);assert.equal(digest(proof),a.proof_digest);assert.equal(proof.proof.id,result.originalQualificationRequestId);assert.equal(digest(drain),a.drain_digest);const terminal=exactTerminal(m.taskId,a);assert.equal(drain.originalReceiptId,terminal.receiptId);assert(drain.nativeSafe&&drain.descendantsSafe&&drain.businessSafe&&drain.admissionFrozen);
  assert(a.native_id&&a.native_turn_id);const receipts=contextLedger(m.taskId),full= requireExactRead(receipts,m.turnId,'group-question:'+m.id,f.question);assert(full.some(x=>x.bindingId===a.binding_id&&x.session===a.native_id&&x.generation===a.generation&&x.nativeTurn===a.native_turn_id));assert(!receipts.some(x=>x.source==='before-effect'||typeof x.inputRef==='string'&&x.inputRef!=='group-question:'+m.id));
  assert(same(projectCounts(),{works:0,runs:0,tasks:1}));assert.equal(count("SELECT COUNT(*) n FROM bot_work_actor_bindings b JOIN bot_works w ON w.id=b.work_id WHERE w.project_id="+q(project.id)),0);
  assert.equal(count('SELECT COUNT(*) n FROM agent_delegations WHERE parent_task_id='+q(m.taskId)+' OR child_task_id='+q(m.taskId)),0);
  const carrier=sql('SELECT root_path,root_dev,root_ino,member_id,member_revision_id FROM bot_group_conversations WHERE task_id='+q(m.taskId))[0];assert.equal(carrier.member_id,lead.id);assert.equal(carrier.member_revision_id,lead.revision.id);assert.equal(realpathSync(carrier.root_path),carrier.root_path);const pin=lstatSync(carrier.root_path,{bigint:true});assert.equal(String(pin.ino),carrier.root_ino);assert.equal(String(pin.dev),carrier.root_dev);
  await settleBridge();assertKnown();questionReceipt={messageId:m.id,requestId:m.requestId,taskId:m.taskId,turnId:m.turnId,recipient:lead.id,reply:m.reply.text,actual:a,terminal,exactRead:full,carrier,counts:projectCounts()};result.actualQuestion=questionReceipt;save();
  await expectText(f.questionRequired[0]);await app.waitFor('Array.from(document.querySelectorAll(".wy-bot-real-reply")).some(e=>e.innerText.includes("纸质")&&e.innerText.includes("蓝色文件盒"))',15000);await shot('05-actual-ordinary-summary-answer-no-work');return questionReceipt;
 });if(!questionPass)throw Error('Original ordinary question incomplete; no new Work/model issuance');
 const revise=await record('B022-V1-V2','actual draft v1 then genuine user boundary supplement v2; no confirmation, no Run or preparation until current confirm',async()=>{
  await stage('locked-precondition');result.draftTrafficAtStart=traffic.length;save();assert(same(projectCounts(),{works:0,runs:0,tasks:1}));
  await click(button('新建 Work'));await wait(by('[data-testid=bot-work-draft]'));await input(field('工作目标 / 标题'),f.workTitle);await input(field('需求正文（Markdown）','textarea'),f.requirementV1);await input(by('input[aria-label="验收条件 1"]'),f.acceptanceV1);await click(button('保存需求草稿'));
  work=(await waitActual(readWorks,v=>v.length===1&&v[0].requirement.title===f.workTitle,'actual first same-work draft',25000))[0];scope={...scopeForWork(),origin:work.origin};assert(same(work.origin,{kind:'group',groupId:team.groupId}));assert.equal(work.state,'draft');assert.equal(work.run,null);assert.equal(work.confirmation,null);rev1=work.requirement;
  assert.equal(rev1.number,1);assert.equal(rev1.markdown,f.requirementV1);assert.deepEqual(rev1.acceptanceCriteria,[{id:'AC1',description:f.acceptanceV1}]);assert.deepEqual(rev1.attachments,[]);assert.equal(rowsForTable('bot_work_confirmations','id').length,0);assert(same(projectCounts(),{works:1,runs:0,tasks:1}));await expectText(f.v1Literal);await shot('06-v1-draft-current');noProvider();
  await click(button('修改需求','[data-testid=bot-requirement-card]'));await wait(by('[data-testid=bot-work-draft]'));await input(field('需求正文（Markdown）','textarea'),f.requirementV2);await input(by('input[aria-label="验收条件 1"]'),f.acceptanceV2);await click(button('保存需求草稿'));
  work=await waitActual(readWork,v=>v.requirement.number===2,'same original draft revised V2',25000);rev2=work.requirement;assert.equal(work.id,scope.workId);assert.equal(work.state,'draft');assert.equal(work.run,null);assert.equal(work.confirmation,null);assert.equal(rev2.markdown,f.requirementV2);assert.deepEqual(rev2.acceptanceCriteria,[{id:'AC1',description:f.acceptanceV2}]);assert.deepEqual(rev2.attachments,[]);assert.notEqual(rev1.digest,rev2.digest);assert.notEqual(rev1.id,rev2.id);await expectText(f.v2Literal);await shot('07-v2-draft-current-diff');
  const history=await app.invoke('botWorks.requirementHistory',scope);assert.equal(history.length,2);assert(history.some(r=>r.id===rev1.id&&r.markdown===f.requirementV1&&r.number===1&&r.digest===rev1.digest)&&history.some(r=>r.id===rev2.id&&r.markdown===f.requirementV2&&r.number===2&&r.digest===rev2.digest));
  await click(button('历史','[data-testid=bot-requirement-card]'));
  const selectExpression="(()=>{const els=Array.from(document.querySelectorAll('[data-testid=bot-requirement-card] label select')).filter(e=>(e.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()==='需求修订');if(els.length!==1)return {count:els.length};return {count:1,value:els[0].value,tag:els[0].tagName,options:Array.from(els[0].options).map(o=>({value:o.value,text:o.textContent}))};})()";
  const option=await waitActual(()=>app.evaluate(selectExpression),x=>x.count===1&&x.options?.length===2,'actual exact old history option and current value',15000);assert.equal(option.tag,'SELECT');assert.equal(option.value,'');assert(option.options.some(o=>o.value===rev1.id&&o.text==='V1')&&option.options.some(o=>o.value===''&&o.text==='当前 V2'));
  await shot('08-v1-native-history-offered');historyNativeMissing=true;result.historyNativeBoundary={state:'not-executed-native-select-no-reliable-authorized-exact-foreground',option,oldRevisionId:rev1.id,uiOldViewNotClaimed:true,oldConfirmationNotSubmittedViaUI:true,noDomStoreOrRpcSubstitution:true};save();await click(button('历史','[data-testid=bot-requirement-card]'));
  assert.equal(rowsForTable('bot_work_confirmations','id').length,0);assert(same(projectCounts(),{works:1,runs:0,tasks:1}));noProvider();
  result.requirementHistory={workId:work.id,revision1:briefRequirement(rev1),revision2:briefRequirement(rev2),actualDifference:{before:f.v1Literal,after:f.v2Literal},readonlyCurrentAndOld:history.map(briefRequirement),preConfirmCounts:projectCounts(),noOldAuthorization:true,historyNativeBoundary:result.historyNativeBoundary};save();return result.requirementHistory;
 });if(!revise)throw Error('Original V2 draft/history not verified; no new prepare/accept');
 const confirmed=await record('B022-current-single-confirm','actual confirmation of only current V2 once; old no confirmation; duplicate entry unavailable',async()=>{
  await wait(button('确认此需求版本','[data-testid=bot-requirement-card]'));await click(button('确认此需求版本','[data-testid=bot-requirement-card]'));work=await waitActual(readWork,w=>w.state==='confirmed','exact V2 confirmation',25000);
  assert(work.confirmation);assert.equal(work.requirement.id,rev2.id);assert.equal(work.confirmation.revisionId,rev2.id);assert.equal(work.confirmation.requirementDigest,rev2.digest);assert.equal(work.run,null);
  const confirmations=rowsForTable('bot_work_confirmations','id,requirement_revision_id,requirement_digest,confirmed_at,actor_ref');assert.equal(confirmations.length,1);assert.equal(confirmations[0].requirement_revision_id,rev2.id);assert.equal(confirmations[0].requirement_digest,rev2.digest);assert.equal(confirmations[0].id,work.confirmation.id);
  const gone=await waitActionGone(button('确认此需求版本','[data-testid=bot-requirement-card]'));assert(same(projectCounts(),{works:1,runs:0,tasks:1}));noProvider();await shot('09-confirmed-only-current-v2');
  result.confirmedRequirement={confirmationId:work.confirmation.id,revisionId:rev2.id,digest:rev2.digest,v1NeverConfirmed:true,rows:confirmations,duplicateConfirmationEntryUnavailable:gone.count===0,repeatActionWasNotReplayed:true};save();return result.confirmedRequirement;
 });if(!confirmed)throw Error('Current exact V2 confirmation not proven; no provider plan');
 const prepared=await record('A005-direct-plan / B022-before-Run','actual sole original lead proposes validated minimal private text plan with no unnecessary stage or review; no WorkRun yet',async()=>{
  assert.equal(ownRunCount(),0);assertRetained(false);await stage('preparation');await click(button('由负责人准备计划'));
  await waitActual(()=>rowsForTable('bot_work_actor_bindings','id,task_id,phase,instance_id'),v=>v.length===1,'sole original preparation lead',25000);
  plan=await waitPlan();const obs=inspectWork();assert.equal(obs.run.length,0);assert.equal(obs.actor.length,1);assert.equal(obs.actor[0].instance_id,lead.id);assert.equal(obs.actor[0].instance_revision_id,lead.revision.id);assert.equal(obs.attempts.length,0);
  const candidate=verifyExactCandidate(plan);result.exactCandidate=candidate;const privateTask=sql("SELECT id,cwd,dir_id FROM tasks WHERE id="+q(obs.actor[0].task_id))[0];assert(privateTask.cwd.startsWith(join(data,'bot-private-leads')+'/'));assert.equal(privateTask.dir_id,null);assert.equal(realpathSync(privateTask.cwd),privateTask.cwd);assert.equal(lstatSync(privateTask.cwd).mode&0o077,0);assert.equal(ownTaskCount(),2);assert.equal(ownRunCount(),0);
  const context=contextLedger(obs.actor[0].task_id);requireExactRead(context,obs.turns[0].turn_id,'requirement:'+rev2.id,f.requirementV2);assert(!context.some(c=>c.inputRef==='requirement:'+rev1.id));assert(context.some(c=>c.source==='before-effect'&&c.action==='submit-plan'));
  result.preparation={originalActor:obs.actor[0],originalPrepTurn:obs.turns[0],privateTask,admissions:obs.admissions,validatedCandidate:{id:plan.id,digest:plan.digest},formalRuns:0};save();await expectText('确定性文档验证合同');await expectText(candidate.check.key);await reveal(button('运行启动预检'));await shot('10-single-role-one-document-real-plan');await settleBridge();assertKnown();return result.preparation;
 });if(!prepared)throw Error('Original single direct plan did not validate; no accept/reissue');
 const accepted=await record('B022-prepare-accept','actual original prepared receipt and current exact V2 single acceptance, preflight before any WorkRun, same original Task promoted',async()=>{
  assert.equal(ownRunCount(),0);await stage('locked-precondition');const before=inspectWork();const beforeTraffic=traffic.length;await click(button('运行启动预检'));
  const history=await waitActual(()=>app.invoke('botWorks.launchHistory',scope),v=>v.length===1,'original start preflight',25000),original=history[0];assert.equal(original.state,'prepared',JSON.stringify(original.checks));assert(original.checks.every(c=>['verified','not-required'].includes(c.state)));const access=original.checks.find(c=>c.key==='enforced-access');assert(access?.state==='verified'&&access.actual.includes('不授予原项目路径、原生工具或应用')&&access.evidence.length);assert.equal(ownRunCount(),0);assert.equal(traffic.length,beforeTraffic);
  const prepareRows=rowsForTable('bot_launch_preparations',"id,client_request_id,state,json_extract(input_json,'$.requirementRevisionId') requirement_revision_id,json_extract(input_json,'$.confirmationId') confirmation_id,intent_digest,work_run_id");assert.equal(prepareRows.length,1);assert.equal(prepareRows[0].id,original.prepareId);assert.equal(prepareRows[0].requirement_revision_id,rev2.id);assert.equal(prepareRows[0].confirmation_id,work.confirmation.id);assert.equal(prepareRows[0].work_run_id,null);
  result.originalPreflight={clientRequestId:original.clientRequestId,prepareId:original.prepareId,access,rows:prepareRows,beforeRunCount:0};save();await expectText('不授予原项目路径、原生工具或应用');await reveal(button('确认启动'));await shot('11-original-preflight-zero-formal-Run');
  await stage('work-execution');await click(button('确认启动'));
  const eventual=await waitActual(()=>app.invoke('botWorks.launchHistory',scope),v=>v.length===1&&v[0].state!=='prepared','single original current V2 accepted',30000),settled=eventual[0];assert.equal(settled.clientRequestId,original.clientRequestId);assert.equal(settled.prepareId,original.prepareId);assert.equal(settled.state,'accepted',JSON.stringify(settled.settlementChecks));assert(settled.run?.id);
  work=await readWork();assert.equal(work.run.id,settled.run.id);assert.equal(work.requirement.id,rev2.id);runScope={...scopeForWork(),workRunId:work.run.id};
  const after=inspectWork();assert.equal(after.run.length,1);assert.equal(after.actor.length,1);assert.equal(after.actor[0].id,before.actor[0].id);assert.equal(after.actor[0].task_id,before.actor[0].task_id);assert.equal(after.actor[0].phase,'accepted');
  const grants=sql("SELECT id,payload_json FROM bot_work_events WHERE work_id="+q(work.id)+" AND work_run_id="+q(work.run.id)+" AND kind='private-document-launch-authority'");assert.equal(grants.length,1);const authority=JSON.parse(grants[0].payload_json);assert.equal(authority.digest,digest(authority.grant));assert.equal(authority.grant.projectReads,undefined);assert.equal(authority.grant.registered.path,projectDir);assert.equal(authority.grant.registered.device,String(rootPin.dev));assert.equal(authority.grant.registered.inode,String(rootPin.ino));assert(authority.grant.profiles.length===1&&authority.grant.profiles[0].memberId===lead.id&&same(authority.grant.profiles[0].model,target)&&authority.grant.profiles[0].proof.id===result.originalQualificationRequestId);assert.equal(authority.grant.lead.taskId,after.actor[0].task_id);
  result.actualPrivateGrant={id:grants[0].id,digest:authority.digest,oneMember:authority.grant.profiles[0],lead:authority.grant.lead,registered:authority.grant.registered,projectReads:false};save();assertRetained(false);
  result.originalAcceptance={clientRequestId:original.clientRequestId,prepareId:original.prepareId,receiptId:settled.receipt?.id,runId:work.run.id,onlyRun:true,duplicateStartUnavailable:null,duplicateActionNotReplayed:true,actor:after.actor[0],actualReceipt:settled};save();
  // Once the original accepted Work is known, UI-only observation failure
  // cannot erase it or justify repeating/interfering with the original execution.
  try{await waitActionGone(button('确认启动'));await waitActionGone(button('运行启动预检'));await expectText('计划');await shot('12-single-original-accepted-no-repeat-entry');result.originalAcceptance.duplicateStartUnavailable=true;}
  catch(error){result.originalAcceptance.duplicateStartUnavailable=false;result.originalAcceptance.uiRepeatEntryObservationError=clean(error);}save();assertKnown();return result.originalAcceptance;
 });if(!accepted)throw Error('Current original preflight/accept did not resolve. No new request/Work');
 const proofPass=await record('A005-DIRECT-CLOSE','actual one lead native original role performs exact current V2 text fix, actual host document-check and safety drain, original same-task notice and unique delivery; no delegation or independent review',async()=>{
   const {w,obs}=await waitDelivery();await settleBridge();assertKnown();
   result.terminalObserved={workId:w.id,workRun:w.run,observation:obs,currentReadiness:await app.invoke('botExecution.deliveryReadiness',runScope)};save();
   // Persist substantive real proof before optional UI observation.
   const actual=await fullDeliveryProof(obs,w);result.actualDirectProof=actual;save();const perPhase=Object.fromEntries(Object.keys(f.limitsByPhase).map(s=>[s,traffic.filter(t=>t.stage===s).length]));assert(traffic.length<=f.totalLimit&&Object.keys(perPhase).every(k=>perPhase[k]<=f.limitsByPhase[k])&&!fixture.unknown&&!fixture.scopeClosed);result.actualRequestCounts={total:traffic.length,perPhase};save();
   await stage('closed-observation');
   return {workId:w.id,runId:w.run.id,TaskId:actual.oneActor.task_id,attempt:actual.oneDirectAttempt.id,originalTerminal:actual.terminal,oneNotification:actual.originalNotice,artifact:actual.artifact,quality:actual.quality.state,delivery:actual.readiness.delivery,zeroDelegations:actual.delegations===0,zeroIndependentReviews:actual.reviews===0,actualRequestCounts:result.actualRequestCounts};
 });if(!proofPass)throw Error('Original direct logical flow absent or incomplete. Do not continue via new model action');
 await record('A005-E-visible-final','actual accepted/quality/sole member and resource state on real group work page, no new model',async()=>{
  await click(tab('成果'));await expectText('原负责人交付回执及安全收尾已核');await expectText('PASS');await shot('13-actual-final-delivery-quality');await click(tab('成员'));await expectText('无已登记占用');await shot('14-actual-sole-member-released');
  await click(tab('任务'));await shot('15-actual-single-task');await click(tab('计划'));await expectText('条件检查合同（0 项）');await shot('16-actual-one-plan-zero-independent-checks');assert.equal(ownRunCount(),1);assert.equal(rowsForTable('bot_work_confirmations','id').length,1);assert.equal((await app.invoke('botWorks.launchHistory',scope)).length,1);verifyProjectMarker();
  return {singleWorkRun:true,allFourTabsReal:true,duplicateCurrentConfirmationStartEntriesUnavailableAtOriginalActions:result.originalAcceptance.duplicateStartUnavailable===true,b022NativeOldSelectionStillMissing:historyNativeMissing,safeNoModelObservation:true};
 });
 // Optional only: evidence of naturally recorded host usage and private memory, not extra tasks/model/activity.
 try{
   await click(accessible('工作信息'));await expectText('Work 预算');await expectText('宿主管理回合：已发行 3 · 已预留 0');await shot('17-actual-budget-host-turns-only');result.optionalBudgetPage={observed:true,hostManagedTurns:3,hardMoneyNotClaimed:true};save();await click(accessible('工作信息'));
 }catch(e){result.optionalBudgetPage={observed:false,missing:clean(e)};save();}
 if(result.actualDirectProof?.memory?.naturallyCaptured?.length){
   try{await click(button('管理团队'));await wait(by('[data-testid=project-bots]'));await click(memberButton(lead));await click(button('私有记忆'));await expectText('本人私有资料不向其他成员默认公开');const title='已验证执行经验 '+result.actualDirectProof.artifact.ref.versionId.slice(0,12);await wait(by('.wy-bot-memory-row',undefined,{prefix:true}));await click(by('.wy-bot-memory-row',title,{prefix:true}));await waitActual(()=>app.evaluate('document.body.innerText.includes('+JSON.stringify(result.actualDirectProof.artifact.ref.versionId)+')'),x=>x===true,'actual current private memory exact artifact source',10000);await shot('18-natural-private-memory-source');result.optionalNaturalMemoryPage={observed:true,title,sourceOnly:result.actualDirectProof.memory.naturallyCaptured};save();
   }catch(e){result.optionalNaturalMemoryPage={observed:false,missing:clean(e)};save();}
 }
 assertKnown();assert.equal(ownRunCount(),1);assert.equal(rowsForTable('bot_work_confirmations','id').length,1);
}catch(error){result.fatal=clean(error);save();console.error(clean(error));}
finally{
 // Lock new issuance before any cleanup. A configured request cap never
 // interrupts an already sent/returning original request.
 fixture.shutdownLock=true;save();try{await settleBridge();}catch(error){result.pendingOriginalDrain={message:clean(error),inFlight:fixture.inFlight};save();while(fixture.inFlight)await pause(250);result.pendingOriginalDrain.eventualRelaySettled=true;save();}
 if(app)await quit('original isolated App normal quit').catch(e=>{result.cleanupError=clean(e);});
 proxy.closeAllConnections();await new Promise(resolve=>proxy.close(()=>resolve()));upstreamAgent.destroy();fixture.proxyClosed=true;save();
 try{await pause(350);const after=assertRetained(true);assert.equal(after.digest,retained);const release=assertPriorReleased();result.priorBusinessProtection={same:true,oldAndRecentDigest:after.digest,oldBusinessDigest:after.oldBusiness,sourceTableDigests:after.tableDigests};
  const appIdentities=result.launches.map(x=>({...exactPidExit(x.info.pid),originalBirth:x.os}));assert(appIdentities.every(x=>!x.exists),'Original App PID remains or is reused; no unrelated process action');
  const ports=[...new Set([OLD_PORT,...result.launches.flatMap(x=>x.ownedLoopbackListeners)])].map(assertOriginalPortFree);
  const nativeProcesses=project?rows("SELECT p.process_id,p.run_id,p.kind,p.state,p.pid,p.process_started_at,p.ended_at FROM capability_run_processes p JOIN capability_runs r ON p.run_id=r.run_id JOIN tasks t ON t.id=r.task_id WHERE t.project_id="+q(project.id)+" ORDER BY p.rowid",true):[];
  assert(nativeProcesses.every(p=>p.state==='exited'&&p.ended_at!==null),'Original scoped native process ledger not safely closed');const nativePids=[...new Set(nativeProcesses.map(p=>p.pid).filter(p=>Number.isInteger(p)&&p>0))].map(exactPidExit);assert(nativePids.every(x=>!x.exists),'Original native PID still exists or is reused; no unrelated process action');
  result.resourceRelease={...release,appIdentities,ports,nativeProcesses,nativePids,bridgePid:process.pid,bridgeWillExitWithDriver:true};result.projectMarkerAfter=verifyProjectMarker();}catch(e){result.postCloseVerificationError=clean(e);}save();
}
result.contractBoundaries={A005:'requires original ordinary summary, exact self-validated one direct approved document, actual linked same Task/native notification, unique host delivery and safety settlement; no forced independent review',B022:'actual v1→v2/current one confirm/accept UI if passed; old native history selection not executed and repeated action no longer offered, no fabricated old-submit or direct business-RPC replay; other U/I evidence remains separate',systemSecureStorage:'test-only public fixture decryption/encryption boundary; no real credentials in App, no claimed real keychain test',B047A065:'only naturally recorded actual current private memory candidate/source and real Work turn budget/resources; no provider money guarantee or independent concurrency/memory acceptance'};save();
if(result.fatal||result.cleanupError||result.pendingOriginalDrain&&!result.pendingOriginalDrain.eventualRelaySettled||result.postCloseVerificationError||fixture.unknown||result.rejects.length||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;
console.log(JSON.stringify({passed:result.steps.filter(s=>s.state==='observed-pass').map(s=>s.id),failed:result.steps.filter(s=>s.state==='observed-fail').map(s=>s.id),fatal:result.fatal??null,unknown:fixture.unknown,actualHTTP:traffic.length,counts:result.actualRequestCounts??null,cleanup:result.cleanupError??result.postCloseVerificationError??null,exits:result.exits},null,2));
