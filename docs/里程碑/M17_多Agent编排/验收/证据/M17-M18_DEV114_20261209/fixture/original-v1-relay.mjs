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
const localServer=http.createServer((req,res)=>{void (async()=>{
 const u=new URL(req.url??'','http://127.0.0.1');
 if(req.socket.remoteAddress!=='127.0.0.1'||req.socket.localAddress!=='127.0.0.1'||req.method!=='POST'||u.pathname!=='/v1/messages'&&u.pathname!=='/v1/messages/count_tokens'||u.search&&!['?beta=true'].includes(u.search)){res.writeHead(403).end();return;}
 if(req.headers.authorization!=='Bearer '+cfg.localToken&&req.headers['x-api-key']!==cfg.localToken){res.writeHead(403).end();return;}
 const chunks=[];let size=0;for await(const x of req){size+=x.length;if(size>512*1024){res.writeHead(413).end();return;}chunks.push(x);}
 const raw=Buffer.concat(chunks);let body;try{body=JSON.parse(raw.toString('utf8'));}catch{res.writeHead(400).end();return;}
 const exactPing=stable(body)===stable(ping)&&u.pathname==='/v1/messages';
 const row={seq:state.requests.length+1,path:u.pathname,query:u.search,kind:exactPing?'ping':'native',shape:shape(body),status:null,forwarded:false,complete:false};
 state.requests.push(row);save();
 if(body.model!==cfg.model||raw.includes(Buffer.from(cfg.localToken))||cfg.mode==='live'&&raw.includes(Buffer.from(upstreamKey))){row.rejected='model-or-credential-body';save();send(res);return;}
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
 const nativeAllowed=!exactPing&&u.pathname==='/v1/messages'&&approved.nativeBodySha256===sha(stable(body));
 const allow=exactPing?state.livePing===0:nativeAllowed&&state.liveGeneration===0;
 if(!allow){row.status=400;row.rejected='not-exact-approved-or-already-issued';row.complete=true;save();send(res);return;}
 if(exactPing)state.livePing++;else state.liveGeneration++;
 row.forwarded=true;state.upstreamCount++;save();
 let upstream;
 try{
  const h={'Content-Type':'application/json','Accept':'text/event-stream','Authorization':'Bearer '+upstreamKey,'anthropic-version':String(req.headers['anthropic-version']??'2023-06-01')};
  if(typeof req.headers['anthropic-beta']==='string'&&/^[a-zA-Z0-9,._-]{1,4096}$/.test(req.headers['anthropic-beta']))h['anthropic-beta']=req.headers['anthropic-beta'];
  h['Content-Length']=raw.length;
  upstream=await new Promise((resolve,reject)=>{const t=https.request('https://rjmodel.rjupc.com'+u.pathname+u.search,{method:'POST',headers:h,agent:new https.Agent({keepAlive:false,proxyEnv:proxy})},resolve);t.setTimeout(90000,()=>t.destroy(Error('upstream timeout')));t.on('error',reject);t.end(raw);});
  row.status=upstream.statusCode;save();
  let received=0;const type=String(upstream.headers['content-type']??'application/json');
  res.writeHead(row.status??502,{'content-type':type});
  for await(const chunk of upstream){received+=chunk.length;if(received>4*1024*1024)throw Error('response too large');res.write(chunk);}
  res.end();row.complete=true;row.responseBytes=received;save();
 }catch{row.complete=false;row.failure='original-response-not-confirmed';save();if(upstream)upstream.destroy();if(!res.headersSent)res.writeHead(502).end();else res.destroy();}
 })().catch(()=>{if(!res.headersSent)res.writeHead(500).end();else res.destroy();});});
localServer.listen(0,'127.0.0.1',()=>{
 const addr=localServer.address();assert(addr&&typeof addr!=='string');state.port=addr.port;save();
 fs.writeFileSync(path.join(root,'ready.json'),JSON.stringify({port:addr.port,identity:cfg.identity}),{mode:0o600});
});
let stopping=false;function stop(){if(stopping)return;stopping=true;localServer.closeAllConnections();localServer.close(()=>{state.closed=true;state.closedAt=new Date().toISOString();save();process.exitCode=0;});}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
