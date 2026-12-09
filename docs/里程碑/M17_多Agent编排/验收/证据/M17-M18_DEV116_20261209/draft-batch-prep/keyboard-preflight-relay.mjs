/** Local-only controller. Exactly one synthetic connectivity result to make
 * the real draft Profile selector available. No supplier code/URL/key,
 * no generated draft, no native qualifier, no Work. */
import assert from 'node:assert/strict';
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {existsSync,writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {root,rootMode,spec,phases,model,sha,read,bodyFor,beta} from './contract.mjs';
import {sameOwnedDraftApp} from './owner-guard.mjs';
const output=join(root,'relay-receipt.json'),ready=join(root,'relay-ready.json'),localSentinel=join(root,'local-test-sentinel.txt');
if(process.argv[2]==='--plan'){console.log(JSON.stringify({mode:'local-keyboard-preflight-only',externalIssued:0,localConnectivity:1,noDrafts:true,noQualification:true}));process.exit(0);}
assert(rootMode==='preflight'&&process.argv[2]==='--local-keyboard-preflight'&&process.env.WY_DEV116_DRAFT_LOCAL==='one-local-connectivity-only');
assert(![output,ready,localSentinel].some(existsSync));
const plan=read('guard-preflight.json');assert(plan.noProviderIssued&&plan.exactSixCatalogGuard&&plan.source===spec.sourceManifestSha256&&plan.asar===spec.asarSha256&&plan.exe===spec.exeSha256&&plan.hostContract===spec.hostContract);
assert(!Object.keys(process.env).some(k=>/(?:API.?KEY|TOKEN|SECRET|CREDENTIAL|PASSWORD)/i.test(k)),'local driver has no credential env');
const sentinel='dev107-private-local-fixture-'+randomBytes(24).toString('hex');
const record={schema:1,localKeyboardPreflight:true,outboundCount:0,localCheckCount:0,events:[],halted:false,rejectedCount:0,listenerClosed:false,startedAt:new Date().toISOString()};
const save=()=>{const t=output+'.tmp';writeFileSync(t,JSON.stringify(record,null,2)+'\n',{mode:0o600});renameSync(t,output);};
let ingress=false,closing=false;
const server=http.createServer(async(req,res)=>{
 try{
  assert(!closing&&!ingress&&!record.halted&&record.localCheckCount===0);ingress=true;
  assert(req.socket.remoteAddress==='127.0.0.1'&&req.socket.localAddress==='127.0.0.1'&&req.method==='POST'&&req.url==='/v1/messages'&&req.headers.authorization==='Bearer '+sentinel&&!req.headers['x-api-key']&&req.headers['anthropic-version']==='2023-06-01'&&req.headers['anthropic-beta']===beta);
  const a=read('authority-current.json');assert(a.schema===1&&a.index===0&&a.phase===phases[0].id&&a.model===model&&a.sourceManifestSha256===spec.sourceManifestSha256&&a.hostContract===spec.hostContract&&a.asarSha256===spec.asarSha256&&a.exeSha256===spec.exeSha256&&a.catalog===null&&a.catalogSha256===null);sameOwnedDraftApp(a.appIdentity);
  const expected=JSON.stringify(bodyFor(phases[0],null));assert.equal(a.bodySha256,sha(expected));
  const chunks=[];let bytes=0;for await(const part of req){bytes+=part.length;assert(bytes<=16384);chunks.push(Buffer.from(part));}
  const raw=Buffer.concat(chunks);assert(raw.equals(Buffer.from(expected))&&!record.halted&&!closing&&record.localCheckCount===0);
  assert.equal(sha(JSON.stringify(read('authority-current.json'))),sha(JSON.stringify(a)));sameOwnedDraftApp(a.appIdentity);
  const events=[{type:'message_start',message:{id:'msg_local_keyword_only',type:'message',role:'assistant',content:[],model,stop_reason:null,stop_sequence:null,usage:{input_tokens:1,output_tokens:1}}},{type:'content_block_start',index:0,content_block:{type:'tool_use',id:'toolu_local_keyword_only',name:'wy_ping',input:{}}},{type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason:'tool_use',stop_sequence:null},usage:{output_tokens:1}},{type:'message_stop'}];
  const sse=events.map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join('');
  record.localCheckCount=1;record.events.push({index:0,phase:'connectivity',model,requestSha256:sha(raw),requestBytes:raw.length,status:200,responseComplete:true,unknown:false,delivered:true,syntheticLocalOnly:true,media:'text/event-stream',responseSha256:sha(sse)});save();
  res.writeHead(200,{'content-type':'text/event-stream','connection':'close'}).end(sse);
 }catch{record.rejectedCount++;record.halted=true;save();if(!res.headersSent)res.writeHead(403,{'content-type':'application/json'});if(!res.writableEnded)res.end(JSON.stringify({error:{message:'Local exact connectivity only; no draft or original retry'}}));}
 finally{ingress=false;}
});
server.headersTimeout=10000;server.requestTimeout=30000;
server.listen({host:'127.0.0.1',port:0,exclusive:true},()=>{const a=server.address();assert(a.address==='127.0.0.1');writeFileSync(localSentinel,sentinel+'\n',{mode:0o600,flag:'wx'});save();writeFileSync(ready,JSON.stringify({schema:1,pid:process.pid,endpoint:'http://127.0.0.1:'+a.port,sourceManifestSha256:spec.sourceManifestSha256,scope:'one local preflight only',model,localKeyboardPreflight:true})+'\n',{mode:0o600,flag:'wx'});});
function close(){if(closing)return;closing=true;server.closeAllConnections();server.close(()=>{record.listenerClosed=true;record.closedAt=new Date().toISOString();save();process.exit(0);});}
process.on('SIGTERM',close);process.on('SIGINT',close);
const poll=setInterval(()=>{if(existsSync(join(root,'owned-relay-close-request.txt')))close();},200);poll.unref();setTimeout(close,10*60*1000).unref();
