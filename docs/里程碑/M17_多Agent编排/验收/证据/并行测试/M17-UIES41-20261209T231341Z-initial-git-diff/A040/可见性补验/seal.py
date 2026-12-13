import hashlib,json,os,re,subprocess
from pathlib import Path
r=Path(__file__).resolve().parent
assert r==Path('/private/tmp/willyou-a040-visible-review.0wQdAwTP')
e=r/'evidence'
load=lambda n:json.loads((e/n).read_text())
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
s=load('app-seed-before.json')
res=load('result.json')
assert res.get('finishedAt')
db=r/'userData'/'smartdd.db'
assert not any(db.parent.glob('smartdd.db-*'))
holders=subprocess.run(['/usr/sbin/lsof',str(db)],capture_output=True)
assert holders.returncode==1 and not holders.stdout
original=Path(s['priorClosed']['db'])
assert sha(original)==s['priorClosed']['dbSha256']
for p,h in s['priorOriginalPaths'].items():
    assert sha(Path(p))==h
for name,key in [('manifest','manifestSha256'),('result','resultSha256'),('closure-independent','closureSha256')]:
    assert sha(Path(s['priorClosed']['root'])/'evidence'/(name+'.json'))==s['priorClosed'][key]
original_project=Path(s['projectRoot'])
assert original_project.is_dir() and not list(original_project.iterdir())
a=json.loads(subprocess.check_output(['/usr/bin/python3',str(r/'audit.py')]))
assert a==load('seed-audit.json')
sessions=[]
for q in res['sessions']:
    pid=q['owner']['pid']
    try: os.kill(pid,0)
    except ProcessLookupError: pass
    else: raise AssertionError(f'Exact test PID {pid} is still present')
    assert q['exit']=={'pid':pid,'code':0,'signal':None} and q['portAfter']=='ECONNREFUSED' and q['noWal']
    assert not q['rendererErrors'] and not q['http']
    sessions.append({'pid':pid,'port':q['port'],'exit':q['exit'],'portAfter':q['portAfter']})
scope={'status':res['status'],'sessions':sessions,'noDbWalOrHolder':True,'sameClosedBusinessAndProtectedFiles':True,
       'priorSourceSha256':s['priorClosed']['dbSha256'],'actualDbSha256':sha(db),
       'originalProjectRemainsEmpty':True,'inputCount':len(res['input']),'screenshots':res['shots']}
(e/'closure.json').write_text(json.dumps(scope,ensure_ascii=False,indent=2)+'\n')
paths=[r/n for n in ('driver.mjs','geometry.mjs','launcher.sh','audit.py','seal.py') if (r/n).exists()]
paths.append(r/'launch.sh')
paths.extend(sorted(p for p in e.iterdir() if p.is_file() and p.name!='manifest.json'))
manifest=[]
for path in paths:
    content=path.read_bytes()
    if path.suffix!='.png':
        assert not re.search(rb'(^|[^A-Za-z0-9_])(?:sk-[A-Za-z0-9_-]{20,}|Bearer [A-Za-z0-9_.-]{20,})',content),path
    manifest.append({'relativePath':str(path.relative_to(r)),'sha256':hashlib.sha256(content).hexdigest(),'bytes':len(content)})
(e/'manifest.json').write_text(json.dumps({'scope':'M17-A040 original review viewport and current delivery guard','files':manifest},ensure_ascii=False,indent=2)+'\n')
