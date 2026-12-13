import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';
import {root,bundle,pins,approvedCli,codexBin,codexSha,hex,uuid,verifyPackage,cliString,fileSha,ownPrivate} from './guards.mjs';
import {verifyRetained,retainedRuntime,retainedUserData,retainedDatabase,retainedOwnerPath,retainedFixture,databaseSha,databaseIdentity} from './retained.mjs';
import {nodes,workTitle,knownControlPlan,checkActualPlan} from './scenario.mjs';
import {snapshot,queries,sealedArtifact,verifyCurrentVersions,verifyNaturalHandoff,classifySpontaneous} from './observe.mjs';
import {assertObservedExit,mayAskNormalQuit} from './authority-proof.mjs';
import {compareInProduct,historyDomChecks} from './history-ui.mjs';

assert.equal(dirname(realpathSync(fileURLToPath(import.meta.url))),root);
const [,,phase]=process.argv;
assert(process.argv.length===3&&['--offline','--cold-live'].includes(phase));
const sha=fileSha;
const {source,app:appPath,asar,exe:appExe,identity:processIdentity}=verifyPackage(bundle);
const build={branch:'feature/0.1.8',commit:pins.commit,asarSha256:pins.asar,mainSha256:pins.main,
  executableSha256:pins.executable,verificationSha256:pins.manifest};
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const group='[data-testid="bot-group"]',library='[data-testid="bot-library"]',projectBots='[data-testid="project-bots"]',navHome='[data-testid="nav-home"]';
const requirement='[data-testid="bot-requirement-card"]',planPane=group+' .wy-bot-work-pane';
const readMethods=new Set(['agentSupport.status','projects.list','projects.get','agentTasks.list','agentTasks.itemBody','agents.list',
 'botTeams.list','botTeams.team','botNativeProfile.status','botWorks.get','botWorks.list','botWorks.planningStatus','botWorks.launchHistory',
 'botPlans.current','botExecution.results','botExecution.deliveryReadiness','botExecution.gates','botExecution.artifactQuality']);
