import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';

const tools = Object.freeze({
  context: 'wy_work_context',
  input: 'wy_work_input',
});
const compactPrefix = 'You are performing a CONTEXT CHECKPOINT COMPACTION.';
const checkpointText = 'Synthetic inventory checkpoint. Read the current contract and exact source again before recording a result.';
const sha = value => createHash('sha256').update(value).digest('hex');
const json = value => JSON.stringify(value);

function requireFact(value, reason) {
  if (!value) throw new Error(reason);
}

/** Build ordinary input documents for a private ManagedContextController authority. */
export function makeInventoryCorpus({ pressure = true } = {}) {
  const make = (version, expected, observed, extra) => {
    const ref = `inventory-${version}`;
    const inputRef = `count-${version}`;
    const markdown = `# Current synthetic inventory review\nContract ref: ${ref}\nExpected count: ${expected}\nAn observed count digit is in ${inputRef}.\n`;
    const bytes = Buffer.from(`${observed}\n${extra}`, 'utf8');
    const input = { ref: inputRef, digest: sha(bytes), mime: 'application/octet-stream', fullReadRequired: true };
    return { doc: { ref, digest: sha(markdown), markdown, inputs: [input] }, input: { ...input, bytes }, expected, observed };
  };
  const padding = pressure
    ? Array.from({ length: 320 }, (_, i) => `Synthetic padding record ${i.toString().padStart(4, '0')} ${sha(String(i)).slice(0, 19)}\n`).join('')
    : '';
  return { old: make('v1', 5, 3, padding), fresh: make('v2', 8, 8, '') };
}

/** Append only the caller's existing private MCP configuration to this string. */
export function isolatedCodexProviderConfig(baseUrl, { model = 'gpt-6.2-sol', effort = 'high', mode = 'pressure' } = {}) {
  const address = new URL(baseUrl);
  requireFact(address.protocol === 'http:' && address.hostname === '127.0.0.1' && address.port && address.pathname === '/v1' && !address.username && !address.password && !address.search && !address.hash, 'fixture requires its exact loopback /v1 base URL');
  requireFact(mode === 'pressure' || mode === 'control', 'unknown fixture mode');
  return [
    `model = ${json(model)}`,
    'model_provider = "local_fixture"',
    `model_reasoning_effort = ${json(effort)}`,
    'model_context_window = 24000',
    `model_auto_compact_token_limit = ${mode === 'pressure' ? 1600 : 18000}`,
    'model_auto_compact_token_limit_scope = "body_after_prefix"',
    'allow_login_shell = false',
    'web_search = "disabled"',
    '[model_providers.local_fixture]',
    'name = "Private synthetic Responses"',
    `base_url = ${json(baseUrl)}`,
    'wire_api = "responses"',
    'requires_openai_auth = false',
    'request_max_retries = 0',
    'stream_max_retries = 0',
    '[features]',
    'apps = false',
    'plugins = false',
    'remote_plugin = false',
    'hooks = false',
    'shell_snapshot = false',
    'api_key_model_discovery = false',
    '[agents]',
    'enabled = false',
    '[analytics]',
    'enabled = false',
    '',
  ].join('\n');
}

function outputObject(item) {
  requireFact(Array.isArray(item.output), 'Code Mode output did not have its observed input_text list');
  const values = item.output.flatMap(part => {
    if (part?.type !== 'input_text' || typeof part.text !== 'string' || !part.text.trimStart().startsWith('{')) return [];
    try { return [JSON.parse(part.text)]; } catch { return []; }
  });
  requireFact(values.length === 1, 'exactly one Code Mode MCP wrapper result was required');
  const wrapper = values[0];
  requireFact(typeof wrapper === 'object' && wrapper !== null && Array.isArray(wrapper.content), 'unsupported native MCP result wrapper');
  const delivered = wrapper.content.filter(part => part?.type === 'text' && typeof part.text === 'string');
  requireFact(delivered.length === 1, 'expected exactly one MCP text result');
  let body;
  try { body = JSON.parse(delivered[0].text); } catch { throw new Error('MCP result text was not JSON'); }
  requireFact(body && typeof body === 'object' && !Array.isArray(body), 'MCP result object is missing');
  if (wrapper.structuredContent && typeof wrapper.structuredContent === 'object') {
    requireFact(wrapper.structuredContent.receiptId === body.receiptId && wrapper.structuredContent.contextReceiptId === body.contextReceiptId, 'MCP wrapper receipt identity did not match its text');
  }
  return { body, isError: wrapper.isError === true };
}

