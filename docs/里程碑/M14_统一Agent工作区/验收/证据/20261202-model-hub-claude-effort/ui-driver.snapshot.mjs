import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {openElectron,pause} from '/Users/liubu/hx/4.uprxiao/SmartDD-bugfix/scripts/lib/electron-harness.mjs';

const repo='/Users/liubu/hx/4.uprxiao/SmartDD-bugfix',base='/private/tmp/willyou-claude-effort-20261202-vYgLSj';
const root=realpathSync(mkdtempSync(join(base,'app-run-'))),home=join(root,'home'),data=join(root,'data'),cwd=join(root,'project');
for(const d of [home,data,cwd,join(home,'.claude'),join(home,'.codex'),join(home,'.config')])mkdirSync(d,{recursive:true,mode:0o700});
const executable=realpathSync(join(repo,'release/mac-arm64/WillYou.app/Contents/MacOS/WillYou')),asar=join(executable,'../../Resources/app.asar');
const report={root,executable,asar:createHash('sha256').update(readFileSync(asar)).digest('hex'),checks:[],actions:[],screenshots:[],exits:[],started:new Date().toISOString(),layer:'Packaged Electron UI, synthetic previously verified canonical Model Hub metadata, no actual gateway requests'};
console.log('EVIDENCE',root,report.asar);
for(const k of Object.keys(process.env))if(/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK)/i.test(k))delete process.env[k];
const env={HOME:home,SMARTDD_CLI_HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),npm_config_cache:join(root,'npm-cache'),npm_config_offline:'true',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',NO_PROXY:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NODE_USE_ENV_PROXY:'1',PATH:['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].join(':')};
const ids=['claude-sonnet-5-5','claude-opus-5-5','claude-haiku-5-5','claude-fable-5-2'],declared='declared-effort-fixture',unknown='unknown-effort-fixture';
const levels=['默认','低','中等','高','更高','最高'];
let app,task,provider,profile,serverError;
const q=(fn,...args)=>app.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
const main=(fn,...args)=>app.mainEvaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')',{label:'model-effort-isolated-observation'});
async function wait(fn,label,ms=20000){const deadline=Date.now()+ms;let last;while(Date.now()<deadline){if(serverError)throw Error(serverError);last=await fn();if(last)return last;await pause(100);}throw Error('Timeout '+label+' last: '+JSON.stringify(last)?.slice(0,200));}
function check(label,actual,expected){report.checks.push({label,actual,expected,passed:JSON.stringify(actual)===JSON.stringify(expected)});assert.deepEqual(actual,expected,label);console.log('PASS',label);}
const yes=(name,v)=>check(name,!!v,true);
async function identity(){
 const id=await main(function(){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');return{pid:process.pid,exe:process.execPath,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:E.app.getPath('userData'),packaged:E.app.isPackaged};});
 assert.equal(id.pid,app.processId);assert.equal(realpathSync(id.exe),executable);assert.equal(id.home,home);assert.equal(id.cliHome,home);assert.equal(id.data,data);assert.equal(id.packaged,true);return id;
}
async function place(){const id=await identity();return main(function(pid,userData){const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==pid||E.app.getPath('userData')!==userData)throw Error('identity');const wins=E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.isVisible());if(wins.length!==1)throw Error('window identity');const win=wins[0],displays=E.screen.getAllDisplays(),secondary=displays.find(d=>d.id!==E.screen.getPrimaryDisplay().id),box=(secondary??E.screen.getPrimaryDisplay()).workArea,w=Math.min(1440,box.width),h=Math.min(900,box.height);win.setBounds({x:box.x+Math.max(0,Math.floor((box.width-w)/2)),y:box.y+Math.max(0,Math.floor((box.height-h)/2)),width:w,height:h});return{bounds:win.getBounds(),displayId:E.screen.getDisplayMatching(win.getBounds()).id,displays:displays.map(d=>({id:d.id,workArea:d.workArea}))};},id.pid,data);}
async function find(s,i=0,text=null){return q((s,i,t)=>{const e=[...document.querySelectorAll(s)].filter(el=>el.getBoundingClientRect().width&&el.getBoundingClientRect().height&&(t===null||el.textContent.trim()===t))[i];return !!e},s,i,text);}
async function click(s,i=0,text=null){
 await identity();await wait(()=>find(s,i,text),s+' '+(text??''),15000);
 const p=await q((s,i,t)=>{const e=[...document.querySelectorAll(s)].filter(el=>el.getBoundingClientRect().width&&el.getBoundingClientRect().height&&(t===null||el.textContent.trim()===t))[i];if(!e||e.disabled)return null;e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:null;},s,i,text);
 assert(p,'uncovered control '+s+' index '+i+' '+(text??''));for(const type of ['mouseMoved','mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...p,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});
 report.actions.push({selector:s,index:i,text,p});
}
async function key(key,code=key,windowsVirtualKeyCode=0,modifiers=0){for(const type of ['keyDown','keyUp'])await app.cdp('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,modifiers});}
async function theme(label,cls){await click('[data-testid="nav-settings"]');await click('.settings-nav button.nav-row',0,'外观');await click('[aria-label="主题"]');await click('[role="option"]',0,label);await wait(()=>q(c=>document.documentElement.classList.contains(c),cls),'theme');await wait(async()=>!(await find('[role="listbox"]')),'theme menu close');}
async function selectTask(){
 if(await q(()=>!!document.querySelector('.app.settings-mode')))await click('[data-testid="nav-home"]');
 const taskRow='[data-testid="sidebar-agent-task"][data-task-id="'+task.taskId+'"]';
 if(!await find(taskRow)){const projectRow='[data-testid="sidebar-project"][data-project-id="'+task.projectId+'"] [data-testid="sidebar-project-toggle"]';await wait(()=>find(projectRow),'project');if(await q(s=>document.querySelector(s)?.getAttribute('aria-expanded')!=='true',projectRow))await click(projectRow);}
 await click(taskRow);await wait(()=>q(t=>document.querySelector('.agent-task-head h1')?.textContent===t,task.title),'selected task');
}
async function shot(name){const path=join(root,name+'.png');await app.screenshot(path);report.screenshots.push(path);}
async function quitIsolated(){
 if(!app)return;
 const current=app;
 const id=await identity();
 const errors=current.rendererErrors.slice();
 try{await app.mainEvaluate(`(()=>{const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==${id.pid}||E.app.getPath('userData')!==${JSON.stringify(data)})throw Error('identity');setTimeout(()=>E.app.quit(),75);return true;})()`,{label:'model-effort-quit'});}
 catch(error){report.quitRequestError=String(error);}
 try{
  const exit=await current.waitForExit(20000);report.exits.push({exit,errors});
  assert.equal(exit.code,0);assert(!exit.signal);assert.equal(errors.length,0);
 }catch(error){report.exitError=String(error);await current.crash().catch(()=>{});throw error;}
 finally{writeFileSync(join(root,'app-'+report.exits.length+'.log'),current.logs());app=null;}
}
const snapshot=()=>app.invoke('agentTasks.snapshot',task.taskId);
const traits=()=>q(()=>[...document.querySelectorAll('.agent-picker .agent-picker-traits button')].map(e=>e.textContent.trim()));
const pressed=()=>q(()=>[...document.querySelectorAll('.agent-picker .agent-picker-traits button[aria-pressed=true]')].map(e=>e.textContent.trim()));
const menusel='.agent-picker';
const pill='.agent-task-view .agent-model-pill';
const current=()=>snapshot().then(s=>s.selection);
const readyMenu=()=>wait(()=>find(menusel),'model picker open');
const pickEffort=async label=>{await click('.agent-picker-traits button',0,label);await wait(async()=>JSON.stringify(await pressed())===JSON.stringify([label]),'effort '+label+' selected');};
async function pickModel(id,effort){
 await click('.agent-picker-list .agent-model-row[aria-label="'+id+'"]');
 await wait(async()=>{const s=await current();return s.model===id&&(effort===null?!s.effort:effort===undefined||s.effort===effort)},'persisted model '+id);
}
async function knownOptions(id,choice=null){
 await wait(async()=>JSON.stringify(await traits())===JSON.stringify(levels),'all five options for '+id);
 check(id+' shows exact five levels and default',await traits(),levels);
 yes(id+' does not show supplier-only notice',await q(()=>!document.querySelector('.agent-picker-traits')?.textContent.includes('由供应商决定')));
 if(choice)await wait(async()=>JSON.stringify(await pressed())===JSON.stringify([choice]),'remembered '+choice);
}
function seedVerified(){
 // Test-data setup, not the workflow under test. App has been normally closed.
 // The ordinary renderer save endpoint rightly refuses to accept forged verification.
 assert(root.startsWith(base+'/app-run-'));assert.equal(realpathSync(data),join(root,'data'));
 const raw=execFileSync('python3',['-c',`
import json,pathlib,sqlite3,sys
root=pathlib.Path(sys.argv[1]).resolve();db=(root/'data'/'smartdd.db').resolve()
assert root.parent==pathlib.Path('/private/tmp/willyou-claude-effort-20261202-vYgLSj') and root.name.startswith('app-run-') and db.parent==root/'data'
c=sqlite3.connect(str(db));c.row_factory=sqlite3.Row
r=c.execute('SELECT id,name,preset,endpoints,models FROM ai_providers WHERE id=?',(sys.argv[2],)).fetchone()
assert r and r['name']=='Model Hub fixture' and r['preset']=='ultracloud'
assert json.loads(r['endpoints'])=={'anthropic':'https://rjmodel.rjupc.com','responses':'https://rjmodel.rjupc.com/v1'}
models=json.loads(r['models'])
assert [m['id'] for m in models]==json.loads(sys.argv[3])
assert not list(c.execute('SELECT task_id FROM agent_tasks'))
for m in models:
    assert m['availability']['claude']=='untested'
    m['availability']={'claude':'available','codex':'unavailable'}
c.execute('UPDATE ai_providers SET models=? WHERE id=?',(json.dumps(models,ensure_ascii=False),r['id']))
c.commit()
assert c.execute('pragma integrity_check').fetchone()[0]=='ok'
assert not list(c.execute('pragma foreign_key_check'))
c.close()
print(json.dumps(models,ensure_ascii=False))
`,root,provider.id,JSON.stringify([...ids,declared,unknown])],{encoding:'utf8'});
 return JSON.parse(raw);
}
let phase='fixture initialization';
try{
 app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});
 report.firstIdentity=await identity();report.window=await place();
 await app.invoke('agents.refreshTools');
 const custom=await app.invoke('agents.customToolPath','claude','/Users/liubu/.local/bin/claude');assert(custom.tool?.installed);report.claudeVersion=custom.tool.version;
 const toolId=custom.tool.id;
 provider=await app.invoke('agents.saveProvider',{name:'Model Hub fixture',preset:'ultracloud',endpoints:{anthropic:'https://rjmodel.rjupc.com',responses:'https://rjmodel.rjupc.com/v1'},models:[
  ...ids.map(id=>({id,name:id})),{id:declared,name:declared,claude:{reasoningLevels:['low','high'],defaultReasoning:'high'}},{id:unknown,name:unknown}
 ]});
 assert(provider.models.every(m=>m.availability.claude==='untested'));assert.equal(provider.hasKey,false);
 await quitIsolated();
 report.fixtureModels=seedVerified();
 phase='start same isolated verified metadata';
 app=await openElectron({userData:data,executable,cwd:repo,env,inspectMain:true});report.identity=await identity();await place();
 await app.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 const view=(await app.invoke('agents.providers')).find(p=>p.id===provider.id);
 check('actual persisted available exact models have no effort metadata',view.models.slice(0,4).map(m=>[m.id,m.availability.claude,m.claude??null]),ids.map(id=>[id,'available',null]));
 profile=await app.invoke('agents.save',{name:'CC·MH fixture',toolId,source:'provider',providerId:provider.id,models:[...ids,declared,unknown],defaultModel:ids[0],isDefault:true});
 const project=await app.invoke('projects.create',{name:'Model effort independent QA',aliases:[],description:'synthetic',rulesPath:null},[{label:'work',path:cwd}]);
 const title='Model Hub 推理强度复验';task={...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title,profileId:profile.id,model:ids[1],tier:'ask'}),title,projectId:project.id};
 report.taskId=task.taskId;report.profileId=profile.id;
 await app.cdp('Page.reload');await app.waitFor('!!document.querySelector("[data-testid=nav-settings]")',20000,{navigation:true});
 await theme('浅色','ylight');await selectTask();
 phase='real task picker';
 await click(pill);await readyMenu();await knownOptions(ids[1],'默认');
 await shot('01-opus-default');
 await pickEffort('更高');await wait(async()=>(await current()).effort==='xhigh','actual selected xhigh persisted');
 check('Opus selection persisted in task',{model:(await current()).model,effort:(await current()).effort},{model:ids[1],effort:'xhigh'});
 await shot('02-opus-xhigh');
 await pickModel(ids[0],null);await knownOptions(ids[0],'默认');await pickEffort('高');await wait(async()=>(await current()).effort==='high','Sonnet high saved');
 await pickModel(ids[2],null);await knownOptions(ids[2],'默认');await pickEffort('低');await wait(async()=>(await current()).effort==='low','Haiku low saved');
 await pickModel(ids[3],null);await knownOptions(ids[3],'默认');await pickEffort('最高');await wait(async()=>(await current()).effort==='max','Fable max saved');
 await pickModel(ids[1],'xhigh');await knownOptions(ids[1],'更高');
 check('switching back restores Opus independent effort',(await current()).effort,'xhigh');
 await pickModel(declared,null);
 await wait(async()=>JSON.stringify(await traits())===JSON.stringify(['默认（高）','低','高']),'explicit declaration');
 check('supplier-declared subset wins',await traits(),['默认（高）','低','高']);
 await pickModel(unknown,null);await wait(()=>q(()=>!document.querySelector('.agent-picker')),'unknown model selection closes picker');
 await click(pill);await readyMenu();
 await wait(()=>q(()=>document.querySelector('.agent-picker-traits')?.textContent.includes('由供应商决定')),'unknown has supplier-only note');
 check('unknown models still have no fake options',await traits(),[]);
 await shot('03-unknown');
 await pickModel(ids[1],'xhigh');await knownOptions(ids[1],'更高');
 await pickEffort('默认');await wait(async()=>!(await current()).effort,'clear explicit effort on choosing default');
 yes('default does not force an artificial effort',!(await current()).effort);
 await pickEffort('中等');await wait(async()=>(await current()).effort==='medium','save explicit medium');
 await click(pill);await wait(()=>q(()=>!document.querySelector('.agent-picker')),'picker closed');
 await theme('深色','ydark');await selectTask();await click(pill);await knownOptions(ids[1],'中等');await shot('04-dark-remembered');
 phase='actual home picker';
 await click('[data-testid="nav-home"]');
 await wait(()=>find('.reference-home .agent-model-pill'),'home composer picker');
 await click('.reference-home .agent-model-pill');await readyMenu();
 if(!await q(()=>document.querySelector('.agent-picker-head b')?.textContent.includes('CC·MH fixture')))await click('.agent-picker-rail button[title*="CC·MH fixture"]');
 await wait(async()=>JSON.stringify(await traits())===JSON.stringify(levels),'home model options');
 check('home composer has the same five supported options',await traits(),levels);
 await pickEffort('更高');await shot('05-home');
 await click('[data-testid="nav-home"]');await selectTask();
 check('home-local choice does not override existing task model effort',(await current()).effort,'medium');
 phase='normal exit and SQLite confirmation';
 await quitIsolated();
 const saved=JSON.parse(execFileSync('python3',['-c','import json,sqlite3,sys; c=sqlite3.connect("file:"+sys.argv[1]+"?mode=ro",uri=True); print(c.execute("SELECT selection_json FROM agent_tasks WHERE task_id=?",(sys.argv[2],)).fetchone()[0])',join(data,'smartdd.db'),task.taskId],{encoding:'utf8'}));
 check('on-disk task selection after normal quit',[saved.model,saved.effort],[ids[1],'medium']);
 check('per-model persisted strengths',ids.map(id=>saved.modelEfforts[JSON.stringify([profile.id,id])]),['high','medium','low','max']);
 report.passed=true;
}catch(error){report.phase=phase;report.error=String(error.stack??error);report.startupLogs=error.electronStartupLogs;report.startupProcess=error.electronStartupProcess;console.error('FAILED',phase,report.error);if(app){try{await shot('failure');report.visible=await q(()=>document.body.innerText.slice(0,6000));if(task)report.observedSnapshot=await snapshot();}catch{}}}
finally{
 if(app){try{await quitIsolated();}catch(error){report.exitError=String(error);}}
 report.ended=new Date().toISOString();report.passed=!!report.passed&&report.exits.length===2&&report.exits.every(e=>e.exit.code===0&&!e.exit.signal&&!e.errors.length);
 writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2)+'\n');console.log('COMPLETE',report.passed,join(root,'result.json'));if(!report.passed)process.exitCode=1;
}
