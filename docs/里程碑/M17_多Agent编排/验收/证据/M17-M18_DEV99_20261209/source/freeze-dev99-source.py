from pathlib import Path
import hashlib,json,shutil,subprocess,tarfile
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV98-source';prev=R/'DEV98-source-manifest.json';new=R/'DEV99-source';dest=R/'DEV99-source-manifest.json'
assert not new.exists() and sha(prev)=='786992605bc3573b7fc70c69429947db9047adbf4bbf228717a652134c693da6'
v=json.loads(prev.read_text());changed=set((R/'DEV99-owned-source-paths.txt').read_text().splitlines());paths=v['overlay']+v['approvedAssets']; known={x['path'] for x in paths}
assert set(subprocess.check_output(['git','diff','--name-only'],text=True).splitlines())==changed-{'src/main/core/agent/codex-skill-discovery.ts','src/main/core/agent/codex-skill-discovery.test.ts'}
for x in paths:
 p=x['path'];assert sha(old/p)==x['sha256'],p;assert (sha(repo/p)!=x['sha256'])==(p in changed),p
 staged=subprocess.check_output(['git','show',':'+p]);assert hashlib.sha256(staged).hexdigest()==x['sha256'],p
for p in changed-known:
 if (old/p).exists(): assert old.joinpath(p).read_bytes()==subprocess.check_output(['git','show','HEAD:'+p]),p
assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==v['head']
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV98-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in sorted(changed-known):v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path']);paths=v['overlay']+v['approvedAssets'];assert all(sha(new/x['path'])==x['sha256'] for x in paths);dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
archive=R/'DEV99-source-overlay.tar.gz'
with tarfile.open(archive,'w:gz') as tar:
 for x in paths:tar.add(new/x['path'],arcname=x['path'],recursive=False)
print('exact frozen source',len(paths),'manifest',sha(dest),'overlay',sha(archive))
