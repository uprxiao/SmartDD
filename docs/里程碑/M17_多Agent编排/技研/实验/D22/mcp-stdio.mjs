// D22 private experimental transport. Native MCP requests only; the local host
// retains authorization, run identity, contract validation and all dispatch.
import { createInterface } from 'node:readline';

const [rawUrl, bearer] = process.argv.slice(2);
let url;
try {
  url = new URL(rawUrl);
  if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(url.hostname)
    || url.username || url.password || url.hash || !url.port
    || typeof bearer !== 'string' || !/^[A-Za-z0-9._~-]{16,512}$/.test(bearer)) {
    throw new Error('private loopback and bearer required');
  }
} catch {
  process.stderr.write('D22 MCP requires an explicit localhost URL and a private bearer.\n');
  process.exit(2);
}

const versions = new Set(['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25']);
let initialized = false;
let closing = false;
const active = new Map();
const write = (response) => {
  // Never echo the transport secret, including accidental echo by the host.
  if (!closing) process.stdout.write(JSON.stringify(response).replaceAll(bearer, '[REDACTED]') + '\n');
};
const respond = (id, result) => write({ jsonrpc: '2.0', id, result });
const rpcError = (id, code, message) => write({ jsonrpc: '2.0', id, error: { code, message } });
const safeError = (error) => {
  const message = typeof error === 'string' ? error : error && typeof error.message === 'string' ? error.message : 'Local host rejected the request';
  return message.replaceAll(bearer, '[REDACTED]').slice(0, 2000);
};

async function forward(method, params, controller) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + bearer },
    redirect: 'error',
    body: JSON.stringify({ method, params }),
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(90_000)]),
  });
  if (!response.ok) throw new Error('Local host HTTP ' + response.status);
  const value = await response.json();
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid local host response');
  if (Object.hasOwn(value, 'error')) return { error: safeError(value.error) };
  if (!Object.hasOwn(value, 'result')) throw new Error('Missing local host response result');
  return { result: value.result };
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on('line', line => void handle(line));
lines.on('close', () => { closing = true; for (const controller of active.values()) controller.abort(); });
process.stdout.on('error', () => { closing = true; lines.close(); for (const controller of active.values()) controller.abort(); });

async function handle(line) {
  if (!line.trim()) return;
  let message;
  try { message = JSON.parse(line); } catch { return rpcError(null, -32700, 'Invalid JSON'); }
  if (!message || Array.isArray(message) || typeof message !== 'object' || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return rpcError(null, -32600, 'Invalid request');
  }
  const { method, id } = message;
  const params = message.params ?? {};
  // MCP notifications have no response. Cancellation aborts only the matching
  // in-flight transport; it does not assert that a host task was canceled.
  if (id === undefined) {
    if (method === 'notifications/cancelled') active.get(params.requestId)?.abort();
    return;
  }
  if (typeof id !== 'string' && typeof id !== 'number') return rpcError(null, -32600, 'Invalid request id');
  if (active.has(id)) return rpcError(id, -32600, 'Request id already active');
  if (method === 'initialize') {
    if (initialized) return rpcError(id, -32600, 'Already initialized');
    initialized = true;
    return respond(id, {
      protocolVersion: versions.has(params.protocolVersion) ? params.protocolVersion : '2025-03-26',
      serverInfo: { name: 'willyou-d20-private', version: '0.1.0' },
      capabilities: { tools: { listChanged: false } },
    });
  }
  if (method === 'ping') return respond(id, {});
  if (!initialized) return rpcError(id, -32000, 'MCP not initialized');
  if (!['tools/list', 'tools/call'].includes(method)) return rpcError(id, -32601, 'Method not found');
  if (!params || typeof params !== 'object' || Array.isArray(params)) return rpcError(id, -32602, 'Invalid params');
  if (method === 'tools/call' && (typeof params.name !== 'string' || (params.arguments !== undefined && (!params.arguments || typeof params.arguments !== 'object' || Array.isArray(params.arguments))))) {
    return rpcError(id, -32602, 'Invalid tool arguments');
  }
  const controller = new AbortController();
  active.set(id, controller);
  try {
    const response = await forward(method, params, controller);
    if (response.error !== undefined) {
      if (method === 'tools/call') return respond(id, { content: [{ type: 'text', text: response.error }], isError: true });
      return rpcError(id, -32000, response.error);
    }
    const result = response.result;
    if (method === 'tools/list') {
      if (Array.isArray(result)) return respond(id, { tools: result });
      if (!result || !Array.isArray(result.tools)) return rpcError(id, -32000, 'Invalid host tools list');
      return respond(id, result);
    }
    if (result && Array.isArray(result.content)) return respond(id, result);
    return respond(id, { content: [{ type: 'text', text: JSON.stringify(result ?? null) }] });
  } catch {
    // Do not leak a native URL/header, and never suggest retrying a request
    // whose dispatch could have reached the host before a lost response.
    return rpcError(id, -32000, controller.signal.aborted
      ? 'Private host transport canceled; execution state not established'
      : 'Private host transport failed; verify the original request before retrying');
  } finally { active.delete(id); }
}
