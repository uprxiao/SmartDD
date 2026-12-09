import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { validateHandoff, checkRequestReplay, HandoffRejected } from './contract.mjs';

const inputDigest = createHash('sha256').update('fixture-spec-v1').digest('hex');
const ctx = {
  caller: { projectId: 'p', teamId: 'team', workId: 'work', profileId: 'lead', runId: 'm14-run-1' },
  members: {
    lead: { revision: 'rl', model: 'model-a', scope: ['delivery'], reviewer: null },
    'author-a': { revision: 'ra', model: 'model-a', scope: ['modules/a'], reviewer: 'review-b' },
    'author-c': { revision: 'rc', model: 'model-a', scope: ['modules/c'], reviewer: null },
    'review-b': { revision: 'rb', model: 'model-a', scope: ['reviews'], reviewer: null, access: 'read' },
  },
  inputDigest, projectId: 'p', teamId: 'team', workId: 'work', planRevision: 'plan-v1',
};
const instructions = {
  ticket: 'ticket-a', inputVersion: inputDigest, inputRef: 'input/spec.md',
  output: 'modules/a/report.md', scope: ['modules/a'],
  acceptance: ['include testable findings', 'report unresolved items'],
  reviewer: 'review-b', goal: 'Build one coherent module',
};
const raw = {
  requestKey: 'd20-test-0001', profileId: 'author-a', profileRevision: 'ra', model: 'model-a',
  title: 'Author A task', access: 'write', workspaceMode: 'shared',
  instructions: JSON.stringify(instructions),
};
const attempt = (rawFields = {}, bodyFields = {}, context = ctx) =>
  validateHandoff({ ...raw, instructions: JSON.stringify({ ...instructions, ...bodyFields }), ...rawFields }, context);
const reject = (expected, fn) => assert.throws(fn, err =>
  err instanceof HandoffRejected && err.code === expected);

test('valid real-M14-shaped request yields one normalized, owner- and plan-bound digest', () => {
  const out = attempt();
  assert.equal(out.schema, 'd20-handoff-v1');
  assert.equal(out.projectId, ctx.projectId);
  assert.equal(out.teamId, ctx.teamId);
  assert.equal(out.workId, ctx.workId);
  assert.equal(out.callerRunId, ctx.caller.runId);
  assert.equal(out.profileId, 'author-a');
  assert.equal(out.profileRevision, 'ra');
  assert.equal(out.reviewer, 'review-b');
  assert.deepEqual(out.output, ['modules/a/report.md']);
  assert.match(out.contractDigest, /^[a-f0-9]{64}$/);
  const logicallySame = attempt({ instructions: JSON.stringify(
    Object.fromEntries(Object.entries(instructions).reverse()), null, 2) });
  assert.deepEqual(logicallySame, out);
  assert.notEqual(attempt({}, { goal: 'different' }).contractDigest, out.contractDigest);
  assert.notEqual(attempt({}, {}, { ...ctx, planRevision: 'plan-v2' }).contractDigest, out.contractDigest);
  assert.notEqual(attempt({}, {}, { ...ctx, caller: { ...ctx.caller, runId: 'm14-run-2' } }).contractDigest, out.contractDigest);
});

test('valid unbound-to-reviewer member uses an explicit null; same model is not the member identity', () => {
  const out = attempt({ profileId: 'author-c', profileRevision: 'rc' }, {
    ticket: 'ticket-c', scope: ['modules/c'], output: ['modules/c/report.md'], reviewer: null,
    acceptance: 'one verifiable acceptance condition',
  });
  assert.equal(out.profileId, 'author-c');
  assert.equal(out.model, raw.model);
  assert.equal(out.reviewer, null);
  assert.deepEqual(out.acceptance, ['one verifiable acceptance condition']);
});

