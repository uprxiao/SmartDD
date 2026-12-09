// DEV35 local isolated real packaged App only. Pure background CDP. No
// external provider calls, no native dropdown/dialog/focus or system input.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,mkdirSync,realpathSync,statSync,lstatSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert(root==='/private/tmp/willyou-dev35-cdp-prep-1FXtPv');
const common='/private/tmp/willyou-bot-development.g3HVpS',source=join(common,'DEV35-source'),manifest=join(common,'DEV35-source-manifest.json'),appPath=join(common,'DEV35-release/mac-arm64/WillYou.app'),exe=join(appPath,'Contents/MacOS/WillYou'),asar=join(appPath,'Contents/Resources/app.asar'),harness=join(source,'scripts/lib/electron-harness.mjs');
const pkg={source,manifest,manifestSha256:'dfa0cf923c74625535b3c07d15d7293d1c252554fa1e0b1f8729a9ef997aeb1c',appPath,asarSha256:'ffcdfe2b9306bb775372fd55c3970693901dabbd8a01d00826dbfad15d7ac176',executableSha256:'ec6126a34134812c2ba24d4c0d3f09480e77c832d73d415fd9e14b8f92a69524',harnessSha256:'4038a1063125c5c906b3da66780cb7d60494d3d5122c968c9e942caba7b3df69'};
const sha=v=>createHash('sha256').update(v).digest('hex'),hash=p=>sha(readFileSync(p));
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,sorted(x)])):v;
const digest=v=>sha(JSON.stringify(sorted(v)));
const mode=process.argv[3],resumeProfile=process.env.WY_DEV35_PROFILE_RESUME==='2';
if(process.argv.length===2||process.argv[2]==='--plan'){console.log(JSON.stringify({executed:false,modes:['profile-memory','profile-negative','team','quality','quality-blocked'],scope:'B006/B050/B051/B016/B039/B040 actual bounded local E substeps only',package:pkg},null,2));process.exit(0);}
assert.equal(process.argv[2],'--execute');assert(['profile-memory','profile-negative','team','quality','quality-blocked'].includes(mode));assert.equal(process.env.WY_DEV35_LOCAL_CDP_APPROVED,'DEV35-'+mode+'-actual');
assert(!Object.keys(process.env).some(k=>/(?:API[_-]?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|^ANTHROPIC_|^OPENAI_|^CLAUDECODE|^CLAUDE_CODE_|^GEMINI_|^ELECTRON_RUN_AS_NODE$|^ELECTRON_RENDERER_URL$|^NODE_OPTIONS$)/i.test(k)),'Clean env -i with no real secret');
for(const [p,expected] of [[manifest,pkg.manifestSha256],[asar,pkg.asarSha256],[exe,pkg.executableSha256],[harness,pkg.harnessSha256]]){assert.equal(realpathSync(p),p);assert.equal(hash(p),expected);}
const sourceContract=JSON.parse(readFileSync(join(root,'source-contract.json'),'utf8'));for(const p of sourceContract.paths)assert.equal(hash(join(source,p.path)),p.sha256,'Exact reviewed frozen UI/source contract');
const old='/private/tmp/willyou-b003-b010-prep-fr11O2',oldRun=join(old,'run'),base=mode.startsWith('profile-')?oldRun:join(root,'run-'+mode);
let f,home,data,fixtureSource;
if(mode.startsWith('profile-')){
 assert.equal(hash(join(oldRun,'fixture.json')),'e8fab6cf2add42e71949449fc593c77f7cdab360e483de476f8bd603afb037a2');
 assert.equal(hash(join(oldRun,'setup-result.json')),'0ad30013ae8f6f46a3c5e1a6b436fd80b7e9a5ff1712c9733b95eb5c88ac5b37');
 assert.equal(hash(join(oldRun,'closed-business-readback.json')),'45fcc25f283ecb393cb3de4488a3b2cfdfe3f50ddd9011b13c9f7a0b21351a61');
 const a=JSON.parse(readFileSync(join(oldRun,'setup-result.json'),'utf8')),close=JSON.parse(readFileSync(join(oldRun,'bridge-closed.json'),'utf8')),original=JSON.parse(readFileSync(join(oldRun,'fixture.json'),'utf8'));
 assert(a.appReleased&&a.publicStorageRestored&&close.listenerClosed&&close.inFlight===0&&close.draftOutbound===0);
 f={...original,actualSetup:a.steps[1].actual,teamFixture:a.steps[0].actual};data=original.userData;home=original.home;
 fixtureSource={path:join(oldRun,'setup-result.json'),sha256:hash(join(oldRun,'setup-result.json')),physical:'Original owned independent DEV34 fixture, explicitly re-authorised for DEV35 local-only profile/config/memory; never daily or current Work'};
}else{f=JSON.parse(readFileSync(join(base,'fixture.json'),'utf8'));assert.equal(f.schema,1);assert(f.privateOnly&&f.noRealNative&&f.noProvider&&f.allNativeRowsTerminal);data=f.userData;home=f.home;fixtureSource={path:join(base,'fixture.json'),sha256:hash(join(base,'fixture.json')),physical:'new independent local production fixture with explicitly controlled Native/evidence preconditions'};}
const inside=(p,b=base)=>{assert(p.startsWith(b+'/')&&realpathSync(p)===p&&!lstatSync(p).isSymbolicLink());return p;};
inside(data);inside(home);const db=inside(join(data,'smartdd.db'));
const identity=p=>{const s=statSync(p,{bigint:true});return {dev:String(s.dev),ino:String(s.ino)};};
assert.deepEqual(identity(data),f.dataIdentity);assert.deepEqual(identity(db),f.dbIdentity);
const out=join(root,'actual-'+mode);mkdirSync(out,{mode:0o700});const saveJSON=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n',{mode:0o600});
const result={schema:1,mode,scope:'Background CDP actual packaged App; no system or native select input, no model/provider, no ordinary task execution; exact synthetic local fixtures declared separately',startedAt:new Date().toISOString(),package:pkg,fixtureSource,physical:{home,data,dbIdentity:f.dbIdentity,dataIdentity:f.dataIdentity},steps:[],input:[],launches:[],exits:[],state:'prepared',driverSHA:hash(fileURLToPath(import.meta.url))};
const save=()=>saveJSON(join(out,'result.json'),result);save();
const {openElectron,pause}=await import(pathToFileURL(harness).href);
let app,target,os,publicSeam=false,phase='preflight',prepared,releaseError;
const errorSafe=e=>String(e?.message??e).replace(/(?:Bearer|api-key|x-api-key)\s*[:=]?\s*[^\s,;]+/gi,'[redacted]').slice(0,2400);
const q=s=>"'"+String(s).replaceAll("'","''")+"'";
const sql=statement=>{
 assert.deepEqual(identity(db),f.dbIdentity);
 if(!app&&existsSync(db+'-wal'))assert.equal(statSync(db+'-wal').size,0);
 const args=app?['-readonly','-json','-cmd','.timeout 3000',db,statement]:['-json','file:'+db+'?mode=ro&immutable=1',statement];
 const text=execFileSync('/usr/bin/sqlite3',args,{encoding:'utf8',timeout:12000,maxBuffer:20*1024*1024}).trim();return text?JSON.parse(text):[];
};
const counts=()=>Object.fromEntries(['projects','bot_templates','bot_template_revisions','bot_teams','bot_instances','bot_instance_revisions','bot_rule_revisions','bot_memories','bot_memory_revisions','bot_memory_proposals','bot_works','bot_work_runs','bot_launch_preparations','bot_execution_attempts','bot_review_receipts','bot_work_decisions','bot_native_profile_probes','tasks','agent_tasks','agent_turns','capability_runs','app_secrets','capability_resource_leases'].map(t=>[t,sql("SELECT count(*) n FROM "+t)[0].n]));
const runtimeCounts=()=>{const c=counts();return Object.fromEntries(['bot_work_runs','bot_execution_attempts','bot_native_profile_probes','tasks','agent_tasks','agent_turns','capability_runs','app_secrets'].map(k=>[k,c[k]]).concat([['activeResourceLeases',sql('SELECT count(*) n FROM capability_resource_leases WHERE ended_at IS NULL')[0].n]]));};
const readCols=(t,cols,w='')=>sql('SELECT '+cols+' FROM '+t+(w?' WHERE '+w:'')+' ORDER BY rowid');
async function guard(){assert(app&&target);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),os);assert.deepEqual(identity(db),f.dbIdentity);}
const exp=(fn,...args)=>{const e='('+fn.toString()+')('+args.map(x=>JSON.stringify(x)).join(',')+')';new Function('return '+e);return e;};
async function obs(fn,...args){await guard();return app.evaluate(exp(fn,...args));}
async function until(fn,accept,label,max=12000){const end=Date.now()+max;let v;while(Date.now()<end){await guard();v=await fn();if(accept(v))return v;await pause(130);}throw Error('Actual outcome timed out: '+label+'; no input replay');}
const by=(selector,text,extra={})=>({selector,...(text===undefined?{}:{text}),...extra});
const btn=(text,scope='')=>by(scope+' button',text),tab=(text,scope='')=>by(scope+' button[role=tab]',text),field=(label,tag='input',scope='')=>({selector:scope+' label '+tag,label});
function loc(s){
 const text=e=>(e.textContent??'').trim();let els=[...document.querySelectorAll(s.selector)];
 if(s.text!==undefined)els=els.filter(e=>s.prefix?text(e).startsWith(s.text):text(e)===s.text);
 if(s.label!==undefined)els=els.filter(e=>(e.closest('label')?.querySelector(':scope > span')?.textContent??'').trim()===s.label);
 if(s.child)els=els.filter(e=>e.querySelector(s.child.selector)&&text(e.querySelector(s.child.selector))===s.child.text);
 if(s.ancestor)els=els.filter(e=>{const a=e.closest(s.ancestor.selector);return a&&a.querySelector(s.ancestor.child)&&text(a.querySelector(s.ancestor.child))===s.ancestor.text;});
 els=els.filter(e=>e.getClientRects().length&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0);
 if(els.length!==1&&s.index===undefined)return {found:false,count:els.length};const e=els[s.index??0];if(!e)return {found:false,count:els.length};
 const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);let vis=getComputedStyle(e).visibility==='visible';
 for(let p=e;p&&vis;p=p.parentElement)vis=Number(getComputedStyle(p).opacity)>0;
 const base={found:true,value:e.value,text:text(e),disabled:e.matches(':disabled'),tag:e.tagName,checked:e.checked??e.querySelector('input[type=checkbox]')?.checked,active:document.activeElement===e};
 if(vis&&x>=0&&y>=0&&x<innerWidth&&y<innerHeight&&h&&(h===e||e.contains(h)))return {...base,clickable:!base.disabled,x,y};
 let sc=e.parentElement;while(sc){if(/auto|scroll/.test(getComputedStyle(sc).overflowY)&&sc.scrollHeight>sc.clientHeight+1)break;sc=sc.parentElement;}sc=sc||document.scrollingElement;
 if(!sc)return {...base,clickable:false};const b=sc.getBoundingClientRect(),left=Math.max(0,b.left),right=Math.min(innerWidth,b.right),top=Math.max(0,b.top),bottom=Math.min(innerHeight,b.bottom);
 return {...base,clickable:false,scroll:{x:(left+right)/2,y:(top+bottom)/2,delta:y<top?-Math.min(500,Math.max(100,top-y+60)):y>bottom?Math.min(500,Math.max(100,y-bottom+60)):0}};
}
async function wait(s,max=12000){return until(()=>obs(loc,s),v=>v.found,'unique actual control '+JSON.stringify(s),max);}
// Actual scroll animation in the second original attempt moved the button
// 100 CSS px after the earlier sample. Stronger evidence: geometry & hit
// target must stay stable ≥400ms, and be rechecked immediately after hover.
async function reveal(s){const end=Date.now()+16000;let v,last=null,stableSince=0;
 while(Date.now()<end){
  v=await obs(loc,s);
  if(v.clickable){
   if(last?.clickable&&Math.abs(v.x-last.x)<1&&Math.abs(v.y-last.y)<1){if(!stableSince)stableSince=Date.now();if(Date.now()-stableSince>=400)return v;}
   else stableSince=0;
   last=v;await pause(160);continue;
  }
  last=null;stableSince=0;
  if(v.scroll?.delta&&v.scroll.x>0&&v.scroll.y>0){await guard();result.lastInputAttempt={phase,spec:s,event:'mouseWheel',scroll:v.scroll,at:new Date().toISOString()};save();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:v.scroll.x,y:v.scroll.y,deltaX:0,deltaY:v.scroll.delta});await pause(550);}
  else await pause(160);
 }
 throw Error('Actual stable control not interactable: '+JSON.stringify(s)+' last='+JSON.stringify(v));
}
async function click(s){
 const before=await reveal(s);assert.notEqual(before.tag,'SELECT','Native select never clicked');
 await guard();result.lastInputAttempt={phase,spec:s,event:'mouseMoved',coordinates:{x:before.x,y:before.y},at:new Date().toISOString()};save();
 await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:before.x,y:before.y});
 const current=await reveal(s);assert(current.clickable&&Math.abs(current.x-before.x)<3&&Math.abs(current.y-before.y)<3,'Actual geometry changed after hover; stop without pressing');
 for(const type of ['mousePressed','mouseReleased']){await guard();result.lastInputAttempt={phase,spec:s,event:type,coordinates:{x:current.x,y:current.y},at:new Date().toISOString()};save();await app.cdp('Input.dispatchMouseEvent',{type,x:current.x,y:current.y,button:'left',clickCount:1});}
 result.input.push({phase,kind:'real-cdp-click',spec:s,x:current.x,y:current.y,stableGeometry:true});save();
}
async function input(s,v){await click(s);const sel=()=>obs(x=>{const e=document.activeElement;return {matches:!!e&&e.matches(x.selector)&&(x.label===undefined||(e.closest('label')?.querySelector(':scope > span')?.textContent??'').trim()===x.label),len:e?.value?.length,start:e?.selectionStart,end:e?.selectionEnd};},s);
 assert((await sel()).matches);const k={key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,modifiers:4};await guard();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',...k,commands:['selectAll']});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',...k});
 let a=await sel();assert(a.matches&&a.start===0&&a.end===a.len,'Actual input selection failed; do not use DOM');await guard();if(v===''){await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});}else await app.cdp('Input.insertText',{text:v});assert.equal((await obs(loc,s)).value,v);
 result.input.push({phase,kind:'real-cdp-text',label:s.label,sha256:sha(v),bytes:Buffer.byteLength(v)});save();}
