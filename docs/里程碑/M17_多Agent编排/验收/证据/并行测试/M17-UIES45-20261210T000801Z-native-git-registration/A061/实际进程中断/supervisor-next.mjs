import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const root=realpathSync(new URL('.',import.meta.url).pathname);
assert.match(root,/^\/private\/tmp\/willyou-a027-registration-kill\.[A-Za-z0-9]+$/);
assert.equal(process.cwd(),root);
const source=join(root,'source');
const executable=realpathSync(join(source,'node_modules','electron','dist','Electron.app','Contents','MacOS','Electron'));
assert(executable.startsWith(source+'/'));
const helper=join(source,'out','native','willyou-process-identity');
const vitest=join(source,'node_modules','vitest','vitest.mjs');
const challenge=randomBytes(24).toString('hex');
for(const directory of ['home','tmp','cache'])mkdirSync(join(root,directory),{mode:0o700});
const env={PATH:'/opt/homebrew/bin:/usr/bin:/bin',HOME:join(root,'home'),TMPDIR:join(root,'tmp'),LANG:'en_US.UTF-8',
  ELECTRON_RUN_AS_NODE:'1',NO_COLOR:'1',WILLYOU_TEST_CACHE_DIR:join(root,'cache'),
  WILLYOU_A027_KILL_ROOT:root,WILLYOU_A027_KILL_CHALLENGE:challenge,
  GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'};

const save=(name,value)=>writeFileSync(join(root,name),JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
const read=name=>JSON.parse(readFileSync(join(root,name),'utf8'));
const call=(command,args,context=root)=>execFileSync(command,args,{cwd:context,env,encoding:'utf8',timeout:5000,stdio:['ignore','pipe','pipe']}).trim();
const probe=(pid)=>JSON.parse(call(helper,[String(pid)]));
const git=(cwd,...args)=>call('/usr/bin/git',['--no-optional-locks','-c','core.hooksPath=/dev/null','-c','protocol.allow=never','-C',cwd,...args]);
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const physical=(file)=>{
  const stat=lstatSync(file,{bigint:true});
  return {path:realpathSync(file),device:String(stat.dev),inode:String(stat.ino)};
};
const readAudit=(phase)=>JSON.parse(call('/usr/bin/python3',[join(root,phase==='after'?'closed-audit-final.py':'closed-audit.py'),phase]));
const processFacts=child=>call('/bin/ps',['-ww','-p',String(child.pid),'-o','pid=,ppid=,lstart=,command=']);
const lifecycle=[];
function start(label,file,test) {
  const args=[vitest,'run',file,'-t',test,'--pool=threads','--maxWorkers=1','--reporter=default','--reporter=json','--outputFile.json='+join(root,label+'-vitest.json')];
  const out=openSync(join(root,label+'.stdout.log'),'wx',0o600),error=openSync(join(root,label+'.stderr.log'),'wx',0o600);
  let child;
  try { child=spawn(executable,args,{cwd:source,env,stdio:['ignore',out,error]}); }
  finally { closeSync(out);closeSync(error); }
  const result=once(child,'exit').then(([code,signal])=>({pid:child.pid,code,signal}));
  void result.catch(()=>{});
  const birth=probe(child.pid);
  assert.equal(birth.state,'running');
  const process=processFacts(child);
  const actualArgv=process.split(/\s+/);
  assert.equal(Number(actualArgv[0]),child.pid);
  assert.equal(Number(actualArgv[1]),globalThis.process.pid);
  assert(process.includes(executable));
  assert(process.includes(file));
  const start={pid:child.pid,ppid:globalThis.process.pid,process,command:executable,args,cwd:source,birth};
  lifecycle.push({label,start});
  save(label+'-start.json',start);
  console.log(label+' PID '+child.pid+' birth '+birth.startedAt);
  return {child,result,birth,process};
}
function assertOwn(t) {
  assert.equal(t.child.exitCode,null);
  assert.equal(t.child.signalCode,null);
  assert.deepEqual(probe(t.child.pid),t.birth);
  assert.equal(processFacts(t.child),t.process);
}
async function waitMarker(own) {
  const deadline=Date.now()+25000;
  while(Date.now()<deadline && own.child.exitCode===null && own.child.signalCode===null) {
    if(existsSync(join(root,'cut-marker.json')))return read('cut-marker.json');
    await delay(40);
  }
  throw Error('The producer did not supply its exact after-CAS marker');
}
async function boundExit(run,ms) {
  const controller=new AbortController();
  try {
    return await Promise.race([run.result,delay(ms,undefined,{signal:controller.signal}).then(()=>{throw Error('Timed out waiting for exact child exit');})]);
  } finally { controller.abort(); }
}

let own, twice, cut;
try {
  own=start('producer','src/main/core/bots/a027-real-kill-producer.private.test.ts','A027 A061 real-process kill after original Git CAS');
  cut=await waitMarker(own);
  assertOwn(own);
  assert.equal(cut.pid,own.child.pid);
  assert.equal(cut.ppid,process.pid);
  assert.equal(cut.cwd,source);
  assert.equal(realpathSync(cut.execPath),executable);
  assert.equal(cut.challenge,challenge);
  assert.equal(cut.owner.owner_pid,cut.pid);
  assert.equal(cut.owner.owner_started_at,own.birth.startedAt);
  assert.equal(cut.journalMode,'wal');
  assert.equal(cut.synchronous,2);
  assert.equal(cut.database.path,physical(cut.database.path).path);
  assert(cut.database.path.startsWith(join(root,'tmp')+'/'));
  assert(cut.checkout.path.startsWith(join(root,'tmp')+'/'));
  assert.deepEqual(physical(cut.database.path),cut.database);
  assert.equal(git(cut.checkout.path,'rev-parse','HEAD'),cut.head);
  assert.equal(git(cut.checkout.path,'symbolic-ref','HEAD'),cut.ref);
  assert.equal(git(cut.checkout.path,'status','--porcelain=v1','-uall'),'');
  assert.equal(git(cut.project,'rev-parse','HEAD'),cut.base);
  assert.equal(sha(cut.index.path),cut.indexDigest);
  const before=readAudit('before');
  save('before-signal-readonly.json',before);
  assertOwn(own);
  assert.equal(own.child.kill('SIGKILL'),true);
  const stopped=await boundExit(own,8000);
  assert.deepEqual(stopped,{pid:cut.pid,code:null,signal:'SIGKILL'});
  assert.equal(probe(cut.pid).state,'stopped');
  const afterDeathAudit=readAudit('before');
  assert.deepEqual(afterDeathAudit,before);
  save('producer-stopped.json',{...stopped,oldIdentity:'stopped',durableRowsUnchangedAcrossDeath:true});
  lifecycle.push({label:'producer-stopped',...stopped});
  console.log('producer stopped via SIGKILL; opening same SQLite inode '+cut.database.inode);
  twice=start('recovery','src/main/core/bots/a027-real-kill-recovery.private.test.ts','A027 A061 actual new process observes one original registration');
  assert.notEqual(twice.child.pid,cut.pid);
  const finished=await boundExit(twice,25000);
  lifecycle.push({label:'recovery-stopped',...finished});
  assert.deepEqual(finished,{pid:twice.child.pid,code:0,signal:null});
  assert.equal(probe(finished.pid).state,'stopped');
  const after=readAudit('after'),result=read('recovery-result.json');
  assert.equal(result.pid,twice.child.pid);
  assert.deepEqual(before.total,after.total);
  assert.equal(after.done.length,1);
  assert.deepEqual(result.database,cut.database);
  assert.deepEqual(result.sourceFiles,result.afterFiles);
  assert.equal(result.repeatGitCalls,0);
  assert.equal(sha(cut.index.path),cut.indexDigest);
  assert.equal(probe(cut.pid).state,'stopped');
  save('after-recovery-readonly.json',after);
  save('supervisor-result.json',{released:true,lifecycle,cleanDatabase:{
    identity:physical(cut.database.path),sha256:sha(cut.database.path),walExists:existsSync(cut.database.path+'-wal'),shmExists:existsSync(cut.database.path+'-shm'),
  },liveChildren:0});
  console.log('recovery stopped exit 0; original intent recovered exactly once');
} catch(error) {
  save('supervisor-failure.json',{message:String(error),stack:error.stack,lifecycle});
  throw error;
}
