import {test,expect,vi} from 'vitest';
import {createHash,randomUUID} from 'node:crypto';
import {realpathSync,mkdirSync,writeFileSync,existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {resolveProfileLaunch} from '../agent/profile-launch';
import {materializeAgentPlan} from '../ai/agent-launch-files';
import {ClaudeSdkInstance} from '../agent/drivers/claude-sdk';
import {AgentStore} from '../agent/agent-store';
import type {DriverEvent,DriverOpenOptions} from '../agent/driver';
import type {ResolvedLaunch} from '../agent/agent-task-service';
import type {RunConfigView,CodeAgentTool,ProviderView} from '@shared/ai-agents';
import {probeClaudeHostOnly,nativeProbeEvidenceSchema,type NativeProbeModel} from './native-profile-probe';

const digest=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const ROOT=process.env.WY_DEV32_A_ROOT,approved=process.env.WY_DEV32_A_APPROVED,key=process.env.RJMODEL_API_KEY;
const proxyKeys=['HTTP_PROXY','HTTPS_PROXY','NO_PROXY','ALL_PROXY','http_proxy','https_proxy','no_proxy','all_proxy'];
const secretValues=[key,...proxyKeys.map(k=>process.env[k])].filter((v):v is string=>!!v&&v.length>4);
function clean(v:unknown){let s=String(v??'');for(const secret of secretValues)s=s.split(secret).join('[REDACTED]');return s.replace(/(?:Bearer\s+|sk-)[A-Za-z0-9_\-.]{10,}/gi,'[REDACTED]').slice(0,4000);}
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function projectedGuard(v:unknown){if(!record(v))return null;const last=v.lastRequest;
 return {forwarded:typeof v.forwarded==='number'?v.forwarded:null,rejected:typeof v.rejected==='number'?v.rejected:null,requestGuardRejected:typeof v.requestGuardRejected==='number'?v.requestGuardRejected:null,removedEmptySystemMessages:typeof v.removedEmptySystemMessages==='number'?v.removedEmptySystemMessages:null,lastStatus:typeof v.lastStatus==='number'?v.lastStatus:null,
 lastRequest:record(last)?Object.fromEntries(['ready','roleExact','hostToolsOnly','currentEntryPresent','modelMatches','effortMatches','model','effort'].flatMap(k=>typeof last[k]==='boolean'||typeof last[k]==='string'||last[k]===null?[[k,typeof last[k]==='string'?clean(last[k]):last[k]]]:[])):null};
}
function localAssert(x:unknown,msg:string):asserts x{if(!x)throw Error(msg);}
const numberFields=(v:unknown)=>record(v)?Object.fromEntries(Object.entries(v).filter(([k,x])=>/token|request|cost/i.test(k)&&typeof x==='number')):{};

test('DEV32 actual exact independent approved Opus 5.5 production qualification probe; one governed bounded native probe, no retry or other tool or model',async()=>{
 localAssert(approved==='1','missing explicit current run approval');localAssert(ROOT&&key,'approved independent fixture configuration unavailable');
 const root=realpathSync(ROOT);localAssert(root===ROOT&&root==='/private/tmp/willyou-bot-development.g3HVpS/DEV32-A-native-profile-probe','wrong physical private root');
 const file=join(root,'observation.json');localAssert(!existsSync(file),'only one original actual probe permitted; existing outcome must be queried');
 const data=realpathSync(join(root,'probe-run-data')),home=realpathSync(join(root,'home')),probeRoot=realpathSync(join(root,'probe-root'));
 const actualModel='claude-opus-5-5',effort='high',profileId='isolated-production-profile-opus',endpoint='https://rjmodel.rjupc.com';
 const observation:any={schema:1,scope:'Actual independently authorised Model Hub Opus 5.5 only; exact governed production resolver/materialize, exact installed executable, production probe+MCP. All data synthetic arithmetic/inventory. Observer-only wrappers forward verbatim original production open/close/createTask; committed event subscription and safe diagnostic read-back only, no effect or credential captured. Does not claim broader profile/native tools/ACL.',startedAt:new Date().toISOString(),target:{profileId,model:actualModel,effort,endpoint},stages:[],resolveCalls:[],driverActions:[],events:[],receipts:[],closeDiagnostics:[],observerErrors:[],result:null,failure:null};
 const save=()=>{
  let text=JSON.stringify(observation,null,2)+'\n';for(const v of secretValues)text=text.split(v).join('[REDACTED]');
  writeFileSync(file,text,{mode:0o600});
 };
 const add=(where:string,row:Record<string,unknown>)=>{observation[where].push({at:new Date().toISOString(),...row});save();};
 let stage='local preflight';
 const onStage=(s:string)=>{stage=s;add('stages',{stage:s});};
 const abort=new AbortController();const timer=setTimeout(()=>{abort.abort();add('stages',{stage:'outer bounded cancellation after 600000ms: no new request or retry'});},600000);
 const model:NativeProbeModel={kind:'profile',profileId,model:actualModel,effort};
 const rawOpen=ClaudeSdkInstance.prototype.open,rawClose=ClaudeSdkInstance.prototype.close,rawCreate=AgentStore.prototype.createTask;
 const openIds=new WeakMap<ClaudeSdkInstance,number>();let driverSeq=0;
 function observe(event:DriverEvent,index:number){
  const row:any={stage,driverOrdinal:index,type:event.type};
  switch(event.type){
  case 'process':row.pid=event.pid;break;
  case 'session':row.nativeId=event.nativeId;break;
  case 'turn.started':row.nativeTurnId=event.nativeTurnId;row.clientInputId=event.clientInputId;break;
  case 'turn.completed':row.nativeTurnId=event.nativeTurnId;row.status=event.status;row.error=event.error===undefined?null:clean(event.error);break;
  case 'exit':row.code=event.code;row.signal=event.signal;break;
  case 'managed-context-discontinuity':Object.assign(row,{nativeSessionId:event.nativeSessionId,nativeTurnId:event.nativeTurnId,nativeEventKey:event.nativeEventKey,trigger:event.trigger});break;
  case 'request':row.kind=event.kind;row.requestKey=event.requestKey;break;
  case 'node.state':row.state=event.state;row.nodeId=event.nodeId;break;
  case 'diagnostic':row.message=clean(event.message);break;
  case 'unusable':row.reason=clean(event.reason);break;
  case 'native':{
   const p=record(event.payload)?event.payload:{};
   row.name=event.name;
   if(event.name==='host/managed-claude-provider-relay')row.guard=projectedGuard(p);
   else if(event.name==='system/init'){row.nativeSessionId=p.session_id;row.tools=Array.isArray(p.tools)?p.tools.map(x=>clean(x)):null;row.permissionMode=p.permissionMode;}
   else if(event.name==='system/compact_boundary'){row.nativeSessionId=p.session_id;row.eventKey=p.uuid;row.compactMetadata=record(p.compact_metadata)?Object.fromEntries(Object.entries(p.compact_metadata).filter(([k,v])=>['trigger','pre_tokens','post_tokens'].includes(k)&&(typeof v==='number'||typeof v==='string'))):null;}
   else if(event.name==='assistant'){const m=record(p.message)?p.message:{};row.model=typeof m.model==='string'?clean(m.model):null;row.usage=numberFields(m.usage);}
   else if(event.name==='result'){row.usage=numberFields(p.usage);row.modelUsage=record(p.modelUsage)?Object.fromEntries(Object.entries(p.modelUsage).map(([k,v])=>[clean(k),numberFields(v)])):{};row.totalCostUsd=typeof p.total_cost_usd==='number'?p.total_cost_usd:null;row.numTurns=p.num_turns;}
   else return;
   break;}
  default:return;
  }
  try{add('events',row);}catch(e){observation.observerErrors.push(clean(e));}
 }
 const openSpy=vi.spyOn(ClaudeSdkInstance.prototype,'open').mockImplementation(function(this:ClaudeSdkInstance,options:DriverOpenOptions){
  const index=++driverSeq;openIds.set(this,index);this.on(e=>observe(e,index));
  add('driverActions',{action:'original-open-invoked',driverOrdinal:index,model:options.model,effort:options.managedEffort,tier:options.tier,readOnly:options.readOnly,executable:options.executable,cwd:options.cwd,settingSources:options.settingSources,managedMcpTools:options.managedMcpTools,requiredMcpServers:options.requiredMcpServers,mcpNames:Object.keys(options.mcpServers??{}),resuming:!!options.resumeNativeId,actualMcpRuntime:options.mcpServers?.wy_native_probe?.command});
  return rawOpen.call(this,options);
 });
 const closeSpy=vi.spyOn(ClaudeSdkInstance.prototype,'close').mockImplementation(function(this:ClaudeSdkInstance){
  try{
   const relay=(this as unknown as {managedRelay?:{diagnostics():unknown}}).managedRelay;
   add('closeDiagnostics',{stage,driverOrdinal:openIds.get(this)??null,guard:projectedGuard(relay?.diagnostics()),observer:'original private relay read-only diagnostics before original close; no request emitted by observer'});
  }catch(e){observation.observerErrors.push(clean(e));save();}
  return rawClose.call(this);
 });
 const seenStores=new WeakSet<AgentStore>();
 const createSpy=vi.spyOn(AgentStore.prototype,'createTask').mockImplementation(function(this:AgentStore,input:Parameters<AgentStore['createTask']>[0]){
  if(!seenStores.has(this)){
   seenStores.add(this);const store=this;
   store.subscribe(e=>{
    if(e.type!=='managed_context.receipt')return;
    try{
     const raw=store.sqlite.prepare("SELECT payload FROM agent_events WHERE task_id=? AND seq=? AND event_type='managed_context.receipt'").pluck().get(e.taskId,e.seq);
     localAssert(typeof raw==='string','actual committed receipt missing');
     // Probe-only in-memory SQLite, source is its synthetic references/digests.
     // Preserve exact original SHA and read-after-commit receipt, never raw keys.
     const parsed=JSON.parse(raw),safe=JSON.parse(secretValues.reduce((s,v)=>s.split(v).join('[REDACTED]'),raw));
     localAssert(JSON.stringify(parsed)===JSON.stringify(safe),'unexpected credential in synthetic receipt');
     add('receipts',{stage,taskId:e.taskId,seq:e.seq,rawDigest:digest(raw),actualCommitted:true,payload:safe});
    }catch(error){observation.observerErrors.push(clean(error));save();}
   });
  }
  return rawCreate.call(this,input);
 });
 try{
  onStage('actual local preflight, before any provider');
  const actualPath=realpathSync('/Users/liubu/.local/bin/claude');
  const version=execFileSync(actualPath,['--version'],{cwd:probeRoot,encoding:'utf8',env:{HOME:home,PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8'},timeout:12000}).trim().split(' ')[0];
  localAssert(/^\d+\.\d+\.\d+/.test(version),'local executable version unavailable');
  observation.actualExecutable={path:actualPath,version,sha256:digest(readFileSync(actualPath)),realPath:realpathSync(actualPath)===actualPath};
  const config:RunConfigView={id:profileId,name:'Independent production path Opus only',toolId:'local-claude-fixture',kind:'claude',source:'provider',providerId:'isolated-model-hub',models:[actualModel],defaultModel:actualModel,homeVisible:true,isDefault:true,loggedOut:false,nameCustomized:true,order:0,available:true,legacyReason:null};
  const tool:CodeAgentTool={id:'local-claude-fixture',kind:'claude',executable:actualPath,installed:true,login:'none',version};
  const provider:ProviderView={id:'isolated-model-hub',name:'Existing authorised Model Hub test route',preset:null,endpoints:{anthropic:endpoint},authType:'bearer',hasKey:true,identityRevision:1,models:[{id:actualModel,name:actualModel,offline:false,contextWindow:400000,availability:{claude:'available',codex:'untested',antigravity:'untested'}}],recommended:{},refreshedAt:null};
  const baseEnv:Record<string,string>={HOME:home,PATH:'/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',UNRELATED_FAKE_API_KEY:'synthetic-never-inherited',SSH_AUTH_SOCK:'/synthetic-never-inherited',CLAUDE_AUTOCOMPACT_PCT_OVERRIDE:'8'};
  for(const n of proxyKeys)if(process.env[n])baseEnv[n]=process.env[n]!;
  const resolve=async (i:{profileId:string;model:string;cwd:string;runId:string}):Promise<ResolvedLaunch>=>{
   localAssert(i.profileId===profileId&&i.model===actualModel,'only exact authorised Opus independent Profile');
   localAssert(realpathSync(i.cwd)===i.cwd&&i.cwd.startsWith(probeRoot+'/'),'actual probe work root scope');
   const launch=resolveProfileLaunch({config,tool,provider,key,cwd:i.cwd,userData:data,runId:i.runId,baseEnv,model:actualModel,governed:true});
   materializeAgentPlan(launch.plan,data,i.cwd);
   localAssert(launch.driverId==='claude-sdk'&&launch.model===actualModel&&launch.command===actualPath,'original production driver and model');
   localAssert(launch.compatibility.governedWorkIsolation===1&&launch.compatibility.extensions===false&&launch.settingSources?.length===0,'actual governed profile compatibility');
   localAssert(launch.env.ANTHROPIC_BASE_URL===endpoint&&(launch.env.ANTHROPIC_AUTH_TOKEN===key||launch.env.ANTHROPIC_API_KEY===key),'exact authorised Model Hub route/key equality in memory');
   localAssert(launch.env.CLAUDE_CONFIG_DIR===launch.stateRoot&&launch.env.HOME===join(launch.stateRoot,'home')&&launch.stateRoot.startsWith(data+'/agents/'),'actual private materialized Claude profile');
   localAssert(!launch.env.UNRELATED_FAKE_API_KEY&&!launch.env.SSH_AUTH_SOCK&&!launch.env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE&&!launch.env.CLAUDE_CODE_DISABLE_1M_CONTEXT&&!launch.env.RJMODEL_API_KEY,'no ambient credential or threshold override');
   add('resolveCalls',{actualProfileId:i.profileId,model:actualModel,effort,originalProviderOrigin:endpoint,credentialEqualityChecked:true,actualStateRoot:launch.stateRoot,actualCwd:i.cwd,governedDirectories:launch.plan.governedDirectories,governedWorkIsolation:launch.compatibility.governedWorkIsolation,extensions:launch.compatibility.extensions,privateHome:true,noAmbientCredentials:true,noThresholdOverride:true,settingSources:launch.settingSources,actualExecutable:actualPath});
   return {driverId:launch.driverId,executable:{path:actualPath,version},env:launch.env,stateRoot:launch.stateRoot,compatibility:launch.compatibility,model:launch.model,extraArgs:launch.extraArgs,settingSources:launch.settingSources,nativeProjectSkillRoots:launch.nativeProjectSkillRoots,contextWindows:{[actualModel]:400000},
    assertCurrent(){localAssert(config.id===profileId&&config.defaultModel===actualModel&&provider.endpoints.anthropic===endpoint&&process.env.RJMODEL_API_KEY===key,'exact original independent authorization no longer matches');}};
  };
  const got=await probeClaudeHostOnly({model,resolve,root:probeRoot,signal:abort.signal,onStage});observation.result=nativeProbeEvidenceSchema.parse(got);save();
  localAssert(observation.result.model===actualModel&&observation.result.effort===effort&&observation.result.profileId===profileId,'actual returned exact original target');
  localAssert(observation.observerErrors.length===0,'independent receipt observer error');
 }catch(error){
  observation.failure={stage,message:clean(error instanceof Error?error.message:error),at:new Date().toISOString()};save();
  // Never rerun after an original native open or request; preserve unknown.
  throw Error(clean(error instanceof Error?error.message:error));
 }finally{
  clearTimeout(timer);openSpy.mockRestore();closeSpy.mockRestore();createSpy.mockRestore();observation.finishedAt=new Date().toISOString();save();
 }
},780000);
