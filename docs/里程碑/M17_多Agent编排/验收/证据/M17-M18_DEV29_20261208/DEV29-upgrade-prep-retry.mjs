import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=realpathSync(dirname(process.argv[1])),phase=process.argv[2],suite=join(root,'DEV29-upgrade-E');
const priorBuild='DEV29-previous-release',fixedBuild='DEV29-release',redBuild='DEV28a-release';
assert(['old-red','old-green','red','green','green-prep-retry'].includes(phase));
const old=phase.startsWith('old-'),isRed=phase==='red'||phase==='old-red';
const build=old?priorBuild:phase==='red'?redBuild:fixedBuild;
const pack=join(root,old?'DEV29-previous-build-source':'DEV06-package-source');
const executable=join(root,build,'mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,build,'mac-arm64/WillYou.app/Contents/Resources/app.asar');
const out=join(suite,phase),data=join(suite,isRed?'red-data':'green-data'),home=join(suite,isRed?'red-home':'green-home');
assert(root.startsWith('/private/tmp/willyou-bot-development.')&&!existsSync(out)&&existsSync(asar)&&existsSync(executable));
mkdirSync(out,{recursive:true,mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prevProof=old?JSON.parse(readFileSync(join(root,'DEV29-previous-postbuild.json'),'utf8')):JSON.parse(readFileSync(join(root,phase==='red'?'DEV28a-postbuild.json':'DEV29-postbuild.json'),'utf8'));
const result={schema:1,kind:'actual packaged application starts and UI; setup only via real controller or labelled private historical fixture; no model accounts or provider usage',phase,startedAt:new Date().toISOString(),executable,asarSHA256:sha(readFileSync(asar)),steps:[],launches:[],exits:[]};
assert.equal(result.asarSHA256,prevProof.binaries['Resources/app.asar']);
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
 const expected=result.launches.at(-1);
 assert(expected?.info.pid===app.processId&&expected.info.data===userData);
 const live=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();
 assert.equal(live,expected.os,'private isolated PID identity changed');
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
const sql=(statement)=>{const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',join(userData,'smartdd.db'),statement],{encoding:'utf8',timeout:10000}).trim();return raw?JSON.parse(raw):[];};
async function boot(label,data,home){
  instance++;userData=data;mkdirSync(data,{recursive:true,mode:0o700});mkdirSync(home,{recursive:true,mode:0o700});
  app=await openElectron({userData,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:userData,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1'}});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-app-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
  result.launches.push({label,info,os:execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();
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
const quote=x=>"'"+String(x).replaceAll("'","''")+"'";
const list=()=>app.invoke('botConfig.templates',{includeArchived:true});
const teamTemplates=()=>app.invoke('botTeams.templates',{includeArchived:true});
const officialOnly=all=>all.filter(t=>t.origin.kind==='official').sort((a,b)=>a.id.localeCompare(b.id));
const seedHeads=async()=>{
 const roles=officialOnly(await list()),teams=officialOnly(await teamTemplates());
 assert.equal(roles.length,6);assert.equal(teams.length,1);
 return {roles,team:teams[0],methods:sql("SELECT id,name,version,source_path,validity,present FROM capability_registry WHERE source_scope='bot-method' ORDER BY id")};
};
const headCore=state=>({roles:state.roles.map(t=>({id:t.id,revision:t.revision,origin:t.origin})),team:{id:state.team.id,revision:state.team.revision,origin:state.team.origin}});
const identity=v=>({id:v.id,revisionId:v.revision.id,number:v.revision.number,digest:v.revision.digest});
const auditHeads=state=>({roles:state.roles.map(identity),team:identity(state.team),methods:state.methods.map(m=>({id:m.id,name:m.name,version:m.version,path:m.source_path,validity:m.validity,present:m.present}))});
const write=(name,value)=>writeFileSync(join(suite,name),JSON.stringify(value,null,2)+'\n',{mode:0o600});
const load=name=>JSON.parse(readFileSync(join(suite,name),'utf8'));
const counts=()=>Object.fromEntries(['projects','tasks','agent_tasks','capability_runs','bot_teams','bot_instances','bot_works','bot_work_runs','bot_memories','ai_profiles','ai_run_configs','ai_providers','app_secrets'].map(t=>[t,sql('SELECT count(*) n FROM '+t)[0].n]));
const memberScope=(team,instanceId)=>({projectId:team.projectId,teamId:team.id,instanceId});
const teamScope=team=>({projectId:team.projectId,teamId:team.id});
const readTeam=team=>app.invoke('botTeams.team',teamScope(team));
const memberCore=m=>({id:m.id,templateId:m.templateId,sourceVersion:m.sourceVersion,sourceSlotId:m.sourceSlotId,state:m.state,revision:m.revision});
const teamCore=t=>({id:t.id,projectId:t.projectId,groupId:t.groupId,name:t.name,state:t.state,configRevision:t.configRevision,leadInstanceId:t.leadInstanceId,executionDigest:t.executionDigest,ruleRevision:t.ruleRevision,members:t.members.map(memberCore)});
const memList=scope=>app.invoke('botMemory.list',{...scope,includeStopped:true});
const oldConfig=async state=>{
 assert(state.roles.every(t=>t.revision.number===1&&t.revision.config.skills.every(s=>s.kind==='recommendation')));
 assert.equal(state.team.revision.number,1);assert.equal(state.methods.length,0);
 assert(state.roles.every(t=>state.team.revision.config.slots.some(s=>s.templateId===t.id&&s.templateRevisionId===t.revision.id)));
};
async function prepareOwnedState(seed) {
 const manager=seed.roles.find(t=>t.revision.config.roleKeys.includes('lead'));
 assert(manager);
 const copied=await app.invoke('botConfig.copyTemplate',{templateId:manager.id,revisionId:manager.revision.id,config:{...manager.revision.config,name:'本轮用户复制负责人'}});
 const copy=await app.invoke('botConfig.updateTemplate',{templateId:copied.id,expectedRevisionId:copied.revision.id,config:{...copied.revision.config,sop:'本地复制模板专属 SOP，不被发行覆盖。'}});
 const localSlot=randomUUID();
 const localTeam=await app.invoke('botTeams.createTemplate',{config:{name:'本轮用户自建团队模板',description:'测试保留旧本地配置',slots:[{slotId:localSlot,templateId:copy.id,templateRevisionId:copy.revision.id}],leadSlotId:localSlot}});
 const make=async label=>{
   const projectRoot=join(suite,'project-'+label);mkdirSync(projectRoot,{mode:0o700});writeFileSync(join(projectRoot,'README.md'),'# Own inert local fixture '+label+' only.\n');
   const project=await app.invoke('projects.create',{name:'M18 B068 本轮隔离项目 '+label,aliases:[],description:'旧库升级的私有夹具',rulesPath:null},[{label:'隔离目录 '+label,path:projectRoot}]);
   assert.equal(project.dirs.length,1);
   const t=await app.invoke('botTeams.createTeam',{projectId:project.id,name:'本轮项目团队 '+label,source:{kind:'template',templateId:seed.team.id,revisionId:seed.team.revision.id,selectedSlotIds:seed.team.revision.config.slots.map(s=>s.slotId),leadSlotId:seed.team.revision.config.leadSlotId}});
   assert.equal(t.members.length,6);return {projectId:project.id,directoryId:project.dirs[0].id,projectRoot,teamId:t.id};
 };
 const p1=await make('A'),p2=await make('B');
 let team1=await app.invoke('botTeams.team',{projectId:p1.projectId,teamId:p1.teamId});
 const team2=await app.invoke('botTeams.team',{projectId:p2.projectId,teamId:p2.teamId});
 const A=team1.members.find(m=>m.revision.config.roleKeys.includes('architect')),B=team1.members.find(m=>m.revision.config.roleKeys.includes('spec'));
 assert(A&&B&&A.id!==B.id);assert.deepEqual(A.revision.review,{kind:'required',reviewerInstanceId:B.id});
 const updated=await app.invoke('botTeams.updateMember',{...memberScope(team1,A.id),expectedRevisionId:A.revision.id,config:{...A.revision.config,sop:'本轮项目 A 的本地 SOP；原项目关系与记忆不得覆盖。'},review:A.revision.review});
 assert.equal(updated.revision.config.sop,'本轮项目 A 的本地 SOP；原项目关系与记忆不得覆盖。');
 team1=await readTeam(team1);
 const memories=[];
 for(const [scope,body] of [
  [{...teamScope(team1),owner:{kind:'private',instanceId:A.id}},'本轮原 A 私有经验，不属于 B。'],
  [{...teamScope(team1),owner:{kind:'private',instanceId:B.id}},'本轮原 B 私有经验，不属于 A。'],
  [{...teamScope(team1),owner:{kind:'team'}},'本轮原 A 项目独立团队经验。'],
  [{...teamScope(team2),owner:{kind:'team'}},'本轮 B 项目独立记忆。']
 ]){
  const value=await app.invoke('botMemory.create',{...scope,clientRequestId:randomUUID(),memory:{title:body,category:'experience',markdown:body}});memories.push({scope,value});
 }
 const facts=counts();assert.equal(facts.bot_work_runs,0);assert.equal(facts.capability_runs,0);assert.equal(facts.app_secrets,0);assert.equal(facts.ai_profiles,0);
 return {p1,p2,team1,team2,memberIds:{A:A.id,B:B.id,lead:team1.leadInstanceId},copy,localTeam,memories,counts:facts};
}
async function exactUserState(base,{updatedMember=false}={}){
 const copy=await app.invoke('botConfig.template',{templateId:base.copy.id});
 assert.deepEqual(copy,base.copy);
 assert.deepEqual(await app.invoke('botTeams.template',{templateId:base.localTeam.id}),base.localTeam);
 if(base.localBot){const actual=await app.invoke('botConfig.template',{templateId:base.localBot.id});assert.equal(actual.id,base.localBot.id);assert.deepEqual(actual.origin,base.localBot.origin);assert.deepEqual(actual.revision,base.localBot.revision);}
 const t1=await readTeam(base.team1),t2=await readTeam(base.team2);
 assert.deepEqual(teamCore(t2),teamCore(base.team2));
 if(!updatedMember)assert.deepEqual(teamCore(t1),teamCore(base.team1));
 else{
   assert.equal(t1.id,base.team1.id);assert.equal(t1.groupId,base.team1.groupId);assert.equal(t1.leadInstanceId,base.team1.leadInstanceId);
   assert.deepEqual(t1.ruleRevision,base.team1.ruleRevision);
   for(const other of base.team1.members.filter(m=>m.id!==base.memberIds.A))assert.deepEqual(memberCore(t1.members.find(m=>m.id===other.id)),memberCore(other));
 }
 const members=[];
 for(const item of base.memories){
   const read=await memList(item.scope);assert.deepEqual(read,[item.value]);
   members.push({owner:item.scope.owner,id:item.value.id,revision:identity(item.value)});
 }
 return {team1:teamCore(t1),team2:teamCore(t2),memoryIds:members};
}
async function oldHistorical(base,history,updatedMember=false){
 const snap=sql('SELECT * FROM bot_team_execution_snapshots WHERE id='+quote(history.snapshot.id))[0];
 assert.deepEqual(snap,history.snapshot);
 const info=await app.invoke('botWorks.launchHistory',history.scope);assert(info.length===1&&info[0].state==='accepted');
 const receipt=info[0];for(const key of ['prepareId','clientRequestId','intentDigest','expectedConfigDigest','requirementRevisionId','plan','receipt'])assert.deepEqual(receipt[key],history.receipt[key],'old receipt '+key);
 assert.equal(receipt.run.id,history.receipt.run.id);assert.equal(receipt.run.snapshotId,snap.id);assert.equal(receipt.run.state,'awaiting-continue');
 const frozen=JSON.parse(snap.snapshot_json),member=frozen.team.allMemberBindings.find(m=>m.id===base.memberIds.A);assert(member);
 const origin=base.team1.members.find(m=>m.id===base.memberIds.A);
 assert.equal(member.revisionId,origin.revision.id);assert.equal(member.revisionDigest,origin.revision.digest);assert.deepEqual(member.config,JSON.parse(sql('SELECT config_json FROM bot_instance_revisions WHERE id='+quote(member.revisionId))[0].config_json));assert.deepEqual(member.config.skills,origin.revision.config.skills);assert.equal(member.config.sop.digest,sha(origin.revision.config.sop));assert.deepEqual(member.review,origin.revision.review);
 return {snapshotId:snap.id,snapshotDigest:snap.digest,byteDigest:sha(Buffer.from(snap.snapshot_json)),originalRunId:receipt.run.id,originalMemberRevisionId:member.revisionId};
}
function enterFailure(){
 assert(!app&&userData===data&&existsSync(join(data,'smartdd.db'))&&!existsSync(join(data,'smartdd.db-wal')));
 execFileSync('/usr/bin/sqlite3',[join(data,'smartdd.db'),"CREATE TRIGGER dev29_fixture_team_failure BEFORE INSERT ON bot_team_template_revisions WHEN NEW.revision_no=2 BEGIN SELECT RAISE(ABORT,'DEV29 deliberate last team publication refusal'); END;"],{encoding:'utf8'});
}
function leaveFailure(){
 assert(!app&&userData===data&&existsSync(join(data,'smartdd.db'))&&!existsSync(join(data,'smartdd.db-wal')));
 execFileSync('/usr/bin/sqlite3',[join(data,'smartdd.db'),"DROP TRIGGER dev29_fixture_team_failure;"],{encoding:'utf8'});
}
async function verifyPackages(state,oldState){
 assert.equal(state.methods.length,27);
 const manifest=JSON.parse(readFileSync(join(pack,'resources/bot-methods/manifest.json'),'utf8')).methods;
 const registry=await app.invoke('capabilities.managedList'),methods=registry.items.filter(m=>m.sourceScope==='bot-method');
 assert.equal(methods.length,manifest.length);
 for(const p of manifest){
   const m=methods.find(e=>e.name===p.key);assert(m&&m.present&&m.botMethod?.available&&m.loaded==='unverified');
   assert.equal(m.botMethod.packageDigest,p.packageDigest);assert.equal(m.botMethod.version,p.version);assert.equal(m.botMethod.license,p.license);
   const dir=dirname(realpathSync(m.sourcePath));assert(dir.startsWith(data+'/bot-methods/'));assert.deepEqual(readdirSync(dir).sort(),Object.keys(p.files).sort());
   for(const [name,hash] of Object.entries(p.files))assert.equal(sha(readFileSync(join(dir,name))),hash);
 }
 const byId=new Map(methods.map(m=>[m.id,m]));
 for(const before of oldState.roles){
   const after=state.roles.find(t=>t.id===before.id);assert(after);assert.equal(after.revision.number,2);assert.notEqual(after.revision.id,before.revision.id);
   const current=after.revision.config;
   assert.deepEqual({...current,skills:before.revision.config.skills},before.revision.config);
   assert.deepEqual(current.skills.map(s=>byId.get(s.capabilityId)?.name),before.revision.config.skills.map(s=>s.methodKey));
   const historical=await app.invoke('botConfig.templateRevision',{templateId:before.id,revisionId:before.revision.id});assert.equal(historical.revision.digest,before.revision.digest);assert.deepEqual(historical.revision.config,before.revision.config);
 }
 assert.equal(state.team.id,oldState.team.id);assert.equal(state.team.revision.number,2);
 const historic=await app.invoke('botTeams.templateRevision',{templateId:state.team.id,revisionId:oldState.team.revision.id});assert.deepEqual(historic.revision,oldState.team.revision);
 for(const role of state.roles)assert(state.team.revision.config.slots.some(s=>s.templateId===role.id&&s.templateRevisionId===role.revision.id));
 return auditHeads(state);
}
async function actualUpgrade(base,after){
 const before=base.team1.members.find(m=>m.id===base.memberIds.A);
 const t=await readTeam(base.team1),m=t.members.find(x=>x.id===before.id);
 assert.equal(m.updateGap,1);
 await goProjectBots(t.projectId);await wait(by('[data-testid=project-bots]'));await click(tab('管理团队'));
 await click(accessible(before.revision.config.name+' · '+before.id,'.wy-bot-member-grid'));await wait(by('.wy-bot-member-detail h2',before.revision.config.name));
 await click(by('.wy-bot-member-detail button','落后 1 版 · 更新预览'));
 await expectText('手动更新模板 V1 → V2');
 const fields=()=>app.evaluate(expression(function(){return [...document.querySelectorAll('.wy-bot-member-detail details summary label')].map(l=>({label:l.textContent.trim(),checked:l.querySelector('input')?.checked}));}));
 const preview=await fields();assert(preview.some(f=>f.label==='skills'));assert(preview.some(f=>f.label.includes('sop')&&f.label.includes('有本地修改')));assert(preview.every(f=>!f.checked));
 await shot('manual-preview');
 // Real checkbox input, no RPC/store writes substitute the user's upgrade.
 await click(by('.wy-bot-member-detail details summary label','skills'));
 const selected=await fields();assert.deepEqual(selected.filter(f=>f.checked).map(f=>f.label),['skills']);
 await click(by('.wy-bot-member-detail button','确认更新到最新模板'));
 const now=await until(()=>app.invoke('botTeams.member',memberScope(t,m.id)),v=>v.revision.number===before.revision.number+1&&v.sourceVersion===2,'real revision committed from UI');
 assert.deepEqual(now.revision.review,before.revision.review);
 assert.equal(now.revision.config.sop,before.revision.config.sop);
 const official=after.roles.find(role=>role.id===before.templateId);assert.deepEqual(now.revision.config.skills,official.revision.config.skills);assert.equal(now.updateGap,0);await shot('manual-updated');
 return {before:memberCore(before),after:memberCore(now),preview,selected};
}
try {
 if(old){
  assert(!existsSync(data));
  await boot('prior actual packaged app: recommendations-only build',data,home);
  await record('M18-B068','real older App v1 and staged fixture prerequisites',async()=>{
   const seed=await seedHeads();await oldConfig(seed);await goLibrary();await shot('old-bots');await click(tab('团队模板'));await expectText('AI 软件研发团队');await shot('old-team');
   const owned=phase==='old-green'?await prepareOwnedState(seed):null;
   const origin={seed,owned};
   write(phase==='old-green'?'green-base.json':'red-base.json',origin);
   return {seed:auditHeads(seed),owned:owned?{a:owned.memberIds.A,b:owned.memberIds.B,templates:[owned.copy.id,owned.localTeam.id],memoryIds:owned.memories.map(m=>m.value.id),counts:owned.counts}:null};
  });
  await quit('older real App normal exit');
 } else if(phase==='red') {
  const base=load('red-base.json');userData=data;enterFailure();
  await boot('unfixed actual DEV28a with late team SQL fault',data,home);
  await record('M18-B068','preserve original metadata atomically on the actual old installer (expected original red)',async()=>{
   const actual=await seedHeads();assert.deepEqual(headCore(actual),headCore(base.seed));write('old-product-fault-observed.json',auditHeads(actual));
   assert.equal(actual.methods.length,0,'old implementation actually exposed new method registrations despite late official team failure');
   return auditHeads(actual);
  });
  await quit('unfixed original App exit');
 } else if(phase==='green-prep-retry') {
  const base=load('green-base-with-history.json'),history=load('green-history.json'),original=load('green/result.json');
  assert.equal(original.steps[2].state,'observed-fail');assert(original.steps[2].message.includes('确认稿须包含可判验收条件'));
  assert.equal(original.steps[3].state,'observed-pass');
  const persistedMember=original.steps[3].details.member;
  await boot('same DEV29 package and same isolated green root, retain successful manual upgrade and correct only the rejected test draft',data,home);
  await record('M18-B068','retry exact originally rejected test draft with required AC; real new preparation binds the already-updated member, old accepted history and user settings unchanged',async()=>{
   const before=base.owned.team1.members.find(m=>m.id===persistedMember.id),current=await seedHeads();
   await verifyPackages(current,base.seed);
   await exactUserState(base.owned,{updatedMember:true});
   const member=await app.invoke('botTeams.member',memberScope(base.owned.team1,persistedMember.id));
   assert.deepEqual(memberCore(member),persistedMember);assert.equal(member.revision.config.sop,before.revision.config.sop);assert.deepEqual(member.revision.review,before.revision.review);
   assert.deepEqual(member.revision.config.skills,current.roles.find(t=>t.id===member.templateId).revision.config.skills);
   const oldFrozen=await oldHistorical(base.owned,history,true);
   assert.equal(sql('SELECT count(*) n FROM bot_work_runs')[0].n,1);
   const q=sql("SELECT w.id,w.current_revision_id,w.origin_id FROM bot_works w JOIN bot_requirement_revisions r ON r.id=w.current_revision_id WHERE w.state='draft' AND json_extract(r.content_json,'$.title')='升级后新工作 · 核精确配置' AND w.project_id="+quote(base.owned.p1.projectId)+" AND w.team_id="+quote(base.owned.team1.id));
   assert.equal(q.length,1);const originalDraft=q[0];
   assert.equal(sql('SELECT count(*) n FROM bot_launch_preparations WHERE work_id='+quote(originalDraft.id))[0].n,0);
   const scope={...teamScope(base.owned.team1),workId:originalDraft.id,origin:{kind:'group',groupId:originalDraft.origin_id}};
   const old=await app.invoke('botWorks.get',scope);assert.equal(old.requirement.id,originalDraft.current_revision_id);assert.deepEqual(old.requirement.acceptanceCriteria,[]);
   const revised=await app.invoke('botWorks.reviseRequirement',{...scope,expectedRevisionId:old.requirement.id,requirement:{title:old.requirement.title,markdown:old.requirement.markdown,workTypeId:old.requirement.workTypeId,attachments:[],acceptanceCriteria:[{id:'AC1',description:'新准备候选使用本轮明确选择后的成员修订；旧已封存 Work 仍用原成员修订。'}]}});
   assert.equal(revised.id,old.id);assert.equal(revised.requirement.number,old.requirement.number+1);
   const confirmed=await app.invoke('botWorks.confirmRequirement',{...scope,revisionId:revised.requirement.id,contentDigest:revised.requirement.digest});
   const pre=await app.invoke('botWorks.prepare',{...scope,clientRequestId:randomUUID(),requirementRevisionId:confirmed.requirement.id,requirementDigest:confirmed.requirement.digest,confirmationId:confirmed.confirmation.id,selectedRoles:[],plan:{id:randomUUID(),digest:sha('no plan: only new app preflight config negative')},previousRejectedReceiptId:null});
   assert.equal(pre.state,'rejected');assert.equal(pre.run,null);
   const row=sql('SELECT candidate_json,candidate_digest,expected_config_digest FROM bot_launch_preparations WHERE id='+quote(pre.prepareId))[0];assert(row?.candidate_json,'actual persisted rejected candidate absent');
   const doc=JSON.parse(row.candidate_json),a=doc.team.allMemberBindings.find(m=>m.id===persistedMember.id);
   assert.equal(a.revisionId,member.revision.id);assert.equal(a.revisionDigest,member.revision.digest);assert.deepEqual(a.config,JSON.parse(sql('SELECT config_json FROM bot_instance_revisions WHERE id='+quote(a.revisionId))[0].config_json));assert.deepEqual(a.config.skills,member.revision.config.skills);assert.equal(a.config.sop.digest,sha(member.revision.config.sop));assert.deepEqual(a.review,before.revision.review);
   assert.deepEqual(await oldHistorical(base.owned,history,true),oldFrozen);
   const c=counts();assert.equal(c.bot_work_runs,1);assert.equal(c.capability_runs,1);assert.equal(c.app_secrets,0);assert.equal(c.ai_providers,0);assert.equal(sql("SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL")[0].n,0);
   const proof={workId:old.id,originalRevision:old.requirement.id,correctedRevision:confirmed.requirement.id,originalEmptyAC:[],correctedAC:confirmed.requirement.acceptanceCriteria,prepareId:pre.prepareId,preflightState:pre.state,candidateDigest:row.candidate_digest,memberId:a.id,memberRevisionId:a.revisionId,memberConfigDigest:a.revisionDigest,oldFrozen,counts:c};
   write('new-configuration-proof.json',proof);
   return proof;
  });
  await quit('retry same build normal exit');
 } else {
  const base=load('green-base-with-history.json'),history=load('green-history.json');userData=data;enterFailure();
  await boot('new DEV29 with same late team SQL fault',data,home);
  let failureSafe=false;
  failureSafe=await record('M18-B068','real new package: failed team publication preserves complete previous distribution and user history',async()=>{
   const actual=await seedHeads();assert.deepEqual(headCore(actual),headCore(base.seed));assert.equal(actual.methods.length,0);
   await exactUserState(base.owned);const frozen=await oldHistorical(base.owned,history);await goLibrary();await shot('failed-old-preserved');
   return {seed:auditHeads(actual),frozen,counts:counts()};
  });
  await quit('new App with fault normal exit');
  if(failureSafe){
   leaveFailure();
   await boot('new DEV29 retry after own isolated SQL fault removed',data,home);
   let current,upgrade;
   const success=await record('M18-B068','successful real newer build upgrades official IDs/versions and 27 exact complete packages without touching users and old frozen record',async()=>{
     current=await seedHeads();const packages=await verifyPackages(current,base.seed);await exactUserState(base.owned);const frozen=await oldHistorical(base.owned,history);
     await goLibrary();await shot('new-bots');await click(tab('团队模板'));await expectText('AI 软件研发团队');await shot('new-team');
     await click(by('[data-testid=nav-apps]'));await click(by('button','技能',{prefix:true}));await wait(by('[data-testid=bot-official-methods]'));await expectText('Bot 官方方法（27）');await shot('new-methods');
     return {packages,frozen,counts:counts()};
   });
   if(success)await record('M18-B068','actual UI explicit selected-field upgrade preserves local SOP, old member/other project, memories and frozen Work',async()=>{
     upgrade=await actualUpgrade(base.owned,current);await exactUserState(base.owned,{updatedMember:true});const frozen=await oldHistorical(base.owned,history,true);
     // New Work preparation in actual current App (no native qualification),
     // then inspect the actual candidate's current member ID and bytes.
     const team=await readTeam(base.owned.team1),scopeTeam=teamScope(team),p=base.owned.p1;
     const draft=await app.invoke('botWorks.createDraft',{...scopeTeam,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:p.directoryId,requirement:{title:'升级后新工作 · 核精确配置',markdown:'仅核当前配置候选；禁止外部模型。',workTypeId:null,acceptanceCriteria:[],attachments:[]}});
     const scope={...scopeTeam,workId:draft.id,origin:draft.origin};
     const w=await app.invoke('botWorks.confirmRequirement',{...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
     const pre=await app.invoke('botWorks.prepare',{...scope,clientRequestId:randomUUID(),requirementRevisionId:w.requirement.id,requirementDigest:w.requirement.digest,confirmationId:w.confirmation.id,selectedRoles:[],plan:{id:randomUUID(),digest:sha('no plan: only new app preflight config negative')},previousRejectedReceiptId:null});
     assert.equal(pre.state,'rejected');assert.equal(pre.run,null);
     const row=sql('SELECT candidate_json,candidate_digest,expected_config_digest FROM bot_launch_preparations WHERE id='+quote(pre.prepareId))[0];assert(row?.candidate_json);
     const doc=JSON.parse(row.candidate_json),a=doc.team.allMemberBindings.find(m=>m.id===base.owned.memberIds.A);
     assert.equal(a.revisionId,upgrade.after.revision.id);assert.equal(a.revisionDigest,upgrade.after.revision.digest);assert.deepEqual(a.config,JSON.parse(sql('SELECT config_json FROM bot_instance_revisions WHERE id='+quote(a.revisionId))[0].config_json));assert.deepEqual(a.config.skills,upgrade.after.revision.config.skills);assert.equal(a.config.sop.digest,sha(upgrade.after.revision.config.sop));assert.deepEqual(a.review,upgrade.before.revision.review);
     write('new-configuration-proof.json',{scope,prepareId:pre.prepareId,rejected:true,digest:row.candidate_digest,memberRevisionId:a.revisionId,memberConfigDigest:sha(JSON.stringify(a.config))});
     return {upgrade,frozen,newPreparation:{id:pre.prepareId,state:pre.state,memberRevisionId:a.revisionId},counts:counts()};
   });
   await quit('successful new App normal exit');
   if(success&&upgrade){
     await boot('new DEV29 original data restart after manual adoption',data,home);
     await record('M18-B068','restart idempotence preserves exact current official metadata and selected instance with old historic snapshot',async()=>{
        const now=await seedHeads();assert.deepEqual(headCore(now),headCore(current));assert.deepEqual(now.methods,current.methods);await exactUserState(base.owned,{updatedMember:true});
        const a=await app.invoke('botTeams.member',memberScope(base.owned.team1,base.owned.memberIds.A));assert.deepEqual(memberCore(a),upgrade.after);
        const frozen=await oldHistorical(base.owned,history,true);const c=counts();assert.equal(c.capability_runs,1);assert.equal(c.bot_work_runs,1);assert.equal(c.app_secrets,0);assert.equal(c.ai_providers,0);assert.equal(sql("SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL")[0].n,0);
        return {seed:auditHeads(now),member:memberCore(a),frozen,counts:c};
     });
     await quit('new normal restart exit');
   }
  }
 }
}catch(error){result.fatal=String(error);result.stack=error.stack;if(error.electronStartupLogs)writeFileSync(join(out,'startup-error.log'),error.electronStartupLogs,{mode:0o600});if(app)try{await shot('fatal');}catch{};if(app)try{await quit('fatal cleanup');}catch{};}
result.finishedAt=new Date().toISOString();save();
const want=phase==='green'?4:1;
if(result.fatal||result.steps.length!==want||result.steps.some(x=>x.state!=='observed-pass')||result.exits.some(x=>x.exit?.code!==0||x.exit?.signal!==null||(x.rendererErrors??[]).length))process.exitCode=1;
console.log(JSON.stringify({phase,steps:result.steps.map(x=>({label:x.label,state:x.state,error:x.message})),launches:result.launches.length,exits:result.exits,fatal:result.fatal},null,2));
