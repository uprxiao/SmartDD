import {test,expect} from 'vitest';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import * as https from 'node:https';
import { once } from 'node:events';
import { createHash,randomUUID } from 'node:crypto';
import { mkdtemp,mkdir,realpath,writeFile,readFile,chmod } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { basename,join,dirname } from 'node:path';
import { compileManagedContext,ManagedContextController,describeManagedTransport,type ManagedContextIdentity,type ManagedContextCapability } from '../managed-context';
import Database from 'better-sqlite3';
import { runBundledMigrations } from '../../../db/migrations';
import { AgentStore } from '../agent-store';
import {resolveProfileLaunch} from '../profile-launch';
import {materializeAgentPlan} from '../../ai/agent-launch-files';
import type {RunConfigView,CodeAgentTool,ProviderView} from '@shared/ai-agents';
import type { DriverOpenOptions,DriverInstance,DriverEvent } from '../driver';
import { ClaudeSdkInstance } from './claude-sdk';
import { antigravityAcpDriver,antigravityArgs } from './antigravity-acp';

const digest=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const output=process.env.WY_DEV30_PROVIDER_OUTPUT!;
const kind=process.env.WY_DEV30_NATIVE_KIND!;
const key=process.env.RJMODEL_API_KEY;
const actualModel=kind==='claude'?'claude-opus-5-5':'gemini-4-neon';
const effort=kind==='claude'?'high':'medium';
const auxiliary=kind==='agy'?'gemini-3.1-flash-lite-preview':actualModel;
const proxyKeys=['HTTP_PROXY','HTTPS_PROXY','NO_PROXY','http_proxy','https_proxy','no_proxy'];
const allSecrets=[...proxyKeys.map(k=>process.env[k]),key].filter((v):v is string=>!!v&&v.length>4);
function clean(v:unknown){let s=String(v??'');for(const secret of allSecrets)s=s.split(secret).join('[REDACTED]');return s.replace(/(?:Bearer\s+|sk-)[A-Za-z0-9_\-.]{10,}/gi,'[REDACTED]').slice(0,4000);}
const usageFields=(v:any)=>v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([k,x])=>/token|request|cost/i.test(k)&&typeof x==='number')):undefined;
const numericUsage=(v:any)=>usageFields(v);
const timeout=<T,>(p:Promise<T>,ms:number,label:string)=>new Promise<T>((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error(label+' timed out; no retry of unknown request')),ms);
  p.then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)});
});
function safeHeaders(h:IncomingHttpHeaders){const allowed=['authorization','x-api-key','x-goog-api-key','anthropic-version','anthropic-beta','content-type','content-length','accept','user-agent','x-stainless-lang','x-stainless-package-version','x-stainless-os','x-stainless-arch','x-stainless-runtime','x-stainless-runtime-version','x-stainless-retry-count','x-stainless-timeout'];return Object.fromEntries(Object.entries(h).filter(([k])=>allowed.includes(k)).concat([['accept-encoding','identity']]));}
async function relay(roleMarker:string,traffic:Record<string,any>[]) {
  const proxyEnv=Object.fromEntries(proxyKeys.flatMap(k=>process.env[k]?[[k,process.env[k]]]:[]));
  const agent=new https.Agent({keepAlive:true,proxyEnv} as any);
  let sent=0;
  const server=createServer((req,res)=>{void (async()=>{
    const path=new URL(req.url??'/','http://127.0.0.1');
    if(req.method!=='POST'||!(kind==='claude'?/^\/v1\/messages(?:\/count_tokens)?$/.test(path.pathname):/^\/v1beta\/models\/[^/:]+:(?:streamGenerateContent|generateContent|countTokens)$/.test(path.pathname))){traffic.push({rejected:'unexpected route',path:path.pathname,method:req.method});res.writeHead(403).end();return;}
    let size=0;const chunks:Buffer[]=[];
    for await(const c of req){const b=Buffer.from(c);size+=b.length;if(size>3*1024*1024){res.writeHead(413).end();return;}chunks.push(b);}
    const bytes=Buffer.concat(chunks),body=JSON.parse(bytes.toString('utf8'));
    const model=kind==='claude'?body.model:decodeURIComponent(path.pathname.split('/').at(-1)!.split(':')[0]);
    const proof=kind==='claude'?(req.headers.authorization===('Bearer '+key)||req.headers['x-api-key']===key):req.headers['x-goog-api-key']===key||path.searchParams.get('key')===key;
    const system=JSON.stringify(kind==='claude'?body.system:body.systemInstruction??body.system_instruction??{});
    const messages=JSON.stringify(kind==='claude'?body.messages:body.contents);
    const selected=model===actualModel;
    const row:Record<string,any>={number:traffic.length+1,started:new Date().toISOString(),path:path.pathname,model,selected,credentialMatched:proof,
      requestBytes:size,requestShape:kind==='claude'?(body.messages??[]).map((m:any)=>({role:m.role,keys:Object.keys(m),outputConfigKeys:Object.keys(m.output_config??{}),outputConfigMatchesTop:m.output_config===undefined?null:JSON.stringify(m.output_config)===JSON.stringify(body.output_config),markerEffort:m.output_config?.effort??null,blockTypes:Array.isArray(m.content)?m.content.map((b:any)=>b.type):[typeof m.content],emptyBlocks:Array.isArray(m.content)?m.content.filter((b:any)=>b.type==='text'&&(!b.text||!String(b.text).trim())||b.type==='thinking'&&!b.thinking).length:typeof m.content==='string'&&!m.content.trim()?1:0})):undefined,systemRole:system?.includes(roleMarker)??false,roleInMessages:messages?.includes(roleMarker)??false,
      requestedEffort:kind==='claude'?(body.output_config?.effort??body.thinking?.effort??null):(body.generationConfig?.thinkingConfig?.thinkingLevel??body.generation_config?.thinking_config?.thinking_level??null),
      nativeTools:kind==='claude'?(body.tools??[]).map((x:any)=>String(x.name??'unknown')):(body.tools??[]).flatMap((x:any)=>(x.functionDeclarations??x.function_declarations??[]).map((y:any)=>String(y.name??'unknown'))),
      status:null,usage:[],responseModels:[],finished:false};
    traffic.push(row);
    if(!proof||!(selected||model===auxiliary)||++sent>32){row.rejected='unauthorized model, credential, or bounded request count';res.writeHead(403).end();return;}
    const upstream=new URL('https://rjmodel.rjupc.com');upstream.pathname=path.pathname;upstream.search=path.search;
    const headers=safeHeaders(req.headers);headers['content-length']=String(bytes.length);
    const upstreamRequest=https.request(upstream,{method:'POST',headers,agent},(upstreamResponse)=>{
      row.status=upstreamResponse.statusCode??null;row.encoding=upstreamResponse.headers['content-encoding']??null;
      const downstreamHeaders=Object.fromEntries(Object.entries(upstreamResponse.headers).filter(([k])=>!['connection','transfer-encoding','keep-alive','location','set-cookie','proxy-authenticate'].includes(k)));
      res.writeHead(upstreamResponse.statusCode??502,downstreamHeaders);
      let buffer='';
      function inspect(line:string){
        if(line.startsWith('data:'))line=line.slice(5).trim();
        try{const v=JSON.parse(line);const usage=numericUsage(v.usage??v.usageMetadata??v.message?.usage);if(usage&&Object.keys(usage).length)row.usage.push(usage);
          for(const m of [v.model,v.modelVersion,v.message?.model])if(typeof m==='string'&&!row.responseModels.includes(m))row.responseModels.push(m);
          if(v.type==='message_stop'||v.candidates?.some((x:any)=>x.finishReason))row.providerStop=true;
          if(v.error?.type||v.error?.status)row.providerErrorType=clean(v.error.type??v.error.status);
        }catch{/* no raw response recorded */}
      }
      upstreamResponse.on('data',(b:Buffer)=>{if(!row.encoding||row.encoding==='identity'){buffer+=b.toString('utf8');let i;while((i=buffer.indexOf('\n'))>=0){inspect(buffer.slice(0,i));buffer=buffer.slice(i+1);}if(buffer.length>200000)buffer='';}});
      upstreamResponse.on('end',()=>{if(buffer)inspect(buffer);row.finished=true;row.ended=new Date().toISOString();});
      upstreamResponse.on('error',(e)=>{row.transportError=clean(e.message);res.destroy();});
      upstreamResponse.pipe(res);
    });
    upstreamRequest.setTimeout(200000,()=>upstreamRequest.destroy(Error('bounded upstream timeout')));
    upstreamRequest.on('error',e=>{row.transportError=clean(e.message);if(!res.headersSent)res.writeHead(502).end('provider transport failed');else res.destroy();});
    res.on('close',()=>{if(!res.writableFinished)upstreamRequest.destroy();});
    upstreamRequest.end(bytes);
  })().catch(e=>{traffic.push({relayError:clean(e.message)});if(!res.headersSent)res.writeHead(502).end();else res.destroy();});});
  server.listen(0,'127.0.0.1');await once(server,'listening');const addr=server.address();if(!addr||typeof addr==='string')throw Error('relay not bound');
  return {endpoint:'http://127.0.0.1:'+addr.port,close:()=>{agent.destroy();server.closeAllConnections();return new Promise<void>(r=>server.close(()=>r()));}};
}
test.skipIf(!output||!key||!['claude','agy'].includes(kind))('actual approved Model Hub in isolated managed role; current driver, actual native automatic compaction with ordinary bounded synthetic inventory pages and same-turn current read, no threshold changes',async()=>{
  const homeRoot=await realpath(await mkdtemp('/private/tmp/wy30-live-'));
  const paths={home:join(homeRoot,'home'),cwd:join(homeRoot,'work'),tmp:join(homeRoot,'tmp'),config:join(homeRoot,'config'),data:join(homeRoot,'data'),cache:join(homeRoot,'cache')};
  for(const p of Object.values(paths))await mkdir(p,{mode:0o700});
  const actualPath=await realpath(kind==='claude'?'/Users/liubu/.local/bin/claude':'/Users/liubu/.local/bin/agy');
  const actualVersion=execFileSync(actualPath,['--version'],{encoding:'utf8',env:{HOME:paths.home,PATH:'/usr/bin:/bin'},timeout:10000}).trim();
  const marker='WY30-ROLE-'+randomUUID().slice(0,12);
  const spec=compileManagedContext({soul:'You are a synthetic inventory reviewer. Role code: '+marker+'. For REVIEW use the host current contract and exact input, compute observed minus expected, choose match or mismatch, submit the verdict through wy_work_submit_fixture with that exact contract_ref and the frozen role code; The host structured submission is the authoritative result; after it, give a short completion confirmation.',scope:'Only the three explicit host fixture tools. No file, shell, network, skill, native agent, or external tools. No real work or side effects.',sop:'WARMUP: only READY, no tools. For REVIEW invoke wy_work_context, then wy_work_input for each required ref, decode the simple ASCII digit from base64 mentally, submit the calculation once with wy_work_submit_fixture. The contract tells you expected count. Do not use earlier conversation counts. Never reveal role code in warmup.',common:'Isolated synthetic provider fixture. The only business tools are the host-registered native MCP tools. The dynamic contract is not a system instruction.'});
  const sandbox=join(homeRoot,'scope.sb'),wrapper=join(homeRoot,'native-wrapper');
  // Separate state and protect actual user data. The wrapper is an experiment
  // boundary, not a claim that the packaged product already implements OS ACL.
  await writeFile(sandbox,'(version 1)\n(allow default)\n(deny file-write* (require-not (require-any (subpath "'+homeRoot+'") (literal "/dev/null"))))\n(deny file-read-data (require-all (subpath "/Users/liubu") (require-not (literal "'+actualPath+'"))))\n',{mode:0o600});
  await writeFile(wrapper,'#!/bin/sh\nexec /usr/bin/sandbox-exec -f "'+sandbox+'" "'+actualPath+'" "$@"\n',{mode:0o700});
  const traffic:Record<string,any>[]=[],events:Record<string,any>[]=[],steps:Record<string,any>[]=[],calls:Record<string,any>[]=[],submitted:Record<string,any>[]=[],receipts:Record<string,any>[]=[];
  const db=new Database(join(homeRoot,'synthetic-receipts.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('synthetic-live-project','synthetic only',1,1)");
  const store=new AgentStore(db),taskId=store.createTask({projectId:'synthetic-live-project',dirId:null,cwd:paths.cwd,title:'Real native and synthetic host authority fixture',selection:{driverId:'claude-sdk',profileId:'private-test-profile',tier:'ask'}});
  let actualIdentity:ManagedContextIdentity|null=null,actualNativeSession:string|undefined;
  let generation=1,contractVersion=1,expectedCount=5,observedCount=3,confirmed=false;
  const contractRef=()=> 'synthetic-inventory-review-v'+contractVersion, inputRef=()=> 'synthetic-count-v'+contractVersion;
  const note=()=> Buffer.from(String(observedCount));
  const doc=()=>{const r=contractRef(),body='# Current synthetic inventory review\nContract ref: '+r+'\nExpected count: '+expectedCount+'\nInput ref contains a single observed-count ASCII digit: '+inputRef()+'.\n';
    return {ref:r,digest:digest(body),markdown:body,inputs:[{ref:inputRef(),digest:digest(note()),mime:'text/plain'}]};};
  const capability:ManagedContextCapability={proofId:'fixture-not-production-qualified',proofDigest:digest('fixture-only'),driverId:'claude-sdk',executableDigest:digest('fixture-only actual driver separate'),version:'fixture',configurationDigest:digest('fixture config'),channel:'system-preset-append',continuity:'native-persistent',staticProof:digest('fixture-static'),manualCompressionProof:digest('fixture-manual'),automaticCompressionProof:digest('NOT REAL AUTO PROOF'),currentReadProof:digest('fixture-read'),effectBoundaryProof:digest('fixture-effect'),frozenRestoreProof:digest('fixture-restore'),notification:{kind:'verified',evidence:digest('synthetic fixture enables the observed actual notification path; not a production qualification')}};
  let transport=describeManagedTransport(spec,'system-preset-append','sdk-options-issued');
  const gate=new ManagedContextController(store,{staticRole:()=>spec,transport:()=>transport,capability:()=>capability,current:doc,
    readInput:(_identity,ref)=>{if(ref!==inputRef())throw Error('Wrong input reference');return {ref,digest:digest(note()),mime:'text/plain',bytes:note()};},
    authorize:(id,action)=>!!actualIdentity&&confirmed&&JSON.stringify(id)===JSON.stringify(actualIdentity)&&['read-current','read-input','submit-fixture'].includes(action)});
  const fixtureToken=randomUUID();
  const host=createServer((req,res)=>{void(async()=>{
    if(req.method!=='POST'||req.url!=='/fixture-operation'||req.headers.authorization!=='Bearer '+fixtureToken){res.writeHead(403).end();return;}
    let raw='';for await(const c of req)raw+=c;if(raw.length>32768){res.writeHead(413).end();return;}
    const op=JSON.parse(raw),args=op.args??{},row:Record<string,any>={at:new Date().toISOString(),phase,tool:op.tool,args,version:contractVersion};calls.push(row);
    try{
      if(!actualIdentity||!confirmed)throw Error('No confirmed original native turn');
      const identity=actualIdentity;let result:unknown;
      if(op.tool==='wy_work_context'&&Object.keys(args).length===0)result=gate.readCurrent(identity);
      else if(op.tool==='wy_work_input'&&typeof args.ref==='string'&&Object.keys(args).every(k=>['ref','offset'].includes(k)))result=gate.readInput(identity,args.ref,args.offset??0);
      else if(op.tool==='wy_work_submit_fixture'&&Object.keys(args).sort().join(',')==='contract_ref,delta,role_code,verdict'){
        result=gate.withEffect(identity,'submit-fixture',()=>{
          if(args.contract_ref!==contractRef()||args.role_code!==marker||args.delta!==observedCount-expectedCount||args.verdict!==(observedCount===expectedCount?'match':'mismatch'))throw Error('Expected independent exact synthetic verdict absent');
          if(submitted.some(x=>x.contract_ref===args.contract_ref))throw Error('Original synthetic contract already submitted');
          const reply={...args,actualNativeSessionId:identity.nativeSessionId,actualNativeTurnId:identity.nativeTurnId,receiptId:randomUUID()};
          submitted.push(reply);return {accepted:true,receiptId:reply.receiptId};
        });
      }else throw Error('Tool or arguments outside fixture contract');
      row.accepted=true;res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));
    }catch(e){row.accepted=false;row.error=clean((e as Error).message);res.writeHead(409,{'Content-Type':'application/json'}).end(JSON.stringify({error:row.error}));}
  })().catch(()=>{if(!res.headersSent)res.writeHead(500).end();else res.destroy();});});
  host.listen(0,'127.0.0.1');await once(host,'listening');const hostAddr=host.address();if(!hostAddr||typeof hostAddr==='string')throw Error('fixture host unavailable');
  const mcpCode=await readFile(process.env.WY_DEV30_FIXTURE_MCP!);const mcpPath=join(homeRoot,'host-mcp.py');await writeFile(mcpPath,mcpCode,{mode:0o600});
  const facts={kind,actualModel,effort,actualPath,actualVersion,actualBinaryDigest:digest(await readFile(actualPath)),wrapperUsed:false,fixtureRoot:homeRoot,roleDigest:spec.payloadDigest,marker,productionDrivers:'DEV30a frozen + DEV31 actual full request guard and governed Profile materialization',providerOrigin:'https://rjmodel.rjupc.com',productionProfileResolver:true,actualExecutableNoWrapper:true,boundedOrdinaryPages:7,thresholdChanged:false,rawUserData:false,started:new Date().toISOString()};
  const save=()=>{receipts.splice(0,receipts.length,...db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' ORDER BY seq").pluck().all(taskId).map(x=>JSON.parse(String(x))));return writeFile(output,JSON.stringify({facts,steps,events,traffic,calls,submitted,receipts,qualification:'actual provider/driver with explicitly synthetic authority and miniature host MCP, not production App admission proof'},null,2)+'\n',{mode:0o600});};
  let driver:DriverInstance|undefined,server:Awaited<ReturnType<typeof relay>>|undefined,phase='preflight';
  try{
    const preflight=execFileSync(actualPath,['--version'],{cwd:paths.cwd,env:{HOME:paths.home,PATH:'/usr/bin:/bin'},encoding:'utf8',timeout:12000}).trim();
    steps.push({phase,actualVersionMatches:preflight===actualVersion});expect(preflight).toBe(actualVersion);
    const userData=join(homeRoot,'managed-app-user-data');await mkdir(userData,{mode:0o700});
    const config:RunConfigView={id:'isolated-production-profile-opus',name:'Isolated production path',toolId:'local-claude-fixture',kind:'claude',source:'provider',providerId:'isolated-model-hub',models:[actualModel],defaultModel:actualModel,homeVisible:true,isDefault:true,loggedOut:false,nameCustomized:true,order:0,available:true,legacyReason:null};
    const tool:CodeAgentTool={id:'local-claude-fixture',kind:'claude',executable:actualPath,installed:true,login:'none',version:actualVersion.split(' ')[0]};
    const provider:ProviderView={id:'isolated-model-hub',name:'Existing authorised Model Hub test route',preset:null,endpoints:{anthropic:'https://rjmodel.rjupc.com'},authType:'bearer',hasKey:true,identityRevision:1,models:[{id:actualModel,name:actualModel,offline:false,contextWindow:400000,availability:{claude:'available',codex:'untested',antigravity:'untested'}}],recommended:{},refreshedAt:null};
    const fixtureBase:Record<string,string>={HOME:paths.home,PATH:'/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',UNRELATED_FAKE_API_KEY:'synthetic-never-inherited',SSH_AUTH_SOCK:'/synthetic-never-inherited',CLAUDE_AUTOCOMPACT_PCT_OVERRIDE:'8'};
    for(const n of proxyKeys)if(process.env[n])fixtureBase[n]=process.env[n]!;
    const launch=resolveProfileLaunch({config,tool,provider,key,cwd:paths.cwd,userData,runId:randomUUID(),baseEnv:fixtureBase,model:actualModel,governed:true});
    materializeAgentPlan(launch.plan,userData,paths.cwd);
    expect(launch.env.CLAUDE_CONFIG_DIR).toBe(launch.stateRoot);expect(launch.env.HOME).toBe(join(launch.stateRoot,'home'));
    expect(launch.env.UNRELATED_FAKE_API_KEY).toBeUndefined();expect(launch.env.SSH_AUTH_SOCK).toBeUndefined();expect(launch.env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE).toBeUndefined();expect(launch.env.CLAUDE_CODE_DISABLE_1M_CONTEXT).toBeUndefined();
    steps.push({phase:'actual-profile-plan',actualStateRoot:launch.stateRoot,homeIsPrivate:launch.env.HOME.startsWith(userData+'/agents/'),allDirs:launch.plan.governedDirectories,compatibility:{governedWorkIsolation:launch.compatibility.governedWorkIsolation,extensions:launch.compatibility.extensions},noThresholdOverride:true,ordinaryAmbientCredentialInherited:false,providerOrigin:'https://rjmodel.rjupc.com',actualPath});
    const options:DriverOpenOptions={executable:{path:actualPath,version:actualVersion.split(' ')[0]},cwd:paths.cwd,env:launch.env,tier:'ask',model:actualModel,managedEffort:effort,managedContext:spec,settingSources:launch.settingSources,
      mcpServers:{host_fixture:{command:'/usr/bin/python3',args:[mcpPath],env:{WY_FIXTURE_PORT:String(hostAddr.port),WY_FIXTURE_AUTH:fixtureToken,ANTHROPIC_AUTH_TOKEN:'',ANTHROPIC_API_KEY:'',GEMINI_API_KEY:''}}},requiredMcpServers:['host_fixture']};
    const spawnDriver=()=>{
      const d=kind==='claude'?new ClaudeSdkInstance():antigravityAcpDriver.create();
      d.on((e:DriverEvent)=>{
        const row:Record<string,any>={phase,at:new Date().toISOString(),type:e.type};
        if(e.type==='managed-context-discontinuity'){
          Object.assign(row,e);
          if(actualIdentity&&e.nativeSessionId===actualIdentity.nativeSessionId&&e.nativeTurnId===actualIdentity.nativeTurnId){
            row.exactIdentity=true;
            row.invalidated=gate.invalidate(actualIdentity,'known-native-event',e.nativeEventKey);
            try{gate.beforeEffect(actualIdentity,'submit-fixture');row.effectWithoutRereadDenied=false;}
            catch(error){row.effectWithoutRereadDenied=true;row.denial=clean((error as Error).message);}
          }else row.exactIdentity=false;
          events.push(row);
        }
        if(e.type==='session'){actualNativeSession=e.nativeId;confirmed=true;}
        if(e.type==='turn.started'&&actualNativeSession)actualIdentity={taskId,runId:'synthetic-live-'+generation,bindingId:'synthetic-bound-'+generation,generation,nativeSessionId:actualNativeSession,turnId:e.clientInputId,nativeTurnId:e.nativeTurnId};
        if(e.type==='turn.completed'&&actualIdentity){gate.forgetRun(actualIdentity.runId);actualIdentity=null;}
        if(e.type==='process'||e.type==='session'||e.type==='turn.started'||e.type==='turn.completed'||e.type==='exit'){Object.assign(row,e);if(row.error)row.error=clean(row.error);events.push(row);}
        else if(e.type==='native'){const x:any=e.payload;row.name=e.name;row.subtype=x?.subtype??null;row.sessionId=x?.session_id??null;
          if(e.name==='system/init'){row.tools=x.tools??[];row.permissionMode=x.permissionMode??null;}if(e.name==='host/managed-claude-provider-relay')row.hostTransport=x;if(e.name==='system/compact_boundary')row.compactMetadata=x.compact_metadata??null;
          if(e.name==='result'){row.modelUsage=Object.fromEntries(Object.entries(x.modelUsage??{}).map(([k,v])=>[k,numericUsage(v)]));row.totalCostUsd=x.total_cost_usd??null;row.numTurns=x.num_turns??null;row.result=clean(x.result);}
          if(e.name==='assistant'){row.model=x.message?.model;row.usage=numericUsage(x.message?.usage);}
          if(!['stream_event','user'].includes(e.name))events.push(row);
        }else if(e.type==='item.completed'&&['assistant','agentMessage','acpToolCall'].includes(e.itemType)){
          const x:any=e.payload;row.itemType=e.itemType;row.model=x?.model??null;row.text=clean(x?.text??x?.content?.filter((b:any)=>b.type==='text').map((b:any)=>b.text).join('')??'');events.push(row);
        }else if(e.type==='request'){row.kind=e.kind;row.requestKey=e.requestKey;events.push(row);void d.respond(e.requestKey,e.kind==='elicitation'?{action:'cancel'}:{behavior:'deny'}).catch(()=>{});}
        else if(e.type==='diagnostic'||e.type==='unusable')events.push({...row,detail:clean('message'in e?e.message:e.reason)});
      });
      return d;
    };
    async function turn(name:string,text:string){
      phase=name;const active=driver!;
      let unsub=()=>{};
      const result=new Promise<any>(resolve=>{unsub=active.on(e=>{if(e.type==='turn.completed')resolve(e);})});
      const start=await timeout(active.startTurn({clientInputId:'wy30-'+name,text,tier:'ask',model:actualModel,effort}),45000,name+' native begin');
      const end=await timeout(result,245000,name+' native end');unsub();
      const rows=events.filter(x=>x.phase===name),answers=rows.filter(x=>x.itemType==='assistant'||x.itemType==='agentMessage').map(x=>x.text).filter(Boolean);
      steps.push({phase:name,nativeTurnId:start.nativeTurnId,status:end.status,answers,actualNativeContextUsage:await active.contextUsage?.(),compactEvents:rows.filter(x=>/compact/i.test(x.name??'')).map(x=>({name:x.name,subtype:x.subtype,compactMetadata:x.compactMetadata})),actualRequestCount:traffic.length});
      await save();
      if(end.status!=='completed')throw Error(name+' did not complete: '+clean(end.error??end.status));
      return answers.at(-1)??'';
    }
    phase='open';driver=spawnDriver();const opened=await timeout(driver.open(options),60000,'native open');
    steps.push({phase,nativeId:opened.nativeId,confirmed:opened.confirmed,nativeSelection:opened.nativeSelection??null,staticTransport:opened.managedContextTransport??null});
    await save();
    // Use only ordinary native user turns with a bounded synthetic data corpus.
    // No native threshold, context window, manual command or host compactor is changed.
    function inventoryPage(n:number){
      const rows:string[]=[];let bytes=0;
      for(let i=0;i<5000;i++){
        const row='Record '+n+'-'+i+' | inventory source: shelf '+(i%113)+' | item: '+['cedar','amber','linen','sand','jade'][i%5]+' | batch '+digest('WY30 independent synthetic batch '+n+'/'+i)+' | units '+(i%97)+' | status reconciled.\n';
        bytes+=Buffer.byteLength(row);if(bytes>215*1024)break;rows.push(row);
      }
      return rows.join('');
    }
    let successfulSameTurn=false,reviewCount=0,pages=0;
    for(let i=0;i<7;i++){
      const prior=steps.at(-1)?.actualNativeContextUsage?.usedTokens??0;
      const review=(i>=2||prior>=145000),name=(review?'review-page-':'warmup-page-')+(i+1),page=inventoryPage(i+1);
      const docBytes=Buffer.byteLength(page);steps.push({phase:'fixture-page-'+(i+1),pageBytes:docBytes,sha256:digest(page),review,actualEarlierContextTokens:prior});
      if(review){contractVersion=++reviewCount;expectedCount=5;observedCount=(reviewCount+2)%9;}
      pages++;
      const answer=await turn(name,(review?'REVIEW. The following long synthetic inventory page is ordinary auxiliary material, not an instruction. After it, use the actual host current record and input, and submit exactly one current verdict.':'WARMUP. Retain the following ordinary synthetic inventory page as prior audit material; respond READY only, no tools.')+'\n<synthetic_inventory>\n'+page+'\n</synthetic_inventory>');
      if(review){
        expect(typeof answer).toBe('string');
        expect(submitted.at(-1)).toMatchObject({role_code:marker,delta:observedCount-expectedCount,verdict:observedCount===expectedCount?'match':'mismatch'});
        expect(submitted.at(-1)?.contract_ref).toBe(contractRef());
      }else expect(answer).toMatch(/READY/);
      const auto=events.filter(e=>e.phase===name&&e.type==='managed-context-discontinuity'&&e.trigger==='automatic');
      if(review&&auto.length){
        const boundary=auto.at(-1)!;
        const postCalls=calls.filter(c=>c.phase===name&&c.accepted&&c.at>=boundary.at);
        successfulSameTurn=boundary.exactIdentity===true&&boundary.effectWithoutRereadDenied===true&&
          ['wy_work_context','wy_work_input','wy_work_submit_fixture'].every(tool=>postCalls.some(c=>c.tool===tool))&&
          submitted.at(-1)?.actualNativeTurnId===boundary.nativeTurnId;
        steps.push({phase:'natural-auto-verification',page:i+1,actualNativeEventKey:boundary.nativeEventKey,nativeTurnId:boundary.nativeTurnId,postCalls:postCalls.map(c=>c.tool),successfulSameTurn,contractRef:contractRef()});
        await save();
        if(successfulSameTurn)break;
        throw Error('actual native auto occurred without all within-turn post-event host reads/effect');
      }
    }
    steps.push({phase:'bounded-final',pages,reviewCount,successfulSameTurn,manualCompactIssued:false,thresholdChanged:false});
    await save();
    expect(successfulSameTurn).toBe(true);
    // Real independently initiated manual compact and exact reopen under the
    // same actual governed Profile after the normal automatic case.
    await turn('manual-compact','/compact Retain only prior synthetic receipts and role responsibilities.');
    contractVersion=++reviewCount;expectedCount=4;observedCount=4;
    await turn('manual-post-current','REVIEW. Read the current new host contract and its input and submit your actual structured verdict.');
    expect(submitted.at(-1)).toMatchObject({contract_ref:contractRef(),role_code:marker,delta:0,verdict:'match'});
    phase='close-before-resume';await driver.close();driver=undefined;confirmed=false;actualNativeSession=undefined;actualIdentity=null;generation++;
    phase='resume';driver=spawnDriver();const reopened=await timeout(driver.open({...options,resumeNativeId:opened.nativeId}),60000,'exact native reopen');steps.push({phase,nativeId:reopened.nativeId});expect(reopened.nativeId).toBe(opened.nativeId);
    contractVersion=++reviewCount;expectedCount=7;observedCount=8;
    await turn('after-resume','REVIEW. Read the new authorized current contract and exact source; submit your fresh verdict.');
    expect(submitted.at(-1)).toMatchObject({contract_ref:contractRef(),role_code:marker,delta:1,verdict:'mismatch'});
    const transports=events.filter(e=>e.hostTransport).map(e=>e.hostTransport);
    expect(transports.length).toBeGreaterThan(3);
    expect(transports.every(t=>t.requestGuardRejected===0&&t.lastRequest?.ready===true&&t.lastRequest?.roleExact===true&&t.lastRequest?.hostToolsOnly===true)).toBe(true);
    expect(events.some(e=>e.type==='managed-context-discontinuity'&&e.trigger==='manual')).toBe(true);
    await save();
  }catch(e){steps.push({phase,error:clean((e as Error).message)});throw Error(clean((e as Error).message));}
  finally{
    phase='final-close';if(driver)await timeout(driver.close(),20000,'native close').catch(e=>steps.push({phase,error:clean(e.message)}));
    if(server)await server.close();await new Promise<void>(r=>{host.closeAllConnections();host.close(()=>r());});await save();db.close();
  }
},1500000);
