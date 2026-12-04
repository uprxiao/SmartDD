#!/usr/bin/env python3
"""Offline correlations only; no Git/network/third-party execution."""
import json,hashlib,sys
from pathlib import Path
root,matt,out=map(Path,sys.argv[1:])
def load(p):return json.loads(p.read_text())
def sha(b):return hashlib.sha256(b).hexdigest()
plan=load(root/'bounded-plan.json'); source=plan['sources']['matt']; pp=next(iter(source['packages'])); p=source['packages'][pp]
results=[]
for i in ('001','002'):
 d=root/('compare-'+i); rr=load(d/'result.json'); r=rr['results'][0]
 assert rr['sourcePlanSHA256']==sha((root/'bounded-plan.json').read_bytes())
 assert rr['fetchReceiptSHA256']==sha((root/'acquisition/fetch-summary.json').read_bytes())
 assert r['actualCommit']==source['commit'] and r['publicCommitVerified'] and r['canonicalRootTreeVerified']
 assert r['fullPackageCount']==1 and r['allRequestedRawBlobRead'] and not r['unexpectedRefs'] and r['objects']['actualBlobCount']==4 and r['objects']['onlyRequestedBlobs']
 cmds=load(d/'matt-comparison-commands.json'); blobs={q['argv'][-1]:q for q in cmds if q['argv'][-3:-1]==['cat-file','blob']}
 paths={x['path'] for x in p['files']}; assert paths=={f.relative_to(matt).as_posix() for f in (matt/pp).rglob('*') if f.is_file()}
 rows={x['path']:x for x in r['files']};assert set(rows)==paths|{'LICENSE'}
 tree=next(q for q in cmds if q['argv'][-1]==pp and 'ls-tree' in q['argv']);tb=tree['stdout'].encode();assert tree['stdoutSHA256']==sha(tb) and tree['localOnly']
 tr={}
 for row in tb.split(b'\0'):
  if row:
   meta,path=row.split(b'\t',1);mode,typ,oid=meta.decode().split();tr[path.decode()]={'mode':mode,'oid':oid,'path':path.decode(),'type':typ}
 assert set(tr)==paths
 for path,x in rows.items():
  b=(matt/path).read_bytes();oid=hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest();z=blobs[oid];pub=x['publicTreeEntry']
  assert x['exactByteOIDModeMatch'] and z['exit']==0 and z['localOnly'] and z['stdoutSHA256']==sha(b) and z['stdoutBytes']==len(b)
  assert pub['oid']==oid and x['publicRawBlob']['sha256']==sha(b) and pub['mode']==('100755' if (matt/path).stat().st_mode&0o111 else '100644')
  if path in paths:assert tr[path]==pub
 results.append({'actualCommit':r['actualCommit'],'rawUniqueBlobs':r['objects']['actualBlobCount'],'exactPaths':sorted(rows),'fullPackage':True,'addedRefs':False})
assert results[0]==results[1]
a=load(root/'source-anchors.json');b=(matt/a['path']).read_bytes();assert a['fileSHA256']==sha(b)
for x in a['anchors']:assert sha(b.splitlines()[x['line']-1])==x['lineSHA256']
result={'scope':'same actual public bounded raw receipt offline correlation; no model or native execution','actual':results[0],'sourceAnchors':len(a['anchors']),'noDefaultInvocation':True}
out.write_text(json.dumps(result,sort_keys=True,indent=2)+'\n')
print(json.dumps(result))
