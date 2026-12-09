import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync,renameSync,unlinkSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),pack=realpathSync(join(root,'..','DEV20-source')),
  executable=join(root,'..','DEV20-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'..','DEV20-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(root,process.argv[2]||'B034-sealed-attachment-real-1');
assert(root.endsWith('/DEV20-E-B034-A081-B')&&root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
const expectedAsar=process.env.WY_DEV20_ASAR_SHA256,expectedBroker=process.env.WY_DEV20_BROKER_SHA256,expectedExe=process.env.WY_DEV20_EXE_SHA256;
assert.match(expectedAsar??'',/^[a-f0-9]{64}$/);assert.match(expectedBroker??'',/^[a-f0-9]{64}$/);assert.match(expectedExe??'',/^[a-f0-9]{64}$/);
const hfile=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(hfile(asar),expectedAsar);assert.equal(hfile(executable),expectedExe);const broker=join(root,'..','DEV20-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-files');assert.equal(hfile(broker),expectedBroker);
const manifestPath=join(root,'..','DEV20-source-manifest.json');assert.equal(hfile(manifestPath),'a068a774f5927d93e6000ed57c58688b3669134d9edf26c6f45b812af3874428');
const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));assert.equal(manifest.overlay.length,290);assert.equal(manifest.approvedAssets.length,19);for(const e of [...manifest.overlay,...manifest.approvedAssets]){const f=join(pack,e.path);assert(f.startsWith(pack+'/'));assert.equal(hfile(f),e.sha256);}

mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI, isolated local fixture, no native model/provider calls',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),sourceManifestSHA256:hfile(manifestPath),nativeBrokerSHA256:hfile(broker),executableSHA256:hfile(executable),steps:[],launches:[],exits:[]};
let app,instance=0,userData,ownedTarget=null,ownedStart=null;result.inputs=[];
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
  // Real visible rect, including clipped long rows. Do not scroll/assign DOM here.
  let vl=Math.max(1,r.left),vr=Math.min(innerWidth-1,r.right),vt=Math.max(1,r.top),vb=Math.min(innerHeight-1,r.bottom);
  for(let p=el.parentElement;p;p=p.parentElement){const style=getComputedStyle(p),b=p.getBoundingClientRect();if(/hidden|clip|auto|scroll/.test(style.overflowX)){vl=Math.max(vl,b.left+p.clientLeft);vr=Math.min(vr,b.left+p.clientLeft+p.clientWidth);}if(/hidden|clip|auto|scroll/.test(style.overflowY)){vt=Math.max(vt,b.top+p.clientTop);vb=Math.min(vb,b.top+p.clientTop+p.clientHeight);}}
  const points=vr>vl&&vb>vt?[.5,.22,.78].flatMap(f=>[.5,.25,.75,.1].map(g=>[vl+(vr-vl)*g,vt+(vb-vt)*f])):[];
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
  instance++;userData=data;mkdirSync(data,{recursive:true,mode:0o700});mkdirSync(home,{recursive:true,mode:0o700});
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/DEV20-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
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
}
async function reveal(spec){let last;const end=Date.now()+10000;while(Date.now()<end){last=await app.evaluate(expression(locate,spec));if(last.clickable)return last;const scroll=await app.evaluate(expression(function(s){const matches=[...document.querySelectorAll(s.selector)].filter(el=>s.text===undefined|| (s.prefix?(el.textContent||'').trim().startsWith(s.text):(el.textContent||'').trim()===s.text));const target=matches.filter(el=>s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label)[s.index??0];if(!target)return null;const chain=[];for(let p=target.parentElement;p;p=p.parentElement){const cs=getComputedStyle(p);if(/auto|scroll/.test(cs.overflowY)&&p.scrollHeight>p.clientHeight+2)chain.push(p);}chain.reverse();for(let n=0;n<chain.length;n++){const p=chain[n],goal=chain[n+1]??target,b=p.getBoundingClientRect(),t=goal.getBoundingClientRect(),vl=Math.max(1,b.left),vr=Math.min(innerWidth-1,b.right),vt=Math.max(1,b.top),vb=Math.min(innerHeight-1,b.bottom);if(vr<=vl||vb<=vt)continue;let delta=0;if(t.top>vb-50)delta=Math.min(500,Math.max(80,t.top-vb+100));else if(t.bottom<vt+50)delta=-Math.min(500,Math.max(80,vt-t.bottom+100));else if(n===chain.length-1&&(t.bottom>vb-8||t.top<vt+8))delta=t.top<vt+8?-Math.min(400,vt-t.top+70):Math.min(400,t.bottom-vb+70);if(!delta)continue;if(delta>0&&p.scrollTop>=p.scrollHeight-p.clientHeight-2||delta<0&&p.scrollTop<=1)continue;const xs=[.08,.18,.5,.8].map(f=>vl+(vr-vl)*f), ys=[.1,.35,.6,.85].map(f=>vt+(vb-vt)*f);for(const x of xs)for(const y of ys){const hit=document.elementFromPoint(x,y);if(!hit||!(p===hit||p.contains(hit)))continue;let nearest;for(let q=hit;q&&p.contains(q);q=q.parentElement){if(chain.includes(q)){nearest=q;break;}}if(nearest===p)return {x,y,delta,host:p.className,top:p.scrollTop,view:[vl,vt,vr,vb],goal:[t.left,t.top,t.right,t.bottom]};}}
 return null;},spec));if(!scroll)break;await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:scroll.x,y:scroll.y,deltaX:0,deltaY:scroll.delta});result.inputs.push({kind:'actual group/doc wheel',instance,scroll,target:ownedTarget.targetId});await pause(100);}
 throw Error('actual nested scroll target still not visible '+JSON.stringify({spec,last}));}
