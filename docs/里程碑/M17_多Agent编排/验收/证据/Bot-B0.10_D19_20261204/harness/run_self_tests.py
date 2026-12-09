#!/usr/bin/env python3
"""Run actual author-supplied standard-library tests, separated from host acceptance."""
import json,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence'
from sandbox_driver import execute
label,proj,*extra=sys.argv[1:];project=Path(proj);out=E/'actual-verification'/label;out.mkdir(parents=True,exist_ok=False);r=ROOT/'qa'/label;r.mkdir(exist_ok=False)
results=[]
def attempt(name,args,additional=()):
 try:
  x=execute(project,r,args,additional,timeout=90);results.append({'name':name,'args':[str(x) for x in args],'exit':x.returncode,'stdout':x.stdout,'stderr':x.stderr})
 except Exception as e:results.append({'name':name,'error':type(e).__name__+': '+str(e)})
# Compile actual authored code (syntax is not functional success).
for file in project.rglob('*.py'):
 # ast.parse without creating bytecode; run under host-reviewed data only.
 import ast;ast.parse(file.read_text(),filename=str(file))
for f in sorted((project/'tests').glob('test_b_*.py')):
 if f.name=='test_b_browser.py':
  results.append({'name':f.name,'notExecuted':'Python browser process not in isolated Python exec scope; independently run actual Node Playwright UI acceptance in separate host browser.'})
  continue
 # unittest discovery preserves imports from project for test module.
 attempt(f.name,['-m','unittest','discover','-s',str(project/'tests'),'-p',f.name,'-v'])
for d in extra:
 p=Path(d)
 if p.is_dir():
  for f in sorted(p.rglob('test*.py')):attempt(f.name,['-m','unittest','discover','-s',str(f.parent),'-p',f.name,'-v'],[p])
obj={'scope':'real authored tests under isolated Python sandbox; separate UI/source acceptance','results':results,'allRunPassed':all(x.get('exit')==0 for x in results if 'notExecuted' not in x) and bool([x for x in results if 'exit' in x])}
(out/'result.json').write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
print([(x['name'],x.get('exit'),x.get('notExecuted')) for x in results]);sys.exit(0 if obj['allRunPassed'] else 1)
