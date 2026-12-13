import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { expect, it, vi } from 'vitest';
import * as schema from '../../../db/schema';
import { runBundledMigrations } from '../../../db/migrations';
import { SecretsStore } from '../../../secrets';
import { AgentStore } from '../../agent/agent-store';
import { ManagedContextController, compileManagedContext, describeManagedTransport, type ManagedContextCapability, type ManagedContextIdentity } from '../../agent/managed-context';
import { AiProfileService } from '../../ai/ai-profile-service';
import { BotHostTools } from '../../bots/host-tools';
import { BotProjectSnapshotInputs } from '../../bots/project-snapshot-inputs';
import { CapabilityService } from '../../capabilities/capability-service';
import { ProjectService } from '../../projects/project-service';
import { AgentSupportService } from '../agent-support-service';
import { ApplicationService } from '../application-service';
import { digest } from '../manifest';
import { ResourceStore } from '../resource-store';
import { ManagedTaskCapabilities } from '../task-capability-launcher';
import { FixtureProcessReader } from './run-fixture';

const toolNames = ['wy_work_context', 'wy_work_input'] as const;
const controlledVersion = '0.173.0';
const processBirth = (pid: number) => 'darwin-proc-v1:823:' + pid;
const bodies = {
  'approved-a.md': Buffer.from('x'.repeat(32766) + '冻结的原材料 A\r\n中😀\n'),
  'approved-b.md': Buffer.from('冻结的原材料 B Ω\r\n'),
  'foreign-attempt.md': Buffer.from('只有另一个尝试能取此原件。\n'),
  'never-approved.md': Buffer.from('没有进入任何授予范围。\n'),
};
const files = {
  first: ['approved-a.md', 'approved-b.md'],
  second: ['foreign-attempt.md'],
} satisfies Record<string, (keyof typeof bodies)[]>;

function privateGit(cwd: string, home: string, ...args: string[]) {
  return execFileSync('/usr/bin/git', ['--no-optional-locks', '-c', 'core.hooksPath=/dev/null', '-c', 'protocol.allow=never', '-C', cwd, ...args], {
    encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: '/usr/bin:/bin', HOME: home, LANG: 'C', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
      GIT_TERMINAL_PROMPT: '0', GIT_ALLOW_PROTOCOL: '', GIT_NO_REPLACE_OBJECTS: '1',
      GIT_AUTHOR_NAME: 'Synthetic fixture', GIT_AUTHOR_EMAIL: 'local@example.invalid',
      GIT_COMMITTER_NAME: 'Synthetic fixture', GIT_COMMITTER_EMAIL: 'local@example.invalid' },
  }).trim();
}

function liveness(pid: number) {
  try { process.kill(pid, 0); return 'addressable'; }
  catch (error) { return (error as NodeJS.ErrnoException).code; }
}

type InputFacts = { ref: string; digest: string; mime: string; required: boolean; fullReadRequired: boolean };
type ContextFacts = { ref: string; digest: string; markdown: string; contextReceiptId: string; inputs: InputFacts[] };
type Page = { ref: string; digest: string; offset: number; nextOffset: number | null; totalBytes: number; base64: string; text: string; mode: string; receiptId: string; contextReceiptId: string };

export async function readApprovedMcpBytes(client: Client, expected: { ref: string; digest: string; bytes: Buffer }[]) {
  const catalog = await client.listTools({}, { timeout: 5000 });
  expect(catalog.tools.map(tool => tool.name)).toEqual(expect.arrayContaining(toolNames));
  const initial = await client.callTool({ name: 'wy_work_context', arguments: {} }, undefined, { timeout: 5000 });
  expect(initial.isError).not.toBe(true);
  const context = initial.structuredContent as ContextFacts;
  expect(context.digest).toBe(digest(context.markdown));
  const found = expected.map(item => context.inputs.find(input => input.ref === item.ref));
  expect(found.map(input => input?.digest)).toEqual(expected.map(input => input.digest));
  const outcomes = [];
  for (const input of expected) {
    const pages: Omit<Page, 'base64' | 'text'>[] = [], bytes: Buffer[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      expect(pages.length).toBeLessThan(100);
      const call = await client.callTool({ name: 'wy_work_input', arguments: { ref: input.ref, offset } }, undefined, { timeout: 5000 });
      expect(call.isError).not.toBe(true);
      const page = call.structuredContent as Page;
      expect(page).toMatchObject({ ref: input.ref, digest: input.digest, offset, totalBytes: input.bytes.length, contextReceiptId: context.contextReceiptId });
      const { base64, text, ...metadata } = page;
      const decoded = Buffer.from(base64, 'base64');
      expect(Buffer.from(text, 'utf8')).toEqual(decoded);
      expect(decoded).toEqual(input.bytes.subarray(offset, offset + decoded.length));
      expect(page.nextOffset).toBe(page.mode === 'full-read' ? null : offset + decoded.length);
      bytes.push(decoded);
      pages.push(metadata);
      offset = page.nextOffset;
    }
    const actual = Buffer.concat(bytes);
    expect(actual).toEqual(input.bytes);
    expect(digest(actual)).toBe(input.digest);
    outcomes.push({ ref: input.ref, digest: input.digest, bytes: actual.length, pages });
  }
  return { context: { ref: context.ref, digest: context.digest, receiptId: context.contextReceiptId, refs: context.inputs.map(input => input.ref) }, catalog: catalog.tools.map(tool => tool.name), outcomes };
}

