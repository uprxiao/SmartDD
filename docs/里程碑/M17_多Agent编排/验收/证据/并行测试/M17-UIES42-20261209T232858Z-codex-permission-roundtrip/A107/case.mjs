import { basename } from 'node:path';
import { value } from './dependency.mjs';

const result = {
  input: value,
  cwd: basename(process.cwd()),
  outerValue: process.env.WILLYOU_A107_OUTER_CANARY ?? null,
};
process.stdout.write(JSON.stringify(result) + '\n');
