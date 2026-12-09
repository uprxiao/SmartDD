// B003/B010 actual packaged App evidence driver. No provider client inside this
// process. Only the separately authorised, public-token, loopback text bridge.
// Default/--plan is offline. --execute requires the exact private fixture,
// pinned package and explicit exclusive desktop/3-call grant from coordinator.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync, writeFileSync, mkdirSync, realpathSync, lstatSync, statSync, readdirSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const prep=realpathSync(dirname(fileURLToPath(import.meta.url)));
assert(/^\/private\/tmp\/willyou-b003-b010-prep-[A-Za-z0-9]+$/.test(prep));
const sha=v=>createHash('sha256').update(v).digest('hex');
const shaFile=p=>sha(readFileSync(p));
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,sorted(x)])):v;
const digest=v=>sha(JSON.stringify(sorted(v)));
const shaPattern=/^[a-f0-9]{64}$/;
const prompts=JSON.parse(readFileSync(join(prep,'prompts.json'),'utf8')).stages.map(s=>({...s,descriptionSha256:sha(s.prompt)}));
const copyName='合成研发经理独立副本 B003';
const copySop='本轮 B003：仅核对合成纸质清单；保持人工审批边界；记录变化后交人工复核，不执行实际任务。';
const model='claude-opus-5-5', effort='high';
if(process.argv.length===2||process.argv[2]==='--plan'){
  console.log(JSON.stringify({mode:'offline-plan',executed:false,chargedCalls:0,phases:['B003-official-copy',...prompts.map(p=>p.phase),'B010-copy-preview-optional','normal-restart-readback'],descriptionHashes:prompts.map(s=>({phase:s.phase,descriptionSha256:s.descriptionSha256})),driverSha256:shaFile(fileURLToPath(import.meta.url)),promptsSha256:shaFile(join(prep,'prompts.json'))},null,2));process.exit(0);
}
assert.equal(process.argv[2],'--execute');assert.equal(process.argv.length,4);
const configPath=realpathSync(process.argv[3]);assert(configPath.startsWith(prep+'/')&&!configPath.endsWith('.example.json'));
assert((statSync(configPath).mode&0o077)===0,'Private config must not be group/world readable');
const config=JSON.parse(readFileSync(configPath,'utf8')),C=config.fixture,B=config.bridge,P=config.package,A=config.approval;
assert.equal(config.schema,1);
assert(/^[a-zA-Z0-9_-]{8,100}$/.test(config.runId));assert.equal(process.env.WY_BOT_DRAFT_UI_APPROVED,config.runId,'Explicit current coordinator grant required');
assert(A.uiExclusive===true&&A.threeDraftCallsAuthorized===true,'Exclusive desktop and exactly three requested generations must be authorised');
assert.equal(B.model,model);assert.equal(B.maxCalls,3);
assert(B.providerId&&B.profileId&&B.providerId!==B.profileId);
assert(!Object.keys(process.env).some(k=>/(?:API[_-]?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|^ANTHROPIC_|^OPENAI_|^CLAUDECODE|^CLAUDE_CODE_|^GEMINI_|^ELECTRON_RUN_AS_NODE$|^ELECTRON_RENDERER_URL$|^NODE_OPTIONS$)/i.test(k)),
  'Use the documented env -i invocation: no provider key, login or injected runtime in driver/App environment');
