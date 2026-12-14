import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {createServer} from 'node:http';
import type {Readable,Writable} from 'node:stream';
import {fileURLToPath,pathToFileURL} from 'node:url';
import WebSocket,{WebSocketServer} from 'ws';
import {codexManagedMcpCatalogVersion} from '../agent/codex-managed-mcp-catalog';
import type {NativeGitAuthorExecutor} from '../agent/driver';
import type {NativeGitAuthorEffectGate} from './native-git-registration';

type Message=Record<string,unknown>;
type RequestId=string|number;
type Effect=ReturnType<NativeGitAuthorEffectGate>;
type ProcessEffect={effect:Effect;accepted:boolean;exit?:Buffer;closed?:Buffer;exitSeq?:number};
type Pending={method:string;effect?:Effect;processId?:string;metadataVisibility?:boolean[]};
export interface CodexAuthorWorker {
  readonly input:Writable;
  readonly output:Readable;
  /** Host-attested outer OS policy. Stacked seatbelt profiles fail to start. */
  readonly outerSandbox?:true;
  readonly drained?:Promise<boolean>;
  assertCurrent():void;
  canRead(path:string,metadata:boolean):boolean;
  /** Synchronously withdraw the worker's input. The owner retains its drain. */
  revoke():void;
}

const limit=4*1024*1024;
const maxPending=64;
const maxCompletedProcesses=1024;
const digest=(data:Buffer)=>createHash('sha256').update(data).digest('hex');
const object=(value:unknown):value is Message=>!!value&&typeof value==='object'&&!Array.isArray(value);
const has=(message:Message,key:string)=>Object.hasOwn(message,key);
const id=(value:unknown):value is RequestId=>typeof value==='string'?value.length>0&&value.length<=160:Number.isSafeInteger(value)&&Number(value)>=0;
const processId=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=256&&!value.includes('\0');
const unreadable=()=>Error('原独立执行器协议不可核');
const decoder=new TextDecoder('utf-8',{fatal:true});
function decode(bytes:Buffer){
  if(!bytes.length||bytes.length>limit||bytes.includes(10)||bytes.includes(13))throw unreadable();
  const value:unknown=JSON.parse(decoder.decode(bytes));
  if(!object(value)||has(value,'jsonrpc')&&value.jsonrpc!=='2.0')throw unreadable();
  return value;
}
function physicalUri(input:unknown){
  if(typeof input!=='string'||!input.startsWith('file:///')||input.length>12_288)throw unreadable();
  const path=fileURLToPath(input);
  if(pathToFileURL(path).href!==input.replace(/%[0-9a-f]{2}/gi,escape=>escape.toUpperCase()))throw unreadable();
  return path;
}
const readMethods=new Set(['fs/getMetadata','fs/getMetadataBatch','fs/readFile','fs/readDirectory','fs/canonicalize','environmentConfig/read']);
const engineEnv=new Set(['LANG','LC_ALL','LC_CTYPE','TERM','COLORTERM','NO_COLOR','CODEX_CI','CODEX_THREAD_ID','CODEX_TOOL_CALL_ID',
  'CODEX_SESSION_ID','CODEX_PERMISSION_PROFILE','CODEX_SANDBOX_NETWORK_DISABLED','CODEX_VERSION',
  'CODEX_APPLY_PATCH_PRESERVE_LINE_ENDINGS','GIT_PAGER','PAGER','GH_PAGER']);
const approvedEnvironment=(params:Message)=>object(params.env)&&Object.keys(params.env).every(key=>engineEnv.has(key))&&
  object(params.envPolicy)&&object(params.envPolicy.set)&&!Object.keys(params.envPolicy.set).length&&
  !params.managedNetwork&&params.enforceManagedNetwork!==true&&params.arg0==null;
const hiddenMetadata={code:-32004,message:'Path is outside the available executor filesystem'};

/** A single authenticated app-server connection to an already confined worker.
 * Only this owner has the stdio pipe. A WebSocket reply cannot grant a new
 * action, and an interrupted or incomplete worker exchange stays unknown. */
