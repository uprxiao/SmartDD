#!/usr/bin/env python3
import sys,json,subprocess,os,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence'
from host_api_verify import App
from db_oracle import seed_dates
label,project,entry=sys.argv[1:];p=Path(project);app=App(p,p/entry,ROOT/'qa'/label)
out=E/'actual-verification'/label;out.mkdir(parents=True,exist_ok=False)
env={'PATH':'/usr/bin:/bin','LANG':'en_US.UTF-8','HOME':str(app.run/'browser-home'),'TMPDIR':str(app.run/'browser-tmp')+'/', 'PLAYWRIGHT_BROWSERS_PATH':'/Users/liubu/Library/Caches/ms-playwright'}
for k in ('HOME','TMPDIR'):Path(env[k]).mkdir(parents=True,exist_ok=True)
r={}
try:
 app.boot();app.halt();fixture=seed_dates(app.db);assert fixture['integrity']=='ok' and fixture['errors']==[]; (out/'fixture.json').write_text(json.dumps(fixture,ensure_ascii=False,indent=2)+'\n')
 c=app.boot()
 q=subprocess.run([shutil.which('node'),str(ROOT/'harness/host_ui_dates_s1.mjs'),c.base,str(out)],env=env,cwd=app.run,capture_output=True,text=True,timeout=115)
 r={'exit':q.returncode,'stdout':q.stdout,'stderr':q.stderr}
except Exception as e:r={'executionError':str(e)}
finally:
 app.halt();r['app']=app.evidence()
 (out/'host-run.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
 print({k:v for k,v in r.items() if k!='app'})
sys.exit(0 if r.get('exit')==0 else 1)
