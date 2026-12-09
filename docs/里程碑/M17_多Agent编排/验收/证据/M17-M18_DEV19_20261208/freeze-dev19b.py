from pathlib import Path
import hashlib,json,shutil
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
old=R/'DEV19a-source';prev=R/'DEV19a-source-manifest.json';new=R/'DEV19b-source';dest=R/'DEV19b-source-manifest.json';red=R/'DEV19b-identity-red-source'
v=json.loads(prev.read_text());changed=['src/main/core/files/file-service.ts','src/main/core/files/attachment-routing-acceptance.test.ts']
assert sha(prev)=='3eacee54a8ac1cdd762e4d4914170f59704a77ef7341ed243e9b1719cf7c6ea5';assert not new.exists() and not red.exists()
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
for target,which in [(new,changed),(red,changed[1:])]:
 shutil.copytree(old,target,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
 for p in which:shutil.copy2(repo/p,target/p)
v['base']='DEV19a-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets']);dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV19b-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen',sha(dest),len(v['overlay']),len(v['approvedAssets']))
# actual package source remains exact DEV18 until final inputs intentionally replaced.
pkg=R/'DEV06-package-source';prior=R/'DEV18-source-manifest.json';p18=json.loads(prior.read_text());assert all(sha(pkg/x['path'])==x['sha256'] for x in p18['overlay']+p18['approvedAssets'])
changedAll=sorted(set((R/'DEV19-owned-paths.txt').read_text().splitlines()+(R/'DEV19a-owned-paths.txt').read_text().splitlines()+changed))
(R/'DEV19b-all-owned-paths.txt').write_text('\n'.join(changedAll)+'\n')
print('changed all',len(changedAll))
