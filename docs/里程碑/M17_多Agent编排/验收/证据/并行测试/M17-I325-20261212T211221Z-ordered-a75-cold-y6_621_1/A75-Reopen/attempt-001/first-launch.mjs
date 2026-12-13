import assert from 'node:assert/strict';

export const initialLabel='运行启动预检';
export const confirmLabel='确认启动';
export const panelHeading='启动前核验';

export function locateLaunchCard(selector) {
  const cards=[...document.querySelectorAll(selector)].filter(card=>card.querySelector(':scope > h3')?.textContent?.trim()==='启动前核验');
  if(cards.length!==1)return null;
  const card=cards[0];
  const history=[...card.querySelectorAll('label')].filter(field=>field.querySelector(':scope > span')?.textContent?.trim()==='启动请求记录');
  return {history:history.map(field=>field.querySelector('select')?.value??null),
    links:[...card.querySelectorAll('small[title]')].map(entry=>entry.getAttribute('title')),
    controls:[...card.querySelectorAll('button')].map(entry=>({text:entry.textContent?.trim(),disabled:entry.disabled||entry.getAttribute('aria-disabled')==='true'}))};
}

export function firstPreflightCard(panel) {
  if(!panel)return false;
  assert.equal(panel.history.length,0,'The sheet must have no historical launch request');
  assert(!panel.controls.some(control=>['查询原收据','按原拒绝收据重新预检',confirmLabel].includes(control.text)),
    'Unexpected pending, retry or confirm control before the first preparation');
  const controls=panel.controls.filter(control=>control.text===initialLabel);
  assert(controls.length<=1,'Ambiguous first preflight control');
  return controls.length===1&&!controls[0].disabled;
}

export function assertFirstPrepare(row,prepared,candidate) {
  assert.deepEqual(row,{id:prepared.prepareId,key:prepared.clientRequestId,previous:null,plan:candidate.id,digest:candidate.digest});
}

export function preparedConfirmationCard(panel,selected) {
  if(!panel)return false;
  assert.equal(panel.history.length,0,'The sheet must still have exactly one launch request');
  assert(!panel.controls.some(control=>['查询原收据','按原拒绝收据重新预检',initialLabel].includes(control.text)),
    'Unexpected unresolved or replacement request');
  if(!panel.links.includes(selected.clientRequestId))return false;
  const controls=panel.controls.filter(control=>control.text===confirmLabel);
  assert(controls.length<=1,'Ambiguous confirmation control');
  return controls.length===1&&!controls[0].disabled;
}
