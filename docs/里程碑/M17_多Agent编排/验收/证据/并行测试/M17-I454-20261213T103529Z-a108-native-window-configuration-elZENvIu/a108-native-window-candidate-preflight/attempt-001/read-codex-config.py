import hashlib
import json
import os
import selectors
import subprocess
import time
from pathlib import Path

root=Path(__file__).resolve().parent
executable=Path('/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex')
expected='c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2'
with executable.open('rb') as file:
    assert hashlib.file_digest(file,'sha256').hexdigest()==expected

def read_config(label, setting):
    home=root/label
    home.mkdir(mode=0o700)
    state=home/'state'
    state.mkdir(mode=0o700)
    config=state/'config.toml'
    config.write_text('cli_auth_credentials_store = "file"\n'+(f'model_context_window = {setting}\n' if setting else ''))
    config.chmod(0o600)
    temp=home/'tmp'
    temp.mkdir(mode=0o700)
    env={'HOME':str(home),'CODEX_HOME':str(state),'TMPDIR':str(temp),'PATH':'/usr/bin:/bin','RUST_LOG':'off'}
    with (home/'stderr.log').open('wb') as error:
        child=subprocess.Popen([executable,'app-server','--listen','stdio://'],cwd=home,env=env,
                               stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=error)
        selector=selectors.DefaultSelector()
        selector.register(child.stdout,selectors.EVENT_READ)
        buffer=b''
        def send(value):
            child.stdin.write(json.dumps(value).encode()+b'\n')
            child.stdin.flush()
        def receive(id):
            nonlocal buffer
            deadline=time.monotonic()+12
            while time.monotonic()<deadline:
                while b'\n' in buffer:
                    data,buffer=buffer.split(b'\n',1)
                    item=json.loads(data)
                    if item.get('id')==id:
                        assert 'error' not in item,'declined config-only JSON-RPC'
                        return item['result']
                if not selector.select(max(0,deadline-time.monotonic())):
                    break
                block=os.read(child.stdout.fileno(),65536)
                if not block: break
                buffer+=block
            raise AssertionError('configuration-only App Server did not reply')
        try:
            send({'method':'initialize','id':1,'params':{'clientInfo':{'name':'willyou-config-regression','version':'1.0.0'}}})
            receive(1)
            send({'method':'initialized'})
            send({'method':'config/read','id':2,'params':{'includeLayers':False}})
            parsed=receive(2)['config']
            value=parsed.get('model_context_window')
            assert value==setting
            assert parsed.get('model_auto_compact_token_limit') is None
            child.stdin.close()
            assert child.wait(timeout=12)==0
        finally:
            selector.close()
            if child.poll() is None:
                child.terminate()
                child.wait(timeout=8)
        assert not (state/'auth.json').exists()
        return {'requested':setting,'readFromEffectiveConfig':value,'explicitCompactionThreshold':None,'exitCode':child.returncode}

result={'runtimeVersion':'0.173.0','executableSha256':expected,'cases':[read_config('default',None),read_config('explicit',300000)],
        'nativeOperations':['initialize','initialized','config/read'],'credentialsPresent':False,'modelTurns':0,'runtimeEvidenceScope':'config only'}
(root/'cli-config-result.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result))
