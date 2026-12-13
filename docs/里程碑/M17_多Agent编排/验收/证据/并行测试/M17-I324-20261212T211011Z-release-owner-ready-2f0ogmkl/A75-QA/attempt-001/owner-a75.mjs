import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,lstatSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';
import {root,bundle,pins,approvedCli,codexBin,codexSha,hex,uuid,verifyPackage,cliString,projectFromTag,physicalProject,fileSha,verifyEmptyUserData,ownPrivate,liveSpec,verifyProfilePair} from './guards.mjs';
import {newDraftMaterials,roleSettings} from './run-materials.mjs';
import {roles} from './scenario.mjs';
import {setupA045InGuardedOwner,adapterDomChecks} from './guarded-owner-adapter.mjs';
import {domChecks} from './ui-preparation.mjs';
import {assertActualPlan} from './plan-contract.mjs';
import {observeWork} from './observe-live.mjs';
import {snapshotQueries} from './snapshot.mjs';

assert.equal(dirname(realpathSync(fileURLToPath(import.meta.url))),root);
const [, , phase, descriptor]=process.argv;
assert((phase==='--offline'&&process.argv.length===3)||(phase==='--live'&&process.argv.length===4));
const sha=fileSha;
const packageFiles=verifyPackage(bundle);
const {source,app:appPath,asar,exe:appExe,identity:processIdentity}=packageFiles;
const build={branch:'feature/0.1.8',commit:pins.commit,asarSha256:pins.asar,mainSha256:pins.main,executableSha256:pins.executable,verificationSha256:pins.manifest};
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const group='[data-testid="bot-group"]',library='[data-testid="bot-library"]',projectBots='[data-testid="project-bots"]',navHome='[data-testid="nav-home"]';
const requirement='[data-testid="bot-requirement-card"]',planPane=group+' .wy-bot-work-pane';
const readMethods=new Set(['agentSupport.status','projects.list','projects.get','agentTasks.list','agentTasks.itemBody','agents.list','agents.tools',
 'botConfig.workTypes','botTeams.list','botTeams.team','botNativeProfile.status','botNativeProfile.authorStatus','botWorks.get','botWorks.list',
 'botWorks.planningStatus','botWorks.launchHistory','botPlans.current','botExecution.results','botExecution.deliveryReadiness','botExecution.gates','botExecution.artifactQuality']);
