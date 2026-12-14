import {spawn,execFileSync,type ChildProcess} from 'node:child_process';
import {once} from 'node:events';
import {createServer,connect,type Socket} from 'node:net';
import {realpathSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {ApplicationError} from '@shared/applications';
import {Client} from '@modelcontextprotocol/client';
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio';
import {afterAll,beforeAll,describe,it,expect,vi} from 'vitest';
import {MacProcessIdentityReader} from '../process-identity';
import {MacUnixPeerIdentityReader,type UnixPeerIdentityReader} from '../unix-peer-identity';
import {AgentBridgeProcesses} from '../agent-bridge-processes';
import {PrivateApplicationBroker} from '../private-broker';
import {ApplicationToolService} from '../tool-service';
import {runFixture} from './run-fixture';
let build:string,helper:string,runtime:Buffer,processes:MacProcessIdentityReader,peers:MacUnixPeerIdentityReader;
const childExit=async(child:ChildProcess|undefined)=>{if(child&&child.exitCode===null&&child.signalCode===null){const done=once(child,'exit');child.kill('SIGKILL');await done;}};
const sdkClose=async(client:Client)=>{await client.close().catch(()=>{});};
async function channel(){const path=join(build,'peer-'+Date.now()+'-'+Math.random()+'.sock');const server=createServer();server.listen(path);await once(server,'listening');const accepted=once(server,'connection') as Promise<[Socket]>,client=connect(path);client.on('error',()=>{});await once(client,'connect');const[socket]=await accepted;socket.on('error',()=>{});return{client,socket,close:async()=>{client.destroy();socket.destroy();await new Promise<void>(done=>server.close(()=>done()));}};}
function tools(f:Awaited<ReturnType<typeof runFixture>>){return new ApplicationToolService(f.store,f.runs,{resolve:()=>({semantics:'read',retry:'never',authorize:()=>{},execute:async(context,args,operation)=>({value:String(args.value),packageHash:operation.packageHash,projectId:context.run.projectId,taskId:context.run.taskId,operationId:operation.operationId})})});}
const bridgeRow=(f:Awaited<ReturnType<typeof runFixture>>,id:string)=>f.sqlite.prepare('SELECT state,pid,process_started_at FROM capability_run_processes WHERE process_id=?').get(id) as {state:string;pid:number|null;process_started_at:string|null};
describe.skipIf(process.platform!=='darwin')('kernel Unix peer provenance and Agent-delegated immutable bridge lifetimes',()=>{
 beforeAll(()=>{build=mkdtempSync('/tmp/wy-m10-peer-');helper=join(build,'identity');execFileSync('xcrun',['clang++','-std=c++17','-O2','-mmacosx-version-min=12.0',resolve('native/applications/process-identity.cc'),'-o',helper]);execFileSync(process.execPath,['scripts/applications/build-runtime.mjs',join(build,'runtime')],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},stdio:'pipe',timeout:30000});runtime=readFileSync(join(build,'runtime/mcp-bridge.cjs'));processes=new MacProcessIdentityReader(helper);peers=new MacUnixPeerIdentityReader(helper);});
 afterAll(()=>rmSync(build,{recursive:true,force:true}));
 it('derives the real peer PID/start/image and coherent ancestors from the owned socket without consuming its stream',async()=>{
  const c=await channel();try{const proof=(await peers.read(c.socket))!;expect(proof).toMatchObject({state:'running',uid:process.getuid!(),peer:{pid:process.pid,startedAt:processes.read(process.pid)!.startedAt}});expect(proof.ancestors[0]).toMatchObject({pid:process.pid,ppid:process.ppid});expect(realpathSync(proof.peer.executable)).toBe(realpathSync(process.execPath));const data=once(c.socket,'data');c.client.write('private stream after kernel probe');expect((await data)[0].toString()).toBe('private stream after kernel probe');expect((await peers.read(c.socket))?.peer.pid).toBe(process.pid);}finally{await c.close();}
 });
 it('fails closed for a missing helper,closed socket or inherited non-socket fd without affecting the owned socket',async()=>{
  const c=await channel();try{expect(await new MacUnixPeerIdentityReader(join(build,'absent')).read(c.socket)).toBeNull();expect((await peers.read(c.socket))?.peer.pid).toBe(process.pid);expect(JSON.parse(execFileSync(helper,['--peer-fd','3'],{stdio:['ignore','pipe','ignore','ignore']}).toString())).toEqual({schema:2,state:'unknown'});c.socket.destroy();expect(await peers.read(c.socket)).toBeNull();}finally{await c.close();}
 });
 it('automatically binds a real child bridge during CLI handoff and calls the original CJS tool without a caller PID receipt',async()=>{
  const signalled:number[]=[];const f=await runFixture(processes,{application:true,runtime}),client=new Client({name:'private-delegated-bridge',version:'1.0.0'}),supervisor=new AgentBridgeProcesses(f.runs,peers,processes,{pollMs:20,signal:id=>signalled.push(id.pid)}),broker=new PrivateApplicationBroker(f.runs,tools(f),{attachPeer:(socket,runId,bridge)=>supervisor.attach(socket,runId,bridge)});let transport:StdioClientTransport|undefined;
  try{await broker.start();const run=await f.create();await run.prepare();const prepared=await broker.prepare(run,f.snapshot.mcp[0].serverName);await prepared.bridge.arm();await run.cli.arm();const entry=join(f.store.root,'runtime',f.snapshot.packages[0].runtimeHash,'mcp-bridge.cjs');transport=new StdioClientTransport({command:process.execPath,args:[resolve('src/main/core/applications/__tests__/fixtures/delegated-bridge-cli.cjs'),entry,prepared.bootstrapPath],env:{HOME:f.home,ELECTRON_RUN_AS_NODE:'1'},cwd:f.home,stderr:'pipe'});const connecting=client.connect(transport);void connecting.catch(()=>{});await vi.waitFor(()=>expect(transport!.pid).toBeGreaterThan(0));await run.cli.attach(transport.pid!);await connecting;
   const row=bridgeRow(f,prepared.bridge.processId);expect(row.state).toBe('active');expect(row.pid).not.toBe(transport.pid);expect(processes.read(row.pid!)!.startedAt).toBe(row.process_started_at);expect(supervisor.status()).toMatchObject([{runId:run.runId,processId:prepared.bridge.processId,pid:row.pid,state:'active'}]);expect((await client.listTools()).tools).toHaveLength(2);expect(await client.callTool({name:'smartdd_zentao_query_v1',arguments:{value:'actual delegated process'}})).toMatchObject({structuredContent:{value:'actual delegated process',projectId:'p1',taskId:f.snapshot.taskId,packageHash:f.application!.packageHash}});
   supervisor.revokeBridge('foreign-run',prepared.bridge.processId);supervisor.revokeBridge(run.runId,'foreign-bridge');expect(signalled).toEqual([]);supervisor.revokeBridge(run.runId,prepared.bridge.processId);expect(signalled).toEqual([row.pid]);
   const cliId=processes.read(transport.pid!)!;await sdkClose(client);await vi.waitFor(()=>expect(processes.state(cliId)).toBe('stopped'));await run.cli.exited();await vi.waitFor(()=>expect(bridgeRow(f,prepared.bridge.processId).state).toBe('exited'));expect(supervisor.status()).toEqual([]);expect(f.runs.get(run.runId).state).toBe('stopped');
  }finally{await sdkClose(client);await broker.close();await supervisor.dispose();f.cleanup();}
 },15000);
 it('rejects a genuine Electron peer outside the selected CLI ancestry and never claims or signals it',async()=>{
  const f=await runFixture(processes,{application:true,runtime}),client=new Client({name:'private-wrong-parent',version:'1.0.0'}),signalled:number[]=[],supervisor=new AgentBridgeProcesses(f.runs,peers,processes,{pollMs:20,signal:id=>signalled.push(id.pid)}),broker=new PrivateApplicationBroker(f.runs,tools(f),{attachPeer:(socket,runId,bridge)=>supervisor.attach(socket,runId,bridge)});let cli:ChildProcess|undefined;
  try{await broker.start();const run=await f.create();await run.prepare();await run.cli.arm();cli=spawn(process.execPath,['-e','setInterval(()=>{},10000)'],{env:{HOME:f.home,ELECTRON_RUN_AS_NODE:'1'},stdio:'ignore'});await once(cli,'spawn');await run.cli.attach(cli.pid!);const prepared=await broker.prepare(run,f.snapshot.mcp[0].serverName);await prepared.bridge.arm();const transport=new StdioClientTransport({command:process.execPath,args:[join(f.store.root,'runtime',f.snapshot.packages[0].runtimeHash,'mcp-bridge.cjs'),'--bootstrap',prepared.bootstrapPath],env:{HOME:f.home,ELECTRON_RUN_AS_NODE:'1'},stderr:'pipe'});await expect(client.connect(transport)).rejects.toBeDefined();expect(bridgeRow(f,prepared.bridge.processId)).toEqual({state:'armed',pid:null,process_started_at:null});expect(supervisor.status()).toEqual([]);supervisor.revokeRun(run.runId);expect(signalled).toEqual([]);
  }finally{await sdkClose(client);await childExit(cli);await broker.close();await supervisor.dispose();f.cleanup();}
 },10000);
 it('issues separate one-use tickets to real discovery and runtime bridge children of the same CLI',async()=>{
  const f=await runFixture(processes,{application:true,runtime}),supervisor=new AgentBridgeProcesses(f.runs,peers,processes,{pollMs:20});
  const claims:string[]=[];
  const broker=new PrivateApplicationBroker(f.runs,tools(f),{
    provisionPeer:(socket,runId,reserve)=>supervisor.provision(socket,runId,reserve),
    attachPeer:(socket,runId,bridge)=>supervisor.attach(socket,runId,bridge),
    authenticated:async(_runId,bridgeId)=>{claims.push(bridgeId);},
    rejectedReplacement:(runId,bridgeId)=>supervisor.revokeBridge(runId,bridgeId),
  });
  const parent=String.raw`
    const {spawn}=require('node:child_process'),{createInterface}=require('node:readline');
    const children=new Map();
    process.on('disconnect',()=>{for(const child of children.values())child.stdin.end();});
    process.on('message',message=>{
      let child=children.get(message.phase);
      if(!child){
        child=spawn(process.execPath,process.argv.slice(1),{stdio:['pipe','pipe','inherit']});
        children.set(message.phase,child);
        createInterface({input:child.stdout}).on('line',line=>process.send?.({phase:message.phase,data:JSON.parse(line)}));
      }
      if(message.stop)child.stdin.end();
      else child.stdin.write(JSON.stringify(message.data)+'\n');
    });
  `;
  let cli:ChildProcess|undefined;
  try{
   await broker.start();const run=await f.create();await run.prepare();await run.cli.arm();
   const launch=broker.reserveCodexHost(run,f.snapshot.mcp[0].serverName,()=>{});
   cli=spawn(process.execPath,['-e',parent,launch.launcherPath,launch.bootstrapPath],
     {env:{HOME:f.home,ELECTRON_RUN_AS_NODE:'1'},stdio:['ignore','ignore','pipe','ipc']});
   cli.stderr?.resume();await once(cli,'spawn');await run.cli.attach(cli.pid!);launch.issue();
   const outside=spawn(process.execPath,[launch.launcherPath,launch.bootstrapPath],{env:{HOME:f.home,ELECTRON_RUN_AS_NODE:'1'},stdio:'ignore'});
   expect(await once(outside,'exit')).toEqual([1,null]);expect(supervisor.status()).toEqual([]);
   expect(f.sqlite.prepare('SELECT method,error_code,run_id,bridge_id FROM capability_broker_denials').all())
     .toEqual([{method:'exchange',error_code:'SCOPE_DENIED',run_id:null,bridge_id:null}]);
   let serial=0;
   async function request(phase:string,method:string,params?:object){
     const id=++serial,child=cli!;
     const reply=new Promise<unknown>((resolve,reject)=>{
       const timeout=setTimeout(()=>{child.off('message',match);reject(Error('MCP fixture timed out'));},5000);
       function match(message:unknown){
         const received=message as {phase:string;data:{id:number}};
         if(received.phase===phase&&received.data.id===id){clearTimeout(timeout);child.off('message',match);resolve(received.data);}
       }
       child.on('message',match);child.send!({phase,data:{jsonrpc:'2.0',id,method,params}});
     });
     return reply;
   }
   for(const phase of ['discovery','runtime']){
     expect(await request(phase,'initialize',{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:phase,version:'1'}})).toMatchObject({result:{serverInfo:{name:'WillYou applications'}}});
     cli.send!({phase,data:{jsonrpc:'2.0',method:'notifications/initialized'}});
     expect(await request(phase,'tools/list')).toMatchObject({result:{tools:expect.arrayContaining([expect.objectContaining({name:'smartdd_zentao_query_v1'})])}});
     if(phase==='discovery'){
       cli.send!({phase,stop:true});await vi.waitFor(()=>expect(supervisor.status()).toEqual([]));
     }else expect(await request(phase,'tools/call',{name:'smartdd_zentao_query_v1',arguments:{value:'private runtime input'}})).toMatchObject({result:{structuredContent:{value:'private runtime input',taskId:f.snapshot.taskId}}});
   }
   expect(new Set(claims).size).toBe(2);
   expect(claims.every(id=>bridgeRow(f,id).pid!==null)).toBe(true);
   expect(bridgeRow(f,claims[0]).state).toBe('exited');
   const nativeIdentity=processes.read(cli.pid!)!;
   expect(broker.hasAuthenticated(run.runId)).toBe(true);
   await broker.close();
   expect(broker.hasAuthenticated(run.runId)).toBe(false);
   // Leave the native parent and its MCP pipes open while the lost bridge retires.
   await vi.waitFor(()=>expect(bridgeRow(f,claims[1]).state).toBe('exited'));
   expect(processes.state(nativeIdentity)).toBe('running');
   const runtimeExit=once(cli,'exit');cli.disconnect();await runtimeExit;
   await run.cli.exited();
   expect(f.runs.get(run.runId).state).toBe('stopped');
  }finally{await childExit(cli);await broker.close();await supervisor.dispose();f.cleanup();}
 },15000);
 it.each(['missing','image','birth'] as const)('rejects %s peer proof before process attachment or signalling',async fault=>{
  const f=await runFixture(processes,{application:true,runtime}),client=new Client({name:'private-peer-proof-negative',version:'1.0.0'}),signals:number[]=[],failures:string[]=[];let cliPid:number|null=null;const proofReader:UnixPeerIdentityReader={read:async socket=>{const proof=await peers.read(socket);if(!proof||fault==='missing')return null;return fault==='image'?{...proof,peer:{...proof.peer,executable:'/usr/bin/false'}}:{...proof,ancestors:proof.ancestors.map(item=>item.pid===cliPid?{...item,startedAt:'darwin-proc-v1:1:1'}:item)};}},supervisor=new AgentBridgeProcesses(f.runs,proofReader,processes,{pollMs:20,signal:id=>signals.push(id.pid)}),broker=new PrivateApplicationBroker(f.runs,tools(f),{attachPeer:async(socket,runId,bridge)=>{try{await supervisor.attach(socket,runId,bridge);}catch(error){if(error instanceof ApplicationError)failures.push(error.code);throw error;}}});
  try{await broker.start();const run=await f.create();await run.prepare();await run.cli.arm();const prepared=await broker.prepare(run,f.snapshot.mcp[0].serverName);await prepared.bridge.arm();const transport=new StdioClientTransport({command:process.execPath,args:[resolve('src/main/core/applications/__tests__/fixtures/delegated-bridge-cli.cjs'),join(f.store.root,'runtime',f.snapshot.packages[0].runtimeHash,'mcp-bridge.cjs'),prepared.bootstrapPath],env:{HOME:f.home,ELECTRON_RUN_AS_NODE:'1'},stderr:'pipe'}),connecting=client.connect(transport);void connecting.catch(()=>{});await vi.waitFor(()=>expect(transport.pid).toBeGreaterThan(0));cliPid=transport.pid!;await run.cli.attach(cliPid);await expect(connecting).rejects.toBeDefined();expect(failures).toEqual([fault==='missing'?'RESOURCE_RECOVERY_REQUIRED':'SCOPE_DENIED']);expect(bridgeRow(f,prepared.bridge.processId)).toEqual({state:'armed',pid:null,process_started_at:null});expect(supervisor.status()).toEqual([]);supervisor.revokeRun(run.runId);expect(signals).toEqual([]);
  }finally{await sdkClose(client);await broker.close();await supervisor.dispose();f.cleanup();}
 },10000);
 it('joins disposal to the actual pending identity query without granting credentials after closure',async()=>{
  const f=await runFixture(processes,{application:true,runtime}),client=new Client({name:'private-peer-close-race',version:'1.0.0'});let entered!:()=>void,release!:()=>void;const ready=new Promise<void>(done=>entered=done),gate=new Promise<void>(done=>release=done),supervisor=new AgentBridgeProcesses(f.runs,{read:async socket=>{const proof=await peers.read(socket);entered();await gate;return proof;}},processes,{pollMs:20}),broker=new PrivateApplicationBroker(f.runs,tools(f),{attachPeer:(socket,runId,bridge)=>supervisor.attach(socket,runId,bridge)});
  try{await broker.start();const run=await f.create();await run.prepare();await run.cli.arm();const prepared=await broker.prepare(run,f.snapshot.mcp[0].serverName);await prepared.bridge.arm();const transport=new StdioClientTransport({command:process.execPath,args:[resolve('src/main/core/applications/__tests__/fixtures/delegated-bridge-cli.cjs'),join(f.store.root,'runtime',f.snapshot.packages[0].runtimeHash,'mcp-bridge.cjs'),prepared.bootstrapPath],env:{HOME:f.home,ELECTRON_RUN_AS_NODE:'1'},stderr:'pipe'}),connecting=client.connect(transport);void connecting.catch(()=>{});await vi.waitFor(()=>expect(transport.pid).toBeGreaterThan(0));await run.cli.attach(transport.pid!);await ready;const closing=supervisor.dispose();expect(supervisor.dispose()).toBe(closing);let closed=false;void closing.then(()=>closed=true);await Promise.resolve();expect(closed).toBe(false);release();await closing;await expect(connecting).rejects.toBeDefined();expect(bridgeRow(f,prepared.bridge.processId)).toMatchObject({state:'exited'});expect(bridgeRow(f,prepared.bridge.processId).pid).toBeGreaterThan(0);expect(supervisor.status()).toEqual([]);
  }finally{release();await sdkClose(client);await broker.close();await supervisor.dispose();f.cleanup();}
 },10000);
 it('does not treat a socket disconnect as exit and retains leases while a proved child is still alive or its identity is unknown',async()=>{
  const f=await runFixture(processes,{application:true,runtime}),client=new Client({name:'private-held-bridge',version:'1.0.0'}),unknown=new Set<number>(),state=(id:{pid:number;startedAt:string})=>unknown.has(id.pid)?'unknown' as const:processes.state(id),batchQueries=vi.fn((identities:readonly {pid:number;startedAt:string}[])=>identities.map(state)),reads={read:(pid:number)=>processes.read(pid),state,states:batchQueries},supervisor=new AgentBridgeProcesses(f.runs,peers,reads,{pollMs:20,signal:()=>{}}),broker=new PrivateApplicationBroker(f.runs,tools(f),{attachPeer:(socket,runId,bridge)=>supervisor.attach(socket,runId,bridge)});let bridgePid:number|undefined;
  try{await broker.start();const run=await f.create();await run.prepare();await run.cli.arm();const prepared=await broker.prepare(run,f.snapshot.mcp[0].serverName);await prepared.bridge.arm();const transport=new StdioClientTransport({command:process.execPath,args:[resolve('src/main/core/applications/__tests__/fixtures/delegated-bridge-cli.cjs'),join(f.store.root,'runtime',f.snapshot.packages[0].runtimeHash,'mcp-bridge.cjs'),prepared.bootstrapPath],env:{HOME:f.home,ELECTRON_RUN_AS_NODE:'1'},stderr:'pipe'}),connecting=client.connect(transport);void connecting.catch(()=>{});await vi.waitFor(()=>expect(transport.pid).toBeGreaterThan(0));await run.cli.attach(transport.pid!);await connecting;bridgePid=bridgeRow(f,prepared.bridge.processId).pid!;broker.revokeRun(run.runId);await supervisor.poll();expect(bridgeRow(f,prepared.bridge.processId).state).toBe('active');expect(batchQueries).toHaveBeenCalledWith([{pid:bridgePid,startedAt:bridgeRow(f,prepared.bridge.processId).process_started_at}]);unknown.add(bridgePid);await supervisor.poll();expect(supervisor.status()).toMatchObject([{state:'unknown'}]);expect(bridgeRow(f,prepared.bridge.processId).state).toBe('active');unknown.clear();process.kill(bridgePid,'SIGTERM');await vi.waitFor(()=>expect(processes.state({pid:bridgePid!,startedAt:bridgeRow(f,prepared.bridge.processId).process_started_at!})).toBe('stopped'));await supervisor.poll();expect(bridgeRow(f,prepared.bridge.processId).state).toBe('exited');await run.cli.exited();expect(f.runs.get(run.runId).state).toBe('stopped');
  }finally{unknown.clear();if(bridgePid){const id=processes.read(bridgePid);if(id)process.kill(id.pid,'SIGKILL');}await sdkClose(client);await broker.close();await supervisor.dispose();f.cleanup();}
 },15000);
});
