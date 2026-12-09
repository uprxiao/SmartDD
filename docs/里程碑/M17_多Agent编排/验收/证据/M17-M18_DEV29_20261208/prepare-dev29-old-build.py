from pathlib import Path
import hashlib,subprocess,json,shutil
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip()); frozen=R/'DEV06-initial-source'; old=R/'DEV29-previous-build-source'; cached=R/'DEV06-package-source'; m=R/'DEV06-initial-source-manifest.json'; sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
v=json.loads(m.read_text()); assert sha(m)=='de35392117ce04bc81f6f5d39eb9788a8e5df101d07bb6dfcb85cae6d7221921'
assert not old.exists() and all(sha(frozen/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
assert sha(frozen/'pnpm-lock.yaml')==sha(cached/'pnpm-lock.yaml')
shutil.copytree(frozen,old,symlinks=True,ignore=shutil.ignore_patterns('node_modules','out','release'))
previous=json.loads((R/'DEV06-package-required-M9-inputs.json').read_text())
for f in previous:
 p=f['path'];assert sha(cached/p)==f['sha256'],p
 assert hashlib.sha256(subprocess.check_output(['git','show','e62c1a7f1:'+p])).hexdigest()==f['sha256'],p
 target=old/p
 if target.is_file():assert sha(target)==f['sha256'],p
 else:target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(cached/p,target)
def clone(path,output):
 assert path.is_dir() and not output.exists()
 output.parent.mkdir(parents=True,exist_ok=True);subprocess.run(['/bin/cp','-c','-R','-p','-P',str(path),str(output)],check=True)
clone(cached/'node_modules',old/'node_modules')
for path in ['out/agent-browser-build','out/agent-browser','out/native','out/capability-bundles-compatibility-v1','release/engine-cache']:
 clone(cached/path,old/path)
assert not (old/'out/main').exists() and not (old/'out/renderer').exists() and not (old/'out/preload').exists()
assert all(sha(old/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
p=R/'DEV29-previous-package-input.json';p.write_text(json.dumps({'source':'exact earlier DEV06-initial production freeze (recommendations only), not released distribution','previousSourceManifestSHA256':sha(m),'overlay':len(v['overlay']),'approvedAssets':len(v['approvedAssets']),'supplementalHeadBuildInputs':previous,'lockSHA256':sha(frozen/'pnpm-lock.yaml'),'caches':'isolated clones of existing verified native build prerequisites and lockfile dependencies; main/preload/renderer not copied'},ensure_ascii=False,indent=2)+'\n');print('prepared',old)