let userData,tmp,cache,dbFile,evidence,runtime,cli,home,projectPath,dataIdentity;
let app,owner,target,switchPort,backgroundFocus=false,openElectron,pause;
let result,configuration,qualification;
const resultName='owned-app-result';
const identity=p=>{const stat=statSync(p);return {device:stat.dev,inode:stat.ino};};
const nativeIdentity=pid=>JSON.parse(execFileSync(processIdentity,[String(pid)],{encoding:'utf8',timeout:4000}));
const save=(name,value,flag='w')=>{
  assert(/^[a-z0-9-]+$/.test(name));ownPrivate(evidence,false);
  const path=join(evidence,name+'.json');
  if(existsSync(path))ownPrivate(path,true);
  writeFileSync(path,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag});
};
const keep=()=>save(resultName,result);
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
  dataIdentity=identity(dbFile);
  assert.equal(owner.state,'running');assert.equal(owner.pid,app.processId);
  target=(await app.cdp('Target.getTargetInfo')).targetInfo.targetId;
  const exact=await app.mainEvaluate(expression(pieces.app,target),{label:'i324-current-pack-owner',synchronous:true});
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
    },({current,active})=>current.every(r=>allowedQueued.includes(r.turn_id)&&r.status==='accepted'&&!r.run_id&&!r.native_turn_id&&!r.started_at)
      &&active.every(r=>r.state==='active'&&r.pid>1), 'exact owned turns drained or proven original unissued',20000);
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
    {label:'i324-quit-only-bound-instance',synchronous:true,timeoutMs:2100});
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
    wal:existsSync(dbFile+'-wal'),shm:existsSync(dbFile+'-shm')};
  (result.exits??=[]).push(result.cleanup);
  assert(!result.cleanup.wal&&!result.cleanup.shm);
  await app.close();app=undefined;keep();
}
function dbRead(sql){
  assert(/^(SELECT|PRAGMA (quick_check|foreign_key_check))\b/i.test(sql.trim())&&!sql.includes(';'));
  ownPrivate(userData,false);const st=lstatSync(dbFile);assert(st.isFile()&&st.nlink===1&&realpathSync(dbFile)===dbFile);
  assert.deepEqual(identity(dbFile),dataIdentity);
  return JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 1500','-cmd','PRAGMA query_only=ON',dbFile,sql],
   {encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:4500,maxBuffer:32*1024*1024})||'[]');
}
function query(key,params=[]){
  assert(Object.hasOwn(snapshotQueries,key));
  let pos=0;
  const sql=snapshotQueries[key].replaceAll('?',()=>{const value=params[pos++];assert(uuid.test(value));return "'"+value+"'";});
  assert.equal(pos,params.length);
  return dbRead(sql);
}
async function fixtureConfig(name,payload){
  assert(['botConfig.createTemplate','botTeams.createTeam','botTeams.saveRules','botWorks.createDraft'].includes(name));
  await guard();
  return app.invoke(name,payload);
}
function count(sqlTable){
  assert(['bot_works','bot_work_runs','bot_execution_attempts','agent_delegations','bot_native_profile_probes','projects'].includes(sqlTable));
  return dbRead('SELECT count(*) AS n FROM '+sqlTable)[0].n;
}
function noBusiness(alsoCheckProjects=false){
  for(const t of ['bot_works','bot_work_runs','bot_execution_attempts','agent_delegations'])assert.equal(count(t),0);
  if(alsoCheckProjects)assert.equal(count('projects'),0);
}
async function proveProfile(targetModel,mode){
  const reader=library+' [data-testid="bot-native-profile-probe"]';
  const author=library+' [data-testid="bot-native-author-probe"]';
  const status=()=>inspect('botNativeProfile.status',targetModel);
  const authorStatus=()=>inspect('botNativeProfile.authorStatus',targetModel);
  await click({selector:'[data-testid="nav-bots"]'});
  await button('新建 Bot',library+' header button');
  await tab('模型与 Skills','Bot 配置');
  await select(field('本机 Agent / Profile','select'),targetModel.profileId);
  // Draft editor inputs may prefill from the chosen provider. Exact DOM
  // presence and preexisting actual value decide whether ordinary input is needed.
  const controls=[
    {selector:library+' [aria-label="目标模型"]',desired:targetModel.model},
    {selector:library+' [aria-label="目标推理档位"]',desired:targetModel.effort??''},
  ];
  for(const c of controls){
    const expected=await obs(selector=>document.querySelector(selector)?.value??null,c.selector);
    assert.notEqual(expected,null);
    if(expected!==c.desired){
      await click({selector:c.selector});assert.equal(await obs(pieces.active,c.selector),expected);
      if(expected){
        const args={key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4};
        await input('dispatchKeyEvent',{type:'rawKeyDown',...args});await input('dispatchKeyEvent',{type:'keyUp',...args});
        assert(await obs(selector=>{const f=document.activeElement;return f?.matches(selector)&&f.selectionStart===0&&f.selectionEnd===f.value.length;},c.selector));
      }
      if(c.desired)await input('insertText',{text:c.desired});
      else{
        const args={key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8};
        await input('dispatchKeyEvent',{type:'rawKeyDown',...args});await input('dispatchKeyEvent',{type:'keyUp',...args});
      }
      assert.equal(await obs(pieces.active,c.selector),c.desired);
    }
  }
  assert.equal((await status()).state,'unverified','do not repeat a prior issued or unknown probe');
  save('reader-intent-'+mode,{profileId:targetModel.profileId,asarSha256:pins.asar},'wx');
  await button('验证原生能力',reader+' button');await button('确认实际调用并验证',reader+' button');
  const reject=row=>['failed','unavailable','unknown','blocked'].includes(row.state);
  const qualified=await until(status,row=>row.state==='verified',mode+' same App verified reader',420000,reject);
  let writer;
  if(mode==='codex'){
    assert.equal((await authorStatus()).state,'unverified');
    save('author-intent-codex',{profileId:targetModel.profileId,readerId:qualified.requestId},'wx');
    await button('验证作者文件权限',author+' button');await button('确认实际调用并验证',author+' button');
    writer=await until(authorStatus,row=>row.state==='verified','same App verified original subscribed author',420000,reject);
  }
  for(const [row,host] of [[qualified,pins.main],...(writer?[[writer,createHash('sha256').update('native-author-files-v1:'+pins.main).digest('hex')]]:[])]){
    assert(uuid.test(row.requestId)&&hex.test(row.proofDigest));
    const actual=dbRead("SELECT profile_id,model,effort,host_contract,state,evidence_digest FROM bot_native_profile_probes WHERE request_id='"+row.requestId+"'");
    assert.deepEqual(actual,[{profile_id:targetModel.profileId,model:targetModel.model,effort:targetModel.effort,host_contract:host,state:'verified',evidence_digest:row.proofDigest}]);
  }
  milestone('same-app-qualified-'+mode,{profileId:targetModel.profileId,reader:qualified.requestId,proofDigest:qualified.proofDigest,author:writer?.requestId??null});
  await click({selector:navHome});
  return {reader:qualified,writer,target:targetModel};
}

