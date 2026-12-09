import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync,realpathSync,statSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const prep=realpathSync(dirname(fileURLToPath(import.meta.url))),root=realpathSync(join(prep,'run'));
const runId='B003B010-DEV34-actual',model='claude-opus-5-5',token='wy-public-synthetic-b003-b010-draft',cipher='WY-B003-B010-DRAFT-PUBLIC-CIPHER-ONLY-v1';
assert(prep==='/private/tmp/willyou-b003-b010-prep-fr11O2'&&process.env.WY_DRAFT_SETUP_APPROVED===runId);
assert(!Object.keys(process.env).some(k=>/(?:API.?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|^ANTHROPIC_|^OPENAI_|^CLAUDECODE|^CLAUDE_CODE_)/i.test(k)));
const common='/private/tmp/willyou-bot-development.g3HVpS',source=join(common,'DEV34-source'),manifest=join(common,'DEV34-source-manifest.json'),appPath=join(common,'DEV34-release/mac-arm64/WillYou.app'),exe=join(appPath,'Contents/MacOS/WillYou'),asar=join(appPath,'Contents/Resources/app.asar'),harness=join(source,'scripts/lib/electron-harness.mjs');
const packageInfo={source,manifest,manifestSha256:'da9dfba6325cae9481499140e83297a2162a550c69175a5bd27126a3a06d4b96',app:appPath,asarSha256:'90d1dfebf6023ac19255308374a9224a0d89ef7680af62d84f31d65442ac2f59',executableSha256:'dc74a0654f7071481c2aa8bd6b6c5ff428cd7c828e7794139a91316dcdd40e5c',harnessSha256:'4038a1063125c5c906b3da66780cb7d60494d3d5122c968c9e942caba7b3df69'};
const sha=v=>createHash('sha256').update(v).digest('hex'),shaFile=p=>sha(readFileSync(p));
for(const [p,expected] of [[manifest,packageInfo.manifestSha256],[asar,packageInfo.asarSha256],[exe,packageInfo.executableSha256],[harness,packageInfo.harnessSha256]])assert.equal(shaFile(p),expected);
for(const p of JSON.parse(readFileSync(join(prep,'source-contract.json'),'utf8')).paths)assert.equal(shaFile(join(source,p.path)),p.sha256);
const home=realpathSync(join(root,'home')),data=realpathSync(join(root,'userData')),db=join(data,'smartdd.db'),p1Root=realpathSync(join(root,'P1')),p2Root=realpathSync(join(root,'P2'));
assert(!existsSync(db)&&!existsSync(join(root,'setup-result.json'))&&!existsSync(join(prep,'runtime-config.json')));
const ready=JSON.parse(readFileSync(join(root,'bridge-ready.json'),'utf8'));assert.equal(ready.runId,runId);assert.equal(ready.setupConnectivity.maximumRealCalls,1);assert.equal(ready.maxCalls,3);
const ep=new URL(ready.endpoint);assert(ep.protocol==='http:'&&ep.hostname==='127.0.0.1'&&ep.port);
const {openElectron,pause}=await import(pathToFileURL(harness).href);
const result={schema:1,runId,publicOnly:true,scope:'Non-accepted setup fixture only: actual production project/team/review/memory/cancelled Work; one approved actual supplier connectivity probe, no draft/no Native run; no acceptance action via RPC',startedAt:new Date().toISOString(),package:packageInfo,steps:[]};
const write=(p,o)=>writeFileSync(p,JSON.stringify(o,null,2)+'\n',{mode:0o600});const save=()=>write(join(root,'setup-result.json'),result);
const env={HOME:home,SMARTDD_CLI_HOME:home,SMARTDD_USER_DATA:data,TMPDIR:join(root,'tmp'),XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data'),XDG_CACHE_HOME:join(root,'cache'),CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),ZDOTDIR:home,DISABLE_AUTOUPDATER:'1',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',http_proxy:'http://127.0.0.1:1',https_proxy:'http://127.0.0.1:1',all_proxy:'http://127.0.0.1:1',no_proxy:'localhost,127.0.0.1'};
const identity=p=>{const s=statSync(p,{bigint:true});return {dev:String(s.dev),ino:String(s.ino)};};
const q=s=>"'"+s.replaceAll("'","''")+"'";
const sql=statement=>{const raw=execFileSync('/usr/bin/sqlite3',['-readonly','-json',db,statement],{encoding:'utf8',timeout:10000}).trim();return raw?JSON.parse(raw):[];};
const safe=e=>String(e?.message??e).replace(/(?:Bearer|api-key|x-api-key)\s*[:=]?\s*[^\s,;]+/gi,'[redacted]').slice(0,2500);
let app,target,pidStart,seam=false,p1,p2,profile,provider,setupOK=false;
async function guard(){assert(app&&target);assert.equal(execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim(),pidStart);const t=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(t.targetId,target.targetId);assert.equal(t.url,target.url);}
async function invoke(name,...args){await guard();return app.invoke(name,...args);}
async function step(name,fn){const r={name,state:'running',at:new Date().toISOString()};result.steps.push(r);save();try{r.actual=await fn();r.state='observed-pass';save();return r.actual;}catch(e){r.state='observed-fail';r.error=safe(e);save();throw e;}}
writeFileSync(join(p1Root,'README.txt'),'Only synthetic fixture P1. No real or personal data.\n',{mode:0o600});writeFileSync(join(p2Root,'README.txt'),'Only synthetic independent fixture P2. No real or personal data.\n',{mode:0o600});
try{
  app=await openElectron({userData:data,executable:exe,cwd:source,inspectMain:true,env});
  const info=await app.mainEvaluate("(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return {pid:process.pid,executable:process.execPath,data:E.app.getPath('userData'),home:process.env.HOME,packaged:E.app.isPackaged}})()",{label:'fresh-synthetic-fixture-identity',synchronous:true});
  assert(info.packaged&&info.pid===app.processId&&info.executable===exe&&info.data===data&&info.home===home);
  target=(await app.cdp('Target.getTargetInfo')).targetInfo;assert.equal(new URL(target.url).pathname,asar+'/out/renderer/index.html');pidStart=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();
  result.identity={info,target,pidStart};save();
  const e="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+"||process.env.HOME!=="+JSON.stringify(home)+")throw Error('Wrong owned fixture');const S=E.safeStorage,o=[S.isEncryptionAvailable,S.encryptString,S.decryptString],token="+JSON.stringify(token)+",marker=Buffer.from("+JSON.stringify(cipher)+");S.isEncryptionAvailable=()=>true;S.encryptString=v=>{if(v!==token)throw Error('Only exact public test sentinel');return Buffer.from(marker)};S.decryptString=v=>{if(!Buffer.isBuffer(v)||!v.equals(marker))throw Error('Only exact public fixture ciphertext');return token};globalThis.__wyDraftPublicRestore=()=>{[S.isEncryptionAvailable,S.encryptString,S.decryptString]=o;delete globalThis.__wyDraftPublicRestore;return true};let rejectEncrypt=false,rejectDecrypt=false;try{S.encryptString('other-public-test-sentinel')}catch{rejectEncrypt=true}try{S.decryptString(Buffer.from('other-public-test-bytes'))}catch{rejectDecrypt=true}return {roundTrip:S.decryptString(S.encryptString(token))===token,rejectEncrypt,rejectDecrypt}})()";
  new Function('return '+e);const sr=await app.mainEvaluate(e,{label:'exact-public-storage-fixture',synchronous:true});seam=true;assert(sr.roundTrip&&sr.rejectEncrypt&&sr.rejectDecrypt);result.publicStorage={scope:'Exact public synthetic sentinel only; not actual system credential qualification',...sr};save();
  assert.equal(sql('SELECT count(*) n FROM ai_providers')[0].n,0);assert.equal(sql('SELECT count(*) n FROM app_secrets')[0].n,0);
  await step('C1-real-business-preconditions',async()=>{
    p1=await invoke('projects.create',{name:'本轮合成源项目',description:'独立合成验收资料；非真实项目。',aliases:[],rulesPath:null},[{label:'合成P1',path:p1Root}]);
    p2=await invoke('projects.create',{name:'本轮合成目标项目',description:'新独立合成 P2；未创建团队。',aliases:[],rulesPath:null},[{label:'合成P2',path:p2Root}]);
    assert(p1.id&&p2.id&&p1.id!==p2.id);
    const templates=await invoke('botConfig.templates',{includeArchived:false}),names=['研发经理','研发工程师','测试工程师（QA）'],chosen=names.map(n=>templates.find(t=>t.origin.kind==='official'&&t.revision.config.name===n));assert(chosen.every(Boolean));
    const slots=chosen.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
    let team=await invoke('botTeams.createTeam',{projectId:p1.id,name:'合成源团队 P1',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
    const source={projectId:p1.id,teamId:team.id},lead=team.members.find(m=>m.id===team.leadInstanceId),author=team.members.find(m=>m.templateId===chosen[1].id),reviewer=team.members.find(m=>m.templateId===chosen[2].id);assert(lead&&author&&reviewer&&author.id!==reviewer.id);
    await invoke('botTeams.updateMember',{...source,instanceId:author.id,expectedRevisionId:author.revision.id,config:{...author.revision.config,sop:author.revision.config.sop+'\n本轮合成自有流程：记录纸质清单差异，人工复核。'},review:{kind:'required',reviewerInstanceId:reviewer.id}});
    team=await invoke('botTeams.team',source);assert(team.members.some(m=>m.id===author.id&&m.revision.review.kind==='required'&&m.revision.review.reviewerInstanceId===reviewer.id));
    const privateMemory=await invoke('botMemory.create',{...source,owner:{kind:'private',instanceId:author.id},clientRequestId:randomUUID(),memory:{title:'本轮合成个人记忆',category:'project-fact',markdown:'仅为隔离源项目保存的合成 P1 标记。'}});
    const teamMemory=await invoke('botMemory.create',{...source,owner:{kind:'team'},clientRequestId:randomUUID(),memory:{title:'本轮合成团队记忆',category:'policy',markdown:'仅本轮 P1；不可继承到其他项目。'}});
    const origin={kind:'group',groupId:team.groupId},dir=sql('SELECT id,path FROM project_dirs WHERE project_id='+q(p1.id)).find(x=>x.path===p1Root);assert(dir);
    const w=await invoke('botWorks.createDraft',{...source,origin,clientRequestId:randomUUID(),directoryId:dir.id,requirement:{title:'本轮合成历史清单事项',markdown:'仅准备前置，不执行任何实际工作。',workTypeId:null,acceptanceCriteria:[],attachments:[]}});
    const historical=await invoke('botWorks.cancelDraft',{...source,origin,workId:w.id,expectedRevisionId:w.requirement.id});
    assert(historical.state==='cancelled'&&historical.run===null);
    assert.equal((await invoke('botTeams.list',{projectId:p2.id,includeArchived:true})).length,0);
    return {p1:{id:p1.id,name:p1.name,root:p1Root},p2:{id:p2.id,name:p2.name,root:p2Root},teamId:team.id,groupId:team.groupId,teamConfigRevision:team.configRevision,lead:lead.id,author:author.id,reviewer:reviewer.id,privateMemoryId:privateMemory.id,teamMemoryId:teamMemory.id,historicalWork:{id:historical.id,state:historical.state,requirementId:historical.requirement.id,digest:historical.requirement.digest,run:null},boundary:'Actual production services/SQLite fixture; cancelled historical Work, no actual Native/accepted-run claim'};
  });
  await step('actual-model-connectivity-and-unique-profile',async()=>{
    const connected=await invoke('providerSetup.connect',{name:'本轮独立实际 Opus 草稿验证',preset:null,endpoints:{anthropic:ready.endpoint},key:token,authType:'bearer',models:[{id:model,name:model,contextWindow:400000,offline:false,availability:{claude:'untested',codex:'untested'},claude:{reasoningLevels:['high'],defaultReasoning:'high'}}],recommended:{claude:model}});
    assert(connected.ok,'Actual original Model Hub connectivity failed, not reissued');provider=connected.value;
    const offered=provider.models.find(m=>m.id===model);assert.equal(offered?.availability.claude,'available');
    const nativePath='/Users/liubu/.local/share/claude/versions/2.1.334';assert(existsSync(nativePath));await invoke('agents.customToolPath','claude',nativePath);
    const tools=await invoke('agents.tools'),cli=tools.find(t=>t.kind==='claude'&&t.installed&&(t.customPath??t.executable)===nativePath);assert(cli,'Specific installed tool missing');
    profile=await invoke('agents.save',{name:'独立 Opus 草稿 Profile',toolId:cli.id,source:'provider',providerId:provider.id,models:[model],defaultModel:model,homeVisible:true,isDefault:true,nameCustomized:true});
    assert(profile.available&&profile.kind==='claude'&&profile.providerId===provider.id&&profile.source==='provider');assert.deepEqual(profile.models,[model]);
    const actual=(await invoke('agents.list')).filter(v=>v.available&&v.source==='provider'&&v.models.length);assert.equal(actual.length,1);assert.equal(actual[0].id,profile.id);
    assert.equal(sql('SELECT count(*) n FROM app_secrets')[0].n,1);assert.equal(sql('SELECT count(*) n FROM ai_providers')[0].n,1);
    const probe=readFileSync(join(root,'bridge-setup-receipts.jsonl'),'utf8').trim().split('\n').map(JSON.parse);assert.equal(probe.length,1);assert(probe[0].complete&&probe[0].status>=200&&probe[0].status<300&&probe[0].stream===true&&probe[0].retryCount===0);
    assert.equal(statSync(join(root,'bridge-receipts.jsonl')).size,0);
    return {providerId:provider.id,profileId:profile.id,model,tool:{id:cli.id,path:cli.customPath??cli.executable,version:cli.version},actualModelAvailability:offered.availability.claude,productionCheck:offered.checks?.claude,bridgeProbe:probe[0]};
  });
  const terminal=sql("SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')")[0].n;assert.equal(terminal,0);
  assert.equal(sql('SELECT count(*) n FROM bot_work_runs')[0].n,0);assert.equal(sql('SELECT count(*) n FROM tasks')[0].n,0);assert.equal(sql('SELECT count(*) n FROM bot_native_profile_probes')[0].n,0);
  setupOK=true;
}catch(e){result.error=safe(e);process.exitCode=1;}finally{
  if(app){
    try{await guard();if(seam){assert.equal(await app.mainEvaluate("(()=>globalThis.__wyDraftPublicRestore?.()===true)()",{label:'restore-public-storage-fixture',synchronous:true}),true);result.publicStorageRestored=true;seam=false;}
      const quit="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+JSON.stringify(data)+")throw Error('Wrong App');setTimeout(()=>E.app.quit(),50);return true})()";new Function('return '+quit);await app.mainEvaluate(quit,{label:'own-fixture-normal-quit',synchronous:true});result.normalExit=await app.waitForExit(45000);
    }catch(e){result.exitError=safe(e);}
    let after;try{await app.close();after=execFileSync('/bin/ps',['-p',String(app.processId),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim();}catch{after='absent';}
    result.pidAfter=after;result.appReleased=result.normalExit?.code===0&&result.normalExit?.signal===null&&after==='absent'&&!seam;
    const log=app.logs();result.appLog={bytes:Buffer.byteLength(log),sha256:sha(log),fullRawNotRetained:true};app=null;
  }
  setupOK=setupOK&&result.appReleased===true;
  result.state=setupOK?'ready':'failed-or-blocked';result.finishedAt=new Date().toISOString();save();
  if(setupOK){
    const dbIdentity=identity(db),dataIdentity=identity(data),fixture={schema:1,runId,syntheticOnly:true,publicTokenOnly:true,noActiveNative:true,userData:data,home,dbIdentity,dataIdentity,providerId:provider.id,profileId:profile.id,p1Id:p1.id,p2Id:p2.id,publicStorageMode:'exact-public-test-sentinel',fixtureGenerationEvidence:{path:join(root,'setup-result.json'),sha256:shaFile(join(root,'setup-result.json'))}};
    const fixturePath=join(root,'fixture.json');write(fixturePath,fixture);
    const config={schema:1,runId,runRoot:root,approval:{uiExclusive:true,threeDraftCallsAuthorized:true,allowNativeForegroundOnExactPid:true,publicStorageFixtureAuthorized:true,allowPartialB010Precondition:false},package:packageInfo,fixture:{home,userData:data,dbIdentity,dataIdentity,receiptPath:fixturePath,receiptSha256:shaFile(fixturePath),p1:{id:p1.id,name:p1.name,root:p1Root},p2:{id:p2.id,name:p2.name,root:p2Root},publicStorage:{mode:'exact-public-test-sentinel',token,cipher}},bridge:{endpoint:ready.endpoint,receiptPath:join(root,'bridge-receipts.jsonl'),readyPath:join(root,'bridge-ready.json'),expectedPath:'/v1/messages',providerId:provider.id,profileId:profile.id,model,maxCalls:3},options:{backgroundKeyboardFirst:true,verifyRestart:true,copyPreviewAfterCancel:true}};
    write(join(prep,'runtime-config.json'),config);
  }else{write(join(root,'setup-stopped'),{state:result.state,error:result.error});process.exitCode=1;}
  console.log(JSON.stringify({state:result.state,steps:result.steps.map(s=>({name:s.name,state:s.state,error:s.error})),error:result.error,exit:result.normalExit,pidAfter:result.pidAfter,config:setupOK?join(prep,'runtime-config.json'):null}));
}
