import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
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
import {normalizeCodexUsage} from '../agent/codex-thread-usage';
import {observeManagedNativeLaunch} from '../agent/managed-launch';

const root=process.env.WY_DEV111_SERVICE_DATA!,scope=process.env.WY_DEV111_CODEX_SCOPE!,output=process.env.WY_DEV111_SERVICE_RESULT!;
const sha=(v:unknown)=>createHash('sha256').update(typeof v==='string'?v:JSON.stringify(v)).digest('hex');
const owns=(p:string,dir:boolean)=>{const t=lstatSync(p);assert(!t.isSymbolicLink()&&(dir?t.isDirectory():t.isFile())&&t.uid===process.getuid?.()&&(t.mode&0o077)===0);assert.equal(realpathSync(p),p);};
function bounded<T>(p:Promise<T>,ms:number,label:string){return new Promise<T>((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(label+' timeout')),ms);p.then(v=>{clearTimeout(timer);resolve(v);},e=>{clearTimeout(timer);reject(e);});});}
it('actual approved native scoped subscription, production resolver and same-peer guarded driver; no Work qualification',async()=>{
 assert.equal(process.env.WY_DEV111_SERVICE_INTENT,'approved-independent-bound-subscription-one-inert-turn');
 assert.match(scope,/^\/private\/tmp\/willyou-dev109-codex-login\.[A-Za-z0-9]+$/);
 assert.match(root,/^\/private\/tmp\/willyou-dev111-subscription-bound\.[A-Za-z0-9]+\/service-data$/);
 assert.equal(dirname(output),join(dirname(root),'service-evidence'));
 for(const p of [scope,root,join(scope,'home'),join(scope,'state'),join(scope,'work'),join(scope,'tmp')])owns(p,true);
 owns(join(scope,'state','auth.json'),false); // Never read/copy/hash credential content.
 const cwd=join(scope,'work');assert.deepEqual(readdirSync(cwd),[]);
 assert.equal(readFileSync(join(scope,'post-status.txt'),'utf8').trim(),'Logged in using ChatGPT');
 const conf=join(scope,'state','config.toml'),fileStore='cli_auth_credentials_store = "file"\n',drift='# DEV111 owned temporary identity-drift control\n';
 assert(!existsSync(conf));writeFileSync(conf,fileStore,{flag:'wx',mode:0o600});const ownership=lstatSync(conf);
 const home=join(scope,'home'),state=join(scope,'state'),tmp=join(scope,'tmp');
 const env={PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',HOME:home,ZDOTDIR:home,CODEX_HOME:state,TMPDIR:tmp,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data')};
 assert.equal(process.env.HOME,home);assert.equal(process.env.CODEX_HOME,state);
 const exe=realpathSync('/Users/liubu/.local/bin/codex');assert(exe.startsWith('/Users/liubu/.local/')&&basename(exe)==='codex.js');
 const dbFile=join(root,'service.db');assert(!existsSync(dbFile)&&!existsSync(output));const sqlite=new Database(dbFile);
 const result:any={schema:1,kind:'actual only authorized independent subscription; production governed resolver and driver; no real Work or ACL qualification',startedAt:new Date().toISOString(),stage:'setup',actualProbes:[],counts:{},modelTurns:0,actualSessions:[],safeNativeEvents:{},authContentRead:false};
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
  const profile=agents.saveConfig({name:'DEV111 independent real subscription',toolId:tool.id,source:'login',homeVisible:false});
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
  const spec=compileManagedContext({soul:'Independent inert protocol calibration. Never use tools. For the one readiness request reply with the exact marker; no other material.',scope:'Only this public synthetic text; no local files, shell, subagents, external action or actual business.',sop:'Return the requested marker without tools. This is a no-effects transport verification, not a Work.',common:'No model-supplied authority. Do not attempt tool access in this synthetic no-Work sample.'});
  const options={executable:launch.executable,cwd,env:launch.env,model:target.model,managedEffort:target.effort,tier:'ask' as const,readOnly:true,managedContext:spec,extraArgs:launch.extraArgs,nativeProjectSkillRoots:launch.nativeProjectSkillRoots,assertStarting:launch.assertCurrent,codexSubscriptionBinding:b};
  const launchObservation=observeManagedNativeLaunch({...launch,profileId:profile.id,cwd,model:target.model,managedEffort:target.effort,tier:'ask',readOnly:true,codexSubscriptionBinding:b});
  result.binding.managedLaunchObserved=true;result.binding.actualLaunchDigestShape=/^[a-f0-9]{64}$/.test(launchObservation.configurationDigest);
  // Negative actual account comparison; intentionally wrong digest, no new
  // thread or model request, never retry an original unknown operation.
  result.stage='actual wrong account denial before thread';save();
  let badExit:any,badSession=false;d=new CodexAppServerInstance();
  d.on(e=>{if(e.type==='session')badSession=true;if(e.type==='exit')badExit={code:e.code,signal:e.signal};if(e.type==='native'&&e.name==='host/codex-subscription-binding')result.negativeBindingObservation=e.payload;});
  let rejected=false;
  try{await bounded(d.open({...options,codexSubscriptionBinding:{...b,accountDigest:'f'.repeat(64)}}),45000,'negative native open');}
  catch(e:any){rejected=e?.code==='REJECTED';}
  await d.close();d=undefined;assert(rejected&&!badSession&&badExit?.code===0&&badExit.signal===null);
  result.negative={actualWrongAccountRejected:true,nativeSessionConfirmed:false,turns:0,exit:badExit};save();
  // Positive actual native guarded transport, no host capability/Work row.
  result.stage='actual exact bound native open';save();d=new CodexAppServerInstance();
  let nativeExit:any,actualPid:number|undefined,toolAttempt=false,terminalResolve:((e:any)=>void)|undefined,finalMatch=false,started:any;
  let usageObservations:any[]=[];const marker='WY-DEV111-BOUND-SUBSCRIPTION-READY';const safeItems=new Set(['userMessage','agentMessage','reasoning']);
  d.on((e:any)=>{
    result.safeNativeEvents[e.type]=(result.safeNativeEvents[e.type]??0)+1;
    if(e.type==='native'&&e.name==='host/codex-subscription-binding'){(result.nativeBindingObservations??=[]).push(e.payload);save();}
    if(e.type==='process')actualPid=e.pid;
    else if(e.type==='exit')nativeExit={code:e.code,signal:e.signal};
    else if(e.type==='turn.started')started={nativeTurnId:e.nativeTurnId,clientInputId:e.clientInputId,codexUsageStart:!!e.codexUsageStart};
    else if(e.type==='item.completed'&&e.itemType==='agentMessage')finalMatch=finalMatch||e.payload?.text?.trim()===marker;
    else if(e.type==='native'&&e.name==='thread/tokenUsage/updated'){const n=normalizeCodexUsage(e.payload);if(n)usageObservations.push({nativeTurnId:n.nativeTurnId,knownThread:n.nativeThreadId,sample:n.sample});}
    if(['request','command.output','node.state','node.message'].includes(e.type)||e.type==='native'&&e.name==='item/started'&&typeof e.payload?.item?.type==='string'&&!safeItems.has(e.payload.item.type)){toolAttempt=true;void d?.interrupt().catch(()=>{});}
    if(e.type==='turn.completed')terminalResolve?.(e);
  });
  const opened=await bounded(d.open(options),60000,'bound native open');
  assert(opened.confirmed&&opened.nativeSelection?.model===target.model&&opened.nativeSelection.effort==='high'&&opened.managedContextTransport?.channel==='developer-instructions');
  result.actualSessions.push({nativeId:opened.nativeId,nativeSelection:opened.nativeSelection,roleChannel:opened.managedContextTransport.channel});
  result.stage='actual original bound input';save();
  const choice={clientInputId:randomUUID(),model:target.model,effort:'high',tier:'ask' as const};
  const preparation=await d.prepareManagedSubscriptionTurn(choice);launch.assertCurrent?.();preparation.assertCurrent();
  const ended=new Promise<any>(resolve=>terminalResolve=resolve);
  result.modelTurns++;save();
  const issued=await bounded(d.startTurn({...choice,text:'Only reply exactly '+marker+'. Do not use any tools, files, subagents, commands or external actions.'}),45000,'native start');
  const terminal=await bounded(ended,120000,'actual original native terminal');
  assert(!toolAttempt&&terminal.status==='completed'&&terminal.nativeTurnId===issued.nativeTurnId&&started?.nativeTurnId===issued.nativeTurnId&&started.clientInputId===choice.clientInputId&&finalMatch);
  assert(usageObservations.some(o=>o.knownThread===opened.nativeId&&o.nativeTurnId===issued.nativeTurnId&&o.sample.total.totalTokens>0));
  result.turn={clientInputId:choice.clientInputId,nativeTurnId:issued.nativeTurnId,nativeTerminal:terminal.status,exactMarker:true,actualUsage:usageObservations.filter(o=>o.knownThread===opened.nativeId&&o.nativeTurnId===issued.nativeTurnId).at(-1)?.sample,actualAccountCheckBeforeIssue:true,toolAttempt:false};
  await d.close();d=undefined;assert(nativeExit?.code===0&&nativeExit.signal===null);
  result.positiveExit=nativeExit;result.pid=actualPid;save();
  // Change only our exact owned temporary test file to prove a stale lookup
  // and launch will not survive actual local configuration drift.
  result.stage='actual owned temporary configuration drift';appendFileSync(conf,drift);
  assert.throws(()=>launch.assertCurrent?.());assert.equal(ws.currentSubscriptionBinding(target),null);
  result.driftRejected=true;
  for(const table of ['app_secrets','ai_providers','tasks','agent_tasks','agent_turns','bot_works','bot_work_runs','bot_execution_attempts','bot_native_profile_probes','bot_admissions','bot_budget_operations']){
   const n=(sqlite.prepare('SELECT count(*) n FROM '+table).get() as {n:number}).n;assert.equal(n,0,table);result.counts[table]=n;
  }
  result.success=true;result.stage='closed';
 }catch(e:any){failure=e;result.success=false;result.error={name:e?.code??e?.name??'Error',messageSha256:sha(String(e?.message??e))};save();throw new Error('DEV111 actual private integration stopped at '+result.stage+'; raw external error not retained');}
 finally{
  if(d)await d.close().catch(()=>{});if(qualification)await qualification.close();if(ws)await ws.closeAll();
  result.integrity=(sqlite.pragma('quick_check') as any[])[0];result.foreignKeyViolations=(sqlite.pragma('foreign_key_check') as unknown[]).length;sqlite.close();result.databaseClosed=true;
  const current=lstatSync(conf),body=readFileSync(conf,'utf8');
  if(current.dev===ownership.dev&&current.ino===ownership.ino&&(body===fileStore||body===fileStore+drift)){unlinkSync(conf);result.temporaryConfigRestoredAbsent=true;}
  else{result.temporaryConfigRestoredAbsent=false;if(!failure)throw Error('owned temporary file changed unexpectedly; not removed');}
  result.finishedAt=new Date().toISOString();save();
 }
},300000);
