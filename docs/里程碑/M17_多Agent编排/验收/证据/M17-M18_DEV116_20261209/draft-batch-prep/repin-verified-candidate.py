"""Controller-only exact repin of a fresh copy, after real DEV116 package build.
No network/App/credentials. Refuse changed draft/source/role/catalog contracts."""
import argparse, pathlib,hashlib,json,subprocess,re,os
base=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS')
shared=pathlib.Path('/private/tmp/willyou-dev116-native-batch.iBtfBR')
ap=argparse.ArgumentParser()
ap.add_argument('fresh_root',type=pathlib.Path)
for k in ['manifest','asar','exe','host']:ap.add_argument('--'+k,required=True)
a=ap.parse_args();t=a.fresh_root
assert t.parent==shared and t.resolve()==t and re.fullmatch(r'draft-(?:preflight|live)-[A-Za-z0-9-]+',t.name)
assert all(not (t/p).exists() for p in ['actual','userData/smartdd.db','relay-ready.json','repin-proof.json'])
assert all(re.fullmatch('[a-f0-9]{64}',getattr(a,k)) for k in ['manifest','asar','exe','host'])
assert a.manifest=='c94668c90723f562ef1efd5798e5e1b0e8b9b624465b1fe5d55d15c68a9ce9fa'
src=base/'DEV116-source';manifest=base/'DEV116-source-manifest.json'
app=base/'DEV116-release/mac-arm64/WillYou.app';asar=app/'Contents/Resources/app.asar';exe=app/'Contents/MacOS/WillYou';helper=app/'Contents/Resources/native/willyou-process-identity'
def sha(path):
 with path.open('rb') as f:
  h=hashlib.sha256()
  for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
  return h.hexdigest()
assert sha(manifest)==a.manifest and sha(asar)==a.asar and sha(exe)==a.exe
assert sha(helper)=='5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'
spec=json.loads((t/'base-contract.json').read_text())
old={'sourceManifestSha256':'e0f093444a54fd90f6e0783cc7897e7268187c0f3d5933eae837f7d7fa44b2db','asarSha256':'edabe366869ecf6540cdb468a18de432e24c46c717565a418eb6d8691612c665','exeSha256':'33f2c6b2739a3650fae0551958d90f78ef329b154eddcec63eb20b2798bde36a','hostContract':'3d5a210bfb2f8585d53c1f2d1dfe803635f8d0efe1c373e9e908e6f22c7bac9d'}
assert all(spec[k]==v for k,v in old.items())
pins=spec['sourcePins']|spec['supplementalSourcePins'];assert len(pins)==14 and all(sha(src/p)==h for p,h in pins.items())
node='/Users/liubu/.local/bin/node'
asarLib=src/'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'
actual=subprocess.check_output([node,'-e',"const asar=require(process.argv[1]);const h=require('node:crypto').createHash('sha256');console.log(h.update(asar.extractFile(process.argv[2],'out/main/index.js')).digest('hex'))",str(asarLib),str(asar)],text=True).strip()
assert actual==a.host
new={'sourceManifestSha256':a.manifest,'asarSha256':a.asar,'exeSha256':a.exe,'hostContract':a.host}
s=(t/'contract.mjs').read_text()
for k,v in old.items():assert s.count(v)==1;s=s.replace(v,new[k])
for p in ['DEV113-source','DEV113-source-manifest.json','DEV113-release']:assert p in s
s=s.replace('DEV113-source-manifest.json','DEV116-source-manifest.json').replace('DEV113-source','DEV116-source').replace('DEV113-release','DEV116-release')
(t/'contract.mjs').write_text(s);(t/'base-contract.json').write_text(json.dumps(spec|new,ensure_ascii=False,indent=2)+'\n')
# Candidate validator input schemas are byte-identical and independently
# parsed again by guard-preflight; rebuild exact bundle from new source.
p=t/'candidate-validation.ts';s=p.read_text();assert 'DEV113-source' in s;p.write_text(s.replace('DEV113-source','DEV116-source'))
env={'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin','HOME':str(t/'relay-home'),'TMPDIR':str(t/'relay-tmp'),'LANG':'C'}
subprocess.run(['/Users/liubu/hx/4.uprxiao/SmartDD/node_modules/.bin/esbuild','candidate-validation.ts','--bundle','--platform=node','--format=cjs','--outfile=candidate-validation.cjs'],cwd=t,env=env,check=True)
subprocess.run([node,'-e',"const a=require('node:assert/strict'),fs=require('node:fs'),c=require('./candidate-validation.cjs');a.deepEqual(c.currentDraftSchemas,JSON.parse(fs.readFileSync('draft-schemas.json')))"],cwd=t,env=env,check=True)
pre=subprocess.check_output([node,'guard-preflight.mjs'],cwd=t,env=env)
(t/'guard-preflight.json').write_bytes(pre)
result={'schema':1,'actualVerifiedNewPins':new,'sameDraftAndSelectorPins':pins,'sourceStableAcrossCandidates':True,'actualCompiledHostSHA':actual,'candidateBundleSHA':sha(t/'candidate-validation.cjs'),'contractSHA':sha(t/'contract.mjs'),'privateFreshRoot':True,'externalIssued':0}
(t/'repin-proof.json').write_text(json.dumps(result,indent=2)+'\n')
print('exact DEV116 actual package/source pins verified; no runtime started')
