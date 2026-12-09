/** Independent loopback fixture only. No outbound client/upstream or real model. */
import assert from 'node:assert/strict';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {lstatSync,realpathSync,existsSync,readFileSync,writeFileSync,renameSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {root,rootMode,spec,phases,model,sha,fileHash} from './contract.mjs';
import {sameCurrentPublicProvider} from './owner-guard.mjs';
import {localReply} from './local-candidates.mjs';
import {publicEndpoint,maxRequestBytes,noCredentialEnv,validateAuthority,validateRequestHead,validateExactBody} from './request-contract.mjs';

if(process.argv[2]==='--plan'){console.log(JSON.stringify({localDraftOnly:true,endpoint:publicEndpoint,noOutboundClient:true,maxRequests:4,phases:phases.map(x=>x.id),noQualification:true,notFormalAI:true}));process.exit(0);}
assert(process.argv[2]==='--local-draft-only'&&rootMode==='local'&&process.env.WY_DEV117_DRAFT_LOCAL==='exact-four-local-observations');
assert(Object.keys(process.env).every(noCredentialEnv));
const home=join(root,'relay-home'),tmp=join(root,'relay-tmp');
assert.equal(process.env.HOME,home);assert.equal(process.env.USERPROFILE,home);assert([tmp,tmp+'/'].includes(process.env.TMPDIR));
for(const p of [root,home,tmp]){const s=lstatSync(p);assert(s.uid===process.getuid()&&s.isDirectory()&&!s.isSymbolicLink()&&!(s.mode&0o077)&&realpathSync(p)===p);}
assert(!readdirSync(home).length&&!readdirSync(tmp).length);
const output=join(root,'relay-receipt.json'),ready=join(root,'relay-ready.json'),stop=join(root,'owned-relay-close-request.txt');
assert(![output,ready,stop].some(existsSync));
const receipt={schema:1,localDraftOnly:true,outboundCount:0,localCount:0,events:[],halted:false,rejectedCount:0,listenerClosed:false,startedAt:new Date().toISOString()};
const save=()=>{const t=output+'.tmp';writeFileSync(t,JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});renameSync(t,output);};
const readPrivate=name=>{const p=join(root,name),s=lstatSync(p);assert(s.isFile()&&!s.isSymbolicLink()&&realpathSync(p)===p&&!(s.mode&0o077)&&s.uid===process.getuid()&&s.size<=65536);return JSON.parse(readFileSync(p,'utf8'));};
function noListener(){
 try{execFileSync('/usr/sbin/lsof',['-nP','-iTCP:3425','-sTCP:LISTEN'],{encoding:'utf8',timeout:3000,stdio:['ignore','pipe','ignore']});}
 catch(e){if(e.status===1&&!String(e.stdout??'').trim())return;throw e;}
 throw Error('Canonical loopback port already owned. Stop without changing it.');
}
noListener();
let ingress=null,closing=false;
const server=http.createServer(async(req,res)=>{
 let event=null,index=receipt.localCount,stage='single-ingress';
 try{
  assert(!closing&&!ingress&&!receipt.halted&&index<phases.length);ingress=req;
  stage='exact-local-head';
  validateRequestHead({method:req.method,url:req.url,remoteAddress:req.socket.remoteAddress,localAddress:req.socket.localAddress,localPort:req.socket.localPort,headers:req.headers},index);
  stage='exact-armed-owner';const a=readPrivate('authority-current.json');assert.deepEqual(readPrivate('authority-'+index+'.json'),a);const expected=validateAuthority(a,index);sameCurrentPublicProvider(a.appIdentity,a.providerScope,index,a.catalog);
  stage='exact-body';let bytes=0;const chunks=[];
  for await(const part of req){bytes+=part.length;assert(bytes<=maxRequestBytes);chunks.push(Buffer.from(part));}
  const raw=Buffer.concat(chunks);
  validateExactBody(raw,expected,a,req.headers);
  stage='final-guard';assert(ingress===req&&!closing&&!receipt.halted&&receipt.localCount===index);
  assert.deepEqual(readPrivate('authority-current.json'),a);assert.deepEqual(readPrivate('authority-'+index+'.json'),a);sameCurrentPublicProvider(a.appIdentity,a.providerScope,index,a.catalog);
  const fixed=localReply(phases[index]);assert(fixed.facts.actualUpstreamModel===false);assert(Buffer.byteLength(fixed.body)<16384);
  event={index,phase:phases[index].id,model,requestSha256:sha(raw),requestBytes:raw.length,catalogSha256:a.catalogSha256,status:200,media:fixed.media,responseSha256:sha(fixed.body),...fixed.facts,issued:true,responseComplete:false,delivered:false,unknown:false};
  receipt.localCount++;receipt.events.push(event);save();
  res.on('finish',()=>{event.responseComplete=true;event.delivered=true;save();if(ingress===req)ingress=null;});
  res.on('close',()=>{if(!event.delivered){receipt.halted=true;event.unknown=true;save();}if(ingress===req)ingress=null;});
  res.writeHead(200,{'content-type':fixed.media,'connection':'close','content-length':Buffer.byteLength(fixed.body)}).end(fixed.body);
 }catch{
  receipt.halted=true;receipt.rejectedCount++;receipt.lastRejection={stage,index};save();
  if(!res.headersSent)res.writeHead(403,{'content-type':'application/json','connection':'close'});
  if(!res.writableEnded)res.end(JSON.stringify({error:{message:'Exact local synthetic phase rejected; no retry or external transmission.'}}));
  if(!event&&ingress===req)ingress=null;
 }
});
server.headersTimeout=10000;server.requestTimeout=30000
server.once('error',()=>{receipt.halted=true;save();process.exitCode=1;});
server.listen({host:'127.0.0.1',port:3425,exclusive:true},()=>{
 const a=server.address();assert(a.address==='127.0.0.1'&&a.port===3425);save();
 writeFileSync(ready,JSON.stringify({schema:1,pid:process.pid,endpoint:publicEndpoint,sourceManifestSha256:spec.sourceManifestSha256,hostContract:spec.hostContract,asarSha256:spec.asarSha256,model,localDraftOnly:true,relaySha256:fileHash(join(root,'local-draft-relay.mjs'))})+'\n',{mode:0o600,flag:'wx'});
});
function close(){if(closing)return;closing=true;if(ingress&&!receipt.events.at(-1)?.delivered){receipt.halted=true;const last=receipt.events.at(-1);if(last&&!last.delivered)last.unknown=true;}server.closeAllConnections();server.close(()=>{receipt.listenerClosed=true;receipt.closedAt=new Date().toISOString();save();process.exit(0);});}
process.on('SIGTERM',close);process.on('SIGINT',close);
const poll=setInterval(()=>{if(existsSync(stop))close();},200);poll.unref();setTimeout(close,18*60*1000).unref();
