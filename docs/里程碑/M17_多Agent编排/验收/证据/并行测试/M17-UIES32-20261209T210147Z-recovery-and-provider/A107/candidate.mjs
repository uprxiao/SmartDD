import { writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';

const mode = process.argv[2];
const report = JSON.stringify({ total: 42, label: '固定合成样例 🧪' }) + '\n';
writeSync(1, report);

if (mode === 'await-cancel') {
  writeFileSync(join(process.env.TMPDIR, 'cancel-ready.json'), JSON.stringify({
    pid: process.pid,
    executable: process.execPath,
    version: process.version,
    cwd: process.cwd(),
  }), { flag: 'wx', mode: 0o600 });
  setInterval(() => {}, 1000);
}
