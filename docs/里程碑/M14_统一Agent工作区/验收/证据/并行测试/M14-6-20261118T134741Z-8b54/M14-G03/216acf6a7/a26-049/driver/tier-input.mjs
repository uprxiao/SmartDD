import assert from 'node:assert/strict';

export const selector = 'select[aria-label="权限档位"]';
export const tierLabel = { ask: '请求批准', auto: '帮我批准', full: '完全访问' };
export const tierState = `(() => {
  const field = document.querySelector('select[aria-label="权限档位"]');
  return field ? { active: document.activeElement === field, value: field.value, disabled: field.disabled,
    options: [...field.options].map(option => [option.value, option.label, option.disabled]) } : null;
})()`;
export const observeTier = `(() => {
  const field = document.querySelector('select[aria-label="权限档位"]');
  if (!field) return false;
  for (const type of ['keydown','keypress','input','change']) {
    field.addEventListener(type, event => console.debug('A26_SELECT_EVENT ' + JSON.stringify({
      type, key: event.key, value: field.value, trusted: event.isTrusted
    })), {once:true});
  }
  return true;
})()`;

export async function tab(app) {
  const tabKey = { key:'Tab', code:'Tab', windowsVirtualKeyCode:9, nativeVirtualKeyCode:48 };
  for (const type of ['rawKeyDown','keyUp']) await app.cdp('Input.dispatchKeyEvent', { type, ...tabKey });
}

export async function chooseFocusedTier(app, tier) {
  const before = await app.evaluate(tierState);
  assert(before?.active && !before.disabled, 'the actual parent select must have keyboard focus');
  const label = tierLabel[tier];
  assert(label, 'choose a known tier');
  assert(before.options.some(([value, name, disabled]) => value === tier && name === label && !disabled));
  const prefix = Array.from(label)[0];
  assert.equal(before.options.filter(([, name, disabled]) => !disabled && name.startsWith(prefix)).length, 1);
  if (before.value === tier) return { before, noChange: true };
  assert.equal(await app.evaluate(observeTier), true);
  // Native select type-ahead consumes a printable keypress. The old raw End did not select any value.
  await app.cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: prefix });
  await app.cdp('Input.dispatchKeyEvent', { type: 'char', key: prefix, text: prefix, unmodifiedText: prefix });
  await app.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: prefix });
  return { before, prefix };
}
