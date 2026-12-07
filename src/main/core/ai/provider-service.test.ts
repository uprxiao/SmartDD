import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ProviderInput } from '@shared/ai-agents';
import { providerModelOptions } from '@shared/agent-model-choice';
import { modelHubEndpoints } from '@shared/provider-catalog';
import { runBundledMigrations } from '../../db/migrations';
import * as schema from '../../db/schema';
import { SecretsStore } from '../../secrets';
import { AgentService } from './agent-service';
import { ProviderService } from './provider-service';

let sqlite: Database.Database, agents: AgentService, db: ReturnType<typeof drizzle<typeof schema>>, secrets: SecretsStore;
beforeEach(() => {
  sqlite = new Database(':memory:'); sqlite.pragma('foreign_keys = ON'); runBundledMigrations(sqlite);
  db = drizzle(sqlite, { schema });
  secrets = new SecretsStore(db, { isAvailable: () => true, encrypt: (value) => Buffer.from(`encrypted:${value}`), decrypt: (value) => value.toString().slice(10) });
  agents = new AgentService(db, secrets, () => 1000);
  agents.recordTool({ id: 'codex', kind: 'codex', executable: '/synthetic/codex', installed: true, login: 'none', version: 'synthetic' });
});
afterEach(() => sqlite.close());
const input = (changes: Partial<ProviderInput> = {}): ProviderInput => ({ name: 'Synthetic', key: 'PUBLIC_PROVIDER_TEST',
  endpoints: { responses: 'https://synthetic.invalid/v1', anthropic: 'https://synthetic.invalid' },
  models: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], ...changes });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
function stream(kind: 'claude' | 'codex') {
  const event = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const item = { type: 'function_call', name: 'wy_ping', call_id: 'synthetic-call', arguments: '{}' };
  const body = kind === 'claude' ? event('message_start', {}) + event('content_block_start', { index: 0, content_block: { type: 'tool_use', name: 'wy_ping', id: 'synthetic-tool', input: {} } }) + event('content_block_stop', { index: 0 }) + event('message_stop', {}) :
    event('response.created', {}) + event('response.output_item.done', { item }) + event('response.completed', { response: { status: 'completed', output: [item] } });
  return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
}
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((r) => { resolve = r; }); return { promise, resolve }; }

it('keeps the Claude effort declared by the Model Hub Messages directory only for the refreshed connection', async () => {
  const fetch = vi.fn(async () => json({ data: [
    { id: 'a', capabilities: { effort: { low: { supported: true }, high: { supported: true } } } },
    { id: 'b', effort: { supported_levels: ['medium'] } },
  ] }));
  const service = new ProviderService(db, secrets, agents, { fetch });
  const saved = service.save(input({
    name: 'Model Hub', preset: 'ultracloud',
    endpoints: { anthropic: 'https://rjmodel.rjupc.com', responses: 'https://rjmodel.rjupc.com/v1' },
  }));
  const refreshed = await service.refresh(saved.id);
  expect(fetch).toHaveBeenCalledWith('https://rjmodel.rjupc.com/v1/models',
    expect.objectContaining({ headers: expect.objectContaining({ 'anthropic-version': '2023-06-01' }) }));
  expect(refreshed.models[0].claude).toEqual({ reasoningLevels: ['low', 'high'], defaultReasoning: null });
  expect(refreshed.models[1].claude).toBeUndefined();
  expect(agents.providers()[0].models[0].claude).toEqual(refreshed.models[0].claude);
  expect(service.save(input({ name: refreshed.name, preset: refreshed.preset, key: undefined, endpoints: { anthropic: 'https://different.example' },
    models: refreshed.models }), saved.id).models[0].claude).toBeUndefined();
});

