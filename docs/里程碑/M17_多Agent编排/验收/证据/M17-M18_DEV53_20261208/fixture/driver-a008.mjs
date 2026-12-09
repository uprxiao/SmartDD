import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Only this exact new A008 offline isolated fixture. No supplier, native or external task.
const root=realpathSync(dirname(process.argv[1])),common=realpathSync(join(root,'..'));
assert(/^\/private\/tmp\/willyou-bot-development\.[^/]+\/DEV53-A008-offline\.[A-Za-z0-9]+$/.test(root));
assert.equal(root,'/private/tmp/willyou-bot-development.g3HVpS/DEV53-A008-offline.nHIoHs');
assert.equal(process.env.A008_OFFLINE_UI_APPROVED,'DEV49-A008-private-no-provider');
const allowedEnv=new Set(['PATH','HOME','TMPDIR','LANG','TZ','A008_OFFLINE_UI_APPROVED','__CF_USER_TEXT_ENCODING']);
assert.deepEqual(Object.keys(process.env).filter(k=>!allowedEnv.has(k)),[],'Require exact env -i; never inherit account credentials');
assert.equal(typeof WebSocket,'function');assert.equal(typeof fetch,'function');
const outputName=process.argv[2],receiptName='package-input.json',mode='a008-offline';
assert(/^[A-Za-z0-9_-]{1,100}$/.test(outputName));
const receiptPath=join(root,receiptName),packageInput=JSON.parse(readFileSync(receiptPath,'utf8'));
assert.equal(packageInput.releaseName,'DEV49-release');assert.equal(packageInput.sourceName,'DEV49-source');
const pack=realpathSync(join(common,packageInput.sourceName)),executable=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/MacOS/WillYou')),
  asar=realpathSync(join(common,packageInput.releaseName,'mac-arm64/WillYou.app/Contents/Resources/app.asar')),
  manifest=realpathSync(join(common,packageInput.sourceName+'-manifest.json'));
