// Two real independent private Vitest workers. Expected first worker SIGKILL.
// Only run after explicit current D21-S model authorization; no automatic retries.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, realpathSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
if(process.env.D21_S_APPROVAL!=='ten-native-turns'||!process.env.RJMODEL_API_KEY){console.error('explicit D21-S ten-native-turn approval and existing provider environment required');process.exit(2);}
const dir=fileURLToPath(new URL('.',import.meta.url)),repo=realpathSync(resolve(dir,'../../../../../..'));
const root=realpathSync(mkdtempSync('/private/tmp/willyou-d21-team-restart.'));
const home=join(root,'host-home'),tmp=join(root,'tmp'),cache=join(root,'cache'),evidence=join(root,'evidence');
for(const p of [home,tmp,cache,evidence])mkdirSync(p,{mode:0o700});
const secrets=[process.env.RJMODEL_API_KEY,process.env.DEEPSEEK_API_KEY].filter(Boolean).flatMap(k=>[k,Buffer.from(k).toString('base64')]);
const scrub=s=>secrets.reduce((x,k)=>x.replaceAll(k,'[REDACTED]'),s);
console.info('D21-S private evidence root:',root);
const env={HOME:home,TMPDIR:tmp+'/',XDG_CONFIG_HOME:join(home,'config'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'codex'),PATH:'/Users/liubu/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',WILLYOU_TEST_CACHE_DIR:cache,D21_S_ROOT:root,D21_S_APPROVAL:'ten-native-turns',RJMODEL_API_KEY:process.env.RJMODEL_API_KEY,...(process.env.DEEPSEEK_API_KEY?{DEEPSEEK_API_KEY:process.env.DEEPSEEK_API_KEY}:{})};
const phase=async name=>{
 const child=spawn(process.execPath,[join(repo,'scripts/run-tests.mjs'),'--config',join(dir,'vitest.config.mjs'),'--pool=forks',join(dir,'team-restart.probe.test.ts'),'--maxWorkers=1','--reporter=verbose'],{cwd:repo,env:{...env,D21_S_PHASE:name},stdio:['ignore','pipe','pipe']});
 const chunks=[];child.stdout.on('data',p=>chunks.push(p));child.stderr.on('data',p=>chunks.push(p));
 const result=await new Promise((done,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>done({code,signal}));});
 writeFileSync(join(evidence,name+'-worker.txt'),scrub(Buffer.concat(chunks).toString('utf8')),{mode:0o600});return result;
};
const summary={root,prepare:null,restore:null,approvedNativeTurns:10,passedS1:false,passedS2:false,passedS3:false,continuedQueue:false,allS4Delivery:false};
try{
 summary.prepare=await phase('prepare');
 assert.ok(existsSync(join(evidence,'prepare-crash-seam.json')),'no persisted simultaneous actual team crash seam (do not start restore models)');
 assert.notEqual(summary.prepare.code,0,'first isolated worker should exit abnormally');
 const seam=JSON.parse(readFileSync(join(evidence,'prepare-crash-seam.json'),'utf8'));
 assert.equal(seam.nativeStarts,3);
 summary.restore=await phase('restore');
 const paused=JSON.parse(readFileSync(join(evidence,'restore-paused-result.json'),'utf8'));
 summary.passedS1=paused.passedS1;summary.passedS2=paused.passedS2;summary.passedS3=paused.passedS3;
 if(existsSync(join(evidence,'restore-continued-result.json'))){
   const continued=JSON.parse(readFileSync(join(evidence,'restore-continued-result.json'),'utf8'));
   summary.continuedQueue=continued.continuedQueue;summary.allS4Delivery=continued.allDelivery;summary.deliveryAccepted=continued.deliveryAccepted;summary.remainingParentNotifications=continued.remainingParentNotifications;
 }
 const cleanup=JSON.parse(readFileSync(join(evidence,'restore-cleanup.json'),'utf8'));summary.actualNativeTurns=seam.nativeStarts+cleanup.starts;
 assert.ok(summary.actualNativeTurns<=summary.approvedNativeTurns);
 assert.equal(summary.restore.code,0,'restore actual continued queue incomplete');
}catch(e){summary.error=scrub(String(e));process.exitCode=1;}
finally{writeFileSync(join(evidence,'driver-result.json'),JSON.stringify(summary,null,2)+'\n',{mode:0o600});console.info('D21-S',JSON.stringify(summary));}
