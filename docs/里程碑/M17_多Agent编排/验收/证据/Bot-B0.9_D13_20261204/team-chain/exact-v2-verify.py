"""Run the extra 7 objective cases against exact primary V2 artifact bytes (not semantic extracted fixture). No new native model calls."""
import json,subprocess,sys,hashlib
from pathlib import Path
r=Path('/tmp/d13-team-chain')
p=r/'artifact/v2.py'
primary=json.loads((r/'evidence/v2-host-tests.json').read_text())
assert hashlib.sha256(p.read_bytes()).hexdigest()==primary['codeSHA256']
rows=[{'id':'a','status':'todo','title':'Alpha task'},{'id':'b','status':'done','title':'BETA note'},{'id':'c','status':'todo','title':'beta task'},{'id':'d','status':'done','title':'Gamma'},{'id':'e','status':'todo','title':'Straße'}]
tests=[('all',None,None,['a','b','c','d','e']),('empty','','',['a','b','c','d','e']),('status','todo',None,['a','c','e']),('query',None,'beta',['b','c']),('AND','todo','BETA',['c']),('none','done','ALPHA',[]),('unicode-casefold',None,'STRASSE',['e'])]
# Archived primary V2 was checked by strict AST gate before any execution. Re-check prior code exact bytes and run same reviewed pure-function harness with no inherited env.
x=subprocess.run([sys.executable,'-I','-S',str(r/'artifact/reconcile_objective.py'),str(p)],input=json.dumps({'rows':rows,'tests':tests}),text=True,capture_output=True,timeout=4,env={'PATH':'/usr/bin:/bin','HOME':str(r/'runtime'),'LANG':'C'},cwd=str(r/'runtime'))
obs=json.loads(x.stdout);o={'artifact':'artifact/v2.py','codeSHA256':primary['codeSHA256'],'exit':x.returncode,'stderr':x.stderr,'actualTests':obs,'passed':x.returncode==0 and len(obs)==7 and all(i['passed'] for i in obs),'note':'The earlier extracted-role V2 extension differed only in whitespace; new exact raw-artifact run removes digest ambiguity. No native prompt reissued.'}
(r/'evidence/v2-exact-extra.json').write_text(json.dumps(o,indent=2)+'\n')
print(o['passed'],o['codeSHA256'],len(obs))
