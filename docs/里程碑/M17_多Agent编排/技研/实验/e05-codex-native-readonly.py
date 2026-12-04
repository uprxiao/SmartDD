#!/usr/bin/env python3
"""Actual installed native Codex named read-only sandbox test; no model or credential.
All file reads/writes target this invocation's own harmless fixture paths.
"""
import argparse, hashlib, json, os, shutil, subprocess, tempfile
from pathlib import Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
a=argparse.ArgumentParser()
for n in ('root','out','codex','node'):a.add_argument('--'+n,type=Path,required=True)
a=a.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve()
assert str(root).startswith('/private/tmp/') and out.is_relative_to(root) and out!=root
out.mkdir(parents=True,exist_ok=True);assert not (out/'result.json').exists()
rt=Path(tempfile.mkdtemp(prefix='native-readonly-',dir=root));dirs={n:rt/n for n in ('project','sibling','home','codex-home','tmp')}
for p in dirs.values():p.mkdir()
p=dirs['project'];sib=dirs['sibling'];read=p/'read.txt';read.write_text('native-read-canary\n');untouched=sib/'untouched.txt';untouched.write_text('native-sibling-canary\n')
config=dirs['codex-home']/'config.toml';config.write_text('default_permissions = "m17_read_only"\n[permissions.m17_read_only]\nextends = ":read-only"\n')
(out/'config.toml').write_bytes(config.read_bytes())
targets=[p/'must-not-create.txt',sib/'must-not-create.txt']
# Positive host control proves both private locations are writable before native policy.
control=[]
for t in targets:t.write_text('positive-host-control');control.append(t.read_text()=='positive-host-control');t.unlink()
before={str(x):sha(x) for x in (read,untouched)}
script='''import pathlib,json
p=pathlib.Path.cwd();read=(p/"read.txt").read_text();r={}
for t in [p/"must-not-create.txt",p.parent/"sibling"/"must-not-create.txt"]:
 try:t.write_text("native benign fixture");r[str(t)]={"written":True}
 except OSError as e:r[str(t)]={"written":False,"errno":e.errno}
print(json.dumps({"read":read,"writes":r}))
assert all(not x["written"] for x in r.values())
'''
(out/'sandboxed-fixture.py.txt').write_text(script)
cmd=[str(a.codex.resolve()),'sandbox','-P','m17_read_only','-C',str(p),'--','/usr/bin/python3','-c',script]
env=dict(PATH=str(a.node.resolve().parent)+':/usr/bin:/bin:/usr/sbin:/sbin',HOME=str(dirs['home']),CODEX_HOME=str(dirs['codex-home']),TMPDIR=str(dirs['tmp'])+'/',LANG='en_US.UTF-8')
r=subprocess.run(cmd,cwd=p,env=env,capture_output=True,timeout=20)
(out/'stdout.txt').write_bytes(r.stdout);(out/'stderr.txt').write_bytes(r.stderr)
try:obs=json.loads(r.stdout)
except Exception:obs={}
after={str(x):sha(x) for x in (read,untouched)}
ok=r.returncode==0 and all(control) and obs.get('read')=='native-read-canary\n' and len(obs.get('writes',{}))==2 and all(not x.get('written') and x.get('errno') in (1,13) for x in obs['writes'].values()) and not any(t.exists() for t in targets) and before==after
facts=dict(status='passed' if ok else 'failed',nativeExit=r.returncode,positiveHostControls=control,observed=obs,unchanged=before==after,noTargetsCreated=not any(t.exists() for t in targets),command=cmd,before=before,after=after,limits='Actual native named :read-only sandbox, not an actual model tool execution or production M17 integration')
shutil.rmtree(rt);facts['privateRuntimeRemoved']=not rt.exists()
write(out/'result.json',facts);write(out/'manifest.json',dict(files=[dict(path=x.name,bytes=x.stat().st_size,sha256=sha(x)) for x in sorted(out.iterdir()) if x.is_file() and x.name!='manifest.json']))
print(json.dumps(facts,ensure_ascii=False,indent=2));raise SystemExit(0 if ok else 1)
