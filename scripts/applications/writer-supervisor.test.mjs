import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';
import {closeSync,mkdtempSync,openSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildWriterSupervisor} from './build.mjs';

test('A059 records only an observed clean writer exit after host input ends', {skip:process.platform!=='darwin',timeout:20000},async()=>{
  const dir=mkdtempSync(join(realpathSync(tmpdir()),'willyou-witness-'));
  const helper=buildWriterSupervisor({output:join(dir,'supervisor')});
  const profile=join(dir,'writer.sb'),fixture=join(dir,'fixture');
  writeFileSync(profile,'(version 1)(allow default)(deny network*)(deny file-write*)(deny file-read-data (require-all (require-not (subpath "/System")) (require-not (subpath "/usr")) (require-not (literal "/")) (require-not (literal "/dev/null")) (require-not (subpath "/bin")) (require-not (literal '+JSON.stringify(fixture)+'))))');
  execFileSync('xcrun',['clang','-x','c','-','-o',fixture],{input:`
    #include <unistd.h>
    #include <fcntl.h>
    int main(){
      if(fcntl(3,F_GETFD)!=-1)return 10;
      char c;
      while(read(0,&c,1)==1){if(c=='!')return 7;if(write(1,&c,1)!=1)return 11;}
      return 0;
    }`});
  for(const fail of [false,true]){
    const receipt=join(dir,fail?'failed':'ok'),fd=openSync(receipt,'wx',0o600);
    const child=spawn(helper,[profile,fixture],{detached:true,stdio:['pipe','pipe','inherit',fd],timeout:7000});
    closeSync(fd);
    const done=once(child,'exit');
    child.stdin.write('a');
    const output=await Promise.race([once(child.stdout,'data'),done]);
    assert.equal(String(output[0]),'a');
    assert.equal(readFileSync(receipt).length,0);
    child.stdin.end(fail?'!':'');
    const [code,signal]=await done;
    assert.equal(signal,null);
    if(fail){assert.notEqual(code,0);assert.equal(readFileSync(receipt).length,0);continue;}
    assert.equal(code,0);
    const result=JSON.parse(readFileSync(receipt,'utf8'));
    assert.equal(result.root.pid,child.pid);
    assert.equal(result.descendants.length,1);
    assert.notEqual(result.descendants[0].pid,child.pid);
    assert.equal(result.exitCode,0);
    assert.match(result.descendants[0].startedAt,/^darwin-proc-v1:/);
  }
  // The host exits without closing stdin or awaiting its child.
  const host=join(dir,'host.mjs'),receipt=join(dir,'host-exited');
  writeFileSync(host,`
    import {openSync,writeSync} from 'node:fs';
    import {spawn} from 'node:child_process';
    const [helper,profile,fixture,receipt]=process.argv.slice(2);
    const child=spawn(helper,[profile,fixture],{detached:true,stdio:['pipe','pipe','ignore',openSync(receipt,'wx',0o600)]});
    child.stdout.once('data',data=>{
      if(String(data)!=='a')process.exit(2);
      writeSync(1,String(child.pid));
      process.exit(0);
    });
    child.stdin.write('a');
  `);
  const pid=Number(execFileSync(process.execPath,[host,helper,profile,fixture,receipt],{encoding:'utf8',timeout:5000}));
  assert.ok(pid>0);
  const deadline=Date.now()+3000;
  while(!readFileSync(receipt,'utf8').endsWith('\n')&&Date.now()<deadline)await delay(20);
  const result=JSON.parse(readFileSync(receipt,'utf8'));
  assert.equal(result.root.pid,pid);
  assert.equal(result.descendants.length,1);
  assert.equal(result.exitCode,0);
});