async function qualify(spec){
  noBusiness(true);assert.equal(count('bot_native_profile_probes'),0);
  assert.equal(sha(codexBin),codexSha);
  await guard();
  const {tool,error}=await app.invoke('agents.customToolPath','codex',codexBin);
  assert.equal(error,null);assert.equal(tool.executable,codexBin);assert.equal(tool.login,'subscription');assert.equal(tool.version,'0.173.0');
  const cfgs=()=>inspect('agents.list');
  const eligible=(await cfgs()).filter(x=>x.source==='login'&&x.toolId===tool.id);
  assert(eligible.length<=1);
  const primary=eligible[0]??await app.invoke('agents.save',{name:'I324 Codex isolated subscription',toolId:tool.id,source:'login',models:[],
    defaultModel:null,homeVisible:true,isDefault:true,nameCustomized:true});
  assert.equal(primary.kind,'codex');
  const codex=await proveProfile({kind:'profile',profileId:primary.id,model:'gpt-6.1-sol',effort:'high'},'codex');
  milestone('awaiting-second-executor-with-zero-work',{profileDisplayName:spec.independent.profileDisplayName,mode:'ordinary isolated App UI required',
    appPid:owner.pid,noCredentialInputsOwnedByDriver:true});
  const secondary=await until(async()=>{
    const named=(await cfgs()).filter(x=>x.name===spec.independent.profileDisplayName);
    assert(named.length<=1);
    if(!named.length)return null;
    const found=named[0];
    assert(found.kind==='claude'&&found.source==='provider'&&found.providerId&&found.id!==primary.id,'existing profile does not satisfy F1 distinctly');
    if(!found.available||found.loggedOut||!found.models.includes(spec.independent.model))return null;
    return found;
  },Boolean,'second independently configured Claude profile absent or unavailable',spec.independent.readyWindowMs);
  noBusiness(true);
  const claude=await proveProfile({kind:'profile',profileId:secondary.id,model:spec.independent.model,effort:spec.independent.effort},'claude');
  const primaryProof={...codex,kind:'codex',source:'login'},otherProof={...claude,kind:'claude',source:'provider'};
  verifyProfilePair(primaryProof,otherProof);
  for(const proof of [primaryProof,otherProof])assert.equal((await inspect('botNativeProfile.status',proof.target)).proofDigest,proof.reader.proofDigest);
  assert.equal((await inspect('botNativeProfile.authorStatus',primaryProof.target)).proofDigest,primaryProof.writer.proofDigest);
  noBusiness(true);
  const profileTargets=Object.fromEntries(Object.keys(roles).map(key=>{
    const selected=key==='B'?otherProof:primaryProof;
    return [key,{state:'verified',driverId:selected.kind,model:selected.target,readerReceipt:selected.reader.requestId,writerReceipt:selected.writer?.requestId}];
  }));
  const proof={primary:primaryProof,secondary:otherProof,profileTargets};
  save('f1-two-current-qualifications',proof,'wx');
  return proof;
}
async function configure(){
  const projectName='I324 A045 '+configuration.projectTag;
  const teamTitle='M17-A045 独立发布终验';
  const findProject=async()=>(await inspect('projects.list',{includeArchived:false})).find(p=>p.name===projectName);
  assert.equal(await findProject(),undefined);
  await click({selector:navHome});await click({selector:'[data-testid="sidebar-new-project"]'});
  await button('新建项目','[role="menuitem"]');await fill({selector:'#project-name'},projectName);await fill({selector:'#project-dir'},projectPath);
  await button('创建','[role="dialog"] button');
  const project=await until(findProject,Boolean,'new A045 exact project');
  const projectId=project.id;
  assert(uuid.test(projectId));
  assert.deepEqual(await inspect('botTeams.list',{projectId,includeArchived:false}),[]);
  const projectData=await inspect('projects.get',projectId);
  const matching=projectData.dirs.filter(d=>d.path===projectPath);
  assert.equal(matching.length,1);
  const directoryId=matching[0].id;assert(uuid.test(directoryId));
  await openProject(projectId);
  await text('main','创建项目数字员工团队');
  const workType=(await inspect('botConfig.workTypes')).find(t=>t.name==='功能开发');assert(workType);
  const workTypeId=workType.id;
  const specs=roleSettings(workTypeId,qualification.profileTargets);
  const slots=[];
  for(const key of Object.keys(roles)){
    const template=await fixtureConfig('botConfig.createTemplate',{config:specs[key]});
    slots.push({slotId:randomUUID(),templateId:template.id,templateRevisionId:template.revision.id});
  }
  const created=await fixtureConfig('botTeams.createTeam',{projectId,name:teamTitle,source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const teamId=created.id,scope={projectId,teamId};assert(uuid.test(teamId));
  await openProject(projectId);
  const surface=await until(async()=>{
    if((await obs(pieces.text,group+' header h1')).includes(teamTitle))return 'group';
    if((await obs(pieces.text,projectBots+' h2')).includes(teamTitle))return 'management';
    return null;
  },Boolean,'I324 configured native project team UI');
  if(surface==='group')await button('管理团队',group+' header button');
  await text(projectBots+' h2',teamTitle);
  const team=await setupA045InGuardedOwner({click,select,obs,pressTab,inspect,until,input,invokeFixtureConfig:fixtureConfig,checkpoint:milestone},scope);
  await button('打开团队群',projectBots+' button');await text(group+' header h1',teamTitle);
  const members=Object.fromEntries(Object.entries(roles).map(([key,role])=>[key,team.members.find(x=>x.revision.config.roleKeys.includes(role)).id]));
  assert.equal(new Set(Object.values(members)).size,8);
  milestone('eight-real-frozen-role-bindings',{projectId,teamId,members,ruleRevision:team.ruleRevision.id});
  return {projectId,teamId,directoryId,workTypeId,team,members};
}
async function prepareAndAccept(config){
  const {projectId,teamId,directoryId,workTypeId,team}=config;
  const scope={projectId,teamId};
  const materials=newDraftMaterials(projectPath,team,scope,workTypeId);
  const title=materials.requirement.title,origin={kind:'group',groupId:team.groupId};
  const listing=async()=>(await inspect('botWorks.list',scope)).filter(w=>w.requirement.title===title);
  assert.deepEqual(await listing(),[]);
  const created=await fixtureConfig('botWorks.createDraft',{...scope,directoryId,origin,clientRequestId:randomUUID(),requirement:materials.requirement});
  const actual=await until(listing,w=>w.length===1&&w[0].state==='draft','same new I324 unique original draft');
  const draft=actual[0];assert.equal(draft.id,created.id);
  assert.deepEqual(draft.requirement.acceptanceCriteria,materials.requirement.acceptanceCriteria);
  const attach=draft.requirement.attachments;assert(attach.length===1&&attach[0].content.digest===materials.recipeDigest);
  const workId=draft.id;assert(uuid.test(workId));
  const core={...scope,workId},get=()=>inspect('botWorks.get',{...core,origin});
  await button('管理团队',group+' header button');await button('打开团队群',projectBots+' button');
  await click({selector:group+' .wy-bot-work-list button strong',text:title});
  await button('确认此需求版本',requirement+' button');
  const confirmed=await until(get,w=>w.state==='confirmed','original UI requirement confirmation');
  assert.equal(confirmed.confirmation.revisionId,draft.requirement.id);assert.equal(confirmed.requirement.digest,draft.requirement.digest);assert.equal(confirmed.run,null);
  const planning=await inspect('botWorks.planningStatus',{...core,origin});assert.equal(planning.checks.find(row=>row.key==='role-and-access')?.state,'verified');
  assert.equal(count('bot_work_runs'),0);
  milestone('confirmed-draft-one-attachment',{workId,requirement:confirmed.requirement.id,recipeDigest:materials.recipeDigest});
  await button('由负责人准备计划',planPane+' button');
  const preparedPlan=await until(async()=>{
    await guard();
    const plans=dbRead("SELECT id,ordinal,state,source_task_id,source_turn_id,plan_digest,diagnostics_json FROM bot_plan_revisions WHERE work_id='"+workId+"' ORDER BY ordinal");
    if(!plans.length)return null;
    const candidate=plans.at(-1);
    if(!uuid.test(candidate.source_turn_id))return null;
    const joined=dbRead("SELECT b.state,t.status,t.native_turn_id FROM bot_admissions b JOIN agent_turns t ON t.turn_id=b.turn_id WHERE b.work_id='"+workId+"' AND b.turn_id='"+candidate.source_turn_id+"'");
    if(joined.length!==1||joined[0].state!=='released')return null;
    return {candidate,plans,turn:joined[0]};
  },Boolean,'actual original planning turn settled. Do not interrupt valid in-turn revision.',420000);
  save('actual-original-planning-and-prior-rejects',preparedPlan,'wx');
  assert.equal(preparedPlan.turn.status,'completed');assert(preparedPlan.turn.native_turn_id);
  assert.equal(preparedPlan.candidate.state,'validated',preparedPlan.candidate.diagnostics_json);
  const proposed=(await inspect('botPlans.current',core)).candidate;
  assert.equal(proposed.id,preparedPlan.candidate.id);
  assertActualPlan(proposed.document,config,confirmed);
  const history=()=>inspect('botWorks.launchHistory',{...core,origin});
  assert.deepEqual(await history(),[]);
  assert.equal(count('bot_work_runs'),0);assert.equal(count('bot_execution_attempts'),0);assert.equal(count('agent_delegations'),0);
  save('formal-preflight-not-yet-issued',{workId,plan:proposed.id,planDigest:proposed.digest},'wx');
  await button('运行启动预检',planPane+' button');
  const preferred=await until(async()=>(await history())[0],Boolean,'original product software preflight',90000);
  milestone('actual-preflight-both-roles-and-four-recipes',{state:preferred.state,checks:preferred.checks,prepareId:preferred.prepareId});
  assert.equal(preferred.state,'prepared',preferred.checks.filter(c=>c.state==='blocked').map(c=>c.actual).join(' / '));
  assert.deepEqual(preferred.plan,{id:proposed.id,digest:proposed.digest});
  assert.equal(preferred.requirementRevisionId,confirmed.requirement.id);assert.equal(preferred.workId,workId);
  assert(preferred.checks.every(v=>['verified','not-required'].includes(v.state)));
  assert.match(preferred.checks.find(v=>v.key==='authorization').actual,/绑定 4 项软件验证配方/);
  assert(preferred.expiresAt>Date.now()&&count('bot_work_runs')===0&&count('bot_execution_attempts')===0);
  save('formal-accept-before-original-input',{workId,prepareId:preferred.prepareId,clientRequestId:preferred.clientRequestId},'wx');
  await button('确认启动',planPane+' button');
  const accepted=await until(get,w=>w.run?.id,'actual original one WorkRun',45000);
  const runId=accepted.run.id;assert(uuid.test(runId));
  assert.deepEqual([accepted.confirmation.id,accepted.requirement.id,accepted.requirement.digest],
    [confirmed.confirmation.id,confirmed.requirement.id,confirmed.requirement.digest]);
  assert.equal(count('bot_work_runs'),1);
  milestone('actual-one-original-workrun',{workId,runId,planId:proposed.id});
  await shot('original-software-work-accepted');
  return {workId,runId,projectId,teamId,members:config.members};
}

async function main(){
  if(phase==='--offline'){
    const project=projectFromTag('observer-offline');
    const physical=physicalProject(project);
    const controlled=[...adapterDomChecks,...domChecks].map(f=>expression(f,'div'));
    controlled.push(expression(locate,{selector:planPane+' button',text:'确认启动'}),expression(pieces.app,'target'),
      expression(pieces.quit,{pid:1,exe:'/offline/test',userData:'/offline/empty',target:'offline',url:'file:///offline/test'}));
    for(const source of controlled)new Function('return '+source);
    console.log(JSON.stringify({build,projectBefore:physical,compiledExpressions:controlled.length,actualAppStarted:false,
      listenersOpened:false,authorizationRead:false,modelCalls:0}));
    return;
  }
  configuration=liveSpec(descriptor);
  cli=cliString(configuration.cliHome);home=cli;
  projectPath=projectFromTag(configuration.projectTag);
  const fixtureTree=physicalProject(projectPath);
  // The only future touch to an earlier path is explicitly authorized isolated
  // CLI metadata here. The driver neither opens nor copies credential files.
  for(const path of [home,join(home,'codex-state')]){
    const s=lstatSync(path);assert.equal(realpathSync(path),path);assert(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o077)===0);
  }
  const marker=join(root,'issued-'+configuration.projectTag+'.json');
  writeFileSync(marker,JSON.stringify({project:projectPath,asarSha256:pins.asar,issuedAt:new Date().toISOString()})+'\n',{flag:'wx',mode:0o600});
  runtime=ownPrivate(mkdtempSync(join(root,'runtime.')),false);
  userData=join(runtime,'userData');tmp=join(runtime,'tmp');cache=join(runtime,'cache');evidence=join(runtime,'proof');
  for(const dir of [userData,tmp,cache,evidence])mkdirSync(dir,{mode:0o700});
  verifyEmptyUserData(userData);assert.equal(readdirSync(userData).length,0);
  dbFile=join(userData,'smartdd.db');
  const inherited=new Set(['PATH','LANG','LC_ALL','LC_CTYPE','TZ','TERM','COLORTERM','__CF_USER_TEXT_ENCODING']);
  for(const key of Object.keys(process.env))if(!inherited.has(key))delete process.env[key];
  process.env.HOME=home;
  process.env.TMPDIR=tmp;
  ({openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href));
  result={caseId:'M17-A045',build,runtime,phase,fixtureTree,formalComplete:false,stage:'starting',inputs:[],steps:[],screens:[],startedAt:new Date().toISOString()};
  save(resultName,result,'wx');
  save('empty-userdata-origin',{runtime,userData,entryCount:0,oldDatabaseCopied:false,build},'wx');
  let accepted,preexistingNotifications=[];
  try{
    await launch();
    preexistingNotifications=dbRead("SELECT turn_id,status,source_kind,run_id,native_turn_id,started_at FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')");
    assert(preexistingNotifications.every(t=>t.status==='accepted'&&t.source_kind==='notification'&&!t.run_id&&!t.native_turn_id&&!t.started_at));
    qualification=await qualify(configuration);
    const config=await configure();
    accepted=await prepareAndAccept(config);
    result.accepted=accepted;keep();
    result.observation=await observeWork({accepted,inspect,query,guard,save,milestone,shot,runtime,pause,fixtureTree,
      physicalProject:()=>physicalProject(projectPath)});
    result.outcome='Original software and delivery observations collected. Closed independent review remains.';
  }catch(error){
    result.error={message:error.message,stage:result.stage};
    if(error.electronStartupProcess)result.startup={original:error.electronStartupProcess,logBytes:Buffer.byteLength(String(error.electronStartupLogs??''))};
    result.outcome='Original A045 incomplete. Preserve observed progress and known missing predicates.';
    process.exitCode=1;
  }finally{
    try{await closeOwner(preexistingNotifications.map(row=>row.turn_id));}
    catch(error){result.cleanupError=String(error);process.exitCode=1;}
    if(result.cleanup?.exit){
      assert.equal(result.cleanup.exit.code,0);
      assert(['-wal','-shm','-journal'].every(suffix=>!existsSync(dbFile+suffix)));
      assert.deepEqual(identity(dbFile),dataIdentity);
      assert.deepEqual(dbRead('PRAGMA quick_check'),[{quick_check:'ok'}]);
      result.closed={id:dataIdentity,databaseSha256:sha(dbFile),scope:accepted??null,build};
      save('closed-database-binding',result.closed,'wx');
    }
    result.finishedAt=new Date().toISOString();keep();
    console.log(JSON.stringify({runtime,stage:result.stage,closed:!!result.closed,provenSoftwareAndTool:!!result.observation,formalComplete:false}));
  }
}
await main();
