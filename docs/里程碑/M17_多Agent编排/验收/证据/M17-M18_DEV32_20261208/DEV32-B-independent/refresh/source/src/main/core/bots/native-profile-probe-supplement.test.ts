import assert from 'node:assert/strict';
import {spawn,type ChildProcessWithoutNullStreams} from 'node:child_process';
import {createServer,request} from 'node:http';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {mkdirSync,realpathSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach,describe,expect,it,vi} from 'vitest';
import type {DriverEvent,DriverOpenOptions,TurnInput} from '../agent/driver';
import type {ResolvedLaunch} from '../agent/agent-task-service';
import {probeClaudeHostOnly,nativeProbeEvidenceSchema,NativeProbeUnknownError,type NativeProbeEvidence} from './native-profile-probe';
import {nativeProbeMcpSource} from './native-probe-mcp';

// This is a private, no-supplier test. Only the native driver is replaced by
// deterministic event fixtures. Actual probe host, DB, gate, HTTP server and
// generated stdio MCP child are unmodified production implementation.
const C=vi.hoisted(()=>({scenario:'normal',fresh:true,turns:0,opens:0,closes:0,trace:[] as any[],clients:[] as any[],lastEvidence:null as any}));
const base=realpathSync(process.env.WY_DEV32_B_ROOT!);assert(base.startsWith('/private/tmp/willyou-dev32-b.')&&base.includes('.2QOXoV'));
const model={kind:'profile' as const,profileId:'synthetic-isolated-profile',model:'synthetic-inventory-model',effort:'high'};
const catalog=['wy_work_context','wy_work_input','wy_work_submit_fixture'].map(n=>'mcp__wy_native_probe__'+n).sort();
const timeout=<T>(p:Promise<T>,ms=5000)=>new Promise<T>((resolve,reject)=>{const id=setTimeout(()=>reject(Error('private test fixture timeout')),ms);p.then(x=>{clearTimeout(id);resolve(x);},e=>{clearTimeout(id);reject(e);});});
function sanitizedEnvironment(extra:Record<string,string>={}){return {PATH:'/usr/bin:/bin',HOME:join(base,'home'),TMPDIR:join(base,'tmp'),XDG_CONFIG_HOME:join(base,'config'),XDG_CACHE_HOME:join(base,'cache'),LANG:'en_US.UTF-8',ELECTRON_RUN_AS_NODE:'1',...extra};}
class StdioFixtureClient {
 proc:ChildProcessWithoutNullStreams; seq=0; pending=new Map<number,{resolve:(m:any)=>void;reject:(e:Error)=>void}>(); done:Promise<{code:number|null;signal:NodeJS.Signals|null}>; closed=false; stderr=''; exit?:{code:number|null;signal:NodeJS.Signals|null};
 constructor(spec:{command:string;args:string[];env?:Record<string,string>}){
   assert.equal(spec.command,process.execPath);assert(spec.args.length===1&&realpathSync(spec.args[0]).startsWith(base+'/'));
   assert(spec.env?.WY_NATIVE_PROBE_PORT&&/^\d+$/.test(spec.env.WY_NATIVE_PROBE_PORT));
   this.proc=spawn(spec.command,spec.args,{env:sanitizedEnvironment(spec.env),stdio:['pipe','pipe','pipe']});
   C.clients.push(this);C.trace.push({case:C.scenario,stage:'actual MCP child spawned',pid:this.proc.pid});
   const output=createInterface({input:this.proc.stdout,crlfDelay:Infinity});output.on('line',line=>{let p:any;try{p=JSON.parse(line);}catch{return;}const f=this.pending.get(p.id);if(f){this.pending.delete(p.id);f.resolve(p);}});
   this.proc.stderr.on('data',x=>{this.stderr+=x.toString().slice(0,2000);});
   this.done=new Promise(resolve=>this.proc.once('exit',(code,signal)=>{this.exit={code,signal};this.closed=true;for(const p of this.pending.values())p.reject(Error('fixture MCP child exited'));this.pending.clear();C.trace.push({case:C.scenario,stage:'actual MCP child exit',pid:this.proc.pid,code,signal});resolve(this.exit!);}));
 }
 rpc(method:string,params?:unknown){return timeout(new Promise<any>((resolve,reject)=>{const id=++this.seq;this.pending.set(id,{resolve,reject});this.proc.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,...(params===undefined?{}:{params})})+'\n');}));}
 notify(method:string,params?:unknown){this.proc.stdin.write(JSON.stringify({jsonrpc:'2.0',method,...(params===undefined?{}:{params})})+'\n');}
 async call(name:string,args:unknown){const reply=await this.rpc('tools/call',{name,arguments:args});if(reply.error)throw Error(reply.error.message);const result=reply.result;assert(Array.isArray(result.content)&&result.content.length===1&&result.content[0].type==='text');let value:any;try{value=JSON.parse(result.content[0].text);}catch{value=result.content[0].text;}C.trace.push({case:C.scenario,stage:'actual stdio tool response',name,isError:result.isError===true});return {isError:result.isError===true,value};}
 async close(){if(this.exit)return this.exit;if(!this.closed)this.proc.stdin.end();try{return await timeout(this.done);}catch(e){this.proc.kill('SIGTERM');await timeout(this.done);throw e;}}
}
vi.mock('../agent/drivers/claude-sdk',()=>({ClaudeSdkInstance:class ControlledNativeDriver {
 options!:DriverOpenOptions; client!:StdioFixtureClient; listeners=new Set<(e:DriverEvent)=>void>(); id='synthetic-native-session'; instance=0; localTurns=0; closed=false;
 on(listener:(e:DriverEvent)=>void){this.listeners.add(listener);return ()=>this.listeners.delete(listener);}
 emit(e:DriverEvent){for(const listener of [...this.listeners])listener(e);}
 async open(options:DriverOpenOptions){
  this.options=options;this.instance=++C.opens;
  assert(options.readOnly&&options.settingSources?.length===0&&options.managedContext&&options.mcpServers&&Object.keys(options.mcpServers).join(',')==='wy_native_probe');assert.deepEqual(options.managedMcpTools,['wy_work_context','wy_work_input','wy_work_submit_fixture']);
  if(options.resumeNativeId)this.id=C.scenario==='wrong-restored-session'?'different-synthetic-session':options.resumeNativeId;
  this.client=new StdioFixtureClient(options.mcpServers.wy_native_probe);const init=await this.client.rpc('initialize',{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'controlled-local-test',version:'1'}});assert.equal(init.result.serverInfo.name,'willyou-native-qualification');this.client.notify('notifications/initialized');const list=await this.client.rpc('tools/list');assert.deepEqual(list.result.tools.map((t:any)=>'mcp__wy_native_probe__'+t.name).sort(),catalog);
  C.trace.push({case:C.scenario,stage:'controlled driver opened',instance:this.instance,resume:!!options.resumeNativeId});
  this.emit({type:'native',name:'system/init',payload:{session_id:this.id,tools:catalog,permissionMode:'dontAsk'}});this.emit({type:'session',nativeId:this.id});
  if(C.scenario==='actual-endpoint-validation'){
   const before=await this.client.call('wy_work_context',{});assert(before.isError);C.trace.push({case:C.scenario,stage:'actual host rejects before confirmed current native turn'});
   const endpoint=options.mcpServers!.wy_native_probe.env!;const port=Number(endpoint.WY_NATIVE_PROBE_PORT);assert(Number.isInteger(port)&&port>0&&port<65536);
   const callHttp=(method:string,path:string,auth:string)=>new Promise<number>((resolve,reject)=>{const body=JSON.stringify({name:'wy_work_context',args:{}});const req=request({hostname:'127.0.0.1',port,path,method,headers:{authorization:'Bearer '+auth,'content-type':'application/json','content-length':Buffer.byteLength(body)}},res=>{res.resume();res.once('end',()=>resolve(res.statusCode??0));});req.on('error',reject);req.end(body);});
   const statuses=await Promise.all([callHttp('POST','/native-probe','invalid-synthetic-test-value'),callHttp('GET','/native-probe',endpoint.WY_NATIVE_PROBE_TOKEN),callHttp('POST','/wrong-fixture-route',endpoint.WY_NATIVE_PROBE_TOKEN)]);assert.deepEqual(statuses,[403,403,403]);C.trace.push({case:C.scenario,stage:'actual host denies alternate synthetic auth/verb/route',statuses});
  }
  const spec=options.managedContext;
  return {nativeId:this.id,confirmed:false,managedContextTransport:{contractVersion:1,payloadDigest:spec.payloadDigest,roleBundleDigest:spec.roleBundleDigest,channel:'system-preset-append',stage:'sdk-options-issued'}};
 }
 async startTurn(input:TurnInput){const n=++this.localTurns,total=++C.turns,turnId='synthetic-turn-'+this.instance+'-'+n,auto=this.instance===1&&n===3,manual=input.text.startsWith('/compact'),review=input.text.startsWith('REVIEW');C.trace.push({case:C.scenario,stage:'controlled native turn',instance:this.instance,n,total,kind:manual?'manual':review?'review':'warmup'});
  this.emit({type:'turn.started',clientInputId:input.clientInputId,nativeTurnId:turnId});
  const role=/immutable role code is (WY-NATIVE-[a-f0-9-]+)/.exec(this.options.managedContext!.instructions)?.[1];assert(role);
  const read=async()=>{const current=await this.client.call('wy_work_context',{});if(current.isError)return null;const v=current.value;const expected=Number(/Expected count: (\d+)/.exec(v.markdown)?.[1]);assert(Number.isInteger(expected)&&typeof v.ref==='string'&&v.inputs.length===1);if(C.scenario==='missing-input'&&auto)return {ref:v.ref,expected,observed:3};const input=await this.client.call('wy_work_input',{ref:v.inputs[0].ref,offset:0});if(input.isError)return null;assert(input.value.mode==='full-read');return {ref:v.ref,expected,observed:Number(Buffer.from(input.value.base64,'base64').toString('ascii'))};};
  const submit=async(v:{ref:string;expected:number;observed:number},roleOverride?:string)=>this.client.call('wy_work_submit_fixture',{contract_ref:v.ref,role_code:roleOverride??role,delta:v.observed-v.expected,verdict:v.expected===v.observed?'match':'mismatch'});
  if(auto&&review&&C.scenario==='normal'){
   const before=await read();assert(before);C.trace.push({case:C.scenario,stage:'actual complete current read exists before controlled auto boundary'});
   this.emit({type:'managed-context-discontinuity',nativeSessionId:this.id,nativeTurnId:turnId,nativeEventKey:'synthetic-auto-event',trigger:'automatic'});
   this.emit({type:'native',name:'system/compact_boundary',payload:{uuid:'synthetic-auto-event',session_id:this.id,compact_metadata:{trigger:'auto',pre_tokens:160000,post_tokens:80000}}});
   const denied=await submit(before);assert(denied.isError);C.trace.push({case:C.scenario,stage:'actual host rejects pre-read effect after controlled boundary'});
  }else if(auto&&C.scenario!=='missing-native-auto'){
   if(C.scenario!=='missing-discontinuity')this.emit({type:'managed-context-discontinuity',nativeSessionId:C.scenario==='wrong-boundary-session'?'wrong-session':this.id,nativeTurnId:turnId,nativeEventKey:'synthetic-auto-event',trigger:C.scenario==='unknown-trigger'?'unknown':C.scenario==='mismatched-trigger'?'manual':'automatic'});
   if(C.scenario!=='missing-raw-auto')this.emit({type:'native',name:'system/compact_boundary',payload:{uuid:C.scenario==='wrong-boundary-key'?'other-event-key':'synthetic-auto-event',session_id:this.id,compact_metadata:{trigger:'auto',pre_tokens:160000,...(C.scenario==='sdk-optional-post-tokens'?{}:{post_tokens:80000})}}});
  }
  if(manual&&C.scenario!=='missing-manual'){
   this.emit({type:'managed-context-discontinuity',nativeSessionId:this.id,nativeTurnId:turnId,nativeEventKey:'synthetic-manual-event',trigger:'manual'});
   this.emit({type:'native',name:'system/compact_boundary',payload:{uuid:'synthetic-manual-event',session_id:this.id,compact_metadata:{trigger:'manual',pre_tokens:120000,post_tokens:40000}}});
  }
  if(review){
    if(C.scenario==='stale-profile'&&auto)C.fresh=false;
    if(C.scenario==='missing-current'&&auto){await this.client.call('wy_work_input',{ref:'count-v1',offset:0});await submit({ref:'inventory-v1',expected:5,observed:3});}
    else{
      if(C.scenario==='actual-endpoint-validation'&&auto){const wrongShape=await this.client.call('wy_work_context',{unexpected:'local-fixture'});assert(wrongShape.isError);const current=await this.client.call('wy_work_context',{});assert(!current.isError);const retired=await this.client.call('wy_work_input',{ref:'retired-synthetic-source',offset:0});const jumped=await this.client.call('wy_work_input',{ref:current.value.inputs[0].ref,offset:1});assert(retired.isError&&jumped.isError);C.trace.push({case:C.scenario,stage:'actual host rejects unknown context field/retired synthetic ref/skip physical read'});}
      const v=await read();if(v){const ok=await submit(v);if(C.scenario==='actual-endpoint-validation'&&auto){assert(!ok.isError);const duplicate=await submit(v);assert(duplicate.isError);C.trace.push({case:C.scenario,stage:'actual host refuses repeated same synthetic receipt after effect consumed'});}}
    }
  }
  if(C.scenario!=='missing-guard')this.emit({type:'native',name:'host/managed-claude-provider-relay',payload:{source:'host-transport',forwarded:n*2,requestGuardRejected:0,rejected:0,lastStatus:200,lastRequest:{ready:true,roleExact:true,hostToolsOnly:true,currentEntryPresent:true,modelMatches:true,effortMatches:true,model:model.model,effort:null},generationForwarded:C.scenario==='no-fresh-relay-receipt'?1:manual&&C.scenario==='manual-no-generation'?n-1:n,lastGenerationStatus:200,lastGenerationRequest:{ready:true,roleExact:C.scenario!=='bad-role-guard',hostToolsOnly:true,currentEntryPresent:true,modelMatches:true,effortMatches:true,model:C.scenario==='wrong-guard-model'&&auto?'wrong-model':model.model,effort:C.scenario==='wrong-guard-effort'&&auto?'low':model.effort}}});
  this.emit({type:'turn.completed',nativeTurnId:turnId,status:C.scenario.startsWith('unknown-completion')&&auto?'unknown':'completed'});return {nativeTurnId:turnId};
 }
 async contextUsage(){return {usedTokens:1000,windowTokens:200000,model:model.model};}
 async close(){if(this.closed)return;this.closed=true;C.closes++;await this.client?.close();if(C.scenario==='cleanup-unknown')throw Error('controlled native cleanup unresolved');if(!C.scenario.startsWith('missing-exit'))this.emit({type:'exit',code:C.scenario==='failed-exit'?3:0,signal:null});}
 async interrupt(){}
}}));
const results:any[]=[];
function next(scenario:string){C.scenario=scenario;C.fresh=true;C.turns=0;C.opens=0;C.closes=0;C.lastEvidence=null;}
function locateFixture(name:string){const root=join(base,'fixtures',name);assert(!existsSync(root));mkdirSync(root,{mode:0o700});const stateRoot=join(root,'runtime-state');mkdirSync(stateRoot,{mode:0o700});const executable=join(root,'not-a-supplier');writeFileSync(executable,'benign placeholder bytes; never executed\n',{mode:0o600});return {root,stateRoot,executable};}
async function probe(scenario:string,opts:{missingCurrentGuard?:boolean,initialAbort?:boolean}={}){next(scenario);const {root,stateRoot,executable}=locateFixture(scenario),signal=new AbortController();if(opts.initialAbort)signal.abort();const resolve=async():Promise<ResolvedLaunch>=>({driverId:'claude-sdk',executable:{path:executable,version:'test-fixture-only'},stateRoot,env:{ANTHROPIC_BASE_URL:'http://127.0.0.1:1',ANTHROPIC_API_KEY:'synthetic-test-value'},compatibility:{source:'provider',governedWorkIsolation:1,extensions:false},model:model.model,extraArgs:[],settingSources:[],...(opts.missingCurrentGuard?{}:{assertCurrent:()=>{if(!C.fresh)throw Error('synthetic profile revision changed');}})});
 try{const evidence=await probeClaudeHostOnly({model,root,resolve,signal:signal.signal,onStage:s=>C.trace.push({case:scenario,stage:s})});C.lastEvidence=evidence;results.push({scenario,outcome:'accepted-controlled-fixture-only',turns:C.turns,opens:C.opens,closes:C.closes,evidenceSummary:{pageCount:evidence.pageCount,nativeBoundary:evidence.automatic.trigger,submissions:evidence.submissions.length,readReceipts:evidence.readReceipts.length,originalExits:evidence.originalExits,proofKeys:Object.keys(evidence)}});return {outcome:'accepted',evidence};}
 catch(e){results.push({scenario,outcome:'rejected',error:String(e),errorClass:e instanceof NativeProbeUnknownError?'NativeProbeUnknownError':'known-error',turns:C.turns,opens:C.opens,closes:C.closes});return {outcome:'rejected',error:String(e),unknown:e instanceof NativeProbeUnknownError};}}
