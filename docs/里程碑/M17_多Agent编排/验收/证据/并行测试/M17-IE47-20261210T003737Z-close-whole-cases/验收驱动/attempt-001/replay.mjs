import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';

const source = readFileSync(process.env.WY_HARNESS_SOURCE, 'utf8');
const start = source.indexOf('    const mainEvaluate = async (');
const end = source.indexOf('    return {\n      cdp,', start);
assert(start >= 0 && end > start);
const implementation = source.slice(start, end);

function setup({requestFails=false, releaseFails=false}={}) {
  const events = [];
  const requestError = new Error('original inspector timeout');
  const releaseError = new Error('object release timeout');
  const session = {
    nextGroup: () => 'main-eval-1',
    async call(method, params, timeoutMs = 25000) {
      events.push({method, params, timeoutMs});
      if (requestFails && events.length === 1) throw requestError;
      if (method === 'Runtime.releaseObjectGroup' && releaseFails) throw releaseError;
      return {result:{result:{value:true}}};
    },
  };
  const evaluate = vm.runInNewContext(`let mainSession;${implementation}\nmainEvaluate`, {
    connectMainInspection: async () => session,
    inspectMain: true,
    assert,
    child: {exitCode:null, signalCode:null},
  });
  return {evaluate, events, requestError, releaseError};
}

test('blocked synchronous inspection preserves the original error and bounds release', async () => {
  const {evaluate, events, requestError} = setup({requestFails:true, releaseFails:true});
  await assert.rejects(evaluate('true',{timeoutMs:4000,synchronous:true}), error => error === requestError);
  assert.deepEqual(events.map(e=>e.method), ['Runtime.evaluate','Runtime.releaseObjectGroup']);
  assert(events[0].timeoutMs <= 4000);
  assert.equal(events[1].timeoutMs, 1000);
  assert.equal(events[1].params.objectGroup, 'main-eval-1');
});

test('blocked async inspection still clears the original promise and bounds release', async () => {
  const {evaluate, events, requestError} = setup({requestFails:true, releaseFails:true});
  await assert.rejects(evaluate('true',{timeoutMs:4000}), error => error === requestError);
  assert.deepEqual(events.map(e=>e.method), ['Runtime.evaluate','Runtime.evaluate','Runtime.releaseObjectGroup']);
  assert.match(events[1].params.expression,/pending\?\.delete\("main-eval-1"\)/);
  assert.deepEqual(events.slice(1).map(e=>e.timeoutMs), [1000,1000]);
});

test('successful synchronous inspection uses the normal release budget and surfaces its errors', async () => {
  const {evaluate, events, releaseError} = setup({releaseFails:true});
  await assert.rejects(evaluate('true',{synchronous:true}), error => error === releaseError);
  assert.equal(events[1].timeoutMs, 25000);
});
