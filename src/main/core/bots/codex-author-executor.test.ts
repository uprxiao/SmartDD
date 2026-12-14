import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {PassThrough} from 'node:stream';
import WebSocket from 'ws';
import {afterEach,expect,it,vi} from 'vitest';
import type {NativeGitAuthorExecutor} from '../agent/driver';
import type {NativeGitAuthorEffectGate} from './native-git-registration';
import {openCodexAuthorExecutor} from './codex-author-executor';

const checkout='/private/fixture/checkout',threadId='original-native-thread',turnId='original-native-turn';
const openLeases:NativeGitAuthorExecutor[]=[];
afterEach(()=>openLeases.splice(0).forEach(lease=>lease.revoke()));

async function fixture(outerSandbox?:true){
  const input=new PassThrough(),output=new PassThrough();
  type Frame={id?:number;method?:string;params?:Record<string,unknown>;result?:Record<string,unknown>;error?:{code:number}};
  const writes:Frame[]=[];
  input.on('data',(bytes:Buffer)=>writes.push(JSON.parse(bytes.toString())));
  const observe=vi.fn(),assertCurrent=vi.fn();
  const beginEffect=vi.fn<NativeGitAuthorEffectGate>(()=>({observe,assertCurrent}));
  const worker={input,output,outerSandbox,assertCurrent:vi.fn(),canRead:vi.fn((path:string)=>path===checkout+'/allowed.md'),revoke:vi.fn(()=>input.end())};
  const lease=await openCodexAuthorExecutor({worker,checkout,threadId,beginEffect});openLeases.push(lease);
  const connect=async(token=lease.token)=>{
    const client=new WebSocket(lease.url,{headers:{Authorization:'Bearer '+token}});
    await once(client,'open');return client;
  };
  const fromWorker=(frame:Frame)=>output.write(JSON.stringify(frame)+'\n');
  const open=async()=>{
    const socket=await connect();
    const send=(frame:Frame)=>{const rx=once(socket,'message').then(([data])=>JSON.parse(data.toString()) as Frame);socket.send(JSON.stringify(frame));return rx;};
    const waiting=send({id:1,method:'initialize',params:{clientName:'codex-environment',resumeSessionId:null}});
    const reply={id:1,result:{sessionId:'stdio-worker',environmentInfo:{executorVersion:'0.173.0'}}};
    await vi.waitFor(()=>expect(writes).toHaveLength(1));fromWorker(reply);
    expect(await waiting).toEqual(reply);
    socket.send(JSON.stringify({method:'initialized',params:{}}));
    await expect(lease.ready).resolves.toBe(true);
    const incoming:Frame[]=[];socket.on('message',data=>incoming.push(JSON.parse(data.toString())));
    return {socket,send,incoming};
  };
  return {lease,worker,writes,fromWorker,beginEffect,observe,assertCurrent,connect,open};
}
const file={id:2,method:'fs/writeFile',params:{path:'file:///private/fixture/checkout/allowed.md',dataBase64:'eA=='}};
const fileBytes={digest:createHash('sha256').update('x').digest('hex'),bytes:1};
const start={id:3,method:'process/start',params:{cwd:'file:///private/fixture/checkout',processId:'original-process',
  argv:['/bin/sh','-c','printf test'],metadata:{threadId,toolCallId:'original-tool'},env:{},envPolicy:{set:{}},tty:false,pipeStdin:false}};

it('keeps an authenticated but unfinished executor unavailable for an author turn',async()=>{
  const f=await fixture();
  const peer=await f.connect();
  expect(()=>f.lease.activate({threadId,turnId})).toThrow();
  let readiness: boolean | undefined;
  void f.lease.ready.then(value=>{readiness=value;});
  await new Promise<void>(resolve=>setImmediate(resolve));
  expect(readiness).toBeUndefined();
  f.lease.revoke();
  await expect(f.lease.ready).resolves.toBe(false);
  expect(f.worker.revoke).toHaveBeenCalledOnce();
  expect(f.beginEffect).not.toHaveBeenCalled();
  peer.terminate();
});