async function clickRevealed(spec){await reveal(spec);return click(spec);}
async function resize(width,height){const identity=userData;const actual=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(identity)+")throw Error('Only own window');const ws=E.BaseWindow.getAllWindows().filter(w=>w.isVisible());if(ws.length!==1)throw Error('Unknown private window count');ws[0].setSize("+width+","+height+");return ws[0].getContentBounds()})()",{label:'owned-test-geometry',synchronous:true});await app.waitFor('Math.abs(innerWidth-'+actual.width+')<30&&Math.abs(innerHeight-'+actual.height+')<70',5000);return {requested:{width,height},actual,viewport:await app.evaluate('({width:innerWidth,height:innerHeight})')};}

const oldRaw=join(root,'..','DEV17-E-B034-root','B034-history-keyboard','result.json');assert.equal(sha(readFileSync(oldRaw)),'d99628ffde4112b0f0f004e88b86bb97d15fd9f90b935d75aa9deff77611f0b1');
result.priorEvidence={path:oldRaw,sha256:sha(readFileSync(oldRaw)),scope:'prior actual V1/V2 historical Markdown links and readonly keyboard negatives, cross project and exact original bytes. New positive sealed attachment only; no claim historical Git diff or all A081 S.'};
const earlier=join(root,'..','DEV19b-E-B034-A081-B','B034-sealed-attachment-real-1'),earlierRaw=join(earlier,'result.json'),data=join(earlier,'private-data'),home=join(earlier,'private-home'),backupDir=join(out,'owned-fault-backups');assert(existsSync(data)&&existsSync(home));assert.equal(sha(readFileSync(earlierRaw)),'d6eb64bc251b57c5dd44a6d27667e5bb87b3e54ac4109dddde157aed345205d1');mkdirSync(backupDir,{mode:0o700});
const sameName='spec.txt',sourceCard='[data-testid=bot-requirement-card]',preview='[data-testid=agent-attachment-preview]';
const marker={v1:'B034 SEALED V1 exact original bytes\nHistorical Alpha only.\n',v2:'B034 SEALED V2 exact current bytes\nCurrent Bravo only.\n',main:'B034 LIVE PROJECT SAME NAME THIRD BYTES\nNot a sealed attachment.\n',otherWork:'B034 SAME PROJECT OTHER WORK exact bytes\nNot Work A.\n',otherProject:'B034 INDEPENDENT PROJECT exact bytes\nNot P1.\n',otherMain:'B034 OTHER PROJECT LIVE SAME NAME\n'};
let fixture,baseline,nativeSeq=0;
result.nativeOperations=[];result.readDiagnostics=[];result.controlledIoFaults=[];result.observations=[];
const safetyTables=['tasks','agent_tasks','bot_work_runs','capability_runs','agent_turns','agent_requests','bot_admissions','bot_group_question_admissions','app_secrets','ai_profiles','ai_providers','application_connections','application_invocations','plugin_write_approvals'];
const safety=()=>Object.fromEntries(safetyTables.map(t=>[t,sql('SELECT count(*) n FROM '+t)[0].n]));
const query=(q)=>{const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',join(userData,'smartdd.db'),q],{encoding:'utf8',timeout:10000});return raw.trim()?JSON.parse(raw):[];};
const sqlText=s=>"'"+String(s).replaceAll("'","''")+"'";
function walk(path,base=path){let got={};if(!existsSync(path))return got;for(const n of readdirSync(path)){const p=join(path,n),s=lstatSync(p);assert(!s.isSymbolicLink());if(s.isDirectory())got={...got,...walk(p,base)};else if(s.isFile())got[p.slice(base.length+1)]=sha(readFileSync(p));}return got;}
const fileState=()=>({db:Object.fromEntries(['bot_works','bot_requirement_revisions','bot_work_confirmations','bot_content_objects','bot_content_operations'].map(t=>[t,query('SELECT * FROM '+t+' ORDER BY id')])),workBytes:walk(join(data,'bot-work-content')),rootFiles:Object.fromEntries([fixture.p1.root,fixture.p2.root].flatMap(p=>Object.entries(walk(p)).map(([n,h])=>[join(p,n),h]))),safety:safety()});
const unchanged=label=>{assert.deepEqual(fileState(),baseline,label+' exact original DB/content count/hash/path unchanged');assert.equal(readdirSync(backupDir).length,0);return {fileCount:Object.keys(baseline.workBytes).length,works:baseline.db.bot_works.length,versions:baseline.db.bot_requirement_revisions.length,objects:baseline.db.bot_content_objects.length,safety:baseline.safety,physicalExact:true};};
function realFileLocation(a,w){
 const rows=query('SELECT * FROM bot_content_objects WHERE id='+sqlText(a.content.id));assert.equal(rows.length,1);const row=rows[0];assert.equal(row.owner_kind,'work');assert.equal(row.owner_id,w.id);assert.equal(row.project_id,w.projectId);assert.equal(row.content_kind,'attachment');assert.equal(row.digest,a.content.digest);assert.equal(row.bytes,a.content.bytes);
 const root=join(data,'bot-work-content','objects');const found=readdirSync(root).map(n=>join(root,n,a.content.id)).filter(existsSync);assert.equal(found.length,1);const file=realpathSync(found[0]);assert(file.startsWith(root+'/')&&file.endsWith('/'+a.content.id));const st=lstatSync(file);assert(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1);assert.equal(sha(readFileSync(file)),a.content.digest);return {path:file,row,identity:{dev:st.dev,ino:st.ino,bytes:st.size}};
}
async function prepare(){
 const {randomUUID}=await import('node:crypto');
 const roles=await until(()=>app.invoke('botConfig.templates',{includeArchived:true}),x=>x.some(t=>t.revision.config.name==='研发经理'),'actual official seed');const lead=roles.find(t=>t.revision.config.name==='研发经理');
 const addProject=async(name,slug,text)=>{const p=join(out,slug);mkdirSync(p,{mode:0o700});writeFileSync(join(p,sameName),text);
  const proj=await app.invoke('projects.create',{name,description:'Local sealed attachment isolation fixture; no external/model',aliases:[],rulesPath:null},[{label:'exact private root',path:p}]);
  const actual=await app.invoke('projects.get',proj.id);assert.equal(actual.dirs.length,1);assert.equal(actual.dirs[0].path,p);const slotId=randomUUID();
  const team=await app.invoke('botTeams.createTeam',{projectId:proj.id,name:name+' · 原长期群',source:{kind:'custom',slots:[{slotId,templateId:lead.id,templateRevisionId:lead.revision.id}],leadSlotId:slotId}});
  return {project:actual,team,root:p,dirId:actual.dirs[0].id,origin:{kind:'group',groupId:team.groupId}};
 };
 const p1=await addProject('B034 私有封存项目 P1','project-P1',marker.main),p2=await addProject('B034 私有独立项目 P2','project-P2',marker.otherMain);
 const input=(title,body,text)=>({title,markdown:'# '+body+'\n\n[当前项目同名文件](spec.txt)\n\n原确认资料只用于本机验收。',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'只读原精确版本附件，不派发'}],attachments:[{kind:'upload',name:sameName,mime:'text/plain',base64:Buffer.from(text,'utf8').toString('base64')}]});
 const create=async(p,title,body,text)=>{
  const work=await app.invoke('botWorks.createDraft',{projectId:p.project.id,teamId:p.team.id,origin:p.origin,directoryId:p.dirId,clientRequestId:randomUUID(),requirement:input(title,body,text)});
  const scope={projectId:p.project.id,teamId:p.team.id,origin:p.origin,workId:work.id};
  const confirm=async w=>app.invoke('botWorks.confirmRequirement',{...scope,revisionId:w.requirement.id,contentDigest:w.requirement.digest});
  const first=await confirm(work);assert.equal(first.state,'confirmed');assert.equal(first.run,null);assert.equal(first.requirement.number,1);
  return {p,scope,work:first,confirm,input:input(title,body,text)};
 };
 const A=await create(p1,'B034 原确认 Work A','B034 REQUIREMENT V1 BODY',marker.v1),B=await create(p1,'B034 同项目独立 Work B','B034 INDEPENDENT WORK B BODY',marker.otherWork),C=await create(p2,'B034 独立项目 Work C','B034 INDEPENDENT PROJECT C BODY',marker.otherProject);
 const revised=await app.invoke('botWorks.reviseRequirement',{...A.scope,expectedRevisionId:A.work.requirement.id,requirement:input(A.work.requirement.title,'B034 REQUIREMENT V2 BODY',marker.v2)});
 const current=await A.confirm(revised);assert.equal(current.requirement.number,2);assert.equal(current.state,'confirmed');assert.equal(current.run,null);assert.equal((await app.invoke('botWorks.requirementHistory',A.scope)).length,2);
 const wrap=(p,w,key)=>{const att=w.requirement.attachments[0];assert.equal(att.name,sameName);assert.equal(att.content.digest,sha(Buffer.from(marker[key])));return {scope:{projectId:p.project.id,teamId:p.team.id,origin:p.origin,workId:w.id},projectId:p.project.id,teamName:p.team.name,projectName:p.project.name,dirId:p.dirId,root:p.root,workId:w.id,title:w.requirement.title,revisionNumber:w.requirement.number,revisionId:w.requirement.id,attachment:att,expectedRaw:marker[key],location:realFileLocation(att,w)};};
 fixture={p1,p2,A1:wrap(p1,A.work,'v1'),A2:wrap(p1,current,'v2'),B1:wrap(p1,B.work,'otherWork'),C1:wrap(p2,C.work,'otherProject'),expectedCurrentPath:join(p1.root,sameName),expectedCurrentRaw:marker.main};
 assert(new Set([fixture.A1.attachment.content.digest,fixture.A2.attachment.content.digest,fixture.B1.attachment.content.digest,fixture.C1.attachment.content.digest,sha(readFileSync(fixture.expectedCurrentPath))]).size===5);
 baseline=fileState();assert.equal(baseline.db.bot_works.length,3);assert.equal(baseline.db.bot_requirement_revisions.length,4);assert(Object.values(baseline.safety).every(n=>n===0));
 result.fixture=fixture;result.baselineSHA=sha(Buffer.from(JSON.stringify(baseline)));writeFileSync(join(out,'prepared-baseline.json'),JSON.stringify(baseline,null,2)+'\n',{mode:0o600});save();
}
// Read-only observation of the actual rendered FileContent buffer and actual
// editor model; never set React props/state/store, call component handlers,
// synthesize authority or manufacture a document ref.
function observedPreview(){return app.evaluate(expression(function(sel){
 const pane=document.querySelector(sel);if(!pane)return null;
 const nodes=[pane,...pane.querySelectorAll('.fw-content,.cm-editor,.cm-content,.fw-save-strip,.fw-code,.fw-empty')];
 const actual=new Map();
 for(const el of nodes){const key=Object.getOwnPropertyNames(el).find(k=>k.startsWith('__reactFiber$'));let f=key?el[key]:null;
  for(let i=0;f&&i<40;i++,f=f.return){const b=f.memoizedProps?.buffer;if(b?.file?.ref?.id&&typeof b.raw==='string'){const d=b.file;actual.set(d.ref.id,{file:{ref:d.ref,name:d.name,absolutePath:d.absolutePath,relativePath:d.relativePath,writable:d.writable,sourceReadOnly:d.sourceReadOnly,documentKey:d.documentKey,revision:d.revision,attachment:d.attachment,content:d.content},raw:b.raw,baseRaw:b.baseRaw,baseHash:b.baseHash,editable:b.editable,dirty:b.dirty,loadState:b.loadState,instance:b.instance,editorDoc:b.editor?.doc?.toString()??null});}}
 }
 const editors=[...pane.querySelectorAll('.cm-content,textarea,[contenteditable=true]')].map(e=>({tag:e.tagName,contentEditable:e.getAttribute('contenteditable'),ariaReadonly:e.getAttribute('aria-readonly'),text:e.textContent,tabIndex:e.tabIndex}));
 return {label:pane.getAttribute('aria-label'),sourceLabel:pane.querySelector('[data-testid=bot-attachment-source]')?.textContent,alert:pane.querySelector('[role=alert]')?.innerText??null,text:pane.innerText,actualBuffers:[...actual.values()],editors,saveButtons:[...pane.querySelectorAll('button')].map(b=>({text:b.innerText,label:b.getAttribute('aria-label'),title:b.title})).filter(b=>[b.text,b.label,b.title].some(t=>/保存|Save/i.test(t??''))),tab:[...document.querySelectorAll('.agent-attachment-tab [role=tab]')].map(e=>({title:e.title,selected:e.getAttribute('aria-selected')}))};
 },preview));}
