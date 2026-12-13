from pathlib import Path
import json,hashlib,plistlib,sys
p=Path(__file__).resolve().parent
a=Path('/private/tmp/willyou-review-dispatch-package.pjq2vjfz')
assert p==Path('/private/tmp/willyou-review-runtime-bundle.g46zw5o3') and sys.argv[1:]==['smoke-exit-0']
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
rd=lambda path:json.loads(path.read_text())
pkg=Path('package/mac-arm64/WillYou.app')
parent=rd(a/'package-verification.json')
assert sha(a/'package-verification.json')=='9ce2c79b8e87e310ec8379df91d89f16556f94d48c63597036e9654f099196c6'
c=p/pkg/'Contents';o=a/pkg/'Contents';s=p/'source';m=rd(p/'rebuilt-asar.json')
assert m['mainSha256']==parent['mainSha256'] and m['embeddedMainOutput']==parent['embeddedMainOutput']
assert m['asarSha256']!=parent['asarSha256'] and sha(c/'Resources/app.asar')==m['asarSha256']
assert (c/'MacOS/WillYou').read_bytes()[:33552]==(o/'MacOS/WillYou').read_bytes()[:33552]
pl=plistlib.loads((o/'Info.plist').read_bytes());pl['ElectronAsarIntegrity']['Resources/app.asar']['hash']=m['headerSha256']
assert plistlib.loads((c/'Info.plist').read_bytes())==pl
assert sha(c/'Resources/native/willyou-process-identity')==parent['nativeProcessIdentitySha256']
assert 'valid on disk' in (p/'verify-sign.log').read_text() and (p/'ts-code').read_text().strip()=='0'
auds=rd(p/'audit-entries.json'); assert len(auds)==2 and all(q['localReferences']==42 and not q['unresolved'] for q in auds)
inputs=rd(p/'inputs.json')
for k,h in inputs.items():assert sha(s/k)==h,k
changes=rd(p/'changed.json');assert all(inputs[f]==h for f,h in changes.items())
smoke=rd(p/'native-smoke-verified.log')
assert all(smoke[k]=='passed' for k in ['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'])
assert smoke['arch']=='arm64' and smoke['version']=='0.1.7'
base=c/'Resources/capability-bundles';idx=rd(base/'index.json')
assert idx['build']['commit']==parent['commit'] and 'testFixture' not in idx['build']
assert {x['appId']:x['version'] for x in idx['apps']}=={'mail':'1.1.1','zentao':'1.1.1','browser':'0.1.6','sample-kv':'1.0.1'}
assert not (c/'Resources/capability-bundles-compatibility-v1').exists()
b,=idx['runtimes'];assert b['hash']=='d4bf3723f6f3089555416c7d4916e5eaafd5f6193ef81f3986f8f26e9551b679'
assert sha(base/b['path']/b['bridgeEntry'])==m['embeddedRuntimeSha256']==sha(s/'out/applications/mcp-bridge.cjs')
def tree(r):return {str(f.relative_to(r)):sha(f) for f in r.rglob('*') if f.is_file()}
assert tree(s/'out/capability-bundles')==tree(base)
orig=o/'Resources/capability-bundles';old=rd(orig/'index.json')
assert old['adapters']==idx['adapters']
for app in idx['apps']:
 oldApp,=[j for j in old['apps'] if j['appId']==app['appId']]
 x=rd(orig/oldApp['path']/'manifest.json');y=rd(base/app['path']/'manifest.json')
 for field in ['runtime','version']:assert x.pop(field)!=y.pop(field)
 assert x==y and tree(orig/oldApp['path']/'skills')==tree(base/app['path']/'skills')
m.update(branch=parent['branch'],commit=parent['commit'],parentAsar=parent['asarSha256'],checks=smoke,codeSignatureVerified=True,appExecutableSha256=sha(c/'MacOS/WillYou'),signedAsarHeader=m['headerSha256'],nativeProcessIdentitySha256=parent['nativeProcessIdentitySha256'],nativeSmokeExitCode=0,nativeSmokeLogSha256=sha(p/'native-smoke-verified.log'),importAuditSha256=sha(p/'audit-entries.json'),signLogSha256=sha(p/'sign.log'),buildLogSha256=sha(p/'runtime-build.log'),sourceInputs=parent['sourceInputs']|changes,immutableInputCount=len(inputs),frozenInputManifests={'inputs.json':sha(p/'inputs.json')},sourceRoot=str(s),appPath=str(p/pkg),guiVerifiedAtSeal=False,verifiedLocalImports=42,runtimeHash=b['hash'],distributionIndexSha256=sha(base/'index.json'),resourceSet=idx['build']['resourceSetHash'],distribution=idx['apps'],unchangedCapabilitiesAndSkills=True)
out=p/'package-verification.json'
with out.open('x') as fp:fp.write(json.dumps(m,indent=2)+'\n')
print(sha(out))
