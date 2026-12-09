from pathlib import Path
import hashlib,json,shutil,sys
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV30a-source';prev=R/'DEV30a-source-manifest.json';new=R/'DEV31-source';dest=R/'DEV31-source-manifest.json'
expected='d3435324a150f9258448256fd67abe2b3f4ae8cb388de6bd1a271eb3a8e68ad6'
assert sha(prev)==expected and not new.exists()
v=json.loads(prev.read_text());known={x['path'] for x in v['overlay']}
changed=['src/main/core/agent/agent-run-service.test.ts', 'src/main/core/agent/agent-run-service.ts', 'src/main/core/agent/drivers/claude-managed-relay.test.ts', 'src/main/core/agent/drivers/claude-managed-relay.ts', 'src/main/core/agent/drivers/claude-sdk.ts', 'src/main/core/agent/managed-launch.ts', 'src/main/core/agent/profile-launch.test.ts', 'src/main/core/agent/profile-launch.ts', 'src/main/core/agent/wiring.ts', 'src/main/core/ai/agent-launch-files.ts', 'src/main/core/ai/agent-launch-plan.ts']
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV30a-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path'])
assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV31-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen DEV31',sha(dest),len(v['overlay']),len(v['approvedAssets']))
# Reuse the verified build cache at the exact prior physical directory and change only documented inputs.
build=R/'DEV06-package-source';prior=json.loads((R/'DEV30a-package-overlay.json').read_text())
assert all(sha(build/x['path'])==x['sha256'] for x in prior['checkedSourcePaths'])
for p in changed:(build/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(new/p,build/p)
paths=v['overlay']+v['approvedAssets'];assert all(sha(build/x['path'])==x['sha256'] for x in paths)
(R/'DEV31-package-overlay.json').write_text(json.dumps({'sourceManifestSha256':sha(dest),'count':len(paths),'changed':changed,'checkedSourcePaths':paths},ensure_ascii=False,indent=2)+'\n')
print('build input verified',len(paths))
