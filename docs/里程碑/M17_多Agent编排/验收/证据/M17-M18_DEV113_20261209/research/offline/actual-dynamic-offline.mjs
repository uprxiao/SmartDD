import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,realpathSync,existsSync,writeFileSync,readdirSync} from 'node:fs';
import {join,basename} from 'node:path';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
const root=process.argv[2],output=join(root,'actual-dynamic-offline.json');
assert(/^\/private\/tmp\/willyou-dev113-dynamic-native\.[A-Za-z0-9]+$/.test(root)&&realpathSync(root)===root);
for(const p of [root,join(root,'home'),join(root,'state'),join(root,'tmp'),join(root,'work')]){
 const s=lstatSync(p);assert(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0);
}
assert.deepEqual(readdirSync(join(root,'work')),[]);
assert(!existsSync(join(root,'state','auth.json'))&&!existsSync(output));
const cwd=join(root,'work'),exe=realpathSync('/Users/liubu/.local/bin/codex');
assert(exe.startsWith('/Users/liubu/.local/')&&basename(exe)==='codex.js');
const env={HOME:join(root,'home'),CODEX_HOME:join(root,'state'),TMPDIR:join(root,'tmp'),PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin',LANG:'en_US.UTF-8',CODEX_INTERNAL_ORIGINATOR_OVERRIDE:'willyou'};
const sha=v=>createHash('sha256').update(typeof v==='string'?v:JSON.stringify(v)).digest('hex');
const defs=[{type:'function',name:'wy_work_context',description:'Isolated synthetic metadata only; do not invoke in this zero-turn observation.',inputSchema:{type:'object',properties:{},required:[],additionalProperties:false},deferLoading:false},
{type:'function',name:'wy_work_input',description:'Isolated synthetic input metadata only; do not invoke in this zero-turn observation.',inputSchema:{type:'object',properties:{ref:{type:'string'}},required:['ref'],additionalProperties:false},deferLoading:false}];
const args=['app-server','-c','cli_auth_credentials_store="file"','-c','features.apps=false','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'];
const report={kind:'actual offline isolated official app-server dynamic declaration start/resume, no account, no model/tool call',schema:1,expectedToolNames:defs.map(d=>d.name),syntheticDefinitions:defs,processes:[],modelTurns:0,toolRequests:0,authContentRead:false};
let seq=0;
function timeout(p,ms,label){return new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error(label+' timeout')),ms);p.then(x=>{clearTimeout(t);resolve(x)},e=>{clearTimeout(t);reject(e)})})}
function open(label){
 const child=spawn(exe,args,{env,cwd,stdio:['pipe','pipe','pipe']});
 const observed={label,pid:child.pid,requestMethods:[],notificationTypes:{},serverRequestCount:0};report.processes.push(observed);
 const pending=new Map();let closed=false;
 const ended=new Promise(resolve=>child.once('exit',(code,signal)=>{observed.exit={code,signal};closed=true;for(const w of pending.values())w.reject(Error('native exit'));pending.clear();resolve(observed.exit)}));
 child.stderr.on('data',()=>{});child.stdin.on('error',()=>{});child.on('error',()=>{closed=true;for(const w of pending.values())w.reject(Error('native spawn'));pending.clear()});
 createInterface({input:child.stdout,crlfDelay:Infinity}).on('line',line=>{try{
  const m=JSON.parse(line);
  if(typeof m.method==='string'&&Object.hasOwn(m,'id')){observed.serverRequestCount++;if(m.method==='item/tool/call')report.toolRequests++;child.stdin.write(JSON.stringify({id:m.id,error:{code:-32601,message:'zero-turn observation; all requests denied'}})+'\n');return;}
  if(typeof m.method==='string'){const key=['thread/started','thread/status/changed','account/updated','modelProvider/discovery/changed','mcpServer/startupStatus/updated','turn/started','turn/completed'].includes(m.method)?m.method:'other';observed.notificationTypes[key]=(observed.notificationTypes[key]||0)+1;return;}
  const w=pending.get(m.id);if(w){pending.delete(m.id);if(m.error){const e=Error('native RPC rejection');e.fact={code:m.error.code,messageSha256:sha(String(m.error.message??''))};w.reject(e);}else w.resolve(m.result);}
 }catch{/* no raw output retained */}});
 const rpc=(method,params)=>{assert(!closed&&method!=='turn/start'&&method!=='item/tool/call');const id=++seq;observed.requestMethods.push(method);const p=new Promise((resolve,reject)=>pending.set(id,{resolve,reject}));child.stdin.write(JSON.stringify({id,method,params})+'\n');return timeout(p,15000,method);};
 const notify=(method,params)=>{assert(!closed);child.stdin.write(JSON.stringify({method,...(params?{params}:{})})+'\n');};
 async function close(){if(!closed)child.stdin.end();try{await timeout(ended,8000,'normal exit')}catch{if(!closed){child.kill('SIGTERM');await timeout(ended,2000,'owned native exit')}} return observed.exit;}
 return {rpc,notify,close,observed};
}
async function ready(p){await p.rpc('initialize',{clientInfo:{name:'willyou',version:'1'},capabilities:{experimentalApi:true}});p.notify('initialized')}
const choice={cwd,model:'gpt-6.2-sol',config:{model_reasoning_effort:'high'},approvalPolicy:'never',sandbox:'read-only',developerInstructions:'This is an isolated synthetic zero-turn declaration observation. Do not invoke any tool or model input.',allowProviderModelFallback:false};
function projection(r){return {threadId:r?.thread?.id,model:r?.model,effort:r?.reasoningEffort,approvalPolicy:r?.approvalPolicy,sandboxType:r?.sandbox?.type,activePermissionId:r?.activePermissionProfile?.id??null,scopeExact:r?.cwd===cwd||r?.thread?.cwd===cwd,returnedPath:typeof r?.thread?.path==='string'&&r.thread.path.startsWith(env.CODEX_HOME+'/')?r.thread.path.slice(env.CODEX_HOME.length+1):null,rootResponseFields:Object.keys(r??{}),threadFields:Object.keys(r?.thread??{}),dynamicToolAckFields:Object.keys(r?.thread??{}).filter(x=>x.toLowerCase().includes('dynamic'))};}
let p;
try{
 report.stage='fresh local native thread';p=open('start');await ready(p);
 const r=await p.rpc('thread/start',{...choice,dynamicTools:defs,ephemeral:false});
 report.started=projection(r);
 assert(typeof r?.thread?.id==='string');
 const l=await p.rpc('mcpServerStatus/list',{threadId:r.thread.id,detail:'full',limit:32});
 report.startMcp={rowCount:Array.isArray(l?.data)?l.data.length:null,complete:l?.nextCursor===null||l?.nextCursor===undefined};assert(report.startMcp.rowCount===0&&report.startMcp.complete);
 assert.deepEqual(await p.close(),{code:0,signal:null});p=undefined;
 report.stage='reopen exact persisted local thread';
 p=open('resume');await ready(p);
 // Start-only dynamic declaration is not re-supplied on resume.
 const {allowProviderModelFallback:_,...resume}=choice;
 const q=await p.rpc('thread/resume',{...resume,threadId:r.thread.id,excludeTurns:true});
 report.resumed=projection(q);
 assert(q?.thread?.id===r.thread.id);
 const ll=await p.rpc('mcpServerStatus/list',{threadId:r.thread.id,detail:'full',limit:32});
 report.resumeMcp={rowCount:Array.isArray(ll?.data)?ll.data.length:null,complete:ll?.nextCursor===null||ll?.nextCursor===undefined};assert(report.resumeMcp.rowCount===0&&report.resumeMcp.complete);
 assert.deepEqual(await p.close(),{code:0,signal:null});p=undefined;
 report.success=true;report.stage='closed';
}catch(e){report.success=false;report.error={name:e?.name??'Error',messageSha256:sha(String(e?.message??e)),...(e?.fact?{fact:e.fact}:{})};}
finally{
 if(p)try{await p.close()}catch{}
 report.authFileAbsent=!existsSync(join(root,'state','auth.json'));
 report.workRemainsEmpty=readdirSync(cwd).length===0;report.finishedAt=new Date().toISOString();
 writeFileSync(output,JSON.stringify(report,null,2)+'\n',{mode:0o600});
 console.log(JSON.stringify({stage:report.stage,success:report.success,error:report.error,processes:report.processes.map(p=>({label:p.label,pid:p.pid,exit:p.exit})),modelTurns:0,toolRequests:report.toolRequests,authFileAbsent:report.authFileAbsent}));
 process.exitCode=report.success?0:1;
}