it('BUGFIX Model Hub Claude effort: persists an explicit capability denial on refresh instead of reviving the known-model fallback', async () => {
  const model = 'claude-opus-5-5';
  const p = agents.saveProvider(input({ name: 'Model Hub', preset: 'ultracloud', endpoints: modelHubEndpoints,
    models: [{ id: model, name: model, availability: { claude: 'available', codex: 'unavailable' } }] }));
  const profile = { kind: 'claude', models: [model] };
  expect(providerModelOptions(p, profile)[0].efforts).toEqual(['low', 'medium', 'high', 'xhigh', 'max']);
  const service = new ProviderService(db, secrets, agents, { fetch: async () => json({ data: [
    { id: model, capabilities: { effort: { supported: false } } },
  ] }) });
  const refreshed = await service.refresh(p.id);
  expect(refreshed.models[0].claude).toEqual({ reasoningLevels: [], defaultReasoning: null });
  const persisted = agents.providers().find(row => row.id === p.id)!;
  expect(persisted.models[0].availability.claude).toBe('available');
  expect(persisted.models[0].claude).toEqual({ reasoningLevels: [], defaultReasoning: null });
  expect(providerModelOptions(persisted, profile)).toEqual([]);
});

it('keeps a manual model list at launch and checks the protocol without calling a broken model directory', async () => {
  const p = agents.saveProvider(input({ models: [{ id: 'a', name: 'A', catalogSource: 'manual' }] }));
  const before = agents.providers().find(x => x.id === p.id)!;
  const requests: {url:string;method:string;body:unknown}[] = [];
  const manual = new ProviderService(db, secrets, agents, { fetch: async (url, init) => {
    requests.push({url:String(url),method:init?.method??'GET',body:JSON.parse(String(init?.body??'{}'))});
    if (String(url).includes('models')) throw new Error('BROKEN_DIRECTORY_MUST_NOT_BE_CALLED');
    return json({error:{type:'invalid_request_error',message:'model is required'}},400);
  } });
  const ready = await manual.refreshForLaunch(p.id, 'claude');
  expect(requests).toEqual([{url:'https://synthetic.invalid/v1/messages',method:'POST',body:{}}]);
  expect(ready.models).toEqual(before.models);
  expect(ready.refreshedAt).toBe(before.refreshedAt);
  expect(agents.providers().find(x => x.id === p.id)?.models[0].catalogSource).toBe('manual');
});

it.each([401,403,503])('blocks a manual-model launch on endpoint failure %s without falling back to its directory', async status => {
  const p=agents.saveProvider(input({models:[{id:'a',name:'A',catalogSource:'manual'}]}));
  const calls:string[]=[];
  const manual=new ProviderService(db,secrets,agents,{fetch:async(url)=>{calls.push(String(url));return json({error:{type:'upstream_error',message:'PUBLIC_FAILURE'}},status);}});
  await expect(manual.refreshForLaunch(p.id,'claude')).rejects.toThrow();
  expect(calls).toEqual(['https://synthetic.invalid/v1/messages']);
  expect(agents.providers().find(x=>x.id===p.id)?.models[0].availability.claude).toBe('untested');
});

it('rejects a stale manual preflight when the Provider key changes while it is in flight',async()=>{
  const entered=deferred<void>(),wait=deferred<Response>();
  const manual=new ProviderService(db,secrets,agents,{fetch:async()=>{entered.resolve();return wait.promise;}});
  const data=input({models:[{id:'a',name:'A',catalogSource:'manual'}]});
  const p=manual.save(data),pending=manual.refreshForLaunch(p.id,'claude');
  await entered.promise;
  manual.save({...data,key:'PUBLIC_REPLACED_KEY'},p.id);
  wait.resolve(json({error:{type:'invalid_request_error'}},400));
  await expect(pending).rejects.toThrow('供应商已变更');
  expect(agents.providers()[0].models[0].availability.claude).toBe('untested');
});

it('switches a manual list to the actual remote directory only on explicit refresh',async()=>{
  const p=agents.saveProvider(input({models:[{id:'a',name:'A',catalogSource:'manual'}]}));
  const service=new ProviderService(db,secrets,agents,{fetch:async()=>json({data:[{id:'a',name:'From directory'}]})});
  const refreshed=await service.refresh(p.id);
  expect(refreshed.models).toHaveLength(1);
  expect(refreshed.models[0]).toMatchObject({id:'a',name:'From directory'});
  expect(refreshed.models[0].catalogSource).toBeUndefined();
  expect(refreshed.refreshedAt).not.toBeNull();
});

