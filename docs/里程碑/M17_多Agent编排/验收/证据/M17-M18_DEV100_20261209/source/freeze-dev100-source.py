from pathlib import Path
import hashlib,json,shutil,subprocess,tarfile
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());repo=Path.cwd()
H=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest()
oldManifest=R/'DEV99-source-manifest.json';candidateManifest=R/'DEV100-supplement-source-manifest.json'
candidate=R/'DEV100-supplement-source';new=R/'DEV100-source';manifest=R/'DEV100-source-manifest.json'
assert not new.exists() and not manifest.exists()
assert H(oldManifest)=='6416071dc72ab0ab2b613c39684cf63c41432ee5dc9736a91abbd7627f10f5b9'
assert H(candidateManifest)=='85fd76f59c957b250cd37fce44d87f2ae1b0d5e063d77d2e726a5ded9341d8fe'
old=json.loads(oldManifest.read_text());v=json.loads(candidateManifest.read_text())
old_by={x['path']:x['sha256'] for x in old['overlay']+old['approvedAssets']}
c_by={x['path']:x['sha256'] for x in v['overlay']+v['approvedAssets']}
changed=set((R/'DEV100-supplement-owned-source-paths.txt').read_text().splitlines())
renderer_test='src/renderer/features/bots/bots-workspace.test.tsx';portable='src/main/core/bots/missing-output-supplement-regression.test.ts'
owned=changed|{renderer_test,portable}
assert len(changed)==12 and len(owned)==14 and len(old_by)==len(c_by)==368 and set(old_by)==set(c_by)
assert {p for p in old_by if old_by[p]!=c_by[p]}==changed
assert subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==old['head']
# Preserve other terminals' actual index and source inputs.
for p,x in old_by.items():
 assert H(candidate/p)==c_by[p],p
 assert hashlib.sha256(subprocess.check_output(['git','show',':'+p])).hexdigest()==x,p
 if p!=renderer_test:assert H(repo/p)==c_by[p],p
assert H(repo/portable)=='d6d59562d5c76a4fbc0afd81f5a9084c3b4dfd856f54e7621c2a52e3c61b5c4e'
assert H(repo/renderer_test)!=c_by[renderer_test]
assert subprocess.run(['git','ls-files','--error-unmatch',portable],capture_output=True).returncode!=0
proto_paths={'prototypes/m6-codex/src/m17-model.mjs','prototypes/m6-codex/src/M17OrchestrationPreview.jsx','prototypes/m6-codex/tests/team-b12.test.mjs','prototypes/m6-codex/tests/team-b12-ui.mjs'}
assert set(subprocess.check_output(['git','diff','--name-only'],text=True).splitlines())==owned-{portable}|proto_paths
assert all((R/'DEV100-supplement-test'/p).read_text().strip()=='0' for p in ('related.exit','renderer-final.exit','portable-final.exit','typecheck-live-node.exit','typecheck-live-web.exit','prototype-related.exit'))
shutil.copytree(candidate,new,symlinks=True,ignore=shutil.ignore_patterns('out','release'))
for p in (renderer_test,portable):shutil.copy2(repo/p,new/p)
v['base']='DEV99-source';v['previousManifestSha256']=H(oldManifest);v['independentCandidateManifestSha256']=H(candidateManifest)
# source production 12 exact; only persistent tests additionally modified.
for x in v['overlay']:
 if x['path']==renderer_test:x['sha256']=H(new/renderer_test)
v['overlay'].append({'path':portable,'sha256':H(new/portable)});v['overlay'].sort(key=lambda x:x['path'])
paths=v['overlay']+v['approvedAssets'];assert len(paths)==369 and len({x['path'] for x in paths})==369
for x in paths:assert H(new/x['path'])==H(repo/x['path'])==x['sha256'],x
manifest.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
archive=R/'DEV100-source-overlay.tar.gz'
with tarfile.open(archive,'w:gz') as tar:
 for x in paths:tar.add(new/x['path'],arcname=x['path'],recursive=False)
(R/'DEV100-owned-source-paths.txt').write_text('\n'.join(sorted(owned))+'\n')
print('final source exact',len(paths),'manifest',H(manifest),'overlay',H(archive),'owned',len(owned))
