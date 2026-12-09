import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1]));assert(root.startsWith('/private/tmp/willyou-a026-dev98-E.'));
const base='/private/tmp/willyou-bot-development.g3HVpS',label=process.argv[2],planOnly=label==='--plan';assert(planOnly||label==='actual-readonly-v3');
assert.equal(process.env.A026_E_APPROVED,'DEV98-new-closed-controlled-document-history');
assert.deepEqual(Object.keys(process.env).filter(k=>!['PATH','HOME','TMPDIR','LANG','TZ','A026_E_APPROVED','__CF_USER_TEXT_ENCODING'].includes(k)),[]);
const sha=b=>createHash('sha256').update(b).digest('hex'),hash=p=>sha(readFileSync(p)),read=p=>JSON.parse(readFileSync(p,'utf8'));
const seed=read(join(root,'seed-v3.json')),pack=realpathSync(join(base,'DEV98-source')),exe=realpathSync(join(base,'DEV98-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou')),
 asar=realpathSync(join(base,'DEV98-release/mac-arm64/WillYou.app/Contents/Resources/app.asar')),manifest=join(base,'DEV98-source-manifest.json');
assert.equal(hash(asar),'757fec6c3f7dabfefbcc7bf6228667d0541f0e0941aa29ae44de9d7141efc863');assert.equal(hash(exe),'a50a1f4fd68c4ea3163ef09e89d6e4b7454f378be321706e13bd7fe1ba08a388');
assert.equal(hash(manifest),'786992605bc3573b7fc70c69429947db9047adbf4bbf228717a652134c693da6');const mf=read(manifest);const entries=[...mf.overlay,...mf.approvedAssets];assert.equal(entries.length,364);for(const i of entries)assert.equal(hash(join(pack,i.path)),i.sha256);
const data=realpathSync(seed.data),db=realpathSync(seed.db),originalRoot='/private/tmp/willyou-a026-dev98-I.z8KBUH';
assert(data.startsWith(originalRoot+'/')&&db.startsWith(data+'/')&&seed.closedControlledOnly===true&&seed.noActualModel===true);assert.equal(hash(db),seed.databaseSHA256);assert(!existsSync(db+'-wal')&&!existsSync(db+'-shm'));
const home=realpathSync(join(root,'home-v3')),tmp=realpathSync(join(root,'tmp-v3')),xdgConfig=realpathSync(join(root,'xdg-config-v3')),xdgData=realpathSync(join(root,'xdg-data-v3')),xdgCache=realpathSync(join(root,'xdg-cache-v3'));
const out=join(root,label);assert(!existsSync(out));
const sql=(query,closed=false)=>{const loc=closed?pathToFileURL(db).href+'?mode=ro&immutable=1':db;const s=execFileSync('/usr/bin/sqlite3',['-readonly','-json',loc,query],{encoding:'utf8',timeout:10000,maxBuffer:25*1024*1024}).trim();return s?JSON.parse(s):[];};
const tableNames=Object.keys(seed.protectedTables);assert(tableNames.length>=50&&tableNames.every(t=>/^[a-z_][a-z0-9_]*$/.test(t)));
function snapshot(closed=false){const s={};for(const name of tableNames){const rows=sql('SELECT * FROM "'+name+'" ORDER BY rowid',closed);s[name]={count:rows.length,sha256:sha(JSON.stringify(rows))};assert.deepEqual(s[name],seed.protectedTables[name],name);}return s;}
function safety(closed=false){const q=Object.fromEntries(Object.entries(seed.safetySQL).map(([id,query])=>[id,Object.values(sql(query,closed)[0])[0]]));assert.deepEqual(q,seed.safetyCounts);return q;}
function physical(){for(const x of seed.physical){const p=realpathSync(x.path);assert(p.startsWith(data+'/')&&statSync(p).size===x.bytes&&hash(p)===x.sha256);}return seed.physical.map(x=>({bytes:x.bytes,sha256:x.sha256}));}
function leaseGuard(closed=false,expectedPid=null){const rows=sql('SELECT * FROM capability_resource_leases ORDER BY rowid',closed),byId=new Map(rows.map(r=>[r.lease_id,r])),originalIds=new Set(seed.leaseBaseline.map(r=>r.id)),starts=new Set();for(const r of seed.leaseBaseline)assert.equal(sha(JSON.stringify(byId.get(r.id))),r.sha256,'original startup lease preserved');for(const v of rows){assert(['install','ui','application-activation'].includes(v.owner_kind)&&v.state==='released'&&v.ended_at!==null,'only genuine released startup leases permitted');if(!originalIds.has(v.lease_id)){assert(expectedPid&&v.pid===expectedPid&&/^darwin-proc-v1:[0-9]+:[0-9]+$/.test(v.process_started_at),'new system lease must belong to current isolated App');starts.add(v.process_started_at);}}assert(starts.size<=1);return {total:rows.length,original:seed.leaseBaseline.length,added:rows.length-seed.leaseBaseline.length,actualSystemOwnerPid:expectedPid,observedOwnerBirth:[...starts]};}
async function waitSafe(){const end=Date.now()+10000;while(Date.now()<end){const counts=Object.fromEntries(Object.entries(seed.safetySQL).map(([id,query])=>[id,Object.values(sql(query)[0])[0]]));for(const [key,n] of Object.entries(counts))if(key!=='physicalLeaseNotReleased')assert.equal(n,seed.safetyCounts[key],key);if(counts.physicalLeaseNotReleased===0){safety();return leaseGuard(false,app.processId);}await pause(100);}throw Error('Startup UI/install leases did not reach original all-released boundary');}
function verifyClosed(){assert(!existsSync(db+'-wal')&&!existsSync(db+'-shm'));assert.deepEqual(sql('PRAGMA integrity_check',true),[{integrity_check:'ok'}]);assert.deepEqual(sql('PRAGMA foreign_key_check',true),[]);}
const baseline=snapshot(true),allSafe=safety(true),originalArtifacts=physical(),originalLeases=leaseGuard(true);verifyClosed();
let openElectron,pause,app,ownedTarget,ownedStart;if(!planOnly){mkdirSync(out,{mode:0o700});({openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href));}
const result={kind:'DEV98 A026 real packaged UI of closed controlled document handoffs (NOT actual native/model or full formal A026)',startedAt:new Date().toISOString(),sourceManifestSHA256:hash(manifest),asarSHA256:hash(asar),seedSHA256:hash(join(root,'seed-v3.json')),steps:[],inputs:[],driverErrors:[],exits:[],safety:allSafe,protectedTables:tableNames.length};
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
async function assertOwned(){assert(app&&ownedTarget);const current=await app.cdp('Target.getTargetInfo');assert.equal(current.targetInfo.targetId,ownedTarget.targetId);assert.equal(current.targetInfo.url,ownedTarget.url);assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),ownedStart);}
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
 let p=await reveal(spec),stable=null;
 for(let n=0;n<5;n++){
  assert.equal(p.count,1);await assertOwned();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  const v=await app.evaluate(expression(locate,spec));await pause(120);const w=await app.evaluate(expression(locate,spec));
  if(v.clickable&&w.clickable&&v.count===1&&w.count===1&&Math.abs(v.x-p.x)<3&&Math.abs(v.y-p.y)<3&&Math.abs(w.x-v.x)<3&&Math.abs(w.y-v.y)<3){stable=w;break;}
  p=await reveal(spec);
 }
 assert(stable,'Stable target required before the only click');await assertOwned();
 const x=await app.evaluate(expression(locate,spec));assert(x.clickable&&x.count===1&&Math.abs(x.x-stable.x)<3&&Math.abs(x.y-stable.y)<3);
 result.inputs.push({kind:'read-only navigation click',spec,actual:x,target:ownedTarget.targetId});save();
 await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:x.x,y:x.y});
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:x.x,y:x.y});return x;
}
async function until(fn,expected,label){
  let value;const start=Date.now();do{value=await fn();if(expected(value))return value;await pause(100);}while(Date.now()-start<10000);
  throw Error('actual state timeout '+label+': '+JSON.stringify(value));
}
async function wait(spec,ms=12_000){await app.waitFor('('+expression(locate,spec)+').found===true',ms);}
async function expectText(text){await app.waitFor('document.body.innerText.includes('+JSON.stringify(text)+')',12_000);}
async function shot(name){await app.screenshot(join(out,name+'.png'));}
function readPane(){const el=document.querySelector('.wy-bot-work-detail');return el?{text:el.innerText,cards:[...el.querySelectorAll('.wy-bot-card h3,.wy-bot-card h4')].map(n=>n.innerText)}:null;}
const pane=()=>app.evaluate(expression(readPane));const tabs=name=>by('nav[aria-label="团队工作四页签"] button[role=tab]',name);
const scope={projectId:seed.work.projectId,teamId:seed.work.teamId,workId:seed.work.workId,workRunId:seed.work.runId};
const mark=(id,details)=>{result.steps.push({id,state:'observed-pass',details});save();};
async function boot(){
 app=await openElectron({userData:data,executable:exe,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:data,XDG_CONFIG_HOME:xdgConfig,XDG_DATA_HOME:xdgData,XDG_CACHE_HOME:xdgCache,TMPDIR:tmp,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
 assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),exe);assert.equal(info.data,data);assert(info.packaged);ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert(ownedTarget.type==='page'&&ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/DEV98-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();
 const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});result.launch={info,isolated,sourceTarget:ownedTarget,os:ownedStart};save();
}
async function quit(){const current=app;if(!current)return;const summaries=await current.invoke('agentTasks.list');assert(!summaries.some(t=>['working','waiting'].includes(t.status)),'actual active task in closed fixture; do not continue');let reqError=null,exit=null;
 try{await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'private-normal-quit'});}catch(e){reqError=String(e);}
 try{exit=await current.waitForExit(25000);}catch(e){reqError=(reqError||'')+String(e);await current.close();}
 writeFileSync(join(out,'instance.log.txt'),current.logs(),{mode:0o600});result.exits.push({exit,reqError,rendererErrors:current.rendererErrors});await current.close();app=undefined;save();assert.equal(exit?.code,0);assert.equal(exit?.signal,null);assert.equal(result.exits[0].rendererErrors.length,0);
}
async function navigate(){
 const row='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(scope.projectId)+']';await click(by('[data-testid=nav-home]'));await wait(by(row+' [data-testid=sidebar-project-team]'));await click(by(row+' [data-testid=sidebar-project-team]'));await wait(by('[data-testid=bot-group]'));await click(by('.wy-bot-work-list button',seed.work.title,{prefix:true}));await wait(by('.wy-bot-work-detail h2',seed.work.title));
 await click(tabs('任务'));await expectText('实际派发与交接');const receipts=await app.invoke('botExecution.attempts',scope);assert.equal(receipts.length,3);return receipts;
}
function locateProposalText(marker){
 const docs=[...document.querySelectorAll('.wy-bot-work-pane .wy-bot-document')].filter(el=>el.innerText.includes(marker));if(docs.length!==1)return {found:false,count:docs.length};const el=docs[0];
 const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let node;while(node=walk.nextNode()){const offset=node.textContent.indexOf(marker);if(offset<0)continue;const range=document.createRange();range.setStart(node,offset);range.setEnd(node,offset+marker.length);const rects=[...range.getClientRects()];if(!rects.length)return {found:false,count:1};
 const r=rects[0],x=Math.max(1,Math.min(innerWidth-2,(r.left+r.right)/2)),y=(r.top+r.bottom)/2;
 const hit=y>=1&&y<innerHeight-1?document.elementFromPoint(x,y):null;if(hit&&(hit===el||el.contains(hit))&&r.right>1&&r.left<innerWidth-1)return {found:true,visible:true,x,y};
 for(let n=el;n;n=n.parentElement){const style=getComputedStyle(n);if(!/auto|scroll/.test(style.overflowY)||n.scrollHeight<=n.clientHeight+1)continue;
  const b=n.getBoundingClientRect(),top=Math.max(0,b.top),bottom=Math.min(innerHeight,b.bottom),left=Math.max(0,b.left),right=Math.min(innerWidth,b.right);if(bottom-top<20||right-left<20)continue;
  const center=(top+bottom)/2,direction=Math.sign(y-center);if(!direction||direction>0&&n.scrollTop+n.clientHeight>=n.scrollHeight-1||direction<0&&n.scrollTop<=0)continue;
  const points=[.5,.25,.75].flatMap(f=>[.5,.25,.75].map(g=>[left+(right-left)*g,top+(bottom-top)*f]));for(const [sx,sy] of points){const owner=document.elementFromPoint(sx,sy);if(owner&&(n===owner||n.contains(owner)))return {found:true,visible:false,scroll:{x:sx,y:sy,delta:direction*Math.min(550,Math.max(120,Math.abs(y-center)))},actualScroller:{tag:n.tagName,className:typeof n.className==='string'?n.className:'',scrollTop:n.scrollTop,viewport:{top,bottom},targetY:y}};}
 }
 return {found:true,visible:false,reason:'no visible operational scroll ancestor',targetY:y};}
 return {found:false,count:1};
}
async function revealProposalText(marker){const end=Date.now()+15000;let last;while(Date.now()<end){last=await app.evaluate(expression(locateProposalText,marker));if(last.visible){await assertOwned();return last;}if(!last.scroll)throw Error('Current proposal range not operational: '+JSON.stringify(last));await assertOwned();result.proposalScrolls??=[];result.proposalScrolls.push({marker,actualScroller:last.actualScroller,scroll:last.scroll});save();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});await pause(120);}throw Error('Current proposal text not actually visible '+JSON.stringify(last));}
async function observeHandoff(receipts,t){
 const a=receipts.find(x=>x.id===t.attemptId);assert(a&&a.nodeKey===t.node&&a.state==='completed'&&a.actual.taskId===t.taskId);assert.deepEqual(a.source,t.leadSource);assert.equal(a.source.taskId,seed.leadTaskId);
 await click(by('.wy-bot-work-pane button',undefined,{strong:t.node}));await wait(by('.wy-bot-card h3',t.node+' · 尝试 1'));
 const text=await until(pane,p=>p?.text.includes('精确版本交接单')&&p.text.includes(t.node+' · 尝试 1')&&p.text.includes(t.proposalId)&&p.text.includes(seed.authorArtifact.digest),'actual proposal provenance in target handoff');
 assert(text.text.includes(seed.authorArtifact.versionId)&&text.text.includes(seed.proposerMemberId));assert(!text.text.includes(t.otherProposalId));
 const h=await app.invoke('botExecution.handoff',{scope,attemptId:a.id});assert.equal(sha(h.markdown),t.handoffSHA256);assert(h.markdown.includes(t.proposalId)&&!h.markdown.includes(t.otherProposalId));const header=JSON.parse(h.markdown.slice(4,h.markdown.indexOf('\n---\n',4))).metadata.memberHandoffProposals;
 assert.equal(header.length,1);const item=header[0];assert.equal(item.id,t.proposalId);assert.equal(item.intentDigest,t.proposalDigest);assert.equal(item.source.memberId,seed.proposerMemberId);assert.equal(item.target.memberId,t.memberId);assert.deepEqual(item.outputs[0].artifact,seed.authorArtifact);assert(!Object.hasOwn(item,'intent')&&!Object.hasOwn(item,'clientRequestId'));
 mark('target-'+t.node+'-rendered-and-original',{attemptId:a.id,actualTask:a.actual.taskId,source:a.source,exactProposal:item,originalHandoffSHA256:t.handoffSHA256,renderedDOM:true,physicalViewportNotYetChecked:true});const visibleRange=await revealProposalText('提案 '+t.proposalId);await shot('attempt-'+t.node.replaceAll('/','-')+'-proposal');return {id:a.id,taskId:a.actual.taskId,source:a.source,proposal:item,visible:text.text.includes(t.proposalId)&&visibleRange.visible,visibleRange,handoffSHA256:t.handoffSHA256};
}
if(planOnly){for(const x of [expression(locate,tabs('任务')),expression(readPane),...seed.targets.map(t=>expression(locate,by('.wy-bot-work-pane button',undefined,{strong:t.node})))])new Function('return '+x);console.log(JSON.stringify({planOnly:true,appStarted:false,protectedTables:tableNames.length,physical:physical(),safety:allSafe}));process.exit(0);}
try{
 save();await boot();result.startupLeases=await waitSafe();snapshot();physical();await assertOwned();const receipts=await navigate();mark('original-work-and-three-attempts',{count:receipts.length,actualIds:receipts.map(r=>r.id)});
 for(const t of seed.targets){await assertOwned();mark('actual-target-'+t.node,await observeHandoff(receipts,t));snapshot();await waitSafe();}
 // Independent review is a prerequisite, not the source-proposal or dispatcher confirmation.
 await click(tabs('成果'));await expectText('成果与精确版本');await expectText('原负责人交付回执及安全收尾已核。');const delivery=await app.invoke('botExecution.deliveryReadiness',scope);assert(delivery.ready&&delivery.delivery?.state==='delivered'&&delivery.delivery.source.taskId===seed.leadTaskId);assert(delivery.nodes.every(n=>n.status==='PASS'));mark('current-delivery-and-independent-quality',{states:delivery.nodes.map(n=>({nodeKey:n.nodeKey,status:n.status})),actualDispatcher:delivery.delivery.source.taskId});await shot('current-delivery');
 await quit();verifyClosed();assert.deepEqual(snapshot(true),baseline);assert.deepEqual(safety(true),allSafe);assert.deepEqual(physical(),originalArtifacts);result.finalLeases=leaseGuard(true,result.launch.info.pid);result.postclose={closed:true,integrity:'ok',foreignKeys:0,businessIdentitiesUnchanged:true,noNewTaskRunOrDispatch:true};result.success=true;save();
}catch(error){result.driverErrors.push({error:String(error),stack:error.stack});save();if(app){try{await shot('failure');await quit();}catch(e){result.driverErrors.push({cleanup:String(e)});}}process.exitCode=1;}
finally{if(app){await app.close();app=undefined;}result.finishedAt=new Date().toISOString();save();}
