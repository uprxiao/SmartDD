import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {once} from 'node:events';
import * as fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {finished} from 'node:stream/promises';
import {openElectron, pause} from '/Users/hx/hx/hxWork/SmartDD/scripts/lib/electron-harness.mjs';

const base = '/private/tmp/willyou-e05-magpie.ingg6w47';
assert.equal(fs.realpathSync(base), base);
const kind = process.argv[2];
assert(['preflight', 'live'].includes(kind));
const root = path.join(base, kind);
fs.mkdirSync(root, {mode:0o700});
const home = path.join(root, 'home');
const userData = path.join(root, 'userData');
const working = path.join(root, 'work');
const homeDirs = ['tmp','config','data','state','cache','.codex','.claude'];
for(const d of [home, userData, working, ...homeDirs.map(n => path.join(home,n))]) fs.mkdirSync(d,{mode:0o700});
const pack = '/private/tmp/willyou-m17-full-cd4lle9o/a059-hg4fq09s/recovery-package/mac-arm64/WillYou.app';
const exe = pack+'/Contents/MacOS/WillYou';
const asar = pack+'/Contents/Resources/app.asar';
const witness = pack+'/Contents/Resources/native/willyou-process-identity';
const sha = input => createHash('sha256').update(input).digest('hex');
const asarSha256 = sha(fs.readFileSync(asar));
assert.equal(asarSha256, 'd94618b680f49e706aa41042b1f35da8de81fadd66836eb2a51f6404d69808ee');
const cli = '/private/tmp/willyou-claude-2.1.334-c5DgDg7h/claude';
assert.equal(sha(fs.readFileSync(cli)), '99400f510692e6ff7ce1a5b816c2e88ad5ac8f67e4aac6dfca57d3ac6f6a127d');
const model = 'claude-opus-5-5';
const effort = 'high';
const endpoint = 'http://127.0.0.1:3425';
const exactUpstream = 'https://configured-gateway.invalid/v1/messages';
const evidence = {kind, asarSha256, model, effort, at:new Date().toISOString(), forwarded:[], directory:0, denied:0, unexpected:0, phase:'preparing'};
const checkpoint = () => {
  fs.writeFileSync(path.join(root,'result.tmp'), JSON.stringify(evidence,null,2)+'\n', {mode:0o600});
  fs.renameSync(path.join(root,'result.tmp'),path.join(root,'result.json'));
};
const phase = value => { evidence.phase = value; checkpoint(); console.log(value); };
const identity = pid => JSON.parse(execFileSync(witness,[String(pid)],{encoding:'utf8',timeout:3500,stdio:['ignore','pipe','ignore']}));
let app, owner, key, roleCode, inFlight = false, stopForward = false, appStage = 'connecting';
const seen = new Set();
const syntheticSse = [
  {type:'message_start'},
  {type:'content_block_start',index:0, content_block:{type:'tool_use',name:'wy_ping',input:{}}},
  {type:'content_block_stop',index:0},
  {type:'message_stop'},
].map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join('');
function ownedSocket(req) {
  if(!owner || req.socket.remoteAddress!=='127.0.0.1') return false;
  const id = identity(owner.pid);
  if(id.state!=='running' || id.startedAt!==owner.startedAt) return false;
  const socket = 'n127.0.0.1:'+req.socket.remotePort+'->127.0.0.1:3425';
  return execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(owner.pid),'-iTCP','-Fn'],{encoding:'utf8',timeout:4000,stdio:['ignore','pipe','ignore']}).split('\n').includes(socket);
}
async function readBody(req) {
  let bytes=0;
  const chunks=[];
  for await(const chunk of req) {
    bytes+=chunk.length;
    assert(bytes <= 8 * 1024 * 1024);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const acceptedNames = new Set(['mcp__wy_native_probe__wy_work_context','mcp__wy_native_probe__wy_work_input','mcp__wy_native_probe__wy_work_submit_fixture']);
function classifier(body, headers, isCount) {
  const names = body.tools?.map(t=>t.name) ?? [];
  if(body.model!==model || (!isCount && body.stream!==true) || !Array.isArray(body.messages)) return null;
  if(appStage==='connecting' && !isCount && names.length===1 && names[0]==='wy_ping' &&
    body.messages.length===1 && body.messages[0].role==='user' &&
    body.messages[0].content==='Call the wy_ping tool exactly once.') return 'ping';
  const observedRole=JSON.stringify(body.system)?.match(/WY-NATIVE-[a-f0-9-]{36}/i)?.[0];
  if (appStage==='qualifying' && (isCount || body.output_config?.effort===effort) &&
    names.every(name=>acceptedNames.has(name)) && new Set(names).size===names.length &&
    headers['anthropic-version']==='2023-06-01' && observedRole && (!roleCode || observedRole===roleCode)) {
    roleCode=observedRole;
    return isCount ? 'count' : 'qualification';
  }
  return null;
}
const deny = (res,status) => {
  res.writeHead(status, {'Content-Type':'application/json'});
  res.end(JSON.stringify({type:'error',error:{type:'invalid_request_error',message:'Outside this isolated test scope'}}));
};
const relay = createServer(async (req,res) => {
  let item;
  try {
    if (req.headers.authorization !== 'Bearer magpie-claude' || !ownedSocket(req)) {
      evidence.denied++; checkpoint(); return deny(res,403);
    }
    if (req.method==='GET' && req.url==='/v1/models' && appStage==='connecting') {
      evidence.directory++; checkpoint();
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify({data:[{id:model,display_name:'Claude Opus 5.5',max_input_tokens:400000,capabilities:{effort:{supported:true,high:{supported:true},default_level:effort}}}]}));
      return;
    }
    const incoming = new URL(req.url,endpoint);
    const isCount = incoming.pathname==='/v1/messages/count_tokens';
    if(req.method!=='POST' || (!isCount && incoming.pathname!=='/v1/messages') || !['','?beta=true'].includes(incoming.search)) { evidence.unexpected++; checkpoint(); return deny(res,403); }
    const bytes = await readBody(req);
    const requestBody = JSON.parse(bytes);
    const classification = classifier(requestBody,req.headers,isCount);
    if(!classification) {
      evidence.unexpected++;
      evidence.lastShape = {matchingModel:requestBody.model===model,stream:requestBody.stream===true,effortMatches:requestBody.output_config?.effort===effort,toolCount:Array.isArray(requestBody.tools)?requestBody.tools.length:null,allToolsInScope:Array.isArray(requestBody.tools)&&requestBody.tools.every(t=>acceptedNames.has(t.name)),roleCodePresent:/WY-NATIVE-[a-f0-9-]{36}/i.test(JSON.stringify(requestBody.system))};
      checkpoint();return deny(res,403);
    }
    if(kind==='preflight') {
      assert.equal(classification,'ping');
      evidence.syntheticConnectivity = (evidence.syntheticConnectivity??0)+1;
      checkpoint();
      res.writeHead(200,{'Content-Type':'text/event-stream'});
      return res.end(syntheticSse);
    }
    const fingerprint = sha(Buffer.concat([Buffer.from(classification+' '),bytes]));
    if(stopForward || inFlight || seen.has(fingerprint) || (classification==='ping' && evidence.forwarded.length) || evidence.forwarded.length>=40) {
      evidence.prevented=(evidence.prevented??0)+1; checkpoint();return deny(res,403);
    }
    seen.add(fingerprint);
    item = {n:evidence.forwarded.length+1,classification,bodySha256:fingerprint,disposition:'issued'};
    evidence.forwarded.push(item);
    inFlight=true; checkpoint();
    const heads = {'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept':'text/event-stream'};
    for(const n of ['anthropic-version','anthropic-beta']) if(typeof req.headers[n]==='string') heads[n]=req.headers[n];
    const upstream = await fetch(exactUpstream+(isCount?'/count_tokens':'')+incoming.search,{method:'POST',headers:heads,body:bytes,redirect:'error',signal:AbortSignal.timeout(240000)});
    item.status=upstream.status;
    const media = upstream.headers.get('content-type')?.split(';')[0];
    res.writeHead(upstream.status,{'Content-Type':media==='text/event-stream'?media:'application/json'});
    if(!upstream.body) throw Error('empty upstream body');
    let tail = '';
    for await(const buf of upstream.body) {
      if(res.destroyed) throw Error('client retired before known upstream close');
      if(upstream.ok) {tail+=Buffer.from(buf).toString('utf8'); if(tail.length>32000)tail=tail.slice(-16000);}
      if(!res.write(buf)) await once(res,'drain');
    }
    if(upstream.ok && (isCount ? !Number.isSafeInteger(JSON.parse(tail).input_tokens) : media!=='text/event-stream' || !/\"type\"\s*:\s*\"message_stop\"/.test(tail))) throw Error('stream terminal not observed');
    res.end();
    await finished(res);
    item.disposition = upstream.ok ? (isCount ? 'terminal-count' : 'terminal-sse') : 'known-http';
  } catch {
    if(item) {
      item.disposition = 'unknown';
      stopForward = true;
    } else evidence.denied++;
    if(!res.headersSent) deny(res,502);
    else res.destroy();
  } finally {
    if(item) inFlight=false;
    checkpoint();
  }
});
function envDir(n) { return path.join(home,n); }
const env = {
  HOME:home,CFFIXED_USER_HOME:home, SMARTDD_CLI_HOME:home, USERPROFILE:home, TMPDIR:envDir('tmp'),
  XDG_CONFIG_HOME:envDir('config'), XDG_DATA_HOME:envDir('data'), XDG_STATE_HOME:envDir('state'), XDG_CACHE_HOME:envDir('cache'),
  CODEX_HOME:envDir('.codex'), CLAUDE_CONFIG_DIR:envDir('.claude'), ZDOTDIR:home, DISABLE_AUTOUPDATER:'1',
  HTTP_PROXY:'http://127.0.0.1:9', HTTPS_PROXY:'http://127.0.0.1:9', ALL_PROXY:'http://127.0.0.1:9', NO_PROXY:'127.0.0.1,localhost',
  http_proxy:'http://127.0.0.1:9', https_proxy:'http://127.0.0.1:9', all_proxy:'http://127.0.0.1:9', no_proxy:'127.0.0.1,localhost',
};
function counts() {
  const db=path.join(userData,'smartdd.db');
  assert(!fs.existsSync(db+'-wal')&&!fs.existsSync(db+'-shm'));
  const names=['app_secrets','ai_providers','ai_run_configs','bot_native_profile_probes','bot_works','bot_work_runs','bot_execution_attempts','tasks','agent_tasks','agent_turns'];
  const sql = 'select '+names.map(table=>'(select count(*) from '+table+') as '+table).join(',');
  return JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','file:'+db+'?mode=ro&immutable=1',sql],{encoding:'utf8',timeout:3000}))[0];
}
async function closeOwner() {
  const inspect = `(() => {
    const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
    if(process.pid!==${owner.pid}||process.execPath!==${JSON.stringify(exe)}||E.app.getPath('userData')!==${JSON.stringify(userData)}) throw Error('wrong app');
    setTimeout(()=>E.app.quit(),50);
    return true;
  })()`;
  try { await app.mainEvaluate(inspect,{label:'magpie-qualification-quit',synchronous:true,timeoutMs:10000}); }
  catch { evidence.quitRequestResponseLost=true; }
  try { evidence.exit=await app.waitForExit(45000); }
  catch { evidence.normalExitUnconfirmed=true; }
  await app.close();
}
try {
  assert(!Object.keys(process.env).some(n=>/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK|ANTHROPIC_|OPENAI_|GEMINI_|DEEPSEEK_|RJMODEL_)/i.test(n)));
  relay.listen({host:'127.0.0.1',port:3425,exclusive:true});
  await once(relay,'listening');
  if(kind==='live') {
    phase('waiting-for-private-stdin');
    const input=readline.createInterface({input:process.stdin,terminal:false});
    [key] = await once(input,'line');
    input.close();
    assert(/^sk-[A-Za-z0-9_-]{20,120}$/.test(key));
  }
  phase('launching-owned-packaged-app');
  app = await openElectron({userData,env,executable:exe,cwd:working,inspectMain:true});
  owner = identity(app.processId);
  assert(owner.state==='running' && owner.pid===app.processId && owner.startedAt);
  const observed = await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');return{pid:process.pid,path:process.execPath,home:process.env.HOME,data:E.app.getPath('userData'),packaged:E.app.isPackaged}})()",{label:'magpie-qualification-owner',synchronous:true,timeoutMs:10000});
  assert.deepEqual(observed,{pid:owner.pid,path:exe,home,data:userData,packaged:true});
  evidence.identity={pid:owner.pid,startedAt:owner.startedAt,privateHome:true,actualPackage:true};
  const alien=await fetch(endpoint+'/v1/models',{headers:{Authorization:'Bearer magpie-claude'},signal:AbortSignal.timeout(12000)});
  assert.equal(alien.status,403);
  await alien.text();
  evidence.negativeOwnerCheck=true;
  phase('connect-and-create-profile');
  const reply = await app.invoke('providerSetup.connect',{name:'独立验收 · 本机 Magpie',preset:'magpie',authType:'bearer',key:null,endpoints:{anthropic:endpoint},models:[{id:model,name:'Claude Opus 5.5'}],recommended:{claude:model}});
  assert.equal(reply.ok,true,reply.message);
  const provider=reply.value;
  const saved=provider.models.find(r=>r.id===model);
  evidence.connectivity={status:saved?.availability.claude,reasoningLevels:saved?.claude?.reasoningLevels,contextWindow:saved?.contextWindow,checks:saved?.checks?.claude?.attempts};
  checkpoint();
  assert.equal(saved?.availability.claude,'available',saved?.checks?.claude?.message);
  assert(saved.claude?.reasoningLevels.includes(effort));
  const {tool}=await app.invoke('agents.customToolPath','claude',cli,'tool-claude');
  assert(tool.installed && tool.id==='tool-claude' && tool.version==='2.1.334' && tool.executable===cli);
  const profile=await app.invoke('agents.save',{name:'独立恢复验收 Opus',toolId:tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,homeVisible:true,isDefault:true,nameCustomized:true});
  assert(profile.available && profile.providerId===provider.id && profile.defaultModel===model);
  const target={kind:'profile',profileId:profile.id,model,effort};
  evidence.profile={id:profile.id,available:profile.available,version:tool.version};
  const original=await app.invoke('botNativeProfile.status',target);
  evidence.status={state:original.state,detail:original.detail};
  assert.equal(original.state,'unverified',original.detail);
  phase('configured-and-awaiting-native-qualification');
  if(kind==='live') {
    assert(evidence.forwarded.length===1 && evidence.forwarded[0].disposition==='terminal-sse');
    appStage='qualifying';
    const requestId=randomUUID();
    const input={target,requestId};
    const issued=await app.invoke('botNativeProfile.start',input);
    assert.equal(issued.requestId,requestId);
    evidence.requestId=requestId;
    phase('waiting-on-original-native-qualification');
    const deadline=Date.now()+14*60*1000;
    do {
      const receipt=await app.invoke('botNativeProfile.receipt',input);
      assert.equal(receipt.requestId,requestId);
      if(receipt.state!==evidence.status.state || receipt.detail!==evidence.status.detail) {
        evidence.status={state:receipt.state,detail:receipt.detail,proofDigest:receipt.proofDigest};
        checkpoint();
      }
      if(receipt.state!=='running')break;
      await pause(1000);
    } while(Date.now()<deadline);
    assert.notEqual(evidence.status.state,'running','original qualification still outstanding');
    assert.equal(evidence.status.state,'verified',evidence.status.detail);
    assert.match(evidence.status.proofDigest,/^[a-f0-9]{64}$/);
  }
  phase('product-steps-complete');
} catch(error) {
  evidence.failure=String(error.message??'unknown').slice(0,250);
  if(key) evidence.failure=evidence.failure.replaceAll(key,'[redacted]');
  console.log('Owned test stopped at '+evidence.phase);
  process.exitCode=1;
} finally {
  stopForward=true;
  if(app) {
    if(owner) await closeOwner();
    else await app.close();
    try {
      evidence.closedCounts=counts();
      for(const n of ['app_secrets','bot_works','bot_work_runs','bot_execution_attempts','tasks','agent_tasks','agent_turns']) assert.equal(evidence.closedCounts[n],0,n);
    } catch(error) { evidence.closedAuditError=String(error.message).slice(0,140); process.exitCode=1; }
  }
  if(relay.listening) {
    relay.closeAllConnections();
    await new Promise(resolve=>relay.close(resolve));
  }
  evidence.finishedAt=new Date().toISOString(); checkpoint();
  console.log(JSON.stringify({phase:evidence.phase,status:evidence.status?.state,failure:evidence.failure,closedAuditError:evidence.closedAuditError,exit:evidence.exit,denied:evidence.denied,forwarded:evidence.forwarded.length}));
}
