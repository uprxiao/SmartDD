from pathlib import Path
import hashlib,json,shutil,subprocess
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()

old=R/'DEV22-source';prev=R/'DEV22-source-manifest.json';new=R/'DEV23-source';dest=R/'DEV23-source-manifest.json'
v=json.loads(prev.read_text());known={x['path'] for x in v['overlay']}
changed=['src/renderer/features/bots/work-group.tsx','src/renderer/features/bots/bots-workspace.test.tsx']
assert sha(prev)=='6a92778df8171104a690911de387370afe3f90b2fb9d8fe217d1b7a5d5d08fe2' and not new.exists()
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV22-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path']);assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV23-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen',sha(dest),len(v['overlay']),len(v['approvedAssets']))
