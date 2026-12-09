import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import {Readable} from 'node:stream';
import assert from 'node:assert/strict';
import {createProbePolicy,sha,digest,model,effort,expectedConnectivity,same} from './qualification-policy.mjs';
import {streamChecked} from './sse-guard.mjs';
import {classifyQualificationHeaders,verifyFallbackAdmission,originalQualificationScopeBinding} from './qual-policy.mjs';

import {loadCurrentPins,readFreshConfig,verifyLocalHeader,verifyCurrentNativeMeta,readApprovedCurrentContract,createIngressGate} from './current-contract-pins.mjs';
const transport='host-integration';
const cfgPath=process.argv[2],{cfg,root}=readFreshConfig(cfgPath,transport);
assert(typeof cfg.localToken==='string'&&/^local-fixture-[a-f0-9]{48}$/.test(cfg.localToken));
const frozen='/private/tmp/willyou-bot-development.g3HVpS/DEV116-source',manifest='/private/tmp/willyou-bot-development.g3HVpS/DEV116-source-manifest.json';
assert(sha(fs.readFileSync(manifest))===cfg.sourceManifestSha256);
const mf=JSON.parse(fs.readFileSync(manifest,'utf8')),approvedFiles=[...mf.overlay,...mf.approvedAssets],fragments=[];
let protectedBodyFiles=0;
for(const e of approvedFiles){
 if(!/\/(?:D41-E_六岗配置候选\/.*\.md|bot-methods\/[^/]+\/(?:SKILL|CHECKS)\.md)$/.test(e.path))continue;
 const bytes=fs.readFileSync(path.join(frozen,e.path));assert(sha(bytes)===e.sha256);
 protectedBodyFiles++;
 const candidates=bytes.toString('utf8').split(/\r?\n/).map(x=>x.trim()).filter(x=>x.length>=85&&/[\p{L}]{8,}/u.test(x)).sort((a,b)=>b.length-a.length);
 for(const line of candidates.slice(0,2)){const f=line.slice(Math.min(5,Math.floor(line.length/10)),Math.min(line.length,145));if(f.length>=80)fragments.push(f);}
}
assert(protectedBodyFiles>=19);
const pins=loadCurrentPins(),approved=readApprovedCurrentContract(pins,cfg,transport);
const policy=createProbePolicy({root,mode:cfg.mode,approved,forbiddenFragments:fragments});
const key=cfg.mode==='live'?process.env.RJMODEL_API_KEY:null;
if(cfg.mode==='live')assert(typeof key==='string'&&key.length>=8,'approved isolated relay credential unavailable');
const proxy=Object.fromEntries(['HTTP_PROXY','HTTPS_PROXY','NO_PROXY','http_proxy','https_proxy','no_proxy'].flatMap(k=>process.env[k]?[[k,process.env[k]]]:[]));
for(const k of Object.keys(process.env))if(!['PATH','HOME','TMPDIR','LANG','TZ'].includes(k))delete process.env[k];
const state={schema:1,identity:cfg.identity,mode:cfg.mode,root,startedAt:new Date().toISOString(),stage:'connectivity',upstreamCount:0,requests:[],rejects:[],localReplays:0,inFlight:false,unknown:false,scopeClosed:false,closed:false,protectedBodyFiles,protectedFragmentCount:fragments.length,maxRealNativeRequests:40,toolLedgerEntries:0};
const start=Date.now(),deadline=start+35*60*1000;
const save=()=>{const p=path.join(root,'relay-state.json'),t=p+'.tmp';fs.writeFileSync(t,JSON.stringify(state,null,2)+'\n',{mode:0o600});fs.renameSync(t,p);};
const fail=(res,status,code)=>{if(!res.headersSent)res.writeHead(status,{'content-type':'application/json','connection':'close'}).end(JSON.stringify({type:'error',error:{type:'invalid_request_error',message:'Independent synthetic verification: '+code}}));else if(!res.destroyed)res.destroy();};
function reject(res,reason,row){
 if(row){row.rejected=reason;row.status=403;row.complete=true;}
 state.rejects.push({stage:state.stage,reason,forwarded:false,at:new Date().toISOString()});state.scopeClosed=true;save();fail(res,cfg.mode==='preflight'?400:403,reason);
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function readWitness(p){
 const st=fs.lstatSync(p);assert(st.isFile()&&!st.isSymbolicLink()&&!(st.mode&0o077)&&st.size<256*1024&&fs.realpathSync(p)===p);return JSON.parse(fs.readFileSync(p,'utf8'));
}
async function scopeWitness(){
 const p=path.join(root,'profile-witness.json'),l=path.join(root,'launch-witness.json');
 for(let i=0;i<50&&(!fs.existsSync(p)||!fs.existsSync(l));i++)await pause(20);
 let profile=readWitness(p),w=readWitness(l);
 // Fixture emits one actual verified launch observation. If it tracks
 // repeated calls, only the original immutable witness is considered.
 if(Array.isArray(w))w=w[0];if(Array.isArray(w.launches))w=w.launches[0];
 const cwd=w.cwd,stateRoot=w.stateRoot,profileId=profile.profileId??profile.id;
 assert(typeof cwd==='string'&&typeof stateRoot==='string'&&typeof profileId==='string');
 assert(profile.identity===cfg.identity&&w.identity===cfg.identity&&w.profileId===profileId&&w.model===model&&w.effort===effort);
 assert(typeof profile.providerId==='string'&&Number.isSafeInteger(profile.providerRevision??profile.identityRevision));
 const relativeCwd=path.relative(path.join(root,'userData'),cwd),relativeState=path.relative(path.join(root,'userData'),stateRoot);
 assert(/^bot-native-probes\/probe-[a-zA-Z0-9]{6}\/work$/.test(relativeCwd)&&/^agents\/claude\/[a-f0-9]{32}$/.test(relativeState)&&fs.realpathSync(cwd)===cwd&&fs.realpathSync(stateRoot)===stateRoot);
 for(const p of [cwd,path.dirname(cwd),stateRoot]){const s=fs.lstatSync(p);assert(s.isDirectory()&&!s.isSymbolicLink()&&!(s.mode&0o077));}
 const memoryPath=path.join(stateRoot,'projects',cwd.replace(/[^A-Za-z0-9_-]/g,'-'),'memory');
 for(let i=0;i<50&&!fs.existsSync(memoryPath);i++)await pause(20);
 const ms=fs.lstatSync(memoryPath);assert(ms.isDirectory()&&!ms.isSymbolicLink()&&ms.uid===process.getuid()&&fs.realpathSync(memoryPath)===memoryPath&&fs.readdirSync(memoryPath).length===0,'exact-own-empty-native-memory');
 const metaFile=path.join(stateRoot,'.claude.json');for(let i=0;i<50&&!fs.existsSync(metaFile);i++)await pause(20);
 const mf=fs.lstatSync(metaFile);assert(mf.isFile()&&!mf.isSymbolicLink()&&mf.size<2*1024*1024&&fs.realpathSync(metaFile)===metaFile);
 // Only the generated device metadata of THIS empty synthetic root is
 // observed, never an account token or private authentication file.
 const deviceId=JSON.parse(fs.readFileSync(metaFile,'utf8')).userID;
 assert(typeof deviceId==='string'&&/^[a-f0-9]{64}$/.test(deviceId));
 if(!state.ownedScope)state.ownedScope={profileId,providerId:profile.providerId,providerRevision:profile.providerRevision??profile.identityRevision,cwd,privateStateRoot:stateRoot,deviceGenerated:true,nativeMemoryDirExistsAndEmpty:true};
 else assert(state.ownedScope.profileId===profileId&&state.ownedScope.cwd===cwd&&state.ownedScope.privateStateRoot===stateRoot);
 save();return {cwd,stateRoot,deviceId,nativeMemoryEmpty:true};
}
const textFact=v=>typeof v==='string'?{type:'text',bytes:Buffer.byteLength(v),sha256:sha(v)}:v&&typeof v==='object'?{type:v.type??null,keys:Object.keys(v).sort(),...(typeof v.text==='string'?{bytes:Buffer.byteLength(v.text),sha256:sha(v.text)}:{})}:{type:typeof v};
function shape(b){
 return {keys:Object.keys(b).sort(),model:b.model??null,effort:b.output_config?.effort??null,maxTokens:b.max_tokens??null,system:(Array.isArray(b.system)?b.system:[b.system]).map(textFact),messages:Array.isArray(b.messages)?b.messages.map(m=>({role:m.role,keys:Object.keys(m).sort(),contentContainer:Array.isArray(m.content)?'array':typeof m.content,parts:(Array.isArray(m.content)?m.content:[m.content]).map(textFact)})):[],tools:(Array.isArray(b.tools)?b.tools:[]).map(t=>({name:t.name,keys:Object.keys(t).sort(),inputSchemaKeys:Object.keys(t.input_schema??{}).sort(),additionalProperties:t.input_schema?.additionalProperties??null})),metadataKeys:Object.keys(b.metadata??{}),rawBytes:Buffer.byteLength(JSON.stringify(b))};
}
const protocolHeaders=req=>Object.fromEntries(['anthropic-version','anthropic-beta','user-agent','x-app','x-stainless-lang','x-stainless-package-version','x-stainless-runtime','x-stainless-runtime-version'].flatMap(k=>typeof req.headers[k]==='string'&&/^[a-zA-Z0-9,/._() +;:=@-]{1,4096}$/.test(req.headers[k])?[[k,req.headers[k]]]:[]));
// Qualification-only relay. A future Work stage must be explicitly armed by
// the coordinating original qualified-profile controller with its own exact
// policy and physical scope. This carrier never switches from native
// qualification to Work by receipt text, model output, header, or RPC.
const agent=new https.Agent({keepAlive:true,proxyEnv:proxy}),knownRequests=new Map();
async function bufferResponse(up){
 const encoding=up.headers['content-encoding']??'identity';if(encoding!=='identity')throw Error('uninspected-upstream-content-encoding');
 let bytes=0;const chunks=[];
 for await(const ch of up){const b=Buffer.from(ch);bytes+=b.length;if(bytes>50*1024*1024)throw Error('bounded-original-response');chunks.push(b);}
 if(!up.complete)throw Error('original-upstream-response-incomplete');
 const raw=Buffer.concat(chunks),media=String(up.headers['content-type']??'application/json');
 if(raw.includes(Buffer.from(key))||raw.includes(Buffer.from(cfg.localToken)))throw Error('credential-echo-before-forwarding');
 return {raw,media};
}
async function checkSse(row,raw,media,stage){
 const joined=[];
 for(const frame of raw.toString('utf8').split(/\r?\n\r?\n/)){
  const data=frame.split(/\r?\n/).filter(x=>x.startsWith('data:')).map(x=>x.slice(5).trimStart()).join('\n');
  if(!data||data==='[DONE]')continue;const ev=JSON.parse(data);
  // Provider-generated text still remains in a synthetic-only session.
  // Recheck output and input fragments before any bytes reach the SDK.
  if(policy.scan(ev))throw Error('response-outside-synthetic-scope');
  if(typeof ev.delta?.text==='string')joined.push(ev.delta.text);
  if(typeof ev.delta?.thinking==='string')joined.push(ev.delta.thinking);
  if(typeof ev.delta?.partial_json==='string')joined.push(ev.delta.partial_json);
 }
 const j=joined.join('');if(j.includes(key)||j.includes(cfg.localToken))throw Error('joined-response-credential-echo');
 const up=Readable.from([raw]);up.statusCode=200;up.complete=true;up.headers={'content-type':media};
 const buffers=[];let ended=false;
 const sink={destroyed:false,writable:true,writeHead:()=>{},write:b=>{buffers.push(Buffer.from(b));return true;},end:()=>{ended=true;}};
 await streamChecked({up,res:sink,row,stage,policy,key,save:()=>{state.toolLedgerEntries=policy.historySize();save();},headersFrom:()=>({'content-type':media})});
 assert(ended&&Buffer.concat(buffers).equals(raw),'original stream byte preservation');
}
async function forward(req,res,u,raw,row,fingerprint){
 state.inFlight=true;row.forwarded=true;row.startedAt=new Date().toISOString();state.upstreamCount++;save();let up,upReq;
 try{
  const hdr={'Content-Type':'application/json','Accept':'text/event-stream','Authorization':'Bearer '+key,'Content-Length':String(raw.length),'Accept-Encoding':'identity',...row.protocolHeaders};
  const url=new URL('https://rjmodel.rjupc.com'+u.pathname+u.search);assert(url.origin==='https://rjmodel.rjupc.com'&&!url.username&&!url.password&&!url.hash);
  up=await new Promise((resolve,reject)=>{upReq=https.request(url,{method:'POST',headers:hdr,agent},resolve);upReq.setTimeout(120000,()=>upReq.destroy(Error('upstream-idle-timeout')));upReq.once('error',reject);upReq.end(raw);});
  row.status=up.statusCode;save();
  const {raw:resp,media}=await bufferResponse(up);
  if(row.status===200&&u.pathname==='/v1/messages'){
   if(!media.includes('text/event-stream'))throw Error('actual-execution-nonstream-response');
   await checkSse(row,resp,media,row.stage);
  }else if(row.status===200&&u.pathname==='/v1/messages/count_tokens'){
   const d=JSON.parse(resp.toString('utf8'));if(!Number.isSafeInteger(d.input_tokens)||d.input_tokens<0)throw Error('invalid-token-count-response');
   row.response={bytes:resp.length,sha256:sha(resp),sse:false,complete:true,messageStop:null};
  }else row.response={bytes:resp.length,sha256:sha(resp),sse:false,complete:true,messageStop:null};
  if(!ingress.current(req)||stopping||state.scopeClosed||state.unknown||state.closed)throw Error('original-scope-lost-after-upstream-issue');
  row.complete=true;row.known=true;row.credentialEchoAbsent=true;row.finishedAt=new Date().toISOString();
  knownRequests.set(fingerprint,{status:row.status,body:row.status===400?resp:null,media,stage:row.stage});
  if(row.stage==='connectivity'){if(row.status===200)state.stage='qualification';else state.scopeClosed=true;}
  else if(row.status!==200&&row.status!==400)state.scopeClosed=true;
  if(row.status>=500){row.known=false;state.unknown=true;state.scopeClosed=true;}
  res.writeHead(row.status??502,{'content-type':media,connection:'close'}).end(resp);save();
 }catch(error){
  row.known=false;row.complete=false;row.failureCode=String(error?.message??'unknown').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,100);row.finishedAt=new Date().toISOString();
  state.scopeClosed=true;state.unknown=true;if(up)up.destroy();if(upReq)upReq.destroy();fail(res,502,'original-transport-or-response-unknown');
 }finally{state.inFlight=false;save();}
}
const ingress=createIngressGate();
const server=http.createServer((req,res)=>{
 if(!ingress.begin(req)){state.scopeClosed=true;if(state.inFlight)state.unknown=true;return reject(res,'concurrent-original-ingress');}
 void(async()=>{
 const u=new URL(req.url??'','http://127.0.0.1');
 if(state.closed||state.scopeClosed||state.unknown||state.inFlight||Date.now()>deadline)return reject(res,'closed-or-in-flight');
 if(req.method!=='POST'||req.socket.remoteAddress!=='127.0.0.1'||req.socket.localAddress!=='127.0.0.1'||!['127.0.0.1:'+state.port,'localhost:'+state.port].includes(req.headers.host)||u.origin!=='http://127.0.0.1'||u.hash||!['/v1/messages','/v1/messages/count_tokens'].includes(u.pathname)||!['','?beta=true'].includes(u.search)||
  (req.headers['content-encoding']!==undefined&&req.headers['content-encoding']!=='identity')||
  (req.headers.authorization!==undefined&&req.headers.authorization!=='Bearer '+cfg.localToken)||(req.headers['x-api-key']!==undefined&&req.headers['x-api-key']!==cfg.localToken)||(req.headers.authorization===undefined&&req.headers['x-api-key']===undefined))return reject(res,'exact-local-route');
 let n=0;const chunks=[];for await(const ch of req){n+=ch.length;if(n>48*1024*1024)return reject(res,'bounded-body');chunks.push(Buffer.from(ch));}
 if(!ingress.current(req)||stopping||state.scopeClosed||state.unknown||state.closed)return reject(res,'original-ingress-no-longer-current');
 const raw=Buffer.concat(chunks);if(raw.includes(Buffer.from(cfg.localToken))||key&&raw.includes(Buffer.from(key)))return reject(res,'credential-in-request-body');
 let body;try{body=JSON.parse(raw.toString('utf8'));}catch{return reject(res,'native-json-shape');}
 const stage=state.stage,headers=protocolHeaders(req),fingerprint=digest({path:u.pathname,query:u.search,sha256:sha(raw),headers});
 const row={seq:state.requests.length+1,stage,path:u.pathname,query:u.search,bodySha256:sha(raw),requestBytes:raw.length,protocolHeaders:headers,fingerprint,forwarded:false,status:null,known:false,complete:false,shape:shape(body)};
 state.requests.push(row);save();
 const priorRows=state.requests.slice(0,-1);
 const headerDecision=classifyQualificationHeaders({mode:cfg.mode,stage,pathname:u.pathname,headers,approved,priorRows});
 if(cfg.mode==='preflight'&&!verifyLocalHeader(pins,stage,u.pathname,headers))return reject(res,'exact-prior-local-public-header',row);
 row.headerAdmission=headerDecision;save();
 if(!headerDecision.ok)return reject(res,'exact-public-native-protocol-headers',row);
 if(stage==='connectivity'){
  const meta=policy.checkRequest(stage,u.pathname,body);row.admission=meta;if(!meta.ok||state.requests.filter(r=>r.stage===stage).length>1)return reject(res,meta.code??'connectivity-issued',row);
  if(cfg.mode==='preflight'){
   const events=[{type:'message_start',message:{id:'msg_preflight_only',type:'message',role:'assistant',content:[],model,stop_reason:null,stop_sequence:null,usage:{input_tokens:1,output_tokens:1}}},{type:'content_block_start',index:0,content_block:{type:'tool_use',id:'toolu_preflight_only',name:'wy_ping',input:{}}},{type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason:'tool_use',stop_sequence:null},usage:{output_tokens:1}},{type:'message_stop'}];
   row.status=200;row.complete=true;row.known=true;row.syntheticConnectivity=true;state.stage='qualification';save();res.writeHead(200,{'content-type':'text/event-stream'}).end(events.map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join(''));return;
  }
 }else{
  if(cfg.mode==='preflight'&&state.requests.filter(r=>r.stage===stage).length>6)return reject(res,'bounded-preflight-observation',row);
  let scope;try{scope=await scopeWitness();}catch(e){row.scopeErrorDigest=sha(String(e.message??e));return reject(res,'exact-scope-witness',row);}
  if(!ingress.current(req)||stopping||state.scopeClosed||state.unknown||state.closed)return reject(res,'original-ingress-no-longer-current',row);
  // Pure safe digest observations only. The body is generated
  // by the actual private probe, not a user or daily project.
  // No raw local/native body persistence; only original safe admission digests.
  const scopeBinding=originalQualificationScopeBinding(state.ownedScope,scope);
  if(!scopeBinding)return reject(res,'current-qualified-private-scope-binding',row);
  row.scopeBinding=scopeBinding;
  const meta=policy.checkRequest(stage,u.pathname,body,scope);row.admission=meta;save();if(!meta.ok)return reject(res,meta.code,row);
  if(!verifyCurrentNativeMeta(pins,meta))return reject(res,'exact-current-source-tools-and-prior-base-system',row);
  if(!verifyFallbackAdmission({classification:headerDecision,meta,priorRows,approved,scopeBinding}))return reject(res,'exact-observed-sdk-fallback-continuation-context',row);
  // Shape is secondary evidence only: original full role/body admission above
  // still dominates. The random role payload digest differs by run; only the
  // exactly-normalized native base shape may be compared.
  if(cfg.mode==='live'){
   const original=approved.approvedBaseSystemShape,current=meta.baseSystemShape;
   if(!current||current.schema!==original.schema||current.shapeDigest!==original.shapeDigest||current.blockCount!==original.blockCount||
      current.roleBlockIndex!==original.roleBlockIndex||!same(current.blockDigests,original.blockDigests))
    return reject(res,'exact-observed-native-base-shape-drift',row);
  }
  if(cfg.mode==='preflight'){
   // Two strictly local ordinary READY turns expose the REAL SDK's second
   // and third-page history envelopes. Never synthesize compaction, tool use,
   // role proof or business effects. Reject the entire third review request
   // after observation. At most two local synthetic warmup responses.
   if(cfg.observeHistoricalNative===true&&u.pathname==='/v1/messages'&&[1,2].includes(meta.maxPage)&&meta.nativeSystems.length>0&&
      meta.historicalTools===0&&meta.historicalResults===0&&meta.observedPages.includes(meta.maxPage)&&
      !priorRows.some(r=>r.syntheticHistoricalWarmupPage===meta.maxPage)&&
      (meta.maxPage===1||priorRows.some(r=>r.syntheticHistoricalWarmupPage===1))){
    const events=[{type:'message_start',message:{id:'msg_preflight_history_only_'+meta.maxPage,type:'message',role:'assistant',content:[],model,stop_reason:null,stop_sequence:null,usage:{input_tokens:100,output_tokens:1}}},{type:'content_block_start',index:0,content_block:{type:'text',text:''}},{type:'content_block_delta',index:0,delta:{type:'text_delta',text:'READY'}},{type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason:'end_turn',stop_sequence:null},usage:{output_tokens:1}},{type:'message_stop'}];
    row.status=200;row.known=true;row.complete=true;row.syntheticHistoricalWarmup=true;row.syntheticHistoricalWarmupPage=meta.maxPage;save();res.writeHead(200,{'content-type':'text/event-stream'}).end(events.map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join(''));return;
   }
   row.status=400;row.known=true;row.complete=true;row.syntheticNativeStop=true;save();fail(res,400,'local-native-shape-observation-only');return;
  }
 }
 if(cfg.mode==='live'){
  if(!ingress.current(req)||stopping||state.scopeClosed||state.unknown||state.closed)return reject(res,'original-ingress-no-longer-current',row);
  const previous=knownRequests.get(fingerprint);
  if(previous){
   if(previous.stage===stage&&previous.status===400&&previous.body){row.status=400;row.known=true;row.complete=true;row.replayedKnownRejection=true;state.localReplays++;save();res.writeHead(400,{'content-type':previous.media}).end(previous.body);return;}
   return reject(res,'original-native-request-already-issued',row);
  }
  if(state.requests.filter(r=>r.stage==='qualification'&&r.forwarded).length>=state.maxRealNativeRequests)return reject(res,'bounded-real-native-requests',row);
  if(state.upstreamCount>=state.maxRealNativeRequests+1)return reject(res,'bounded-real-total-requests',row);
  await forward(req,res,u,raw,row,fingerprint);
 }
})().catch(error=>{state.scopeClosed=true;state.rejects.push({stage:state.stage,reason:'unexpected-original-local-contract',failureDigest:sha(String(error.message??error)),forwarded:false});save();fail(res,503,'unexpected-original-local-contract');}).finally(()=>ingress.end(req));});
server.headersTimeout=10000;server.requestTimeout=160000;server.keepAliveTimeout=1000;
server.on('connect',(_r,s)=>{state.scopeClosed=true;save();s.destroy();});server.on('clientError',(_e,s)=>s.destroy());
server.listen({host:'127.0.0.1',port:0,exclusive:true},()=>{
 const a=server.address();assert(a&&typeof a!=='string'&&a.address==='127.0.0.1');state.port=a.port;save();
 fs.writeFileSync(path.join(root,'ready.json'),JSON.stringify({port:a.port,identity:cfg.identity}),{mode:0o600,flag:'wx'});
});
let stopping=false;function stop(){if(stopping)return;stopping=true;ingress.halt();if(state.inFlight){state.unknown=true;state.scopeClosed=true;save();}server.closeAllConnections();server.close(()=>{agent.destroy();state.closed=true;state.closedAt=new Date().toISOString();save();process.exitCode=0;});}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
