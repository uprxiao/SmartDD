import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {existsSync,readFileSync,writeFileSync,mkdirSync,realpathSync,statSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {openElectron,pause} from '/private/tmp/willyou-r506-review.nkYcbO8p/frozen/scripts/lib/electron-harness.mjs';
import {verifyManifest} from '/private/tmp/willyou-r506-review.nkYcbO8p/signed-binding.mjs';
const signed=verifyManifest(),pack=signed.source,executable=signed.appExe,packageInput={releaseName:'package'};
assert.equal(signed.exactManifest,'58a92aeb3d92f485f98beb5e278e047e98a3bd59a045d53a5c8e7c35355fdd25');
const root='/private/tmp/willyou-a068-dev49-PH32K2Uy/E507',seed=JSON.parse(readFileSync('/private/tmp/willyou-a068-dev49-PH32K2Uy/evidence/B043-seed.json')),data=seed.fixtureRoot;
assert.equal(realpathSync(data),'/private/tmp/willyou-a068-dev49-PH32K2Uy/tmp/case-tX1Tgg/userData');
const home=join(root,'home'),out=join(root,'round-'+Date.now());mkdirSync(out);
const ready={exactActualIsolation:{XDG_CONFIG_HOME:root+'/config',XDG_DATA_HOME:root+'/data',XDG_CACHE_HOME:root+'/cache',TMPDIR:root+'/tmp'}};
for(const d of Object.values(ready.exactActualIsolation))mkdirSync(d,{recursive:true});
let app,instance=0,userData=data,ownedTarget,ownedStart;
const result={build:signed.build,inputs:[],launches:[],steps:[]};
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2));
async function assertOwned(){assert(app&&ownedTarget);const current=await app.cdp('Target.getTargetInfo');assert.equal(current.targetInfo.targetId,ownedTarget.targetId);assert.equal(current.targetInfo.url,ownedTarget.url);assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),ownedStart);assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);}
function expression(fn,...args){const source='('+fn.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')';new Function('return '+source);return source;}
function locate(spec){
  const text=el=>(el.textContent||'').trim();
  let els=Array.from(document.querySelectorAll(spec.selector));
  if(spec.text!==undefined)els=els.filter(el=>spec.prefix?text(el).startsWith(spec.text):text(el)===spec.text);
  if(spec.strong!==undefined)els=els.filter(el=>[...el.querySelectorAll('strong')].some(x=>text(x)===spec.strong));
  if(spec.contains!==undefined)els=els.filter(el=>(el.innerText||text(el)).includes(spec.contains));
  if(spec.label!==undefined)els=els.filter(el=>(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===spec.label);
  if(spec.strong!==undefined)els=els.filter(el=>(el.querySelector('strong')?.textContent||'').trim()===spec.strong);
  els=els.filter(el=>el.getClientRects().length&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);
  const el=els[spec.index??0];if(!el)return {found:false,count:els.length};
  const r=el.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2,x=cx,y=cy;
  // A real clickable point in the currently clipped control is enough:
  // never assign scrollTop or DOM input values.
  const points=[.5,.22,.78].flatMap(f=>[.5,.25,.75].map(g=>[r.x+r.width*g,r.y+r.height*f]));
  for(const [x,y] of points){
    const hit=document.elementFromPoint(x,y);
    if(x>=1&&x<innerWidth-1&&y>=1&&y<innerHeight-1&&hit&&(el===hit||el.contains(hit))){
      const style=getComputedStyle(el);let visible=style.visibility==='visible'&&Number(style.opacity)>0;
      for(let p=el.parentElement;visible&&p;p=p.parentElement)if(Number(getComputedStyle(p).opacity)===0)visible=false;
      return {found:true,clickable:visible&&!el.disabled,x,y,hover:!visible,count:els.length,text:text(el).slice(0,250),value:el.value,checked:el.checked,tag:el.tagName};
    }
  }
  let scroll=el.parentElement;
  while(scroll){const s=getComputedStyle(scroll);if(/auto|scroll/.test(s.overflowY)&&scroll.scrollHeight>scroll.clientHeight+1)break;scroll=scroll.parentElement;}
  scroll=scroll||document.scrollingElement;
  if(!scroll)return {found:true,clickable:false,reason:'visibility'};
  const b=scroll.getBoundingClientRect(),left=Math.max(0,b.left),right=Math.min(innerWidth,b.right),top=Math.max(0,b.top),bottom=Math.min(innerHeight,b.bottom);
  const sx=(left+right)/2,sy=(top+bottom)/2;
  return {found:true,clickable:false,scroll:{x:sx,y:sy,delta:y<top+46?-Math.max(110,Math.min(600,top-y+100)):y>bottom-46?Math.max(110,Math.min(600,y-bottom+100)):y>sy?Math.min(220,Math.max(75,r.bottom-sy)):-Math.min(220,Math.max(75,sy-r.top))},count:els.length,text:text(el).slice(0,250),reason:'occluded or offscreen'};
}
const by=(selector,text,extra={})=>({selector,...(text===undefined?{}:{text}),...extra});
const button=(text,scope='')=>by(scope+' button',text);
const field=(label,tag='input',scope='')=>({selector:scope+' label '+tag,label});
const has=spec=>app.evaluate(expression(locate,spec)).then(x=>x.found);
async function reveal(spec){
  const end=Date.now()+15_000;let last;
  while(Date.now()<end){
    last=await app.evaluate(expression(locate,spec));
    if(last.clickable){await assertOwned();return last;}
    if(last.hover){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
    if(last.scroll?.delta){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});}
    await pause(120);
  }
  throw Error('UI element unavailable '+JSON.stringify(spec)+' last='+JSON.stringify(last));
}
async function click(spec){
 const p=await reveal(spec);await assertOwned();
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
 const actual=await app.evaluate(expression(locate,spec));assert(actual.clickable&&Math.abs(actual.x-p.x)<3&&Math.abs(actual.y-p.y)<3,'UI element moved after hover');
 result.inputs.push({instance,kind:'click',spec,actual,target:ownedTarget.targetId});
 await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:actual.x,y:actual.y});
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:actual.x,y:actual.y});
 return actual;
}
async function until(fn,expected,label){
  let value;const start=Date.now();do{value=await fn();if(expected(value))return value;await pause(100);}while(Date.now()-start<10000);
  throw Error('actual state timeout '+label+': '+JSON.stringify(value));
}
async function wait(spec,ms=12_000){await app.waitFor('('+expression(locate,spec)+').found===true',ms);}
async function expectText(text){await app.waitFor('document.body.innerText.includes('+JSON.stringify(text)+')',12_000);}
async function shot(name){await app.screenshot(join(out,name+'.png'));}
const sql=(statement)=>{const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',app?join(userData,'smartdd.db'):'file:'+join(userData,'smartdd.db')+'?mode=ro&immutable=1',statement],{encoding:'utf8',timeout:10000}).trim();return raw?JSON.parse(raw):[];};
async function boot(label,data,home){
  instance++;userData=data;mkdirSync(data,{recursive:true,mode:0o700});mkdirSync(home,{recursive:true,mode:0o700});
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:ready.exactActualIsolation.XDG_CONFIG_HOME,XDG_DATA_HOME:ready.exactActualIsolation.XDG_DATA_HOME,XDG_CACHE_HOME:ready.exactActualIsolation.XDG_CACHE_HOME,TMPDIR:ready.exactActualIsolation.TMPDIR,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/'+packageInput.releaseName+'/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
}
const card=()=>app.evaluate(expression(function(){const p=[...document.querySelectorAll('.wy-bot-card')].find(e=>e.querySelector('h3')?.textContent==='Work 预算');if(!p)return null;return {text:p.innerText,buttons:[...p.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled}))};}));
const fieldState=label=>app.evaluate(expression(function(label){const el=[...document.querySelectorAll('label')].find(e=>e.querySelector(':scope > span')?.textContent.trim()===label)?.querySelector('input');return el?{value:el.value,type:el.type,disabled:el.disabled,laidOut:!!el.getClientRects().length}:null;},label));
const actualButtonDisabled=label=>app.evaluate(expression(function(label){const el=[...document.querySelectorAll('button')].find(e=>(e.innerText||e.textContent).trim()===label);return el?el.disabled:null;},label));
async function fillField(spec,value,{replace=false}={}){
 const p=await click(spec);
 assert.equal(await app.evaluate(expression(function(spec){const a=document.activeElement;return Boolean(a&&a.tagName==='INPUT'&&a.closest('label')?.querySelector(':scope > span')?.textContent.trim()===spec.label);},spec)),true);
 if(replace){
   await assertOwned();
   await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'a',code:'KeyA',modifiers:4,windowsVirtualKeyCode:65});
   await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',modifiers:4,windowsVirtualKeyCode:65});
 }
 result.inputs.push({instance,kind:'Input.insertText',target:ownedTarget.targetId,label:spec.label,text:value});
 await assertOwned();await app.cdp('Input.insertText',{text:value});
 const seen=await until(()=>app.evaluate(expression(locate,spec)),v=>v.found&&v.value===value,'actual input '+spec.label);return seen;
}
const snapshot=()=>({inode:statSync(join(data,'smartdd.db')).ino,runs:sql('select id,state,work_id from bot_work_runs order by rowid'),policy:sql('select work_id,ordinal,policy_json,reason from bot_budget_revisions order by ordinal'),turns:sql('select turn_id,status from agent_turns order by rowid'),ledger:sql('select id,state,issued_at,usage_digest from bot_budget_operations order by rowid'),attempts:sql('select id,state from bot_execution_attempts order by rowid')});
const W1=seed.title,W2='A068 P2 independent approved text';
assert(!existsSync(join(data,'smartdd.db-wal'))&&!existsSync(join(data,'smartdd.db-shm')));
const start=snapshot();assert.deepEqual(start,JSON.parse(readFileSync(join(root,'round-1797307584768/result.json'))).steps.at(-1).db);
if(process.argv[2]==='verifyClosed'){console.log('exact closed ledger verified');process.exit(0)}assert.equal(start.runs[0].id,seed.pause.workRunId);assert.equal(start.runs[0].state,'paused');assert.equal(start.ledger.length,7);assert(start.ledger.every(x=>x.state==='settled'));result.start=start;save();
await boot('B043 controlled group test',data,home);await app.waitFor('Boolean(document.querySelector("[data-testid=nav-settings]"))',25000,{navigation:true});
const state=()=>app.evaluate('document.body.innerText.slice(0,1200)');
const check=async()=>{await assertOwned();const s=snapshot();for(const k of ['inode','turns','ledger','attempts'])assert.deepEqual(s[k],start[k],k);assert.equal(s.runs[0].state,'paused');return s};
const open=async(other=false)=>{
 const row='[data-testid=sidebar-project][data-project-id="'+(other?'other':'project')+'"]';
 await click(by('[data-testid=nav-home]'));await click(by(row+' [data-testid=sidebar-project-team]'));await wait(by('[data-testid=bot-group]'));
 const name=other?W2:W1;await click(by('.wy-bot-work-list button',name,{prefix:true}));await wait(by('h2',name));
};
const reason='B043 保留原三笔记录，仅为独立复核追加三次回合',label='宿主回合上限（留空不限）';
const ops={
 history:async()=>{await click(button("历史"));await wait(by("label select",undefined,{label:"需求修订"}))},
 planHistory:async()=>{await click(button("计划历史"));await wait(by("section[aria-label=原计划修订历史]"))},
 w1:()=>open(),w2:()=>open(true),
 needs:async()=>{await click(by('button[role=tab]','需要你'));await wait(by('.wy-bot-work-list button',W1,{prefix:true}));await expectText('待处理 · 模型预算限制')},
 all:()=>click(by('button[role=tab]','全部')),
 info:()=>click(by('button[aria-label="工作信息"]')),
 budget:async()=>{await click(button('查看工作预算'));await wait(button('调整预算'));await reveal(button('调整预算'))},
 results:async()=>{await click(by('button[role=tab]','成果'));await wait(by('.wy-bot-work-pane button',undefined,{strong:'out · document'}))},
 v1:async()=>{await click(by('.wy-bot-work-pane button',undefined,{strong:'out · document'}));await expectText(seed.retained.ref.digest)},
 edit:async()=>{assert.equal(snapshot().policy.length,1);await click(button('调整预算'));await wait(field(label));assert(await actualButtonDisabled('确认预算调整'));assert.equal((await fieldState(label)).value,'3');await fillField(field('调整原因'),reason);await click(field(label));
 for(const key of [{key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39,nativeVirtualKeyCode:124},{key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8,nativeVirtualKeyCode:51}]){
   await assertOwned();result.inputs.push({instance,kind:'Input.numberNativeKey',target:ownedTarget.targetId,label,key:key.key});
   await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',...key});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',...key});
 }
 await until(()=>fieldState(label),x=>x?.value==='','actual numeric field cleared (never save empty)');
 await assertOwned();await app.cdp('Input.insertText',{text:'6'});await until(()=>fieldState(label),x=>x?.value==='6','limit');await click(field('调整原因'));assert.equal((await fieldState(label)).value,'6')},
 save:async()=>{assert.equal(snapshot().policy.length,1);assert.equal((await fieldState(label)).value,'6');assert.equal((await fieldState('调整原因')).value,reason);assert.equal(await actualButtonDisabled('确认预算调整'),false);
 writeFileSync(join(root,'save-once'),out,{flag:'wx'});await click(button('确认预算调整'));await until(()=>snapshot(),x=>x.policy.length===2,'persist');await until(card,c=>c?.text.includes('上限 6'),'new budget')},
 card:async()=>{await reveal(by('.wy-bot-card h3','Work 预算'));console.log(await card())},
 status:async()=>{},view:async()=>{console.log(await state())}
};
console.log(out,await state(),snapshot().runs);
const rl=createInterface({input:process.stdin});
for await(const command of rl){
 try{
 if(command==='quit'){await assertOwned();const current=app,identity=userData;let reqError;
  try{await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'private-normal-quit'});}catch(error){reqError=String(error);}
 result.quit={reqError,exit:await app.waitForExit(30000)};save();console.log(result.quit);await app.close();break;}
 for(const key of command.trim().split(/ +/)){
 assert(Object.hasOwn(ops,key));await check();await ops[key]();const db=await check();const text=await state(),name=result.steps.length+'-'+key;await shot(name);result.steps.push({name,time:new Date().toISOString(),db,text,card:await card()});save();console.log(key,text.slice(-370));}
 }catch(err){result.steps.push({error:String(err),command});save();console.log(String(err).slice(0,350));}
}
