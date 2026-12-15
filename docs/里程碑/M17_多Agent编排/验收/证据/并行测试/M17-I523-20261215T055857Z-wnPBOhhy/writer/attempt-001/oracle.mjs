import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const start = realpathSync(process.argv[2]);
assert(start.startsWith('/private/tmp/willyou-') && start === resolve(process.argv[2]));
const target = process.argv[3];
assert(!target || /^AC0[1-6]$/.test(target));
const rows = (...values) => values.map(value => Object.freeze(value));
const valueError = { name: 'ValueError' };
async function load(file) {
  const path = resolve(start, file);
  assert.equal(realpathSync(path), path);
  return import(pathToFileURL(path).href);
}

const cases = {
  async AC01() {
    const { count_label } = await load('f3-count-label.mjs');
    for (const [input, expected] of [
      [0n, 'empty'], [1n, '1 item'], [2n, '2 items'], [47n, '47 items'],
      [10n ** 25n, '10000000000000000000000000 items'],
    ]) assert.equal(count_label(input), expected);
  },
  async AC02() {
    const { count_label } = await load('f3-count-label.mjs');
    for (const value of [-1n, -(10n ** 5n)]) assert.throws(() => count_label(value), valueError);
    for (const value of [true, false, '1', 0.0, null, Object.freeze([]), [3n]])
      assert.throws(() => count_label(value), TypeError);
  },
  async AC03() {
    const { category_totals, grand_total } = await load('f3-batch-totals.mjs');
    const input = rows(['z',3n],['a',0n],['z',5n],['B',7n],['b',2n],['a',4n],
      ['zero',0n],['emoji🍎',10n**20n]);
    const saved = input.slice();
    const expected = [['B',7n],['a',4n],['b',2n],['emoji🍎',10n**20n],['z',8n],['zero',0n]];
    const totals = category_totals(input);
    assert(totals instanceof Map);
    assert.deepEqual([...totals], expected);
    assert.equal(typeof grand_total(input), 'bigint');
    assert.equal(grand_total(input), (10n**20n) + 21n);
    assert.deepEqual(input, saved);
    assert.deepEqual(category_totals([]), new Map());
    assert.equal(grand_total([]), 0n);
    assert.deepEqual(category_totals(rows(['零',0n])), new Map([['零',0n]]));
    assert.deepEqual([...category_totals(rows(['𐀀',1n],['\uE000',1n],['2',1n],['10',1n])).keys()],
      ['10','2','\uE000','𐀀']);
  },
  async AC04() {
    const { category_totals, grand_total } = await load('f3-batch-totals.mjs');
    const types = [null, Object.freeze([]), 'a', rows(['a']), rows(['a',1n,2n]), [['a',1n]], [42],
      rows([1n,2n]), rows(['a',true]), rows(['a',2.0]), rows(['a','2'])];
    const values = [['',1n],['   ',1n],[' a',1n],['a\t',1n],['a',-1n]];
    for (const callable of [category_totals, grand_total]) {
      for (const value of types) assert.throws(() => callable(value), TypeError);
      for (const value of values) assert.throws(() => callable(rows(value)), valueError);
      assert.throws(() => callable(rows(['valid',2n],['later',false])), TypeError);
      assert.throws(() => callable(rows(['valid',2n],['later',-1n])), valueError);
    }
  },
  async AC05() {
    const { stock_state } = await load('f3-stock-state.mjs');
    for (const [onHand, threshold, expected] of [
      [0n,0n,'empty'],[0n,9n,'empty'],[1n,1n,'low'],[3n,10n,'low'],[10n,10n,'low'],
      [1n,0n,'ready'],[11n,10n,'ready'],[10n**20n,1n,'ready'],[10n**20n,10n**20n,'low'],
    ]) assert.equal(stock_state(onHand, threshold), expected);
  },
  async AC06() {
    const { stock_state } = await load('f3-stock-state.mjs');
    for (const pair of [[-1n,0n],[1n,-1n],[0n,-1n],[-1n,-1n]])
      assert.throws(() => stock_state(...pair), valueError);
    for (const pair of [[true,1n],[1n,false],[0n,true],[false,0n],[0n,'2'],
      [1.0,1n],[1n,1.0],[0n,null],[null,0n]]) assert.throws(() => stock_state(...pair), TypeError);
  },
};
for (const [id, run] of Object.entries(cases)) {
  if (target && id !== target) continue;
  await run();
  process.stdout.write(id + ' PASS\n');
}
