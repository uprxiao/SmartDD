/** Dedicated DEV107 isolated draft fixture. No general proxy, no replay,
 * no external project data. All planned operations are finite, phase-locked
 * and checked against exact bytes before a single authorized vendor request. */
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import {randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,realpathSync,existsSync,renameSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {root,rootMode,spec,phases,model,sha,read,bodyFor,beta,exe} from './contract.mjs';
import {sameOwnedDraftApp} from './owner-guard.mjs';
const {normalizeCandidate}=createRequire(import.meta.url)('./candidate-validation.cjs');
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,sorted(x)])):v;
const canonical=v=>sha(JSON.stringify(sorted(v)));
const output=join(root,'relay-receipt.json'),ready=join(root,'relay-ready.json'),localSentinel=join(root,'local-test-sentinel.txt');
assert(![output,ready,localSentinel].some(existsSync));
const plan=read('guard-preflight.json');assert(plan.noProviderIssued&&plan.exactSixCatalogGuard&&plan.source===spec.sourceManifestSha256&&plan.asar===spec.asarSha256&&plan.exe===spec.exeSha256&&plan.hostContract===spec.hostContract);
if(process.argv[2]==='--plan'){console.log(JSON.stringify({schema:1,upstream:spec.upstream,model,orderedPhases:phases.map(p=>p.id),maxExactNewCalls:4,noOriginalReplay:true,ready:false,externalIssued:0}));process.exit(0);}
assert(rootMode==='live'&&process.argv.length===3&&process.argv[2]==='--one-authorized-batch'&&process.env.WY_DEV116_DRAFT_REAL_AUTHORIZED==='approved-exact-synthetic-drafts-and-six-summary-only');
const key=process.env.RJMODEL_API_KEY;
if(typeof key!=='string'||key.length<8){writeFileSync(output,JSON.stringify({failure:'dedicated authorized provider credential unavailable',outboundCount:0,listenerClosed:true}),{mode:0o600});process.exit(2);}
for(const name of Object.keys(process.env))if(/(?:API.?KEY|TOKEN|SECRET|CREDENTIAL|PASSWORD)/i.test(name))delete process.env[name];
const sentinel='dev107-private-local-fixture-'+randomBytes(24).toString('hex');
const record={schema:1,scope:'independent known synthetic pure-text drafts; six official summary fields only for team; inert single connectivity probe; no native qualification',outboundCount:0,events:[],halted:false,rejectedCount:0,listenerClosed:false,startedAt:new Date().toISOString()};
const save=()=>{const temp=output+'.tmp';writeFileSync(temp,JSON.stringify(record,null,2)+'\n',{mode:0o600});renameSync(temp,output);};
const safeRespond=(res,status,msg)=>{if(!res.headersSent)res.writeHead(status,{'content-type':'application/json'});if(!res.writableEnded)res.end(JSON.stringify({error:{message:msg}}));};
const sameOwner=sameOwnedDraftApp;
let active=null,ingress=null,closing=false;
const credentialForms=[key,encodeURIComponent(key),JSON.stringify(key).slice(1,-1),sentinel];
const server=http.createServer(async(req,res)=>{
 let phaseEntry=null;
 try{
  assert(!closing&&!record.halted&&!active&&!ingress&&record.outboundCount<phases.length);
  // Reserve the only allowed ingress synchronously, before any await.
  ingress=req;
  assert(req.socket.remoteAddress==='127.0.0.1'&&req.method==='POST'&&req.url==='/v1/messages'&&req.headers.authorization==='Bearer '+sentinel&&!req.headers['x-api-key']&&req.headers['anthropic-version']==='2023-06-01');
  const ix=record.outboundCount,phase=phases[ix],a=read('authority-current.json');
  assert(a.schema===1&&a.index===ix&&a.phase===phase.id&&a.model===model&&a.sourceManifestSha256===spec.sourceManifestSha256&&a.hostContract===spec.hostContract&&a.asarSha256===spec.asarSha256&&a.exeSha256===spec.exeSha256);
  sameOwner(a.appIdentity);
  if(ix>0){const last=record.events.at(-1);assert(last?.phase===phases[ix-1].id&&last.responseComplete&&last.status>=200&&last.status<300&&!last.unknown&&last.delivered);}
  const expected=JSON.stringify(bodyFor(phase,a.catalog));
  assert.equal(a.bodySha256,sha(expected));
  assert.equal(a.catalogSha256,a.catalog?sha(JSON.stringify(a.catalog)):null);
  assert.equal(req.headers['anthropic-beta'],phase.kind==='connectivity'?beta:undefined);
  const chunks=[];let len=0;for await(const piece of req){len+=piece.length;if(len>16384){req.destroy();throw Error('request-bound');}chunks.push(piece);}
  const raw=Buffer.concat(chunks);
  assert(raw.equals(Buffer.from(expected)));
  // A concurrent/unknown ingress permanently stops new issuance. Check the
  // same authority and owner again after the asynchronous body observation.
  assert(ingress===req&&!closing&&!record.halted&&!active&&record.outboundCount===ix);
  assert.equal(sha(JSON.stringify(read('authority-current.json'))),sha(JSON.stringify(a)));sameOwner(a.appIdentity);
  // Count irrevocable issuance before the first upstream operation.
  const p={index:ix,phase:phase.id,model,requestSha256:sha(raw),requestBytes:raw.length,catalogSha256:a.catalogSha256,issuedAt:new Date().toISOString(),status:null,responseComplete:false,unknown:false,delivered:false};
  phaseEntry=p;record.events.push(p);record.outboundCount++;save();
  let timer=null,upstreamResponse=null,ended=false;
  const incomplete=(reason)=>{if(ended)return;ended=true;clearTimeout(timer);record.halted=true;p.unknown=true;p.failure=reason;save();try{upstreamResponse?.destroy();}catch{}try{u.destroy();}catch{}active=null;safeRespond(res,502,'Original response unknown; do not retry');};
  const accept=phase.kind==='connectivity'?'text/event-stream':'application/json';
  const headers={'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept':accept,'anthropic-version':'2023-06-01','Content-Length':raw.length,...(phase.kind==='connectivity'?{'anthropic-beta':beta}:{})};
  const u=https.request(spec.upstream,{method:'POST',headers},r=>{
   upstreamResponse=r;p.status=r.statusCode??null;p.media=String(r.headers['content-type']??'').split(';')[0].toLowerCase();
   const response=[];let bytes=0;const bound=phase.kind==='connectivity'?2*1024*1024:512*1024;
   r.on('data',part=>{if(ended)return;bytes+=part.length;if(bytes>bound){incomplete('response-byte-bound');return;}response.push(part);});
   r.on('error',()=>incomplete('upstream-incomplete'));
   r.on('end',()=>{if(ended)return;if(!r.complete){incomplete('upstream-incomplete');return;}ended=true;clearTimeout(timer);active=null;
    const full=Buffer.concat(response);p.responseComplete=true;p.responseBytes=full.length;p.responseSha256=sha(full);p.endedAt=new Date().toISOString();
    if(credentialForms.some(s=>s&&full.includes(Buffer.from(s)))){record.halted=true;p.failure='response contains forbidden credential';save();safeRespond(res,502,'Unsafe original response not delivered');return;}
    if(!(p.status>=200&&p.status<300)||p.media!==accept){record.halted=true;p.failure='known upstream status or media mismatch';save();safeRespond(res,p.status>=400&&p.status<=599?p.status:502,'Known original provider result; do not retry');return;}
    if(phase.kind!=='connectivity'){
      try{
       const v=JSON.parse(full.toString('utf8'));p.actualModel=typeof v.model==='string'?v.model:null;p.stopReason=typeof v.stop_reason==='string'?v.stop_reason:null;
       p.contentTypes=Array.isArray(v.content)?v.content.map(x=>['text','thinking','redacted_thinking'].includes(x?.type)?x.type:'unknown'):[];
       const final=Array.isArray(v.content)?v.content.filter(x=>x?.type==='text'&&typeof x.text==='string').map(x=>x.text).join(''):'';
       p.finalTextBytes=Buffer.byteLength(final);p.finalTextSha256=sha(final);
       assert(p.actualModel===model&&p.stopReason==='end_turn'&&p.contentTypes.length&&p.contentTypes.every(x=>x!=='unknown')&&final.trim());
       const candidate=JSON.parse(final.trim().match(/^\x60\x60\x60(?:json)?\s*\n([\s\S]*?)\n\x60\x60\x60$/i)?.[1]??final);
       const known=phase.kind==='bot'?['name','description','soul','scope','sop','roleKeys']:['name','description','templateIds','leadTemplateId','missingRoles'];
       assert(candidate&&typeof candidate==='object'&&!Array.isArray(candidate));p.finalCandidateShape={knownFields:Object.fromEntries(known.map(k=>[k,Object.hasOwn(candidate,k)?{type:Array.isArray(candidate[k])?'array':candidate[k]===null?'null':typeof candidate[k]}:{type:'missing'}])),extraFieldCount:Object.keys(candidate).filter(k=>!known.includes(k)).length};p.candidateSha256=sha(JSON.stringify(candidate));p.rawCandidateCanonicalSha256=canonical(candidate);
       const normalized=normalizeCandidate(phase.kind,candidate);p.productionSchemaProjectionValid=normalized.ok;
       if(normalized.ok){p.normalizedCandidateCanonicalSha256=canonical(normalized.value);p.normalizationDiffers=p.normalizedCandidateCanonicalSha256!==p.rawCandidateCanonicalSha256;}
       // Actual product schema validation is not replaced: pass the unchanged
       // known text response to the App, which must parse and accept it.
      }catch{record.halted=true;p.failure='known invalid/unsafe draft response shape';save();safeRespond(res,502,'Actual complete response was not a supported draft');return;}
    }
    p.delivered=true;save();if(!res.headersSent)res.writeHead(p.status,{'content-type':accept});if(!res.writableEnded)res.end(full);
   });
  });
  active={p,u,stop:()=>incomplete('owned fixture stopped original request')};timer=setTimeout(()=>incomplete('original upstream deadline'),55000);
  u.on('error',e=>incomplete('upstream:'+String(e?.code??'transport').replace(/[^A-Z0-9_:-]/gi,'').slice(0,32)));
  res.on('close',()=>{if(!res.writableEnded&&!p.responseComplete)incomplete('original downstream closed');});u.end(raw);
 }catch{record.rejectedCount++;record.halted=true;if(phaseEntry&&!phaseEntry.responseComplete){phaseEntry.unknown=true;phaseEntry.failure='local issuance exception';}save();safeRespond(res,403,'Exact authorized staged fixture rejected; stop');}
 finally{if(ingress===req)ingress=null;}
});
server.listen(0,'127.0.0.1',()=>{
 writeFileSync(localSentinel,sentinel+'\n',{mode:0o600,flag:'wx'});
 save();writeFileSync(ready,JSON.stringify({schema:1,pid:process.pid,endpoint:'http://127.0.0.1:'+server.address().port,sourceManifestSha256:spec.sourceManifestSha256,scope:'exact authorized four-phase only',model},null,2)+'\n',{mode:0o600,flag:'wx'});
});
function close(){if(closing)return;closing=true;if(active&&!active.p.responseComplete)active.stop();server.closeAllConnections();server.close(()=>{record.listenerClosed=true;record.closedAt=new Date().toISOString();save();process.exit(0);});}
process.on('SIGTERM',close);process.on('SIGINT',close);const closePoll=setInterval(()=>{if(existsSync(join(root,'owned-relay-close-request.txt')))close();},200);closePoll.unref();setTimeout(close,15*60*1000).unref();