let userData,tmp,cache,dbFile,evidence,runtime,cli,home,dataIdentity;
let app,owner,target,switchPort,backgroundFocus=false,openElectron,pause;
let result;
const identity=p=>{const stat=statSync(p);return {device:stat.dev,inode:stat.ino};};
const nativeIdentity=pid=>JSON.parse(execFileSync(processIdentity,[String(pid)],{encoding:'utf8',timeout:4000}));
const one=(values,name)=>{assert.equal(values.length,1,name);return values[0];};
const quoteId=id=>{assert(uuid.test(id));return "'"+id+"'";};
const save=(name,value,flag='w')=>{
  assert(/^[a-z0-9-]+$/.test(name));ownPrivate(evidence,false);
  const path=join(evidence,name+'.json');
  if(existsSync(path))ownPrivate(path,true);
  writeFileSync(path,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag});
};
const keep=()=>save('owned-app-result',result);
function milestone(name,data){result.stage=name;result.steps.push({name,data});keep();console.log(name);}
const pieces={
  app:(targetId)=>{
    const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    const wc=E.webContents.fromDevToolsTargetId(targetId);
    const contains=view=>view instanceof E.WebContentsView&&view.webContents===wc||view.children.some(contains);
    return {pid:process.pid,exe:process.execPath,userData:E.app.getPath('userData'),home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,
      packaged:E.app.isPackaged,url:wc?.getURL(),argv:process.argv.filter(a=>a.startsWith('--remote-debugging-')),
      displays:E.screen.getAllDisplays().map(d=>d.bounds),windows:E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&contains(w.contentView))
      .map(w=>({visible:w.isVisible(),bounds:w.getBounds()}))};
  },
  active:(selector)=>{
    const field=document.activeElement;
    return (field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement)&&field.matches(selector)?field.value:null;
  },
  options:(selector,label)=>{
    const items=[...document.querySelectorAll(selector)].filter(node=>label===undefined||node.closest('label')?.querySelector(':scope > span')?.textContent===label);
    if(items.length!==1)return null;
    const select=items[0];
    return {value:select.value,focused:document.activeElement===select,options:[...select.options].map(option=>({value:option.value,text:option.text,disabled:option.disabled}))};
  },
  text:selector=>document.querySelector(selector)?.innerText??'',
  quit:expected=>{
    const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    if(!E.app.isPackaged||process.pid!==expected.pid||process.execPath!==expected.exe||
       E.app.getPath('userData')!==expected.userData||E.webContents.fromDevToolsTargetId(expected.target)?.getURL()!==expected.url)
      throw Error('Exact current App no longer matches the normal quit request');
    setTimeout(()=>E.app.quit(),200);
    return true;
  },
};
async function guard(){
  assert(app&&owner&&target);
  assert.equal(app.processId,owner.pid);
  assert.deepEqual(nativeIdentity(owner.pid),owner);
  assert.deepEqual(identity(dbFile),dataIdentity);
  const {targetInfo:picked}=await app.cdp('Target.getTargetInfo');
  assert.equal(picked.targetId,target); assert.equal(picked.type,'page');assert.equal(picked.url,trusted);
}
async function obs(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function input(name,payload){await guard();return app.cdp('Input.'+name,payload);}
async function inspect(name,...args){assert(readMethods.has(name),'Only allowlisted observation RPC');await guard();return app.invoke(name,...args);}
async function until(read,done,label,ms=12000,reject=()=>false){
  const end=Date.now()+ms;
  let latest;
  while(Date.now()<end){
    latest=await read();
    if(done(latest))return latest;
    if(reject(latest))throw Error(label+' ended with a blocking or terminal result; preserving original receipt.');
    await pause(120);
  }
  throw Error(label+' timed out; preserving original key without resending.');
}
async function text(selector,part){return until(()=>obs(pieces.text,selector),value=>value.includes(part),'text '+part);}
async function shot(name){
  await guard();
  const path=join(evidence,name+'.png');await app.screenshot(path);
  result.screens.push({path,sha256:sha(path)});keep();
}
async function click(spec){
  const first=await until(async()=>{
    const p=await obs(locate,spec);
    if(!p.clickable&&p.scroll)await input('dispatchMouseEvent',{type:'mouseWheel',x:p.scroll.x,y:p.scroll.y,deltaX:0,deltaY:p.scroll.delta});
    if(p.hover)await input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
    return p;
  },p=>p.clickable,'visible exact control '+JSON.stringify(spec));
  const picked=await stableHoverPoint({initial:first,measure:p=>obs(locate,spec,p),move:p=>input('dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y})});
  assertFinalStablePoint(picked,await obs(locate,spec,picked.point));
  const {x,y}=picked.point;
  for(const type of ['mousePressed','mouseReleased'])await input('dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  result.inputs.push({kind:'click',spec,x,y,pid:owner.pid});keep();
}
const button=(label,selector='button')=>click({selector,text:label});
const tab=(label,title)=>button(label,'[role="tablist"][aria-label='+JSON.stringify(title)+'] [role="tab"]');
const field=(label,tag)=>({selector:'.wy-bot-fields '+tag,label});
async function fill(spec,value){
  await click(spec);
  assert.equal(await obs(pieces.active,spec.selector),'');
  await input('insertText',{text:value});
  assert.equal(await obs(pieces.active,spec.selector),value);
  result.inputs.push({kind:'insertText',spec,characters:value.length,pid:owner.pid});keep();
}
async function pressTab(){
  const args={key:'Tab',code:'Tab',windowsVirtualKeyCode:9};
  await input('dispatchKeyEvent',{...args,type:'rawKeyDown'}); await input('dispatchKeyEvent',{...args,type:'keyUp'});
}
async function select({selector,label},targetValue){
  const read=()=>obs(pieces.options,selector,label);
  const prior=await until(read,v=>v?.options.some(o=>o.value===targetValue&&!o.disabled),'approved select option');
  if(prior.value===targetValue)return;
  for(let i=0;i<64&&!(await read())?.focused;i++)await pressTab();
  assert.equal((await read()).focused,true);
  const selected=prior.options.find(o=>o.value===targetValue);
  let prefix=selected.text;
  for(let n=1;n<=selected.text.length;n++){
    const s=selected.text.slice(0,n);
    if(prior.options.filter(o=>o.text.startsWith(s)).length===1){prefix=s;break;}
  }
  for(const character of Array.from(prefix))await input('dispatchKeyEvent',{type:'char',key:character,text:character});
  await until(read,v=>v?.value===targetValue,'same option selected through keyboard',4000);
  result.inputs.push({kind:'select',label,value:targetValue,pid:owner.pid});keep();await pressTab();
}
const row=id=>'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(id)+'] [data-testid="sidebar-project-team"]';
async function openProject(id){await click({selector:navHome});await click({selector:row(id)});}

async function launch(){
  app=await openElectron({userData,executable:appExe,cwd:source,inspectMain:true,env:{
    HOME:home,CFFIXED_USER_HOME:home,SMARTDD_CLI_HOME:cli,USERPROFILE:cli,TMPDIR:tmp,XDG_CACHE_HOME:cache,
    CODEX_HOME:join(cli,'codex-state'),ZDOTDIR:cli,PATH:'/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',
    DISABLE_AUTOUPDATER:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',
  }});
  owner=nativeIdentity(app.processId);
  assert.equal(realpathSync(dbFile),dbFile);
  dataIdentity=identity(retainedDatabase(dbFile));
  assert.deepEqual(dataIdentity,databaseIdentity);
  assert.notEqual(owner.pid,retained.previousOwner.pid);
  assert.notEqual(owner.startedAt,retained.previousOwner.startedAt);
  assert.equal(owner.state,'running');assert.equal(owner.pid,app.processId);
  target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
  const exact=await app.mainEvaluate(expression(pieces.app,target),{label:'i359-current-pack-owner',synchronous:true});
  assert.equal(exact.pid,owner.pid);
  assert.equal(realpathSync(exact.exe),appExe);
  assert.deepEqual([exact.home,exact.cli,exact.userData],[home,cli,userData]);
  assert(exact.packaged&&exact.url===trusted);
  assert.equal(exact.windows.length,1);
  const {visible,bounds}=exact.windows[0];
  assert(visible&&exact.displays.some(d=>bounds.x<d.x+d.width&&d.x<bounds.x+bounds.width&&bounds.y<d.y+d.height&&d.y<bounds.y+bounds.height));
  assert(exact.argv.includes('--remote-debugging-address=127.0.0.1'));
  switchPort=Number(exact.argv.find(value=>value.startsWith('--remote-debugging-port='))?.split('=')[1]);
  assert(Number.isSafeInteger(switchPort)&&switchPort>1024);
  result.owned={identity:owner,target,switchPort,exact,dataIdentity};
  await guard();
  await app.waitFor('Boolean(document.querySelector("[data-testid=nav-home]") && window.electronAPI)',15000);
  await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
  backgroundFocus=true;result.focusEmulated=true;
  milestone('owner-and-isolated-background-target-bound',{pid:owner.pid,target,switchPort});
}
async function portClosed(port){
  return new Promise((resolve,reject)=>{
    const socket=createConnection({host:'127.0.0.1',port});
    socket.setTimeout(1800,()=>{socket.destroy();reject(Error('debug loopback cleanup audit timed out'));});
    socket.on('connect',()=>{socket.destroy();reject(Error('Original debug loopback is still active'));});
    socket.on('error',error=>error.code==='ECONNREFUSED'?resolve(error.code):reject(error));
  });
}
async function closeOwner(allowedQueued=[]){
  if(!app)return;
  if(backgroundFocus&&owner&&target){
    try{await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});result.focusEmulated=false;}
    catch(error){result.focusRestoreError=String(error);}
  }
  if(!owner||!target){
    result.cleanup='exact owner needs coordinator review';
    keep();
    return;
  }
  try{
    await until(async()=>{
      await guard();
      const current=dbRead("SELECT turn_id,status,run_id,native_turn_id,started_at FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')");
      const active=dbRead("SELECT state,pid FROM capability_runs WHERE ended_at IS NULL");
      return {current,active};
    },({current,active})=>mayAskNormalQuit(current,active,allowedQueued), 'exact owned turns drained or proven original unissued',20000);
  }catch(error){
    result.cleanup='Cannot prove exact allowed queue; preserve owned App for coordinator repro.';result.cleanupReason=String(error);keep();return;
  }
  await guard();
  const busy=(await inspect('agentTasks.list')).filter(item=>['working','waiting'].includes(item.status));
  if(busy.length){
    result.cleanup='Actual isolated Agent work not safely idle; keep original App for coordinator review.';
    keep();
    return;
  }
  const active=Object.fromEntries(dbRead("SELECT DISTINCT pid,process_started_at FROM capability_runs WHERE ended_at IS NULL AND pid>1")
    .map(row=>[String(row.pid),row.process_started_at]));
  for(const [pid,birth] of Object.entries(active)){
    const observed=nativeIdentity(Number(pid));
    assert(observed.state==='stopped'||observed.state==='running'&&observed.startedAt===birth);
  }
  const listenerReport=execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(owner.pid),'-iTCP','-sTCP:LISTEN','-Fn'],{encoding:'utf8',timeout:5000});
  const listeners=[...new Set(listenerReport.split('\n').filter(line=>line.startsWith('n')).map(line=>{
    const match=/^n127[.]0[.]0[.]1:([0-9]+)$/.exec(line);
    assert(match,'Owned test App must listen only on exact loopback');
    return Number(match[1]);
  }))];
  assert(listeners.length>=2&&listeners.includes(switchPort));
  const expected={pid:owner.pid,exe:appExe,userData,target,url:trusted};
  const asked=await app.mainEvaluate(expression(pieces.quit,expected),
    {label:'i359-quit-only-bound-instance',synchronous:true,timeoutMs:2100});
  assert.equal(asked,true);
  const exit=await app.waitForExit(40000);
  result.originalChildExit=exit;keep();
  assert.deepEqual(exit,{pid:owner.pid,code:0,signal:null});
  const stopped=nativeIdentity(owner.pid);
  assert.equal(stopped.state,'stopped');
  const ports=Object.fromEntries(await Promise.all(listeners.map(async port=>[port,await portClosed(port)])));
  const stoppedNative=Object.entries(active).map(([pid,birth])=>({pid:Number(pid),birth,after:nativeIdentity(Number(pid))}));
  assert(stoppedNative.every(row=>row.after.state==='stopped'));
  result.cleanup={exit,stopped,port:ports[switchPort],ports,stoppedNative,quitAcknowledged:true,
    wal:existsSync(dbFile+'-wal'),shm:existsSync(dbFile+'-shm'),journal:existsSync(dbFile+'-journal')};
  (result.exits??=[]).push(result.cleanup);
  assertObservedExit(result.cleanup,owner.pid,switchPort);
  await app.close();app=undefined;keep();
}

