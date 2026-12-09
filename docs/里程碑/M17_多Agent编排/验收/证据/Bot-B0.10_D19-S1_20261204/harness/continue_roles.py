#!/usr/bin/env python3
"""Continue only terminal-valid distinct manager-approved slices. Never retry same operation."""
import sys,os,json,time,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence';H=ROOT/'harness'
from host_state import read
P=sys.executable
base_env={**os.environ,'WY_D19_ROOT':str(ROOT),'PYTHONDONTWRITEBYTECODE':'1'}
def runscript(script,args):
 p=subprocess.run([P,str(H/script),*map(str,args)],env=base_env,cwd=ROOT,capture_output=True,text=True)
 print(script,*args,'exit',p.returncode,p.stdout[-900:],p.stderr[-500:],flush=True)
 if p.returncode:raise RuntimeError(script+' failed')
def wait_result(label,bound=300):
 p=E/'turns'/label/'result.json';end=time.monotonic()+bound
 while time.monotonic()<end:
  if p.exists():
   try:d=read(p);s=read(E/'host-state.json')
   except (ValueError,FileNotFoundError):time.sleep(.15);continue
   if label not in s['active']:return d
  time.sleep(.5)
 raise RuntimeError('no terminal result file for '+label)
def invoke(tid,label,methods,effort=None,reason=None):
 log=E/(label+'.log.txt');env={**base_env}
 if effort:env['D19_CODEX_EFFORT']=effort
 args=[P,str(H/'host_state.py'),tid,label,','.join(methods),str(H/(label+'.txt')),'-']
 if reason:args.append(reason)
 with log.open('w') as f:
  p=subprocess.run(args,env=env,cwd=ROOT,stdout=f,stderr=subprocess.STDOUT)
 print('native',label,'exit',p.returncode,flush=True)
 if not (E/'turns'/label/'result.json').exists():raise RuntimeError('no result after native invocation '+label)
 d=read(E/'turns'/label/'result.json')
 if d['status']!='passed-native-artifact':raise RuntimeError(label+' '+d['status']+' (no retry)')
 return d
def checked_wait(label):
 d=wait_result(label);print('observed',label,d['status'],flush=True)
 if d['status']!='passed-native-artifact':raise RuntimeError(label+' '+d['status']+' (no retry)')
 return d
def methods(r):return [m.removeprefix('d15-') for m in r['selected_methods']]
def run_tester():
 # Actual independent two smaller test deliverables; no source input.
 a='21-tester-coverage';b='22-tester-script'
 runscript('tester_replan.py',['coverage-prompt',a])
 invoke('T05',a,['principle-test-behavior-not-implementation'],'medium','lead-approved new independently bounded coverage artifact')
 runscript('tester_replan.py',['coverage-consume',a])
 runscript('tester_replan.py',['script-prompt',b,a])
 invoke('T05',b,['principle-test-behavior-not-implementation','principle-prove-it-works'],'medium','distinct lead-approved executable core test artifact')
 runscript('tester_replan.py',['script-consume',b,a])
def flash():
 labels=['17-flash-s1','18-flash-s2','19-flash-s3','20-flash-s4'];rows=read(E/'artifacts/flash-budget-recovery-plan.json')['slices']
 checked_wait(labels[1]);runscript('flash_replan.py',['consume',1,labels[1]])
 for i in range(2,len(labels)):
  l=labels[i];runscript('flash_replan.py',['prepare',i,l,*labels[:i]])
  invoke('T03',l,methods(rows[i]),None,'distinct lead-approved file slice '+rows[i]['id'])
  runscript('flash_replan.py',['consume',i,l])
 runscript('flash_replan.py',['assemble',*labels])
def codex():
 labels=['25-codex-s1','26-codex-s2','27-codex-s3','28-codex-s4','29-codex-s5','30-codex-s6','31-codex-s7'];rows=read(E/'artifacts/codex-scoped-plan.json')['slices']
 checked_wait(labels[0]);runscript('codex_replan.py',['consume',0,labels[0]])
 for i in range(1,len(labels)):
  l=labels[i];runscript('codex_replan.py',['prepare',i,l,*labels[:i]])
  invoke('T04',l,methods(rows[i]),'medium','distinct lead-approved file slice '+rows[i]['id'])
  runscript('codex_replan.py',['consume',i,l])
 runscript('codex_replan.py',['assemble',*labels])
if __name__=='__main__':
 role=sys.argv[1]
 if role=='flash':
  try:flash()
  except Exception as e:print('FLASH_STOP',str(e),flush=True)
  # T05 is independent, still continue after A finishes or explicit A failure with cleanup.
  if read(E/'host-state.json')['status']['T05']=='pending':
   try:run_tester()
   except Exception as e:print('TESTER_STOP',str(e),flush=True);sys.exit(2)
 elif role=='codex':
  try:codex()
  except Exception as e:print('CODEX_STOP',str(e),flush=True);sys.exit(2)