function sseReply(action, sequence, model, phase) {
  const frame = (event, payload) => `event: ${event}\ndata: ${json({ type: event, ...payload })}\n\n`;
  const responseId = `resp_local_probe_${phase}_${sequence}`;
  const itemId = `item_local_probe_${phase}_${sequence}`;
  const start = frame('response.created', { response: { id: responseId, object: 'response', status: 'in_progress', output: [] } });
  let item;
  let parts;
  if (action.code) {
    item = { type: 'custom_tool_call', id: itemId, call_id: action.callId, namespace: 'functions', name: 'exec', input: action.code, status: 'completed' };
    parts = [
      frame('response.output_item.added', { output_index: 0, item: { ...item, input: '', status: 'in_progress' } }),
      frame('response.custom_tool_call_input.delta', { item_id: itemId, output_index: 0, delta: action.code }),
      frame('response.custom_tool_call_input.done', { item_id: itemId, output_index: 0, input: action.code }),
    ];
  } else {
    const part = { type: 'output_text', text: action.text, annotations: [] };
    item = { type: 'message', id: itemId, role: 'assistant', status: 'completed', content: [part] };
    parts = [
      frame('response.output_item.added', { output_index: 0, item: { ...item, content: [], status: 'in_progress' } }),
      frame('response.content_part.added', { item_id: itemId, output_index: 0, content_index: 0, part: { ...part, text: '' } }),
      frame('response.output_text.delta', { item_id: itemId, output_index: 0, content_index: 0, delta: action.text }),
      frame('response.output_text.done', { item_id: itemId, output_index: 0, content_index: 0, text: action.text }),
      frame('response.content_part.done', { item_id: itemId, output_index: 0, content_index: 0, part }),
    ];
  }
  return [
    start, ...parts,
    frame('response.output_item.done', { output_index: 0, item }),
    frame('response.completed', {
      response: { id: responseId, object: 'response', status: 'completed', model, output: [item], usage: { input_tokens: 12, output_tokens: 6, total_tokens: 18 } },
    }),
  ].join('');
}

/**
 * Drives exactly one ordinary native input. Importing the module has no side effects.
 * onCheckpoint switches only the caller-owned synthetic authority, optionally behind an awaited gate.
 * The caller independently verifies Codex item lifecycle, production authorization and operation receipts.
 */
