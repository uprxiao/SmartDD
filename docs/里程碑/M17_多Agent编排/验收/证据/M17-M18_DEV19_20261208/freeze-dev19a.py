from pathlib import Path
import hashlib,json,shutil,subprocess
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
old=R/'DEV19-source';prev=R/'DEV19-source-manifest.json';new=R/'DEV19a-source';dest=R/'DEV19a-source-manifest.json';red=R/'DEV19a-authority-red-source';test=R/'DEV19a-test-source'
v=json.loads(prev.read_text());changed=['src/main/core/bots/work-launch.test.ts','src/main/core/bots/work-service.ts','src/main/core/files/attachment-routing-acceptance.test.ts','src/main/core/files/file-service.ts','src/renderer/features/agent-tasks/message-attachment-preview.tsx','src/renderer/features/agent-tasks/workspace-panels-store.ts','src/renderer/features/agent-tasks/workspace-panels.tsx','src/renderer/features/bots/bots-workspace.test.tsx','src/renderer/features/bots/work-group.tsx','src/main/core/files/controller.test.ts','src/main/core/files/html/resources.ts','src/main/core/files/html/service.test.ts','src/main/core/files/html/service.ts','src/main/core/files/office/pptx-service.test.ts','src/main/core/files/office/pptx-service.ts','src/main/core/files/office/service.test.ts','src/main/core/files/office/service.ts']
tests=[p for p in changed if p.endswith(('.test.ts','.test.tsx'))]
assert sha(prev)=='e024a594e9d427e36fa3c61d423d1f0261eff33e9027c242e0ce2ea23dadd370'; known={x['path'] for x in v['overlay']};assert not new.exists() and not red.exists() and not test.exists()
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
for p in changed:
 if p not in known and (old/p).is_file():assert (old/p).read_bytes()==subprocess.check_output(['git','show','HEAD:'+p]),p
for target,which in [(new,changed),(red,tests)]:
 shutil.copytree(old,target,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
 for p in which:shutil.copy2(repo/p,target/p)
v['base']='DEV19-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path']);assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets']);dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV19a-owned-paths.txt').write_text('\n'.join(changed)+'\n');print('frozen',sha(dest),len(v['overlay']),len(v['approvedAssets']))
shutil.copytree(new,test,symlinks=True)
assets=['docs/里程碑/M9_文件浏览工作区/验收/证据/predev-office/final/rich-source.xlsx','docs/里程碑/M9_文件浏览工作区/验收/证据/predev-office/final/rich-edited.pptx']
added=[]
for p in assets:
 b=subprocess.check_output(['git','show','HEAD:'+p]); digest=hashlib.sha256(b).hexdigest()
 for t in (red,test):
  d=t/p;d.parent.mkdir(parents=True,exist_ok=True);d.write_bytes(b);assert sha(d)==digest
 added.append({'path':p,'sha256':digest,'bytes':len(b),'base':'HEAD e62c1a7f1, original tracked regression inputs only'})
(R/'DEV19a-test-assets.json').write_text(json.dumps({'sourceManifestSha256':sha(dest),'testOnlyRestored':added},ensure_ascii=False,indent=2)+'\n')
