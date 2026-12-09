import assert from 'node:assert/strict';
import * as http from 'node:http';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const dir=realpathSync(dirname(process.argv[1])),root=realpathSync(dirname(dir)),pack=join(root,'DEV06-package-source');
const executable=join(root,'DEV36a-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'DEV36a-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const originalRoot=join(root,'DEV32-real-group-bridge'),data=join(originalRoot,'isolated-app-data'),home=join(originalRoot,'isolated-home'),out=join(root,'DEV36a-original-physical-recovery');
assert(root.startsWith('/private/tmp/willyou-bot-development.')&&data===realpathSync(data)&&home===realpathSync(home)&&!existsSync(out)&&existsSync(executable)&&existsSync(asar));
for(const k of Object.keys(process.env))if(/(?:API.?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL)/i.test(k)||/^(?:ANTHROPIC_|OPENAI_|CLAUDE_|CODEX_|GOOGLE_|GEMINI_|DEEPSEEK_|RJMODEL_)/.test(k))delete process.env[k];
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=b=>createHash('sha256').update(b).digest('hex'),result={schema:1,scope:'DEV36a real packaged App/reopen SAME original isolated Work; no storage seam, credential, provider call, or new business request',startedAt:new Date().toISOString(),asarSHA256:sha(readFileSync(asar)),providerDenyRequests:[],launches:[],steps:[]};
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
assert.equal(result.asarSHA256,process.env.WY_EXPECTED_ASAR);
const inspect=(closed=false)=>JSON.parse(execFileSync('/usr/bin/python3',[join(dir,'read-original-work.py'),...(closed?['closed']:[])],{encoding:'utf8',timeout:10000}));
const initial=JSON.parse(readFileSync(join(dir,'original-before.json'),'utf8'));
assert.deepEqual(inspect(true),initial,'original database changed after preflight');
const deny=http.createServer((req,res)=>{result.providerDenyRequests.push({time:new Date().toISOString(),method:req.method});save();req.resume();res.writeHead(503,{'content-type':'text/plain'}).end('offline isolated recovery; no forwarding');});
deny.listen(55440,'127.0.0.1');await once(deny,'listening');save();
let app,exit;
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
 const expected=result.launches.at(-1);assert(expected?.info.pid===app.processId&&expected.info.data===data);
 assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),expected.os);
}

