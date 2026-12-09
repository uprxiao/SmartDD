import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export function nativeTool(payload, name) {
  const tools = (payload.tools ?? []).flatMap(tool => tool.type === 'namespace'
    ? (tool.tools ?? []).map(item => ({ ...item, namespace: tool.name })) : [tool]);
  const matched = tools.filter(tool => (tool.namespace ?? '').endsWith(name) || (tool.name ?? '').endsWith(name));
  assert.equal(matched.length, 1, 'exact native tool ' + name);
  return matched[0];
}

export function codexToolCall(payload, name, args) {
  const tool = nativeTool(payload, name);
  if (name === 'wy_delegate') assert.equal(tool.parameters?.properties?.profileRevision?.type, 'string', 'actual delegation schema must include profileRevision');
  return { tool, args, callId: 'call_' + randomUUID() };
}

export function codexToolReply(payload, callId) {
  const matches = (payload.input ?? []).filter(item => item.type === 'function_call_output' && item.call_id === callId);
  assert.equal(matches.length, 1, 'exact reply from Codex native call ' + callId);
  const [reply] = matches;
  const text = typeof reply.output === 'string' ? reply.output : reply.output?.map(item => item.text).join('');
  assert.equal(typeof text, 'string');
  // Codex can prefix tool output with a timing line and the exact Output delimiter.
  const body = text.replace(/^Wall time: [0-9]+(?:\.[0-9]+)? seconds?\r?\nOutput:\r?\n/, '');
  const value = JSON.parse(body);
  assert(!value?.error && !value?.isError, text.slice(0,400));
  return value;
}

export function listedAvailable(reply, profileId) {
  const found = reply.targets?.filter(target => target.profileId === profileId);
  assert.equal(found?.length, 1, 'one precise target in current wy_targets');
  const [target] = found;
  assert.equal(target.available, true);
  assert.match(target.revision, /^[0-9a-f]{64}$/);
  return target;
}
