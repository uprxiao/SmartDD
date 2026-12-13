import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = realpathSync(dirname(process.argv[1]));
const parent = '/private/tmp/willyou-m17-full-cd4lle9o';
assert.equal(dirname(root), parent);
assert.match(root, /\/a005-app-storage-[A-Za-z0-9]+$/);
assert.equal(lstatSync(root).mode & 0o077, 0);
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const source = read(join(root, 'source-audit.json'));
assert.equal(source.verifiedLinePredicates, Object.values(source.checks).flat().length);
for(const check of source.paths) assert.equal(sha(join(source.verifiedSource, check.path)), check.currentSha256);

const previous = realpathSync(source.privateAppDataAlreadyColdAudited);
assert.match(previous, /^\/private\/tmp\/willyou-m17-full-cd4lle9o\/a005-[A-Za-z0-9]+$/);
const appData = realpathSync(join(previous, 'userData'));
const cliHome = realpathSync(join(previous, 'cli-home'));
const tmpDir = realpathSync(join(previous, 'tmp'));
const db = realpathSync(join(appData, 'smartdd.db'));
const previousAudit = read(join(previous, 'app-closed-audit.json'));
assert.equal(sha(db), previousAudit.sqliteSha256);
assert.equal(previousAudit.processExited, true);
assert(Object.values(previousAudit.counts).every(value => value === 0));
assert(!existsSync(db + '-wal') && !existsSync(db + '-shm'));
const systemHome = realpathSync(process.env.HOME);
assert.equal(systemHome, '/Users/hx');
assert(!systemHome.startsWith(parent));
const pkg = realpathSync(join(parent, 'a005-fixed-package/mac-arm64/WillYou.app'));
const asar = realpathSync(join(pkg, 'Contents/Resources/app.asar'));
const exe = realpathSync(join(pkg, 'Contents/MacOS/WillYou'));
const build = read(join(parent, 'a005-fixed-package-verification.json'));
assert.equal(sha(asar), build.asarSha256);
assert.equal(sha(exe), build.executableSha256);

for(const key of Object.keys(process.env)) {
  if(!['PATH','LANG','LC_ALL','TZ'].includes(key)) delete process.env[key];
}
const { openElectron } = await import(pathToFileURL(join(source.verifiedSource, 'scripts/lib/electron-harness.mjs')).href);
const result = { status: 'running', commit: source.commit, asarSha256: build.asarSha256,
  priorClosedDatabaseSha256: previousAudit.sqliteSha256, startedAt: new Date().toISOString(),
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
    mock:E.app.commandLine.hasSwitch('use-mock-keychain'), codexHome:process.env.CODEX_HOME, claudeHome:process.env.CLAUDE_CONFIG_DIR };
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
  app=await openElectron({ userData:appData, executable:exe, cwd:source.verifiedSource, inspectMain:true,
    env:{HOME:systemHome, SMARTDD_CLI_HOME:cliHome, USERPROFILE:cliHome, TMPDIR:tmpDir, CFFIXED_USER_HOME:systemHome,
      CODEX_HOME:join(cliHome,'.codex'),CLAUDE_CONFIG_DIR:join(cliHome,'.claude'),XDG_CONFIG_HOME:join(cliHome,'config'),
      XDG_DATA_HOME:join(cliHome,'data'),XDG_STATE_HOME:join(cliHome,'state'),XDG_CACHE_HOME:join(cliHome,'cache'),
      ZDOTDIR:cliHome,NPM_CONFIG_USERCONFIG:join(cliHome,'.npmrc'),GIT_CONFIG_GLOBAL:join(cliHome,'.gitconfig')} });
  stage='verify-private-exact-target';
  const actual=await app.mainEvaluate(expr(inspectHome),{label:'a005-storage-isolation',synchronous:true});
  assert.deepEqual(actual,{pid:app.processId,exe,userData:appData,sessionData:appData,osHome:systemHome,
    appHome:systemHome,cliHome,mock:false,codexHome:join(cliHome,'.codex'),claudeHome:join(cliHome,'.claude')});
  const info=(await app.cdp('Target.getTargetInfo')).targetInfo;
  assert.equal(info.url,pathToFileURL(join(asar,'out/renderer/index.html')).href);
  result.exactInstance={pid:actual.pid,target:info.targetId,storageMock:false,scopeVerified:true};
  stage='native-synthetic-roundtrip';
  result.stage=stage;
  save();
  const started=Date.now();
  result.actualStorage=await app.mainEvaluate(expr(roundtrip,actual,'nonsecret-a005-'+randomUUID()),
    {label:'a005-storage-synthetic-roundtrip',timeoutMs:25000,synchronous:true});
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
      await app.mainEvaluate(expr(quit,app.processId,appData,exe),{label:'a005-storage-normal-quit',timeoutMs:4000,synchronous:true});
    } catch(error) {
      result.normalQuitSendFailure=String(error?.message??'unknown').slice(0,260);
    }
    try { result.exit=await app.waitForExit(12000); }
    catch(error) {
      result.normalQuitObserveFailure=String(error?.message??'unknown').slice(0,260);
      result.fallback=await app.close();
    }
  }
  result.finishedAt=new Date().toISOString();
  save();
}
console.log(JSON.stringify({status:result.status,storage:result.actualStorage??null,failure:result.failure??null,exit:result.exit??null,
  fallback:result.fallback??null,root}));
if(result.status !== 'passed' || result.exit?.code !== 0) process.exitCode=1;
