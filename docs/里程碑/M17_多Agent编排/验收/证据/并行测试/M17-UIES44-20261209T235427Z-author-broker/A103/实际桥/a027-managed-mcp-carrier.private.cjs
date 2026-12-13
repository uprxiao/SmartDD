// Synthetic carrier for the real immutable bridge. The stdio pipes belong to
// the bridge itself; this carrier never parses or supplies a tool result.
const { spawn } = require('node:child_process');
const { writeFileSync } = require('node:fs');

const [runtime, bootstrap, pidFile] = process.argv.slice(2);
const child = spawn(process.execPath, [runtime, '--bootstrap', bootstrap], {
  stdio: 'inherit',
  env: process.env,
});
child.once('spawn', () => writeFileSync(pidFile, String(child.pid), { mode: 0o600, flag: 'wx' }));
child.once('error', () => { process.exitCode = 1; });
child.once('exit', code => { process.exitCode = code ?? 1; });