function dbRead(sql,closed=false){
  assert.deepEqual(identity(retainedDatabase(dbFile)),dataIdentity);
  assert(!closed||['-wal','-shm','-journal'].every(x=>!existsSync(dbFile+x)));
  const file=closed?pathToFileURL(dbFile).href+'?mode=ro&immutable=1':dbFile;
  const json=execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 1800',file,sql],
    {encoding:'utf8',timeout:4000,maxBuffer:12*1024*1024,env:{PATH:'/usr/bin:/bin',LC_ALL:'C',HOME:root}});
  return json.trim()?JSON.parse(json):[];
}
function readSnapshot(bound,closed=false){
  return snapshot((key,params)=>dbRead(queries[key].replace('?',params.length?quoteId(params[0]):'?'),closed),bound);
}
function count(table){
  assert(['bot_works','bot_work_runs','bot_native_profile_probes','bot_execution_attempts'].includes(table));
  return dbRead('SELECT count(*) AS n FROM '+table)[0].n;
}
async function continueConfirmed(retained){
  const {scope:core,teamName,members,attachment,confirmationId,requirement:retainedRequirement,plan:retainedPlan,qualification}=retained;
  const {origin,...scope}=core;
  const get=()=>inspect('botWorks.get',core),history=()=>inspect('botWorks.launchHistory',core);
  const current=await get();
  assert.equal(current.id,scope.workId);
  assert.equal(current.state,'confirmed');
  assert.equal(current.run,null);
  assert.equal(current.requirement.id,retainedRequirement.id);
  assert.equal(current.requirement.digest,retainedRequirement.digest);
  assert.equal(current.confirmation.id,confirmationId);
  assert.deepEqual(current.requirement.attachments,[attachment]);
  const planning=await inspect('botPlans.current',scope);
  assert.equal(planning.latest.id,retainedPlan.id);
  const plan=planning.candidate;
  assert.equal(plan.state,'validated');
  assert.equal(plan.id,retainedPlan.id);
  assert.equal(plan.digest,retainedPlan.digest);
  assert.deepEqual(plan.source,retainedPlan.source);
  assert.deepEqual(plan.document,retainedPlan.document);
  assert(checkActualPlan(plan.document,knownControlPlan(members,current.requirement,attachment)));
  const team=await inspect('botTeams.team',{projectId:scope.projectId,teamId:scope.teamId});
  assert.equal(team.name,teamName);
  assert.equal(team.leadInstanceId,members.L);
  assert.equal(team.groupId,origin.groupId);
  assert.deepEqual(team.members.map(m=>m.id).sort(),Object.values(members).sort());
  assert.deepEqual(await history(),[]);
  assert.equal(count('bot_work_runs'),0);
  assert.equal(count('bot_execution_attempts'),0);
  const originalProfile=await inspect('botNativeProfile.status',qualification.model);
  assert.equal(originalProfile.state,'verified','current App must recheck the original authorized reader');
  assert.equal(originalProfile.requestId,qualification.id);
  assert.equal(originalProfile.proofDigest,qualification.digest);
  assert.deepEqual(dbRead('SELECT profile_id,host_contract,state,evidence_digest FROM bot_native_profile_probes WHERE request_id='+quoteId(qualification.id)+' AND invalidated_at IS NULL'),
    [{profile_id:qualification.model.profileId,host_contract:build.mainSha256,state:'verified',evidence_digest:qualification.digest}]);
  assert.equal(count('bot_native_profile_probes'),1);
  assert.equal((await inspect('botWorks.planningStatus',core)).taskId,retainedPlan.source.taskId);
  milestone('same-original-confirmation-and-valid-plan-cold-verified',{scope,confirmationId,requirementId:retainedRequirement.id,
    attachment,plan:{id:plan.id,digest:plan.digest,source:plan.source},oldPlanCount:retained.historicalPlans.length,qualificationId:qualification.id});

  await openProject(scope.projectId);
  const surface=await until(async()=>{
    if((await obs(pieces.text,group+' header h1')).includes(teamName))return 'group';
    if((await obs(pieces.text,projectBots+' h2')).includes(teamName))return 'management';
    return null;
  },Boolean,'original group surface');
  if(surface==='management')await button('打开团队群',projectBots+' button');
  await text(group+' header h1',teamName);
  await click({selector:group+' .wy-bot-work-list button strong',text:workTitle});
  await shot('cold-start-exact-original-confirmed-work');
  await button('运行启动预检',planPane+' button');
  const pre=await until(async()=>(await history())[0],v=>['prepared','rejected'].includes(v?.state),'same Work first actual launch preflight',60000);
  save('launch-original-preflight',pre,'wx');
  assert.equal(pre.state,'prepared',JSON.stringify(pre.checks));
  assert.deepEqual(pre.plan,{id:plan.id,digest:plan.digest});
  assert.equal(pre.requirementRevisionId,current.requirement.id);
  assert.equal(count('bot_execution_attempts'),0);
  await button('确认启动',planPane+' button');
  const accepted=await until(get,w=>w.run?.id,'real UI accepts the original single Work',45000);
  const receipt=one(await history(),'same actual launch receipt');
  for(const k of ['clientRequestId','prepareId','intentDigest'])assert.equal(pre[k],receipt[k]);
  assert.equal(receipt.state,'accepted');
  assert.equal(count('bot_work_runs'),1);
  const lead=one(dbRead('SELECT id,task_id,instance_id FROM bot_work_actor_bindings WHERE work_run_id='+quoteId(accepted.run.id)+
    " AND phase='accepted' AND node_key IS NULL AND state='active'"),'transferred manager');
  assert.deepEqual(lead,{id:retainedPlan.source.actorBindingId,task_id:retainedPlan.source.taskId,instance_id:members.L});
  const bound={...scope,runId:accepted.run.id,members,profileId:qualification.model.profileId,
    planId:plan.id,confirmationId,requirementId:current.requirement.id};
  save('same-work-accepted',{bound,receipt,lead},'wx');
  await shot('same-work-real-acceptance');return bound;
}

