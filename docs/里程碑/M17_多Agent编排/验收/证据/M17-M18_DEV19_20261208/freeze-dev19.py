from pathlib import Path
import hashlib,json,shutil,subprocess
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
old=R/'DEV18-source';prev=R/'DEV18-source-manifest.json';new=R/'DEV19-source';dest=R/'DEV19-source-manifest.json';red=R/'DEV19-attachment-red-source'
v=json.loads(prev.read_text());changed=['src/shared/bot-work.ts','src/main/core/bots/content-store.ts','src/main/core/bots/work-service.ts','src/main/core/files/roots.ts','src/main/core/files/file-service.ts','src/main/core/files/controller.ts','src/main/rpc.ts','src/renderer/features/agent-tasks/workspace-panels-store.ts','src/renderer/features/agent-tasks/workspace-panels.tsx','src/renderer/features/agent-tasks/message-attachment-preview.tsx','src/renderer/features/bots/work-group.tsx','src/main/core/bots/work-launch.test.ts','src/main/core/files/attachment-routing-acceptance.test.ts','src/renderer/features/bots/bots-workspace.test.tsx','src/main/quit-flow.test.ts']
tests=['src/main/core/bots/work-launch.test.ts','src/main/core/files/attachment-routing-acceptance.test.ts','src/renderer/features/bots/bots-workspace.test.tsx']
assert sha(prev)=='0104587ab91d5a533c4eafab8094e1f2eca94f96597dbc290d2ee7b16f2a9b76'; known={x['path'] for x in v['overlay']};assert not new.exists() and not red.exists()
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
for p in changed:
 if p not in known and (old/p).is_file():assert (old/p).read_bytes()==subprocess.check_output(['git','show','HEAD:'+p]),p
for target,which in [(new,changed),(red,tests)]:
 shutil.copytree(old,target,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
 for p in which:shutil.copy2(repo/p,target/p)
v['base']='DEV18-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path']);assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets']);dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV19-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen',sha(dest),len(v['overlay']),len(v['approvedAssets']))