afterEach(async()=>{for(const client of C.clients)if(!client.exit)await client.close();writeFileSync(join(base,'results','profile-supplement-trace.json'),JSON.stringify({boundary:'Controlled driver events; real host/gate/SQLite and actual stdio MCP child; no supplier, no native qualification granted',results,trace:C.trace},null,2)+'\n');});

describe('DEV32 supplemental real adapter ordering and local host endpoint controls',()=>{
 it('actual adapter sequence raw init then session during open, once per process; no per-turn init is required',async()=>{const x=await probe('legitimate-adapter-init-before-session');expect(x.outcome).toBe('accepted');expect(x.evidence!.submissions).toHaveLength(3);expect(x.evidence!.originalExits).toEqual([true,true]);},20000);
 it('actual host endpoint rejects pre-turn, wrong synthetic auth/verb/path, wrong/retired/skipped read and repeated effect; valid current fixture still succeeds',async()=>{const x=await probe('actual-endpoint-validation');expect(x.outcome).toBe('accepted');expect(x.evidence!.submissions).toHaveLength(3);expect(C.trace.some(x=>x.case==='actual-endpoint-validation'&&x.stage==='actual host refuses repeated same synthetic receipt after effect consumed')).toBe(true);},20000);
 it('valid SDK optional post_tokens notification cannot be treated as quantified compression evidence when count missing',async()=>{const x=await probe('sdk-optional-post-tokens');expect(x.outcome).toBe('rejected');},20000);
});
