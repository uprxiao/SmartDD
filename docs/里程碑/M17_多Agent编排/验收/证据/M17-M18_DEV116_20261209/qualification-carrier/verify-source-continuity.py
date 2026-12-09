import pathlib,hashlib,json
cwd=pathlib.Path('/Users/liubu/hx/4.uprxiao/SmartDD')
p=pathlib.Path('/private/tmp/willyou-dev116-native-batch.iBtfBR/qualification-carrier')
oldRepo=pathlib.Path('/private/tmp/wy115-qualification-a.Pz8BUm/repo')
repo=p/'repo'; manifest=cwd/'docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV113_20261209/source/DEV113-source-manifest.json'
sha=lambda x:hashlib.sha256(x).hexdigest()
b=manifest.read_bytes();o=json.loads(b);assert sha(b)=='e0f093444a54fd90f6e0783cc7897e7268187c0f3d5933eae837f7d7fa44b2db'
entries=o['overlay']+o['approvedAssets'];assert len(entries)==387
present=0;absent=[];current=0
for row in entries:
 n=row['path'];w=row['sha256'];assert not pathlib.PurePath(n).is_absolute() and '..' not in pathlib.PurePath(n).parts
 assert (cwd/n).is_file() and sha((cwd/n).read_bytes())==w;current+=1
 if (repo/n).is_file():assert sha((repo/n).read_bytes())==w;present+=1
 else:absent.append(n);assert not (oldRepo/n).exists()
assert present==367 and len(absent)==20 and 'NOTICE' in absent and all(row['path'] in absent for row in o['approvedAssets'])
f='src/main/core/agent/dev115-qualification-fixture.ts';old=(oldRepo/f).read_bytes();new=(repo/f).read_bytes()
assert sha(old)=='1ce2e010a85fbf7daf171c83fa9edd4c75a5d9c1a1340f12fbc31f16b892a6c1'
assert old.count(b"SHARED='/private/tmp/willyou-dev115-native-qualification.R0TzxS'")==1
assert new==old.replace(b"SHARED='/private/tmp/willyou-dev115-native-qualification.R0TzxS'",b"SHARED='/private/tmp/willyou-dev116-native-batch.iBtfBR'")
for n in ['src/main/core/agent/dev115-native-qualification.test.ts','tsconfig.dev115-fixture.json','docs/里程碑/M12_浏览器自动化/技研/命令映射/exec-allowlist.json']:
 assert (repo/n).read_bytes()==(oldRepo/n).read_bytes()
out={'schema':1,'sourceManifestSha256':sha(b),'currentSourceExact':current,'privateSourceExact':present,'privateNotCopiedCount':len(absent),
'approvedRoleDocsAbsent':len(o['approvedAssets']),'NOTICEAbsent':True,'rootLiteralOnlyFixtureChange':True,'previousFixtureSHA':sha(old),'currentFixtureSHA':sha(new),
'wrapperSame':True,'baseAllowlistSame':True,'scope':'private source/manifest exact hash check only; no external, raw provider or daily account'}
(p/'archive/source-continuity.json').write_text(json.dumps(out,indent=2)+'\n')
