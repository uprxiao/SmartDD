import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,realpathSync,existsSync,statSync,lstatSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {root,rootMode,systemHome,source,manifest,asar,exe,appPath,spec,phases,model,sha,fileHash,authority,validateCatalog,read} from './contract.mjs';
import {readOwnedBirth,sameOwnedDraftApp} from './owner-guard.mjs';
import {rendererClosedSelect} from './keyboard-select.mjs';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './geometry.mjs';
import {reloadOwnedRendererOnce} from './reload-stability.mjs';
const data=join(root,'userData'),home=systemHome,cliHome=join(root,'cli-home'),db=join(data,'smartdd.db'),out=join(root,'actual');
assert.equal(fileHash(asar),spec.asarSha256);assert.equal(fileHash(exe),spec.exeSha256);
const keyboardPreflight=process.argv[2]==='--keyboard-preflight';
const selectMode=keyboardPreflight?'renderer-keyboard':process.env.WY_DEV116_DRAFT_SELECT_MODE??'native-foreground';
if(process.argv[2]==='--plan'){console.log(JSON.stringify({root,sourceManifest:spec.sourceManifestSha256,hostContract:spec.hostContract,asarSha256:spec.asarSha256,exeSha256:spec.exeSha256,noProviderIssued:true,steps:['one real local Profile/selector preflight only or approved real batch','B010 actual P2 AI preview/cancel and P1->P2 copy','B003 actual copy editing, explicit current model/effort selection, AI preview cancel and separately adopt/save'],nativeAccess:'default exact real foreground CUA; optional renderer closed-select only after actual local proof with no observed popup and trusted changes'}));process.exit(0);}
assert(['renderer-keyboard','native-foreground'].includes(selectMode));
assert(keyboardPreflight?rootMode==='preflight'&&process.env.WY_DEV116_DRAFT_E==='fresh-local-keyboard-preflight':rootMode==='live'&&process.argv[2]==='--actual-batch'&&process.env.WY_DEV116_DRAFT_E==='fresh-exact-app-draft-batch');
for(const p of [data,cliHome,join(root,'p1'),join(root,'p2'),join(root,'tmp')]){const st=lstatSync(p);assert(realpathSync(p)===p&&p.startsWith(root+'/')&&st.isDirectory()&&!st.isSymbolicLink()&&!(st.mode&0o077)&&st.uid===process.getuid());}
assert(!existsSync(db)&&!existsSync(out));
if(!keyboardPreflight&&selectMode==='renderer-keyboard'){
 const prior=read('keyboard-preflight-result.json'),a=read('keyboard-route-approval.json');
 assert(a.schema===1&&a.approvedMode==='renderer-keyboard'&&a.sourceManifest===spec.sourceManifestSha256&&a.hostContract===spec.hostContract&&a.asarSha256===spec.asarSha256&&a.exeSha256===spec.exeSha256&&a.reviewedDriverSha256===fileHash(join(root,'driver.mjs'))&&a.reviewedKeyboardSha256===fileHash(join(root,'keyboard-select.mjs'))&&a.preflightResultSha256===fileHash(join(root,'keyboard-preflight-result.json'))&&a.actualClosedSelectRouteReviewed===true);
 assert(prior.keyboardPreflight===true&&prior.keyboardPreflightCompleted===true&&prior.sourceManifest===spec.sourceManifestSha256&&prior.hostContract===spec.hostContract&&prior.asarSha256===spec.asarSha256&&prior.exeSha256===spec.exeSha256&&prior.selectMode==='renderer-keyboard'&&prior.keyboardSteps.length===5&&prior.keyboardSteps.every(x=>x.closedAtAllObservedEvents&&x.noOpenObserved&&x.actualTrustedChangeCount===x.steps)&&prior.nativeSteps.length===0&&prior.localKeyboardPreflight?.externalIssued===0&&prior.localKeyboardPreflight.localCheckCount===1&&prior.exit?.normal?.code===0&&prior.exit.pidAfter===null&&!prior.failure&&!prior.closedFailure);
}
for(const k of Object.keys(process.env))if(!['PATH','LANG','LC_ALL','TZ','TMPDIR'].includes(k))delete process.env[k];
mkdirSync(out,{mode:0o700});for(const p of ['config','data','cache','tmp'])mkdirSync(join(cliHome,p),{mode:0o700,recursive:true});
const result={schema:1,kind:'DEV116 exact packaged App B010/B003 or isolated selector-only preflight',sourceManifest:spec.sourceManifestSha256,hostContract:spec.hostContract,asarSha256:spec.asarSha256,exeSha256:spec.exeSha256,startedAt:new Date().toISOString(),keyboardPreflight,selectMode,steps:[],nativeSteps:[],keyboardSteps:[],inputs:[],caseStatus:{B010:'not-executed',B003:'not-executed'},productionNativeQualification:false};
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
save();
const {openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href);
let app,target,owner,renderer,identity,profile,provider,originalCatalog,originalOfficial,providerName,profileName,p1,p2,team1,team2,relay,nativeCounter=0,currentStage='boot',localSentinel;
const ps=pid=>{try{return execFileSync('/bin/ps',['-p',String(pid),'-o','pid=,lstart=,comm='],{encoding:'utf8',timeout:5000}).trim();}catch{return null;}};
const fileId=p=>{const s=statSync(p,{bigint:true});return {dev:String(s.dev),ino:String(s.ino)};};
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,sorted(x)])):v;
const digest=v=>sha(JSON.stringify(sorted(v)));
const eq=(a,b,label)=>assert.equal(digest(a),digest(b),label);
const by=(selector,text)=>({selector,...(text===undefined?{}:{text})}),button=(text,scope='')=>by((scope?scope+' ':'')+'button',text),field=(label,selector='input',scope='')=>({selector:(scope?scope+' ':'')+selector,label});
const baseIdentity="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exe:process.execPath,data:E.app.getPath('userData'),home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,cwd:process.cwd(),packaged:E.app.isPackaged}})()";
async function guard(){assert(app&&target&&owner&&identity);assert.equal(ps(app.processId),owner);assert.equal(readOwnedBirth(app.processId),result.identity.nativeBirth);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,renderer);assert.equal(await app.evaluate('location.href'),renderer);assert.deepEqual(fileId(data),identity);}
async function obs(f,...args){await guard();return app.evaluate(expression(f,...args));}
async function invoke(name,...args){await guard();return app.invoke(name,...args);}
async function until(fn,accept,label,max=20000){const end=Date.now()+max;let v;while(Date.now()<end){await guard();v=await fn();if(accept(v))return v;await pause(160);}throw Error('Actual result timed out: '+label);}
async function wait(f,accept,label,max){return until(()=>obs(f),accept,label,max);}
async function shown(text){return until(()=>obs(t=>document.body.innerText.includes(t),text),Boolean,'actual visible '+text);}
async function shot(label){await guard();const p=join(out,label+'.png');await app.screenshot(p);return {file:label+'.png',sha256:fileHash(p)};}
async function reveal(s){
 let old=null,stable=0,v;const end=Date.now()+23000;
 while(Date.now()<end){v=await obs(locate,s);
  if(v.clickable){if(old?.clickable&&Math.abs(old.x-v.x)<1&&Math.abs(old.y-v.y)<1){if(!stable)stable=Date.now();if(Date.now()-stable>=300)return v;}else stable=0;old=v;await pause(130);continue;}
  old=null;stable=0;
  if(v.scroll&&!v.disabled){await guard();result.inputs.push({kind:'scroll',selector:s,host:v.scroll.host,x:v.scroll.x,y:v.scroll.y,delta:v.scroll.delta});save();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:v.scroll.x,y:v.scroll.y,deltaX:0,deltaY:v.scroll.delta});await pause(180);}else if(v.hover&&Number.isFinite(v.x)&&Number.isFinite(v.y)){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:v.x,y:v.y});await pause(140);}else await pause(160);
 }throw Error('Exact target unavailable: '+JSON.stringify(s)+' '+digest(v));
}
async function click(s){
 const v=await reveal(s);assert.notEqual(v.tag,'SELECT','Native SELECT requires CUA handoff');
 const stable=await stableHoverPoint({initial:v,measure:p=>obs(locate,s,p),move:async p=>{await guard();return app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});}});
 const final=await obs(locate,s,stable.point);assertFinalStablePoint(stable,final);const p=stable.point;
 result.inputs.push({kind:'real-ui-click',selector:s,point:p,stage:currentStage});save();await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
}
function readField(s){const el=[...document.querySelectorAll(s.selector)].find(e=>e.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===s.label);return el?{value:el.value,active:el===document.activeElement,tag:el.tagName,selectionStart:el.selectionStart,selectionEnd:el.selectionEnd,options:el.tagName==='SELECT'?[...el.options].map(o=>({value:o.value,label:o.textContent.trim(),disabled:o.disabled})):undefined}:null;}
async function fill(s,text){assert(typeof text==='string'&&text.length>0);await click(s);const a=await obs(readField,s);assert(a?.active&&['INPUT','TEXTAREA'].includes(a.tag),'Exact text control must actually receive focus');
 await guard();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,commands:['selectAll']});await guard();await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',modifiers:4,key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0});
 const select=await obs(readField,s);assert(select?.active&&select.selectionStart===0&&select.selectionEnd===select.value.length,'Real select-all required before input');
 result.inputs.push({kind:'real-ui-text',selector:s,textBytes:Buffer.byteLength(text),sha256:sha(text),stage:currentStage});save();await guard();await app.cdp('Input.insertText',{text});await until(()=>obs(readField,s),v=>v?.value===text,'exact UI text readback '+s.label);
}
async function windowDetails(){
 await guard();const script="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');const c=E.webContents.fromDevToolsTargetId("+JSON.stringify(target.targetId)+");if(!c)throw Error('CDP target has no owned WebContents');const children=(v)=>v.children.map(x=>({visible:x.getVisible(),bounds:x.getBounds(),web:x instanceof E.WebContentsView?{id:x.webContents.id,url:x.webContents.getURL()}:null,children:children(x)}));return {targetWebContentsId:c.id,targetUrl:c.getURL(),focusedId:E.BaseWindow.getFocusedWindow()?.id??null,windows:E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()).map(w=>({id:w.id,title:w.getTitle(),visible:w.isVisible(),minimized:w.isMinimized(),focused:w.isFocused(),bounds:w.getBounds(),contentBounds:w.getContentBounds(),children:children(w.contentView)})),displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea,scaleFactor:d.scaleFactor}))}})()";new Function('return '+script);return app.mainEvaluate(script,{label:'owned-current-base-window-read',synchronous:true});
}
function boundWindow(d){const match=v=>v.visible&&((v.web?.id===d.targetWebContentsId&&v.web?.url===renderer)||v.children.some(match));assert.equal(d.targetUrl,renderer);const w=d.windows.filter(w=>w.visible&&!w.minimized&&w.children.some(match));assert.equal(w.length,1);assert(d.displays.some(x=>{const b=w[0].bounds,r=x.bounds;return Math.min(b.x+b.width,r.x+r.width)>Math.max(b.x,r.x)&&Math.min(b.y+b.height,r.y+r.height)>Math.max(b.y,r.y)}));return w[0];}
async function nativeSelect(s,desired,label){
 const g=await reveal(s);assert.equal(g.tag,'SELECT');const options=await obs(readField,s);assert(options?.options&&options.value!==desired);const option=options.options.find(o=>o.value===desired&&!o.disabled);assert(option,'exact selectable native option absent');
 const n=String(++nativeCounter).padStart(2,'0'),readyFile=join(root,'native-'+n+'-ready.json'),receiptFile=join(root,'native-'+n+'-receipt.json'),stopFile=join(root,'native-'+n+'-stop.txt');const first=boundWindow(await windowDetails());let start=0,ready=null;const deadline=Date.now()+150000;
 while(Date.now()<deadline){const d=await windowDetails(),w=boundWindow(d);assert.equal(w.id,first.id);const now=Date.now(),focused=w.focused&&d.focusedId===w.id;
  if(focused){if(!start)start=now;if(!ready&&now-start>=3000){ready={schema:1,step:n,label,appPath,pid:app.processId,owner,targetId:target.targetId,renderer,windowId:w.id,window:w,control:s.label,selectedBefore:options.value,option,stableForegroundMs:now-start,at:new Date().toISOString()};result.nativeSteps.push({...ready,completed:false});save();writeFileSync(readyFile,JSON.stringify(ready,null,2)+'\n',{mode:0o600,flag:'wx'});console.log('NATIVE_READY '+n+' '+s.label+' -> '+option.label);}}
  else{if(ready)throw Error('Actual native foreground was lost after handoff, stop');start=0;}
  if(existsSync(stopFile))throw Error('Native action stopped: '+readFileSync(stopFile,'utf8').slice(0,200));
  if(existsSync(receiptFile)){assert(ready&&focused&&now-start>=3000);const r=JSON.parse(readFileSync(receiptFile,'utf8'));assert(r.schema===1&&r.step===n&&r.pid===app.processId&&r.owner===owner&&r.targetId===target.targetId&&r.windowId===w.id&&r.nativeTool==='cua'&&r.stableForegroundMs>=3000&&r.focusLoss===false&&r.toolDenied===false&&r.exactObservedControl===s.label&&r.observedOption===option.label);
   const actual=await until(()=>obs(readField,s),v=>v?.value===desired,'real UI committed native option: '+s.label,10000);const after=await windowDetails();assert(boundWindow(after).focused&&after.focusedId===w.id);
   result.nativeSteps.at(-1).receipt=r;result.nativeSteps.at(-1).actualSelected=actual.value;result.nativeSteps.at(-1).completed=true;save();return;
  }await pause(220);
 }throw Error('Bounded real native handoff expired: '+label);
}
async function selectControl(s,desired,label){
 if(selectMode==='native-foreground')return nativeSelect(s,desired,label);
 return rendererClosedSelect({spec:s,desired,label,app,guard,reveal,expression,pause,record:evidence=>{result.keyboardSteps.push(evidence);save();}});
}
function sql(query,closed=false){const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 3000',closed?'file:'+db+'?mode=ro&immutable=1':db,query],{encoding:'utf8',timeout:10000,maxBuffer:16*1024*1024});return raw.trim()?JSON.parse(raw):[];}
const businessTables=['bot_templates','bot_template_revisions','bot_team_templates','bot_team_template_revisions','bot_teams','bot_instances','bot_instance_revisions','bot_rule_revisions','bot_group_conversations','bot_group_messages','bot_works','bot_requirement_revisions','bot_work_runs','bot_work_events','bot_execution_attempts','bot_admissions','bot_native_profile_probes','bot_artifacts','bot_artifact_versions','bot_memories','bot_memory_revisions','bot_memory_proposals','bot_content_objects','bot_content_operations','bot_budget_operations','bot_work_actor_bindings','tasks','agent_tasks','agent_turns','agent_delegations','agent_delegation_attempts','capability_runs','capability_run_activities','capability_run_preparations','capability_run_processes','capability_run_restrictions','capability_resource_leases','capability_lease_resources','capability_resource_operations','capability_session_holds','mail_send_grants'];
function snapshot(closed=false){return {...Object.fromEntries(businessTables.map(t=>{const where=t==='capability_resource_leases'?" WHERE owner_kind NOT IN ('application-activation','install','ui')":t==='capability_resource_operations'?" WHERE kind NOT IN ('application-activation','database-migration','install-agent-adapter','install-application-package','install-legacy-runtime','install-runtime','install-standard-skill')":'';const rows=sql('SELECT * FROM '+t+where+' ORDER BY rowid',closed);return[t,{count:rows.length,digest:digest(rows)}];})),app_secret_count_only:{count:sql('SELECT count(*) n FROM app_secrets',closed)[0].n},provider_count_only:{count:sql('SELECT count(*) n FROM ai_providers',closed)[0].n},run_config_count_only:{count:sql('SELECT count(*) n FROM ai_run_configs',closed)[0].n}};}
function infraRows(closed=false){return {leases:sql("SELECT owner_kind,state,count(*) n FROM capability_resource_leases GROUP BY owner_kind,state ORDER BY owner_kind,state",closed),operations:sql("SELECT kind,state,count(*) n FROM capability_resource_operations GROUP BY kind,state ORDER BY kind,state",closed)};}
function zeroExecution(s){for(const t of ['bot_work_runs','bot_execution_attempts','bot_admissions','bot_native_profile_probes','bot_artifacts','bot_artifact_versions','bot_budget_operations','bot_work_actor_bindings','tasks','agent_tasks','agent_turns','agent_delegations','agent_delegation_attempts','capability_runs','capability_run_activities','capability_run_preparations','capability_run_processes','capability_run_restrictions','capability_resource_leases','capability_lease_resources','capability_resource_operations','capability_session_holds','mail_send_grants'])assert.equal(s[t].count,0,'No execution/admission in this authoring fixture: '+t);}
function currentCatalog(){const rows=sql("SELECT t.id,t.current_revision_id revisionId,json_extract(t.origin_json,'$.kind') origin,r.revision_no version,json_extract(r.config_json,'$.name') name,json_extract(r.config_json,'$.description') description,json_extract(r.config_json,'$.roleKeys') roleKeys FROM bot_templates t JOIN bot_template_revisions r ON r.id=t.current_revision_id WHERE t.state='active' ORDER BY t.created_at,t.id");assert(rows.length===6&&rows.every(x=>x.origin==='official'&&x.version===1));return validateCatalog(rows.map(r=>({id:r.id,revisionId:r.revisionId,name:r.name,description:r.description,roleKeys:JSON.parse(r.roleKeys)})));}
function officialRows(closed=false){return sql("SELECT t.id,t.current_revision_id,r.digest,r.revision_no,t.origin_json FROM bot_templates t JOIN bot_template_revisions r ON r.id=t.current_revision_id WHERE json_extract(t.origin_json,'$.kind')='official' ORDER BY t.id",closed);}
function teamScope(t){return {projectId:t.projectId,teamId:t.id};}
function relayState(){const x=read('relay-receipt.json');assert(x.schema===1&&!x.listenerClosed&&!x.halted&&!x.rejectedCount&&(keyboardPreflight?x.localKeyboardPreflight===true&&x.outboundCount===0&&x.events.length===x.localCheckCount:x.events.length===x.outboundCount&&!x.localKeyboardPreflight));return x;}
async function arm(index,catalog=null){
 await guard();const phase=phases[index],x=relayState();if(keyboardPreflight)assert(index===0&&x.localCheckCount===0);else assert.equal(x.outboundCount,index);if(index){const p=x.events.at(-1);assert(p.responseComplete&&!p.unknown&&p.delivered&&p.status===200);}
 const a=authority(index,catalog,{...result.identity,owner,targetId:target.targetId});const f=join(root,'authority-'+index+'.json');writeFileSync(f,JSON.stringify(a,null,2)+'\n',{mode:0o600,flag:'wx'});const tmp=join(root,'authority-new.json');writeFileSync(tmp,JSON.stringify(a,null,2)+'\n',{mode:0o600,flag:'wx'});renameSync(tmp,join(root,'authority-current.json'));result.steps.push({id:'frozen before actual request',phase:phase.id,bodySha256:a.bodySha256,catalogSha256:a.catalogSha256});save();
}
async function receipt(index){
 const r=await until(async()=>relayState(),x=>(keyboardPreflight?index===0&&x.localCheckCount===1&&x.outboundCount===0&&x.events[0]?.syntheticLocalOnly===true:x.outboundCount===index+1)&&x.events[index]?.responseComplete&&x.events[index]?.delivered,'known exact original relay completion',10000);
 const p=r.events[index];assert(p.status===200&&!p.unknown&&p.phase===phases[index].id);if(index)assert(p.actualModel===model&&p.stopReason==='end_turn'&&p.finalTextSha256&&p.contentTypes.every(x=>['text','thinking','redacted_thinking'].includes(x)));
 return p;
}
async function goProjectBots(project){
 await click(by('[data-testid=nav-home]'));const row='[data-testid=sidebar-project][data-project-id='+JSON.stringify(project.id)+']';
 await click(by(row+' [data-testid=sidebar-project-more]'));await click(by('[data-testid=sidebar-project-bots]'));
 await shown('创建项目数字员工团队');
}
const panel='[data-testid=bot-ai-draft]';
async function selectDraftProfileOnly(label='precise actual draft Profile'){
 const sel=field('草稿实际 Profile','select',panel);
 await until(()=>obs(readField,sel),v=>v?.value===''&&v.options.some(o=>o.value===profile.id&&!o.disabled),'actual available isolated profile option');
 await selectControl(sel,profile.id,label);
 const selected=await obs(readField,field('草稿实际模型','select',panel));
 assert(selected?.value===model&&selected.options.filter(o=>o.value&&!o.disabled).length===1&&selected.options.some(o=>o.value===model),'one exact actual model selected with explicit profile');
 return selected.value;
}
async function bindCopiedTarget(){
 const templates=await invoke('botConfig.templates',{includeArchived:true});
 const sourceTemplate=templates.find(t=>t.origin.kind==='official'&&t.revision.config.name==='研发经理');
 assert(sourceTemplate&&sourceTemplate.id===originalCatalog.find(x=>x.name==='研发经理').id);
 const old=sourceTemplate.revision.config.model;assert(old&&old.kind==='recommendation');
 await click(by('[role=tab]','模型与 Skills'));
 await selectControl(field('本机 Agent / Profile','select','.wy-bot-editor'),profile.id,'actual copied Bot target profile');
 const m=field('目标模型','input','.wy-bot-editor'),e=field('目标推理档位','input','.wy-bot-editor');
 assert.equal((await obs(readField,m)).value,old.model,'Current config-editor must preserve original model instead of silent fallback');
 assert.equal((await obs(readField,e)).value,old.effort??'','Current config-editor must preserve original effort');
 const modelButton='.wy-bot-editor [data-testid=bot-model-catalog] button[aria-label='+JSON.stringify('选择模型 '+model)+']';
 const effortButton='.wy-bot-editor button[aria-label="选择档位 high"]';
 await until(()=>obs(selector=>{const v=document.querySelector(selector);return v?{enabled:!v.disabled,pressed:v.getAttribute('aria-pressed')}:null;},modelButton),v=>v?.enabled,'actual configured and checked provider offering');
 await click(by(modelButton));await until(()=>obs(readField,m),v=>v?.value===model,'explicit selected model readback');
 await until(()=>obs(selector=>{const v=document.querySelector(selector);return v?{enabled:!v.disabled,pressed:v.getAttribute('aria-pressed')}:null;},effortButton),v=>v?.enabled,'actual configured and checked high effort');
 await click(by(effortButton));await until(()=>obs(readField,e),v=>v?.value==='high','explicit selected effort readback');
 assert(await obs(s=>document.querySelector(s)?.getAttribute('aria-pressed')==='true',modelButton));assert(await obs(s=>document.querySelector(s)?.getAttribute('aria-pressed')==='true',effortButton));
 result.steps.push({id:'actual copied Bot explicit model and effort from current directory',profileId:profile.id,oldModel:old.model,oldEffort:old.effort??null,preservedBeforeExplicitChoice:true,model,effort:'high',actualTestedOffering:true,noNativeQualification:true});save();
}
async function actualDraft(index,kind,pre){
 const phase=phases[index];assert.equal(phase.kind,kind);await selectDraftProfileOnly();
 await fill(field('描述职责与边界','textarea',panel),phase.prompt);
 const catalog=kind==='team'?currentCatalog():null;if(catalog)eq(catalog,originalCatalog,'authorized official current catalogue remains exact');
 eq(snapshot(),pre,'real UI draft entry before generating does not write business rows');
 await arm(index,catalog);await click(button('生成可核对草稿',panel));
 const preview=await wait(()=>{const p=document.querySelector('[data-testid=bot-ai-draft]'),pre=p?.querySelector('pre.wy-bot-document'),title=p&&[...p.querySelectorAll('h3')].find(x=>x.textContent.startsWith('待确认草稿：')),small=title?.parentElement?.querySelector('small');return pre&&title&&small?{text:pre.textContent,title:title.textContent,sourceLine:small.textContent}:null;},v=>!!v,'actual positive draft preview, no retry',72000);
 const p=await receipt(index);const candidate=JSON.parse(preview.text);
 assert(preview.sourceLine.includes('实际模型 '+model)&&preview.title===('待确认草稿：'+candidate.name));const m=preview.sourceLine.match(/原草稿 ([0-9a-f]{8}) · 摘要 ([0-9a-f]{12})/);assert(m);
 const displayedCanonical=digest(candidate),c=p.rawCandidateCanonicalSha256;
 assert(p.productionSchemaProjectionValid&&typeof c==='string'&&c.startsWith(m[2])&&displayedCanonical===p.normalizedCandidateCanonicalSha256,'actual raw source vs exact frozen schema-normalized preview independently match');
 if(kind==='team'){assert.deepEqual(candidate.templateIds,[]);assert.equal(candidate.leadTemplateId,null);assert.deepEqual([...candidate.missingRoles].sort(),[...phase.expectedMissing].sort());}
 else assert.deepEqual(candidate.roleKeys,[phase.expectedRole]);
 eq(snapshot(),pre,'real returned preview has no implicit persistent business data');zeroExecution(pre);
 const summary={phase:phase.id,sourceLine:preview.sourceLine,actualName:candidate.name,candidateDigest:c,normalizedCandidateDigest:displayedCanonical,requestPrefix:m[1],actualModel:model,providerReceiptSha:p.responseSha256,roleKeys:kind==='bot'?candidate.roleKeys:undefined,missingRoles:kind==='team'?candidate.missingRoles:undefined};
 result.steps.push({id:'actual model-generated UI preview',...summary});save();
 return {summary,candidate};
}
async function cancelDraft(pre,phase){await click(button('取消草稿',panel));await wait(()=>!document.querySelector('[data-testid=bot-ai-draft]'),Boolean,'actual draft panel closed');eq(snapshot(),pre,'cancel creates no business row, content revision or work');result.steps.push({id:'actual cancellation unchanged',phase,businessDigest:digest(pre),shot:await shot(phase+'-canceled')});save();}
try{
 const deadline=Date.now()+10000;while(!existsSync(join(root,'relay-ready.json'))&&Date.now()<deadline)await pause(150);
 relay=read('relay-ready.json');assert(relay.schema===1&&(keyboardPreflight?relay.localKeyboardPreflight===true:!relay.localKeyboardPreflight)&&relay.sourceManifestSha256===spec.sourceManifestSha256&&relay.model===model&&/^http:\/\/127\.0\.0\.1:\d+$/.test(relay.endpoint)&&Number.isInteger(relay.pid));
 const relayPS=ps(relay.pid);assert(relayPS?.includes('node'));localSentinel=readFileSync(join(root,'local-test-sentinel.txt'),'utf8').trim();assert(/^dev107-private-local-fixture-[a-f0-9]{48}$/.test(localSentinel));assert.equal(relayState().outboundCount,0);
 const proxy='http://127.0.0.1:9',env={HOME:home,SMARTDD_CLI_HOME:cliHome,SMARTDD_USER_DATA:data,TMPDIR:join(cliHome,'tmp'),XDG_CONFIG_HOME:join(cliHome,'config'),XDG_DATA_HOME:join(cliHome,'data'),XDG_CACHE_HOME:join(cliHome,'cache'),CODEX_HOME:join(cliHome,'.codex'),CLAUDE_CONFIG_DIR:join(cliHome,'.claude'),ZDOTDIR:cliHome,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:proxy,HTTPS_PROXY:proxy,ALL_PROXY:proxy,NO_PROXY:'localhost,127.0.0.1',http_proxy:proxy,https_proxy:proxy,all_proxy:proxy,no_proxy:'localhost,127.0.0.1'};
 app=await openElectron({userData:data,executable:exe,cwd:source,inspectMain:true,env});const info=await app.mainEvaluate(baseIdentity,{label:'fresh-own-app-identity',synchronous:true});
 assert.deepEqual(info,{pid:app.processId,exe,data,home,cliHome,cwd:source,packaged:true});owner=ps(app.processId);target=(await app.cdp('Target.getTargetInfo')).targetInfo;renderer=pathToFileURL(asar+'/out/renderer/index.html').href;assert.equal(target.url,renderer);identity=fileId(data);result.identity={...info,nativeBirth:readOwnedBirth(app.processId),dataIdentity:identity};result.targetId=target.targetId;result.owner=owner;sameOwnedDraftApp({...result.identity,owner});save();
 currentStage='isolated local fixtures before any actual upstream';
 const initial=snapshot();result.initialStartupInfra=infraRows();result.initialBusinessSnapshot=initial;save();zeroExecution(initial);assert.equal(initial.bot_templates.count,6);assert.equal(initial.bot_team_templates.count,1);assert.equal(initial.bot_teams.count,0);assert.equal(sql('SELECT count(*) n FROM ai_providers')[0].n,0);assert.equal(sql('SELECT count(*) n FROM app_secrets')[0].n,0);
 originalCatalog=currentCatalog();originalOfficial=officialRows();result.officialBaselineHash=digest(originalOfficial);result.officialSummaryHash=digest(originalCatalog);
 const tools=await until(()=>invoke('agents.tools'),v=>v.some(t=>t.id==='tool-claude'&&t.kind==='claude'&&t.installed),'actual installed Claude authoring profile tool',35000);const tool=tools.find(t=>t.id==='tool-claude'&&t.installed);assert(tool&&tool.login==='none','isolated tool must not reuse login');
 p1=await invoke('projects.create',{name:'DEV107 P1 隔离胶片索引',description:'仅合成夹具',aliases:[],rulesPath:null},[{label:'DEV107 P1 private',path:join(root,'p1')}]);
 p2=await invoke('projects.create',{name:'DEV107 P2 隔离纸质资料',description:'仅合成夹具',aliases:[],rulesPath:null},[{label:'DEV107 P2 private',path:join(root,'p2')}]);
 assert(p1.id!==p2.id);
 const tts=await invoke('botTeams.templates',{includeArchived:true});assert(tts.length===1);const seed=tts[0],slots=seed.revision.config.slots;const names=['研发经理','主架构师','独立架构师'];const ids=names.map(n=>originalCatalog.find(t=>t.name===n).id);const picks=slots.filter(s=>ids.includes(s.templateId));assert.equal(picks.length,3);const leadSlot=picks.find(s=>s.templateId===ids[0]).slotId;
 team1=await invoke('botTeams.createTeam',{projectId:p1.id,name:'DEV107 原项目测试团队',source:{kind:'template',templateId:seed.id,revisionId:seed.revision.id,selectedSlotIds:picks.map(s=>s.slotId),leadSlotId:leadSlot}});
 assert.equal(team1.members.length,3);const primary=team1.members.find(m=>m.templateId===ids[1]),reviewer=team1.members.find(m=>m.templateId===ids[2]);assert(primary&&reviewer);assert.deepEqual(primary.revision.review,{kind:'required',reviewerInstanceId:reviewer.id});
 const sourceSop='仅隔离测试：保留本地纸质索引核对步骤，和原官方模板无关。';
 await invoke('botTeams.updateMember',{...teamScope(team1),instanceId:primary.id,expectedRevisionId:primary.revision.id,config:{...primary.revision.config,sop:sourceSop},review:primary.revision.review});
 team1=await invoke('botTeams.team',teamScope(team1));
 const privateMem={...teamScope(team1),owner:{kind:'private',instanceId:primary.id}},teamMem={...teamScope(team1),owner:{kind:'team'}};
 await invoke('botMemory.create',{...privateMem,clientRequestId:randomUUID(),memory:{title:'DEV107 私有合成记忆',category:'preference',markdown:'仅用于隔离复制验收，不允许随团队复制。'}});
 await invoke('botMemory.create',{...teamMem,clientRequestId:randomUUID(),memory:{title:'DEV107 团队合成记忆',category:'project-fact',markdown:'仅用于隔离复制验收，不允许随团队复制。'}});
 const dir=sql("SELECT id FROM project_dirs WHERE project_id='"+p1.id+"'")[0]?.id;assert(dir&&/^[a-zA-Z0-9-]+$/.test(dir));const origin={kind:'group',groupId:team1.groupId};
 const work=await invoke('botWorks.createDraft',{...teamScope(team1),origin,directoryId:dir,clientRequestId:randomUUID(),requirement:{title:'DEV107 P1 合成历史',markdown:'# 合成资料历史草稿，不运行',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'保持独立原项目历史'}],attachments:[]}});
 await invoke('botWorks.cancelDraft',{...teamScope(team1),workId:work.id,origin,expectedRevisionId:work.requirement.id});
 const sourceWorks=await invoke('botWorks.list',teamScope(team1));assert.equal(sourceWorks.length,1);assert.equal(sourceWorks[0].state,'cancelled');const sourceMemory=[await invoke('botMemory.list',{...privateMem,includeStopped:true}),await invoke('botMemory.list',{...teamMem,includeStopped:true})];assert(sourceMemory.every(v=>v.length===1));
 const originalTeamHash=digest(team1);assert.deepEqual(await invoke('botTeams.list',{projectId:p2.id,includeArchived:true}),[]);eq(currentCatalog(),originalCatalog,'current official authorship directory before connectivity');zeroExecution(snapshot());assert.equal(relayState().outboundCount,0);
 result.steps.push({id:'actual product fixture only, no external call',p1:p1.id,p2:p2.id,sourceTeam:team1.id,sourceGroup:team1.groupId,sourceMemberIds:team1.members.map(m=>m.id),sourceTeamDigest:originalTeamHash,sourceWorkDigest:digest(sourceWorks),sourcePrivateAndTeamMemoryDigests:sourceMemory.map(digest),sourceLocalSopDigest:sha(sourceSop),catalogDigest:digest(originalCatalog),noActualExecution:true});save();
 currentStage='independent current actual provider connection fixture';
 providerName='DEV107 Model Hub 仅文本隔离连接';profileName='DEV107 独立 Opus 草稿 Profile';
 // Use real OS HOME/safeStorage exactly as the independently approved
 // current actual desktop prerequisite; CLI/data roots stay absolute private.
 // No Keychain key extraction, monkeypatch, inherited daily login, fake
 // prompt, plaintext fallback or system approval automation.
 await guard();assert.equal(relayState().outboundCount,0);
 const storageExpr="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');const S=E.safeStorage;const available=S.isEncryptionAvailable();if(!available)return {available:false,roundtrip:false};const text='DEV116 independent nonsecret safeStorage roundtrip';return {available:true,roundtrip:S.decryptString(S.encryptString(text))===text}})()";new Function('return '+storageExpr);
 const storage=await app.mainEvaluate(storageExpr,{label:'actual-original-safestorage-nonsecret-roundtrip',synchronous:true});assert(storage.available===true&&storage.roundtrip===true,'Real OS secure storage unavailable; no fallback');result.realSecureStorage={available:true,nonsecretRoundtrip:true,actualOSHome:true,privateCliAndData:true,noUpstreamCredentialInApp:true};save();
 const setupInput={name:providerName,preset:null,endpoints:{anthropic:relay.endpoint},authType:'bearer',key:localSentinel,models:[{id:model,name:model,catalogSource:'manual',availability:{claude:'untested',codex:'untested'},claude:{reasoningLevels:['high'],defaultReasoning:'high'}}],recommended:{claude:model}};
 provider=await app.evaluate('window.electronAPI.invoke("agents.saveProvider", '+JSON.stringify(setupInput)+')',180000);
 assert(provider.id&&provider.models[0].availability.claude==='untested');
 result.connectionPrepared={actualAppIdentity:result.identity,providerId:provider.id,untested:true,relayOutboundBefore:relayState().outboundCount};save();console.log('EXACT_LOCAL_FIXTURE_READY_NO_EXTERNAL');
 if(!keyboardPreflight){
  const releaseDeadline=Date.now()+180000;while(!existsSync(join(root,'review-release-connection.json'))&&Date.now()<releaseDeadline){await guard();assert.equal(relayState().outboundCount,0);await pause(200);}
  const release=read('review-release-connection.json');assert(release.schema===1&&release.sourceManifest===spec.sourceManifestSha256&&release.hostContract===spec.hostContract&&release.reviewedRelaySha256===fileHash(join(root,'one-group-guarded-relay.mjs'))&&release.reviewedDriverSha256===fileHash(join(root,'driver.mjs'))&&release.exactFixtureNoExternal===true&&release.allowedScope==='one authorized inert connectivity and three exact synthetic drafts; no native execution');
 }
 await arm(0);provider=await invoke('agents.checkProviderModel',provider.id,'claude',model);const check=provider.models.find(m=>m.id===model);
 assert(check?.availability.claude==='available'&&check.checks.claude.status==='available'&&check.checks.claude.attempts===1&&check.checks.claude.failures.length===0,'actual new provider connectivity must be proven before draft');
 const first=await receipt(0);assert.equal(first.media,'text/event-stream');
 profile=await invoke('agents.save',{name:profileName,toolId:tool.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,homeVisible:true,isDefault:true,nameCustomized:true});
 assert(profile.id&&profile.kind==='claude'&&profile.source==='provider'&&profile.providerId===provider.id&&profile.available&&profile.defaultModel===model&&profile.models.length===1);assert.equal(sql('SELECT count(*) n FROM app_secrets')[0].n,1);assert.equal(sql('SELECT count(*) n FROM bot_native_profile_probes')[0].n,0);
 result.steps.push({id:'actual new exact provider protocol check and local authoring profile',toolVersion:tool.version,providerId:provider.id,profileId:profile.id,model,availability:check.availability.claude,attempts:check.checks.claude.attempts,responseSha256:first.responseSha256,localSentinelOnly:true,notNativeQualification:true,syntheticLocalConnectivity:keyboardPreflight,actualOSSecurityStorage:true});save();
 // Reload the genuine shell after authorized fixture creation; no state mutation through the renderer.
 await reloadOwnedRendererOnce(app,{expectedTargetId:target.targetId,expectedURL:renderer,checkOwner:()=>{assert.equal(ps(app.processId),owner);assert.deepEqual(fileId(data),identity);relayState();},strictGuard:guard,pause,timeoutMs:15000,onObservation:x=>{result.navigationReload=x;save();}});
 if(keyboardPreflight){
  currentStage='actual local renderer closed-select route preflight, no draft';
  const pre=snapshot();zeroExecution(pre);
  await goProjectBots(p2);await selectControl(field('来源','select'),'ai','actual project AI source');
  await wait(()=>!!document.querySelector('[data-testid=bot-ai-draft]'),Boolean,'actual P2 AI source panel');
  await selectDraftProfileOnly('actual team draft Profile');
  assert(await obs(()=>[...document.querySelectorAll('[data-testid=bot-ai-draft] button')].some(b=>b.textContent.trim()==='生成可核对草稿'&&b.disabled)),'No synthetic draft prompt or generation enabled');
  await cancelDraft(pre,'local-team-selector');assert.deepEqual(await invoke('botTeams.list',{projectId:p2.id,includeArchived:true}),[]);
  await selectControl(field('来源','select'),'copy:'+team1.id,'actual copy source project');
  await wait(()=>{const d=document.querySelector('[data-testid=bot-copy-team]');return d?.querySelectorAll('.wy-bot-select-row').length;},v=>v===3,'actual independent copy preview, not committed');
  eq(snapshot(),pre,'selector preflight creates no copied team');
  await click(by('[data-testid=nav-bots]'));await wait(()=>!!document.querySelector('[data-testid=bot-library]')&&document.body.innerText.includes('研发经理'),Boolean,'actual library');
  await click({selector:'.wy-bot-library-list button',childSelector:'strong',childText:'研发经理'});await click(button('复制','.wy-bot-detail'));await shown('复制为自定义 Bot');
  await bindCopiedTarget();
  await click(button('AI 辅助草稿','.wy-bot-editor'));await wait(()=>!!document.querySelector('[data-testid=bot-ai-draft]'),Boolean,'actual Bot draft panel');
  await selectDraftProfileOnly('actual Bot draft Profile');await cancelDraft(pre,'local-bot-selector');
  eq(snapshot(),pre,'no real template/draft/team saved in selector-only local mode');eq(officialRows(),originalOfficial,'official unchanged');
  const local=relayState();assert(local.outboundCount===0&&local.localCheckCount===1&&local.events.length===1&&local.events[0].syntheticLocalOnly&&result.nativeSteps.length===0&&result.keyboardSteps.length===5&&result.keyboardSteps.every(x=>x.noOpenObserved&&x.closedAtAllObservedEvents&&x.actualTrustedChangeCount===x.steps));
  result.keyboardPreflightCompleted=true;result.localKeyboardPreflight={externalIssued:0,localCheckCount:1,actualSelectorRoute:true,observedClosedSelectAndTrustedChanges:true,noDraftOrTemplateSaved:true,notFormalE:true};result.finalBusiness=pre;save();console.log('ACTUAL_LOCAL_KEYBOARD_ROUTE_PRECHECK_COMPLETE_NOT_E');
 }else{
 currentStage='B010 actual project draft and cancel, then copy source';
 await goProjectBots(p2);
 await selectControl(field('来源','select'),'ai','actual project AI source');
 await wait(()=>!!document.querySelector('[data-testid=bot-ai-draft]'),Boolean,'actual P2 AI source panel');
 const beforeTeam=snapshot();zeroExecution(beforeTeam);const draftTeam=await actualDraft(1,'team',beforeTeam);
 await cancelDraft(beforeTeam,'B010-ai');assert.deepEqual(await invoke('botTeams.list',{projectId:p2.id,includeArchived:true}),[]);assert.equal(digest(await invoke('botTeams.team',teamScope(team1))),originalTeamHash);result.caseStatus.B010='actual draft cancellation passed; copy pending';save();
 await selectControl(field('来源','select'),'copy:'+team1.id,'actual copy source project');
 const previewCopy=await wait(()=>{const p=document.querySelector('[data-testid=bot-copy-team]');return p?{rows:[...p.querySelectorAll('.wy-bot-select-row')].map(r=>({id:r.querySelector('small[title]')?.title,selected:r.querySelector('input[type=checkbox]')?.checked,lead:r.querySelector('input[type=radio]')?.checked})),text:p.innerText}:null;},v=>v?.rows.length===3,'actual copy three members');
 assert(previewCopy.rows.every(r=>r.selected));assert.equal(previewCopy.rows.find(r=>r.lead).id,team1.leadInstanceId);assert.deepEqual(previewCopy.rows.map(r=>r.id).sort(),team1.members.map(m=>m.id).sort());assert(previewCopy.text.includes('不继承'));
 await fill(field('项目团队名称','input','[data-testid=bot-copy-team]'),'DEV107 P2 独立复制团队');
 await click(button('确认复制到本项目','[data-testid=bot-copy-team]'));
 await wait(()=>!!document.querySelector('[data-testid=project-bots]')&&document.body.innerText.includes('DEV107 P2 独立复制团队'),Boolean,'copy target project team UI');
 const found=await invoke('botTeams.list',{projectId:p2.id,includeArchived:true});assert.equal(found.length,1);team2=await invoke('botTeams.team',{projectId:p2.id,teamId:found[0].id});
 assert(team2.id!==team1.id&&team2.groupId!==team1.groupId&&team2.projectId===p2.id&&team2.members.length===3);assert(team2.members.every(m=>m.revision.review.kind==='none'&&!team1.members.some(s=>s.id===m.id)));
 const map=team1.members.map(s=>{const t=team2.members.find(x=>x.templateId===s.templateId);assert(t);eq(t.revision.config,s.revision.config,'copy exact allowed project member configuration');assert.equal(t.revision.sourceTemplateRevisionId,s.revision.sourceTemplateRevisionId);assert.equal(t.revision.number,1);return{sourceId:s.id,targetId:t.id,configDigest:digest(s.revision.config),sopDigest:sha(s.revision.config.sop),templateId:s.templateId};});
 assert.equal(team2.leadInstanceId,map.find(m=>m.sourceId===team1.leadInstanceId).targetId);assert.notEqual(team2.ruleRevision.id,team1.ruleRevision.id);assert.deepEqual(team2.ruleRevision.rules.roleDefaults??[],[]);assert.equal(team2.ruleRevision.rules.rules.length,0);
 assert.deepEqual(await invoke('botWorks.list',teamScope(team2)),[]);assert.deepEqual(await invoke('botMemory.list',{...teamScope(team2),owner:{kind:'team'},includeStopped:true}),[]);for(const m of team2.members)assert.deepEqual(await invoke('botMemory.list',{...teamScope(team2),owner:{kind:'private',instanceId:m.id},includeStopped:true}),[]);
 assert.equal(digest(await invoke('botTeams.team',teamScope(team1))),originalTeamHash);eq(await invoke('botWorks.list',teamScope(team1)),sourceWorks,'original P1 historical work unchanged');eq([await invoke('botMemory.list',{...privateMem,includeStopped:true}),await invoke('botMemory.list',{...teamMem,includeStopped:true})],sourceMemory,'original P1 private/team memory unchanged');
 eq(officialRows(),originalOfficial,'none of six official templates changed');zeroExecution(snapshot());result.steps.push({id:'B010 actual positive project copy and independent target',draft:draftTeam.summary,sourceTeam:team1.id,targetTeam:team2.id,targetGroup:team2.groupId,targetProject:p2.id,memberMap:map,sourceTeamUnchanged:true,sourceWorkAndMemoryUnchanged:true,noCopiedConcreteReviewOrHistory:true,shot:await shot('B010-copy-p2-actual')});result.caseStatus.B010='actual E passed open app';save();console.log('CASE_B010_OPEN_E_PASSED');
 currentStage='B003 actual official copy edit, AI cancel and adopt';
 await click(by('[data-testid=nav-bots]'));await wait(()=>!!document.querySelector('[data-testid=bot-library]')&&document.body.innerText.includes('研发经理'),Boolean,'actual global library');
 await click({selector:'.wy-bot-library-list button',childSelector:'strong',childText:'研发经理'});
 await click(button('复制','.wy-bot-detail'));await shown('复制为自定义 Bot');
 const beforeBot=snapshot();eq(officialRows(),originalOfficial,'original official snapshots before copy');
 await click(by('[role=tab]','基本信息'));await fill(field('名称','input','.wy-bot-editor'),'DEV107 研发经理隔离副本');
 await click(by('[role=tab]','工作规范'));await fill(field('SOP.md · 工作步骤与协作规范','textarea','.wy-bot-editor'),'仅隔离测试的人工修改：检查纸质索引编号，不执行实际工作。');
 await bindCopiedTarget();
 result.steps.push({id:'B003 real copied name/SOP and target profile/model change',profileId:profile.id,model,officialSource:originalCatalog.find(x=>x.name==='研发经理').id,noSaveYet:true});save();
 await click(button('AI 辅助草稿','.wy-bot-editor'));await actualDraft(2,'bot',beforeBot);await cancelDraft(beforeBot,'B003-first');
 await click(button('AI 辅助草稿','.wy-bot-editor'));const second=await actualDraft(3,'bot',beforeBot);
 await click(button('采用此草稿（仍须保存确认）',panel));await wait(()=>!document.querySelector('[data-testid=bot-ai-draft]'),Boolean,'actual adopted draft panel closes');
 eq(snapshot(),beforeBot,'adopt remains not saved');await click(by('[role=tab]','基本信息'));
 assert.equal((await obs(readField,field('名称','input','.wy-bot-editor'))).value,second.candidate.name);
 const finalName='DEV107 邮票索引员（人工确认副本）',finalSop='本轮合成：逐一核对邮票编号，记录缺项并由使用者确认。';
 await fill(field('名称','input','.wy-bot-editor'),finalName);await click(by('[role=tab]','工作规范'));await fill(field('SOP.md · 工作步骤与协作规范','textarea','.wy-bot-editor'),finalSop);
 await click(by('[role=tab]','模型与 Skills'));assert.equal((await obs(readField,field('本机 Agent / Profile','select','.wy-bot-editor'))).value,profile.id);assert.equal((await obs(readField,field('目标模型','input','.wy-bot-editor'))).value,model);assert.equal((await obs(readField,field('目标推理档位','input','.wy-bot-editor'))).value,'high');eq(snapshot(),beforeBot,'still no implicit save after adoption and manual edit');
 await click(button('创建副本','.wy-bot-editor'));await shown('AI 草稿真实来源：'+model);await shown(finalName);
 const all=await invoke('botConfig.templates',{includeArchived:true});assert.equal(all.length,7);const copy=all.find(x=>x.revision.config.name===finalName),src=originalCatalog.find(t=>t.name==='研发经理');assert(copy&&copy.id!==src.id&&copy.revision.number===1);
 assert.equal(copy.origin.kind,'copied');assert.equal(copy.origin.sourceTemplateId,src.id);assert.equal(copy.origin.sourceRevisionId,src.revisionId);const ds=copy.origin.draftSource;assert(ds&&ds.requestId.startsWith(second.summary.requestPrefix)&&ds.model===model&&ds.profileId===profile.id&&ds.providerId===provider.id&&ds.contentDigest===second.summary.candidateDigest);
 assert.equal(copy.revision.config.sop,finalSop);assert.equal(copy.revision.config.name,finalName);assert.deepEqual(copy.revision.config.roleKeys,['editor']);assert.equal(copy.revision.config.model.kind,'profile');assert.equal(copy.revision.config.model.profileId,profile.id);assert.equal(copy.revision.config.model.model,model);assert.equal(copy.revision.config.model.effort,'high');eq(officialRows(),originalOfficial,'all six official rows and digests unchanged');
 const afterBot=snapshot();for(const [t,v] of Object.entries(beforeBot)){if(['bot_templates','bot_template_revisions','bot_content_operations'].includes(t))assert.equal(afterBot[t].count,v.count+1);else if(t==='bot_content_objects')assert.equal(afterBot[t].count,v.count+3);else eq(afterBot[t],v,'no other tracked business effects in copy save '+t);}zeroExecution(afterBot);
 const objects=sql("SELECT content_kind FROM bot_content_objects WHERE owner_kind='template' AND owner_id='"+copy.id+"' ORDER BY content_kind");assert.deepEqual(objects.map(x=>x.content_kind),['scope','sop','soul']);const op=sql("SELECT state FROM bot_content_operations WHERE owner_kind='template' AND owner_id='"+copy.id+"'");assert(op.length===1&&op[0].state==='committed');
 result.savedCopy={id:copy.id,revisionId:copy.revision.id,name:finalName,sopDigest:sha(finalSop),origin:copy.origin,configDigest:copy.revision.digest,model:copy.revision.config.model,createdWithOriginalPreview:true};
 await click({selector:'.wy-bot-library-list button',childSelector:'strong',childText:'研发经理'});await shown('官方模板 · 只读');eq(officialRows(),originalOfficial,'original template unchanged in real library navigation');
 result.steps.push({id:'B003 actual UI official copy with real draft cancel, actual adopted preview then explicit save',source:src.id,copy:copy.id,officialUnchanged:true,savedDraftSource:ds,shot:await shot('B003-original-after-copy')});result.caseStatus.B003='actual E passed open app';result.finalBusiness=afterBot;save();console.log('CASE_B003_OPEN_E_PASSED');
 }
}catch(e){result.failure={stage:currentStage,name:e?.name??'Error',message:String(e?.message??'failure').split('\n')[0].replace(/dev107-private-local-fixture-[a-f0-9]{48}/g,'[local test sentinel]').slice(0,400)};save();if(app&&target)try{result.failureShot=await shot('failure');}catch{}save();}
finally{
 if(app){let normal=null,requestError=null;const pid=app.processId;
  try{await guard();const quit="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+"||process.execPath!=="+JSON.stringify(exe)+")throw Error('Not own App');setTimeout(()=>E.app.quit(),50);return true})()";new Function('return '+quit);await app.mainEvaluate(quit,{label:'private-normal-quit',synchronous:true});}catch(e){requestError=String(e?.name??'quit error');}
  try{normal=await app.waitForExit(45000);}catch(e){requestError=requestError??String(e?.name??'wait exit error');}
  result.exit={pid,normal,requestError,rendererErrorCount:app.rendererErrors.length,logDigest:sha(app.logs()),rawLogRetained:false};await app.close();result.exit.pidAfter=ps(pid);save();}
 if(existsSync(db)&&result.exit?.normal?.code===0&&!result.exit.pidAfter){try{
  assert(!existsSync(db+'-wal')&&!existsSync(db+'-shm'),'physical sqlite closed');const closed=snapshot(true);result.closedStartupInfra=infraRows(true);assert(result.closedStartupInfra.leases.every(x=>x.state==='released'),'all actual startup/UI leases released on own normal close');assert(result.closedStartupInfra.operations.every(x=>x.state==='committed'),'startup infrastructure operations committed');zeroExecution(closed);result.closedBusiness=closed;result.officialAfterHash=digest(officialRows(true));if(originalOfficial)assert.equal(result.officialAfterHash,digest(originalOfficial));if(result.finalBusiness)eq(closed,result.finalBusiness,'closed confirms final exact business state');
  if(result.caseStatus.B010.startsWith('actual E passed')){const rows=sql("SELECT id,project_id,group_id FROM bot_teams WHERE id='"+team2.id+"'",true);assert(rows.length===1&&rows[0].project_id===p2.id&&rows[0].group_id===team2.groupId);result.caseStatus.B010='actual E passed closed App';}
  if(result.savedCopy){const rows=sql("SELECT t.id,t.origin_json,r.id revisionId,r.digest,json_extract(r.config_json,'$.name') name FROM bot_templates t JOIN bot_template_revisions r ON r.id=t.current_revision_id WHERE t.id='"+result.savedCopy.id+"'",true);assert(rows.length===1&&rows[0].revisionId===result.savedCopy.revisionId&&rows[0].name===result.savedCopy.name&&rows[0].digest===result.savedCopy.configDigest);eq(JSON.parse(rows[0].origin_json),result.savedCopy.origin,'closed exact copy/draft source');if(result.caseStatus.B003.startsWith('actual E passed'))result.caseStatus.B003='actual E passed closed App';}
 }catch(e){result.closedFailure=String(e?.message??'closed failure').split('\n')[0].slice(0,250);}}
 result.finishedAt=new Date().toISOString();save();
}
console.log(JSON.stringify({caseStatus:result.caseStatus,failure:result.failure,exit:result.exit,closedFailure:result.closedFailure,completedNative:result.nativeSteps.filter(x=>x.completed).length}));
if(result.failure||result.closedFailure||result.exit?.normal?.code!==0||result.exit?.pidAfter!==null||result.exit?.rendererErrorCount!==0||(keyboardPreflight?!result.keyboardPreflightCompleted||!result.closedBusiness||Object.values(result.caseStatus).some(s=>s!=='not-executed'):Object.values(result.caseStatus).some(s=>s!=='actual E passed closed App')))process.exitCode=1;
