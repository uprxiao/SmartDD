import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export function activeRunBridges(runId, processes, observations, processState) {
  const bridges = processes.filter(row => row.kind === 'bridge' && row.state === 'active');
  assert(bridges.length > 0, 'no active bridge registered for the original run');
  for (const bridge of bridges) {
    assert.equal(bridge.run_id, runId);
    assert(Number.isSafeInteger(bridge.pid) && bridge.pid > 1);
    assert.match(bridge.process_started_at, /^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/);
    assert.equal(processState(bridge.pid, bridge.process_started_at), 'running');
  }
  const verified = bridges.some(bridge => observations.some(row => {
    if (row.run_id !== runId || row.bridge_id !== bridge.process_id) return false;
    const digest = createHash('sha256').update(row.evidence_json).digest('hex');
    if (digest !== row.evidence_hash) return false;
    const peer = JSON.parse(row.evidence_json);
    return peer.schema === 1 && peer.source === 'kernel-peer' && peer.runId === runId &&
      peer.bridgeId === bridge.process_id && peer.pid === bridge.pid &&
      peer.startedAt === bridge.process_started_at && peer.observedAt === row.observed_at;
  }));
  assert(verified, 'an active original bridge requires a matching kernel peer receipt');
  return bridges;
}
