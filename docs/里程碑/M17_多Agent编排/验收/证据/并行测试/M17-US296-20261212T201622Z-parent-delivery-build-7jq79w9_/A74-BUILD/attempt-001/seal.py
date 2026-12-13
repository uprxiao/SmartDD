import pathlib,hashlib,json,sys,plistlib
a=pathlib.Path(__file__).parent
rd=lambda f:json.loads(f.read_text())
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
m=rd(a/'rebuilt-asar.json'); audit=rd(a/'audit-entries.json')
pkg=a/'package/mac-arm64/WillYou.app';c=pkg/'Contents';s=a/'source'
assert m['compiledMainEntries']==20 and m['verifiedLocalImports']==42 and not audit[-1]['unresolved']
assert sha(c/'Resources/app.asar')==m['asarSha256']==audit[-1]['asar']
assert m['mainSha256']==audit[-1]['main']==sha(s/'out/main/index.js')
orig=pathlib.Path('/private/tmp/willyou-review-runtime-bundle.g46zw5o3/package/mac-arm64/WillYou.app/Contents')
assert sha(orig/'MacOS/WillYou')=='05a12d1b25839477f3c2e07356764d3ff202cdc1a345208b46fcb432a3b4c79c'
assert sha(c/'MacOS/WillYou')=='0c764ba8f1604628826a0242c34646bd116f1a623a710c157bb9b78a309e878a'
assert (c/'MacOS/WillYou').read_bytes()[:33552]==(orig/'MacOS/WillYou').read_bytes()[:33552]
pl=plistlib.loads((orig/'Info.plist').read_bytes());pl['ElectronAsarIntegrity']['Resources/app.asar']['hash']=m['headerSha256']
assert plistlib.loads((c/'Info.plist').read_bytes())==pl
m['unsignedPrefixSameAsA73']=33552
assert sha(c/'Resources/native/willyou-process-identity')=='9a411649c1ce197276ed73446ad55c1ca418c9a3b46ff5e2f7940f15f51882c5'
assert plistlib.loads((c/'Info.plist').read_bytes())['ElectronAsarIntegrity']['Resources/app.asar']['hash']==m['headerSha256']
assert 'valid on disk' in (a/'verify-sign.log').read_text()
inputs=rd(a/'inputs.json')
for file,h in inputs.items():assert sha(s/file)==h,file
for f,h in m['embeddedMainOutput'].items():assert sha(s/f)==h
assert sys.argv[1:]==['smoke-exit-0']
smoke=rd(a/'native-smoke-verified.log')
assert all(smoke[k]=='passed' for k in ['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'])
assert smoke['arch']=='arm64' and smoke['version']=='0.1.7'
source={file:inputs[file] for file in ['src/main/core/agent/git-workspaces.ts','src/main/core/bots/m14-resource-authority.ts','src/main/core/bots/git-integration-service.ts','src/main/core/bots/m14-git-artifact-authority.ts','src/main/core/bots/context-runtime.ts','src/main/index.ts']}
parent=rd(orig.parents[3]/'package-verification.json')
assert sha(orig.parents[3]/'package-verification.json')=='6fda9af724cfb6143978ce9516816419de337ffa135a63d5d0602db3f75405e0'
assert sha(c/'Resources/capability-bundles/index.json')==parent['distributionIndexSha256']
m['distributionIndexSha256']=parent['distributionIndexSha256']
source.update(parent['sourceInputs'])
source.update(rd(a/'changed.json'))
assert all(inputs[k]==h for k,h in source.items())
m.update(branch='feature/0.1.8',commit='8acea80a7f27a85499dd20c9b18f88c815c0c067',parentAsar='4607e2466f178383c06b4db4f5ccbda9080f1b133f627256b67b8786de34ea00',checks=smoke,codeSignatureVerified=True,appExecutableSha256=sha(c/'MacOS/WillYou'),signedAsarHeader=m['headerSha256'],nativeProcessIdentitySha256=sha(c/'Resources/native/willyou-process-identity'),nativeSmokeExitCode=0,nativeSmokeLogSha256=sha(a/'native-smoke-verified.log'),importAuditSha256=sha(a/'audit-entries.json'),signLogSha256=sha(a/'sign.log'),buildLogSha256=sha(a/'main-build.log'),sourceInputs=source,immutableInputCount=len(inputs),frozenInputManifests={'inputs.json':sha(a/'inputs.json')},sourceRoot=str(s),appPath=str(pkg),guiVerifiedAtSeal=False)
out=a/'package-verification.json'
with out.open('x') as fp:fp.write(json.dumps(m,indent=2)+'\n')
print(sha(out))
