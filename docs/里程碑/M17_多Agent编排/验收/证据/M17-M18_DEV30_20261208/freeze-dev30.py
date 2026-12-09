from pathlib import Path
import hashlib,json,shutil,sys
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV29-source';prev=R/'DEV29-source-manifest.json';new=R/'DEV30-source';dest=R/'DEV30-source-manifest.json'
expected='90b85c2f9e8ff4bef26e4b6d98577193653b961cff1f300321e526b1af0d9c53'
assert sha(prev)==expected and not new.exists()
v=json.loads(prev.read_text());known={x['path'] for x in v['overlay']}
changed=['src/main/core/agent/agent-run-service.test.ts','src/main/core/agent/agent-run-service.ts','src/main/core/agent/driver.ts','src/main/core/agent/drivers/antigravity-acp.test.ts','src/main/core/agent/drivers/antigravity-acp.ts','src/main/core/agent/drivers/claude-sdk.test.ts','src/main/core/agent/drivers/claude-sdk.ts','src/main/core/agent/drivers/claude-managed-relay.test.ts','src/main/core/agent/drivers/claude-managed-relay.ts','src/main/index.ts']
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV29-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path'])
assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV30-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen DEV30',sha(dest),len(v['overlay']),len(v['approvedAssets']))
# Reuse the verified build cache at the exact prior physical directory and change only documented inputs.
build=R/'DEV06-package-source';prior=json.loads((R/'DEV29-package-overlay.json').read_text())
assert all(sha(build/x['path'])==x['sha256'] for x in prior['checkedSourcePaths'])
for p in changed:(build/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(new/p,build/p)
paths=v['overlay']+v['approvedAssets'];assert all(sha(build/x['path'])==x['sha256'] for x in paths)
(R/'DEV30-package-overlay.json').write_text(json.dumps({'sourceManifestSha256':sha(dest),'count':len(paths),'changed':changed,'checkedSourcePaths':paths},ensure_ascii=False,indent=2)+'\n')
print('build input verified',len(paths))
