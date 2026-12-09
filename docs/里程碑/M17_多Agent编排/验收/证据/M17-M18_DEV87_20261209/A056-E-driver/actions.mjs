import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
const by=(selector,text)=>({selector,...(text!==undefined?{text}:{})});
const DETAIL='[data-testid="bot-group"] .wy-bot-work-detail';
const REASON_LABEL='控制原因（真实宿主决策）',CANCEL='取消并等待原收尾';
export const reason='A056 本轮私有验收：取消原已受理、尚未发行的测试工作';
export function readReason(){
 const labels=[...document.querySelectorAll('[data-testid="bot-group"] .wy-bot-work-detail label.wy-bot-field')].filter(l=>l.querySelector(':scope > span')?.textContent?.trim()==='控制原因（真实宿主决策）');
 const inp=labels.length===1?labels[0].querySelector('input'):null;
 return {count:labels.length,active:!!inp&&document.activeElement===inp,disabled:inp?.disabled??null,value:inp?.value??null};
}
export function readHeader(){
 const h=document.querySelector('[data-testid="bot-group"] .wy-bot-work-detail .wy-bot-detail-head');if(!h)return null;
 const state=h.querySelector(':scope > .wy-bot-status');
 return {title:h.querySelector('h2')?.textContent?.trim(),idText:h.querySelector('p')?.textContent?.trim(),state:state?.getAttribute('data-state'),label:state?.textContent?.trim()};
}
export function readAttemptRow(nodeKey){
 const rows=[...document.querySelectorAll('[data-testid="bot-group"] .wy-bot-work-pane button.wy-bot-row-link')].filter(r=>r.querySelector('strong')?.textContent?.trim()===nodeKey);
 return {count:rows.length,state:rows[0]?.querySelector('.wy-bot-status')?.getAttribute('data-state'),text:rows[0]?.innerText};
}
export async function runActualCancellation({app,plan,output,runGuard,auditBefore,auditAfter}){
 const {target,others}=plan;assert(target&&Array.isArray(others)&&others.length===2);
 const report={case:'M17-A056 actual original queued cancellation through real UI',target:target.scope,others:others.map(x=>x.scope),reason,inputs:[],steps:[],cancelClicks:0,actualProviderCalls:0,actualNativeModelCalls:0,startedAt:new Date().toISOString()};
 const reportFile=join(output,'a056-cancel-ui-result.json');assert(!existsSync(reportFile));
 const save=()=>writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
 let targetInfo;
 const guard=async()=>{assert.equal(await runGuard(),true);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,targetInfo.targetId);assert.equal(t.url,targetInfo.url);assert.equal(t.type,'page');};
 const read=async(fn,...a)=>{await guard();return app.evaluate(expression(fn,...a));};
 async function until(fn,pred,name,ms=18000){let last;const end=Date.now()+ms;while(Date.now()<end){await guard();last=await fn();if(pred(last))return last;await sleep(110);}throw Error('Actual '+name+' not reached: '+JSON.stringify(last)?.slice(0,600));}
 async function find(s,clickable=true){let last;const end=Date.now()+16000;while(Date.now()<end){
  last=await read(locate,s);if(last.count>1)throw Error('Ambiguous actual control '+JSON.stringify(s));if(last.count===1&&(!clickable||last.clickable))return last;
  if(clickable&&last.disabled)throw Error('Disabled actual control '+JSON.stringify(s));if(clickable&&last.hover){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
  if(clickable&&last.scroll){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});report.inputs.push({kind:'layout wheel only',spec:s,scroll:last.scroll});save();}await sleep(90);
 }throw Error('Unreachable actual control '+JSON.stringify(s)+' '+JSON.stringify(last));}
 async function click(s,label,operation=false){
  const initial=await find(s),stable=await stableHoverPoint({initial,measure:pt=>read(locate,s,pt),move:async pt=>{await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:pt.x,y:pt.y});}});
  await guard();const pt=await read(locate,s,stable.point);assertFinalStablePoint(stable,pt);
  if(operation){assert.equal(report.cancelClicks,0);assert.equal(s.text,CANCEL);report.cancelClicks++;report.actionIssuedOnce=true;}
  const row={kind:operation?'single authorized synthetic Work cancellation':'ordinary exact view navigation',label,spec:s,point:stable.point,geometry:{relocations:stable.relocations,stableMeasurements:2,finalHitTest:true},pressed:false,released:false};report.inputs.push(row);save();
  row.pressed=true;save();await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});row.released=true;save();
 }
 async function shot(name){assert(/^[a-z0-9-]+$/.test(name));await guard();const f=join(output,name+'.png');assert(!existsSync(f));await app.screenshot(f);return {path:f,sha256:sha(f)};}
 async function stage(id,fn){const row={id,state:'started',startedAt:new Date().toISOString()};report.steps.push(row);save();try{row.actual=await fn();row.state='observed-pass';row.endedAt=new Date().toISOString();save();return row.actual;}catch(e){row.state='observed-fail';row.error=String(e?.stack??e);row.endedAt=new Date().toISOString();save();throw e;}}
 async function getWork(p){await guard();const w=await app.invoke('botWorks.get',p.scope);assert.equal(w.id,p.scope.workId);assert.equal(w.requirement.title,p.title);assert.equal(w.run?.id,p.runId);assert.deepEqual(w.origin,p.scope.origin);return w;}
 async function getAttempts(p){await guard();return app.invoke('botExecution.attempts',{projectId:p.scope.projectId,teamId:p.scope.teamId,workId:p.scope.workId,workRunId:p.runId});}
 async function getAdmissions(p){await guard();return app.invoke('botControls.admissions',p.scope);}
 async function visit(p){
  const group=by('[data-testid="sidebar-bot-group"]',p.teamName);let initial=await read(locate,group);
  if(initial.count===0){await click(by('[data-testid="nav-home"]'),'existing Home only');const toggle=by('[data-testid="sidebar-project"][data-project-id='+JSON.stringify(p.scope.projectId)+'] [data-testid="sidebar-project-toggle"][aria-expanded="false"]');if((await read(locate,toggle)).count===1)await click(toggle,'expand exact private project');}
  await click(group,'open exact private existing team');await find(by('[data-testid="bot-group"] h1',p.teamName),false);
  await click({selector:'[data-testid="bot-group"] .wy-bot-work-list button.wy-bot-row-link',childSelector:'strong',childText:p.title},'focus exact original Work');
  await find(by(DETAIL+' h2',p.title),false);
  const h=await read(readHeader);assert.equal(h.title,p.title);assert(h.idText.includes(p.scope.workId.slice(0,12)));return h;
 }
 async function exactTarget(expected){
  const w=await getWork(target);assert.equal(w.run.state,expected);assert.equal(w.run.version,target.version+(expected==='cancelled'?2:0));
  const a=(await getAttempts(target)).filter(v=>v.id===target.attemptId);assert.equal(a.length,1);assert.equal(a[0].nodeKey,target.nodeKey);assert.equal(a[0].state,expected==='cancelled'?'cancelled':target.attemptState);assert.equal(a[0].actual.taskId,target.childTaskId);
  const adm=(await getAdmissions(target)).filter(v=>v.id===target.admissionId);assert.equal(adm.length,1);assert.equal(adm[0].input.taskId,target.childTaskId);assert.equal(adm[0].input.turnId,target.childTurnId);assert.equal(adm[0].state,expected==='cancelled'?'cancelled':'queued');assert.equal(adm[0].runId,null);assert.equal(adm[0].budgetOperationId,null);
  return {work:{id:w.id,run:w.run,confirmation:w.confirmation,requirement:w.requirement},attempt:a[0],admission:adm[0]};
 }
 try{
  assert.equal(await runGuard(),true);targetInfo=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(targetInfo.type,'page');report.owner={pid:app.processId,target:targetInfo};save();
  const start=await stage('exact-paused-never-issued-target-and-independent-originals',async()=>{
   const t=await exactTarget('paused'),other=[];for(const p of others){const w=await getWork(p);assert.equal(w.run.state,'delivered');assert.equal(w.run.version,p.version);other.push({id:w.id,run:w.run,confirmation:w.confirmation,requirement:w.requirement});}
   return {target:t,others:other,business:await auditBefore()};
  });
  await stage('actual-open-target-only-and-enter-reason',async()=>{
   const h=await visit(target);assert.equal(h.state,'paused');
   const info=by(DETAIL+' button[aria-label="工作信息"]');const d=await find(info);if(d.expanded!=='true')await click(info,'open original Work information');
   const field=by(DETAIL+' label.wy-bot-field',REASON_LABEL);await find(field);await click(field,'focusing the exact control-reason field of the selected synthetic Work');
   const before=await until(()=>read(readReason),x=>x.count===1&&x.active&&!x.disabled&&x.value==='','exact actual native input focus');
   await guard();const row={kind:'one actual CDP text entry (not native IME)',ownWork:target.scope.workId,reason,activeConfirmed:true};report.inputs.push(row);save();
   await app.cdp('Input.insertText',{text:reason});const after=await until(()=>read(readReason),x=>x.count===1&&x.active&&x.value===reason,'exact reason reflected by UI');
   await find(by(DETAIL+' button',CANCEL));
   return{before,after,header:await read(readHeader),business:await auditBefore(),screenshot:await shot('a056-before-cancel')};
  });
  await stage('single-actual-cancel-click-and-original-final-receipt',async()=>{
   const h=await read(readHeader);assert.equal(h.title,target.title);assert.equal(h.state,'paused');const v=await read(readReason);assert.equal(v.value,reason);
   await exactTarget('paused');await auditBefore();await click(by(DETAIL+' button',CANCEL),'single original authorized cancel of the exact privately-created acceptance Work',true);
   // Once issued, the original outcome is read, never a second Cancel.
   await until(()=>getWork(target),w=>w.run.state==='cancelled','original Work safe cancel completion',25000);
   const result=await exactTarget('cancelled'),body=await auditAfter();
   const visible=await until(()=>read(readHeader),x=>x?.title===target.title&&x.state==='cancelled'&&x.label==='已取消','actual Work cancelled header');
   const noCancel=await read(locate,by(DETAIL+' button',CANCEL));assert.equal(noCancel.count,0);
   return {result,business:body,visible,screenshot:await shot('a056-cancelled-header')};
  });
  await stage('actual-original-attempt-cancelled-and-no-queued-resource',async()=>{
   await click(by('[data-testid="bot-group"] nav[aria-label="团队工作四页签"] button[role="tab"]','任务'),'view original attempt');
   const row=await until(()=>read(readAttemptRow,target.nodeKey),x=>x.count===1&&x.state==='cancelled','actual original attempt cancelled');
   await find({selector:'[data-testid="bot-group"] .wy-bot-work-pane button.wy-bot-row-link',childSelector:'strong',childText:target.nodeKey});
   const taskView=await shot('a056-original-attempt-cancelled');
   await click(by('[data-testid="bot-group"] nav[aria-label="团队工作四页签"] button[role="tab"]','成员'),'view original resource history');
   const members=await until(()=>read(locate,{selector:'[data-testid="bot-group"] .wy-bot-work-pane small',contains:'原准入待派发：0'}),x=>x.count>=1,'actual released queue view');
   return {row,members,taskView,result:await exactTarget('cancelled'),business:await auditAfter()};
  });
  await stage('independent-original-delivered-works-unchanged',async()=>{
   const other=[];
   for(const [i,p] of others.entries()){
    const h=await visit(p);assert.equal(h.state,'delivered');const w=await getWork(p),x={id:w.id,run:w.run,confirmation:w.confirmation,requirement:w.requirement};assert.deepEqual(x,start.others[i]);other.push({...x,header:h,screenshot:await shot('a056-independent-'+i)});
   }
   return{others:other,target:await exactTarget('cancelled'),business:await auditAfter()};
  });
  assert.equal(report.cancelClicks,1);report.complete=true;report.endedAt=new Date().toISOString();save();return report;
 }catch(e){report.complete=false;report.error=String(e?.stack??e);report.endedAt=new Date().toISOString();save();try{if(targetInfo)await shot('a056-ui-failure');}catch{}throw e;}
}
