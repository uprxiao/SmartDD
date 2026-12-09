"""Live browser test coordinating an actual stop of the private loopback server."""
import sys,json,subprocess,shutil,time,signal,os
from pathlib import Path
from host_api_verify import App
ROOT=Path(__file__).resolve().parents[1];label,project,entry=sys.argv[1:];p=Path(project);a=App(p,p/entry,ROOT/'qa'/label);out=ROOT/'evidence/actual-verification'/label;out.mkdir(parents=True);signals=a.run/'browser-signals';signals.mkdir();home=a.run/'browser-home';tmp=a.run/'browser-tmp';home.mkdir();tmp.mkdir()
env={'PATH':'/usr/bin:/bin','LANG':'en_US.UTF-8','HOME':str(home),'TMPDIR':str(tmp)+'/', 'PLAYWRIGHT_BROWSERS_PATH':'/Users/liubu/Library/Caches/ms-playwright'};r={}
proc=None
try:
 c=a.boot();proc=subprocess.Popen([shutil.which('node'),str(ROOT/'harness/host_ui_disconnect.mjs'),c.base,str(out),str(signals)],env=env,cwd=a.run,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
 deadline=time.monotonic()+15
 while time.monotonic()<deadline and proc.poll() is None and not (signals/'ready').exists():time.sleep(0.05)
 assert (signals/'ready').exists(),'browser did not render seeded item'
 a.halt();assert a.starts[-1]['cleanup']['stopped'];assert a.starts[-1]['cleanup']['ownedGroupAfter']['state']=='stopped';(signals/'stopped').write_text('private service confirmed stopped')
 stdout,stderr=proc.communicate(timeout=20);r={'exit':proc.returncode,'stdout':stdout,'stderr':stderr,'actualReady':True,'actualStopped':True}
except Exception as e:
 r={'error':type(e).__name__+': '+str(e)}
 if proc and proc.poll() is None:
  os.killpg(proc.pid,signal.SIGTERM);proc.communicate(timeout=5)
finally:
 a.halt();r['app']=a.evidence();(out/'host-run.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
print({k:v for k,v in r.items() if k!='app'});sys.exit(0 if r.get('exit')==0 else 1)
