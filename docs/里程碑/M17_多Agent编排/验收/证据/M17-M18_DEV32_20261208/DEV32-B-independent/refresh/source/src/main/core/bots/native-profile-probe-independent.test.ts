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
  C.trace.push({case:C.scenario,stage:'controlled driver opened',instance:this.instance,resume:!!options.resumeNativeId});if(C.scenario!=='missing-catalog')this.emit({type:'native',name:'system/init',payload:{session_id:C.scenario==='wrong-init-session'?'wrong-session':this.id,tools:catalog,permissionMode:'dontAsk'}});this.emit({type:'session',nativeId:this.id});const spec=options.managedContext;
  return {nativeId:this.id,confirmed:false,managedContextTransport:{contractVersion:1,payloadDigest:spec.payloadDigest,roleBundleDigest:spec.roleBundleDigest,channel:'system-preset-append',stage:'sdk-options-issued'}};
 }
 async startTurn(input:TurnInput){const n=++this.localTurns,total=++C.turns,turnId='synthetic-turn-'+this.instance+'-'+n,auto=this.instance===1&&n===3,manual=input.text.startsWith('/compact'),review=input.text.startsWith('REVIEW');C.trace.push({case:C.scenario,stage:'controlled native turn',instance:this.instance,n,total,kind:manual?'manual':review?'review':'warmup'});
  this.emit({type:'turn.started',clientInputId:C.scenario==='wrong-client-input'&&auto?'wrong-input':input.clientInputId,nativeTurnId:turnId});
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
   if(C.scenario!=='missing-raw-auto')this.emit({type:'native',name:'system/compact_boundary',payload:{uuid:C.scenario==='wrong-boundary-key'?'other-event-key':'synthetic-auto-event',session_id:this.id,compact_metadata:{trigger:'auto',pre_tokens:160000,post_tokens:80000}}});
  }
  if(manual&&C.scenario!=='missing-manual'){
   this.emit({type:'managed-context-discontinuity',nativeSessionId:this.id,nativeTurnId:turnId,nativeEventKey:'synthetic-manual-event',trigger:'manual'});
   this.emit({type:'native',name:'system/compact_boundary',payload:{uuid:'synthetic-manual-event',session_id:this.id,compact_metadata:{trigger:'manual',pre_tokens:120000,post_tokens:40000}}});
  }
  if(review){
    if(C.scenario==='stale-profile'&&auto)C.fresh=false;
    if(C.scenario==='missing-current'&&auto){await this.client.call('wy_work_input',{ref:'count-v1',offset:0});await submit({ref:'inventory-v1',expected:5,observed:3});}
    else{const v=await read();if(v)await submit(v,C.scenario==='wrong-role'&&auto?'not-the-current-role':undefined);}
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
afterEach(async()=>{for(const client of C.clients)if(!client.exit)await client.close();writeFileSync(join(base,'results','profile-trace.json'),JSON.stringify({boundary:'Controlled driver events; real host/gate/SQLite and actual stdio MCP child; no supplier, no native qualification granted',results,trace:C.trace},null,2)+'\n');});

describe('DEV32 independent host qualification acceptance semantics (controlled events, actual host+stdio)',()=>{
 it('positive host path only: complete prior read, actual invalidation denial, reread/submission, manual then restored session, normal child closure',async()=>{const x=await probe('normal');expect(x.outcome).toBe('accepted');const e=x.evidence!;expect(e.submissions).toHaveLength(3);expect(e.originalExits).toEqual([true,true]);expect(e.automatic.nativeSessionId).toBe(e.nativeSessionId);expect(e.manual.nativeSessionId).toBe(e.nativeSessionId);expect(e.readReceipts.length).toBeGreaterThanOrEqual(12);expect(e.postEventReads).toBe(true);expect(e.effectBeforeCurrentDenied).toBe(true);expect(e.invalidatedPriorRead).toBe(true);expect(e.turns.every(t=>t.guard.lastGenerationRequest.effort==='high')).toBe(true);expect(C.trace.some(x=>x.case==='normal'&&x.stage==='actual host rejects pre-read effect after controlled boundary')).toBe(true);},20000);
 for(const name of ['missing-native-auto','missing-discontinuity','missing-raw-auto','wrong-boundary-session','wrong-boundary-key','missing-manual','missing-catalog','missing-guard','bad-role-guard','wrong-client-input','missing-current','missing-input','wrong-role','unknown-completion','wrong-restored-session','failed-exit','missing-exit','stale-profile'])it('rejects '+name,async()=>{const x=await probe(name);expect(x.outcome).toBe('rejected');expect(C.opens).toBe(C.closes);},20000);
 for(const name of ['unknown-trigger','mismatched-trigger','wrong-init-session','wrong-guard-model','wrong-guard-effort','no-fresh-relay-receipt'])it('defensive proof consistency: rejects '+name,async()=>{const x=await probe(name);expect(x.outcome).toBe('rejected');},20000);
 it('legitimate auto-before-first-read should NOT falsely claim prior stale reread; distinguish new read from invalidating a prior read',async()=>{const x=await probe('auto-before-first-read');expect(x.outcome).toBe('accepted');const e:any=x.evidence;const factual=e.automatic?.invalidatedPriorRead??e.invalidatedPriorRead??e.automaticProof?.invalidatedPriorRead;expect(factual).toBe(false);},20000);
 it('defensive resolver contract requires a live-current profile assertion for this API-only qualification',async()=>{const x=await probe('missing-profile-current-callback',{missingCurrentGuard:true});expect(x.outcome).toBe('rejected');},20000);
 it('current generation diagnostic can be followed by a count_tokens observation with null effort; no false reject',async()=>{const x=await probe('count-token-last');expect(x.outcome).toBe('accepted');const e=x.evidence!;expect(e.turns.every(t=>t.guard.generationForwarded>0&&t.guard.forwarded===2*t.guard.generationForwarded&&t.guard.lastGenerationRequest.effort==='high')).toBe(true);expect(e.postEventReads).toBe(true);expect(e.invalidatedPriorRead).toBe(false);},20000);
 it('manual notification without fresh generation request cannot prove the requested full qualification',async()=>{const x=await probe('manual-no-generation');expect(x.outcome).toBe('rejected');},20000);
 it('unobserved normal exit preserves unknown classification, not a known retryable failure',async()=>{const x=await probe('missing-exit-classification');expect(x.outcome).toBe('rejected');expect(x.unknown).toBe(true);},20000);
 it('unknown completion preserves unknown original outcome classification',async()=>{const x=await probe('unknown-completion-classification');expect(x.outcome).toBe('rejected');expect(x.unknown).toBe(true);},20000);
 it('cleanup failure should be classified unknown, never a qualification',async()=>{const x=await probe('cleanup-unknown');expect(x.outcome).toBe('rejected');expect(x.unknown).toBe(true);},20000);
 it('cancellation before setup never opens the synthetic driver',async()=>{const x=await probe('cancelled-before-start',{initialAbort:true});expect(x.outcome).toBe('rejected');expect(C.opens).toBe(0);},20000);
 it('schema storage recheck: inconsistent session/trigger attribution cannot pass as a coherent durable receipt',async()=>{const x=await probe('schema-context');expect(x.outcome).toBe('accepted');const e=x.evidence!;const wrong=structuredClone(e);wrong.manual.nativeSessionId='other-synthetic-session';const session=nativeProbeEvidenceSchema.safeParse(wrong).success;const wrongTrigger=structuredClone(e);wrongTrigger.manual.trigger='automatic';const trigger=nativeProbeEvidenceSchema.safeParse(wrongTrigger).success;results.push({scenario:'schema-inconsistent-relations',parserAcceptedWrongSession:session,parserAcceptedWrongTrigger:trigger});expect({session,trigger}).toEqual({session:false,trigger:false});},20000);
 it('schema consistency rejects contradictory manual/automatic same-turn, page count, duplicate turn identity and impossible counters',async()=>{const x=await probe('schema-additional-relations');expect(x.outcome).toBe('accepted');const e=x.evidence!;const mutations:{name:string;change:(a:NativeProbeEvidence)=>void}[]=[{name:'same manual/auto turn',change:a=>{a.manual.nativeTurnId=a.automatic.nativeTurnId;}},{name:'page count inconsistent',change:a=>{a.pageCount=1;}},{name:'duplicate host turn ID',change:a=>{a.turns[1].turnId=a.turns[0].turnId;}},{name:'impossible generation count',change:a=>{a.turns[0].guard.forwarded=1;a.turns[0].guard.generationForwarded=2;}}];const outcomes=Object.fromEntries(mutations.map(v=>{const a=structuredClone(e);v.change(a);return [v.name,nativeProbeEvidenceSchema.safeParse(a).success];}));results.push({scenario:'schema-additional-relations-observed',parserAccepted:outcomes});expect(Object.values(outcomes).every(v=>v===false)).toBe(true);},20000);
});