it('merges directory changes without losing per-tool checks or selected config identities', async () => {
  const old = agents.saveProvider(input({ models: [
    { id: 'a', name: 'A', availability: { claude: 'available', codex: 'unavailable' } },
    { id: 'b', name: 'B', availability: { claude: 'unavailable', codex: 'available' } },
  ] }));
  const service = new ProviderService(db, secrets, agents, { fetch: async () => json({ data: [{ id: 'a' }, { id: 'c' }] }) }, () => 2000);
  const refreshed = await service.refresh(old.id);
  expect(refreshed.identityRevision).toBe(old.identityRevision); expect(refreshed.refreshedAt).toBe(2000);
  expect(refreshed.models).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'a', offline: false, availability: { claude: 'available', codex: 'unavailable' } }),
    expect.objectContaining({ id: 'b', offline: true, availability: { claude: 'unavailable', codex: 'available' } }),
  ])); expect(agents.configs()).toEqual([]);
  expect(refreshed.models.map(model => model.id)).toEqual(['a', 'b']);
  expect(refreshed.catalog.map(model => model.id)).toEqual(['a', 'c']);
});

it('refreshes without enrolling models and protects agent references until the agent saves its removal', async () => {
  const service = new ProviderService(db, secrets, agents, { fetch: async () => json({ data: [
    { id: 'a' }, { id: 'b' }, { id: 'deepseek-v4-pro', owned_by: 'deepseek' },
  ] }) });
  const provider = agents.saveProvider(input({ models: [
    { id: 'a', name: 'A' }, { id: 'b', name: 'B', availability: { claude: 'untested', codex: 'available' } },
  ] }));
  const agent = { name: 'Agent referencing A', toolId: 'codex', source: 'provider', providerId: provider.id, models: ['a', 'b'], defaultModel: 'a' } as const;
  const saved = agents.saveConfig({ ...agent, models: [...agent.models] });
  await service.refresh(provider.id);
  expect(service.modelCatalog(provider.id)).toContainEqual(expect.objectContaining({ id: 'deepseek-v4-pro', vendor: 'DeepSeek' }));
  expect(() => service.saveModelSelection(provider.id, ['a', 'b'], ['b', 'deepseek-v4-pro'], provider.identityRevision)).toThrow('Agent referencing A');
  expect(agents.providers()[0].models.map(model => model.id)).toEqual(['a', 'b']);
  expect(() => agents.saveConfig({ ...agent, models: ['b'] }, saved.id)).toThrow('设为默认');
  agents.saveConfig({ ...agent, models: ['b'], defaultModel: 'b' }, saved.id);
  expect(service.saveModelSelection(provider.id, ['a', 'b'], ['b', 'deepseek-v4-pro'], provider.identityRevision).models.map(model => model.id)).toEqual(['b', 'deepseek-v4-pro']);
  expect(() => service.saveModelSelection(provider.id, ['a', 'b'], ['b'], provider.identityRevision)).toThrow('已变更');
  expect((await service.refreshForLaunch(provider.id, 'codex')).models.map(model => model.id)).toEqual(['b', 'deepseek-v4-pro']);
});

it.each(['name', 'key', 'endpoints'] as const)('discards a late refresh after %s editing, including a frozen clock', async (field) => {
  const wait = deferred<Response>(), entered = deferred<void>();
  const service = new ProviderService(db, secrets, agents, { fetch: async () => { entered.resolve(); return wait.promise; } }, () => 1000);
  const p = service.save(input()); const running = service.refresh(p.id); await entered.promise;
  const changes = field === 'name' ? { name: 'Edited' } : field === 'key' ? { key: 'NEW_PUBLIC_KEY' } : { endpoints: { responses: 'https://changed.invalid/v1' } };
  const saved = service.save(input({ key: undefined, ...changes }), p.id);
  wait.resolve(json({ data: [{ id: 'STALE' }] })); await expect(running).rejects.toThrow('已变更');
  expect(agents.providers()[0]).toEqual(saved);
});

it('does not revive a deleted Provider or overwrite a newly created same-name Provider', async () => {
  const wait = deferred<Response>(), entered = deferred<void>();
  const service = new ProviderService(db, secrets, agents, { fetch: async () => { entered.resolve(); return wait.promise; } });
  const p = service.save(input()), running = service.refresh(p.id); await entered.promise;
  service.delete(p.id); const fresh = service.save(input()); wait.resolve(json({ data: [{ id: 'STALE' }] }));
  await expect(running).rejects.toThrow('不存在'); expect(agents.providers()).toEqual([fresh]);
});

