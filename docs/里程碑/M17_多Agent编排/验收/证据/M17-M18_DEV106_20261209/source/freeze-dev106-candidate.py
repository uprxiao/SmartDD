from pathlib import Path
import hashlib,json,shutil,subprocess,sys
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();H=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
old=R/'DEV104-source';prev=R/'DEV104-source-manifest.json';name=sys.argv[1];new=R/name;dest=R/(name+'-manifest.json')
assert not new.exists() and not dest.exists() and H(prev)=='ae42164da79d1c1ea562224524f5c7c34cd35f83f003ea5a96f668d8030013a2'
v=json.loads(prev.read_text());paths=v['overlay']+v['approvedAssets'];changed={'src/shared/bot-plan.ts','src/main/core/bots/artifact-service.ts','src/main/core/bots/m14-git-input-authority.ts','src/main/core/bots/plan-service.test.ts'}
assert {p for p in subprocess.check_output(['git','diff','--name-only'],text=True).splitlines()}==changed
for x in paths:
 p=x['path'];assert H(old/p)==x['sha256'],p;assert (H(repo/p)!=x['sha256'])==(p in changed),p
 assert hashlib.sha256(subprocess.check_output(['git','show',':'+p])).hexdigest()==x['sha256'],p
assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==v['head']
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:shutil.copy2(repo/p,new/p)
v['base']='DEV104-source';v['previousManifestSha256']=H(prev);v['candidateOnly']=True;v['scope']='DEV106 actual read-only candidate range and approved input inheritance only'
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=H(new/x['path'])
v['overlay'].sort(key=lambda x:x['path']);paths=v['overlay']+v['approvedAssets'];assert len(paths)==377 and all(H(new/x['path'])==x['sha256'] for x in paths)
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
(R/'DEV106-owned-source-paths.txt').write_text('\n'.join(sorted(changed))+'\n')
print(name,len(paths),H(dest))