async function spontaneous(s){
  const rows=[];
  const {sha:bytesSha}=await import('./guards.mjs');
  for(const row of s.diagnostics.slice(-140)){
    if(!s.attempts.some(t=>t.node_key===nodes.B&&row.task_id===t.agent_task_id&&row.turn_id===t.agent_turn_id&&row.run_id===t.agent_run_id))continue;
    try{
      const chunks=[];
      for(let offset=0,step=0;step<8;step++){
        const page=await inspect('agentTasks.itemBody',row.task_id,row.item_id,offset,row.revision);
        assert.equal(page.revision,row.revision);
        assert(page.totalBytes<=768*1024);
        assert.equal(page.next,offset+Buffer.byteLength(page.chunk));assert(page.next>offset);
        chunks.push(page.chunk);offset=page.next;
        if(!page.done)continue;
        assert.equal(offset,page.totalBytes);
        const raw=chunks.join('');
        rows.push({row,body:JSON.parse(raw),bodyDigest:bytesSha(raw)});
        break;
      }
    }catch(error){save('diagnostic-body-read-skipped-'+row.item_id.toLowerCase(),{row,error:String(error.message)});}
  }
  return classifySpontaneous(s,rows);
}
async function watch(bound){
  const first=new Map();
  const remember=(key,v)=>{
    if(!v||first.has(key))return;
    const p=sealedArtifact(runtime,bound,v,p=>retainedOwnerPath(p,retainedRuntime,false));
    first.set(key,{id:v.id,file:p.identity,digest:p.digest});
    save('first-original-before-v2',[...first]);
  };
  let lastSignature='',progressTime=Date.now(),changes=0,a085=null,a026=null,cError=null,uiComplete=false;
  const hard=Date.now()+25*60*1000;
  while(Date.now()<hard&&Date.now()-progressTime<8*60*1000){
    await guard();
    const s=readSnapshot(bound);
    assert.equal(s.work.current_plan_revision_id,bound.planId);
    const aa=s.versions.filter(v=>v.node_key===nodes.A);
    const rv=s.versions.filter(v=>v.node_key===nodes.B);
    if(aa.length===1&&aa[0].current){
      remember('A1',aa[0]);remember('Z',s.versions.find(v=>v.node_key===nodes.Z&&v.current));
      if(rv.length===1)remember('B1',rv[0]);
    }
    const stamp=JSON.stringify([s.work.state,s.events.at(-1)?.seq,s.attempts.map(t=>[t.id,t.state,t.turn_status,t.admission_state]),s.versions.map(v=>v.id),
      s.receipts.length,s.results.map(r=>[r.id,r.state]),s.activity]);
    if(stamp!==lastSignature){
      lastSignature=stamp;progressTime=Date.now();changes++;
      save('last-actual-work-checkpoint',{observedAt:new Date().toISOString(),changes,snapshot:s},'w');
    }
    const completeAttempts=s.attempts.filter(t=>[nodes.A,nodes.B,nodes.Z].includes(t.node_key)&&t.turn_status==='completed'&&t.admission_state==='released');
    if(!a085&&aa.length===2&&rv.length===2&&completeAttempts.length===5){
      try{
        a085=verifyCurrentVersions(s,bound,v=>sealedArtifact(runtime,bound,v,p=>retainedOwnerPath(p,retainedRuntime,false)),first);
        save('a085-version-chain-original-physical-and-native',a085,'wx');
        try{
          await click({selector:group+' .wy-bot-work-list button strong',text:workTitle});
          const ui=await compareInProduct({click,button,select,until,obs,shot},a085);
          save('normal-product-exact-current-and-history-ui',ui,'wx');
          uiComplete=true;
        }catch(error){save('a085-ui-evidence-gap',{message:String(error.message)},'wx');}
      }catch(error){
        save('a085-evidence-gap',{message:String(error.message),actualObservedAt:new Date().toISOString()});
      }
    }
    if(!a026&&s.attempts.some(a=>a.node_key===nodes.C&&a.turn_status==='completed'&&a.admission_state==='released')){
      try{
        a026=verifyNaturalHandoff(s,bound,v=>sealedArtifact(runtime,bound,v,p=>retainedOwnerPath(p,retainedRuntime,false)));
        save('a026-natural-direct-transfer-and-exact-receipt',a026,'wx');
      }catch(error){
        cError=String(error.message);
        save('a026-evidence-gap',{message:cError,actualObservedAt:new Date().toISOString()});
      }
    }
    if(['delivered','failed','cancelled','blocked','unknown'].includes(s.work.state)&&!s.activity.activeTurns&&!s.activity.activeAdmissions)break;
    await pause(950);
  }
  await guard();
  const final=readSnapshot(bound);
  save('end-observed-original-work',final,'wx');
  if(a085){
    const natural=await spontaneous(final);
    save('native-contract-or-stale-denial-passive-observations',{actual:natural,actualOsWriteRefusalProven:false},'wx');
  }
  return {a085:a085!==null,uiComplete,a026:a026!==null,taskEnded:final.work.state,activity:final.activity,
    a026Gap:cError,a085FormalComplete:false,a026FormalComplete:false};
}

