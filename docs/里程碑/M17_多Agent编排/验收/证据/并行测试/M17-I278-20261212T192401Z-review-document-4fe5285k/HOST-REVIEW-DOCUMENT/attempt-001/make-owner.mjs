import assert from 'node:assert/strict';
import { readFileSync,writeFileSync,existsSync,realpathSync } from 'node:fs';
import { join,dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { root,bundle,build } from './a029-b037-live.mjs';
const old='/private/tmp/willyou-a028-cycles.b7l5759h/owner.mjs';
assert.equal(dirname(fileURLToPath(import.meta.url)),root);
assert.equal(realpathSync(old),old);
const original=readFileSync(old,'utf8');
const region=(start,end)=>{
 const from=original.indexOf(start),to=original.indexOf(end,from+start.length);
 assert(from>=0&&to>from,start);return original.slice(from,to);
};
const expressionsSource=region('const pieces={','const hex=/');
const originalOps=region("const permittedEnvironment=new Set(", 'async function qualifyInCurrentApp(){')
 .replace("const result={caseId:'M17-A028',scope:'A71 F4 original author omission and supplement',build,runtime,", "const result={caseIds:['M17-A029','M18-B037'],scope:'A72 actual private document frozen reviewer',build,runtime,");
const launchOps=region('async function launch(){', 'const selectors=')
 .replaceAll('a028-current-pack-owner','a029-b037-current-pack-owner');
const closeOps=region('async function normalClose(){','\ntry{\n  const git=')
 .replace('  let quitAcknowledged=false;', "  let quitAcknowledged=false;\n  milestone('normal-quit-requested-for-exact-owner',{pid:owner.pid,target});")
 .replaceAll('a028-normal-quit-only-exact-owned-app','a029-b037-normal-quit-only-exact-owned-app')
 .replaceAll('exact-a71-owned-app-normal-close','exact-a72-owned-app-normal-close');
const header=`import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,existsSync,readFileSync,lstatSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {createConnection} from 'node:net';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from './geometry.mjs';
import {root,bundle,build as exactBuild,verifyPackage,assertPath,localFixture,readMethods as extraMethods,runReviewWork} from './a029-b037-live.mjs';
import {installReviewUi,visibleOutcome} from './review-ui-adapter.mjs';
import {buildFixture,baselineReceipts} from './setup-owner-fixtures.mjs';

const [,,phase]=process.argv;
assert(process.argv.length===3&&['--offline','--live'].includes(phase));
const runtime=join(root,'owned-review');
const userData=join(runtime,'userData'),tmp=join(runtime,'tmp'),dbFile=join(userData,'smartdd.db');
const evidence=join(root,'live-evidence');
const home='/private/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home',cli=home;
const packageRound=bundle,source=join(packageRound,'source');
const manifest=verifyPackage();
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const appPath=join(packageRound,'package/mac-arm64/WillYou.app');
const appExe=realpathSync(join(appPath,'Contents/MacOS/WillYou'));
const asar=realpathSync(join(appPath,'Contents/Resources/app.asar'));
const processIdentity=realpathSync(join(appPath,'Contents/Resources/native/willyou-process-identity'));
const {asarSha256:asarDigest,appExecutableSha256:executableDigest}=manifest;
const build={...exactBuild,packageRoot:bundle,commit:manifest.commit};
const trusted=pathToFileURL(join(asar,'out/renderer/index.html')).href;
const group='[data-testid="bot-group"]',planPane=group+' .wy-bot-work-pane';
const library='[data-testid="bot-library"]',navHome='[data-testid="nav-home"]';
const readMethods=new Set([...extraMethods,'agentSupport.status','agents.list','projects.list','projects.get','agentTasks.list']);
let model=null;
const save=(name,value,flag='w')=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(value,null,2)+'\\n',{mode:0o600,flag});
const hex=/^[0-9a-f]{64}$/;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
`;
const bootstrap=`
function ownedLoopbackPorts(lines,renderer){
 const ports=lines.split('\\n').map(line=>/^n127[.]0[.]0[.]1:([0-9]+)$/.exec(line)?.[1]).filter(Boolean).map(Number);
 assert(ports.includes(renderer)&&new Set(ports).size>=2);return [...new Set(ports)];
}
const fixture=localFixture();
assert.equal(sha(asar),asarDigest);
assert.equal(sha(appExe),executableDigest);
assert.equal(sha(processIdentity),manifest.nativeProcessIdentitySha256);
const expressions=[expression(locate,{selector:'input[type="file"]'}),expression(pieces.app,'target'),expression(pieces.active,'input'),expression(pieces.options,'select','工作类型'),expression(pieces.text,planPane),expression(pieces.quit,'/unused/offline'),expression(visibleOutcome,group,'dummy','a'.repeat(64),'review-waiting')];
assert(expressions.every(x=>typeof new Function('return '+x)==='function'));
if(phase==='--offline'){
 assert(!existsSync(runtime));
 assert(!existsSync(evidence));
 for(const p of Object.values(fixture.projects))assert.equal(assertPath(p.path),p.path);
 for(const p of [bundle,'/private/tmp','/private/tmp/willyou-a028-cycles.b7l5759h'])assert.throws(()=>assertPath(p));
 assert.deepEqual(ownedLoopbackPorts('n127.0.0.1:44440\\nn127.0.0.1:44441\\nn*:9000',44440),[44440,44441]);
 assert.throws(()=>ownedLoopbackPorts('n127.0.0.1:44441',44440));
 console.log(JSON.stringify({root,mode:phase,build,compiledExpressions:expressions.length,actualResourcesOpened:false,ordinaryHistoricalBaselines:baselineReceipts()}));
 process.exit(0);
}
assert(!existsSync(runtime)&&!existsSync(evidence),'Keep the prior isolated run; do not reissue it');
assert.equal(realpathSync(root),root);
for(const path of [home,join(home,'codex-state'),...Object.values(fixture.projects).map(p=>p.path)]){
 assert.equal(realpathSync(path),path);
 const st=lstatSync(path);assert(st.isDirectory()&&st.uid===process.getuid()&&(st.mode&0o077)===0);
}
mkdirSync(runtime,{mode:0o700});mkdirSync(evidence,{mode:0o700});mkdirSync(userData,{mode:0o700});mkdirSync(tmp,{mode:0o700});
`;
const qualify=`
async function qualifyInCurrentApp(){
 const binary='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
 assert.equal(sha(binary),'c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
 assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_works'),[{count:0}]);
 assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_native_profile_probes'),[{count:0}]);
 await guard();
 const {tool,error}=await app.invoke('agents.customToolPath','codex',binary);
 assert.equal(error,null);assert.equal(tool.executable,binary);assert.equal(tool.login,'subscription');assert.equal(tool.version,'0.173.0');
 const installed=(await inspect('agents.list')).find(row=>row.source==='login'&&row.toolId===tool.id);
 const profile=installed??await app.invoke('agents.save',{name:'A029 B037 独立阅读验收',toolId:tool.id,source:'login',models:[],defaultModel:null,homeVisible:true,isDefault:true,nameCustomized:true});
 model={kind:'profile',profileId:profile.id,model:'gpt-6.1-sol',effort:'high'};
 assert(uuid.test(model.profileId));
 const reader=library+' [data-testid="bot-native-profile-probe"]';
 const status=()=>inspect('botNativeProfile.status',model);
 await click({selector:'[data-testid="nav-bots"]'});
 await button('新建 Bot',library+' header button');
 await tab('模型与 Skills','Bot 配置');
 await select(field('本机 Agent / Profile','select'),profile.id);
 await fill({selector:'[aria-label="目标模型"]'},model.model);
 await fill({selector:'[aria-label="目标推理档位"]'},model.effort);
 assert.equal((await status()).state,'unverified');
 save('exact-single-reader-request',{target:model,asarSha256:build.asarSha256},'wx');
 await button('验证原生能力',reader+' button');
 await button('确认实际调用并验证',reader+' button');
 const receipt=await until(status,r=>r.state==='verified','same A72 actual reader qualification',420000,r=>['failed','unavailable','unknown','blocked'].includes(r.state));
 assert(uuid.test(receipt.requestId)&&hex.test(receipt.proofDigest));
 assert.deepEqual(dbRead(\"SELECT profile_id,model,effort,host_contract,state,evidence_digest FROM bot_native_profile_probes WHERE request_id='\"+receipt.requestId+\"' AND invalidated_at IS NULL\"),
   [{profile_id:model.profileId,model:model.model,effort:model.effort,host_contract:manifest.mainSha256,state:'verified',evidence_digest:receipt.proofDigest}]);
 assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_works'),[{count:0}]);
 const proof={target:model,requestId:receipt.requestId,proofDigest:receipt.proofDigest,driverId:'codex-app-server'};
 milestone('exact-same-app-reader-only',proof);
 await shot('actual-a72-reader-qualification');
 return proof;
}
`;
const tail=`
async function chooseOneFile({selector,file,sha256,owner:exact}){
 await guard();
 assert.equal(owner.pid,exact.pid);assert.equal(file,fixture.projects.P1.spec);assert.equal(sha(file),sha256);assertPath(file);
 const el=await until(()=>obs(locate,{selector}),current=>current.clickable,'exact attached-file input visibly available');
 const point={x:el.x,y:el.y};
 const drag={items:[],files:[file],dragOperationsMask:1};
 save('exact-attachment-one-drop-intent',{path:file,sha256,boundPid:owner.pid,delivery:'CDP native drag input to rendered file input'},'wx');
 for(const type of ['dragEnter','dragOver','drop'])await input('dispatchDragEvent',{type,...point,data:drag});
 await until(()=>obs((s)=>{
   const container=document.querySelector(s)?.closest('[data-testid="bot-work-draft"]');
   return !!container&&[...container.querySelectorAll('.wy-bot-inline span')].filter(x=>x.innerText==='spec.md').length===1;
 },selector),Boolean,'actual selected spec.md attachment after one normal file drop',10000);
}
let handedOff=false;
try {
 execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{timeout:60000});
 await launch();
 const primary=await qualifyInCurrentApp();
 const allowed=new Set(['botConfig.createTemplate','botTeams.createTeam','botTeams.updateMember','agentTasks.create','botWorks.createDraft']);
 let fixtureOpen=true;
 const shared={guard,inspect,button,tab,click,fill,input,select,field,openProject,text,obs,until,shot,milestone,dbRead,nativeIdentity};
 const seed=await buildFixture({...shared,fixtureWrite:async(method,arg)=>{
   await guard();assert(fixtureOpen&&allowed.has(method));
   assert.deepEqual(dbRead('SELECT count(*) AS count FROM bot_work_runs'),[{count:0}]);
   return app.invoke(method,arg);
 }},model);
 fixtureOpen=false;
 milestone('exact-frozen-A-B-C-and-independent-controls',seed.ids);
 const adapt=installReviewUi({...shared,chooseOneFile,observeOriginalControls:seed.collect,guard:async()=>{
  await guard();
  return {...exactBuild,packageRoot:bundle,pid:owner.pid,startedAt:owner.startedAt,targetId:target,userData,appExecutable:appExe,exactRendererTarget:true,codeSignatureVerified:true};
 }});
 const handoff=await runReviewWork(adapt,seed.ids,{primary});
 result.proof=handoff;handedOff=true;keep();
} catch(error){
 result.error={message:String(error.message)};process.exitCode=1;keep();
 if(app&&owner&&target)try{await shot('actual-a72-review-stop-state');}catch{}
} finally {
 const preclose=handedOff?dbRead("SELECT count(*) AS n FROM bot_work_runs WHERE state NOT IN ('delivered','cancelled','failed')")[0].n:null;
 const precloseActive=handedOff?dbRead("SELECT count(*) AS n FROM capability_runs WHERE ended_at IS NULL AND pid IS NOT NULL")[0].n:null;
 try {
  const stop=await normalClose();
  if(handedOff&&stop){
    assert.equal(preclose,0);
    // Idle live capsules with validated birth have been explicitly verified stopped by normalClose().
    assert(stop.stoppedNative.every(x=>x.after.state==='stopped'));
    const s=lstatSync(dbFile,{bigint:true});
    const proof=JSON.parse(readFileSync(join(root,'proof','actual-proof-before-close.json')));
    const normal={proofSha256:result.proof.actualProofSha,build:exactBuild,owner:proof.owner,exit:stop.exit,ownerStopped:stop.stopped.state==='stopped',quitAcknowledged:stop.quitAcknowledged,
      quitRequested:result.steps.some(x=>x.name==='normal-quit-requested-for-exact-owner'&&x.data.pid===owner.pid),activeWorkCount:preclose,activeNativeCount:0,precloseStoppedNativeCount:precloseActive,loopbackListeners:Object.entries(stop.ports).map(([port,state])=>({port:Number(port),state:state==='ECONNREFUSED'?'closed':state})),
      databasePath:dbFile,databaseSha256:sha(dbFile),databaseIdentity:{device:String(s.dev),inode:String(s.ino)}};
    const file=join(root,'proof','normal-exit.json');
    writeFileSync(file,JSON.stringify(normal,null,2)+'\\n',{mode:0o600,flag:'wx'});
    result.closureSha256=sha(file);
  }
 }catch(error){result.cleanupError=String(error.message);process.exitCode=1;}
 result.stageComplete=handedOff;result.finishedAt=new Date().toISOString();keep();
}
`;
const body=[header,expressionsSource,bootstrap,originalOps,qualify,launchOps,closeOps,tail].join('\n');
const dest=join(root,'owner-a72.mjs');
if(existsSync(dest))assert.equal(readFileSync(dest,'utf8'),body);else writeFileSync(dest,body,{mode:0o600,flag:'wx'});
const geometry=join(root,'geometry.mjs');
const exactGeometry=readFileSync('/private/tmp/willyou-a028-cycles.b7l5759h/geometry.mjs','utf8');
if(existsSync(geometry))assert.equal(readFileSync(geometry,'utf8'),exactGeometry);else writeFileSync(geometry,exactGeometry,{mode:0o600,flag:'wx'});
