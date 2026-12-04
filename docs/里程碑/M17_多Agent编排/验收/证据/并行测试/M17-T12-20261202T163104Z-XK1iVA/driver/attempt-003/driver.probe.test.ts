import Database from 'better-sqlite3';
import { randomUUID,createHash } from 'node:crypto';
import { spawn,type ChildProcess } from 'node:child_process';
import { readFileSync,writeFileSync,readdirSync,lstatSync,mkdirSync,existsSync,realpathSync } from 'node:fs';
import { join,relative,resolve } from 'node:path';
import { afterEach,expect,it } from 'vitest';
import { runBundledMigrations } from '../src/main/db/migrations';
import { AgentStore } from '../src/main/core/agent/agent-store';
import { AgentRunService,type OpenRunInput } from '../src/main/core/agent/agent-run-service';
import { CodexAppServerInstance } from '../src/main/core/agent/drivers/codex-app-server';
import { JsonlRpcPeer } from '../src/main/core/agent/jsonl-rpc';
import { DriverError,type AgentDriver } from '../src/main/core/agent/driver';
import { evaluateCapabilities } from '../src/main/core/agent/capabilities';
import { MacProcessIdentityReader,type ProcessIdentity } from '../src/main/core/applications/process-identity';
import { until } from '../src/main/core/agent/test-doubles';