async function click(spec){
  const end=Date.now()+12_000;let last;
  while(Date.now()<end){
    last=await app.evaluate(expression(locate,spec));
    if(last.clickable){
      const confirm=await app.evaluate(expression(locate,spec));if(!confirm.clickable||Math.abs(confirm.x-last.x)>1||Math.abs(confirm.y-last.y)>1){await pause(120);continue;}
      last=confirm;assertOwned();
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

async function wait(spec,ms=12000){await app.waitFor('('+expression(locate,spec)+').found===true',ms);}
const view=()=>app.evaluate('document.body.innerText');
async function expectText(text,ms=12000){await app.waitFor('document.body.innerText.includes('+JSON.stringify(text)+')',ms);}
const shot=name=>app.screenshot(join(out,name+'.png'));
const step=(name,detail)=>{result.steps.push({name,state:'observed-pass',detail});save();};
const choose=(rows,keys)=>rows.map(v=>Object.fromEntries(keys.map(k=>[k,v[k]])));
function sameOriginal(s){
  assert.deepEqual(s.work,initial.work);assert.deepEqual(s.counts,initial.counts);
  assert.deepEqual(s.artifacts,initial.artifacts);assert.deepEqual(s.proofs,initial.proofs);assert.deepEqual(s.review,initial.review);assert.deepEqual(s.plans,initial.plans);
  assert.equal(s.run.id,initial.run.id);assert.equal(s.run.snapshot_id,initial.run.snapshot_id);assert.equal(s.run.current_plan_revision_id,initial.run.current_plan_revision_id);
  for(const [name,keys] of Object.entries({actors:['id','task_id','instance_id','instance_revision_id','work_run_id','node_key'],turns:['task_id','turn_id','run_id','native_turn_id'],runs:['task_id','run_id','binding_id','generation','pid','process_started_at'],admissions:['id','task_id','turn_id','run_id','member_id'],attempts:['id','node_key','member_id','agent_task_id','agent_run_id','agent_turn_id','delegation_id','agent_attempt_id','contract_digest'],budgets:['id','task_id','turn_id','issued_at']}))assert.deepEqual(choose(s[name],keys),choose(initial[name],keys),name);
}
async function actualReadUntil(){
 const deadline=Date.now()+45000;let latest;
 while(Date.now()<deadline){
  latest=inspect();sameOriginal(latest);
  if(latest.run.state==='awaiting-continue'&&latest.turns.at(-2).status==='unknown'&&latest.admissions.at(-2)?.drain?.unknownPrivateDrain&&latest.admissions.at(-2).state==='released'&&latest.admissions.at(-1).state==='queued')return latest;
  await pause(300);
 }
 result.lastObserved=latest;save();throw Error('Original positive private physical drain not observed');
}
try{
 app=await openElectron({userData:data,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:data,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',NO_PROXY:'localhost,127.0.0.1',no_proxy:'localhost,127.0.0.1'}});
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-original-recovery-identity',synchronous:true});
 assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
 result.launches.push({info,os:execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();

 const first=await actualReadUntil();result.reopened=first;save();
 assert.equal(first.review.length,0);assert.equal(first.events.filter(x=>x.kind==='work-waits-explicit-continue').length,1);assert(!first.events.some(x=>x.kind==='work-delivery-verified'));
 assert.deepEqual(first.attempts,initial.attempts);assert.deepEqual(first.budgets,initial.budgets);assert.deepEqual(first.decisions,initial.decisions);assert.deepEqual(first.run,initial.run);
 assert.equal(first.attempts[0].state,'completed');assert.equal(first.attempts[1].state,'unknown');assert.equal(first.attempts[1].settled_at,null);
 const old=first.admissions.at(-2),drain=old.drain?.unknownPrivateDrain;assert.equal(old.id,initial.admissions.at(-2).id);assert.equal(old.reason,'actual-drain-verified-original-result-unknown');
 assert.equal(drain.taskId,old.task_id);assert.equal(drain.runId,old.run_id);assert.equal(drain.groupState,'stopped');
 assert.deepEqual(drain.root,{pid:61368,startedAt:'darwin-proc-v1:1796699944:821686'});assert.deepEqual(drain.processes,[{kind:'cli',pid:61368,startedAt:'darwin-proc-v1:1796699944:821686'},{kind:'bridge',pid:61379,startedAt:'darwin-proc-v1:1796699944:988576'}]);
 assert.equal(first.artifacts.length,2);assert.equal(first.proofs.length,1);assert.equal(first.nodes.find(n=>n.node_key==='card-review').state,'unknown');assert.equal(result.providerDenyRequests.length,0);
 step('Original actual previous native physical slot safely released, original review UNKNOWN and budget unchanged; no reissue',{oldAdmissionId:old.id,drain,originalReviewerTurn:first.turns.at(-2),originalAttempt:first.attempts[1],budget:first.budgets.at(-1),workRun:first.run});
 // The test App alone is moved to the observed secondary display if present.
 const placement=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own App only');const w=E.BrowserWindow.getAllWindows()[0],ds=E.screen.getAllDisplays(),d=ds.find(d=>d.bounds.x>0);if(!w||!d)return {moved:false};const before=w.getBounds(),r=d.workArea;w.setBounds({x:r.x+Math.max(0,Math.floor((r.width-before.width)/2)),y:r.y+Math.max(0,Math.floor((r.height-before.height)/2)),width:before.width,height:before.height});return {moved:true,display:d.id,before,after:w.getBounds()}})()",{label:'private-window-secondary-placement',synchronous:true});
 result.placement=placement;save();
 await wait(by('[data-testid="nav-home"]'));await click(by('[data-testid="nav-home"]'));
 const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(initial.work.project_id)+']';
 await wait(by(row));
 const group=by(row+' [data-testid="sidebar-bot-group"]','DEV33 独立文档三人团队');
 if(await has(group))await click(group);
 else{await click(by(row+' [data-testid="sidebar-project-more"]'));await click(by('[data-testid="sidebar-project-bots"]'));await wait(by('[data-testid="project-bots"]'));await click(button('打开团队群'));}
 await wait(by('[data-testid="bot-group"]'));
 const wtitle='DEV33 独立合成库存核对卡';
 if(!(await app.evaluate("Array.from(document.querySelectorAll('.wy-bot-work-detail h2')).some(e=>e.textContent=== "+JSON.stringify(wtitle)+")"))){
  const exact=await app.evaluate("Array.from(document.querySelectorAll('[data-testid=bot-group] aside button')).filter(e=>e.querySelector('strong')?.textContent=== "+JSON.stringify(wtitle)+").map(e=>e.textContent.trim())");
  assert.equal(exact.length,1);await click(by('[data-testid="bot-group"] aside button',exact[0].trim()));
 }
 await expectText(wtitle);await expectText('等待继续');await click(by('button[role=tab]','成员'));
 await expectText('原回合排空时结果仍待核实');
 await expectText('无已登记占用');await shot('actual-original-physical-release-members');
 step('Actual original Work page shows released private physical slot, waiting continue, original result remains unknown',{waitingContinue:true,physicalReleaseNotice:true});
 await click(button('工作信息'));
 const reason=field('控制原因（真实宿主决策）');
 await input(reason,'隔离验收：已排空但原结果未知，不允许重发原请求。');
 await click(button('继续'));
 await expectText('原独立资源已排空，但原实际结果和预算仍待按原键核实，不能续发');
 await shot('actual-original-continue-rejected');
 const stable=inspect();sameOriginal(stable);assert.deepEqual(stable.decisions,initial.decisions);assert.deepEqual(stable.run,initial.run);
 assert.deepEqual(stable.attempts,initial.attempts);assert.deepEqual(stable.budgets,initial.budgets);assert.deepEqual(stable.admissions,first.admissions);assert.equal(result.providerDenyRequests.length,0);
 result.stable=stable;step('Real Continue UI fails at original UNKNOWN gate before any new decision/turn/budget/provider request; no replay',{decisions:stable.decisions.length,run:stable.run.state,providerDenyRequests:0});

}catch(e){result.error={name:e.name,message:String(e.message).slice(0,1600)};if(app)try{await shot('actual-recovery-failure');}catch{};save();process.exitCode=1;}
finally{
 if(app){
  assertOwned();
  const list=await app.invoke('agentTasks.list').catch(()=>null); if(Array.isArray(list))result.taskStatuses=list.map(t=>({id:t.id,status:t.status}));
  result.quitRequest={pid:app.processId,at:new Date().toISOString(),note:'normal App quit request; if active task prompt appears, native identity/focus verification required'};save();
  try{
   await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),80);return true})()",{label:'private-normal-quit'});
   exit=await app.waitForExit(45000);result.exit=exit;save();assert.equal(exit.code,0);assert.equal(exit.signal,null);
   await app.close();result.afterExit=inspect(true);sameOriginal(result.afterExit);
  }catch(e){result.quitIssue={message:String(e.message).slice(0,600),nativeConfirmationNotAssumed:true};save();
   // Explicit test cleanup, not a business/normal exit or new system action.
   await app.close();result.cleanupFallback=true;process.exitCode=1;
  }finally{result.rendererErrors=app.rendererErrors.map(x=>({kind:x.kind??null}));}
 }
 await new Promise((resolve,reject)=>deny.close(e=>e?reject(e):resolve()));result.denyClosed=true;result.finishedAt=new Date().toISOString();save();
}
if(result.providerDenyRequests.length)process.exitCode=1;
console.log(JSON.stringify({steps:result.steps,issue:result.error??result.quitIssue??null,normalExit:result.exit??null,providerDenyRequests:result.providerDenyRequests.length},null,2));
