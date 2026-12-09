from pathlib import Path
import hashlib,json,shutil,sys
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV31-source';prev=R/'DEV31-source-manifest.json';new=R/'DEV32-source';dest=R/'DEV32-source-manifest.json'
expected='1daa970b65592b18c0307ada07173a6d70ef60cae6035f0025d64863df9718f6'
assert sha(prev)==expected and not new.exists()
v=json.loads(prev.read_text());known={x['path'] for x in v['overlay']}
changed=['drizzle/0054_bot_native_profile_probes.sql', 'drizzle/meta/_journal.json', 'src/main/core/agent/agent-run-service.ts', 'src/main/core/agent/agent-task-service.ts', 'src/main/core/agent/driver.ts', 'src/main/core/agent/drivers/claude-managed-relay.test.ts', 'src/main/core/agent/drivers/claude-managed-relay.ts', 'src/main/core/agent/drivers/claude-sdk.ts', 'src/main/core/agent/managed-launch.ts', 'src/main/core/agent/managed-work-boundary.ts', 'src/main/core/agent/wiring.ts', 'src/main/core/applications/__tests__/mail-send-data.test.ts', 'src/main/core/applications/task-capability-launcher.ts', 'src/main/core/bots/configuration-service.test.ts', 'src/main/core/bots/group-conversation.ts', 'src/main/core/bots/group-service.ts', 'src/main/core/bots/host-tools.ts', 'src/main/core/bots/memory-service.test.ts', 'src/main/core/bots/native-probe-mcp.ts', 'src/main/core/bots/native-profile-controller.ts', 'src/main/core/bots/native-profile-probe.ts', 'src/main/core/bots/native-profile-qualification.test.ts', 'src/main/core/bots/native-profile-qualification.ts', 'src/main/core/bots/native-qualification.ts', 'src/main/core/bots/plan-service.test.ts', 'src/main/core/bots/work-launch.test.ts', 'src/main/core/schedules/workbench-store.test.ts', 'src/main/db/agent-workspace-migration.test.ts', 'src/main/db/mail-sender-identity-migration.test.ts', 'src/main/db/managed-client.test.ts', 'src/main/db/migrations.test.ts', 'src/main/db/registered-host-migration.test.ts', 'src/main/db/schema.ts', 'src/main/index.ts', 'src/main/rpc.ts', 'src/renderer/features/bots/bots-workspace.test.tsx', 'src/renderer/features/bots/config-editor.tsx', 'src/renderer/features/bots/native-profile-probe.test.tsx', 'src/renderer/features/bots/native-profile-probe.tsx', 'src/shared/bot-native-profile.ts']
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV31-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path'])
assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV32-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen DEV32',sha(dest),len(v['overlay']),len(v['approvedAssets']))
# Reuse the verified build cache at the exact prior physical directory and change only documented inputs.
build=R/'DEV06-package-source';prior=json.loads((R/'DEV31-package-overlay.json').read_text())
assert all(sha(build/x['path'])==x['sha256'] for x in prior['checkedSourcePaths'])
for p in changed:(build/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(new/p,build/p)
paths=v['overlay']+v['approvedAssets'];assert all(sha(build/x['path'])==x['sha256'] for x in paths)
(R/'DEV32-package-overlay.json').write_text(json.dumps({'sourceManifestSha256':sha(dest),'count':len(paths),'changed':changed,'checkedSourcePaths':paths},ensure_ascii=False,indent=2)+'\n')
print('build input verified',len(paths))