it('does not mistake an edit-then-revert for an unchanged request snapshot', async () => {
  const wait = deferred<Response>(), entered = deferred<void>();
  const service = new ProviderService(db, secrets, agents, { fetch: async () => { entered.resolve(); return wait.promise; } }, () => 1000);
  const p = service.save(input()), running = service.refresh(p.id); await entered.promise;
  service.save(input({ name: 'Temporary', key: undefined }), p.id); service.save(input({ key: undefined }), p.id);
  wait.resolve(json({ data: [] })); await expect(running).rejects.toThrow('已变更'); expect(agents.providers()[0].models).toHaveLength(2);
});

it('serializes same-Provider operations and preserves independent tool results and safe error history', async () => {
  const seen: { auth: string; kind: string }[] = [];
  const service = new ProviderService(db, secrets, agents, { fetch: async (_url, init) => {
    const headers = init!.headers as Record<string, string>, kind = headers['anthropic-beta'] ? 'claude' : 'codex';
    seen.push({ auth: headers.Authorization, kind }); return kind === 'claude' ? stream('claude') : json({ error: { message: 'failed PUBLIC_PROVIDER_TEST' } }, 404);
  } });
  const p = service.save(input()); await Promise.all([service.check(p.id, 'claude', 'a'), service.check(p.id, 'codex', 'a')]);
  const model = agents.providers()[0].models[0]; expect(model.availability).toEqual({ claude: 'available', codex: 'unavailable' });
  expect(model.checks?.codex).toMatchObject({ attempts: 1, message: 'failed [redacted]' });
  expect(seen).toEqual([{ auth: 'Bearer PUBLIC_PROVIDER_TEST', kind: 'claude' }, { auth: 'Bearer PUBLIC_PROVIDER_TEST', kind: 'codex' }]);
  expect(JSON.stringify(agents.providers())).not.toContain('PUBLIC_PROVIDER_TEST');
});

it('rejects forged availability and requires a real check for a custom protocol', async () => {
  const service = new ProviderService(db, secrets, agents, { fetch: async () => stream('codex') });
  const p = service.save(input({ models: [{ id: 'a', name: 'A', availability: { claude: 'available', codex: 'available' } }] }));
  expect(p.models[0].availability).toEqual({ claude: 'untested', codex: 'untested' });
  const rc = { name: 'Codex custom', toolId: 'codex', source: 'provider' as const, providerId: p.id, models: ['a'] };
  expect(() => agents.saveConfig(rc)).toThrow('先验证'); await service.check(p.id, 'codex', 'a');
  expect(agents.saveConfig(rc).models).toEqual(['a']);
});

it('does not use protocol candidates as compatibility confirmation or retry another Provider key', async () => {
  const fake = vi.fn(async () => json({ error: { type: 'invalid_request_error' } }, 400));
  const service = new ProviderService(db, secrets, agents, { fetch: fake });
  const p = service.save(input()); expect(await service.probe(p.id, 'codex')).toMatchObject({ state: 'candidate' });
  expect(agents.providers()[0].models[0].availability.codex).toBe('untested'); expect(fake).toHaveBeenCalledTimes(1);
});

it('retains the last directory when unreachable or unauthorized and never decrypts views', async () => {
  const service = new ProviderService(db, secrets, agents, { fetch: async () => json({ error: { message: 'PUBLIC_PROVIDER_TEST' } }, 401) });
  const p = service.save(input()); const before = agents.providers()[0];
  await expect(service.refresh(p.id)).rejects.toThrow('Key 可能无效'); expect(agents.providers()[0]).toEqual(before);
  const noKey = service.save(input({ name: 'No key', key: undefined })); await expect(service.refresh(noKey.id)).rejects.toThrow('填写 Key');
});

