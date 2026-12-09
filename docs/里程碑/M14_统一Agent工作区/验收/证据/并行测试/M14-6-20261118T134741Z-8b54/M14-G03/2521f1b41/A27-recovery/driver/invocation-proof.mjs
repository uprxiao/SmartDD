import assert from 'node:assert/strict';

export function verifyRecoveredInvocation(invocation, original, source) {
  assert(invocation, source + ' must return the original invocation');
  assert.equal(invocation.id, original.operationId, source + ' operation ID');
  assert.equal(invocation.runId, original.runId, source + ' original run ID');
  assert.equal(invocation.state, 'unknown', source + ' terminal invocation state');
  assert.equal(invocation.effectState, 'unknown', source + ' effect state');
  assert.equal(invocation.errorCode, 'HOST_INTERRUPTED', source + ' recovery reason');
  assert.equal(invocation.attemptCount, 1, source + ' original single attempt');
  assert(typeof invocation.endedAt === 'string' && Number.isFinite(Date.parse(invocation.endedAt)),
    source + ' must persist an end time');
}

export function invocationFromRow(row) {
  return {
    id: row.operation_id, runId: row.run_id, state: row.state, effectState: row.effect_state,
    attemptCount: row.attempt_count, errorCode: row.error_code, endedAt: row.ended_at,
  };
}
