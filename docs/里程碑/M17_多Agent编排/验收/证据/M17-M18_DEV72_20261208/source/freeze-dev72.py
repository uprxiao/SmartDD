from pathlib import Path
import hashlib,json,shutil,subprocess,tarfile
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV67b-source';prev=R/'DEV67b-source-manifest.json';new=R/'DEV72-source';dest=R/'DEV72-source-manifest.json'
assert not new.exists() and sha(prev)=='6a2f8909a23f9f58d106d59e3dbbb4833bcc686c7668f244af4ed75ba83e5612'
v=json.loads(prev.read_text());changed=(R/'DEV72-owned-paths.txt').read_text().splitlines();paths=v['overlay']+v['approvedAssets']; known={x['path'] for x in paths}
for x in paths:
 p=x['path'];assert sha(old/p)==x['sha256'],p;assert (sha(repo/p)!=x['sha256'])==(p in changed),p
 staged=subprocess.check_output(['git','show',':'+p]);assert hashlib.sha256(staged).hexdigest()==sha(repo/p),p
for p in set(changed)-known:
 if (old/p).exists(): assert old.joinpath(p).read_bytes()==subprocess.check_output(['git','show','HEAD:'+p]),p
 assert subprocess.check_output(['git','show',':'+p])==(repo/p).read_bytes(),p
assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==v['head']
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV67b-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in sorted(set(changed)-known):v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path']);paths=v['overlay']+v['approvedAssets'];assert all(sha(new/x['path'])==x['sha256'] for x in paths);dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
build=R/'DEV06-package-source';history=json.loads((R/'DEV67b-package-overlay.json').read_text());assert all(sha(build/x['path'])==x['sha256'] for x in history['checkedSourcePaths'])
for p in changed:
 (build/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(new/p,build/p)
assert all(sha(build/x['path'])==x['sha256'] for x in paths)
(R/'DEV72-package-overlay.json').write_text(json.dumps({'sourceManifestSha256':sha(dest),'count':len(paths),'changed':changed,'checkedSourcePaths':paths},ensure_ascii=False,indent=2)+'\n')
archive=R/'DEV72-source-overlay.tar.gz'
with tarfile.open(archive,'w:gz') as tar:
 for x in paths:tar.add(new/x['path'],arcname=x['path'],recursive=False)
print('exact frozen source',len(paths),'manifest',sha(dest),'overlay',sha(archive))
