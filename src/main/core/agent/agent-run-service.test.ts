import {interruptedWriterHistory} from './interrupted-writer';
import * as interruptedWriters from './interrupted-writer';
import { compileManagedContext,describeManagedTransport,ManagedContextController,type ManagedContextCapability } from './managed-context';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync, realpathSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import {assertManagedCapabilityMatches,observeManagedNativeLaunch,type ManagedRunLaunchContext} from './managed-launch';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore, sha256 } from './agent-store';
import { AgentRunService, type OpenRunInput } from './agent-run-service';
import { DriverError, Emitter, type AgentDriver, type DriverInstance, type DriverOpenOptions, type TurnInput } from './driver';
import { evaluateCapabilities, type DriverId } from './capabilities';
import type { ProcessIdentityReader } from '../applications/process-identity';
import { applicationRunsForAgent } from './application-runs';
import type { AgentTaskService } from './agent-task-service';
import {ClaudeClientEstimateObserver} from './claude-client-estimate';
import {readClaudeEstimateForTurn} from './claude-client-estimate-ledger';
import {readCodexUsageForTurn} from './codex-thread-usage-ledger';
import {normalizeCodexUsage} from './codex-thread-usage';
import {codexSubscriptionContinuationBinding,type CodexSubscriptionBinding} from './codex-subscription-binding';

// M14-A04 启动门闩与实际 owner、A13 新绑定、A16 发送前失败与接收未知、A64 运行身份接口（阶段 1：U／I 层）。
class ScriptedInstance implements DriverInstance {
  readonly emitter = new Emitter();
  opened?: DriverOpenOptions; turns: TurnInput[] = []; responses: [string, unknown][] = []; closed = false; interrupted = 0;
  startError?: Error; nativeId = 'native-1'; confirmed = true;
  setTurnTier?: DriverInstance['setTurnTier'];
  constructor(readonly driverId: DriverId) {}
  on = this.emitter.on.bind(this.emitter);
  emit = this.emitter.emit.bind(this.emitter);
  async open(o: DriverOpenOptions) { this.opened = o; this.emit({ type: 'process', pid: 777 }); const id = o.resumeNativeId ?? this.nativeId; if (this.confirmed) this.emit({ type: 'session', nativeId: id }); return { nativeId: id, confirmed: this.confirmed,...(o.managedContext?{managedContextTransport:describeManagedTransport(o.managedContext,'developer-instructions','request-accepted')}: {}) }; }
  async startTurn(t: TurnInput) { if (this.startError) throw this.startError; this.turns.push(t); const id = `nt-${this.turns.length}`; this.emit({ type: 'turn.started', nativeTurnId: id, clientInputId: t.clientInputId }); return { nativeTurnId: id }; }
  async respond(k: string, r: unknown) { this.responses.push([k, r]); }
  async interrupt() { this.interrupted++; }
  async close() { this.closed = true; this.emit({ type: 'exit', code: 0, signal: null }); }
}

const open: Database.Database[] = [];
afterEach(() => open.splice(0).forEach(d => d.close()));
function setup() {
  const db = new Database(':memory:'); open.push(db); db.pragma('foreign_keys=ON'); runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('p1','项目',1,1)");
  const store = new AgentStore(db);
  const instances: ScriptedInstance[] = [];
  const driver = (id: DriverId): AgentDriver => ({ id, command: id, create: () => { const i = new ScriptedInstance(id); instances.push(i); return i; } });
  const processes: ProcessIdentityReader = { read: pid => ({ pid, startedAt: `darwin-proc-v1:${pid}:1` }), state: () => 'running' };
  const service = new AgentRunService({ store, drivers: new Map([['claude-sdk', driver('claude-sdk')], ['codex-app-server', driver('codex-app-server')]]), processes, host: { instanceId: 'host-1', pid: process.pid, startedAt: 'darwin-proc-v1:1:1' } });
  const taskId = store.createTask({ projectId: 'p1', dirId: null, cwd: '/w', title: '新任务', selection: { driverId: 'codex-app-server', profileId: 'cx', tier: 'ask' } });
  const base: OpenRunInput = { taskId, driverId: 'codex-app-server', profileId: 'cx', executable: { path: '/opt/codex', version: '0.169.0' }, cwd: '/w', env: { PATH: '/bin' }, stateRoot: '/h/.codex', compatibility: { extensions: true }, tier: 'ask' };
  return { db, store, service, instances, taskId, base, processes };
}

function codexMeteringFixture(){
  const f=setup();
  class NativeUsageCarrier extends ScriptedInstance {
    async startTurn(t:TurnInput){
      this.turns.push(t);const nativeTurnId='usage-'+this.turns.length;
      this.emit({type:'turn.started',nativeTurnId,clientInputId:t.clientInputId,
        codexUsageStart:{nativeThreadId:this.opened?.resumeNativeId??this.nativeId,clientInputId:t.clientInputId}});
      return {nativeTurnId};
    }
  }
  const drivers=(f.service as any).deps.drivers as Map<DriverId,AgentDriver>;
  drivers.set('codex-app-server',{id:'codex-app-server',command:'controlled-only',create:()=>{
    const carrier=new NativeUsageCarrier('codex-app-server');f.instances.push(carrier);return carrier;
  }});
  const base={...f.base,executable:{...f.base.executable,version:'0.173.0'}};
  const counters=(n:number)=>({totalTokens:n,inputTokens:n,outputTokens:0,cachedInputTokens:0,reasoningOutputTokens:0});
  const sample=(nativeTurnId:string,last:number,total:number,threadId='native-1')=>({threadId,turnId:nativeTurnId,
    tokenUsage:{last:counters(last),total:counters(total),modelContextWindow:10000}});
  return {...f,base,counters,sample};
}
describe('A065 exact Codex native metering observations (controlled carrier, real lifecycle/store)',()=>{
  it('normalizes bounded original counters and leaves optional writes unknown',()=>{
    const f=codexMeteringFixture(),p=f.sample('t',11,23);
    expect(normalizeCodexUsage(p)).toMatchObject({nativeThreadId:'native-1',nativeTurnId:'t',sample:{last:{totalTokens:11,cacheWriteInputTokens:null},total:{totalTokens:23,cacheWriteInputTokens:null}}});
    expect(normalizeCodexUsage({...p,tokenUsage:{...p.tokenUsage,last:{...p.tokenUsage.last,totalTokens:-1}}})).toBeNull();
    expect(normalizeCodexUsage({...p,tokenUsage:{...p.tokenUsage,total:{...p.tokenUsage.total,totalTokens:Number.MAX_SAFE_INTEGER+1}}})).toBeNull();
    expect(normalizeCodexUsage({...p,turnId:''})).toBeNull();
    expect(normalizeCodexUsage({...p,tokenUsage:{...p.tokenUsage,unrecognized:true}})).toBeNull();
  });
  it('records multi-frame cumulative deltas once and keeps late conflicts scoped to original dependent receipts',async()=>{
    const f=codexMeteringFixture(),h=await f.service.open(f.base),c=f.instances[0],observed:ReturnType<typeof readCodexUsageForTurn>[]=[];
    const unsub=f.store.subscribe(e=>{
      if(e.type==='turn.ended')observed.push(readCodexUsageForTurn(f.db,f.taskId,(e.payload as {turnId:string}).turnId,h.runId,e.seq));
    });
    const run=async(clientInputId:string,frames:[number,number][])=>{
      const t=await f.service.submit(h.runId,{clientInputId,text:'inert usage fixture',model:'fixture-model'});
      for(const [last,total] of frames){
        const payload=f.sample(t.nativeTurnId!,last,total);
        c.emit({type:'native',name:'thread/tokenUsage/updated',payload});
        c.emit({type:'native',name:'thread/tokenUsage/updated',payload});
      }
      c.emit({type:'turn.completed',nativeTurnId:t.nativeTurnId!,status:'completed',codexUsageTerminal:{nativeThreadId:'native-1',clientInputId}});
      return t;
    };
    try{
      const a=await run('usage-first',[[11,11],[12,23]]),b=await run('usage-second',[[4,27],[3,30]]);
      expect(observed.map(v=>[v?.tokens,v?.payload.baseline,v?.payload.samples.length])).toEqual([[23,'fresh-zero',2],[7,'previous-endpoint',2]]);
      expect(observed[1]?.payload.previous?.digest).toBe(observed[0]?.payload.digest);
      expect(observed.every(v=>v&&v.seq<v.terminalSeq&&v.payload.dispatchSeq<v.payload.startedSeq&&v.payload.startedSeq<v.seq)).toBe(true);
      const replay=f.sample(a.nativeTurnId!,12,23);
      c.emit({type:'native',name:'thread/tokenUsage/updated',payload:replay});
      expect(f.db.prepare("SELECT count(*) FROM agent_events WHERE event_type='turn.codex-usage-observed'").pluck().get()).toBe(4);
      for(let n=0;n<2;n++)c.emit({type:'native',name:'thread/tokenUsage/updated',payload:f.sample(a.nativeTurnId!,1,24)});
      expect(f.db.prepare("SELECT count(*) FROM agent_events WHERE event_type='turn.codex-usage-conflict'").pluck().get()).toBe(1);
      for(const [idx,t] of [[0,a],[1,b]] as const){
        expect(readCodexUsageForTurn(f.db,f.taskId,t.turnId,h.runId,observed[idx]!.terminalSeq)).toMatchObject({tokens:null,status:'conflicted',payload:{digest:observed[idx]!.payload.digest}});
        expect(f.store.turn(t.turnId)?.status).toBe('completed');
      }
    }finally{unsub();await f.service.closeAll();}
  });
  it('never invents a resumed baseline or missing increments, and only a clean new endpoint restores later attribution',async()=>{
    const f=codexMeteringFixture(),first=await f.service.open(f.base);await f.service.close(first.runId);
    const h=await f.service.open(f.base),c=f.instances[1];expect(h.bindingId).toBe(first.bindingId);
    expect(c.opened?.resumeNativeId).toBe('native-1');
    const run=async(id:string,values:[number,number][],options:{foreign?:boolean;missingTerminal?:boolean}={})=>{
      const t=await f.service.submit(h.runId,{clientInputId:id,text:'inert usage fixture',model:'fixture-model'});
      if(options.foreign)c.emit({type:'native',name:'thread/tokenUsage/updated',payload:f.sample(t.nativeTurnId!,99,99,'other-thread')});
      for(const [last,total] of values)c.emit({type:'native',name:'thread/tokenUsage/updated',payload:f.sample(t.nativeTurnId!,last,total)});
      c.emit({type:'turn.completed',nativeTurnId:t.nativeTurnId!,status:'completed',...(!options.missingTerminal?{codexUsageTerminal:{nativeThreadId:'native-1',clientInputId:id}}:{})});
      const terminal=f.db.prepare("SELECT seq FROM agent_events WHERE task_id=? AND event_type='turn.ended' AND json_extract(payload,'$.turnId')=?").pluck().get(f.taskId,t.turnId) as number;
      return readCodexUsageForTurn(f.db,f.taskId,t.turnId,h.runId,terminal);
    };
    try{
      const a=await run('resumed-a',[[5,105],[7,112]],{foreign:true});expect(a).toMatchObject({tokens:null,status:'unknown',payload:{end:{totalTokens:112},baseline:'unproven'}});
      const b=await run('resumed-b',[[3,115],[4,119]]);expect(b).toMatchObject({tokens:7,status:'known',payload:{baseline:'previous-endpoint'}});
      const c0=await run('gap',[[5,124],[4,130]]);expect(c0).toMatchObject({tokens:null,status:'unknown',payload:{end:null}});
      const d=await run('new-anchor',[[2,132]]);expect(d).toMatchObject({tokens:null,status:'unknown',payload:{end:{totalTokens:132}}});
      const e=await run('no-native-terminal',[[3,135]],{missingTerminal:true});expect(e).toBeNull();
      const f0=await run('after-unsealed',[[2,137]]);expect(f0).toMatchObject({tokens:null,status:'unknown',payload:{baseline:'unproven'}});
    }finally{await f.service.closeAll();}
  });
});

