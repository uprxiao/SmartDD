import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import {once} from 'node:events';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,lstatSync,realpathSync,existsSync,renameSync,readdirSync} from 'node:fs';
import {join,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import * as f from '../driver/fixture-spec.mjs';
import {createPolicy,stageSequence,phaseCaps,totalCap,sha} from './policy.mjs';
import {streamChecked,plainChecked} from './sse-guard.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url))),publicToken='magpie-claude',port=3425,phaseFile=join(root,'driver/phase.json'),stateFile=join(root,'evidence/relay-state.json'),stopFile=join(root,'relay/stop.json');
const R=readFileSync('/private/tmp/willyou-bot-development-current-root','utf8').trim(),frozen=join(R,'DEV99-source'),manifest=join(R,'DEV99-source-manifest.json');
const H=p=>sha(readFileSync(p));assert.equal(root,realpathSync(root));assert.equal(root,'/private/tmp/willyou-a005-dev99-E.c04T9F');assert.equal(H(manifest),'6416071dc72ab0ab2b613c39684cf63c41432ee5dc9736a91abbd7627f10f5b9');
assert.equal(H(join(root,'driver/fixture-spec.mjs')),'979bbae61ff0f689c8213f2891059e59cf4a04171930e040210ab6246b80817c');
assert.deepEqual(f.phaseOrder,stageSequence);assert.deepEqual(f.limitsByPhase,phaseCaps);assert.equal(f.totalLimit,totalCap);
const expectedExe=join(R,'DEV99-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou');assert.equal(realpathSync(expectedExe),expectedExe);assert.equal(H(expectedExe),'a3ddb244b04d451bb5d1cfb194bb86e15cd7b761032f8dfc7c42f25fba8ef8bd');
const workSource=readFileSync(join(frozen,'src/main/core/bots/host-tools.ts'),'utf8'),workCatalog=[...workSource.matchAll(/tool\('(wy_work_[a-z_]+)'/g)].map(m=>m[1]);
const fm=JSON.parse(readFileSync(manifest,'utf8')),all=[...fm.overlay,...fm.approvedAssets];assert(all.some(x=>x.path==='src/main/core/bots/host-tools.ts'&&x.sha256===sha(workSource)));
// Only defensive detection from frozen product distribution; no real or
// private user library is read, no snippets are stored or sent.
const ownRoleRoot=join(frozen,'docs/里程碑/M18_Bots数字员工/技研/D41-E_六岗配置候选');
const fragments=[];let protectedBodyFiles=0;
function addBody(p){
 if(!existsSync(p)||!lstatSync(p).isFile()||lstatSync(p).isSymbolicLink())return;
 const text=readFileSync(p,'utf8');protectedBodyFiles++;
 const candidates=text.split(/\r?\n/).map(x=>x.trim()).filter(x=>x.length>=85&&/[\p{L}]{8,}/u.test(x)).sort((a,b)=>b.length-a.length);
 for(const line of candidates.slice(0,2)){const fragment=line.slice(Math.min(5,Math.floor(line.length/10)),Math.min(line.length,145));if(fragment.length>=80&&!workSource.includes(fragment))fragments.push(fragment);}
}
if(existsSync(ownRoleRoot)){
 addBody(join(ownRoleRoot,'common.md'));
 for(const d of readdirSync(join(ownRoleRoot,'roles'),{withFileTypes:true}).filter(d=>d.isDirectory())){
  for(const n of ['SOUL.md','Scope.md','SOP.md'])addBody(join(ownRoleRoot,'roles',d.name,n));
 }
}
const foundRoleFiles=protectedBodyFiles;
const methodRoot=join(frozen,'resources/bot-methods');
if(existsSync(methodRoot))for(const d of readdirSync(methodRoot,{withFileTypes:true}).filter(d=>d.isDirectory())){
 for(const n of ['SKILL.md','CHECKS.md'])addBody(join(methodRoot,d.name,n));
}
assert(foundRoleFiles===19,'exact frozen official role body protection set');
const policy=createPolicy({root,fixture:f,workCatalog,forbiddenFragments:fragments,systemPathVerifier:cwd=>{try{const st=lstatSync(cwd);return realpathSync(cwd)===cwd&&st.isDirectory()&&!st.isSymbolicLink()&&!(st.mode&0o077);}catch{return false;}}});
const initial=JSON.parse(readFileSync(phaseFile,'utf8'));assert.equal(initial.identity,f.identity);assert.equal(initial.seq,0);assert.equal(initial.stage,'locked-precondition');
const state={schema:1,identity:f.identity,root,phase:initial.stage,seq:0,stageStartedAt:Date.now(),inFlight:false,unknown:false,scopeClosed:false,closed:false,traffic:[],rejects:[],phaseEvents:[{stage:initial.stage,seq:0}],toolLedgerEntries:0,listenerPid:process.pid,protectedBodyFiles,protectedFragmentCount:fragments.length,limitsByPhase:phaseCaps,totalLimit:totalCap};
let immutableScope={},pinnedAppBirth=null;const allowedScope=new Set(['providerId','profileId','projectId','teamId','workId','planId','appPid']);
const safeProxy=Object.fromEntries(['HTTP_PROXY','HTTPS_PROXY','NO_PROXY','http_proxy','https_proxy','no_proxy','ALL_PROXY','all_proxy'].flatMap(k=>process.env[k]?[[k,process.env[k]]]:[]));
function save(){
 const temp=stateFile+'.new';writeFileSync(temp,JSON.stringify(state,null,2)+'\n',{mode:0o600});renameSync(temp,stateFile);
}
function readPhase(){
 assert.equal(realpathSync(phaseFile),phaseFile);const s=lstatSync(phaseFile);assert(s.isFile()&&!s.isSymbolicLink()&&(s.mode&0o077)===0&&s.size<64*1024);
 const p=JSON.parse(readFileSync(phaseFile,'utf8'));
 assert(p.schema===1&&p.identity===f.identity&&Number.isSafeInteger(p.seq)&&stageSequence.includes(p.stage)&&p.scope&&typeof p.scope==='object'&&!Array.isArray(p.scope));
 assert(Object.keys(p.scope).every(k=>allowedScope.has(k)));
 for(const [k,v] of Object.entries(p.scope)){
  if(k==='appPid')assert(Number.isSafeInteger(v)&&v>0);
  else assert(typeof v==='string'&&/^[A-Za-z0-9_-]{4,160}$/.test(v));
  if(immutableScope[k]!==undefined)assert.equal(immutableScope[k],v);
 }
 if(p.seq===state.seq){assert.equal(p.stage,state.phase);return p;}
 assert(p.seq>state.seq&&stageSequence.indexOf(p.stage)>stageSequence.indexOf(state.phase)&&!state.inFlight,'phase identity/order/in-flight');
 // The driver may atomically advance through an observed zero-traffic stage
 // when no request arrives; recorded seq must still be monotone.
 assert(Object.keys(immutableScope).every(k=>p.scope[k]===immutableScope[k]));
 immutableScope={...p.scope};state.phase=p.stage;state.seq=p.seq;state.stageStartedAt=Date.now();
 state.phaseEvents.push({stage:p.stage,seq:p.seq,scope:p.scope,at:new Date().toISOString()});save();return p;
}
function scopeReady(p){
 if(!p.scope.appPid||!p.scope.providerId)return false;
 if(p.stage==='connectivity')return true;
 if(!p.scope.profileId)return false;
 if(p.stage==='qualification')return true;
 if(!p.scope.projectId||!p.scope.teamId)return false;
 if(p.stage==='ordinary-question')return true;
 if(!p.scope.workId)return false;
 return p.stage==='preparation'||p.stage==='work-execution'&&!!p.scope.planId;
}

function exactAppAlive(p){
 const pid=p.scope.appPid;
 if(!Number.isSafeInteger(pid)||pid<2)return false;
 const pro=spawnSync('/bin/ps',['-p',String(pid),'-ww','-o','lstart=','-o','comm='],{encoding:'utf8',timeout:6000});
 if(pro.status!==0||pro.error||pro.signal||pro.stderr.trim())return false;
 const line=pro.stdout.trim();
 if(!line.endsWith(' '+expectedExe)||line.includes('\n'))return false;
 const birth=sha(line);
 if(pinnedAppBirth!==null&&pinnedAppBirth!==birth)return false;
 if(pinnedAppBirth===null){pinnedAppBirth=birth;state.exactAppIdentity={pid,birthDigest:birth,executableSha256:H(expectedExe)};save();}
 return true;
}
function stageBlocked(p){
 if(state.unknown||state.scopeClosed||state.closed||state.inFlight)return 'previous-unsettled-or-closed';
 if(Date.now()>deadline)return 'run-observation-deadline';
 if(!phaseCaps[p.stage]||!scopeReady(p))return 'closed-phase-or-exact-owner';
 if(state.traffic.length>=totalCap||state.traffic.filter(x=>x.stage===p.stage).length>=phaseCaps[p.stage])return 'request-bound';
 return null;
}
const deadline=Date.now()+55*60*1000;
if(process.argv[2]==='--static-only'){
 assert(process.argv.length===3);console.log('static relay identity, frozen work catalog and protected body sets:',JSON.stringify({root,sourceManifest:H(manifest),workCatalog:workCatalog.length,protectedBodyFiles,protectedFragmentCount:fragments.length,phaseCaps,totalCap,listenerStarted:false,remoteCalls:0}));process.exit(0);
}
assert(process.argv[2]==='--execute-once'&&process.argv.length===3&&process.env.WY_DEV99_A005_RELAY_APPROVED===f.identity,'one exact run authorization');
assert(!existsSync(stateFile)&&!existsSync(stopFile));
const key=process.env.RJMODEL_API_KEY;assert(typeof key==='string'&&key.length>=8,'approved isolated relay key unavailable');
for(const k of Object.keys(process.env))if(!['PATH','LANG','LC_ALL','TZ','TMPDIR'].includes(k))delete process.env[k];
function ownPortVacant(){
 const p=spawnSync('/usr/sbin/lsof',['-nP','-iTCP:'+port,'-sTCP:LISTEN'],{encoding:'utf8',timeout:10000});
 return p.status===1&&!p.error&&!p.signal&&!p.stdout.trim()&&!p.stderr.trim();
}
assert(ownPortVacant(),'exact local public fixture port already occupied; do not interfere');
const upstreamAgent=new https.Agent({keepAlive:true,proxyEnv:safeProxy});
const outError=(res,status,code)=>{if(!res.headersSent)res.writeHead(status,{'content-type':'application/json','connection':'close'}).end(JSON.stringify({type:'error',error:{type:'invalid_request_error',message:'isolated safety guard: '+code}}));else res.destroy();};
function reject(res,code){
 state.scopeClosed=true;state.rejects.push({stage:state.phase,code,bodyForwarded:false,at:new Date().toISOString()});save();outError(res,403,code);
}
function safeResponseCode(s){return typeof s==='string'&&/^[A-Za-z0-9_-]{1,60}$/.test(s)?s:'transport-error';}
function headersFrom(upstream){
 const h={...upstream.headers};for(const n of ['connection','transfer-encoding','keep-alive','location','content-length','content-encoding','set-cookie'])delete h[n];
 return {...h,'connection':'close'};
}
async function issue(req,res,path,query,raw,p,meta){
 state.inFlight=true;const row={index:state.traffic.length+1,stage:p.stage,path,query,phaseSeq:p.seq,requestDigest:sha(raw),requestBytes:raw.length,admission:meta,upstreamAttempted:true,known:false,status:null,startedAt:new Date().toISOString()};
 state.traffic.push(row);save();let reqUp,upstream;
 try{
  const headers={};
  for(const n of ['content-type','accept','anthropic-version','anthropic-beta','user-agent','x-app'])if(typeof req.headers[n]==='string')headers[n]=req.headers[n];
  headers.authorization='Bearer '+key;headers['content-length']=String(raw.length);headers['accept-encoding']='identity';
  const url=new URL('https://rjmodel.rjupc.com'+path+query);assert.equal(url.origin,'https://rjmodel.rjupc.com');assert(!url.username&&!url.password&&!url.hash);
  upstream=await new Promise((resolve,reject)=>{
   reqUp=https.request(url,{method:'POST',headers,agent:upstreamAgent},resolve);reqUp.setTimeout(120000,()=>reqUp.destroy(Error('original-upstream-idle-timeout')));reqUp.once('error',reject);reqUp.end(raw);
  });
  row.status=upstream.statusCode;save();
  const encoding=upstream.headers['content-encoding']??'identity';
  if(encoding!=='identity')throw Error('unexpected-upstream-response-encoding');
  const isSse=String(upstream.headers['content-type']??'').includes('text/event-stream');
  if(row.status===200&&path==='/v1/messages'&&isSse)await streamChecked({up:upstream,res,row,stage:p.stage,policy,key,save:()=>{state.toolLedgerEntries=policy.historySize();save();},headersFrom});
  else await plainChecked({up:upstream,res,row,path,key,headersFrom});
  row.known=true;row.finishedAt=new Date().toISOString();
  if(row.status!==200&&row.status!==400)state.scopeClosed=true;
  if(row.status>=500){row.known=false;state.unknown=true;}
  // Known 400 is only a real returned compatibility rejection; the
  // original native may issue a distinct body, never an exact replay.
  if(p.stage==='connectivity'&&row.status!==200)state.scopeClosed=true;
 }catch(e){
  row.error=safeResponseCode(e?.message);row.finishedAt=new Date().toISOString();
  row.known=false;state.unknown=true;state.scopeClosed=true;
  if(upstream&&!upstream.destroyed)upstream.destroy();if(reqUp&&!reqUp.destroyed)reqUp.destroy();
  if(!res.destroyed)outError(res,502,'original-upstream-or-response-guard');
 }finally{state.inFlight=false;save();}
}
const server=http.createServer((req,res)=>{void(async()=>{
 let p;try{p=readPhase();}catch{return reject(res,'exact-phase-identity');}
 if(stageBlocked(p))return reject(res,stageBlocked(p));
 const url=new URL(req.url??'/','http://127.0.0.1');
 if(req.method!=='POST'||req.socket.remoteAddress!=='127.0.0.1'||req.socket.localAddress!=='127.0.0.1'||!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)||
 !['/v1/messages','/v1/messages/count_tokens'].includes(url.pathname)||!['','?beta=true'].includes(url.search)||url.hash||url.origin!=='http://127.0.0.1'||
 (req.headers['content-encoding']!==undefined&&req.headers['content-encoding']!=='identity')||
 (req.headers.authorization!==undefined&&req.headers.authorization!=='Bearer '+publicToken)||(req.headers['x-api-key']!==undefined&&req.headers['x-api-key']!==publicToken)||
 (req.headers.authorization===undefined&&req.headers['x-api-key']===undefined))return reject(res,'exact-local-method-route-token');
 const chunks=[];let n=0;
 for await(const c of req){n+=c.length;if(n>48*1024*1024)return reject(res,'bounded-original-body');chunks.push(c);}
 const raw=Buffer.concat(chunks);if(raw.includes(Buffer.from(key)))return reject(res,'actual-secret-in-body');
 let body;try{body=JSON.parse(raw.toString('utf8'));}catch{return reject(res,'original-json-shape');}
 let now;try{now=readPhase();}catch{return reject(res,'exact-phase-before-issue');}
 if(now.seq!==p.seq||stageBlocked(now))return reject(res,'phase-or-bound-changed-before-issue');
 if(!exactAppAlive(p))return reject(res,'exact-original-private-app-process');
 const meta=policy.checkRequest(p.stage,url.pathname,body);body=undefined;
 if(!meta.ok)return reject(res,meta.code);
 const h=sha(raw);if(url.pathname==='/v1/messages'&&state.traffic.some(x=>x.path===url.pathname&&x.requestDigest===h))return reject(res,'exact-original-message-replay');
 await issue(req,res,url.pathname,url.search,raw,p,meta);
})().catch(()=>reject(res,'unexpected-original-local-contract'));});
server.headersTimeout=10000;server.requestTimeout=150000;server.keepAliveTimeout=1000;
server.on('connect',(_q,s)=>{state.scopeClosed=true;state.rejects.push({stage:state.phase,code:'connect-tunnel-rejected',bodyForwarded:false});save();s.destroy();});
server.on('clientError',(_e,s)=>{s.destroy();});
server.listen({host:'127.0.0.1',port,exclusive:true});await once(server,'listening');assert.equal(server.address().address,'127.0.0.1');state.listenerReady=true;save();
console.log('isolated relay ready on exact local test port; no provider request issued.');
let closing=false;
async function closeIfReady(){
 if(closing)return;
 let p;try{p=readPhase();}catch{return;}
 if(p.stage!=='closed-observation'&&!existsSync(stopFile))return;
 if(state.inFlight)return;
 if(existsSync(stopFile)){
  let s;try{s=JSON.parse(readFileSync(stopFile,'utf8'));}catch{return;}
  if(s.identity!==f.identity||s.stop!==true)return;
 }
 closing=true;state.scopeClosed=true;
 server.closeAllConnections();await new Promise(resolve=>server.close(resolve));upstreamAgent.destroy();state.closed=true;state.listenerReady=false;state.closedAt=new Date().toISOString();save();process.exitCode=state.unknown||state.rejects.length?1:0;
}
const interval=setInterval(()=>void closeIfReady().then(()=>{if(closing)clearInterval(interval);}),200);
