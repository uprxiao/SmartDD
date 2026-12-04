#!/usr/bin/env python3
"""Verify saved sanitized public-read receipts and bounded local facts, no network/native process."""
import argparse,pathlib,json,hashlib,sys,re
from pathlib import Path
H=lambda b:hashlib.sha256(b).hexdigest()
def read(p):return json.loads(p.read_text())
a=argparse.ArgumentParser();a.add_argument('--artifact',type=Path,required=True);a.add_argument('--r9-result',type=Path,required=True);v=a.parse_args();d=v.artifact.resolve()
fetch=read(d/'attempt-001/fetch-summary.json');one=read(d/'verify-001/result.json');two=read(d/'verify-002/result.json');objects=read(d/'verify-002/object-integrity.json');r9=read(v.r9_result)
assert H(v.r9_result.read_bytes())==one['r9ResultSHA256']==two['r9ResultSHA256']
assert H((d/'attempt-001/fetch-summary.json').read_bytes())==one['fetchReceiptSHA256']==two['fetchReceiptSHA256']
for x in (one,two):
 for s in x['results']:assert s['publicCommitVerified'] and s['actualCommitObjectHashVerified'] and s['allPackageFileSetsMatch'] and s['allKnownBlobIdsMatch'] and s['allKnownActualPublicBytesMatch'] and s['localSourceUnchanged'] and not s['additionalPublicLicenseNoticePaths']
summ=[]
byfetch={x['source']:x for x in fetch};byobj={x['source']:x for x in objects}
for x,y in zip(one['results'],two['results']):
 name=x['source'];f=byfetch[name];o=byobj[name];assert y['source']==name
 assert f['requestedCommit']==f['actualCommit']==x['actualCommit']==y['actualCommit']==o['canonicalCommitObjectHash']==o['exactFetchHead']
 assert f['treeOid']==x['publicTreeOid']==y['publicTreeOid']==o['canonicalRootTreeObjectHash'] and o['commitHeaderBindsTree']
 assert o['noOtherRefsOrTags'] and o['onlyExpectedBoundedBlobObjectsPresent']
 a1=x['boundedBlobRead'];assert a1['exit']==0 and a1['boundedObjectRead'] and y['boundedBlobRead'] is None
 assert set(a1['requestedBlobOids'])==set(o['expectedBlobOids'])=={r['publicTreeEntry']['oid'] for r in x['files']}
 initial=read(d/'attempt-001'/(name+'-commands.json'));req=[r for r in initial if 'fetch' in r['argv']]
 assert len(req)==1 and req[0]['exit']==0 and req[0]['argv'][-1]==f['actualCommit'] and 'http.followRedirects=false' in req[0]['argv'] and 'credential.helper=' in req[0]['argv'] and '--filter=blob:none' in req[0]['argv']
 trace=read(d/'verify-001'/(name+'-comparison-commands.json'));net=[r for r in trace if not r['localOnly']]
 assert len(net)==1 and net[0]['exit']==0 and set(net[0]['stdinObjectIds'])==set(o['expectedBlobOids']) and '--stdin'in net[0]['argv']
 trace2=read(d/'verify-002'/(name+'-comparison-commands.json'));assert all(t['localOnly'] for t in trace2)
 root=Path(r9['sources'][name]['sourceRoot']).resolve(strict=True)
 for row in x['files']:
  rel=row['path'];p=root/rel;assert p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(root)
  b=p.read_bytes();hash1=hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest();hash256=H(b)
  remote_oid=row['publicTreeEntry']['oid'];assert hash1==remote_oid==row['localGitBlobSHA1']==row['localBlobOid']
  assert hash256==row['localSHA256']==row['publicReadSHA256'] and row['actualContentMatches'] and row['publicBlobOwnOidMatches'] and row['modeMatches']
  assert row['publicTreeEntry']['mode'] in ('100644','100755') and row['publicTreeEntry']['type']=='blob'
  for t in (trace,trace2):
   real_blob=[z for z in t if z['argv'][-3:]==['cat-file','blob',remote_oid]]
   assert len(real_blob)==1 and real_blob[0]['exit']==0 and real_blob[0]['stdoutSHA256']==hash256 and real_blob[0]['stdoutBytes']==len(b)
 assert len(o['expectedBlobOids'])==len(x['files'])==o['objectTypeCounts']['blob']
 summ.append({'source':name,'exactCommit':x['actualCommit'],'rootTree':x['publicTreeOid'],'actualPublicFileReceiptCount':len(x['files']),'allExactBytesModes':True,'noExtraLicenseNoticePaths':True,'onlyExpectedBlobs':True})
for x in (one,two):
 for s in x['results']:s.pop('boundedBlobRead',None)
assert one==two
print(json.dumps({'status':'saved public object receipt consistency + local source content verified','scope':'offline only; no renewed public transport or raw public blob bodies retained','sources':summ},ensure_ascii=False,sort_keys=True))