const retained=verifyRetained();
if(phase==='--offline'){
  const checks=await import('./controls.mjs');
  await checks.offline({retained,source,expressions:[locate,...historyDomChecks,pieces.app,pieces.quit,pieces.active,pieces.options,pieces.text]});
  process.exit(0);
}
assert(process.platform==='darwin'&&process.arch==='arm64');
process.umask(0o077);
const acceptedEnvironment=new Set(['PATH','LANG','LC_ALL','LC_CTYPE','TERM','PWD','SHLVL','_','__CF_USER_TEXT_ENCODING']);
for(const key of Object.keys(process.env))assert(acceptedEnvironment.has(key),'Pass only the documented clean environment');
delete process.env.__CF_USER_TEXT_ENCODING;
assert(!Object.hasOwn(process.env,'__CF_USER_TEXT_ENCODING'));
const mark=join(root,'cold-start-attempt.json');
assert(!existsSync(mark),'One attempt only; query preserved receipts on any failure');
assert.equal(nativeIdentity(retained.previousOwner.pid).state,'stopped','old exact owner must be exited');
cli=cliString(approvedCli);
home=cli;
runtime=retainedRuntime;
userData=retainedUserData;
dbFile=retainedDatabase();
const evidenceRoot=mkdtempSync(join(root,'cold-run.'));
({tmp,cache,evidence}=Object.fromEntries(['tmp','cache','evidence'].map(name=>[name,join(evidenceRoot,name)])));
for(const path of [tmp,cache,evidence])mkdirSync(path,{mode:0o700});
const fixture=retainedFixture();
result={scope:'same IE354 original Work cold resume of A085 and A026',build,runtime,
  sourceClosedSHA:databaseSha,fixture,inputs:[],steps:[],screens:[],startedAt:new Date().toISOString(),status:'running'};
