from pathlib import Path
import hashlib,json,shutil,subprocess
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV38-source';prev=R/'DEV38-source-manifest.json';new=R/'DEV40a-source';dest=R/'DEV40a-source-manifest.json';assert not new.exists() and sha(prev)=='4e721f0f2b970091df51fb4ce3b6feb4145be560bd118c6c7310c7acccc5a36d'
v=json.loads(prev.read_text());changed=['src/main/core/ai/provider-client.ts','src/main/core/ai/provider-client.test.ts','src/main/core/bots/draft-service.test.ts'];known={x['path'] for x in v['overlay']+v['approvedAssets']};assert set(changed)-known=={'src/main/core/ai/provider-client.test.ts'}
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p;assert (sha(repo/p)!=x['sha256'])==(p in changed),p
for p in set(changed)-known:assert (old/p).is_file() and hashlib.sha256(subprocess.check_output(['git','show','HEAD:'+p])).hexdigest()==sha(old/p) and sha(old/p)!=sha(repo/p),p
assert not (old/'src/main/core/bots/dev40-actual-draft-fixture.test.ts').exists()
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:shutil.copy2(repo/p,new/p)
v['base']='DEV38-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in sorted(set(changed)-known):v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path']);assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV40a-owned-paths.txt').write_text('\n'.join(sorted(changed))+'\n');print('DEV40a',sha(dest),len(v['overlay'])+len(v['approvedAssets']))
build=R/'DEV06-package-source';history=json.loads((R/'DEV38-package-overlay.json').read_text());assert all(sha(build/x['path'])==x['sha256'] for x in history['checkedSourcePaths']);assert sha(build/'src/main/core/ai/provider-client.test.ts')==sha(old/'src/main/core/ai/provider-client.test.ts')
for p in changed:shutil.copy2(new/p,build/p)
paths=v['overlay']+v['approvedAssets'];assert all(sha(build/x['path'])==x['sha256'] for x in paths)
(R/'DEV40a-package-overlay.json').write_text(json.dumps({'sourceManifestSha256':sha(dest),'count':len(paths),'changed':changed,'checkedSourcePaths':paths},ensure_ascii=False,indent=2)+'\n');print('package inputs verified',len(paths))
