#!/usr/bin/env python3
"""Isolated local product/testing execution. No model credentials, no external network.
Allowed read roots: the synthetic product, explicitly accepted test code, Python/system runtime.
Allowed write roots: a single fresh run's private data/home/tmp. This is not WillYou product isolation.
"""
import json,os,sys,subprocess,shutil,socket,time,urllib.request,signal
from pathlib import Path
ROOT=Path(os.environ.get('WY_D19_ROOT',Path(__file__).resolve().parents[1])).resolve()
PYTHON=Path(sys.executable).resolve(); PREFIX=Path(sys.base_prefix).resolve()
def quote(x):return json.dumps(str(x))
def conf(project,run,additional=()):
 project=Path(project).resolve();run=Path(run).resolve();run.mkdir(parents=True,exist_ok=True)
 assert project.is_relative_to(ROOT) and run.is_relative_to(ROOT/'qa')
 for p in (run/'home',run/'tmp'):p.mkdir(exist_ok=True)
 readroots=[project,run]
 for p in additional:
  p=Path(p).resolve();assert p.is_relative_to(ROOT);readroots.append(p)
 # macOS Anaconda runtime requires broader system library metadata/reads (default-deny
 # startup aborts). Deny developer homes/external volumes/other private temp contents,
 # all non-run writes, non-Python executable invocation and non-loopback IP networking.
 # This purpose-built scope is for a reviewed local research fixture, not OS-level proof
 # of complete privacy for every program or the production WillYou sandbox.
 allowread=' '.join('(subpath '+quote(p)+')' if p.is_dir() else '(literal '+quote(p)+')' for p in readroots)
 rules=['(version 1)','(allow default)',
 '(deny file-read-data (subpath "/Users") (subpath "/Volumes") (subpath "/private/var/folders"))',
 '(deny file-read-data (require-all (subpath "/private/tmp") (require-not (require-any '+allowread+'))))',
 '(deny file-write* (require-not (require-any (subpath '+quote(run)+') (literal "/dev/null"))))',
 '(deny process-exec (require-not (literal '+quote(PYTHON)+')))',
 '(deny network-outbound (require-not (remote ip "localhost:*")))',
 '(deny network-bind (require-not (local ip "localhost:*")))',
 '(deny network-inbound (require-not (local ip "localhost:*")))']
 profile=run/'execution.sb';profile.write_text('\n'.join(rules)+'\n')
 env={'PATH':'/usr/bin:/bin','HOME':str(run/'home'),'TMPDIR':str(run/'tmp')+'/', 'LANG':'en_US.UTF-8','LC_ALL':'en_US.UTF-8','PYTHONDONTWRITEBYTECODE':'1','PYTHONNOUSERSITE':'1','NO_PROXY':'127.0.0.1,localhost'}
 return profile,env
def command(project,run,args,additional=()):
 profile,env=conf(project,run,additional)
 return ['/usr/bin/sandbox-exec','-f',str(profile),str(PYTHON),*map(str,args)],env
def execute(project,run,args,additional=(),timeout=80):
 cmd,env=command(project,run,args,additional)
 return subprocess.run(cmd,cwd=project,env=env,capture_output=True,text=True,timeout=timeout)
def free_port():
 with socket.socket() as s:
  s.bind(('127.0.0.1',0));return s.getsockname()[1]
def await_http(p,url,seconds=10):
 deadline=time.monotonic()+seconds
 while time.monotonic()<deadline:
  if p.poll() is not None:raise RuntimeError('server exited before readiness')
  try:
   with urllib.request.urlopen(url,timeout=0.5) as r:
    if r.status==200:return
  except Exception:pass
  time.sleep(0.12)
 raise RuntimeError('server not ready within bounded time')
def start(project,run,entry,port,db):
 assert Path(entry).resolve().is_relative_to(Path(project).resolve())
 cmd,env=command(project,run,[entry,'--db',db,'--port',port])
 f=(Path(run)/'server.log.txt').open('a')
 p=subprocess.Popen(cmd,cwd=project,env=env,stdout=f,stderr=subprocess.STDOUT,start_new_session=True)
 return p,f,cmd
def stop(p,f):
 if p.poll() is None:
  p.terminate()
  try:p.wait(timeout=6)
  except subprocess.TimeoutExpired:p.kill();p.wait(timeout=4)
 f.close();return {'pid':p.pid,'exit':p.returncode,'stopped':p.poll() is not None}
