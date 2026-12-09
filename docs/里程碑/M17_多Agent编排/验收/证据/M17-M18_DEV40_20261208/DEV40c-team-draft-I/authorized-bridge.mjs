// Independent, one known pure-text draft operation only. Never a general proxy.
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import {readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=realpathSync(dirname(fileURLToPath(import.meta.url)));assert(/^\/private\/tmp\/willyou-bot-development\.[^/]+\/DEV40c-(draft-adoption-I|team-draft-I)$/.test(root));
const get=n=>JSON.parse(readFileSync(join(root,n),'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const contract=get('case-contract.json'),offline=get('offline-i-result.json'),prior=get('previous-verified-metadata.json');
assert(contract.providerLimit===1&&contract.noToolsOrExternalBusiness&&contract.originalDEV38ConnectivityNotReplayed&&offline.mode==='offline-shape-only'&&offline.steps.includes('offline no-save/cancel')&&!offline.actualProviderIssued&&prior.approvedUpstream===contract.upstream&&contract.upstream==='https://rjmodel.rjupc.com/v1/messages');
const old=get('previous-known-complete.json');assert(sha(readFileSync(join(root,'previous-known-complete.json')))===contract.previousKnownReceiptSha256&&old.outboundCount===1&&old.responseComplete&&!old.unknown&&old.listenerClosed&&old.stopReason==='end_turn'&&old.actualModel===contract.model);assert(['bot','team'].includes(contract.kind));
const authorized=get('user-authorization.json');assert(authorized.userAnswer==='允许仅上述目录摘要'&&authorized.templateCount===6&&authorized.case.includes('B010')&&authorized.expectedBodySha256===offline.expectedBodySha256&&authorized.expectedCatalogSha256===offline.catalogSha256&&JSON.stringify([...authorized.allowedTemplateFields].sort())===JSON.stringify(['description','id','name','revisionId','roleKeys']));assert(contract.kind==='team');
const expected=offline.expectedBodySha256;assert(/^[0-9a-f]{64}$/.test(expected)&&expected!==old.requestSha256);
const recordPath=join(root,'bridge-receipt.json'),readyPath=join(root,'bridge-ready.json');assert(!existsSync(recordPath)&&!existsSync(readyPath));
if(process.argv[2]==='--plan'){console.log(JSON.stringify({scope:'exact new synthetic nonstream text only; no original connectivity retry',expectedBodySha256:expected,model:contract.model,limit:1,providerIssued:false}));process.exit(0);}
assert(process.argv[2]==='--one-authorized-text-draft'&&process.argv.length===3&&process.env.WY_DEV40_REAL_AUTHORIZED==='explicit-user-approved-official-directory-only');
const record={schema:1,scope:'separate exact approved synthetic draft, no tool or original unknown replay',outboundCount:0,requestSha256:expected,receivedAt:null,issuedAt:null,upstreamStatus:null,responseComplete:false,unknown:false,bodyForwarded:false,listenerClosed:false};
const write=()=>writeFileSync(recordPath,JSON.stringify(record,null,2)+'\n',{mode:0o600});
// Real credential never leaves this dedicated process, is never written/logged or supplied to fixture/App.
const key=process.env.RJMODEL_API_KEY;if(typeof key!=='string'||key.length<8){record.failure='approved independent provider credential unavailable';write();process.exit(2);}
for(const name of Object.keys(process.env))if(/(?:API.?KEY|TOKEN|SECRET|CREDENTIAL|PASSWORD)/i.test(name))delete process.env[name];
const pub='wy-dev40-public-text-draft-only';let active=null,closing=false;
const fail=(res,status=403,message='Exact private draft request rejected')=>{if(!res.headersSent)res.writeHead(status,{'Content-Type':'application/json'});if(!res.writableEnded)res.end(JSON.stringify({error:{message}}));};
const server=http.createServer(async(req,res)=>{
 try{
  assert(!closing&&record.outboundCount===0);assert(req.socket.remoteAddress==='127.0.0.1'&&req.method==='POST'&&req.url==='/v1/messages'&&req.headers.authorization==='Bearer '+pub&&!req.headers['x-api-key']&&req.headers['anthropic-version']==='2023-06-01');
  const chunks=[];let len=0;for await(const piece of req){len+=piece.length;if(len>16384){req.destroy();throw Error('request-bound');}chunks.push(piece);}
  const raw=Buffer.concat(chunks);assert.equal(sha(raw),expected);const body=JSON.parse(raw.toString('utf8'));assert.deepEqual(Object.keys(body).sort(),['max_tokens','messages','model','stream','system']);assert.equal(body.model,contract.model);assert.equal(body.max_tokens,4096);assert.equal(body.stream,false);assert(body.messages.length===1&&body.messages[0].role==='user');const input=JSON.parse(body.messages[0].content);assert.equal(input.description,contract.prompt);if(contract.kind==='bot')assert.deepEqual(Object.keys(input),['description']);else{assert.deepEqual(Object.keys(input).sort(),['availableTemplates','description']);assert(Array.isArray(input.availableTemplates)&&input.availableTemplates.length===6);assert.equal(sha(JSON.stringify(input.availableTemplates)),offline.catalogSha256);for(const item of input.availableTemplates){assert.deepEqual(Object.keys(item).sort(),['description','id','name','revisionId','roleKeys']);}}
  // Irrevocable issuance count is recorded before opening the upstream request. No subsequent issuance.
  assert(!closing&&record.outboundCount===0);record.receivedAt=new Date().toISOString();record.requestBytes=raw.length;record.outboundCount=1;record.issuedAt=new Date().toISOString();write();
  const upstream=https.request(contract.upstream,{method:'POST',headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept':'application/json','anthropic-version':'2023-06-01','Content-Length':raw.length}},u=>{
   record.upstreamStatus=u.statusCode??null;const response=[];let bytes=0;u.on('data',part=>{bytes+=part.length;if(bytes>512*1024){record.unknown=true;record.failure='response-byte-bound';write();u.destroy();upstream.destroy();return;}response.push(part);});
   u.on('error',()=>{if(!record.responseComplete){record.unknown=true;record.failure='upstream-incomplete';write();fail(res,502,'Original response incomplete; do not retry');}});
   u.on('end',()=>{if(!u.complete||record.unknown){record.unknown=true;record.failure='upstream-incomplete';write();fail(res,502,'Original response incomplete; do not retry');return;}
    const full=Buffer.concat(response);record.responseComplete=true;record.responseBytes=full.length;record.responseSha256=sha(full);record.endedAt=new Date().toISOString();
    if(full.includes(Buffer.from(key))){record.failure='response contains forbidden credential';write();fail(res,502,'Unsafe original response not delivered');return;}
    try{const out=JSON.parse(full.toString('utf8'));record.actualModel=typeof out.model==='string'?out.model:null;record.stopReason=typeof out.stop_reason==='string'?out.stop_reason:null;record.contentTypes=Array.isArray(out.content)?out.content.map(x=>typeof x.type==='string'?x.type:'unknown'):[];const final=Array.isArray(out.content)?out.content.filter(x=>x&&x.type==='text'&&typeof x.text==='string').map(x=>x.text).join(''):'';record.finalTextBytes=Buffer.byteLength(final);record.finalTextSha256=sha(final);try{const candidate=JSON.parse(final.trim().match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i)?.[1]??final);const known=contract.kind==='bot'?['name','description','soul','scope','sop','roleKeys']:['name','description','templateIds','leadTemplateId','missingRoles'];const isObject=candidate&&typeof candidate==='object'&&!Array.isArray(candidate);record.finalCandidateShape=isObject?{knownFields:Object.fromEntries(known.map(k=>[k,Object.hasOwn(candidate,k)?{type:Array.isArray(candidate[k])?'array':candidate[k]===null?'null':typeof candidate[k],length:typeof candidate[k]==='string'||Array.isArray(candidate[k])?candidate[k].length:null}:{type:'missing'}])),extraFieldCount:Object.keys(candidate).filter(k=>!known.includes(k)).length}:{rootType:Array.isArray(candidate)?'array':typeof candidate};}catch{record.finalCandidateShape={json:'invalid'};}}catch{/* clear actual response metadata only */}
    record.bodyForwarded=true;write();if(!res.headersSent)res.writeHead(u.statusCode??502,{'Content-Type':'application/json'});if(!res.writableEnded)res.end(full);active=null;clearTimeout(deadline);
   });
  });
  active=upstream;const deadline=setTimeout(()=>{if(!record.responseComplete){record.unknown=true;record.failure='original upstream deadline';write();upstream.destroy();fail(res,502,'Original response unknown; do not retry');}},55000);
  upstream.on('error',e=>{clearTimeout(deadline);if(!record.responseComplete){record.unknown=true;record.failure='upstream:'+String(e?.code??'transport').slice(0,32);write();fail(res,502,'Original upstream result unknown; do not retry');}active=null;});
  res.on('close',()=>{if(!res.writableEnded&&!record.responseComplete){record.unknown=true;record.failure='original downstream aborted';write();upstream.destroy();}});upstream.end(raw);
 }catch{record.rejectedPrerequisites=(record.rejectedPrerequisites??0)+1;write();fail(res);}
});
server.listen(0,'127.0.0.1',()=>{writeFileSync(readyPath,JSON.stringify({schema:1,endpoint:'http://127.0.0.1:'+server.address().port,expectedBodySha256:expected,model:contract.model,oneOperation:true,pid:process.pid},null,2)+'\n',{mode:0o600});write();});
function close(){if(closing)return;closing=true;if(active&&!record.responseComplete){record.unknown=true;record.failure=record.failure??'original stopped while in flight';active.destroy();}server.closeAllConnections();server.close(()=>{record.listenerClosed=true;record.closedAt=new Date().toISOString();write();process.exit(0);});}
process.on('SIGTERM',close);process.on('SIGINT',close);setTimeout(close,100000).unref();
