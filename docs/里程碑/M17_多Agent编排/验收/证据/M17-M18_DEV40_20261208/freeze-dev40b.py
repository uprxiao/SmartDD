from pathlib import Path
import hashlib,json,shutil
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV40a-source';prev=R/'DEV40a-source-manifest.json';new=R/'DEV40b-source';dest=R/'DEV40b-source-manifest.json';assert not new.exists() and sha(prev)=='c3de604c4df8c35fc25687b738c9183faee704e419c585aa45fd675e9f6c2550'
v=json.loads(prev.read_text());changed=['src/main/core/bots/draft-service.ts','src/main/core/bots/draft-service.test.ts'];known={x['path'] for x in v['overlay']+v['approvedAssets']};assert not set(changed)-known
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p;assert (sha(repo/p)!=x['sha256'])==(p in changed),p
assert not (old/'src/main/core/bots/dev40a-draft-fixture.test.ts').exists()
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:shutil.copy2(repo/p,new/p)
v['base']='DEV40a-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets']);dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV40b-owned-paths.txt').write_text('\n'.join(sorted(changed))+'\n');print('DEV40b',sha(dest),len(v['overlay'])+len(v['approvedAssets']))
build=R/'DEV06-package-source';history=json.loads((R/'DEV40a-package-overlay.json').read_text());assert all(sha(build/x['path'])==x['sha256'] for x in history['checkedSourcePaths']);forbidden=[]
for p in changed:shutil.copy2(new/p,build/p)
paths=v['overlay']+v['approvedAssets'];assert all(sha(build/x['path'])==x['sha256'] for x in paths)
(R/'DEV40b-package-overlay.json').write_text(json.dumps({'sourceManifestSha256':sha(dest),'count':len(paths),'changed':changed,'checkedSourcePaths':paths},ensure_ascii=False,indent=2)+'\n');print('package inputs verified',len(paths))
