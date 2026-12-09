import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const cfgPath=process.argv[2],cfg=JSON.parse(fs.readFileSync(cfgPath,'utf8')),root=fs.realpathSync(path.dirname(cfgPath));
assert(root.startsWith('/private/tmp/willyou-dev114-estimate.')&&['preflight','live'].includes(cfg.mode)&&cfg.model==='claude-opus-5-5'&&cfg.prompt==='Return only the synthetic label WY-A066-ESTIMATE. No tools.');
const upstreamKey=cfg.mode==='live'?process.env.RJMODEL_API_KEY:null;
if(cfg.mode==='live')assert(typeof upstreamKey==='string'&&upstreamKey.length>=8,'approved relay credential unavailable');
const proxy=Object.fromEntries(['HTTP_PROXY','HTTPS_PROXY','NO_PROXY','http_proxy','https_proxy','no_proxy'].flatMap(k=>process.env[k]?[[k,process.env[k]]]:[]));
for(const k of Object.keys(process.env))if(!['PATH','HOME','TMPDIR','LANG','TZ'].includes(k))delete process.env[k];
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const stable=x=>JSON.stringify(canonical(x));
const ping={model:cfg.model,max_tokens:4096,stream:true,thinking:{type:'adaptive',display:'updates'},messages:[{role:'user',content:'Call the wy_ping tool exactly once.'}],tools:[{name:'wy_ping',description:'Synthetic connectivity check.',input_schema:{type:'object',properties:{},additionalProperties:false}}],tool_choice:{type:'auto'}};
const state={schema:1,mode:cfg.mode,identity:cfg.identity,startedAt:new Date().toISOString(),requests:[],upstreamCount:0,liveGeneration:0,livePing:0,closed:false,allRequestsSynthetic:true};
const save=()=>{const p=path.join(root,'relay-state.json'),tmp=p+'.tmp';fs.writeFileSync(tmp,JSON.stringify(state,null,2)+'\n',{mode:0o600});fs.renameSync(tmp,p);};
const send=res=>res.writeHead(400,{'content-type':'application/json'}).end(JSON.stringify({type:'error',error:{type:'invalid_request_error',message:'Isolated test request ended before generation.'}}));
const textFact=(v)=>typeof v==='string'?{type:'text',bytes:Buffer.byteLength(v),sha256:sha(v),exactPrompt:v===cfg.prompt}:v&&typeof v==='object'?{type:v.type??null,keys:Object.keys(v).sort(),...(typeof v.text==='string'?{bytes:Buffer.byteLength(v.text),sha256:sha(v.text),exactPrompt:v.text===cfg.prompt}:{})}:{type:typeof v};
const shape=b=>({keys:Object.keys(b).sort(),model:b.model,effort:b.output_config?.effort??b.thinking?.effort??null,maxTokens:b.max_tokens,stream:b.stream??null,system:Array.isArray(b.system)?b.system.map(textFact):[textFact(b.system)],messages:Array.isArray(b.messages)?b.messages.map(m=>({role:m.role,keys:Object.keys(m).sort(),parts:Array.isArray(m.content)?m.content.map(textFact):[textFact(m.content)]})):[],toolCount:Array.isArray(b.tools)?b.tools.length:b.tools==null?0:null,metadataKeys:b.metadata&&typeof b.metadata==='object'?Object.keys(b.metadata):[],rawBytes:Buffer.byteLength(stable(b)),bodySha256:sha(stable(b))});
const protocolHeaders=(req)=>Object.fromEntries(['anthropic-version','anthropic-beta','user-agent','x-app','x-stainless-lang','x-stainless-package-version','x-stainless-runtime','x-stainless-runtime-version'].flatMap(k=>typeof req.headers[k]==='string'&&/^[a-zA-Z0-9,/._() +;:=@-]{1,4096}$/.test(req.headers[k])?[[k,req.headers[k]]]:[]));
const seenNative=new Map();let lastNativeFailure=null;
async function nativeVariant(body){
 const witnessed=JSON.parse(fs.readFileSync(path.join(root,'scope-witness.json'),'utf8'));
 assert(witnessed.cwd===path.join(root,'work')&&witnessed.stateRoot.startsWith(path.join(root,'userdata','agents','claude')+'/')&&fs.realpathSync(witnessed.stateRoot)===witnessed.stateRoot);
 const b=structuredClone(body),meta=JSON.parse(b.metadata.user_id);
 assert.deepEqual(Object.keys(meta).sort(),['account_uuid','device_id','session_id']);
 assert(meta.account_uuid===''&&/^[a-f0-9]{64}$/.test(meta.device_id)&&/^[a-f0-9-]{36}$/.test(meta.session_id));
 const ownMeta=JSON.parse(fs.readFileSync(path.join(witnessed.stateRoot,'.claude.json'),'utf8'));
 assert(ownMeta.userID===meta.device_id,'device metadata not generated in the independent fixture');
 // Bound the native metadata to the driver's original positive session witness.
 const fp=path.join(root,'session-witness.json');
 for(let i=0;i<25&&!fs.existsSync(fp);i++)await new Promise(r=>setTimeout(r,20));
 assert(fs.existsSync(fp)&&JSON.parse(fs.readFileSync(fp,'utf8')).nativeSessionId===meta.session_id,'actual independent session not witnessed');
 b.metadata.user_id=stable({device_id:'<owned-device>',account_uuid:'',session_id:'<owned-session>'});
 assert(Array.isArray(b.messages)&&b.messages.length===2&&b.messages[0].role==='user'&&b.messages[0].content===cfg.prompt&&b.messages[1].role==='system'&&b.messages[1].content.length===1&&b.messages[1].content[0].text.includes(root));
 for(const m of b.messages)for(const part of Array.isArray(m.content)?m.content:[])if(typeof part.text==='string')part.text=part.text.split(root).join('<OWN_SYNTHETIC_ROOT>');
 const serialized=stable(b);
 assert(!serialized.includes('/Users/')&&!serialized.includes('SmartDD')&&!serialized.includes('/private/tmp/')&&!/(?:Bearer\s+[A-Za-z0-9._-]{8,}|sk-[A-Za-z0-9_-]{8,})/i.test(serialized));
 const approved=JSON.parse(fs.readFileSync(cfg.approvedContract,'utf8')),digest=sha(serialized);
 const variant=Object.keys(approved.variantHashes).find(k=>approved.variantHashes[k]===digest);
 assert(variant,'actual request differs from exact known synthetic variants');
 return {variant,digest,sessionId:meta.session_id,devicePrivate:true};
}
const localServer=http.createServer((req,res)=>{void (async()=>{
 const u=new URL(req.url??'','http://127.0.0.1');
 if(req.socket.remoteAddress!=='127.0.0.1'||req.socket.localAddress!=='127.0.0.1'||req.method!=='POST'||u.pathname!=='/v1/messages'&&u.pathname!=='/v1/messages/count_tokens'||u.search&&!['?beta=true'].includes(u.search)){res.writeHead(403).end();return;}
 if(req.headers.authorization!=='Bearer '+cfg.localToken&&req.headers['x-api-key']!==cfg.localToken){res.writeHead(403).end();return;}
 const chunks=[];let size=0;for await(const x of req){size+=x.length;if(size>512*1024){res.writeHead(413).end();return;}chunks.push(x);}
 const raw=Buffer.concat(chunks);let body;try{body=JSON.parse(raw.toString('utf8'));}catch{res.writeHead(400).end();return;}
 const exactPing=stable(body)===stable(ping)&&u.pathname==='/v1/messages';
 const row={seq:state.requests.length+1,path:u.pathname,query:u.search,kind:exactPing?'ping':'native',shape:shape(body),protocolHeaders:protocolHeaders(req),status:null,forwarded:false,complete:false};
 state.requests.push(row);save();
 if(body.model!==cfg.model||raw.includes(Buffer.from(cfg.localToken))||cfg.mode==='live'&&raw.includes(Buffer.from(upstreamKey))){row.rejected='model-or-credential-body';save();send(res);return;}
 let verified=null;
 if(!exactPing){
  try{assert(u.pathname==='/v1/messages'&&u.search==='?beta=true');verified=await nativeVariant(body);row.nativeVariant=verified.variant;row.normalizedDigest=verified.digest;row.generatedDeviceAndSessionVerified=verified.devicePrivate;save();}
  catch(error){row.status=400;row.rejected='private-native-contract-mismatch';row.complete=true;row.failureDigest=sha(String(error.message??error));save();send(res);return;}
 }
 if(cfg.mode==='preflight'){
  if(exactPing){
   row.status=200;row.complete=true;save();res.writeHead(200,{'content-type':'text/event-stream'});
   const events=[{type:'message_start',message:{id:'msg_local_preflight',type:'message',role:'assistant',content:[],model:cfg.model,stop_reason:null,stop_sequence:null,usage:{input_tokens:1,output_tokens:1}}},{type:'content_block_start',index:0,content_block:{type:'tool_use',id:'toolu_local_preflight',name:'wy_ping',input:{}}},{type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason:'tool_use',stop_sequence:null},usage:{output_tokens:1}},{type:'message_stop'}];
   res.end(events.map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join(''));return;
  }
  // Exact native request only retained privately for offline contract inspection, never archived or sent.
  if(state.requests.filter(r=>r.kind==='native').length===1)fs.writeFileSync(path.join(root,'private-native-request.json'),JSON.stringify(body,null,2),{mode:0o600});
  row.status=400;row.complete=true;save();send(res);return;
 }
 // Live transport must be independently verified against the local native preflight.
 const approved=JSON.parse(fs.readFileSync(cfg.approvedContract,'utf8'));
 const step=exactPing?null:approved.liveNativeSteps?.find(x=>x.bodyVariant===verified.variant&&stable(row.protocolHeaders)===stable(x.protocolHeaders));
 const expectedHeaders=exactPing?approved.pingProtocolHeaders:step?.protocolHeaders;
 if(!expectedHeaders||stable(row.protocolHeaders)!==stable(expectedHeaders)){row.status=400;row.rejected='exact-protocol-headers-drift';row.complete=true;save();send(res);return;}
 if(step){row.protocolStep=step.name;save();}
 if(!exactPing){
  const previous=seenNative.get(step.name);
  if(previous){
   // Do not issue the same native request again. Only a complete original
   // HTTP400 can be replayed locally to allow the native SDK's own fallback.
   if(previous.sessionId===verified.sessionId&&previous.status===400&&previous.body){row.status=400;row.complete=true;row.replayedKnownRejection=true;save();res.writeHead(400,{'content-type':previous.media}).end(previous.body);return;}
   row.status=409;row.rejected='original-request-already-issued-or-unknown';row.complete=true;save();res.writeHead(409).end();return;
  }
 }
 const allow=exactPing?state.livePing===0:
   approved.liveNativeSteps[state.liveGeneration]?.name===step.name&&
   (state.liveGeneration===0||lastNativeFailure?.sessionId===verified.sessionId&&lastNativeFailure?.status===400);
 if(!allow){row.status=409;row.rejected='not-exact-approved-or-original-not-known-rejected';row.complete=true;save();res.writeHead(409).end();return;}
 if(exactPing)state.livePing++;else{state.liveGeneration++;seenNative.set(step.name,{sessionId:verified.sessionId,status:null,body:null});}
 row.forwarded=true;state.upstreamCount++;save();
 let upstream;
 try{
  const h={'Content-Type':'application/json','Accept':'text/event-stream','Authorization':'Bearer '+upstreamKey,...expectedHeaders};
  h['Content-Length']=raw.length;
  upstream=await new Promise((resolve,reject)=>{const t=https.request('https://rjmodel.rjupc.com'+u.pathname+u.search,{method:'POST',headers:h,agent:new https.Agent({keepAlive:false,proxyEnv:proxy})},resolve);t.setTimeout(90000,()=>t.destroy(Error('upstream timeout')));t.on('error',reject);t.end(raw);});
  row.status=upstream.statusCode;save();
  let received=0;const type=String(upstream.headers['content-type']??'application/json'),responseChunks=[];
  if(upstream.headers['content-encoding']&&upstream.headers['content-encoding']!=='identity')throw Error('uninspected encoded upstream response');
  for await(const chunk of upstream){received+=chunk.length;if(received>4*1024*1024)throw Error('response too large');responseChunks.push(Buffer.from(chunk));}
  const original=Buffer.concat(responseChunks);if(original.includes(Buffer.from(upstreamKey))||original.includes(Buffer.from(cfg.localToken)))throw Error('upstream credential echo refused before forwarding');
  row.responseMedia=type;row.responseBytes=received;row.responseBodySha256=sha(original);row.sseMessageStop=type.includes('text/event-stream')&&/(?:event: message_stop\r?\n|"type"\s*:\s*"message_stop")/.test(original.toString('utf8'));row.credentialEchoAbsent=true;
  res.writeHead(row.status??502,{'content-type':type});res.end(original);row.complete=true;save();
  if(!exactPing){const result={sessionId:verified.sessionId,status:row.status,body:row.status===400?original:null,media:type};
   seenNative.set(step.name,result);lastNativeFailure=row.status===400?result:null;}

 }catch{row.complete=false;row.failure='original-response-not-confirmed';save();if(upstream)upstream.destroy();if(!res.headersSent)res.writeHead(502).end();else res.destroy();}
 })().catch(()=>{if(!res.headersSent)res.writeHead(500).end();else res.destroy();});});
localServer.listen(0,'127.0.0.1',()=>{
 const addr=localServer.address();assert(addr&&typeof addr!=='string');state.port=addr.port;save();
 fs.writeFileSync(path.join(root,'ready.json'),JSON.stringify({port:addr.port,identity:cfg.identity}),{mode:0o600});
});
let stopping=false;function stop(){if(stopping)return;stopping=true;localServer.closeAllConnections();localServer.close(()=>{state.closed=true;state.closedAt=new Date().toISOString();save();process.exitCode=0;});}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
