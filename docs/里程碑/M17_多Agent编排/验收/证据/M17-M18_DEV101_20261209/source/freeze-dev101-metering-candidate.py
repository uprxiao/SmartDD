from pathlib import Path
import hashlib,json,subprocess,shutil
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();old=R/'DEV100-source';new=R/'DEV101-metering-candidate-source';oldM=R/'DEV100-source-manifest.json';dest=R/'DEV101-metering-candidate-manifest.json'
H=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
assert not new.exists() and not dest.exists() and H(oldM)=='ceca3f6097e3fb1c3aee4df2eeff8b6e143d5a6c81884527910fd56c10181eb3'
v=json.loads(oldM.read_text());known={x['path']:x['sha256'] for x in v['overlay']+v['approvedAssets']};assert len(known)==369
owned={'src/main/core/agent/agent-run-service.test.ts','src/main/core/agent/agent-run-service.ts','src/main/core/agent/agent-store.ts','src/main/core/agent/driver.ts',
'src/main/core/agent/drivers/codex-app-server.test.ts','src/main/core/agent/drivers/codex-app-server.ts','src/main/core/bots/m14-budget-authority.ts','src/renderer/features/bots/bots-workspace.test.tsx','src/renderer/features/bots/work-group.tsx','src/shared/bot-admission.ts',
'src/main/core/agent/codex-thread-usage.ts','src/main/core/agent/codex-thread-usage-ledger.ts'}
assert len(owned)==12
assert set(subprocess.check_output(['git','diff','--name-only'],text=True).splitlines())==owned&set(known)
assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==v['head']
for p,h in known.items():
 assert H(old/p)==h and hashlib.sha256(subprocess.check_output(['git','show',':'+p])).hexdigest()==h,p
 assert (H(repo/p)!=h)==(p in owned),p
for p in owned-set(known):assert (repo/p).is_file() and not (repo/p).is_symlink() and subprocess.run(['git','ls-files','--error-unmatch',p],capture_output=True).returncode!=0
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in owned:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV100-source';v['previousManifestSha256']=H(oldM)
for x in v['overlay']:
 if x['path'] in owned:x['sha256']=H(new/x['path'])
for p in sorted(owned-set(known)):v['overlay'].append({'path':p,'sha256':H(new/p)})
v['overlay'].sort(key=lambda x:x['path']);paths=v['overlay']+v['approvedAssets']
assert len(paths)==371 and all(H(new/x['path'])==H(repo/x['path'])==x['sha256'] for x in paths)
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/'DEV101-metering-candidate-owned-paths.txt').write_text('\n'.join(sorted(owned))+'\n')
print('candidate',str(new),'manifest',H(dest),'paths',len(paths),'own',len(owned))
