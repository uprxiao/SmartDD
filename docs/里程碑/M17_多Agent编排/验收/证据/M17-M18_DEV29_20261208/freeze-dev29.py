from pathlib import Path
import hashlib,json,shutil,sys
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd();sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
version=sys.argv[1];old=R/'DEV28a-source';prev=R/'DEV28a-source-manifest.json';new=R/(version+'-source');dest=R/(version+'-source-manifest.json')
v=json.loads(prev.read_text());known={x['path'] for x in v['overlay']}
changed=(['src/main/core/bots/official-seeds.ts','src/main/core/bots/official-methods.test.ts'] if version=='DEV29-red' else ['src/main/core/bots/official-seeds.ts','src/main/core/bots/official-methods.ts','src/main/core/bots/official-methods.test.ts','src/main/core/bots/configuration-service.ts','src/main/index.ts'])
assert sha(prev)=='4ee2d15e21e4a292f9669472467fdd527570776eb86f8cd54bcf091b607f01f7' and not new.exists()
for x in v['overlay']+v['approvedAssets']:
 p=x['path'];assert sha(old/p)==x['sha256'],p
 if p not in changed:assert sha(repo/p)==x['sha256'],p
 else:assert sha(repo/p)!=x['sha256'],p
shutil.copytree(old,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in changed:
 (new/p).parent.mkdir(parents=True,exist_ok=True);shutil.copy2(repo/p,new/p)
v['base']='DEV28a-source';v['previousManifestSha256']=sha(prev)
for x in v['overlay']:
 if x['path'] in changed:x['sha256']=sha(new/x['path'])
for p in changed:
 if p not in known:v['overlay'].append({'path':p,'sha256':sha(new/p)})
v['overlay'].sort(key=lambda x:x['path']);assert all(sha(new/x['path'])==x['sha256'] for x in v['overlay']+v['approvedAssets'])
dest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n');(R/(version+'-owned-paths.txt')).write_text('\n'.join(changed)+'\n');print('frozen',version,sha(dest),len(v['overlay']),len(v['approvedAssets']))
