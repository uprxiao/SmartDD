import assert from 'node:assert/strict';
import * as http from 'node:http';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const dir=realpathSync(dirname(process.argv[1])),root=realpathSync(dirname(dir)),pack=join(root,'DEV06-package-source');
const executable=join(root,'DEV37-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'),asar=join(root,'DEV37-release/mac-arm64/WillYou.app/Contents/Resources/app.asar');
const originalRoot=join(root,'DEV32-real-group-bridge'),data=join(originalRoot,'isolated-app-data'),home=join(originalRoot,'isolated-home'),out=join(root,'DEV37-original-restart-'+process.env.WY_RESTART_ORDINAL);
assert(['1','2'].includes(process.env.WY_RESTART_ORDINAL));assert(root.startsWith('/private/tmp/willyou-bot-development.')&&data===realpathSync(data)&&home===realpathSync(home)&&!existsSync(out)&&existsSync(executable)&&existsSync(asar));
for(const k of Object.keys(process.env))if(/(?:API.?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL)/i.test(k)||/^(?:ANTHROPIC_|OPENAI_|CLAUDE_|CODEX_|GOOGLE_|GEMINI_|DEEPSEEK_|RJMODEL_)/.test(k))delete process.env[k];
mkdirSync(out,{mode:0o700});
const {openElectron,pause}=await import(pathToFileURL(join(pack,'scripts/lib/electron-harness.mjs')).href);
const sha=b=>createHash('sha256').update(b).digest('hex'),result={schema:1,scope:'DEV37 real packaged App/reopen SAME original isolated Work exact stationary version; no storage seam, credential, provider call, or new business request',startedAt:new Date().toISOString(),asarSHA256:sha(readFileSync(asar)),providerDenyRequests:[],launches:[],steps:[]};
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
assert.equal(result.asarSHA256,process.env.WY_EXPECTED_ASAR);
const inspect=(closed=false)=>JSON.parse(execFileSync('/usr/bin/python3',[join(dir,'read-original-work.py'),...(closed?['closed']:[])],{encoding:'utf8',timeout:10000}));
const initial=JSON.parse(readFileSync(join(dir,'original-before.json'),'utf8'));
assert.deepEqual(inspect(true),initial,'original database changed after preflight');
const deny=http.createServer((req,res)=>{result.providerDenyRequests.push({time:new Date().toISOString(),method:req.method});save();req.resume();res.writeHead(503,{'content-type':'text/plain'}).end('offline isolated recovery; no forwarding');});
deny.listen(55440,'127.0.0.1');await once(deny,'listening');save();
let app,exit;
function assertOwned(){
 const expected=result.launches.at(-1);assert(expected?.info.pid===app.processId&&expected.info.data===data);
 assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),expected.os);
}

