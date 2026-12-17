import {describe,expect,it,vi} from 'vitest';
import {inspectPythonImage,pythonAuthorCase} from './software-python-container';

const digest='sha256:2199a62885a12290dc9c5be3ca0681d367576ab7bf037da120e564723292a2f0';
const image='python@'+digest;
const missing={status:1,stdout:Buffer.alloc(0),stderr:Buffer.from('Error response from daemon: No such image: '+image+'\n')};
const found=(overrides={})=>({status:0,stderr:Buffer.alloc(0),stdout:Buffer.from(JSON.stringify({
  Id:digest,RepoDigests:[image],Os:'linux',Architecture:'arm64',Config:{},...overrides,
}))});

describe('F2 pinned Python image inspection',()=>{
  it('accepts the original repository lookup with a distinct image config ID',()=>{
    const id='sha256:'+'1'.repeat(64);
    const inspect=vi.fn(()=>found({Id:id,RepoDigests:['docker.io/library/'+image]}));
    expect(inspectPythonImage(inspect).Id).toBe(id);
    expect(inspect.mock.calls).toEqual([[image]]);
  });
  it('rechecks the immutable ID after the observed repository miss and still requires the repository digest',()=>{
    const inspect=vi.fn().mockReturnValueOnce(missing).mockReturnValueOnce(found());
    expect(inspectPythonImage(inspect).Id).toBe(digest);
    expect(inspect.mock.calls).toEqual([[image],[digest]]);
  });
  it.each([{Id:'sha256:'+'f'.repeat(64)},{RepoDigests:['other@'+digest]},{Architecture:'amd64'},{Config:{Volumes:{'/tmp':{}}}}])(
    'rejects a mismatched fallback result %o',overrides=>{
      expect(()=>inspectPythonImage(vi.fn().mockReturnValueOnce(missing).mockReturnValueOnce(found(overrides)))).toThrow('镜像与批准的运行环境不符');
    });
  it('distinguishes absence from daemon errors and never retries a failed transport',()=>{
    expect(()=>inspectPythonImage(()=>missing)).toThrow('无法确认已锁定的 Python 容器镜像');
    for(const status of [1,null]){
      const inspect=vi.fn(()=>({...missing,status,stderr:Buffer.from('daemon EOF')}));
      expect(()=>inspectPythonImage(inspect)).toThrow('无法确认已锁定的 Python 容器镜像');
      expect(inspect).toHaveBeenCalledTimes(1);
    }
  });
});

describe('A053 Python author self-test transport',()=>{
  const marker='willyou-start:sample';
  const finish=marker+':finished\n';
  const test={id:'AC04',expectedExitCode:0,expectedStdout:'author-tests-passed\n',expectedStderr:''};
  const run=(out:string,err:string,exitCode=0,Running=false,ExitCode=exitCode,complete=true)=>
    pythonAuthorCase(test,marker,{stdout:Buffer.from(out),stderr:Buffer.from(marker+'\n'+err),exitCode,complete},{Running,ExitCode});
  it('does not turn a start-only receipt and CLI zero into a business failure or a pass',()=>{
    expect(run('','')).toMatchObject({status:'unknown',exitCode:null});
    expect(run(test.expectedStdout,'')).toMatchObject({status:'unknown',exitCode:null});
    expect(run('',finish)).toMatchObject({status:'unknown',exitCode:null});
  });
  it('binds the two completed streams to the actual stopped container and CLI status',()=>{
    const out=test.expectedStdout+finish;
    expect(run(out,finish)).toMatchObject({status:'pass',stdout:Buffer.from(test.expectedStdout).toString('base64'),stderr:'',exitCode:0});
    expect(run(out,finish,0,true)).toMatchObject({status:'unknown',exitCode:null});
    expect(run(out,finish,0,false,1)).toMatchObject({status:'unknown',exitCode:null});
    expect(run(out,finish,0,false,0,false).status).toBe('unknown');
  });
  it('preserves an actual wrong output, empty output or business failure',()=>{
    expect(run('wrong'+finish,finish).status).toBe('fail');
    expect(run(finish,finish)).toMatchObject({status:'fail',exitCode:0,stdout:''});
    expect(run(finish,'failed\n'+finish,1)).toMatchObject({status:'fail',exitCode:1,stderr:Buffer.from('failed\n').toString('base64')});
  });
});
