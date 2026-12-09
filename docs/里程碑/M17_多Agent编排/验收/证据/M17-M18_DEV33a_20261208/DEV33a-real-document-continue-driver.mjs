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
const root=realpathSync(dirname(process.argv[1])),pack=join(root,'DEV06-package-source'),
  executable=join(root,'DEV33a-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'DEV33a-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'DEV33a-real-document-continue');
const originalRoot=join(root,'DEV32-real-group-bridge'),original=JSON.parse(readFileSync(join(originalRoot,'result.json'),'utf8'));assert(original.externalSyntheticBridge.fixture.proxyClosed&&original.steps[0].state==='observed-pass'&&original.exits[0].exit.code===0);const originalPre=original.steps[0].details;const originalQualified=JSON.parse(readFileSync(join(root,'DEV32-real-group-bridge-resume/result.json'),'utf8'));const oldProof=originalQualified.steps.find(s=>s.id.includes('A088')).details;assert(oldProof.requestId&&originalQualified.externalSyntheticBridge.fixture.proxyClosed);
const providerKey=process.env.RJMODEL_API_KEY;assert(providerKey&&providerKey.length>=8,'Approved isolated provider credential required');delete process.env.RJMODEL_API_KEY;for(const k of Object.keys(process.env))if(/(?:API.?KEY|TOKEN|SECRET|PASS(?:WORD)?|CREDENTIAL)/i.test(k))delete process.env[k];
const clean=v=>String(v??'').split(providerKey).join('[REDACTED]');
const safeProxy=Object.fromEntries(['HTTP_PROXY','HTTPS_PROXY','NO_PROXY','http_proxy','https_proxy','no_proxy','ALL_PROXY','all_proxy'].flatMap(k=>process.env[k]?[[k,process.env[k]]]:[]));
assert(root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable));
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI with explicitly public synthetic storage/transport fixture; actual approved Opus upstream and synthetic project only',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),steps:[],launches:[],exits:[]};
assert.equal(result.asarSHA256,process.env.WY_EXPECTED_ASAR);
const publicToken='wy-public-synthetic-dev32-profile',fixtureCipher='WY-DEV32-PUBLIC-CIPHER-ONLY-v1';
const traffic=[],fixture={stage:'precondition',proxyClosed:false,cipherRestored:0};
const upstreamAgent=new https.Agent({keepAlive:true,proxyEnv:safeProxy});
const proxy=http.createServer((req,res)=>{void(async()=>{
 const parsed=new URL(req.url??'/', 'http://127.0.0.1');const path=parsed.pathname;
 if(req.method!=='POST'||!['/v1/messages','/v1/messages/count_tokens'].includes(path)||req.headers.authorization!=='Bearer '+publicToken&&req.headers['x-api-key']!==publicToken){res.writeHead(403).end();return;}
 const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>64*1024*1024){res.writeHead(413).end();return;}chunks.push(c);}const body=Buffer.concat(chunks),value=JSON.parse(body.toString('utf8'));
 if(value.model!=='claude-opus-5-5'){res.writeHead(403).end();return;}
 const url=new URL('https://rjmodel.rjupc.com'+path+parsed.search),headers={...req.headers};for(const n of ['host','connection','content-length','transfer-encoding','authorization','x-api-key','proxy-authorization','proxy-connection'])delete headers[n];headers.authorization='Bearer '+providerKey;headers['content-length']=String(body.length);
 const row={stage:fixture.stage,path,model:value.model,effort:value.output_config?.effort??null,bodyBytes:body.length,status:null,toolNames:Array.isArray(value.tools)?value.tools.map(t=>t.name??null):[],systemDigest:sha(JSON.stringify(value.system??null)),systemHasCurrent:Array.isArray(value.system)&&value.system.some(v=>typeof v.text==='string'&&v.text.includes('wy_work_context'))};traffic.push(row);save();
 const upstream=https.request(url,{method:'POST',headers,agent:upstreamAgent},response=>{
  row.status=response.statusCode;const out={...response.headers};for(const n of ['connection','transfer-encoding','keep-alive','location'])delete out[n];
  const isSse=String(response.headers['content-type']??'').includes('text/event-stream'),enc=response.headers['content-encoding']??'identity';
  row.response={sse:isSse,encoding:['identity','gzip','br','deflate'].includes(enc)?enc:'other',bytes:0,end:false,complete:false,aborted:false,pipelineFinished:false,messageStop:isSse&&enc==='identity'?false:null,sseError:isSse&&enc==='identity'?false:null};
  let tail='';
  response.on('data',chunk=>{row.response.bytes+=chunk.length;if(row.response.messageStop!==null){const sample=tail+chunk.toString('utf8');if(/event:\s*message_stop/.test(sample))row.response.messageStop=true;if(/event:\s*error/.test(sample))row.response.sseError=true;tail=sample.slice(-80);}});
  response.on('end',()=>{row.response.end=true;row.response.complete=response.complete;save();});
  response.on('aborted',()=>{row.response.aborted=true;save();});
  res.on('finish',()=>{row.response.downstreamFinish=true;save();});
  res.writeHead(response.statusCode??502,out).flushHeaders();save();
  void pipeline(response,res).then(()=>{row.response.pipelineFinished=true;save();}).catch(error=>{row.response.pipelineError=typeof error?.code==='string'&&/^[A-Z_]+$/.test(error.code)?error.code:'pipeline-error';save();response.destroy();res.destroy();});
 });
 upstream.on('error',error=>{if(row.status===null)row.status=502;row.upstreamError=typeof error?.code==='string'&&/^[A-Z_]+$/.test(error.code)?error.code:'transport-error';save();if(!res.headersSent)res.writeHead(502).end();else res.destroy();});res.on('close',()=>{if(!res.writableFinished){row.downstreamAborted=true;save();upstream.destroy();}});upstream.end(body);
 })().catch(()=>{if(!res.headersSent)res.writeHead(500).end();else res.destroy();});});
