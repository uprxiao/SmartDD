import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync,renameSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV17-source')),
  executable=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV17-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B052-run-1');
assert(root.endsWith('/DEV17-E-B052-root')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
assert.equal(createHash('sha256').update(readFileSync(asar)).digest('hex'),'74d1744dc3bc652743320da2cbf9ad9a18cc464afdbd2ea22e8228276510ab9b');
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI, isolated local fixture, no native model/provider calls',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),steps:[],launches:[],exits:[]};
let app,instance=0,serial=0,userData,ownedTarget=null,ownedStart=null;result.inputs=[];
async function assertOwned(){assert(app&&ownedTarget);const current=await app.cdp('Target.getTargetInfo');assert.equal(current.targetInfo.targetId,ownedTarget.targetId);assert.equal(current.targetInfo.url,ownedTarget.url);assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),ownedStart);assert.equal(await app.evaluate('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))'),true);}
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
function expression(fn,...args){const source='('+fn.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')';new Function('return '+source);return source;}
function locate(spec){
  const text=el=>(el.textContent||'').trim();
  let els=Array.from(document.querySelectorAll(spec.selector));
  if(spec.text!==undefined)els=els.filter(el=>spec.prefix?text(el).startsWith(spec.text):text(el)===spec.text);
  if(spec.label!==undefined)els=els.filter(el=>(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===spec.label);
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
async function click(spec){
  const end=Date.now()+12_000;let last;
  while(Date.now()<end){
    last=await app.evaluate(expression(locate,spec));
    if(last.clickable){
      await assertOwned();result.inputs.push({instance,kind:'click',spec,actual:last,target:ownedTarget.targetId});
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:last.x,y:last.y});
      await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:last.x,y:last.y});return last;
    }
    if(last.hover){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
    if(last.scroll?.delta){await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});}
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
  instance=++serial;userData=data;mkdirSync(data,{recursive:true,mode:0o700});mkdirSync(home,{recursive:true,mode:0o700});
  const launchEnv=home===homeA?{...f.launchEnvironment,HOME:home,SMARTDD_USER_DATA:data,LANG:'en_US.UTF-8',TZ:'Asia/Singapore'}:{HOME:home,SMARTDD_CLI_HOME:home,SMARTDD_USER_DATA:data,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',ZDOTDIR:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),TMPDIR:process.env.TMPDIR,HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'};app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:launchEnv});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/DEV17-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:launchEnv.SMARTDD_CLI_HOME,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
}
async function quit(label){
  if(!app)return;
  const current=app,identity=userData;
  let reqError=null,exit=null;
  try{await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'private-normal-quit'});}catch(error){reqError=String(error);}
  try{exit=await current.waitForExit(25000);}catch(error){reqError=(reqError||'')+String(error);await current.close();}
  writeFileSync(join(out,'instance-'+instance+'.log'),current.logs(),{mode:0o600});
  result.exits.push({label,requestError:reqError,exit,rendererErrors:current.rendererErrors});
  await current.close();app=undefined;save();assert.equal(exit?.code,0,'original isolated normal exit failed');assert.equal(exit?.signal,null);
}
async function record(id,label,fn){
  try{const details=await fn();result.steps.push({id,label,state:'observed-pass',details});save();return true;}
  catch(error){result.steps.push({id,label,state:'observed-fail',message:String(error),stack:error.stack});if(app)try{await shot('failure-'+result.steps.length);}catch{};save();return false;}
}const f=JSON.parse(readFileSync(join(root,'handoff.json'),'utf8')),seedData=realpathSync(f.actualPhysicalUserData),homeA=realpathSync(f.launchEnvironment.HOME),homeB=join(out,'home-second');
assert(seedData===realpathSync(join(root,'..','A2-B052-App-precondition-final','userData'))&&f.doNotCopyOrMoveUserData&&f.noModelUseAuthorized);assert.equal(sha(readFileSync(join(root,'handoff.json'))),'56b674513c4ba62db9923927d5c4b8bc5fa875f150149f2cbb5796c0ac364e8f');
const p1=f.P1,p2=f.P2,expectedTitle=p1.current.revision.memory.title,v3Text='B052 UI V3 first actual writer; stale second writer and failures must not replace it',oldRoot=p1.project.directory.path,newRoot=join(dirname(oldRoot),'P1-moved-by-B052-ui'),marker=join(newRoot,'project-note.md');
const current=()=>({app,instance,userData,ownedTarget,ownedStart});const activate=x=>{({app,instance,userData,ownedTarget,ownedStart}=x);};let A,B,v3,modeFault,dbTriggerInstalled=false;
const sqlText=s=>"'"+String(s).replaceAll("'","''")+"'";
const memoryList=p=>app.invoke('botMemory.list',{...p.scope,includeStopped:true});const history=p=>app.invoke('botMemory.history',{...p.scope,memoryId:p.current.id});
const proposals=()=>app.invoke('botMemory.proposals',{projectId:p1.scope.projectId,teamId:p1.scope.teamId});
const counts=()=>Object.fromEntries(Object.keys(f.zeroCounts).map(t=>[t,sql('SELECT count(*) n FROM '+t)[0].n]));
const zero=()=>{const c=counts();assert.deepEqual(c,f.zeroCounts);return c;};
const memField=field('正文（Markdown）','textarea','.wy-bot-memory-edit');const memButton=by('.wy-bot-memory-row',expectedTitle,{prefix:true});const readBody=()=>app.evaluate("document.querySelector('.wy-bot-memory-edit textarea')?.value");
const openMemory=async(p)=>{await goProjectBots(p.scope.projectId);await click(tab('管理团队'));await click(accessible(p.member.name+' · '+p.member.id,'.wy-bot-member-grid'));await click(button('私有记忆','.wy-bot-member-detail'));await wait(memButton);await click(memButton);await wait(memField);};
const raw=()=>{const ids=[p1.current.id,p2.current.id].map(sqlText).join(',');return {entries:sql('SELECT * FROM bot_memories WHERE id IN ('+ids+') ORDER BY id'),revisions:sql('SELECT * FROM bot_memory_revisions WHERE memory_id IN ('+ids+') ORDER BY memory_id,ordinal'),objects:sql("SELECT * FROM bot_content_objects WHERE owner_kind='memory-private' AND owner_id IN ("+[p1.member.id,p2.member.id].map(sqlText).join(',')+") ORDER BY id"),ops:sql("SELECT * FROM bot_content_operations WHERE owner_kind='memory-private' AND owner_id IN ("+[p1.member.id,p2.member.id].map(sqlText).join(',')+") ORDER BY created_at,id"),proposals:sql('SELECT * FROM bot_memory_proposals WHERE id='+sqlText(p1.pending[0].proposal.id))};};
const objectHashes=s=>Object.fromEntries(s.objects.map(o=>{const root=join(seedData,'bot-memory-content','objects');const matches=readdirSync(root).map(d=>join(root,d,o.id)).filter(existsSync);assert.equal(matches.length,1);const path=matches[0];assert(!lstatSync(path).isSymbolicLink());const digest=sha(readFileSync(path));assert.equal(digest,o.digest);return[o.id,digest];}));
const unknown=()=>{const row=sql('SELECT state,manifest_json FROM bot_content_operations WHERE id='+sqlText(f.unknown.manifest.operationId))[0];assert.equal(row.state,'prepared');assert.deepEqual(JSON.parse(row.manifest_json),f.unknown.manifest);assert.equal(sql('SELECT count(*) n FROM bot_content_objects WHERE id='+sqlText(f.unknown.ref.id))[0].n,0);assert.equal(sha(readFileSync(f.unknown.path)),f.unknown.actualSHA256);return {operation:f.unknown.manifest.operationId,state:row.state,unregistered:true,actualSha:f.unknown.actualSHA256};};
const assertRelated=async(expectedNumber,expectedText)=>{const l=await memoryList(p1),r=await memoryList(p2),h=await history(p1),h2=await history(p2),pro=await proposals();assert.equal(l.length,1);assert.equal(l[0].id,p1.current.id);assert.equal(l[0].revision.number,expectedNumber);assert.equal(l[0].revision.memory.markdown,expectedText);assert.deepEqual(r,[p2.current]);assert.deepEqual(h2,p2.history);assert.deepEqual(h.slice(-2),p1.history);assert.deepEqual(pro,p1.pending);return {current:l[0],history:h,currentP2:r[0],pending:pro,unknown:unknown(),counts:zero()};};
const normalClose=async(c,label)=>{if(!c?.app)return;activate(c);try{await quit(label);}finally{c.app=undefined;}};
const safeMode=(dir,mode)=>{const r=realpathSync(dir);assert.equal(r,dir);assert(r.startsWith(seedData+'/bot-memory-content/'));const st=lstatSync(r);assert(st.isDirectory()&&!st.isSymbolicLink());chmodSync(r,mode);const after=lstatSync(r);assert.equal(after.ino,st.ino);assert.equal(after.mode&0o777,mode);return st.mode&0o777;};
const trigger=on=>{assert(userData===seedData);const q=on?"CREATE TRIGGER b052_owned_test_reject BEFORE INSERT ON bot_memory_revisions WHEN NEW.memory_id="+sqlText(p1.current.id)+" BEGIN SELECT RAISE(ABORT,'B052_CONTROLLED_DB_ABORT'); END;":"DROP TRIGGER IF EXISTS b052_owned_test_reject;";execFileSync('/usr/bin/sqlite3',['-batch','-cmd','.timeout 5000',join(seedData,'smartdd.db'),q],{encoding:'utf8',timeout:10000});return sql("SELECT count(*) n FROM sqlite_master WHERE type='trigger' AND name='b052_owned_test_reject'")[0].n;};
const restore=()=>{if(modeFault){safeMode(modeFault.dir,modeFault.originalMode);modeFault=null;}if(dbTriggerInstalled){assert.equal(trigger(false),0);dbTriggerInstalled=false;}};
try{
 const retry=JSON.parse(readFileSync(join(root,'retry-preflight.json'),'utf8'));assert.equal(sha(readFileSync(join(seedData,'smartdd.db'))),retry.dbSha);assert.equal(sha(readFileSync(join(seedData,'.database-access.sqlite'))),retry.gateSha);assert(!existsSync(newRoot));
 await boot('B052 actual initial private primary window',seedData,homeA);A=current();await assertRelated(2,p1.current.revision.memory.markdown);
 await boot('B052 second independent actual window same physical data',seedData,homeB);B=current();assert.notEqual(B.app.processId,A.app.processId);assert.notEqual(B.ownedTarget.targetId,A.ownedTarget.targetId);result.precondition={manifestHash:sha(readFileSync(join(root,'handoff.json'))),data:seedData,originalRevision:p1.current.revision.id,pidA:A.app.processId,pidB:B.app.processId};save();
 const good=await record('B052-two-window-CAS','two actual separate Windows same original V2; A chooses V3, stale B real UI rejects and prior V1/V2 unchanged',async()=>{
  activate(B);await openMemory(p1);assert.equal(await readBody(),p1.current.revision.memory.markdown);await input(memField,'B052 second stale editing window must not become active');await shot('B052-B-stale-v2');
  activate(A);await openMemory(p1);assert.equal(await readBody(),p1.current.revision.memory.markdown);await input(memField,v3Text);await click(button('保存','.wy-bot-memory-edit'));const r=await until(()=>memoryList(p1),l=>l[0]?.revision.number===3,'actual V3 accepted first writer');v3=r[0];assert.equal(v3.revision.memory.markdown,v3Text);await shot('B052-A-saved-v3');
  activate(B);assert.equal(await readBody(),'B052 second stale editing window must not become active');await click(button('保存','.wy-bot-memory-edit'));await expectText('记忆已变化，请重新确认');await shot('B052-B-stale-refused');const now=await assertRelated(3,v3Text);assert.deepEqual(now.current,v3);const state=raw();const hashes=objectHashes(state);return {original:p1.current.revision.id,after:v3.revision.id,current:now.current,oldHistoryIds:now.history.slice(-2).map(x=>x.id),originalProposal:now.pending[0],unknown:now.unknown,objectHashes:hashes,counts:now.counts};
 });assert(good&&v3);await normalClose(B,'B052 second window normal exit');await normalClose(A,'B052 primary window normal exit');
 for(const k of ['stage','materialize','database']){
  await boot('B052 actual fault '+k+' same physical data',seedData,homeA);A=current();
  const passed=await record('B052-fault-'+k,'actual memory save controlled isolated '+k+' failure, original pointer/history/objects retained, own fault restored',async()=>{
   const beforeView=await assertRelated(3,v3Text);assert.deepEqual(beforeView.current,v3);await openMemory(p1);assert.equal(await readBody(),v3Text);const before=raw(),beforeHashes=objectHashes(before);
   if(k==='database'){dbTriggerInstalled=true;assert.equal(trigger(true),1);}else{const dir=k==='stage'?f.actualStageRoot:dirname(f.unknown.path);assert(k!=='stage'||readdirSync(dir).length===0);modeFault={dir,originalMode:lstatSync(dir).mode&0o777};assert.equal(safeMode(dir,0o500),modeFault.originalMode);}
   const wanted='B052 controlled '+k+' save must not create a new revision';await input(memField,wanted);await click(button('保存','.wy-bot-memory-edit'));const error=await until(()=>app.evaluate("document.querySelector('.wy-bot-memory-edit [role=alert]')?.innerText??document.querySelector('.wy-bot-memory-edit')?.innerText??''"),s=>k==='database'?s.includes('B052_CONTROLLED_DB_ABORT'):/EACCES|permission denied|operation not permitted/i.test(s),'actual '+k+' fault UI error');await shot('B052-'+k+'-actual-error');restore();
   const after=raw(),afterHashes=objectHashes(after),extra=after.ops.filter(o=>!before.ops.some(v=>v.id===o.id));assert.deepEqual(after.entries,before.entries);assert.deepEqual(after.revisions,before.revisions);assert.deepEqual(after.objects,before.objects);assert.deepEqual(after.proposals,before.proposals);assert.deepEqual(afterHashes,beforeHashes);assert.equal(extra.length,1);assert.equal(extra[0].state,'aborted');const manifest=JSON.parse(extra[0].manifest_json);for(const o of manifest.objects){assert(!existsSync(join(dirname(f.unknown.path),o.ref.id)));assert(!existsSync(join(f.actualStageRoot,extra[0].id,o.ref.id)));}assert.deepEqual((await assertRelated(3,v3Text)).current,v3);return {error,phase:k,aborted:extra.map(o=>({id:o.id,state:o.state,objects:JSON.parse(o.manifest_json).objects})),sameOriginalPointerAndVersions:true,priorObjects:beforeHashes,retainedUnknown:unknown(),noGhostNewObjects:true,counts:zero()};
  });
  try{restore();}catch(e){result.restoreError=String(e);save();throw e;}await normalClose(A,'B052 '+k+' normal exit after restored negative');if(!passed)result.independentFaultFailure=true;
 }
 // Move the actual P1 physical root with every test App stopped; retain inode and all bytes.
 assert.equal(sha(readFileSync(p1.project.marker.path)),p1.project.marker.sha);assert.equal(lstatSync(p1.project.marker.path).ino,p1.project.marker.inode);assert.equal(sha(readFileSync(p2.project.marker.path)),p2.project.marker.sha);const beforeDir=lstatSync(oldRoot);renameSync(oldRoot,newRoot);assert(!existsSync(oldRoot));assert.equal(lstatSync(newRoot).ino,beforeDir.ino);assert.equal(lstatSync(marker).ino,p1.project.marker.inode);assert.equal(sha(readFileSync(marker)),p1.project.marker.sha);
 await boot('B052 same-data real App after P1 physical root rename',seedData,homeA);A=current();
 const moved=await record('B052-project-physical-move','actual physical P1 root moved, actual existing project dir edit UI updates original Dir ID, memory/unknown/proposal/P2 unchanged',async()=>{
  await assertRelated(3,v3Text);await click(by('[data-testid=nav-home]'));const projectRow='[data-testid=sidebar-project][data-project-id='+JSON.stringify(p1.scope.projectId)+']';await wait(by(projectRow));await click(by(projectRow+' [data-testid=sidebar-project-more]'));await click(by('[data-testid=sidebar-project-edit]'));await wait(by('h1',p1.project.name));await click(by('.project-page nav.tabbar button','代码目录'));await wait(by('[data-testid=dir-card]'));await expectText(oldRoot);await shot('B052-project-old-missing');await click(by('[data-testid=dir-card] button','编辑'));await wait(by('#dir-path'));await input(by('#dir-path'),newRoot);await click(by('[role=dialog] button','保存'));const actualDir=await until(()=>sql('SELECT id,project_id,path FROM project_dirs WHERE id='+sqlText(p1.project.directory.id))[0],d=>d?.path===newRoot,'same actual project/dir ID updated through UI');assert.equal(actualDir.project_id,p1.scope.projectId);assert.equal(sql('SELECT path FROM project_dirs WHERE id='+sqlText(p2.project.directory.id))[0].path,p2.project.directory.path);await expectText(newRoot);await shot('B052-project-moved-actual-UI');
  await openMemory(p1);assert.equal(await readBody(),v3Text);await click(button('版本','.wy-bot-memory-edit'));const historyOptions=await until(()=>app.evaluate("[...document.querySelectorAll('.wy-bot-memory-edit select')].flatMap(x=>[...x.options].map(o=>({value:o.value,text:o.textContent})))"),opts=>p1.history.every(rev=>opts.some(o=>o.value===rev.id)),'actual original V1/V2 historical options');await shot('B052-P1-moved-current-and-history');await goProjectBots(p1.scope.projectId);await click(tab('团队记忆'));await expectText('共享建议');await expectText(p1.current.revision.memory.markdown);await wait(by('.wy-bot-proposals [data-state=pending]'));await wait(button('确认发布到团队','.wy-bot-proposals'));await shot('B052-P1-pending-preserved');
  await openMemory(p2);assert.equal(await readBody(),p2.current.revision.memory.markdown);await shot('B052-P2-independent-after-move');const all=await assertRelated(3,v3Text);assert.deepEqual(all.current,v3);return {originalStableDir:actualDir,actualMarkerSha:sha(readFileSync(marker)),actualMarkerInode:lstatSync(marker).ino,oldDirAbsent:!existsSync(oldRoot),historyOptions,related:all,P2MarkerSha:sha(readFileSync(p2.project.marker.path))};
 });await normalClose(A,'B052 moved project actual normal exit');
 if(moved){await boot('B052 final same data actual normal restart after move',seedData,homeA);A=current();await record('B052-final-reopen','actual UI same project/member/current history after physical move and all faults',async()=>{await openMemory(p1);assert.equal(await readBody(),v3Text);const related=await assertRelated(3,v3Text);assert.deepEqual(related.current,v3);assert.equal(sql('SELECT path FROM project_dirs WHERE id='+sqlText(p1.project.directory.id))[0].path,newRoot);assert.equal(sha(readFileSync(marker)),p1.project.marker.sha);assert.equal(sha(readFileSync(p2.project.marker.path)),p2.project.marker.sha);const state=raw(),hashes=objectHashes(state);assert.equal(sql("SELECT count(*) n FROM sqlite_master WHERE type='trigger' AND name='b052_owned_test_reject'")[0].n,0);assert.equal(readdirSync(f.actualStageRoot).length,0);await shot('B052-final-normal-restart');return {related,hashes,allConfirmedAbortedAndOriginalUnknown:state.ops.map(o=>({id:o.id,state:o.state})),stageRootEmpty:true,unknown:unknown()};});await normalClose(A,'B052 final actual normal exit');}
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};try{restore();}catch(e){result.restoreError=String(e);}const contexts=[B,A];if(app&&!contexts.some(c=>c?.app===app))contexts.unshift(current());for(const c of contexts)if(c?.app)try{await normalClose(c,'B052 own fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,state:s.state,message:s.message})),fatal:result.fatal,launches:result.launches.length,exits:result.exits,restoreError:result.restoreError},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
