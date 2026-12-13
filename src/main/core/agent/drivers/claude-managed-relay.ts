import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import * as http from 'node:http';
import * as https from 'node:https';
import {isIP,type AddressInfo} from 'node:net';
import {pipeline} from 'node:stream/promises';
import {DriverError} from '../driver';

const host='127.0.0.1';
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const canonical=(value:unknown)=>JSON.stringify(value,(_key,item)=>record(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item);

export interface ManagedClaudeProviderGuard{
  model:string;
  effort:string|null;
  /** Actual frozen plaintext is supplied by the trusted host and never
   * returned in diagnostics. */
  instructions:string;
  bridgeNames:readonly string[];
  exactTools?:readonly string[];
}
export function inspectManagedClaudeRequest(bytes:Buffer,guard:ManagedClaudeProviderGuard,generation=true){
  let value:unknown;
  try{value=JSON.parse(bytes.toString('utf8'));}catch{/* invalid shape below */}
  const body=record(value)?value:{};
  const model=typeof body.model==='string'?body.model:null;
  const effort=record(body.output_config)&&typeof body.output_config.effort==='string'?body.output_config.effort:null;
  const staticText=typeof body.system==='string'?[body.system]:Array.isArray(body.system)?
    body.system.flatMap(block=>record(block)&&block.type==='text'&&typeof block.text==='string'?[block.text]:[]):[];
  const roleExact=!!guard.instructions&&staticText.join('\n').includes(guard.instructions);
  const tools=Array.isArray(body.tools)?body.tools.map(tool=>record(tool)&&typeof tool.name==='string'?tool.name:null):body.tools===undefined?[]:[null];
  const bridge=(name:string)=>guard.bridgeNames.some(server=>name.startsWith(`mcp__${server}__`)&&name.length>`mcp__${server}__`.length);
  const expectedTools=guard.exactTools?.flatMap(tool=>guard.bridgeNames.map(server=>`mcp__${server}__${tool}`));
  const hostToolsOnly=tools.every(name=>typeof name==='string'&&bridge(name)&&(!expectedTools||expectedTools.includes(name)))&&new Set(tools).size===tools.length&&(!generation||!expectedTools||tools.length===expectedTools.length);
  const currentEntryPresent=!guard.bridgeNames.length||!generation||[...guard.bridgeNames].every(server=>
    ['wy_work_context','wy_work_input'].every(tool=>tools.includes(`mcp__${server}__${tool}`)));
  const modelMatches=model===guard.model,effortMatches=!generation||effort===guard.effort;
  const ready=!!record(value)&&modelMatches&&effortMatches&&roleExact&&hostToolsOnly&&currentEntryPresent;
  return {ready,model,effort,modelMatches,effortMatches,roleExact,hostToolsOnly,currentEntryPresent};
}

function withoutRedundantInitialEffort(messages: unknown[], outputConfig: unknown, effort: string) {
  if (messages.length !== 2 || !record(outputConfig) ||
    Object.keys(outputConfig).length !== 1 || outputConfig.effort !== effort) return null;
  const [user, note] = messages;
  if (!record(user) || user.role !== 'user' || typeof user.content !== 'string' || !user.content.trim() ||
    !record(note) || note.role !== 'system' || !Array.isArray(note.content) || note.content.length !== 1 ||
    Object.keys(note).length !== 3 || !record(note.output_config) ||
    canonical(note.output_config) !== canonical(outputConfig)) return null;
  const [content] = note.content;
  if (!record(content) || content.type !== 'text' || typeof content.text !== 'string' || !content.text.trim()) return null;

  const { output_config: _, ...noteWithoutEffort } = note;
  return [user, noteWithoutEffort];
}

/** Some compatible transports reject native system markers. An empty marker
 * can be omitted only if it carries no additional settings. On a guarded
 * initial generation, an identical effort field can be omitted from the
 * trailing system note while keeping the note and its cache metadata in place.
 * Historical nonempty messages and differing settings preserve their bytes. */
export function normalizeManagedClaudeRequest(bytes:Buffer,initialEffort?:string):{bytes:Buffer;removed:number}{
  let raw:unknown;
  try{raw=JSON.parse(bytes.toString('utf8'));}catch{return {bytes,removed:0};}
  if(!record(raw)||!Array.isArray(raw.messages)||
    !(typeof raw.system==='string'&&raw.system.trim()||Array.isArray(raw.system)&&raw.system.length))return {bytes,removed:0};
  if (initialEffort) {
    const initialMessages = withoutRedundantInitialEffort(raw.messages, raw.output_config, initialEffort);
    if (initialMessages) return { bytes: Buffer.from(JSON.stringify({ ...raw, messages: initialMessages }), 'utf8'), removed: 0 };
  }
  const messages=raw.messages.filter(message=>{
    if(!record(message)||message.role!=='system'||!Array.isArray(message.content)||message.content.length!==0||
      !Object.hasOwn(message,'role')||!Object.hasOwn(message,'content'))return true;
    const keys=Object.keys(message);
    if(keys.length===2)return false;
    if(keys.length!==3||!Object.hasOwn(message,'output_config')||!record(message.output_config)||!record(raw.output_config))return true;
    return canonical(message.output_config)!==canonical(raw.output_config);
  });
  const removed=raw.messages.length-messages.length;
  if(!removed||!messages.some(message=>record(message)&&message.role==='user'))return {bytes,removed:0};
  return {bytes:Buffer.from(JSON.stringify({...raw,messages}),'utf8'),removed};
}

const hop=['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade'];
function headers(input:http.IncomingHttpHeaders){
  const out={...input};
  for(const name of input.connection?.toLowerCase().split(',')??[])delete out[name.trim()];
  for(const name of hop)delete out[name];
  return out;
}

/** Private per-run transport for an explicitly configured managed Claude
 * API provider. No login session or user config is accessed, only the
 * credential already bound to this launch. Never retries or redirects. */
export async function startManagedClaudeRelay(endpoint:string,env:NodeJS.ProcessEnv,guard?:ManagedClaudeProviderGuard){
  const base=new URL(endpoint);
  if(!['http:','https:'].includes(base.protocol)||base.username||base.password||base.hash)
    throw new DriverError('REJECTED','受管 Claude 供应商地址无效');
  const key=env.ANTHROPIC_API_KEY,token=env.ANTHROPIC_AUTH_TOKEN;
  if(!key&&!token)throw new DriverError('REJECTED','受管 Claude 缺少原供应商凭据');
  const local=base.hostname==='localhost'||base.hostname==='[::1]'||isIP(base.hostname)===4&&base.hostname.startsWith('127.');
  const agentOptions={keepAlive:true,proxyEnv:local?{}:{HTTP_PROXY:env.HTTP_PROXY||env.http_proxy,HTTPS_PROXY:env.HTTPS_PROXY||env.https_proxy,NO_PROXY:env.NO_PROXY||env.no_proxy}};
  const transport=base.protocol==='https:'?https:http,agent=new transport.Agent(agentOptions);
  const prefix=base.pathname.replace(/\/$/,''),route='/'+randomUUID();
  type GenerationFailure={sequence:number;kind:'http-response';status:number}|{sequence:number;kind:'connection-error';status:null};
  let diagnostics={forwarded:0,removedEmptySystemMessages:0,rejected:0,lastStatus:null as number|null,
    requestGuardRejected:0,lastRequest:null as ReturnType<typeof inspectManagedClaudeRequest>|null,
    generationForwarded:0,lastGenerationStatus:null as number|null,lastGenerationRequest:null as ReturnType<typeof inspectManagedClaudeRequest>|null,
    firstGenerationFailure:null as GenerationFailure|null};
  const noteGenerationFailure=(failure:GenerationFailure)=>{
    if(!diagnostics.firstGenerationFailure||failure.sequence<diagnostics.firstGenerationFailure.sequence)
      diagnostics.firstGenerationFailure=failure;
  };
  const server=http.createServer((req,res)=>{void (async()=>{
    const incoming=new URL(req.url??'/',`http://${host}`),path=incoming.pathname.slice(route.length);
    if(!incoming.pathname.startsWith(route+'/')||req.method!=='POST'||!['/v1/messages','/v1/messages/count_tokens'].includes(path)){
      diagnostics.rejected++;res.writeHead(404).end();return;
    }
    const a=req.headers.authorization,k=req.headers['x-api-key'];
    if((a!==undefined&&(!token||a!=='Bearer '+token))||(k!==undefined&&(!key||k!==key))||(a===undefined&&k===undefined)){
      diagnostics.rejected++;res.writeHead(401,{'content-type':'application/json'}).end(JSON.stringify({error:{type:'authentication_error',message:'WillYou: configured Claude credential did not match the native request'}}));return;
    }
    if(req.headers['content-encoding']&&req.headers['content-encoding']!=='identity'){
      diagnostics.rejected++;res.writeHead(415).end();return;
    }
    const chunks:Buffer[]=[];let length=0;
    for await(const chunk of req){
      const bytes=Buffer.from(chunk);length+=bytes.length;
      if(length>64*1024*1024){diagnostics.rejected++;res.writeHead(413).end();return;}
      chunks.push(bytes);
    }
    const original=Buffer.concat(chunks);
    const generation=path==='/v1/messages';
    if(guard){
      diagnostics.lastRequest=inspectManagedClaudeRequest(original,guard,generation);
      if(!diagnostics.lastRequest.ready){
        diagnostics.rejected++;diagnostics.requestGuardRejected++;
        res.writeHead(403,{'content-type':'application/json'}).end(JSON.stringify({error:{type:'permission_error',message:'WillYou: managed Claude native model, role, effort or host tool scope did not match the qualified request'}}));
        return;
      }
    }
    const normalized=normalizeManagedClaudeRequest(original,generation?guard?.effort??undefined:undefined);
    const target=new URL(base);target.pathname=prefix+path;
    for(const name of incoming.searchParams.keys())target.searchParams.delete(name);
    for(const [name,value] of incoming.searchParams)target.searchParams.append(name,value);
    const outgoing=headers(req.headers);delete outgoing.host;outgoing['content-length']=String(normalized.bytes.length);
    diagnostics.forwarded++;diagnostics.removedEmptySystemMessages+=normalized.removed;diagnostics.lastStatus=null;
    const sequence=diagnostics.forwarded;
    const generationSequence=generation?++diagnostics.generationForwarded:0;
    if(generation){diagnostics.lastGenerationRequest=diagnostics.lastRequest;diagnostics.lastGenerationStatus=null;}
    const upstream=transport.request(target,{method:'POST',headers:outgoing,agent},response=>{
      if(diagnostics.forwarded===sequence)diagnostics.lastStatus=response.statusCode??502;
      if(generation&&diagnostics.generationForwarded===generationSequence)diagnostics.lastGenerationStatus=response.statusCode??502;
      if(generation&&response.statusCode!==200){
        if(typeof response.statusCode==='number'&&Number.isInteger(response.statusCode)&&response.statusCode>=100&&response.statusCode<=599)
          noteGenerationFailure({sequence:generationSequence,kind:'http-response',status:response.statusCode});
        else noteGenerationFailure({sequence:generationSequence,kind:'connection-error',status:null});
      }
      const responseHeaders=headers(response.headers);
      if(response.statusCode&&response.statusCode>=300&&response.statusCode<400)delete responseHeaders.location;
      res.writeHead(response.statusCode??502,responseHeaders).flushHeaders();
      void pipeline(response,res).catch(()=>{response.destroy();res.destroy();});
    });
    upstream.once('error',()=>{
      if(diagnostics.forwarded===sequence)diagnostics.lastStatus=502;
      if(generation&&diagnostics.generationForwarded===generationSequence)diagnostics.lastGenerationStatus=502;
      if(generation)noteGenerationFailure({sequence:generationSequence,kind:'connection-error',status:null});
      if(!res.headersSent)res.writeHead(502).end('Claude service connection failed');else res.destroy();
    });
    req.once('error',()=>upstream.destroy());
    res.once('close',()=>{if(!res.writableFinished)upstream.destroy();});
    upstream.end(normalized.bytes);
  })().catch(()=>{if(!res.headersSent)res.writeHead(502).end('Claude service connection failed');else res.destroy();});});
  const close=()=>{server.close();server.closeAllConnections();agent.destroy();};
  try{
    server.listen(0,host);await once(server,'listening');server.unref();
    return {endpoint:`http://${host}:${(server.address() as AddressInfo).port}${route}`,close,diagnostics:()=>({...diagnostics})};
  }catch(error){close();throw error;}
}
