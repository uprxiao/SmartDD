import pathlib,hashlib,json,sys,plistlib
a=pathlib.Path(__file__).parent
rd=lambda f:json.loads(f.read_text())
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
m=rd(a/'rebuilt-asar.json'); audit=rd(a/'audit-entries.json')
pkg=a/'package/mac-arm64/WillYou.app';c=pkg/'Contents';s=a/'source'
assert m['compiledMainEntries']==20 and m['verifiedLocalImports']==42 and not audit[-1]['unresolved']
assert sha(c/'Resources/app.asar')==m['asarSha256']==audit[-1]['asar']
assert m['mainSha256']==audit[-1]['main']==sha(s/'out/main/index.js')
orig=pathlib.Path('/private/tmp/willyou-private-git-build.v4juhsz4/package/mac-arm64/WillYou.app/Contents')
assert sha(orig/'MacOS/WillYou')=='a509eeb841b735e4a15ebbc9a7cd428a8f252670b130cc7b082d95ba12cc4a57'
assert sha(c/'MacOS/WillYou')=='09a4588230d7f674d17e3381478020fce7b7eea337826658e98857e7f2b5ebaa'
assert (c/'MacOS/WillYou').read_bytes()[:33552]==(orig/'MacOS/WillYou').read_bytes()[:33552]
pl=plistlib.loads((orig/'Info.plist').read_bytes());pl['ElectronAsarIntegrity']['Resources/app.asar']['hash']=m['headerSha256']
assert plistlib.loads((c/'Info.plist').read_bytes())==pl
m['unsignedPrefixSameAsA70']=33552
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
source.update(rd(a/'changed.json'))
assert all(inputs[k]==h for k,h in source.items())
m.update(branch='feature/0.1.8',commit='8acea80a7f27a85499dd20c9b18f88c815c0c067',parentAsar='710042c24ed4fbeee4174a0ed8c9c8df20e139e1fb8ac6ba78128c51cde617e5',checks=smoke,codeSignatureVerified=True,appExecutableSha256=sha(c/'MacOS/WillYou'),signedAsarHeader=m['headerSha256'],nativeProcessIdentitySha256=sha(c/'Resources/native/willyou-process-identity'),nativeSmokeExitCode=0,nativeSmokeLogSha256=sha(a/'native-smoke-verified.log'),importAuditSha256=sha(a/'audit-entries.json'),signLogSha256=sha(a/'sign.log'),buildLogSha256=sha(a/'main-build.log'),sourceInputs=source,immutableInputCount=len(inputs),frozenInputManifests={'inputs.json':sha(a/'inputs.json')},sourceRoot=str(s),appPath=str(pkg),guiVerifiedAtSeal=False)
out=a/'package-verification.json'
with out.open('x') as fp:fp.write(json.dumps(m,indent=2)+'\n')
print(sha(out))
