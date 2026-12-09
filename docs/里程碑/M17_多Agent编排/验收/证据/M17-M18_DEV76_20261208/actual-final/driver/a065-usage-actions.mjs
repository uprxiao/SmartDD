// A065/A066 current DEV76 actual App read-only usage UI. This module never
// starts App/CLI/model/listener, writes business data, edits budget, sends
// input or bypasses any original approval. Coordinator owns true launch.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync,statSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './a065-geometry.mjs';
export const ROOT='/private/tmp/willyou-a065-dev76-Xv6ROP';
export const DATA=join(ROOT,'userData'),HOME=join(ROOT,'home');
export const APP='/private/tmp/willyou-bot-development.g3HVpS/DEV76-release/mac-arm64/WillYou.app';
export const ASAR='b7db0f69d9ff9891dabdbe698ee76cf477f1656fedb13b9c74b5f817d648bdcc';
export const SOURCE='ca8437f040382bda5d4cafbc678153bf1d22e991b9b02820d1f0907d276445f3';
export const SEED_HASH='32e63a29008b8916c5ca00df807e00204e60d29ec3ceb50f6ec9eea47aec5b33';
export const IMMUTABLE_HASH='c6e59c7feffdf3ecc245a89237e89d1dceef9400fe88f84a6fd28ae027458d90';
export const readSeed=()=>JSON.parse(readFileSync(join(ROOT,'evidence/A065-E-precondition.json'),'utf8'));
export const readImmutable=()=>JSON.parse(readFileSync(join(ROOT,'evidence/immutable-ready.json'),'utf8'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const by=(selector,text)=>({...{selector},...(text!==undefined?{text}:{})});
const noRisk={activeNative:0,openUnknownTurn:0,unresolvedAdmission:0,unreleasedBudget:0,nonterminalWorkRun:0,preparedLaunch:0,uncertainDelegation:0,directoryQueue:0,providers:0,secrets:0,nativeProbe:0,secretChanges:0,pendingCleanup:0,groupConversations:0,groupQuestionAdmissions:0,openNativeProcesses:0,openNativeActivities:0,pendingRequests:0,applicationConnections:0,applicationInvocations:0};
export function validatePrecondition(p,immutable){
 assert.equal(sha(readFileSync(join(ROOT,'evidence/A065-E-precondition.json'))),SEED_HASH);
 assert.equal(sha(readFileSync(join(ROOT,'evidence/immutable-ready.json'))),IMMUTABLE_HASH);
 assert.deepEqual(p,readSeed());assert.deepEqual(immutable,readImmutable());
 assert.equal(p.root,DATA);assert.equal(p.home,HOME);assert.equal(realpathSync(DATA),DATA);assert.equal(realpathSync(HOME),HOME);
 assert.equal(immutable.physicalData,DATA);assert.equal(immutable.asarSHA,ASAR);assert.equal(immutable.sourceManifestSHA,SOURCE);
 assert.equal(immutable.safeClosedDb,true);assert.equal(immutable.noActualNativeQualification,true);assert.deepEqual(immutable.safetyCounts,noRisk);
 assert.equal(Object.keys(immutable.protectedTables).length,68);assert.equal(p.actualProviderCalls,0);assert.equal(p.actualNativeModelProcesses,0);
 assert.equal(p.actualWorkId,'d6d922b3-db17-4718-b90d-8178cd126856');assert.equal(p.workRunId,'3d6289cf-bff9-4602-b03b-52719ed870e1');
 assert.equal(p.known.operation.id,'d428bd0b-dc7c-4a06-9432-b8ecff6843d2');assert.equal(p.conflict.operation.id,'16406e36-4be8-4562-a06e-ee9fdc3fda44');
 assert.equal(p.final.usedManagedTurns,6);assert.equal(p.final.reservedManagedTurns,0);assert.equal(p.final.policy.policy.maxManagedTurns,6);
 assert.deepEqual(p.final.policy.policy,{maxManagedTurns:6,estimateLimit:null,hardMoneyLimit:null});
 assert.deepEqual(p.final.conflictingOperations,[p.conflict.operation.id]);
 assert.deepEqual(p.final.observedUsage,{trackedOperations:6,clientEstimates:{totals:[{currency:'USD',knownMicros:1000,knownOperations:1}],unknownOperations:5},actualCharges:{totals:[],unknownOperations:6},tokens:{knownTokens:120,knownOperations:1,unknownOperations:5}});
 assert.deepEqual(immutable.startupCatalog.aiToolsMetadata,[{"id":"legacy-claude-8430db49a55bd7675b8e0092","kind":"claude","executable":"claude","custom_path":null,"version":null,"installed":0,"login":"none","created_at":1796745548661,"updated_at":1796745548661}]);
 assert.deepEqual(immutable.startupCatalog.scheduleNotifySetting,[]);
 assert.deepEqual(immutable.startupCatalog.otherSettingsOnly,{"count":0,"sha256":"4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"});
 assert.equal(p.hardEnforced,false);
}
export function readWorkBudget(){
 const detail=document.querySelector('[data-testid=bot-group] .wy-bot-work-detail');
 if(!detail)return null;
 const cards=[...detail.querySelectorAll('.wy-bot-card')].filter(c=>[...c.querySelectorAll(':scope > h3')].some(h=>h.textContent.trim()==='Work 预算'));
 if(cards.length!==1)return {count:cards.length};
 const c=cards[0];return {count:1,visible:!!c.getClientRects().length,text:c.innerText,
  summary:[...c.querySelectorAll('p')].map(x=>x.innerText),
  info:detail.querySelector('button[aria-label="工作信息"]')?.getAttribute('aria-expanded')??null};
}
export function readAttemptUsage(){
 const pane=document.querySelector('[data-testid=bot-group] .wy-bot-work-pane');
 if(!pane)return null;
 const entries=[...pane.querySelectorAll('details')].filter(d=>d.querySelector(':scope > summary')?.textContent.trim()==='本次尝试原用量与计量来源');
 if(entries.length!==1)return {count:entries.length};
 const d=entries[0],parent=d.closest('.wy-bot-card')?.parentElement;
 return {count:1,open:d.open,visible:!!d.getClientRects().length,title:parent?.querySelector('h3')?.innerText??null,
  text:d.innerText,rows:[...d.querySelectorAll(':scope > .wy-bot-review-record')].map(e=>({text:e.innerText,paragraphs:[...e.querySelectorAll('p')].map(p=>p.innerText)}))};
}
const expectedWorkLines=['宿主管理回合：已发行 6 · 已预留 0 · 上限 6','已报告客户端估算（非账单）：0.001 USD · 未知 5 个原操作','实际费用：尚无可核费用 · 未知 6 个原操作','已报告 token：120 · 未知 5 个原操作'];
export function assertWorkView(v,p){
 assert.equal(v.count,1);assert.equal(v.visible,true);assert.equal(v.info,'true');
 for(const x of expectedWorkLines)assert(v.summary.includes(x),'Missing actual Work budget line '+x);
 assert(v.text.includes('硬金额上限没有真实可强制证明时会受阻'));
 assert(v.text.includes('实际计量未知不记零'));
 assert(v.text.includes('原计量回执存在异值冲突')&&v.text.includes(p.conflict.operation.id));
 assert(!v.summary.some(x=>x.includes('0.003 USD')||x.includes('0.002 USD')||x.includes('已报告 token：200')));
}
export function assertAttemptView(v,p,key){
 assert.equal(v.count,1);assert.equal(v.open,true);assert.equal(v.visible,true);assert.equal(v.title,key+' · 尝试 1');assert.equal(v.rows.length,1);
 const k=p[key],op=k.operation,u=op.usage,r=v.rows[0];
 assert(r.text.includes('原计量操作 '+op.id));assert(r.text.includes('原 Task '+k.taskId+' / Turn '+k.source.turnId));
 assert(r.text.includes('Profile '+op.input.profileId+' · 配置模型 '+op.input.model+' / '+op.input.effort));
 assert(r.text.includes('原 SDK 结果 '+u.clientEstimate.nativeResultUuid)&&r.text.includes('回执摘要 '+u.clientEstimate.digest));
 assert(r.text.includes('a065-private-reported-model / a065-controlled-sdk-provider / 托管估算'));
 assert(!r.text.includes(p[key==='known'?'conflict':'known'].operation.id));
 assert(v.text.includes('客户端估算非账单或费用硬限'));
 const expected=key==='known'?'客户端估算：0.001 USD · 实际费用：未知 · 已报告 token：120':'客户端估算：未知 · 实际费用：未知 · 已报告 token：未知';
 assert(r.paragraphs.includes(expected),'Exact per-attempt rendered usage line absent');
 if(key==='known')assert(r.text.includes('Claude SDK 客户端 query pipeline 累积估算/用量的可核差额，非账单或供应商金额硬限'));
 else assert(r.text.includes('原计量回执异值或不可核，待核。')&&!r.paragraphs.some(x=>x.includes('0.002 USD')||x.includes('已报告 token：80')));
}
export function exactBudgetIpc(actual,p){
 assert.deepEqual(actual.policy,p.final.policy);assert.equal(actual.usedManagedTurns,p.final.usedManagedTurns);assert.equal(actual.reservedManagedTurns,p.final.reservedManagedTurns);
 assert.deepEqual(actual.operations,p.final.operations);assert.deepEqual(actual.observedUsage,p.final.observedUsage);
 assert.deepEqual(actual.conflictingOperations,p.final.conflictingOperations);assert.equal(actual.unknownOperations,p.final.unknownOperations);
 assert.equal(actual.policy.policy.hardMoneyLimit,null);assert.equal(actual.policy.policy.estimateLimit,null);
 return {policy:actual.policy,used:actual.usedManagedTurns,reserved:actual.reservedManagedTurns,operations:actual.operations,observedUsage:actual.observedUsage,conflicts:actual.conflictingOperations,unknownOperations:actual.unknownOperations};
}
export async function runA065UsageUi({app,precondition=readSeed(),immutable=readImmutable(),output,runGuard,auditBusiness}){
 validatePrecondition(precondition,immutable);assert(typeof output==='string'&&output.startsWith(ROOT+'/')&&realpathSync(output)===output&&statSync(output).isDirectory());
 assert(typeof runGuard==='function'&&typeof auditBusiness==='function'&&app?.cdp&&app?.evaluate&&app?.invoke);
 const resultFile=join(output,'a065-usage-ui-result.json');assert(!existsSync(resultFile));
 const p=precondition,scope=p.scope,runScope=p.runScope,title=p.title,team=p.teamName;
 const report={caseId:'M17-A065 A066 current DEV76 client-estimate read-only UI',source:SOURCE,asar:ASAR,data:DATA,home:HOME,steps:[],inputs:[],startedAt:new Date().toISOString(),actualProviderCalls:0,actualNativeModelProcesses:0,businessMutations:0,keyboardInputs:0,allowOnlyNavigation:true,exactWork:scope.workId};
 const save=()=>writeFileSync(resultFile,JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
 let target;
 const guard=async()=>{assert.equal(await runGuard(),true);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);assert.equal(t.type,'page');};
 const read=async(fn,...args)=>{await guard();return app.evaluate(expression(fn,...args));};
 async function until(fn,pred,label){let last;const end=Date.now()+18000;while(Date.now()<end){await guard();last=await fn();if(pred(last))return last;await sleep(80);}throw Error('Actual bounded '+label+' missing: '+JSON.stringify(last)?.slice(0,500));}
 async function find(s,clickable=true){let last;const end=Date.now()+15000;while(Date.now()<end){last=await read(locate,s);if(last.count>1)throw Error('Actual ambiguous control '+JSON.stringify(s));if(last.count===1&&(!clickable||last.clickable))return last;if(last.disabled)throw Error('Actual disabled control '+JSON.stringify(s));
  if(clickable&&last.hover){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
  if(clickable&&last.scroll){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});report.inputs.push({kind:'read-only layout wheel',spec:s,scroll:last.scroll});save();}
  await sleep(90);
 }throw Error('Actual control not reachable '+JSON.stringify(s)+' '+JSON.stringify(last));}
 async function click(s,label){const initial=await find(s),stable=await stableHoverPoint({initial,measure:pt=>read(locate,s,pt),move:async pt=>{await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:pt.x,y:pt.y});}});
  await guard();const point=await read(locate,s,stable.point);assertFinalStablePoint(stable,point);
  const r={kind:'actual single ordinary view control',label,spec:s,point:stable.point,geometry:{relocations:stable.relocations,stableMeasurements:2,finalHitTest:true},pressed:false,released:false};report.inputs.push(r);save();
  r.pressed=true;save();await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});r.released=true;save();
 }
 async function screenshot(label){assert(/^[a-z0-9-]+$/.test(label));await guard();const file=join(output,label+'.png');assert(!existsSync(file));await app.screenshot(file);return {path:file,sha256:sha(readFileSync(file))};}
 async function check(){await guard();const a=await auditBusiness();assert.deepEqual(a.protectedTables,immutable.protectedTables);assert.deepEqual(a.safetyCounts,immutable.safetyCounts);return a;}
 async function stage(id,fn){const row={id,state:'started',startedAt:new Date().toISOString()};report.steps.push(row);save();try{row.actual=await fn();row.state='observed-pass';row.endedAt=new Date().toISOString();save();return row.actual;}catch(e){row.state='observed-fail';row.error=String(e?.stack??e);row.endedAt=new Date().toISOString();save();throw e;}}
 async function readIpc(){
  await guard();const w=await app.invoke('botWorks.get',scope);assert.equal(w.id,p.actualWorkId);assert.equal(w.run.id,p.workRunId);assert.equal(w.run.state,'delivered');assert.equal(w.requirement.title,title);
  await guard();const result=exactBudgetIpc(await app.invoke('botControls.budget',scope),p);
  await guard();const attempts=await app.invoke('botExecution.attempts',runScope);assert.equal(attempts.length,2);
  for(const k of ['known','conflict']){const expected=p[k],a=attempts.find(x=>x.id===expected.attemptId);assert(a);assert.equal(a.nodeKey,k);assert.equal(a.state,'completed');assert.equal(a.actual.taskId,expected.taskId);assert.equal(a.actual.turnId,expected.source.turnId);}
  return {workId:w.id,run:w.run,actualBudget:result,actualAttempts:attempts.map(x=>({id:x.id,nodeKey:x.nodeKey,state:x.state,actual:x.actual})),business:await check()};
 }
 try{
  assert.equal(await runGuard(),true);target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.type,'page');assert.equal(target.url,'file://'+APP+'/Contents/Resources/app.asar/out/renderer/index.html');report.app={pid:app.processId,target};save();
  await stage('a065-exact-original-readonly-ipc-before',readIpc);
  await stage('a065-actual-work-budget-known-estimated-unknown-separate',async()=>{
   const group=by('[data-testid="sidebar-bot-group"]',team),initial=await read(locate,group);
   if(initial.count===0){await click(by('[data-testid="nav-home"]'),'existing home navigation only');const project='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(scope.projectId)+'] [data-testid="sidebar-project-toggle"][aria-expanded="false"]';const x=await read(locate,by(project));if(x.count===1)await click(by(project),'expand exact existing private project');}
   await click(group,'open exact existing team group');await find(by('[data-testid="bot-group"] h1',team),false);
   await click({selector:'[data-testid="bot-group"] .wy-bot-work-list button.wy-bot-row-link',childSelector:'strong',childText:title},'focus exact delivered private Work');
   await find(by('[data-testid="bot-group"] .wy-bot-work-detail h2',title),false);
   const info=by('[data-testid="bot-group"] button[aria-label="工作信息"]'),d=await find(info);if(d.expanded!=='true')await click(info,'open actual Work information, no editing');
   const v=await until(()=>read(readWorkBudget),x=>x?.count===1&&x.summary?.includes(expectedWorkLines[1]),'Work budget estimate and counts');assertWorkView(v,p);
   await find(by('[data-testid="bot-group"] .wy-bot-work-detail .wy-bot-card h3','Work 预算'));return {rendered:v,screenshot:await screenshot('a065-work-budget'),business:await check()};
  });
  await click(by('[data-testid="bot-group"] nav[aria-label="团队工作四页签"] button[role="tab"]','任务'),'open actual Task pane only');
  await find(by('[data-testid="bot-group"] .wy-bot-work-pane h3','实际派发与交接'),false);
  for(const key of ['known','conflict']){
   await stage('a065-actual-'+key+'-original-attempt-usage',async()=>{
    await click({selector:'[data-testid="bot-group"] .wy-bot-work-pane button.wy-bot-row-link',childSelector:'strong',childText:key},'select original '+key+' attempt only');
    const info=by('[data-testid="bot-group"] .wy-bot-work-pane details > summary','本次尝试原用量与计量来源');
    await find(info);const before=await read(readAttemptUsage);assert.equal(before?.count,1);if(!before.open)await click(info,'expand original '+key+' usage details only');
    const op=p[key].operation;const v=await until(()=>read(readAttemptUsage),x=>x?.open&&x.rows?.length===1&&x.rows[0].text.includes(op.id),'original '+key+' operation projection');assertAttemptView(v,p,key);
    // Real geometry scrolls the already visible summary, no DOM writes.
    const line=key==='known'?'客户端估算：0.001 USD · 实际费用：未知 · 已报告 token：120':'客户端估算：未知 · 实际费用：未知 · 已报告 token：未知';
    await find(by('[data-testid=bot-group] .wy-bot-work-pane details .wy-bot-review-record p',line));return {rendered:v,screenshot:await screenshot('a065-attempt-'+key+'-usage'),business:await check()};
   });
  }
  await stage('a065-original-work-budget-and-two-receipt-histories-unchanged',async()=>({...(await readIpc()),readOnly:true}));
  report.complete=true;report.endedAt=new Date().toISOString();save();return report;
 }catch(e){report.complete=false;report.error=String(e?.stack??e);report.endedAt=new Date().toISOString();save();try{await screenshot('a065-driver-failure');}catch{}throw e;}
}