const canonicalDir=p=>{assert.equal(realpathSync(p),p);assert(lstatSync(p).isDirectory()&&!lstatSync(p).isSymbolicLink());return p;};
const root=canonicalDir(config.runRoot);assert(root.startsWith(prep+'/')&&(statSync(root).mode&0o077)===0,'Run must have a separate private physical root');
const under=(p,type='file')=>{assert(typeof p==='string'&&p.startsWith(root+'/'));assert.equal(realpathSync(p),p);const st=lstatSync(p);assert(!st.isSymbolicLink()&&(type==='dir'?st.isDirectory():st.isFile()));return p;};
const home=under(C.home,'dir'),data=under(C.userData,'dir'),db=under(join(data,'smartdd.db'));
assert(home!==data&&!home.startsWith(data+'/')&&!data.startsWith(home+'/'));
const p1=under(C.p1.root,'dir'),p2=under(C.p2.root,'dir');
assert(!p1.startsWith(p2+'/')&&!p2.startsWith(p1+'/')&&new Set([home,data,p1,p2]).size===4);
assert(C.p1.id&&C.p2.id&&C.p1.id!==C.p2.id);
const identity=p=>{const s=statSync(p,{bigint:true});return {dev:String(s.dev),ino:String(s.ino)};};
assert.deepEqual(identity(data),C.dataIdentity);assert.deepEqual(identity(db),C.dbIdentity);
const fixtureReceiptPath=under(C.receiptPath),fixtureReceipt=JSON.parse(readFileSync(fixtureReceiptPath,'utf8'));
assert.equal(shaFile(fixtureReceiptPath),C.receiptSha256);
assert.equal(fixtureReceipt.schema,1);assert.equal(fixtureReceipt.runId,config.runId);
assert(fixtureReceipt.syntheticOnly===true&&fixtureReceipt.publicTokenOnly===true&&fixtureReceipt.noActiveNative===true);
assert.equal(fixtureReceipt.userData,data);assert.equal(fixtureReceipt.home,home);
assert.deepEqual(fixtureReceipt.dbIdentity,C.dbIdentity);assert.deepEqual(fixtureReceipt.dataIdentity,C.dataIdentity);
assert.equal(fixtureReceipt.providerId,B.providerId);assert.equal(fixtureReceipt.profileId,B.profileId);
assert.equal(fixtureReceipt.p1Id,C.p1.id);assert.equal(fixtureReceipt.p2Id,C.p2.id);
const common='/private/tmp/willyou-bot-development.g3HVpS';
const source=canonicalDir(P.source),appPath=canonicalDir(P.app);
assert(new RegExp('^'+common.replaceAll('.','\\.')+'/DEV[0-9]+[a-z]?-source$').test(source));
assert(new RegExp('^'+common.replaceAll('.','\\.')+'/DEV[0-9]+[a-z]?-release/mac-arm64/WillYou\\.app$').test(appPath));
assert.equal(realpathSync(P.manifest),P.manifest);assert(P.manifest.startsWith(common+'/'));
const exe=join(appPath,'Contents/MacOS/WillYou'),asar=join(appPath,'Contents/Resources/app.asar'),harness=join(source,'scripts/lib/electron-harness.mjs');
for(const [file,expected] of [[P.manifest,P.manifestSha256],[exe,P.executableSha256],[asar,P.asarSha256],[harness,P.harnessSha256]]){
  assert(shaPattern.test(expected)&&realpathSync(file)===file&&lstatSync(file).isFile());assert.equal(shaFile(file),expected,'Exact package/source checksum');
}
// Bind the UI/authoring/source contract reviewed offline to the new frozen app source.
// If a subsequent production change affects any of these paths, request a new
// review and record the changed path, rather than silently reusing selectors.
const reviewedContractPath=join(prep,'source-contract.json');
const reviewedContract=JSON.parse(readFileSync(reviewedContractPath,'utf8'));assert.equal(reviewedContract.schema,1);
for(const item of reviewedContract.paths){
  assert(shaPattern.test(item.sha256)&&/^[a-zA-Z0-9_./-]+$/.test(item.path)&&!item.path.includes('..'));
  const p=join(source,item.path);assert.equal(realpathSync(p),p);assert.equal(shaFile(p),item.sha256,'Reviewed contract changed before real run: '+item.path);
}
const endpoint=new URL(B.endpoint);
assert(endpoint.protocol==='http:'&&endpoint.hostname==='127.0.0.1'&&endpoint.port&&Number(endpoint.port)>1024&&endpoint.pathname==='/'&&!endpoint.username&&!endpoint.password&&!endpoint.search&&!endpoint.hash);
assert.equal(B.expectedPath,'/v1/messages');
const bridgePath=under(B.receiptPath),readyPath=under(B.readyPath);
assert.equal(statSync(bridgePath).size,0,'New bridge receipt must be empty; no previous calls/replay');
const ready=JSON.parse(readFileSync(readyPath,'utf8'));
assert(ready.schema===1&&ready.runId===config.runId&&ready.publicTokenOnly===true&&ready.nonStreaming===true&&ready.maxCalls===3&&ready.model===model&&ready.path===B.expectedPath&&ready.endpoint===B.endpoint);
assert.deepEqual(ready.approvedPromptSha256,prompts.map(p=>p.descriptionSha256));
const tmp=join(root,'tmp'),cache=join(root,'cache');
for(const d of [tmp,cache]){if(!existsSync(d))mkdirSync(d,{mode:0o700});under(d,'dir');}
const output=join(root,'evidence-'+config.runId);mkdirSync(output,{mode:0o700});
const saveJSON=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n',{mode:0o600});
const result={schema:1,scope:'B003/B010 actual packaged App; independent real text provider only; no Native/Work execution. Existing clone evidence separately referenced.',runId:config.runId,start:new Date().toISOString(),package:{source,appPath,manifest:P.manifest,manifestSha256:P.manifestSha256,asarSha256:P.asarSha256,executableSha256:P.executableSha256,harnessSha256:P.harnessSha256,reviewedContractSha256:shaFile(reviewedContractPath)},fixture:{data,home,dbIdentity:C.dbIdentity,dataIdentity:C.dataIdentity,fixtureReceiptSha256:C.receiptSha256,providerId:B.providerId,profileId:B.profileId,model,p1:C.p1,p2:C.p2},driverSha256:shaFile(fileURLToPath(import.meta.url)),promptsSha256:shaFile(join(prep,'prompts.json')),steps:[],inputs:[],launches:[],native:[],paidIntents:[],release:[],priorEvidence:[],state:'prepared'};
const save=()=>saveJSON(join(output,'result.json'),result);save();
const {openElectron,pause}=await import(pathToFileURL(harness).href);
let app,target,pidStart,nativeSeq=0,phase='preflight',activeStep,publicSeam=false,copyTemplate,adoptedTemplate,officialBefore,b010P1Before,backgroundReliable=true;
const errorSafe=e=>String(e?.message??e).replace(/(?:Bearer|api-key|x-api-key)\s*[:=]?\s*[^\s,;]+/gi,'[redacted]').slice(0,4000);
const q=s=>"'"+String(s).replaceAll("'","''")+"'";
const ident=s=>{assert(/^[a-z0-9_]+$/i.test(s));return '"'+s+'"';};
const sql=statement=>{
  assert.equal(realpathSync(db),db);assert.deepEqual(identity(db),C.dbIdentity);
  // Fixed SELECT-only observers; do not read app_secrets values, credential or raw agent messages.
  // Darwin system sqlite3 -readonly cannot open a cleanly closed WAL-mode DB
  // without sidecar files (original error 14). Immutable read is restricted
  // to this known closed, checkpointed physical fixture with empty/no WAL.
  // Live App readback still uses a separate readonly connection with WAL.
  if(!app&&existsSync(db+'-wal'))assert.equal(statSync(db+'-wal').size,0,'Closed fixture WAL not empty; cannot use immutable read');
  const args=app?['-readonly','-json','-cmd','.timeout 3000',db,statement]:['-json','file:'+db+'?mode=ro&immutable=1',statement];
  const raw=execFileSync('/usr/bin/sqlite3',args,{encoding:'utf8',timeout:15000,maxBuffer:20*1024*1024}).trim();
  return raw?JSON.parse(raw):[];
};
function preflightPhysical(){
  // Private DB identity and known public route only. No credential column is selected.
  const rows=sql('SELECT id,endpoints FROM ai_providers ORDER BY id');
  assert.equal(rows.length,1);assert.equal(rows[0].id,B.providerId);
  const endpoints=JSON.parse(rows[0].endpoints);
  assert(endpoints.anthropic);for(const v of Object.values(endpoints)){
    if(!v)continue;const u=new URL(v);assert.equal(u.origin,endpoint.origin,'No other provider endpoint');assert(!u.username&&!u.password&&!u.search&&!u.hash);
  }
  const base=new URL(endpoints.anthropic);assert(['','/','/v1','/v1/','/v1/messages','/v1/messages/'].includes(base.pathname),'Exact approved Claude path');
  const configs=sql("SELECT profile_id,provider_id,source,models,default_model,logged_out FROM ai_run_configs WHERE source='provider' ORDER BY profile_id");
  assert.equal(configs.length,1);assert.equal(configs[0].profile_id,B.profileId);assert.equal(configs[0].provider_id,B.providerId);assert.equal(configs[0].logged_out,0);
  assert.equal(configs[0].default_model,model);assert.deepEqual(JSON.parse(configs[0].models),[model]);
  const projects=sql('SELECT id,name,archived_at,config_version FROM projects ORDER BY id');assert.equal(projects.length,2);
  for(const [p,r] of [[C.p1,p1],[C.p2,p2]]){
    const row=projects.find(x=>x.id===p.id);assert(row&&row.name===p.name&&row.archived_at===null);
    const dirs=sql('SELECT path,is_default FROM project_dirs WHERE project_id='+q(p.id)+' ORDER BY id');
    assert(dirs.some(d=>d.path===r&&d.is_default===1));for(const d of dirs)assert.equal(under(d.path,'dir'),d.path);
  }
  // Terminal fixtures only. A stored draft/work may exist; no active managed turn/lease.
  const open=sql("SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')")[0].n;assert.equal(open,0,'No unfinished/unknown native turn in fixture');
  const safeSecrets=sql('SELECT count(*) n FROM app_secrets')[0].n;
  assert(safeSecrets<=1,'Only one authorised public fixture secret row permitted; value NEVER read');
  result.preflight={providerId:B.providerId,profileId:B.profileId,providerModels:[model],endpoint:B.endpoint,projects,openNativeTurns:open,secretRowCount:safeSecrets,fixtureReceiptSha256:C.receiptSha256,bridgeReadySha256:shaFile(readyPath)};save();
}
const metaColumn=n=>!/(secret|token|credential|password|key_hint|env|payload|message|text|body|log_path|input_ref|output_ref|native_id|state_root|cwd|connection|endpoint)/i.test(n)&&
  (/^(id|name|kind|state|status|revision|revision_no|ordinal|seq|number|digest|bytes|owner_kind|created_at|updated_at|saved_at|archived_at|settled_at|version|config_version|config_revision|error_code|source_kind|is_default|occurrence_id|origin_json|config_json|review_json|rules_json|metadata_json|source_json)$/.test(n)||/(_id|_digest|_sha256|_hash|_revision|_at)$/.test(n));
