// Offline stdio/HTTP transport contract only. No model or product broker.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
const bridge = fileURLToPath(new URL('mcp-stdio.mjs', import.meta.url));

test('D20-MCP01 actual stdio JSON-RPC, authenticated loopback, list/call/error, notification and transport-secret redaction', async t => {
  const bearer = randomBytes(24).toString('hex');
  const requests = [];
  const server = createServer(async (request, response) => {
    try {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      requests.push(body);
      assert.equal(request.method, 'POST');
      assert.equal(request.headers.authorization, 'Bearer ' + bearer);
      const result = body.method === 'tools/list'
        ? { tools: [{ name: 'wy_targets', description: 'fixture', inputSchema: { type: 'object' } }] }
        : body.params.name === 'reject'
          ? { error: { message: 'Rejected without effect' } }
          : { result: { accepted: true, data: bearer } };
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body.method === 'tools/list' ? { result } : result));
    } catch {
      response.writeHead(500).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const child = spawn(process.execPath, [bridge, 'http://127.0.0.1:' + server.address().port + '/fixture', bearer], { stdio: ['pipe', 'pipe', 'pipe'] });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  const errors = [];
  child.stderr.on('data', chunk => errors.push(chunk.toString()));
  const pending = new Map();
  const stdout = [];
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  lines.on('line', line => {
    stdout.push(line);
    const response = JSON.parse(line);
    pending.get(response.id)?.(response);
  });
  const rpc = (id, method, params) => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error('No response: ' + id)); }, 3000);
    pending.set(id, response => { clearTimeout(timeout); pending.delete(id); resolve(response); });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  const initialized = await rpc(1, 'initialize', { protocolVersion: '2025-03-26' });
  assert.equal(initialized.result.protocolVersion, '2025-03-26');
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  const listed = await rpc(2, 'tools/list', {});
  assert.equal(listed.result.tools[0].name, 'wy_targets');
  const returned = await rpc('c', 'tools/call', { name: 'wy_targets', arguments: {} });
  assert.deepEqual(JSON.parse(returned.result.content[0].text), { accepted: true, data: '[REDACTED]' });
  const refused = await rpc(4, 'tools/call', { name: 'reject', arguments: {} });
  assert.deepEqual(refused.result, { content: [{ type: 'text', text: 'Rejected without effect' }], isError: true });
  const unsupported = await rpc(5, 'alien', {});
  assert.equal(unsupported.error.code, -32601);
  assert.equal(requests.length, 3);
  assert.equal(stdout.length, 5);
  assert.ok(!stdout.join('\n').includes(bearer));
  child.stdin.end();
  const [code, signal] = await once(child, 'exit');
  assert.equal(code, 0);
  assert.equal(signal, null);
  assert.deepEqual(errors, []);
});
test('D20-MCP02 non-loopback transport fails closed without disclosing bearer', async () => {
  const bearer = randomBytes(24).toString('hex');
  const child = spawn(process.execPath, [bridge, 'http://example.invalid:8099/', bearer], { stdio: ['pipe', 'pipe', 'pipe'] });
  const output = [];
  child.stdout.on('data', chunk => output.push(chunk.toString()));
  child.stderr.on('data', chunk => output.push(chunk.toString()));
  const [code] = await once(child, 'exit');
  assert.equal(code, 2);
  assert.ok(!output.join('').includes(bearer));
});
