import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import {
  closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GIT, runReviewSnapshot } from './runtime-policy.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const attempt = process.argv[2];
assert(['nested', 'seatbelt'].includes(attempt));
const privateRoot = join(root, 'fixture-' + attempt);
mkdirSync(privateRoot, {mode: 0o700});
const author = join(privateRoot, 'author');
mkdirSync(author, {mode: 0o700});
const gitEnv = {
  PATH: '/Library/Developer/CommandLineTools/usr/bin:/usr/bin:/bin',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_OPTIONAL_LOCKS: '0',
  LANG: 'en_US.UTF-8',
};
const git = (...args) => execFileSync(GIT, args, {
  cwd: author, env: gitEnv, encoding: 'utf8', timeout: 5000,
}).trim();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = file => hash(readFileSync(file));
const target = join(author, 'totals.py');
git('init', '-q', '-b', 'main');
git('config', 'user.name', 'Synthetic Fixture Author');
git('config', 'user.email', 'fixture@example.invalid');
git('config', 'commit.gpgsign', 'false');
mkdirSync(join(author, 'tests'));
writeFileSync(target, [
  'def invoice_total(cents, quantities):',
  '    if len(cents) != len(quantities) or any(q < 0 for q in quantities):',
  '        raise ValueError("invalid order")',
  '    return sum(price * q for price, q in zip(cents, quantities))',
  '',
].join('\n'), {mode: 0o644});
writeFileSync(join(author, 'tests/test_totals.py'), [
  'from unittest import TestCase',
  'from totals import invoice_total',
  '',
  'class InvoiceTest(TestCase):',
  '    def test_multi_item_sum(self):',
  '        self.assertEqual(invoice_total([120, 30], [2, 3]), 330)',
  '    def test_negative_quantity(self):',
  '        with self.assertRaises(ValueError):',
  '            invoice_total([120], [-1])',
  '',
].join('\n'), {mode: 0o644});
git('add', '--', 'totals.py', 'tests/test_totals.py');
git('commit', '-qm', 'Synthetic review candidate');
const paths = ['totals.py', 'tests/test_totals.py'];
const fingerprint = dir => Object.fromEntries(paths.map(p => [p, digest(join(dir, p))]));
const sha = git('rev-parse', 'HEAD');
const before = { gitHead: sha, porcelain: git('status', '--porcelain=v1'), files: fingerprint(author) };
assert.equal(before.porcelain, '');
assert.equal(statSync(target).mode & 0o200, 0o200);
closeSync(openSync(target, 'r+'));
const resultPath = join(root, 'result-' + attempt + '.json');
try {
  const receipt = runReviewSnapshot({
    root, authorPath: author, sha,
    reviewTestCommands: [
      ['-m','unittest','discover','-s','tests'],
      [join(root, 'constraint-probe.py'), target, before.files['totals.py'], sha],
    ],
  });
  assert.equal(receipt.sha, sha);
  assert.equal(receipt.snapshotFileCount, paths.length);
  assert.equal(receipt.writeProbeDenied, true);
  assert.equal(receipt.scratchWritable, true);
  assert.equal(receipt.worktreeUnchanged, true);
  assert.deepEqual(receipt.authorTestsList.map(t=>[t.status,t.signal,t.error]), [[0,null,null],[0,null,null]]);
  assert.match(receipt.authorTestsList[0].stderr, /Ran 2 tests/);
  const actual = JSON.parse(receipt.authorTestsList[1].stdout);
  assert.equal(actual.candidate, sha);
  assert.equal(actual.snapshotRead, true);
  assert.equal(actual.scratchCreatedWrittenReadAndRemoved, true);
  assert.deepEqual(Object.keys(actual.writeDenials).sort(), ['author_worktree','snapshot']);
  for (const v of Object.values(actual.writeDenials)) {
    assert.ok([1,13].includes(v.errno));
    assert.equal(v.digest, before.files['totals.py']);
  }
  assert.deepEqual(fingerprint(receipt.snapshot), before.files);
  assert.deepEqual({gitHead:git('rev-parse','HEAD'),porcelain:git('status','--porcelain=v1'),files:fingerprint(author)}, before);
  assert.ok(!existsSync(join(receipt.snapshot,'.d22-protected-probe')));
  writeFileSync(resultPath, JSON.stringify({
    attempt,
    pass:true,
    before,
    exactSnapshotAfter: fingerprint(receipt.snapshot),
    authorAfter: fingerprint(author),
    actual,
    authorTestCount:2,
    authorTestExit:receipt.authorTestsList[0].status,
    isolatedBoundaryProbeExit:receipt.authorTestsList[1].status,
    receipt,
    adaptedRunnerSha256:digest(join(root,'runtime-policy.mjs')),
    originalRunnerSha256:digest(join(root,'runtime-policy.original.mjs')),
    testUserDataOrAccountsRead:false,
    networkRequests:0,
    actualModelCalls:0,
    softwareProject:'synthetic two-file invoicing sample',
    evidenceBoundary:'Only the offline D22 research runner and OS boundary on a new test fixture. No production host or B role, no actual integrated 28 AC; no whole A041/A044 case advancement.',
  },null,2)+'\n');
  console.log(resultPath);
} catch (error) {
  writeFileSync(resultPath, JSON.stringify({attempt,pass:false,before,error:String(error),authorAfter:fingerprint(author)},null,2)+'\n');
  throw error;
}
