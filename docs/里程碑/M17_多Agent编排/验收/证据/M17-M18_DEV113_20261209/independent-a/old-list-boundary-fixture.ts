// Independent DEV113-A defensive regression. Synthetic private run only.
// The old legitimate, authorized bridge only initializes and lists metadata.
// No model, external service, tools/call, ticket copying or second claimant.
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/client';
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio';
import {expect,it,vi} from 'vitest';
import {MacProcessIdentityReader} from '../process-identity';
import {MacUnixPeerIdentityReader} from '../unix-peer-identity';
import {AgentBridgeProcesses} from '../agent-bridge-processes';
import {PrivateApplicationBroker} from '../private-broker';
import {ApplicationToolService} from '../tool-service';
import {RuntimeRegistry,validateRuntime} from '../runtime-registry';
import {runFixture} from './run-fixture';

it('DEV113 old authorized bridge: catalogue-only must not consume a business ticket or activity (expected boundary red on DEV112)',async()=>{
 const output=process.env.DEV113_SAFE_RESULT;
 if(!output||!output.startsWith('/private/tmp/wy113a.1Vn5n5/archive/'))throw Error('private review output required');
 const scratch=mkdtempSync('/tmp/wy-m10-peer-');
 const helper=join(scratch,'identity'),runtimeDir=join(scratch,'runtime');
 execFileSync('xcrun',['clang++','-std=c++17','-O2','-mmacosx-version-min=12.0',resolve('native/applications/process-identity.cc'),'-o',helper]);
 execFileSync(process.execPath,['scripts/applications/build-runtime.mjs',runtimeDir],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},stdio:'pipe',timeout:30000});
 const runtime=readFileSync(join(runtimeDir,'mcp-bridge.cjs'));
 const hash=validateRuntime({id:'applications',protocolMajor:1,bridgeEntry:'mcp-bridge.cjs',files:{'mcp-bridge.cjs':runtime}}).hash;
 // Static pin in checked-in resources/applications/definitions.mjs: actual build verified below.
 const existingPin='adc15d5422904ec27ee9216e702e8a05139f7a49085aca2774b29d6249ad7625';
 const processes=new MacProcessIdentityReader(helper),peers=new MacUnixPeerIdentityReader(helper);
 const f=await runFixture(processes,{application:true,runtime});
 const safe:any={scope:'authorized synthetic private bridge',actualModelCalls:0,actualToolsCallMessages:0,rawAccountOrTicketRead:false,
   runtime:{manifestHash:hash,cjsSha256:createHash('sha256').update(runtime).digest('hex'),existingPin,exactPin:hash===existingPin},phases:[],peerProof:null};
 let executor=0;
 let ancestorProof:readonly {pid:number,startedAt:string}[]=[];
 const client=new Client({name:'dev113-private-list-observation',version:'1.0.0'});
 const supervisor=new AgentBridgeProcesses(f.runs,{read:async socket=>{
   // Passive receipt of the unmodified real kernel proof; no PID/provider supplied.
   const proof=await peers.read(socket);
   if(proof){ancestorProof=proof.ancestors.map(a=>({pid:a.pid,startedAt:a.startedAt}));safe.peerProof={pid:proof.peer.pid,startedAt:proof.peer.startedAt,uidMatches:proof.uid===process.getuid?.(),
     sameEntry:realpathSync(proof.peer.executable)===realpathSync(process.execPath)};}
   return proof;
 }},processes,{pollMs:20});
 const tools=new ApplicationToolService(f.store,f.runs,{resolve:()=>({semantics:'read',retry:'never',authorize:()=>undefined,execute:async()=>{executor++;throw Error('catalogue must not perform tool effects');}})});
 const broker=new PrivateApplicationBroker(f.runs,tools,{attachPeer:(socket,runId,bridge)=>supervisor.attach(socket,runId,bridge)});
 let run:Awaited<ReturnType<typeof f.create>>|undefined;
 let ticket:Awaited<ReturnType<typeof broker.reserve>>|undefined;
 let transport:StdioClientTransport|undefined;
 let cliIdentity:{pid:number,startedAt:string}|null=null;
 let bridgeIdentity:{pid:number,startedAt:string}|null=null;
 let cleanupError='';
 const count=(table:'application_invocations'|'capability_run_activities',runId:string)=>
   (f.sqlite.prepare('SELECT count(*) AS n FROM '+table+' WHERE run_id=?').get(runId) as {n:number}).n;
 const capture=(stage:string)=>{
   if(!run||!ticket)throw Error('fixture not initialized');
   const row=f.sqlite.prepare("SELECT state,pid,process_started_at FROM capability_run_processes WHERE run_id=? AND process_id=? AND kind='bridge'").get(run.runId,ticket.bridge.processId) as {state:string,pid:number|null,process_started_at:string|null};
   const all=f.sqlite.prepare("SELECT state,count(*) n FROM capability_run_processes WHERE run_id=? AND kind='bridge' GROUP BY state").all(run.runId);
   const value={stage,runState:f.runs.get(run.runId).state,ticketExists:existsSync(ticket.bootstrapPath),authenticated:broker.hasAuthenticated(run.runId),bridgeRow:row,
     bridgeRows:all,activities:count('capability_run_activities',run.runId),invocations:count('application_invocations',run.runId),executorCalls:executor,supervisor:supervisor.status().map(x=>({state:x.state,pid:x.pid,startedAt:x.startedAt}))};
   safe.phases.push(value);return value;
 };
 try{
  expect(hash).toBe(existingPin);
  expect(new RuntimeRegistry(f.store).verify(hash,{id:'applications',protocolMajor:1}).contentHash).toBe(existingPin);
  await broker.start();run=await f.create();await run.prepare();
  f.setRevoke(()=>{broker.revokeRun(run!.runId);supervisor.revokeRun(run!.runId);});
  ticket=await broker.reserve(run,f.snapshot.mcp[0].serverName);
  const reserved=capture('reserved-before-issue');expect(reserved.ticketExists).toBe(false);expect(reserved.bridgeRow.state).toBe('reserved');
  await ticket.bridge.arm();ticket.issue();await run.cli.arm();
  const issued=capture('one-original-ticket-issued');expect(issued.ticketExists).toBe(true);expect(issued.bridgeRow.state).toBe('armed');expect(issued.activities).toBe(0);
  const entry=join(f.store.root,'runtime',hash,'mcp-bridge.cjs');
  transport=new StdioClientTransport({command:process.execPath,args:[resolve('src/main/core/applications/__tests__/fixtures/delegated-bridge-cli.cjs'),entry,ticket.bootstrapPath],env:{HOME:f.home,ELECTRON_RUN_AS_NODE:'1'},cwd:f.home,stderr:'pipe'});
  const connecting=client.connect(transport);void connecting.catch(()=>{});
  await vi.waitFor(()=>expect(transport!.pid).toBeGreaterThan(0),{timeout:5000});
  cliIdentity=processes.read(transport.pid!);expect(cliIdentity).not.toBeNull();await run.cli.attach(transport.pid!);await connecting;
  const initialized=capture('mcp-initialized-before-any-list');
  expect(initialized.ticketExists).toBe(false);expect(initialized.authenticated).toBe(true);expect(initialized.bridgeRow.state).toBe('active');
  expect(initialized.invocations).toBe(0);expect(initialized.activities).toBe(0);expect(initialized.bridgeRow.pid).not.toBe(cliIdentity!.pid);
  bridgeIdentity={pid:initialized.bridgeRow.pid!,startedAt:initialized.bridgeRow.process_started_at!};
  expect(processes.read(bridgeIdentity.pid)).toEqual(bridgeIdentity);
  expect(safe.peerProof).toMatchObject({pid:bridgeIdentity.pid,startedAt:bridgeIdentity.startedAt,uidMatches:true,sameEntry:true});
  safe.peerProof.ownedCliAncestorMatch=ancestorProof.some(a=>a.pid===cliIdentity!.pid&&a.startedAt===cliIdentity!.startedAt);
  expect(safe.peerProof.ownedCliAncestorMatch).toBe(true);
  expect(await broker.waitForAuthentication(run.runId,ticket.bridge.processId,new AbortController().signal)).toBe(true);
  safe.sameOriginalBusinessBridge=true;
  const listCounts:number[]=[];
  for(let i=0;i<3;i++)listCounts.push((await client.listTools()).tools.length);
  safe.listCounts=listCounts;
  const listed=capture('same-peer-three-catalogue-reads-zero-tool-calls');
  expect(listCounts).toEqual([2,2,2]);expect(listed.bridgeRow).toEqual(initialized.bridgeRow);
  expect(listed.activities).toBe(3);expect(listed.invocations).toBe(0);expect(executor).toBe(0);
  const intended={ticketIntactBeforeBusiness:true,noBusinessPeerBeforeActualTool:true,noBusinessActivityForCatalogue:true};
  const actual={ticketIntactBeforeBusiness:initialized.ticketExists,noBusinessPeerBeforeActualTool:!initialized.authenticated&&initialized.bridgeRow.state!=='active',noBusinessActivityForCatalogue:listed.activities===0};
  safe.boundary={intended,actual};
  // No further native input; normal MCP close. CLI and nested bridge must really exit.
  await client.close();
  await vi.waitFor(()=>expect(processes.state(cliIdentity!)).toBe('stopped'),{timeout:5000});
  await run.cli.exited();
  await vi.waitFor(()=>expect(processes.state(bridgeIdentity!)).toBe('stopped'),{timeout:5000});
  await vi.waitFor(()=>expect(supervisor.status()).toEqual([]),{timeout:5000});
  const closed=capture('after-real-owned-exits');
  expect(closed.runState).toBe('stopped');expect(closed.bridgeRow.state).toBe('exited');expect(closed.invocations).toBe(0);
  safe.normalLifecycleObserved=true;
  safe.final={cliStopped:processes.state(cliIdentity!)==='stopped',bridgeStopped:processes.state(bridgeIdentity!)==='stopped',
   quickCheck:f.sqlite.pragma('quick_check',{simple:true}),foreignKeyViolations:(f.sqlite.pragma('foreign_key_check') as unknown[]).length,
   executorCalls:executor,invocations:closed.invocations,activeActivities:(f.sqlite.prepare("SELECT count(*) n FROM capability_run_activities WHERE run_id=? AND state='active'").get(run.runId) as {n:number}).n};
 }finally{
  try{await client.close().catch(()=>{});await broker.close();await supervisor.dispose();}catch{cleanupError='cleanup-observation-failed';}
  safe.cleanupError=cleanupError;
  safe.closedIdentities={cli:cliIdentity&&{pid:cliIdentity.pid,state:processes.state(cliIdentity)},bridge:bridgeIdentity&&{pid:bridgeIdentity.pid,state:processes.state(bridgeIdentity)}};
  // Do not retain a ticket, database, synthetic config/home or real raw peer payload.
  writeFileSync(output,JSON.stringify(safe,null,2)+'\n',{mode:0o600});
  f.cleanup();rmSync(scratch,{recursive:true,force:true});
 }
 // Express the new desired defensive boundary only after observed old normal behavior and cleanup.
 expect(safe.boundary.actual).toEqual(safe.boundary.intended);
},30000);

