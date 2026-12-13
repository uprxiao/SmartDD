import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = realpathSync(dirname(process.argv[1]));
assert.equal(root,'/private/tmp/willyou-a078-app-storage.1glAbgkM');
assert.equal(lstatSync(root).mode & 0o077, 0);
assert.equal(process.argv[2],'--roundtrip-nonsecret-only');
assert.equal(process.env.WY_A078_STORAGE,'isolated-nonsecret');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const source = read(join(root,'source-audit.json'));
for(const file of source.files) assert.equal(sha(join(source.verifiedSource,file.path)),file.sha256);
const appData=realpathSync(join(root,'userData'));
const cliHome=realpathSync(join(root,'cli'));
const tmpDir=realpathSync(join(root,'tmp'));
const db=join(appData,'smartdd.db');
assert(!existsSync(db),'This one bounded attempt requires new userData');
const systemHome=realpathSync(process.env.HOME);
assert.equal(systemHome,'/Users/hx');
const build=read('/private/tmp/M17-A027-author-scope.1p9MAU1a/package-verification.json');
const pkg=realpathSync(build.appPath);
assert.equal(pkg,'/private/tmp/M17-A027-author-scope.1p9MAU1a/package/mac-arm64/WillYou.app');
const asar=realpathSync(join(pkg,'Contents/Resources/app.asar'));
const exe=realpathSync(join(pkg,'Contents/MacOS/WillYou'));
const helper=realpathSync(join(pkg,'Contents/Resources/native/willyou-process-identity'));
const launcher=realpathSync(join(root,'launch.sh'));
assert.equal(build.asarSha256,'b4c4922c68e210ac009f9367cc60fc728b3e85cb8c4711f9b48495cc77011036');
assert.equal(sha(asar),build.asarSha256);
assert.equal(sha(exe),'22405e87b7a328140fd410169d6df1eace858c30af797c80d96d4f1798683db2');
assert.equal(sha(helper),build.native['native/willyou-process-identity']);
const who=pid=>JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:4000}));
for(const key of Object.keys(process.env)) if(!['PATH','LANG','LC_ALL','TZ'].includes(key))delete process.env[key];
const {openElectron}=await import(pathToFileURL(join(source.verifiedSource,'scripts/lib/electron-harness.mjs')).href);
const result = { status: 'running', commit: source.commit, asarSha256: build.asarSha256,
  privateUserDataFresh:true,inputClassification:'new random non-secret text; no credentials read or saved',startedAt: new Date().toISOString(),
  externalModelAppRequests: 0, realSuppliedKeyUsed: false };
const target = join(root, 'result.json');
assert(!existsSync(target));
function save() { writeFileSync(target, JSON.stringify(result,null,2) + '\n', {mode: 0o600}); }
const expr = (fn, ...args) => {
  const script = '('+fn.toString()+')('+args.map(value=>JSON.stringify(value)).join(',')+')';
  new Function('return '+script);
  return script;
};
function inspectHome() {
  const E = process.getBuiltinModule('module').createRequire(process.execPath)('electron');
  return { pid:process.pid, exe:process.execPath, userData:E.app.getPath('userData'), sessionData:E.app.getPath('sessionData'),
    osHome:process.env.HOME, appHome:E.app.getPath('home'), cliHome:process.env.SMARTDD_CLI_HOME,
    mock:E.app.commandLine.hasSwitch('use-mock-keychain'), codexHome:process.env.CODEX_HOME, claudeHome:process.env.CLAUDE_CONFIG_DIR, port:process.argv.find(a=>a.startsWith('--remote-debugging-port=')),
    conf:process.env.XDG_CONFIG_HOME,networkSwitches:process.argv.filter(a=>/^--(?:proxy-server|host-resolver-rules)/.test(a)),
    approvedInheritedCredentials:Object.keys(process.env).filter(k=>/^(?:ANTHROPIC_|OPENAI_|CLAUDECODE|CLAUDE_CODE_)/.test(k)).length };
}
function roundtrip(expected, input) {
  const E = process.getBuiltinModule('module').createRequire(process.execPath)('electron');
  if(process.pid!==expected.pid || process.execPath!==expected.exe || process.env.HOME!==expected.osHome ||
     E.app.getPath('userData')!==expected.userData || E.app.getPath('sessionData')!==expected.sessionData ||
     process.env.SMARTDD_CLI_HOME!==expected.cliHome || E.app.commandLine.hasSwitch('use-mock-keychain')) {
    throw Error('isolated roundtrip identity mismatch');
  }
  if(!E.safeStorage.isEncryptionAvailable()) return { available:false, roundtrip:false };
  const encrypted = E.safeStorage.encryptString(input);
  const match = E.safeStorage.decryptString(encrypted) === input;
  return { available:true, roundtrip:match, cipherBytes:encrypted.length };
}
function quit(pid, expectedPath, expectedExe) {
  const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');
  if(process.pid!==pid || E.app.getPath('userData')!==expectedPath || process.execPath!==expectedExe)
    throw Error('isolated normal quit identity mismatch');
  setTimeout(()=>E.app.quit(),50);
  return true;
}

