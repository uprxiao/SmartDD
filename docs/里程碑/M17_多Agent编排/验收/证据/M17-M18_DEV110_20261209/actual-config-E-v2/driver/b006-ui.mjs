import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,existsSync,realpathSync,statSync,lstatSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';
const root='/private/tmp/willyou-dev110-b006-config.vtZWSW';
assert.equal(realpathSync(dirname(fileURLToPath(import.meta.url))),join(root,'driver'));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const f=JSON.parse(readFileSync(join(root,'evidence/fixture-result.json'),'utf8'));
assert.equal(sha(join(root,'evidence/fixture-result.json')),'3543fcd93dae80faaee734e52b3e201f626d2bce20281a072e2f76605863d73d');
const [A,B]=f.profiles, M=f.models,T=f.template;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const by=(selector,text,extra={})=>({selector,...(text===undefined?{}:{text}),...extra});
const row=by('.wy-bot-library-list button[aria-label='+JSON.stringify(f.names.template)+']');
const librarySearch=by('.wy-bot-library-list input[placeholder="搜索名称、职责、方法"]');
const modelTab=by('.wy-bot-editor nav[aria-label="Bot 配置"] [role="tab"]','模型与 Skills');
const profile=by('.wy-bot-editor label.wy-bot-field select',undefined,{label:'本机 Agent / Profile'});
const history=by('.wy-bot-detail > .wy-bot-inline select[aria-label="模板历史版本"]');
const search=by('.wy-bot-editor input[aria-label="搜索模型目录"]');
const modelButton=id=>by('.wy-bot-editor [data-testid="bot-model-catalog"] button[aria-label='+JSON.stringify('选择模型 '+id)+']');
const effortButton=id=>by('.wy-bot-editor button[aria-label='+JSON.stringify('选择档位 '+id)+']');
const saveButton=by('.wy-bot-editor .wy-bot-save button','保存新版本');