it('requires one authenticated active turn and records the exact original file request before forwarding',async()=>{
  const f=await fixture();
  await expect(f.connect('other token')).rejects.toThrow();
  const {send}=await f.open();
  await expect(f.connect()).rejects.toThrow();
  expect((await send(file)).error?.code).toBe(-32001);
  expect(f.beginEffect).not.toHaveBeenCalled();
  expect(()=>f.lease.activate({threadId:'wrong-thread',turnId})).toThrow();
  f.lease.activate({threadId,turnId});
  expect((await send({id:4,method:'fs/readFile',params:{path:'file:///private/fixture/checkout/secret.md'}})).error?.code).toBe(-32001);
  expect((await send({id:5,method:'fs/copy',params:{}})).error?.code).toBe(-32001);
  const metadata=send({id:6,method:'fs/getMetadataBatch',params:{paths:[file.params.path,'file:///private/fixture/.git']}});
  await vi.waitFor(()=>expect(f.writes.find(message=>message.id===6)?.params).toEqual({paths:[file.params.path]}));
  f.fromWorker({id:6,result:{results:[{Ok:{size:1}}]}});
  expect(await metadata).toMatchObject({result:{results:[{Ok:{size:1}},{Err:{code:-32004}}]}});
  f.beginEffect.mockImplementationOnce(()=>{throw Error('original read missing');});
  expect((await send(file)).error?.code).toBe(-32001);
  const journal=f.writes.length;
  f.assertCurrent.mockImplementationOnce(()=>expect(f.writes).toHaveLength(journal));
  const issue=send(file);
  await vi.waitFor(()=>expect(f.writes).toHaveLength(journal+1));
  expect(f.beginEffect).toHaveBeenLastCalledWith(turnId,{operationId:2,method:'fs/writeFile',target:checkout+'/allowed.md',
    requestDigest:createHash('sha256').update(JSON.stringify(file)).digest('hex'),writeBytes:fileBytes});
  f.fromWorker({id:2,result:{}});
  expect(await issue).toEqual({id:2,result:{}});
  expect(f.observe).toHaveBeenCalledExactlyOnceWith({result:'native-terminal',observationDigest:expect.stringMatching(/^[a-f0-9]{64}$/)});
});

it('requires actual command exit and close, and keeps the original process available for terminal cleanup',async()=>{
  const f=await fixture(),{send,incoming}=await f.open();
  f.lease.activate({threadId,turnId});
  expect((await send({...start,params:{...start.params,metadata:{...start.params.metadata,threadId:'another-thread'}}})).error?.code).toBe(-32001);
  expect((await send({...start,params:{...start.params,env:{PRIVATE_VALUE:'synthetic-unused'}}})).error?.code).toBe(-32001);
  const issue=send(start);
  await vi.waitFor(()=>expect(f.writes.some(frame=>frame.id===3)).toBe(true));
  f.fromWorker({id:3,result:{processId:'original-process'}});await issue;
  f.fromWorker({method:'process/exited',params:{processId:'original-process',seq:1,exitCode:7}});
  await vi.waitFor(()=>expect(incoming.some(frame=>frame.method==='process/exited')).toBe(true));
  expect(f.observe).not.toHaveBeenCalled();
  f.fromWorker({method:'process/closed',params:{processId:'original-process',seq:2}});
  await vi.waitFor(()=>expect(f.observe).toHaveBeenCalledExactlyOnceWith({result:'native-terminal',observationDigest:expect.any(String)}));
  await vi.waitFor(()=>expect(incoming.some(frame=>frame.method==='process/closed')).toBe(true));
  const cleanup=send({id:4,method:'process/terminate',params:{processId:'original-process'}});
  await vi.waitFor(()=>expect(f.writes.some(frame=>frame.id===4)).toBe(true));
  f.fromWorker({id:4,result:{running:false}});
  expect(await cleanup).toEqual({id:4,result:{running:false}});
  f.lease.revoke();expect(f.observe).toHaveBeenCalledTimes(1);
});

it('binds the original and forwarded bytes when the owner enforces the outer OS sandbox',async()=>{
  const f=await fixture(true),{send}=await f.open();
  f.lease.activate({threadId,turnId});
  const original={...file,params:{...file.params,sandbox:{policy:'fixture inner sandbox'}}};
  const issued=send(original);
  const forwarded={...original,params:{...original.params,sandbox:null}};
  await vi.waitFor(()=>expect(f.writes.at(-1)).toEqual(forwarded));
  const hash=(frame:unknown)=>createHash('sha256').update(JSON.stringify(frame)).digest('hex');
  expect(f.beginEffect).toHaveBeenCalledExactlyOnceWith(turnId,{operationId:file.id,method:'fs/writeFile',target:checkout+'/allowed.md',
    requestDigest:hash(original),workerRequestDigest:hash(forwarded),writeBytes:fileBytes});
  f.fromWorker({id:file.id,result:{}});
  expect(await issued).toEqual({id:file.id,result:{}});
});

it.each(['withdraw-on-receipt','worker-disconnect'] as const)('withdraws the connection and preserves the in-flight effect on %s',async(kind)=>{
  const f=await fixture(),{socket}=await f.open();
  f.lease.activate({threadId,turnId});
  const closed=once(socket,'close');
  if(kind==='withdraw-on-receipt')f.assertCurrent.mockImplementationOnce(()=>{throw Error('generation withdrawn');});
  socket.send(JSON.stringify(file));
  if(kind==='worker-disconnect'){
    await vi.waitFor(()=>expect(f.writes.some(frame=>frame.id===2)).toBe(true));
    f.worker.output.end();
  }
  await closed;
  expect(f.writes.some(frame=>frame.id===2)).toBe(kind==='worker-disconnect');
  expect(f.observe).toHaveBeenCalledExactlyOnceWith({result:'unknown',observationDigest:expect.any(String)});
  expect(f.worker.revoke).toHaveBeenCalledTimes(1);
  expect(()=>f.lease.assertCurrent()).toThrow();
  await expect(f.connect()).rejects.toThrow();
});