proxy.listen(Number(new URL(original.externalSyntheticBridge.endpoint).port),'127.0.0.1');await once(proxy,'listening');const proxyUrl='http://127.0.0.1:'+proxy.address().port;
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
  const el=els[spec.index??0];if(!el)return {found:false,count:els.length};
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

async function click(spec){
  const end=Date.now()+12_000;let last;
  while(Date.now()<end){
    last=await app.evaluate(expression(locate,spec));
    if(last.clickable){
      assertOwned();
      assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:last.x,y:last.y});return last;
    }
    if(last.hover){assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
    if(last.scroll?.delta){assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});}
    await pause(120);
  }
  throw Error('UI control unavailable '+JSON.stringify(spec)+' last='+JSON.stringify(last));
}
async function input(spec,value){
  await click(spec);
  const active=await app.evaluate(expression(function(s){const el=document.activeElement;return !!el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA')&&el.matches(s.selector)&&(s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);},spec));
  assert(active,'actual input focus not acquired');
  // Chromium background text input: use native editor selectAll command
  // carried on a real CDP key event, then observe ACTUAL selection first.
  const selection=()=>app.evaluate('({len:document.activeElement.value.length,start:document.activeElement.selectionStart,end:document.activeElement.selectionEnd})');
  await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,commands:['selectAll']});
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
  await app.cdp('Input.insertText',{text:value});
  const got=await app.evaluate(expression(locate,spec));assert.equal(got.value,value);
}
async function selectValue(spec,value){
  const optionInfo=()=>app.evaluate(expression(function(s,v){
    const options=[...document.querySelectorAll(s.selector)].filter(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);
    const el=options[s.index??0];if(!el)return null;
    return {value:el.value,current:el.selectedIndex,index:[...el.options].findIndex(o=>o.value===v),length:el.options.length,disabled:el.disabled};
  },spec,value));
  await app.waitFor('('+expression(function(s,v){const e=[...document.querySelectorAll(s.selector)].find(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);return !!e&&[...e.options].some(o=>o.value===v);},spec,value)+')',8000);
  const old=await optionInfo();assert(old&&old.index>=0&&!old.disabled);
  if(old.value===value)return;
  await click(spec);
  const key=async(key,code,windowsVirtualKeyCode)=>{for(const type of ['rawKeyDown','keyUp'])await app.cdp('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode});};
  // Actual Chromium select interaction with bounded keyboard navigation. No DOM assignment.
  await key('Home','Home',36);
  for(let i=0;i<old.index;i++)await key('ArrowDown','ArrowDown',40);
  await key('Enter','Enter',13);
  const first=await optionInfo();if(first?.value===value)return;
  // Some background Chromium states keep the actual selection but do not expose an open menu.
  // Dismiss any page control menu and move from the *observed* selected index.
  await key('Escape','Escape',27);
  const current=await optionInfo();assert(current&&current.current>=0);
  const count=current.index-current.current;
  for(let i=0;i<Math.abs(count);i++)await key(count>0?'ArrowDown':'ArrowUp',count>0?'ArrowDown':'ArrowUp',count>0?40:38);
  await key('Tab','Tab',9);
  assert.equal((await optionInfo())?.value,value,'actual select control did not commit target');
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
  instance++;userData=data;mkdirSync(data,{recursive:true,mode:0o700});mkdirSync(home,{recursive:true,mode:0o700});
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',...safeProxy,NO_PROXY:[safeProxy.NO_PROXY,'localhost','127.0.0.1'].filter(Boolean).join(',')}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  result.launches.push({label,info,os:execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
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
  writeFileSync(join(out,'instance-'+instance+'.log'),clean(current.logs()),{mode:0o600});
  result.exits.push({label,requestError:reqError,exit,rendererErrors:current.rendererErrors});
  await current.close();app=undefined;save();assert.equal(exit?.code,0,'original isolated normal exit failed');assert.equal(exit?.signal,null);
}
async function record(id,label,fn){
  try{const details=await fn();result.steps.push({id,label,state:'observed-pass',details});save();return true;}
  catch(error){result.steps.push({id,label,state:'observed-fail',message:clean(error),stack:clean(error.stack)});if(app)try{await shot('failure-'+result.steps.length);}catch{};save();return false;}
}
const model='claude-opus-5-5',targetBase={kind:'profile',model,effort:'high'},data=join(originalRoot,'isolated-app-data'),home=join(originalRoot,'isolated-home');
const priorReport=JSON.parse(readFileSync(join(root,'DEV32a-real-group/result.json'),'utf8'));assert(priorReport.exits.every(e=>e.exit.code===0)&&priorReport.steps.every(s=>s.state==='observed-pass'));
let project,team,profile,target,work,scope,runScope,templates=[],lead,writer,reviewer,explicitTurn;
const workTitle='DEV33 独立合成库存核对卡',teamName='DEV33 独立文档三人团队',names=['DEV33 文档协调员','DEV33 文档作者','DEV33 独立文档复核员'];
const authorLiteral='库存差额：-3 件',reportLiteral='合成库存核对卡原版本';
const commonSop='严格读取本轮 wy_work_context 返回的全部 required 原输入。wy_work_input 按 ref 读取完整 base64 分页，实际内容用于工作。每次受控工具动作前重读 current 并完整读取全部当前 required；同一实际 binding 允许宿主确认的已读复用。未经授权的代码、项目原路径、命令、外部系统均不可用。不要重复未知原请求，不仅凭回复宣称已完成。';
const defs=[
{name:names[0],role:'inventory-lead',desc:'合成非研发文档工作的独立协调负责人',soul:'我是合成库存文档团队的协调员，按确认稿、准确目标及真实宿主质量门组织两位不同成员执行。',scope:'负责计划、派发、检查和最终汇总。仅已核当前私有文档宿主政策；不处理任何真实业务数据、不写原项目、不替作者或审核员做实际专业任务。',sop:commonSop+'\n准备：从原确认稿、角色目录、原规则和 current metadata 中读取实际成员与版本。只有 confirmed 才提交候选计划。按用户目标动态选择实际 inventory-writer 与 inventory-checker 两个不同成员；作者使用 generic 模板，审者使用 review 模板和独立成员复核关系。用可用 policyRef (private-work-documents, paths=[]，作者 write，审者 enforced-read-only)，用户验收明确为结果段落完整等于原值；为作者设 validation.key=inventory-delta，documentCheck 指向作者成果 result，equals 原精确文本；若审核绑定需要维度使用 inventory-delta。审者报告自证用其 target 段核对要求中的准确报告标题，并读取实际作者产物，必要审核的正式绑定与依赖写入 plan。作者优先选择其已绑定的 principle-prove-it-works 方法及实际 packageDigest。提交 validated 候选，不自行接受。\n受理后：读取 current-runtime-state，逐个就绪节点用 wy_work_prepare_attempt + 新读后 wy_work_dispatch（同一回合原键），等待真实子结果通知，不自建替身。收到通知再读取原结果清单/版本及当前门。仅必要成果与独立审核实际均通过后，用 wy_work_request_delivery 写真实汇总并结束本回合；若未就绪等待，不假报完成。'},
{name:names[1],role:'inventory-writer',desc:'实际生成合成库存核对卡及真实确定性自证',soul:'我整理合成库存文档，使用明确确认的判据与真实可核的事实。',scope:'只读取本次版本化交接和必要 SKILL/CHECKS，提交自己的 generic 成果和宿主实际文档核对。不审核自己，不写用户项目文件。',sop:commonSop+'\n读取 handoff 中全部字段和冻结模板段落键。使用 wy_work_submit_artifact 提交全部必要段落和明确 result（准确满足确认稿）。使用 wy_work_verify_document kind=validation 和原 validationKey，领取原 operationRef，再用 wy_work_register_evidence 登记已真实执行的核对。每次受控动作前完整重读当前输入；原提交不可覆盖。报告真实结果，结束回合。',method:'principle-prove-it-works'},
{name:names[2],role:'inventory-checker',desc:'独立审核本次原作者精确文档版本',soul:'我独立核对真实原作者当前文档，不替作者签署、不把自述当证据。',scope:'仅核获准当前原成果全文，使用独立真实确定性核对、自己的评审报告和实际证据；不更改原作者成果。',sop:commonSop+'\n读取当前准确目标 artifact、reviewChecks、绑定、维度及完整合同。调用 wy_work_verify_document kind=review、target=实际原精确引用、binding=冻结绑定、dimension=原实际维度。将返回的原 operationRef 经 wy_work_register_evidence 登记。输出自己的 review 报告，包含全部冻结模板键，target 段准确写确认稿所要求的报告标题；对自己的报告执行合同 kind=validation 并登记证据。之后调用 wy_work_submit_review，原 target、binding、自己当前 report 精确版本、维度及真实 evidenceId，PASS 或 FAIL/BLOCKED 只能按该原实际核对。每次受控动作前重读。结束回合，不能绕过独立门。'}
];
const goalText='本任务仅为隔离 App 的无害合成非研发文档。观测库存 4 件，预计 7 件。创建一份合成库存核对卡，由作者完成 generic 成果并以确定性文本核对自证，独立文档复核员使用同版成果和真正单独评审报告，负责人最终收口。作者成果 result 段必须准确等于“'+authorLiteral+'”（不含引号或额外字符），独立评审报告 target 段必须准确等于“'+reportLiteral+'”（不含引号）。其它模板段落用简短可读中文。只使用宿主管理的私有文档政策，不访问项目文件、代码、命令、外部系统。';
const scopeFor=(p,t)=>({projectId:p.id,teamId:t.id});
const readTeam=async()=>app.invoke('botTeams.team',scopeFor(project,team));
async function waitActual(fn,accept,label,max=180000){const start=Date.now();let value;while(Date.now()-start<max){assertOwned();value=await fn();if(accept(value))return value;await pause(350);}throw Error('Original observation expired: '+label+'; no reissue; last='+clean(JSON.stringify(value)).slice(0,1000));}
async function reveal(spec){
 let last;const end=Date.now()+12000;
 while(Date.now()<end){last=await app.evaluate(expression(locate,spec));if(last.clickable||last.found&&!last.scroll)return last;
  if(last.scroll?.delta){assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});}
  await pause(110);
 }
 throw Error('actual target not revealable '+JSON.stringify(spec)+' '+JSON.stringify(last));
}
const memberButton=m=>accessible(m.revision.config.name+' · '+m.id);
async function createTemplate(d){
 await goLibrary();await click(button('新建 Bot'));await expectText('新建数字员工');
 await input(field('名称'),d.name);await input(field('职责简介','textarea'),d.desc);await input(field('角色标签'),d.role);
 await click(tab('身份与职责'));await input(field('SOUL.md · 身份与专业原则','textarea'),d.soul);await input(field('Scope · 职责、边界与交付','textarea'),d.scope);
 await click(tab('工作规范'));await input(field('SOP.md · 工作步骤与协作规范','textarea'),d.sop);
 await click(tab('模型与 Skills'));await selectValue(field('本机 Agent / Profile','select'),profile.id);
 await input(field('目标模型'),model);await input(field('目标推理档位'),'high');
 if(d.method){await input(field('搜索已纳管方法'),d.method);await wait(by('label',d.method,{prefix:true}));await click(by('label',d.method,{prefix:true}));await expectText('已选方法（1）');}
 await click(button('创建 Bot'));
 const rows=await waitActual(()=>app.invoke('botConfig.templates',{includeArchived:true}),v=>v.some(t=>t.revision.config.name===d.name),'actual unique template '+d.name,20000),made=rows.filter(t=>t.revision.config.name===d.name);
 assert.equal(made.length,1);const c=made[0].revision.config;assert.deepEqual(c.model,target);assert.deepEqual(c.roleKeys,[d.role]);assert.equal(c.sop,d.sop);assert.equal(c.skills.length,d.method?1:0);
 return made[0];
}
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
const briefProfileRows=()=>sql("SELECT request_id,state,stage,evidence_digest,profile_id,model,effort,invalidated_at FROM bot_native_profile_probes ORDER BY rowid");
const turnRows=()=>sql("SELECT a.task_id,a.phase,a.instance_id,a.node_key,t.turn_id,t.status,t.error_code,t.run_id,t.native_turn_id,t.started_at,t.ended_at,t.source_kind FROM bot_work_actor_bindings a JOIN agent_turns t ON t.task_id=a.task_id WHERE a.work_id="+q(work.id)+" ORDER BY t.rowid");
const readWork=()=>app.invoke('botWorks.get',scope);
const readPlan=()=>app.invoke('botPlans.current',{projectId:scope.projectId,teamId:scope.teamId,workId:scope.workId});
const rowsForTable=(table,fields)=>sql('SELECT '+fields+' FROM '+table+' WHERE work_id='+q(work.id)+' ORDER BY rowid');
async function waitPlan(){
  const deadline=Date.now()+300000;let last=null;
  while(Date.now()<deadline){
    assertOwned();last=await readPlan();const turns=turnRows(),prep=turns.filter(t=>t.phase==='preparation');
    if(last.candidate?.state==='validated'&&last.candidate.source.turnId===explicitTurn&&prep.some(t=>t.turn_id===explicitTurn&&t.status==='completed')&&prep.every(t=>!['accepted','dispatching','started'].includes(t.status))){
      const a=rowsForTable('bot_admissions','state,task_id,turn_id,reason,run_id');if(a.length&&a.every(v=>v.state==='released'))return last.candidate;
    }
    if(prep.length&&prep.every(t=>!['accepted','dispatching','started'].includes(t.status))&&!last.candidate&&last.latest)throw Error('Original native preparation produced no validated plan; '+JSON.stringify({turns:prep,status:last.latest.state,diagnostics:last.latest.diagnostics}).slice(0,2800));
    if(prep.some(t=>t.turn_id===explicitTurn&&['failed','unknown','canceled','interrupted'].includes(t.status)))throw Error('New explicitly authorized original-Work turn failed; no further issue: '+JSON.stringify(prep));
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
async function waitDelivery(max=15*60*1000){
 const started=Date.now();let s,lastProgress=Date.now(),fingerprint='',w;
 while(Date.now()-started<max){
   assertOwned();w=await readWork();s=inspectWork();
   const f=JSON.stringify({run:s.run,turns:s.turns.map(t=>[t.turn_id,t.status]),attempts:s.attempts.map(t=>[t.id,t.state]),admissions:s.admissions.map(a=>[a.id,a.state])});
   if(f!==fingerprint){lastProgress=Date.now();fingerprint=f;result.currentWorkObservation=s;save();}
   if(w.run?.state==='delivered'&&s.admissions.every(a=>a.state==='released'))return {w,s};
   if(['cancelled','failed'].includes(w.run?.state))throw Error('Original Work terminal '+w.run.state);
   if(s.admissions.some(a=>a.state==='unknown')||s.turns.some(t=>t.status==='unknown'))throw Error('Original native outcome unknown; preserve no reissue');
   if(Date.now()-lastProgress>45000&&s.turns.length&&s.turns.every(t=>!['accepted','dispatching','started'].includes(t.status)))throw Error('Actual original work idle before delivery; no automatic extra message. '+JSON.stringify(s).slice(0,3600));
   await pause(700);
 }throw Error('Original work wait expired without reissue: '+JSON.stringify(s).slice(0,3800));
}
try{
 await boot('DEV33 exact isolated prior App data for no-new-call history and own work',data,home);
 const pre=await record('PRECONDITION-ORIGINAL','same original independent test profile and project; not a new provider connection',async()=>{
  assert.equal(proxyUrl,original.externalSyntheticBridge.endpoint);assert.equal(sql('SELECT count(*) n FROM ai_providers')[0].n,1);
  profile=(await app.invoke('agents.list')).find(v=>v.id===originalPre.profileId);assert(profile?.available);target={...targetBase,profileId:profile.id};
  assert.equal((await briefProfileRows()).length,3);return {profileId:profile.id,target,priorProbeIds:(await briefProfileRows()).map(p=>p.request_id)};
 });if(!pre)throw Error('original profile unavailable; no retry');
 const setup=await record('M18-B079 UI workflow precondition / I actual configured custom team','read previously saved exact synthetic project/team/templates after actual normal App restart; no repeated setup writes; observe actual editor only, not claim creation UI',async()=>{
  const originalFailure=JSON.parse(readFileSync(join(root,'DEV33-real-document-work/result.json'),'utf8')),second=JSON.parse(readFileSync(join(root,'DEV33-real-document-work-resume/result.json'),'utf8'));
  assert(originalFailure.steps[1].state==='observed-pass'&&originalFailure.steps[2].state==='observed-fail'&&[originalFailure,second].every(a=>a.externalSyntheticBridge.traffic.length===0&&a.exits[0].exit.code===0));
  templates=(await app.invoke('botConfig.templates',{includeArchived:true})).filter(t=>names.includes(t.revision.config.name));assert.equal(templates.length,3);
  for(const d of defs){const t=templates.find(v=>v.revision.config.name===d.name);assert.deepEqual(t.revision.config.model,target);assert.equal(t.revision.config.sop,d.sop);}
  const dir=join(root,'DEV33-isolated-document-project');assert(existsSync(join(dir,'unrelated-private-marker.txt')));
  const projects=sql("SELECT id,name FROM projects WHERE name='DEV33 合成文档项目'");assert.equal(projects.length,1);project={id:projects[0].id};
  const teams=await app.invoke('botTeams.list',{projectId:project.id,includeArchived:true});assert.equal(teams.length,1);team=teams[0];assert.equal(team.name,teamName);
  lead=team.members.find(m=>m.revision.config.roleKeys.includes(defs[0].role));writer=team.members.find(m=>m.revision.config.roleKeys.includes(defs[1].role));reviewer=team.members.find(m=>m.revision.config.roleKeys.includes(defs[2].role));assert(lead&&writer&&reviewer);assert.equal(team.leadInstanceId,lead.id);assert.equal(writer.revision.review.reviewerInstanceId,reviewer.id);
  const registry=await app.invoke('capabilities.managedList'),method=registry.items.find(x=>x.name==='principle-prove-it-works'&&x.botMethod?.available);assert.equal(writer.revision.config.skills[0].capabilityId,method.id);
  await goProjectBots(project.id);await wait(by('[data-testid=project-bots]'));await click(memberButton(writer));await click(tab('工作规范'));await expectText('独立复核关系');await shot('actual-custom-team-precondition');
  assert.equal(traffic.length,0);return {precondition:'actual IPC saved in original App and read through trusted service and actual UI after normal restart, not E creation',method:{id:method.id,packageDigest:method.botMethod.packageDigest},project:{id:project.id,path:dir},team:{id:team.id,groupId:team.groupId,lead:lead.id,ruleRevision:team.ruleRevision.id},members:team.members.map(m=>({id:m.id,rev:m.revision.id,name:m.revision.config.name,role:m.revision.config.roleKeys,model:m.revision.config.model,skills:m.revision.config.skills,review:m.revision.review})),projectMarkerSHA:sha(readFileSync(join(dir,'unrelated-private-marker.txt')))};
 });if(!setup)throw Error('original saved precondition not verified; no provider call');
 const qual=await record('M17 A088 A090 A095 new actual build qualification','explicit UI original new build qualification only once; repeat historical proof never imported',async()=>{
  await click(memberButton(lead));await click(tab('模型与 Skills'));await wait(by('[data-testid=bot-native-profile-probe]'));
  await wait(button('验证原生能力','[data-testid=bot-native-profile-probe]'));const before=briefProfileRows();assert.equal(before.length,3);await click(button('验证原生能力','[data-testid=bot-native-profile-probe]'));await expectText('可能计费');await shot('real-qualification-confirmation');
  fixture.stage='qualification';await click(button('确认实际调用并验证','[data-testid=bot-native-profile-probe]'));
  const entered=await waitActual(briefProfileRows,v=>v.length===4,'one new original qualified request',25000),requestId=entered[3].request_id;
  const latest=await waitActual(briefProfileRows,v=>v.length===4&&v[3].state!=='running','original native qualification',900000);
  assert.equal(latest[3].request_id,requestId);assert.equal(latest[3].state,'verified',clean(latest[3].stage));assert(latest[3].evidence_digest);
  const proof=sql("SELECT evidence_json,evidence_digest FROM bot_native_profile_probes WHERE request_id="+q(requestId))[0],native=JSON.parse(proof.evidence_json);assert.equal(native.model,model);assert.equal(native.effort,'high');assert(native.automatic&&native.manual&&native.restoredSession);
  await expectText('真实原生角色');await shot('real-qualification-pass');return {requestId,digest:proof.evidence_digest,evidence:native};
 });if(!qual)throw Error('original qualification failed/unknown; no retry');
 const prep=await record('M17 A003 A011 / M18 B021 B022 original failure and explicit new Work reply','actual same original confirmed synthetic Work and preparation task, failure preserved; distinct user clarification via actual UI (not resend)',async()=>{
  fixture.stage='preparation';await click(button('打开团队群'));await wait(by('[data-testid=bot-group]'));
  const rows=await app.invoke('botWorks.list',scopeFor(project,team));const matches=rows.filter(w=>w.requirement.title===workTitle);
  assert.equal(matches.length,1);work=matches[0];scope={...scopeFor(project,team),workId:work.id,origin:work.origin};
  assert.equal(work.id,'f33bc6ee-dd21-4e10-b162-05d0029f281d');assert.equal(work.state,'confirmed');assert.equal(work.run,null);
  assert.equal(work.requirement.id,'5598a63e-2e5b-466a-8bd6-d0b8006b06d8');assert.equal(work.confirmation.id,'36ea914c-22b4-414b-a2a9-d1864e5b6d9a');
  assert(work.requirement.markdown.includes(authorLiteral)&&work.requirement.acceptanceCriteria.length===1);
  await expectText(workTitle);await expectText('供应商响应流中断；原回执已保留。');await expectText('原输入已保留，不自动重新发行');
  assert.equal(await has(button('由负责人准备计划')),false);await shot('actual-original-preparation-failure');
  const before=inspectWork(),prior=before.turns[0];
  assert.equal(before.run.length,0);assert.equal(before.actor.length,1);assert.equal(before.actor[0].task_id,'7baed907-70b6-46cf-81ae-ccf268fc7c4c');
  assert.equal(before.turns.length,1);assert.equal(prior.turn_id,'0d768408-c496-4edb-a2c2-cbca21434aec');assert.equal(prior.status,'failed');
  assert.equal(before.admissions.length,1);assert.equal(before.admissions[0].state,'released');assert.equal((await readPlan()).candidate,null);
  const clarification='请在当前这一个已确认 Work 中继续制定候选计划（不是重发原失败回合，也不改范围/权限/确认稿）。本次工具 wy_work_input 返回 text 时请直接读取准确 UTF-8 并继续 nextOffset，严禁猜测 Base64 中的字面值。请重新读取当前及全部 required 输入后直接用一个 wy_work_submit_plan 调用提交符合合同的简明候选，不需要先长篇总结。按现有两个不同成员和准确文档判据，作者 result 精确为“'+authorLiteral+'”，独立报告 target 精确为“'+reportLiteral+'”，无额外空格或引号；只使用已提供的私有文档政策和准确匹配的已核作者方法。';
  await click(button('回复当前工作'));await input(by('textarea[aria-label="给团队发消息"]'),clarification);
  await click(accessible('发送给团队'));
  const receipt=await waitActual(()=>rowsForTable('bot_group_messages','id,client_request_id,work_id,recipient_instance_id,recipient_revision_id,source_task_id,source_turn_id,state'),v=>v.length===1&&v[0].state==='queued','exact new explicit group reply receipt',25000);
  assert.equal(receipt[0].source_task_id,before.actor[0].task_id);assert.equal(receipt[0].recipient_instance_id,lead.id);explicitTurn=receipt[0].source_turn_id;
  assert(explicitTurn&&explicitTurn!==prior.turn_id);
  result.explicitReply={receipt:receipt[0],priorFailedTurn:prior};save();
  await shot('actual-new-same-work-reply');
  const plan=await waitPlan(),all=inspectWork();assert.equal(all.run.length,0);assert.equal(all.actor.length,1);assert.equal(all.actor[0].instance_id,lead.id);
  const tasks=plan.document.entries.flatMap(e=>e.kind==='task'?[{ref:{itemId:e.id},task:e}]:e.tickets.map(t=>({ref:{itemId:e.id,ticketId:t.id},task:t})));
  assert.equal(tasks.length,2,'expected one writer and one distinct reviewer');
  const wt=tasks.find(t=>t.task.ownerInstanceId===writer.id),rt=tasks.find(t=>t.task.ownerInstanceId===reviewer.id);assert(wt&&rt);
  assert(wt.task.methods.some(m=>m.capabilityId===writer.revision.config.skills[0].capabilityId));assert(wt.task.validation.some(v=>v.documentCheck?.text===authorLiteral&&v.documentCheck.section==='result'));
  assert(rt.task.validation.some(v=>v.documentCheck?.text===reportLiteral&&v.documentCheck.section==='target'));assert(plan.document.checks.some(c=>c.binding.kind==='member-review'&&c.binding.authorInstanceId===writer.id));
  assert(tasks.every(t=>t.task.access.workspace==='private-work-documents'&&t.task.access.paths.length===0&&t.task.access.policyRef==='willyou-host-private-documents-v1'));
  const task=sql("SELECT id,cwd,dir_id FROM tasks WHERE id="+q(all.actor[0].task_id))[0];assert(task.cwd.startsWith(join(data,'bot-private-leads')+'/'));assert.equal(task.dir_id,null);assert.equal(realpathSync(task.cwd),task.cwd);assert.equal(lstatSync(task.cwd).mode&0o077,0);
  await expectText('确定性文档验证合同');await reveal(button('运行启动预检'));await shot('candidate-real-plan');
  assert.equal(plan.source.turnId,explicitTurn);
  const readRows=sql("SELECT json_extract(payload,'$.source') source,json_extract(payload,'$.turnId') turnId,json_extract(payload,'$.inputRef') inputRef,json_extract(payload,'$.complete') complete FROM agent_events WHERE task_id="+q(task.id)+" AND event_type='managed_context.receipt' AND json_extract(payload,'$.turnId')="+q(explicitTurn)+" ORDER BY seq");
  assert(readRows.some(x=>x.source==='input-read'&&x.complete===1&&x.inputRef==='requirement:'+work.requirement.id));
  return {work:work.id,requirement:work.requirement.id,confirmation:work.confirmation.id,plan,leadTask:task,originalPrepActor:all.actor[0],turns:all.turns,admissions:all.admissions,explicitReply:receipt[0],newReadReceipts:readRows};
 });if(!prep)throw Error('new explicit original-Work continuation failed/unknown; no further issue');
 const preflight=await record('M17 A011 A012 A013 / M18 B023 B024 actual accept','real UI preflight selected actual profiles and private document permissions; confirm exact original key; same lead task promoted, only one WorkRun',async()=>{
  const before=inspectWork();assert.equal(before.run.length,0);await click(button('运行启动预检'));
  const all=await waitActual(()=>app.invoke('botWorks.launchHistory',scope),v=>v.length===1,'actual original start preflight',20000);const original=all[0];assert.equal(original.state,'prepared',JSON.stringify(original.checks));assert(original.checks.every(c=>['verified','not-required'].includes(c.state)));
  await reveal(button('确认启动'));await shot('actual-preflight-verified');fixture.stage='work-execution';await click(button('确认启动'));
  const histories=await waitActual(()=>app.invoke('botWorks.launchHistory',scope),v=>v.length===1&&v[0].state!=='prepared','actual single original acceptance',30000);assert.equal(histories[0].clientRequestId,original.clientRequestId);assert.equal(histories[0].state,'accepted',JSON.stringify(histories[0].settlementChecks));assert(histories[0].run?.id);
  work=await readWork();assert.equal(work.run.id,histories[0].run.id);runScope={projectId:project.id,teamId:team.id,workId:work.id,workRunId:work.run.id};
  const after=inspectWork();assert.equal(after.run.length,1);const row=after.actor.find(a=>a.node_key===null);assert.equal(row.task_id,before.actor[0].task_id);assert.equal(row.id,before.actor[0].id);assert.equal(row.phase,'accepted');
  return {original:histories[0],run:after.run[0],sameActor:row,prior:before.actor[0]};
 });if(!preflight)throw Error('original preflight/accept not verified; no new launch key');
 await record('M17 original actual doc Work / M18-B079 independent real chain','actual original lead, writer and independent reviewer use native host methods, actual M14 delegation, actual sealed document evidence, quality decisions and final original release',async()=>{
  const {w,s}=await waitDelivery(),artifacts=await app.invoke('botExecution.artifacts',runScope),readiness=await app.invoke('botExecution.deliveryReadiness',runScope),nodes=await app.invoke('botPlans.nodes',runScope);
  assert.equal(w.run.state,'delivered');assert(readiness.ready&&readiness.delivery?.state==='delivered');assert.equal(s.actor.length,3);assert.equal(s.attempts.length,2);assert(s.attempts.every(a=>a.settled_at!==null&&a.state==='completed'&&a.delegation_id&&a.agent_attempt_id&&a.agent_task_id));assert(s.admissions.every(a=>a.state==='released'&&a.drain_proof_digest));
  const authorTask=s.actor.find(a=>a.instance_id===writer.id),reviewTask=s.actor.find(a=>a.instance_id===reviewer.id),leadTask=s.actor.find(a=>a.instance_id===lead.id);assert(authorTask&&reviewTask&&leadTask);assert.equal(new Set([authorTask.task_id,reviewTask.task_id,leadTask.task_id]).size,3);
  const paths=sql("SELECT id,cwd,dir_id FROM tasks WHERE id IN ("+s.actor.map(a=>q(a.task_id)).join(',')+")");assert(paths.every(p=>p.dir_id===null&&realpathSync(p.cwd)===p.cwd&&(lstatSync(p.cwd).mode&0o077)===0));assert.equal(new Set(paths.map(p=>p.cwd)).size,3);assert(paths.filter(p=>p.id!==leadTask.task_id).every(p=>p.cwd.startsWith(join(data,'bot-private-attempts')+'/')));
  const refs=sql("SELECT v.id,v.author_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.digest,a.node_key,a.output_key FROM bot_artifact_versions v JOIN bot_artifacts a ON a.id=v.artifact_id WHERE a.work_run_id="+q(work.run.id)+" ORDER BY v.rowid");
  assert.equal(artifacts.length,2);assert(artifacts.some(a=>a.authorId===writer.id&&a.markdown.includes(authorLiteral)));assert(artifacts.some(a=>a.authorId===reviewer.id&&a.markdown.includes(reportLiteral)));
  const evidence=sql("SELECT id,attempt_id,origin_task_id,origin_run_id,origin_turn_id,original_operation_id,proof_digest,proof_json FROM bot_operation_evidence WHERE work_run_id="+q(work.run.id)+" ORDER BY rowid").map(v=>({...v,proof:JSON.parse(v.proof_json),proof_json:undefined}));
  assert(evidence.some(e=>e.origin_task_id===authorTask.task_id&&e.proof.observations.some(o=>o.kind==='validation'&&o.status==='pass')));
  assert(evidence.some(e=>e.origin_task_id===reviewTask.task_id&&e.proof.observations.some(o=>o.kind==='review-observation'&&o.status==='pass')));
  const reviews=sql("SELECT id,attempt_id,reviewer_id,target_version_id,report_version_id,verdict,dimensions_json FROM bot_review_receipts WHERE work_run_id="+q(work.run.id)+" ORDER BY rowid");assert.equal(reviews.length,1);assert.equal(reviews[0].reviewer_id,reviewer.id);assert.equal(reviews[0].verdict,'PASS');
  const context=sql("SELECT task_id,seq,json_extract(payload,'$.source') source,json_extract(payload,'$.action') action,json_extract(payload,'$.turnId') turnId,json_extract(payload,'$.nativeSessionId') session,json_extract(payload,'$.generation') generation,json_extract(payload,'$.inputRef') inputRef,json_extract(payload,'$.inputDigest') inputDigest,json_extract(payload,'$.complete') complete,json_extract(payload,'$.mode') mode,json_extract(payload,'$.fullReadCount') fullReadCount FROM agent_events WHERE task_id IN ("+s.actor.map(a=>q(a.task_id)).join(',')+") AND event_type='managed_context.receipt' ORDER BY task_id,seq");
  assert(context.some(r=>r.task_id===authorTask.task_id&&r.source==='input-read'&&r.complete===1&&r.inputRef?.includes(':SKILL.md')));assert(context.some(r=>r.task_id===authorTask.task_id&&r.source==='input-read'&&r.complete===1&&r.inputRef?.includes(':CHECKS.md')));
  assert(context.some(r=>r.task_id===leadTask.task_id&&r.action==='dispatch'));assert(context.some(r=>r.task_id===reviewTask.task_id&&r.action==='submit-review'));
  const actualRequests=traffic.filter(v=>['preparation','work-execution'].includes(v.stage)&&v.path==='/v1/messages');
  assert(actualRequests.length>0&&actualRequests.every(v=>v.model===model&&v.effort==='high'&&v.systemHasCurrent&&v.toolNames.every(n=>typeof n==='string'&&n.startsWith('mcp__')&&n.includes('__wy_work_'))&&v.toolNames.some(n=>n.endsWith('__wy_work_context'))));
  const dir=result.steps.find(x=>x.id.includes('B079 UI')).details.project.path;assert.equal(sha(readFileSync(join(dir,'unrelated-private-marker.txt'))),result.steps.find(x=>x.id.includes('B079 UI')).details.projectMarkerSHA);
  await click(tab('成果'));await expectText('原负责人交付回执及安全收尾已核');await shot('actual-doc-delivery');
  await click(tab('成员'));await expectText('无已登记占用');await shot('actual-doc-members-released');
  return {actual:s,nodes,paths,artifacts:refs,readiness,reviews,evidence,context,actualProviderCalls:actualRequests.length};
 });
}catch(error){result.fatal=clean(error);save();console.error(clean(error));}
finally{if(app)await quit('actual isolated app normal quit').catch(e=>{result.cleanupError=clean(e);});proxy.closeAllConnections();await new Promise(resolve=>proxy.close(()=>resolve()));upstreamAgent.destroy();fixture.proxyClosed=true;save();}
console.log(JSON.stringify({steps:result.steps.map(x=>({id:x.id,state:x.state,message:x.message})),fatal:result.fatal,exits:result.exits.map(x=>x.exit)},null,2));
if(result.fatal||result.steps.some(s=>s.state!=='observed-pass')||result.cleanupError)process.exitCode=1;
