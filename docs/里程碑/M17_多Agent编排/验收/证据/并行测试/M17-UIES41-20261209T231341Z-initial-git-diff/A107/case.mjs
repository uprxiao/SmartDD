import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { once } from 'node:events';

const parts = [];
for await (const input of process.stdin) parts.push(input);
const stdin = Buffer.concat(parts).toString('utf8');
const marker = join(process.env.TMPDIR, 'owner-case-only.txt');
const fromPreviousCase = existsSync(marker);
writeFileSync(marker, '真实当前用例的合成暂存');
const scratch = readFileSync(marker, 'utf8');

const stdout = Buffer.from(JSON.stringify({ argv: process.argv.slice(2), stdin, fromPreviousCase, scratch }) + '\n');
const stderr = Buffer.from('应用诊断 🧪\t原始内容\n本行不应被启动前导裁剪\n');

async function send(stream, bytes, split) {
  if (!stream.write(bytes.subarray(0, split))) await once(stream, 'drain');
  await new Promise(resolve => setTimeout(resolve, 25));
  if (!stream.write(bytes.subarray(split))) await once(stream, 'drain');
}
await send(process.stdout, stdout, stdout.indexOf(Buffer.from('前')) + 1);
await send(process.stderr, stderr, 1);
process.exitCode = 7;
