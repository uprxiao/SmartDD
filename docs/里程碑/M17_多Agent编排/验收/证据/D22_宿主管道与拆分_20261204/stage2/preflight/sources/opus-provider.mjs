// D22 Stage 2 optional CC·MH route: authenticated catalog GET and idle SDK initialization only.
// Never writes provider credentials or sends a user/model prompt.
import {query} from '@anthropic-ai/claude-agent-sdk';
import {mkdirSync,readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs';
import {spawn,execFileSync} from 'node:child_process';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {prepareMethods,setupNative,versions} from '../native-config.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const root=realpathSync(process.argv[2]);
if(!root.startsWith('/private/tmp/willyou-d22-'))throw Error('private D22 root required');
const key=process.env.RJMODEL_API_KEY;
if(typeof key!=='string'||!key)throw Error('Existing Model Hub key not configured');
const MODEL='claude-opus-5-5',BASE='https://rjmodel.rjupc.com',catalogURL=BASE+'/v1/models';
const d18=path.resolve(import.meta.dirname,'../../../../验收/证据/Bot-B0.10_D18_20261204/supplement/opus/preflight.json');
const old=JSON.parse(readFileSync(d18,'utf8')).binding;
if(old?.base!==BASE||old?.protocol!=='anthropic'||old?.authType!=='bearer'||old?.modelEntry?.id!==MODEL)throw Error('prior route identity drift');
const result={model:MODEL,endpoint:BASE,protocol:'anthropic',authType:'bearer',credentialVariable:'RJMODEL_API_KEY',credentialPresent:true,catalog:{url:catalogURL,method:'GET',generationCalls:0},priorD18Binding:{file:d18,sha256:hash(readFileSync(d18)),profile:old.profile,availability:old.modelEntry.availability.claude},nativeModelTurns:0,nativeMessages:0,status:'pending'};
const out=path.join(root,'opus-provider-preflight.json');
const save=()=>writeFileSync(out,JSON.stringify(result,null,2)+'\n');
const bounded=(p,ms=20000)=>new Promise((ok,no)=>{const timer=setTimeout(()=>no(Error('idle init bounded timeout')),ms);p.then(v=>{clearTimeout(timer);ok(v)},e=>{clearTimeout(timer);no(e);})});
try {
 // Only the exact configured supplier; forbid redirects of auth header.
 const response=await fetch(catalogURL,{redirect:'error',headers:{Authorization:'Bearer '+key,Accept:'application/json'},signal:AbortSignal.timeout(15000)});
 result.catalog.httpStatus=response.status;
 if(!response.ok)throw Error('catalog HTTP '+response.status);
 const catalog=await response.json();
 if(!Array.isArray(catalog?.data))throw Error('catalog shape unexpected');
 const matches=catalog.data.filter(row=>row?.id===MODEL);
 result.catalog.modelCount=catalog.data.length;result.catalog.targetFound=matches.length===1;
 if(!result.catalog.targetFound)throw Error('target model not in current catalog');
 save();
 const team=JSON.parse(readFileSync(path.resolve(import.meta.dirname,'../../D21/team.json'),'utf8'));
 const lead={...team.members.find(x=>x.role==='lead'),engine:'claude-sdk',model:MODEL,scope:['spec.md'],methods:[],access:'read'};
 const cwd=path.join(root,'lead-work'),repo=path.join(root,'metadata');
 mkdirSync(cwd);mkdirSync(repo);writeFileSync(path.join(cwd,'spec.md'),'D22 idle provider probe: no model turn.');
 const methods=prepareMethods(root,lead,'opus-idle');
 // Reuse exact candidate wrapper/private HOME/strict scope, change only the known D18 route.
 // setupNative generates default Claude DeepSeek env but never launches the native process.
 const cfg=setupNative({root,repoRoot:repo,member:lead,taskId:'opus-idle',cwd,methodInfo:methods,allowGitMetadata:repo});
 const env={...cfg.env,ANTHROPIC_BASE_URL:BASE,ANTHROPIC_AUTH_TOKEN:key,ANTHROPIC_API_KEY:''};
 for(const k of ['ANTHROPIC_MODEL','ANTHROPIC_DEFAULT_HAIKU_MODEL','ANTHROPIC_DEFAULT_SONNET_MODEL','ANTHROPIC_DEFAULT_OPUS_MODEL','ANTHROPIC_DEFAULT_FABLE_MODEL','ANTHROPIC_SMALL_FAST_MODEL','CLAUDE_CODE_SUBAGENT_MODEL'])env[k]=MODEL;
 result.launch={engine:cfg.driverId,version:cfg.executable.version,model:cfg.model,actualPath:cfg.executable.path,providerEndpoint:env.ANTHROPIC_BASE_URL,authTokenPresent:!!env.ANTHROPIC_AUTH_TOKEN,apiKeyEmpty:env.ANTHROPIC_API_KEY==='',sanitizedEnvironmentNames:Object.keys(env).sort(),modelVars:Object.fromEntries(Object.entries(env).filter(([k])=>k.includes('MODEL')&&!k.includes('KEY'))),sandboxProof:cfg.sandboxProof};
 if(!result.launch.authTokenPresent||!result.launch.apiKeyEmpty||cfg.sandboxProof?.markerDenied!==true)throw Error('scope/auth route not ready');
 let finish;const done=new Promise(ok=>finish=ok);let promptYielded=0,children=[],events=[],modelMessages=0,diagKinds=[];
 async function* empty(){await done;return;} // intentionally yields nothing
 const q=query({prompt:empty(),options:{pathToClaudeCodeExecutable:cfg.executable.path,cwd,env,model:MODEL,settingSources:[],persistSession:false,strictMcpConfig:true,settings:cfg.integration.claudeSettings,permissionMode:'default',stderr:()=>diagKinds.push('stderr'),spawnClaudeCodeProcess:s=>{
   if(s.command!==cfg.executable.path)throw Error('unexpected native executable');
   // Prove SDK child receives selected route without inspecting or recording any credential.
   if(s.env.ANTHROPIC_BASE_URL!==BASE||s.env.ANTHROPIC_API_KEY!==''||s.env.ANTHROPIC_AUTH_TOKEN!==key||s.env.ANTHROPIC_MODEL!==MODEL)throw Error('SDK launch env identity drift');
   const c=spawn(s.command,s.args,{cwd:s.cwd,env:s.env,signal:s.signal,detached:process.platform!=='win32',stdio:['pipe','pipe','pipe']});
   const row={pid:c.pid,routeEnvironmentConfirmed:true,status:'started'};children.push(row);c.once('close',(code,signal)=>{row.status='closed';row.code=code;row.signal=signal});
   return c;
 }}});
 const drain=(async()=>{for await(const ev of q){events.push({type:ev.type,subtype:ev.subtype??null});if(ev.type==='assistant'||ev.type==='result'||ev.type==='user')modelMessages++;}})().catch(e=>{result.drainErrorClass=e.name});
 try{
   const init=await bounded(q.initializationResult());const commands=await bounded(q.supportedCommands());const models=await bounded(q.supportedModels());
   result.idleInitialize={pass:true,codeVersion:init.claude_code_version??versions.claude,commandCount:commands.length,modelCatalogCount:models.length,reportedModelRows:models.filter(x=>x.value===MODEL||x.resolvedModel===MODEL||x.value==='default').map(x=>({value:x.value,resolvedModel:x.resolvedModel??null,displayName:x.displayName??null})),initAccountFields:Object.keys(init.account??{}),promptYielded,modelMessages};
 }finally{finish();q.close();await bounded(drain,10000);}
 result.nativeMessages=modelMessages;result.idleEvents=events;result.childProcesses=children;result.diagnosticsCount=diagKinds.length;
 if(modelMessages!==0||!children.some(c=>c.routeEnvironmentConfirmed)||!result.idleInitialize.pass)throw Error('native idle readiness failed');
 // Native SDK supportedModels is CLI-local metadata. Current GET confirms availability;
 // only a genuine later turn can prove the configured route actually generates with this identity.
 result.status='PASS_IDLE_CATALOG';result.boundary='Current authenticated model catalog confirms ID. Actual idle Claude SDK wrapper starts with exact D18 Model Hub Anthropic bearer route; no user prompt or generation, actual model response not verified.';
 save();
}catch(e){result.status='BLOCKED';result.errorClass=e.name;result.error=String(e.message).split(key).join('[REDACTED]').slice(0,1000);save();process.exitCode=1;}
