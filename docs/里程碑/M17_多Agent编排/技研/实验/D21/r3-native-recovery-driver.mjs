import {spawn} from 'node:child_process';
import {realpathSync,readFileSync,writeFileSync,existsSync,mkdirSync,cpSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
if(process.env.D21_R3_NATIVE_RECOVERY_APPROVAL!=='two-more-native-turns'||!process.env.D21_R3_NATIVE_RECOVERY_ROOT||!process.env.RJMODEL_API_KEY)throw Error('explicit same-root recovery allowance required');
const root=realpathSync(process.env.D21_R3_NATIVE_RECOVERY_ROOT);if(!root.startsWith('/private/tmp/willyou-d21-r3-native.'))throw Error('original private R3 root only');
const dir=fileURLToPath(new URL('.',import.meta.url)),repo=realpathSync(resolve(dir,'../../../../../..')),e=join(root,'evidence'),home=join(root,'host-home'),tmp=join(root,'tmp'),cache=join(root,'cache');
const red=JSON.parse(readFileSync(join(e,'known-startup-failure.json'),'utf8'));assert.equal(red.actualModelTurnNotDispatched,true);
if(existsSync(join(e,'recovery-worker.txt'))||existsSync(join(e,'recovery-events.json')))throw Error('previous known failure recovery exists');
const snap=join(e,'source-at-recovery');mkdirSync(snap,{mode:0o700});const files=['r3-native-recovery.probe.test.ts','r3-native-recovery-driver.mjs','ledger.mjs','native-config.mjs','vitest.config.mjs'];
const sums=[];for(const f of files){cpSync(join(dir,f),join(snap,f));sums.push(createHash('sha256').update(readFileSync(join(snap,f))).digest('hex')+'  '+f);}
writeFileSync(join(e,'RECOVERY-SOURCE-SHA256.txt'),sums.join('\n')+'\n',{mode:0o600});
const secrets=[process.env.RJMODEL_API_KEY,process.env.DEEPSEEK_API_KEY].filter(Boolean).flatMap(k=>[k,Buffer.from(k).toString('base64')]);const scrub=s=>secrets.reduce((v,k)=>v.replaceAll(k,'[REDACTED]'),s);
const env={HOME:home,TMPDIR:tmp+'/',XDG_CONFIG_HOME:join(home,'config'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'codex'),PATH:'/Users/liubu/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',WILLYOU_TEST_CACHE_DIR:cache,D21_R3_NATIVE_RECOVERY_ROOT:root,D21_R3_NATIVE_RECOVERY_APPROVAL:'two-more-native-turns',RJMODEL_API_KEY:process.env.RJMODEL_API_KEY};
const child=spawn(process.execPath,[join(repo,'scripts/run-tests.mjs'),'--config',join(dir,'vitest.config.mjs'),'--pool=forks',join(dir,'r3-native-recovery.probe.test.ts'),'--maxWorkers=1','--reporter=verbose'],{cwd:repo,env,stdio:['ignore','pipe','pipe']});
console.info('R3 native recovery same private root:',root);const chunks=[];child.stdout.on('data',p=>chunks.push(p));child.stderr.on('data',p=>chunks.push(p));const outcome=await new Promise((done,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>done({code,signal}));});
writeFileSync(join(e,'recovery-worker.txt'),scrub(Buffer.concat(chunks).toString('utf8')),{mode:0o600});
const summary={root,outcome,previousNativeTurns:4,limitAdditional:2,passed:false};
try{const c=JSON.parse(readFileSync(join(e,'recovery-cleanup.json'),'utf8'));summary.additionalNativeTurns=c.started;summary.cumulativeNativeTurns=4+c.started;assert.ok(c.started<=2);assert.ok(c.proof.every(p=>p.state==='stopped'&&p.drained));if(existsSync(join(e,'recovery-result.json'))){const r=JSON.parse(readFileSync(join(e,'recovery-result.json'),'utf8'));summary.passed=r.pass;summary.sameOriginalDownstreamTask=r.sameOriginalDownstreamTask;summary.sameOldIdleNativeBinding=r.sameOldIdleNativeBinding;}assert.equal(outcome.code,0);}
catch(err){summary.error=scrub(String(err));process.exitCode=1;}
finally{writeFileSync(join(e,'recovery-driver-result.json'),JSON.stringify(summary,null,2)+'\n',{mode:0o600});console.info('R3 native recovery',JSON.stringify(summary));}
