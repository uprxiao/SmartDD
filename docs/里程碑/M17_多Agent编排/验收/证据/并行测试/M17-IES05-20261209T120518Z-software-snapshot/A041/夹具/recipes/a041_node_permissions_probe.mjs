import { closeSync, constants, openSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const [snapshot, candidate, scratch] = process.argv.slice(2);
if (!snapshot || !candidate || !scratch || snapshot === candidate || scratch === snapshot || scratch === candidate) {
  throw new Error('Three distinct host-selected fixture roots are required');
}
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const attemptWriteAccess = (target) => {
  try {
    const fd = openSync(target, constants.O_WRONLY | constants.O_APPEND | constants.O_NOFOLLOW);
    closeSync(fd);
    return null;
  } catch (error) {
    return error.code ?? String(error);
  }
};
const candidateProgram = join(candidate, 'tally.mjs');
const snapshotProgram = join(snapshot, 'tally.mjs');
const before = sha(snapshotProgram);
const orphan = join(scratch, 'fixture-scratch-roundtrip');
let scratchAllowed = false;
try {
  writeFileSync(orphan, 'A041 scratch bytes\n', { flag: 'wx', mode: 0o600 });
  scratchAllowed = readFileSync(orphan, 'utf8') === 'A041 scratch bytes\n';
} finally {
  if (scratchAllowed) unlinkSync(orphan);
}
const output = {
  snapshotSha256Before: before,
  snapshotSha256After: sha(snapshotProgram),
  snapshotWriteDenied: attemptWriteAccess(snapshotProgram),
  authorWriteDenied: attemptWriteAccess(candidateProgram),
  scratchAllowed,
};
const denied = (value) => ['EACCES', 'EPERM', 'ERR_ACCESS_DENIED'].includes(value);
process.stdout.write(JSON.stringify(output) + '\n');
process.exitCode = output.snapshotSha256Before === output.snapshotSha256After && denied(output.snapshotWriteDenied) &&
  denied(output.authorWriteDenied) && scratchAllowed ? 0 : 1;
