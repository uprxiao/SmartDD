import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync,renameSync,unlinkSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1]));
assert(root.endsWith('/DEV21-E-B034-A081-B')&&root.startsWith('/private/tmp/willyou-bot-development.'));
const sourceName=process.env.WY_SOURCE_NAME??'DEV21-source',releaseName=process.env.WY_RELEASE_NAME??'DEV21-release';
assert(/^DEV(?:21|22)[a-z]?-source$/.test(sourceName)&&/^DEV(?:21|22)[a-z]?-release$/.test(releaseName));
const pack=realpathSync(join(root,'..',sourceName)),release=realpathSync(join(root,'..',releaseName));
const executable=join(release,'mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(release,'mac-arm64/WillYou.app/Contents/Resources/app.asar');
const runName=process.argv[2]??'B034-historical-Git-real-1';assert(/^[A-Za-z0-9_-]+$/.test(runName));const out=join(root,runName);
assert(!existsSync(out)&&existsSync(asar)&&existsSync(executable)&&out.startsWith(root+'/'));
const expectedAsar=process.env.WY_ASAR_SHA256,expectedBroker=process.env.WY_BROKER_SHA256,expectedExe=process.env.WY_EXE_SHA256,expectedManifest=process.env.WY_SOURCE_MANIFEST_SHA256;
for(const e of [expectedAsar,expectedBroker,expectedExe,expectedManifest])assert.match(e??'',/^[a-f0-9]{64}$/);
const hfile=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(hfile(asar),expectedAsar);assert.equal(hfile(executable),expectedExe);
const broker=join(release,'mac-arm64/WillYou.app/Contents/Resources/native/willyou-files'),identityBroker=join(release,'mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity');
assert.equal(hfile(broker),expectedBroker);assert.match(process.env.WY_IDENTITY_SHA256??'',/^[a-f0-9]{64}$/);assert.equal(hfile(identityBroker),process.env.WY_IDENTITY_SHA256);
const manifestPath=join(root,'..',sourceName+'-manifest.json');assert.equal(hfile(manifestPath),expectedManifest);
const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));assert.equal(manifest.overlay.length,Number(process.env.WY_SOURCE_OVERLAY_COUNT));assert.equal(manifest.approvedAssets.length,19);
for(const e of [...manifest.overlay,...manifest.approvedAssets]){const f=join(pack,e.path);assert(f.startsWith(pack+'/'));assert.equal(hfile(f),e.sha256);}
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),result={schema:1,kind:'actual packaged UI, isolated local fixture, no native model/provider calls',startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),sourceManifestSHA256:hfile(manifestPath),nativeBrokerSHA256:hfile(broker),executableSHA256:hfile(executable),processIdentityBrokerSHA256:hfile(identityBroker),sourceName,releaseName,steps:[],launches:[],exits:[]};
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
const accessible=(label,scope='')=>by(scope+' button[aria-label='+JSON.stringify(label)+']');
const tab=text=>by('button[role=tab]',text);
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
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/'+releaseName+'/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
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

