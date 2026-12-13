from pathlib import Path
import hashlib
import json
import os
import select
import subprocess
import time

root=Path(__file__).parent
run=root/'config-probe'
run.mkdir(mode=0o700)
for name in ('cwd','state','home','tmp'):
    (run/name).mkdir(mode=0o700)
exe=Path('/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex')
assert exe.resolve() == exe
assert hashlib.sha256(exe.read_bytes()).hexdigest() == 'c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2'
environment={'PATH':'/opt/homebrew/bin:/usr/bin:/bin','HOME':str(run/'home'),'TMPDIR':str(run/'tmp'),'CODEX_HOME':str(run/'state')}
source='mcp_servers.wy_native={command="/usr/bin/true",args=[],env={ELECTRON_RUN_AS_NODE="1",ANTHROPIC_API_KEY="",ANTHROPIC_AUTH_TOKEN="",OPENAI_API_KEY="",GEMINI_API_KEY=""},enabled=true,required=true,default_tools_approval_mode="approve",startup_timeout_sec=30,tool_timeout_sec=120}'
with (run/'stderr.txt').open('wb') as stderr:
    p=subprocess.Popen([str(exe),'app-server','-c',source],cwd=run/'cwd',env=environment,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=stderr)
    def send(data):
        p.stdin.write((json.dumps(data)+'\n').encode())
        p.stdin.flush()
    buffer=b''
    def reply(identifier):
        global buffer
        end=time.monotonic()+12
        while time.monotonic()<end:
            while b'\n' in buffer:
                line,buffer=buffer.split(b'\n',1)
                packet=json.loads(line)
                if packet.get('id')==identifier:
                    assert 'error' not in packet,packet.get('error')
                    return packet['result']
            timeout=end-time.monotonic()
            if timeout>0 and select.select([p.stdout],[],[],timeout)[0]:
                chunk=os.read(p.stdout.fileno(),65536)
                if not chunk:break
                buffer+=chunk
                assert len(buffer)<1024*1024
        raise RuntimeError('original config receipt not available')
    try:
        send({'id':1,'method':'initialize','params':{'clientInfo':{'name':'willyou-config-proof','version':'0'},'capabilities':{'experimentalApi':True}}})
        reply(1)
        send({'method':'initialized'})
        send({'id':2,'method':'config/read','params':{'cwd':str(run/'cwd'),'includeLayers':False}})
        config=reply(2)['config']
        observed=config['mcp_servers']['wy_native']
        assert observed['command']=='/usr/bin/true' and observed['required'] is True
        print(json.dumps(observed,indent=2))
    finally:
        p.stdin.close()
        try:
            assert p.wait(8)==0
        except subprocess.TimeoutExpired:
            p.terminate()
            p.wait(8)
