// Final exact-original-owner notification drain on the already verified private S fixture.
import {spawn} from 'node:child_process';
import {realpathSync,readFileSync,writeFileSync,existsSync,mkdirSync,cpSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
if(process.env.D21_S_FINAL_APPROVAL!=='five-final-native-turns'||!process.env.RJMODEL_API_KEY||!process.env.D21_S_ROOT)throw Error('explicit D21-S final allowance and existing private root/provider required');
const root=realpathSync(process.env.D21_S_ROOT);if(!root.startsWith('/private/tmp/willyou-d21-team-restart.'))throw Error('only original private S root');
const dir=fileURLToPath(new URL('.',import.meta.url)),repo=realpathSync(resolve(dir,'../../../../../..'));
const e=join(root,'evidence'),home=join(root,'host-home'),tmp=join(root,'tmp'),cache=join(root,'cache');
const previous=JSON.parse(readFileSync(join(e,'finish-result.json'),'utf8'));assert.equal(previous.cumulativeNativeTurns,10);assert.equal(previous.currentGate.ready,true);assert.equal(previous.remainingParentNotifications.length,4);
if(existsSync(join(e,'final-worker.txt'))||existsSync(join(e,'final-events.json')))throw Error('previous final continuation exists; no automatic replay');
const snapshot=join(e,'source-at-final');mkdirSync(snapshot,{mode:0o700});
const files=['team-restart.probe.test.ts','team-restart-final-driver.mjs','ledger.mjs','native-config.mjs','team.json','spec.md','vitest.config.mjs'];
const hashes=[];for(const f of files){cpSync(join(dir,f),join(snapshot,f));hashes.push(createHash('sha256').update(readFileSync(join(snapshot,f))).digest('hex')+'  '+f);}
writeFileSync(join(e,'FINAL-SOURCE-SHA256.txt'),hashes.join('\n')+'\n',{mode:0o600});
const secrets=[process.env.RJMODEL_API_KEY,process.env.DEEPSEEK_API_KEY].filter(Boolean).flatMap(k=>[k,Buffer.from(k).toString('base64')]);const scrub=s=>secrets.reduce((v,k)=>v.replaceAll(k,'[REDACTED]'),s);
const env={HOME:home,TMPDIR:tmp+'/',XDG_CONFIG_HOME:join(home,'config'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'codex'),PATH:'/Users/liubu/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',WILLYOU_TEST_CACHE_DIR:cache,D21_S_ROOT:root,D21_S_PHASE:'final',D21_S_FINAL_APPROVAL:'five-final-native-turns',RJMODEL_API_KEY:process.env.RJMODEL_API_KEY,...(process.env.DEEPSEEK_API_KEY?{DEEPSEEK_API_KEY:process.env.DEEPSEEK_API_KEY}:{})};
const child=spawn(process.execPath,[join(repo,'scripts/run-tests.mjs'),'--config',join(dir,'vitest.config.mjs'),'--pool=forks',join(dir,'team-restart.probe.test.ts'),'--maxWorkers=1','--reporter=verbose'],{cwd:repo,env,stdio:['ignore','pipe','pipe']});
console.info('D21-S final original private root:',root);
const chunks=[];child.stdout.on('data',p=>chunks.push(p));child.stderr.on('data',p=>chunks.push(p));
const outcome=await new Promise((done,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>done({code,signal}));});
writeFileSync(join(e,'final-worker.txt'),scrub(Buffer.concat(chunks).toString('utf8')),{mode:0o600});
const summary={root,outcome,previousNativeTurns:10,allowedFinalTurns:5,started:null,allS4Delivery:false};
try{
 const cleanup=JSON.parse(readFileSync(join(e,'final-cleanup.json'),'utf8'));summary.started=cleanup.starts;summary.cumulativeNativeTurns=10+cleanup.starts;assert.ok(cleanup.starts<=5);assert.ok(cleanup.proof.every(x=>x.state==='stopped'&&x.drained));
 if(existsSync(join(e,'final-result.json'))){const r=JSON.parse(readFileSync(join(e,'final-result.json'),'utf8'));summary.allS4Delivery=r.allS4Delivery;summary.finalNativeLeadReportVerified=r.finalNativeLeadReportVerified;summary.remainingParentNotifications=r.remainingParentNotifications.length;summary.sameOriginalNativeBinding=r.bindings.every(x=>x===r.oldLeadBinding);}
 assert.equal(outcome.code,0,'actual final lead notification drain incomplete');
}catch(error){summary.error=scrub(String(error));process.exitCode=1;}
finally{writeFileSync(join(e,'final-driver-result.json'),JSON.stringify(summary,null,2)+'\n',{mode:0o600});console.info('D21-S final',JSON.stringify(summary));}