function readFields(){
 const e=document.querySelectorAll('.wy-bot-editor');
 if(e.length!==1)return {count:e.length};
 const editor=e[0],field=label=>[...editor.querySelectorAll('label.wy-bot-field')].filter(x=>x.querySelector(':scope > span')?.textContent.trim()===label);
 const pf=field('本机 Agent / Profile'),select=pf.length===1?pf[0].querySelector('select'):null;
 const model=editor.querySelectorAll('input[aria-label="目标模型"]'),eff=editor.querySelectorAll('input[aria-label="目标推理档位"]'),catalog=editor.querySelector('[data-testid="bot-model-catalog"]');
 const rows=catalog?[...catalog.querySelectorAll('[aria-label="当前模型目录"] > button')].map(b=>({label:b.getAttribute('aria-label'),text:b.textContent.trim(),disabled:b.matches(':disabled'),pressed:b.getAttribute('aria-pressed')})):[];
 const efforts=[...editor.querySelectorAll('[aria-label="当前模型公布的推理档位"] button')].map(b=>({label:b.getAttribute('aria-label'),text:b.textContent.trim(),disabled:b.matches(':disabled'),pressed:b.getAttribute('aria-pressed')}));
 const native=editor.querySelector('[data-testid="bot-native-profile-probe"]');
 return {count:1,modelTab:editor.querySelector('nav[aria-label="Bot 配置"] [aria-selected="true"]')?.textContent.trim()??null,
  profileCount:pf.length,profile:select?.value??null,profileDisabled:select?.matches(':disabled')??null,
  profileOptions:select?[...select.options].map(o=>({value:o.value,text:o.textContent.trim(),disabled:o.disabled})):[],
  modelCount:model.length,model:model.length===1?model[0].value:null,modelDisabled:model.length===1?model[0].matches(':disabled'):null,
  effortCount:eff.length,effort:eff.length===1?eff[0].value:null,effortDisabled:eff.length===1?eff[0].matches(':disabled'):null,
  search:editor.querySelector('input[aria-label="搜索模型目录"]')?.value??null,rows,efforts,
  notices:editor.innerText,native:native?.innerText??'',nativeValidationButtons:native?[...native.querySelectorAll('button')].map(x=>x.textContent.trim()):[],
  save: [...editor.querySelectorAll('.wy-bot-save button')].map(b=>({text:b.textContent.trim(),disabled:b.matches(':disabled')})),
  readOnly:!!editor.querySelector('fieldset:disabled')};
}
function readHistoryControl(){
 const els=[...document.querySelectorAll('.wy-bot-detail > .wy-bot-inline select[aria-label="模板历史版本"]')];
 if(els.length!==1)return {count:els.length};
 const e=els[0];return {count:1,value:e.value,disabled:e.matches(':disabled'),options:[...e.options].map(o=>({value:o.value,text:o.textContent.trim(),disabled:o.disabled}))};
}
function readFocusedSearch(){
 const es=document.querySelectorAll('.wy-bot-editor input[aria-label="搜索模型目录"]');
 return {count:es.length,focused:es.length===1&&document.activeElement===es[0],value:es.length===1?es[0].value:null};
}
function readLibrarySearch(){
 const es=document.querySelectorAll('.wy-bot-library-list input[placeholder="搜索名称、职责、方法"]');
 return {count:es.length,focused:es.length===1&&document.activeElement===es[0],value:es.length===1?es[0].value:null};
}
function pageSelectedTemplate(label){
 const rows=[...document.querySelectorAll('.wy-bot-library-list button.wy-bot-row-link')],es=rows.filter(e=>e.getAttribute('aria-label')===label);
 const search=document.querySelectorAll('.wy-bot-library-list input[placeholder="搜索名称、职责、方法"]');
 return {library:document.querySelectorAll('[data-testid="bot-library"]').length,matching:es.length,allRows:rows.length,searchCount:search.length,searchValue:search.length===1?search[0].value:null,active:es.length===1&&es[0].getAttribute('data-active')==='true',detailName:document.querySelector('.wy-bot-detail-head h2')?.textContent.trim()??null};
}
export function lexicalPreflight(){
 return [expression(readFields),expression(readHistoryControl),expression(readFocusedSearch),expression(pageSelectedTemplate,T.config.name),expression(readLibrarySearch),expression(locate,librarySearch,null),expression(locate,profile,null),expression(locate,history,null),expression(locate,modelButton(M.selected),{x:1,y:1})].map(s=>{new Function('return '+s);return s.length;});
}
async function makeContext({app,guard,audit,nativeSelect,output,phase}){
 assert(app&&typeof guard==='function'&&typeof audit==='function'&&typeof nativeSelect==='function');
 assert.equal(output,join(root,phase==='edit'?'actual-edit-ui':'actual-reopen-ui'));
 assert(!existsSync(output),'New phase output only; never retry an actual failed/unknown phase');
 mkdirSync(output,{mode:0o700});
 const result={kind:'actual packaged config UI with controlled synthetic model metadata, no provider/native proof',phase,root,templateId:T.id,
  initialRevisionId:T.initialRevisionId,fixtureSHA:sha(join(root,'evidence/fixture-result.json')),startedAt:new Date().toISOString(),steps:[],screenshots:[],inputs:[],nativeHandoffs:[],complete:false};
 const save=()=>writeFileSync(join(output,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});save();
 const obs=async(fn,...args)=>{await guard();return app.evaluate(expression(fn,...args));};
 const until=async(fn,accept,label,ms=13000)=>{const end=Date.now()+ms;let v;while(Date.now()<end){await guard();v=await fn();if(accept(v))return v;await sleep(110);}throw Error('Actual bounded wait failed: '+label+' last='+JSON.stringify(v).slice(0,700));};
 const step=async(id,fn)=>{try{const detail=await fn();result.steps.push({id,state:'observed-pass',detail,at:new Date().toISOString()});save();return detail;}catch(e){result.steps.push({id,state:'observed-fail',message:String(e),at:new Date().toISOString()});save();throw e;}};
 const check=async(stage,expectedVersion)=>{await guard();const v=await audit(stage,expectedVersion);assert(v&&v.ready===true,'External readonly actual database audit not ready: '+stage);return v;};
 const shot=async(label)=>{await guard();const p=join(output,label+'.png');await app.screenshot(p);result.screenshots.push({file:label+'.png',sha256:sha(p)});save();};
 const move=async(point,s)=>{await guard();result.inputs.push({kind:'mouseMoved',spec:s,point});save();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...point});};
 const reveal=async(s,{allowWheel=true}={})=>{const end=Date.now()+13000;let q;while(Date.now()<end){
  q=await obs(locate,s,null);if(q.count===1&&q.clickable&&q.disabled!==true)return q;
  if(allowWheel&&q.count===1&&q.scroll?.delta){await guard();result.inputs.push({kind:'wheel',spec:s,scroll:q.scroll});save();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:q.scroll.x,y:q.scroll.y,deltaX:0,deltaY:q.scroll.delta});await sleep(170);}else await sleep(110);
 }throw Error('Unique visible enabled control not found '+JSON.stringify(s)+' '+JSON.stringify(q).slice(0,350));};
 const click=async(s,options={})=>{
  const first=await reveal(s,options);assert(!['SELECT','OPTION'].includes(first.tag),'Native choices require actual system handoff; never CDP input');
  const stable=await stableHoverPoint({initial:first,measure:p=>obs(locate,s,p),move:p=>move(p,s),settle:sleep});
  assertFinalStablePoint(stable,await obs(locate,s,stable.point));await guard();
  for(const type of ['mousePressed','mouseReleased']){await guard();result.inputs.push({kind:type,spec:s,point:stable.point});save();await app.cdp('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...stable.point});}
 };
 const invoke=async(name,...args)=>{assert(['botConfig.templates','botConfig.templateHistory','botConfig.templateRevision','agents.list','agents.providers','agents.tools'].includes(name),'Readonly allowlist only');await guard();return app.invoke(name,...args);};
 const current=async()=>{const rows=await invoke('botConfig.templates',{includeArchived:true});assert.equal(rows.length,7);assert.equal(rows.filter(r=>r.origin.kind==='official').length,6);const t=rows.find(r=>r.id===T.id);assert(t&&t.origin.kind==='local');return t;};
 const old=()=>invoke('botConfig.templateRevision',{templateId:T.id,revisionId:T.initialRevisionId});
 const fields=()=>obs(readFields);
 const expectFields=async(profileId,model,effort,phase,extra=()=>true)=>until(fields,
  v=>v.count===1&&v.modelTab==='模型与 Skills'&&v.profileCount===1&&v.modelCount===1&&v.effortCount===1&&v.profile===profileId&&v.model===model&&v.effort===effort&&extra(v),
  phase);
 const go=async()=>{
  await click(by('[data-testid=nav-bots]'));
  await until(()=>obs(readLibrarySearch),v=>v.count===1&&v.value==='','real library search control');
  // Real text input instead of any list wheel. The only synthetic label is
  // this exact fresh fixture; no unknown action or previously accepted input.
  await click(librarySearch,{allowWheel:false});
  assert.deepEqual(await obs(readLibrarySearch),{count:1,focused:true,value:''});
  await guard();result.inputs.push({kind:'insertText',spec:librarySearch,syntheticText:T.config.name});save();
  await app.cdp('Input.insertText',{text:T.config.name});
  await until(()=>obs(pageSelectedTemplate,T.config.name),v=>v.library===1&&v.searchCount===1&&v.searchValue===T.config.name&&v.allRows===1&&v.matching===1,'real unique filtered exact synthetic template');
  await click(row,{allowWheel:false});
  await until(()=>obs(pageSelectedTemplate,T.config.name),v=>v.active&&v.detailName===T.config.name&&v.allRows===1&&v.searchValue===T.config.name,'exact selected filtered template');
  await click(modelTab);
 };
 const handoff=async({spec,label,value,expectedText,currentValue,read,controlKind})=>{
  const loc=await reveal(spec);assert.equal(loc.tag,'SELECT');
  const before=await read();assert.equal(before.count,1);assert.equal(before.value,currentValue);
  assert.equal(before.disabled,false);const row=before.options.filter(o=>o.value===value);assert.equal(row.length,1);assert.equal(row[0].disabled,false);
  assert(expectedText(row[0].text),label+' exact native option');
  const handoff={kind:'actual-native-select-required',label,controlKind,selector:spec,point:{x:loc.x,y:loc.y},targetValue:value,targetText:row[0].text,currentValue,options:before.options,issuedAt:new Date().toISOString()};
  result.nativeHandoffs.push({request:handoff});save();await guard();
  // Root owns system foreground selection, exact actual native target/focus and receipt.
  // No CDP selecting, key event on SELECT, DOM/value mutation, RPC substitute.
  const receipt=await nativeSelect(handoff);assert(receipt?.actualNative===true&&receipt.targetValue===value&&receipt.label===label,'Actual native handoff not confirmed; stop');
  await guard();const after=await until(read,v=>v.count===1&&v.value===value,'actual committed system choice '+label);
  result.nativeHandoffs[result.nativeHandoffs.length-1].receipt=receipt;save();return {before,after,receipt};
 };
 const profileRead=async()=>{const v=await fields();return {count:v.profileCount,value:v.profile,disabled:v.profileDisabled,options:v.profileOptions};};
 const historyRead=()=>obs(readHistoryControl);
 return {result,save,obs,until,step,check,shot,click,invoke,current,old,fields,expectFields,go,handoff,profileRead,historyRead};
}
const supportedOnly='其他实际执行器、方法和项目 ACL 不因此通过';
const noStart=v=>!v.nativeValidationButtons.some(x=>x==='验证原生能力'||x==='确认实际调用并验证');
function assertExactConfig(t,expectedVersion,expectedModel){
 assert.equal(t.revision.number,expectedVersion);
 assert.deepEqual(t.revision.config,{...T.config,model:expectedModel});
 if(expectedVersion===1){assert.equal(t.revision.id,T.initialRevisionId);assert.equal(t.revision.digest,T.digest);}
 else assert.notEqual(t.revision.id,T.initialRevisionId);
}
export async function runB006Edit(opts){
 const c=await makeContext({...opts,phase:'edit'});
 try{
  await c.step('initial-v1-actual',async()=>{
   const b=await c.check('before-navigation',1);await c.go();
   const v=await c.expectFields(A.id,M.original,'high','initial original actual fields',v=>v.native.includes(supportedOnly)&&noStart(v));
   assert.equal(v.profileOptions.filter(o=>o.value===A.id&&!o.disabled).length,1);
   assert.equal(v.profileOptions.filter(o=>o.value===B.id&&!o.disabled).length,1);
   const a=v.rows.find(r=>r.label==='选择模型 '+M.original);assert(a&&!a.disabled&&a.pressed==='true');
   assertExactConfig(await c.current(),1,T.config.model);
   await c.shot('initial-v1');return {audit:b,fields:v};
  });
  await c.step('profile-switch-preserves-exact-old-target',async()=>{
   const h=await c.handoff({spec:profile,label:'本机 Agent / Profile',controlKind:'profile',value:B.id,expectedText:s=>s===B.name+' · codex',currentValue:A.id,read:c.profileRead});
   const v=await c.expectFields(B.id,M.original,'high','switch original retained',v=>v.notices.includes('当前目标模型未登记在所选 Profile 中：'+M.original)&&v.native.includes('未登记目标模型')&&noStart(v));
   assert(v.rows.some(r=>r.label==='选择模型 '+M.fallback&&!r.disabled));
   assert(v.rows.some(r=>r.label==='选择模型 '+M.selected&&!r.disabled));
   assert(v.rows.some(r=>r.label==='选择模型 '+M.pending&&r.disabled&&r.text.includes('模型可用性待核')));
   assert(!v.rows.some(r=>r.pressed==='true'));
   assertExactConfig(await c.current(),1,T.config.model);
   await c.shot('profile-switch-original-and-high');return {handoff:h,fields:v,audit:await c.check('after-profile-switch',1)};
  });
  await c.step('search-explicit-target-preserves-old-effort',async()=>{
   await c.click(search);let focus=await c.obs(readFocusedSearch);assert.deepEqual(focus,{count:1,focused:true,value:''});
   await opts.guard();c.result.inputs.push({kind:'insertText',spec:search,syntheticText:'Moss'});c.save();
   await opts.app.cdp('Input.insertText',{text:'Moss'});
   await c.until(c.fields,v=>v.search==='Moss'&&v.rows.length===1&&v.rows[0].label==='选择模型 '+M.selected&&!v.rows[0].disabled,'exact actual search result');
   await c.click(modelButton(M.selected));
   const v=await c.expectFields(B.id,M.selected,'high','explicit new model preserves required high',v=>v.notices.includes('目标档位 high 未在已确认目录中')&&v.native.includes('没有核实目标档位')&&noStart(v));
   assert(v.efforts.some(r=>r.label==='选择档位 low'&&!r.disabled));
   assert(v.efforts.some(r=>r.label==='选择档位 medium'&&!r.disabled));
   assert(!v.efforts.some(r=>r.label==='选择档位 high'));
   assert(!v.efforts.some(r=>r.pressed==='true'));
   assertExactConfig(await c.current(),1,T.config.model);
   await c.shot('selected-new-model-retained-high-missing');return {fields:v,audit:await c.check('after-explicit-model',1)};
  });
  await c.step('explicit-effort-save-new-v2',async()=>{
   await c.click(effortButton('medium'));
   const v=await c.expectFields(B.id,M.selected,'medium','explicit medium actual choice',v=>v.native.includes(supportedOnly)&&noStart(v));
   assert(!v.notices.includes('目标档位 high 未在已确认目录中'));
   assert(v.efforts.some(r=>r.label==='选择档位 medium'&&r.pressed==='true'));
   await c.shot('explicit-effort');await c.check('before-save',1);
   await c.click(saveButton);
   const saved=await c.until(c.current,v=>v.revision.number===2,'unique actual V2 saved',15000);
   assertExactConfig(saved,2,f.expectedModel);assertExactConfig(await c.old(),1,T.config.model);
   const h=await c.invoke('botConfig.templateHistory',{templateId:T.id});
   assert.equal(h.length,2);assert.equal(h.find(r=>r.number===1)?.id,T.initialRevisionId);assert.equal(h.find(r=>r.number===2)?.id,saved.revision.id);
   await c.click(modelTab);
   const fields=await c.expectFields(B.id,M.selected,'medium','saved target literal V2',v=>v.native.includes(supportedOnly)&&noStart(v));
   await c.shot('actual-v2-saved');
   return {templateId:T.id,V2:{id:saved.revision.id,digest:saved.revision.digest,model:saved.revision.config.model},history:h.map(r=>({id:r.id,number:r.number,digest:r.digest})),fields,audit:await c.check('after-save',2)};
  });
  c.result.complete=true;return c.result;
 }catch(e){c.result.error=String(e);try{await c.shot('failure');}catch{}throw e;}
 finally{c.result.endedAt=new Date().toISOString();c.save();}
}
export async function runB006Reopen(opts){
 const c=await makeContext({...opts,phase:'reopen'});
 try{
  await c.step('same-root-reopen-v2',async()=>{
   await c.check('reopen-before-navigation',2);await c.go();
   const v=await c.expectFields(B.id,M.selected,'medium','same physical V2 after normal reopen',v=>v.native.includes(supportedOnly)&&noStart(v));const cur=await c.current();assertExactConfig(cur,2,f.expectedModel);
   await c.shot('actual-v2-reopened');return {revisionId:cur.revision.id,fields:v,audit:await c.check('reopen-current',2)};
  });
  await c.step('actual-native-history-old-v1-readonly',async()=>{
   const s=await c.until(c.historyRead,v=>v.count===1&&v.value===''&&v.options.some(o=>o.value===T.initialRevisionId),'visible actual V1 history option');
   const h=await c.handoff({spec:history,label:'模板历史版本',controlKind:'history',value:T.initialRevisionId,expectedText:t=>t.startsWith('V1 · '),currentValue:'',read:c.historyRead});
   await c.click(modelTab);
   const v=await c.expectFields(A.id,M.original,'high','exact original V1 UI read-only',v=>v.readOnly&&v.modelDisabled&&v.effortDisabled&&v.profileDisabled&&v.save.length===0&&v.notices.includes('历史目标只读'));
   assertExactConfig(await c.old(),1,T.config.model);assertExactConfig(await c.current(),2,f.expectedModel);
   await c.shot('actual-v1-history-original-readonly');return {historyInitial:s,handoff:h,fields:v,audit:await c.check('reopen-v1-history',2)};
  });
  await c.step('actual-native-history-return-v2',async()=>{
   const h=await c.handoff({spec:history,label:'模板历史版本',controlKind:'history-current',value:'',expectedText:t=>t==='当前 V2',currentValue:T.initialRevisionId,read:c.historyRead});
   await c.click(modelTab);const v=await c.expectFields(B.id,M.selected,'medium','return actual current V2',v=>!v.readOnly&&v.native.includes(supportedOnly)&&noStart(v));
   assertExactConfig(await c.current(),2,f.expectedModel);await c.shot('actual-v2-return');return {handoff:h,fields:v,audit:await c.check('reopen-final',2)};
  });
  c.result.complete=true;return c.result;
 }catch(e){c.result.error=String(e);try{await c.shot('failure');}catch{}throw e;}
 finally{c.result.endedAt=new Date().toISOString();c.save();}
}