it('resets compatibility on identity change and ignores a canceled model check', async () => {
  const controller = new AbortController();
  const service = new ProviderService(db, secrets, agents, { fetch: async () => stream('codex'), signal: controller.signal });
  const p = service.save(input()); await service.check(p.id, 'codex', 'a');
  const changed = service.save(input({ key: 'REPLACEMENT_PUBLIC_KEY' }), p.id);
  expect(changed.identityRevision).toBe(2); expect(changed.models[0].availability.codex).toBe('untested'); expect(changed.models[0].checks).toBeUndefined();
  controller.abort(); await expect(service.check(p.id, 'codex', 'a')).rejects.toThrow('已取消');
  expect(agents.providers()[0]).toEqual(changed);
});

it('rejects a successful Gemini tool result from a previous endpoint and Key revision', async () => {
  const secondRequest = deferred<string>();
  const previousReply = deferred<Response>();
  const frame = (part: unknown) => new Response(`data: ${JSON.stringify({
    candidates: [{ index: 0, content: { parts: [part] }, finishReason: 'STOP' }],
  })}\n\n`, { headers: { 'content-type': 'text/event-stream' } });
  const fetch = vi.fn(async (address: RequestInfo | URL, options?: RequestInit) => {
    const contents = JSON.parse(String(options?.body)).contents;
    if (contents.length === 1) {
      return frame({ functionCall: { name: 'wy_ping', args: {} } });
    }
    const marker: string = contents.at(-1).parts[0].functionResponse.response.value;
    if (new URL(String(address)).hostname === 'former-gemini.invalid') {
      secondRequest.resolve(marker);
      return previousReply.promise;
    }
    expect(new Headers(options?.headers).get('x-goog-api-key')).toBe('PUBLIC_REPLACEMENT_GEMINI_KEY');
    return frame({ text: marker });
  });
  const service = new ProviderService(db, secrets, agents, { fetch });
  const provider = service.save(input({ endpoints: { gemini: 'https://former-gemini.invalid' } }));
  const oldCheck = service.check(provider.id, 'antigravity', 'a');
  const marker = await secondRequest.promise;
  const current = service.save(input({
    endpoints: { gemini: 'https://current-gemini.invalid' }, key: 'PUBLIC_REPLACEMENT_GEMINI_KEY',
  }), provider.id);
  previousReply.resolve(frame({ text: marker }));
  await expect(oldCheck).rejects.toThrow('已变更');
  expect(agents.providers()[0]).toEqual(current);
  expect(current.models[0].availability.antigravity).not.toBe('available');
  const checked = await service.check(provider.id, 'antigravity', 'a');
  expect(checked.models[0].availability.antigravity).toBe('available');
  expect(fetch).toHaveBeenCalledTimes(4);
});

it.each(['forged', 'deepseek'])('does not accept the %s preset label as proof for an arbitrary custom endpoint', (preset) => {
  const service = new ProviderService(db, secrets, agents);
  const p = service.save(input({ preset }));
  expect(() => agents.saveConfig({ name: 'Forged', toolId: 'codex', source: 'provider', providerId: p.id, models: ['a'] })).toThrow('先验证');
});

it('cancels requests queued before a credential edit instead of sending them to the new source', async () => {
  const wait = deferred<Response>(), entered = deferred<void>();
  const fake = vi.fn(async () => { entered.resolve(); return wait.promise; });
  const service = new ProviderService(db, secrets, agents, { fetch: fake });
  const p = service.save(input()), first = service.refresh(p.id); await entered.promise;
  const queued = service.check(p.id, 'codex', 'a');
  service.save(input({ key: 'NEW_PUBLIC_KEY', endpoints: { responses: 'https://new.invalid/v1' } }), p.id);
  wait.resolve(json({ data: [{ id: 'a' }] }));
  await expect(first).rejects.toThrow('已变更'); await expect(queued).rejects.toThrow('排队请求已取消');
  expect(fake).toHaveBeenCalledTimes(1); expect(agents.providers()[0].models[0].availability.codex).toBe('untested');
});

it('normalizes empty remote display names before committing and keeps the Provider readable', async () => {
  const service = new ProviderService(db, secrets, agents, { fetch: async () => json({ data: [{ id: 'a', display_name: '' }, { id: 'b', display_name: '   ' }] }) });
  const p = service.save(input()); const result = await service.refresh(p.id);
  expect(result.models.map((model) => model.name)).toEqual(['a', 'b']); expect(() => agents.providers()).not.toThrow();
});

