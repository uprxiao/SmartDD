from pathlib import Path
import hashlib,json,shutil,subprocess,tarfile
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV49-source';prev=R/'DEV49-source-manifest.json';new=R/'DEV60-source';dest=R/'DEV60-source-manifest.json'
assert not new.exists() and sha(prev)=='ad142c3c3b2920d0b222fef8a0c9194b7b6785e6ebf63b519fe82288b9216133'
v=json.loads(prev.read_text());changed=['src/main/core/bots/work-runtime.ts','src/main/core/bots/plan-service.test.ts'];paths=v['overlay']+v['approvedAssets']; known={x['path'] for x in paths};assert not set(changed)-known
for x in paths:
 p=x['path'];assert sha(old/p)==x['sha256'],p;assert (sha(repo/p)!=x['sha256'])==(p in changed),p
 staged=subprocess.check_output(['git','show',':'+p]);assert hashlib.sha256(staged).hexdigest()==sha(repo/p),p
assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==v['head']
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:shutil.copy2(repo/p,new/p)
v['base']='DEV49-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
assert all(sha(new/x['path'])==x['sha256'] for x in paths);dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV60-owned-paths.txt').write_text('\n'.join(sorted(changed))+'\n')
build=R/'DEV06-package-source';history=json.loads((R/'DEV49-package-overlay.json').read_text());assert all(sha(build/x['path'])==x['sha256'] for x in history['checkedSourcePaths'])
for p in changed:shutil.copy2(new/p,build/p)
assert all(sha(build/x['path'])==x['sha256'] for x in paths)
(R/'DEV60-package-overlay.json').write_text(json.dumps({'sourceManifestSha256':sha(dest),'count':len(paths),'changed':changed,'checkedSourcePaths':paths},ensure_ascii=False,indent=2)+'\n')
archive=R/'DEV60-source-overlay.tar.gz'
with tarfile.open(archive,'w:gz') as tar:
 for x in paths:tar.add(new/x['path'],arcname=x['path'],recursive=False)
print('exact frozen source',len(paths),'manifest',sha(dest),'overlay',sha(archive))
