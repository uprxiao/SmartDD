// Explicit start only, exact single new A001 data root. No connection is
// made on import/preflight. Dedicated fixed loopback test response service:
// no model SDK, forwarding, arbitrary endpoints, tools, or commands.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,existsSync,realpathSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {ROOT,A001_IDENTITIES,readPlan,sha,loadLockedActualEnvironment,createA001Protocol,sseEvents,requestedOrdinaryTask,checkExactReadyProof} from './a001-protocol.mjs';
const PLAN=readPlan(),MAX_BYTES=3_000_000,MAX_POST=8;
const CODE=/^[a-z][a-z0-9-]{1,90}$/;
const check=(v,c)=>{if(!v)throw Error(c);};
export function checkExactLocalPublicRequest(r){
 check(r?.socket?.remoteAddress==='127.0.0.1'&&r.socket.localAddress==='127.0.0.1','nonloopback-peer');
 check(r.headers?.host==='127.0.0.1:3425'&&r.headers?.authorization==='Bearer magpie-codex','wrong-local-public-provider');
 check((r.method==='GET'&&r.url==='/v1/models')||(r.method==='POST'&&r.url==='/v1/responses'),'unexpected-local-route');
 return true;
}
export function assertPortVacant(){
 const r=spawnSync('/usr/sbin/lsof',['-nP','-iTCP:3425','-sTCP:LISTEN'],{encoding:'utf8',timeout:4000});
 check(r.status===1&&!r.error&&!r.signal&&!r.stdout.trim()&&!r.stderr.trim(),'loopback-port-not-confirmed-vacant');
 return {port:3425,exit:1,checkedAt:new Date().toISOString()};
}
// A single original POST is held while only read-only evidence catches up.
// The response classifier is never called during pending; no issuance or retry.
export async function waitForCurrentNativeReady({body,env,firstPost,requiredReceiptIds=[],readFacts,observeNative,isStillOwn,recordPending=()=>{},now=()=>Date.now(),sleep=ms=>new Promise(r=>setTimeout(r,ms)),boundMs=8000}){
 check(typeof readFacts==='function'&&typeof observeNative==='function'&&typeof isStillOwn==='function'&&Number.isInteger(boundMs)&&boundMs>0&&boundMs<=8000,'native-readiness-observer-required');
 const deadline=now()+boundMs;let priorPending=null;
 do{
  check(await isStillOwn()===true,'original-request-ended-or-owner-changed');
  const f=await readFacts();const selected=requestedOrdinaryTask(body,f,env,firstPost);
  const bad=s=>!!s?.requests?.length||s?.requestsTotal>0||s?.turns?.some(t=>['failed','unknown','interrupted','canceled'].includes(t.status));
  check(!bad(f.parent)&&!Object.values(f.children).some(c=>bad(c.snapshot)),'original-native-turn-unsettled-or-approval');
  let status;
  if(!selected){status={state:'pending',reason:'exact-requested-child-projection-pending'};}
  else {
   const s=selected.snapshot;check(s?.taskId===selected.taskId,'requested-original-task-projection-invalid');
   const proof=await observeNative(selected.taskId,s.run?.runId??null);
   check(proof?.taskId===selected.taskId&&['ready','pending'].includes(proof.state),'native-observation-invalid');
   if(proof.state==='ready'){
    check(Array.isArray(requiredReceiptIds)&&requiredReceiptIds.length<=3&&Array.isArray(proof.toolReceipts)&&proof.toolReceipts.length<=3&&new Set(proof.toolReceipts.map(r=>r.callId)).size===proof.toolReceipts.length,'exact-native-tool-receipt-projection-required');
    const missing=requiredReceiptIds.filter(id=>!proof.toolReceipts.some(r=>r.callId===id));
    if(missing.length){status={state:'pending',taskId:selected.taskId,runId:proof.runId,turnId:proof.turnId,reason:'exact-current-original-tool-receipt-pending',missingCallIds:missing};}
    const ts=s.turns.filter(t=>['dispatching','started'].includes(t.status));
    if(!missing.length&&ts.length===1&&s.run?.runId===proof.runId&&ts[0].turn_id===proof.turnId&&ts[0].run_id===proof.runId&&ts[0].client_input_id===proof.clientInputId){
     check(checkExactReadyProof(proof,selected.taskId,{runId:ts[0].run_id,turnId:ts[0].turn_id,clientInputId:ts[0].client_input_id}),'original-ready-proof-mismatch');
     check(await isStillOwn()===true,'original-request-ended-or-owner-changed');return {...f,nativeReadiness:proof};
    }
    if(!status)status={state:'pending',taskId:selected.taskId,runId:proof.runId,turnId:proof.turnId,reason:'renderer-owned-current-turn-projection-pending'};
   }else{check(proof.sessionReady===false,'pending-must-not-authorize-response');status=proof;}
  }
  const signature=JSON.stringify(status);if(signature!==priorPending){recordPending(status);priorPending=signature;}
  if(now()>=deadline)break;
  await sleep(100);
 }while(now()<deadline);
 throw Error('actual-original-native-session-ready-timeout');
}
export async function startA001FixedTransport({output,runGuard,readFacts,observeNative,approved=false}){
 check(approved===true&&typeof runGuard==='function'&&typeof readFacts==='function'&&typeof observeNative==='function','explicit-original-coordinator-required');
 check(typeof output==='string'&&output.startsWith(ROOT+'/')&&realpathSync(output)===output&&statSync(output).isDirectory(),'wrong-private-output');
 const reportPath=join(output,'a001-fixed-transport.json');check(!existsSync(reportPath),'existing-response-evidence-no-reuse');
 const env=loadLockedActualEnvironment(),protocol=createA001Protocol({env});
 const report={scope:A001_IDENTITIES,sourceManifestSHA256:PLAN.currentSourceManifestSHA,calibrationSHA256:env.calibrationSHA,parentEnvironmentSHA256:sha(env.parent),childEnvironmentSHA256:sha(env.child),noExternalOrProxy:true,explicitFixedTextOnly:true,startedAt:new Date().toISOString(),modelCatalogueReads:0,requests:[],armings:[],readinessObservations:[],noBaselineIssuance:true,readinessBoundMs:8000,listener:null,closed:false};
 let poisoned=null,closing=false,posts=0,inflight=0,chain=Promise.resolve(),server;
 const sockets=new Set();
 const save=()=>{report.protocol=protocol.summary();writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n',{mode:0o600});};
 function poison(e,res){
  const message=typeof e==='string'?e:e?.message,code=CODE.test(message??'')?message:'fixture-invariant-rejected';
  poisoned=protocol.poison(code);report.rejected=poisoned;save();
  if(res&&!res.writableEnded){if(!res.headersSent)res.writeHead(400,{'Content-Type':'application/json','Connection':'close'});res.end('{"error":{"type":"invalid_request_error","message":"Original private fixed fixture refused"}}');}
 }
 const obtainFacts=async()=>{
  check(!poisoned&&!closing&&await runGuard()===true,'original-app-owner-guard-failed');
  const f=await readFacts();check(f?.root===ROOT&&f.guardChecked===true,'current-read-only-facts-required');
  check(await runGuard()===true,'original-app-owner-changed');
  return f;
 };
 const respond=(res,r)=>{
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'close'});
  for(const [type,payload] of sseEvents(r))res.write('event: '+type+'\ndata: '+JSON.stringify({type,...payload})+'\n\n');res.end();
 };
 check(await runGuard()===true,'original-app-owner-guard-failed');report.portBefore=assertPortVacant();
 server=createServer(async(req,res)=>{
  let count=false,unlock;
  try{
   check(!poisoned&&!closing,'fixture-not-live');checkExactLocalPublicRequest(req);
   if(req.method==='GET'){
    check(report.modelCatalogueReads<2,'unexpected-model-catalogue-repeat');report.modelCatalogueReads++;save();res.writeHead(200,{'Content-Type':'application/json','Connection':'close'});res.end(JSON.stringify({object:'list',data:[A001_IDENTITIES.parentModel,A001_IDENTITIES.childModel].map(id=>({id,object:'model',owned_by:'fixed-local-test'}))}));return;
   }
   inflight++;count=true;check(inflight<=3&&posts+inflight<=MAX_POST,'bounded-parallel-or-post-limit');
   const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;check(size<=MAX_BYTES,'bounded-body-too-large');chunks.push(chunk);}
   let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('invalid-local-json');}
   // Serialize only finite classification/receipt commitment, not business
   // child execution. Actual independent child transports may overlap.
   const former=chain;chain=new Promise(r=>{unlock=r;});await former;
   check(!poisoned&&!closing,'fixture-not-live');
   const facts=await waitForCurrentNativeReady({body,env,firstPost:posts===0,requiredReceiptIds:protocol.requiredReceiptIds(body),readFacts:obtainFacts,observeNative,isStillOwn:async()=>!poisoned&&!closing&&!req.aborted&&!res.destroyed&&await runGuard()===true,recordPending:v=>{check(report.readinessObservations.length<64,'native-readiness-observation-bound');report.readinessObservations.push({...v,at:new Date().toISOString()});save();}});
   check(!poisoned&&!closing&&!req.aborted&&!res.destroyed&&await runGuard()===true,'original-request-ended-or-owner-changed');
   const chosen=protocol.decide(body,facts);body=undefined;
   // Atomic in-memory one-shot commitment precedes any response bytes.
   posts++;const row={...chosen.record,nativeReadiness:{...facts.nativeReadiness,toolReceipts:facts.nativeReadiness.toolReceipts.map(({contentText,structuredContent,input,...r})=>r)},bytes:size,consumedBeforeResponse:true,completed:false,at:new Date().toISOString()};report.requests.push(row);save();
   respond(res,chosen.response);row.completed=true;save();
  }catch(e){poison(e,res);}finally{if(unlock)unlock();if(count)inflight--;}
 });
 server.headersTimeout=8000;server.requestTimeout=20000;server.keepAliveTimeout=1000;
 server.on('connection',s=>{sockets.add(s);s.on('error',()=>{});s.on('close',()=>sockets.delete(s));});
 server.on('connect',(_r,s)=>{poison('proxy-tunnel-forbidden');s.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');});
 server.on('upgrade',(_r,s)=>{poison('protocol-upgrade-forbidden');s.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');});
 try{await new Promise((ok,no)=>{server.once('error',no);server.listen({host:'127.0.0.1',port:3425,exclusive:true},ok);});}
 catch(e){report.listenerError={code:typeof e?.code==='string'&&/^E[A-Z0-9_]{1,20}$/.test(e.code)?e.code:'unreported',syscall:typeof e?.syscall==='string'&&/^[a-z]{2,16}$/.test(e.syscall)?e.syscall:'unreported'};poison('exact-loopback-bind-failed');throw Error('exact-loopback-bind-failed');}
 assert.equal(server.address()?.address,'127.0.0.1');assert.equal(server.address()?.port,3425);report.listener={address:'127.0.0.1',port:3425,ownerPid:process.pid};save();
 const fixture={
  report,identity:A001_IDENTITIES,
  arm:async(stage)=>{try{check(!inflight&&!closing&&!poisoned&&server.address()?.port===3425,'fixture-not-armable');const f=await obtainFacts();const a=protocol.arm(stage,f);report.armings.push({...a,at:new Date().toISOString()});save();return a;}catch(e){poison(e);throw Error(poisoned);}},
  assertArmed(stage){const s=protocol.summary();check(!poisoned&&!closing&&!inflight&&s.armed===stage&&server.address()?.port===3425,'fixture-not-armed');return true;},
  status(){return {poisoned,closing,inflight,posts,summary:protocol.summary()};},
  assertComplete:async()=>{check(!poisoned&&!closing&&!inflight,'fixture-final-state-not-ready');const f=await obtainFacts();const x=protocol.assertComplete(f);check(posts===8&&report.requests.every(r=>r.completed&&r.nativeReadiness?.state==='ready'),'fixture-exact-eight-not-complete');report.complete=true;report.final=x;save();return x;},
  async close(){
   if(report.closed)return;closing=true;protocol.close();for(const s of sockets)s.destroy();server.closeAllConnections();if(server.listening)await new Promise((ok,no)=>server.close(e=>e?no(e):ok()));
   report.closed=true;report.endedAt=new Date().toISOString();try{report.portAfter=assertPortVacant();}catch{report.closePortUncertain=true;}save();
  }
 };
 return fixture;
}
