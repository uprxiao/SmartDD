import assert from 'node:assert/strict';
import {sha} from './guards.mjs';
import {baseMarker,requiredMarker,scopeMarker} from './scenario.mjs';

const group='[data-testid="bot-group"]';
const surface=group+' .wy-bot-work-pane';
const viewer='[data-testid="agent-attachment-preview"]';
const tab='[role="tablist"][aria-label="团队工作四页签"] [role="tab"]';
function exactVersion(selector,active){
  const rows=[...document.querySelectorAll(selector)].filter(v=>v.closest('label')?.querySelector(':scope > span')?.textContent==='精确成果版本');
  if(rows.length!==1)return null;
  const list=[...rows[0].options].map(option=>({key:option.value,text:option.text}));
  return {value:rows[0].value,available:list,exact:list.find(item=>item.key===active)?.text??null};
}
function readOnlyPreview(selector){
  const x=document.querySelector(selector);
  if(!x)return null;
  const editor=x.querySelector('.cm-content');
  const cm=editor?.cmView?.view;
  return {caption:x.querySelector('[data-testid="bot-attachment-source"]')?.textContent??'',
    pending:x.querySelector('[role="status"]')?.textContent??'',
    error:x.querySelector('[role="alert"]')?.textContent??'',
    visibleText:(x.querySelector('.fw-content')?.innerText??''),
    hasEditor:!!cm,editorReadOnly:cm?.state?.readOnly??null,
    editable:x.querySelectorAll('[contenteditable="true"],textarea:not([readonly]),input:not([readonly])').length,
    fullText:cm?.state?.doc?.toString()??null};
}
function historyHint(selector){
  const area=document.querySelector(selector);
  return [...(area?.querySelectorAll('details.wy-bot-review-record')??[])].map(x=>({title:x.querySelector('summary')?.textContent??'',text:x.textContent??''}));
}
export const historyDomChecks=[exactVersion,readOnlyPreview,historyHint];

export async function compareInProduct(ui,proof){
  const {click,button,select,until,obs,shot}=ui;
  const [v1,v2]=proof.versions;
  const first=proof.sourceFiles.find(x=>x.metadata.versionId===v1.versionId),second=proof.sourceFiles.find(x=>x.metadata.versionId===v2.versionId);
  assert(first&&second);
  const outcome=[];
  const choose=async(key)=>{await click({selector:tab,text:'成果'});await click({selector:surface+' .wy-bot-row-link',contains:key+' ·'});};
  const opening=async(ref,result,artifactPart,title)=>{
    const expected=ref.ordinal===1&&artifactPart==='out'?'历史':'当前';
    const current=()=>obs(exactVersion,surface+' select',ref.versionId);
    await until(current,e=>e?.available.some(v=>v.key===ref.versionId)&&!!e.exact,'exact '+title+' version selector');
    await select({selector:surface+' select',label:'精确成果版本'},ref.versionId);
    const actual=await until(current,x=>x?.value===ref.versionId&&x.exact.includes(ref.digest.slice(0,12)),'actual '+title+' version selected');
    assert(actual.exact.includes(expected));
    if(artifactPart==='out'&&ref.ordinal===1){
      const raw=proof.reviewer.reviewReceipts[0];
      await until(()=>obs(historyHint,surface),values=>values.some(r=>r.text.includes(raw)&&r.text.includes('不作为当前目标的放行依据')),'actual historical original review receipt');
    }
    await button('打开成果 V'+ref.ordinal+' 原件（只读）',surface+' button');
    const opened=await until(()=>obs(readOnlyPreview,viewer),
      p=>p?.caption.includes('成果 V'+ref.ordinal+' · 原件 · 只读 · '+ref.digest.slice(0,12))&&
      !p.pending&&!p.error&&p.visibleText.includes(result.marker),'version opened through exact read-only original');
    assert.equal(opened.editable,0);
    if(result.lacks)assert(!opened.visibleText.includes(result.lacks));
    let digest=null;
    if(opened.fullText!==null){
      digest=sha(opened.fullText);
      assert.equal(digest,ref.digest);
      assert.equal(opened.editorReadOnly,true);
    }
    await shot(title);
    outcome.push({version:ref,selection:actual.exact,explicitReadOnlyLabel:opened.caption,editorReadOnly:opened.editorReadOnly,
      fullUiTextSha256:digest,fullReadByNativeRoleAlreadyProven:artifactPart==='out',oldReviewIsHistorical:artifactPart==='out'&&ref.ordinal===1});
  };
  await choose('out');
  await opening(v2,{marker:requiredMarker},'out','v2-current-readonly');
  await opening(v1,{marker:baseMarker,lacks:requiredMarker},'out','v1-history-readonly');
  await opening(v2,{marker:requiredMarker},'out','v2-return-current');
  const z=proof.sourceFiles.find(x=>x.metadata.versionId===proof.independentUnchanged.id);
  assert(z);
  await choose('scope');
  await opening({artifactId:z.metadata.artifactId,versionId:z.metadata.versionId,ordinal:z.metadata.ordinal,digest:z.digest},
    {marker:scopeMarker},'scope','independent-z-readonly');
  return {observed:outcome,productVersionHistoryOnly:true,nativeAclRefusalInferred:false};
}
