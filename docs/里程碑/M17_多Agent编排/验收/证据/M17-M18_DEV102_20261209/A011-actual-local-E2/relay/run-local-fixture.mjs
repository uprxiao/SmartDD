// Fixed local-only transport for exactly one connectivity check and one
// first qualification HTTP400. This program has NO upstream/client request,
// no account/key reader, no tool execution and no native/desktop launcher.
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {spawnSync,execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,renameSync,existsSync,lstatSync,realpathSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import * as f from '../driver/fixture-spec.mjs';
import * as T from '../driver/target.mjs';
import {classify,guardEnvelope,sha,same,warmupProof} from './policy.mjs';
const {ROOT,R,F,EXE,ASAR,HELPER,DATA,HOME,TMP,E,PHASE,RELAY_STATE,SHAS,basePath}=T;
const rb=join(ROOT,'relay');assert.equal(realpathSync(dirname(process.argv[1])),rb);assert.equal(process.argv.length,3);assert(['--plan','--execute-once'].includes(process.argv[2]));
const read=p=>JSON.parse(readFileSync(p,'utf8')),fileSHA=p=>sha(readFileSync(p));
const seed=read(join(E,'preconditions.json'));assert.equal(fileSHA(join(E,'preconditions.json')),SHAS.seed);assert.equal(seed.root,ROOT);assert.equal(seed.identity,f.identity);
function assertPins(){for(const p of seed.pins){assert.equal(realpathSync(p.path),p.canonical);const s=lstatSync(p.path,{bigint:true});assert.equal(String(s.ino),p.ino);assert.equal(String(s.dev),p.dev);assert.equal(Number(s.mode)&511,p.mode);}}
assertPins();const initial=read(PHASE);assert.equal(initial.stage,'locked-precondition');assert.equal(initial.seq,0);assert.equal(initial.identity,f.identity);assert.deepEqual(initial.scope,{});assert(!existsSync(RELAY_STATE));assert.deepEqual(readdirSync(DATA),[]);assert.deepEqual(readdirSync(HOME),[]);
assert.equal(fileSHA(join(R,'DEV101-source-manifest.json')),SHAS.manifest);assert.equal(fileSHA(ASAR),SHAS.asar);assert.equal(fileSHA(EXE),SHAS.exe);assert.equal(fileSHA(HELPER),SHAS.helper);
const mcpSource=readFileSync(join(F,'src/main/core/bots/native-probe-mcp.ts'),'utf8');const sourceMatch=/export const nativeProbeMcpSource=String\.raw`([\s\S]+)`;\s*$/.exec(mcpSource);assert(sourceMatch);const expectedMcpSHA=sha(sourceMatch[1]);
const event=(type,payload)=>`event: ${type}\ndata: ${JSON.stringify({type,...payload})}\n\n`;
const pingBody=event('message_start',{message:{id:'msg_a011_local_e2_connectivity',type:'message',role:'assistant',model:f.model,content:[],stop_reason:null,stop_sequence:null,usage:{input_tokens:1,output_tokens:0}}})+
 event('content_block_start',{index:0,content_block:{type:'tool_use',id:'toolu_a011_local_e2_wy_ping',name:'wy_ping',input:{}}})+
 event('content_block_stop',{index:0})+event('message_delta',{delta:{stop_reason:'tool_use',stop_sequence:null},usage:{output_tokens:1}})+event('message_stop',{});
const failureBody=JSON.stringify({type:'error',error:{type:'invalid_request_error',message:f.negativeSentinel},request_id:'req_a011_local_e2_synthetic_http400'});
const denyBody=JSON.stringify({type:'error',error:{type:'permission_error',message:'Local independent fixture safety stop; no retry'}});
const plan={scope:'pure local finite fixture; no client transport/upstream/tool/native launcher',identity:f.identity,root:ROOT,bind:'127.0.0.1:3425',onlyRoutes:[['connectivity','/v1/messages',200],['qualification','/v1/messages?beta=true',400]],caps:f.limitsByPhase,total:f.totalLimit,maxBodyBytes:1024*1024,warmupProof,expectedMcpSHA,pingSSEBytes:Buffer.byteLength(pingBody),pingSSESHA:sha(pingBody),fixedHTTP400SHA:sha(failureBody),negativeSentinelSHA:sha(f.negativeSentinel),providerAuthentication:'exact current canonical local Claude public x-api-key magpie-claude only',rawRequestRetention:false,appLaunched:false,listenerStarted:false,providerCalled:false,externalRequests:0};
if(process.argv[2]==='--plan'){console.log(JSON.stringify(plan,null,2));process.exit(0);}
assert.equal(process.env.WY_A011_LOCAL_APPROVED,f.identity);assert.equal(realpathSync(process.env.HOME),HOME);assert.equal(realpathSync(process.env.TMPDIR),TMP);assert.equal(process.env.PATH,basePath);assert.deepEqual(Object.keys(process.env).filter(k=>!['PATH','HOME','TMPDIR','LANG','TZ','WY_A011_LOCAL_APPROVED','__CF_USER_TEXT_ENCODING'].includes(k)),[]);delete process.env.WY_A011_LOCAL_APPROVED;
const vacant=spawnSync('/usr/sbin/lsof',['-nP','-iTCP:3425','-sTCP:LISTEN','-Fn'],{encoding:'utf8',timeout:6000});assert.equal(vacant.status,1,'Exact local 3425 must be unused; never interfere');assert.equal(vacant.stdout.trim(),'');assert.equal(vacant.stderr.trim(),'');
const writeAtomic=(file,v)=>{const tmp=file+'.tmp';writeFileSync(tmp,JSON.stringify(v,null,2)+'\n',{mode:0o600,flag:'wx'});renameSync(tmp,file);};
let phase=initial,closing=false;
const state={schema:1,identity:f.identity,root:ROOT,phase:initial.stage,seq:0,listenerReady:false,listenerPid:process.pid,scopeClosed:false,closed:false,inFlight:false,unknown:false,traffic:[],rejects:[],noUpstream:true,externalRequests:0};
function save(){assertPins();writeAtomic(RELAY_STATE,state);}
function stopReason(code){if(state.rejects.length<16)state.rejects.push({at:new Date().toISOString(),phase:phase.stage,code,afterKnownTargetFailure:state.traffic.some(t=>t.stage==='qualification'&&t.status===400&&t.known===true)});state.scopeClosed=true;save();}
function ident(p){assert(Number.isInteger(p)&&p>1);const x=JSON.parse(execFileSync(HELPER,[String(p)],{encoding:'utf8',timeout:3000,maxBuffer:4096}));assert.equal(x.schema,1);if(x.state==='running')assert.equal(x.pid,p);return x;}
function ownAppAlive(scope){
 if(!Number.isInteger(scope.appPid)||typeof scope.appBirth!=='string'||!/^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/.test(scope.appBirth)||!/^[a-f0-9]{64}$/.test(scope.appPsDigest??''))return false;
 try{const x=ident(scope.appPid);if(x.state!=='running'||x.startedAt!==scope.appBirth)return false;const ps=execFileSync('/bin/ps',['-p',String(scope.appPid),'-ww','-o','lstart=','-o','comm='],{encoding:'utf8',timeout:6000,maxBuffer:8192}).trim();return ps.endsWith(' '+EXE)&&!ps.includes('\n')&&sha(ps)===scope.appPsDigest;}catch{return false;}
}
function sql(statement){assertPins();const db=join(DATA,'smartdd.db');assert.equal(realpathSync(db),db);const st=lstatSync(db);assert(st.isFile()&&!st.isSymbolicLink());const out=execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 3000',db,statement],{encoding:'utf8',timeout:8000,maxBuffer:1024*1024});return out.trim()?JSON.parse(out):[];}
const count=table=>sql('SELECT count(*) n FROM '+table)[0].n;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
function verifyOwnProbeCwd(cwd){try{if(!cwd.startsWith(join(DATA,'bot-native-probes')+'/')||!/^probe-[A-Za-z0-9]{6}$/.test(dirname(cwd).split('/').at(-1))||cwd!==join(dirname(cwd),'work'))return false;for(const p of [dirname(cwd),cwd]){const s=lstatSync(p);if(realpathSync(p)!==p||!s.isDirectory()||s.isSymbolicLink()||(s.mode&0o077))return false;}const mcp=join(dirname(cwd),'probe-mcp.cjs');return realpathSync(mcp)===mcp&&lstatSync(mcp).isFile()&&!lstatSync(mcp).isSymbolicLink()&&fileSHA(mcp)===expectedMcpSHA;}catch{return false;}}
function scopeReady(p){try{
 if(!ownAppAlive(p.scope))return null;
 const providers=sql('SELECT id,preset,endpoints,auth_type,secret_ref,models FROM ai_providers');if(providers.length!==1)return null;const pr=providers[0];if(pr.id!==p.scope.providerId||pr.preset!=='magpie'||pr.auth_type!=='api-key'||pr.secret_ref!==null||!same(JSON.parse(pr.endpoints),{anthropic:'http://127.0.0.1:3425/'}))return null;
 if(count('app_secrets')!==0||['tasks','agent_tasks','agent_turns','capability_runs','bot_works','bot_work_runs','bot_execution_attempts','bot_admissions','agent_delegations','bot_budget_operations'].some(t=>count(t)!==0))return null;
 const models=JSON.parse(pr.models);if(models.length!==1||models[0].id!==f.model)return null;
 if(p.stage==='connectivity')return count('bot_native_profile_probes')===0&&models[0].availability.claude==='untested'?{providerId:pr.id}:null;
 const profiles=sql('SELECT profile_id,tool_id,source,provider_id,models,default_model FROM ai_run_configs');if(profiles.length!==1)return null;const profile=profiles[0];if(profile.profile_id!==p.scope.profileId||profile.provider_id!==pr.id||profile.source!=='provider'||profile.tool_id!=='tool-claude'||profile.default_model!==f.model||!same(JSON.parse(profile.models),[f.model])||models[0].availability.claude!=='available')return null;
 const probes=sql('SELECT request_id,profile_id,model,effort,host_contract,state,evidence_json,evidence_digest FROM bot_native_profile_probes');if(probes.length!==1)return null;const original=probes[0];if(original.state!=='running'||original.profile_id!==profile.profile_id||original.model!==f.model||original.effort!==f.effort||original.host_contract!==SHAS.main||original.evidence_json!==null||original.evidence_digest!==null||!uuid(original.request_id))return null;
 const probeRoot=join(DATA,'bot-native-probes');const items=readdirSync(probeRoot,{withFileTypes:true});if(items.length!==1||!items[0].isDirectory())return null;const cwd=join(probeRoot,items[0].name,'work');if(!verifyOwnProbeCwd(cwd))return null;
 return {providerId:pr.id,profileId:profile.profile_id,probeRequestId:original.request_id,cwdIdentity:sha(cwd)};
}catch{return null;}}
function readPhase(){
 const p=read(PHASE);assert(p.schema===1&&p.identity===f.identity&&f.phaseOrder.includes(p.stage)&&Number.isInteger(p.seq)&&p.scope&&typeof p.scope==='object'&&!Array.isArray(p.scope));
 if(p.seq===phase.seq){assert(same(p,phase));return;}
 const prior=f.phaseOrder.indexOf(phase.stage),next=f.phaseOrder.indexOf(p.stage);assert(p.seq===phase.seq+1&&(p.stage==='closed-observation'||next===prior+1));
 for(const k of Object.keys(phase.scope))assert.equal(p.scope[k],phase.scope[k]);
 if(p.stage!=='closed-observation'){
  assert(!state.scopeClosed&&!state.unknown&&!state.inFlight&&state.rejects.length===0&&state.traffic.every(t=>t.known));
  const required=['appPid','appBirth','appPsDigest','providerId',...(p.stage==='qualification'?['profileId','projectId','teamId','memberId']:[])];assert.deepEqual(Object.keys(p.scope).sort(),required.sort());
  assert(ownAppAlive(p.scope)&&uuid(p.scope.providerId));if(p.stage==='qualification')assert([p.scope.profileId,p.scope.projectId,p.scope.teamId,p.scope.memberId].every(uuid));
  assert.equal(state.traffic.filter(x=>x.stage===phase.stage).length,f.limitsByPhase[phase.stage]);
 }
 phase=p;state.phase=p.stage;state.seq=p.seq;if(p.stage==='closed-observation')state.scopeClosed=true;save();
}
let server;let markClosed;const fullyClosed=new Promise(resolve=>{markClosed=resolve;});
function refuse(res,code){stopReason(code);if(!res.headersSent)res.writeHead(403,{'Content-Type':'application/json','Connection':'close','Content-Length':String(Buffer.byteLength(denyBody))}).end(denyBody);else res.destroy();}
async function closeOwned(){if(closing)return;closing=true;state.scopeClosed=true;save();if(server?.listening){server.close();if(state.inFlight){state.unknown=true;server.closeAllConnections();}await once(server,'close').catch(()=>{});}state.listenerReady=false;state.closed=true;save();markClosed();}
server=http.createServer((req,res)=>{void (async()=>{
 try{readPhase();}catch{refuse(res,'invalid-phase-transition');return;}
 const env=guardEnvelope({...state,closing},phase.stage,{method:req.method,url:req.url,remoteAddress:req.socket.remoteAddress,headers:req.headers});if(!env.ok){refuse(res,env.code);return;}const wanted=env.route;
 const scope=scopeReady(phase);if(!scope){refuse(res,'exact-own-current-scope-not-ready');return;}
 state.inFlight=true;save();const chunks=[];let size=0;
 try{for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>plan.maxBodyBytes)throw Error('body-bound');chunks.push(b);} }catch{state.inFlight=false;state.unknown=true;save();refuse(res,'body-read-or-size-bound');return;}
 if(size!==env.declaredLength){state.inFlight=false;state.unknown=true;save();refuse(res,'original-body-length-mismatch');return;}
 const raw=Buffer.concat(chunks);let body;try{body=JSON.parse(raw.toString('utf8'));}catch{state.inFlight=false;save();refuse(res,'invalid-json');return;}
 // Verify same phase and original probe still live before one known reply.
 const found=classify(phase.stage,wanted,body,{verifyCwd:verifyOwnProbeCwd});
 if(!found.ok){state.inFlight=false;save();refuse(res,found.code);return;}
 if(!same(scope,scopeReady(phase))){state.inFlight=false;save();refuse(res,'original-scope-changed');return;}
 const response=found.response===200?pingBody:failureBody;
 const row={stage:phase.stage,path:wanted,status:found.response,kind:found.kind,known:false,requestSHA:sha(raw),requestBytes:size,proof:found,scope,onlyPublicLocalAuth:true,responseSHA:sha(response),responseBytes:Buffer.byteLength(response),toolEffects:0,externalRequests:0};
 state.traffic.push(row);save();
 res.once('finish',()=>{row.known=true;row.finishedAt=new Date().toISOString();state.inFlight=false;save();});
 res.once('close',()=>{if(!row.known){state.unknown=true;state.inFlight=false;save();}});
 res.writeHead(found.response,{'Content-Type':found.response===200?'text/event-stream':'application/json','Cache-Control':'no-store','Connection':'close','Content-Length':String(Buffer.byteLength(response))});res.end(response);
 })().catch(()=>{state.inFlight=false;state.unknown=true;try{refuse(res,'local-fixture-internal-error');}catch{res.destroy();}});});
server.requestTimeout=15000;server.headersTimeout=8000;server.keepAliveTimeout=1000;server.maxHeadersCount=64;server.maxConnections=4;
server.on('clientError',(_e,socket)=>{try{stopReason('invalid-local-client');}finally{socket.destroy();}});
server.listen(3425,'127.0.0.1');await once(server,'listening');state.listenerReady=true;state.address=server.address();assert(state.address.address==='127.0.0.1'&&state.address.port===3425);save();
const monitor=setInterval(()=>{try{readPhase();if(phase.stage==='closed-observation'){clearInterval(monitor);void closeOwned();}}catch{stopReason('invalid-phase-file');}},100);
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>{clearInterval(monitor);void closeOwned();});
await fullyClosed;clearInterval(monitor);console.log(JSON.stringify({identity:f.identity,closed:true,known:state.traffic.every(x=>x.known),requests:state.traffic.length,rejects:state.rejects.length,externalRequests:0}));