async function text(t,max=12000){return until(()=>obs(x=>document.body.innerText.includes(x),t),Boolean,t,max);}
async function shot(n){await guard();await app.screenshot(join(out,n+'.png'));}
async function read(name,...args){await guard();assert(/^(?:agents\.(?:list|providers)|botConfig\.(?:templates|template|templateHistory)|capabilities\.managedList|botNativeProfile\.status|botTeams\.(?:team|list)|botMemory\.(?:list|history|proposals)|botWorks\.(?:get|list|launchHistory|frozenMembers)|botPlans\.(?:current|nodes)|botExecution\.(?:executionFaults|artifacts|artifactQuality|artifactHistory|attempts|attempt|attemptArtifacts|deliveryReadiness|gates|attemptOutcomes))$/.test(name),'Only declared read RPC observers');return app.invoke(name,...args);}
async function fixtureMutation(name,arg){assert.equal(phase,'non-acceptance-fixture');assert(['botConfig.createTemplate','botMemory.create'].includes(name));await guard();return app.invoke(name,arg);}
async function step(n,fn){phase=n;const s={phase:n,state:'running',at:new Date().toISOString()};result.steps.push(s);save();try{s.actual=await fn();s.state='observed-pass';}catch(e){s.state='observed-fail-or-blocked';s.error=errorSafe(e);try{await shot('failure-'+n);}catch{}result.failures=(result.failures??[]).concat({phase:n,error:s.error});}s.finishedAt=new Date().toISOString();save();return s.state==='observed-pass';}
async function boot(label){
 assert.deepEqual(identity(db),f.dbIdentity);
 const env={HOME:home,SMARTDD_CLI_HOME:home,SMARTDD_USER_DATA:data,TMPDIR:join(root,'tmp'),XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(root,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',no_proxy:'localhost,127.0.0.1'};
 for(const p of [join(root,'tmp'),join(root,'cache')])if(!existsSync(p))mkdirSync(p,{mode:0o700});
 app=await openElectron({userData:data,executable:exe,cwd:source,inspectMain:true,env});
 const i=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exe:process.execPath,data:E.app.getPath('userData'),home:process.env.HOME,packaged:E.app.isPackaged}})()",{label:'owned-dev35-identity',synchronous:true});
 assert(i.pid===app.processId&&i.exe===exe&&i.data===data&&i.home===home&&i.packaged);target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(new URL(target.url).pathname,asar+'/out/renderer/index.html');os=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();
 const r={label,identity:i,target,os};result.launches.push(r);save();
 // Only the previously approved public sentinel, never a real key/other ciphertext.
 if(mode.startsWith('profile-')){
   const token='wy-public-synthetic-b003-b010-draft',cipher='WY-B003-B010-DRAFT-PUBLIC-CIPHER-ONLY-v1';
   const e="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+"||process.env.HOME!=="+JSON.stringify(home)+")throw Error('Wrong owned fixture');const S=E.safeStorage,o=[S.isEncryptionAvailable,S.encryptString,S.decryptString],t="+JSON.stringify(token)+",m=Buffer.from("+JSON.stringify(cipher)+");S.isEncryptionAvailable=()=>true;S.encryptString=v=>{if(v!==t)throw Error('Only public original sentinel');return Buffer.from(m)};S.decryptString=v=>{if(!Buffer.isBuffer(v)||!v.equals(m))throw Error('Only exact public original bytes');return t};globalThis.__wyDev35Restore=()=>{[S.isEncryptionAvailable,S.encryptString,S.decryptString]=o;delete globalThis.__wyDev35Restore;return true};let rejected=false;try{S.decryptString(Buffer.from('not-original-public-data'))}catch{rejected=true}return {roundTrip:S.decryptString(S.encryptString(t))===t,rejected}})()";
   new Function('return '+e);const receipt=await app.mainEvaluate(e,{label:'exact-public-original-test-storage',synchronous:true});publicSeam=true;assert(receipt.roundTrip&&receipt.rejected);r.publicStorage={...receipt,boundary:'Exact original public sentinel fixture only; no real key nor systemKeychain qualification'};save();
 }
}
async function quit(label){
 if(!app)return;const a=app,pid=a.processId,r={label,pid,normalRequested:false};
 try{await guard();if(publicSeam){assert.equal(await a.mainEvaluate("(()=>globalThis.__wyDev35Restore?.()===true)()",{label:'restore-public-fixture',synchronous:true}),true);r.publicStorageRestored=true;publicSeam=false;}
  const e="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Wrong App');setTimeout(()=>E.app.quit(),50);return true})()";new Function('return '+e);await a.mainEvaluate(e,{label:'own-dev35-normal-quit',synchronous:true});r.normalRequested=true;r.exit=await a.waitForExit(45000);
 }catch(e){r.error=errorSafe(e);}
 const l=a.logs();r.logHash={sha256:sha(l),bytes:Buffer.byteLength(l),rawRetained:false};r.rendererErrors=a.rendererErrors.map(errorSafe);
 await a.close();app=null;target=null;os=null;try{r.pidAfter=execFileSync('/bin/ps',['-p',String(pid),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();}catch{r.pidAfter='absent';}
 r.cleanNormalExit=r.normalRequested&&r.exit?.code===0&&r.exit?.signal===null&&r.pidAfter==='absent'&&!publicSeam;result.exits.push(r);save();assert(r.cleanNormalExit,'Actual private App normal exit not confirmed');
}
// The initial driver red came from hidden/scroll-dependent controls. These
// replacements use exact existing visible real UI: library search before row
// selection, and the project's direct team entry rather than hidden hover-more.
async function library(name){await click(by('[data-testid=nav-bots]'));await wait(by('[data-testid=bot-library]'));await input(by('.wy-bot-library-list input[placeholder="搜索名称、职责、方法"]'),name);await click(by('button[aria-label='+JSON.stringify(name)+']'));await until(()=>obs(t=>document.querySelector('.wy-bot-detail h2')?.textContent.trim()===t,name),Boolean,'exact selected library template '+name);}
async function group(id){await click(by('[data-testid=nav-home]'));const row='[data-testid=sidebar-project][data-project-id='+JSON.stringify(id)+']';await wait(by(row));await click(by(row+' [data-testid=sidebar-project-team]'));await wait(by('[data-testid=bot-group]'));}
async function project(id){await group(id);await click(btn('管理团队','[data-testid=bot-group]'));await wait(by('.wy-project-bots'));}
async function chooseWork(title){await click(by('.wy-bot-work-list .wy-bot-row-link',undefined,{child:{selector:'strong',text:title}}));await until(()=>obs(t=>document.querySelector('.wy-bot-work-detail h2')?.textContent.trim()===t,title),Boolean,'exact Work '+title);}
const memoryRow=t=>by('.wy-bot-memory-row',undefined,{child:{selector:'strong',text:t}});
const propBtn=(t,b)=>by('.wy-bot-proposals button',b,{ancestor:{selector:'.wy-bot-card',child:'strong',text:t}});
const cfgTab=t=>tab(t,'.wy-bot-editor');
const modelName='claude-opus-5-5',badModel='dev35-owned-unlisted-local-target',templateName='DEV35 独立真实 Profile 配置验收',policyTitle='DEV35 合成重要登记政策原件',ordinaryTitle='DEV35 合成普通建议原件';
const policyText='本轮独立合成规则：目录编号由人工确认，不授予任何外部或执行权限。',ordinaryText='本轮合成普通项目事实：仅有两个纸质条目。';
const policyV2='本轮独立合成规则 V2：目录编号和日期都由人工确认，不授予外部或执行权限。';
let profileSpec;
async function prepareProfileMemory(){
 const actual=f.actualSetup,pre=f.teamFixture,profiles=(await read('agents.list')).filter(p=>p.source==='provider'&&p.available&&p.models?.includes(modelName));assert.equal(profiles.length,1);const p=profiles[0];assert(p.id===actual.profileId&&p.providerId===actual.providerId);
 const providers=await read('agents.providers'),provider=providers.find(v=>v.id===actual.providerId),offering=provider?.models.find(m=>m.id===modelName);assert(offering?.availability.claude==='available');assert.equal(actual.productionCheck.status,'available');
 const initial=await read('botConfig.templates',{includeArchived:true});assert(!initial.some(t=>t.revision.config.name===templateName));
 const p1=pre.p1.id,teamId=pre.teamId,memberId=pre.author,scope={projectId:p1,teamId},ms={...scope,owner:{kind:'private',instanceId:memberId}},team=await read('botTeams.team',scope);assert(team.members.some(m=>m.id===memberId));assert.equal((await read('botTeams.list',{projectId:pre.p2.id,includeArchived:true})).length,0);
 const count0=runtimeCounts();
 const template=await fixtureMutation('botConfig.createTemplate',{config:{name:templateName,description:'只为配置和两个合法方法选择；不运行实际模型。',avatar:{kind:'initials',color:'#537B71'},workTypeIds:[],roleKeys:['local-config-check'],model:{kind:'profile',profileId:p.id,model:modelName,effort:'high'},skills:[],soul:'仅核对本轮合成配置。',scope:'只读当前本地配置，不执行任务。',sop:'按原版本及实际目录核对。'}});
 const policy=await fixtureMutation('botMemory.create',{...ms,clientRequestId:randomUUID(),memory:{title:policyTitle,category:'policy',markdown:policyText}}),ordinary=await fixtureMutation('botMemory.create',{...ms,clientRequestId:randomUUID(),memory:{title:ordinaryTitle,category:'project-fact',markdown:ordinaryText}});
 assert.deepEqual(runtimeCounts(),count0);
 profileSpec={p:{id:p.id,name:p.name,kind:p.kind,providerId:p.providerId,models:p.models,available:p.available},offering:{id:offering.id,availability:offering.availability,reasoning:offering.claude?.reasoningLevels},template,policy,ordinary,scope,ms,member:team.members.find(m=>m.id===memberId),p2:pre.p2.id};
 saveJSON(join(out,'actual-precondition.json'),{...profileSpec,authority:'Actual trusted RPC solely for non-accepted precondition: original prebound profile + private policy/fact source. No acceptance action via RPC, no real supplier or native. Prior real connectivity receipt reused at exact same original physical DB.'});return {profile:profileSpec.p,offering:profileSpec.offering,templateId:template.id,policyId:policy.id,ordinaryId:ordinary.id,runtime:count0};
}
async function resumeOriginalPreconditions(){
 const red=join(root,'actual-profile-memory-initial-red'),initialPath=join(red,'result.json'),originalPath=join(red,'actual-precondition.json');
 assert.equal(hash(initialPath),'3760fa4c32ff44bf62ef790e580688079a945115cdabb190fb2f637c8e47a2be');assert.equal(hash(originalPath),'f49e3b3b86f81bed3a6b0a19db451c10c0fa597722cfd7eca78bd1f2bffa5ff4');
 const secondPath=join(root,'actual-profile-memory-second-red','result.json');assert.equal(hash(secondPath),'dc84bae416dd35eb1e705eda8f47d23505fc30b2d179f6462b9c6998bdb59550');
 const second=JSON.parse(readFileSync(secondPath,'utf8'));assert(second.exits.every(e=>e.cleanNormalExit)&&second.after.bot_memory_proposals===0&&second.after.bot_template_revisions===7&&second.after.bot_teams===1);
 const r=JSON.parse(readFileSync(initialPath,'utf8'));assert(r.exits.every(e=>e.cleanNormalExit)&&r.steps.find(x=>x.phase==='non-acceptance-fixture').state==='observed-pass');
 assert(r.after.bot_template_revisions===7&&r.after.bot_memories===4&&r.after.bot_memory_proposals===0&&r.after.bot_work_runs===0);
 const o=JSON.parse(readFileSync(originalPath,'utf8'));profileSpec={p:o.p,offering:o.offering,template:o.template,policy:o.policy,ordinary:o.ordinary,scope:o.scope,ms:o.ms,member:o.member,p2:o.p2};
 const t=await read('botConfig.template',{templateId:o.template.id});assert.deepEqual(t.revision,o.template.revision);
 const memories=await read('botMemory.list',{...o.ms,includeStopped:true});assert(memories.some(x=>x.id===o.policy.id&&x.revision.id===o.policy.revision.id)&&memories.some(x=>x.id===o.ordinary.id&&x.revision.id===o.ordinary.revision.id));
 assert.equal((await read('botMemory.proposals',o.scope)).length,0);assert.equal(runtimeCounts().bot_work_runs,0);
 return {initialRed:initialPath,initialSHA:hash(initialPath),secondRed:secondPath,secondSHA:hash(secondPath),priorFixtureSHA:hash(originalPath),samePhysicalAndPreconditions:true,noRepeatedFixtureWrite:true};
}
async function B006(){
 const before=runtimeCounts(),t=profileSpec.template,p=profileSpec.p;await library(templateName);await click(cfgTab('模型与 Skills'));
 let actual=await wait(field('本机 Agent / Profile','select','.wy-bot-editor'));assert.equal(actual.value,p.id);
 const model=await wait(field('目标模型','input','.wy-bot-editor')),effort=await wait(field('目标推理档位','input','.wy-bot-editor'));assert.equal(model.value,modelName);assert.equal(effort.value,'high');
 const validStatus=await read('botNativeProfile.status',{kind:'profile',profileId:p.id,model:modelName,effort:'high'});assert.notEqual(validStatus.state,'verified','No synthetic native qualification');await text(validStatus.detail);
 const regs=(await read('capabilities.managedList')).items,methods=['grilling','how'].map(n=>regs.find(i=>i.name===n&&i.kind==='skill'&&i.managed&&i.enabled&&i.present&&i.status==='managed'&&i.botMethod?.available));assert(methods.every(Boolean)&&methods[0].id!==methods[1].id);
 const search=field('搜索已纳管方法','input','.wy-bot-editor');
 for(let k=0;k<methods.length;k++){await input(search,methods[k].name);const l=by('.wy-bot-editor .wy-bot-check-grid label',methods[k].name,{prefix:true});assert(!(await wait(l)).checked);await click(l);await text('已选方法（'+(k+1)+'）');}
 await click(btn('保存新版本','.wy-bot-editor'));const saved2=await until(()=>read('botConfig.template',{templateId:t.id}),x=>x.revision.number===2,'actual V2 two method save',20000);assert.deepEqual(saved2.revision.config.skills.map(x=>x.capabilityId).sort(),methods.map(x=>x.id).sort());
 await click(cfgTab('模型与 Skills'));await click(by('button[aria-label='+JSON.stringify('移除 '+methods[1].id)+']'));await text('已选方法（1）');await click(btn('保存新版本','.wy-bot-editor'));const saved3=await until(()=>read('botConfig.template',{templateId:t.id}),x=>x.revision.number===3,'actual V3 one method save',20000);assert.deepEqual(saved3.revision.config.skills,[{kind:'catalog',capabilityId:methods[0].id}]);
 await click(cfgTab('模型与 Skills'));await input(field('目标模型','input','.wy-bot-editor'),badModel);
 const unavailable=await read('botNativeProfile.status',{kind:'profile',profileId:p.id,model:badModel,effort:'high'});assert.equal(unavailable.state,'unavailable');await text(unavailable.detail);assert.equal((await wait(field('目标模型','input','.wy-bot-editor'))).value,badModel);
 await shot('B006-exact-unlisted-model-blocked-no-fallback');await click(btn('取消','.wy-bot-editor .wy-bot-save'));await click(cfgTab('模型与 Skills'));
 assert.equal((await wait(field('目标模型','input','.wy-bot-editor'))).value,modelName);const current=await read('botConfig.template',{templateId:t.id});assert.deepEqual(current.revision,saved3.revision);
 const hist=await read('botConfig.templateHistory',{templateId:t.id});assert.equal(hist.length,3);assert.deepEqual(runtimeCounts(),before);
 await shot('B006-V3-profile-and-method');return {profile:p,offering:profileSpec.offering,legitimateMethods:methods.map(m=>({id:m.id,name:m.name,version:m.version,sourceScope:m.sourceScope,sourceLabel:m.sourceLabel,packageDigest:m.botMethod?.packageDigest})),validNativeState:validStatus,actualV2:{id:saved2.revision.id,digest:saved2.revision.digest,skills:saved2.revision.config.skills},actualV3:{id:saved3.revision.id,digest:saved3.revision.digest,skills:saved3.revision.config.skills,model:saved3.revision.config.model},unavailable,history:hist.map(h=>({id:h.id,number:h.number,digest:h.digest})),runtime:before,boundary:'Original real available offering retained; Native execution NOT probed or claimed; only actual configuration methods/model status and no fallback'};
}
async function B050(){
 const {scope,ms,policy,ordinary,member,p2}=profileSpec,before=runtimeCounts(),proposals0=await read('botMemory.proposals',scope),team0=await read('botMemory.list',{...scope,owner:{kind:'team'},includeStopped:true});
 await project(scope.projectId);await click(tab('管理团队','.wy-project-bots'));await click(by('button[aria-label='+JSON.stringify(member.revision.config.name+' · '+member.id)+']'));await click(btn('私有记忆','.wy-bot-member-detail'));await text('本人私有资料不向其他成员默认公开');
 for(const [title,entry] of [[policyTitle,policy],[ordinaryTitle,ordinary]]){
   await click(memoryRow(title));await text('记忆 V1');await click(btn('提议共享','.wy-bot-memory-edit'));
   const a=await until(()=>read('botMemory.proposals',scope),v=>v.some(x=>x.proposal.memory_id===entry.id&&x.proposal.state==='pending'),'actual UI proposal '+title);
   assert(a.some(x=>x.proposal.memory_id===entry.id&&x.proposal.revision_id===entry.revision.id));
 }
 let pending=await read('botMemory.proposals',scope);assert.equal(pending.length,proposals0.length+2);
 const p=pending.find(x=>x.proposal.memory_id===policy.id),o=pending.find(x=>x.proposal.memory_id===ordinary.id);assert(p&&o&&p.proposal.state==='pending'&&o.proposal.state==='pending');
 await click(tab('团队记忆','.wy-project-bots'));await text('共享建议');await text(policyTitle);await text(ordinaryTitle);const unchanged=await read('botMemory.list',{...scope,owner:{kind:'team'},includeStopped:true});assert.deepEqual(unchanged,team0);
 await shot('B050-exact-pending-user-decision-before');
 await click(propBtn(ordinaryTitle,'不同意'));let r=await until(()=>read('botMemory.proposals',scope),v=>v.find(x=>x.proposal.id===o.proposal.id)?.proposal.state==='rejected','actual reject exact ordinary suggestion');assert.equal(r.find(x=>x.proposal.id===o.proposal.id).proposal.target_memory_id,null);
 await click(propBtn(policyTitle,'确认发布到团队'));r=await until(()=>read('botMemory.proposals',scope),v=>v.find(x=>x.proposal.id===p.proposal.id)?.proposal.state==='published','actual explicit user publication');
 const published=r.find(x=>x.proposal.id===p.proposal.id),teamNow=await read('botMemory.list',{...scope,owner:{kind:'team'},includeStopped:true}),entry=teamNow.find(e=>e.id===published.proposal.target_memory_id);assert(entry&&entry.revision.id===published.proposal.target_revision_id&&entry.revision.memory.markdown===policyText);
 assert.deepEqual(entry.revision.source,{kind:'shared-proposal',proposalId:p.proposal.id,memoryId:policy.id,revisionId:policy.revision.id,approval:'user'});
 assert.equal(teamNow.length,team0.length+1);assert.equal((await read('botTeams.list',{projectId:p2,includeArchived:true})).length,0);assert.deepEqual(runtimeCounts(),before);
 await click(memoryRow(policyTitle));await text('用户明确批准');await shot('B050-published-exact-original-source');await click(btn('关闭','.wy-bot-memory-edit'));
 prepared=entry;return {pendingPolicy:{proposalId:p.proposal.id,sourceVersion:p.proposal.revision_id},rejectedOrdinary:o.proposal.id,actualPublished:entry,exactUserApproval:true,otherProjectNoTeam:true,boundary:'Real user UI proposal/decision only, not a native member issuing proposal, L model approval, or B native consumption'};
}
async function B051(){
 assert(prepared);const {scope,ms,p2}=profileSpec,before=runtimeCounts(),owner={...scope,owner:{kind:'team'},includeStopped:true};await click(memoryRow(policyTitle));await text('记忆 V1');await input(field('正文（Markdown）','textarea','.wy-bot-memory-edit'),policyV2);await click(btn('保存','.wy-bot-memory-edit'));
 const v2=await until(()=>read('botMemory.list',owner),v=>v.some(e=>e.id===prepared.id&&e.revision.number===2),'actual V2 memory revision');const current=v2.find(e=>e.id===prepared.id);assert.equal(current.revision.memory.markdown,policyV2);
 await click(memoryRow(policyTitle));await click(btn('版本','.wy-bot-memory-edit'));const versions=await until(()=>obs(()=>{const sel=[...document.querySelectorAll('.wy-bot-memory-edit select')].find(e=>e.closest('label')?.querySelector('span')?.textContent.trim()==='历史修订（只读）');return sel?[...sel.options].map(o=>({value:o.value,text:o.text})):[];}),v=>v.some(o=>o.value===prepared.revision.id)&&v.some(o=>o.value===current.revision.id),'Actual V1/V2 historical options; not selecting native menu');
 await shot('B051-history-V1-V2-list');await click(btn('版本','.wy-bot-memory-edit'));await click(btn('停止使用','.wy-bot-memory-edit'));
 const stopped=await until(()=>read('botMemory.list',owner),v=>v.some(e=>e.id===prepared.id&&e.state==='stopped'),'Actual stop-use no delete');
 const h=await read('botMemory.history',{...scope,owner:{kind:'team'},memoryId:prepared.id});assert(h.some(x=>x.id===prepared.revision.id&&x.memory.markdown===policyText)&&h.some(x=>x.id===current.revision.id&&x.memory.markdown===policyV2));
 assert.equal(stopped.find(e=>e.id===prepared.id).revision.id,current.revision.id);assert.deepEqual(runtimeCounts(),before);await shot('B051-stopped-history-retained');
 return {memoryId:prepared.id,v1:prepared.revision.id,v2:current.revision.id,stopped:true,history:versions,fullReadback:h.map(x=>({id:x.id,number:x.number,digest:x.digest})),noNewRun:true,boundary:'No native old revision selection or actual future model consumption; existing prior UI & I evidence remains separate'};
}
async function profileNegativeOnly(){
 await step('B006-independent-unavailable-model-and-effort-no-write',async()=>{
  const pth=join(root,'actual-profile-memory-initial-red','actual-precondition.json');assert.equal(hash(pth),'f49e3b3b86f81bed3a6b0a19db451c10c0fa597722cfd7eca78bd1f2bffa5ff4');
  const o=JSON.parse(readFileSync(pth,'utf8')),before=runtimeCounts(),current=await read('botConfig.template',{templateId:o.template.id});
  assert.deepEqual(current.revision,o.template.revision);const providers=await read('agents.providers'),provider=providers.find(x=>x.id===o.p.providerId),offer=provider.models.find(m=>m.id===modelName);assert.equal(offer.availability.claude,'available');
  await library(templateName);await click(cfgTab('模型与 Skills'));
  const ps=field('本机 Agent / Profile','select','.wy-bot-editor'),ms=field('目标模型','input','.wy-bot-editor'),es=field('目标推理档位','input','.wy-bot-editor');
  assert.equal((await wait(ps)).value,o.p.id);assert.equal((await wait(ms)).value,modelName);assert.equal((await wait(es)).value,'high');
  const target=(model,effort)=>({kind:'profile',profileId:o.p.id,model,effort}),valid=await read('botNativeProfile.status',target(modelName,'high'));assert.notEqual(valid.state,'verified');await text(valid.detail);await shot('B006-actual-valid-offering-status-no-probe');
  await input(ms,badModel);const invalid=await read('botNativeProfile.status',target(badModel,'high'));assert.equal(invalid.state,'unavailable');await text(invalid.detail);assert.equal((await wait(ms)).value,badModel);assert.equal((await wait(ps)).value,o.p.id);await shot('B006-actual-unlisted-model-no-fallback');
  await input(ms,modelName);const invalidEffort='dev35-not-supported-effort';await input(es,invalidEffort);const wrong=await read('botNativeProfile.status',target(modelName,invalidEffort));assert.equal(wrong.state,'unavailable');await text(wrong.detail);assert.equal((await wait(es)).value,invalidEffort);await shot('B006-actual-unlisted-effort-no-downgrade');
  // No save, no actual native verification, no attempt to scroll to the
  // already-tested methods. The original V1 remains authoritative.
  assert.deepEqual((await read('botConfig.template',{templateId:o.template.id})).revision,current.revision);assert.equal((await read('botConfig.templateHistory',{templateId:o.template.id})).length,1);assert.deepEqual(runtimeCounts(),before);
  return {actualProfile:o.p,actualOffering:{id:offer.id,availability:offer.availability,reasoningLevels:offer.claude?.reasoningLevels},originalNativeStatus:valid,actualInvalidModel:invalid,actualInvalidEffort:wrong,noFallback:true,noVersionWrite:true,noRuntime:true,scope:'Independent missing negative UI status only; prior actual two methods selection/removal from DEV17, current no scroll retry'};
 });
}
async function teamCases(){
 const scope={projectId:f.P1.projectId,teamId:f.teamId},A=f.memberIds.A,A2=f.memberIds.A2,old=f.old,baseRuntime=runtimeCounts();
 const snap=()=>readCols('bot_team_execution_snapshots','id,work_run_id,team_id,execution_digest,snapshot_json,digest,created_at','id='+q(old.snapshot.id))[0];
 const before=snap();assert.deepEqual(before,old.snapshot);
 const immRun=()=>readCols('bot_work_runs','id,work_id,confirmation_id,snapshot_id,launch_receipt_id','id='+q(old.receipt.run.id))[0];
 const frozenRun=immRun(),original=await read('botTeams.team',scope);
 const m=id=>original.members.find(x=>x.id===id);
 assert(m(A).templateId===m(A2).templateId&&m(A).state==='active'&&m(A2).state==='active');
 assert.deepEqual(original.ruleRevision.rules.roleDefaults,[{roleKey:'author',instanceId:A}]);
 let disabled;
 const step1=await step('B016-real-disable-default-A-not-A2',async()=>{
   await project(scope.projectId);await click(tab('管理团队','.wy-project-bots'));await click(by('button[aria-label='+JSON.stringify(m(A).revision.config.name+' · '+A)+']'));await text(m(A).revision.config.name);
   await click(btn('停用','.wy-bot-member-detail'));disabled=await until(()=>read('botTeams.team',scope),t=>t.members.find(x=>x.id===A)?.state==='disabled','real disable exact configured default A');
   assert.equal(disabled.members.find(x=>x.id===A2).state,'active');assert.deepEqual(disabled.members.find(x=>x.id===A2).revision,m(A2).revision);
   assert.deepEqual(disabled.ruleRevision,original.ruleRevision);assert.deepEqual(disabled.ruleRevision.rules.roleDefaults,[{roleKey:'author',instanceId:A}]);
   assert(disabled.diagnostics.some(x=>x.includes('默认角色 author')&&x.includes('不可用')),'Production exact unavailable-default diagnosis');
   assert.deepEqual(await read('botConfig.template',{templateId:f.templates.A}),f.authorTemplate);assert.deepEqual(snap(),before);assert.deepEqual(immRun(),frozenRun);await shot('B016-actual-default-A-disabled');
   await click(tab('工作规则','.wy-project-bots'));
   const rule=await until(()=>obs(()=>{const e=[...document.querySelectorAll('.wy-bot-rules select')].find(x=>x.closest('label')?.querySelector('span')?.textContent.trim()==='默认候选 author');return e?{value:e.value,selected:e.options[e.selectedIndex]?.text,options:[...e.options].map(o=>({value:o.value,text:o.text}))}:null;}),v=>v&&v.value===A,'actual rule still selected original default A');
   assert.equal(rule.selected,'原默认不可用');assert(rule.options.some(x=>x.value===A2));await shot('B016-original-default-unavailable-no-fallback');
   assert.deepEqual(runtimeCounts(),baseRuntime);
   return {oldDefault:A,otherSameTemplate:A2,actualRuleControl:rule,diagnostics:disabled.diagnostics,oldFrozen:snap(),currentTeamRevision:disabled.configRevision,boundary:'Local exact state and visible rule; no actual Native execution'};
 });
 if(step1)await step('B016-future-candidate-negative-preflight',async()=>{
   const candidate=f.cases.find(c=>c.label==='D0');assert(candidate&&!candidate.old);await group(scope.projectId);await chooseWork(candidate.title);
   await text('启动前核验');const initial=await read('botWorks.launchHistory',candidate.scope);assert.equal(initial.length,0);
   const plan=await read('botPlans.current',{projectId:scope.projectId,teamId:scope.teamId,workId:candidate.workId});assert.equal(plan.candidate?.id,candidate.plan.id);
   const beforeRuntime=runtimeCounts();const prepare=btn('运行启动预检','.wy-bot-work-detail');const control=await wait(prepare);
   assert(!control.disabled,'Actual negative preflight control disabled (preserve real state rather than input workaround)');
   await click(prepare);const rows=await until(()=>read('botWorks.launchHistory',candidate.scope),v=>v.length>0,'actual single local no-provider preflight',25000);
   assert.equal(rows.length,1);const rec=rows[0];assert.equal(rec.state,'rejected');assert.equal(rec.run,null);const check=(rec.settlementChecks??rec.checks).find(c=>c.key==='goal-and-plan');
   assert(check&&check.state==='blocked');assert(/漂移|候选|不可用|配置|执行/.test(check.actual));await text(check.actual);await shot('B016-real-no-default-fallback-preflight');
   assert.deepEqual(runtimeCounts(),beforeRuntime);assert.deepEqual(snap(),before);assert.deepEqual(immRun(),frozenRun);const after=await read('botTeams.team',scope);assert.deepEqual(after.ruleRevision.rules.roleDefaults,[{roleKey:'author',instanceId:A}]);assert.equal(after.members.find(x=>x.id===A2).state,'active');
   return {candidateId:candidate.plan.id,ownerId:candidate.ownerId,receipt:{prepareId:rec.prepareId,clientRequestId:rec.clientRequestId,state:rec.state,reason:rec.receipt?.reason,check},zeroNewRun:true,ownerUnchanged:A,otherNoFallback:A2};
 });
 await step('B016-old-frozen-members-history-visible',async()=>{
   await group(scope.projectId);await chooseWork(old.work.requirement.title);await click(tab('成员','.wy-bot-work-detail'));await text('冻结');
   const frozen=await read('botWorks.frozenMembers',{...scope,workId:old.work.id,origin:old.work.origin});assert(frozen);
   const visible=await obs(()=>document.querySelector('.wy-bot-work-detail')?.innerText??'');
   assert(visible.includes(m(A).revision.config.name)&&visible.includes('冻结'));assert.deepEqual(snap(),before);assert.deepEqual(immRun(),frozenRun);await shot('B016-old-frozen-exact-members');
   return {immutableSnapshotDigest:before.digest,run:frozenRun,frozenMembersReadback:frozen,realCurrentDefaultState:disabled?.members.find(x=>x.id===A)?.state??'not-changed-this-run',boundary:'Old accepted record is a controlled qualification fixture, not a real original native work history'};
 });
}
async function qualityCases(){
 const scope=f.runScope,before=runtimeCounts(),actualBefore=counts(),nativeBefore=sql("SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL")[0].n;
 assert.equal(nativeBefore,0);assert.equal(actualBefore.app_secrets,0);
 const exactState=()=>({decisions:sql('SELECT count(*) n FROM bot_work_decisions')[0].n,attempts:sql('SELECT count(*) n FROM bot_execution_attempts')[0].n,reviews:sql('SELECT count(*) n FROM bot_review_receipts')[0].n,actualResults:sql('SELECT count(*) n FROM bot_actual_results')[0].n});
 const state0=exactState();
 if(mode==='quality'){
   assert(f.fixtureLabel==='four');
   await step('B039-real-four-FAIL-view-and-bounded-control',async()=>{
     await group(scope.projectId);await chooseWork(f.title);
     const faults=await read('botExecution.executionFaults',scope),fault=faults.find(x=>x.id===f.evidence.fault.id);
     assert(fault&&fault.active&&fault.failures===4&&fault.recoveryState==='awaiting-user'&&fault.receiptId===f.evidence.fault.receiptId);
     await text('已连续 4 轮明确 FAIL');await text('需要你决定');await text(fault.receiptId);await shot('B039-real-four-fail-fault-receipt');
     await click(btn('工作信息','.wy-bot-work-detail'));
     const why=field('控制原因（真实宿主决策）','input','.wy-bot-work-detail');await input(why,'只读验收：普通继续不能绕过四次明确FAIL。');
     const cont=await wait(btn('继续','.wy-bot-work-detail'));assert(cont.disabled,'Ordinary Continue must remain disabled despite explicit reason at four-FAIL fault');
     await shot('B039-ordinary-continue-disabled');
     await click(btn('授权一次有界返工','.wy-bot-work-detail'));await text('不重置计数、改变需求或跳过质量门');
     assert((await wait(btn('确认本次有界授权','.wy-bot-work-detail'))).disabled);
     await input(field('明确处置原因','input','.wy-bot-work-detail'),'仅原作者一次有界校正；原独立复核仍必要。');
     assert(!(await wait(btn('确认本次有界授权','.wy-bot-work-detail'))).disabled);
     await shot('B039-bounded-user-confirmation-not-submitted');
     // No positive runtime authorization/launch in a synthetic precondition.
     await click(btn('返回','.wy-bot-work-detail'));await text('授权一次有界返工');
     assert.deepEqual(exactState(),state0);assert.deepEqual(runtimeCounts(),before);
     const persisted=await read('botExecution.executionFaults',scope);assert(persisted.some(x=>x.id===fault.id&&x.failures===4&&x.recoveryState==='awaiting-user'));
     return {fault,ordinaryContinueActualDisabled:true,boundedFormActualVisible:true,explicitBoundedConfirmationEnabledAfterReason:true,cancelledWithoutNewDecision:true,rounds:f.evidence.rounds,boundary:'Actual UI from actual four persisted controlled review receipts; not real Native; no positive authority submitted'};
   });
   await step('B039-current-V4-and-prior-receipt-history',async()=>{
     await group(scope.projectId);await chooseWork(f.title);await click(tab('成果','.wy-bot-work-detail'));await text('当前成果与交付质量判决');await text('不得交付');
     await click(by('.wy-bot-work-pane .wy-bot-row-link',undefined,{child:{selector:'strong',text:'out · document'}}));
     const versions=await until(()=>obs(()=>[...document.querySelectorAll('.wy-bot-work-pane select')].filter(e=>e.closest('label')?.querySelector('span')?.textContent.trim()==='精确成果版本').flatMap(e=>[{value:e.value,options:[...e.options].map(o=>({value:o.value,text:o.text}))}])),v=>v.some(a=>a.options.length===4),'real four exact history entries');
     const selected=versions.find(v=>v.options.length===4),rounds=f.evidence.rounds;assert.equal(selected.value,rounds[3].targetVersion.versionId);assert.deepEqual(selected.options.map(o=>o.value).sort(),rounds.map(r=>r.targetVersion.versionId).sort());
     const history=await read('botExecution.artifactHistory',{scope,artifactId:f.evidence.artifactId});assert(history.length===4&&history.find(v=>v.ref.versionId===selected.value)?.current===true);
     const current=await read('botExecution.artifactQuality',{scope,ref:rounds[3].targetVersion});assert.notEqual(current.state,'PASS');
     await shot('B039-current-V4-exact-prior-version-options');
     assert.deepEqual(exactState(),state0);assert.deepEqual(runtimeCounts(),before);
     return {actualSelectedCurrentV4:selected,history:history.map(h=>({ref:h.ref,current:h.current})),actualCurrentGateState:current.state,oldOptionsReadOnly:true,noNativeSelectInput:true,noNewAttempt:true};
   });
 }else{
   assert(f.fixtureLabel==='blocked');
   await step('B040-actual-BLOCKED-gate-vs-business-FAIL',async()=>{
     await group(scope.projectId);await chooseWork(f.title);await click(tab('成果','.wy-bot-work-detail'));await text('当前成果与交付质量判决');await text('不得交付');
     await click(by('.wy-bot-work-pane .wy-bot-row-link',undefined,{child:{selector:'strong',text:'out · document'}}));
     const state=await read('botExecution.artifactQuality',{scope,ref:f.evidence.target});
     assert.equal(state.state,'BLOCKED','Current production quality state is blocked, not a clear business failure/pass');
     const visible=await until(()=>obs(()=>{const section=document.querySelector('.wy-bot-work-pane');return section?{status:[...section.querySelectorAll('[data-state]')].map(e=>({state:e.getAttribute('data-state'),label:e.textContent.trim()})),text:section.innerText}:null;}),v=>v&&v.status.some(x=>x.state==='BLOCKED'),'Actual UI blocked without invented pass');
     assert(!visible.text.includes('已连续 4 轮明确 FAIL'));const faults=await read('botExecution.executionFaults',scope);assert(!faults.some(x=>x.active));
     const original=sql("SELECT id,state,attempt_id,task_id,actual_attempt_id,result_revision,proof_digest FROM bot_actual_results WHERE id="+q(f.evidence.unknownResultId));assert(original.length===1&&original[0].state==='unknown');
     await shot('B040-actual-blocked-quality-and-no-fault');assert.deepEqual(exactState(),state0);assert.deepEqual(runtimeCounts(),before);
     return {actualGateState:state.state,gateReason:state.reason,renderedStates:visible.status,actualUnknownResult:original[0],unknownResultKey:f.evidence.unknownResultKey,noClearFailOrFault:!faults.some(x=>x.active),boundary:'Controlled source history; actual producer and unknown result ledger, no live provider, no safe transient retry/actual fourth PASS or user continuation attempted.'};
   });
   await step('B040-observe-original-unknown-result-visibility',async()=>{
      await group(scope.projectId);await chooseWork(f.title);await click(tab('任务','.wy-bot-work-detail'));await text('任务');
      const visible=await obs(()=>({text:document.querySelector('.wy-bot-work-pane')?.innerText??document.querySelector('.wy-bot-work-detail')?.innerText??'',buttons:[...document.querySelectorAll('.wy-bot-work-pane button')].map(b=>({text:b.textContent.trim(),aria:b.getAttribute('aria-label')}))}));
      await shot('B040-unknown-result-current-task-view');
      assert.deepEqual(exactState(),state0);assert.deepEqual(runtimeCounts(),before);
      return {unknownVisibleInCurrentTaskView:visible.text.includes(f.evidence.unknownResultId)||visible.text.includes('待核原回执')||visible.text.includes('原回执待核'),actualVisibleExcerpt:visible.text.slice(0,2000),remaining:'Result-specific historical drilldown not claimed; original unknown receipt retained, no UI attempt to reissue. Full actual provider unknown and retry missing.'};
   });
 }
}
try{
 result.before=counts();save();await boot('initial-private-app');
 if(mode==='profile-memory'){
   const ready=resumeProfile?await step('reuse-original-precondition-no-write',resumeOriginalPreconditions):await step('non-acceptance-fixture',prepareProfileMemory);
   if(ready){await step('B006-actual-profile-methods-and-invalid-target',B006);const m=await step('B050-actual-user-exact-policy-publication',B050);if(m)await step('B051-stopped-version-and-history',B051);}
 }else if(mode==='profile-negative')await profileNegativeOnly();else if(mode==='team')await teamCases();else await qualityCases();
 result.after=counts();await quit('first-normal-exit');
 if(mode==='profile-memory'&&profileSpec){
   await boot('same-original-physical-restart');await step('restart-local-readback',async()=>{const t=await read('botConfig.template',{templateId:profileSpec.template.id}),team=await read('botMemory.list',{...profileSpec.scope,owner:{kind:'team'},includeStopped:true});await library(templateName);await click(cfgTab('模型与 Skills'));assert.equal((await wait(field('本机 Agent / Profile','select','.wy-bot-editor'))).value,profileSpec.p.id);await shot('restart-actual-model-config');return {templateId:t.id,version:t.revision.number,skills:t.revision.config.skills,memoryState:prepared?team.find(e=>e.id===prepared.id)?.state:null,physicalDb:identity(db)};});await quit('restart-normal-exit');
 }
 result.state=result.failures?.length?'partial-red-or-blocked':'observed-local-substeps-pass';
}catch(e){result.failure={phase,error:errorSafe(e)};result.state='observed-fail-or-blocked';if(app)try{await shot('failure-final');}catch{}if(app)try{await quit('failure-normal-exit');}catch(err){releaseError=errorSafe(err);}process.exitCode=1;}
finally{result.finishedAt=new Date().toISOString();result.releaseError=releaseError;save();console.log(JSON.stringify({state:result.state,steps:result.steps.map(s=>({phase:s.phase,state:s.state,error:s.error})),failure:result.failure,exits:result.exits.map(r=>({pid:r.pid,cleanNormalExit:r.cleanNormalExit})),output:out}));if(result.failures?.length)process.exitCode=1;}
