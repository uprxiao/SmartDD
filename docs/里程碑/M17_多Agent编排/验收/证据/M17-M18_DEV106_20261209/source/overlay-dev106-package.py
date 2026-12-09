from pathlib import Path
import hashlib,json,shutil,sys,subprocess
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());B=R/'DEV06-package-source';repo=Path.cwd();H=lambda b:hashlib.sha256(b).hexdigest();sha=lambda p:H(p.read_bytes())
old=R/'DEV104-source-manifest.json';new=R/'DEV106-source-manifest.json';f=R/'DEV106-source';previous=json.loads((R/'DEV104-package-overlay.json').read_text())
assert sha(old)==previous['sourceManifestSha256']=='ae42164da79d1c1ea562224524f5c7c34cd35f83f003ea5a96f668d8030013a2'
a=json.loads(old.read_text()); b=json.loads(new.read_text()); paths=a['overlay']+a['approvedAssets'];all_new=b['overlay']+b['approvedAssets']; changed=set((R/'DEV106-owned-source-paths.txt').read_text().splitlines()); known={x['path'] for x in paths}
assert len(paths)==377 and len(all_new)==377
for row in paths:assert sha(B/row['path'])==row['sha256'],row
for p in changed-known:
 if (B/p).exists():assert (B/p).read_bytes()==subprocess.check_output(['git','show','HEAD:'+p]),p
for row in all_new:
 p=row['path'];assert sha(f/p)==sha(repo/p)==H(subprocess.check_output(['git','show',':'+p]))==row['sha256'],p
for p in sorted(changed):
 (B/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f/p,B/p)
assert all(sha(B/x['path'])==x['sha256'] for x in all_new)
(R/'DEV106-package-overlay.json').write_text(json.dumps({'sourceManifestSha256':sha(new),'count':len(all_new),'changed':sorted(changed),'checkedSourcePaths':all_new},ensure_ascii=False,indent=2)+'\n')
print('exact overlay verified',len(all_new),'changed',len(changed),'manifest',sha(new))
