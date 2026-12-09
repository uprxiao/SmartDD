#!/usr/bin/python3
"""Launch only this isolated native Electron host, never user App/data. Loopback only."""
import subprocess,pathlib,os,sys,json
root=pathlib.Path('/tmp/d15-stability').resolve()
repo=pathlib.Path('/Users/liubu/hx/4.uprxiao/SmartDD')
base=root/sys.argv[1];assert base.parent==root and not base.exists()
base.mkdir()
for n in ['home','tmp','userdata']:(base/n).mkdir()
env={'PATH':'/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(base/'home'),'TMPDIR':str(base/'tmp'),'SHELL':'/bin/sh'}
exe=repo/'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'
with (base/'host.log').open('w') as log:
    p=subprocess.Popen([str(exe),'--user-data-dir='+str(base/'userdata'),str(root/'build/browser-study.cjs'),str(base)],stdout=log,stderr=subprocess.STDOUT,cwd=base,env=env,stdin=subprocess.DEVNULL)
    (base/'driver-pid.json').write_text(json.dumps({'pid':p.pid,'base':str(base),'exe':str(exe)}))
    try: rc=p.wait(timeout=150)
    except subprocess.TimeoutExpired:
        p.terminate()
        try:p.wait(timeout=8)
        except subprocess.TimeoutExpired:p.kill();p.wait(timeout=5)
        rc=124
    (base/'status.txt').write_text(str(rc)+'\n')
print((base/'host.log').read_text()[-1500:])
sys.exit(rc)