const buf=o=>o.actualBuffers[0];
function requireExact(w,o){const b=buf(o);assert(o.actualBuffers.length===1);assert.equal(o.label,sameName);assert.equal(o.sourceLabel,'需求 V'+w.revisionNumber+' · 只读 · '+w.attachment.content.digest.slice(0,12));assert.equal(b.file.name,sameName);assert.equal(b.file.absolutePath,w.location.path);assert.equal(b.file.ref.generation,0);assert.equal(b.file.revision.hash,w.attachment.content.digest);assert.equal(b.file.revision.size,w.attachment.content.bytes);assert.equal(b.file.writable,false);assert.equal(b.file.sourceReadOnly,true);assert.equal(b.editable,false);assert.equal(b.dirty,false);assert.equal(b.raw,w.expectedRaw);assert.equal(b.baseRaw,w.expectedRaw);assert.equal(b.baseHash,w.attachment.content.digest);assert.equal(sha(Buffer.from(b.raw,'utf8')),w.attachment.content.digest);assert(o.tab.some(t=>t.title===sameName&&t.selected==='true'));assert.equal(o.saveButtons.length,0);assert(!o.alert);assert(!o.text.includes(marker.main.trim())&&!o.text.includes(marker.otherMain.trim()));assert.equal(sha(readFileSync(w.location.path)),w.attachment.content.digest);return o;}
function sameRef(a,b){return a.id===b.id&&a.lease===b.lease&&a.generation===b.generation;}
async function diagnosticRead(w,o,label){
 // Only the real UI-issued ref from the exact current rendered buffer. This is
 // an additional read-only authority/bytes observation, not opening via RPC.
 const b=buf(o),r=await app.invoke('files.read',b.file.ref);assert(sameRef(r.document.ref,b.file.ref));assert.equal(r.document.revision.hash,w.attachment.content.digest);assert.equal(sha(Buffer.from(r.base64,'base64')),w.attachment.content.digest);assert.equal(Buffer.from(r.base64,'base64').toString('utf8'),w.expectedRaw);
 const d={label,ref:b.file.ref,actualHash:r.document.revision.hash,actualReadBase64:r.base64,sourcePath:r.document.absolutePath};result.readDiagnostics.push(d);save();return d;
}
async function denied(ref,label){
 // No generated/ref guessing, no retry against other owner. Wait bounded for
 // the known prior UI grant to be released; actual read may fail closed now.
 let e;try{await app.invoke('files.read',ref);}catch(error){e=String(error);}
 assert(e,'old actual grant unexpectedly still readable: '+label);const d={label,exactOldRef:ref,error:e,denied:true};result.readDiagnostics.push(d);save();return d;
}
async function nativeHistory(w,value,label){
 const spec=field('需求修订','select',sourceCard),info=()=>app.evaluate(expression(function(s){
 const el=[...document.querySelectorAll(s.selector)].find(e=>(e.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);if(!el)return null;
 return {value:el.value,disabled:el.matches(':disabled'),selected:el.options[el.selectedIndex]?.textContent,options:[...el.options].map(o=>({value:o.value,label:o.textContent,disabled:o.disabled}))};
 },spec));
 if(!await has(spec))await clickRevealed(button('历史',sourceCard));await wait(spec);
 const before=await until(info,v=>v?.options?.some(o=>o.value===value&&!o.disabled),'actual historical native option present');assert(!before.disabled);
 if(before.value===value)return {alreadySelected:true,before};const wanted=before.options.find(o=>o.value===value);assert(wanted);
 const loc=await reveal(spec);assert(loc.clickable);await assertOwned();const seq=++nativeSeq,req={sequence:seq,stage:label,declaredAt:new Date().toISOString(),expiresAt:new Date(Date.now()+90000).toISOString(),pid:app.processId,executable,userData,HOME:home,ownedStart,sourceTarget:ownedTarget,before,loc,exactControlLabel:'需求修订',desiredValue:value,desiredMenuLabel:wanted.label,workId:w.workId};
 writeFileSync(join(out,'native-'+String(seq).padStart(2,'0')+'-ready.json'),JSON.stringify(req,null,2)+'\n',{mode:0o600});result.nativeOperations.push({state:'awaiting-native',request:req});save();console.log('NATIVE_READY '+JSON.stringify({seq,pid:app.processId,stage:label,desiredMenuLabel:wanted.label}));
 let after;const end=Date.now()+90000;do{await assertOwned();after=await info();if(after?.value===value&&after.selected===wanted.label)break;await pause(200);}while(Date.now()<end);
 assert.equal(after?.value,value);assert.equal(after.selected,wanted.label);
 const receipt={...req,observedAfter:after,actualValueCommitted:true,settledAt:new Date().toISOString()};writeFileSync(join(out,'native-'+String(seq).padStart(2,'0')+'-settled.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});result.nativeOperations[result.nativeOperations.length-1]={state:'observed-pass',receipt};save();return receipt;
}
const actualAttachmentButton=w=>by(sourceCard+' button[aria-label='+JSON.stringify('打开需求 V'+w.revisionNumber+' 附件 '+sameName+'（只读）')+']');
async function chooseWork(w,{clickGroup=true}={}){
 const group=by('[data-testid=sidebar-bot-group]',w.teamName);
 if(clickGroup){if(!await has(group)){const p='[data-testid=sidebar-project][data-project-id='+JSON.stringify(w.projectId)+']';const exp=by(p+' [data-testid=sidebar-project-toggle][aria-expanded=false]');if(await has(exp))await clickRevealed(exp);await wait(group);}await clickRevealed(group);await wait(by('[data-testid=bot-group]'));}
 await clickRevealed(by('.wy-bot-work-list .wy-bot-row-link',w.title,{prefix:true}));await wait(by(sourceCard));await app.waitFor('document.querySelector("[data-testid=bot-requirement-card] h4")?.textContent==='+JSON.stringify(w.title),8000);
}
async function openAttachment(w,label,previous){
 await clickRevealed(actualAttachmentButton(w));const o=await until(observedPreview,x=>{if(!x||x.actualBuffers.length!==1)return false;const b=buf(x);return b.loadState==='ready'&&b.baseHash===w.attachment.content.digest&&x.sourceLabel?.startsWith('需求 V'+w.revisionNumber+' ·')&&(!previous||!sameRef(b.file.ref,buf(previous).file.ref));},'actual sealed UI and new FileBuffer/ref');
 requireExact(w,o);if(previous){assert.notEqual(buf(o).file.ref.id,buf(previous).file.ref.id);assert.notEqual(buf(o).file.ref.lease,buf(previous).file.ref.lease);assert.notEqual(buf(o).instance,buf(previous).instance);}
 await diagnosticRead(w,o,label+' actual exact UI document');await shot(label);result.observations.push({label,workId:w.workId,revisionId:w.revisionId,attachmentId:w.attachment.content.id,observed:o});save();return o;
}
async function noOldAttachment(label){
 const o=await until(()=>app.evaluate("({preview:!!document.querySelector('[data-testid=agent-attachment-preview]'),tabs:document.querySelectorAll('.agent-attachment-tab').length})"),s=>!s.preview&&s.tabs===0,'old other Work/project attachment not visible');
 await shot(label);return o;
}
async function attemptReadonly(w,old){
 const p=by(preview+' .cm-content');await wait(p);const geometry=await reveal(p);assert(geometry.clickable);await clickRevealed(p);const focused=await app.evaluate("(()=>{const p=document.querySelector('[data-testid=agent-attachment-preview]'),a=document.activeElement;return {inside:!!p?.contains(a),active:a?.className,editable:a?.isContentEditable,contentEditable:a?.getAttribute('contenteditable'),ariaReadonly:a?.getAttribute('aria-readonly')}})()");
 assert(focused.inside,'not typing into other UI');assert.equal(focused.editable,false);await assertOwned();await app.cdp('Input.insertText',{text:'B034_EDIT_SHOULD_NOT_WRITE'});
 await assertOwned();for(const type of ['rawKeyDown','keyUp'])await app.cdp('Input.dispatchKeyEvent',{type,key:'s',code:'KeyS',windowsVirtualKeyCode:83,modifiers:4});
 const after=await until(observedPreview,x=>x?.actualBuffers?.length===1&&buf(x).loadState==='ready','actual readonly state after input/save attempt');requireExact(w,after);assert(sameRef(buf(after).file.ref,buf(old).file.ref));unchanged('historical actual edit/save attempt');await shot('B034-historical-readonly-attempt');return {focused,before:old,after,actualInputAttempt:true,actualPageSaveShortcut:true};
}
function ownedObject(w){
 const p=w.location.path,root=join(data,'bot-work-content','objects');assert(p.startsWith(root+'/')&&p.endsWith('/'+w.attachment.content.id)&&realpathSync(p)===p);
 const st=lstatSync(p,{bigint:true});assert(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1n);const bytes=readFileSync(p);assert.equal(sha(bytes),w.attachment.content.digest);
 return {path:p,bytes,mode:Number(st.mode&0o777n),stat:{dev:String(st.dev),ino:String(st.ino),bytes:String(st.size),mtimeNs:String(st.mtimeNs),ctimeNs:String(st.ctimeNs)}};
}
async function faultReplaceOrMissing(w,shown,kind){
 assert(kind==='same-byte-replacement'||kind==='missing');
 const o=ownedObject(w),backup=join(backupDir,w.attachment.content.id+'-'+kind);assert(!existsSync(backup));let moved=false,replacement=false,diagnostic,after;
 const fault={kind,controlledFixtureOnly:true,ownerOriginal:o.path,baselineHash:sha(o.bytes),originalIdentity:o.stat,backup,oldActualRef:buf(shown).file.ref,state:'started'};
 result.controlledIoFaults.push(fault);save();
 try{renameSync(o.path,backup);moved=true;
  if(kind==='same-byte-replacement'){writeFileSync(o.path,o.bytes,{flag:'wx',mode:o.mode});replacement=true;const st=lstatSync(o.path,{bigint:true});assert.equal(sha(readFileSync(o.path)),fault.baselineHash);assert.notEqual(String(st.ino),o.stat.ino);fault.replacementIdentity={dev:String(st.dev),ino:String(st.ino),bytes:String(st.size)};}
  else assert(!existsSync(o.path));
  diagnostic=await denied(buf(shown).file.ref,kind+' original actual open ref denied during controlled fault');fault.whileFault=diagnostic;await shot('B034-'+kind+'-original-cache-or-error');
 }finally{if(replacement){assert(existsSync(o.path)&&sha(readFileSync(o.path))===fault.baselineHash);unlinkSync(o.path);replacement=false;}if(moved){assert(!existsSync(o.path)&&sha(readFileSync(backup))===fault.baselineHash);renameSync(backup,o.path);moved=false;}assert.equal(sha(readFileSync(o.path)),fault.baselineHash);fault.restoredExact=true;save();}
 // Before any UI re-open the exact old reference must never heal after bytes
 // and old physical inode are returned. Only a newly issued real UI grant.
 fault.afterRestore=await denied(buf(shown).file.ref,kind+' old grant permanently denied even after original restored, prior UI remains');
 after=await openAttachment(w,'B034-'+kind+'-fresh-reopen',shown);fault.newActualRef=buf(after).file.ref;fault.state='passed';unchanged(kind+' restored');save();return {fault,after};
}
async function faultTamper(w,shown){
 const o=ownedObject(w),bad=Buffer.from(o.bytes);assert(bad.length>5);bad[0]=bad[0]===65?66:65;assert(sha(bad)!==sha(o.bytes));
 const fault={kind:'different-byte-controlled-tamper',controlledFixtureOnly:true,ownerOriginal:o.path,baselineHash:sha(o.bytes),tamperedHash:sha(bad),originalIdentity:o.stat,oldActualRef:buf(shown).file.ref,state:'started'};
 result.controlledIoFaults.push(fault);save();
 try{writeFileSync(o.path,bad);assert.equal(sha(readFileSync(o.path)),fault.tamperedHash);
  fault.whileFault=await denied(buf(shown).file.ref,'tampered real original opened grant denied');
  // Actual existing original attachment UI action, not a business RPC. Exact
  // selected immutable source must visibly fail, never read same-name main.
  await clickRevealed(actualAttachmentButton(w));
  fault.realUI=await until(observedPreview,x=>!!x?.alert&&!x.actualBuffers.some(b=>b.loadState==='ready'&&b.baseHash===fault.tamperedHash),'actual red blocked sealed UI after controlled tamper');
  assert(fault.realUI.alert.length>0);assert(!fault.realUI.text.includes(marker.main.trim()));assert(!fault.realUI.text.includes(marker.otherMain.trim()));await shot('B034-tampered-original-UI-refused');
 }finally{assert(existsSync(o.path)&&sha(readFileSync(o.path))===fault.tamperedHash);writeFileSync(o.path,o.bytes);assert.equal(sha(readFileSync(o.path)),fault.baselineHash);fault.restoredExact=true;save();}
 fault.afterRestore=await denied(buf(shown).file.ref,'tampered old grant permanently denied after exact restore');
 const after=await openAttachment(w,'B034-restored-original-new-grant',shown);fault.newActualRef=buf(after).file.ref;fault.state='passed';unchanged('tamper restored exact');save();return {fault,after};
}
try{
 const raw=JSON.parse(readFileSync(earlierRaw,'utf8'));assert(raw.exits.length===1&&raw.exits[0].exit.pid===48482&&raw.exits[0].exit.code===0&&raw.exits[0].exit.signal===null);fixture=raw.fixture;baseline=JSON.parse(readFileSync(join(earlier,'prepared-baseline.json'),'utf8'));assert.equal(sha(Buffer.from(JSON.stringify(baseline))),raw.baselineSHA);result.fixture=fixture;result.replayOf={path:earlierRaw,sha256:sha(readFileSync(earlierRaw)),reason:'Actual legitimate fixture RPC created all persisted rows, but mounted initial Home query cached no projects, no real UI action began. Normal same physical DB+HOME re-open to load legitimate precondition; no DOM/store/cache mutation, no duplicate fixture.'};result.baselineSHA=raw.baselineSHA;
 const oldRed=join(root,'..','DEV19b-E-B034-A081-B','coverage-red.json');assert.equal(sha(readFileSync(oldRed)),'9ed1ed26f00c4a28eb08f1d5854ab6c5e7623c9a6ab8cc3595f4087f49dc4346');result.oldProductRed={path:oldRed,sha256:sha(readFileSync(oldRed))};result.replayOf.reason='DEV20 exact clone fix source, same original physically gated fixture, all prior red retained; real App original contract';
 await boot('DEV20 exact same private physical fixture after clone fix',data,home);
 const saveRenderer=()=>writeFileSync(join(out,'full-renderer-events.json'),JSON.stringify({exceptions:result.fullRendererExceptions,consoleErrors:result.fullRendererConsole},null,2)+'\n',{mode:0o600});
 result.fullRendererExceptions=[];result.fullRendererConsole=[];
 app.onCDP('Runtime.exceptionThrown',event=>{result.fullRendererExceptions.push({observedAt:new Date().toISOString(),details:event.exceptionDetails});saveRenderer();});
 app.onCDP('Runtime.consoleAPICalled',event=>{if(event.type==='error'||event.type==='warning'){result.fullRendererConsole.push({observedAt:new Date().toISOString(),type:event.type,args:event.args.map(x=>({type:x.type,description:x.description,className:x.className,value:x.value})),stackTrace:event.stackTrace??null});saveRenderer();}});
 saveRenderer();
 await resize(1440,900);unchanged('same physical prepared baseline');for(const p of [fixture.p1,fixture.p2])await wait(by('[data-testid=sidebar-project][data-project-id='+JSON.stringify(p.project.id)+']'));await shot('B034-prepared-projects-actually-visible');
 let live=null,v2=null,v1=null,v1again=null,oldB=null,oldC=null;
 await record('B034-live-same-name-third-source','actual original normal current file link in P1 precise live file bytes, not sealed attachment',async()=>{
  await chooseWork(fixture.A2);await clickRevealed(by(sourceCard+' a[data-bot-link]','当前项目同名文件'));
  await app.waitFor('document.body.innerText.includes('+JSON.stringify(marker.main.trim().split('\n')[0])+')',10000);
  const tabs=await app.evaluate("([...document.querySelectorAll('.fw-tab button[role=tab]')].map(e=>({title:e.title,selected:e.getAttribute('aria-selected')})))");assert(tabs.some(t=>t.title===fixture.expectedCurrentPath&&t.selected==='true'));
  const scope={kind:'project',projectId:fixture.A2.projectId},route=await until(()=>app.invoke('files.workspaceSnapshot',scope),x=>x.state?.active?.sourcePath===fixture.A2.root&&x.state.active.relativePath===sameName,'actual original live same-name route');assert.equal(route.state.active.sourceId,fixture.A2.dirId);assert.equal(sha(readFileSync(fixture.expectedCurrentPath)),sha(Buffer.from(marker.main)));
  live={tabs,route:route.state.active,liveFilePath:fixture.expectedCurrentPath,liveHash:sha(readFileSync(fixture.expectedCurrentPath))};await shot('B034-live-third-bytes');unchanged('actual live link');return live;
 });
 const v2Ready=await record('B034-current-V2-sealed-attachment','actual current confirmed Work A V2 attachment correct source/label/byte hash and actual issued readonly ref',async()=>{await chooseWork(fixture.A2);v2=await openAttachment(fixture.A2,'B034-current-V2-sealed');unchanged('current V2');return v2;});
 if(!v2Ready){result.blockedDependent=['historical V1','same-version reselect','historical read-only input/save','three controlled source faults','cross Work/project','return V2'];throw Error('Original current V2 actual attachment step failed; stop dependents');}
 const v1Ready=await record('B034-historical-V1-sealed-attachment','actual native historical V1 selection, original exact different bytes and new ref instead of current V2 or live same name',async()=>{assert(v2);const selected=await nativeHistory(fixture.A2,fixture.A1.revisionId,'historical sealed requirement V1');v1=await openAttachment(fixture.A1,'B034-historical-V1-sealed',v2);const old=await denied(buf(v2).file.ref,'closed previous UI V2 grant cannot read after V1 switch');unchanged('historical V1');return {selected,v1,old};});
 if(!v1Ready){result.blockedDependent=['same-version reselect','historical read-only input/save','three controlled source faults','cross Work/project','return V2'];throw Error('Original V1 actual attachment step failed; stop dependents');}
 const againReady=await record('B034-reselect-same-version-new-ref','real same attachment V1 click issues a new distinct actual owner ref/lease, never cached grant',async()=>{assert(v1);v1again=await openAttachment(fixture.A1,'B034-exact-V1-reselect',v1);const old=await denied(buf(v1).file.ref,'same-version reselect old exact grant closed');unchanged('same V1 reselect');return {new:v1again,old};});
 if(!againReady){result.blockedDependent=['historical read-only input/save','three controlled faults','cross Work/project','return V2'];throw Error('Original same-version real ref reselect failed; stop dependents');}
 await record('B034-history-readonly-input-save','actual historical original read-only file attempt and actual no Save controls; bytes/DB unchanged',async()=>{assert(v1again);return attemptReadonly(fixture.A1,v1again);});
 if(v1again){
  await record('B034-physical-same-byte-replacement-old-grant','controlled private exact same bytes in new inode; old actual grant denies and never heals before fresh UI re-open',async()=>{const r=await faultReplaceOrMissing(fixture.A1,v1again,'same-byte-replacement');v1again=r.after;return r;});
  await record('B034-physical-missing-old-grant','controlled private same source missing and restored; old actual grant denied permanently before fresh UI re-open',async()=>{const r=await faultReplaceOrMissing(fixture.A1,v1again,'missing');v1again=r.after;return r;});
  await record('B034-physical-tampered-source-UI-negative','actual original different-byte private file fault and original UI reselect refuses no fallback; restore then fresh real grant',async()=>{const r=await faultTamper(fixture.A1,v1again);v1again=r.after;return r;});
 }
 await record('B034-same-project-other-work-isolation','actual same-project different Work closes previous attachment and old ref cannot read, other Work same name exact distinct source',async()=>{assert(v1again);await chooseWork(fixture.B1,{clickGroup:false});const hide=await noOldAttachment('B034-other-work-no-old-view');const deniedA=await denied(buf(v1again).file.ref,'previous Work A actual grant cannot read in other same-project Work');oldB=await openAttachment(fixture.B1,'B034-other-work-exact');unchanged('other Work isolated');return {hide,deniedA,oldB};});
 await record('B034-cross-project-isolation','actual other project independent group no previous Work/Project old attachment, exact own same name and old grant denied',async()=>{assert(oldB);await chooseWork(fixture.C1);const hide=await noOldAttachment('B034-other-project-no-old-view');const deniedB=await denied(buf(oldB).file.ref,'old P1 Work B actual grant cannot read in P2');oldC=await openAttachment(fixture.C1,'B034-other-project-exact');unchanged('other project isolated');return {hide,deniedB,oldC};});
 await record('B034-return-legal-current-V2','actual back to original project and Work A exact current V2, no other Work/project stale attachment, new ref and same original bytes',async()=>{assert(oldC&&v2);await chooseWork(fixture.A2);const oldHidden=await noOldAttachment('B034-back-original-no-foreign-attachment');const deniedC=await denied(buf(oldC).file.ref,'old P2 exact grant unavailable after return P1');const now=await openAttachment(fixture.A2,'B034-back-current-V2',v2);unchanged('returned exact V2');return {oldHidden,deniedC,now};});
 unchanged('before normal final exit');await quit('DEV20 actual sealed attachment local E normal exit');
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(error.electronStartupProcess)result.startupProcess=error.electronStartupProcess;if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch(e){result.cleanupError=String(e);}}
finally{result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(x=>({id:x.id,state:x.state,message:x.message})),native:result.nativeOperations.map(x=>x.state),fatal:result.fatal,exits:result.exits},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass'))process.exitCode=1;}
