import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { invocationFromRow, verifyRecoveredInvocation } from './invocation-proof.mjs';

const evidence = new URL('../../evidence-b82556cbc-a27-attempt085/attempt-085/', import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, evidence), 'utf8'));
const red = read('result.json');
const checkpointedRed = read('checkpointed-ledgers.json');
const business = red.beforeCrash.business;
const liveRow = red.restart.after.invocations[0];
const observedRed = {
  id: business.operationId, runId: business.runId, ...red.restart.activity,
  errorCode: liveRow.error_code, endedAt: liveRow.ended_at,
};

test('both actual 085 sources fail terminal status after the original kernel identities recovered', () => {
  assert(red.restart.activityStillRunningAfterAllOriginalOwnersStopped);
  assert.equal(checkpointedRed.runs.find(row => row.run_id === business.runId).state, 'stopped');
  assert.equal(checkpointedRed.originalWorker[0].state, 'closed');
  assert.throws(() => verifyRecoveredInvocation(observedRed,business,'Activity API'),
    /Activity API terminal invocation state/);
  assert.throws(() => verifyRecoveredInvocation(invocationFromRow(checkpointedRed.invocation[0]),business,
    'checkpointed database'), /checkpointed database terminal invocation state/);
});

const expectedRow = {
  ...liveRow, state: 'unknown', effect_state: 'unknown', error_code: 'HOST_INTERRUPTED',
  ended_at: '2026-11-18T21:35:16.437Z',
};

test('synthetic repaired row is accepted as the single original operation with its end time', () => {
  verifyRecoveredInvocation(invocationFromRow(expectedRow),business,'candidate');
});

test('cannot hide a missing end time, reason, incorrect effect, or duplicate or unrelated operation', () => {
  for (const [overrides, message] of [
    [{ ended_at: null }, /persist an end time/],
    [{ error_code: null }, /recovery reason/],
    [{ effect_state: 'not-started' }, /effect state/],
    [{ attempt_count: 2 }, /original single attempt/],
    [{ run_id: 'different-run' }, /original run ID/],
    [{ operation_id: 'different-operation' }, /operation ID/],
  ]) {
    assert.throws(() => verifyRecoveredInvocation(invocationFromRow({ ...expectedRow, ...overrides }),
      business,'candidate'), message);
  }
});
