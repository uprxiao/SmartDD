// Actual DEV85 renderer E of the exact DEV80 local seed. Never launches
// App/model/native shell, mutates business data, or activates a Work.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync,statSync,existsSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './a052-geometry.mjs';
export const ROOT='/private/tmp/willyou-a052-dev80-ZzsdLM',DATA=join(ROOT,'userData'),HOME=join(ROOT,'home');
export const SEED_SHA='7ae0126a2cb77f5360b91e05bcd742b25cca8e26bb4218ec4e15184d8fb46029',IMMUTABLE_SHA='3170b70d7123c9aa6fb32f3bd574a323d3495c707f54a7161a477c12de10f813';
export const DEV80_MAIN='d243d0f0999ca9711906dc259ddebec3fb35227f9adb390601c940d40af19bb7';
export const SOURCE_DEV80='33a446c410aacfe3800ff3ba585445426a57784366cb8f3a729f72ea5b87cf1a';
export const readSeed=()=>JSON.parse(readFileSync(join(ROOT,'evidence/A052-E-precondition.json'),'utf8'));
export const readImmutable=()=>JSON.parse(readFileSync(join(ROOT,'evidence/immutable-ready.json'),'utf8'));
const sha=x=>createHash('sha256').update(x).digest('hex'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const by=(selector,text)=>({selector,...(text!==undefined?{text}:{})});
const reason='user-terminal-current-directory-unverified';
export const expectedPrompt='同项目手动终端的当前目录尚未核实，原请求继续等待。';
export const expectedAction='请正常结束自己的相关终端，或使用已授权的独立工作目录；不会自动关闭终端。';
export function validatePrecondition(p,imm){
 assert.equal(sha(readFileSync(join(ROOT,'evidence/A052-E-precondition.json'))),SEED_SHA);assert.equal(sha(readFileSync(join(ROOT,'evidence/immutable-ready.json'))),IMMUTABLE_SHA);
 assert.deepEqual(p,readSeed());assert.deepEqual(imm,readImmutable());assert.equal(p.data,DATA);assert.equal(p.home,HOME);assert.equal(realpathSync(DATA),DATA);assert.equal(realpathSync(HOME),HOME);
 assert.equal(p.seedDEV80CompiledMainSHA,DEV80_MAIN);assert.equal(p.seedDEV80ManifestSHA,SOURCE_DEV80);assert.equal(imm.sourceManifestSHA,SOURCE_DEV80);assert.equal(p.actualNativeQualification,false);assert.equal(p.actualQualificationAbsent,true);assert.equal(imm.safeClosedDb,true);
 assert.equal(Object.keys(imm.protectedTables).length,69);
 assert.equal(p.A.workId,'8e434c42-ea8c-4bba-9f71-f07420edc177');assert.equal(p.A.admission.id,'89c0ab4c-abfb-4114-8645-404e63a6c3aa');assert.equal(p.A.admission.state,'queued');assert.equal(p.A.admission.reason,reason);assert.equal(p.A.admission.runId,null);assert.equal(p.A.admission.budgetOperationId,null);assert.equal(p.A.admission.resource,null);
 assert.equal(p.A.originalInput.status,'accepted');assert.equal(p.A.originalInput.run_id,null);assert.equal(p.A.originalInput.native_turn_id,null);assert.equal(p.A.originalInput.started_at,null);
 assert.equal(p.Q.workId,'7a8e1286-df6c-4d7a-afcc-96774736d7e6');assert.equal(p.Q.admission.id,'88f555bd-f6a5-4c12-92ad-68fe89e5808a');assert.equal(p.Q.admission.state,'released');assert.equal(p.Q.admission.drain.actualQueueReleased,true);
 for(const [k,v] of Object.entries(imm.safetyCounts))assert.equal(v,['originalKnownAccepted','originalKnownQueuedAdmission','directoryQueueHistory'].includes(k)?1:0,k);
 assert.equal(imm.startupCatalog.aiToolsMetadata.length,1);assert.equal(imm.startupCatalog.aiToolsMetadata[0].login,'none');assert.equal(imm.startupCatalog.runConfigsMetadata[0].logged_out,1);assert.equal(imm.startupCatalog.runConfigsMetadata[0].home_visible,0);assert.equal(imm.startupCatalog.hostEpochs.length,1);
}
export function readMembers(memberId){
 const detail=document.querySelector('[data-testid="bot-group"] .wy-bot-work-detail');
 const pane=detail?.querySelector('.wy-bot-work-pane');if(!detail||!pane)return null;
 const cards=[...pane.querySelectorAll('.wy-bot-card')];
 const matches=cards.filter(c=>[...c.querySelectorAll('small[title]')].some(s=>s.getAttribute('title')===memberId));
 const card=matches[0];if(!card)return {title:detail.querySelector('h2')?.textContent?.trim(),heading:pane.querySelector('h3')?.textContent?.trim(),cardCount:cards.length,matched:matches.length};
 return {title:detail.querySelector('h2')?.textContent?.trim(),heading:pane.querySelector('h3')?.textContent?.trim(),cardCount:cards.length,matched:matches.length,
  member:card.querySelector('b')?.textContent?.trim(),memberId,
  waitLine:[...card.querySelectorAll('small')].find(s=>s.textContent?.includes('原准入待派发：'))?.textContent?.trim(),
  notices:[...card.querySelectorAll('.wy-bot-notice')].map(el=>({text:el.textContent?.trim(),raw:[...el.querySelectorAll('small')].map(s=>s.textContent?.trim()),buttons:[...el.querySelectorAll('button,[role="button"],a[href]')].map(b=>b.textContent?.trim()??'')}))};
}
export function assertMembers(v,p,k){
 const t=p[k];assert(v);assert.equal(v.title,t.title);assert.equal(v.heading,'成员与实际资源');assert.equal(v.cardCount,1);assert.equal(v.matched,1);assert.equal(v.member,t.memberName);assert.equal(v.memberId,t.memberId);
 if(k==='A'){
  assert.equal(v.waitLine,'原准入待派发：1 · 本 Work 实际占用 无已登记占用');
  const n=v.notices.filter(n=>n.raw.includes('原宿主判定：'+reason));assert.equal(n.length,1);
  assert(n[0].text.includes(expectedPrompt));assert(n[0].text.includes(expectedAction));assert.deepEqual(n[0].buttons,[]);assert(n[0].text.includes('原宿主判定：'+reason));
 }else{
  assert.equal(v.waitLine,'原准入待派发：0 · 本 Work 实际占用 无已登记占用');
  assert(!v.notices.some(n=>n.text.includes(reason)||n.text.includes(expectedPrompt)||n.raw.includes('原宿主判定：'+reason)));
 }
 return v;
}
export async function runA052ReadOnlyUi({app,packageInput,precondition=readSeed(),immutable=readImmutable(),output,runGuard,auditBusiness}){
 validatePrecondition(precondition,immutable);assert(typeof output==='string'&&output.startsWith(ROOT+'/')&&realpathSync(output)===output&&statSync(output).isDirectory());
 assert(typeof runGuard==='function'&&typeof auditBusiness==='function'&&app?.cdp&&app?.evaluate&&app?.invoke);assert(packageInput);
 const APP=realpathSync(packageInput.appPath),ASAR=packageInput.asarSHA,source=packageInput.sourceManifestSHA;assert.equal(APP,packageInput.appPath);
 assert(APP.startsWith('/private/tmp/willyou-bot-development.g3HVpS/DEV85')&&APP.endsWith('/mac-arm64/WillYou.app'));assert.match(ASAR,/^[a-f0-9]{64}$/);assert.match(source,/^[a-f0-9]{64}$/);
 assert.equal(packageInput.compiledMainSHA,DEV80_MAIN);assert.equal(sha(readFileSync(join(APP,'Contents/Resources/app.asar'))),ASAR);
 const resultFile=join(output,'a052-readonly-ui-result.json');assert(!existsSync(resultFile));const p=precondition;
 const report={caseId:'M17-A052 DEV85 actual prompt only',source,asar:ASAR,data:DATA,home:HOME,sourceSeed:SOURCE_DEV80,compiledMain:DEV80_MAIN,steps:[],inputs:[],startedAt:new Date().toISOString(),scope:'Read-only existing controlled local original waiting A and released independent Q; not a live native admission/ACL test',businessMutations:0,keyboardInputs:0,providerCalls:0,nativeModelCalls:0,terminalOperations:0};
 const save=()=>writeFileSync(resultFile,JSON.stringify(report,null,2)+'\n',{mode:0o600});save();let target;
 const guard=async()=>{assert.equal(await runGuard(),true);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);assert.equal(t.type,'page');};
 const read=async(fn,...a)=>{await guard();return app.evaluate(expression(fn,...a));};
 async function until(fn,pred,label){let last;const end=Date.now()+18000;while(Date.now()<end){await guard();last=await fn();if(pred(last))return last;await sleep(80);}throw Error('Actual bounded '+label+' missing: '+JSON.stringify(last)?.slice(0,500));}
 async function find(s,clickable=true){let last;const end=Date.now()+15000;while(Date.now()<end){
  last=await read(locate,s);if(last.count>1)throw Error('Actual ambiguous '+JSON.stringify(s));if(last.count===1&&(!clickable||last.clickable))return last;if(last.disabled)throw Error('Actual disabled '+JSON.stringify(s));
  if(clickable&&last.hover){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:last.x,y:last.y});}
  if(clickable&&last.scroll){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:last.scroll.x,y:last.scroll.y,deltaX:0,deltaY:last.scroll.delta});report.inputs.push({kind:'read-only layout wheel',spec:s,scroll:last.scroll});save();}
  await sleep(90);
 }throw Error('Actual unreachable '+JSON.stringify(s)+' '+JSON.stringify(last));}
 async function click(s,label){const initial=await find(s),stable=await stableHoverPoint({initial,measure:pt=>read(locate,s,pt),move:async pt=>{await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:pt.x,y:pt.y});}});
  await guard();const point=await read(locate,s,stable.point);assertFinalStablePoint(stable,point);
  const row={kind:'read-only view navigation only',label,spec:s,point:stable.point,geometry:{relocations:stable.relocations,stableMeasurements:2,finalHitTest:true},pressed:false,released:false};report.inputs.push(row);save();row.pressed=true;save();await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:stable.point.x,y:stable.point.y});row.released=true;save();
 }
 async function shot(label){assert(/^[a-z0-9-]+$/.test(label));await guard();const file=join(output,label+'.png');assert(!existsSync(file));await app.screenshot(file);return{path:file,sha256:sha(readFileSync(file))};}
 async function check(){await guard();const a=await auditBusiness();assert.deepEqual(a.protectedTables,immutable.protectedTables);assert.deepEqual(a.safetyCounts,immutable.safetyCounts);return a;}
 async function stage(id,fn){const row={id,state:'started',startedAt:new Date().toISOString()};report.steps.push(row);save();try{row.actual=await fn();row.state='observed-pass';row.endedAt=new Date().toISOString();save();return row.actual;}catch(e){row.state='observed-fail';row.error=String(e?.stack??e);row.endedAt=new Date().toISOString();save();throw e;}}
 async function readIpc(k){const w=p[k];await guard();const current=await app.invoke('botWorks.get',w.scope);assert.equal(current.id,w.workId);assert.equal(current.state,'confirmed');assert.equal(current.run,null);assert.equal(current.requirement.title,w.title);assert.deepEqual(current.confirmation,w.confirmation);
  await guard();const original=await app.invoke('botControls.admissions',w.scope);assert.deepEqual(original,[w.admission]);return{work:{id:current.id,state:current.state,run:current.run,confirmation:current.confirmation},admissions:original};
 }
 async function members(k){const w=p[k],group=by('[data-testid="sidebar-bot-group"]',w.teamName);const initial=await read(locate,group);
  if(initial.count===0){await click(by('[data-testid="nav-home"]'),'navigate home only');const project='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(w.scope.projectId)+'] [data-testid="sidebar-project-toggle"][aria-expanded="false"]';const x=await read(locate,by(project));if(x.count===1)await click(by(project),'expand exact private project');}
  await click(group,'open exact existing team group '+k);await find(by('[data-testid="bot-group"] h1',w.teamName),false);
  await click({selector:'[data-testid="bot-group"] .wy-bot-work-list button.wy-bot-row-link',childSelector:'strong',childText:w.title},'focus original confirmed Work '+k+' only');await find(by('[data-testid="bot-group"] .wy-bot-work-detail h2',w.title),false);
  await click(by('[data-testid="bot-group"] nav[aria-label="团队工作四页签"] button[role="tab"]','成员'),'show existing member resource pane '+k);await find(by('[data-testid="bot-group"] .wy-bot-work-pane h3','成员与实际资源'),false);
  const v=await until(()=>read(readMembers,w.memberId),x=>x?.matched===1&&x.waitLine?.includes('原准入待派发：')&&(k==='A'?x.notices.some(n=>n.raw.includes('原宿主判定：'+reason)):x.waitLine.includes('：0')),'actual original '+k+' member admission projection');assertMembers(v,p,k);
  if(k==='A')await find(by('[data-testid="bot-group"] .wy-bot-work-pane .wy-bot-card .wy-bot-notice small','原宿主判定：'+reason));else await find(by('[data-testid="bot-group"] .wy-bot-work-pane .wy-bot-card b',w.memberName));
  return{rendered:assertMembers(await read(readMembers,w.memberId),p,k),original:await readIpc(k),screenshot:await shot('a052-member-'+k.toLowerCase()),business:await check()};
 }
 try{
  assert.equal(await runGuard(),true);target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.type,'page');assert.equal(target.url,'file://'+APP+'/Contents/Resources/app.asar/out/renderer/index.html');
  report.app={pid:app.processId,target};save();
  await stage('a052-original-both-readonly-ipc-before',async()=>({A:await readIpc('A'),Q:await readIpc('Q'),business:await check()}));
  await stage('a052-same-domain-original-waiting-chinese-and-raw-reason',()=>members('A'));
  await stage('a052-independent-Q-no-wait-or-global-occupancy',()=>members('Q'));
  await stage('a052-original-both-readonly-ipc-after',async()=>({A:await readIpc('A'),Q:await readIpc('Q'),business:await check()}));
  report.complete=true;report.endedAt=new Date().toISOString();save();return report;
 }catch(e){report.complete=false;report.error=String(e?.stack??e);report.endedAt=new Date().toISOString();save();try{if(target)await shot('a052-driver-failure');}catch{}throw e;}
}
