#!/usr/bin/env python3
"""Read-only source/package binding. Arguments are hashes from coordinator's completed
DEV72 build; never starts an App or writes any package/source/data path."""
import sys,json,hashlib
from pathlib import Path
r=Path(__file__).resolve().parent
assert r==Path('/private/tmp/willyou-bot-development.g3HVpS/DEV72-A066-offline.VMSKpP')
c=r.parent
assert len(sys.argv)==5,'args: app.asar SHA256, MacOS/WillYou SHA256, native/willyou-files SHA256, native/willyou-process-identity SHA256'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
for x in sys.argv[1:]:assert len(x)==64 and set(x)<=set('0123456789abcdef')
seedpath=c/'DEV72-source-manifest.json';newpath=c/'DEV72-source-manifest.json'
assert sha(seedpath)=='590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac'
assert sha(newpath)=='590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac'
def lists(p):
 a=json.loads(p.read_text());z=a['overlay']+a['approvedAssets'];assert len(z)==len({x['path'] for x in z})==349
 return {x['path']:x['sha256'] for x in z}
a=lists(seedpath);b=lists(newpath);assert set(a)==set(b)
delta={k:{'old':a[k],'new':b[k]} for k in a if a[k]!=b[k]}
assert delta=={},delta
for k,v in b.items():assert sha(c/'DEV72-source'/k)==v,k
e=c/'DEV72-release/mac-arm64/WillYou.app/Contents'
paths=[e/'Resources/app.asar',e/'MacOS/WillYou',e/'Resources/native/willyou-files',e/'Resources/native/willyou-process-identity']
for p,h in zip(paths,sys.argv[1:]):assert str(p.resolve()).startswith(str(c/'DEV72-release')+'/') and sha(p)==h,p
immutable=json.loads((r/'immutable.json').read_text())
assert immutable['source']['manifestSHA256']==sha(seedpath) and immutable['bootEligible']
assert sha(Path(immutable['physicalDB']))==immutable['closedDbSHA256']
out={'sourceName':'DEV72-source','releaseName':'DEV72-release','manifestSHA256':sha(newpath),'seedSourceManifestSHA':sha(seedpath),'sourceDelta':delta,'all349SourceFilesExact':True,'seedImmutableSHA256':sha(r/'immutable.json'),'seedDataCompatibility':'Same exact DEV72 349 paths; actual legacy user default before profile migration; no current qualification claimed.',**dict(zip(['asarSHA256','executableSHA256','nativeFilesSHA','nativeProcessIdentitySHA'],sys.argv[1:]))}
p=r/'package-input.json';assert not p.exists();p.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(str(p),sha(p))
