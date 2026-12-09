from pathlib import Path
import hashlib,json,shutil,subprocess
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()

old=R/'DEV20-source';prev=R/'DEV20-source-manifest.json';new=R/'DEV21-source';dest=R/'DEV21-source-manifest.json'
v=json.loads(prev.read_text());known={x['path'] for x in v['overlay']}
changed=['src/main/core/agent/turn-diff-worker.ts','src/main/core/agent/turn-diffs.ts','src/main/core/bots/artifact-diff-service.ts','src/main/core/bots/execution-controller.ts','src/main/core/bots/m14-git-artifact-authority.ts','src/main/core/bots/plan-service.test.ts','src/main/index.ts','src/renderer/core/navigation.test.ts','src/renderer/core/navigation.ts','src/renderer/features/agent-tasks/turn-diff-surface.tsx','src/renderer/features/agent-tasks/workspace-panels-store.ts','src/renderer/features/agent-tasks/workspace-panels.test.tsx','src/renderer/features/agent-tasks/workspace-panels.tsx','src/renderer/features/bots/bots-workspace.test.tsx','src/renderer/features/bots/work-group.tsx']
assert sha(prev)=='a068a774f5927d93e6000ed57c58688b3669134d9edf26c6f45b812af3874428' and not new.exists()
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV20-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path']);assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV21-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen',sha(dest),len(v['overlay']),len(v['approvedAssets']))