describe('运行服务', () => {
  it('A065 journals the original Claude result before its durable terminal, retaining replays and later disagreement without changing the original turn',async()=>{
    const f=setup(),session='00000000-0000-4000-8000-000000000001';
    class OriginalEstimateCarrier extends ScriptedInstance {
      nativeId=session;
      async startTurn(t:TurnInput){this.turns.push(t);const nativeTurnId=session+':'+this.turns.length;
        this.emit({type:'turn.started',nativeTurnId,clientInputId:t.clientInputId});return {nativeTurnId};}
    }
    const svcDrivers=(f.service as any).deps.drivers as Map<DriverId,AgentDriver>;
    svcDrivers.set('claude-sdk',{id:'claude-sdk',command:'controlled-only',create:()=>{
      const carrier=new OriginalEstimateCarrier('claude-sdk');f.instances.push(carrier);return carrier;
    }});
    const h=await f.service.open({...f.base,driverId:'claude-sdk',profileId:'cc',tier:'ask'}),carrier=f.instances[0];
    const observer=new ClaudeClientEstimateObserver(true);
    const observedOnTerminal:ReturnType<typeof readClaudeEstimateForTurn>[]=[];
    const unsubscribe=f.store.subscribe(e=>{
      if(e.type==='turn.ended'&&e.taskId===f.taskId){
        const turnId=(e.payload as {turnId:string}).turnId;
        observedOnTerminal.push(readClaudeEstimateForTurn(f.db,f.taskId,turnId,h.runId,e.seq));
      }
    });
    const run=async(n:number,input:number,output:number,cost:number)=>{
      const result=await f.service.submit(h.runId,{clientInputId:'estimate-'+n,text:'controlled SDK receipt'});
      const prompt=carrier.turns.at(-1)?.nativePromptUuid;expect(prompt).toMatch(/^[0-9a-f-]{36}$/);
      const frame={type:'result',subtype:'success',is_error:false,session_id:session,uuid:'00000000-0000-4000-8000-'+String(n+100).padStart(12,'0'),
        user_message_uuid:prompt,result_index:n-1,queued_turn_count:0,num_turns:1,total_cost_usd:cost,
        modelUsage:{fixture:{inputTokens:input,outputTokens:output,cacheReadInputTokens:0,cacheCreationInputTokens:0,costUSD:cost,costBasis:'managed'}}};
      const receipt=observer.observe(frame,session,prompt);if(receipt.kind!=='observed')throw Error('missing original SDK receipt');
      carrier.emit({type:'turn.completed',nativeTurnId:result.nativeTurnId!,status:'completed',clientEstimate:receipt.receipt});
      return {result,prompt,frame,receipt:receipt.receipt};
    };
    try{
      const a=await run(1,100,20,0.001),b=await run(2,150,45,0.0016);
      expect(a.prompt).not.toBe(b.prompt);
      expect(observedOnTerminal.map(v=>v?.usage)).toEqual([{estimateMicros:1000,tokens:120,currency:'USD'},{estimateMicros:600,tokens:75,currency:'USD'}]);
      expect(observedOnTerminal.every(v=>v?.valid&&v.seq<v.terminalSeq&&v.payload.dispatchSeq<v.payload.startedSeq&&v.payload.startedSeq<v.seq)).toBe(true);
      expect(observedOnTerminal[0]?.payload.observation.nativePromptUuid).toBe(a.prompt);
      expect(observedOnTerminal[1]?.payload.observation.nativePromptUuid).toBe(b.prompt);
      const replay=await f.service.submit(h.runId,{clientInputId:'estimate-1',text:'controlled SDK receipt'});
      expect(replay).toMatchObject({duplicate:true,turnId:a.result.turnId});
      carrier.emit({type:'turn.completed',nativeTurnId:a.result.nativeTurnId!,status:'completed',clientEstimate:a.receipt});
      expect(f.db.prepare("SELECT count(*) FROM agent_events WHERE event_type='turn.client-estimate-observed'").pluck().get()).toBe(2);
      const competing={...a.frame,total_cost_usd:0.002,modelUsage:{fixture:{...a.frame.modelUsage.fixture,costUSD:0.002}}};
      const collision=observer.observe(competing,session);
      if(collision.kind!=='conflict')throw Error('missing conflicting original');
      for(let i=0;i<2;i++)carrier.emit({type:'client-estimate-conflict',original:collision.original,candidateRawDigest:collision.candidateRawDigest});
      expect(f.db.prepare("SELECT count(*) FROM agent_events WHERE event_type='turn.client-estimate-conflict'").pluck().get()).toBe(1);
      for(const [n,original] of [[0,a],[1,b]] as const){
        const old=observedOnTerminal[n]!;
        expect(readClaudeEstimateForTurn(f.db,f.taskId,original.result.turnId,h.runId,old.terminalSeq)).toMatchObject({valid:true,conflicted:true,usage:null});
        expect(readClaudeEstimateForTurn(f.db,f.taskId,original.result.turnId,h.runId,old.terminalSeq+1)).toBeNull();
        expect(f.store.turn(original.result.turnId)?.status).toBe('completed');
      }
    }finally{unsubscribe();await f.service.closeAll();}
  });
  it('BUGFIX-B02 journals the complete cumulative Codex draft, replaces it in place, and retains an interrupted reply', async () => {
    const f = setup(), run = await f.service.open(f.base), instance = f.instances[0];
    const submit = (clientInputId: string) => f.service.submit(run.runId, { clientInputId, text: 'fixture' });
    const delta = (nativeItemId: string, text: string) => instance.emit({ type: 'message.delta', nativeItemId, text });
    const replies = () => f.store.items(f.taskId).filter(item => item.type === 'assistant_message');
    const first = await submit('stream-first');
    vi.useFakeTimers();
    try {
      delta('reply-1', '开头不会被吞掉。');
      expect(replies()).toMatchObject([{ turnId: first.turnId, terminal: null, payload: { text: '开头不会被吞掉。' } }]);
      const firstId = replies()[0].itemId;
      delta('reply-1', '\n\n# 标题');
      f.store.addHostItem(f.taskId, first.turnId, 'system_notice', { code: 'fixture', detail: 'unrelated refresh' });
      for (let i = 0; i < 80; i++) delta('reply-1', '字');
      await vi.advanceTimersByTimeAsync(250);
      expect(replies()).toMatchObject([{ itemId: firstId, terminal: null, payload: { text: '开头不会被吞掉。\n\n# 标题' + '字'.repeat(80) } }]);
      expect(replies()[0].revision).toBeLessThan(10); // no database write per token
      const checkpoints = f.db.prepare("SELECT payload FROM agent_events WHERE item_id=? ORDER BY seq").all(firstId) as { payload: string }[];
      expect(checkpoints.length).toBeGreaterThanOrEqual(2);
      expect(checkpoints.every(event => JSON.parse(event.payload).streamCheckpoint === true && !event.payload.includes('开头不会被吞掉'))).toBe(true);
      instance.emit({ type: 'item.completed', nativeItemId: 'reply-1', itemType: 'agentMessage',
        payload: { id: 'reply-1', type: 'agentMessage', text: '完整的最终正文。', phase: 'final_answer' } });
      delta('reply-1', '迟到正文');
      instance.emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: 'completed' });
      await vi.advanceTimersByTimeAsync(250);
      expect(replies()).toMatchObject([{ itemId: firstId, terminal: 'completed', payload: { text: '完整的最终正文。' } }]);
      const second = await submit('stream-second');
      delta('reply-2', '中断前的');
      delta('reply-2', '最后一段。');
      instance.emit({ type: 'turn.completed', nativeTurnId: 'nt-2', status: 'interrupted' });
      await vi.advanceTimersByTimeAsync(250);
      expect(replies()).toMatchObject([
        { itemId: firstId, terminal: 'completed' },
        { turnId: second.turnId, terminal: 'unconfirmed', payload: { text: '中断前的最后一段。' } },
      ]);
      const third = await submit('stream-third');
      delta('reply-3', '下一轮独立正文');
      instance.emit({ type: 'exit', code: 1, signal: null });
      await vi.advanceTimersByTimeAsync(250);
      expect(replies().at(-1)).toMatchObject({ turnId: third.turnId, terminal: 'unconfirmed', payload: { text: '下一轮独立正文' } });
    } finally { vi.useRealTimers(); await f.service.closeAll(); }
  });
  it('BUGFIX-B02 keeps old native completions in their own turn even when an item key is reused, and recovers a saved draft after a lost run', async () => {
    const f = setup(), run = await f.service.open(f.base), instance = f.instances[0];
    const first = await f.service.submit(run.runId, { text: 'one', clientInputId: 'one' });
    const delta = (nativeTurnId: string, text: string) => instance.emit({ type: 'message.delta', nativeItemId: 'same-item', nativeTurnId, text });
    const complete = (nativeTurnId: string, text: string) => instance.emit({ type: 'item.completed', nativeItemId: 'same-item', nativeTurnId,
      itemType: 'agentMessage', payload: { id: 'same-item', type: 'agentMessage', text } });
    delta('nt-1', 'first prefix');
    instance.emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: 'interrupted' });
    const second = await f.service.submit(run.runId, { text: 'two', clientInputId: 'two' });
    delta('nt-2', 'second prefix');
    delta('nt-1', 'wrong late text');
    complete('nt-1', 'first terminal received late');
    const replies = () => f.store.items(f.taskId).filter(item => item.type === 'assistant_message');
    expect(replies()).toMatchObject([
      { turnId: first.turnId, terminal: 'completed', payload: { text: 'first terminal received late' } },
      { turnId: second.turnId, terminal: null, payload: { text: 'second prefix' } },
    ]);
    f.store.recoverOrphanRuns('new-host-after-fixture-crash');
    expect(replies().at(-1)).toMatchObject({ turnId: second.turnId, terminal: 'unconfirmed', payload: { text: 'second prefix' } });
    expect(f.store.turn(second.turnId)?.status).toBe('unknown');
    await f.service.closeAll();
  });

  it('A59 binds early MCP failures and late hooks by native identity across two turns', async () => {
    const f = setup();
    const run = await f.service.open(f.base);
    const instance = f.instances[0];
    const mcp = (threadId: string, name: string, status: string, turnId?: string) => instance.emit({
      type: 'native', name: 'mcpServer/startupStatus/updated', payload: { threadId, name, status, turnId },
    });
    const start = async (clientInputId: string) => {
      const {turn} = f.store.acceptTurn({taskId:f.taskId, clientInputId, text:'test', sourceKind:'user'});
      await f.service.dispatch(run.runId, turn.turn_id, {clientInputId, text:'test', tier:'ask'});
      return turn.turn_id;
    };
    mcp('foreign', 'wrong-thread', 'failed');
    mcp('native-1', 'recovered', 'failed');
    mcp('native-1', 'recovered', 'ready');
    mcp('native-1', 'missing', 'failed');
    const first = await start('early-lifecycle');
    instance.emit({type:'turn.completed',nativeTurnId:'nt-1',status:'completed'});
    mcp('native-1', 'idle-failure', 'failed');
    const second = await start('late-lifecycle');
    mcp('native-1', 'missing', 'failed', 'nt-2');
    mcp('native-1', 'late-failure', 'failed', 'nt-1');
    instance.emit({type:'native',name:'hook/completed',payload:{threadId:'native-1',turnId:'nt-1',
      run:{id:'one',eventName:'stop',status:'stopped',entries:[{kind:'stop',text:'fixture reason'}]}}});
    const rows = (f.db.prepare("SELECT turn_id,payload_ref FROM agent_items WHERE type = 'system_notice' ORDER BY ordinal").all() as
      {turn_id:string|null;payload_ref:string}[]).map(row => ({turnId:row.turn_id, ...JSON.parse(row.payload_ref)}));
    expect(rows.map(row=>row.title)).not.toContain('MCP 启动 · wrong-thread');
    expect(rows.filter(row=>!row.diagnosticOnly)).toEqual([
      expect.objectContaining({turnId:first,title:'MCP 启动 · missing'}),
      expect.objectContaining({turnId:null,title:'MCP 启动 · idle-failure'}),
      expect.objectContaining({turnId:second,title:'MCP 启动 · missing'}),
      expect.objectContaining({turnId:first,title:'MCP 启动 · late-failure'}),
      expect.objectContaining({turnId:first,title:'钩子 · stop',detail:'fixture reason'}),
    ]);
  });

  it('A61 drains only the matching owned Agent run before a project application source switch', async () => {
    const f = setup();
    const run = await f.service.open(f.base);
    const hash = 'a'.repeat(64);
    const snapshot = {
      schema: 3, taskId: f.taskId, projectId: 'p1', createdAt: new Date().toISOString(),
      runner: 'codex', adapterBinding: { id: 'codex', version: '1.0.0', hash, projectionFormatVersion: 1, nativeToolNames: {} },
      native: { sessionId: null, stateRoot: '/h/.codex', cwd: '/w' },
      agentAtCreation: { version: '0.169.0', adapterRevision: 1 }, catalogGeneration: 'library',
      packages: [{
        appId: 'zentao', version: '1.0.0', packageHash: hash, hashAlgorithm: 'app-manifest-v1',
        hostApi: { min: 1, max: 1 }, dataApi: 1, runtimeHash: hash,
        toolContractMajors: {}, capabilityContractMajors: {}, skills: [], bindings: [], allowedOperations: [], entry: 'mcp',
      }],
      standardSkills: [], mcp: [], provenance: 'created',
    };
    const data = JSON.stringify({ kind: 'business', runId: run.runId, snapshot });
    f.db.prepare('UPDATE agent_capability_sessions SET snapshot_json=?, content_hash=? WHERE capability_session_id=(SELECT capability_session_id FROM capability_runs WHERE run_id=?)')
      .run(data, sha256(data), run.runId);
    const stop = vi.fn(async () => {});
    const task = { stop } as unknown as AgentTaskService;
    const processes: ProcessIdentityReader = { read: () => null, state: vi.fn(() => 'running' as const) };
    const foreign = applicationRunsForAgent(f.store, f.service, task, processes, 'another host');
    expect(await foreign.stopProject('p1', 'zentao')).toBe(false);
    expect(stop).not.toHaveBeenCalled();

    const policy = applicationRunsForAgent(f.store, f.service, task, processes, 'host-1');
    expect(policy.runningInProject('p1', 'mail')).toBe(0);
    expect(policy.runningInProject('p2', 'zentao')).toBe(0);
    expect(policy.runningInProject('p1', 'zentao')).toBe(1);
    expect(await policy.stopProject('p1', 'zentao')).toBe(true);
    expect(stop).toHaveBeenCalledExactlyOnceWith(f.taskId, false, run.runId);
    expect(processes.state).toHaveBeenCalledWith({ pid: 777, startedAt: 'darwin-proc-v1:777:1' });
    expect(policy.runningInProject('p1', 'zentao')).toBe(0);
    expect(f.instances[0].closed).toBe(true);
  });

  it.each([true, false])('A04 exposes startup cancellation to business admission only while opening (stop while opening=%s)', async stopWhileOpening => {
    const f = setup();
    let stopped = false;
    let releaseRegistration!: () => void;
    let registrationReached!: () => void;
    const gate = new Promise<void>(resolve => { releaseRegistration = resolve; });
    const reached = new Promise<void>(resolve => { registrationReached = resolve; });
    let startupCancelled!: () => boolean;
    const opened = f.service.open({
      ...f.base,
      startCancelled: () => stopped,
      integrate: async context => {
        startupCancelled = context.startupCancelled;
        return {
          beforeFork: async () => {},
          attached: async () => { registrationReached(); await gate; },
          exited: async () => {},
          cancelBeforeFork: async () => {},
        };
      },
    });
    const outcome = opened.catch(error => error);
    await reached;
    expect(startupCancelled()).toBe(false);
    if (stopWhileOpening) stopped = true;
    expect(startupCancelled()).toBe(stopWhileOpening);
    releaseRegistration();
    if (stopWhileOpening) {
      expect(await outcome).toMatchObject({ code: 'STATE' });
      expect(f.service.runForTask(f.taskId)).toBeUndefined();
    } else {
      const run = await opened;
      stopped = true;
      expect(startupCancelled()).toBe(false);
      expect(f.service.runForTask(f.taskId)?.runId).toBe(run.runId);
      await f.service.close(run.runId);
    }
  });

  it('A053 retains a slow bridge until its original drain and retires the owner exactly once', async () => {
    const f = setup();
    f.processes.ownedGroup = () => ({state:'stopped', processes:[]});
    const exited = vi.fn(async () => { await new Promise<void>(resolve => setTimeout(resolve, 33_000)); });
    const release = vi.fn();
    const run = await f.service.open({...f.base, integrate:async () => ({
      beforeFork:async () => {}, attached:async () => {}, exited, cancelBeforeFork:async () => {},
      projectRuntime:{release},
    })});
    vi.useFakeTimers();
    try {
      const ended = () => f.db.prepare("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type='run.ended'").pluck().get(f.taskId);
      let returned = false;
      const close = f.service.close(run.runId).then(() => { returned = true; });
      await vi.advanceTimersByTimeAsync(20_001);
      expect(returned).toBe(true);
      expect(f.service.closingForTask(f.taskId)?.runId).toBe(run.runId);
      expect(ended()).toBe(0);
      expect(release).not.toHaveBeenCalled();
      await f.service.close(run.runId);
      await vi.advanceTimersByTimeAsync(13_000);
      await close;
      expect(f.service.closingForTask(f.taskId)).toBeUndefined();
      expect(ended()).toBe(1);
      expect(exited).toHaveBeenCalledTimes(1);
      expect(release).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it('A05 closes only old native nodes confirmed gone by their precise launch-group identity', async () => {
    const f = setup();
    const run = await f.service.open(f.base);
    const put = (nodeId: string, state: 'running' | 'completed') => f.instances[0].emit({ type: 'node.state', nodeId, nativeRunId: 'original', state });
    put('left-open', 'running');
    put('completed-earlier', 'completed');
    f.db.prepare("UPDATE capability_runs SET state='orphaned',error_code='HOST_INTERRUPTED' WHERE run_id=?").run(run.runId);
    const ownedGroup = vi.fn<NonNullable<ProcessIdentityReader['ownedGroup']>>();
    const restarted = new AgentRunService({ store: f.store, drivers: new Map(), processes: { read: () => null, state: () => 'unknown', ownedGroup },
      host: { instanceId: 'new-host', pid: process.pid, startedAt: null } });
    const incomplete = new AbortController();
    const row = (nodeId: string) => f.db.prepare('SELECT revision,terminal_state,payload_ref FROM agent_items WHERE node_id=?').get(nodeId);
    ownedGroup.mockImplementationOnce(() => { incomplete.abort(); return null; });
    await restarted.recoverPreviousNativeNodes(incomplete.signal);
    expect(row('left-open')).toMatchObject({ revision: 1, terminal_state: null });
    const signal = new AbortController().signal;
    ownedGroup.mockReturnValueOnce(null)
      .mockReturnValueOnce({ state: 'running', processes: [{ pid: 800, startedAt: 'different-child-birth' }] })
      .mockReturnValue({ state: 'stopped', processes: [] });
    const reconcile = vi.fn(async () => true).mockResolvedValueOnce(false);
    const recovered = restarted.recoverPreviousNativeNodes(signal, reconcile);
    const sameTaskRecovery = restarted.recoverPreviousNativeNodes(signal, reconcile, f.taskId);
    await restarted.recoverPreviousNativeNodes(signal, reconcile, 'other-task');
    expect(reconcile).not.toHaveBeenCalled();
    await Promise.all([recovered, sameTaskRecovery]);
    expect(reconcile.mock.calls).toEqual([[run.runId], [run.runId]]);
    expect(ownedGroup).toHaveBeenLastCalledWith({ pid: 777, startedAt: 'darwin-proc-v1:777:1' });
    expect(row('left-open')).toEqual({ revision: 2, terminal_state: 'failed',
      payload_ref: JSON.stringify({ state: 'interrupted', nativeRunId: 'original', reason: 'owner-restarted' }) });
    expect(row('completed-earlier')).toMatchObject({ revision: 1, terminal_state: 'completed' });
    await restarted.recoverPreviousNativeNodes(signal);
    expect(row('left-open')).toMatchObject({ revision: 2, terminal_state: 'failed' });
  });

  it('R33: observes only a fully stopped previous exact native owner and every recorded process',async()=>{
    const f=setup(),run=await f.service.open(f.base),root={pid:777,startedAt:'darwin-proc-v1:777:1'},bridge={pid:778,startedAt:'darwin-proc-v1:778:2'};
    f.store.recoverOrphanRuns('new-host');
    f.db.prepare("UPDATE capability_runs SET state='stopped',error_code='HOST_INTERRUPTED' WHERE run_id=?").run(run.runId);
    for(const [kind,identity] of [['cli',root],['bridge',bridge]] as const)
      f.db.prepare("INSERT INTO capability_run_processes(process_id,run_id,kind,launch_key,state,pid,process_started_at,attached_at,ended_at) VALUES(?,?,?,?,?,?,?,?,?)")
        .run(kind,run.runId,kind,'fixture-'+kind,'exited',identity.pid,identity.startedAt,'2026-12-08','2026-12-08');
    const ownedGroup=vi.fn<NonNullable<ProcessIdentityReader['ownedGroup']>>().mockReturnValue({state:'stopped',processes:[]});
    const states=vi.fn<NonNullable<ProcessIdentityReader['states']>>().mockReturnValue(['stopped','stopped']);
    const restarted=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown',ownedGroup,states},
      host:{instanceId:'new-host',pid:process.pid,startedAt:null}});
    const observe=()=>restarted.observeStoppedPreviousNativeOwner(run.runId,f.taskId);
    ownedGroup.mockReturnValueOnce(null);expect(observe()).toBeNull();
    ownedGroup.mockReturnValueOnce({state:'running',processes:[bridge]});expect(observe()).toBeNull();
    states.mockReturnValueOnce(['stopped','unknown']);expect(observe()).toBeNull();
    states.mockReturnValueOnce(['stopped','running']);expect(observe()).toBeNull();
    states.mockReturnValueOnce(['stopped']);expect(observe()).toBeNull();
    f.db.prepare("UPDATE capability_run_processes SET state='unknown' WHERE process_id='bridge'").run();expect(observe()).toBeNull();
    f.db.prepare("UPDATE capability_run_processes SET state='exited',process_started_at='other-birth' WHERE process_id='cli'").run();expect(observe()).toBeNull();
    f.db.prepare("UPDATE capability_run_processes SET process_started_at=? WHERE process_id='cli'").run(root.startedAt);
    f.db.prepare("UPDATE capability_run_processes SET state='exited' WHERE process_id='bridge'").run();
    expect(observe()).toEqual({runId:run.runId,taskId:f.taskId,ownerInstanceId:'host-1',root,groupState:'stopped',processes:[{kind:'cli',...root},{kind:'bridge',...bridge}]});
    expect(ownedGroup).toHaveBeenLastCalledWith(root);
    expect(states).toHaveBeenLastCalledWith([{kind:'cli',...root},{kind:'bridge',...bridge}]);
    expect(restarted.observeStoppedPreviousNativeOwner(run.runId,'different-task')).toBeNull();
    f.db.prepare("UPDATE capability_runs SET owner_instance_id='new-host' WHERE run_id=?").run(run.runId);expect(observe()).toBeNull();
    expect(f.store.run(run.runId)?.state).toBe('stopped');
  });

  it('A15/A33: ordinary bindings keep the phase-3 identity, while a read role cannot resume a writable native binding', async () => {
    const f=setup(), hash=sha256(JSON.stringify({driver:f.base.driverId,profile:f.base.profileId,stateRoot:f.base.stateRoot,cwd:f.base.cwd,compatibility:f.base.compatibility}));
    const binding=f.store.createBinding({task_id:f.taskId,driver_id:f.base.driverId,profile_id:f.base.profileId,continuation_hash:hash,state_root:f.base.stateRoot,cwd_identity:f.base.cwd});
    f.store.freezeBinding(binding,{compatibility:f.base.compatibility,stateRoot:f.base.stateRoot,cwd:f.base.cwd});f.store.confirmNative(binding,'original-thread');
    const write=await f.service.open(f.base);expect(write.bindingId).toBe(binding);expect(f.instances[0].opened?.resumeNativeId).toBe('original-thread');await f.service.close(write.runId);
    const read=await f.service.open({...f.base,readOnly:true});expect(read.bindingId).not.toBe(binding);expect(f.instances[1].opened?.readOnly).toBe(true);await f.service.close(read.runId);
  });
  it('A04/A32: an integration failure before any native open has an explicit unforked drain receipt', async () => {
    const f=setup();await expect(f.service.open({...f.base,integrate:async()=>{throw Error('prepare failed before fork');}})).rejects.toThrow('prepare failed');
    const row=f.db.prepare('SELECT run_id,error_code,pid FROM capability_runs').get() as {run_id:string;error_code:string;pid:null};
    expect(row.error_code).toBe('OPEN_FAILED_UNFORKED');expect(row.pid).toBeNull();expect(await f.service.drainNativeGroup(row.run_id)).toBe(true);
  });
  it('新任务在同一事务写 tasks 与 agent_tasks，旧列表不受影响', () => {
    const { db, taskId } = setup();
    expect(db.prepare('SELECT runner,title FROM tasks WHERE id=?').get(taskId)).toEqual({ runner: 'codex', title: '新任务' });
    expect(db.prepare('SELECT mode,selection_revision FROM agent_tasks WHERE task_id=?').get(taskId)).toEqual({ mode: 'single', selection_revision: 1 });
    expect(db.prepare("SELECT event_type FROM agent_events WHERE task_id=?").all(taskId)).toEqual([{ event_type: 'task.created' }]);
  });

  it('打开运行：登记绑定、代次与本宿主 owner，原生 PID 只取自本宿主启动的进程', async () => {
    const { db, service, base, taskId } = setup();
    const h = await service.open(base);
    expect(h).toMatchObject({ taskId, generation: 1, driverId: 'codex-app-server', tier: 'ask' });
    const run = db.prepare('SELECT * FROM capability_runs WHERE run_id=?').get(h.runId) as any;
    expect(run).toMatchObject({ task_id: taskId, binding_id: h.bindingId, generation: 1, driver_id: 'codex-app-server', state: 'active', pid: 777, process_started_at: 'darwin-proc-v1:777:1', owner_instance_id: 'host-1', owner_pid: process.pid, binding_mode: 'run' });
    expect(run.launch_plan_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(db.prepare('SELECT native_id,native_confirmed_at IS NOT NULL AS c FROM agent_bindings WHERE binding_id=?').get(h.bindingId)).toEqual({ native_id: 'native-1', c: 1 });
    await expect(service.open(base)).rejects.toThrow('该任务已有运行中的执行器');
  });

  it('同一兼容身份再次打开恢复原生会话并升代次；兼容身份变化新建绑定', async () => {
    const { service, base, instances } = setup();
    const a = await service.open(base);
    await service.close(a.runId);
    const b = await service.open(base);
    expect(b.bindingId).toBe(a.bindingId);
    expect(b.generation).toBe(2);
    expect(instances[1].opened?.resumeNativeId).toBe('native-1');
    await service.close(b.runId);
    const c = await service.open({ ...base, compatibility: { extensions: false } });
    expect(c.bindingId).not.toBe(a.bindingId);
    expect(c.generation).toBe(1);
    expect(instances[2].opened?.resumeNativeId).toBeUndefined();
  });

  it('A62: 缺少可选协议方法时可以聊天，恢复旧绑定时保留原生会话身份', async () => {
    const { db, store, service, base, instances } = setup();
    const { capabilities } = evaluateCapabilities(base.driverId, base.executable.version, name => name !== 'resume' && name !== 'mcp');
    const input = { ...base, capabilities };
    const run = await service.open(input);
    await service.submit(run.runId, { clientInputId: 'basic-input', text: '基本对话' });
    expect(instances[0].turns).toEqual([expect.objectContaining({ text: '基本对话' })]);
    await service.close(run.runId);

    await expect(service.open(input)).rejects.toThrow('当前执行器不支持恢复原生会话');
    expect(instances).toHaveLength(1);
    expect(store.binding(run.bindingId)).toMatchObject({ native_id: 'native-1' });
    expect(db.prepare('SELECT run_id FROM capability_runs').all()).toEqual([{ run_id: run.runId }]);
  });

  it('预分配身份未确认前不恢复：只确认后才写入原生身份', async () => {
    const { service, base, instances, store } = setup();
    const svcDrivers = (service as any).deps.drivers as Map<DriverId, AgentDriver>;
    svcDrivers.set('claude-sdk', { id: 'claude-sdk', command: 'claude', create: () => { const i = new ScriptedInstance('claude-sdk'); i.confirmed = false; instances.push(i); return i; } });
    const h = await service.open({ ...base, driverId: 'claude-sdk', profileId: 'cc', tier: 'ask' });
    expect(store.binding(h.bindingId)).toMatchObject({ native_id: null, native_confirmed_at: null });
    instances[0].emit({ type: 'session', nativeId: 'sess-9' });
    expect(store.binding(h.bindingId)).toMatchObject({ native_id: 'sess-9' });
    expect(() => store.confirmNative(h.bindingId, 'other')).toThrow('绑定已确认为其他原生会话');
  });

  it('Claude 选帮我批准：降为请求批准并返回说明', async () => {
    const { service, base, instances } = setup();
    const h = await service.open({ ...base, driverId: 'claude-sdk', profileId: 'cc', tier: 'auto' });
    expect(h.tier).toBe('ask');
    expect(h.tierNotice).toContain('帮我批准不适用');
    expect(instances[0].opened?.tier).toBe('ask');
    await expect(service.open({ ...base, taskId: base.taskId, tier: 'edits' as never })).rejects.toThrow('不支持的权限档位');
  });

  it('提交输入：持久接受后派发，重复提交返回原收据', async () => {
    const { db, service, base, instances } = setup();
    const h = await service.open(base);
    const r1 = await service.submit(h.runId, { clientInputId: 'in-1', text: '你好' });
    expect(r1).toMatchObject({ duplicate: false, status: 'started', nativeTurnId: 'nt-1' });
    const r2 = await service.submit(h.runId, { clientInputId: 'in-1', text: '你好' });
    expect(r2).toMatchObject({ duplicate: true, turnId: r1.turnId });
    expect(instances[0].turns).toHaveLength(1);
    await expect(service.submit(h.runId, { clientInputId: 'in-2', text: '再来' })).rejects.toThrow('上一轮尚未结束');
    expect(db.prepare("SELECT status,error_code FROM agent_turns WHERE client_input_id='in-2'").get()).toEqual({ status: 'canceled', error_code: 'BUSY' });
    instances[0].emit({ type: 'item.completed', nativeItemId: 'm1', itemType: 'agentMessage', payload: { id: 'm1', type: 'agentMessage', text: '你好呀' } });
    instances[0].emit({ type: 'item.completed', nativeItemId: 'm1', itemType: 'agentMessage', payload: { id: 'm1', type: 'agentMessage', text: '你好呀！' } });
    instances[0].emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: 'completed' });
    expect(db.prepare('SELECT status,native_turn_id FROM agent_turns WHERE turn_id=?').get(r1.turnId)).toEqual({ status: 'completed', native_turn_id: 'nt-1' });
    expect(db.prepare('SELECT ordinal,revision,type,payload_ref FROM agent_items ORDER BY ordinal').all()).toEqual([
      { ordinal: 1, revision: 1, type: 'user_message', payload_ref: JSON.stringify({ text: '你好', sourceKind: 'user' }) },
      { ordinal: 2, revision: 1, type: 'user_message', payload_ref: JSON.stringify({ text: '再来', sourceKind: 'user' }) },
      { ordinal: 3, revision: 2, type: 'assistant_message', payload_ref: JSON.stringify({ text: '你好呀！', phase: null }) },
    ]);
    const seqs = (db.prepare('SELECT seq FROM agent_events ORDER BY seq').all() as { seq: number }[]).map(r => r.seq);
    expect(seqs).toEqual(seqs.map((_, i) => i + 1));
  });

  it('发送前协议拒绝记失败；超时或断开记未知且不自动重发（A16）', async () => {
    const { db, service, base, instances } = setup();
    const h = await service.open(base);
    instances[0].startError = new DriverError('REJECTED', 'turn/start: bad');
    await expect(service.submit(h.runId, { clientInputId: 'a', text: 'x' })).rejects.toThrow('bad');
    instances[0].startError = new DriverError('TIMEOUT', 'turn/start 超时');
    await expect(service.submit(h.runId, { clientInputId: 'b', text: 'y' })).rejects.toThrow('超时');
    expect(db.prepare('SELECT client_input_id,status,error_code FROM agent_turns ORDER BY accepted_at,rowid').all()).toEqual([
      { client_input_id: 'a', status: 'failed', error_code: 'REJECTED' },
      { client_input_id: 'b', status: 'unknown', error_code: 'TIMEOUT' },
    ]);
    // 同一 clientInputId 不会被当作新输入再次发送
    const again = await service.submit(h.runId, { clientInputId: 'b', text: 'y' });
    expect(again).toMatchObject({ duplicate: true, status: 'unknown' });
  });

  it('原生请求：按来源核对运行与代次，旧代次回应拒绝，运行结束请求退役', async () => {
    const { db, service, base, instances, taskId } = setup();
    const h = await service.open(base);
    await service.submit(h.runId, { clientInputId: 'a', text: 'x' });
    instances[0].emit({ type: 'request', requestKey: '7', kind: 'command_approval', payload: { method: 'item/commandExecution/requestApproval', params: { command: 'git commit' } } });
    const req = db.prepare('SELECT request_id,origin_json,status FROM agent_requests').get() as any;
    expect(JSON.parse(req.origin_json)).toMatchObject({ taskId, runId: h.runId, generation: 1, nativeRequest: '7' });
    await expect(service.respond(req.request_id, { taskId, runId: h.runId, generation: 2, revision: 1 }, { decision: 'accept' })).rejects.toThrow('已结束的运行');
    await expect(service.respond(req.request_id, { taskId, runId: h.runId, generation: 1, revision: 9 }, { decision: 'accept' })).rejects.toThrow('请求已更新');
    await service.respond(req.request_id, { taskId, runId: h.runId, generation: 1, revision: 1 }, { decision: 'accept' });
    expect(instances[0].responses).toEqual([['7', { decision: 'accept' }]]);
    expect(db.prepare('SELECT status FROM agent_requests').get()).toEqual({ status: 'resolved' });
    await expect(service.respond(req.request_id, { taskId, runId: h.runId, generation: 1, revision: 1 }, { decision: 'accept' })).rejects.toThrow('请求已结束');
    // 第二个请求在运行退出时退役，进行中的回合记未知
    instances[0].emit({ type: 'request', requestKey: '8', kind: 'file_approval', payload: {} });
    instances[0].emit({ type: 'exit', code: 1, signal: null });
    expect(db.prepare("SELECT status FROM agent_requests WHERE json_extract(origin_json,'$.nativeRequest')='8'").get()).toEqual({ status: 'retired' });
    expect(db.prepare("SELECT state,error_code FROM capability_runs WHERE run_id=?").get(h.runId)).toEqual({ state: 'failed', error_code: 'EXIT_1' });
    expect(db.prepare("SELECT status,error_code FROM agent_turns").get()).toEqual({ status: 'unknown', error_code: 'RUN_ENDED' });
  });

  it('A11 forwards a Codex form answer to the native session without persisting the secret field', async () => {
    const { db, service, base, instances, taskId } = setup();
    const run = await service.open(base);
    await service.submit(run.runId, { clientInputId: 'form', text: 'Ask me' });
    instances[0].emit({ type: 'request', requestKey: 'form', kind: 'user_input', payload: {
      method: 'item/tool/requestUserInput', params: { questions: [{ id: 'plain' }, { id: 'secret', isSecret: true }] },
    } });
    const { request_id } = db.prepare('SELECT request_id FROM agent_requests').get() as { request_id: string };
    const result = { answers: { plain: { answers: ['ordinary answer'] }, secret: { answers: ['synthetic-secret'] } } };
    await service.respond(request_id, { taskId, runId: run.runId, generation: 1, revision: 1 }, result);
    expect(instances[0].responses).toEqual([['form', result]]);
    const row = db.prepare('SELECT status,decision_ref FROM agent_requests').get() as { status: string; decision_ref: string };
    expect(row.status).toBe('resolved');
    expect(row.decision_ref).toContain('ordinary answer');
    expect(row.decision_ref).not.toContain('synthetic-secret');
    expect(db.serialize().includes(Buffer.from('synthetic-secret'))).toBe(false);
  });

  it('宿主回应期间原生侧发出的结束通知不把请求记成退役', async () => {
    const { db, service, base, instances, taskId } = setup();
    const h = await service.open(base);
    await service.submit(h.runId, { clientInputId: 'a', text: 'x' });
    instances[0].respond = async (k: string) => { instances[0].emit({ type: 'request.resolved', requestKey: k }); };
    instances[0].emit({ type: 'request', requestKey: '5', kind: 'command_approval', payload: {} });
    const { request_id } = db.prepare('SELECT request_id FROM agent_requests').get() as { request_id: string };
    await service.respond(request_id, { taskId, runId: h.runId, generation: 1, revision: 1 }, { decision: 'decline' });
    expect(db.prepare('SELECT status,decision_ref FROM agent_requests').get()).toEqual({ status: 'resolved', decision_ref: JSON.stringify({ decision: 'decline' }) });
  });

  it('回合结束时本回合挂起的原生请求退役；原生自行结束的请求不算用户回应', async () => {
    const { db, service, base, instances } = setup();
    const h = await service.open(base);
    await service.submit(h.runId, { clientInputId: 'a', text: 'x' });
    instances[0].emit({ type: 'request', requestKey: '1', kind: 'command_approval', payload: {} });
    instances[0].emit({ type: 'request', requestKey: '2', kind: 'command_approval', payload: {} });
    instances[0].emit({ type: 'request.resolved', requestKey: '1' });
    instances[0].emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: 'interrupted' });
    expect(db.prepare("SELECT json_extract(origin_json,'$.nativeRequest') AS k,status FROM agent_requests ORDER BY k").all()).toEqual([{ k: '1', status: 'retired' }, { k: '2', status: 'retired' }]);
  });

  it.each(['completed', 'interrupted', 'failed', 'exit', 'restart'] as const)(
    'A60 settles foreground tools without a native outcome when the turn ends (%s)', async ending => {
      const { db, store, service, base, instances, taskId } = setup();
      const run = await service.open(base);
      const native = instances[0];
      await service.submit(run.runId, { clientInputId: 'a60-turn', text: '开始' });
      const turn = store.turnByClientInput(taskId, 'a60-turn')!;
      const start = (item: object) => native.emit({ type: 'native', name: 'item/started', payload: { turnId: 'nt-1', item } });
      start({ id: 'foreground', type: 'commandExecution', command: 'ls', aggregatedOutput: 'partial' });
      start({ id: 'mcp', type: 'mcpToolCall', tool: 'inspect' });
      native.emit({ type: 'item.completed', nativeItemId: 'done', itemType: 'commandExecution', payload: { id: 'done', type: 'commandExecution', command: 'pwd', status: 'completed', exitCode: 0 } });
      native.emit({ type: 'node.state', nodeId: 'background', state: 'running' });
      native.emit({ type: 'request', requestKey: 'approval', kind: 'command_approval', payload: {} });
      const request = store.requestByNative(run.runId, 'approval') as { request_id: string };
      const before = store.items(taskId).find(i => i.payload.command === 'ls')!;
      expect(before).toMatchObject({ terminal: null, payload: { status: 'running', output: 'partial' } });
      const changes: unknown[] = [];
      store.subscribe(event => { if (event.itemId === before.itemId) changes.push(event); });

      if (ending === 'exit') native.emit({ type: 'exit', code: 1, signal: null });
      else if (ending === 'restart') store.recoverOrphanRuns('host-after-crash');
      else native.emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: ending });

      expect(store.turn(turn.turn_id)?.status).toBe(ending === 'exit' || ending === 'restart' ? 'unknown' : ending);
      expect(store.request(request.request_id)?.status).toBe('retired');
      expect(store.items(taskId)).toEqual(expect.arrayContaining([
        expect.objectContaining({ itemId: before.itemId, terminal: 'unconfirmed', payload: before.payload }),
        expect.objectContaining({ type: 'tool_call', terminal: 'unconfirmed' }),
        expect.objectContaining({ terminal: 'completed', payload: expect.objectContaining({ command: 'pwd', exitCode: 0 }) }),
      ]));
      expect(changes).toEqual([expect.objectContaining({ type: 'item.updated', itemId: before.itemId })]);
      if (ending === 'exit') return; // The original native group has exited.
      expect(db.prepare("SELECT terminal_state FROM agent_items WHERE node_id='background'").get()).toEqual({ terminal_state: null });
      if (ending === 'restart') return; // Detached node recovery waits for verified process exit.

      start({ id: 'foreground', type: 'commandExecution', command: 'ls' });
      expect(store.items(taskId).find(i => i.itemId === before.itemId)).toMatchObject({ terminal: 'unconfirmed', payload: before.payload });
      native.emit({ type: 'item.completed', nativeItemId: 'foreground', itemType: 'commandExecution', payload: { id: 'foreground', type: 'commandExecution', command: 'ls', status: 'completed', exitCode: 0 } });
      expect(store.items(taskId).find(i => i.itemId === before.itemId)).toMatchObject({ terminal: 'completed', payload: { exitCode: 0 } });
    },
  );

  it('A60 repairs a legacy terminal turn without changing or deleting its tool artifact', async () => {
    const { db, service, base, taskId } = setup();
    const run = await service.open(base);
    await service.submit(run.runId, { clientInputId: 'legacy-tool', text: '开始' });
    const dir = mkdtempSync(join(tmpdir(), 'agent-terminal-item-'));
    try {
      const store = new AgentStore(db, { artifactDir: dir });
      const turn = store.turnByClientInput(taskId, 'legacy-tool')!;
      const payload = { name: 'inspect', status: 'running', output: '原文'.repeat(200_000) };
      const itemId = store.upsertItem({ taskId, turnId: turn.turn_id, runId: run.runId,
        nativeKey: 'legacy', type: 'tool_call', payload });
      const before = store.itemById(taskId, itemId)!;
      expect(JSON.parse(before.payloadJson)).toHaveProperty('artifact.file');
      db.prepare("UPDATE agent_turns SET status='interrupted' WHERE turn_id=?").run(turn.turn_id);

      store.recoverOrphanRuns('host-1');

      expect(store.items(taskId).find(i => i.itemId === itemId)).toMatchObject({ terminal: 'unconfirmed' });
      expect(store.itemById(taskId, itemId)).toEqual(before);
      expect(store.readItemBody(taskId, itemId)).toEqual({ revision: before.revision, text: JSON.stringify(payload) });
      const watermark = store.watermark(taskId);
      store.recoverOrphanRuns('host-1');
      expect(store.watermark(taskId)).toBe(watermark);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each(['completed', 'forced'] as const)('父回合停止后，继续等待原生子收口或由用户强制停止（%s）', async childEnd => {
    const { store, service, base, instances } = setup();
    const h = await service.open(base);
    const native = instances[0];
    await service.submit(h.runId, { clientInputId: 'parent-input', text: '开始' });
    native.emit({ type: 'node.state', nodeId: 'active-child', state: 'running' });
    await service.interrupt(h.runId, true);
    const stop = service.stopProgress(base.taskId)!;
    native.emit({ type: 'turn.completed', nativeTurnId: 'nt-1', status: 'interrupted' });
    expect(service.stopProgress(base.taskId)).toEqual(stop);
    expect(service.nativeBusy(h.runId)).toBe(true);
    expect(native.closed).toBe(false);
    if (childEnd === 'completed') {
      native.emit({ type: 'node.state', nodeId: 'active-child', state: 'completed' });
      expect(service.stopProgress(base.taskId)).toBeNull();
      expect(native.closed).toBe(false);
      return;
    }
    const clock = vi.spyOn(Date, 'now');
    try {
      clock.mockReturnValue(stop.forceAt - 1);
      await expect(service.forceStop(base.taskId, h.runId, stop.requestedAt)).rejects.toThrow('仍在等待原生响应');
      clock.mockReturnValue(stop.forceAt);
      expect(native.closed).toBe(false);
      await service.forceStop(base.taskId, h.runId, stop.requestedAt);
      expect(native.closed).toBe(true);
      expect(store.run(h.runId)?.state).toBe('stopped');
      expect(service.stopProgress(base.taskId)).toBeNull();
    } finally {
      clock.mockRestore();
    }
  });

  it('正常关闭：运行记 stopped；打开失败记 failed 且不留在线运行', async () => {
    const { db, service, base, instances } = setup();
    const h = await service.open(base);
    await service.close(h.runId);
    expect(instances[0].closed).toBe(true);
    expect(db.prepare('SELECT state,error_code,ended_at IS NOT NULL AS e FROM capability_runs WHERE run_id=?').get(h.runId)).toEqual({ state: 'stopped', error_code: null, e: 1 });
    const drivers = (service as any).deps.drivers as Map<DriverId, AgentDriver>;
    drivers.set('codex-app-server', { id: 'codex-app-server', command: 'codex', create: () => { const i = new ScriptedInstance('codex-app-server'); i.open = async () => { throw new DriverError('EXITED', '无法启动 Codex'); }; return i; } });
    await expect(service.open(base)).rejects.toThrow('无法启动 Codex');
    expect(db.prepare("SELECT state,error_code FROM capability_runs WHERE generation=2").get()).toEqual({ state: 'failed', error_code: 'EXITED' });
    expect(service.active(h.runId)).toBeUndefined();
  });

  it('NR02：打开失败但原生进程已启动且未退出时保留占用，不准同任务新开运行', async () => {
    const { db, service, base } = setup();
    const drivers = (service as any).deps.drivers as Map<DriverId, AgentDriver>;
    drivers.set('codex-app-server', { id: 'codex-app-server', command: 'codex', create: () => { const i = new ScriptedInstance('codex-app-server'); i.open = async () => { i.emit({ type: 'process', pid: 555 }); throw new DriverError('PROTOCOL', 'thread 响应缺少 id'); }; i.close = async () => {}; return i; } });
    await expect(service.open(base)).rejects.toThrow('thread 响应缺少 id');
    expect(db.prepare('SELECT state FROM capability_runs').get()).toEqual({ state: 'stopping' });
    await expect(service.open(base)).rejects.toThrow('上一运行仍在退出');
  });

  it('已归档任务与旧任务不能打开运行', async () => {
    const { db, service, base } = setup();
    db.prepare("UPDATE agent_tasks SET archived_at='2026-11-17' WHERE task_id=?").run(base.taskId);
    await expect(service.open(base)).rejects.toThrow('任务已归档');
    db.exec("INSERT INTO tasks(id,cwd,runner,title,created_at,updated_at) VALUES('legacy','/w','claude','旧任务',1,1)");
    await expect(service.open({ ...base, taskId: 'legacy' })).rejects.toThrow('不是新任务');
  });
});

describe('DEV-04B AgentRunService managed transport (scripted native driver only)',()=>{
  const spec=compileManagedContext({soul:'fixture core',scope:'scope',sop:'sop',common:'rules'});
  const roots:string[]=[];
  afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
  function exact(f:ReturnType<typeof setup>,overrides:Partial<OpenRunInput>={}){
    const root=realpathSync(mkdtempSync(join(tmpdir(),'wy-native-launch-')));roots.push(root);
    const path=join(root,'owned-executable');writeFileSync(path,'#!/bin/sh\nexit 0\n',{mode:0o700});
    const stateRoot=join(root,'state');mkdirSync(stateRoot);
    const base:OpenRunInput={...f.base,...overrides,executable:{path,version:overrides.executable?.version??f.base.executable.version},cwd:root,stateRoot,model:'fixture-model',managedEffort:'high'};
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(root,base.taskId);
    const selected=f.store.task(base.taskId)!;
    expect(f.store.updateSelection(base.taskId,{driverId:base.driverId,profileId:base.profileId,model:base.model,effort:base.managedEffort,tier:base.tier},selected.selection_revision).ok).toBe(true);
    const observation=observeManagedNativeLaunch(base);
    const capability:ManagedContextCapability={proofId:'synthetic',proofDigest:sha256('synthetic'),driverId:base.driverId,executableDigest:observation.executableDigest,version:base.executable.version,
      configurationDigest:observation.configurationDigest,channel:'developer-instructions',continuity:'native-persistent',staticProof:sha256('role'),manualCompressionProof:sha256('manual'),automaticCompressionProof:sha256('auto'),
      currentReadProof:sha256('read'),effectBoundaryProof:sha256('effect'),frozenRestoreProof:sha256('restore'),notification:{kind:'none'}};
    const verified=vi.fn<NonNullable<ManagedRunLaunchContext['verifyEffectiveLaunch']>>(()=>true);
    const input:OpenRunInput={...base,managedContext:{spec,capability,verifyEffectiveLaunch:verified}};
    const choice={model:observation.model,effort:observation.effort??undefined,tier:observation.tier};
    return {base,input,capability,observation,verified,choice,root,path};
  }
  it('keeps managed role distinct from ordinary native history and requires host dispatch receipt',async()=>{
    const f=setup();const ordinary=await f.service.open(f.base);await f.service.close(ordinary.runId);
    const x=exact(f),run=await f.service.open(x.input);
    try{
      expect(run.bindingId).not.toBe(ordinary.bindingId);
      expect(f.instances.at(-1)?.opened?.managedContext?.roleBundleDigest).toBe(spec.roleBundleDigest);
      expect(x.verified).toHaveBeenCalledTimes(1);
      const queued=f.store.acceptTurn({taskId:f.taskId,clientInputId:'host-test',text:'read fixed current context',sourceKind:'system'});
      const input={clientInputId:'host-test',text:'read fixed current context',...x.choice};
      await expect(f.service.dispatch(run.runId,queued.turn.turn_id,input)).rejects.toThrow('原宿主准入');
      await expect(f.service.dispatch(run.runId,queued.turn.turn_id,{...input,context:'not static'},async()=>true)).rejects.toThrow('历史');
      expect(f.instances.at(-1)?.turns).toHaveLength(0);
      expect(await f.service.dispatch(run.runId,queued.turn.turn_id,input,async()=>false)).toBeNull();
      expect(f.instances.at(-1)?.turns).toHaveLength(0);
      expect(await f.service.dispatch(run.runId,queued.turn.turn_id,input,async()=>true)).toMatchObject({nativeTurnId:'nt-1'});
    }finally{await f.service.close(run.runId);}
  });
  it('A004 sends an exact read-only Codex subscription through the original Task and private directory checks',async()=>{
    const f=setup();
    const binding:CodexSubscriptionBinding={schema:1,version:'0.173.0',profileId:f.base.profileId,
      scopeDigest:sha256('scope'),profileScopeDigest:sha256('profile'),accountDigest:sha256('account'),
      model:'fixture-model',requestedEffort:'high',effectiveEffort:'high',offeringDigest:sha256('offering')};
    const x=exact(f,{executable:{...f.base.executable,version:binding.version},readOnly:true,assertCurrent:vi.fn(),
      codexSubscriptionBinding:binding,compatibility:{source:'login',governedWorkIsolation:1,codexSubscriptionBinding:codexSubscriptionContinuationBinding(binding)}});
    const workDirectory={workId:'unrelated-work',bindingId:'not-the-original-binding',receiptDigest:sha256('receipt'),
      execution:x.observation.cwd,source:{...x.observation.cwd,directoryId:'unrelated-directory'}};
    await expect(f.service.open({...x.input,workDirectory})).rejects.toThrow('原任务和实际私有运行目录无法同时核对');
    await expect(f.service.open({...x.input,workDirectory,readOnly:false})).rejects.toThrow();
    await expect(f.service.open({...x.input,workDirectory,assertCurrent:undefined})).rejects.toThrow('原任务的独立运行目录仅限已核宿主只读会话');
    expect(f.instances).toHaveLength(0);
    expect(f.db.prepare('SELECT count(*) FROM capability_runs').pluck().get()).toBe(0);
  });
  it('retains the exact run and safe reason when a Codex subscription is rejected before thread open',async()=>{
    const f=setup();
    const binding:CodexSubscriptionBinding={schema:1,version:'0.173.0',profileId:f.base.profileId,
      scopeDigest:sha256('scope'),accountDigest:sha256('account'),model:'fixture-model',requestedEffort:'high',
      effectiveEffort:'high',offeringDigest:sha256('offering')};
    const x=exact(f,{executable:{...f.base.executable,version:binding.version},codexSubscriptionBinding:binding,
      compatibility:{source:'login',codexSubscriptionBinding:codexSubscriptionContinuationBinding(binding)}});
    const drivers=(f.service as any).deps.drivers as Map<DriverId,AgentDriver>;
    drivers.set('codex-app-server',{id:'codex-app-server',command:'controlled-only',create:()=>{
      const instance=new ScriptedInstance('codex-app-server');
      instance.open=async()=>{
        instance.emit({type:'native',name:'host/codex-subscription-binding',payload:{phase:'open',matched:false,reason:'account-mismatch'}});
        instance.emit({type:'codex-subscription-check',observation:{phase:'open',matched:false,reason:'account-read-timeout'}});
        throw new DriverError('REJECTED','fixture account verification rejected');
      };
      return instance;
    }});
    await expect(f.service.open(x.input)).rejects.toThrow('fixture account verification rejected');
    const run=f.db.prepare('SELECT run_id,binding_id,generation FROM capability_runs WHERE task_id=?').get(f.taskId) as
      {run_id:string;binding_id:string;generation:number};
    const rows=f.db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='run.codex_subscription_checked'").pluck().all(f.taskId) as string[];
    expect(rows.map(row=>JSON.parse(row))).toEqual([{schema:1,runId:run.run_id,bindingId:run.binding_id,generation:run.generation,
      turnId:null,phase:'open',matched:false,reason:'account-read-timeout'}]);
    expect(f.db.prepare('SELECT count(*) FROM agent_turns').pluck().get()).toBe(0);
  });
  it.each([
    {refusal:new DriverError('REJECTED','原专用本机服务器来源、能力或认证不符'),closes:true},
    {refusal:new DriverError('STATE','接续确认后原运行状态已变化'),closes:false},
  ])('settles the idle managed Codex reader after pre-turn preparation fails (closes=$closes)',async({refusal,closes})=>{
    const f=setup();
    const account:CodexSubscriptionBinding={schema:1,version:'0.173.0',profileId:f.base.profileId,
      scopeDigest:sha256('scope'),accountDigest:sha256('account'),model:'fixture-model',requestedEffort:'high',
      effectiveEffort:'high',offeringDigest:sha256('offering')};
    const x=exact(f,{executable:{...f.base.executable,version:account.version},readOnly:true,codexSubscriptionBinding:account,
      compatibility:{source:'login',codexSubscriptionBinding:codexSubscriptionContinuationBinding(account)}});
    const prepareManagedSubscriptionTurn=vi.fn(async()=>{throw refusal;});
    const drivers=(f.service as unknown as {deps:{drivers:Map<DriverId,AgentDriver>}}).deps.drivers;
    drivers.set('codex-app-server',{id:'codex-app-server',command:'fixture-only',create:()=>{
      const instance=new ScriptedInstance('codex-app-server');
      const open=instance.open.bind(instance);
      instance.open=async options=>({...await open(options),nativeSelection:{model:account.model,effort:account.effectiveEffort}});
      Object.assign(instance,{prepareManagedSubscriptionTurn});
      f.instances.push(instance);
      return instance;
    }});
    const run=await f.service.open(x.input),instance=f.instances[0];
    const input={clientInputId:'managed-reader-catalogue-refusal',text:'read current contract',...x.choice};
    const {turn}=f.store.acceptTurn({taskId:f.taskId,...input,sourceKind:'system'});
    const issue=vi.fn(async()=>true);
    try{
      await expect(f.service.dispatch(run.runId,turn.turn_id,input,issue)).rejects.toBe(refusal);
      expect(prepareManagedSubscriptionTurn).toHaveBeenCalledOnce();
      expect(issue).not.toHaveBeenCalled();
      expect(instance.turns).toHaveLength(0);
      expect(f.store.turn(turn.turn_id)).toMatchObject({status:'accepted',run_id:null,native_turn_id:null,started_at:null});
      expect(instance.closed).toBe(closes);
      expect(f.store.run(run.runId)?.state).toBe(closes?'stopped':'active');
    }finally{await f.service.close(run.runId);}
  });
  it('rejects unverified native version and incompatible actual role channel',async()=>{
    const f=setup(),x=exact(f);
    await expect(f.service.open({...x.input,managedContext:{...x.input.managedContext!,capability:{...x.capability,version:'other-version'}}})).rejects.toThrow('能力凭据');
    expect(f.instances).toHaveLength(0);
    await expect(f.service.open({...x.input,managedContext:{...x.input.managedContext!,capability:{...x.capability,channel:'session-system-append'}}})).rejects.toThrow('通道');
  });
  it('R35/A094 a fourth independent registered fixture adapter declares its actual tier and common context; no vendor fallback or undeclared grant',async()=>{
    const f=setup(),id='independent-text-fixture' as DriverId,instances:ScriptedInstance[]=[];
    const declared={...evaluateCapabilities('codex-app-server','0.169.0').capabilities};
    const make=(permissions:boolean)=>new AgentRunService({store:f.store,drivers:new Map([[id,{id,command:'fixture-only',
      ...(permissions?{permissions:{supportedTiers:['ask'] as const},capabilities:()=>declared}:{}),
      create:()=>{const i=new ScriptedInstance(id);instances.push(i);return i;}}]]),
      processes:{read:pid=>({pid,startedAt:'fixture-native-process'}),state:()=> 'running'},host:{instanceId:'fixture-host',pid:process.pid,startedAt:null}});
    const taskId=f.store.createTask({projectId:'p1',dirId:null,cwd:'/fixture',title:'Independent fixture',selection:{driverId:id,profileId:'fixture-profile',tier:'ask'}});
    const x=exact(f,{taskId,driverId:id,profileId:'fixture-profile',executable:{path:'/fixture/driver',version:'1.0.0'}});
    await expect(make(false).open(x.input)).rejects.toThrow('权限档位');expect(instances).toHaveLength(0);
    const service=make(true);await expect(service.open({...x.input,tier:'full'})).rejects.toThrow('权限档位');expect(instances).toHaveLength(0);
    const run=await service.open(x.input);
    try{
      expect(run.driverId).toBe(id);expect(f.store.task(taskId)?.selection_json).toContain(id);
      expect(service.active(run.runId)?.managedContext?.transport?.roleBundleDigest).toBe(spec.roleBundleDigest);
      const turn=f.store.acceptTurn({taskId,clientInputId:'fixture-current',text:'read current contract',sourceKind:'system'});
      const input={clientInputId:'fixture-current',text:'read current contract',...x.choice};
      await expect(service.dispatch(run.runId,turn.turn.turn_id,input)).rejects.toThrow('原宿主准入');
      expect(await service.dispatch(run.runId,turn.turn.turn_id,input,async()=>true)).toMatchObject({nativeTurnId:'nt-1'});
    }finally{await service.close(run.runId);}
  });

  // Original DEV27a red assertions retained; only the now-required exact
  // launch/authority fixture is supplied for the positive control.
  it('A088 does not open or persist a native run with a wrong executable byte digest',async()=>{
    const f=setup(),x=exact(f);
    await expect(f.service.open({...x.input,managedContext:{...x.input.managedContext!,capability:{...x.capability,executableDigest:sha256('other bytes')}}})).rejects.toThrow('凭据');
    expect(f.instances).toHaveLength(0);expect(f.db.prepare('SELECT count(*) n FROM capability_runs').pluck().get()).toBe(0);
  });
  it('A088 does not open a same-version executable with a wrong concrete configuration digest',async()=>{
    const f=setup(),x=exact(f);
    await expect(f.service.open({...x.input,managedContext:{...x.input.managedContext!,capability:{...x.capability,configurationDigest:sha256('another actual configuration')}}})).rejects.toThrow('凭据');
    expect(f.instances).toHaveLength(0);expect(f.db.prepare('SELECT count(*) n FROM capability_runs').pluck().get()).toBe(0);
  });
  it('A088 cannot use the ordinary submit helper to accept a new managed input before the real host gate',async()=>{
    const f=setup(),x=exact(f),run=await f.service.open(x.input);
    try{await expect(f.service.submit(run.runId,{clientInputId:'wrong-entry',text:'ordinary input'})).rejects.toThrow('受管');expect(f.store.queuedTurns(f.taskId)).toHaveLength(0);}
    finally{await f.service.close(run.runId);}
  });
  it('A088 does not call the durable issuance callback on an unqualified changed model or tier',async()=>{
    const f=setup(),x=exact(f),run=await f.service.open(x.input);
    try{
      const q=f.store.acceptTurn({taskId:f.taskId,clientInputId:'qualified-original',text:'original input',sourceKind:'system'}),gate=vi.fn(async()=>true);
      const input={clientInputId:'qualified-original',text:'original input',...x.choice};
      for(const bad of [{model:'other-model',tier:'full' as const},{model:'other-model'},{effort:'low'},{tier:'full' as const}]){
        await expect(f.service.dispatch(run.runId,q.turn.turn_id,{...input,...bad},gate)).rejects.toThrow();
        expect(gate).not.toHaveBeenCalled();expect(f.store.turn(q.turn.turn_id)?.status).toBe('accepted');expect(f.instances[0].turns).toHaveLength(0);
      }
      expect(await f.service.dispatch(run.runId,q.turn.turn_id,input,gate)).toMatchObject({nativeTurnId:'nt-1'});
    }finally{await f.service.close(run.runId);}
  });
  it('A088 binds private physical roots, launch arguments, exact environment and selected model/effort; receipt never includes raw env',async()=>{
    const f=setup(),x=exact(f,{env:{PATH:'/bin',FIXTURE_LOCAL_SENTINEL:'synthetic-private-value'}});
    const other=join(x.root,'other');mkdirSync(other);
    for(const delta of [{cwd:other},{stateRoot:other},{extraArgs:['fixture-flag']},{settingSources:['project'] as const},
      {env:{...x.input.env,FIXTURE_LOCAL_SENTINEL:'changed'}},{profileId:'other-profile'},{model:'other-model'},{managedEffort:'low'}])
      expect(observeManagedNativeLaunch({...x.input,...delta}).configurationDigest).not.toBe(x.observation.configurationDigest);
    const run=await f.service.open(x.input);
    try{
      const event=f.db.prepare("SELECT payload FROM agent_events WHERE event_type='managed_context.launch_observed'").pluck().get() as string;
      expect(event).not.toContain('synthetic-private-value');expect(JSON.parse(event)).toMatchObject({executableDigest:x.observation.executableDigest,configurationDigest:x.observation.configurationDigest,effectiveConfigurationDigest:f.service.active(run.runId)?.managedEffectiveLaunch?.effectiveConfigurationDigest});
    }finally{await f.service.close(run.runId);}
  });
  it('A088 refuses missing or false final effective authority and cancels the private launch before native open',async()=>{
    const f=setup(),x=exact(f);
    await expect(f.service.open({...x.input,managedContext:{spec,capability:x.capability}})).rejects.toThrow('尚未核证');
    expect(f.instances).toHaveLength(0);
    const cancel=vi.fn(async()=>{}),verify=vi.fn<NonNullable<ManagedRunLaunchContext['verifyEffectiveLaunch']>>((_obs,options)=>{expect(options.env.PRIVATE_BRIDGE).toBe('synthetic-bridge');return false;});
    await expect(f.service.open({...x.input,managedContext:{spec,capability:x.capability,verifyEffectiveLaunch:verify},integrate:async()=>({env:{PRIVATE_BRIDGE:'synthetic-bridge'},cancelBeforeFork:cancel})})).rejects.toThrow('尚未核证');
    expect(verify).toHaveBeenCalledTimes(1);expect(cancel).toHaveBeenCalledTimes(1);
    expect(f.instances[0].opened).toBeUndefined();expect(f.db.prepare("SELECT count(*) FROM agent_events WHERE event_type='managed_context.launch_observed'").pluck().get()).toBe(0);
  });
  it('A088 refuses post-observation reconfiguration of actual final arguments by a host adapter',async()=>{
    const f=setup(),x=exact(f);
    await expect(f.service.open({...x.input,managedContext:{spec,capability:x.capability,verifyEffectiveLaunch:(_obs,options)=>{options.env.FIXTURE_DRIFT='changed';return true;}}})).rejects.toThrow('核证期间已变化');
    expect(f.instances[0].opened).toBeUndefined();
  });
  it('A027 gives host approval precedence for the native writer profile and rejects conflicting integration permissions',async()=>{
    const f=setup(),x=exact(f),nativeGitAuthor={receiptDigest:sha256('prepared'),commandDigest:sha256('fixed-command'),
      codex:{profile:'wy_author_fixture',configSha256:sha256('local-profile'),filesystem:{[x.root]:'write' as const}}};
    const input={...x.input,managedContext:{...x.input.managedContext!,nativeGitAuthor}};
    const cancelBeforeFork=vi.fn(async()=>{});
    await expect(f.service.open({...input,integrate:async()=>({codexCliPermissions:'unrelated_cli_scope',cancelBeforeFork})}))
      .rejects.toThrow('作者具名权限');
    expect(x.verified).not.toHaveBeenCalled();
    expect(cancelBeforeFork).toHaveBeenCalledOnce();
    expect(f.instances[0].opened).toBeUndefined();

    const run=await f.service.open(input);
    try{
      expect(x.verified).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({codexCliPermissions:nativeGitAuthor.codex.profile,nativeGitAuthor}));
      expect(f.instances.at(-1)?.opened).toMatchObject({codexCliPermissions:nativeGitAuthor.codex.profile,nativeGitAuthor});
    }finally{await f.service.close(run.runId);}
  });
  it('A027 prepares the author executor with the host-owned accepted turn and original native session before issuance',async()=>{
    const f=setup(),x=exact(f),nativeGitAuthor={receiptDigest:sha256('prepared'),commandDigest:sha256('fixed-command'),
      codex:{profile:'wy_author_fixture',configSha256:sha256('local-profile'),filesystem:{[x.root]:'write' as const}}};
    const lease={url:'ws://127.0.0.1:42317',token:'controlled_lease_fixture_only_0123456',ready:Promise.resolve(true),
      assertCurrent:vi.fn(),activate:vi.fn(),revoke:vi.fn()};
    const acquire=vi.fn<NonNullable<ManagedRunLaunchContext['prepareNativeGitExecutor']>>(async()=>lease);
    const run=await f.service.open({...x.input,managedContext:{...x.input.managedContext!,nativeGitAuthor,prepareNativeGitExecutor:acquire}});
    const instance=f.instances.at(-1)!;
    const prepare=vi.fn<NonNullable<DriverInstance['prepareNativeGitAuthorTurn']>>(async(_choice,original)=>{
      expect(await original()).toBe(lease);
      return {assertCurrent:lease.assertCurrent,discard:lease.revoke};
    });
    Object.assign(instance,{prepareNativeGitAuthorTurn:prepare});
    try{
      const input={clientInputId:'approved-host-writer',text:'read fixed current context',...x.choice};
      const {turn}=f.store.acceptTurn({taskId:f.taskId,...input,sourceKind:'system'});
      const issue=vi.fn(async(assertCurrent?:()=>void)=>{
        expect(prepare).toHaveBeenCalledOnce();
        expect(acquire).toHaveBeenCalledExactlyOnceWith({taskId:f.taskId,runId:run.runId,bindingId:run.bindingId,generation:run.generation,
          turnId:turn.turn_id,clientInputId:input.clientInputId,nativeSessionId:f.store.binding(run.bindingId)?.native_id,permit:nativeGitAuthor});
        expect(instance.turns).toHaveLength(0);
        assertCurrent?.();
        return false;
      });
      await expect(f.service.dispatch(run.runId,turn.turn_id,input,issue)).resolves.toBeNull();
      expect(f.store.turn(turn.turn_id)?.status).toBe('accepted');
      expect(lease.revoke).toHaveBeenCalledOnce();
    }finally{await f.service.close(run.runId);}
  });
  it.each([
    {error:Object.assign(new Error('missing pinned writer package manifest'),{code:'ENOENT'}),closes:true},
    {error:new DriverError('STATE','native session is temporarily busy'),closes:false},
  ])('settles the idle author session after an executor preparation error (closes=$closes)',async({error,closes})=>{
    const f=setup(),x=exact(f);
    const nativeGitAuthor={receiptDigest:sha256('prepared'),commandDigest:sha256('fixed-command'),
      codex:{profile:'wy_author_fixture',configSha256:sha256('local-profile'),filesystem:{[x.root]:'write' as const}}};
    const prepareNativeGitExecutor=vi.fn(async()=>{throw error;});
    const run=await f.service.open({...x.input,managedContext:{...x.input.managedContext!,nativeGitAuthor,prepareNativeGitExecutor}});
    const instance=f.instances.at(-1)!;
    const prepareNativeGitAuthorTurn:NonNullable<DriverInstance['prepareNativeGitAuthorTurn']>=async(_choice,prepare)=>{
      await prepare();
      throw new Error('Expected executor acquisition to reject');
    };
    Object.assign(instance,{prepareNativeGitAuthorTurn});
    const input={clientInputId:'author-setup-failure',text:'read fixed current context',...x.choice};
    const {turn}=f.store.acceptTurn({taskId:f.taskId,...input,sourceKind:'system'});
    const issue=vi.fn(async()=>true);
    try{
      await expect(f.service.dispatch(run.runId,turn.turn_id,input,issue)).rejects.toBe(error);
      expect(prepareNativeGitExecutor).toHaveBeenCalledOnce();
      expect(issue).not.toHaveBeenCalled();
      expect(instance.turns).toHaveLength(0);
      expect(f.store.turn(turn.turn_id)).toMatchObject({status:'accepted',run_id:null,native_turn_id:null,started_at:null});
      expect(instance.closed).toBe(closes);
      expect(f.store.run(run.runId)?.state).toBe(closes?'stopped':'active');
    }finally{await f.service.close(run.runId);}
  });
  it('A088 same-version executable replacement between qualification and open cannot start a different physical file',async()=>{
    const f=setup(),x=exact(f),replacement=join(x.root,'replacement');
    writeFileSync(replacement,'#!/bin/sh\nexit 1\n',{mode:0o700});
    await expect(f.service.open({...x.input,integrate:async()=>({beforeFork:async()=>{renameSync(replacement,x.path);}})})).rejects.toThrow('凭据');
    expect(x.verified).not.toHaveBeenCalled();expect(f.instances[0].opened).toBeUndefined();
  });
  it('A088 does not accept an actual driver acknowledgement that reports another model or effort',async()=>{
    const f=setup(),x=exact(f),drivers=(f.service as unknown as {deps:{drivers:Map<DriverId,AgentDriver>}}).deps.drivers;
    drivers.set('codex-app-server',{id:'codex-app-server',command:'fixture-only',create:()=>{
      const i=new ScriptedInstance('codex-app-server'),original=i.open.bind(i);
      i.open=async o=>({...await original(o),nativeSelection:{model:'fixture-model',effort:'low'}});
      f.instances.push(i);return i;
    }});
    await expect(f.service.open(x.input)).rejects.toThrow('实际模型/档位');
    expect(f.instances[0].opened).toBeDefined();expect(f.instances[0].turns).toHaveLength(0);
    expect(f.db.prepare("SELECT count(*) FROM agent_events WHERE event_type='run.session_ready'").pluck().get()).toBe(0);
  });
  it('A088 open run rechecks physical executable and original stored choice before any new issuance',async()=>{
    for(const drift of ['physical','selection'] as const){
      const f=setup(),x=exact(f),run=await f.service.open(x.input);
      const turn=f.store.acceptTurn({taskId:f.taskId,clientInputId:'original',text:'original',sourceKind:'system'}).turn;
      const gate=vi.fn(async()=>true);
      if(drift==='physical')writeFileSync(x.path,'different physical bytes');else{const s=f.store.task(f.taskId)!;expect(f.store.updateSelection(f.taskId,{effort:'low'},s.selection_revision).ok).toBe(true);}
      await expect(f.service.dispatch(run.runId,turn.turn_id,{clientInputId:'original',text:'original',...x.choice},gate)).rejects.toThrow('凭据');
      expect(gate).not.toHaveBeenCalled();expect(f.store.turn(turn.turn_id)?.status).toBe('accepted');expect(f.instances[0].turns).toHaveLength(0);
      await f.service.close(run.runId).catch(()=>{});
    }
  });
  it('A088 exact same managed binding resumes while ordinary history/goal/steer and permission-change paths do not bypass',async()=>{
    const f=setup(),x=exact(f),first=await f.service.open(x.input);
    const previous=f.store.acceptTurn({taskId:f.taskId,clientInputId:'prior',text:'prior',sourceKind:'system'}).turn;
    const started=await f.service.dispatch(first.runId,previous.turn_id,{clientInputId:'prior',text:'prior',...x.choice},async()=>true);
    expect(started?.nativeTurnId).toBeTruthy();
    f.instances[0].emit({type:'turn.completed',nativeTurnId:started!.nativeTurnId,status:'completed'});
    await f.service.close(first.runId);const second=await f.service.open(x.input),instance=f.instances.at(-1)!;
    try{
      expect(second.bindingId).toBe(first.bindingId);expect(instance.opened?.resumeNativeId).toBe('native-1');
      expect(instance.opened?.managedResumeTurnId).toBe(started!.nativeTurnId);
      await expect(f.service.injectHistory(second.runId,'old data')).rejects.toThrow('受管');
      await expect(f.service.command(second.runId,'compact')).rejects.toThrow('受管');
      await expect(f.service.configureGoalModel(second.runId,'other')).rejects.toThrow('受管');
      expect(f.service.goalAvailable(second.runId)).toBe(false);
      const turn=f.store.acceptTurn({taskId:f.taskId,clientInputId:'exact',text:'exact',sourceKind:'system'}).turn;
      await f.service.dispatch(second.runId,turn.turn_id,{clientInputId:'exact',text:'exact',...x.choice},async()=>true);
      instance.setTurnTier=vi.fn(async()=>true);
      await expect(f.service.steer(second.runId,turn.turn_id,{clientInputId:'steer',text:'not allowed'})).rejects.toThrow('受管');
      await f.service.changeTurnTier(second.runId,'full');expect(instance.setTurnTier).not.toHaveBeenCalled();
      instance.emit({type:'request',requestKey:'managed-fixture-approval',kind:'command_approval',payload:{command:'fixture-only'}});
      const req=f.db.prepare('SELECT request_id,revision FROM agent_requests').get() as {request_id:string;revision:number};
      await expect(f.service.respond(req.request_id,{taskId:f.taskId,runId:second.runId,generation:second.generation,revision:req.revision},{decision:'accept'})).rejects.toThrow('原工作授权入口');
      expect(instance.responses).toHaveLength(0);expect(f.store.request(req.request_id)?.status).toBe('pending');
    }finally{await f.service.close(second.runId);}
  });
  it.each(['A031 completed rework','A059 interrupted history'] as const)('%s verifies the original Codex writer before resume',async scenario=>{
    const f=setup();
    const selection:CodexSubscriptionBinding={schema:1,version:'0.173.0',profileId:f.base.profileId,
      scopeDigest:sha256('first attempt scope'),profileScopeDigest:sha256('same isolated profile'),accountDigest:sha256('same account'),
      model:'fixture-model',requestedEffort:'high',effectiveEffort:'high',offeringDigest:sha256('same offering')};
    const x=exact(f,{executable:{...f.base.executable,version:selection.version},tier:'ask'});
    const drivers=(f.service as unknown as {deps:{drivers:Map<DriverId,AgentDriver>}}).deps.drivers;
    drivers.set('codex-app-server',{id:'codex-app-server',command:'fixture-only',create:()=>{
      const instance=new ScriptedInstance('codex-app-server');
      const open=instance.open.bind(instance);
      instance.open=async options=>({...await open(options),nativeSelection:{model:selection.model,effort:selection.effectiveEffort}});
      f.instances.push(instance);
      return instance;
    }});
    const launch=(account:CodexSubscriptionBinding,attempt:string)=>{
      const permit={receiptDigest:sha256(attempt+' receipt'),commandDigest:sha256(attempt+' command'),
        codex:{profile:'wy_author_'+attempt,configSha256:sha256(attempt+' config'),filesystem:{[x.root]:'write' as const}}};
      const input={...x.input,codexSubscriptionBinding:account,compatibility:{source:'login',governedWorkIsolation:1,
        codexSubscriptionBinding:codexSubscriptionContinuationBinding(account),gitAuthorConfiguration:permit.codex.configSha256}};
      const observation=observeManagedNativeLaunch(input);
      return {...input,managedContext:{spec,nativeGitAuthor:permit,verifyEffectiveLaunch:x.verified,
        capability:{...x.capability,configurationDigest:observation.configurationDigest,
          proofId:'synthetic-'+attempt,proofDigest:sha256(attempt+' qualification')}}};
    };
    const firstInput=launch(selection,'first');
    const first=await f.service.open(firstInput);
    const {turn}=f.store.acceptTurn({taskId:f.taskId,clientInputId:'first-author-turn',text:'First version',sourceKind:'delegation'});
    const interrupted=scenario==='A059 interrupted history';
    f.store.dispatchTurn(turn.turn_id,first.runId,undefined,{clientInputId:turn.client_input_id,model:selection.model,effort:selection.effectiveEffort});
    f.store.startTurn(turn.turn_id,'original-native-author-turn',{nativeThreadId:'native-1',clientInputId:turn.client_input_id});
    f.store.endTurn(turn.turn_id,interrupted?'unknown':'completed',interrupted?'HOST_RESTARTED':null);
    await f.service.close(first.runId);
    const original=JSON.parse(f.db.prepare("SELECT payload FROM agent_events WHERE event_type='managed_context.launch_observed'").pluck().get() as string);
    const authorReworkResume={runId:first.runId,turnId:turn.turn_id,bindingId:first.bindingId,generation:first.generation,
      effectiveDigest:original.effectiveConfigurationDigest,preparedDigest:firstInput.managedContext.nativeGitAuthor.receiptDigest};
    const next={...selection,scopeDigest:sha256('fresh rework scope')},retry={...launch(next,'second'),authorReworkResume};
    const expectNotIssued=async (input:OpenRunInput)=>{
      await expect(f.service.open(input,'resume-only',first.bindingId)).resolves.toBeUndefined();
      expect(f.instances).toHaveLength(1);
    };
    await expectNotIssued({...retry,authorReworkResume:{...authorReworkResume,turnId:'wrong turn'}});
    await expectNotIssued({...launch({...next,accountDigest:sha256('other account')},'second'),authorReworkResume});
    await expectNotIssued({...retry,authorReworkResume:{...authorReworkResume,effectiveDigest:sha256('wrong original effect')}});
    if(interrupted){
      f.db.prepare("UPDATE capability_runs SET error_code='HOST_INTERRUPTED' WHERE run_id=?").run(first.runId);
      const history=()=>interruptedWriterHistory(f.store,f.taskId,x.root,authorReworkResume);
      expect(history()).toBeNull(); // thread acknowledgement and start alone do not suffice
      f.store.upsertItem({taskId:f.taskId,turnId:turn.turn_id,runId:first.runId,nativeKey:'retained-action',
        type:'command_execution',terminalState:'completed',payload:{text:'controlled operation'}});
      const proof=history();
      expect(proof).toMatchObject({bindingId:first.bindingId,generation:first.generation,turnId:turn.turn_id});
      expect(interruptedWriterHistory(f.store,f.taskId,x.root,{...authorReworkResume,effectiveDigest:sha256('other')})).toBeNull();
      expect(interruptedWriterHistory(f.store,f.taskId,x.root+'-other',authorReworkResume)).toBeNull();
      const rollback=Error('restore interrupted history');
      for(const query of [
        "UPDATE agent_bindings SET native_id='wrong-thread'",
        "UPDATE agent_turns SET client_input_id='other-key'",
        "UPDATE agent_tasks SET selection_json=json_set(selection_json,'$.model','another-model')",
        "UPDATE agent_events SET payload=json_set(payload,'$.codexUsageStart.nativeThreadId','other') WHERE event_type='turn.started'",
        "UPDATE agent_events SET payload=json_set(payload,'$.generation',2) WHERE event_type='managed_context.transport'",
        "UPDATE agent_events SET payload=json_set(payload,'$.errorCode','other') WHERE event_type='turn.ended'",
        "UPDATE agent_items SET terminal_state='unconfirmed' WHERE type='command_execution'",
      ]){
        expect(()=>f.db.transaction(()=>{
          expect(f.db.prepare(query).run().changes).toBe(1);
          expect(history()).toBeNull();
          throw rollback;
        })()).toThrow(rollback);
      }
      expect(history()).toEqual(proof);
      await expectNotIssued(retry); // local history alone is not an authorized new attempt
      expect(f.store.turn(turn.turn_id)?.status).toBe('unknown');
      const nextTurnId=f.store.acceptTurn({taskId:f.taskId,clientInputId:'delegate-next',text:'Current handoff',sourceKind:'system'}).turn.turn_id;
      const interrupted={nextTurnId,draftDigest:sha256('controlled draft'),historyDigest:proof!.historyDigest};
      const continuation={...retry,authorReworkResume:{...authorReworkResume,interrupted}};
      await expectNotIssued(continuation);
      // The real durable grant query is tested with the admission service.
      // Here only the claim is controlled, preserving the real Run history.
      const claim=vi.spyOn(interruptedWriters,'claimedWriterContinuation').mockReturnValue({attemptId:'next',previousId:'first',
        previousRun:first.runId,previousTurn:turn.turn_id,owner:'host-1',drain:'{}',drainDigest:sha256('drain'),
        draftDigest:interrupted.draftDigest,workspaceId:'controlled',workerId:'controlled',
        preparedDigest:retry.managedContext.nativeGitAuthor.receiptDigest});
      try{
        for(const key of ['historyDigest','draftDigest']){
          await expectNotIssued({...retry,authorReworkResume:{...authorReworkResume,interrupted:{...interrupted,[key]:sha256('different')}}});
        }
        const resumed=await f.service.open(continuation,'resume-only',first.bindingId);
        expect(resumed).toMatchObject({bindingId:first.bindingId,generation:2});
        try{
          expect(f.instances[1].opened).toMatchObject({resumeNativeId:'native-1',managedResumeTurnId:'original-native-author-turn'});
          expect(history()).toBeNull();
          expect(interruptedWriterHistory(f.store,f.taskId,x.root,authorReworkResume,'host-1')).toEqual(proof);
          expect(interruptedWriterHistory(f.store,f.taskId,x.root,authorReworkResume,'another-host')).toBeNull();
          expect(f.store.turn(turn.turn_id)?.status).toBe('unknown');
          expect(f.store.turn(nextTurnId)?.status).toBe('accepted');
        }finally{if(resumed)await f.service.close(resumed.runId);}
      }finally{claim.mockRestore();}
      return;
    }
    const resumed=await f.service.open(retry,'resume-only',first.bindingId);
    expect(resumed).toMatchObject({bindingId:first.bindingId,generation:2});
    try{
      expect(f.instances[1].opened).toMatchObject({resumeNativeId:'native-1',managedResumeTurnId:'original-native-author-turn',
        nativeGitAuthor:retry.managedContext.nativeGitAuthor});
      const ready=JSON.parse(f.db.prepare("SELECT payload FROM agent_events WHERE event_type='run.session_ready' ORDER BY seq DESC LIMIT 1").pluck().get() as string);
      expect(ready).toMatchObject({runId:resumed!.runId,bindingId:first.bindingId,resumed:true});
      expect(f.db.prepare('SELECT count(*) FROM agent_bindings').pluck().get()).toBe(1);
    }finally{if(resumed)await f.service.close(resumed.runId);}
  });
  it.each(['idle', 'unknown'] as const)('A062 holds the original managed binding when native history is unproven (%s)', async scenario => {
    const f = setup(), x = exact(f), first = await f.service.open(x.input);
    const original = f.store.binding(first.bindingId);
    expect(original).toMatchObject({ native_id: 'native-1', native_confirmed_at: expect.any(String) });
    const input = { taskId: f.taskId, clientInputId: 'original-key', text: 'Original private input', sourceKind: 'system' as const };
    let turnId: string | undefined;
    if (scenario === 'unknown') {
      const { turn } = f.store.acceptTurn(input);
      turnId = turn.turn_id;
      await f.service.dispatch(first.runId, turnId, { ...input, ...x.choice }, async () => true);
    }
    await f.service.close(first.runId);
    await expect(f.service.open(x.input)).rejects.toMatchObject({ code: 'REJECTED', message: expect.stringContaining('原生历史') });
    expect(f.instances).toHaveLength(1);
    expect(f.store.binding(first.bindingId)).toEqual(original);
    if (turnId) {
      expect(f.store.acceptTurn(input)).toMatchObject({ duplicate: true, turn: { turn_id: turnId, status: 'unknown' } });
    }
  });
  it('A089 uses only the prior business anchor after a verified manual terminal and holds unknown compaction on recovery',async()=>{
    const f=setup(),x=exact(f),run=await f.service.open(x.input),driver=f.instances.at(-1)!;
    try{
      const business=f.store.acceptTurn({taskId:f.taskId,clientInputId:'business-original',text:'Original private input',sourceKind:'system'}).turn;
      const first=await f.service.dispatch(run.runId,business.turn_id,{clientInputId:'business-original',text:'Original private input',...x.choice},async()=>true);
      expect(first?.nativeTurnId).toBeTruthy();
      driver.emit({type:'turn.completed',nativeTurnId:first!.nativeTurnId,status:'completed'});
      const accepted=(id:string)=>f.store.acceptTurn({taskId:f.taskId,clientInputId:id,text:'压缩上下文',sourceKind:'system',managedContextCompaction:true}).turn;
      Object.assign(driver,{compactManagedContext:async(issue:()=>void)=>{
        issue();
        return {outcome:'completed',nativeThreadId:'native-1',nativeTurnId:'compaction-original',nativeCompactionId:'exact-manual-item'};
      }});
      const manual=accepted('manual-original');
      await expect(f.service.dispatchManagedCompaction(run.runId,manual.turn_id,()=>{})).resolves.toMatchObject({outcome:'completed'});
      expect(f.store.latestDispatchedTurnForBinding(f.taskId,run.bindingId)).toEqual({native_turn_id:first!.nativeTurnId,status:'completed'});
      Object.assign(driver,{compactManagedContext:async(issue:()=>void)=>{issue();throw Error('Original compact terminal unknown');}});
      const lost=accepted('manual-unknown');
      await expect(f.service.dispatchManagedCompaction(run.runId,lost.turn_id,()=>{})).rejects.toThrow('Original compact terminal unknown');
      expect(f.store.latestDispatchedTurnForBinding(f.taskId,run.bindingId)).toEqual({native_turn_id:null,status:'unknown'});
      await expect(f.service.open(x.input)).rejects.toMatchObject({code:'REJECTED',message:expect.stringContaining('原生历史')});
    }finally{await f.service.close(run.runId);}
  });
  it('R35 verified native discontinuity synchronously invalidates only its actual session and turn',async()=>{
    const f=setup(),x=exact(f),invalidate=vi.fn();
    f.service.attachManagedContextInvalidation(invalidate);
    const run=await f.service.open({...x.input,managedContext:{...x.input.managedContext!,capability:{...x.capability,notification:{kind:'verified',evidence:sha256('synthetic notification fixture')}}}});
    try{
      const turn=f.store.acceptTurn({taskId:f.taskId,clientInputId:'compaction-fixture',text:'ordinary review',sourceKind:'system'}).turn;
      const started=await f.service.dispatch(run.runId,turn.turn_id,{clientInputId:'compaction-fixture',text:'ordinary review',...x.choice},async()=>true);
      if(!started)throw Error('原受管测试回合未分派');
      const event={type:'managed-context-discontinuity' as const,nativeSessionId:'native-1',nativeTurnId:started.nativeTurnId,nativeEventKey:'original-event',trigger:'automatic' as const};
      f.instances.at(-1)!.emit(event);
      expect(invalidate).toHaveBeenCalledExactlyOnceWith({taskId:f.taskId,runId:run.runId,turnId:turn.turn_id,event});
      expect(f.db.prepare("SELECT count(*) FROM agent_events WHERE event_type='managed_context.native_discontinuity'").pluck().get()).toBe(1);
      f.instances.at(-1)!.emit(event); // Same actual event after the valid read is refreshed.
      expect(invalidate).toHaveBeenCalledTimes(1);
      expect(f.db.prepare("SELECT count(*) FROM agent_events WHERE event_type='managed_context.native_discontinuity'").pluck().get()).toBe(1);
      f.instances.at(-1)!.emit({...event,nativeEventKey:'unverified-event',nativeTurnId:'other-turn'});
      expect(invalidate).toHaveBeenCalledTimes(1);
      expect(f.service.active(run.runId)?.closing??true).toBe(true);
    }finally{await f.service.close(run.runId).catch(()=>{});}
  });
  it('DEV113 R35 phased compaction holds current reads and effects until all observed boundaries complete and discards old full-read receipts',async()=>{
    const f=setup(),x=exact(f),capability={...x.capability,notification:{kind:'verified' as const,evidence:sha256('synthetic phased notification fixture')}};
    const run=await f.service.open({...x.input,managedContext:{...x.input.managedContext!,capability}});
    try{
      const turn=f.store.acceptTurn({taskId:f.taskId,clientInputId:'review-fixture',text:'review current materials',sourceKind:'system'}).turn;
      const started=await f.service.dispatch(run.runId,turn.turn_id,{clientInputId:'review-fixture',text:'review current materials',...x.choice},async()=>true);
      if(!started)throw Error('原受管测试回合未分派');
      const identity={taskId:f.taskId,bindingId:run.bindingId,generation:run.generation,runId:run.runId,turnId:turn.turn_id,nativeSessionId:'native-1',nativeTurnId:started.nativeTurnId};
      const bytes=Buffer.from('synthetic exact current material'),input={ref:'source',digest:sha256(bytes.toString('utf8')),mime:'text/plain',bytes};
      const gate=new ManagedContextController(f.store,{capability:()=>capability,staticRole:()=>spec,transport:()=>f.service.active(run.runId)?.managedContext?.transport,
        current:()=>({ref:'current',digest:sha256('current review'),markdown:'current review',inputs:[{ref:input.ref,digest:input.digest,mime:input.mime}]}),
        readInput:()=>input,authorize:()=>{const live=f.service.active(run.runId);return !!live&&!live.closing&&!live.managedContextCompacting;}});
      const holdAtInvalidation:boolean[]=[];
      f.service.attachManagedContextInvalidation(({event})=>{
        holdAtInvalidation.push(f.service.active(run.runId)?.managedContextCompacting===true);
        gate.invalidate(identity,'known-native-event',event.nativeEventKey);
      });
      const event=(nativeCompactionId:string,phase:'started'|'completed')=>({type:'managed-context-discontinuity' as const,nativeSessionId:identity.nativeSessionId,nativeTurnId:identity.nativeTurnId,
        nativeEventKey:`${nativeCompactionId}:${phase}`,trigger:'unknown' as const,nativeCompactionId,phase});
      const native=f.instances.at(-1)!;
      gate.readCurrent(identity);const original=gate.readInput(identity,input.ref);
      let resume!:()=>void;
      const barrier=new Promise<void>(resolve=>{resume=resolve;});
      const outstanding=gate.withEffect(identity,'submit-fixture',async()=>{
        await barrier;
        return [gate.hasEffect(identity,'submit-fixture'),gate.hasEffectBinding(identity,'submit-fixture')];
      });
      native.emit(event('first','started'));
      expect(f.service.active(run.runId)?.managedContextCompacting).toBe(true);
      expect(()=>gate.readCurrent(identity)).toThrow('授权未验证');
      expect(()=>gate.readInput(identity,input.ref)).toThrow('授权未验证');
      expect(()=>gate.beforeEffect(identity,'submit-fixture')).toThrow('授权未验证');
      native.emit(event('second','started'));
      native.emit(event('first','completed'));
      expect(f.service.active(run.runId)?.managedContextCompacting).toBe(true);
      native.emit(event('second','completed'));
      expect(f.service.active(run.runId)?.managedContextCompacting).toBe(false);
      expect(holdAtInvalidation).toEqual([true,true,true,true]);
      expect(()=>gate.beforeEffect(identity,'submit-fixture')).toThrow('重新读取');
      gate.readCurrent(identity);
      expect(()=>gate.reuseInput(identity,input.ref,original.receiptId,original.digest)).toThrow('有效原全文');
      gate.readInput(identity,input.ref);
      resume();
      expect(await outstanding).toEqual([false,false]);
      native.emit(event('first','started'));native.emit(event('first','completed'));
      expect(f.service.active(run.runId)?.managedContextCompacting).toBe(false);
      expect(holdAtInvalidation).toHaveLength(4);
      expect(gate.beforeEffect(identity,'submit-fixture')).toBeTruthy();
      const receipts=(f.db.prepare("SELECT payload FROM agent_events WHERE event_type='managed_context.native_discontinuity' ORDER BY seq").pluck().all() as string[]).map(s=>JSON.parse(s));
      expect(receipts.map(r=>[r.nativeCompactionId,r.phase])).toEqual([['first','started'],['second','started'],['first','completed'],['second','completed']]);
    }finally{await f.service.close(run.runId).catch(()=>{});}
  });
  it('DEV113 R35 an incomplete phased compaction retains the actual terminal result and stops further dispatch',async()=>{
    const f=setup(),x=exact(f);
    const run=await f.service.open({...x.input,managedContext:{...x.input.managedContext!,capability:{...x.capability,notification:{kind:'verified',evidence:sha256('synthetic phased notification')}}}});
    f.service.attachManagedContextInvalidation(vi.fn());
    try{
      const turn=f.store.acceptTurn({taskId:f.taskId,clientInputId:'review-fixture',text:'review current materials',sourceKind:'system'}).turn;
      const started=await f.service.dispatch(run.runId,turn.turn_id,{clientInputId:'review-fixture',text:'review current materials',...x.choice},async()=>true);
      if(!started)throw Error('原受管测试回合未分派');
      const native=f.instances.at(-1)!;
      native.emit({type:'managed-context-discontinuity',nativeSessionId:'native-1',nativeTurnId:started.nativeTurnId,nativeEventKey:'original-start',trigger:'unknown',nativeCompactionId:'original',phase:'started'});
      native.emit({type:'turn.completed',nativeTurnId:started.nativeTurnId,status:'completed'});
      expect(f.store.turn(turn.turn_id)?.status).toBe('completed');
      expect(f.service.active(run.runId)?.closing??true).toBe(true);
      const p=f.db.prepare("SELECT payload FROM agent_events WHERE event_type='managed_context.native_discontinuity_incomplete'").pluck().get() as string;
      expect(JSON.parse(p)).toMatchObject({turnId:turn.turn_id,nativeTurnId:started.nativeTurnId,nativeCompactionIds:['original']});
      const next=f.store.acceptTurn({taskId:f.taskId,clientInputId:'next',text:'next review',sourceKind:'system'}).turn,issue=vi.fn(async()=>true);
      await expect(f.service.dispatch(run.runId,next.turn_id,{clientInputId:'next',text:'next review',...x.choice},issue)).rejects.toThrow();
      expect(issue).not.toHaveBeenCalled();expect(native.turns).toHaveLength(1);
    }finally{await f.service.close(run.runId).catch(()=>{});}
  });
  it('DEV113 R35 identical native event key with a different turn is a conflict rather than a duplicate',async()=>{
    const f=setup(),x=exact(f),invalidate=vi.fn();
    f.service.attachManagedContextInvalidation(invalidate);
    const run=await f.service.open({...x.input,managedContext:{...x.input.managedContext!,capability:{...x.capability,notification:{kind:'verified',evidence:sha256('synthetic notification fixture')}}}});
    try{
      const turn=f.store.acceptTurn({taskId:f.taskId,clientInputId:'review-fixture',text:'original',sourceKind:'system'}).turn;
      const started=await f.service.dispatch(run.runId,turn.turn_id,{clientInputId:'review-fixture',text:'original',...x.choice},async()=>true);
      if(!started)throw Error('原受管测试回合未分派');
      const event={type:'managed-context-discontinuity' as const,nativeSessionId:'native-1',nativeTurnId:started.nativeTurnId,nativeEventKey:'original-event',trigger:'automatic' as const};
      const native=f.instances.at(-1)!;
      native.emit(event);expect(invalidate).toHaveBeenCalledTimes(1);
      native.emit({...event,nativeTurnId:'conflicting-turn'});
      expect(invalidate).toHaveBeenCalledTimes(1);expect(f.service.active(run.runId)?.closing??true).toBe(true);
    }finally{await f.service.close(run.runId).catch(()=>{});}
  });
  it.each(['verified','none'] as const)('DEV113 R35 completion-only and late start do not re-open a consumed boundary or grant notification authority (%s)',async kind=>{
    const f=setup(),x=exact(f),invalidate=vi.fn();
    f.service.attachManagedContextInvalidation(invalidate);
    const notification=kind==='verified'?{kind,evidence:sha256('synthetic notification fixture')} as const:{kind} as const;
    const run=await f.service.open({...x.input,managedContext:{...x.input.managedContext!,capability:{...x.capability,notification}}});
    try{
      const turn=f.store.acceptTurn({taskId:f.taskId,clientInputId:'review-fixture',text:'original',sourceKind:'system'}).turn;
      const started=await f.service.dispatch(run.runId,turn.turn_id,{clientInputId:'review-fixture',text:'original',...x.choice},async()=>true);
      if(!started)throw Error('原受管测试回合未分派');
      const event={type:'managed-context-discontinuity' as const,nativeSessionId:'native-1',nativeTurnId:started.nativeTurnId,trigger:'unknown' as const,nativeCompactionId:'one-boundary'};
      const native=f.instances.at(-1)!;
      native.emit({...event,phase:'completed',nativeEventKey:'completed-key'});
      native.emit({...event,phase:'started',nativeEventKey:'late-start-key'});
      native.emit({...event,phase:'completed',nativeEventKey:'completed-key'});
      expect(f.service.active(run.runId)?.managedContextCompacting??false).toBe(false);
      expect(invalidate).toHaveBeenCalledTimes(kind==='verified'?1:0);
      const receipts=(f.db.prepare("SELECT payload FROM agent_events WHERE event_type='managed_context.native_discontinuity' ORDER BY seq").pluck().all() as string[]).map(s=>JSON.parse(s));
      if(kind==='verified')expect(receipts).toMatchObject([{phase:'completed'},{phase:'started',lateStart:true}]);
      else expect(receipts).toHaveLength(0);
    }finally{await f.service.close(run.runId).catch(()=>{});}
  });
  it('separates the exact native profile fingerprint from per-task scope; an old scope capability never authorizes the new directory',async()=>{
    const f=setup(),x=exact(f),other=join(x.base.cwd,'other-isolated-work');mkdirSync(other);
    const scoped=observeManagedNativeLaunch({...x.base,cwd:other});
    expect(scoped.profileRuntimeFingerprint).toBe(x.observation.profileRuntimeFingerprint);
    expect(scoped.configurationDigest).not.toBe(x.observation.configurationDigest);
    expect(observeManagedNativeLaunch({...x.base,managedEffort:'different'}).profileRuntimeFingerprint).not.toBe(x.observation.profileRuntimeFingerprint);
    expect(observeManagedNativeLaunch({...x.base,env:{...x.base.env,UNRELATED_NATIVE_SETTING:'changed'}}).profileRuntimeFingerprint).not.toBe(x.observation.profileRuntimeFingerprint);
    expect(observeManagedNativeLaunch({...x.base,readOnly:true}).profileRuntimeFingerprint).not.toBe(x.observation.profileRuntimeFingerprint);
    expect(()=>assertManagedCapabilityMatches(x.capability,scoped)).toThrow('凭据');
  });
});
