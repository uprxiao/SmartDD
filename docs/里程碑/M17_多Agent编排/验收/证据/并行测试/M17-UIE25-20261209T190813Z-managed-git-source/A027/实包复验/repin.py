import hashlib
import json
import sys
from pathlib import Path

root=Path(__file__).resolve().parent
verified_path=Path('/private/tmp/willyou-a027-git-source.7wgseCP4/package-verification.json')
expected = sys.argv[1] if len(sys.argv)>1 else 'f'*64
sha=lambda path:hashlib.sha256(Path(path).read_bytes()).hexdigest()
verified=verified_path.is_file()
if len(sys.argv)>1:
    data=json.loads(verified_path.read_text())
    assert data['asarSha256']==expected and data['changedCompiled']==['out/main/index.js']
    assert all(data['smoke'][name]=='passed' for name in ('sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'))
    exe=Path(data['appPath']).resolve()/'Contents/MacOS/WillYou'
    assert exe==verified_path.parent/'package/mac-arm64/WillYou.app/Contents/MacOS/WillYou'
    binary_sha=sha(exe)
    assert sha(exe.parent.parent/'Resources/app.asar')==expected
else:
    binary_sha='f'*64
archive=root/'archive-input'
original=(archive/'driver.first.mjs').read_text()
source=original.replace("const repo=join(root,'source'), evidence=join(root,'evidence');",f"assert.equal(root,{str(root)!r});\nconst repo=join(root,'source'), evidence=join(root,'evidence');").replace('/private/tmp/willyou-a070-provider-diagnostic.BRAR1k2f',str(verified_path.parent))
source=source.replace('82dcb6729b6cb45a1362822339c3bc882e62dbda1c137e7b794fc2e4a2463bbb',expected)
source=source.replace('2b05904384ff9484715e6dfe12bdf07aef34e7b0c2d94ae8058d8741c9979f49',binary_sha)
source=source.replace("case:'M17-A103'","case:'M17-A103',round:'M17-UIE25',related:'M17-A027 retained non-issuance contract'")
source=source.replace("assert.deepEqual(session.exit,{code:0,signal:null});","assert.deepEqual(session.exit,{pid,code:0,signal:null});")
source=source.replace("counts:preflight.counts,startedApp:false","counts:preflight.counts,protected:preflight.protected,startedApp:false")
source=source.replace("assert.deepEqual(audit.counts,preflight.counts);","assert.deepEqual(audit.counts,preflight.counts);assert.deepEqual(audit.protected,preflight.protected);")
source=source.replace("assert.equal(audit.zeroModelRuntime,true);","assert.equal(audit.zeroModelRuntime,true);assert.equal(audit.nativeActive,0);")
source=source.replace(""" assert.equal(original.receipt.reason,'preflight-blocked');""",
    """ assert.equal(original.receipt.reason,'preflight-blocked');
 assert.deepEqual(original.plan,{id:exact.planId,digest:exact.digest});""")
assert source.count("assert.deepEqual(session.exit,{pid,code:0,signal:null});")==1
assert source.count(expected)==(2 if expected==binary_sha else 1)
(root/'driver.mjs').write_text(source)
launch=(archive/'launch.sh').read_text().replace('/private/tmp/willyou-a070-provider-diagnostic.BRAR1k2f',str(verified_path.parent))
(root/'launch.sh').write_text(launch)
(root/'launch.sh').chmod(0o700)
if len(sys.argv)>1:
    apps=exe.parent.parent
    files=[apps/'Resources/app.asar',exe,apps/'Resources/native/willyou-process-identity']
    (root/'package-pins.sha256').write_text(''.join(sha(path)+'  '+str(path)+'\n' for path in files))
    (root/'evidence'/'previous-archive-pins.json').write_text(json.dumps({f.name:sha(f) for f in archive.iterdir()},indent=2)+'\n')