writeFileSync(mark,JSON.stringify({runtime,evidenceRoot,build,sourceClosedSHA:databaseSha})+'\n',{flag:'wx',mode:0o600});
keep();
({openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href));
try{
  execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{timeout:60000});
  await launch();
  const bound=await continueConfirmed(retained);
  result.bound=bound;keep();
  result.outcomes=await watch(bound);
  result.status='observed';
}catch(error){
  result.status='stopped';result.error=String(error.message);process.exitCode=1;keep();
  if(app&&owner&&target)try{await shot('stopped-at-original-step');}catch{}
}finally{
  try{
    await closeOwner();
    if(result.cleanup?.exit?.code===0){
      const [integrity]=dbRead('PRAGMA quick_check',true);
      assert.equal(integrity.quick_check,'ok');
      const closed={build,runtime,userData,dbFile,databaseSha256:sha(dbFile),dataIdentity,cleanup:result.cleanup,
        fixtureUnchanged:retainedFixture(),bound:result.bound??null,activity:dbRead(queries.activity,true)[0]};
      assert.deepEqual(closed.fixtureUnchanged,fixture);
      save('actual-cold-normal-closure',closed,'wx');
      result.normalClosure=join(evidence,'actual-cold-normal-closure.json');
      result.normalClosureSha256=sha(result.normalClosure);
    }
  }catch(error){result.cleanupError=String(error.message);process.exitCode=1;}
  result.finishedAt=new Date().toISOString();keep();
}