const shot=name=>app.screenshot(join(out,name+'.png'));
const step=(name,detail)=>{result.steps.push({name,state:'observed-pass',detail});save();};
const choose=(rows,keys)=>rows.map(v=>Object.fromEntries(keys.map(k=>[k,v[k]])));
function sameOriginal(s){
  assert.deepEqual(s.work,initial.work);assert.deepEqual(s.counts,initial.counts);
  assert.deepEqual(s.artifacts,initial.artifacts);assert.deepEqual(s.proofs,initial.proofs);assert.deepEqual(s.review,initial.review);assert.deepEqual(s.plans,initial.plans);
  assert.equal(s.run.id,initial.run.id);assert.equal(s.run.snapshot_id,initial.run.snapshot_id);assert.equal(s.run.current_plan_revision_id,initial.run.current_plan_revision_id);
  for(const [name,keys] of Object.entries({actors:['id','task_id','instance_id','instance_revision_id','work_run_id','node_key'],turns:['task_id','turn_id','run_id','native_turn_id'],runs:['task_id','run_id','binding_id','generation','pid','process_started_at'],admissions:['id','task_id','turn_id','run_id','member_id'],attempts:['id','node_key','member_id','agent_task_id','agent_run_id','agent_turn_id','delegation_id','agent_attempt_id','contract_digest'],budgets:['id','task_id','turn_id','issued_at']}))assert.deepEqual(choose(s[name],keys),choose(initial[name],keys),name);
}
async function actualReadUntil(){
 const deadline=Date.now()+45000;let latest;
 while(Date.now()<deadline){
  latest=inspect();sameOriginal(latest);
  if(latest.run.state==='awaiting-continue'&&latest.turns.at(-2).status==='unknown'&&latest.admissions.at(-2)?.drain?.unknownPrivateDrain&&latest.admissions.at(-2).state==='released'&&latest.admissions.at(-1).state==='queued')return latest;
  await pause(300);
 }
 result.lastObserved=latest;save();throw Error('Original positive private physical drain not observed');
}
try{
 app=await openElectron({userData:data,executable,cwd:pack,inspectMain:true,env:{HOME:home,SMARTDD_CLI_HOME:home,LANG:'en_US.UTF-8',TZ:'Asia/Singapore',SMARTDD_USER_DATA:data,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',NO_PROXY:'localhost,127.0.0.1',no_proxy:'localhost,127.0.0.1'}});
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exec:process.execPath,data:E.app.getPath('userData'),packaged:E.app.isPackaged,displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea})),windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible()}))}})()",{label:'private-original-recovery-identity',synchronous:true});
 assert.equal(info.pid,app.processId);assert.equal(realpathSync(info.exec),realpathSync(executable));assert.equal(info.data,data);assert.equal(info.packaged,true);
 result.launches.push({info,os:execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),observedViewport:await app.evaluate('({width:innerWidth,height:innerHeight})')});save();

 const first=await actualReadUntil();result.reopened=first;save();
 assert.equal(first.review.length,0);assert.equal(first.events.filter(x=>x.kind==='work-waits-explicit-continue').length,1);assert(!first.events.some(x=>x.kind==='work-delivery-verified'));
 assert.deepEqual(first.attempts,initial.attempts);assert.deepEqual(first.budgets,initial.budgets);assert.deepEqual(first.decisions,initial.decisions);assert.deepEqual(first.run,initial.run);
 assert.equal(first.attempts[0].state,'completed');assert.equal(first.attempts[1].state,'unknown');assert.equal(first.attempts[1].settled_at,null);
 const old=first.admissions.at(-2),drain=old.drain?.unknownPrivateDrain;assert.equal(old.id,initial.admissions.at(-2).id);assert.equal(old.reason,'actual-drain-verified-original-result-unknown');
 assert.equal(drain.taskId,old.task_id);assert.equal(drain.runId,old.run_id);assert.equal(drain.groupState,'stopped');
 assert.deepEqual(drain.root,{pid:61368,startedAt:'darwin-proc-v1:1796699944:821686'});assert.deepEqual(drain.processes,[{kind:'cli',pid:61368,startedAt:'darwin-proc-v1:1796699944:821686'},{kind:'bridge',pid:61379,startedAt:'darwin-proc-v1:1796699944:988576'}]);
 assert.equal(first.artifacts.length,2);assert.equal(first.proofs.length,1);assert.equal(first.nodes.find(n=>n.node_key==='card-review').state,'unknown');assert.equal(result.providerDenyRequests.length,0);
 assert.deepEqual(first.admissions,initial.admissions);step('Original reopened physical release and unresolved receipt stable after actual previous normal exit; no new issuance',{oldAdmissionId:old.id,drain,originalReviewerTurn:first.turns.at(-2),originalAttempt:first.attempts[1],budget:first.budgets.at(-1),workRun:first.run});

 const after=inspect();sameOriginal(after);
 assert.deepEqual(first,initial,'exact original state drift during restart');
 assert.deepEqual(after,initial,'unchanged original node, attempt, Work, budget and resources');
 step('Actual original Work/unknown node remained byte-identical upon DEV37 startup',{nodes:after.nodes,attempts:after.attempts.map(v=>({id:v.id,node:v.node_key,state:v.state})),providerDenyRequests:result.providerDenyRequests.length});
}catch(e){result.error={name:e.name,message:String(e.message).slice(0,1600)};if(app)try{await shot('actual-recovery-failure');}catch{};save();process.exitCode=1;}
finally{
 if(app){
  assertOwned();
  const list=await app.invoke('agentTasks.list').catch(()=>null); if(Array.isArray(list))result.taskStatuses=list.map(t=>({id:t.id,status:t.status}));
  result.quitRequest={pid:app.processId,at:new Date().toISOString(),note:'normal App quit request; if active task prompt appears, native identity/focus verification required'};save();
  try{
   await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Own App only');setTimeout(()=>E.app.quit(),80);return true})()",{label:'private-normal-quit'});
   exit=await app.waitForExit(45000);result.exit=exit;save();assert.equal(exit.code,0);assert.equal(exit.signal,null);
   await app.close();result.afterExit=inspect(true);sameOriginal(result.afterExit);assert.deepEqual(result.afterExit,initial,'exact original rows changed during idle quit');
  }catch(e){result.quitIssue={message:String(e.message).slice(0,600),nativeConfirmationNotAssumed:true};save();
   // Explicit test cleanup, not a business/normal exit or new system action.
   await app.close();result.cleanupFallback=true;process.exitCode=1;
  }finally{result.rendererErrors=app.rendererErrors.map(x=>({kind:x.kind??null}));}
 }
 await new Promise((resolve,reject)=>deny.close(e=>e?reject(e):resolve()));result.denyClosed=true;result.finishedAt=new Date().toISOString();save();
}
if(result.providerDenyRequests.length)process.exitCode=1;
console.log(JSON.stringify({steps:result.steps,issue:result.error??result.quitIssue??null,normalExit:result.exit??null,providerDenyRequests:result.providerDenyRequests.length},null,2));
