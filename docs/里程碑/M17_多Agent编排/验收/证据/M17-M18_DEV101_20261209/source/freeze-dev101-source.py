from pathlib import Path
import hashlib,json,subprocess,shutil,tarfile
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();old=R/'DEV100-source';candidate=R/'DEV101-metering-candidate-source';new=R/'DEV101-source';oldM=R/'DEV100-source-manifest.json';candM=R/'DEV101-metering-candidate-manifest.json';dest=R/'DEV101-source-manifest.json'
H=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
assert not new.exists() and not dest.exists() and H(oldM)=='ceca3f6097e3fb1c3aee4df2eeff8b6e143d5a6c81884527910fd56c10181eb3' and H(candM)=='89d08e5a58a034db7dfdae41c8897da5e8c42231a627ba67b3fc8bea4738881b'
o=json.loads(oldM.read_text());v=json.loads(candM.read_text());old_by={x['path']:x['sha256'] for x in o['overlay']+o['approvedAssets']};known={x['path']:x['sha256'] for x in v['overlay']+v['approvedAssets']}
own=set((R/'DEV101-metering-candidate-owned-paths.txt').read_text().splitlines())
extra={'src/main/core/bots/codex-metering-regression.test.ts','src/main/core/agent/drivers/claude-managed-relay.ts','src/main/core/agent/drivers/claude-managed-relay.test.ts','src/main/core/bots/native-profile-probe.ts','src/main/core/bots/native-profile-qualification.ts','src/main/core/bots/native-profile-qualification.test.ts'}
assert not own&extra and len(own)==12;owned=own|extra;assert len(owned)==18
assert len(old_by)==369 and len(known)==371
assert set(subprocess.check_output(['git','diff','--name-only'],text=True).splitlines())==owned&set(old_by)
assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==o['head']
for p,h in old_by.items():assert H(old/p)==h and hashlib.sha256(subprocess.check_output(['git','show',':'+p])).hexdigest()==h,p
for p,h in known.items():
 assert H(candidate/p)==h,p
 assert (H(repo/p)!=h)==(p in extra),p
for p in owned-set(old_by):assert (repo/p).is_file() and not (repo/p).is_symlink() and subprocess.run(['git','ls-files','--error-unmatch',p],capture_output=True).returncode!=0
assert H(repo/'src/main/core/bots/codex-metering-regression.test.ts')=='56cb4670b310c4198af4e5a2c2e54b8a1e754bbb08b5f5f60bb3907618b3a94d'
test=R/'DEV101-metering-test'
for p in ['related.exit','final-focused.exit','diag-loopback.exit','node-all-final.exit','web-all-final.exit']:
 assert (test/p).read_text().strip()=='0',p
shutil.copytree(candidate,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in extra:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV100-source';v['previousManifestSha256']=H(oldM);v['independentMeteringManifestSha256']=H(candM)
for x in v['overlay']:
 if x['path'] in extra:x['sha256']=H(new/x['path'])
for p in sorted(extra-set(known)):v['overlay'].append({'path':p,'sha256':H(new/p)})
v['overlay'].sort(key=lambda x:x['path']);paths=v['overlay']+v['approvedAssets']
assert len(paths)==372 and all(H(new/x['path'])==H(repo/x['path'])==x['sha256'] for x in paths)
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
archive=R/'DEV101-source-overlay.tar.gz'
with tarfile.open(archive,'w:gz') as tar:
 for x in paths:tar.add(new/x['path'],arcname=x['path'],recursive=False)
(R/'DEV101-owned-source-paths.txt').write_text('\n'.join(sorted(owned))+'\n')
print('final',str(new),'manifest',H(dest),'overlay',H(archive),'paths',len(paths),'owned',len(owned))
