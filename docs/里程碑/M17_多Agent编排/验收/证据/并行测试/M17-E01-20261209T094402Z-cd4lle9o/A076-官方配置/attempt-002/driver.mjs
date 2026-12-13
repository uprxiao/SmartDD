import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root=await realpath(process.argv[2]);
assert.match(root,/^\/private\/tmp\/willyou-m17-full-[A-Za-z0-9_-]+$/);
const build=JSON.parse(await readFile(join(root,'package-verification.json'),'utf8'));
const executable=await realpath(join(root,'package/mac-arm64/WillYou.app/Contents/MacOS/WillYou'));
const asar=await realpath(join(root,'package/mac-arm64/WillYou.app/Contents/Resources/app.asar'));
const sha=async path=>createHash('sha256').update(await readFile(path)).digest('hex');
assert.equal(await sha(executable),build.executableSha256);
assert.equal(await sha(asar),build.asarSha256);
const {openElectron}=await import(pathToFileURL(join(root,'source/scripts/lib/electron-harness.mjs')));
const attempt=await mkdtemp(join(root,'ui-'));
const home=await mkdir(join(attempt,'home'),{recursive:true,mode:0o700});
const userData=await mkdir(join(attempt,'user-data'),{recursive:true,mode:0o700});
const cliHome=await mkdir(join(attempt,'cli-home'),{recursive:true,mode:0o700});
await mkdir(join(attempt,'tmp'),{mode:0o700});
for(const k of Object.keys(process.env)){
  if(/^(ANTHROPIC_|OPENAI_|GEMINI_|GOOGLE_AI_|GOOGLE_GEMINI_|ELECTRON_|SMARTDD_(USER_DATA|CLI_HOME|PROBE))/.test(k)) delete process.env[k];
}

