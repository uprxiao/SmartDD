import assert from 'node:assert/strict';
import { verifyPreparedStop } from './verify-prepared-stop.mjs';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openElectron } from '../../prep-fef791bc6/electron-harness.mjs';
import { redirectHome } from '../../prep-fef791bc6/home-redirect-main.mjs';

const candidate='/private/tmp/willyou-m14-stage6.WRvdST';
const [attempt,sourceCommit,expectedAsar]=process.argv.slice(2);
assert.match(attempt,/^\/private\/tmp\/willyou-m14-stage6\.WRvdST\/g03\/attempt-\d{3}$/);
assert.match(sourceCommit,/^[a-f0-9]{40}$/);
assert.match(expectedAsar,/^[a-f0-9]{64}$/);
assert.equal(readFileSync(join(candidate,'source-commit.txt'),'utf8').trim(),sourceCommit);
assert.equal(realpathSync(process.cwd()),join(candidate,'source'));
assert.deepEqual(Object.keys(process.env).filter(key=>/ANTHROPIC|OPENAI|CODEX|CLAUDE|DEEPSEEK|PROXY/.test(key)),[]);
const bundle=join(candidate,'package/mac-arm64/WillYou.app');
assert.equal(realpathSync(bundle),bundle);
const executable=join(bundle,'Contents/MacOS/WillYou');
const native='/Users/liubu/.local/share/claude/versions/2.1.326';
const identityReader=join(bundle,'Contents/Resources/native/willyou-process-identity');
for(const path of [executable,identityReader,native])assert.equal(realpathSync(path),path);
const digest=path=>execFileSync('/usr/bin/shasum',['-a','256',path],{encoding:'utf8',timeout:15000}).split(/\s+/)[0];
const asar=digest(join(bundle,'Contents/Resources/app.asar'));
assert.equal(asar,expectedAsar);
const kernel=pid=>JSON.parse(execFileSync(identityReader,[String(pid)],{encoding:'utf8',timeout:3000}));

mkdirSync(attempt,{mode:0o700});
const root=realpathSync(mkdtempSync(join(attempt,'runtime-')));
const home=join(root,'home'),data=join(root,'data'),project=join(root,'project'),probe=join(root,'probe');
for(const path of [home,data,project,probe,join(home,'.claude')])mkdirSync(path,{mode:0o700});
const wrapper=join(probe,'claude');
copyFileSync(fileURLToPath(new URL('./version-gate.py',import.meta.url)),wrapper);
chmodSync(wrapper,0o700);
const ledger=join(probe,'version-events.jsonl');
const rootNonce=randomUUID();
const marker='A04_LOCAL_PREPARE_'+rootNonce;
const model='a04-claude-synthetic';
const origin='http://127.0.0.1:3425';
const result={sourceCommit,asar,executable,root,native,nativeSha256:digest(native),wrapperSha256:digest(wrapper),phase:'isolated runtime',modelRequests:[],actions:[],passed:false};
let app,owner,taskId,gate,listener=false,releaseWritten=false;