let app;
let stage='open';
save();
try {
  app=await openElectron({ userData:appData, executable:launcher, cwd:source.verifiedSource, inspectMain:true,
    env:{HOME:systemHome, SMARTDD_CLI_HOME:cliHome, USERPROFILE:cliHome, TMPDIR:tmpDir, CFFIXED_USER_HOME:systemHome,SMARTDD_USER_DATA:appData,DISABLE_AUTOUPDATER:'1',
      HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',
      CODEX_HOME:join(cliHome,'.codex'),CLAUDE_CONFIG_DIR:join(cliHome,'.claude'),XDG_CONFIG_HOME:join(cliHome,'config'),
      XDG_DATA_HOME:join(cliHome,'data'),XDG_STATE_HOME:join(cliHome,'state'),XDG_CACHE_HOME:join(cliHome,'cache'),
      ZDOTDIR:cliHome,NPM_CONFIG_USERCONFIG:join(cliHome,'.npmrc'),GIT_CONFIG_GLOBAL:join(cliHome,'.gitconfig')} });
  stage='verify-private-exact-target';
  const actual=await app.mainEvaluate(expr(inspectHome),{label:'a078-storage-isolation',synchronous:true});
  const {port,...identity}=actual;
  assert.match(port,/^--remote-debugging-port=[1-9][0-9]+$/);
  assert.deepEqual(identity,{pid:app.processId,exe,userData:appData,sessionData:appData,osHome:systemHome,
    appHome:systemHome,cliHome,mock:false,codexHome:join(cliHome,'.codex'),claudeHome:join(cliHome,'.claude'),
    conf:join(cliHome,'config'),networkSwitches:['--proxy-server=http://127.0.0.1:1','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'],approvedInheritedCredentials:0});
  const info=(await app.cdp('Target.getTargetInfo')).targetInfo;
  assert.equal(info.url,pathToFileURL(join(asar,'out/renderer/index.html')).href);
  const owner=who(actual.pid);assert.equal(owner.state,'running');assert.equal(owner.pid,actual.pid);
  result.exactInstance={pid:actual.pid,port:Number(port.split('=')[1]),owner,target:info.targetId,storageMock:false,scopeVerified:true};
  await app.cdp('Network.enable');
  result.rendererHttp=[];
  app.onCDP('Network.requestWillBeSent',event=>{const u=new URL(event.request.url);if(['https:','http:'].includes(u.protocol)){result.rendererHttp.push({origin:u.origin,method:event.request.method});save();}});
  save();console.log(JSON.stringify({status:'started',root,pid:owner.pid,startedAt:owner.startedAt,port:result.exactInstance.port}));
  stage='native-synthetic-roundtrip';
  result.stage=stage;
  save();
  const started=Date.now();
  result.actualStorage=await app.mainEvaluate(expr(roundtrip,actual,'nonsecret-a078-'+randomUUID()),
    {label:'a078-storage-synthetic-roundtrip',timeoutMs:25000,synchronous:true});
  result.storageMs=Date.now()-started;
  assert.equal(result.actualStorage.available,true);
  assert.equal(result.actualStorage.roundtrip,true);
  assert(result.actualStorage.cipherBytes > 0, 'actual ciphertext response length');
  result.status='passed';
} catch(error) {
  result.status='failed';
  result.failure={stage,classification:String(error?.message??'unknown').slice(0,380)};
} finally {
  if(app) {
    try {
      await app.mainEvaluate(expr(quit,app.processId,appData,exe),{label:'a078-storage-normal-quit',timeoutMs:4000,synchronous:true});
    } catch(error) {
      result.normalQuitSendFailure=String(error?.message??'unknown').slice(0,260);
    }
    try { result.exit=await app.waitForExit(12000); }
    catch(error) {
      result.normalQuitObserveFailure=String(error?.message??'unknown').slice(0,260);
      result.fallback=await app.close();
    }
    result.ownerAfter=who(app.processId);
    assert.equal(result.ownerAfter.state,'stopped');
    result.rendererErrors=app.rendererErrors.length;
    await app.close();
  }
  result.finishedAt=new Date().toISOString();
  save();
}
console.log(JSON.stringify({status:result.status,storage:result.actualStorage??null,failure:result.failure??null,exit:result.exit??null,
  fallback:result.fallback??null,root}));
if(result.status !== 'passed' || result.exit?.code !== 0 || result.rendererHttp?.length || result.rendererErrors) process.exitCode=1;