const result={scope:'M17 A076 local official seed/config and current packaged App prerequisite',start:new Date().toISOString(),commit:build.commit,asarSha256:build.asarSha256,checks:[],status:'running'};
const put=async ()=>writeFile(join(attempt,'result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
let app;
const fn=(func,...args)=>{
  const expr='('+func.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')';
  new Function('return '+expr);
  return expr;
};
const target=()=>app.cdp('Target.getTargetInfo');
const find=(selector,label)=>fn((selector,label)=>{
  const candidates=[...document.querySelectorAll(selector)].filter(el=>label==null || (el.innerText||'').trim()===label);
  const visible=candidates.filter(el=>el.getClientRects().length>0);
  if(visible.length!==1)return null;
  const el=visible[0],r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  if(r.width<=0||r.height<=0||el.matches(':disabled,[aria-disabled=true]')||!el.contains(document.elementFromPoint(x,y)))return null;
  return {x,y};
},selector,label);
async function click(selector,label=null){
  const current=(await target()).targetInfo;
  assert.equal(current.targetId,result.targetId);
  const expr=find(selector,label);
  await app.waitFor('Boolean('+expr+')',10000);
  const point=await app.evaluate(expr);
  assert(point);
  for(const type of ['mouseMoved','mousePressed','mouseReleased']){
    await app.cdp('Input.dispatchMouseEvent',{type,...point,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});
  }
}

try{
  app=await openElectron({
    userData, executable, cwd:join(root,'source'), inspectMain:true,
    env:{HOME:home,CFFIXED_USER_HOME:home,XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local','share'),XDG_CACHE_HOME:join(home,'.cache'),SMARTDD_CLI_HOME:cliHome,TMPDIR:join(attempt,'tmp')},
  });
  const info=(await target()).targetInfo;
  assert.match(info.url,/^file:.*\/Contents\/Resources\/app\.asar\/out\/renderer\/index\.html(?:[?#]|$)/);
  result.targetId=info.targetId;
  const targetLiteral=JSON.stringify(result.targetId);
  const identityExpr=`(()=>{
    const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    const contents=E.webContents.fromDevToolsTargetId(${targetLiteral});
    if(!contents||contents.isDestroyed())throw Error('Owned renderer target required');
    const ownsTarget=view=>view instanceof E.WebContentsView&&view.webContents===contents||view.children.some(ownsTarget);
    return {
      userData:E.app.getPath('userData'),pid:process.pid,executable:process.execPath,home:process.env.HOME,
      targetUrl:contents.getURL(),
      displays:E.screen.getAllDisplays().map(d=>d.bounds),
      windows:E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&ownsTarget(w.contentView)).map(w=>w.getBounds()),
    };
  })()`;
  new Function('return '+identityExpr);
  const identity=await app.mainEvaluate(identityExpr,{label:'acceptance-verify-isolated-process',synchronous:true});
  assert(identity.userData===userData&&identity.home===home&&identity.pid===app.processId&&await realpath(identity.executable)===executable);
  result.processId=identity.pid;
  result.displayCount=identity.displays.length;
  assert.equal(identity.targetUrl,info.url);
  assert.equal(identity.windows.length,1);
  const [window]=identity.windows;
  assert(identity.displays.some(d=>window.x<d.x+d.width&&window.x+window.width>d.x&&window.y<d.y+d.height&&window.y+window.height>d.y));
  result.checks.push('isolated-app-and-target-confirmed');
  await click('[data-testid="nav-bots"]');
  await app.waitFor("document.querySelectorAll('[data-testid=\"bot-library\"] .wy-bot-library-list .wy-bot-row-link').length === 6",10000);
  const roles=await app.evaluate("[...document.querySelectorAll('[data-testid=\"bot-library\"] .wy-bot-library-list .wy-bot-row-link')].map(el=>el.getAttribute('aria-label'))");
  assert.deepEqual(roles.sort(),['研发经理','产品经理','主架构师','独立架构师','研发工程师','测试工程师（QA）'].sort());
  result.checks.push('official-six-bots-visible');
  const defaults=await app.evaluate("[...document.querySelectorAll('[data-testid=\"bot-library\"] .wy-bot-library-list .wy-bot-row-link')].map(el=>({name:el.getAttribute('aria-label'),summary:el.querySelector('small:last-child')?.innerText}))");
  const expectedModels={
    '研发经理':'gpt-6.1-sol · high（推荐，未绑定）',
    '产品经理':'gemini-4-neon · medium（推荐，未绑定）',
    '主架构师':'gpt-6.1-sol · high（推荐，未绑定）',
    '独立架构师':'claude-opus-5-5 · high（推荐，未绑定）',
    '研发工程师':'gpt-6.2-sol · high（推荐，未绑定）',
    '测试工程师（QA）':'gpt-6.1-sol · high（推荐，未绑定）',
  };
  assert.deepEqual(Object.fromEntries(defaults.map(row=>[row.name,row.summary?.split(' · ').slice(1).join(' · ')])),expectedModels);
  result.recommendedModels=defaults;
  result.checks.push('official-role-recommendations-visible');
  await click('[data-testid="bot-library"] button','团队模板');
  await app.waitFor("document.querySelectorAll('[data-testid=\"bot-library\"] .wy-bot-library-list .wy-bot-row-link').length === 1",10000);
  const team=await app.evaluate("document.querySelector('[data-testid=\"bot-library\"] .wy-bot-library-list .wy-bot-row-link')?.innerText");
  assert(team?.includes('AI 软件研发团队')&&team.includes('6 位成员')&&team.includes('官方'));
  result.team=team;
  result.checks.push('only-one-official-six-member-team-template');
  assert.deepEqual(app.rendererErrors,[]);
  await app.screenshot(join(attempt,'official-team.png'));
  result.status='passed';
}catch(error){
  result.status='failed';result.error=String(error);
  result.startup=error.electronStartupProcess??null;
  if(error.electronStartupLogs)await writeFile(join(attempt,'startup.log'),error.electronStartupLogs,{mode:0o600});
  if(app)await app.screenshot(join(attempt,'failure.png')).catch(()=>{});
}finally{
  if(app){
    await writeFile(join(attempt,'electron.log'),app.logs(),{mode:0o600});
    const exact=JSON.stringify(userData);
    const quit="(()=>{const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');if(E.app.getPath('userData')!=="+exact+")throw Error('Isolated App required');setTimeout(()=>E.app.quit(),50);return true})()";
    new Function('return '+quit);
    try{
      await app.mainEvaluate(quit,{label:'acceptance-own-normal-quit'});
      result.exit=await app.waitForExit(25000);
      assert.equal(result.exit.code,0);
      assert.equal(result.exit.signal,null);
    }catch(error){
      result.status='failed';result.exitError=String(error);
      await app.close().catch(()=>{});
    }
  }
  result.finished=new Date().toISOString();
  await put();
  console.log(JSON.stringify({status:result.status,checks:result.checks,exit:result.exit,attempt,error:result.error,exitError:result.exitError}));
  process.exitCode=result.status==='passed'?0:1;
}
