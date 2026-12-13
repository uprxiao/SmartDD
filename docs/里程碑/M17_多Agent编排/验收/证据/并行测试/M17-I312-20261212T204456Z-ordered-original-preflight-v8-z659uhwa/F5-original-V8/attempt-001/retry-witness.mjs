import assert from 'node:assert/strict';

export const retryLabel='按原拒绝收据重新预检';
export const ordinaryLabel='运行启动预检';
export const confirmationLabel='确认启动';
export const panelHeading='启动前核验';

// This runs only as a read-only renderer observation. Scrolling and input
// still follow the bound, hit-tested geometry driver.
export function locateLaunchCard(selector) {
  const cards=[...document.querySelectorAll(selector)].filter(card=>card.querySelector(':scope > h3')?.textContent?.trim()==='启动前核验');
  if(cards.length!==1)return null;
  const card=cards[0];
  const history=[...card.querySelectorAll('label')].filter(field=>field.querySelector(':scope > span')?.textContent?.trim()==='启动请求记录');
  return {history:history.map(field=>field.querySelector('select')?.value??null),
    links:[...card.querySelectorAll('small[title]')].map(entry=>entry.getAttribute('title')),
    controls:[...card.querySelectorAll('button')].map(entry=>({text:entry.textContent?.trim(),disabled:entry.disabled||entry.getAttribute('aria-disabled')==='true'}))};
}

export function currentRejectedCard(panel,oldLaunch) {
  if(!panel)return false;
  if(panel.history.length>1||panel.history.some(value=>value!==''))throw Error('Launch selector is on a historical row');
  if(panel.controls.some(control=>control.text==='查询原收据'))throw Error('An unresolved original launch request must first be queried, never reissued');
  if(!panel.links.includes(oldLaunch.client_request_id)||!panel.links.includes(oldLaunch.receipt_id))return false;
  assert(!panel.controls.some(control=>control.text===ordinaryLabel||control.text===confirmationLabel),'Unexpected action while original reject is displayed');
  const controls=panel.controls.filter(control=>control.text===retryLabel);
  assert(controls.length<=1,'Ambiguous retry control under exact launch card');
  return controls.length===1&&!controls[0].disabled;
}

export function assertPriorReceiptLinked(raw,prepared,original,candidate) {
  assert.deepEqual(raw,{id:prepared.prepareId,key:prepared.clientRequestId,previous:original.receipt_id,plan:candidate.id,digest:candidate.digest});
  assert.notEqual(prepared.prepareId,original.id);
  assert.notEqual(prepared.clientRequestId,original.client_request_id);
}
