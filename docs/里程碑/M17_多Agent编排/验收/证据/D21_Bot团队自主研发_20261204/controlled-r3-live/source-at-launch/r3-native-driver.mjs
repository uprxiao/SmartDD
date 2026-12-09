import {spawn} from 'node:child_process';
import {mkdirSync,mkdtempSync,realpathSync,readFileSync,writeFileSync,existsSync,cpSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
if(process.env.D21_R3_NATIVE_APPROVAL!=='six-native-turns'||!process.env.RJMODEL_API_KEY)throw Error('explicit independent six-native-turn approval required');
const dir=fileURLToPath(new URL('.',import.meta.url)),repo=realpathSync(resolve(dir,'../../../../../..')),root=realpathSync(mkdtempSync('/private/tmp/willyou-d21-r3-native.'));
const home=join(root,'host-home'),tmp=join(root,'tmp'),cache=join(root,'cache'),e=join(root,'evidence');
for(const p of [home,tmp,cache,e])mkdirSync(p,{mode:0o700});
const snapshot=join(e,'source-at-launch');mkdirSync(snapshot,{mode:0o700});
const files=['r3-native.probe.test.ts','r3-native-driver.mjs','ledger.mjs','native-config.mjs','team.json','vitest.config.mjs','controlled/r3-spec.md','controlled/r3_oracle.py'];
const hashes=[];for(const f of files){if(f.startsWith('controlled/'))mkdirSync(join(snapshot,'controlled'),{recursive:true});cpSync(join(dir,f),join(snapshot,f));hashes.push(createHash('sha256').update(readFileSync(join(snapshot,f))).digest('hex')+'  '+f);}
writeFileSync(join(e,'SOURCE-SHA256.txt'),hashes.join('\n')+'\n',{mode:0o600});
const secrets=[process.env.RJMODEL_API_KEY,process.env.DEEPSEEK_API_KEY].filter(Boolean).flatMap(k=>[k,Buffer.from(k).toString('base64')]);const scrub=s=>secrets.reduce((v,k)=>v.replaceAll(k,'[REDACTED]'),s);
const env={HOME:home,TMPDIR:tmp+'/',XDG_CONFIG_HOME:join(home,'config'),XDG_CACHE_HOME:join(home,'cache'),CODEX_HOME:join(home,'codex'),PATH:'/Users/liubu/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',WILLYOU_TEST_CACHE_DIR:cache,D21_R3_NATIVE_ROOT:root,D21_R3_NATIVE_APPROVAL:'six-native-turns',RJMODEL_API_KEY:process.env.RJMODEL_API_KEY};
const child=spawn(process.execPath,[join(repo,'scripts/run-tests.mjs'),'--config',join(dir,'vitest.config.mjs'),'--pool=forks',join(dir,'r3-native.probe.test.ts'),'--maxWorkers=1','--reporter=verbose'],{cwd:repo,env,stdio:['ignore','pipe','pipe']});
console.info('D21 R3 native private evidence root:',root);
const chunks=[];child.stdout.on('data',p=>chunks.push(p));child.stderr.on('data',p=>chunks.push(p));const outcome=await new Promise((done,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>done({code,signal}));});
writeFileSync(join(e,'worker.txt'),scrub(Buffer.concat(chunks).toString('utf8')),{mode:0o600});
const result={root,outcome,limit:6,actualNativeTurns:null,passed:false};
try{const clean=JSON.parse(readFileSync(join(e,'cleanup.json'),'utf8'));result.actualNativeTurns=clean.started;assert.ok(clean.started<=6);assert.ok(clean.proof.every(p=>p.state==='stopped'&&p.drained));if(existsSync(join(e,'result.json'))){const r=JSON.parse(readFileSync(join(e,'result.json'),'utf8'));result.passed=r.pass;result.originalAuthorBindingSame=r.originalAuthorBindingSame;result.originalDownstreamBindingSame=r.originalDownstreamBindingSame;}assert.equal(outcome.code,0);}
catch(err){result.error=scrub(String(err));process.exitCode=1;}
finally{writeFileSync(join(e,'driver-result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});console.info('D21 R3 native',JSON.stringify(result));}
