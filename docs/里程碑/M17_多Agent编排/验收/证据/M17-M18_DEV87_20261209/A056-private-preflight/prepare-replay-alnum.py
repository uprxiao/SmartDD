#!/usr/bin/env python3
"""Only prepare a new A056 private fixture from an explicitly frozen production source.
Never reads or copies the red physical DB, home, Git directories or resources.
Does not start Electron/CLI/app or carriers. No original old key can be reused.
"""
import argparse,hashlib,json,pathlib,re,shutil,tempfile,subprocess
R=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS');RED=R/'DEV80-A056-run.SCwuhQ'
ORIGINAL_FIXTURE=RED/'fixture.test.ts'; ORIGINAL_HELPER=RED/'source/src/main/core/bots/a056-owned-carrier.mjs'
p=argparse.ArgumentParser();p.add_argument('--source',required=True);p.add_argument('--manifest',required=True);p.add_argument('--manifest-sha',required=True);a=p.parse_args();source=pathlib.Path(a.source);manifest=pathlib.Path(a.manifest)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert R.resolve()==R and source.parent==R and source.resolve()==source and source.is_dir() and re.fullmatch(r'DEV[0-9]+[a-z]?(?:-candidate[0-9]+)?-source',source.name)
assert manifest.resolve()==manifest and manifest.is_file() and R in manifest.parents and re.fullmatch(r'[a-f0-9]{64}',a.manifest_sha) and sha(manifest)==a.manifest_sha
assert sha(ORIGINAL_FIXTURE)=='11e0174f587f99cd2cb5e817dbef246d54a1871cf43e4603cd28c40e95bbcc57' and sha(ORIGINAL_HELPER)=='c3d54222e9e9754866b66d2cb805022d3937dc2237dc94d3f79636b5e13bfc70'
m=json.loads(manifest.read_text());rows=m['overlay']+m['approvedAssets'];assert len(rows)>=363 and len({r['path'] for r in rows})==len(rows)
for row in rows:
 name=pathlib.PurePosixPath(row['path']);assert not name.is_absolute() and '..' not in name.parts and re.fullmatch(r'[a-f0-9]{64}',row['sha256']);assert sha(source/name)==row['sha256']
label=source.name.removesuffix('-source');D=pathlib.Path(subprocess.check_output(['/usr/bin/mktemp','-d',str(R/(label+'-A056-run.XXXXXX'))],text=True).strip());assert D.parent==R and D.resolve()==D and D!=RED and re.fullmatch(re.escape(label+'-A056-run.')+r'[A-Za-z0-9]+',D.name)
for x in ('home','cache','tmp','evidence'):(D/x).mkdir(mode=0o700)
shutil.copytree(source,D/'source',symlinks=True)
assert all(sha(D/'source'/r['path'])==r['sha256'] for r in rows)
fixture=ORIGINAL_FIXTURE.read_text(); assert fixture.count(str(RED))==1; relocated=fixture.replace(str(RED),str(D));assert relocated.replace(str(D),str(RED))==fixture
helper=ORIGINAL_HELPER.read_text();old='DEV80-A056-run\\.';new=re.escape(label+'-A056-run')+'\\.';assert helper.count(old)==1;relocated_helper=helper.replace(old,new);assert relocated_helper.replace(new,old)==helper
(D/'fixture.test.ts').write_text(relocated);(D/'source/src/main/core/bots/a056-dev80-private.test.ts').write_text(relocated);(D/'source/src/main/core/bots/a056-owned-carrier.mjs').write_text(relocated_helper)
identity=R/'DEV76-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity'
assert sha(identity)=='5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'
(D/'source-input.json').write_text(json.dumps({'sourceManifest':str(manifest),'sourceManifestSHA256':a.manifest_sha,'manifestPathCount':len(rows),'allFrozenPathsExact':True,'identityHelperSHA256':sha(identity),'originalREDPrivateFixtureSHA256':sha(ORIGINAL_FIXTURE),'originalREDPrivateCarrierSHA256':sha(ORIGINAL_HELPER),'replayFixtureSHA256':sha(D/'fixture.test.ts'),'replayCarrierSHA256':sha(D/'source/src/main/core/bots/a056-owned-carrier.mjs'),'onlyTestPathRelocation':True,'originalAssertionUnchanged':"expected 'paused' to be 'cancelled' after exact real physical drain",'noOriginalPhysicalDBOrHomeReadCopied':True,'actualAppLaunches':0,'realSupplierCalls':0,'ownFixedLocalGitPTYOnly':True},indent=2)+'\n')
assert not (D/'userData').exists();print(D)
