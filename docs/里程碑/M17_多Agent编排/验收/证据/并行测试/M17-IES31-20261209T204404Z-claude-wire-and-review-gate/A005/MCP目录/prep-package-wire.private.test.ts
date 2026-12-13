import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { expect, it, vi } from 'vitest';
import { PrivateApplicationBroker } from '../private-broker';
import { MacProcessIdentityReader } from '../process-identity';
import { runFixture } from './run-fixture';
import { boundedJson, BRIDGE_LIMITS } from '@shared/application-bridge';

it('A005 packaged CJS exposes exactly the production prepare host catalog over SDK stdio and a locally authenticated broker', async () => {
 const root = process.env.A005_SCHEMA_ROOT!, resources = process.env.A005_PACKAGE_RESOURCES!;
 const bundleRoot = join(resources, 'capability-bundles');
 const index = JSON.parse(readFileSync(join(bundleRoot, 'index.json'), 'utf8'));
 const row = index.runtimes.find((r: {id: string}) => r.id === 'applications');
 const bundle = readFileSync(join(bundleRoot,row.path,row.bridgeEntry));
 const sha256 = createHash('sha256').update(bundle).digest('hex');
 const reader = new MacProcessIdentityReader(join(resources,'native','willyou-process-identity'));
 const fixture = await runFixture(reader,{ application: true,runtime: bundle });
 const authoritative = JSON.parse(readFileSync(join(root,'prep-production-host-tools.json'),'utf8'));
 const expected = JSON.parse(readFileSync(join(root,'prep-mcp-expected-tools-list.json'),'utf8'));
 const transmitted = {tools:authoritative.tools,unavailable:[]};
 const client = new Client({ name: 'willyou-prep-schema-observer',version: '1.0.0' });
 let cli: ChildProcess | undefined, broker: PrivateApplicationBroker | undefined;
 let listCalls = 0, toolCalls = 0;
 try {
   expect(boundedJson(transmitted)).toBe(true);
   const run = await fixture.create();
   await run.prepare(); await run.cli.arm();
   cli = spawn(process.execPath,['-e','setInterval(() => {}, 10000)'],{ cwd:fixture.home,env:{ HOME:fixture.home,ELECTRON_RUN_AS_NODE:'1' },stdio:'ignore' });
   await once(cli,'spawn'); await run.cli.attach(cli.pid!);
   broker = new PrivateApplicationBroker(fixture.runs,{
     list: async receivedRunId => {
       expect(receivedRunId).toBe(run.runId);
       listCalls++;
       return transmitted;
     },
     call: async () => { toolCalls++; throw new Error('schema capture must never execute tools'); },
     clearMemory: () => undefined,
   });
   await broker.start();
   const endpoint = broker.endpoint;
   const prepared = await broker.prepare(run,fixture.snapshot.mcp[0].serverName);
   await prepared.bridge.arm();
   const bridgeEntry = join(fixture.store.root,'runtime',fixture.snapshot.packages[0].runtimeHash,'mcp-bridge.cjs');
   expect(readFileSync(bridgeEntry)).toEqual(bundle);
   const transport = new StdioClientTransport({ command:process.execPath,args:[bridgeEntry,'--bootstrap',prepared.bootstrapPath],
     cwd:fixture.home,env:{ HOME:fixture.home,ELECTRON_RUN_AS_NODE:'1' },stderr:'pipe' });
   const authenticated = broker.waitForAuthentication(run.runId,prepared.bridge.processId,AbortSignal.timeout(8000));
   await client.connect(transport);
   await prepared.bridge.attach(transport.pid!);
   const actual = await client.listTools();
   expect(await authenticated).toBe(true);
   expect(actual).toEqual(expected);
   expect(actual.tools).toHaveLength(28);
   expect(listCalls).toBe(1); expect(toolCalls).toBe(0);
   expect(existsSync(prepared.bootstrapPath)).toBe(false);
   const cliPid = cli.pid!, bridgePid = transport.pid!;
   const childIdentity = reader.read(bridgePid)!;
   expect(reader.state(childIdentity)).toBe('running');
   await client.close();
   await vi.waitFor(() => expect(reader.state(childIdentity)).toBe('stopped'));
   await prepared.bridge.exited();
   const cliExit = once(cli,'exit');
   cli.kill('SIGTERM');
   const [cliCode,cliSignal] = await cliExit;
   await run.cli.exited();
   expect(fixture.runs.get(run.runId).state).toBe('stopped');
   await broker.close();
   expect(existsSync(endpoint)).toBe(false);
   writeFileSync(join(root,'prep-mcp-packaged-tools-list.json'),JSON.stringify(actual,null,2)+'\n',{mode:0o600});
   writeFileSync(join(root,'prep-package-wire-observation.json'),JSON.stringify({sha256,runtimeHash:row.hash,toolCount:actual.tools.length,
     upstreamSnapshotActorPhase:authoritative.rolePhase,protocolContext:'independent private transport; host payload from genuine preparation actor fixture',
     listCalls,toolCalls,externalRequests:0,runnerPid:process.pid,bridgePid,cliPid,cliCode,cliSignal,
     brokerSocketRemoved:true,ticketConsumed:true,processesStopped:true,brokerPayloadBytes:Buffer.byteLength(JSON.stringify(transmitted)),
     mcpPayloadBytes:Buffer.byteLength(JSON.stringify(actual)),limits:BRIDGE_LIMITS},null,2)+'\n',{mode:0o600});
 } finally {
   await client.close().catch(() => undefined);
   if(cli && cli.exitCode===null && cli.signalCode===null){const done=once(cli,'exit');cli.kill('SIGTERM');await done;}
   await broker?.close();
   fixture.cleanup();
 }
},20000);
