import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { activeRunBridges } from './bridge-proof.mjs';

const archived = new URL('../../evidence-b82556cbc-a27-attempt083/attempt-083/reconciled-read-only.json', import.meta.url);
const { run: [run], processes, observations, worker: [worker], kernelAfterExit } =
  JSON.parse(readFileSync(archived, 'utf8'));
const bridge = processes.find(row => row.kind === 'bridge');
const whileWritePending = { ...bridge, state: 'active' };
const stoppedNow = () => 'stopped';

test('083 bridge attachment and peer proof predate the write worker and bridge exit follows', () => {
  assert(bridge.attached_at < observations[0].observed_at);
  assert(observations[0].observed_at < worker.created_at);
  assert(worker.created_at < bridge.ended_at);
  assert.equal(kernelAfterExit.bridge.pid, bridge.pid);
  assert.equal(kernelAfterExit.bridge.state, 'stopped');
  // Model only the live state at the earlier capture boundary. The actual offline
  // kernel result above was captured after graceful cleanup and remains stopped.
  const testProbe = (pid, startedAt) =>
    pid === bridge.pid && startedAt === bridge.process_started_at ? 'running' : 'unknown';
  assert.deepEqual(
    activeRunBridges(run.run_id, [whileWritePending], observations, testProbe),
    [whileWritePending],
  );
});

test('different guessed enums and stopped or reused processes cannot meet the original-bridge oracle', () => {
  assert.throws(() => activeRunBridges(run.run_id, processes, observations, stoppedNow), /no active bridge/);
  assert.throws(() => activeRunBridges(run.run_id, [{ ...bridge, state: 'running' }],
    observations, stoppedNow), /no active bridge/);
  assert.throws(() => activeRunBridges(run.run_id, [whileWritePending], observations, stoppedNow), /stopped/);
});

test('a mismatching or corrupt kernel peer receipt blocks even a registered active process', () => {
  const liveForTest = () => 'running';
  const [peer] = observations;
  assert.throws(() => activeRunBridges(run.run_id, [whileWritePending], [
    { ...peer, bridge_id: 'another-bridge' },
  ], liveForTest), /kernel peer receipt/);
  assert.throws(() => activeRunBridges(run.run_id, [whileWritePending], [
    { ...peer, evidence_json: peer.evidence_json + ' ' },
  ], liveForTest), /kernel peer receipt/);
  assert.throws(() => activeRunBridges(run.run_id, [
    { ...whileWritePending, process_started_at: 'darwin-proc-v1:1:2' },
  ], observations, liveForTest), /kernel peer receipt/);
});
