import hashlib
import json
import os
import re
import subprocess
from pathlib import Path
r=Path(__file__).resolve().parent
assert r==Path('/private/tmp/willyou-a040-stale-app.MQWK8iH0')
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
before=load('seed-audit.json')
actual=json.loads(subprocess.check_output(['/usr/bin/python3',str(r/'audit.py')]))
equal={k:actual[k]==before[k] for k in ('empty','exact','files','decisions')}
appended=actual['events'][len(before['events']):]
assert actual['events'][:len(before['events'])]==before['events']
assert all(equal.values()),equal
assert len(appended)==1 and appended[0]['kind']=='work-waits-explicit-continue'
assert actual['runs']==[{**before['runs'][0],'state':'awaiting-continue','version':before['runs'][0]['version']+1}]
(e/'closure-independent.json').write_text(json.dumps({'status':res['status'],'sessions':sessions,'databaseHolders':0,
    'databaseSidecars':[],'sourceBeforeSha':load('app-seed-before.json')['dbSHA256'],'closedSha':sha(db),
    'unchangedExactGroups':equal,'knownStartupRecovery':appended,'actualInputCount':len(res['input']),
    'actualScreenshotCount':len(res['shots'])},ensure_ascii=False,indent=2)+'\n')
files=[r/f for f in ('driver.mjs','fixture.private.test.ts','original-seed.test.ts','geometry.mjs','launch.sh','audit.py','seal.py')]
files.extend([r/'attic'/'fixture.private.test.ts',r/'attic-2'/'fixture.private.test.ts'])
files.extend(sorted(p for p in e.iterdir() if p.is_file() and p.name!='manifest.json'))
manifest=[]
for p in files:
    content=p.read_bytes()
    if p.suffix!='.png':
        assert not re.search(rb'(^|[^A-Za-z0-9_])(?:sk-[A-Za-z0-9_-]{20,}|Bearer [A-Za-z0-9_.-]{20,})',content),p
    manifest.append({'relativePath':str(p.relative_to(r)),'sha256':hashlib.sha256(content).hexdigest(),'bytes':len(content)})
(e/'manifest.json').write_text(json.dumps({'scope':'M17-A040 packaged-app read-only projection on authentic production ledger and controlled M14 history','files':manifest},ensure_ascii=False,indent=2)+'\n')