test('author and lead cannot be author A reviewer, or delegate to lead itself', () => {
  reject('E_SELF_REVIEW', () => attempt({}, { reviewer: 'author-a' }));
  reject('E_SELF_REVIEW', () => attempt({}, { reviewer: 'lead' }));
  reject('E_SELF_REVIEW', () => attempt({ profileId: 'lead', profileRevision: 'rl' }));
});
test('outsider is not commissioned and false actual caller ancestry is not accepted', () => {
  reject('E_MEMBER', () => attempt({ profileId: 'outsider', profileRevision: 'ro' }));
  for (const field of ['projectId', 'teamId', 'workId']) {
    reject('E_CALLER', () => attempt({}, {}, { ...ctx, caller: { ...ctx.caller, [field]: 'other' } }));
  }
  reject('E_CALLER', () => attempt({}, {}, { ...ctx, caller: { ...ctx.caller, profileId: 'outsider' } }));
});
test('required reviewer cannot be absent, changed, nonexistent or null', () => {
  const withoutReview = { ...instructions };
  delete withoutReview.reviewer;
  reject('E_REVIEW_REQUIRED', () => attempt({ instructions: JSON.stringify(withoutReview) }));
  reject('E_REVIEW_REQUIRED', () => attempt({}, { reviewer: null }));
  reject('E_REVIEW_REQUIRED', () => attempt({}, { reviewer: 'author-c' }));
  reject('E_REVIEW_REQUIRED', () => attempt({}, { reviewer: 'outsider' }));
  reject('E_REVIEW_REQUIRED', () => attempt({}, {}, {
    ...ctx, members: { ...ctx.members, 'author-a': { ...ctx.members['author-a'], reviewer: 'outsider' } },
  }));
});
test('input version must be the exact current immutable digest, not a missing, stale or made-up value', () => {
  const noVersion = { ...instructions };
  delete noVersion.inputVersion;
  reject('E_INPUT_VERSION', () => attempt({ instructions: JSON.stringify(noVersion) }));
  reject('E_INPUT_VERSION', () => attempt({}, { inputVersion: '0'.repeat(64) }));
  reject('E_INPUT_VERSION', () => attempt({}, { inputVersion: 'v1' }));
});
test('member revision and configured model must match', () => {
  reject('E_PROFILE_REVISION', () => attempt({ profileRevision: 'old' }));
  reject('E_MODEL', () => attempt({ model: 'other' }));
});
test('scope is segment-aware, output belongs to task scope and cannot overwrite frozen input', () => {
  reject('E_SCOPE', () => attempt({}, { scope: ['modules'], output: 'modules/a/report.md' }));
  reject('E_SCOPE', () => attempt({}, { scope: ['modules/aa'], output: 'modules/aa/report.md' }));
  reject('E_SCOPE', () => attempt({}, { scope: ['modules/a'], output: 'modules/a2/report.md' }));
  reject('E_SCOPE', () => attempt({}, { scope: ['modules/a'], output: 'modules/c/report.md' }));
  reject('E_SCOPE', () => attempt({}, { inputRef: 'modules/a/input.md', output: 'modules/a/input.md' }));
  assert.deepEqual(attempt({}, { scope: ['modules/a/sub'], output: 'modules/a/sub/report.md' }).scope, ['modules/a/sub']);
});
test('all paths reject separators, traversal, absolutes, host-dependent or ambiguous syntax', () => {
  const malformed = [
    '../escape', '/etc/passwd', 'modules/a/../c', 'modules/a//oops',
    'C:\\temp\\file', 'modules/a\\file', 'https://example.com/f', '~/file', '.',
    'modules/a/%2e%2e', 'modules/a/file ', 'modules/a/file.', 'modules/a/./x',
    'modules/a/new\nline', 'modules/a/file?copy', 'modules/a/file#fragment',
  ];
  for (const invalid of malformed) {
    reject('E_PATH', () => attempt({}, { output: invalid }));
    reject('E_PATH', () => attempt({}, { scope: [invalid] }));
    reject('E_PATH', () => attempt({}, { inputRef: invalid }));
  }
});
test('access/workspace selection is explicit; read-only member cannot be granted writes', () => {
  reject('E_ACCESS', () => attempt({ access: 'unexpected' }));
  reject('E_ACCESS', () => attempt({ access: 'read', workspaceMode: 'worktree' }));
  reject('E_ACCESS', () => attempt({ profileId: 'review-b', profileRevision: 'rb', access: 'write' },
    { reviewer: null, scope: ['reviews'], output: 'reviews/result.md' }));
});
test('malformed and untyped contracts do not become accepted model scope', () => {
  reject('E_INSTRUCTIONS', () => attempt({ instructions: 'write anything' }));
  reject('E_UNKNOWN_FIELD', () => attempt({}, { projectId: 'other' }));
  reject('E_INVALID_LIST', () => attempt({}, { scope: 'modules/a' }));
  reject('E_ACCEPTANCE', () => attempt({}, { acceptance: [''] }));
  reject('E_DUPLICATE', () => attempt({}, { scope: ['modules/a', 'modules/a'] }));
  reject('E_REQUEST_KEY', () => attempt({ requestKey: '123' }));
});
test('same original request reuses original receipt, including unknown; mutated intent is rejected', () => {
  const normalized = attempt();
  const accepted = { ...normalized, state: 'accepted' };
  assert.equal(checkRequestReplay(null, normalized), 'new');
  assert.equal(checkRequestReplay(accepted, normalized), 'reuse-original');
  assert.equal(checkRequestReplay({ ...accepted, state: 'unknown' }, normalized), 'query-original');
  reject('E_REPLAY_CONFLICT', () => checkRequestReplay(accepted, attempt({}, { goal: 'mutated' })));
});
