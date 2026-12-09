#!/usr/bin/env python3
"""Run actual tester-authored HTTP tests against the integrated Bot artifact in a new DB.
Preserves exact tool return and cleanup; never reports a proposed test as executed.
"""
import os,sys,json,time,subprocess,sqlite3,hashlib
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence';QA=ROOT/'qa'
from sandbox_driver import free_port,start,stop,await_http,execute
REPO=Path('/Users/liubu/hx/4.uprxiao/SmartDD');HELPER=REPO/'out/native/willyou-process-identity'
def utc():return datetime.now(timezone.utc).isoformat()
def ident(args):
 try:return json.loads(subprocess.check_output([str(HELPER),*args],timeout=3,stderr=subprocess.DEVNULL))
 except Exception:return {'state':'unknown'}
def inventory(db):
 if not db.exists():return {'present':False}
 with sqlite3.connect('file:'+str(db)+'?mode=ro',uri=True) as c:
  tables=[r[0] for r in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'")]
  assert all(n.replace('_','').isalnum() for n in tables)
  return {'present':True,'integrity':c.execute('pragma integrity_check').fetchone()[0],'counts':{n:c.execute('select count(*) from "'+n+'"').fetchone()[0] for n in tables}}
def run(label,project,entry,script):
 run=QA/label;run.mkdir(parents=True,exist_ok=False);server=run/'server';client=run/'client';server.mkdir();client.mkdir()
 db=server/'inventory.sqlite3';port=free_port();res={'operation':label,'source':str(project.relative_to(ROOT)),'entry':str(entry.relative_to(project)),'testScript':str(script.relative_to(ROOT)),'testSHA256':hashlib.sha256(script.read_bytes()).hexdigest(),'startAt':utc(),'baseURL':f'http://127.0.0.1:{port}','freshDB':not db.exists()}
 p=None;f=None
 try:
  t0=time.monotonic();p,f,argv=start(project,server,entry,port,db);birth=ident([str(p.pid)])
  await_http(p,res['baseURL']+'/',12);res['startupSeconds']=round(time.monotonic()-t0,3);res['serverPID']=p.pid;res['birth']=birth
  l=subprocess.run(['/usr/sbin/lsof','-nP','-a','-p',str(p.pid),'-iTCP','-sTCP:LISTEN'],capture_output=True,text=True,timeout=5)
  res['actualListen']=l.stdout
  x=execute(project,client,[script,'--base-url',res['baseURL']],[script],timeout=100)
  res['exit']=x.returncode;res['stdout']=x.stdout[:200000];res['stderr']=x.stderr[:200000]
 except Exception as e:
  res['executionError']=type(e).__name__+': '+str(e)
 finally:
  if p is not None:
   res['cleanup']=stop(p,f);res['cleanup']['ownedGroupAfter']=ident(['--owned-process-group',str(p.pid),birth.get('startedAt','')]) if 'birth' in locals() else None
  if db.exists():
   try:res['databasePostRun']=inventory(db)
   except Exception as e:res['databaseError']=str(e)
  if (server/'server.log.txt').exists():res['serverLog']=(server/'server.log.txt').read_text(errors='replace')[-30000:]
  res['endAt']=utc()
  ep=E/'actual-verification'/label;ep.mkdir(parents=True,exist_ok=False);(ep/'result.json').write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({k:v for k,v in res.items() if k not in ('stdout','stderr','serverLog','actualListen')},ensure_ascii=False))
 return res
if __name__=='__main__':
 label,p,entry,script=sys.argv[1:]
 r=run(label,Path(p),Path(p)/entry,Path(script));sys.exit(0 if r.get('exit')==0 and not r.get('executionError') else 1)