export async function openCodexAuthorExecutor(input:{worker:CodexAuthorWorker;threadId:string;checkout:string;beginEffect:NativeGitAuthorEffectGate}):Promise<NativeGitAuthorExecutor>{
  const token=randomBytes(32).toString('base64url'),expected=Buffer.from('Bearer '+token);
  const http=createServer((_req,res)=>{res.writeHead(404);res.end();});
  const ws=new WebSocketServer({noServer:true,maxPayload:limit,perMessageDeflate:false});
  const pending=new Map<RequestId,Pending>(),processes=new Map<string,ProcessEffect>();
  const completed=new Set<string>();
  let revoked=false,accepted=false,initialized=false,initializing=false,nativeTurnId:string|undefined,peer:WebSocket|undefined;
  let partial=Buffer.alloc(0),readinessTimer:ReturnType<typeof setTimeout>|undefined;
  let settleReadiness!:(ready:boolean)=>void;
  const ready=new Promise<boolean>(resolve=>{settleReadiness=resolve;});
  const uncertain=Buffer.from('native-executor-result-unverified');
  const observe=(effect:Effect,result:'native-terminal'|'unknown',bytes:Buffer)=>effect.observe({result,observationDigest:digest(bytes)});
  const revoke=()=>{
    if(revoked)return;
    revoked=true;nativeTurnId=undefined;clearTimeout(readinessTimer);settleReadiness(false);
    peer?.terminate();http.close();ws.close();
    const uncertainEffects=new Set([...pending.values()].flatMap(call=>call.effect?[call.effect]:[]));
    for(const process of processes.values())uncertainEffects.add(process.effect);
    pending.clear();processes.clear();
    try{input.worker.revoke();}catch{/* The worker owner retains the drain. */}
    for(const effect of uncertainEffects)try{observe(effect,'unknown',uncertain);}catch{/* Its pre-send receipt remains unresolved. */}
  };
  const forward=(data:Buffer)=>{
    if(revoked||input.worker.input.destroyed||input.worker.input.writableEnded||input.worker.input.writableLength+data.length>limit)throw unreadable();
    input.worker.assertCurrent();
    input.worker.input.write(Buffer.concat([data,Buffer.from('\n')]));
  };
  const send=(data:Buffer)=>{
    if(peer?.readyState!==WebSocket.OPEN||peer.bufferedAmount+data.length>limit)throw unreadable();
    peer.send(data,{binary:false},error=>{if(error)revoke();});
  };
  const deny=(requestId:RequestId)=>send(Buffer.from(JSON.stringify({id:requestId,error:{code:-32001,message:'当前作者动作未获原宿主许可'}})));
  const metadataResponse=(requestId:RequestId,visibility:boolean[],results:unknown[])=>{
    let index=0;
    const merged=visibility.map(visible=>visible?results[index++]:{Err:hiddenMetadata});
    if(index!==results.length)throw unreadable();
    send(Buffer.from(JSON.stringify({id:requestId,result:{results:merged}})));
  };
  const finishProcess=(key:string,process:ProcessEffect)=>{
    if(process.accepted&&process.exit&&process.closed){
      observe(process.effect,'native-terminal',Buffer.concat([process.exit,Buffer.from('\n'),process.closed]));
      processes.delete(key);completed.add(key);
    }
  };
  const receive=(data:Buffer)=>{
    const message=decode(data);
    if(typeof message.method!=='string'||!object(message.params))throw unreadable();
    const {params,method}=message;
    if(method==='initialized'&&!has(message,'id')){
      if(initialized||!initializing||pending.size)throw unreadable();
      forward(data);
      initialized=true;
      clearTimeout(readinessTimer);
      settleReadiness(true);
      return;
    }
    if(!id(message.id)||pending.has(message.id)||pending.size>=maxPending)throw unreadable();
    const requestId=message.id;
    if(method==='initialize'){
      if(initializing||params.resumeSessionId!=null)throw unreadable();
      initializing=true;
    }else if(!initialized)throw unreadable();
    const call:Pending={method};
    const projected=method!=='initialize'&&input.worker.outerSandbox&&has(params,'sandbox')
      ?{...params,sandbox:null}:params;
    let forwardedBytes=projected===params?data:Buffer.from(JSON.stringify({...message,params:projected}));
    if(method==='fs/writeFile'||method==='process/start'){
      if(!nativeTurnId){deny(requestId);return;}
      let target:string;
      let writeBytes:Parameters<NativeGitAuthorEffectGate>[1]['writeBytes'];
      try{
        target=physicalUri(method==='fs/writeFile'?params.path:params.cwd);
        if(method==='fs/writeFile'){
          if(typeof params.dataBase64!=='string')throw unreadable();
          const bytes=Buffer.from(params.dataBase64,'base64');
          if(bytes.toString('base64')===params.dataBase64)writeBytes={digest:digest(bytes),bytes:bytes.length};
        }else{
          if(!processId(params.processId)||processes.has(params.processId)||completed.has(params.processId)||completed.size>=maxCompletedProcesses||processes.size>=maxPending||
            !object(params.metadata)||params.metadata.threadId!==input.threadId||!processId(params.metadata.toolCallId)||!approvedEnvironment(params)||
            !Array.isArray(params.argv)||!params.argv.length||!params.argv.every(value=>typeof value==='string'&&!value.includes('\0'))||
            params.tty!==false||params.pipeStdin!==false)throw unreadable();
          call.processId=params.processId;
        }
        input.worker.assertCurrent();
        call.effect=input.beginEffect(nativeTurnId,{operationId:requestId,method,target,requestDigest:digest(data),
          ...(forwardedBytes!==data?{workerRequestDigest:digest(forwardedBytes)}:{}),...(writeBytes?{writeBytes}:{})});
      }catch{deny(requestId);return;}
      if(call.processId)processes.set(call.processId,{effect:call.effect,accepted:false});
      pending.set(requestId,call);
      // Persisted immediately above. Check the exact authorization again after
      // any synchronous receipt observers and before writing a single byte.
      call.effect.assertCurrent();forward(forwardedBytes);return;
    }
    if(method==='process/read'||method==='process/terminate'){
      if(!processId(params.processId)||!processes.has(params.processId)&&!completed.has(params.processId)){deny(requestId);return;}
    }else if(method!=='initialize'){
      try{
        if(!readMethods.has(method))throw unreadable();
        if(method==='environmentConfig/read'){
          if(physicalUri(params.cwd)!==input.checkout||JSON.stringify(params.configPaths)!=='[["mcp_servers"]]'||
            JSON.stringify(params.requirementsPaths)!=='[["mcp_servers"]]')throw unreadable();
        }else{
          const metadata=method==='fs/getMetadata'||method==='fs/getMetadataBatch';
          const candidates=method==='fs/getMetadataBatch'?params.paths:[params.path];
          if(!Array.isArray(candidates)||!candidates.length||candidates.length>512)throw unreadable();
          const visibility=candidates.map(candidate=>input.worker.canRead(physicalUri(candidate),metadata));
          if(visibility.includes(false)){
            // Git discovery uses negative metadata to walk ancestors. Hide
            // denied paths without querying the worker for their existence.
            if(method==='fs/getMetadata'){
              send(Buffer.from(JSON.stringify({id:requestId,error:hiddenMetadata})));return;
            }
            if(method!=='fs/getMetadataBatch')throw unreadable();
            const visible=candidates.filter((_candidate,index)=>visibility[index]);
            if(!visible.length){metadataResponse(requestId,visibility,[]);return;}
            call.metadataVisibility=visibility;
            forwardedBytes=Buffer.from(JSON.stringify({...message,params:{...projected,paths:visible}}));
          }
        }
      }catch{deny(requestId);return;}
    }
    pending.set(requestId,call);forward(forwardedBytes);
  };
  const reply=(data:Buffer)=>{
    const message=decode(data);
    if(has(message,'id')){
      if(!id(message.id)||has(message,'method')||has(message,'result')===has(message,'error'))throw unreadable();
      const call=pending.get(message.id);if(!call)throw unreadable();
      if(call.method==='initialize'&&(!object(message.result)||typeof message.result.sessionId!=='string'||
        !object(message.result.environmentInfo)||message.result.environmentInfo.executorVersion!==codexManagedMcpCatalogVersion))throw unreadable();
      if(call.effect){
        if(call.processId){
          const process=processes.get(call.processId);
          if(!process||!object(message.result)||message.result.processId!==call.processId)throw unreadable();
          process.accepted=true;finishProcess(call.processId,process);
        }else observe(call.effect,has(message,'result')?'native-terminal':'unknown',data);
      }
      if(call.metadataVisibility&&has(message,'result')){
        if(!object(message.result)||!Array.isArray(message.result.results))throw unreadable();
        pending.delete(message.id);metadataResponse(message.id,call.metadataVisibility,message.result.results);return;
      }
      pending.delete(message.id);send(data);return;
    }
    if(!object(message.params)||!processId(message.params.processId))throw unreadable();
    const key=message.params.processId,process=processes.get(key),seq=message.params.seq;
    if(!process||typeof seq!=='number'||!Number.isSafeInteger(seq)||seq<1)throw unreadable();
    if(message.method==='process/exited'){
      if(process.exit||!Number.isSafeInteger(message.params.exitCode))throw unreadable();
      process.exit=data;process.exitSeq=seq;
    }else if(message.method==='process/closed'){
      if(process.closed||process.exitSeq===undefined||seq<=process.exitSeq)throw unreadable();
      process.closed=data;finishProcess(key,process);
    }else if(message.method!=='process/output'||process.closed)throw unreadable();
    send(data);
  };
  input.worker.output.on('data',(chunk:Buffer)=>{
    if(revoked)return;
    try{
      for(let start=0;start<chunk.length;){
        const newline=chunk.indexOf(10,start),end=newline<0?chunk.length:newline;
        if(partial.length+end-start>limit)throw unreadable();
        const part=Buffer.concat([partial,chunk.subarray(start,end)]);
        if(newline<0){partial=part;break;}
        partial=Buffer.alloc(0);reply(part);if(revoked)return;start=newline+1;
      }
    }catch{revoke();}
  });
  input.worker.output.once('end',revoke).once('error',revoke);
  input.worker.input.once('error',revoke);
  http.on('upgrade',(request,socket,head)=>{
    const supplied=Buffer.from(request.headers.authorization??'');
    if(revoked||accepted||request.url!=='/'||request.socket.remoteAddress!=='127.0.0.1'||supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){
      socket.destroy();return;
    }
    try{
      ws.handleUpgrade(request,socket,head,client=>{
        accepted=true;
        peer=client;client.once('error',revoke).once('close',revoke);
        client.on('message',(payload,binary)=>{
          if(revoked)return;
          try{if(binary||!Buffer.isBuffer(payload))throw unreadable();receive(payload);}catch{revoke();}
        });
      });
    }catch{socket.destroy();}
  });
  http.on('error',revoke);
  let port:number;
  try{
    await new Promise<void>((resolve,reject)=>{
      const failed=()=>reject(unreadable());
      http.once('error',failed).once('close',failed).listen(0,'127.0.0.1',()=>{
        http.off('error',failed).off('close',failed);resolve();
      });
    });
    if(revoked)throw unreadable();
    const address=http.address();if(!address||typeof address==='string')throw unreadable();port=address.port;
    input.worker.assertCurrent();
    readinessTimer=setTimeout(revoke,15_000);readinessTimer.unref();
  }catch(error){http.close();revoke();throw error;}
  return {url:'ws://127.0.0.1:'+port,token,ready,revoke,drained:input.worker.drained,
    assertCurrent:()=>{if(revoked)throw unreadable();input.worker.assertCurrent();},
    activate:native=>{
      if(revoked||!initialized||nativeTurnId||native.threadId!==input.threadId||!native.turnId)throw unreadable();
      input.worker.assertCurrent();nativeTurnId=native.turnId;
    }};
}