it('A027 A103 real private MCP transport delivers approved Git bytes and denies another attempt reference', async () => {
  const root = realpathSync(process.env.WILLYOU_A027_MCP_ROOT!);
  expect(root).toMatch(/^\/private\/tmp\/willyou-a027-mcp-bridge\.[A-Za-z0-9]+$/);
  const data = join(root, 'run'), home = join(data, 'home'), cwd = join(data, 'project'), stateRoot = join(home, '.codex');
  mkdirSync(data, { mode: 0o700 });
  for (const path of [home, cwd, stateRoot]) mkdirSync(path, { mode: 0o700 });
  for (const [name, bytes] of Object.entries(bodies)) writeFileSync(join(cwd, name), bytes, { flag: 'wx' });
  const git = (...args: string[]) => privateGit(cwd, home, ...args);
  git('init', '--initial-branch=fixture');
  git('add', '--', ...Object.keys(bodies));
  git('commit', '-m', 'Freeze controlled input sources');
  git('repack', '-a', '-d');
  const before = { head: git('rev-parse', 'HEAD'), tree: git('rev-parse', 'HEAD^{tree}'), status: git('status', '--porcelain') };
  const sources = new BotProjectSnapshotInputs('/usr/bin/git');
  const requests = Object.entries(files).map(([nodeKey, paths]) => ({ nodeKey, paths }));
  const grant = sources.capture(cwd, requests);
  expect(sources.verifyRequests(grant, requests)).toEqual(grant);
  const pinned = Object.fromEntries(requests.map(({ nodeKey, paths }) => [nodeKey, sources.inputs(grant, nodeKey, paths)]));
  const sql = new Database(join(data, 'smartdd.db'));
  sql.pragma('foreign_keys=ON');
  runBundledMigrations(sql);
  const db = drizzle(sql, { schema });
  const secrets = new SecretsStore(db, { isAvailable: () => false, encrypt: () => { throw Error('No authentic profiles'); }, decrypt: () => { throw Error('No secrets'); } });
  const projects = new ProjectService(db, secrets);
  const projectId = projects.createProject({ name: 'A027 synthetic project', aliases: [], description: '', rulesPath: null }, [{ label: '', path: cwd }]).id;
  const profiles = new AiProfileService(db, secrets);
  const inertPath = join(data, 'never-codex');
  writeFileSync(inertPath, '#!/bin/sh\nexit 91\n', { mode: 0o700, flag: 'wx' });
  const profile = profiles.create({ name: 'Inert synthetic carrier only', runner: 'codex', executable: inertPath, args: [], env: [], color: null, isDefault: true });
  const capabilities = new CapabilityService({ db, projects, secrets, userData: data });
  const reader = new FixtureProcessReader();
  const support = new AgentSupportService(new ResourceStore(sql, data), capabilities, resolve('out/capability-bundles-compatibility-v1'), {});
  const applications = new ApplicationService(support.store, {
    secrets, projects, activePty: () => null, requireSender: () => {},
    mailWorker: join(data, 'no-mail-worker'), foxmailNative: join(data, 'no-foxmail'), processes: reader,
  });
  const store = new AgentStore(sql);
  const role = compileManagedContext({ soul: 'Synthetic scoped author', scope: 'Read exact approved originals', sop: 'Read each byte page', common: 'No providers. Do not change content.' });
  const fakeProof: ManagedContextCapability = {
    proofId: 'explicit-controlled-qualification', proofDigest: digest('test only'), driverId: 'codex-app-server',
    executableDigest: digest('inert test carrier'), version: controlledVersion, configurationDigest: digest('fixed local fixture'),
    channel: 'developer-instructions', continuity: 'controlled-reload', staticProof: digest('controlled static'),
    manualCompressionProof: digest('controlled manual'), automaticCompressionProof: digest('controlled automatic'),
    currentReadProof: digest('controlled current'), effectBoundaryProof: digest('controlled effect'), frozenRestoreProof: digest('controlled restore'),
    notification: { kind: 'none' },
  };
  const running = new Map<string, { attempt: keyof typeof files; identity: ManagedContextIdentity; active: boolean }>();
  const own = (identity: ManagedContextIdentity) => {
    const entry = running.get(identity.runId);
    if (!entry?.active || JSON.stringify(entry.identity) !== JSON.stringify(identity)) throw Error('Unbound synthetic turn or attempt');
    return entry;
  };
  const gate = new ManagedContextController(store, {
    staticRole: () => role, transport: () => describeManagedTransport(role, 'developer-instructions', 'request-accepted'),
    capability: () => fakeProof, authorize: identity => !!own(identity),
    current: identity => {
      const { attempt } = own(identity);
      const markdown = 'Exact synthetic attempt ' + attempt;
      const inputs = pinned[attempt].map(({ ref, digest, mime }) => ({ ref, digest, mime, required: true, fullReadRequired: true }));
      return { ref: 'contract-' + attempt, digest: digest(markdown), markdown, inputs };
    },
    readInput: (identity, ref) => {
      const { attempt } = own(identity);
      const input = sources.inputs(grant, attempt, files[attempt]).find(item => item.ref === ref);
      if (!input) throw Error('The controlled projection has no approved reference');
      return { ...input, required: true, fullReadRequired: true };
    },
  });
  const hostTools = new BotHostTools({
    actors: {
      isManagedTask: (taskId: string) => [...running.values()].some(item => item.identity.taskId === taskId),
      resolve: (source: { taskId: string; runId: string; turnId: string }) => {
        const entry = running.get(source.runId);
        if (!entry?.active || source.taskId !== entry.identity.taskId || source.turnId !== entry.identity.turnId) throw Error('Wrong controlled M14 actor');
        const { identity } = entry;
        return { ...identity, nativeBindingId: identity.bindingId };
      },
    },
    runs: { active: (id: string) => {
      const entry = running.get(id);
      return entry?.active ? { ...entry.identity, closing: false, managedContext: { spec: role, capability: fakeProof, managedMcpTools: Object.freeze([...toolNames]) } } : undefined;
    } },
    runtime: { context: gate },
  } as unknown as ConstructorParameters<typeof BotHostTools>[0]);
  const pending = new Map<string, { cliPid: number; bridgePidFile: string }>();
  let handoff: string | undefined;
  const ownProcesses: number[] = [];
  const clients: Client[] = [];
  const wrapper = resolve('src/main/core/applications/__tests__/fixtures/a027-managed-mcp-carrier.private.cjs');
  let launcher: Awaited<ReturnType<typeof ManagedTaskCapabilities.open>> | undefined;
  let endpoint: string | undefined;
  const report: Record<string, unknown> = { before, fixture: { controlledProfile: true, launchVersion: controlledVersion, noCodex: true, noNativeQualification: true } };
  try {
    await support.initialize();
    expect(support.status().state).toBe('ready');
    await applications.recover();
    launcher = await ManagedTaskCapabilities.open(support, capabilities, applications, {
      helper: join(data, 'no-native-helper'), hostInstanceId: randomUUID(), processes: reader, stopPty: () => {}, pollMs: 20,
      inspectNative: async task => ({ command: task.profile.command, version: controlledVersion, inventory: [], userSkillConfig: [] }),
      probeApplicationRuntime: async () => true,
      peers: { read: async () => {
        // Only fixture peer identity is controlled. The production broker's actual
        // one-time ticket and Run/bridge ownership still execute on the real socket.
        const current = handoff && pending.get(handoff);
        if (!current) return null;
        await vi.waitFor(() => expect(existsSync(current.bridgePidFile)).toBe(true), { timeout: 2000 });
        const pid = Number(readFileSync(current.bridgePidFile, 'utf8'));
        expect(pid).toBeGreaterThan(0);
        expect(liveness(pid)).toBe('addressable');
        ownProcesses.push(pid);
        reader.identities.set(pid, processBirth(pid));
        return { schema: 2, state: 'running', uid: process.getuid!(), peer: { pid, startedAt: processBirth(pid), executable: process.execPath },
          ancestors: [{ pid, startedAt: processBirth(pid), ppid: current.cliPid }, { pid: current.cliPid, startedAt: processBirth(current.cliPid), ppid: process.pid }] };
      } },
    });
    launcher.attachAgentTools(hostTools);
    endpoint = launcher.broker.endpoint;
    const open = async (attempt: keyof typeof files) => {
      const taskId = store.createTask({ projectId, dirId: null, cwd, title: 'Synthetic attempt ' + attempt, selection: { driverId: 'codex-app-server', profileId: profile.id, tier: 'ask' } });
      const bindingId = store.createBinding({ task_id: taskId, driver_id: 'codex-app-server', profile_id: profile.id, continuation_hash: digest(attempt), cwd_identity: cwd, state_root: stateRoot });
      const runId = randomUUID();
      const identity = { taskId, runId, bindingId, generation: 1, nativeSessionId: randomUUID(), turnId: randomUUID(), nativeTurnId: randomUUID() };
      running.set(runId, { attempt, identity, active: true });
      store.insertRun({ runId, taskId, projectId, bindingId, generation: 1, driverId: 'codex-app-server',
        owner: { instanceId: launcher!.runs.instanceId, pid: process.pid, startedAt: reader.read(process.pid)!.startedAt },
        launchPlanHash: digest('controlled launch ' + attempt) });
      const launch = await launcher!.prepareAgent({ runId, bindingId, generation: 1, version: controlledVersion, applicationScope: 'host-only', assertCurrent: () => {},
        task: { projectId, taskId, profile: profiles.resolve(profile.id), cwd, home, stateRoot, claudeConfigExplicit: false, mode: 'new',
          sessionId: null, previous: null, newTask: true, signal: new AbortController().signal, environment: { HOME: home, PATH: '/usr/bin:/bin' } } });
      const [{ command, args: [bridge, flag, bootstrap] }] = Object.values(launch.mcpServers ?? {});
      expect(command).toBe(process.execPath);
      expect(flag).toBe('--bootstrap');
      expect(existsSync(bootstrap)).toBe(false);
      const bundle = resolve('out/capability-bundles-compatibility-v1/runtimes/adc15d5422904ec27ee9216e702e8a05139f7a49085aca2774b29d6249ad7625/mcp-bridge.cjs');
      expect(digest(readFileSync(bridge))).toBe(digest(readFileSync(bundle)));
      await launch.beforeFork();
      await launch.beforeThreadOpen!();
      expect(existsSync(bootstrap)).toBe(true);
      const bridgePidFile = join(data, attempt + '-bridge.pid');
      const client = new Client({ name: 'willyou-private-mcp-reads', version: '1.0.0' });
      clients.push(client);
      const transport = new StdioClientTransport({ command, args: [wrapper, bridge, bootstrap, bridgePidFile], cwd: home,
        env: { PATH: '/usr/bin:/bin', HOME: home, ELECTRON_RUN_AS_NODE: '1' }, stderr: 'pipe' });
      handoff = runId;
      const connecting = client.connect(transport, { timeout: 5000 });
      void connecting.catch(() => {});
      await vi.waitFor(() => expect(transport.pid).toBeGreaterThan(0), { timeout: 2000 });
      const cliPid = transport.pid!;
      pending.set(runId, { cliPid, bridgePidFile });
      ownProcesses.push(cliPid);
      reader.identities.set(cliPid, processBirth(cliPid));
      await launch.attached(cliPid);
      await connecting;
      handoff = undefined;
      expect(existsSync(bootstrap)).toBe(false);
      expect(launcher!.broker.hasAuthenticated(runId)).toBe(true);
      return { client, identity, launch, cliPid, bridgePid: Number(readFileSync(bridgePidFile, 'utf8')), bridgeSha256: digest(readFileSync(bridge)), bootstrap };
    };
    const first = await open('first');
    const second = await open('second');
    // The first pair and the other attempt's sole input are checked separately.
    const firstReads = await readApprovedMcpBytes(first.client, pinned.first);
    const secondReads = await readApprovedMcpBytes(second.client, pinned.second);
    expect(firstReads.catalog).toEqual(toolNames);
    expect(secondReads.catalog).toEqual(toolNames);
    expect(firstReads.context.refs).toEqual(pinned.first.map(x => x.ref));
    expect(secondReads.context.refs).toEqual(pinned.second.map(x => x.ref));
    expect(firstReads.outcomes[0].pages.map(p => p.offset)).toEqual([0, 32766]);
    const receipts = () => sql.prepare("SELECT payload FROM agent_events WHERE event_type = 'managed_context.receipt' ORDER BY seq").pluck().all().map(payload => JSON.parse(String(payload)));
    const preDenial = receipts();
    const mismatch = await second.client.callTool({ name: 'wy_work_input', arguments: { ref: pinned.first[0].ref, offset: 0 } }, undefined, { timeout: 5000 });
    const reverse = await first.client.callTool({ name: 'wy_work_input', arguments: { ref: pinned.second[0].ref, offset: 0 } }, undefined, { timeout: 5000 });
    const undiscovered = await first.client.callTool({ name: 'wy_work_operation_receipts', arguments: {} }, undefined, { timeout: 5000 });
    expect(undiscovered.isError).toBe(true);
    expect(undiscovered.structuredContent).toBeUndefined();
    expect(JSON.stringify(undiscovered)).toContain('此运行尚未发现该固定工具');
    for (const outcome of [mismatch, reverse]) {
      expect(outcome.isError).toBe(true);
      expect(outcome.structuredContent).toBeUndefined();
      expect(JSON.stringify(outcome)).toContain('该资料不属于当前合同获准输入');
    }
    expect(receipts()).toEqual(preDenial);
    expect(preDenial.filter(item => item.complete === true)).toHaveLength(3);
    for (const { identity } of [first, second]) {
      const own = preDenial.filter(item => item.taskId === identity.taskId);
      expect(own.length).toBeGreaterThan(1);
      expect(own.every(item => item.runId === identity.runId && item.turnId === identity.turnId && item.bindingId === identity.bindingId)).toBe(true);
    }
    const after = { head: git('rev-parse', 'HEAD'), tree: git('rev-parse', 'HEAD^{tree}'), status: git('status', '--porcelain') };
    expect(after).toEqual(before);
    for (const [name, bytes] of Object.entries(bodies)) expect(readFileSync(join(cwd, name))).toEqual(bytes);
    Object.assign(report, { after, grant, first: { identity: first.identity, cliPid: first.cliPid, bridgePid: first.bridgePid, ...firstReads }, second: { identity: second.identity, cliPid: second.cliPid, bridgePid: second.bridgePid, ...secondReads },
      bridgeSha256: first.bridgeSha256, denied: [mismatch, reverse, undiscovered], receipts: preDenial, noPersistentSecret: sql.prepare('SELECT COUNT(*) FROM app_secrets').pluck().get(), passed: true });
    for (const item of [first, second]) {
      await item.client.close();
      await vi.waitFor(() => {
        expect(liveness(item.cliPid)).toBe('ESRCH');
        expect(liveness(item.bridgePid)).toBe('ESRCH');
      }, { timeout: 3000 });
      reader.identities.delete(item.cliPid);
      reader.identities.delete(item.bridgePid);
      await launcher.bridges.poll();
      await item.launch.exited();
      expect(existsSync(item.bootstrap)).toBe(false);
    }
  } finally {
    for (const client of clients) await client.close().catch(() => {});
    for (const pid of new Set(ownProcesses)) if (liveness(pid) === 'ESRCH') reader.identities.delete(pid);
    try { await launcher?.dispose(); } finally {
      await applications.dispose();
      capabilities.dispose();
      const processFacts = [...new Set(ownProcesses)].map(pid => ({ pid, state: liveness(pid) }));
      writeFileSync(join(root, 'fixture-output.json'), JSON.stringify({ ...report, cleanup: { endpoint, endpointReleased: endpoint ? !existsSync(endpoint) : null, processes: processFacts, sqlite: sql.pragma('quick_check', { simple: true }) } }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      sql.close();
    }
  }
}, 30000);