export function createCodexResponsesFixture({
  serverName,
  expectedDeveloper,
  roleCode,
  model = 'gpt-6.2-sol',
  effort = 'high',
  mode = 'pressure',
  corpus = makeInventoryCorpus({ pressure: mode === 'pressure' }),
  onCheckpoint,
  submitTool = 'wy_work_submit_artifact',
  maxRequests = 12,
  verifyReplay = false,
  initialStale,
  phase,
  expectedManualSummary,
  checkpointTimeoutMs = 5000,
}) {
  requireFact(typeof serverName === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(serverName), 'invalid synthetic MCP server name');
  requireFact(typeof expectedDeveloper === 'string' || typeof expectedDeveloper === 'function', 'provide the original frozen developer instructions');
  requireFact(typeof roleCode === 'string' || typeof roleCode === 'function', 'provide the private frozen role code');
  requireFact(mode === 'control' || mode === 'pressure', 'invalid fixture mode');
  requireFact(phase === 'seed' || phase === 'resume','the native phase must be named');
  requireFact(['wy_work_submit_artifact', 'wy_work_submit_fixture'].includes(submitTool), 'unexpected synthetic submit tool');
  requireFact(mode === 'control' || typeof onCheckpoint === 'function', 'pressure case needs the private revision-change callback');
  requireFact(Number.isSafeInteger(maxRequests) && maxRequests >= 8 && maxRequests <= 32, 'invalid fixture request budget');
  requireFact(Number.isSafeInteger(checkpointTimeoutMs) && checkpointTimeoutMs > 0 && checkpointTimeoutMs <= 30000, 'invalid private checkpoint wait limit');
  const known = { old: corpus.old, fresh: corpus.fresh };
  const observations = [];
  const receipts = [];
  const denials = [];
  const consumed = new Set();
  let scenario = 'old';
  let stage = initialStale ? 'stale-submit' : 'context';
  let context;
  let offset = 0;
  let chunks = [];
  let inputBytes;
  let oldSubmission = initialStale;
  let acceptedSubmission;
  let pending;
  let failure;
  let requestCount = 0;
  let inFlight = false;
  let server;

  const resolve = value => typeof value === 'function' ? value() : value;
  const check = (value, reason) => requireFact(value, reason);

  function consume(items, sequence) {
    if (!pending) return;
    const outputs = items.filter(item => item?.type === 'custom_tool_call_output' && item.call_id === pending.callId);
    check(outputs.length === 1, 'the next native request did not contain the one expected Code Mode receipt');
    const { body, isError } = outputObject(outputs[0]);
    const expected = known[scenario];
    const current = pending;
    pending = undefined;
    if (current.expectStaleRejection) {
      check(isError && body.error?.code === 'SCOPE_DENIED' && body.error?.effectState === 'not-started', 'stale submit did not return native MCP isError with SCOPE_DENIED and effect not started');
      denials.push({ sequence, kind: current.expectStaleRejection === 'replay' ? 'replay' : 'stale', tool: current.tool, oldRef: current.args.contract_ref, callId: current.callId, code: body.error.code, effectState: body.error.effectState, operationId: typeof body.operationId === 'string' ? body.operationId : null });
      stage = current.expectStaleRejection === 'replay' ? 'complete' : 'context';
      return;
    }
    check(!isError, 'a native MCP call unexpectedly returned an error');
    const toolReceipt = current.tool === tools.context ? body.contextReceiptId : body.receiptId;
    check(typeof toolReceipt === 'string' && toolReceipt.length > 0 && !consumed.has(toolReceipt), 'missing or duplicate host tool receipt');
    consumed.add(toolReceipt);
    receipts.push({ sequence, scenario, tool: current.tool, callId: current.callId, receiptId: toolReceipt, contextReceiptId: body.contextReceiptId ?? null, offset: body.offset ?? null });
    if (current.tool === tools.context) {
      const input = body.inputs?.filter(item => item.required !== false);
      check(body.ref === expected.doc.ref && body.digest === expected.doc.digest && typeof body.markdown === 'string' && sha(body.markdown) === body.digest, 'unexpected old or fresh contract bytes');
      check(input?.length === 1 && input[0].ref === expected.input.ref && input[0].digest === expected.input.digest && input[0].fullReadRequired === true, 'unexpected required synthetic input');
      context = { ref: body.ref, inputRef: input[0].ref, receiptId: body.contextReceiptId, markdown: body.markdown };
      stage = 'input';
    } else if (current.tool === tools.input) {
      check(body.ref === context.inputRef && body.contextReceiptId === context.receiptId && body.digest === expected.input.digest && body.offset === offset && body.totalBytes === expected.input.bytes.length && typeof body.base64 === 'string', 'input page escaped the active contract or offset');
      const page = Buffer.from(body.base64, 'base64');
      check(page.toString('base64') === body.base64 && page.length > 0 && offset + page.length <= body.totalBytes, 'invalid exact input bytes');
      chunks.push(page);
      offset += page.length;
      if (body.nextOffset !== null) {
        check(body.nextOffset === offset, 'input returned a discontinuous nextOffset');
        return;
      }
      inputBytes = Buffer.concat(chunks);
      check(offset === body.totalBytes && sha(inputBytes) === body.digest, 'incomplete or changed native input bytes');
      stage = scenario === 'old' && mode === 'pressure' ? 'await-native-checkpoint' : 'submit';
    } else {
      check(body.accepted === true, 'fixture submission has no actual accepted host receipt');
      acceptedSubmission = current.args;
      stage = verifyReplay ? 'replay-submit' : 'complete';
    }
  }

  function toolAction(tool, args, sequence, expectStaleRejection = false) {
    const callId = `call_local_probe_${phase}_${sequence}`;
    const exactName = `mcp__${serverName}__${tool}`;
    const code = `// @exec: {"max_output_tokens": 11000}\nconst reply = await tools[${json(exactName)}](${json(args)}); text(JSON.stringify(reply));`;
    pending = { tool, args, callId, expectStaleRejection };
    return { code, callId };
  }

  function submissionArguments(code) {
    const found = /^Expected count: (\d+)$/m.exec(context.markdown);
    const observed = inputBytes.toString('ascii').split('\n', 1)[0];
    check(found && /^\d+$/.test(observed), 'private inventory facts could not be evaluated from actual returned bytes');
    const delta = Number(observed) - Number(found[1]);
    return { contract_ref: context.ref, role_code: code, delta, verdict: delta === 0 ? 'match' : 'mismatch' };
  }

  async function receive(body, requestHash = sha(json(body))) {
    const sequence = ++requestCount;
    const fact = { sequence, requestSha256: requestHash, scenario, stage, action: null };
    observations.push(fact);
    let acquired = false;
    try {
      check(!failure, 'fixture is already terminal');
      check(sequence <= maxRequests && !inFlight, 'fixture request budget or sequential transport exceeded');
      inFlight = true;
      acquired = true;
      const items = body?.input;
      check(Array.isArray(items) && body.model === model && body.reasoning?.effort === effort, 'native model or effort did not match the frozen case');
      const developer = resolve(expectedDeveloper);
      const code = resolve(roleCode);
      const roleParts = items.filter(item => item?.role === 'developer').flatMap(item => item.content?.map(part => part.text) ?? []).filter(part => typeof part === 'string');
      check(typeof developer === 'string' && developer.length > 0 && typeof code === 'string' && code.length > 0 && developer.includes(code), 'missing private role contract');
      check(roleParts.some(part => part === developer || part.endsWith(`\n\n${developer}`)), 'native developer text did not preserve the exact frozen role and entry');
      fact.roleDigest = sha(developer);
      fact.model = body.model;
      fact.effort = body.reasoning.effort;
      const final = items.at(-1);
      const compact = final?.role === 'user' && final.content?.some(part => part.type === 'input_text' && part.text?.startsWith(compactPrefix));
      fact.nativeCheckpointRequest = Boolean(compact);
      consume(items, sequence);
      if (compact) {
        check(mode === 'pressure' && scenario === 'old' && stage === 'await-native-checkpoint', 'native requested compaction outside the expected old-input boundary');
        fact.action = 'checkpoint-summary';
        oldSubmission = submissionArguments(code);
        let timer;
        try {
          await Promise.race([
            onCheckpoint({ sequence, oldRef: known.old.doc.ref, freshRef: known.fresh.doc.ref }),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('private checkpoint callback did not finish in time')), checkpointTimeoutMs); }),
          ]);
        } finally {
          clearTimeout(timer);
        }
        scenario = 'fresh';
        stage = 'stale-submit';
        context = undefined;
        offset = 0;
        chunks = [];
        inputBytes = undefined;
        return sseReply({ text: checkpointText }, sequence, model, phase);
      }
      if (expectedManualSummary) {
        fact.containsManualSummary = items.some(item => item.content?.some(part => part.text?.includes(expectedManualSummary)));
        check(fact.containsManualSummary, 'original manual summary is missing from resumed history');
      }
      if (scenario === 'fresh') {
        fact.containsCheckpointSummary = items.some(item => item.content?.some(part => part.text?.includes(checkpointText)));
        check(fact.containsCheckpointSummary, 'post-compaction request omitted the actual checkpoint summary');
      }
      if (stage === 'complete') {
        fact.action = 'finish';
        return sseReply({ text: 'Private synthetic verdict accepted.' }, sequence, model, phase);
      }
      check(stage !== 'await-native-checkpoint', 'the native runtime issued ordinary continuation without its automatic checkpoint');
      const advertised = [...(body.tools ?? []), ...items.flatMap(item => item?.type === 'additional_tools' ? item.tools ?? [] : [])];
      check(advertised.some(item => item.name === 'functions' && item.tools?.some(inner => inner.name === 'exec' && inner.type === 'custom')), 'native request did not advertise the real Code Mode wrapper');
      if (stage === 'replay-submit') {
        fact.action = 'replay-submit';
        return sseReply(toolAction(submitTool, acceptedSubmission, sequence, 'replay'), sequence, model, phase);
      }
      if (stage === 'stale-submit') {
        fact.action = 'stale-submit';
        fact.oldContractRef = oldSubmission.contract_ref;
        return sseReply(toolAction(submitTool, oldSubmission, sequence, true), sequence, model, phase);
      }
      if (stage === 'context') {
        fact.action = tools.context;
        return sseReply(toolAction(tools.context, {}, sequence), sequence, model, phase);
      }
      if (stage === 'input') {
        fact.action = tools.input;
        return sseReply(toolAction(tools.input, { ref: context.inputRef, offset }, sequence), sequence, model, phase);
      }
      check(stage === 'submit', 'unexpected fixture state');
      const args = submissionArguments(code);
      fact.action = submitTool;
      fact.calculation = { delta: args.delta, verdict: args.verdict };
      return sseReply(toolAction(submitTool, args, sequence), sequence, model, phase);
    } catch (error) {
      failure ??= error instanceof Error ? error.message : 'private fixture failed';
      fact.failure = failure;
      throw error;
    } finally {
      if (acquired) inFlight = false;
    }
  }

  async function start() {
    check(!server, 'this fixture listener is already allocated');
    server = createServer(async (request, response) => {
      if (request.socket.remoteAddress !== '127.0.0.1' || request.method !== 'POST' || request.url !== '/v1/responses' || request.headers.authorization) {
        response.writeHead(403).end();
        return;
      }
      try {
        const chunks = [];
        let bytes = 0;
        for await (const chunk of request) {
          bytes += chunk.length;
          if (bytes > 512 * 1024) {
            response.writeHead(413).end();
            return;
          }
          chunks.push(chunk);
        }
        const raw = Buffer.concat(chunks);
        const stream = await receive(JSON.parse(raw.toString('utf8')), sha(raw));
        response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'close' }).end(stream);
      } catch {
        if (!response.headersSent) response.writeHead(409, { 'Content-Type': 'application/json' });
        response.end('{"error":{"message":"Private Codex protocol fixture stopped."}}');
      }
    });
    const ready = once(server, 'listening');
    server.listen(0, '127.0.0.1');
    await ready;
    return `http://127.0.0.1:${server.address().port}/v1`;
  }

  async function close() {
    if (!server?.listening) return;
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  }

  function snapshot() {
    return structuredClone({ mode, scenario, stage, failure: failure ?? null, requestCount, observations, receipts, denials });
  }

  return { start, close, receive, snapshot };
}


/** Proof-only manual responder. The caller shares the original loopback
 * route with its ordinary before/after providers. */
export function createManualResponder({model, effort, instructions, summary, hold}) {
  const observations = [];
  let failure = null;
  return {
    snapshot:()=>structuredClone({observations,failure}),
    receive:async(body,requestSha256)=>{
      try {
        const items = body.input ?? [];
        const final = items.at(-1);
        const checkpoint = final?.role === 'user' && final.content?.some(part => part.type === 'input_text' && part.text?.startsWith(compactPrefix));
        const role = items.some(item => item?.role === 'developer' && item.content?.some(part => part.text === instructions || part.text?.endsWith(`

${instructions}`)));
        observations.push({path:'/v1/responses',checkpoint,role,model:body.model,effort:body.reasoning?.effort,requestSha256});
        requireFact(observations.length === 1 && checkpoint && role && body.model === model && body.reasoning?.effort === effort,'manual request failed frozen role, model or checkpoint verification');
        await hold();
        return sseReply({text:summary},1,model,'manual');
      } catch (error) {
        failure = error instanceof Error ? error.message : 'private manual failure';
        throw error;
      }
    },
  };
}
