#!/usr/bin/python3
"""Only own subprocess Popen and exact launch identity. No shared/daily processes."""
import pathlib, subprocess, json, time, os, sys, signal
root=pathlib.Path('/tmp/d15-stability').resolve()
repo=pathlib.Path('/Users/liubu/hx/4.uprxiao/SmartDD')
helper=repo/'out/native/willyou-process-identity'
exe=repo/'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'
base=root/sys.argv[1]
assert base.parent==root and not base.exists()
base.mkdir();(base/'tmp').mkdir()
env={'PATH':'/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(root/'home'),'TMPDIR':str(base/'tmp'),'ELECTRON_RUN_AS_NODE':'1'}
report={'layer':'actual isolated OS host process killed, real fixture agents; not packaged App, no external model','checks':[]}
def jsoncall(*args): return json.loads(subprocess.check_output([str(helper),*map(str,args)],timeout=3,env=env))
def waitfor(fn,label,seconds=20):
    d=time.monotonic()+seconds
    while time.monotonic()<d:
        x=fn()
        if x:return x
        time.sleep(0.05)
    raise TimeoutError(label)
def checkpoint():
    try:
        x=json.loads((base/'crash-ready.json').read_text())
        y=json.loads((base/'crash-ready-result.json').read_text())
        if y['checks'][-1]['name'].startswith('host process ready'):return x
    except (OSError,ValueError,KeyError,IndexError): pass
old=None;new=None
try:
    with (base/'crash-host.log').open('w') as log:
        old=subprocess.Popen([str(exe),str(root/'build/host-study.cjs'),'crash-ready',str(base)],cwd=base,env=env,stdin=subprocess.DEVNULL,stdout=log,stderr=subprocess.STDOUT)
        ready=waitfor(checkpoint,'ready checkpoint')
        before=jsoncall(old.pid)
        assert old.poll() is None and ready['host']['pid']==old.pid and before['state']=='running' and before['startedAt']==ready['host']['startedAt']
        worker_observed=[jsoncall(r['identity']['pid']) for r in ready['allWorkers']]
        assert all(x['state']=='running' for x in worker_observed)
        assert all(x['startedAt']==r['identity']['startedAt'] for x,r in zip(worker_observed,ready['allWorkers']))
        report['checks'].append({'name':'before-kill actual host and workers exact PID+birth match','host':before,'workers':worker_observed,'passed':True})
        started=time.monotonic()
        old.kill(); assert old.wait(timeout=10)==-signal.SIGKILL
        def workers_stopped():
            x=[jsoncall('--owned-process-group',r['identity']['pid'],r['identity']['startedAt']) for r in ready['allWorkers']]
            return x if all(r['state']=='stopped' for r in x) else False
        groups=waitfor(workers_stopped,'fixture children EOF/drain',15)
        assert jsoncall(old.pid)['state']=='stopped'
        report['checks'].append({'name':'crashed original host + fixture groups genuinely stopped; no restarted processes','exitCode':old.returncode,'groups':groups,'ms':round((time.monotonic()-started)*1000),'passed':True})
    restarted=time.monotonic()
    with (base/'recovery-host.log').open('w') as log:
        new=subprocess.Popen([str(exe),str(root/'build/host-study.cjs'),'crash-recover',str(base)],cwd=base,env=env,stdin=subprocess.DEVNULL,stdout=log,stderr=subprocess.STDOUT)
        code=new.wait(timeout=65)
    recovery=json.loads((base/'crash-recover-result.json').read_text())
    report['recoveryProcess']={'pid':new.pid,'exitCode':code,'ms':round((time.monotonic()-restarted)*1000),'status':recovery.get('status')}
    assert code==0 and recovery['status']=='passed',recovery.get('error')
    report['status']='passed'
except Exception as e:
    report['status']='failed';report['error']=repr(e)
finally:
    for p in [old,new]:
        if p and p.poll() is None:
            p.terminate()
            try:p.wait(timeout=5)
            except subprocess.TimeoutExpired:p.kill();p.wait(timeout=5)
    report['cleanup']={'originalEnded':old is None or old.poll() is not None,'newEnded':new is None or new.poll() is not None}
    (base/'crash-driver-result.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(report,ensure_ascii=False))
sys.exit(0 if report['status']=='passed' else 1)
