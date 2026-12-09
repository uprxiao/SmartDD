import assert from 'node:assert/strict';
import {spawnSync,spawn} from 'node:child_process';
import {existsSync,lstatSync,realpathSync,writeFileSync,readFileSync,unlinkSync,readdirSync,appendFileSync} from 'node:fs';
import {join,basename,dirname} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import {it} from 'vitest';
import * as schema from '../../db/schema';
import {runBundledMigrations} from '../../db/migrations';
import {SecretsStore} from '../../secrets';
import {AgentService} from '../ai/agent-service';
import {AgentToolService} from '../ai/agent-tools';
import {ProviderService} from '../ai/provider-service';
import {ProjectService} from '../projects/project-service';
import {CapabilityService} from '../capabilities/capability-service';
import {createAgentWorkspace} from '../agent/wiring';
import {CodexAppServerInstance} from '../agent/drivers/codex-app-server';
import {compileManagedContext} from '../agent/managed-context';
import {observeBotProfile} from './native-qualification';
import {NativeProfileQualificationService} from './native-profile-qualification';
import {observeManagedNativeLaunch} from '../agent/managed-launch';
import {canonicalJson,digest} from '../applications/manifest';
import {StringDecoder} from 'node:string_decoder';

const root=process.env.WY_DEV112_SERVICE_DATA!,scope=process.env.WY_DEV112_CODEX_SCOPE!,output=process.env.WY_DEV112_SERVICE_RESULT!;
const sha=(v:unknown)=>createHash('sha256').update(typeof v==='string'?v:JSON.stringify(v)).digest('hex');
const owns=(p:string,dir:boolean)=>{const t=lstatSync(p);assert(!t.isSymbolicLink()&&(dir?t.isDirectory():t.isFile())&&t.uid===process.getuid?.()&&(t.mode&0o077)===0);assert.equal(realpathSync(p),p);};
function bounded<T>(p:Promise<T>,ms:number,label:string){return new Promise<T>((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(label+' timeout')),ms);p.then(v=>{clearTimeout(timer);resolve(v);},e=>{clearTimeout(timer);reject(e);});});}
it('actual bound private synthetic MCP catalogue, no turn or tool call, no qualification',async()=>{
 assert.equal(process.env.WY_DEV112_SERVICE_INTENT,'approved-independent-bound-native-catalog-zero-turns');
 assert.match(scope,/^\/private\/tmp\/willyou-dev109-codex-login\.[A-Za-z0-9]+$/);
 assert.match(root,/^\/private\/tmp\/willyou-dev112-native-catalog\.[A-Za-z0-9]+\/service-data$/);
 assert.equal(dirname(output),join(dirname(root),'service-evidence'));
 for(const p of [scope,root,join(scope,'home'),join(scope,'state'),join(scope,'work'),join(scope,'tmp'),join(root,'work'),join(root,'bridge-home'),join(root,'bridge-state')])owns(p,true);
 owns(join(scope,'state','auth.json'),false); // Never read/copy/hash credential content.
 const cwd=join(root,'work');assert.deepEqual(readdirSync(cwd),[]);
 assert.equal(readFileSync(join(scope,'post-status.txt'),'utf8').trim(),'Logged in using ChatGPT');
 const conf=join(scope,'state','config.toml'),fileStore='cli_auth_credentials_store = "file"\n';
 assert(!existsSync(conf));writeFileSync(conf,fileStore,{flag:'wx',mode:0o600});const ownership=lstatSync(conf);
 const home=join(scope,'home'),state=join(scope,'state'),tmp=join(scope,'tmp');
 const env={PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',HOME:home,ZDOTDIR:home,CODEX_HOME:state,TMPDIR:tmp,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data')};
 assert.equal(process.env.HOME,home);assert.equal(process.env.CODEX_HOME,state);
 const exe=realpathSync('/Users/liubu/.local/bin/codex');assert(exe.startsWith('/Users/liubu/.local/')&&basename(exe)==='codex.js');
 const dbFile=join(root,'service.db');assert(!existsSync(dbFile)&&!existsSync(output));const sqlite=new Database(dbFile);
 const result:any={schema:1,kind:'actual only approved independent subscription and production native directory; zero turns and tool effects; no Work or ACL qualification',startedAt:new Date().toISOString(),stage:'setup',actualProbes:[],counts:{},modelTurns:0,actualSessions:[],safeNativeEvents:{},authContentRead:false,catalogs:[],actualCatalogShapes:[],nativeBindingObservations:[],unexpectedNativeEvents:[],startupStatusProjection:[]};
 let ws:ReturnType<typeof createAgentWorkspace>|undefined,qualification:NativeProfileQualificationService|undefined,d:CodexAppServerInstance|undefined,failure:unknown;
 const save=()=>writeFileSync(output,JSON.stringify(result,null,2)+'\n',{mode:0o600});save();
 try{
  sqlite.pragma('foreign_keys=ON');runBundledMigrations(sqlite);const db=drizzle(sqlite,{schema});
  const secrets=new SecretsStore(db,{isAvailable:()=>false,encrypt:()=>{throw Error('no credential writes')},decrypt:()=>{throw Error('no credential reads')}});
  const agents=new AgentService(db,secrets),providers=new ProviderService(db,secrets,agents),projects=new ProjectService(db,secrets);
  const capabilities=new CapabilityService({db,projects,secrets,userData:root});
  // Same proven private service-only discovery as DEV110; product's
  // SMARTDD_CLI_HOME login status guard is not changed or bypassed in App.
  const tools=new AgentToolService(agents,{env:()=>({...env}),discover:async(kind,requested)=>{
    if(kind==='codex'){assert(requested===null||requested===exe);return{runner:kind,command:'codex',path:exe,version:'0.173.0',error:null};}
    assert.equal(kind,'claude');return{runner:kind,command:kind,path:null,version:null,error:'outside private approved scope'};
  },antigravityProbe:async()=>({state:'unsupported',realpath:null,version:null,reason:'outside scope'} as any),
  executable:async(path)=>{assert.equal(path,exe);return true;},probe:async(path,args,base)=>{
    assert.equal(path,exe);assert.deepEqual(base,env);assert.deepEqual(args,args[0]==='--version'?['--version']:['login','status']);
    const fixed=args[0]==='--version'?args:['-c','cli_auth_credentials_store="file"','login','status'];
    const p=spawnSync(path,fixed,{env,cwd,encoding:'utf8',timeout:10000,maxBuffer:256*1024});
    result.actualProbes.push({kind:args[0],status:p.status});return{code:p.status,stdout:p.stdout,stderr:p.stderr,timedOut:p.error?.name==='ETIMEDOUT'};
  }});
  result.stage='actual login metadata';await tools.refresh();
  const tool=agents.tools().find(t=>t.kind==='codex')!;assert(tool.installed&&tool.login==='subscription'&&tool.version==='0.173.0'&&tool.executable===exe);
  const profile=agents.saveConfig({name:'DEV112 independent native directory',toolId:tool.id,source:'login',homeVisible:false});
  assert(profile.available&&!profile.loggedOut&&profile.models.length===0&&profile.defaultModel===null);
  const target={kind:'profile' as const,profileId:profile.id,model:'gpt-6.2-sol',effort:'high'};
  ws=createAgentWorkspace({sqlite,agents,providers,capabilities,agentTools:tools,userData:root,baseEnv:()=>({...env}),
    processes:{read:()=>null,state:()=> 'unknown',ownedGroup:()=>({state:'unknown',processes:[]})} as any,
    host:{instanceId:randomUUID(),pid:process.pid,startedAt:null},emitEvent:()=>{},emitLive:()=>{}});
  assert.equal(ws.currentSubscriptionBinding(target),null);
  assert(!observeBotProfile(agents,target,ws.currentSubscriptionBinding).ready);
  // Actual governed resolver, not the display-cache/renderer path.
  result.stage='actual governed subscription resolver';save();
  const launch=await ws.resolveQualificationLaunch({profileId:profile.id,cwd,runId:randomUUID(),model:target.model,effort:target.effort});
  const b=launch.codexSubscriptionBinding;assert(b&&b.profileId===profile.id&&b.model===target.model&&b.requestedEffort==='high'&&b.effectiveEffort==='high');
  assert(/^[0-9a-f]{64}$/.test(b.accountDigest)&&/^[0-9a-f]{64}$/.test(b.scopeDigest));assert.deepEqual(launch.compatibility.codexSubscriptionBinding,b);
  assert.deepEqual(ws.currentSubscriptionBinding(target),b);assert(observeBotProfile(agents,target,ws.currentSubscriptionBinding).ready);
  assert.equal(ws.currentSubscriptionBinding({...target,effort:'invalid'}),null);
  launch.assertCurrent?.();
  result.binding={version:b.version,profileId:b.profileId,model:b.model,requestedEffort:b.requestedEffort,effectiveEffort:b.effectiveEffort,realAccountDigestBound:true,scopeDigestBound:true,stableProfileObserved:true,persistedLoginModels:profile.models,liveOnly:true};
  qualification=new NativeProfileQualificationService({store:ws.store,runs:ws.runs,agents,resolve:ws.resolveQualificationLaunch,probeRoot:join(root,'probe'),groupRoot:join(root,'group'),hostContract:sha('private integration no native grant'),subscriptionBinding:ws.currentSubscriptionBinding});
  assert.equal(qualification.status(target).state,'unavailable');assert.equal(qualification.profileProof(target),null);
  result.nativeQualificationRemainsUnavailable=true;save();
  // This deliberately inert server does not implement even a synthetic tool
  // effect or let the model run: only handshake/list and explicit call denial.
  const spec=compileManagedContext({soul:'Independent inert directory calibration. No model turn or tool call is authorized.',scope:'Only an isolated synthetic directory observation, no local file reading, commands, project, or external actions.',sop:'Never issue a model turn, tool call or effect in this calibration.',common:'Listing metadata is not a grant, qualification, or permission.'});
  const serverName='wy_dev112_fixture';
  const fields=(properties:Record<string,unknown>,required:string[])=>({type:'object',properties,required,additionalProperties:false});
  const definitions=[
    {name:'wy_work_context',description:'Synthetic directory-only marker; invocations denied.',inputSchema:fields({},[])},
    {name:'wy_work_input',description:'Synthetic directory-only source marker; invocations denied.',inputSchema:fields({ref:{type:'string'}},['ref'])},
  ];
  const toolNames=definitions.map(x=>x.name).sort(),schemas=toolNames.map(name=>({name,schema:definitions.find(x=>x.name===name)!.inputSchema}));
  const schemaArrayDigest=digest(canonicalJson({schema:1,version:b.version,serverName,schemas})),catalogDigest=digest(canonicalJson({schema:1,version:b.version,serverName,schemas:canonicalJson(schemas)}));
  const bridge=join(root,'catalog-bridge.cjs'),observations=join(root,'catalog-bridge-observations.jsonl');
  const bridgeSource=`const fs=require('node:fs'),path=require('node:path'),readline=require('node:readline');
const home=path.join(__dirname,'bridge-home'),state=path.join(__dirname,'bridge-state');
if(process.env.HOME!==home||process.env.CODEX_HOME!==state||process.env.OPENAI_API_KEY||process.env.ANTHROPIC_API_KEY||process.env.GEMINI_API_KEY) process.exit(2);
const tools=${JSON.stringify(definitions)};
const file=path.join(__dirname,'catalog-bridge-observations.jsonl');
const emit=kind=>fs.appendFileSync(file,JSON.stringify({kind,pid:process.pid})+'\\n',{mode:0o600});
const reply=(id,result)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,result})+'\\n');
const error=(id,code,message)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,error:{code,message}})+'\\n');
emit('start');process.on('exit',()=>emit('closed'));
readline.createInterface({input:process.stdin,crlfDelay:Infinity}).on('line',line=>{
 let m;try{m=JSON.parse(line);}catch{return;}
 if(!Object.hasOwn(m,'id'))return;
 if(m.method==='initialize'){emit('initialize');return reply(m.id,{protocolVersion:m.params?.protocolVersion||'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'willyou-synthetic-directory-only',version:'1'}});}
 if(m.method==='ping')return reply(m.id,{});
 if(m.method==='tools/list'){emit('list');return reply(m.id,{tools});}
 if(m.method==='tools/call'){emit('denied-call');return error(m.id,-32601,'All tool calls denied; directory-only fixture');}
 return error(m.id,-32601,'Directory-only fixture');
});
`;
  writeFileSync(bridge,bridgeSource,{flag:'wx',mode:0o600});
  const bridgeEnv={ELECTRON_RUN_AS_NODE:'1',HOME:join(root,'bridge-home'),CODEX_HOME:join(root,'bridge-state'),OPENAI_API_KEY:'',ANTHROPIC_API_KEY:'',ANTHROPIC_AUTH_TOKEN:'',GEMINI_API_KEY:''};
  const registration={command:process.execPath,args:[bridge],env:bridgeEnv};
  const registrationArg=`mcp_servers.${serverName}={command=${JSON.stringify(registration.command)},args=${JSON.stringify(registration.args)},env={${Object.entries(bridgeEnv).map(([k,v])=>k+'='+JSON.stringify(v)).join(',')}},default_tools_approval_mode="prompt",startup_timeout_sec=30,tool_timeout_sec=20}`;
  // Only append the exact new local fixture registration; preserve all
  // original governed startup args. No tool invocation or startTurn below.
  const options={executable:launch.executable,cwd,env:launch.env,model:target.model,managedEffort:target.effort,tier:'ask' as const,readOnly:true,managedContext:spec,extraArgs:[...launch.extraArgs,'-c',registrationArg],nativeProjectSkillRoots:launch.nativeProjectSkillRoots,assertStarting:launch.assertCurrent,codexSubscriptionBinding:b,mcpServers:{[serverName]:registration},requiredMcpServers:[serverName],managedMcpTools:toolNames};
  const observation=observeManagedNativeLaunch({...launch,profileId:profile.id,cwd,model:target.model,managedEffort:target.effort,tier:'ask',readOnly:true,codexSubscriptionBinding:b});
  result.binding.managedLaunchObserved=!!observation.configurationDigest;
  assert(launch.extraArgs.slice(-2).join(' ')==='-c features.apps=false');result.boundProjectionAppsOff=true;
  result.expected={serverName,toolNames,syntheticSourceCatalogDigest:catalogDigest,syntheticSourceSchemaArrayDigest:schemaArrayDigest,bridgeSourceSha256:sha(bridgeSource),directoryOnly:true,toolCallsDenied:true,origin:'private-stdio',allActualToolInputsSuppressed:true};
  result.stage='actual native private MCP directory';save();
  // Passive observer on actual process pipe: no response injection, no
  // output of original account, path, tool description or external data.
  const classify=(v:unknown)=>v===undefined?'absent':v===null?'null':'present';
  const projection=(value:any)=>{
    if(value?.method==='mcpServer/startupStatus/updated'&&result.startupStatusProjection.length<50){
      const q=value.params??{};result.startupStatusProjection.push({expectedSyntheticServer:q.name===serverName,threadScope:q.threadId==null?'global':'thread',localRegistration:q.environmentId==null,status:['starting','ready','failed','cancelled'].includes(q.status)?q.status:'other',errorPresent:q.error!=null,failureReasonPresent:q.failureReason!=null});
    }
    const rows=value?.result?.data;
    if(!Array.isArray(rows)||!rows.some((x:any)=>x&&typeof x==='object'&&Object.hasOwn(x,'authStatus')&&Object.hasOwn(x,'tools')))return;
    if(result.actualCatalogShapes.length>=16)return;
    const knownRuntime=['notStarted','starting','connected','authenticationRequired','failed','cancelled','disabled'],knownAuth=['unknown','unsupported','notLoggedIn','bearerToken','oAuth'];
    result.actualCatalogShapes.push({rowCount:rows.length,nextCursor:classify(value.result.nextCursor),rows:rows.map((x:any)=>{
      const known=x?.name===serverName,keys=x?.tools&&typeof x.tools==='object'?Object.keys(x.tools):[];
      return {expectedSyntheticServer:known,environmentId:classify(x?.environmentId),httpOrigin:classify(x?.httpOrigin),pluginId:classify(x?.pluginId),toolsError:classify(x?.toolsError),
        authStatus:knownAuth.includes(x?.authStatus)?x.authStatus:'other-or-absent',runtimeStatus:knownRuntime.includes(x?.runtimeStatus)?x.runtimeStatus:'other-or-absent',
        toolsCount:keys.length,exactSyntheticToolNames:known&&JSON.stringify(keys.sort())===JSON.stringify(toolNames),...(known&&keys.length===2&&toolNames.every(name=>keys.includes(name))?{schemaDigest:digest(canonicalJson({schema:1,version:b.version,serverName,schemas:toolNames.map(name=>({name,schema:x.tools[name].inputSchema}))}))}:{}),resourcesCount:Array.isArray(x?.resources)?x.resources.length:null,resourceTemplatesCount:Array.isArray(x?.resourceTemplates)?x.resourceTemplates.length:null};
    })});
  };
  let actualExit:any,actualPid:number|undefined;
  d=new CodexAppServerInstance((command,args,opts)=>{
    assert.equal(command,launch.executable.path);assert.equal(opts.cwd,cwd);assert.deepEqual(opts.env,{...launch.env,CODEX_INTERNAL_ORIGINATOR_OVERRIDE:'willyou'});
    assert(args[0]==='app-server'&&args.includes(registrationArg)&&args.slice(-2).join(' ')==='-c features.apps=false');
    result.boundStartupAppsOff=true;
    const child=spawn(command,args,{...opts,detached:process.platform!=='win32',stdio:['pipe','pipe','pipe']});
    const decoder=new StringDecoder('utf8');let buf='';
    child.stdout?.on('data',(chunk:Buffer)=>{try{
      buf+=decoder.write(chunk);if(buf.length>2*1024*1024){buf='';result.passiveOversize=true;return;}
      let i:number;while((i=buf.indexOf('\n'))!==-1){const line=buf.slice(0,i);buf=buf.slice(i+1);try{projection(JSON.parse(line));}catch{/* No raw data retained. */}}
    }catch{result.passiveObserverFailed=true;}});
    return child;
  });
  d.on((e:any)=>{
    if(e.type==='process'){actualPid=e.pid;result.pid=e.pid;}
    if(e.type==='exit'){actualExit={code:e.code,signal:e.signal};result.nativeExit=actualExit;}
    if(e.type==='native'&&e.name==='host/managed-codex-mcp-catalog')result.catalogs.push(e.payload);
    if(e.type==='native'&&e.name==='host/codex-subscription-binding')result.nativeBindingObservations.push(e.payload);
    if(['turn.started','turn.completed','request','item.completed','message.delta','node.state'].includes(e.type))result.unexpectedNativeEvents.push(e.type);
  });
  const opened=await bounded(d.open(options),65000,'actual current local directory');
  assert(opened.confirmed&&opened.nativeSelection?.model===target.model&&opened.nativeSelection?.effort==='high');
  result.actualSessions.push({nativeId:opened.nativeId,nativeSelection:opened.nativeSelection,roleChannel:opened.managedContextTransport?.channel});
  const first=result.catalogs.find((x:any)=>x.phase==='open');
  assert(first&&first.threadId===opened.nativeId&&first.qualification==='not-established'&&first.toolCount===2&&first.catalogDigest===catalogDigest);
  result.stage='actual same-peer preissue directory check without issue';save();
  const prep=await d.prepareManagedSubscriptionTurn({clientInputId:randomUUID(),model:target.model,effort:'high',tier:'ask'});
  prep.assertCurrent();launch.assertCurrent?.();
  const before=result.catalogs.find((x:any)=>x.phase==='before-turn');
  assert(before&&before.threadId===opened.nativeId&&before.catalogDigest===catalogDigest&&before.qualification==='not-established');
  prep.discard();assert.throws(()=>prep.assertCurrent());
  result.preparedAndAbandoned=true;
  await d.close();d=undefined;
  assert(actualExit?.code===0&&actualExit.signal===null&&result.unexpectedNativeEvents.length===0);
  result.nativeExit=actualExit;result.pid=actualPid;
  assert(result.actualCatalogShapes.length>=2&&result.actualCatalogShapes.every((x:any)=>x.rowCount===1&&x.rows[0].expectedSyntheticServer)&&result.actualCatalogShapes.some((x:any)=>x.rows[0].exactSyntheticToolNames&&x.rows[0].schemaDigest===schemaArrayDigest&&x.rows[0].runtimeStatus==='connected'));
  assert(!result.passiveObserverFailed&&!result.passiveOversize);
  const log=readFileSync(observations,'utf8').trim().split('\n').map(line=>JSON.parse(line));
  const bridgePids=[...new Set(log.filter(x=>x.kind==='start').map(x=>x.pid))];
  assert(bridgePids.length>=1&&bridgePids.length<=8&&bridgePids.every(pid=>log.some(x=>x.pid===pid&&x.kind==='initialize')&&log.some(x=>x.pid===pid&&x.kind==='list'))&&!log.some(x=>x.kind==='denied-call'));
  result.bridgeProcessStarts=bridgePids.length;
  result.bridgeObservations=log;result.bridgeToolCalls=0;
  for(const table of ['app_secrets','ai_providers','tasks','agent_tasks','agent_turns','bot_works','bot_work_runs','bot_execution_attempts','bot_native_profile_probes','bot_admissions','bot_budget_operations']){
   const n=(sqlite.prepare('SELECT count(*) n FROM '+table).get() as {n:number}).n;assert.equal(n,0,table);result.counts[table]=n;
  }
  result.success=true;result.stage='closed';
 }catch(e:any){failure=e;result.success=false;result.error={name:e?.code??e?.name??'Error',messageSha256:sha(String(e?.message??e))};save();throw new Error('DEV112 actual private directory stopped at '+result.stage+'; raw external error not retained');}
 finally{
  if(d)await d.close().catch(()=>{});if(qualification)await qualification.close();if(ws)await ws.closeAll();
  result.integrity=(sqlite.pragma('quick_check') as any[])[0];result.foreignKeyViolations=(sqlite.pragma('foreign_key_check') as unknown[]).length;sqlite.close();result.databaseClosed=true;
  // Retain only the actual fixture handshake/list/call/close projection,
  // including the original red; never read any credential content.
  const logFile=join(root,'catalog-bridge-observations.jsonl');if(existsSync(logFile)){
   const events=readFileSync(logFile,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
   if(events.every(e=>['start','initialize','list','denied-call','closed'].includes(e.kind)&&Number.isSafeInteger(e.pid))){result.bridgeObservations=events;result.bridgeToolCalls=events.filter(e=>e.kind==='denied-call').length;}
  }
  const current=lstatSync(conf),body=readFileSync(conf,'utf8');
  if(current.dev===ownership.dev&&current.ino===ownership.ino&&body===fileStore){unlinkSync(conf);result.temporaryConfigRestoredAbsent=true;}
  else{result.temporaryConfigRestoredAbsent=false;if(!failure)throw Error('owned temporary file changed unexpectedly; not removed');}
  result.finishedAt=new Date().toISOString();save();
 }
},180000);
