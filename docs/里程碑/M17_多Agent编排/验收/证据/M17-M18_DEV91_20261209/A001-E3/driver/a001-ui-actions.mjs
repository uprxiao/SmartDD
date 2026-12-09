// Ordinary Electron UI actions only. All business commands go through their
// real visible controls. IPC calls here are READ ONLY. No App startup,
// system key simulation, direct store/DOM mutation, or approval replacement.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync,realpathSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,readPlan,sha,A001_IDENTITIES} from './a001-protocol.mjs';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './a001-geometry.mjs';
const P=readPlan(),A=P.ordinaryA,B=P.independentControlB,K=P.finiteNativeBusinessPlan.childDefinitions;
const uuid=s=>typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const TOOL='tool-codex',PROFILE=P.provider.config.id,PROVIDER=P.provider.id;
const parentSelector='[data-testid="sidebar-agent-task"][data-task-id="'+A.taskId+'"]';
const projectSelector='[data-testid="sidebar-project"][data-project-id="'+A.project.projectId+'"]';
const area='.agent-task-view[aria-label="统一任务区"]';
const composer=area+' form.agent-composer textarea';
const sendSelector=area+' .agent-composer-primary[data-action="send"]';
const toggle='[data-testid="agent-relations"] [data-testid="agent-delegation-toggle"]';
export const TOP_BOT_TABS='[data-testid="bot-library"] > nav.wy-bot-tabs[aria-label="Bots 管理"] [role="tab"]';
export const PACKAGE=Object.freeze(P.package);
function check(c,m){assert(c,m);}
function cleanCode(e){const s=e?.message;return typeof s==='string'&&s.length<=240?s:'A001 driver invariant stopped';}
export function packageAndSeedProof(){
 const raw=join(ROOT,'evidence/actual-result.json'),closed=join(ROOT,'evidence/independent-closed-seed.json');
 check(realpathSync(raw)===raw&&realpathSync(closed)===closed,'Exact own seed only');assert.equal(sha(readFileSync(raw)),P.actualSeedSHA);assert.equal(sha(readFileSync(closed)),P.closedSeedSHA);
 const pm=P.package;assert.equal(sha(readFileSync(join(pm.path,'Contents/Resources/app.asar'))),pm.ASAR_SHA256);assert.equal(sha(readFileSync(join(pm.path,'Contents/MacOS/WillYou'))),pm.exe_SHA256);
 return {root:ROOT,package:P.package,planSHA:sha(readFileSync(join(ROOT,'driver/a001-safe-acceptance-plan.json'))),seedSHA:P.actualSeedSHA};
}
export async function readOriginalFacts({app,runGuard}){
 check(typeof runGuard==='function'&&await runGuard()===true,'Exact App owner guard required');
 check(app?.invoke,'Expected existing real App harness');
 const configs=await app.invoke('agents.list'),providers=await app.invoke('agents.providers'),tools=await app.invoke('agents.tools');
 check(Array.isArray(configs)&&configs.length===1&&configs[0].id===PROFILE,'Only one exact configured local agent');
 check(Array.isArray(providers)&&providers.length===1&&providers[0].id===PROVIDER,'Only one exact local provider');
 const ts=tools.filter(t=>t.id===TOOL);assert.equal(ts.length,1);
 const parent=await app.invoke('agentTasks.snapshot',A.taskId),control=await app.invoke('agentTasks.snapshot',B.taskId),parentRelations=await app.invoke('agentTasks.relations',A.taskId);
 check(parent.taskId===A.taskId&&control.taskId===B.taskId&&Array.isArray(parentRelations.children)&&parentRelations.children.length===parentRelations.childrenTotal&&parentRelations.childrenTotal<=2,'Exact parent/control and relation count');
 const children={};for(const c of parentRelations.children){check(K.some(k=>k.title===c.title)&&uuid(c.childTaskId)&&c.childTaskId!==A.taskId&&c.childTaskId!==B.taskId&&!children[c.childTaskId],'No other child can be observed');const snapshot=await app.invoke('agentTasks.snapshot',c.childTaskId),relations=await app.invoke('agentTasks.relations',c.childTaskId);check(snapshot.taskId===c.childTaskId&&snapshot.parentTaskId===A.taskId&&relations.parentTaskId===A.taskId,'Actual original child belongs to original parent');children[c.childTaskId]={snapshot,relations};}
 check(await runGuard()===true,'Exact App owner changed after reading');return {root:ROOT,guardChecked:true,config:configs[0],provider:providers[0],tool:ts[0],parent,control,parentRelations,children};
}
// Read-only renderer projections used only for the specifically tested UI.
export function inspectControl(selector){const visible=e=>!!e&&e.getClientRects().length>0&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0&&!e.closest('[hidden],[inert]')&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';const els=[...document.querySelectorAll(selector)].filter(visible);return {count:els.length,items:els.map(e=>({tag:e.tagName,text:(e.innerText??e.textContent??'').trim(),value:typeof e.value==='string'?e.value:null,ariaLabel:e.getAttribute('aria-label'),ariaCurrent:e.getAttribute('aria-current'),ariaPressed:e.getAttribute('aria-pressed'),ariaExpanded:e.getAttribute('aria-expanded'),ariaSelected:e.getAttribute('aria-selected'),disabled:!!e.disabled,active:document.activeElement===e}))};}
export function inspectBotNav(){
 const visible=e=>!!e.getClientRects().length&&!e.closest('[hidden],[inert]')&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';
 const ds=[...document.querySelectorAll('[data-testid="bot-library"]')].filter(visible);if(ds.length!==1)return null;const d=ds[0];
 return {head:d.querySelector('h1')?.innerText?.trim(),tabs:[...d.querySelectorAll(':scope > nav.wy-bot-tabs[aria-label="Bots 管理"] [role="tab"]')].filter(visible).map(x=>({text:x.innerText.trim(),selected:x.getAttribute('aria-selected')})),rows:[...d.querySelectorAll('.wy-bot-library-list .wy-bot-row-link')].filter(visible).map(x=>({name:x.getAttribute('aria-label'),text:x.innerText.trim()})),rail:[...document.querySelectorAll('.app-rail button')].filter(visible).map(x=>x.getAttribute('aria-label'))};
}
export function inspectSkillsView(){const visible=e=>e.getClientRects().length&&!e.closest('[hidden],[inert]')&&getComputedStyle(e).visibility!=='hidden';const headings=[...document.querySelectorAll('h1')].filter(visible).map(e=>e.innerText.trim());const headers=[...document.querySelectorAll('.m13-builtin h2')].filter(visible).map(e=>e.innerText.trim());return{headings,headers,ordinarySkillsTabs:[...document.querySelectorAll('.m13-toolbar [role="tab"]')].filter(visible).map(e=>e.innerText.trim()),botOfficialMethodsVisible:[...document.querySelectorAll('[data-testid="bot-official-methods"]')].filter(visible).length};}
function reply(s,text){const v=s.items.filter(i=>i.type==='assistant_message'&&i.payload?.text===text&&i.terminal==='completed'&&s.turns.some(t=>t.turn_id===i.turnId&&t.status==='completed'));assert(v.length<=1,'Duplicate exact fixed reply');return v[0];}
function rowSelector(id){check(uuid(id),'Expected exact original row UUID');return area+' [data-history-row="'+id+'"]';}
export async function createA001UiSession({app,output,runGuard,auditBusiness}){
 check(app?.evaluate&&app?.cdp&&app?.invoke&&typeof runGuard==='function'&&typeof auditBusiness==='function','Explicit actual runner dependencies required');
 check(typeof output==='string'&&output.startsWith(ROOT+'/')&&realpathSync(output)===output&&statSync(output).isDirectory(),'Exact private output');
 const resultPath=join(output,'a001-ui-result.json');check(!existsSync(resultPath),'Existing A001 UI evidence may not be overwritten');
 const packageProof=packageAndSeedProof();
 const report={caseIds:['M17-A001','M18-B001'],root:ROOT,packageProof,startedAt:new Date().toISOString(),scope:'Real ordinary application controls and original read-only IPC, fixed local transport only, no experimental authority or system approvals.',steps:[],inputs:[],audit:[],waitDiagnostics:[],passed:false};
 const save=()=>writeFileSync(resultPath,JSON.stringify(report,null,2)+'\n',{mode:0o600});
 let phase='initial';
 const guard=async()=>{check(await runGuard()===true,'Exact original App/target guard failed');};
 const evalRead=async(fn,...args)=>{await guard();return app.evaluate(expression(fn,...args));};
 const read=async selector=>evalRead(inspectControl,selector);
 const facts=()=>readOriginalFacts({app,runGuard});
 const factSummary=async(fixture=null)=>{const f=await facts();const s=x=>({taskId:x.taskId,status:x.status,queuedTotal:x.queuedTotal,run:x.run&&{runId:x.run.runId,busy:x.run.busy,tier:x.run.tier},turns:x.turns.map(t=>({turnId:t.turn_id,status:t.status,source:t.source_kind,runId:t.run_id,errorCode:t.error_code})),requests:x.requests?.length??0});return {parent:s(f.parent),control:s(f.control),relations:{enabled:f.parentRelations.enabled,mode:f.parentRelations.mode,children:f.parentRelations.children.map(c=>({childTaskId:c.childTaskId,state:c.state,attemptId:c.attemptId,resultRevision:c.resultRevision}))},children:Object.values(f.children).map(c=>s(c.snapshot)),fixture:fixture?{status:fixture.status().summary.phase,poisoned:fixture.status().poisoned,posts:fixture.status().posts}:null};};
 const audit=async(stage,extra={})=>{await guard();const a=await auditBusiness(stage,{root:ROOT,scope:A001_IDENTITIES,...extra});check(a!==false&&a!=null,'Independent actual business audit failed: '+stage);report.audit.push({stage,result:a});save();};
 const snap=async(name)=>{await guard();const r=await app.cdp('Page.captureScreenshot',{format:'png'});check(typeof r?.data==='string','Actual screenshot unavailable');const file=join(output,name+'.png');check(!existsSync(file),'Duplicate screenshot evidence');writeFileSync(file,Buffer.from(r.data,'base64'),{mode:0o600});return {file:name+'.png',sha256:sha(readFileSync(file))};};
 const stage=async(name,cb)=>{try{const r=await cb();report.steps.push({name,passed:true,actual:r,at:new Date().toISOString()});save();return r;}catch(e){report.steps.push({name,passed:false,error:cleanCode(e),at:new Date().toISOString()});report.passed=false;report.endedAt=new Date().toISOString();save();throw e;}};
 const wait=async(fn,name,timeout=12000,diagnose=null)=>{const until=Date.now()+timeout;let observations=0;while(Date.now()<until){await guard();const value=await fn();observations++;if(value)return value;await delay(100);}let last=null,diagnosisError=null;if(diagnose)try{await guard();last=await diagnose();}catch(e){diagnosisError=cleanCode(e);}report.waitDiagnostics.push({name,observations,boundMs:timeout,last,diagnosisError,at:new Date().toISOString()});save();throw Error('Timeout waiting for '+name);};
 const measure=(spec,point=null)=>evalRead(locate,spec,point);
 async function getPoint(spec){
  const until=Date.now()+12000;let scrolls=0,last=null;
  while(Date.now()<until){const q=last=await measure(spec);if(q?.count===1&&q.clickable)return q;
   if(q?.count>1)throw Error('Nonunique actual control');
   if(q?.scroll){check(q.count===1&&!q.disabled&&++scrolls<=16,'No bounded visible source scroll');await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:q.scroll.x,y:q.scroll.y,deltaX:0,deltaY:q.scroll.delta});report.inputs.push({type:'bounded-actual-wheel',selector:spec.selector,host:q.scroll.host,delta:q.scroll.delta});save();await delay(80);}
   else {if(q?.disabled)throw Error('Actual control disabled');await delay(120);}
  }report.waitDiagnostics.push({name:'exact visible actionable element',spec,last,scrolls,boundMs:12000});save();throw Error('Exact visible actionable element unavailable');
 }
 async function click(spec,label){
  await guard();const initial=await getPoint(spec);
  const stable=await stableHoverPoint({initial,measure:pt=>measure(spec,pt),move:async pt=>{await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...pt});},onSample:()=>{}});
  await guard();assertFinalStablePoint(stable,await measure(spec,stable.point));await guard();
  report.inputs.push({type:'one-real-cdp-click',label,selector:spec.selector,point:stable.point});save();
  for(const type of ['mousePressed','mouseReleased']){await guard();await app.cdp('Input.dispatchMouseEvent',{type,...stable.point,button:'left',clickCount:1});}
 }
 async function openParent(){
  let row=await read(parentSelector);
  if(!row.count){const toggleSpec={selector:projectSelector+' [data-testid="sidebar-project-toggle"]'};const q=await wait(async()=>{const t=await read(toggleSpec.selector);return t.count===1&&t;},'exact original project',12000,()=>read(toggleSpec.selector));check(['false','true'].includes(q.items[0].ariaExpanded),'Unknown original project expansion state');if(q.items[0].ariaExpanded==='false')await click(toggleSpec,'expand original project');await wait(async()=>((await read(parentSelector)).count===1),'original task row',12000,async()=>({project:await read(toggleSpec.selector),task:await read(parentSelector)}));}
  await click({selector:parentSelector},'open original ordinary task');await wait(async()=>{const r=await read(toggle);return r.count===1;},'original ordinary task relation',12000,()=>read(toggle));
  const f=await facts();check(f.parent.taskId===A.taskId&&f.parent.title===A.title&&f.parent.cwd===A.project.projectRoot&&!f.parent.workReadOnly,'Exact original ordinary Task/entry');return f;
 }
 async function verifyRendered(item,text,name){check(item&&uuid(item.itemId),'Missing original durable result row');const spec={selector:rowSelector(item.itemId)};await getPoint(spec);const q=await read(spec.selector);check(q.count===1&&q.items[0].text.includes(text),'Actual current timeline missing exact original result');return {itemId:item.itemId,text,proof:await snap(name)};}
 async function sendOnce(text,label,fixture,arm){
  const before=await read(composer);check(before.count===1&&before.items[0].value===''&&!before.items[0].disabled,'Expected empty real ordinary input');check(fixture.assertArmed(arm),'Fixture not explicitly armed');
  await click({selector:composer},'focus '+label);const focused=await read(composer);check(focused.count===1&&focused.items[0].active&&focused.items[0].value==='','Real ordinary composer not focused');
  await guard();await app.cdp('Input.insertText',{text});report.inputs.push({type:'one-real-cdp-insert',label,textSHA256:sha(text)});save();
  const exact=await read(composer);check(exact.count===1&&exact.items[0].value===text,'Actual exact ordinary input value changed');
  check(fixture.assertArmed(arm),'Fixture no longer armed before actual send');await click({selector:sendSelector},'send '+label);
 }
 const ui={
 report,facts,
 navigate:()=>stage('B001-global-and-original-navigation',async()=>{
  check(phase==='initial','Navigation already executed');await audit('before-navigation');
  await click({selector:'[data-testid="nav-bots"]'},'open actual global Bots');
  const bot=await wait(async()=>{const v=await evalRead(inspectBotNav);return v?.tabs.length===2&&v.rows.length===6&&v;},'six official Bot templates',12000,()=>evalRead(inspectBotNav));
  assert.deepEqual(bot.tabs.map(t=>t.text),['数字员工','团队模板']);assert.equal(bot.tabs[0].selected,'true');assert.equal(bot.head,'Bots');
  const templates=await app.invoke('botConfig.templates',{includeArchived:true});check(templates.length===6&&templates.every(t=>t.origin.kind==='official'),'Actual official Bot catalogue not six');
  assert.deepEqual(new Set(bot.rows.map(r=>r.name)),new Set(templates.map(t=>t.revision.config.name)));
  check(bot.rail.length===5&&bot.rail.includes('Bots')&&!bot.rail.some(s=>/工作流|编排器|workflow|orchestrator|固定启动/i.test(s??'')),'Unexpected additional independent public workflow entry');
  const botProof=await snap('01-global-bot-templates');
  await click({selector:TOP_BOT_TABS,text:'团队模板'},'open actual Team templates');
  const team=await wait(async()=>{const v=await evalRead(inspectBotNav);return v?.tabs[1]?.selected==='true'&&v.rows.length===1&&v;},'one official Team template',12000,()=>evalRead(inspectBotNav));
  const teams=await app.invoke('botTeams.templates',{includeArchived:true});check(teams.length===1&&teams[0].origin.kind==='official'&&teams[0].revision.config.slots.length===6&&team.rows[0].name===teams[0].revision.config.name,'Exact official Team catalogue');
  const teamProof=await snap('02-global-team-template');
  await click({selector:'[data-testid="nav-settings"]'},'open original global Settings');
  await click({selector:'.settings-nav button.nav-row',text:'智能体'},'open original Agents settings');
  await wait(async()=>{const v=await read('[data-testid="agents-settings"]');return v.count===1&&v.items[0].text.includes(P.provider.config.name);},'existing exact Agent configuration',12000,()=>read('[data-testid="agents-settings"]'));
  const agents=await snap('03-original-agent-settings');
  await click({selector:'[data-testid="nav-apps"]'},'open original Applications');
  await click({selector:'button.m10-nav',text:'技能'},'open original Skills directory');
  const sv=await wait(async()=>{const v=await evalRead(inspectSkillsView);return v.headings.includes('技能')&&v.ordinarySkillsTabs.length===2&&v;},'existing Skills navigation',12000,()=>evalRead(inspectSkillsView));
  const skills=await snap('04-original-skills-directory');
  // Window back navigates to ordinary home; it does not submit/create a Task.
  await click({selector:'[data-testid="nav-home"]'},'return to original ordinary workspace');
  const f=await openParent();check(!f.parentRelations.enabled&&f.parentRelations.mode==='single'&&!f.parent.turns.length&&f.parentRelations.childrenTotal===0,'Original parent not virgin');
  const old=await snap('05-original-ordinary-task');await audit('after-navigation',{noBusinessIssue:true});phase='navigated';
  return {bot,team,skillsView:sv,proof:[botProof,teamProof,agents,skills,old],ordinaryTaskId:A.taskId};
 }),
 baseline:fixture=>stage('A001-original-ordinary-question',async()=>{
  check(phase==='navigated','Unexpected baseline phase');await audit('before-baseline');
  const a=await fixture.arm('baseline');assert.equal(a.taskId,A.taskId);await sendOnce(P.ordinaryText,'ordinary-baseline',fixture,'baseline');
  const f=await wait(async()=>{const s=fixture.status();if(s.poisoned)throw Error('Fixed transport stopped: '+s.poisoned);const f=await facts();return s.summary.phase==='baseline-sent'&&f.parent.turns.length===1&&f.parent.turns[0].status==='completed'&&reply(f.parent,P.ordinaryFixedPlainAnswer)&&f.parent.queuedTotal===0&&f;},'actual fixed ordinary native completion',90000,()=>factSummary(fixture));
  check(!f.parentRelations.enabled&&f.parentRelations.childrenTotal===0&&f.control.turns.length===0,'Unexpected delegation/control during baseline');
  const result=await verifyRendered(reply(f.parent,P.ordinaryFixedPlainAnswer),P.ordinaryFixedPlainAnswer,'06-ordinary-native-reply');
  await audit('after-baseline',{scopeFacts:{parentTurn:f.parent.turns[0],parentTaskId:A.taskId},fixtureStatus:fixture.status()});phase='baseline';return {originalTurn:f.parent.turns[0],result};
 }),
 enableDelegation:()=>stage('A001-original-real-delegation-toggle',async()=>{
  check(phase==='baseline','Unexpected toggle phase');const before=await facts(),q=await read(toggle);
  check(before.parent.turns.length===1&&!before.parentRelations.enabled&&q.count===1&&q.items[0].ariaPressed==='false'&&q.items[0].text==='单 Agent · 开启委派','Original single Agent toggle is not available');
  await audit('before-toggle');await click({selector:toggle,text:'单 Agent · 开启委派'},'enable ordinary delegation exactly once');
  const after=await wait(async()=>{const f=await facts(),q=await read(toggle);return f.parentRelations.enabled&&f.parentRelations.mode==='multi'&&q.count===1&&q.items[0].ariaPressed==='true'&&q.items[0].text==='允许新委派'&&f;},'actual ordinary delegation enabled',12000,async()=>({control:await read(toggle),facts:await factSummary()}));
  assert.deepEqual(after.parent.turns,before.parent.turns);check(after.parentRelations.childrenTotal===0,'Toggle must not issue a child');
  const proof=await snap('07-ordinary-delegation-enabled');await audit('after-toggle',{parentTaskId:A.taskId,noNewTurnOrChild:true});phase='toggle';return {mode:after.parentRelations.mode,enabled:after.parentRelations.enabled,proof};
 }),
 collaboration:fixture=>stage('A001-B001-normal-native-delegation',async()=>{
  check(phase==='toggle','Unexpected collaboration phase');await audit('before-collaboration');const a=await fixture.arm('collaboration');assert.equal(a.taskId,A.taskId);
  await sendOnce(P.collaborationText,'ordinary-collaboration',fixture,'collaboration');
  const f=await wait(async()=>{const s=fixture.status();if(s.poisoned)throw Error('Fixed transport stopped: '+s.poisoned);const f=await facts();if(f.parent.requests?.length||Object.values(f.children).some(c=>c.snapshot.requests?.length))throw Error('Actual native question/approval requires coordinator; do not bypass');if(f.parent.turns.some(t=>['failed','unknown','interrupted','canceled'].includes(t.status))||Object.values(f.children).some(c=>c.snapshot.turns.some(t=>['failed','unknown','interrupted','canceled'].includes(t.status))))throw Error('Original native turn unsettled; no retry');return s.summary.phase==='complete'&&f.parent.turns.length===4&&f.parent.turns.every(t=>t.status==='completed')&&f.parentRelations.childrenTotal===2&&f.parentRelations.children.every(c=>c.state==='delivered')&&f.parent.queuedTotal===0&&Object.values(f.children).every(c=>c.snapshot.turns.length===1&&c.snapshot.turns[0].status==='completed'&&c.snapshot.queuedTotal===0)&&f;},'both actual original child receipts and notifications',120000,()=>factSummary(fixture));
  const end=await fixture.assertComplete();check(end.passed&&end.trace.length===9,'Incomplete fixed native chain');
  await audit('after-collaboration',{originalFacts:{parentTaskId:A.taskId,parentTurns:f.parent.turns,children:f.parentRelations.children},fixedReceiptProof:end});
  phase='collaboration';return {parentTurns:f.parent.turns,children:f.parentRelations.children,fixedReceiptProof:end,proof:await snap('08-actual-delegation-results')};
 }),
 histories:()=>stage('A001-original-child-history-and-project-Bot-entry',async()=>{
  check(phase==='collaboration','Unexpected history phase');let current=await facts();const result=[];
  for(const k of K){const c=current.parentRelations.children.find(r=>r.title===k.title);check(c&&c.access==='read'&&c.workspaceMode==='shared'&&c.state==='delivered','Exact original child receipt');const row=current.parent.items.filter(i=>i.type==='notification'&&i.payload?.sourceKind==='child_result'&&i.payload?.childTaskId===c.childTaskId&&i.payload?.attemptId===c.attemptId&&i.payload?.summary===k.fixedPlainAnswer);assert.equal(row.length,1);
   const uiRow=await verifyRendered(row[0],k.fixedPlainAnswer,'09-result-'+c.childTaskId);
   await click({selector:rowSelector(row[0].itemId)+' button',text:'查看子任务'},'open exact original child '+k.title);
   await wait(async()=>{const q=await read('[data-testid="agent-relations"] button');return q.items.some(x=>x.text==='← 返回主任务'||x.text==='返回主任务');},'original child return control',12000,()=>read('[data-testid="agent-relations"] button'));
   const s=await app.invoke('agentTasks.snapshot',c.childTaskId),r=await app.invoke('agentTasks.relations',c.childTaskId);
   check(s.parentTaskId===A.taskId&&s.cwd===A.project.projectRoot&&r.access==='read'&&r.workspaceMode==='shared'&&!r.enabled&&r.childrenTotal===0,'Actual original child/workspace mismatch');
   const childResult=await verifyRendered(reply(s,k.fixedPlainAnswer),k.fixedPlainAnswer,'10-child-'+c.childTaskId);check((await read(toggle)).count===0,'Child cannot expose further delegation toggle');
   await click({selector:'[data-testid="agent-relations"] button',text:'← 返回主任务'},'return to actual original parent');
   await wait(async()=>((await read(toggle)).count===1),'original parent returned',12000,()=>read(toggle));
   current=await facts();result.push({childTaskId:c.childTaskId,originalReceipt:c,uiRow,childResult});
  }
  const baseline=await verifyRendered(reply(current.parent,P.ordinaryFixedPlainAnswer),P.ordinaryFixedPlainAnswer,'11-old-original-completed-history');
  // Inspect the distinct project team navigation only. No Team creation, Work
  // launch/confirmation or fake Bot identity.
  const projectButton=projectSelector+' [data-testid="sidebar-project-team"]';const q=await wait(async()=>{const k=await read(projectButton);return k.count===1&&k;},'actual project team entry',12000,()=>read(projectButton));
  check(q.items[0].ariaLabel==='为 '+A.project.name+' 创建团队','Unexpected project Team in own virgin project');
  await click({selector:projectButton},'open exact project digital-colleague entry (read-only)');
  const page=await wait(async()=>{const r=await read('.wy-project-bots');return r.count===1&&r.items[0].text.includes('创建项目数字员工团队')&&r;},'actual project team empty management page',12000,()=>read('.wy-project-bots'));
  const teams=await app.invoke('botTeams.list',{projectId:A.project.projectId});assert.deepEqual(teams,[]);
  const projectProof=await snap('12-project-team-navigation');
  await openParent();const again=await facts();const preserved=await verifyRendered(reply(again.parent,P.ordinaryFixedPlainAnswer),P.ordinaryFixedPlainAnswer,'13-original-history-after-navigation');
  assert.deepEqual(again.parent.turns,current.parent.turns);
  await audit('after-history-navigation',{parentTaskId:A.taskId,originalTurns:again.parent.turns,childRelations:again.parentRelations.children,noNewBotWorkOrNative:true});
  phase='complete';report.passed=true;report.endedAt=new Date().toISOString();save();
  return {result,baseline,projectNavigation:page,projectProof,preserved};
 }),
 async runAll(fixture){await ui.navigate();await ui.baseline(fixture);await ui.enableDelegation();await ui.collaboration(fixture);await ui.histories();return report;}
 };
 save();return ui;
}