function privateTree(path){
  if(!existsSync(path))return {exists:false,count:0,digest:digest([])};
  under(path,'dir');const entries=[];let total=0;
  const walk=(dir,base='')=>{
    for(const n of readdirSync(dir).sort()){
      assert(entries.length<1500,'Private fixture tree too large for audit');const abs=join(dir,n),rel=join(base,n),st=lstatSync(abs);
      assert(!st.isSymbolicLink(),'Unexpected symlink in private evidence scope');
      if(st.isDirectory()){entries.push({rel,type:'directory'});walk(abs,rel);}
      else{assert(st.isFile());total+=st.size;assert(total<=40*1024*1024,'Private fixture tree exceeds audit bound');entries.push({rel,type:'file',size:st.size,sha256:shaFile(abs)});}
    }
  };walk(path);
  return {exists:true,count:entries.length,bytes:total,digest:digest(entries)};
}
let snapshotPlan=null;
function snapshot(){
  // One read-only SQL statement for consistent database projections.
  // Bot config JSON contains only synthetic configuration and content refs.
  // Agent rows use IDs/status/digests but never messages/tool logs/credentials.
  if(!snapshotPlan){
    const schema=sql("SELECT m.name AS t,p.name AS c FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type='table' ORDER BY m.name,p.cid");
    const names=[...new Set(schema.map(r=>r.t))].filter(n=>/^(bot_|agent_)/.test(n)||['projects','project_dirs','project_capabilities','tasks','ai_task_snapshots','app_secrets','capability_runs','capability_run_preparations','capability_resource_leases','capability_session_refs','capability_session_snapshots','plugin_write_approvals','schedule_plans','schedule_occurrences'].includes(n)||/^capability_(?:approval|grant|permission)/.test(n));
    for(const required of ['bot_templates','bot_template_revisions','bot_teams','bot_instances','bot_instance_revisions','bot_works','bot_work_runs','bot_memory_revisions','bot_memories','bot_content_objects','bot_native_profile_probes','tasks','agent_tasks','agent_turns','capability_runs','projects'])assert(names.includes(required),'Required actual table '+required);
    snapshotPlan=names.map(n=>{
      const cols=n==='app_secrets'?[]:schema.filter(c=>c.t===n).map(c=>c.c).filter(metaColumn);
    if(!cols.length)return 'SELECT '+q(n)+' AS t,count(*) AS n,NULL AS payload FROM '+ident(n);
    const parts=cols.map(c=>q(c)+','+ident(c)).join(','),order=cols.map(ident).join(',');
    return 'SELECT '+q(n)+' AS t,count(*) AS n,coalesce(json_group_array(v),\'[]\') AS payload FROM (SELECT json_object('+parts+') AS v FROM '+ident(n)+' ORDER BY '+order+')';
    }).join(' UNION ALL ');
  }
  const rows=sql(snapshotPlan);
  const tables=Object.fromEntries(rows.map(r=>[r.t,{count:r.n,digest:r.payload===null?null:sha(r.payload)}]));
  const trees={config:privateTree(join(data,'bot-content')),work:privateTree(join(data,'bot-work-content')),memory:privateTree(join(data,'bot-memory-content')),p1:privateTree(p1),p2:privateTree(p2)};
  return {tables,trees,digest:digest({tables,trees})};
}
async function quietSnapshot(){
  let old=snapshot();const deadline=Date.now()+3500;
  while(Date.now()<deadline){await pause(180);const now=snapshot();if(now.digest===old.digest)return now;old=now;}
  throw Error('Business/physical state not stable; no generation or dependent input');
}
const same=(a,b,why)=>assert.deepEqual(b,a,why);
function exactlyNewTemplate(before,after,label){
  const allow=new Set(['bot_templates','bot_template_revisions','bot_content_objects','bot_content_operations']);
  assert.deepEqual(Object.keys(after.tables),Object.keys(before.tables));
  for(const [n,v] of Object.entries(before.tables))if(!allow.has(n))same(v,after.tables[n],label+': no other SQL business change: '+n);
  for(const t of ['bot_templates','bot_template_revisions'])assert.equal(after.tables[t].count,before.tables[t].count+1,label+' exactly one new template and version');
  for(const k of ['work','memory','p1','p2'])same(before.trees[k],after.trees[k],label+' no physical '+k+' change');
}
function bridgeRows(){
  assert.equal(realpathSync(bridgePath),bridgePath);assert(statSync(bridgePath).size<1024*1024);
  const raw=readFileSync(bridgePath,'utf8');if(!raw.trim())return [];
  // Only declared safe metadata fields are projected here; provider body/key never stored.
  return raw.trim().split('\n').map(line=>{
    const r=JSON.parse(line);return Object.fromEntries(['phase','requestIndex','model','stream','descriptionSha256','requestSha256','responseSha256','status','stopReason','actualModel','draftCandidateRawDigest','catalogDigest','requestId','responseId','maxTokens','upstreamAttempted','complete','retryCount'].filter(k=>r[k]!==undefined).map(k=>[k,r[k]]));
  });
}
function checkBridgeCount(n){const rows=bridgeRows();assert.equal(rows.length,n,'Original bridge call count (no unknown replay/fallback)');return rows;}
function verifyBridge(r,s,index){
  assert.equal(r.phase,s.phase);assert.equal(r.requestIndex,index+1);assert.equal(r.model,model);assert.equal(r.stream,false);assert.equal(r.descriptionSha256,s.descriptionSha256);
  assert(shaPattern.test(r.requestSha256)&&shaPattern.test(r.responseSha256)&&shaPattern.test(r.draftCandidateRawDigest));
  assert(Number.isInteger(r.status)&&r.status>=200&&r.status<300);assert.equal(r.stopReason,'end_turn');assert.equal(r.actualModel,model);
  if(r.maxTokens!==undefined)assert.equal(r.maxTokens,4096);if(r.complete!==undefined)assert.equal(r.complete,true);if(r.retryCount!==undefined)assert.equal(r.retryCount,0);
}
const expression=(fn,...args)=>{const e='('+fn.toString()+')('+args.map(x=>JSON.stringify(x)).join(',')+')';new Function('return '+e);return e;};
const by=(selector,text,extra={})=>({selector,...(text===undefined?{}:{text}),...extra});
const button=(text,scope='')=>by(scope+' button',text);
const tab=text=>by('.wy-bot-editor button[role=tab]',text);
const field=(label,tag='input',scope='')=>({selector:scope+' label '+tag,label});
const panel='[data-testid="bot-ai-draft"]';
function locate(s){
  const txt=e=>(e.textContent??'').trim();
  let es=[...document.querySelectorAll(s.selector)];
  if(s.text!==undefined)es=es.filter(e=>s.prefix?txt(e).startsWith(s.text):txt(e)===s.text);
  if(s.label!==undefined)es=es.filter(e=>(e.closest('label')?.querySelector(':scope > span')?.textContent??'').trim()===s.label);
  es=es.filter(e=>e.getClientRects().length&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0);
  if(es.length!==(s.count??1))return {found:false,count:es.length,reason:'ambiguous-or-missing'};
  const e=es[s.index??0];if(!e)return {found:false,count:es.length};
  const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);
  let visible=getComputedStyle(e).visibility==='visible';
  for(let p=e;p&&visible;p=p.parentElement)visible=Number(getComputedStyle(p).opacity)>0;
  const common={found:true,count:es.length,value:e.value,text:txt(e),tag:e.tagName,disabled:e.matches(':disabled'),active:document.activeElement===e,rect:{x:r.x,y:r.y,width:r.width,height:r.height},documentFocus:document.hasFocus()};
  if(x>=0&&y>=0&&x<innerWidth&&y<innerHeight&&visible&&h&&(h===e||e.contains(h)))return {...common,clickable:!common.disabled,x,y};
  let p=e.parentElement;while(p){const st=getComputedStyle(p);if(/auto|scroll/.test(st.overflowY)&&p.scrollHeight>p.clientHeight+1)break;p=p.parentElement;}
  const scroll=p||document.scrollingElement;if(!scroll)return {...common,clickable:false};
  const b=scroll.getBoundingClientRect(),top=Math.max(0,b.top),bottom=Math.min(innerHeight,b.bottom),left=Math.max(0,b.left),right=Math.min(innerWidth,b.right);
  return {...common,clickable:false,scroll:{x:(left+right)/2,y:(top+bottom)/2,delta:y<top?-Math.max(120,Math.min(550,top-y+70)):y>bottom?Math.max(120,Math.min(550,y-bottom+70)):0}};
}
async function guard(){
  assert(app&&target&&pidStart);
  const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);
  assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),pidStart);
  assert.deepEqual(identity(data),C.dataIdentity);assert.deepEqual(identity(db),C.dbIdentity);
}
async function observe(fn,...args){await guard();return app.evaluate(expression(fn,...args));}
async function until(fn,accept,label,max=12000){const deadline=Date.now()+max;let v;while(Date.now()<deadline){await guard();v=await fn();if(accept(v))return v;await pause(120);}throw Error('Bounded observation timed out: '+label+'; no input replay');}
async function wait(spec,max=12000){return until(()=>app.evaluate(expression(locate,spec)),v=>v.found,'unique visible control '+JSON.stringify(spec),max);}
async function reveal(spec){const deadline=Date.now()+12000;while(Date.now()<deadline){const x=await observe(locate,spec);if(x.clickable)return x;
    if(x.scroll?.delta&&x.scroll.x>0&&x.scroll.y>0){await guard();await app.cdp('Input.dispatchMouseEvent',{type:'mouseWheel',x:x.scroll.x,y:x.scroll.y,deltaX:0,deltaY:x.scroll.delta});}
    await pause(130);
  }throw Error('Actual target not uniquely visible/interactable: '+JSON.stringify(spec));}
