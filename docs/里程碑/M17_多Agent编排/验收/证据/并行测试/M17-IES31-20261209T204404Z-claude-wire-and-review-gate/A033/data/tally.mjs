import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
if (!existsSync(join(root, 'rules', 'limit.txt'))) {
  process.stdout.write(JSON.stringify({ unavailable: 'rules/limit.txt' }) + '\n');
  process.exitCode = 73;
} else {
  const limit = Number(readFileSync(join(root, 'rules', 'limit.txt'), 'utf8').trim());
  const input = JSON.parse(readFileSync(process.argv[2] === '--stdin-amounts' ? 0 : join(root, 'input.json'), 'utf8'));
  if (!Number.isSafeInteger(limit) || !Array.isArray(input.amounts) || !input.amounts.every(Number.isSafeInteger)) {
    process.stdout.write(JSON.stringify({ unavailable: 'invalid-input' }) + '\n');
    process.exitCode = 73;
  } else {
    const count = input.amounts.filter((value) => value <= limit).length;
    process.stdout.write(JSON.stringify({ due_count: count }) + '\n');
  }
}
