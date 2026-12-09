#!/usr/bin/env python3
"""Actual CLI /context in supported print mode; all model generation requests blocked by local cap."""
from pathlib import Path
import importlib.util,json,os,subprocess,time,re,hashlib
ROOT=Path(__file__).resolve().parent
sp=importlib.util.spec_from_file_location('probe',ROOT/'d35-acp-probe.py');P=importlib.util.module_from_spec(sp);sp.loader.exec_module(P);B=P.B
r=ROOT/'threshold-headless';r.mkdir(exist_ok=False);home=r/'home';cwd=r/'work';cwd.mkdir();o=r/'evidence';o.mkdir()
(o/'append-map.json').write_text('{}')
env=B.env_for(home,16000)
relenv={**env,'D34_GEMINI_ENDPOINT':'https://rjmodel.rjupc.com','D34_MAX_GENERATIONS':'0','D35_APPEND_MAP':str(o/'append-map.json'),'D35_OBSERVER_PROGRESS':str(o/'observer-progress.json')}
relay=subprocess.Popen([P.NODE,str(ROOT/'relay-observer.cjs')],env=relenv,cwd=cwd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
result={'scope':'CLI /context in print mode, local generation cap zero; not ACP automatic compaction evidence','model':P.MODEL,'effort':P.EFFORT,'override':16000,'startedAt':B.utc()}
proc=None;raw=b'';err=b''
try:
 env['GOOGLE_GEMINI_BASE_URL']=B.get_line(relay,20)['endpoint']
 args=[P.AGY,'--model',P.MODEL,'--effort',P.EFFORT,'--mode','plan','--sandbox','--settings',json.dumps({'modelProvider':'gemini'},separators=(',',':')),'--output-format','stream-json','--print-timeout','30s','--print','/context']
 proc=subprocess.Popen(args,env=env,cwd=cwd,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
 try:raw,err=proc.communicate(timeout=40)
 except subprocess.TimeoutExpired as ex:
  result['blocker']='headless process timeout; stopped without any external generation by zero cap'
  result['cleanup']=B.close_child(proc);raw=ex.output or b'';err=ex.stderr or b''
 result['exitCode']=proc.poll();result['stdoutBytes']=len(raw);result['stderrBytes']=len(err);result['stdoutSha256']=P.sha(raw);result['stderrSha256']=P.sha(err)
 facts=[]
 for l in raw.decode(errors='replace').splitlines():
  try:j=json.loads(l)
  except Exception:
   if re.search(r'(?i)auto.compact|context window|threshold|16[,. ]?000|16K|unknown command',l):facts.append({'thresholdDisplay':B.sanitize(l[:250])})
   continue
  kind=str(j.get('type') or j.get('event') or '')
  if 'thought' in kind.lower() or 'reason' in kind.lower():continue
  if kind in ('init','result'):
   # Do not retain arbitrary native raw fields or hidden text.
   facts.append({k:j[k] for k in ('type','subtype','status','conversation_id','model','reason','is_error') if k in j})
  if re.search(r'(?i)auto.compact|context window|threshold|16[,. ]?000|16K|unknown command',l):
   # Only retain visible text field if this is an ordinary message.
   for k in ('content','text','message'):
    v=j.get(k)
    if isinstance(v,str) and re.search(r'(?i)auto.compact|context window|threshold|16[,. ]?000|16K|unknown command',v):facts.append({'thresholdDisplay':B.sanitize(v[:350])})
 result['displayFacts']=facts[:20]
except Exception as ex:result['blocker']=B.sanitize(str(ex))
finally:
 try:result['relay']=B.diag(relay);relay.stdin.write('close\n');relay.stdin.flush()
 except Exception as ex:result['relayError']=B.sanitize(str(ex))
 result['relayCleanup']=B.close_child(relay);result['finishedAt']=B.utc()
 B.dump(o/'display-facts.json',result)
 print('FINAL',json.dumps({k:result.get(k) for k in ('exitCode','blocker','displayFacts','relay')},ensure_ascii=False)[:2000],flush=True)
