import assert from 'node:assert/strict';

export function verifyPreparedStop(result, run) {
  assert.deepEqual(result.lateForks, [], 'A real native process must not fork after preparation is stopped');
  assert.deepEqual(result.lateActive, [], 'The stopped run must not become active');
  assert.equal(run.state, 'stopped');
  assert.equal(run.pid, null);
  assert.equal(run.process_started_at, null);
  assert.equal(run.error_code, null);
  assert.equal(result.afterStop.turns[0].status, 'accepted');
  assert.equal(result.afterStop.turns[0].run_id, null);
  assert.deepEqual(result.modelRequests, []);
  assert.deepEqual(result.afterStop.bridges, []);
  assert.deepEqual(result.afterStop.preparations, []);
  for (const process of result.afterStop.processes) {
    assert.ok(['cli', 'bridge'].includes(process.kind));
    assert.equal(process.state, 'canceled', 'An unseen reservation must be explicitly canceled');
    assert.equal(process.pid, null);
    assert.equal(process.process_started_at, null);
    assert.equal(process.attached_at, null);
    assert.ok(process.ended_at, 'A reservation must have an audit completion time');
  }
  assert.deepEqual(result.beforeStop.snapshots, [{kind:'run_preparing'}]);
  assert.ok(['run_preparing', 'business'].includes(result.afterStop.snapshots[0]?.kind));
  assert.equal(result.afterStop.snapshots.length, 1);
}
