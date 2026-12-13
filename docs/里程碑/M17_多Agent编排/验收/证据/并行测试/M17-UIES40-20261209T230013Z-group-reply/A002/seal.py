import hashlib
import json
import os
import re
import subprocess
from pathlib import Path

r=Path(__file__).resolve().parent
assert r==Path('/private/tmp/willyou-a002-group-drafts.wXjuTH9L')
e=r/'evidence'
db=r/'userData'/'smartdd.db'
load=lambda n:json.loads((e/n).read_text())
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
res=load('result.json')
assert res.get('finishedAt')
sessions=[]
for s in res['sessions']:
    pid=s['owner']['pid']
    try: os.kill(pid,0)
    except ProcessLookupError: pass
    else: raise AssertionError(f'App {pid} is still present')
    assert s['exit']=={'pid':pid,'code':0,'signal':None}
    assert s['processAfter']['state']=='stopped' and s['portAfter']=='ECONNREFUSED' and s['noWal']
    assert not s['rendererErrors'] and not s['http']
    sessions.append({'pid':pid,'port':s['port'],'exit':s['exit'],'portAfter':s['portAfter']})
lsof=subprocess.run(['/usr/sbin/lsof',str(db)],capture_output=True,text=True)
assert lsof.returncode==1 and not lsof.stdout
assert not any(db.parent.glob('smartdd.db-*'))
baseline=load('preflight.json')['baseline']
actual=json.loads(subprocess.check_output(['/usr/bin/python3',str(r/'audit.py')]))
protected=('protected','profiles','providers','git')
assert all(actual[k]==baseline[k] for k in protected)
if res['status']=='passed-a002-steps-3-and-4-draft-substeps':
    assert len(sessions)==2 and res['dialog']['accepted']
    assert actual==load('closed-first.json')==load('closed-cold.json')
    assert len(actual['works'])==2 and [x['kind'] for x in actual['events']]==['draft-created','draft-created','draft-cancelled']
assert all(n==0 for n in actual['protected'].values())
(e/'closure.json').write_text(json.dumps({'status':res['status'],'sessions':sessions,'databaseHolders':0,'databaseSidecars':[],
    'actualGit':actual['git'],'initialDbSha256':load('seed.json')['dbSha256'],'closedDbSha256':sha(db),
    'protectedCounts':actual['protected'],'actualBusinessEvents':actual['events'],'inputCount':len(res['input'])},ensure_ascii=False,indent=2)+'\n')
files=[r/n for n in ('driver.mjs','fixture.private.test.ts','geometry.mjs','audit.py','launch.sh','seal.py')]
files.append(r/'initial-red'/'fixture.private.test.ts')
files.extend(sorted(p for p in e.iterdir() if p.is_file() and p.name!='manifest.json'))
manifest=[]
for p in files:
    content=p.read_bytes()
    if p.suffix!='.png':
        assert not re.search(rb'(^|[^A-Za-z0-9_])(?:sk-[A-Za-z0-9_-]{20,}|Bearer [A-Za-z0-9_.-]{20,})',content),p
    manifest.append({'relativePath':str(p.relative_to(r)),'sha256':hashlib.sha256(content).hexdigest(),'bytes':len(content)})
(e/'manifest.json').write_text(json.dumps({'scope':'M17-A002 E steps 3 and 4, independently created group draft history','files':manifest},ensure_ascii=False,indent=2)+'\n')