const out=join(root,outputName),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert(!existsSync(out)&&out.startsWith(root+'/')&&pack.startsWith(common+'/')&&executable.startsWith(common+'/')&&asar.startsWith(common+'/'));
assert.equal(sha(readFileSync(asar)),packageInput.asarSHA256);assert.equal(sha(readFileSync(manifest)),packageInput.manifestSHA256);assert.equal(sha(readFileSync(executable)),packageInput.executableSHA256);
if(packageInput.nativeFilesSHA)assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-files'))),packageInput.nativeFilesSHA);
if(packageInput.nativeProcessIdentitySHA)assert.equal(sha(readFileSync(join(dirname(asar),'native/willyou-process-identity'))),packageInput.nativeProcessIdentitySHA);
const f=JSON.parse(readFileSync(join(root,'fixture-result.json'),'utf8')),fixtureExecution=JSON.parse(readFileSync(join(root,'fixture-execution.json'),'utf8'));
assert.equal(fixtureExecution.exit,0);assert.equal(sha(readFileSync(join(root,'fixture-result.json'))),fixtureExecution.dataResultSHA);
const seedData=realpathSync(join(root,'userData')),seedHome=realpathSync(join(root,'actual-ui-home')),dbFile=join(seedData,'smartdd.db');
assert.equal(seedData,f.physicalData);const dirIdentity=statSync(seedData,{bigint:true}),dbIdentity=statSync(dbFile,{bigint:true});
assert.deepEqual({dev:String(dirIdentity.dev),ino:String(dirIdentity.ino)},f.dataIdentity);assert.deepEqual({device:String(dbIdentity.dev),inode:String(dbIdentity.ino)},fixtureExecution.databaseIdentity);
assert.equal(fixtureExecution.safeToBoot,true);assert.equal(fixtureExecution.sourceManifestSHA,packageInput.manifestSHA256);assert(fixtureExecution.all343BeforeAfterEqual);assert.equal(sha(readFileSync(dbFile)),fixtureExecution.closedDbSHA);
assert.equal(process.env.HOME,seedHome);assert.equal(process.env.TMPDIR?.replace(/\/$/,''),realpathSync(readFileSync(join(root,'short-tmp.txt'),'utf8').trim()));assert.deepEqual(readdirSync(seedHome),[]);
assert(!['-wal','-shm','-journal'].some(s=>existsSync(dbFile+s)));const n=f.countBaseline;for(const k of ['activeNative','openAgentTurns','secrets','attempts','nonTerminalWorkRuns','pendingNodesInNonterminalRun','delegations','admissions','budgetOperations','queueRows'])assert.equal(n[k],0);
assert(f.actorPreconditions.every(r=>r.terminal));assert.equal(f.noProviderOrNativeExecution,true);assert(fixtureExecution.additionalZero.ai_providers===0&&fixtureExecution.additionalZero.bot_native_profile_probes===0);
assert(fixtureExecution.remainingPrepared.every(v=>v.expires_at>Date.now()+10*60*1000),'Original preparations near expiration; use new isolated precondition, never rewrite clocks');
if(outputName==='--plan'){console.log(JSON.stringify({planOnly:true,appStarted:false,noNative:true,noProvider:true,physicalData:seedData,packageInput:packageInput,closedDbSHA:fixtureExecution.closedDbSHA,remainingPrepared:fixtureExecution.remainingPrepared,counts:n,guard:'exact env, package source, private root/data identity/hash, no runnable history or sidecar'},null,2));process.exit(0);}
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const result={schema:1,kind:'Actual packaged M17 A008 isolated configuration-drift UI/E; controlled original history, no live qualification, physical business actions or supplier',mode,startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),manifestSHA256:sha(readFileSync(manifest)),packageInputPath:receiptPath,packageInputSHA:sha(readFileSync(receiptPath)),physicalRoot:seedData,physicalDbIdentity:fixtureExecution.databaseIdentity,initialDbSHA:sha(readFileSync(dbFile)),steps:[],launches:[],exits:[],inputs:[],diagnostics:[]};
let app,instance=0,userData,ownedTarget=null,ownedStart=null;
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
      return {found:true,clickable:visible&&!el.matches(':disabled'),x,y,hover:!visible,count:els.length,text:text(el).slice(0,250),value:el.value,checked:el.checked,tag:el.tagName};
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
      assert.equal(last.count,1,'Exact control must be unique');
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
async function until(fn,expected,label){
  let value;const start=Date.now();do{value=await fn();if(expected(value))return value;await pause(100);}while(Date.now()-start<10000);
  throw Error('actual state timeout '+label+': '+JSON.stringify(value));
}
async function wait(spec,ms=12_000){await app.waitFor('('+expression(locate,spec)+').found===true',ms);}
async function expectText(text){await app.waitFor('document.body.innerText.includes('+JSON.stringify(text)+')',12_000);}
async function shot(name){await app.screenshot(join(out,name+'.png'));}
const sql=(statement)=>{const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',join(userData,'smartdd.db'),statement],{encoding:'utf8',timeout:10000}).trim();return raw?JSON.parse(raw):[];};
async function boot(label,data,home){
  instance++;userData=data;mkdirSync(data,{recursive:true,mode:0o700});mkdirSync(home,{recursive:true,mode:0o700});
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  ownedTarget=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(ownedTarget.type,'page');assert(ownedTarget.url.startsWith('file:')&&ownedTarget.url.includes('/'+packageInput.releaseName+'/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));ownedStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();const isolated=await app.mainEvaluate("({home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:process.env.SMARTDD_USER_DATA})",{label:'private-isolated-env',synchronous:true});assert.deepEqual(isolated,{home,cliHome:home,data});result.launches.push({label,info,isolated,sourceTarget:ownedTarget,os:ownedStart,observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
}
async function quit(label){
  if(!app)return;
  const current=app,identity=userData;
  const statuses=(await current.invoke('agentTasks.list')).map(t=>({taskId:t.taskId,status:t.status}));result.quitPreflights??=[];result.quitPreflights.push({label,statuses});save();
  if(statuses.some(t=>['working','waiting'].includes(t.status))){result.exits.push({label,requestError:'Native active-task confirmation would be required; not attempted',exit:null});await current.close();app=undefined;save();throw Error('Normal exit prerequisite absent');}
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

const cases=Object.fromEntries(f.cases.map(c=>[c.label,c])),projects=Object.fromEntries(f.projects.map(p=>[p.label,p]));
const A=cases.A,B=cases.B,C=cases.C,P1=projects.P1,P2=projects.P2;
const countQueries={workRuns:'SELECT count(*) n FROM bot_work_runs',nonTerminalWorkRuns:'SELECT count(*) n FROM bot_work_runs WHERE ended_at IS NULL',pendingNodesInNonterminalRun:"SELECT count(*) n FROM bot_plan_nodes n JOIN bot_work_runs r ON r.id=n.work_run_id WHERE r.ended_at IS NULL AND n.state='pending'",
 allAgentTasks:'SELECT count(*) n FROM agent_tasks',allCapabilityRuns:'SELECT count(*) n FROM capability_runs',activeNative:'SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',openAgentTurns:"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",
 attempts:'SELECT count(*) n FROM bot_execution_attempts',delegations:'SELECT count(*) n FROM agent_delegations',admissions:'SELECT count(*) n FROM bot_admissions',budgetOperations:'SELECT count(*) n FROM bot_budget_operations',queueRows:'SELECT count(*) n FROM agent_directory_queue',secrets:'SELECT count(*) n FROM app_secrets',profileCount:'SELECT count(*) n FROM ai_profiles',prepRows:'SELECT count(*) n FROM bot_launch_preparations',allWorks:'SELECT count(*) n FROM bot_works',planNodes:'SELECT count(*) n FROM bot_plan_nodes'};
const extraQueries={ai_providers:'SELECT count(*) n FROM ai_providers',bot_native_profile_probes:'SELECT count(*) n FROM bot_native_profile_probes',application_secret_changes:'SELECT count(*) n FROM application_secret_changes'};
const queryCounts=queries=>Object.fromEntries(Object.entries(queries).map(([k,q])=>[k,sql(q)[0].n]));
function count0(){
 const actual=queryCounts(countQueries),extras=queryCounts(extraQueries);
 assert.deepEqual(actual,f.countBaseline);assert.deepEqual(extras,fixtureExecution.additionalZero);return {...actual,...extras};
}
const quote=text=>"'"+String(text).replaceAll("'","''")+"'";
const teamScope=p=>({projectId:p.projectId,teamId:p.teamId});
const teamOf=p=>app.invoke('botTeams.team',teamScope(p));
const memberOf=(t,id)=>{const m=t.members.find(x=>x.id===id);assert(m);return m;};
const historyOf=c=>app.invoke('botWorks.launchHistory',c.scope);
const receiptOf=(c,key)=>app.invoke('botWorks.launchReceipt',{...c.scope,clientRequestId:key});
const memberHistory=(p,id)=>app.invoke('botTeams.memberHistory',{...teamScope(p),instanceId:id});
const planOf=c=>app.invoke('botPlans.current',{projectId:c.scope.projectId,teamId:c.scope.teamId,workId:c.workId});
const rowOf=id=>sql('SELECT id,work_id,expected_config_digest,candidate_digest,candidate_json,input_json,checks_json,receipt_id,state,reject_reason,work_run_id FROM bot_launch_preparations WHERE id='+quote(id))[0];
const baselineRow=id=>f.inputFacts.find(x=>x.prepareId===id).row;
const snapshotRows=()=>sql('SELECT id,work_run_id,team_id,digest,execution_digest,snapshot_json FROM bot_team_execution_snapshots ORDER BY id');
const originalCandidate=id=>JSON.parse(baselineRow(id).candidate_json);
function immutableOriginal(c,h){
 const baseline=baselineRow(h.prepareId),actual=rowOf(h.prepareId);assert.equal(actual.work_id,c.workId);
 for(const k of ['id','expected_config_digest','candidate_digest','candidate_json','input_json','checks_json'])assert.deepEqual(actual[k],baseline[k],'Original candidate/intent/checks changed '+k);
 return {prepareId:h.prepareId,workId:c.workId,expectedConfigDigest:actual.expected_config_digest,candidateDigest:actual.candidate_digest,candidateSHA256:sha(actual.candidate_json),checksSHA256:sha(actual.checks_json),inputSHA256:sha(actual.input_json),state:actual.state,rejectReason:actual.reject_reason,receiptId:actual.receipt_id,run:actual.work_run_id};
}
function stable(old,current){for(const k of ['prepareId','clientRequestId','origin','workId','intentDigest','expectedConfigDigest','requirementRevisionId','plan','checks','preparedAt','expiresAt'])assert.deepEqual(current[k],old[k],k);}
function memberVersionsOnly(before,after,id,field,value){
 assert.equal(after.id,before.id);assert.equal(after.projectId,before.projectId);assert.equal(after.state,before.state);assert.equal(after.configRevision,before.configRevision+1);assert.deepEqual(after.ruleRevision,before.ruleRevision);
 assert.deepEqual(after.members.map(m=>m.id),before.members.map(m=>m.id));
 const a=memberOf(before,id),b=memberOf(after,id);
 assert.notEqual(b.revision.id,a.revision.id);assert.equal(b.revision.number,a.revision.number+1);
 assert.equal(b.state,a.state);assert.equal(b.sourceVersion,a.sourceVersion);assert.deepEqual(b.revision.review,a.revision.review);
 const changed=Object.keys(a.revision.config).filter(k=>JSON.stringify(a.revision.config[k])!==JSON.stringify(b.revision.config[k])).sort();
 assert.deepEqual(changed,[field]);assert.equal(b.revision.config[field],value);
 for(const m of before.members)if(m.id!==id){const next=memberOf(after,m.id);assert.deepEqual(next.revision,m.revision);assert.equal(next.state,m.state);}
 return {memberId:id,oldRevision:a.revision.id,newRevision:b.revision.id,oldNumber:a.revision.number,newNumber:b.revision.number,changedFields:changed,oldValue:a.revision.config[field],newValue:b.revision.config[field],oldExecutionDigest:before.executionDigest,newExecutionDigest:after.executionDigest};
}
const compactTeam=t=>({projectId:t.projectId,teamId:t.id,executionDigest:t.executionDigest,configRevision:t.configRevision,members:t.members.map(m=>({id:m.id,revision:m.revision.id,n:m.revision.number,name:m.revision.config.name,state:m.state}))});
const cardExpr=()=>app.evaluate(expression(function(){const el=[...document.querySelectorAll('.wy-bot-card')].find(p=>p.querySelector('h3')?.textContent==='启动前核验');if(!el)return null;
 return {text:el.innerText,ids:[...el.querySelectorAll('small[title]')].map(e=>e.title),buttons:[...el.querySelectorAll('button')].map(b=>({text:b.innerText.trim(),disabled:b.disabled})),options:[...el.querySelectorAll('label select')].filter(s=>(s.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()==='启动请求记录').flatMap(s=>[...s.options].map(o=>({value:o.value,label:o.textContent})))};
}));
const available=card=>card.buttons.filter(x=>!x.disabled).map(x=>x.text);
async function assertDisplayed(h){
 const shown=await until(cardExpr,v=>!!v&&v.text.includes('原请求 '+h.clientRequestId.slice(0,10))&&(!h.receipt||v.text.includes('原终结回执 '+h.receipt.id.slice(0,12))), 'exact original '+h.prepareId);
 assert(shown.ids.includes(h.clientRequestId));if(h.receipt){assert(shown.ids.includes(h.receipt.id));assert(shown.text.includes(' · '+(h.receipt.reason??h.receipt.state)));}
 return shown;
}
const rowForProject=p=>'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(p.projectId)+']';
const groupTab=name=>by('nav[aria-label="团队工作四页签"] button[role=tab]',name);
async function openWork(c){
 const p=f.projects.find(p=>p.projectId===c.scope.projectId);assert(p);
 await click(by('[data-testid=nav-home]'));await wait(by(rowForProject(p)));await click(by(rowForProject(p)+' [data-testid=sidebar-project-team]'));
 await wait(by('[data-testid=bot-group]'));await expectText(p.teamName);await click(by('.wy-bot-work-list button',c.title,{prefix:true}));await wait(by('.wy-bot-work-detail h2',c.title));await click(groupTab('计划'));await expectText('当前计划');
}
async function goMember(p,before,id){
 const member=memberOf(before,id);
 await click(by('[data-testid=nav-home]'));await wait(by(rowForProject(p)));await click(by(rowForProject(p)+' [data-testid=sidebar-project-more]'));
 await wait(by('[data-testid=project-detail-popup]'));await click(by('[data-testid=sidebar-project-bots]'));
 await wait(by('[data-testid=project-bots]'));await wait(by('[data-testid=project-bots] h2',p.teamName));
 await click(by('nav[aria-label="团队管理"] button[role=tab]','管理团队'));
 const row=by('.wy-bot-member-grid button[aria-label='+JSON.stringify(member.revision.config.name+' · '+id)+']');
 await wait(row);await click(row);await wait(by('.wy-bot-member-detail h2',member.revision.config.name));
 // The ID-bearing link is selected, never use a same-name instance.
 const exact=await app.evaluate(expression(function(spec){const el=document.querySelector(spec.selector);return el?.getAttribute('data-active')==='true';},row));assert(exact);
}
async function editorInput(spec,value,oldValue){
 await click(spec);await assertOwned();
 const active=await app.evaluate(expression(function(s){const el=document.activeElement;return !!el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA')&&el.matches(s.selector)&&(s.label===undefined||(el.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===s.label);},spec));
 assert(active,'real input did not focus');
 assert.equal((await app.evaluate(expression(locate,spec))).value,oldValue);
 const selection=()=>app.evaluate('({len:document.activeElement.value.length,start:document.activeElement.selectionStart,end:document.activeElement.selectionEnd})');
 await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,commands:['selectAll']});
 await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0});
 let selected=await selection();
 if(selected.start!==0||selected.end!==selected.len){
  await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36,commands:['moveToBeginningOfDocument']});
  await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:8,key:'End',code:'End',windowsVirtualKeyCode:35,commands:['moveToEndOfDocumentAndModifySelection']});
  await assertOwned();await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:8,key:'End',code:'End',windowsVirtualKeyCode:35});selected=await selection();
 }
 assert.equal(selected.start,0);assert.equal(selected.end,selected.len);
 await assertOwned();result.inputs.push({instance,kind:'text',spec,value,target:ownedTarget.targetId});await app.cdp('Input.insertText',{text:value});
 await until(()=>app.evaluate(expression(locate,spec)),v=>v.value===value,'real edited field');
}
async function edit(p,id,fieldName,value){
 const before=await teamOf(p);await goMember(p,before,id);
 const member=memberOf(before,id);
 const tab=fieldName==='name'?'基本信息':'身份与职责',label=fieldName==='name'?'名称':'SOUL.md · 身份与专业原则';
 await click(by('nav[aria-label="Bot 配置"] button[role=tab]',tab));
 const spec=field(label,fieldName==='name'?'input':'textarea','.wy-bot-member-detail .wy-bot-editor');
 await wait(spec);await editorInput(spec,value,member.revision.config[fieldName]);
 await shot((p.label==='P2'?'P2':fieldName==='name'?'A':'B')+'-typed-real-editor');
 await click(button('保存版本','.wy-bot-member-detail .wy-bot-editor'));
 const actual=await until(()=>teamOf(p),t=>memberOf(t,id).revision.config[fieldName]===value,'real persisted member change');
 const editFact=memberVersionsOnly(before,actual,id,fieldName,value);
 await wait(by('.wy-bot-member-detail h2',memberOf(actual,id).revision.config.name));
 await until(()=>app.evaluate(expression(locate,field('名称','input','.wy-bot-member-detail .wy-bot-editor'))),v=>v.found||fieldName==='soul','reconciled member form');
 const hist=await memberHistory(p,id);assert(hist.some(v=>v.id===member.revision.id));assert(hist.some(v=>v.id===memberOf(actual,id).revision.id));
 await shot((p.label==='P2'?'P2':fieldName==='name'?'A':'B')+'-saved-real-member');
 return {actual,editFact,history:hist.map(v=>({id:v.id,number:v.number,savedAt:v.savedAt}))};
}
async function assertPrepared(c){
 const h0=c.history[0],actual=await receiptOf(c,h0.clientRequestId);
 stable(h0,actual);assert.equal(actual.state,'prepared');assert.equal(actual.run,null);assert.equal(actual.receipt,null);assert.equal((await historyOf(c)).length,1);
 const row=immutableOriginal(c,h0);assert.equal(row.state,'prepared');return actual;
}
async function applicationAccept(c,expectedReason){
 await openWork(c);const before=await assertPrepared(c),shown=await assertDisplayed(before);assert(available(shown).includes('确认启动'));
 await shot(c.label+'-original-prepared-exact-key');
 await click(button('确认启动','.wy-bot-card'));
 const after=await until(()=>receiptOf(c,before.clientRequestId),v=>v&&v.state!=='prepared','original actual terminal launch receipt');
 stable(before,after);assert.equal(after.state,'rejected');assert.equal(after.run,null);assert.equal(after.receipt.workRunId,null);assert.equal(after.receipt.reason,expectedReason);
 assert.equal((await historyOf(c)).length,1);
 const terminal=await assertDisplayed(after);assert(available(terminal).includes('按原拒绝收据重新预检'),'new recheck available only from known rejected receipt');assert(!available(terminal).includes('确认启动'));
 const original=immutableOriginal(c,before);assert.equal(original.receiptId,after.receipt.id);assert.equal(original.rejectReason,expectedReason);assert.equal(original.run,null);
 assert.equal(sql('SELECT count(*) n FROM bot_work_runs WHERE work_id='+quote(c.workId))[0].n,0);
 const goal=after.settlementChecks.find(c=>c.key==='goal-and-plan');assert(goal);assert.equal(after.checks.find(c=>c.key==='goal-and-plan').state,'verified');
 if(expectedReason==='preflight-blocked'){assert.equal(goal.state,'verified','Pure presentation must not invalidate plan');assert(after.settlementChecks.some(x=>x.key!=='goal-and-plan'&&x.state==='blocked'));}
 else{assert.equal(goal.state,'blocked');assert(goal.actual.includes('漂移'));}
 await shot(c.label+'-real-terminal-'+expectedReason);
 const afterCounts=count0();return {before,after,terminal,goal,immutableOriginal:original,counts:afterCounts};
}
async function assertOldHistoryUnchanged(){
 const historical=await historyOf(C);assert.deepEqual(historical,C.history);
 for(const r of C.history){const actual=await receiptOf(C,r.clientRequestId);assert.deepEqual(actual,r);const fact=immutableOriginal(C,r),baseline=baselineRow(r.prepareId);assert.equal(fact.receiptId,baseline.receipt_id);assert.equal(fact.rejectReason,baseline.reject_reason);assert.equal(fact.state,baseline.state);}
 assert.deepEqual(snapshotRows(),f.controlledC.originalSnapshots);
 return {originalHistory:historical,frozenSnapshotRows: snapshotRows().map(x=>({id:x.id,workRunId:x.work_run_id,executionDigest:x.execution_digest,digest:x.digest,snapshotByteSHA256:sha(x.snapshot_json)}))};
}
let p1Initial,p2Initial,aResult,bResult,afterAName,afterP2,afterB;
async function initialSafety(){
 const all=count0();p1Initial=await teamOf(P1);p2Initial=await teamOf(P2);
 assert.deepEqual(compactTeam(p1Initial),compactTeam(P1.initialTeam));assert.deepEqual(compactTeam(p2Initial),compactTeam(P2.initialTeam));
 const a=await assertPrepared(A),b=await assertPrepared(B);assert.notEqual(a.clientRequestId,b.clientRequestId);
 const old=await assertOldHistoryUnchanged();
 const actualF=await app.invoke('botWorks.frozenMembers',C.scope);assert.deepEqual(actualF,f.controlledC.frozen);
 const plan=await planOf(B);assert.equal(plan.candidate.id,B.plan.id);assert.equal(plan.candidate.digest,B.plan.digest);assert(!JSON.stringify(plan.candidate.document).includes(B.unusedMemberId));assert.equal(B.unusedMemberId,P1.spareId);assert.notEqual(B.unusedMemberId,f.expectedEdits.A.memberId);
 return {counts:all,p1:compactTeam(p1Initial),p2:compactTeam(p2Initial),a,b,old,frozen:actualF,unusedNotReferenced:B.unusedMemberId};
}
async function presentationAndUnrelated(){
 const e=f.expectedEdits.A,other=f.expectedEdits.unrelated;
 const changedA=await edit(P1,e.memberId,'name',e.newName);afterAName=changedA.actual;assert.equal(afterAName.executionDigest,p1Initial.executionDigest,'Presentation-only name must not drift');
 assert.deepEqual(compactTeam(await teamOf(P2)),compactTeam(p2Initial));await assertPrepared(A);await assertPrepared(B);
 const changedP2=await edit(P2,other.memberId,'soul',other.newSoul);afterP2=changedP2.actual;assert.notEqual(afterP2.executionDigest,p2Initial.executionDigest);
 assert.deepEqual(compactTeam(await teamOf(P1)),compactTeam(afterAName));assert.equal(originalCandidate(A.history[0].prepareId).team.executionDigest,afterAName.executionDigest);
 const a=await assertPrepared(A);const b=await assertPrepared(B);const old=await assertOldHistoryUnchanged();
 return {presentationEdit:changedA.editFact,presentationHistory:changedA.history,unrelatedEdit:changedP2.editFact,unrelatedHistory:changedP2.history,actualP1:compactTeam(await teamOf(P1)),actualP2:compactTeam(afterP2),a,b,old,counts:count0(),boundary:'Name only; native avatar picker not opened. Independent P2 SOUL changed only its own execution digest.'};
}
async function aAccept(){
 const c=await applicationAccept(A,'preflight-blocked');aResult=c;assert.equal((await teamOf(P1)).executionDigest,p1Initial.executionDigest);await assertPrepared(B);await assertOldHistoryUnchanged();return {...c,boundary:'Actual authority remained blocked by unqualified profile/access; original config/plan not drifted. Not successful supplier acceptance.'};
}
async function unusedExecutionEdit(){
 assert(aResult&&aResult.after.receipt.reason==='preflight-blocked');
 const e=f.expectedEdits.B,before=await teamOf(P1);assert.equal(before.executionDigest,p1Initial.executionDigest);assert.notEqual(e.memberId,f.expectedEdits.A.memberId);
 const plan=await planOf(B);assert.equal(plan.candidate.id,B.plan.id);assert.equal(plan.candidate.digest,B.plan.digest);assert(!JSON.stringify(plan.candidate.document).includes(e.memberId));
 const p=await assertPrepared(B);
 const changed=await edit(P1,e.memberId,'soul',e.newSoul);afterB=changed.actual;assert.notEqual(afterB.executionDigest,before.executionDigest);
 assert.deepEqual(compactTeam(await teamOf(P2)),compactTeam(afterP2));const actualA=await receiptOf(A,aResult.after.clientRequestId);assert.deepEqual(actualA,aResult.after);
 const b=await assertPrepared(B);assert.equal(b.prepareId,p.prepareId);
 const old=await assertOldHistoryUnchanged();return {edit:changed.editFact,history:changed.history,unusedNotReferenced:e.memberId,actualTeam:compactTeam(afterB),originalPlan:{id:plan.candidate.id,digest:plan.candidate.digest},b,old,counts:count0()};
}
async function bAccept(){
 const c=await applicationAccept(B,'configuration-drift');bResult=c;
 assert.deepEqual(await receiptOf(A,aResult.after.clientRequestId),aResult.after);await assertOldHistoryUnchanged();return {...c,boundary:'Only the previously unused P1 member execution SOUL changed. No native qualification relaxation, no new key or WorkRun.'};
}
async function frozenOld(){
 const old=await assertOldHistoryUnchanged();await openWork(C);
 const current=await assertDisplayed(C.history[0]);assert.equal(C.history[0].run.state,'cancelled');
 for(const n of ['确认启动','撤回准备','运行启动预检','按原拒绝收据重新预检'])assert(!available(current).includes(n));
 assert(current.options.some(o=>o.value===C.history[1].clientRequestId),'Original prior rejected request remains available as history');
 await shot('C-actual-original-terminal-launch-history');
 await click(groupTab('成员'));const frozen=await app.invoke('botWorks.frozenMembers',C.scope);assert.deepEqual(frozen,f.controlledC.frozen);
 const pane=await until(()=>app.evaluate(expression(function(){const el=[...document.querySelectorAll('.wy-bot-work-pane')].find(e=>e.querySelector('h3')?.innerText==='成员与实际资源');if(!el)return null;return {text:el.innerText,ids:[...el.querySelectorAll('small[title]')].map(x=>x.title),names:[...el.querySelectorAll('.wy-bot-card b')].map(x=>x.innerText),noOccupancy:[...el.querySelectorAll('.wy-bot-card')].filter(x=>x.innerText.includes('无已登记占用')).length};})),x=>x&&x.text.includes('原 Work 冻结团队 R'+frozen.configRevision+' · '+frozen.snapshotDigest.slice(0,12))&&x.ids.length===frozen.members.length,'actual frozen all-team display');
 assert.equal(pane.noOccupancy,3);assert.deepEqual(pane.ids,[...frozen.members].map(m=>m.id));assert.deepEqual(pane.names,frozen.members.map(m=>m.name));
 assert(pane.ids.includes(P1.spareId));assert(pane.names.includes(memberOf(p1Initial,P1.workerId).revision.config.name));assert(!pane.names.includes(f.expectedEdits.A.newName));
 const live=await teamOf(P1);assert.notEqual(live.executionDigest,frozen.executionDigest);assert.notEqual(memberOf(live,P1.spareId).revision.id,frozen.members.find(x=>x.id===P1.spareId).revisionId);
 await shot('C-actual-frozen-all-three-members');
 return {old,current,actualPane:pane,frozen,live:compactTeam(live),counts:count0(),boundary:'Historical accepted C already cancelled during controlled setup, with zero issued work; older rejected row verified by read-only history API and displayed selector option, not native selection.'};
}

