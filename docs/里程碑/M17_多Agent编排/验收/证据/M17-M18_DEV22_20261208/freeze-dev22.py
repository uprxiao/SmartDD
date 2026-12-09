from pathlib import Path
import hashlib,json,shutil,subprocess
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()

old=R/'DEV21-source';prev=R/'DEV21-source-manifest.json';new=R/'DEV22-source';dest=R/'DEV22-source-manifest.json'
v=json.loads(prev.read_text());known={x['path'] for x in v['overlay']}
changed=['src/main/core/agent/turn-diff-worker.ts', 'src/main/core/bots/artifact-diff-service.ts', 'src/main/core/bots/artifact-repository.ts', 'src/main/core/bots/content-store.ts', 'src/main/core/bots/m14-git-artifact-authority.ts', 'src/main/core/bots/plan-service.test.ts', 'src/main/core/files/attachment-routing-acceptance.test.ts', 'src/main/core/files/controller.test.ts', 'src/main/core/files/controller.ts', 'src/main/core/files/file-service.ts', 'src/main/rpc.ts', 'src/renderer/features/agent-tasks/message-attachment-preview.test.tsx', 'src/renderer/features/agent-tasks/message-attachment-preview.tsx', 'src/renderer/features/agent-tasks/workspace-panels-store.ts', 'src/renderer/features/agent-tasks/workspace-panels.tsx', 'src/renderer/features/bots/bots-workspace.test.tsx', 'src/renderer/features/bots/work-group.tsx', 'src/shared/bot-execution.ts']
assert sha(prev)=='fb582e25da845963066051ce8cfb62151bd65d0852e632f13f7719a3150582ef' and not new.exists()
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV21-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path']);assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV22-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen',sha(dest),len(v['overlay']),len(v['approvedAssets']))