it('redacts credentials in successful display metadata and rejects credential-bearing model identities without modifying the old directory', async () => {
  const queue = [json({ data: [{ id: 'a', display_name: 'echo PUBLIC_PROVIDER_TEST' }] }), json({ data: [{ id: 'PUBLIC_PROVIDER_TEST' }] })];
  const service = new ProviderService(db, secrets, agents, { fetch: async () => queue.shift()! });
  const p = service.save(input()); const { catalog, ...safe } = await service.refresh(p.id);
  expect(safe.models[0].name).toBe('echo [redacted]');
  await expect(service.refresh(p.id)).rejects.toThrow('包含认证值'); expect(agents.providers()[0]).toEqual(safe);
  expect(service.modelCatalog(p.id)).toEqual(catalog);
  expect(sqlite.prepare('SELECT models FROM ai_providers').get()).not.toEqual(expect.objectContaining({ models: expect.stringContaining('PUBLIC_PROVIDER_TEST') }));
});

it('preserves a model context override through successful refresh, offlining and restoration, without modifying other models',async()=>{
  let rows:unknown[]=[{id:'a',context_window:256000},{id:'b',context_length:512000}];
  const service=new ProviderService(db,secrets,agents,{fetch:async()=>json({data:rows})});
  const p=service.save(input({preset:'ultracloud'})); const id=p.id;
  const original=service.runtimeConnection(id);
  const edited=service.setProviderModelContextWindow(id,'a',1000000,p.identityRevision,null);
  expect(edited.models[0]).toMatchObject({id:'a',contextWindowOverride:1000000,contextWindow:null});
  expect(edited.models[1]).toEqual(p.models[1]);
  expect(edited.identityRevision).toBe(p.identityRevision);
  expect(()=>original.assertCurrent()).not.toThrow();
  expect((await service.refresh(id)).models[0]).toMatchObject({contextWindow:256000,contextWindowOverride:1000000});
  rows=[{id:'b'}]; expect((await service.refresh(id)).models[0]).toMatchObject({offline:true,contextWindowOverride:1000000});
  rows=[{id:'a'},{id:'b'}]; expect((await service.refresh(id)).models[0]).toMatchObject({offline:false,contextWindow:null,contextWindowOverride:1000000});
  const reset=service.setProviderModelContextWindow(id,'a',null,p.identityRevision,1000000);
  expect(reset.models[0]).toMatchObject({contextWindow:null,contextWindowOverride:null});
  expect(JSON.parse((sqlite.prepare('SELECT models FROM ai_providers WHERE id=?').get(id) as {models:string}).models)[0].contextWindowOverride).toBeNull();
});

it('rejects invalid and stale context edits and a late refresh cannot overwrite a committed override',async()=>{
  const entered=deferred<void>(),wait=deferred<Response>();
  const service=new ProviderService(db,secrets,agents,{fetch:async()=>{entered.resolve();return wait.promise;}},()=>1000);
  const p=service.save(input({preset:'ultracloud'}));
  const pending=service.refresh(p.id);await entered.promise;
  for(const invalid of [0,-1,1.2,Number.MAX_SAFE_INTEGER+1])
    expect(()=>service.setProviderModelContextWindow(p.id,'a',invalid,p.identityRevision,null)).toThrow();
  expect(()=>service.setProviderModelContextWindow(p.id,'missing',128000,p.identityRevision,null)).toThrow();
  service.setProviderModelContextWindow(p.id,'a',1000000,p.identityRevision,null);
  expect(()=>service.setProviderModelContextWindow(p.id,'a',256000,p.identityRevision,null)).toThrow();
  wait.resolve(json({data:[{id:'a',context_window:256000},{id:'b'}]}));
  await expect(pending).rejects.toThrow('已变更');
  expect(agents.providers()[0].models[0].contextWindowOverride).toBe(1000000);
});

