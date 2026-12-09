import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync,realpathSync,lstatSync,mkdirSync,statSync} from 'node:fs';
import {dirname,join,extname,resolve} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';
const root=realpathSync(dirname(process.argv[1]));assert.equal(root,'/private/tmp/wy110-prototype-p.hL7KBK');
const evidence=join(root,'evidence'),P=join(root,'layout/prototypes/m6-codex'),dist=realpathSync(join(P,'dist/client'));
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',sha=x=>createHash('sha256').update(x).digest('hex'),hash=x=>sha(readFileSync(x));
assert.equal(realpathSync(chrome),chrome);assert.equal(hash(join(P,'src/ProjectTeamPreview.jsx')),'4fc1796dd27d4e2c45c4ecf7de4277df83e501fa2e2912f888108faa627e2fe8');
assert.equal(readFileSync(join(evidence,'build.exit'),'utf8').trim(),'0');
const reportDir=join(root,process.argv[2]==='--plan'?'plan-only':'actual'); 
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const by=(selector,text)=>({selector,...(text===undefined?{}:{text})}),disambiguated=(sel,col,value)=>({selector:sel,childSelector:col,childText:value}),btn=(text,scope='')=>by((scope?scope+' ':'')+'button',text),dialog='[role=dialog]',modelPanel='.pt-editor-content',field=(label,selector='select')=>({selector:dialog+' '+selector,label});
const profile=field('底层 Agent'),model=field('模型'),effort=field('推理等级'),search=by(dialog+' input[aria-label="搜索模型目录"]');
const selectTab=label=>({selector:dialog+' .pt-editor-nav button',childSelector:'b',childText:label});
const row=label=>disambiguated('.pt-library-list button','b',label);
function readField(s){let es=[...document.querySelectorAll(s.selector)];if(s.label!==undefined)es=es.filter(e=>e.closest('label')?.querySelector(':scope > span')?.textContent.trim()===s.label);if(es.length!==1)return null;const el=es[0];return {tag:el.tagName,value:el.value,active:el===document.activeElement,selectionStart:el.selectionStart,selectionEnd:el.selectionEnd,options:el.tagName==='SELECT'?[...el.options].map(o=>({value:o.value,text:o.textContent.trim(),disabled:o.disabled,selected:o.selected})):undefined};}
function readModel(){let dialog=document.querySelector('[role=dialog]');if(!dialog)return null;
 const read=(label)=>{const e=[...dialog.querySelectorAll('label')].find(x=>x.querySelector(':scope > span')?.textContent.trim()===label)?.querySelector('select');return e?{value:e.value,options:[...e.options].map(o=>({value:o.value,text:o.textContent.trim(),selected:o.selected}))}:null};
 return {profile:read('底层 Agent'),model:read('模型'),effort:read('推理等级'),statuses:[...dialog.querySelectorAll('[role=status]')].map(e=>e.innerText),search:dialog.querySelector('input[aria-label="搜索模型目录"]')?.value??null,text:dialog.innerText,heading:dialog.getAttribute('aria-label')};
}
function getLibrary(){const x=document.querySelector('.pt-library-list');return x?[...x.querySelectorAll('button')].map(e=>({label:e.querySelector('b')?.innerText,detail:e.querySelector('small')?.innerText})):null;}
function getOverview(){const x=document.querySelector('.pt-library-detail');return x?{heading:x.querySelector('h2')?.innerText,text:x.innerText}:null;}
const compose=()=>{for(const x of [profile,model,effort,search,btn('保存 Bot 模板',dialog),selectTab('模型与 Skills'),row('研发经理')]){new Function('return '+expression(locate,x));new Function('return '+expression(readField,x));}for(const fn of [readModel,getLibrary,getOverview])new Function('return '+expression(fn));};
compose();
if(process.argv[2]==='--plan'){console.log(JSON.stringify({scope:'private local static built prototype only, real Chrome headless CDP Input',root,dist,sourceHash:hash(join(P,'src/ProjectTeamPreview.jsx')),buildIndex:hash(join(dist,'index.html')),dynamicExpressionsCompile:true,noExternal:true,planned:['current six-role global library & exact model directory','search current selected target preserved; select another model explicitly','explicit effort survives switching profile then pending invalid effort; choose supported effort/default','save retained unavailable target & reopen, then explicitly choose valid target','project member same catalog/cancel independence','historical B0.11 eight-role legacy model and effort default switching behavior']},null,2));process.exit(0);}
assert(process.argv[2]==='--run'&&process.env.WY_DEV110_PROTOTYPE==='owned-headless-local-only');
assert(!existsSync(reportDir));mkdirSync(reportDir,{mode:0o700});const home=join(root,'browser-profile');assert(!existsSync(home));mkdirSync(home,{mode:0o700});
const result={schema:1,scope:'B0.12/B0.11 actual built prototype rendered in isolated local headless Chrome only; synthetic fixture, no production App or native/provider validation',sourceHash:hash(join(P,'src/ProjectTeamPreview.jsx')),buildIndexSHA:hash(join(dist,'index.html')),startedAt:new Date().toISOString(),steps:[],inputs:[],screenshots:[],appRequests:[],externalAttempted:[],httpRequests:[],pageErrors:[],consoleErrors:[],browserLaunch:null,cleanup:null};
const save=()=>writeFileSync(join(reportDir,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});save();
let base='',port,server,child,owner,cdp,browserSocket,chromeExit,finished=false,current='startup';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.wasm':'application/wasm','.map':'application/json','.pdf':'application/pdf'};
function ps(pid){try{return execFileSync('/bin/ps',['-p',String(pid),'-o','pid=,lstart=,comm='],{encoding:'utf8',timeout:5000}).trim();}catch{return null;}}
async function until(fn,accept,label,ms=20000){const end=Date.now()+ms;let last;while(Date.now()<end){last=await fn();if(accept(last))return last;await pause(120);}throw Error('Actual state timed out '+label+' last='+JSON.stringify(last).slice(0,1400));}
async function connect(url,onEvent){const ws=new WebSocket(url);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});let sequence=0;const pending=new Map(),conn={ws,send:(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence,t=setTimeout(()=>{pending.delete(id);reject(Error('CDP '+method+' timeout'));},15000);pending.set(id,{resolve,reject,t,method});ws.send(JSON.stringify({id,method,params}));})};
 ws.addEventListener('message',e=>{try{const x=JSON.parse(e.data);if(x.id){const p=pending.get(x.id);if(!p)return;pending.delete(x.id);clearTimeout(p.t);if(x.error)p.reject(Error('CDP '+p.method+' '+JSON.stringify(x.error)));else p.resolve(x.result??{});}else if(x.method&&onEvent)onEvent(x,conn);}catch(err){result.pageErrors.push('CDP parsing: '+String(err));}});
 ws.addEventListener('close',()=>{for(const [id,p] of pending){clearTimeout(p.t);p.reject(Error('CDP closed '+p.method));}pending.clear();});
 return conn;
}
function local(url){try{const x=new URL(url);return x.origin===base||x.protocol==='data:'||x.protocol==='blob:';}catch{return false;}}
async function boot(){
 server=createServer((req,res)=>{try{
  const u=new URL(req.url,'http://127.0.0.1');if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end();}
  const name=decodeURIComponent(u.pathname).replace(/^\//,'')||'index.html',candidate=resolve(dist,name);if(candidate!==dist&&!candidate.startsWith(dist+'/')){res.writeHead(403);return res.end();}
  let f=candidate;if(!existsSync(f)||!lstatSync(f).isFile()){if(!name.includes('.')||name==='index.html')f=join(dist,'index.html');else{result.httpRequests.push({path:u.pathname,status:404});res.writeHead(404);return res.end();}}
  if(realpathSync(f)!==f||!f.startsWith(dist+'/')){res.writeHead(403);return res.end();}
  result.httpRequests.push({path:u.pathname,status:200});res.writeHead(200,{'Content-Type':types[extname(f).toLowerCase()]??'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:readFileSync(f));
 }catch{res.writeHead(400);res.end();}});
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});port=server.address().port;base='http://127.0.0.1:'+port;result.base=base;
 const args=['--headless=new','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+home,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-client-side-phishing-detection','--disable-domain-reliability','--no-pings','--metrics-recording-only','--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=127.0.0.1;localhost','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','--window-size=1440,900','about:blank'];
 child=spawn(chrome,args,{cwd:root,env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin',HOME:join(root,'home'),TMPDIR:join(root,'tmp'),XDG_CACHE_HOME:join(root,'cache'),LANG:'en_US.UTF-8',TZ:'Asia/Singapore'},stdio:['ignore','pipe','pipe']});
 let stdout='',stderr='';child.stdout.on('data',b=>stdout+=String(b));child.stderr.on('data',b=>stderr+=String(b));chromeExit=new Promise(res=>child.once('exit',(code,signal)=>{result.browserExit={code,signal};writeFileSync(join(reportDir,'chrome-stdout.txt'),stdout.slice(0,30000));writeFileSync(join(reportDir,'chrome-stderr.txt'),stderr.slice(0,30000));res({code,signal});save();}));
 child.once('error',e=>result.browserLaunchError=String(e));
 owner=await until(()=>ps(child.pid),Boolean,'owned Chrome PID',6000);
 const dp=join(home,'DevToolsActivePort');await until(()=>child.exitCode!==null?false:existsSync(dp),Boolean,'private DevToolsActivePort file');
 const [raw,bPath]=readFileSync(dp,'utf8').trim().split('\n');const p=Number(raw);assert(Number.isInteger(p)&&p>0&&p<65536&&/^\/devtools\/browser\/[0-9a-f-]+$/i.test(bPath));
 const version=await (await fetch('http://127.0.0.1:'+p+'/json/version')).json();assert.equal(new URL(version.webSocketDebuggerUrl).pathname,bPath);
 const pages=await (await fetch('http://127.0.0.1:'+p+'/json/list')).json(),targets=pages.filter(x=>x.type==='page'&&x.url==='about:blank');assert.equal(targets.length,1);
 const t=targets[0];assert.equal(new URL(t.webSocketDebuggerUrl).hostname,'127.0.0.1');assert.equal(new URL(t.webSocketDebuggerUrl).port,String(p));
 result.browserLaunch={pid:child.pid,owner,chrome,profile:home,args,debugPort:p,target:{id:t.id,url:t.url},version:version.Browser};save();browserSocket=await connect(version.webSocketDebuggerUrl);
 cdp=await connect(t.webSocketDebuggerUrl,(x,c)=>{const e=x.params??{};if(x.method==='Runtime.exceptionThrown'){result.pageErrors.push(e.exceptionDetails?.exception?.description??e.exceptionDetails?.text??'unknown');save();}
  if(x.method==='Runtime.consoleAPICalled'&&e.type==='error'){result.consoleErrors.push((e.args??[]).map(v=>v.value??v.description??'').join(' ').slice(0,600));save();}
  if(x.method==='Network.requestWillBeSent'){const u=e.request?.url;if(u){if(local(u))result.appRequests.push(u.startsWith(base)?new URL(u).pathname:u.split(':')[0]+':');else result.externalAttempted.push({url:new URL(u).origin,type:e.type});}}
  if(x.method==='Fetch.requestPaused'){const u=e.request.url;const method=local(u)?'Fetch.continueRequest':'Fetch.failRequest';const params=method==='Fetch.continueRequest'?{requestId:e.requestId}:{requestId:e.requestId,errorReason:'BlockedByClient'};c.send(method,params).catch(err=>{result.pageErrors.push('route '+String(err));});}
 });
 await cdp.send('Page.enable');await cdp.send('Runtime.enable');await cdp.send('Network.enable');await cdp.send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});await cdp.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 assert.equal(ps(child.pid),owner);save();
}
async function e(script){assert(cdp&&child&&ps(child.pid)===owner,'owned browser identity required');const r=await cdp.send('Runtime.evaluate',{expression:script,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result?.value;}
const obs=(fn,...args)=>e(expression(fn,...args));
async function navigate(path){assert(path.startsWith('/?preview=m')&&base.startsWith('http://127.0.0.1:'));current='navigation-'+path;await cdp.send('Page.navigate',{url:base+path});await until(()=>e('location.href === '+JSON.stringify(base+path)+' && !!document.querySelector(".pt-root")'),Boolean,'current exact route');result.routes??=[];result.routes.push(await e('location.href'));save();}
async function reveal(s){const end=Date.now()+18000;let m;while(Date.now()<end){m=await obs(locate,s);if(m.clickable)return m;if(m.scroll){await cdp.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:m.scroll.x,y:m.scroll.y,deltaX:0,deltaY:m.scroll.delta});result.inputs.push({stage:current,kind:'scroll',selector:s,point:m.scroll});}else if(m.hover&&Number.isFinite(m.x)&&Number.isFinite(m.y))await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:m.x,y:m.y});await pause(140);}throw Error('Actual unobscured control unavailable '+JSON.stringify(s)+' '+JSON.stringify(m));}
async function click(s){const initial=await reveal(s),stable=await stableHoverPoint({initial,measure:p=>obs(locate,s,p),move:p=>cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});const p=stable.point;assertFinalStablePoint(stable,await obs(locate,s,p));result.inputs.push({stage:current,kind:'mouse',selector:s,point:p});await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});save();}
async function key(name,{modifiers=0,commands=[]}={}){const vk={Home:36,End:35,ArrowDown:40,ArrowUp:38,Escape:27,Enter:13,Backspace:8,a:65,Tab:9}[name];assert(vk);const code=name==='a'?'KeyA':name;result.inputs.push({stage:current,kind:'key',name,modifiers});await cdp.send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:name,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:0,modifiers,...(commands.length?{commands}:{})});await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:name,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:0,modifiers});}
async function textInput(s,text){await click(s);const before=await obs(readField,s);assert(before?.active&&before.tag==='INPUT');await key('a',{modifiers:4,commands:['selectAll']});const selected=await obs(readField,s);assert(selected.active&&selected.selectionStart===0&&selected.selectionEnd===selected.value.length);if(text)await cdp.send('Input.insertText',{text});else if(selected.value.length)await key('Backspace');result.inputs.push({stage:current,kind:'text',selector:s,text});await until(()=>obs(readField,s),x=>x?.value===text,'actual typed value');}
async function choose(s,value){
 const before=await obs(readField,s);assert(before?.tag==='SELECT'&&before.options.some(x=>x.value===value&&!x.disabled));
 if(before.value===value)return before;await click(s);await key('Escape');let active=await obs(readField,s);assert(active?.active,'actual select must retain focus');
 // Real keyboard selection, no programmatic DOM value assignment/event dispatch.
 for(let i=0;active.value!==value&&i<20;i++){
  const options=active.options.filter(o=>!o.disabled),want=options.findIndex(o=>o.value===value),idx=options.findIndex(o=>o.value===active.value);assert(idx>=0&&want>=0);
  const direction=Math.sign(want-idx),old=active.value;assert(direction!==0);await key(direction>0?'ArrowDown':'ArrowUp');
  active=await until(()=>obs(readField,s),x=>x?.active&&x.value!==old,'select actual keyboard value changed',3500);
 }
 assert.equal(active.value,value);save();return active;
}
async function readState(predicate,label){return until(()=>obs(readModel),x=>x?.profile&&x.model&&x.effort&&predicate(x),label);}
async function openedEditor(){await click(selectTab('模型与 Skills'));return await readState(()=>true,'editor model tab visible');}
async function library(name){const items=await until(()=>obs(getLibrary),x=>x?.length>0,'library list');await click(row(name));await until(()=>obs(getOverview),v=>v?.heading===name,'selected exact library member');await click(btn('编辑模板','.pt-library-detail'));await openedEditor();return items;}
async function snap(name){const rr=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});const f=join(reportDir,name+'.png');writeFileSync(f,Buffer.from(rr.data,'base64'),{mode:0o600});result.screenshots.push({name,file:name+'.png',sha256:hash(f),viewport:[1440,900]});save();}
const tup=x=>[x.profile.value,x.model.value,x.effort.value],opts=x=>x.model.options.map(o=>o.value),eopts=x=>x.effort.options.map(o=>o.value);
const currentManager='研发经理';
async function step(id,fn){current=id;console.log('START '+id);const detail=await fn();result.steps.push({id,state:'pass',detail});save();console.log('PASS '+id);}
async function currentCatalog(){
 await navigate('/?preview=m17');const items=await library(currentManager);assert.equal(items.length,6);assert(items.some(x=>x.label==='独立架构师')&&!items.some(x=>x.label==='工程规范评审'));
 const initial=await readState(()=>true,'initial manager config');assert.deepEqual(tup(initial),['codex-demo','gpt-demo-v1','high']);assert.deepEqual(opts(initial),['gpt-demo-v1','gpt-sol62-demo-v1']);assert(initial.text.includes('模型目录为合成示意')&&initial.text.includes('不自动替换'));await snap('01-B12-current-catalog-two-models');
 await textInput(search,'6.2-sol');const filtered=await readState(x=>x.search==='6.2-sol','matching search');assert.deepEqual(opts(filtered),['gpt-demo-v1','gpt-sol62-demo-v1']);assert.equal(filtered.model.value,'gpt-demo-v1');
 await textInput(search,'no-such-model-DEV110');const filteredNone=await readState(x=>x.search==='no-such-model-DEV110','no-match search');assert.deepEqual(opts(filteredNone),['gpt-demo-v1']);assert.equal(filteredNone.model.value,'gpt-demo-v1');await snap('02-B12-search-keeps-selected');
 await textInput(search,'gpt-sol62-demo-v1');const byId=await readState(x=>x.search==='gpt-sol62-demo-v1','exact synthetic model ID search');assert.deepEqual(opts(byId),['gpt-demo-v1','gpt-sol62-demo-v1']);await choose(model,'gpt-sol62-demo-v1');const changed=await readState(x=>x.model.value==='gpt-sol62-demo-v1','explicit model select');assert.deepEqual(tup(changed),['codex-demo','gpt-sol62-demo-v1','high']);await choose(effort,'max');
 const max=await readState(x=>x.effort.value==='max','explicit max setting');assert.deepEqual(eopts(max),['','low','medium','high','max']);await snap('03-B12-explicit-model-and-effort');
 return {items,initial,filtered,filteredNone,byId,changed,max};
}
async function preserveAndSelect(){
 await choose(profile,'coding-demo');const ghost=await readState(x=>x.profile.value==='coding-demo','profile changes while targets stay marked');assert.deepEqual(tup(ghost),['coding-demo','gpt-sol62-demo-v1','max']);assert.equal(ghost.search,'');assert.deepEqual(opts(ghost),['gpt-sol62-demo-v1','deepseek-demo-v1']);assert(ghost.statuses.some(x=>x.includes('原目标模型未在当前合成目录中')));assert(ghost.model.options[0].text.includes('目录缺失'));assert(ghost.effort.options.some(o=>o.value==='max'&&o.text.includes('待核')));await snap('04-B12-profile-missing-target-retained');
 await choose(model,'deepseek-demo-v1');const modelGhost=await readState(x=>x.model.value==='deepseek-demo-v1','explicit model with previous invalid max stays');assert.deepEqual(tup(modelGhost),['coding-demo','deepseek-demo-v1','max']);assert(modelGhost.statuses.some(x=>x.includes('原目标档位未在当前合成目录中')));assert.deepEqual(eopts(modelGhost),['','max','standard']);await snap('05-B12-explicit-model-invalid-effort-retained');
 await choose(effort,'standard');const standard=await readState(x=>x.effort.value==='standard','explicit provider supported effort');assert.deepEqual(eopts(standard),['','standard']);assert.equal(standard.statuses.length,0);
 await choose(effort,'');const defaultOnly=await readState(x=>x.effort.value==='','explicit no effort');assert.equal(defaultOnly.statuses.length,0);
 await choose(profile,'gemini-demo');const ghostDefault=await readState(x=>x.profile.value==='gemini-demo','profile switch retains explicit empty effort');assert.deepEqual(tup(ghostDefault),['gemini-demo','deepseek-demo-v1','']);assert(ghostDefault.statuses.some(x=>x.includes('原目标模型未在')));
 await choose(model,'gemini-demo-v1');const gem=await readState(x=>x.model.value==='gemini-demo-v1','explicit model does not set default effort');assert.deepEqual(tup(gem),['gemini-demo','gemini-demo-v1','']);assert.deepEqual(eopts(gem),['','low','medium','high']);assert(gem.model.options.some(o=>o.text.includes('gemini-4-neon')));
 await choose(effort,'medium');const valid=await readState(x=>x.effort.value==='medium','explicit medium');assert.equal(valid.statuses.length,0);return {ghost,modelGhost,standard,defaultOnly,ghostDefault,gem,valid};
}
async function saveReopen(){
 await choose(profile,'claude-demo');const boundary=await readState(x=>x.profile.value==='claude-demo','saved config target may be outside current synthetic catalog');assert.deepEqual(tup(boundary),['claude-demo','gemini-demo-v1','medium']);await snap('06-B12-save-missing-target-config-not-capability');
 await click(btn('保存 Bot 模板',dialog));await until(()=>e('!document.querySelector("[role=dialog]")'),Boolean,'explicit save closed modal');const overview=await until(()=>obs(getOverview),v=>v?.heading===currentManager&&v.text.includes('未选模型'),'saved invalid target shown as unverified configuration');assert(overview.text.includes('配置目标，实际未核'));
 await click(btn('编辑模板','.pt-library-detail'));const reopened=await openedEditor();assert.deepEqual(tup(reopened),['claude-demo','gemini-demo-v1','medium']);assert(reopened.statuses.some(x=>x.includes('原目标模型未在')));
 await choose(model,'opus-demo-v1');const explicit=await readState(x=>x.model.value==='opus-demo-v1','explicit target selected');assert.deepEqual(tup(explicit),['claude-demo','opus-demo-v1','medium']);assert.equal(explicit.statuses.length,0);
 await click(btn('保存 Bot 模板',dialog));await until(()=>e('!document.querySelector("[role=dialog]")'),Boolean,'save explicit new target');const newOverview=await until(()=>obs(getOverview),v=>v?.text.includes('claude-opus-5-5'),'saved explicit model visible');assert(newOverview.text.includes('配置目标，实际未核'));await snap('07-B12-explicit-target-saved-with-unverified-label');
 return {boundary,overview,reopened,explicit,newOverview};
}
async function projectInstance(){
 await navigate('/?preview=m18&theme=light');await click(btn('管理团队','.pt-group-head'));
 await until(()=>e('!!document.querySelector(".pt-page") && document.body.innerText.includes("6 位数字员工")'),Boolean,'six-role project team settings');
 const r={selector:'button.pt-list-row',childSelector:'b',childText:'研发工程师'};await click(r);const initial=await openedEditor();assert.deepEqual(tup(initial),['codex-demo','gpt-sol62-demo-v1','high']);assert.equal(initial.heading,'项目 Bot 实例');
 await choose(profile,'coding-demo');const ghost=await readState(x=>x.profile.value==='coding-demo','project member same preserve semantics');assert.deepEqual(tup(ghost),['coding-demo','gpt-sol62-demo-v1','high']);assert(ghost.statuses.some(x=>x.includes('原目标模型未在')));await snap('08-B12-project-instance-target-retained-light');
 await click(btn('取消',dialog));assert(await until(()=>e('!document.querySelector("[role=dialog]")'),Boolean,'member canceled'));
 await click(r);const reopened=await openedEditor();assert.deepEqual(tup(reopened),['codex-demo','gpt-sol62-demo-v1','high']);await click(btn('取消',dialog));return {initial,ghost,reopened};
}
async function historical(){
 await navigate('/?preview=m17&botVersion=0.11');const items=await library(currentManager);assert.equal(items.length,8);assert(items.some(x=>x.label==='工程规范评审')&&items.some(x=>x.label==='研发 · Codex')&&items.some(x=>x.label==='研发 · DeepSeek'));
 const initial=await readState(()=>true,'historical old manager profile');assert.deepEqual(tup(initial),['gemini-demo','gemini-demo-v1','standard']);assert.equal(initial.search,null);assert(initial.model.options.some(o=>o.text==='gemini-4-hydrogen（示例）'));assert(!initial.text.includes('不自动替换已有模型'));await snap('09-B011-eight-role-historical-model');
 await choose(profile,'codex-demo');const codex=await readState(x=>x.profile.value==='codex-demo','historical legacy default behavior');assert.deepEqual(tup(codex),['codex-demo','gpt-demo-v1','high']);assert.deepEqual(opts(codex),['gpt-demo-v1']);assert.equal(codex.search,null);assert(codex.model.options.some(o=>o.text==='gpt-6.1-sol（示例）'));assert(!codex.text.includes('gpt-6.2-sol'));await snap('10-B011-historical-profile-sets-legacy-default');await click(btn('取消',dialog));return {items,initial,codex};
}
async function cleanup(){
 if(child){const p=child.pid;assert(ps(p)===owner||!ps(p)&&child.exitCode!==null);
  try{if(cdp)await cdp.send('Fetch.disable');}catch{}
  try{if(browserSocket&&child.exitCode===null)await browserSocket.send('Browser.close');}catch(e){result.closeRequest=String(e);}
  let status=await Promise.race([chromeExit,pause(10000).then(()=>null)]);
  if(status===null){result.cleanupFallback='normal Browser.close not observed; only exact owned headless Chrome child killed';assert.equal(ps(p),owner);child.kill('SIGTERM');status=await Promise.race([chromeExit,pause(6000).then(()=>null)]);}
  assert(status!==null);result.browserPIDAbsent=ps(p)===null;assert(result.browserPIDAbsent);result.cleanup={browserExit:status,owner,serverClosed:false};
  try{cdp?.ws.close();}catch{}try{browserSocket?.ws.close();}catch{}
 }
 if(server)await new Promise(r=>server.close(r));result.cleanup??={browserExit:null};result.cleanup.serverClosed=true;save();
}
try{
 await boot();await step('B12-current-model-catalog-search-and-explicit-choice',currentCatalog);await step('B12-preserve-target-and-illegal-effort',preserveAndSelect);await step('B12-explicit-save/reopen-no-auto-replacement',saveReopen);await step('B12-project-member-same-behavior-cancel',projectInstance);await step('B011-historical-model-directory-behavior',historical);
 assert.equal(result.externalAttempted.length,0,'unexpected nonloopback page request attempted; blocked');assert.equal(result.pageErrors.length,0,'actual page exceptions');finished=true;
}catch(e){result.fatal=String(e);result.stack=e.stack;console.log('FAIL '+String(e));if(cdp)try{await snap('failure-'+result.steps.length);}catch{};}
finally{try{await cleanup();}catch(e){result.cleanupError=String(e);}result.endedAt=new Date().toISOString();result.finished=finished;save();if(!finished||result.cleanupError)process.exitCode=1;}
