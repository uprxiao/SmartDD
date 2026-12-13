import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync,openSync,closeSync,writeFileSync,statSync,realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MacProcessIdentityReader } from '../process-identity';
import { runFixture } from './run-fixture';
let build: string, native: string, reader: MacProcessIdentityReader;
const children = new Set<ChildProcess>();
const child = async () => { const processChild = spawn(process.execPath,['-e','setInterval(() => {}, 10000)'],{ env: { ...process.env,ELECTRON_RUN_AS_NODE: '1' },stdio: 'ignore' }); children.add(processChild); processChild.once('exit',() => children.delete(processChild)); await once(processChild,'spawn'); return processChild; };
describe.skipIf(process.platform !== 'darwin')('kernel process identity and actual owned process lifecycles', () => {
  beforeAll(() => { build = mkdtempSync(join(tmpdir(),'willyou-m10-process-probe-')); native = join(build,'identity'); execFileSync('xcrun',['clang++','-std=c++17','-O2','-mmacosx-version-min=12.0',resolve('native/applications/process-identity.cc'),'-o',native]); const started=Date.now(),probe=JSON.parse(execFileSync(native,[String(process.pid)],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','pipe']}));expect(probe).toMatchObject({schema:1,state:'running',pid:process.pid});expect(probe.startedAt).toMatch(/^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/);console.log(JSON.stringify({kind:'fresh-native-test-precondition',elapsedMs:Date.now()-started})); reader = new MacProcessIdentityReader(native); });
  afterAll(() => rmSync(build,{ recursive: true,force: true }));
  afterEach(async () => { await Promise.all([...children].map(async p => { const done = once(p,'exit'); p.kill('SIGKILL'); await done; })); });
  it('reads actual microsecond start identity, distinguishes exit/reuse, and never treats approximate time as proof', async () => {
    const own = reader.read(process.pid)!; expect(own.pid).toBe(process.pid); expect(own.startedAt).toMatch(/^darwin-proc-v1:[0-9]+:[0-9]+$/); expect(reader.state(own)).toBe('running');
    const p = await child(), id = reader.read(p.pid!)!; expect(reader.state(id)).toBe('running'); expect(reader.state({ ...id,startedAt: 'darwin-proc-v1:1:1' })).toBe('stopped'); expect(reader.state({ ...id,startedAt: new Date().toISOString() })).toBe('unknown');
    const exited = once(p,'exit'); p.kill('SIGTERM'); await exited; expect(reader.state(id)).toBe('stopped'); expect(reader.state(own)).toBe('running');
  });
  it('returns unknown for invalid inputs, missing helper and unavailable identity', () => {
    expect(reader.read(-1)).toBeNull(); expect(reader.read(Number.NaN)).toBeNull(); expect(new MacProcessIdentityReader(join(build,'not-present')).state({ pid: process.pid,startedAt: 'darwin-proc-v1:1:1' })).toBe('unknown');
    expect(JSON.parse(execFileSync(native,['invalid'],{ encoding: 'utf8' }))).toEqual({ schema: 1,state: 'unknown' });
  });
  it('observes a bounded batch of exact known identities with the same state as individual probes', async () => {
    const own = reader.read(process.pid)!;
    const first = await child(), second = await child();
    const live = reader.read(first.pid!)!, ended = reader.read(second.pid!)!;
    const exit = once(second,'exit'); second.kill('SIGTERM'); await exit;
    const input = [own, live, ended, {...live,startedAt:'darwin-proc-v1:1:1'}, {...live,startedAt:'invalid'}, {pid:-1,startedAt:own.startedAt}];
    const expected = input.map(identity=>reader.state(identity));
    expect(expected).toEqual(['running','running','stopped','stopped','unknown','unknown']);
    expect(reader.states(input)).toEqual(expected);
    const result=JSON.parse(execFileSync(native,['--observe-owned-identities',String(live.pid),live.startedAt,String(ended.pid),ended.startedAt,String(live.pid),'darwin-proc-v1:1:1'],{encoding:'utf8',timeout:5000}));
    expect(result).toEqual({schema:6,state:'observed',entries:[{...live,state:'running'},{...ended,state:'stopped'},{...live,startedAt:'darwin-proc-v1:1:1',state:'stopped'}]});
    expect(JSON.parse(execFileSync(native,['--observe-owned-identities',String(live.pid),'invalid'],{encoding:'utf8'}))).toEqual({schema:6,state:'unknown'});
    expect(reader.states([])).toEqual([]);
    expect(new MacProcessIdentityReader(join(build,'not-present')).states([own,live])).toEqual(['unknown','unknown']);
    expect(reader.states(Array.from({length:70},()=>own))).toEqual(Array.from({length:70},()=> 'running'));
  });
  it('observes a child in a different process group under only the original live owner',async()=>{
    const root=spawn(process.execPath,['-e',`
      const {spawn}=require('node:child_process');
      const child=spawn('/bin/sleep',['5'],{detached:true,stdio:'ignore'});
      child.once('spawn',()=>process.stdout.write(String(child.pid)+'\\n'));
      process.stdin.on('end',()=>child.kill('SIGTERM'));
      process.stdin.resume();
      child.once('exit',()=>process.exit(0));
    `],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},detached:true,stdio:['pipe','pipe','ignore']});
    children.add(root);root.once('exit',()=>children.delete(root));
    const exited=once(root,'exit');
    try{
      const [line]=await once(root.stdout,'data'),childPid=Number(String(line).trim());
      const identity=reader.read(root.pid!)!,descendant=reader.read(childPid)!;
      expect(reader.ownedGroup(identity)?.processes).toEqual([identity]);
      expect(reader.ownedTree(identity)).toEqual([descendant]);
      expect(reader.ownedTree({...identity,startedAt:'darwin-proc-v1:1:1'})).toBeNull();
      root.stdin.end();
      await expect(exited).resolves.toEqual([0,null]);
      expect(reader.state(descendant)).toBe('stopped');
      expect(reader.ownedTree(identity)).toBeNull();
    }finally{root.stdin.end();await exited;}
  });
  it('returns only known held SQLite file identities and rejects a different birth or executable',()=>{
    const path=join(build,'state_5.sqlite'),other=join(build,'unrelated-public.txt');
    writeFileSync(path,'public metadata fixture');writeFileSync(other,'excluded public fixture');
    const fd=openSync(path,'r'),unrelated=openSync(other,'r');
    try{
      const own=reader.read(process.pid)!,image=realpathSync(process.execPath),file=statSync(path);
      const files=reader.sqliteFiles(own,image)!;
      expect(files).toContainEqual({path:realpathSync(path),dev:String(file.dev),ino:String(file.ino)});
      expect(files.some(item=>item.path===realpathSync(other))).toBe(false);
      expect(reader.sqliteFiles({...own,startedAt:'darwin-proc-v1:1:1'},image)).toBeNull();
      expect(reader.sqliteFiles(own,'/bin/ls')).toBeNull();
      const unknown=reader.nativeChild({...own,startedAt:'darwin-proc-v1:1:1'},image);expect(unknown).toBeNull();
      expect(reader.nativeChild(own,image)).toEqual({...own,root:own,executable:image});
    }finally{closeSync(fd);closeSync(unrelated);}
  });
  it('keeps leases until actual CLI and bridge child exit events, retaining an in-flight executor', async () => {
    const f = await runFixture(reader); let cli: ChildProcess | undefined, bridge: ChildProcess | undefined;
    try {
      const run = await f.create(); await run.prepare(); await run.cli.arm(); cli = await child(); await run.cli.attach(cli.pid!);
      const bridgeHandle = await run.reserveBridge(); await bridgeHandle.arm(); bridge = await child(); await bridgeHandle.attach(bridge.pid!);
      const cliExit = once(cli,'exit').then(() => run.cli.exited()), bridgeExit = once(bridge,'exit').then(() => bridgeHandle.exited());
      let complete!: () => void, started!: () => void; const ready = new Promise<void>(resolve => { started = resolve; });
      const activity = f.runs.withActivity(run.runId,async context => { expect(context.run.pid).toBe(cli!.pid); started(); await new Promise<void>(resolve => { complete = resolve; }); expect(context.signal.aborted).toBe(true); }); await ready;
      f.setRevoke(() => { cli!.kill('SIGTERM'); bridge!.kill('SIGTERM'); }); await run.stop(); await Promise.all([cliExit,bridgeExit]);
      expect(f.runs.get(run.runId).state).toBe('stopping'); expect(f.sqlite.prepare("SELECT state FROM capability_resource_leases WHERE owner_kind='run'").all()).toEqual([{ state: 'active' }]); complete(); await activity;
      await vi.waitFor(() => expect(f.runs.get(run.runId).state).toBe('stopped')); expect(f.sqlite.prepare("SELECT state FROM capability_resource_leases WHERE owner_kind='run'").all()).toEqual([{ state: 'released' }]); expect(reader.state(f.runs.host)).toBe('running');
    } finally { for (const p of [cli,bridge]) if (p && children.has(p)) { const done = once(p,'exit'); p.kill('SIGKILL'); await done; } f.cleanup(); }
  });
});
