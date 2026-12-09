#!/usr/bin/env python3
"""Isolated native CLI threshold display, with all model generation traffic blocked locally."""
from pathlib import Path
import importlib.util,json,os,subprocess,time,re,pexpect,hashlib
ROOT=Path(__file__).resolve().parent
sp=importlib.util.spec_from_file_location('probe',ROOT/'d35-acp-probe.py');P=importlib.util.module_from_spec(sp);sp.loader.exec_module(P);B=P.B
r=ROOT/'threshold-display-r2';r.mkdir(exist_ok=False);home=r/'home';cwd=r/'work';cwd.mkdir();o=r/'evidence';o.mkdir()
(o/'append-map.json').write_text('{}');env=B.env_for(home,16000);env['TERM']='xterm-256color';env['COLORTERM']='truecolor'
relenv={**env,'D34_GEMINI_ENDPOINT':'https://rjmodel.rjupc.com','D34_MAX_GENERATIONS':'0','D35_APPEND_MAP':str(o/'append-map.json'),'D35_OBSERVER_PROGRESS':str(o/'observer-progress.json')}
relay=subprocess.Popen([P.NODE,str(ROOT/'relay-observer.cjs')],env=relenv,cwd=cwd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
result={'scope':'actual CLI display only, local generation cap zero; does not prove ACP mode threshold','model':P.MODEL,'effort':P.EFFORT,'override':16000,'startedAt':B.utc()}
proc=None;raw=''
def capture(seconds,stop=None):
 global raw
 deadline=time.monotonic()+seconds
 while time.monotonic()<deadline:
  try:
   s=proc.read_nonblocking(65536,timeout=min(1,max(.05,deadline-time.monotonic())));raw+=s
   if stop and re.search(stop,raw,re.I):return
  except pexpect.TIMEOUT:continue
  except pexpect.EOF:return
try:
 z=B.get_line(relay,20);env['GOOGLE_GEMINI_BASE_URL']=z['endpoint']
 args=['--model',P.MODEL,'--effort',P.EFFORT,'--mode','plan','--sandbox','--settings',json.dumps({'modelProvider':'gemini'},separators=(',',':'))]
 proc=pexpect.spawn(P.AGY,args,env=env,cwd=str(cwd),encoding='utf-8',codec_errors='replace',timeout=30,dimensions=(48,125))
 # Only enter the documented slash command after its actual model header appears.
 capture(40,stop=r'gemini[ -]4[ -]neon|Gemini 4 Neon|not signed in')
 if not re.search(r'gemini[ -]4[ -]neon',raw,re.I):raise RuntimeError('native model header not seen')
 capture(2)
 proc.send('/context');proc.send('\r');capture(20,stop=r'(?:auto.?compaction|auto.?compact).{0,100}(?:16[,. ]?000|16K)')
 capture(2)
except Exception as ex:result['blocker']=str(ex)
finally:
 if proc:
  try:proc.sendcontrol('c');capture(1);proc.sendcontrol('d');capture(1);proc.close(force=True)
  except Exception:pass
  result['processExited']=not proc.isalive()
 try:
  result['relay']=B.diag(relay);relay.stdin.write('close\n');relay.stdin.flush()
 except Exception as ex:result['relayError']=str(ex)
 try: result['relayCleanup']=B.close_child(relay)
 except BrokenPipeError:
  result['relayCleanup']={'exitCode':relay.poll(),'closedPipe':True}
 result['finishedAt']=B.utc()
 # Terminal raw stays private. Strip ANSI control and select only actual threshold-related public lines.
 cleaned=re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07|\x1b[()=><]', '', raw)
 cleaned=B.sanitize(cleaned)
 (r/'private-tui.txt').write_text(cleaned)
 candidates=[]
 for line in cleaned.splitlines():
  if re.search('auto.?compact|compaction threshold|16[,. ]?000|\b16K\b|context window|gemini[ -]4[ -]neon',line,re.I):
   if len(line)<1500 and line not in candidates:candidates.append(line[:400])
 result['displayFacts']=candidates[:40];result['loginPromptSeen']='Select login method' in cleaned
 B.dump(o/'display-facts.json',result)
 print('FINAL',json.dumps({k:result.get(k) for k in ('model','override','processExited','blocker','displayFacts')},ensure_ascii=False),flush=True)