async function postObservation(){
 const a=immutableOriginal(A,A.history[0]),b=immutableOriginal(B,B.history[0]),old=C.history.map(row=>immutableOriginal(C,row));
 const snapshot=snapshotRows();assert.deepEqual(snapshot,f.controlledC.originalSnapshots);const counted=count0();
 const endRows=sql('SELECT id,work_id,state,ended_at,snapshot_id FROM bot_work_runs ORDER BY id');
 assert.equal(endRows.length,1);assert.equal(endRows[0].state,'cancelled');assert(endRows[0].ended_at!==null);
 return {a,b,old,snapshotDigest:snapshot[0].digest,counts:counted,runRows:endRows,dbSHA256:sha(readFileSync(dbFile)),noStillOpenSidecars:!['-wal','-shm','-journal'].some(s=>existsSync(dbFile+s))};
}
const phases=[
 ['0','Verify exact inert preconditions, zero live native/profile/provider',initialSafety],
 ['1','Real P1 display-only name and P2 unrelated SOUL edits',presentationAndUnrelated],
 ['2','Real A confirm original prepared; no drift, actual qualification blocked',aAccept],
 ['3','Real B unused member execution SOUL edit only',unusedExecutionEdit],
 ['4','Real B confirm original prepared; exact configuration-drift',bAccept],
 ['5','Real terminal C accepted history/frozen all-team display',frozenOld]
];
try{
 await boot('DEV49-a008-independent',seedData,seedHome);
 for(const [id,label,fn] of phases){if(!await record(id,label,fn))throw Error('Stop after original phase '+id+' failure; no dependent operation or retry');}
 result.bodyPassed=true;
}catch(error){result.failure=String(error);result.bodyPassed=false;process.exitCode=1;save();}
finally{
 try{if(app)await quit('original-private-normal-exit');}catch(error){result.cleanupFailure=String(error);process.exitCode=1;save();}
 try{if(userData){result.after=await postObservation();if(result.bodyPassed){assert.equal(result.after.a.rejectReason,'preflight-blocked');assert.equal(result.after.b.rejectReason,'configuration-drift');assert(result.after.noStillOpenSidecars);}}}catch(error){result.postFailure=String(error);process.exitCode=1;}
 result.finishedAt=new Date().toISOString();result.completeLocalE=result.bodyPassed&&!!result.after&&!result.cleanupFailure&&!result.postFailure;result.boundary='Only actual UI actions and original stored diagnostics for this inert private fixture; no provider qualification, successful new acceptance or task execution claimed.';save();if(!result.completeLocalE)process.exitCode=1;
}