const fixturePath=join(root,'prepared.json'),fixtureSHA='9064a4c417d477aa5ca14742aa7eedfa72504995d83872654dafafcef1c2f9b1';assert.equal(hfile(fixturePath),fixtureSHA);
const fixture=JSON.parse(readFileSync(fixturePath,'utf8')),data=fixture.privateData,home=fixture.home;
assert.equal(data,join(root,'private-data-replay1'));assert.equal(home,join(root,'app-home-replay1'));assert.equal(realpathSync(data),data);assert.equal(realpathSync(home),home);
assert.equal(fixture.controlledCarrierClosure.noActiveNative,true);assert.equal(fixture.revokedB.binding.state,'revoked');assert(fixture.tree.startsWith(home+'/.willyou/worktrees/'));
const backup=join(out,'owned-missing-worktree');let moved=false,nativeSeq=0,baseline;
result.fixture={path:fixturePath,sha256:fixtureSHA,A:fixture.A,B:fixture.B,C:fixture.C,sourceManifestSHA256:fixture.sourceManifestSHA256,controlledCarrierBoundary:fixture.boundary};
result.nativeOperations=[];result.readDiagnostics=[];result.observations=[];result.controlledIoFaults=[];result.rendererExceptions=[];
const gitEnv={...process.env,HOME:home,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_SYSTEM:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_OPTIONAL_LOCKS:'0',GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'};
function git(cwd,...args){assert(realpathSync(cwd).startsWith(root+'/'));return execFileSync('/usr/bin/git',args,{cwd,env:gitEnv,encoding:'utf8',timeout:10000,maxBuffer:4*1024*1024}).trim();}
const query=statement=>{const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',join(data,'smartdd.db'),statement],{encoding:'utf8',timeout:10000});return raw.trim()?JSON.parse(raw):[];};
const count=t=>Number(query('SELECT count(*) n FROM '+t)[0].n);
const stableTables=['bot_artifact_versions','bot_artifacts','agent_workspaces','agent_intents','agent_commit_provenance','agent_delegation_attempts','bot_work_actor_bindings','bot_work_runs','bot_work_decisions'];
const protectedCounts=['tasks','agent_tasks','bot_works','bot_work_runs','bot_artifacts','bot_artifact_versions','bot_execution_attempts','agent_workspaceS','capability_runs','agent_turns','agent_requests','bot_admissions','bot_group_question_admissions','app_secrets','ai_profiles','ai_providers','application_connections','application_invocations','plugin_write_approvals','agent_turn_changes'];
function immutableState(){
 const roots=[fixture.A.root,fixture.C.root,fixture.tree,fixture.b1.workspace.path];
 const paths=roots.map(p=>join(p,'local.txt'));
 for(const p of [...roots,...paths])assert(realpathSync(p).startsWith(root+'/'));
 const repos=[fixture.A.root,fixture.tree,fixture.b1.workspace.path];
 return {db:Object.fromEntries(stableTables.map(t=>[t,query('SELECT * FROM '+t+' ORDER BY rowid')])),counts:Object.fromEntries(protectedCounts.map(t=>[t,count(t)])),activeRuns:query("SELECT run_id,state FROM capability_runs WHERE state IN ('preparing','prepared','active','stopping') OR ended_at IS NULL"),unfinishedTurns:query("SELECT turn_id,status FROM agent_turns WHERE status IN ('queued','dispatching','started','unknown')"),rootFiles:Object.fromEntries(paths.map(p=>[p,{sha256:hfile(p),size:lstatSync(p).size,ino:lstatSync(p).ino}])),sealedMarkdown:Object.fromEntries([fixture.v1,fixture.v2,fixture.b1].map(v=>[v.markdownPath,hfile(v.markdownPath)])),git:repos.map(p=>({path:p,head:git(p,'rev-parse','HEAD'),branch:git(p,'symbolic-ref','HEAD'),status:git(p,'status','--porcelain'),index:hfile(join(git(p,'rev-parse','--absolute-git-dir'),'index'))}))};
}
function requireBase(s){assert.equal(s.counts.bot_artifact_versions,fixture.counts.bot_artifact_versions);assert.equal(s.counts.bot_work_runs,fixture.counts.bot_work_runs);assert.equal(s.counts.tasks,fixture.counts.tasks);assert.equal(s.counts.capability_runs,fixture.counts.capability_runs);assert.equal(s.counts.agent_turns,fixture.counts.agent_turns);assert.equal(s.counts.app_secrets,0);assert.equal(s.counts.application_invocations,0);assert.equal(s.counts.ai_providers,0);assert.equal(s.counts.agent_turn_changes,0);assert.equal(s.activeRuns.length,0);assert.equal(s.unfinishedTurns.length,0);assert(s.db.bot_work_runs.every(r=>r.state==='paused'));assert.equal(s.rootFiles[join(fixture.A.root,'local.txt')].sha256,fixture.fileHashes.main);assert.equal(s.rootFiles[join(fixture.tree,'local.txt')].sha256,fixture.fileHashes.later);assert.equal(s.rootFiles[join(fixture.C.root,'local.txt')].sha256,fixture.fileHashes.other);assert(s.git.some(g=>g.path===fixture.tree&&g.head===fixture.later));for(const v of [fixture.v1,fixture.v2,fixture.b1])assert.equal(s.sealedMarkdown[v.markdownPath],v.artifact.ref.digest);}
function unchanged(label){const state=immutableState();requireBase(state);assert.deepEqual(state,baseline,label+' original immutable tables, rows, byte hashes and Git refs/index unchanged');return {label,hash:sha(Buffer.from(JSON.stringify(state))),counts:state.counts,actualGit:state.git,actualNoActiveNative:true};}
const sourceCard='[data-testid=bot-requirement-card]',pane='[data-testid=bot-artifact-diff]',workPane='.wy-bot-work-pane';
async function chooseWork(w,{clickGroup=true}={}){
 const group=by('[data-testid=sidebar-bot-group]',w.teamName);
 if(clickGroup){if(!await has(group)){const p='[data-testid=sidebar-project][data-project-id='+JSON.stringify(w.projectId)+']',exp=by(p+' [data-testid=sidebar-project-toggle][aria-expanded=false]');if(await has(exp))await clickRevealed(exp);await wait(group);}await clickRevealed(group);await wait(by('[data-testid=bot-group]'));}
 await clickRevealed(by('.wy-bot-work-list .wy-bot-row-link',w.title,{prefix:true}));
 await app.waitFor('document.querySelector(".wy-bot-work-detail h2")?.textContent==='+JSON.stringify(w.title),10000);
 return app.evaluate('document.querySelector(".wy-bot-work-detail h2")?.textContent');
}
async function chooseArtifacts(w,v){
 await clickRevealed(button('成果','.wy-bot-work-detail'));await expectText('成果与精确版本');
 const prefix='out · documentV'+v.artifact.ref.ordinal+' · '+v.artifact.ref.digest.slice(0,15);
 await clickRevealed(by(workPane+' .wy-bot-row-link',prefix,{prefix:true}));
 await app.waitFor('('+expression(function(sel,version){const e=[...document.querySelectorAll(sel+' label select')].find(x=>(x.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()==='精确成果版本');return e?.value===version;},workPane,v.artifact.ref.versionId)+')',12000);
}
function exactVersionInfo(){return app.evaluate(expression(function(sel){const el=[...document.querySelectorAll(sel+' label select')].find(e=>(e.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()==='精确成果版本');if(!el)return null;return {value:el.value,disabled:el.matches(':disabled'),selected:el.options[el.selectedIndex]?.textContent,options:[...el.options].map(o=>({value:o.value,label:o.textContent,disabled:o.disabled}))};},workPane));}
async function nativeHistory(w,v,label){
 const spec=field('精确成果版本','select',workPane),value=v.artifact.ref.versionId;
 const before=await until(exactVersionInfo,info=>info?.options?.some(o=>o.value===value&&!o.disabled),'actual exact artifact native menu option');assert(!before.disabled);
 if(before.value===value)return {actualAlreadySelected:true,before};const wanted=before.options.find(o=>o.value===value);const loc=await reveal(spec);assert(loc.clickable);await assertOwned();
 const seq=++nativeSeq,req={sequence:seq,stage:label,declaredAt:new Date().toISOString(),expiresAt:new Date(Date.now()+90000).toISOString(),pid:app.processId,executable,userData:data,HOME:home,ownedStart,sourceTarget:ownedTarget,before,loc,exactControlLabel:'精确成果版本',desiredValue:value,desiredMenuLabel:wanted.label,workId:w.workId};
 await shot('native-'+seq+'-actual-select-ready');writeFileSync(join(out,'native-'+String(seq).padStart(2,'0')+'-ready.json'),JSON.stringify(req,null,2)+'\n',{mode:0o600});result.nativeOperations.push({state:'awaiting-native',request:req});save();console.log('NATIVE_READY '+JSON.stringify({seq,pid:app.processId,stage:label,desiredMenuLabel:wanted.label}));
 let after;const end=Date.now()+90000;do{await assertOwned();after=await exactVersionInfo();if(after?.value===value&&after.selected===wanted.label)break;await pause(200);}while(Date.now()<end);
 assert.equal(after?.value,value,'actual native selected value');assert.equal(after.selected,wanted.label);const receipt={...req,observedAfter:after,actualValueCommitted:true,settledAt:new Date().toISOString()};writeFileSync(join(out,'native-'+String(seq).padStart(2,'0')+'-settled.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});result.nativeOperations[result.nativeOperations.length-1]={state:'observed-pass',receipt};save();return receipt;
}
function observeDiff(){return app.evaluate(expression(function(sel){
 const node=document.querySelector(sel);if(!node)return null;
 // Read-only actual renderer props of the displayed patch, NOT a synthetic
 // UI or a replacement. Shadow roots are traversed to prove real rendered text.
 const elements=[node,...node.querySelectorAll('*')],props=[],seen=new Set(),shadow=[],visibleText=[];
 const edit=[];
 function observe(root){const list=[...root.querySelectorAll('*')];for(const el of list){if(el.shadowRoot){shadow.push({tag:el.tagName,text:[...el.shadowRoot.querySelectorAll('*')].filter(e=>!['STYLE','SCRIPT'].includes(e.tagName)&&e.children.length===0&&e.getClientRects().length).map(e=>e.textContent).join('')});observe(el.shadowRoot);}if(el.matches('textarea,input,[contenteditable=true],[aria-readonly=false]'))edit.push({tag:el.tagName,contenteditable:el.getAttribute('contenteditable'),ariaReadonly:el.getAttribute('aria-readonly')});if(el.children.length===0&&!['STYLE','SCRIPT'].includes(el.tagName)&&el.getClientRects().length)visibleText.push(el.textContent);}}
 observe(node);
 for(const el of elements){const key=Object.getOwnPropertyNames(el).find(k=>k.startsWith('__reactFiber$'));let f=key?el[key]:null;for(let i=0;f&&i<35;i++,f=f.return){const p=f.memoizedProps;if(p?.path==='local.txt'&&typeof p.patch==='string'&&typeof p.before==='string'&&typeof p.after==='string'){const item={path:p.path,patch:p.patch,before:p.before,after:p.after,split:p.split,wrap:p.wrap};const k=JSON.stringify(item);if(!seen.has(k)){seen.add(k);props.push(item);}}}}
 const labels=[...node.querySelectorAll('.agent-diff-file-heading')].map(e=>({text:e.textContent,title:e.querySelector('[title]')?.title,expanded:e.getAttribute('aria-expanded')}));
 const saves=[...node.querySelectorAll('button')].map(b=>({title:b.title,label:b.getAttribute('aria-label'),text:b.textContent})).filter(b=>[b.title,b.label,b.text].some(t=>/保存|Save/i.test(t??'')));
 return {title:node.querySelector('.agent-diff-toolbar strong')?.textContent,source:node.querySelector('.agent-diff-message[title]')?.textContent,sourceTitle:node.querySelector('.agent-diff-message[title]')?.title,footer:node.querySelector('footer')?.textContent,text:node.innerText,renderedText:visibleText.join(''),shadow,labels,props,edit,saves,alerts:[...node.querySelectorAll('[role=alert]')].map(e=>e.innerText),tabs:[...document.querySelectorAll('[aria-label="工作面板"] [role=tab]')].map(e=>({text:e.textContent,selected:e.getAttribute('aria-selected')})),viewport:{width:innerWidth,height:innerHeight}};
 },pane));}
const diffButton=v=>button('查看成果 V'+v.artifact.ref.ordinal+' 原版本差异（只读）',workPane);
const artifactRequest=(w,v)=>({scope:w.scope,ref:v.artifact.ref});
async function readExact(w,v,label){
 await assertOwned();const request=artifactRequest(w,v),artifact=await app.invoke('botExecution.artifact',request);
 assert.deepEqual(artifact.ref,v.artifact.ref);assert.deepEqual(artifact.gitProof,v.artifact.gitProof);assert.equal(artifact.markdown,v.artifact.markdown);assert.equal(sha(Buffer.from(artifact.markdown)),v.artifact.ref.digest);assert.equal(hfile(v.markdownPath),v.artifact.ref.digest);
 const filePage=await app.invoke('botExecution.artifactDiffFiles',{...request,offset:0});assert.deepEqual(filePage,{files:[{path:'local.txt',added:1,removed:1,binary:false}],total:1,next:1,hasMore:false});
 const exact={...request,path:'local.txt'},preview=await app.invoke('botExecution.artifactDiffPatch',exact);let full=preview,chunks=[];
 if(preview.bodyHash){let offset=0,assembled='';for(let n=0;n<1000;n++){const c=await app.invoke('botExecution.artifactDiffPatchBody',{...exact,hash:preview.bodyHash,offset});chunks.push({offset,next:c.next,done:c.done,bytes:Buffer.byteLength(c.chunk)});assembled+=c.chunk;if(c.done){assert.equal(sha(Buffer.from(assembled)),preview.bodyHash);full=JSON.parse(assembled);break;}assert(c.next>offset);offset=c.next;}assert(full!==preview,'bounded real body receipt complete');}
 assert.equal(full.path,'local.txt');assert.equal(full.binary,false);assert.equal(full.beforeText,fixture.baseBytes);assert.equal(full.afterText,v.bytes);assert.equal(sha(Buffer.from(full.afterText)),v.fileHash);assert(full.patch.includes('+'+v.marker));assert(full.patch.includes('-'+fixture.baseBytes.split('\n')[0]));for(const unexpected of [fixture.laterBytes,fixture.mainBytes,fixture.otherBytes])assert(!full.patch.includes(unexpected.trim()));
 const receipt={label,request,artifactRef:artifact.ref,actualGitProof:artifact.gitProof,actualMarkdownSHA256:sha(Buffer.from(artifact.markdown)),filePage,preview,full,chunks,actualFileSHA256:sha(Buffer.from(full.afterText)),baseFileSHA256:sha(Buffer.from(full.beforeText))};result.readDiagnostics.push(receipt);save();return receipt;
}
function requireDiff(v,o){
 assert(o);assert.equal(o.title,'成果 V'+v.artifact.ref.ordinal+' · 原版本差异（只读）');assert.equal(o.sourceTitle,v.base+' → '+v.commit);assert(o.source.includes(v.artifact.source.taskId));assert(o.source.includes(v.base.slice(0,12))&&o.source.includes(v.commit.slice(0,12)));assert(o.footer.includes('只读'));
 assert.deepEqual(o.labels,[{text:'local.txt+1−1',title:'local.txt',expanded:'true'}]);assert(o.tabs.some(t=>t.text==='差异'&&t.selected==='true'));assert.equal(o.alerts.length,0);assert.equal(o.edit.length,0);assert.equal(o.saves.length,0);
 const fullRendered=o.renderedText+o.shadow.map(x=>x.text).join('');assert(fullRendered.includes(v.marker),'actual rendered diff includes sealed original marker (including native shadow DOM)');assert(fullRendered.includes(fixture.baseBytes.split('\n')[0]));
 const p=o.props.find(p=>p.before===fixture.baseBytes&&p.after===v.bytes&&p.patch.includes('+'+v.marker));assert(p,'actual displayed patch props use original full base and exact sealed commit bytes');assert.equal(sha(Buffer.from(p.after)),v.fileHash);
 for(const unexpected of [fixture.laterBytes,fixture.mainBytes,fixture.otherBytes])assert(!fullRendered.includes(unexpected.trim())&&!p.patch.includes(unexpected.trim()));return o;
}
async function openDiff(w,v,label){
 const selected=await exactVersionInfo();assert.equal(selected?.value,v.artifact.ref.versionId);await clickRevealed(diffButton(v));
 const o=await until(observeDiff,x=>x&&(x.alerts.length>0||x.sourceTitle===v.base+' → '+v.commit&&x.props.some(p=>p.after===v.bytes)&&((x.renderedText+x.shadow.map(s=>s.text).join('')).includes(v.marker))),'actual sealed Git version render '+label);
 requireDiff(v,o);const read=await readExact(w,v,label);assert.equal(read.full.patch,o.props.find(p=>p.after===v.bytes).patch);await shot(label);result.observations.push({label,workId:w.workId,artifactRef:v.artifact.ref,actual:o,visibleNativeUI:true});save();return {o,read};
}
async function noOldDiff(label){
 const after=await until(observeDiff,x=>x===null,'no stale old artifact panel '+label);assert.equal(after,null);
 const title=await app.evaluate('[...document.querySelectorAll(\'[aria-label="工作面板"] [role=tab]\')].map(e=>({text:e.textContent,selected:e.getAttribute("aria-selected")}))');assert(!title.some(t=>t.text==='差异'&&t.selected==='true'));await shot(label);result.observations.push({label,actualNoOldPanel:true,actualTabs:title});save();return title;
}
async function expectDenied(request,label,expected){await assertOwned();let filesError,patchError;
 try{await app.invoke('botExecution.artifactDiffFiles',{...request,offset:0});}catch(error){filesError=String(error);}
 assert(filesError,'read-only exact scope diagnostic unexpectedly returned data');assert(!expected||expected.test(filesError),filesError);
 try{await app.invoke('botExecution.artifactDiffPatch',{...request,path:'local.txt'});}catch(error){patchError=String(error);}
 assert(patchError,'read-only exact scope patch unexpectedly returned data');assert(!expected||expected.test(patchError),patchError);
 const receipt={label,request,filesError,patchError,explicitReadRejection:true};result.readDiagnostics.push(receipt);save();return receipt;
}
async function openUnavailable(w,v,label,expected){
 assert.equal((await exactVersionInfo())?.value,v.artifact.ref.versionId);await clickRevealed(diffButton(v));const o=await until(observeDiff,x=>x?.title?.includes('V'+v.artifact.ref.ordinal+' ·')&&x.alerts.length>0,'actual unavailable exact sealed diff');
 assert(o.alerts.some(a=>expected.test(a)),JSON.stringify(o.alerts));assert.equal(o.props.length,0);assert(!o.renderedText.includes(v.marker));for(const extra of [fixture.v1.marker,fixture.v2.marker,fixture.laterBytes,fixture.mainBytes,fixture.otherBytes])assert(!o.renderedText.includes(extra.trim()));
 await shot(label);result.observations.push({label,workId:w.workId,artifactRef:v.artifact.ref,actual:o,explicitUnavailable:true});save();return o;
}
async function historyReadonly(v){
 const shown=await until(observeDiff,o=>o?.props?.some(p=>p.after===v.bytes),'original historical read-only diff');requireDiff(v,shown);
 const surface=by(pane+' .agent-diff-file-body');await clickRevealed(surface);await assertOwned();const focus=await app.evaluate('({tag:document.activeElement?.tagName,within:!!document.activeElement?.closest("[data-testid=bot-artifact-diff]"),editable:!!document.activeElement?.matches("input,textarea,[contenteditable=true]"),otherEditable:!!document.activeElement?.closest("input,textarea,[contenteditable=true]")})');assert(!focus.editable&&!focus.otherEditable,'actual active element must not be editable');
 const marker='B034 SHOULD NEVER CHANGE HISTORICAL GIT BYTES';await app.cdp('Input.insertText',{text:marker});for(const type of ['rawKeyDown','keyUp'])await app.cdp('Input.dispatchKeyEvent',{type,key:'s',code:'KeyS',windowsVirtualKeyCode:83,modifiers:4});
 const observed=await until(observeDiff,o=>o?.props?.some(p=>p.after===v.bytes),'diff remains original after attempted input/save');requireDiff(v,observed);assert(!observed.renderedText.includes(marker));assert(!observed.shadow.some(s=>s.text.includes(marker)));assert.deepEqual(observed.props,shown.props);await shot('B034-history-diff-input-save-readonly');return {focus,attemptedInput:marker,backgroundSaveKey:true,actual:observed,unchanged:unchanged('history input/save')};
}
async function missingOriginal(){
 const v=fixture.v1,tree=fixture.tree;assert(!existsSync(backup)&&realpathSync(tree)===tree&&tree.startsWith(home+'/.willyou/worktrees/'));const id=lstatSync(tree);const fault={kind:'controlled private physical worktree source temporarily absent',source:tree,backup,dev:id.dev,ino:id.ino,appliedAt:new Date().toISOString()};result.controlledIoFaults.push(fault);save();
 try{renameSync(tree,backup);moved=true;assert(!existsSync(tree));assert.equal(lstatSync(backup).ino,id.ino);fault.actualMissing=true;const o=await openUnavailable(fixture.A,v,'B034-missing-historical-source-denied',/ENOENT|不存在|不可核|不可用|失效|no such file/i);fault.realUI=o;fault.actualRead=await expectDenied(artifactRequest(fixture.A,v),'exact missing private Git original',/ENOENT|不存在|不可核|不可用|失效|no such file/i);save();}
 finally{if(moved){assert(!existsSync(tree)&&existsSync(backup));renameSync(backup,tree);moved=false;assert.equal(lstatSync(tree).ino,id.ino);assert.equal(lstatSync(tree).dev,id.dev);fault.restoredAt=new Date().toISOString();fault.restoredSamePhysicalIdentity=true;save();}}
 fault.afterRestore=await openDiff(fixture.A,v,'B034-restored-exact-old-commit');fault.unchanged=unchanged('controlled missing/restored original');save();return fault;
}
try{
 await boot('isolated prepared real Git history',data,home);
 // Diagnostic immediately captures actual renderer errors; no renderer mutations.
 app.onCDP('Runtime.exceptionThrown',event=>{result.rendererExceptions.push({kind:'exception',at:new Date().toISOString(),description:event.exceptionDetails?.exception?.description,stackTrace:event.exceptionDetails?.stackTrace,text:event.exceptionDetails?.text});save();});
 app.onCDP('Runtime.consoleAPICalled',event=>{if(event.type==='error'){result.rendererExceptions.push({kind:'error console',at:new Date().toISOString(),args:event.args?.map(x=>x.description??x.value),stackTrace:event.stackTrace});save();}});
 await app.cdp('Runtime.enable');await app.waitFor('Boolean(document.querySelector("[data-testid=nav-home]"))',15000);
 const desktop=await resize(1440,980);result.ownedGeometry=desktop;baseline=immutableState();requireBase(baseline);result.baselineSHA=sha(Buffer.from(JSON.stringify(baseline)));writeFileSync(join(out,'baseline.json'),JSON.stringify(baseline,null,2)+'\n',{mode:0o600});save();
 const ok1=await record('B034-current-V2-Git','actual group artifact row and real right-panel current V2 sealed diff, original base/head/bytes and current unsealed source separation',async()=>{await click(by('[data-testid=nav-home]'));await chooseWork(fixture.A);await chooseArtifacts(fixture.A,fixture.v2);const shown=await openDiff(fixture.A,fixture.v2,'B034-current-V2-Git');return {...shown,unchanged:unchanged('current V2 diff')};});
 if(!ok1)throw Error('stop dependent steps after current V2 actual failed');
 const ok2=await record('B034-history-V1-Git','actual native precise version selection and original historical difference from original sealed SHA, not latest or live main',async()=>{const selected=await nativeHistory(fixture.A,fixture.v1,'exact historical Git V1');const shown=await openDiff(fixture.A,fixture.v1,'B034-historical-V1-Git');return {selected,...shown,unchanged:unchanged('historical V1 diff')};});
 if(!ok2)throw Error('stop dependent steps after historical actual failed');
 await record('B034-history-diff-readonly','actual historical patch read-only surface receives attempted text and save key; all bytes/Git refs/index/storage unchanged',async()=>historyReadonly(fixture.v1));
 const ok3=await record('B034-history-source-missing','private controlled physical missing source: actual original UI/readonly IPC unavailable, no same name fallback; exact same physical source restored and read',missingOriginal);
 if(!ok3)throw Error('stop dependent steps after original absence/restore diagnostic failed');
 const ok4=await record('B034-other-work-revoked','same real project, separate Work and actual independent artifact; switching closes old diff; preexisting exact product-revoked source clearly unavailable and cannot read old other Work',async()=>{await chooseWork(fixture.B,{clickGroup:false});const noOld=await noOldDiff('B034-same-project-other-work-no-stale-diff');await chooseArtifacts(fixture.B,fixture.b1);const revoked=await openUnavailable(fixture.B,fixture.b1,'B034-revoked-independent-artifact-denied',/授权已失效|授权.*关闭|失效/);const revokedRead=await expectDenied(artifactRequest(fixture.B,fixture.b1),'actual original source revoked',/授权已失效|授权.*关闭|失效/);const otherScope=await expectDenied({scope:fixture.B.scope,ref:fixture.v2.artifact.ref},'known previous real Work artifact from other Work',/不属于|归属|不存在/);return {noOld,revoked,revokedRead,otherScope,unchanged:unchanged('other Work revoked')};});
 if(!ok4)throw Error('stop dependent scope steps after same project independent Work failed');
 const ok5=await record('B034-other-project-isolation','actual second project/Work group no previous sealed diff; project mismatch read rejects exact previous source',async()=>{await chooseWork(fixture.C);const noOld=await noOldDiff('B034-other-project-no-stale-diff');await clickRevealed(button('成果','.wy-bot-work-detail'));await expectText('暂无已提交真实成果');const scope={...fixture.A.scope,projectId:fixture.C.projectId,teamId:fixture.C.teamId,workId:fixture.C.workId};const wrong=await expectDenied({scope,ref:fixture.v1.artifact.ref},'known old exact artifact under different project/Work root',/归属不符|不属于|失效/);const noFallback=await app.evaluate('!document.querySelector("[data-testid=bot-artifact-diff]")');assert(noFallback);await shot('B034-P2-no-previous-original');return {noOld,wrong,noFallback,unchanged:unchanged('other project')};});
 if(!ok5)throw Error('stop dependent return after other project isolation failed');
 await record('B034-return-legal-V2','actual route back to original Work and legal current V2 exact sealed original SHA/bytes, no previous foreign or current worktree fallback',async()=>{await chooseWork(fixture.A);await noOldDiff('B034-return-A-no-foreign');await chooseArtifacts(fixture.A,fixture.v2);const current=await openDiff(fixture.A,fixture.v2,'B034-return-exact-current-V2');return {...current,unchanged:unchanged('legal V2 restored')};});
}catch(error){result.fatal={message:String(error),stack:error.stack};if(app)try{await shot('fatal');}catch{};save();}
finally{
 if(moved){try{assert(!existsSync(fixture.tree)&&existsSync(backup));renameSync(backup,fixture.tree);moved=false;result.emergencyPrivateRestore={restored:true,at:new Date().toISOString()};}catch(error){result.restoreError=String(error);}}
 if(app)try{await quit('normal isolated private Git history quit');}catch(error){result.quitFailure={message:String(error),stack:error.stack};save();}
 try{if(baseline){const post=immutableState();requireBase(post);result.postStateSHA=sha(Buffer.from(JSON.stringify(post)));result.finalUnchanged=JSON.stringify(post)===JSON.stringify(baseline);writeFileSync(join(out,'post-state.json'),JSON.stringify(post,null,2)+'\n',{mode:0o600});}}catch(error){result.postStateError=String(error);}
 result.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({out,steps:result.steps.map(s=>({id:s.id,state:s.state,message:s.message})),native:result.nativeOperations.map(x=>x.state),fatal:result.fatal,quits:result.exits.map(x=>({label:x.label,exit:x.exit,requestError:x.requestError,rendererErrors:x.rendererErrors})),finalUnchanged:result.finalUnchanged},null,2));if(result.fatal||result.steps.some(s=>s.state!=='observed-pass')||result.quitFailure||result.restoreError||!result.finalUnchanged)process.exitCode=1;
}
