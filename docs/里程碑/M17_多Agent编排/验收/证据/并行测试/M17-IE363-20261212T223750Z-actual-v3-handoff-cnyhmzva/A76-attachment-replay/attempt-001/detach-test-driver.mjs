import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const here = dirname(fileURLToPath(import.meta.url));
assert.equal(here, '/private/tmp/willyou-handoff-attachment-proof.cnyhmzva/close-review');
const group = dirname(here);
const beforeFile = here + '/before.json';
const requestFile = here + '/request.json';
const ownerFile = group + '/cold-run.PPpyzL/evidence/owned-app-result.json';
const driverPath = group + '/owner-a76-v3.mjs';
const coldGuard = here + '/cold-only.mjs';
const helper = '/private/tmp/willyou-ordered-base-build.4czt_dhr/package/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity';
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const exe = (p, a) => execFileSync(p, a, { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const environmentPins = new Map([
 [beforeFile, '3dfa54a8aae43dff3b2fb4310aea95b43dac7a68081685fa4c9bc17747fdadbd'],
 [requestFile, '821970f8995eb04015c2fc0d4be6ab66d8338bd9680bf63300a2976c5fd76f8a'],
 [ownerFile, 'ff0d9dd3546c9603ad34cb19efc2dcd735e25ec8e3f5f1b4f96c1173bf015b8b'],
 [driverPath, 'd7d08a134683e3df887b3fecb55d4da2f5c022eb4820551a34e0dd6eca3a7812'],
 [coldGuard, '2ddab6ce127d2279626f4a8e766130f3a4bbf56f8d35695eebd969e1e9d3657b'],
 [helper, '9a411649c1ce197276ed73446ad55c1ca418c9a3b46ff5e2f7940f15f51882c5'],
]);
for (const [file, pin] of environmentPins) {
 assert.equal(realpathSync(file), file);
 assert.equal(sha(file), pin);
}
const before = read(beforeFile);
const result = read(ownerFile);
assert(result.finishedAt && result.focusEmulated === false && result.outcomes.taskEnded === 'delivered');
assert.equal(read(requestFile).state, 'requested-normal-quit');
const cold = '226cdd30635d611c10adf258414cd98667de1782cc312a31937f7eb60434a839 durable exact state';
const native = pid => JSON.parse(exe(helper, [String(pid)]));
const driver = { schema: 1, state:'running', pid:46607, startedAt:'darwin-proc-v1:1797115079:295935' };
const actualApp = result.owned.identity;
assert.equal(actualApp.pid, 46676);
const isDriverCommand = value => value.split(' ').join(' ') === '/opt/homebrew/bin/node owner-a76-v3.mjs --cold-live' ||
 value === '/opt/homebrew/bin/node ' + driverPath + ' --cold-live';
const pairs = () => exe('/usr/sbin/lsof', ['-nP','-a','-p','46607,46676','-iTCP','-sTCP:ESTABLISHED','-Fpn']).split('\n').filter(x=>x.startsWith('p')||x.startsWith('n'));
const guard = () => {
 assert.equal(exe('/opt/homebrew/bin/node', [coldGuard]), cold);
 assert.deepEqual(native(driver.pid), driver);
 assert.deepEqual(native(actualApp.pid), actualApp);
 assert.equal(exe('/bin/ps', ['-p', String(actualApp.pid),'-o','ppid=']), String(driver.pid));
 assert(isDriverCommand(exe('/bin/ps', ['-p', String(driver.pid),'-o','command='])));
 assert.deepEqual(pairs(), ['p46607','n127.0.0.1:56528->127.0.0.1:56507','p46676','n127.0.0.1:56507->127.0.0.1:56528']);
};
guard();
const mode = process.argv[2];
assert(['--verify','--release'].includes(mode));
assert(!isDriverCommand('node other-owner-a76-v3.mjs --cold-live'));
assert(!isDriverCommand('/opt/homebrew/bin/node owner-a76-v3.mjs --offline'));
console.log('Verified original finished test driver and closed database, held by one local inspector connection');
if(mode === '--release'){
 assert(!existsSync(here + '/released.json'));
 guard();
 process.kill(driver.pid,'SIGTERM');
 const expiry=Date.now()+18000;
 while((native(actualApp.pid).state==='running'||native(driver.pid).state==='running')&&Date.now()<expiry)await wait(150);
 assert.equal(native(actualApp.pid).state,'stopped');
 assert.equal(native(driver.pid).state,'stopped');
 assert.equal(exe('/opt/homebrew/bin/node',[coldGuard]),cold);
 for(const port of before.listeners){
   let code=0;
   try{exe('/usr/sbin/lsof',['-nP','-iTCP:'+port,'-sTCP:LISTEN','-Fn']);}catch(e){code=e.status;}
   assert.equal(code,1);
 }
 writeFileSync(here+'/released.json',JSON.stringify({time:new Date().toISOString(),driverPid:driver.pid,appPid:actualApp.pid,normalRequest:true,driverSignal:'SIGTERM',signalToApp:false,processesStopped:true,dbHash:cold.split(' ')[0],portsReleased:before.listeners,oldAcceptedNoticePreserved:1,exitCode:null},null,2)+'\n',{flag:'wx',mode:0o600});
 console.log('Released isolated UI resource and verified immutable DB');
}