/** B21 context capacity: these tests use only in-memory SQLite and synthetic network. */
function setContext(service:ProviderService,p:ReturnType<ProviderService['save']>,modelId:string,value:number|null) {
  const model = p.models.find(m=>m.id===modelId)!;
  return service.setProviderModelContextWindow(p.id,modelId,value,p.identityRevision,model.contextWindowOverride??null);
}
it('B21 keeps per-model context edits across ordinary refresh, check, reset, offline/re-online, restarted service and equal model IDs',async()=>{
  let rows:object[]=[{id:'a',context_window:200000},{id:'b',context_window:260000}];
  const fetch=vi.fn(async (_url?:unknown,init?:RequestInit)=>init?.method==='POST'?stream('codex'):json({data:rows}));
  const service=new ProviderService(db,secrets,agents,{fetch});
  let p=service.save(input({name:'Synthetic A',models:[
    {id:'a',name:'A',contextWindow:110000,contextWindowOverride:null},
    {id:'b',name:'B',contextWindow:110001,contextWindowOverride:null},
  ]}));
  const q=service.save(input({name:'Synthetic B',models:[{id:'a',name:'A',contextWindow:111000,contextWindowOverride:null}]}));
  const connection=service.runtimeConnection(p.id,'codex');
  p=await setContext(service,p,'a',1000000);
  expect(p.identityRevision).toBe(1);
  expect(p.models[0]).toMatchObject({contextWindow:110000,contextWindowOverride:1000000});
  expect(p.models[1]).toMatchObject({contextWindow:110001,contextWindowOverride:null});
  expect(agents.providers().find(x=>x.id===q.id)?.models[0]).toMatchObject({contextWindow:111000,contextWindowOverride:null});
  expect(connection.assertCurrent).not.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  // Read persisted model metadata from a separately constructed service, not a renderer cache.
  const restartedAgents=new AgentService(db,secrets,()=>999);
  const restarted=new ProviderService(db,secrets,restartedAgents,{fetch});
  p=restartedAgents.providers().find(x=>x.id===p.id)!;
  expect(p.models[0].contextWindowOverride).toBe(1000000);
  p=await restarted.refresh(p.id);
  expect(p.models.map(m=>[m.id,m.contextWindow,m.contextWindowOverride])).toEqual([['a',200000,1000000],['b',260000,null]]);
  p=await restarted.check(p.id,'codex','a');
  expect(p.models[0]).toMatchObject({contextWindowOverride:1000000,checks:{codex:{status:'available'}}});
  rows=[{id:'b'}];
  p=await restarted.refresh(p.id);
  expect(p.models.find(m=>m.id==='a')).toMatchObject({offline:true,contextWindowOverride:1000000});
  rows=[{id:'a',context_window:240000},{id:'b',context_window:280000}];
  p=await restarted.refresh(p.id);
  expect(p.models.find(m=>m.id==='a')).toMatchObject({offline:false,contextWindow:240000,contextWindowOverride:1000000});
  p=await setContext(restarted,p,'a',null);
  expect(p.models[0]).toMatchObject({contextWindow:240000,contextWindowOverride:null});
  rows=[{id:'a',context_window:400000},{id:'b'}];
  p=await restarted.refresh(p.id);
  expect(p.models[0]).toMatchObject({contextWindow:400000,contextWindowOverride:null});
  expect(p.models[1]).toMatchObject({contextWindow:null,contextWindowOverride:null});
  const raw=sqlite.prepare('SELECT models FROM ai_providers WHERE id=?').get(p.id) as {models:string};
  expect(JSON.parse(raw.models)[0]).toMatchObject({contextWindow:400000,contextWindowOverride:null});
});

it.each(['refresh','check'] as const)('B21 late %s cannot undo a context edit even at a frozen clock or invalidate an existing runtime connection',async(action)=>{
  const wait=deferred<Response>(),entered=deferred<void>();
  const service=new ProviderService(db,secrets,agents,{fetch:async()=>{entered.resolve();return wait.promise;}},()=>1000);
  let p=service.save(input({models:[{id:'a',name:'A',contextWindow:200000,contextWindowOverride:null}]}));
  const connection=service.runtimeConnection(p.id,'codex');
  const pending=action==='refresh'?service.refresh(p.id):service.check(p.id,'codex','a');
  await entered.promise;
  p=await setContext(service,p,'a',1000000);
  expect(connection.assertCurrent).not.toThrow();
  wait.resolve(action==='refresh'?json({data:[{id:'a',context_window:256000}]}):stream('codex'));
  // Either atomic merge or fail-closed stale response is allowed; losing the local override is never allowed.
  const settled=await Promise.allSettled([pending]);
  if(settled[0].status==='rejected')expect(String(settled[0].reason)).toContain('已变更');
  const current=agents.providers().find(x=>x.id===p.id)!;
  expect(current.models[0].contextWindowOverride).toBe(1000000);
  expect(connection.assertCurrent).not.toThrow();
});