function scope(armed){
  writeFileSync(join(probe,'scope.tmp'),JSON.stringify({offline:false,owner,taskId,nonce:armed?rootNonce:null}),{mode:0o600});
  renameSync(join(probe,'scope.tmp'),join(probe,'scope.json'));
}
function readProbe(){
  if(!existsSync(ledger))return[];
  return readFileSync(ledger,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
}
function release(){
  if(releaseWritten)return;
  writeFileSync(join(probe,'release.tmp'),rootNonce,{mode:0o600});
  renameSync(join(probe,'release.tmp'),join(probe,'release'));
  releaseWritten=true;
  result.releasedAtMs=Date.now();
}
function sql(query,args=[],immutable=false){
  const db=join(data,'smartdd.db');
  assert.equal(realpathSync(db),db);
  const py='import sqlite3,json,pathlib,sys;c=sqlite3.connect(pathlib.Path(sys.argv[1]).as_uri()+"?mode=ro"+("&immutable=1" if sys.argv[4]=="true" else ""),uri=True,timeout=0.25);c.row_factory=sqlite3.Row;print(json.dumps([dict(r) for r in c.execute(sys.argv[2],json.loads(sys.argv[3]))]))';
  return JSON.parse(execFileSync('/Applications/Xcode.app/Contents/Developer/usr/bin/python3',['-c',py,db,query,JSON.stringify(args),String(immutable)],{encoding:'utf8',timeout:1500}));
}
const runs=(immutable=false)=>sql('SELECT run_id,state,owner_pid,owner_started_at,pid,process_started_at,ended_at,error_code FROM capability_runs WHERE task_id=? ORDER BY started_at',[taskId],immutable);
const events=()=>sql("SELECT seq,event_type,json_extract(payload,'$.runId') AS run_id FROM agent_events WHERE task_id=?",[taskId]);
const turns=()=>sql("SELECT turn_id,client_input_id,run_id,native_turn_id,status,error_code FROM agent_turns WHERE task_id=? AND json_extract(input_ref,'$.text')=?",[taskId,marker]);
const processes=(runId,immutable=false)=>sql('SELECT run_id,kind,state,pid,process_started_at,armed_at,attached_at,ended_at FROM capability_run_processes WHERE run_id=?',[runId],immutable);
const bridges=runId=>sql('SELECT bridge_id,evidence_hash,observed_at FROM capability_bridge_observations WHERE run_id=?',[runId]);
const preparations=runId=>sql('SELECT evidence_hash,prepared_at FROM capability_run_preparations WHERE run_id=?',[runId]);
const snapshots=runId=>sql("SELECT json_extract(s.snapshot_json,'$.kind') kind FROM capability_runs r JOIN agent_capability_sessions s ON s.capability_session_id=r.capability_session_id WHERE r.run_id=?",[runId]);
const q=selector=>'document.querySelector('+JSON.stringify(selector)+')';

async function until(fn,label,timeout=10000){
  const end=Date.now()+timeout;
  while(Date.now()<end){
    const value=await fn();
    if(value)return value;
    await new Promise(resolve=>setTimeout(resolve,60));
  }
  throw Error('Timed out: '+label);
}
async function click(selector,timeout=10000){
  const visiblePoint=`(() => {const e=${q(selector)};if(!e||e.disabled)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return r.width>0&&r.height>0&&e.contains(document.elementFromPoint(x,y))?{x,y}:null})()`;
  await app.waitFor('Boolean('+visiblePoint+')',timeout);
  assert.deepEqual(kernel(app.processId),owner);
  const coords=await app.evaluate(visiblePoint);
  assert(coords);
  for(const type of ['mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...coords,button:'left',clickCount:1});
  result.actions.push({selector,...coords,atMs:Date.now(),owner});
}
async function screenshot(name){
  await app.screenshot(join(attempt,name+'.png'));
}

const server=createServer(async(request,response)=>{
  try{
    if(request.url?.endsWith('/models')){
      response.setHeader('content-type','application/json');
      return response.end(JSON.stringify({data:[{id:model}]}));
    }
    assert.equal(request.method,'POST');
    assert(request.url?.endsWith('/messages'));
    const chunks=[];
    for await(const chunk of request)chunks.push(chunk);
    const body=JSON.parse(Buffer.concat(chunks).toString());
    result.modelRequests.push({atMs:Date.now(),model:body.model,hasOldMarker:JSON.stringify(body.messages??[]).includes(marker)});
    assert.equal(body.model,model);
    response.writeHead(200,{'content-type':'text/event-stream'});
    const emit=(type,value)=>response.write('event: '+type+'\ndata: '+JSON.stringify({type,...value})+'\n\n');
    emit('message_start',{message:{type:'message',id:'msg_a04',role:'assistant',model,content:[],stop_reason:null,usage:{input_tokens:1,output_tokens:0}}});
    emit('content_block_start',{index:0,content_block:{type:'text',text:''}});
    emit('content_block_delta',{index:0,delta:{type:'text_delta',text:'A04 synthetic response'}});
    emit('content_block_stop',{index:0});
    emit('message_delta',{delta:{stop_reason:'end_turn'},usage:{output_tokens:1}});
    emit('message_stop',{});
    response.end();
  }catch(error){
    result.fixtureServerError=String(error);
    if(!response.headersSent)response.writeHead(500);
    response.end();
  }
});

try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3425,'127.0.0.1',resolve);});
  listener=true;
  app=await openElectron({executable,userData:data,env:{
    HOME:home,CLAUDE_CONFIG_DIR:join(home,'.claude'),CODEX_HOME:join(home,'.codex'),TMPDIR:root,
    ANTHROPIC_API_KEY:'a04-private-synthetic',
    NO_PROXY:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',
  },inspectMain:true,startupMainHook:info=>redirectHome({...info,home})});
  result.isolation=await app.mainEvaluate(`(() => {const {app}=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return [app.isPackaged,app.getPath('userData'),app.getPath('home'),process.execPath,process.pid]})()`);
  assert.deepEqual(result.isolation,[true,data,home,executable,app.processId]);
  owner=kernel(app.processId);
  assert.equal(owner.state,'running');
  assert(owner.startedAt);
  result.owner=owner;
  scope(false);
  await app.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  result.phase='native tool and independent project setup';
  const registered=await app.invoke('agents.customToolPath','claude',wrapper);
  assert.equal(registered.error,null);
  assert.equal(registered.tool.version,'2.1.326');
  assert(registered.tool.id);
  const registeredProject=await app.invoke('projects.create',{name:'A04 prepare isolated project',aliases:[],description:'',rulesPath:null},[{label:'work',path:project}]);
  const provider=await app.invoke('agents.saveProvider',{name:'A04 private Claude',preset:'magpie',endpoints:{anthropic:origin+'/'},models:[{id:model,name:model}]});
  const profile=await app.invoke('agents.save',{name:'A04 private Claude',toolId:registered.tool.id,source:'provider',
    providerId:provider.id,models:[model],defaultModel:model,isDefault:true});
  const task=await app.invoke('agentTasks.create',{projectId:registeredProject.id,dirId:registeredProject.dirs[0].id,cwd:project,
    profileId:profile.id,model,tier:'ask',title:'M14-A04 prepare'});
  taskId=task.taskId;
  assert.match(taskId,/^[a-f0-9-]{36}$/);
  result.taskId=taskId;
  await click('[data-testid="nav-settings"]');
  const toggle='[data-testid="m14-toggle"]';
  if(!((await app.evaluate(q(toggle)+'?.textContent'))??'').includes('已开启'))await click(toggle);
  await app.waitFor(q(toggle)+"?.textContent.includes('已开启')",10000);
  await click('[data-testid="nav-home"]');
  await click('[data-testid="sidebar-agent-task"][data-task-id="'+taskId+'"]');
  const editor='.agent-composer textarea';
  await click(editor);
  await app.cdp('Input.insertText',{text:marker});
  assert.equal(await app.evaluate(q(editor)+'?.value'),marker);
  assert.deepEqual(runs(),[]);
  scope(true);
  result.phase='await the run-bound second native version response';
  await click('.agent-composer button[type="submit"]');
  gate=await until(()=>readProbe().find(row=>row.event==='gate-ready'&&row.nonce===rootNonce),'exact scoped version gate');
  result.gate=gate;
  const sameScope=readProbe().filter(row=>row.nonce===rootNonce);
  const relevant=sameScope.filter(row=>['first-source-probe','gate-ready'].includes(row.event));
  assert.deepEqual(relevant.map(row=>row.event),['first-source-probe','gate-ready']);
  assert.deepEqual(gate.firstProbe,relevant[0].probe);
  assert(relevant[0].baseConfig&&relevant[0].runId===null&&relevant[0].ancestors.includes(owner.pid));
  assert.deepEqual(gate.owner,owner);
  assert.equal(gate.ownerExecutable,executable);
  assert(gate.ancestors.includes(owner.pid)&&gate.run.task_id===taskId&&gate.run.state==='preparing');
  assert.equal(gate.run.pid,null);
  assert.equal(gate.run.process_started_at,null);
  assert.equal(gate.nativeVersionAfter.state,'stopped');
  assert.deepEqual(kernel(gate.gateProbe.pid),gate.gateProbe);
  const runId=gate.run.run_id;
  result.beforeStop={runs:runs(),turns:turns(),events:events(),processes:processes(runId),bridges:bridges(runId),preparations:preparations(runId),snapshots:snapshots(runId)};
  const preparingEvent=result.beforeStop.events.find(event=>event.event_type==='run.preparing'&&event.run_id===runId);
  assert(preparingEvent&&result.beforeStop.turns.length===1);
  assert.equal(result.beforeStop.runs.find(run=>run.run_id===runId)?.pid,null);
  assert.deepEqual(result.beforeStop.processes,[]);
  assert.deepEqual(result.beforeStop.bridges,[]);
  assert.deepEqual(result.beforeStop.preparations,[]);
  assert.deepEqual(result.beforeStop.snapshots,[{kind:'run_preparing'}]);
  assert.deepEqual(result.modelRequests,[]);
  result.phase='actual CDP stop while gate is held';
  await click('.agent-stop-run[title="停止本轮"]',2000);
  const stopped=await until(()=>events().find(event=>event.event_type==='task.user_stopped'&&event.seq>preparingEvent.seq),'actual host stop event',2200);
  result.stop={event:stopped,atMs:Date.now(),heldGate:kernel(gate.gateProbe.pid),runs:runs()};
  assert.deepEqual(result.stop.heldGate,gate.gateProbe);
  assert.equal(result.stop.runs.find(run=>run.run_id===runId)?.pid,null);
  assert.deepEqual(result.modelRequests,[]);
  release();
  result.phase='await the exact original run and gate settle';
  await until(()=>readProbe().some(row=>row.event==='gate-released'&&row.run.run_id===runId),'the exact gate forwarding native stdout',3500);
  await until(()=>runs().find(run=>run.run_id===runId&&run.ended_at),'the original run terminal state',18000);
  result.afterStop={runs:runs(),turns:turns(),events:events(),processes:processes(runId),bridges:bridges(runId),preparations:preparations(runId),snapshots:snapshots(runId)};
  await screenshot('10-stop-preparing');
  assert(result.afterStop.events.some(event=>event.event_type==='run.ended'&&event.run_id===runId&&event.seq>stopped.seq));
  const oldTurnId=result.beforeStop.turns[0].turn_id;
  assert.equal(result.afterStop.turns.length,1);
  assert.equal(result.afterStop.turns[0].turn_id,oldTurnId);
  assert.equal(result.afterStop.turns[0].client_input_id,result.beforeStop.turns[0].client_input_id);
  assert.equal(result.afterStop.turns[0].native_turn_id,null);
  assert(!result.modelRequests.some(request=>request.hasOldMarker),'stopped input must never reach the native model');
  assert(!result.fixtureServerError);
  result.lateForks=readProbe().filter(row=>row.event==='native-fork'&&row.runId===runId);
  result.lateActive=result.afterStop.events.filter(event=>event.event_type==='run.active'&&event.run_id===runId);
  const savedRun=result.afterStop.runs.find(run=>run.run_id===runId);
  verifyPreparedStop(result, savedRun);
  result.passed=true;
}catch(error){
  result.error=String(error?.stack??error);
  if(app&&owner)try{await screenshot('99-failure');}catch{}
}finally{
  release();
  if(app&&!owner){
    try{result.unverifiedCleanup=await app.crash();}catch(error){result.cleanupError=String(error);}
  }else if(app){
    try{
      const tasks=await app.invoke('agentTasks.list');
      result.beforeQuit=tasks.map(({taskId,status})=>({taskId,status}));
      await app.mainEvaluate(`(() => {const {app}=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
        if(app.getPath('userData')!==${JSON.stringify(data)}||process.pid!==${owner.pid})throw Error('Wrong isolated App');
        setTimeout(()=>app.quit(),50);return true})()`);
      result.exit=await app.waitForExit(24000);
    }catch(error){
      result.quitError=String(error);
      try{result.forcedIsolatedCleanup=await app.crash();}catch(error){result.cleanupError=String(error);}
    }
    result.rendererErrors=app.rendererErrors;
  }
  if(listener){
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
  result.probeEvents=readProbe();
  const watched=[owner,...result.probeEvents.flatMap(row=>[row.probe,row.gateProbe,row.nativeVersionProcess])].filter(Boolean);
  result.exactProcessesAfter=[...new Map(watched.map(row=>[row.pid,row])).values()].map(born=>({born,after:kernel(born.pid)}));
  result.passed=Boolean(result.passed&&result.exit?.code===0&&result.exit.signal===null&&!server.listening&&!result.rendererErrors?.length&&
    result.exactProcessesAfter.every(({born,after})=>after.state==='stopped'||(after.state==='running'&&after.startedAt!==born.startedAt)));
  if(taskId&&existsSync(join(data,'smartdd.db'))){
    try{result.afterExitDb={runs:runs(true),processes:processes(result.beforeStop.runs[0].run_id,true)};}catch(error){result.afterExitDbError=String(error);}
  }
  writeFileSync(join(attempt,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify({attempt,phase:result.phase,passed:result.passed,exit:result.exit,gate:result.gate?.run,
    modelRequests:result.modelRequests.length,error:result.error}));
}
if(!result.passed)process.exitCode=2;
