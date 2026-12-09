import assert from 'node:assert/strict';
import * as http from 'node:http';
import * as https from 'node:https';
import {once} from 'node:events';
import {pipeline} from 'node:stream/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=join(root,'DEV06-package-source'),
  executable=join(root,'DEV32-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'DEV32-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'DEV32-real-group-bridge');
const providerKey=process.env.RJMODEL_API_KEY;assert(providerKey&&providerKey.length>=8,'Approved isolated provider credential required');delete process.env.RJMODEL_API_KEY;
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
 const row={stage:fixture.stage,path,model:value.model,effort:value.output_config?.effort??null,bodyBytes:body.length,status:null};traffic.push(row);save();
 const upstream=https.request(url,{method:'POST',headers,agent:upstreamAgent},response=>{row.status=response.statusCode;const out={...response.headers};for(const n of ['connection','transfer-encoding','keep-alive','location'])delete out[n];res.writeHead(response.statusCode??502,out).flushHeaders();save();void pipeline(response,res).catch(()=>{response.destroy();res.destroy();});});
 upstream.on('error',()=>{row.status=502;save();if(!res.headersSent)res.writeHead(502).end();else res.destroy();});res.on('close',()=>{if(!res.writableFinished)upstream.destroy();});upstream.end(body);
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
const sql=(statement)=>JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json',join(userData,'smartdd.db'),statement],{encoding:'utf8',timeout:10000}));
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
  try{exit=await current.waitForExit(25000);}catch(error){reqError=(reqError||'')+String(error);await current.close();}
  writeFileSync(join(out,'instance-'+instance+'.log'),clean(current.logs()),{mode:0o600});
  result.exits.push({label,requestError:reqError,exit,rendererErrors:current.rendererErrors});
  await current.close();app=undefined;save();assert.equal(exit?.code,0,'original isolated normal exit failed');assert.equal(exit?.signal,null);
}
async function record(id,label,fn){
  try{const details=await fn();result.steps.push({id,label,state:'observed-pass',details});save();return true;}
  catch(error){result.steps.push({id,label,state:'observed-fail',message:clean(error),stack:clean(error.stack)});if(app)try{await shot('failure-'+result.steps.length);}catch{};save();return false;}
}
const nativePath='/Users/liubu/.local/share/claude/versions/2.1.334',model='claude-opus-5-5',targetBase={kind:'profile',model,effort:'high'};
const sampleDir=join(out,'synthetic-project'),data=join(out,'isolated-app-data'),home=join(out,'isolated-home');
let project,team,profile,target,firstIdentity;
async function waitActual(fn,accept,label,max=180000){const start=Date.now();let value;while(Date.now()-start<max){assertOwned();value=await fn();if(accept(value))return value;await pause(350);}throw Error('Original observation expired: '+label+'; no reissue; last='+clean(JSON.stringify(value)).slice(0,1000));}
async function queryGroup(){return await app.invoke('botGroup.list',{projectId:project.id,teamId:team.id,groupId:team.groupId});}
async function sendQuestion(text,expected){
 await wait(by('[data-testid=bot-group-messages]'));await click(button('普通问答'));await input(by('textarea[aria-label="给团队发消息"]'),text);await click(accessible('发送给团队'));
 const row=await waitActual(queryGroup,v=>v.items.some(x=>x.text===text),'actual original message accepted',25000);const message=row.items.find(x=>x.text===text);assert.equal(row.items.filter(x=>x.text===text).length,1);
 if(expected==='blocked'){assert.equal(message.state,'blocked');assert.equal(message.taskId,null);assert.equal(message.workId,null);return {requestId:message.requestId,state:message.state,detail:message.detail};}
 const completed=await waitActual(queryGroup,v=>v.items.some(x=>x.id===message.id&&x.reply),'actual native completed question and verified read',300000),m=completed.items.find(x=>x.id===message.id);
 assert(m.taskId&&m.turnId&&m.reply&&m.workId===null);assert.match(m.reply.text,expected);
 const actual=await waitActual(()=>sql("SELECT a.state,a.task_id,a.turn_id,a.run_id,a.proof_digest,a.drain_digest,t.status,t.native_turn_id,r.binding_id,r.generation,b.native_id FROM bot_group_question_admissions a JOIN agent_turns t ON t.turn_id=a.turn_id JOIN capability_runs r ON r.run_id=a.run_id JOIN agent_bindings b ON b.binding_id=r.binding_id WHERE a.message_id='"+m.id+"'"),v=>v.length===1&&v[0].state==='released','exact original group admission drained',20000);
 const receiptRows=sql("SELECT seq,json_extract(payload,'$.source') source,json_extract(payload,'$.contextReceiptId') contextReceiptId,json_extract(payload,'$.inputRef') inputRef,json_extract(payload,'$.nativeSessionId') session,json_extract(payload,'$.nativeTurnId') nativeTurnId,json_extract(payload,'$.generation') generation,json_extract(payload,'$.complete') complete FROM agent_events WHERE task_id='"+m.taskId+"' AND event_type='managed_context.receipt' AND json_extract(payload,'$.turnId')='"+m.turnId+"' ORDER BY seq");
 assert(receiptRows.some(r=>r.source==='current-read')&&receiptRows.some(r=>r.source==='input-read'&&r.complete===1&&r.session===actual[0].native_id&&r.generation===actual[0].generation));
 const launch=sql("SELECT event_type,json_extract(payload,'$.configurationDigest') config,json_extract(payload,'$.profileRuntimeFingerprint') runtime,json_extract(payload,'$.capabilityProofId') proof FROM agent_events WHERE task_id='"+m.taskId+"' AND event_type='managed_context.launch_observed' ORDER BY seq");assert(launch.length>=1);
 assert.equal(sql('SELECT count(*) n FROM bot_work_runs')[0].n,0);assert.equal(sql('SELECT count(*) n FROM bot_works')[0].n,0);
 await expectText(m.reply.text.slice(0,Math.min(25,m.reply.text.length)));return {messageId:m.id,requestId:m.requestId,taskId:m.taskId,turnId:m.turnId,reply:m.reply.text,actual:actual[0],receiptRows,launch};
}
async function findProbe(){const rows=sql("SELECT request_id,state,stage,evidence_digest,profile_id,model,effort,invalidated_at FROM bot_native_profile_probes ORDER BY rowid");return rows;}
mkdirSync(sampleDir,{mode:0o700});writeFileSync(join(sampleDir,'README.md'),'# Only synthetic inventory project. No private or business material.\n',{mode:0o600});
try{
 await boot('DEV32 actual isolated application',data,home);
 const pre=await record('PRECONDITION','actual isolated profile, real approved Opus route, project/member fixture (precondition RPC only)',async()=>{
  assert.equal(sql('SELECT count(*) n FROM ai_providers')[0].n,0);assert.equal(sql('SELECT count(*) n FROM app_secrets')[0].n,0);
  const p=await app.invoke('providerSetup.connect',{name:'Independent Opus Model Hub test',preset:null,endpoints:{anthropic:proxyUrl},key:publicToken,authType:'bearer',models:[{id:model,name:model,contextWindow:400000,offline:false,availability:{claude:'untested',codex:'untested'},claude:{reasoningLevels:['high'],defaultReasoning:'high'}}],recommended:{claude:model}});
  assert(p.ok,clean(p.message??'provider setup did not furnish a known original receipt'));assert(p.value.models.find(m=>m.id===model).availability.claude==='available');
  await app.invoke('agents.customToolPath','claude',nativePath);const tools=await app.invoke('agents.tools'),cli=tools.find(t=>t.kind==='claude'&&t.installed&&(t.customPath??t.executable)===nativePath);assert(cli,'exact actual Claude executable not detected');
  profile=await app.invoke('agents.save',{name:'Independent Opus native profile',toolId:cli.id,source:'provider',providerId:p.value.id,models:[model],defaultModel:model,homeVisible:true,isDefault:true,nameCustomized:true});target={...targetBase,profileId:profile.id};assert(profile.available);
  project=await app.invoke('projects.create',{name:'DEV32 合成群验证',description:'Synthetic independent acceptance only',aliases:[],rulesPath:null},[{label:'synthetic',path:sampleDir}]);
  const templates=await app.invoke('botConfig.templates',{includeArchived:false}),manager=templates.find(t=>t.revision.config.name==='研发经理'),library=(await app.invoke('botTeams.templates',{includeArchived:false}))[0],slot=library.revision.config.slots.find(s=>s.templateId===manager.id);assert(slot);
  team=await app.invoke('botTeams.createTeam',{projectId:project.id,name:'DEV32 独立群',source:{kind:'template',templateId:library.id,revisionId:library.revision.id,selectedSlotIds:[slot.slotId],leadSlotId:slot.slotId}});
  let lead=team.members.find(m=>m.id===team.leadInstanceId);assert(lead);
  await app.invoke('botTeams.updateMember',{projectId:project.id,teamId:team.id,instanceId:lead.id,expectedRevisionId:lead.revision.id,config:{...lead.revision.config,model:target},review:lead.revision.review??{kind:'none'}});
  team=await app.invoke('botTeams.team',{projectId:project.id,teamId:team.id});lead=team.members.find(m=>m.id===team.leadInstanceId);assert.deepEqual(lead.revision.config.model,target);
  await app.cdp('Page.reload');await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',15000,{navigation:true});
  return {profileId:profile.id,providerId:p.value.id,model,effort:target.effort,offering:p.value.models.find(m=>m.id===model).availability.claude,actualNative:{path:cli.customPath??cli.executable,version:cli.version},projectId:project.id,teamId:team.id,lead:lead.id,leadRevision:lead.revision.id,group:team.groupId};
 });
 if(!pre)throw Error('Actual approved precondition did not pass; no qualification started');
 await goProjectBots(project.id);await click(button('打开团队群'));await wait(by('[data-testid=bot-group]'));
 const blocked=await record('M17-A001/M18-B021','actual ordinary group message cannot create task/model request without live qualification',async()=>{
  const x=await sendQuestion('未核资格的独立合成问题（禁止调用）','blocked');assert.equal(sql('SELECT count(*) n FROM agent_tasks')[0].n,0);assert.equal((await findProbe()).length,0);return x;
 });if(!blocked)throw Error('Qualification negative precondition failed');
 await click(button('管理团队'));await wait(by('[data-testid=project-bots]'));await click(tab('模型与 Skills'));await wait(by('[data-testid=bot-native-profile-probe]'));
 const accepted=await record('M17-A088/A090/A095 M18-B071','actual product qualification UI consent, real authorised provider, durable generated proof',async()=>{
  await wait(button('验证原生能力','[data-testid=bot-native-profile-probe]'));assert.equal((await findProbe()).length,0);await click(button('验证原生能力','[data-testid=bot-native-profile-probe]'));await expectText('可能计费');assert.equal((await findProbe()).length,0);await shot('actual-confirmation');
  fixture.stage='qualification';await click(button('确认实际调用并验证','[data-testid=bot-native-profile-probe]'));const original=await waitActual(findProbe,v=>v.length===1,'original persisted qualification request',20000);const requestId=original[0].request_id;
  const settled=await waitActual(findProbe,v=>v.length===1&&v[0].state!=='running','same original native probe',900000);assert.equal(settled[0].request_id,requestId);assert.equal(settled[0].state,'verified',clean(settled[0].stage));assert(settled[0].evidence_digest);await app.waitFor('document.querySelector("[data-testid=bot-native-profile-probe]").innerText.includes("真实原生角色")',15000);await shot('actual-qualified-profile');
  const evidence=sql("SELECT evidence_json,evidence_digest FROM bot_native_profile_probes WHERE request_id='"+requestId+"'")[0];const parsed=JSON.parse(evidence.evidence_json);assert.equal(parsed.model,model);assert.equal(parsed.effort,'high');assert(parsed.postEventReads&&parsed.effectBeforeCurrentDenied&&parsed.restoredSession);assert.deepEqual(parsed.originalExits,[true,true]);
  // Metadata is safe: no source bytes, role source or credentials.
  return {requestId,evidenceDigest:evidence.evidence_digest,evidence:parsed,actualRows:settled};
 });if(!accepted)throw Error('Original actual App qualification did not pass; do not reissue');
 const one=await record('M17 ordinary group / M18 group positive','actual group UI asks a newly authorised synthetic question; M14 uses current read and returns original verified answer (no Work)',async()=>{
  fixture.stage='group-first';await click(button('打开团队群'));await wait(by('[data-testid=bot-group]'));const v=await sendQuestion('合成库存问答：观察到 3 件，应有 5 件。请直接回答观察值减应有值的差额是多少，只需一句。',/-\s*2|少\s*2|负\s*2|−\s*2/);firstIdentity=v;await shot('actual-group-answer');return v;
 });if(!one)throw Error('Original real group turn did not pass; do not reissue');
 const two=await record('M17 shared member slot / M18 original group','another different question uses same original long-lived task/session; no extra Work',async()=>{fixture.stage='group-second';const v=await sendQuestion('另一个独立合成问题：6 减 4 等于多少？只需一句。',/2|二/);assert.equal(v.taskId,firstIdentity.taskId);assert.equal(v.actual.native_id,firstIdentity.actual.native_id);assert.notEqual(v.turnId,firstIdentity.turnId);assert.equal((await findProbe()).length,1);await shot('actual-group-continuity');return v;});if(!two)throw Error('Second distinct original group turn not verified');
 await quit('first actual app ordinary normal exit');await boot('DEV32 actual profile and group restart',data,home);
 await record('M17 R35 actual group restart / M18-B071','same saved qualification and original native session restored on actual isolated App restart',async()=>{const old=await findProbe();assert.equal(old.length,1);assert.equal(old[0].state,'verified');await goProjectBots(project.id);await click(button('打开团队群'));await wait(by('[data-testid=bot-group]'));fixture.stage='group-resumed';const v=await sendQuestion('新一轮独立合成问题：8 加 1 等于多少？只需一句。',/9|九/);assert.equal(v.taskId,firstIdentity.taskId);assert.equal(v.actual.native_id,firstIdentity.actual.native_id);assert.notEqual(v.actual.run_id,firstIdentity.actual.run_id);assert.equal((await findProbe()).length,1);await shot('actual-group-resumed');return v;});
}catch(error){result.fatal=clean(error);save();console.error(clean(error));}
finally{if(app)await quit('original actual isolated app normal exit').catch(e=>{result.cleanupError=clean(e);});proxy.closeAllConnections();await new Promise(resolve=>proxy.close(()=>resolve()));upstreamAgent.destroy();fixture.proxyClosed=true;save();}
console.log(JSON.stringify({steps:result.steps.map(x=>({id:x.id,state:x.state,message:x.message})),fatal:result.fatal,exits:result.exits.map(x=>x.exit)},null,2));
if(result.fatal||result.steps.some(s=>s.state!=='observed-pass')||result.cleanupError)process.exitCode=1;
