from pathlib import Path
import hashlib,json,shutil
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV36a-source';prev=R/'DEV36a-source-manifest.json';new=R/'DEV37-source';dest=R/'DEV37-source-manifest.json'
assert not new.exists() and sha(prev)=='4cb4c96e88744d5d0dcac1bd1d93a49449721832868df9a30a3904f760b5648c'
v=json.loads(prev.read_text())
changed=['src/main/core/bots/attempt-service.ts','src/main/core/bots/plan-service.test.ts','src/main/core/bots/project-snapshot-inputs.ts']
added=['src/main/core/bots/project-text-worktree.ts','src/main/core/bots/project-text-worktree.test.ts','src/main/core/bots/project-text-candidate-ledger.ts']
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 assert (sha(repo/p)!=x['sha256'])==(p in changed),p
for p in added: assert not (old/p).exists(),p
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed+added:shutil.copy2(repo/p,new/p)
v['base']='DEV36a-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in added:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay']=sorted(v['overlay'],key=lambda x:x['path'])
assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV37-owned-paths.txt').write_text('\n'.join(sorted(changed+added))+'\n')
print('DEV37',sha(dest),len(v['overlay'])+len(v['approvedAssets']))
