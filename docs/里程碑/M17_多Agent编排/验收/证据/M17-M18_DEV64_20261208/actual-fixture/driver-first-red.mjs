import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {existsSync,readFileSync,realpathSync,lstatSync,mkdirSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const D=realpathSync(dirname(process.argv[1])),R=dirname(D),F=realpathSync(join(R,'DEV64-source')),A=realpathSync(readFileSync(join(D,'root.txt'),'utf8').trim());
const O=join(D,process.argv[2]||'actual-1'),data=join(A,'data'),home=join(A,'home'),database=join(data,'smartdd.db');
assert(D.endsWith('/DEV64-actual-owner')&&A.startsWith('/private/tmp/willyou-dev64-owner-')&&realpathSync(data)===data&&realpathSync(home)===home&&!existsSync(O));mkdirSync(O,{mode:0o700});
const input=JSON.parse(readFileSync(join(D,'package-input.json'),'utf8')),pack=realpathSync(join(R,'DEV64-release/mac-arm64/WillYou.app'));
const executable=join(pack,'Contents/MacOS/WillYou'),native=join(pack,'Contents/Resources/native/willyou-process-identity'),asar=join(pack,'Contents/Resources/app.asar');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');assert.equal(sha(asar),input.asar);assert.equal(sha(executable),input.executable);assert.equal(sha(native),input.nativeIdentity);
assert.equal(sha(join(F,'src/main/db/database-access-gate.ts')),input.gateSource);assert.equal(sha(join(D,'probe-build/guard-probe.cjs')),input.guardProbe);
const {openElectron}=await import(pathToFileURL(join(F,'scripts/lib/electron-harness.mjs')).href);
const result={scope:'DEV64 positive isolated actual packaged startup and lifetime owner guard without starting another business App; exact guard-only candidate, no native model, provider, credentials or user business data',input,A,data,stages:[],exits:[]};
const save=()=>writeFileSync(join(O,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
let app=null,owned=null;
const identity=pid=>JSON.parse(execFileSync(native,[String(pid)],{encoding:'utf8',timeout:3000}));
const fileIdentity=()=>{const s=lstatSync(join(data,'.business-host-owner.sqlite')),r=lstatSync(data);assert(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1);return {root:{path:data,dev:r.dev,ino:r.ino},gate:{dev:s.dev,ino:s.ino}};};
const q=(sql,closed=false)=>{const target=closed?pathToFileURL(database).href+'?mode=ro&immutable=1':database;const s=execFileSync('/usr/bin/sqlite3',['-readonly','-json',target,sql],{encoding:'utf8',timeout:10000,maxBuffer:10*1024*1024}).trim();return s?JSON.parse(s):[];};
const epochRows=(closed=false)=>q('SELECT * FROM business_host_epochs ORDER BY rowid',closed);
const critical=['tasks','agent_tasks','agent_turns','capability_runs','agent_delegations','agent_requests','schedule_occurrences','bot_work_runs','bot_admissions','bot_budget_operations','bot_actual_results','app_secrets','ai_providers','bot_native_profile_probes'];
const business=(closed=false)=>Object.fromEntries(critical.map(t=>{const rows=q('SELECT count(*) n FROM '+t,closed);assert.equal(rows[0].n,0,t);return [t,rows[0].n];}));
const walGone=()=>!existsSync(database+'-wal')&&!existsSync(database+'-shm');
function probe(expected,label){
  const env={HOME:join(A,'driver-home'),PATH:'/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin',TMPDIR:join(A,'tmp'),NODE_PATH:join(R,'DEV06-package-source','node_modules'),ELECTRON_RUN_AS_NODE:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost'};
  const r=spawnSync(executable,[join(D,'probe-build/guard-probe.cjs'),data],{cwd:D,env,encoding:'utf8',timeout:10000});const row={label,status:r.status,signal:r.signal,pid:r.pid,stdout:r.stdout,stderr:r.stderr,error:r.error?.message??null};result.stages.push({probe:row});save();
  assert.equal(r.error,undefined);assert.equal(r.signal,null);assert.equal(r.status,expected==='blocked'?3:0);const obj=JSON.parse(r.stdout.trim());assert.equal(obj.state,expected);assert.equal(obj.pid,r.pid);
  if(expected==='blocked')assert(obj.message.includes('已有运行中的 WillYou 宿主'));
  else{assert.equal(obj.root,data);const b=JSON.parse(obj.binding),id=fileIdentity();assert.deepEqual(b.root,id.root);assert.deepEqual(b.gate,id.gate);}
  assert.equal(identity(r.pid).state,'stopped');return obj;
}
async function boot(n){
 assert(!app);
 app=await openElectron({userData:data,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,SMARTDD_USER_DATA:data,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',TMPDIR:join(A,'tmp'),XDG_CONFIG_HOME:join(A,'config'),XDG_DATA_HOME:join(A,'xdg-data'),XDG_CACHE_HOME:join(A,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost'}});
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exe:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,home:process.env.HOME,cli:process.env.SMARTDD_CLI_HOME,secretNames:Object.keys(process.env).filter(k=>/(^|_)(API_KEY|AUTH_TOKEN|ACCESS_TOKEN|PASSWORD|SECRET)(_|$)/.test(k)),displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'owner-guard actual isolated app identity',synchronous:true});
 assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exe),executable);assert.equal(info.data,data);assert.equal(info.home,home);assert.equal(info.cli,home);assert.equal(info.packaged,true);assert.deepEqual(info.secretNames,[]);
 const target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.type,'page');assert(target.url.includes('/DEV64-release/mac-arm64/WillYou.app/Contents/Resources/app.asar/out/renderer/index.html'));
 await app.waitFor('Boolean(window.electronAPI&&document.querySelector("[data-testid=nav-settings]"))',12000);
 const birth=identity(info.pid);assert.equal(birth.state,'running');assert.equal(birth.pid,info.pid);const rows=epochRows();assert.equal(rows.length,n);const cur=rows.at(-1);assert.equal(cur.owner_pid,info.pid);assert.equal(cur.owner_started_at,birth.startedAt);const binding=JSON.parse(cur.gate_binding),id=fileIdentity();assert.deepEqual(binding.root,id.root);assert.deepEqual(binding.gate,id.gate);
 assert.equal(q('SELECT count(*) n FROM __drizzle_migrations')[0].n,56);const b=business();owned={n,info,target,birth,epochRows:rows,physical:id};result.stages.push({boot:owned,business:b});await app.screenshot(join(O,`actual-startup-${n}.png`));save();return owned;
}
async function stop(label){
 assert(app&&owned);const current=app,who=owned;let error=null,exit=null;
 const state=await current.invoke('agentTasks.list');assert.deepEqual(state,[]);
 try{await current.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),50);return true})()",{label:'owned normal quit'});}catch(e){error=String(e);}
 try{exit=await current.waitForExit(25000);}catch(e){error=(error||'')+String(e);await current.close();}
 const logs=current.logs();writeFileSync(join(O,`instance-${who.n}.log.txt`),logs,{mode:0o600});result.exits.push({label,requestError:error,exit,rendererErrors:current.rendererErrors,birthAfter:identity(who.info.pid),debugPorts:[...logs.matchAll(/(?:127\.0\.0\.1|localhost):(\d+)\//g)].map(m=>Number(m[1]))});
 await current.close();app=null;owned=null;save();assert.equal(exit?.code,0);assert.equal(exit?.signal,null);assert.equal(identity(who.info.pid).state,'stopped');assert(walGone());business(true);return exit;
}
try{
 assert(!existsSync(database)&&!existsSync(join(data,'.business-host-owner.sqlite')));
 const first=await boot(1);const before=epochRows(),beforeBusiness=business();const denied=probe('blocked','same canonical root, only candidate guard; no business host');assert.equal(identity(first.info.pid).state,'running');assert.deepEqual(epochRows(),before);assert.deepEqual(business(),beforeBusiness);assert.deepEqual(fileIdentity(),first.physical);result.stages.push({liveNoChange:true,denied});save();
 await stop('first exact owned normal exit');assert.deepEqual(epochRows(true),before);const released=probe('acquired','same physical lifetime guard after real exit');assert.deepEqual(fileIdentity(),first.physical);assert.deepEqual(epochRows(true),before);result.stages.push({postExitSameGate:released});save();
 const second=await boot(2);assert.deepEqual(second.epochRows[0],before[0]);assert.notEqual(second.epochRows[1].instance_id,before[0].instance_id);assert.notEqual(second.info.pid,first.info.pid);assert.deepEqual(second.physical,first.physical);probe('blocked','new real App also retains the same lifetime guard');await stop('second exact owned normal exit');
 assert.deepEqual(epochRows(true),second.epochRows);result.final={success:true,physical:fileIdentity(),epochs:epochRows(true),business:business(true),walGone:walGone()};save();
}catch(e){result.error={message:String(e),stack:e.stack};save();if(app){try{if(owned){await app.screenshot(join(O,'failure.png'));await stop('failed-check cleanup');}else await app.close();}catch(x){result.cleanupError=String(x);}}process.exitCode=1;}
finally{if(app)await app.close();result.finishedAt=new Date().toISOString();save();}
