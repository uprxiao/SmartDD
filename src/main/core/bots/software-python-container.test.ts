import {describe,expect,it,vi} from 'vitest';
import {inspectPythonImage} from './software-python-container';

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
