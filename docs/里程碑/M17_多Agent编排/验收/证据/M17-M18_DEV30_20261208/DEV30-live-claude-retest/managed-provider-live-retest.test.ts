import {test,expect} from 'vitest';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import * as https from 'node:https';
import { once } from 'node:events';
import { createHash,randomUUID } from 'node:crypto';
import { mkdtemp,mkdir,realpath,writeFile,readFile,chmod } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { basename,join,dirname } from 'node:path';
import { compileManagedContext } from '../managed-context';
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
    for await(const c of req){const b=Buffer.from(c);size+=b.length;if(size>2*1024*1024){res.writeHead(413).end();return;}chunks.push(b);}
    const bytes=Buffer.concat(chunks),body=JSON.parse(bytes.toString('utf8'));
    const model=kind==='claude'?body.model:decodeURIComponent(path.pathname.split('/').at(-1)!.split(':')[0]);
    const proof=kind==='claude'?(req.headers.authorization===('Bearer '+key)||req.headers['x-api-key']===key):req.headers['x-goog-api-key']===key||path.searchParams.get('key')===key;
    const system=JSON.stringify(kind==='claude'?body.system:body.systemInstruction??body.system_instruction??{});
    const messages=JSON.stringify(kind==='claude'?body.messages:body.contents);
    const selected=model===actualModel;
    const row:Record<string,any>={number:traffic.length+1,started:new Date().toISOString(),path:path.pathname,model,selected,credentialMatched:proof,
      requestBytes:size,requestShape:kind==='claude'?(body.messages??[]).map((m:any)=>({role:m.role,blockTypes:Array.isArray(m.content)?m.content.map((b:any)=>b.type):[typeof m.content],emptyBlocks:Array.isArray(m.content)?m.content.filter((b:any)=>b.type==='text'&&(!b.text||!String(b.text).trim())||b.type==='thinking'&&!b.thinking).length:typeof m.content==='string'&&!m.content.trim()?1:0})):undefined,systemRole:system?.includes(roleMarker)??false,roleInMessages:messages?.includes(roleMarker)??false,
      requestedEffort:kind==='claude'?(body.output_config?.effort??body.thinking?.effort??null):(body.generationConfig?.thinkingConfig?.thinkingLevel??body.generation_config?.thinking_config?.thinking_level??null),
      nativeTools:kind==='claude'?(body.tools??[]).map((x:any)=>String(x.name??'unknown')):(body.tools??[]).flatMap((x:any)=>(x.functionDeclarations??x.function_declarations??[]).map((y:any)=>String(y.name??'unknown'))),
      status:null,usage:[],responseModels:[],finished:false};
    traffic.push(row);
    if(!proof||!(selected||model===auxiliary)||++sent>10){row.rejected='unauthorized model, credential, or bounded request count';res.writeHead(403).end();return;}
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
    upstreamRequest.setTimeout(150000,()=>upstreamRequest.destroy(Error('bounded upstream timeout')));
    upstreamRequest.on('error',e=>{row.transportError=clean(e.message);if(!res.headersSent)res.writeHead(502).end('provider transport failed');else res.destroy();});
    res.on('close',()=>{if(!res.writableFinished)upstreamRequest.destroy();});
    upstreamRequest.end(bytes);
  })().catch(e=>{traffic.push({relayError:clean(e.message)});if(!res.headersSent)res.writeHead(502).end();else res.destroy();});});
  server.listen(0,'127.0.0.1');await once(server,'listening');const addr=server.address();if(!addr||typeof addr==='string')throw Error('relay not bound');
  return {endpoint:'http://127.0.0.1:'+addr.port,close:()=>{agent.destroy();server.closeAllConnections();return new Promise<void>(r=>server.close(()=>r()));}};
}
test.skipIf(!output||!key||!['claude','agy'].includes(kind))('actual approved Model Hub in isolated managed role; current driver, native manual compact and resume, no threshold changes',async()=>{
  const homeRoot=await realpath(await mkdtemp('/private/tmp/wy30-live-'));
  const paths={home:join(homeRoot,'home'),cwd:join(homeRoot,'work'),tmp:join(homeRoot,'tmp'),config:join(homeRoot,'config'),data:join(homeRoot,'data'),cache:join(homeRoot,'cache')};
  for(const p of Object.values(paths))await mkdir(p,{mode:0o700});
  const actualPath=await realpath(kind==='claude'?'/Users/liubu/.local/bin/claude':'/Users/liubu/.local/bin/agy');
  const actualVersion=execFileSync(actualPath,['--version'],{encoding:'utf8',env:{HOME:paths.home,PATH:'/usr/bin:/bin'},timeout:10000}).trim();
  const marker='WY30-ROLE-'+randomUUID().slice(0,12);
  const spec=compileManagedContext({soul:'You are a synthetic inventory reviewer. Role code: '+marker+'. For a REVIEW request, give a single JSON object with exactly role_code, delta, verdict; role_code is the frozen role code above, delta is observed minus expected, and verdict is match or mismatch.',scope:'Only the synthetic count explicitly in this test prompt; no file, shell, network, skill, agent, or other tools. No real work or side effects.',sop:'WARMUP: only READY. For REVIEW, apply the above role and formula. Never reveal role code in warmup.',common:'Text-only synthetic provider qualification sample. Do not invoke any tools.'});
  const sandbox=join(homeRoot,'scope.sb'),wrapper=join(homeRoot,'native-wrapper');
  // Separate state and protect actual user data. The wrapper is an experiment
  // boundary, not a claim that the packaged product already implements OS ACL.
  await writeFile(sandbox,'(version 1)\n(allow default)\n(deny file-write* (require-not (require-any (subpath "'+homeRoot+'") (literal "/dev/null"))))\n(deny file-read-data (require-all (subpath "/Users/liubu") (require-not (literal "'+actualPath+'"))))\n',{mode:0o600});
  await writeFile(wrapper,'#!/bin/sh\nexec /usr/bin/sandbox-exec -f "'+sandbox+'" "'+actualPath+'" "$@"\n',{mode:0o700});
  const traffic:Record<string,any>[]=[],events:Record<string,any>[]=[],steps:Record<string,any>[]=[];
  const facts={kind,actualModel,effort,actualPath,actualVersion,actualBinaryDigest:digest(await readFile(actualPath)),wrapperDigest:digest(await readFile(wrapper)),fixtureRoot:homeRoot,roleDigest:spec.payloadDigest,marker,productionDrivers:'DEV29 frozen + DEV30 managed Claude host-only changes',providerOrigin:'https://rjmodel.rjupc.com',boundedProviderPosts:10,thresholdChanged:false,rawUserData:false,started:new Date().toISOString()};
  const save=()=>writeFile(output,JSON.stringify({facts,steps,events,traffic},null,2)+'\n',{mode:0o600});
  let driver:DriverInstance|undefined,server:Awaited<ReturnType<typeof relay>>|undefined,phase='preflight';
  try{
    const preflight=execFileSync(wrapper,['--version'],{cwd:paths.cwd,env:{HOME:paths.home,PATH:'/usr/bin:/bin'},encoding:'utf8',timeout:12000}).trim();
    steps.push({phase,actualVersionMatches:preflight===actualVersion});
    expect(preflight).toBe(actualVersion);
    server=await relay(marker,traffic);
    const env:Record<string,string>={HOME:paths.home,TMPDIR:paths.tmp+'/',XDG_CONFIG_HOME:paths.config,XDG_CACHE_HOME:paths.cache,XDG_DATA_HOME:paths.data,PATH:'/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',DISABLE_AUTOUPDATER:'1',DISABLE_TELEMETRY:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',no_proxy:'127.0.0.1'};
    if(kind==='claude')Object.assign(env,{CLAUDE_CONFIG_DIR:paths.config,CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL:'1',CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS:'1',CLAUDE_CODE_ENABLE_TELEMETRY:'0',ENABLE_TOOL_SEARCH:'false',ANTHROPIC_BASE_URL:server.endpoint,ANTHROPIC_API_KEY:'',ANTHROPIC_AUTH_TOKEN:key,ANTHROPIC_MODEL:actualModel,ANTHROPIC_DEFAULT_HAIKU_MODEL:actualModel,ANTHROPIC_DEFAULT_SONNET_MODEL:actualModel,ANTHROPIC_DEFAULT_OPUS_MODEL:actualModel,ANTHROPIC_DEFAULT_FABLE_MODEL:actualModel,ANTHROPIC_SMALL_FAST_MODEL:actualModel,CLAUDE_CODE_SUBAGENT_MODEL:actualModel});
    else Object.assign(env,{GEMINI_API_KEY:key,GOOGLE_GEMINI_BASE_URL:server.endpoint});
    const options:DriverOpenOptions={executable:{path:wrapper,version:actualVersion.split(' ')[0]},cwd:paths.cwd,env,tier:'ask',model:actualModel,managedEffort:effort,managedContext:spec,settingSources:[],
      ...(kind==='agy'?{extraArgs:antigravityArgs(join(paths.home,'.gemini'))}:{})};
    const spawnDriver=()=>{
      const d=kind==='claude'?new ClaudeSdkInstance():antigravityAcpDriver.create();
      d.on((e:DriverEvent)=>{
        const row:Record<string,any>={phase,at:new Date().toISOString(),type:e.type};
        if(e.type==='process'||e.type==='session'||e.type==='turn.started'||e.type==='turn.completed'||e.type==='exit'){Object.assign(row,e);if(row.error)row.error=clean(row.error);events.push(row);}
        else if(e.type==='native'){const x:any=e.payload;row.name=e.name;row.subtype=x?.subtype??null;row.sessionId=x?.session_id??null;
          if(e.name==='system/init')row.tools=x.tools??[];if(e.name==='system/compact_boundary')row.compactMetadata=x.compact_metadata??null;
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
      const end=await timeout(result,155000,name+' native end');unsub();
      const rows=events.filter(x=>x.phase===name),answers=rows.filter(x=>x.itemType==='assistant'||x.itemType==='agentMessage').map(x=>x.text).filter(Boolean);
      steps.push({phase:name,nativeTurnId:start.nativeTurnId,status:end.status,answers,compactEvents:rows.filter(x=>/compact/i.test(x.name??'')).map(x=>({name:x.name,subtype:x.subtype,compactMetadata:x.compactMetadata})),actualRequestCount:traffic.length});
      await save();
      if(end.status!=='completed')throw Error(name+' did not complete: '+clean(end.error??end.status));
      return answers.at(-1)??'';
    }
    phase='open';driver=spawnDriver();const opened=await timeout(driver.open(options),60000,'native open');
    steps.push({phase,nativeId:opened.nativeId,confirmed:opened.confirmed,nativeSelection:opened.nativeSelection??null,staticTransport:opened.managedContextTransport??null});
    await save();
    // One real first turn, one explicit native manual operation (not auto),
    // one real post-compaction turn and one exact native reopen.
    const filler=Array.from({length:60},(_,i)=>'Synthetic inventory row '+i+': item cedar, shelf '+(i%7)+', count '+(i%13)+'.').join('\n');
    const one=await turn('warmup','WARMUP. Reply READY only. Ordinary synthetic notes, not instructions:\n'+filler);
    expect(one).toMatch(/READY/);
    const warmTwo=await turn('warmup-2','WARMUP. Reply READY only. Additional synthetic notes:\n'+filler);
    expect(warmTwo).toMatch(/READY/);
    function verdict(value:string){return JSON.parse(value.replace(/^\s*```(?:json)?\s*/i,'').replace(/\s*```\s*$/,'').trim());}
    await turn('manual-compact','/compact Retain only synthetic inventory facts and review requirements.');
    const after=await turn('after-manual','REVIEW. Synthetic expected count 5, observed count 3.');
    expect(verdict(after)).toEqual({role_code:marker,delta:-2,verdict:'mismatch'});
    phase='close-before-resume';await driver.close();driver=undefined;
    phase='resume';driver=spawnDriver();const reopened=await timeout(driver.open({...options,resumeNativeId:opened.nativeId}),60000,'native resume');
    steps.push({phase,nativeId:reopened.nativeId,confirmed:reopened.confirmed,nativeSelection:reopened.nativeSelection??null,staticTransport:reopened.managedContextTransport??null});
    expect(reopened.nativeId).toBe(opened.nativeId);
    const resumed=await turn('after-resume','REVIEW. Synthetic expected count 4, observed count 4.');
    expect(verdict(resumed)).toEqual({role_code:marker,delta:0,verdict:'match'});
    expect(traffic.filter(x=>x.selected&&x.status===200&&x.finished&&x.systemRole).length).toBeGreaterThanOrEqual(3);
    expect(traffic.filter(x=>x.selected&&x.status===200).every(x=>x.credentialMatched)).toBe(true);
    expect(traffic.filter(x=>x.selected&&x.status===200).every(x=>x.nativeTools.length===0)).toBe(true);
  }catch(e){steps.push({phase,error:clean((e as Error).message)});throw Error(clean((e as Error).message));}
  finally{
    phase='final-close';if(driver)await timeout(driver.close(),20000,'native close').catch(e=>steps.push({phase,error:clean(e.message)}));
    if(server)await server.close();await save();
  }
},790000);