const attempt=realpathSync(process.env.M17_ATTEMPT!);
const root=realpathSync(join(attempt,'runtime'));
if(!attempt.startsWith('/private/tmp/m17-')||!root.startsWith(attempt+'/'))throw Error('private test root required');
const exe=realpathSync(process.env.M17_CODEX_NATIVE!);
const exeVersion=process.env.M17_CODEX_VERSION!;
const policy='(version 1)(allow default)(deny network*)';
const sha=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex');
type Role='planning'|'worker';
type Pack={bindingSHA:string;binding:unknown;roots:{name:string;path:string;files:Record<string,string>;treeSHA:string}[]};
const receipt=JSON.parse(readFileSync(join(attempt,'pack-receipt.json'),'utf8')) as {roles:Record<Role,Pack>;unrelated:{name:string;path:string;sha256:string}};
const cwd=realpathSync(join(root,'project'));const projectRoots=[realpathSync(join(cwd,'.agents','skills'))];
const facts:any[]=[];
function fact(id:string,outcome:string,data:object){facts.push({id,outcome,...data});writeFileSync(join(attempt,'checks.json'),JSON.stringify(facts,null,2)+'\n');console.log(JSON.stringify({id,outcome,...data}));}
function stable(x:any):string {if(Array.isArray(x))return '['+x.map(stable).join(',')+']';if(x&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}';return JSON.stringify(x);}
function files(rootPath:string){
 const dir=realpathSync(rootPath);if(dir!==rootPath||!dir.startsWith(root+'/'))throw Error('untrusted frozen root');
 const out:Record<string,string>={};
 function walk(at:string){for(const e of readdirSync(at).sort()){const p=join(at,e),s=lstatSync(p);if(s.isSymbolicLink())throw Error('symbolic link in pack');if(s.isDirectory())walk(p);else if(s.isFile())out[relative(dir,p)]=sha(readFileSync(p));else throw Error('unsupported pack entry');}}
 walk(dir);return out;
}
function verifyPack(role:Role){
 const p=receipt.roles[role];if(sha(stable(p.binding))!==p.bindingSHA)throw new DriverError('REJECTED','role binding hash mismatch');
 for(const r of p.roots){const actual=files(r.path);if(stable(actual)!==stable(r.files)||sha(stable(actual))!==r.treeSHA)throw new DriverError('REJECTED','whole frozen Skill tree mismatch: '+r.name);}
 return p.bindingSHA;
}
function rpcMetadata(method:string,result:any){
 if(method==='skills/list')return {data:(result?.data??[]).map((d:any)=>({cwd:d.cwd,skills:(d.skills??[]).map((x:any)=>({name:x.name,path:x.path,scope:x.scope,enabled:x.enabled,pluginId:x.pluginId}))}))};
 if(method==='thread/start'||method==='thread/resume'||method==='thread/read'){
  const t=result?.thread;
  return {thread:t?{id:t.id,sessionId:t.sessionId,path:t.path,cwd:t.cwd,ephemeral:t.ephemeral,turns:t.turns??null,status:t.status,model:t.model,modelProvider:t.modelProvider,cliVersion:t.cliVersion}:null,sandbox:result?.sandbox??null,approvalPolicy:result?.approvalPolicy??null,reportedDefault:result?.model??null};
 }
 if(method==='initialize')return {userAgent:result?.userAgent,codexHome:result?.codexHome,platformFamily:result?.platformFamily,platformOs:result?.platformOs};
 if(method==='thread/goal/get')return {goal:result?.goal??null};
 return {};
}
const allowed=new Set(['initialize','initialized','skills/extraRoots/set','skills/list','thread/start','thread/resume','thread/read','thread/goal/get']);
type Trace={label:string;launch:{path:string;argv:string[];cwd:string;envNames:string[];policy:string;pid?:number};out:any[];in:any[];denied:any[];stderr:string[];exit?:{code:number|null;signal:string|null};close?:{code:number|null;signal:string|null};child:ChildProcess;instance?:CodexAppServerInstance};
type Outcome={ok:boolean;label:string;role:Role;taskId:string;runId:string;bindingId:string;continuationHash:string;generation:number;nativeId:string|null;confirmed:string|null;threadRead:any;methods:string[];nativeOpenMethod:string|null;error?:{name:string;code?:string;message:string};state:string;drain:object;catalog:any[];nativeRows:any[];guardCalls:number;rolloutFileExists:boolean};
const cleanups:(()=>Promise<void>)[]=[];
afterEach(async()=>{for(const fn of cleanups.splice(0))await fn();});
function fixture(label:string){
 const dir=join(root,label);mkdirSync(dir);for(const name of ['home','codex','tmp','xdg','cache'])mkdirSync(join(dir,name));
 writeFileSync(join(dir,'codex','config.toml'),'analytics.enabled = false\n');
 const dbFile=join(attempt,label+'.sqlite'),db=new Database(dbFile);db.pragma('foreign_keys=ON');runBundledMigrations(db);const store=new AgentStore(db);
 const reader=new MacProcessIdentityReader(resolve('out/native/willyou-process-identity')); const unknown=new Set<number>();
 const processes={read:(pid:number)=>reader.read(pid),state:(id:ProcessIdentity)=>reader.state(id),ownedGroup:(id:ProcessIdentity)=>unknown.has(id.pid)?null:reader.ownedGroup(id)};
 const all:Trace[]=[];let nextLabel='';
 const traceFiles=()=>writeFileSync(join(attempt,label+'.rpc-frames.json'),JSON.stringify(all.map(({child,instance,...r})=>r),null,2)+'\n');
 const driver:AgentDriver={id:'codex-app-server',command:exe,create:()=>{
  let trace:Trace;const ownLabel=nextLabel;
  const instance=new CodexAppServerInstance((command,args,options)=>{
   expect(command).toBe(exe);expect(options.cwd).toBe(cwd);
   expect(Object.keys(options.env).some(k=>/KEY|TOKEN|PASSWORD|SECRET/i.test(k))).toBe(false);
   const argv=['-p',policy,command,...args];
   const child=spawn('/usr/bin/sandbox-exec',argv,{cwd:options.cwd,env:options.env,detached:true,stdio:['pipe','pipe','pipe']});
   trace={label:ownLabel,launch:{path:'/usr/bin/sandbox-exec',argv,cwd:options.cwd,envNames:Object.keys(options.env).sort(),policy,pid:child.pid},out:[],in:[],denied:[],stderr:[],child,instance};
   all.push(trace);traceFiles();
   const idMap=new Map<string|number,string>();const rawWrite=child.stdin!.write.bind(child.stdin);
   (child.stdin as any).write=(value:unknown,...other:any[])=>{
    const raw=String(value).trim();const msg=JSON.parse(raw);
    if(typeof msg.method==='string'){
     if(!allowed.has(msg.method)){trace.denied.push({method:msg.method,rawSHA256:sha(raw)});traceFiles();throw new DriverError('REJECTED','fixture refused non-metadata RPC '+msg.method);}
     if(msg.id!==undefined)idMap.set(msg.id,msg.method);
     trace.out.push({message:msg,rawSHA256:sha(raw)});
    }else {
     if(!msg.error){trace.denied.push({reason:'unexpected response-without-error'});traceFiles();throw new DriverError('REJECTED','fixture does not grant native server requests');}
     trace.out.push({message:{id:msg.id,error:msg.error},rawSHA256:sha(raw)});
    }
    traceFiles();return (rawWrite as any)(value,...other);
   };
   let pending='';child.stdout!.on('data',(part:Buffer)=>{pending+=part.toString('utf8');for(let at;(at=pending.indexOf('\n'))>=0;){const line=pending.slice(0,at);pending=pending.slice(at+1);if(!line.trim())continue;
    try{const m=JSON.parse(line);const method=typeof m.method==='string'?m.method:idMap.get(m.id);
     if(m.id!==undefined&&m.method===undefined){trace.in.push({method,id:m.id,rawSHA256:sha(line),...(m.error?{error:m.error}:{result:rpcMetadata(method??'',m.result)})});}
     else trace.in.push({method:m.method,id:m.id??null,rawSHA256:sha(line),notification: true});
    }catch{trace.in.push({unparsed:true,rawSHA256:sha(line)});}traceFiles();
   }});
   child.stderr!.on('data',p=>{trace.stderr.push(String(p).slice(0,2400));traceFiles();});
   child.once('exit',(code,signal)=>{trace.exit={code,signal};traceFiles();});
   child.once('close',(code,signal)=>{trace.close={code,signal};traceFiles();});
   return child;
  },5000);
  // AgentRunService otherwise eagerly invokes the optional modelCatalog callback.
  // Disable only that optional callback in this NO MODEL/AUTH metadata experiment.
  // All native startup, skill guards, thread session logic and JsonlRpcPeer remain real.
  Object.defineProperty(instance,'modelCatalog',{value:undefined,configurable:false});
  return instance;
 }};
 const hostBirth=reader.read(process.pid);expect(hostBirth).not.toBeNull();
 const runs=new AgentRunService({store,drivers:new Map([['codex-app-server',driver]]),processes,host:{instanceId:'r10-'+label,pid:process.pid,startedAt:hostBirth!.startedAt}});
 const task=(title:string)=>store.createTask({projectId:null,dirId:null,title,cwd,selection:{driverId:'codex-app-server',profileId:'fixture-profile',tier:'ask'}});
 const env={PATH:'/usr/local/bin:/usr/bin:/bin',HOME:join(dir,'home'),CODEX_HOME:join(dir,'codex'),TMPDIR:join(dir,'tmp'),XDG_CONFIG_HOME:join(dir,'xdg'),XDG_CACHE_HOME:join(dir,'cache'),SHELL:'/bin/zsh',USER:'fixture',LOGNAME:'fixture',TERM:'dumb',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:''};
 const outcomes:Outcome[]=[];
 const bindCompat=(role:Role,mode:'legacy'|'digest')=>mode==='legacy'?{localProbe:'same-legacy-scope'}:{localProbe:'frozen-role-scope',roleBindingSHA:receipt.roles[role].bindingSHA};
 async function open(label2:string,taskId:string,role:Role,mode:'legacy'|'digest',opts:{exclude?:boolean;guard?:boolean;unknownDrain?:boolean;noGoalProbe?:boolean}={}):Promise<Outcome>{
  const p=receipt.roles[role];nextLabel=label+'-'+label2;let guardCalls=0;
  const caps=opts.noGoalProbe?evaluateCapabilities('codex-app-server',exeVersion).capabilities:undefined;
  // Experimental metadata-only isolation for a fresh empty task known to have
  // zero turns/goals: omit only optional goal capability to observe raw resume.
  // This is NOT a production restoration or a proposal to skip goal validation.
  if(caps)caps.goal={...caps.goal,state:'disabled',reason:'probe-unavailable'};
  const input:OpenRunInput={taskId,driverId:'codex-app-server',profileId:'fixture-profile',cwd,stateRoot:env.CODEX_HOME,env,executable:{path:exe,version:exeVersion},compatibility:bindCompat(role,mode),capabilities:caps,tier:'ask',readOnly:true,extraArgs:['-c','analytics.enabled=false'],nativeProjectSkillRoots:opts.exclude?projectRoots:undefined,integrate:async()=>({skillRoots:p.roots.map(r=>({name:r.name,path:r.path})),...(opts.guard?{beforeThreadOpen:async()=>{guardCalls++;verifyPack(role);}}:{})})};
  let ok=false,error:Outcome['error'],threadRead:any=null,nativeOpenMethod:string|null=null;
  let h:Awaited<ReturnType<AgentRunService['open']>>|undefined;
  try{h=await runs.open(input);ok=true;}catch(e){const x=e as Error&{code?:string};error={name:x.name,code:x.code,message:x.message};}
  const rows=db.prepare('SELECT run_id,binding_id,generation,pid,process_started_at,state,error_code,launch_plan_hash FROM capability_runs WHERE task_id=? ORDER BY rowid DESC').all(taskId) as any[];
  const run=rows[0],binding=store.binding(run.binding_id)!;
  const tr=all.at(-1)!;expect(tr.label).toBe(nextLabel);expect(tr.denied).toEqual([]);
  const identity={pid:run.pid,startedAt:run.process_started_at} as ProcessIdentity;
  expect(identity.pid).toBe(tr.launch.pid);expect(identity.startedAt).toMatch(/^darwin-proc-v1:/);
  let liveGroup:ReturnType<typeof reader.ownedGroup>|null=null;
  if(ok){
    expect(h!.runId).toBe(run.run_id);expect(h!.bindingId).toBe(binding.binding_id);
    expect(binding.native_confirmed_at).toBeTruthy();expect(binding.native_id).toBeTruthy();expect(reader.state(identity)).toBe('running');
    liveGroup=reader.ownedGroup(identity);expect(liveGroup?.state).toBe('running');expect(liveGroup?.processes.some(x=>x.pid===identity.pid&&x.startedAt===identity.startedAt)).toBe(true);
    // Extra read-only observation through the actual driver's private JsonlRpcPeer,
    // not a public host API and never a turn or model call.
    const peer=(tr.instance as unknown as {rpc:JsonlRpcPeer}).rpc;expect(peer).toBeInstanceOf(JsonlRpcPeer);
    const rr=await peer.call<any>('thread/read',{threadId:binding.native_id,includeTurns:false},5000);threadRead=rpcMetadata('thread/read',rr);
    expect(threadRead.thread?.id).toBe(binding.native_id); // includeTurns:false is metadata only; startup receipt + zero outbound turn calls prove no turn.
    await until(()=>tr.in.filter(x=>x.method==='skills/list'&&x.result).length>=2,5000);
  }
  const catalog=tr.in.filter(x=>x.method==='skills/list'&&x.result).at(-1)?.result?.data.flatMap((d:any)=>d.skills)??[];
  const nativeOpen=tr.in.find(x=>x.method==='thread/start'||x.method==='thread/resume');
  nativeOpenMethod=tr.out.find(x=>['thread/start','thread/resume'].includes(x.message?.method))?.message.method??null;
  if(ok){
   expect(nativeOpen?.result?.thread?.turns).toEqual([]);expect(nativeOpen?.result?.sandbox?.type).toBe('readOnly');expect(nativeOpen?.result?.sandbox?.networkAccess).toBe(false);expect(nativeOpen?.result?.approvalPolicy).toBe('never');
   for(const r of p.roots){const found=catalog.filter((v:any)=>v.enabled===true&&v.name===r.name);expect(found).toHaveLength(1);expect(found[0].path).toBe(r.path+'/SKILL.md');}
   const other=receipt.roles[role==='planning'?'worker':'planning'].roots.filter(r=>r.name!=='m17-project-rule');
   expect(catalog.some((v:any)=>other.some(r=>r.name===v.name)&&v.enabled===true)).toBe(false);
   expect(catalog.filter((v:any)=>v.name===receipt.unrelated.name&&v.path===receipt.unrelated.path&&v.enabled===true)).toHaveLength(1);
  }
  if(runs.active(run.run_id))await runs.close(run.run_id);
  await until(()=>!runs.active(run.run_id)&&!!tr.exit&&!!tr.close,10000);
  await until(()=>reader.state(identity)==='stopped',5000);
  let unknownRejected=false;
  if(opts.unknownDrain){unknown.add(identity.pid);unknownRejected=!await runs.drainNativeGroup(run.run_id);unknown.delete(identity.pid);expect(unknownRejected).toBe(true);}
  const drained=await runs.drainNativeGroup(run.run_id),stoppedGroup=reader.ownedGroup(identity);
  expect(drained).toBe(true);expect(stoppedGroup).toEqual({state:'stopped',processes:[]});
  const final=store.run(run.run_id)!;
  const nativeRows=db.prepare('SELECT run_id,state,pid,process_started_at,error_code,launch_plan_hash FROM capability_runs WHERE run_id=?').all(run.run_id);
  const methods=tr.out.map(x=>x.message.method).filter(Boolean);expect(methods.every(m=>allowed.has(m))).toBe(true);expect(tr.denied).toEqual([]);
  expect(db.prepare('SELECT COUNT(*) AS n FROM agent_turns WHERE task_id=?').get(taskId)).toEqual({n:0});
  const recorded=threadRead?.thread?.path;
  if(recorded)expect(recorded.startsWith(env.CODEX_HOME+'/')).toBe(true);
  const o:Outcome={ok,label:label2,role,taskId,runId:run.run_id,bindingId:binding.binding_id,continuationHash:binding.continuation_hash,generation:run.generation,nativeId:binding.native_id,confirmed:binding.native_confirmed_at,threadRead,methods,nativeOpenMethod,state:final.state,error,drain:{identity,liveGroup,exit:tr.exit,close:tr.close,drained,stoppedGroup,unknownRejected,exactStopped:reader.state(identity)},catalog,nativeRows,guardCalls,rolloutFileExists:!!recorded&&existsSync(recorded)};
  outcomes.push(o);writeFileSync(join(attempt,label+'.outcomes.json'),JSON.stringify(outcomes,null,2)+'\n');
  return o;
 }
 cleanups.push(async()=>{
  await runs.closeAll();for(const tr of all){if(tr.child.exitCode===null&&tr.child.signalCode===null){
   // Only own ChildProcess and only failed test cleanup fallback.
   tr.child.stdin?.end();await until(()=>tr.child.exitCode!==null||tr.child.signalCode!==null,10000);
  }}
  const rs=db.prepare('SELECT run_id,pid,process_started_at FROM capability_runs WHERE pid IS NOT NULL').all() as any[];
  const states=rs.map(r=>({run:r.run_id,identity:{pid:r.pid,startedAt:r.process_started_at},state:reader.state({pid:r.pid,startedAt:r.process_started_at}),group:reader.ownedGroup({pid:r.pid,startedAt:r.process_started_at})}));
  expect(states.every(x=>x.state==='stopped'&&x.group?.state==='stopped'&&x.group.processes.length===0)).toBe(true);
  const integrity=db.pragma('integrity_check');expect(integrity).toEqual([{integrity_check:'ok'}]);
  writeFileSync(join(attempt,label+'.cleanup.json'),JSON.stringify({states,integrity,zeroTurns:db.prepare('SELECT COUNT(*) AS n FROM agent_turns').get(),allNativeHandlesObserved:all.every(t=>!!t.exit&&!!t.close),noForbiddenRpc:all.every(t=>!t.denied.length)},null,2)+'\n');
  traceFiles();db.close();
 });
 return {db,store,runs,task,open,all,dir,outcomes};
}
it('D01 same exact role restore and changed roots without role digest all choose the same existing host binding',async()=>{
 const f=fixture('legacy-binding'),task=f.task('same-scope-empty');
 verifyPack('planning');verifyPack('worker');
 const first=await f.open('fresh-planning',task,'planning','legacy',{unknownDrain:true});expect(first.ok).toBe(true);
 const same=await f.open('restore-identical',task,'planning','legacy');
 const changed=await f.open('changed-roots-same-compat',task,'worker','legacy');
 fact('D01','observed-real-resume-boundary',{first:{binding:first.bindingId,thread:first.nativeId,method:first.nativeOpenMethod},same:{ok:same.ok,binding:same.bindingId,thread:same.nativeId,method:same.nativeOpenMethod,error:same.error},changed:{ok:changed.ok,binding:changed.bindingId,thread:changed.nativeId,method:changed.nativeOpenMethod,error:changed.error},generations:[first.generation,same.generation,changed.generation],sameCompatibilityHash:first.continuationHash===same.continuationHash&&same.continuationHash===changed.continuationHash});
 expect(same.bindingId).toBe(first.bindingId);expect(changed.bindingId).toBe(first.bindingId);expect(same.continuationHash).toBe(first.continuationHash);expect(changed.continuationHash).toBe(first.continuationHash);
 // The actual native return, not the DB's historical native ID, establishes restoration.
 // Desired successful restoration remained red in attempt-002; preserve the
 // negative native observation, never infer a restored session from the DB id.
 expect(first.rolloutFileExists).toBe(false);
 for(const x of [same,changed]){expect(x.ok).toBe(false);expect(x.nativeOpenMethod).toBeNull();expect(x.error?.message).toContain('thread/goal/get');expect(x.error?.message).toContain('thread not found');expect(x.threadRead).toBeNull();}
});
it('D02 role binding digest in host continuation compatibility creates fresh real session; same digest and new task retain distinct identity rules',async()=>{
 const f=fixture('digest-binding'),task=f.task('candidate-scope-empty');
 const a=await f.open('scope-planning',task,'planning','digest',{guard:true});
 const a2=await f.open('restore-planning',task,'planning','digest',{guard:true});
 const b=await f.open('scope-worker',task,'worker','digest',{guard:true});
 const freshTask=f.task('fresh-worker'),fresh=await f.open('fresh-task-worker',freshTask,'worker','digest',{guard:true});
 fact('D02','observed-role-digest-native-boundary',{rows:[a,a2,b,fresh].map(x=>({label:x.label,ok:x.ok,binding:x.bindingId,thread:x.nativeId,nativeMethod:x.nativeOpenMethod,error:x.error,hash:x.continuationHash,guardCalls:x.guardCalls}))});
 expect(a.ok&&b.ok&&fresh.ok).toBe(true);expect(a.bindingId).not.toBe(b.bindingId);expect(a.continuationHash).not.toBe(b.continuationHash);expect(a.nativeId).not.toBe(b.nativeId);expect(b.bindingId).not.toBe(fresh.bindingId);expect(b.nativeId).not.toBe(fresh.nativeId);expect(a.guardCalls&&b.guardCalls&&fresh.guardCalls).toBeTruthy();
 expect(a2.bindingId).toBe(a.bindingId);expect(a2.ok).toBe(false);expect(a2.nativeOpenMethod).toBeNull();expect(a2.error?.message).toContain('thread not found');expect(a.rolloutFileExists).toBe(false);
});
it('D03 nativeProjectSkillRoots exclusion guard rejects unrelated visible project skill before any thread open',async()=>{
 const f=fixture('exclusion-guard'),task=f.task('exclude-project-roots');
 const bad=await f.open('guard-exclusion',task,'worker','digest',{exclude:true,guard:true});
 fact('D03','rejection-before-thread',{ok:bad.ok,error:bad.error,nativeOpenMethod:bad.nativeOpenMethod,methods:bad.methods,catalog:bad.catalog,drain:bad.drain});
 expect(bad.ok).toBe(false);expect(bad.nativeOpenMethod).toBeNull();expect(bad.nativeId).toBeNull();expect(bad.error?.message).toContain('原生项目 Skill');
 expect(bad.catalog.some(x=>x.name===receipt.unrelated.name&&x.path===receipt.unrelated.path&&x.enabled)).toBe(true);
});
it('D04 whole-tree receipt is separate from native name/path and optional beforeThreadOpen host guard rejects a harmless changed support file',async()=>{
 const f=fixture('tree-integrity'),task=f.task('native-name-only'),guardTask=f.task('candidate-tree-guard');
 verifyPack('planning');
 const support=join(receipt.roles.planning.roots.find(x=>x.name==='codebase-design')!.path,'DEEPENING.md');const original=readFileSync(support);
 try{
  writeFileSync(support,Buffer.concat([original,Buffer.from('\n<!-- private research hash marker only -->\n')]));
  const baseline=await f.open('unguarded-support-change',task,'planning','legacy');
  expect(baseline.ok).toBe(true);expect(baseline.nativeOpenMethod).toBe('thread/start');
  const guard=await f.open('guarded-support-change',guardTask,'planning','digest',{guard:true});
  fact('D04','actual-native-name-path-not-whole-tree',{entryHashesUnchanged:true,changedSupportSha:sha(readFileSync(support)),originalSupportSha:sha(original),unguardedActualNative:baseline.ok,guardedActualNative:guard.ok,guardCalls:guard.guardCalls,guardError:guard.error,guardMethods:guard.methods,guardNativeId:guard.nativeId});
  expect(guard.ok).toBe(false);expect(guard.guardCalls).toBe(1);expect(guard.nativeOpenMethod).toBeNull();expect(guard.nativeId).toBeNull();expect(guard.error?.message).toContain('whole frozen Skill tree mismatch');
 }finally{writeFileSync(support,original);expect(verifyPack('planning')).toBe(receipt.roles.planning.bindingSHA);}
});

it('D05 separate experimental no-goal metadata seam: actual native thread/resume of an empty thread is tested without a turn',async()=>{
 const f=fixture('native-empty-resume'),task=f.task('isolated-empty-only');
 const a=await f.open('fresh-empty-planning',task,'planning','legacy',{guard:true,noGoalProbe:true});
 expect(a.ok).toBe(true);expect(a.rolloutFileExists).toBe(false);
 const same=await f.open('actual-empty-resume-same',task,'planning','legacy',{guard:true,noGoalProbe:true});
 const changed=await f.open('actual-empty-resume-changed',task,'worker','legacy',{guard:true,noGoalProbe:true});
 fact('D05','actual-native-empty-resume-with-optional-goal-probe-disabled',{testOnly:true,sourceGoalCapabilityOmitted:true,first:{bindingId:a.bindingId,thread:a.nativeId,rolloutExists:a.rolloutFileExists},outcomes:[same,changed].map(x=>({role:x.role,ok:x.ok,binding:x.bindingId,historicalNativeId:x.nativeId,method:x.nativeOpenMethod,error:x.error,catalog:x.catalog.filter(k=>receipt.roles[x.role].roots.some(r=>r.name===k.name)),guardCalls:x.guardCalls,actualRead:x.threadRead}))});
 for(const x of [same,changed]){
  expect(x.bindingId).toBe(a.bindingId);expect(x.nativeOpenMethod).toBe('thread/resume');
  expect(x.methods.includes('thread/goal/get')).toBe(false);expect(x.guardCalls).toBe(1);
  for(const r of receipt.roles[x.role].roots){expect(x.catalog.filter(k=>k.name===r.name&&k.path===r.path+'/SKILL.md'&&k.enabled)).toHaveLength(1);}
  expect(x.ok).toBe(false);expect(x.error?.message).toContain('thread/resume');expect(x.threadRead).toBeNull();
 }
});
