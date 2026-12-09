from pathlib import Path
import hashlib,json,shutil,subprocess
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
old=R/'DEV17-source';prev=R/'DEV17-source-manifest.json';new=R/'DEV18-source';dest=R/'DEV18-source-manifest.json';v=json.loads(prev.read_text());changed=['src/renderer/features/bots/config-editor.tsx','src/renderer/features/bots/library.tsx','src/renderer/features/bots/project-bots.tsx','src/renderer/features/bots/bots-workspace.test.tsx'];assert sha(prev)=='88423f30e65956dca9a6091ca29fc8d7b78670207b50a618d7be6af45a543bd2';known={x['path'] for x in v['overlay']};assert not new.exists()
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
for p in changed:
 if p not in known and (old/p).is_file():assert (old/p).read_bytes()==subprocess.check_output(['git','show','HEAD:'+p]),p
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:shutil.copy2(repo/p,new/p)
v['base']='DEV17-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path']);assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets']);dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV18-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen',sha(dest),len(v['overlay']),len(v['approvedAssets']))
# Verify original package source exactly before replacing only intended new renderer files.
pkg=R/'DEV06-package-source';previous=json.loads(prev.read_text());assert all(sha(pkg/x['path'])==x['sha256'] for x in previous['overlay']+previous['approvedAssets']);
for p in changed:shutil.copy2(new/p,pkg/p)
a=v['overlay']+v['approvedAssets'];assert all(sha(pkg/x['path'])==x['sha256'] for x in a);(R/'DEV18-package-overlay.json').write_text(json.dumps({'sourceManifestSha256':sha(dest),'count':len(a),'checkedSourcePaths':a},ensure_ascii=False,indent=2)+'\n');print('package inputs',len(a))
