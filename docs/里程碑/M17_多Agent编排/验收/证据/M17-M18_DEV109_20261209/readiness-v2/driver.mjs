import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,realpathSync,existsSync,statSync,lstatSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=realpathSync(dirname(fileURLToPath(import.meta.url)));
const base=readFileSync('/private/tmp/willyou-bot-development-current-root','utf8').trim();
assert(/^\/private\/tmp\/willyou-dev109-keychain-ready\.[A-Za-z0-9]+$/.test(root),'Only new DEV109 readiness roots');
const source=join(base,'DEV108-source'),manifest=join(base,'DEV108-source-manifest.json'),appPath=join(base,'DEV108-release/mac-arm64/WillYou.app'),asar=join(appPath,'Contents/Resources/app.asar'),exe=join(appPath,'Contents/MacOS/WillYou'),harness=join(source,'scripts/lib/electron-harness.mjs'),data=join(root,'userData'),home=join(root,'home'),db=join(data,'smartdd.db'),out=join(root,'actual');
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(hash(manifest),'4aa1581e67dc92b8491004bad20acf64ba0f938147a99e05738fb316ce09bf5d');
assert.equal(hash(asar),'e5a866a38c4ecde634253a9e44f4f79551b511a378dd5715c545e91490277140');
assert.equal(hash(exe),'7ce90ea66bf89d7dc179cb59ffd205c85a35abcbd045926bc5e5537b5384cb09');
for(const p of [data,home,join(root,'tmp')])assert(realpathSync(p)===p&&p.startsWith(root+'/')&&!lstatSync(p).isSymbolicLink()&&(lstatSync(p).mode&0o077)===0);
assert(!existsSync(db)&&!existsSync(out),'Never reuse an earlier readiness or approval root');
if(process.argv[2]==='--plan'){console.log(JSON.stringify({source,manifest:hash(manifest),asar:hash(asar),exe:hash(exe),home,data,noProviderCredential:true,saveKeyAllowed:false,onlyFreshReadiness:true}));process.exit(0);}
assert(process.argv[2]==='--prepare-only'&&process.env.WY_DEV109_KEYCHAIN_READY==='no-save-no-authorization-only');
for(const k of Object.keys(process.env))if(!['PATH','LANG','LC_ALL','TZ','TMPDIR'].includes(k))delete process.env[k];
mkdirSync(out,{mode:0o700});for(const p of ['config','data','cache','tmp'])mkdirSync(join(home,p),{mode:0o700,recursive:true});
const result={schema:1,kind:'DEV109 current packaged isolated settings readiness; no key save or native permission action',sourceManifest:hash(manifest),asarSha256:hash(asar),exeSha256:hash(exe),controlledFixture:true,steps:[],inputs:[],startedAt:new Date().toISOString(),saveKeyDispatched:false,modelRequestsDispatched:0};
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});save();
const {openElectron,pause}=await import(pathToFileURL(harness).href);let app,target,owner,renderer,identity;
const ps=pid=>{try{return execFileSync('/bin/ps',['-p',String(pid),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();}catch{return null;}};const fileId=p=>{const s=statSync(p,{bigint:true});return {dev:String(s.dev),ino:String(s.ino)};};
const expr=(f,...a)=>{const s='('+f.toString()+')('+a.map(v=>JSON.stringify(v)).join(',')+')';new Function('return '+s);return s;};
async function guard(){assert(app&&target&&owner&&identity);assert.equal(ps(app.processId),owner);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,renderer);assert.equal(await app.evaluate('location.href'),renderer);assert.deepEqual(fileId(data),identity);}
async function obs(f,...a){await guard();return app.evaluate(expr(f,...a));}
function locate(s){let nodes=[...document.querySelectorAll(s.selector)].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0);if(s.text!==undefined)nodes=nodes.filter(e=>e.textContent.trim()===s.text);if(nodes.length!==1)return {found:false,count:nodes.length};const e=nodes[0],r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);let sc=e.parentElement;while(sc&&(!/auto|scroll/.test(getComputedStyle(sc).overflowY)||sc.scrollHeight<=sc.clientHeight+1))sc=sc.parentElement;const b=sc?.getBoundingClientRect(),top=b?Math.max(0,b.y):0,bottom=b?Math.min(innerHeight,b.bottom):innerHeight;return {found:true,tag:e.tagName,clickable:x>=0&&x<innerWidth&&y>=top&&y<bottom&&!!hit&&(hit===e||e.contains(hit))&&!e.matches(':disabled'),x,y,scroll:b?{x:Math.max(20,Math.min(innerWidth-20,b.x+b.width/2)),y:Math.max(20,Math.min(innerHeight-20,(top+bottom)/2)),delta:y<top?-Math.min(500,Math.max(100,top-y+70)):y>bottom?Math.min(500,Math.max(100,y-bottom+70)):0}:null};}
const by=(selector,text)=>({selector,...(text===undefined?{}:{text})});async function reveal(s){let old=null,stable=0,v;const end=Date.now()+18000;while(Date.now()<end){v=await obs(locate,s);if(v.clickable){if(old?.clickable&&Math.abs(old.x-v.x)<1&&Math.abs(old.y-v.y)<1){if(!stable)stable=Date.now();if(Date.now()-stable>=400)return v;}else stable=0;old=v;await pause(150);continue;}old=null;stable=0;if(v.scroll?.delta){await guard();result.inputs.push({kind:'scroll',selector:s,scroll:v.scroll});save();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:v.scroll.x,y:v.scroll.y,deltaX:0,deltaY:v.scroll.delta});await pause(500);}else await pause(160);}throw Error('Actual stable target unavailable '+JSON.stringify({s,v}));}
async function click(s){const v=await reveal(s);assert.notEqual(v.tag,'SELECT');await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:v.x,y:v.y});const a=await reveal(s);assert(Math.abs(v.x-a.x)<3&&Math.abs(v.y-a.y)<3);for(const type of ['mousePressed','mouseReleased']){await guard();result.inputs.push({kind:type,selector:s,x:a.x,y:a.y});save();await app.cdp('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,x:a.x,y:a.y});}}
async function wait(f,accept,label,max=15000){const end=Date.now()+max;let v;while(Date.now()<end){v=await obs(f);if(accept(v))return v;await pause(150);}throw Error('Actual result timed out '+label+' '+JSON.stringify(v).slice(0,250));}
async function shot(label){await guard();const p=join(out,label+'.png');await app.screenshot(p);return {path:label+'.png',sha256:hash(p)};}
const providerName='DEV109 仅本机合成授权准备';
const noKeyEndpoint='http://127.0.0.1:1/v1';
const synthetic='WY_DEV109_PUBLIC_INERT_SENTINEL_NEVER_SAVE';
const noSecretTables=['app_secrets','bot_native_profile_probes','bot_works','bot_work_runs','bot_execution_attempts','tasks','agent_tasks','agent_turns','capability_runs','ai_run_configs'];
function counts(closed=false){
  if(closed)assert(!existsSync(db+'-wal')&&!existsSync(db+'-shm'),'Closed single-file observation requires no sidecar');
  const p=closed?'file:'+db+'?mode=ro&immutable=1':db;
  return Object.fromEntries([...noSecretTables,'ai_providers','bot_templates','bot_team_templates'].map(t=>[t,JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 3000',p,'SELECT count(*) n FROM '+t],{encoding:'utf8',timeout:10000}))[0].n]));
}
function assertNoEffects(c,providerCount){assert.equal(c.ai_providers,providerCount);for(const t of noSecretTables)assert.equal(c[t],0,t);assert.equal(c.bot_templates,6);assert.equal(c.bot_team_templates,1);}
const state=()=>{const e=document.querySelector('.m13-provider-detail input[aria-label="新的 Key"]');const b=[...document.querySelectorAll('.m13-provider-detail button')].find(x=>x.textContent.trim()==='保存');return {fieldPresent:!!e,fieldType:e?.type??null,fieldLength:e?.value.length??0,savePresent:!!b,saveDisabled:b?.disabled??null,needsKey:!!document.querySelector('.m13-provider-detail .m13-alert.warn')};};
const modal=()=>!!document.querySelector('.m13-provider-detail');
try{
 const proxy='http://127.0.0.1:1',env={HOME:home,SMARTDD_CLI_HOME:home,SMARTDD_USER_DATA:data,TMPDIR:join(home,'tmp'),XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:proxy,HTTPS_PROXY:proxy,ALL_PROXY:proxy,NO_PROXY:'localhost,127.0.0.1',http_proxy:proxy,https_proxy:proxy,all_proxy:proxy,no_proxy:'localhost,127.0.0.1'};
 app=await openElectron({userData:data,executable:exe,cwd:source,inspectMain:true,env});result.pid=app.processId;
 const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,exe:process.execPath,data:E.app.getPath('userData'),home:process.env.HOME,cwd:process.cwd(),packaged:E.app.isPackaged}})()",{label:'own-dev109-fresh-identity',synchronous:true});
 assert.deepEqual(info,{pid:app.processId,exe,data,home,cwd:source,packaged:true});owner=ps(app.processId);target=(await app.cdp('Target.getTargetInfo')).targetInfo;renderer=pathToFileURL(asar+'/out/renderer/index.html').href;assert.equal(target.url,renderer);identity=fileId(data);result.info=info;result.target=target.targetId;
 result.before=counts();assertNoEffects(result.before,0);save();
 // Fixture metadata preparation only. No key field and no check/probe/connect.
 const p=await app.invoke('agents.saveProvider',{name:providerName,preset:null,endpoints:{anthropic:noKeyEndpoint},authType:'bearer',models:[{id:'wy-dev109-inert-model',name:'仅本机合成占位（不调用）',catalogSource:'manual'}]});
 assert(p?.id&&p.name===providerName&&p.hasKey===false);result.preparedProvider={id:p.id,name:p.name,hasKey:p.hasKey,endpoint:p.endpoints.anthropic,fixtureOnly:true};
 assertNoEffects(counts(),1);result.steps.push({id:'fixture precondition; no secret or model check'});save();
 await click(by('[data-testid=nav-settings]'));await click(by('.settings-nav button','智能体'));
 await wait(()=>!!document.querySelector('[data-testid=agents-settings]'),Boolean,'actual Agent settings');
 const tab=await wait(()=>[...document.querySelectorAll('[data-testid=agents-settings] button[role="tab"]')].filter(e=>e.textContent.trim().startsWith('供应商')).map(e=>e.textContent.trim()),v=>v.length===1,'actual providers tab');
 await click(by('[data-testid=agents-settings] button[role="tab"]',tab[0]));
 const row='[data-provider='+JSON.stringify(p.id)+']';
 await click(by(row));await wait(modal,Boolean,'actual provider detail');
 const initial=await wait(()=>{const m=document.querySelector('.m13-provider-detail');const e=m?.querySelector('input[aria-label="新的 Key"]');return {noKey:m?.innerText.includes('需要填写 Key'),fieldAlreadyVisible:!!e,fieldType:e?.type??null,fieldLength:e?.value.length??0};},v=>v.noKey&&v.fieldAlreadyVisible&&v.fieldType==='password'&&v.fieldLength===0,'actual missing-key display entered edit directly');
 result.steps.push({id:'real settings -> exact isolated provider detail',actual:initial,shot:await shot('01-actual-missing-key')});save();
 const empty=await wait(state,v=>v.fieldPresent&&v.fieldType==='password'&&v.fieldLength===0&&v.savePresent&&v.saveDisabled===true,'empty disabled Save');
 await click(by('.m13-provider-detail input[aria-label="新的 Key"]'));
 await guard();assert.equal(await app.evaluate('document.activeElement?.getAttribute("aria-label")'),'新的 Key');
 // Public inert string, never a credential. Do not record its value, and never click Save.
 await app.cdp('Input.insertText',{text:synthetic});result.inputs.push({kind:'inert synthetic placeholder only (not saved)',length:synthetic.length});save();
 const ready=await wait(state,v=>v.fieldPresent&&v.fieldType==='password'&&v.fieldLength===synthetic.length&&v.savePresent&&v.saveDisabled===false,'real Save available, not invoked');
 const saveButton=await reveal(by('.m13-provider-detail button','保存'));assert(saveButton.clickable);
 result.steps.push({id:'actual password-field readiness; not an OS authorization or save',empty,ready,saveButton,shot:await shot('02-actual-ready-not-saved')});save();
 // Discard draft by closing Provider detail, not submitting. Query only public hasKey.
 await click(by('.m13-provider-detail button','完成'));await wait(modal,v=>!v,'draft closed without saving');
 const rows=await app.invoke('agents.providers');assert(rows.length===1&&rows[0].id===p.id&&!rows[0].hasKey);
 result.afterDiscard=counts();assertNoEffects(result.afterDiscard,1);
 result.steps.push({id:'discarded before save',noCreatedSecret:true,noActualWork:true,providerHasKey:false});save();
}catch(e){result.failure=String(e).slice(0,300);save();if(app&&target)try{result.failureShot=await shot('failure');}catch{}save();}
finally{
 if(app){let normal=null,err=null;try{const quit="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+"||process.execPath!=="+JSON.stringify(exe)+")throw Error('Not own App');setTimeout(()=>E.app.quit(),50);return true})()";new Function('return '+quit);await app.mainEvaluate(quit,{label:'own-dev109-normal-quit',synchronous:true});normal=await app.waitForExit(45000);}catch(e){err=String(e).slice(0,300);}const pid=app.processId;result.exit={pid,normal,error:err,rendererErrorsCount:app.rendererErrors.length};await app.close();result.exit.pidAfter=ps(pid);save();}
 if(existsSync(db))try{result.closed=counts(true);assertNoEffects(result.closed,1);}catch(e){result.closedObservationError=String(e).slice(0,300);}
 result.finishedAt=new Date().toISOString();save();
}
if(result.failure||result.closedObservationError||result.exit?.normal?.code!==0||result.exit?.pidAfter!==null||result.exit?.rendererErrorsCount!==0||result.steps.length!==4)process.exitCode=1;
console.log(JSON.stringify({failure:result.failure??null,closedObservationError:result.closedObservationError??null,normalExit:result.exit?.normal??null,steps:result.steps.map(s=>s.id),sourceManifest:result.sourceManifest,saveKeyDispatched:false}));
