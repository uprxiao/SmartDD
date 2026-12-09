from pathlib import Path
import hashlib,json,shutil,subprocess
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
old=R/'DEV19b-source';prev=R/'DEV19b-source-manifest.json';new=R/'DEV20-source';dest=R/'DEV20-source-manifest.json';red=R/'DEV20-clone-red-source'
v=json.loads(prev.read_text());changed=['src/renderer/features/agent-tasks/message-attachment-preview.tsx','src/renderer/features/agent-tasks/message-attachment-preview.test.tsx']
assert sha(prev)=='8267ca736120750fc0c5ed087fee853c61717823a42ad15f90c1e547f8d49efd';known={x['path'] for x in v['overlay']};assert not new.exists() and not red.exists()
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
for target,which in [(new,changed),(red,changed[1:])]:
 shutil.copytree(old,target,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
 for p in which:shutil.copy2(repo/p,target/p)
v['base']='DEV19b-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path']);assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets']);dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV20-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen',sha(dest),len(v['overlay']),len(v['approvedAssets']))
