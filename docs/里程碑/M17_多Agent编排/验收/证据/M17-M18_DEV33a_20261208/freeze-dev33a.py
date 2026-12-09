from pathlib import Path
import hashlib,json,shutil,sys
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV33-source';prev=R/'DEV33-source-manifest.json';new=R/'DEV33a-source';dest=R/'DEV33a-source-manifest.json'
expected='b0cad41422fed91cc4c814f40a5d38b51964fc9c71b2631f3ba13c277c9a960f'
assert sha(prev)==expected and not new.exists()
v=json.loads(prev.read_text());known={x['path'] for x in v['overlay']}
changed=['src/main/core/agent/managed-context.test.ts', 'src/main/core/agent/managed-context.ts', 'src/main/core/applications/agent-host-tools.ts', 'src/main/core/bots/context-runtime.ts', 'src/main/core/bots/document-evidence-authority.ts', 'src/main/core/bots/group-conversation.ts', 'src/main/core/bots/group-service.ts', 'src/main/core/bots/host-tools.ts', 'src/main/core/bots/native-document-work.ts', 'src/main/core/bots/native-qualification.ts', 'src/main/core/bots/plan-service.test.ts', 'src/main/core/bots/preparation-service.ts', 'src/main/core/bots/work-launch.test.ts', 'src/renderer/features/bots/bots-workspace.test.tsx', 'src/renderer/features/bots/work-group.tsx']
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV33-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path'])
assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV33a-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen DEV33a',sha(dest),len(v['overlay']),len(v['approvedAssets']))
# Reuse the verified build cache at the exact prior physical directory and change only documented inputs.
build=R/'DEV06-package-source';prior=json.loads((R/'DEV33-package-overlay.json').read_text())
assert all(sha(build/x['path'])==x['sha256'] for x in prior['checkedSourcePaths'])
for p in changed:(build/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(new/p,build/p)
paths=v['overlay']+v['approvedAssets'];assert all(sha(build/x['path'])==x['sha256'] for x in paths)
(R/'DEV33a-package-overlay.json').write_text(json.dumps({'sourceManifestSha256':sha(dest),'count':len(paths),'changed':changed,'checkedSourcePaths':paths},ensure_ascii=False,indent=2)+'\n')
print('build input verified',len(paths))