it('B21 preserves historical manually configured value and does not resurrect it after explicit reset', async()=>{
  const service=new ProviderService(db,secrets,agents,{fetch:async()=>json({data:[{id:'a',context_window:220000},{id:'b',context_window:330000}]})});
  const p0=service.save(input({models:[{id:'a',name:'A'},{id:'b',name:'B'}]}));
  // Simulate old database row before override was introduced, not new-schema save normalization.
  const raw=p0.models.map(m=>({...m,contextWindow:m.id==='a'?524288:131072,...(m.id==='a'?{catalogSource:'manual'}:{})}));
  for(const model of raw){delete (model as {contextWindowOverride?:number|null}).contextWindowOverride;delete (model as {contextWindowSource?:string}).contextWindowSource;}
  sqlite.prepare('UPDATE ai_providers SET models=? WHERE id=?').run(JSON.stringify(raw),p0.id);
  let p=agents.providers().find(x=>x.id===p0.id)!;
  expect(p.models[0]).toMatchObject({contextWindow:null,contextWindowOverride:524288,contextWindowSource:'legacy'});
  p=await service.refresh(p.id);
  expect(p.models[0]).toMatchObject({contextWindowOverride:524288,contextWindow:220000});
  p=await setContext(service,p,'a',null);
  p=await service.refresh(p.id);
  expect(p.models[0]).toMatchObject({contextWindowOverride:null,contextWindow:220000});
});

it('B21 context save validates IDs, stale edit, and illegal quantities transactionally without network',async()=>{
  const fetch=vi.fn(async()=>{throw Error('NETWORK_FORBIDDEN')});
  const service=new ProviderService(db,secrets,agents,{fetch});
  const p=service.save(input({models:[{id:'a',name:'A',contextWindow:200000,contextWindowOverride:null}]}));
  const raw=()=>sqlite.prepare('SELECT * FROM ai_providers WHERE id=?').get(p.id);
  let before=raw();
  for(const [model,value,revision,expected] of [
    ['missing',1000000,p.identityRevision,null],
    ['a',1000000,p.identityRevision+1,null],
    ['a',0,p.identityRevision,null],['a',-10,p.identityRevision,null],
    ['a',1.5,p.identityRevision,null],['a',Number.NaN,p.identityRevision,null],
    ['a',Number.MAX_SAFE_INTEGER+1,p.identityRevision,null],
  ] as const) {
    await expect(Promise.resolve().then(()=>service.setProviderModelContextWindow(p.id,model,value,revision,expected))).rejects.toThrow();
    expect(raw()).toEqual(before);
  }
  await setContext(service,p,'a',1000000);before=raw();
  await expect(Promise.resolve().then(()=>service.setProviderModelContextWindow(p.id,'a',2000000,p.identityRevision,null))).rejects.toThrow();
  expect(raw()).toEqual(before);expect(fetch).not.toHaveBeenCalled();
});

it('B21 preserves a manual value on failed refresh and removes it only with deliberate model removal',async()=>{
  let fail=false;
  const service=new ProviderService(db,secrets,agents,{fetch:async()=>fail?json({},503):json({data:[{id:'a',context_window:256000},{id:'b'}]})});
  const p=service.save(input({preset:'ultracloud'}));
  service.setProviderModelContextWindow(p.id,'a',1000000,p.identityRevision,null);
  fail=true;
  await expect(service.refresh(p.id)).rejects.toThrow();
  expect(agents.providers()[0].models[0].contextWindowOverride).toBe(1000000);
  fail=false;await service.refresh(p.id);
  expect(service.saveModelSelection(p.id,['a','b'],['b'],p.identityRevision).models.map(x=>x.id)).toEqual(['b']);
  const readded=service.saveModelSelection(p.id,['b'],['b','a'],p.identityRevision).models.find(x=>x.id==='a');
  expect(readded).toMatchObject({contextWindow:256000,contextWindowSource:'catalog'});
  expect(readded?.contextWindowOverride).toBeUndefined();
});