async function click(spec){
  const x=await reveal(spec);await guard();const actual=await observe(locate,spec);assert(actual.clickable&&Math.abs(actual.x-x.x)<4&&Math.abs(actual.y-x.y)<4,'Layout changed; cancel dependent input');
  for(const type of ['mouseMoved','mousePressed','mouseReleased']){await guard();await app.cdp('Input.dispatchMouseEvent',{type,x:actual.x,y:actual.y,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});}
  result.inputs.push({phase,kind:'CDP-click',spec,...{x:actual.x,y:actual.y},at:new Date().toISOString()});save();
}
const keys={Tab:[9,48],ArrowDown:[40,125],ArrowUp:[38,126],Enter:[13,36],Escape:[27,53],Home:[36,115],End:[35,119]};
async function key(name,modifiers=0){
 const [win,native]=keys[name];await guard();for(const type of ['rawKeyDown','keyUp'])await app.cdp('Input.dispatchKeyEvent',{type,key:name,code:name,windowsVirtualKeyCode:win,nativeVirtualKeyCode:native,modifiers});
 result.inputs.push({phase,kind:'CDP-key',name,modifiers,at:new Date().toISOString()});save();await pause(110);
}
async function input(spec,value){
  await click(spec);const selected=()=>observe(s=>{
    const e=document.activeElement;
    return {matches:!!e&&e.matches(s.selector)&&(s.label===undefined||(e.closest('label')?.querySelector(':scope > span')?.textContent??'').trim()===s.label),len:e?.value?.length,start:e?.selectionStart,end:e?.selectionEnd};
  },spec);
  assert((await selected()).matches,'Exact actual input did not obtain focus');
  const selectAll={key:'a',code:'KeyA',windowsVirtualKeyCode:65,nativeVirtualKeyCode:0,modifiers:4};
  await guard();await app.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',...selectAll,commands:['selectAll']});await app.cdp('Input.dispatchKeyEvent',{type:'keyUp',...selectAll});
  const s=await selected();assert(s.matches&&s.start===0&&s.end===s.len,'Actual editor selection not established; no DOM/value setting');
  await guard();await app.cdp('Input.insertText',{text:value});
  assert.equal((await observe(locate,spec)).value,value,'Actual React input value');result.inputs.push({phase,kind:'CDP-text',label:spec.label,bytes:Buffer.byteLength(value),sha256:sha(value)});save();
}
function selectState(s,wanted){
  const es=[...document.querySelectorAll(s.selector)].filter(e=>(e.closest('label')?.querySelector(':scope > span')?.textContent??'').trim()===s.label&&e.getClientRects().length);
  if(es.length!==1)return null;const e=es[0],r=e.getBoundingClientRect();
  return {value:e.value,index:e.selectedIndex,label:e.options[e.selectedIndex]?.text??null,options:[...e.options].map(o=>({value:o.value,label:o.text,disabled:o.disabled})),disabled:e.matches(':disabled'),active:document.activeElement===e,documentFocus:document.hasFocus(),desiredIndex:[...e.options].findIndex(o=>o.value===wanted),rect:{x:r.x,y:r.y,width:r.width,height:r.height}};
}
async function selectorValue(spec,value,{tabFrom=null,backwards=false,limit=8}={}){
  const state=()=>observe(selectState,spec,value);
  const old=await until(state,x=>x&&!x.disabled&&x.desiredIndex>=0&&!x.options[x.desiredIndex].disabled,'actual exact selectable option '+spec.label);
  if(old.value===value){result.native.push({phase,mode:'observed-already-default',label:spec.label,before:old,after:old});save();return old;}
  // A bounded background page-key probe only when a known, real preceding/following
  // focus anchor is available. Never click a closed native popup in background.
  if(config.options?.backgroundKeyboardFirst===true&&backgroundReliable&&tabFrom&&Math.abs(old.desiredIndex-old.index)<=1){
    const attempt={phase,mode:'background-page-key',label:spec.label,before:old,anchor:tabFrom,steps:[],systemFocusProof:false,at:new Date().toISOString()};
    try{
      if(tabFrom.kind==='already-input'){assert((await observe(locate,tabFrom.spec)).active,'Original prompt input is not actual focus anchor');}
      else{await click(tabFrom.spec);assert((await observe(locate,tabFrom.spec)).active,'Exact tab button is not focus anchor');}
      let focused=false;
      for(let i=0;i<limit;i++){await key('Tab',backwards?8:0);const a=await state();attempt.steps.push({step:'tab',active:a?.active,value:a?.value,index:a?.index});if(a?.active){focused=true;break;}}
      assert(focused,'Exact native select not focused by real page Tab input');
      const focusState=await state();assert(focusState.active&&!focusState.disabled);
      const diff=focusState.desiredIndex-focusState.index;assert(Math.abs(diff)<=1,'Only one bounded adjacent-choice keyboard attempt; not opening or traversing native menus in background');
      if(diff)await key(diff>0?'ArrowDown':'ArrowUp');
      const after=await state();attempt.after=after;
      if(after.value===value){attempt.state='observed-commit';result.native.push(attempt);save();return after;}
      // Do not send more selection keys after an unknown commit. A no-change
      // result is a preserved probe failure. Dismiss only this still-focused
      // known control before handing off to native/foreground mode.
      assert(after.active&&after.value===focusState.value,'Selection/focus changed unexpectedly; stop rather than native reissue');
      await key('Escape');const settled=await state();assert(settled?.value===after.value,'Unexpected late commit; stop before dependent actions');
      attempt.state='observed-no-commit';attempt.afterDismiss=settled;backgroundReliable=false;result.native.push(attempt);save();
    }catch(e){attempt.state='observed-fail';attempt.error=errorSafe(e);result.native.push(attempt);save();throw e;}
  }
  assert(A.allowNativeForegroundOnExactPid===true,'Native select requires existing explicit exact-PID foreground grant');
  await guard();await app.cdp('Emulation.setFocusEmulationEnabled',{enabled:false});const loc=await reveal(spec),before=await state();assert(before&&!before.disabled);
  const seq=++nativeSeq,prefix='native-'+String(seq).padStart(2,'0');
  const req={schema:1,runId:config.runId,sequence:seq,phase,kind:'select',at:new Date().toISOString(),expiresAt:new Date(Date.now()+90000).toISOString(),pid:app.processId,pidStart,executable:exe,userData:data,home,target,exactControlLabel:spec.label,desiredValue:value,desiredLabel:before.options[before.desiredIndex].label,before,visiblePoint:loc,systemFocusRule:'Exact owned foreground PID, stable 3 seconds; fresh AX control/menu option; stop on permission rejection/focus loss/unknown; no DOM/RPC input'};
  saveJSON(join(output,prefix+'-ready.json'),req);
  console.log('NATIVE_READY '+JSON.stringify({phase,sequence:seq,pid:req.pid,requestPath:join(output,prefix+'-ready.json'),label:req.exactControlLabel,desiredLabel:req.desiredLabel}));
  const event={phase,mode:'native-foreground',state:'awaiting',request:req};result.native.push(event);save();
  let last=before,receipt=null;
  while(Date.now()<Date.parse(req.expiresAt)){
    if(existsSync(join(output,prefix+'-stop'))){event.state='stopped-by-operator';save();throw Error('Native tool denied/focus lost/stopped: '+spec.label);}
    last=await state();const path=join(output,prefix+'-operator.json');
    if(existsSync(path)){
      assert.equal(realpathSync(path),path);receipt=JSON.parse(readFileSync(path,'utf8'));
      assert(receipt.runId===config.runId&&receipt.sequence===seq&&receipt.pid===req.pid&&receipt.pidStart===pidStart);
      assert(receipt.exactControlLabel===spec.label&&receipt.actualSelectedLabel===req.desiredLabel&&receipt.stableForegroundMs>=3000&&receipt.observedExactPid===true&&receipt.focusLoss===false&&receipt.toolDenied===false);
      if(last?.value===value&&last.label===req.desiredLabel){event.state='observed-commit';event.operator=receipt;event.after=last;saveJSON(join(output,prefix+'-settled.json'),event);save();return last;}
    }
    await pause(200);
  }
  event.state='observed-fail';event.after=last;event.operator=receipt;saveJSON(join(output,prefix+'-settled.json'),event);save();throw Error('Native select expired or original foreground proof absent; no fallback/input replay');
}
async function expectText(t,max=12000){return until(()=>observe(x=>document.body.innerText.includes(x),t),Boolean,'actual UI text '+t,max);}
async function shot(name){await guard();await app.screenshot(join(output,name+'.png'));}
async function goLibrary(){await click(by('[data-testid=nav-bots]'));await wait(by('[data-testid=bot-library]'));await wait(by('button[aria-label="研发经理"]'));}
async function goP2(){
  await click(by('[data-testid=nav-home]'));const row='[data-testid=sidebar-project][data-project-id='+JSON.stringify(C.p2.id)+']';
  await wait(by(row));await click(by(row+' [data-testid=sidebar-project-more]'));await click(by('[data-testid=sidebar-project-bots]'));await expectText('创建项目数字员工团队');
}
async function readTemplates(){await guard();return app.invoke('botConfig.templates',{includeArchived:true});}
async function readTeams(p){await guard();return app.invoke('botTeams.list',{projectId:p.id,includeArchived:true});}
async function readTemplate(id){await guard();return app.invoke('botConfig.template',{templateId:id});}
const stableTemplate=t=>({id:t.id,origin:t.origin,state:t.state,revision:t.revision,createdAt:t.createdAt});
async function officialSame(){
  const x=await readTemplate(officialBefore.id);same(stableTemplate(officialBefore),stableTemplate(x),'Official current original config/body/revision unchanged');
  return {id:x.id,revisionId:x.revision.id,digest:x.revision.digest,fullConfigDigest:digest(x.revision.config)};
}
async function validateProvider(){
  const profiles=(await app.invoke('agents.list')).filter(p=>p.available&&p.source==='provider'&&p.models?.length);
  assert.equal(profiles.length,1);const p=profiles[0];assert.equal(p.id,B.profileId);assert.equal(p.providerId,B.providerId);assert.equal(p.kind,'claude');assert.deepEqual(p.models,[model]);assert.equal(p.defaultModel,model);
  return {id:p.id,name:p.name,providerId:p.providerId,source:p.source,kind:p.kind,models:p.models,defaultModel:p.defaultModel,available:p.available};
}
async function boot(label){
  assert.equal(realpathSync(data),data);assert.deepEqual(identity(db),C.dbIdentity);
  // Parent separately controls the bridge. Direct App endpoint is only the
  // checked loopback URL; proxies deny unrelated conventional proxy traffic.
  // This is scope isolation and not a claim of an OS-level egress firewall.
  const env={HOME:home,SMARTDD_CLI_HOME:home,SMARTDD_USER_DATA:data,TMPDIR:tmp,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:cache,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',no_proxy:'localhost,127.0.0.1'};
  app=await openElectron({userData:data,executable:exe,cwd:source,inspectMain:true,env});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,executable:process.execPath,data:E.app.getPath('userData'),home:process.env.HOME,cwd:process.cwd(),packaged:E.app.isPackaged,windows:E.BaseWindow.getAllWindows().map(w=>({id:w.id,bounds:w.getBounds(),visible:w.isVisible(),focused:w.isFocused()})),displays:E.screen.getAllDisplays().map(d=>({id:d.id,bounds:d.bounds,workArea:d.workArea}))}})()",{label:'private-draft-identity',synchronous:true});
  assert.equal(info.pid,app.processId);assert.equal(info.executable,exe);assert.equal(info.data,data);assert.equal(info.home,home);assert.equal(info.cwd,source);assert(info.packaged);
  target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(target.type,'page');assert.equal(new URL(target.url).pathname,asar+'/out/renderer/index.html');
  pidStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();
  const launch={label,info,target,pidStart,viewport:await app.evaluate('({width:innerWidth,height:innerHeight})')};result.launches.push(launch);save();
  // No secret is read. Optional seam is the earlier independently authorised
  // public-only real App test precondition, not evidence of system Keychain.
  // Reject *all* values other than the exact current public fixture sentinel;
  // never decrypt or forward an arbitrary/real user's ciphertext.
  if(C.publicStorage!=null){
    assert(A.publicStorageFixtureAuthorized===true&&C.publicStorage.mode==='exact-public-test-sentinel');
    assert(/^wy-public-synthetic-[a-z0-9-]{8,80}$/.test(C.publicStorage.token)&&/^WY-[A-Z0-9-]{12,100}-PUBLIC-CIPHER-ONLY-v1$/.test(C.publicStorage.cipher));
    assert.equal(fixtureReceipt.publicStorageMode,'exact-public-test-sentinel');
    const e="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+"||process.env.HOME!=="+JSON.stringify(home)+")throw Error('Wrong owned fixture');const S=E.safeStorage,original=[S.isEncryptionAvailable,S.encryptString,S.decryptString],token="+JSON.stringify(C.publicStorage.token)+",marker=Buffer.from("+JSON.stringify(C.publicStorage.cipher)+");if(globalThis.__wyDraftPublicRestore)throw Error('Unexpected preexisting fixture');S.isEncryptionAvailable=()=>true;S.encryptString=v=>{if(v!==token)throw Error('Only exact public test sentinel');return Buffer.from(marker);};S.decryptString=v=>{if(!Buffer.isBuffer(v)||!v.equals(marker))throw Error('Only exact public fixture ciphertext');return token;};globalThis.__wyDraftPublicRestore=()=>{[S.isEncryptionAvailable,S.encryptString,S.decryptString]=original;delete globalThis.__wyDraftPublicRestore;return true};let rejectEncrypt=false,rejectDecrypt=false;try{S.encryptString('other-public-test-sentinel')}catch{rejectEncrypt=true}try{S.decryptString(Buffer.from('other-public-test-bytes'))}catch{rejectDecrypt=true}return {roundTrip:S.decryptString(S.encryptString(token))===token,rejectEncrypt,rejectDecrypt}})()";
    new Function('return '+e);const receipt=await app.mainEvaluate(e,{label:'exact-public-storage-fixture',synchronous:true});publicSeam=true;
    assert(receipt.roundTrip&&receipt.rejectEncrypt&&receipt.rejectDecrypt);launch.systemPrecondition={mode:'controlled-exact-public-only',...receipt};save();
  }else launch.systemPrecondition={mode:'normal-actual-storage-no-fixture'};
  await guard();launch.actualProvider=await until(validateProvider,Boolean,'unique actual provider configuration');save();
}
async function quit(label){
  if(!app)return;const a=app,pid=a.processId,record={label,pid,normalRequested:false};
  try{
    await guard();
    if(publicSeam){assert.equal(await a.mainEvaluate("(()=>globalThis.__wyDraftPublicRestore?.()===true)()",{label:'restore-public-storage-seam',synchronous:true}),true);publicSeam=false;record.publicFixtureRestored=true;}
    const e="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+"||process.env.HOME!=="+JSON.stringify(home)+")throw Error('Not this owned instance');setTimeout(()=>E.app.quit(),50);return true})()";
    new Function('return '+e);await a.mainEvaluate(e,{label:'private-draft-normal-quit',synchronous:true});record.normalRequested=true;
  }catch(e){record.requestError=errorSafe(e);}
  try{record.exit=await a.waitForExit(45000);}catch(e){record.exitError=errorSafe(e);}
  // Never persist full provider/native diagnostics. Renderer errors are only
  // exception metadata; regular logs retained as hashes/byte counts, not raw.
  record.rendererErrors=a.rendererErrors.map(errorSafe);const log=a.logs();record.instanceLog={bytes:Buffer.byteLength(log),sha256:sha(log),retainedRaw:false};
  await a.close();app=null;target=null;pidStart=null;
  try{record.pidAfter=execFileSync('/bin/ps',['-p',String(pid),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();}catch{record.pidAfter='absent';}
  record.cleanNormalExit=record.normalRequested&&record.exit?.code===0&&record.exit?.signal===null&&record.pidAfter==='absent'&&!publicSeam;
  result.release.push(record);save();assert(record.cleanNormalExit,'Original isolated App did not confirm release through normal exit');
}
async function setTarget(){
  await click(tab('模型与 Skills'));
  await selectorValue(field('本机 Agent / Profile','select','.wy-bot-editor'),B.profileId,{tabFrom:{spec:tab('模型与 Skills')},limit:8});
  const m=field('目标模型','input','.wy-bot-editor');
  if((await wait(m)).value!==model)await input(m,model);
  await input(field('目标推理档位','input','.wy-bot-editor'),effort);
  assert.equal((await observe(locate,m)).value,model);assert.equal((await observe(locate,field('目标推理档位','input','.wy-bot-editor'))).value,effort);
}
async function exactSaved(name,before){
  const rows=await until(readTemplates,r=>r.some(t=>t.revision.config.name===name),'exact newly saved template '+name,20000);
  const found=rows.filter(t=>t.revision.config.name===name);assert.equal(found.length,1);const t=found[0];
  assert(!before.some(x=>x.id===t.id));assert.equal(t.revision.number,1);
  const physical=sql('SELECT t.id,t.current_revision_id,t.origin_json,r.revision_no,r.digest FROM bot_templates t JOIN bot_template_revisions r ON r.id=t.current_revision_id WHERE t.id='+q(t.id));
  assert.equal(physical.length,1);assert.equal(physical[0].current_revision_id,t.revision.id);assert.equal(physical[0].revision_no,1);assert.equal(physical[0].digest,t.revision.digest);same(t.origin,JSON.parse(physical[0].origin_json),'Real persisted origin equals visible service origin');
  assert.deepEqual(t.revision.config.model,{kind:'profile',profileId:B.profileId,model,effort});
  return {t,physical:{id:t.id,revisionId:t.revision.id,digest:t.revision.digest,origin:t.origin}};
}
async function beginStep(name,body){
  phase=name;activeStep={phase,state:'running',at:new Date().toISOString()};result.steps.push(activeStep);save();
  try{const rec=await body();activeStep.state='observed-pass';activeStep.actual=rec;activeStep.finishedAt=new Date().toISOString();save();return rec;}
  catch(e){activeStep.state='observed-fail';activeStep.error=errorSafe(e);activeStep.finishedAt=new Date().toISOString();save();throw e;}
}
async function officialCopy(){
  const rows=await readTemplates();const all=rows.filter(t=>t.origin.kind==='official'&&t.revision.config.name==='研发经理');
  assert.equal(all.length,1);officialBefore=all[0];assert.notEqual(officialBefore.revision.config.model.model,model,'Original model genuinely differs');
  assert(!rows.some(t=>t.revision.config.name===copyName));const before=await quietSnapshot();checkBridgeCount(0);
  await goLibrary();await click(by('button[aria-label="研发经理"]'));await expectText('官方模板 · 只读');await shot('B003-official-original');
  await click(button('复制','.wy-bot-detail'));await expectText('复制为自定义 Bot');await input(field('名称','input','.wy-bot-editor'),copyName);
  await click(tab('工作规范'));await input(field('SOP.md · 工作步骤与协作规范','textarea','.wy-bot-editor'),copySop);await setTarget();
  await click(button('创建副本','.wy-bot-editor'));const saved=await exactSaved(copyName,rows);copyTemplate=saved.t;
  assert.equal(saved.t.origin.kind,'copied');assert.equal(saved.t.origin.sourceTemplateId,officialBefore.id);assert.equal(saved.t.origin.sourceRevisionId,officialBefore.revision.id);
  assert.equal(saved.t.revision.config.sop,copySop);
  const original=await officialSame(),after=await quietSnapshot();exactlyNewTemplate(before,after,phase);checkBridgeCount(0);await shot('B003-official-copy-saved');
  return {original,oldModel:officialBefore.revision.config.model,newModel:saved.t.revision.config.model,copy:saved.physical,sopSha256:sha(saved.t.revision.config.sop),before,after};
}
async function generate(index){
  const s=prompts[index];checkBridgeCount(index);
  await wait(by(panel));const prompt=field('描述职责与边界','textarea',panel);
  await input(prompt,s.prompt);
  const profileSpec=field('草稿实际 Profile','select',panel);
  const options=await until(()=>observe(selectState,profileSpec,B.profileId),v=>v&&v.options.some(o=>o.value===B.profileId&&!o.disabled),'exact sole provider profile available');assert(options.options.filter(x=>x.value&&!x.disabled).length===1&&options.options.some(x=>x.value===B.profileId&&!x.disabled),'Only authorised actual profile in visible draft control');
  await selectorValue(profileSpec,B.profileId,{tabFrom:{kind:'already-input',spec:prompt},backwards:true,limit:3});
  const modelSpec=field('草稿实际模型','select',panel);
  const ms=await until(()=>observe(selectState,modelSpec,model),v=>v&&v.options.some(o=>o.value===model&&!o.disabled),'Exact actual draft model appears');
  assert.equal(ms.options.filter(o=>o.value&&!o.disabled).length,1);
  // Choosing the sole profile sets its actual default model in the UI; no
  // unnecessary native menu if current actual value is already correct.
  await selectorValue(modelSpec,model,{tabFrom:{kind:'already-input',spec:prompt},backwards:true,limit:2});
  assert.equal((await observe(locate,prompt)).value,s.prompt);
  assert.equal((await observe(selectState,profileSpec,B.profileId)).value,B.profileId);
  assert.equal((await observe(selectState,modelSpec,model)).value,model);
  await shot(s.phase+'-actual-input');
  // This is the sole spending action for this stage. Write the intent before
  // the actual UI click; once clicked, no reissue even if observation fails.
  const intent={phase:s.phase,requestIndex:index+1,model,profileId:B.profileId,descriptionSha256:s.descriptionSha256,state:'one-ui-click-armed',at:new Date().toISOString()};
  result.paidIntents.push(intent);save();saveJSON(join(output,'intent-'+String(index+1)+'.json'),intent);
  checkBridgeCount(index);await click(button('生成可核对草稿',panel));intent.state='clicked-once-awaiting-original';save();
  const preview=await until(async()=>observe(()=>{
    const p=document.querySelector('[data-testid=bot-ai-draft]');
    if(!p)return {missing:true};const hs=[...p.querySelectorAll('h3')].map(e=>e.textContent.trim()),ready=hs.find(t=>t.startsWith('待确认草稿：'));
    const pre=p.querySelector('pre.wy-bot-document');return {ready,body:pre?.textContent,source:[...p.querySelectorAll('small')].map(e=>e.textContent.trim()).find(t=>t.startsWith('实际模型 ')),errors:[...p.querySelectorAll('[role=alert],.wy-bot-notice-error')].map(e=>e.textContent.trim()),pending:[...p.querySelectorAll('button')].some(e=>e.textContent.trim()==='等待实际原草稿回执')};
  }),v=>{if(v.missing||v.errors?.length)throw Error('Original draft not returned/actual UI error: '+(v.errors?.join(' ').slice(0,800)??'missing panel'));return !!(v.ready&&v.body&&v.source);},'single original actual draft receipt '+s.phase,80000);
  const rows=await until(()=>bridgeRows(),r=>r.length===index+1,'matching original bridge receipt, not a new call',5000);
  const receipt=rows[index];verifyBridge(receipt,s,index);for(let i=0;i<index;i++)verifyBridge(rows[i],prompts[i],i);
  const candidate=JSON.parse(preview.body),sourceLine=preview.source,match=/^实际模型 (.+) · 原草稿 ([a-f0-9]{8}) · 摘要 ([a-f0-9]{12})$/.exec(sourceLine);
  assert(match&&match[1]===model,'Visible actual provider/model/request/digest source line');assert.equal(match[3],receipt.draftCandidateRawDigest.slice(0,12));
  assert.equal(candidate.name,s.expectedName);assert.equal(preview.ready,'待确认草稿：'+candidate.name);
  if(s.kind==='bot'){
    assert.deepEqual(Object.keys(candidate).sort(),['description','name','roleKeys','scope','sop','soul']);
    for(const k of ['name','description','soul','scope','sop'])assert(typeof candidate[k]==='string'&&candidate[k].trim().length>0);
    assert(Array.isArray(candidate.roleKeys)&&candidate.roleKeys.every(v=>typeof v==='string'&&v.trim()));
  }else{
    assert.deepEqual(Object.keys(candidate).sort(),['description','leadTemplateId','missingRoles','name','templateIds']);
    assert.deepEqual(candidate.templateIds,[],'Non-development team must not silently introduce unrelated official templates');
    assert.equal(candidate.leadTemplateId,null);assert.deepEqual([...candidate.missingRoles].sort(),[...s.missingRoles].sort());
  }
  const proof={stage:s.phase,candidate,displayedCanonicalDigest:digest(candidate),sourceLine,requestPrefix:match[2],digestPrefix:match[3],bridge:receipt,previewDiffersFromRawDigest:digest(candidate)!==receipt.draftCandidateRawDigest};
  // A source digest is calculated before schema trimming; raw receipt digest
  // must match UI, not falsely demand that normalized strings hash identically.
  saveJSON(join(output,s.phase+'-preview.json'),proof);await shot(s.phase+'-preview');intent.state='original-complete-receipt';intent.requestPrefix=match[2];intent.bridgeResponseSha256=receipt.responseSha256;save();return proof;
}
async function cancelBot(){
  const before=await quietSnapshot();await goLibrary();await click(button('新建 Bot','.wy-bots-library'));await expectText('新建数字员工');await click(button('AI 辅助草稿','.wy-bot-editor'));
  const proof=await generate(0),preview=await quietSnapshot();same(before,preview,'Actual draft preview makes no durable version/task/permission/file change');
  await click(button('取消草稿',panel));await until(()=>observe(()=>!document.querySelector('[data-testid=bot-ai-draft]')),Boolean,'actual cancel removes preview without saving');
  const after=await quietSnapshot();same(before,after,'AI cancellation is not a save; no new model task/run/work/permission or content');
  checkBridgeCount(1);assert(!(await readTemplates()).some(t=>t.revision.config.name===proof.candidate.name));await shot('B003-cancelled-no-version');
  return {proof,before,preview,after,actualUiCancellation:true,official:await officialSame()};
}
async function adoptBot(){
  const before=await quietSnapshot(),rows=await readTemplates();
  // Cancelled panel must be a fresh explicit UI request; no retry of old key.
  await goLibrary();await click(button('新建 Bot','.wy-bots-library'));await expectText('新建数字员工');await click(button('AI 辅助草稿','.wy-bot-editor'));
  const proof=await generate(1);assert.notEqual(proof.requestPrefix,result.paidIntents[0].requestPrefix,'Distinct original UI generation');
  same(before,await quietSnapshot(),'Second preview still does not save');
  await click(button('采用此草稿（仍须保存确认）',panel));await until(()=>observe(()=>!document.querySelector('[data-testid=bot-ai-draft]')),Boolean,'actual explicit adoption only');
  assert.equal((await wait(field('名称','input','.wy-bot-editor'))).value,proof.candidate.name);
  assert.equal((await wait(field('职责简介','textarea','.wy-bot-editor'))).value,proof.candidate.description);
  await click(tab('身份与职责'));assert.equal((await wait(field('SOUL.md · 身份与专业原则','textarea','.wy-bot-editor'))).value,proof.candidate.soul);
  assert.equal((await wait(field('Scope · 职责、边界与交付','textarea','.wy-bot-editor'))).value,proof.candidate.scope);
  await click(tab('工作规范'));assert.equal((await wait(field('SOP.md · 工作步骤与协作规范','textarea','.wy-bot-editor'))).value,proof.candidate.sop);
  await setTarget();await expectText('已选方法（0）');
  const afterAdopt=await quietSnapshot();same(before,afterAdopt,'Applying to editor is not persistence or authority grant');
  await shot('B003-adopted-editor-before-explicit-save');
  await click(button('创建 Bot','.wy-bot-editor'));const saved=await exactSaved(proof.candidate.name,rows);adoptedTemplate=saved.t;
  assert.equal(saved.t.origin.kind,'local');const ds=saved.t.origin.draftSource;
  assert(ds&&ds.requestId.startsWith(proof.requestPrefix)&&!ds.requestId.startsWith(result.paidIntents[0].requestPrefix));
  assert.equal(ds.profileId,B.profileId);assert.equal(ds.providerId,B.providerId);assert.equal(ds.model,model);assert.equal(ds.contentDigest,proof.bridge.draftCandidateRawDigest);
  for(const k of ['name','description','soul','scope','sop','roleKeys'])same(proof.candidate[k],saved.t.revision.config[k],'Saved exact reviewed candidate '+k);
  assert.deepEqual(saved.t.revision.config.skills,[]);assert.deepEqual(saved.t.revision.config.workTypeIds,[]);
  await expectText('AI 草稿真实来源：'+model+' · '+ds.contentDigest.slice(0,14));await shot('B003-adopted-source-saved');
  const after=await quietSnapshot();exactlyNewTemplate(before,after,phase);checkBridgeCount(2);
  await goLibrary();await click(by('button[aria-label="研发经理"]'));await expectText('官方模板 · 只读');
  assert.equal((await wait(field('名称','input','.wy-bot-editor'))).value,officialBefore.revision.config.name);
  await click(tab('工作规范'));assert.equal((await wait(field('SOP.md · 工作步骤与协作规范','textarea','.wy-bot-editor'))).value,officialBefore.revision.config.sop);
  await shot('B003-official-original-after-AI');const original=await officialSame();
  return {proof,before,afterAdopt,after,actualAdoption:true,actualExplicitSave:true,saved:saved.physical,original};
}
async function b010Precondition(){
  const sourceTeams=await readTeams(C.p1),targetTeams=await readTeams(C.p2);assert.equal(targetTeams.length,0);
  const teams=sourceTeams.filter(t=>t.state==='active');assert.equal(teams.length,1);const t=teams[0];
  const workCount=sql('SELECT count(*) n FROM bot_works WHERE project_id='+q(C.p1.id)+' AND team_id='+q(t.id))[0].n;
  const privateMemory=sql("SELECT count(*) n FROM bot_memories WHERE project_id="+q(C.p1.id)+" AND team_id="+q(t.id)+" AND owner_kind='private'")[0].n;
  const reviews=t.members.filter(m=>m.revision.review?.kind==='required'&&t.members.some(b=>b.id===m.revision.review.reviewerInstanceId&&b.id!==m.id)).map(m=>({a:m.id,b:m.revision.review.reviewerInstanceId,revisionId:m.revision.id}));
  const full=workCount>0&&privateMemory>0&&reviews.length>0;
  assert(full||A.allowPartialB010Precondition===true,'Original C1 history/actual B/private memory absent; no paid test until coordinator explicitly permits partial');
  b010P1Before={team:t,stable:digest(t),workCount,privateMemory,reviews,full};return {sourceTeamId:t.id,sourceGroupId:t.groupId,sourceConfigRevision:t.configRevision,sourceDigest:b010P1Before.stable,workCount,privateMemory,reviewBindings:reviews,formalC1Full:full,targetTeamCount:0};
}
async function cancelTeam(){
  const pre=await b010Precondition(),before=await quietSnapshot(),templates=await readTemplates();
  await goP2();await selectorValue(field('来源','select','.wy-project-bots'),'ai',{tabFrom:{spec:field('项目团队名称','input','.wy-project-bots')},backwards:true,limit:3});
  await expectText('AI 辅助团队草稿');
  const proof=await generate(2);
  const expectedCatalog=templates.filter(t=>t.state==='active').map(t=>({id:t.id,revisionId:t.revision.id,name:t.revision.config.name,description:t.revision.config.description,roleKeys:t.revision.config.roleKeys}));
  assert.equal(proof.bridge.catalogDigest,digest(expectedCatalog),'Actual team request used only exact synthetic template directory and current versions');
  // Actual preview/selection remains a draft. The form must not have taken
  // any candidate members or created an official team behind the user.
  await expectText('已选成员（0）');const during=await quietSnapshot();same(before,during,'Team preview creates no project, template, team, member, Work, Run, task, memory or grant');
  assert.equal((await readTeams(C.p2)).length,0);assert.equal(digest((await readTeams(C.p1)).find(t=>t.id===b010P1Before.team.id)),b010P1Before.stable);
  await click(button('取消草稿',panel));await until(()=>observe(()=>!document.querySelector('[data-testid=bot-ai-draft]')),Boolean,'actual team draft cancel');
  const after=await quietSnapshot();same(before,after,'Unconfirmed team draft leaves P2 and all original data unchanged');
  assert.equal((await readTeams(C.p2)).length,0);same(templates.map(stableTemplate), (await readTemplates()).map(stableTemplate),'No hidden official/custom template inserted or changed');
  checkBridgeCount(3);await shot('B010-AI-cancelled-empty-target');
  return {pre,proof,before,during,after,actualCancelledNoConfirmation:true,actualTargetTeamCount:0,noExtraMemberTemplate:true};
}
async function copyPreview(){
  const before=await quietSnapshot(),p=b010P1Before.team;await goP2();
  const sources=await app.invoke('botTeams.copySources',{projectId:C.p2.id}),source=sources.find(t=>t.projectId===C.p1.id&&t.id===p.id);
  assert(source&&source.configRevision===p.configRevision);
  await selectorValue(field('来源','select','.wy-project-bots'),'copy:'+p.id,{});await wait(by('[data-testid=bot-copy-team]'));
  const preview=await observe(()=>{
    const el=document.querySelector('[data-testid=bot-copy-team]');return {notice:el?.innerText?.split('\n').slice(0,3).join('\n'),members:[...el.querySelectorAll('input[type=checkbox][aria-label^="复制成员 "]')].map(e=>({label:e.getAttribute('aria-label'),checked:e.checked})),lead:[...el.querySelectorAll('input[name=wy-copy-lead]')].map(e=>({checked:e.checked,label:e.closest('.wy-bot-select-row')?.querySelector('small[title]')?.getAttribute('title')})),confirm:[...el.querySelectorAll('button')].some(e=>e.textContent.trim()==='确认复制到本项目')};
  });
  assert(preview.confirm&&preview.members.length===source.members.length&&preview.members.every(m=>m.checked));assert.equal(preview.lead.filter(x=>x.checked).length,1);assert.equal(preview.lead.find(x=>x.checked).label,source.leadInstanceId);
  for(const m of source.members)assert(preview.members.some(v=>v.label.endsWith(' '+m.id)));
  await shot('B010-copy-preview-original-source-only');
  // Prior DEV25 performed step 3. Do not write a second, redundant team or
  // claim this preview as a confirmed copy. Exact P2 remains unchanged.
  assert.equal((await readTeams(C.p2)).length,0);assert.equal(digest((await readTeams(C.p1)).find(t=>t.id===p.id)),b010P1Before.stable);
  const after=await quietSnapshot();same(before,after,'Unconfirmed current copy preview leaves both projects unchanged');checkBridgeCount(3);
  return {sourceTeamId:source.id,sourceRevision:source.configRevision,selectedSourceMemberIds:source.members.map(x=>x.id),leadSourceId:source.leadInstanceId,preview,before,after,confirmedHere:false,step3:'See independent prior DEV25 real App copy + restart evidence'};
}
function previousEvidence(){
  const archive=join(source,'docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV25_20261208/DEV24-E-team-A-ready');
  // Frozen overlay need not contain historical evidence. Use the immutable
  // expected SHA of the already archived safe evidence, not a database copy.
  const canonicalArchive=resolve('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV25_20261208/DEV24-E-team-A-ready');
  for(const [n,h] of [['formal-dev25-team-a-report.json','ace3dfc023ed2c370a0a3284596b8fe873d00ce709ea004e449857e4e319965b'],['B010-corrected-readback.json','08bb5affc06aea35fc065e76c15e6bfb2cb81aca255a72826264c42f68311f78']]){
    const path=existsSync(join(archive,n))?join(archive,n):join(canonicalArchive,n);
    if(!existsSync(path)){result.priorEvidence.push({name:n,expectedSha256:h,verified:false,reason:'Archived evidence not found'});continue;}
    const actual=shaFile(path);result.priorEvidence.push({path,expectedSha256:h,actualSha256:actual,verified:actual===h,scope:'B010 steps 2-3 actual prior DEV25; not actual AI provider'});
  }save();
}
try{
  preflightPhysical();previousEvidence();await boot('first-actual');result.state='running';save();
  // Full original C1 readiness is checked before ANY charge, not reconstructed after.
  result.b010Preflight=await b010Precondition();save();
  await beginStep('B003-official-copy',officialCopy);
  await beginStep('B003-cancel',cancelBot);
  await beginStep('B003-adopt',adoptBot);
  await beginStep('B010-team-cancel',cancelTeam);
  if(config.options?.copyPreviewAfterCancel!==false)await beginStep('B010-copy-preview',copyPreview);
  const finalBefore=await quietSnapshot();await quit('first-normal-exit');
  if(config.options?.verifyRestart!==false){
    phase='normal-restart-readback';await boot('same-physical-restart');
    await beginStep(phase,async()=>{
      const one=await readTemplate(copyTemplate.id),two=await readTemplate(adoptedTemplate.id);
      same(stableTemplate(copyTemplate),stableTemplate(one),'Copy ID/version/config unchanged on actual App reopen');
      same(stableTemplate(adoptedTemplate),stableTemplate(two),'AI adopted ID/version/source receipt unchanged on actual App reopen');
      const official=await officialSame();assert.equal((await readTeams(C.p2)).length,0);const s=(await readTeams(C.p1)).find(t=>t.id===b010P1Before.team.id);
      assert.equal(digest(s),b010P1Before.stable);same(finalBefore,await quietSnapshot(),'No implicit extra save/work or permission on restart');
      await goLibrary();await click(by('button[aria-label='+JSON.stringify(two.revision.config.name)+']'));await expectText('AI 草稿真实来源：'+model+' · '+two.origin.draftSource.contentDigest.slice(0,14));await shot('B003-restarted-actual-source');
      await goP2();await expectText('创建项目数字员工团队');await shot('B010-restarted-empty-project');
      checkBridgeCount(3);return {copyId:one.id,copyRevisionId:one.revision.id,adoptedId:two.id,adoptedRevisionId:two.revision.id,origin:two.origin,official,samePhysicalDatabase:identity(db),targetTeamCount:0};
    });await quit('restart-normal-exit');
  }
  result.state='observed-pass-selected-E-boundaries';result.formalNote='B003 and B010 actual AI observations only. Integrate distinct prior U/I and prior real copy step3; do not count observations as whole cases automatically.';
}catch(e){
  result.state='observed-fail-or-blocked';result.failure={phase,error:errorSafe(e),noProviderRetry:true,issuedIntents:result.paidIntents.length};
  if(app)try{await shot('failure-'+String(phase).replaceAll(/[^a-zA-Z0-9_-]/g,'-'));}catch{}
  if(app)try{await quit('failure-normal-release');}catch(releaseError){result.releaseFailure=errorSafe(releaseError);}
  process.exitCode=1;
}finally{
  try{result.bridgeReceipts=bridgeRows();result.bridgeReceiptFileSha256=shaFile(bridgePath);}catch(e){result.bridgeReadError=errorSafe(e);process.exitCode=1;}
  result.bridgeOwnerRelease='Separate coordinator-owned bridge must close its original listener and retain bounded receipt. Driver never owns or terminates another process.';
  result.finishedAt=new Date().toISOString();save();
  saveJSON(join(output,'driver-finished.json'),{runId:config.runId,state:result.state,finishedAt:result.finishedAt,receiptFileSha256:result.bridgeReceiptFileSha256,appRelease:result.release.map(r=>({label:r.label,pid:r.pid,cleanNormalExit:r.cleanNormalExit})),paidIntents:result.paidIntents.length});
  console.log(JSON.stringify({state:result.state,steps:result.steps.map(s=>({phase:s.phase,state:s.state})),failure:result.failure,paidIntents:result.paidIntents.length,release:result.release.map(r=>({pid:r.pid,cleanNormalExit:r.cleanNormalExit})),output},null,2));
}
