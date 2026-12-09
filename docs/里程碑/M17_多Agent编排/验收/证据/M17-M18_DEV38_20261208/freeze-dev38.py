from pathlib import Path
import hashlib,json,shutil
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV37a-source';prev=R/'DEV37a-source-manifest.json';new=R/'DEV38-source';dest=R/'DEV38-source-manifest.json'
assert not new.exists() and sha(prev)=='300bfd366cff9182efa1c60a314bc7d2b4163d2b1f58f789704800a356ab12a3'
v=json.loads(prev.read_text());changed=['src/main/core/bots/attempt-service.ts','src/main/core/bots/context-runtime.ts','src/main/core/bots/document-evidence-authority.ts','src/main/core/bots/native-document-work.ts','src/main/core/bots/plan-service.test.ts','src/main/core/bots/plan-validation.ts','src/main/core/bots/work-markdown.ts','src/renderer/features/bots/bots-workspace.test.tsx','src/renderer/features/bots/work-group.tsx','src/shared/bot-plan.ts']
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 assert (sha(repo/p)!=x['sha256'])==(p in changed),p
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:shutil.copy2(repo/p,new/p)
v['base']='DEV37a-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV38-owned-paths.txt').write_text('\n'.join(sorted(changed))+'\n')
print('DEV38',sha(dest),len(v['overlay'])+len(v['approvedAssets']))
build=R/'DEV06-package-source';history=json.loads((R/'DEV37a-package-overlay.json').read_text())
assert all(sha(build/x['path'])==x['sha256'] for x in history['checkedSourcePaths'])
for p in changed:shutil.copy2(new/p,build/p)
paths=v['overlay']+v['approvedAssets'];assert all(sha(build/x['path'])==x['sha256'] for x in paths)
(R/'DEV38-package-overlay.json').write_text(json.dumps({'sourceManifestSha256':sha(dest),'count':len(paths),'changed':changed,'checkedSourcePaths':paths},ensure_ascii=False,indent=2)+'\n')
print('package inputs verified',len(paths))
