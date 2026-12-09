#!/usr/bin/env python3
"""Read the installed AGY's actual ACP initialize receipt, no account/session/generation."""
import argparse, json, os, time, selectors, signal, subprocess
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--agy',required=True,type=Path)
p.add_argument('--root',required=True,type=Path)
p.add_argument('--result',required=True,type=Path)
a=p.parse_args()
root=a.root.resolve(strict=True);out=a.result.resolve()
assert str(root).startswith('/private/tmp/willyou-d42.') and out.is_relative_to(root.parent) and not out.exists()
for part in ('home','project','gemini','tmp'):
    (root/part).mkdir()
# Only variables from the runner's clean environment; deny proxy destinations.
env={key:os.environ[key] for key in ('PATH','LANG','HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY','http_proxy','https_proxy','all_proxy','no_proxy','XDG_CONFIG_HOME','XDG_CACHE_HOME','XDG_DATA_HOME') if key in os.environ}
env.update(HOME=str(root/'home'),TMPDIR=str(root/'tmp')+'/',GEMINI_CLI_HOME=str(root/'home'))
cmd=[str(a.agy),'acp','--gemini-dir',str(root/'gemini'),'--app-data-dir','antigravity-acp',
     '--disable-telemetry=true','--include-default-customizations=false','--sandbox=true']
req={'jsonrpc':'2.0','id':1,'method':'initialize','params':{'protocolVersion':1,
     'clientInfo':{'name':'willyou-d42-zero-generation','version':'1'},'clientCapabilities':{}}}
outcome={'command':cmd,'request':req,'scope':'initialize only; no authenticate, session/new, prompt or provider call'}
buf=b''
with (root/'stderr.txt').open('wb') as err:
    proc=subprocess.Popen(cmd,cwd=root/'project',env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=err,start_new_session=True)
    try:
        proc.stdin.write((json.dumps(req)+'\n').encode());proc.stdin.flush()
        deadline=time.monotonic()+20
        with selectors.DefaultSelector() as sel:
            sel.register(proc.stdout,selectors.EVENT_READ)
            while time.monotonic()<deadline:
                if b'\n' not in buf:
                    if not sel.select(max(0,deadline-time.monotonic())):break
                    chunk=os.read(proc.stdout.fileno(),65536)
                    if not chunk:break
                    buf+=chunk
                    continue
                line,buf=buf.split(b'\n',1)
                data=json.loads(line)
                if data.get('id')==1:
                    outcome['response']=data
                    break
        result=outcome.get('response',{}).get('result',{})
        cap=result.get('agentCapabilities',{}).get('_meta',{}).get('antigravity',{}).get('systemPrompt',{}).get('append')
        outcome.update({'nativeProtocol':result.get('protocolVersion'),'systemAppendAdvertised':cap is True,
                        'status':'passed' if result.get('protocolVersion')==1 and cap is True else 'failed'})
    except Exception as exc:
        outcome.update({'status':'failed','error':repr(exc)})
    finally:
        proc.stdin.close()
        try:proc.wait(timeout=4)
        except subprocess.TimeoutExpired:
            os.killpg(proc.pid,signal.SIGTERM)
            try:proc.wait(timeout=4)
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid,signal.SIGKILL);proc.wait()
        outcome['processExit']=proc.returncode
        outcome['processWaited']=proc.poll() is not None
out.write_text(json.dumps(outcome,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(outcome,ensure_ascii=False,indent=2))
raise SystemExit(0 if outcome['status']=='passed' else 1)
