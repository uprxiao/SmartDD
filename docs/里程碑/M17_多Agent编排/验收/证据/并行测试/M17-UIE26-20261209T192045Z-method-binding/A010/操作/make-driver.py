import hashlib
import json
from pathlib import Path

root=Path(__file__).resolve().parent
old=root/'previous'
package=Path('/private/tmp/willyou-a027-git-source.7wgseCP4')
expected='57e8f6fb734a4cd03e28fc6e477df6426600c99d833118d1d42e232ef0578ef1'
verification=package/'package-verification.json'
pin=json.loads(verification.read_text())
assert pin['asarSha256']==expected and pin['changedCompiled']==['out/main/index.js']
assert all(pin['smoke'][name]=='passed' for name in ('sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'))
app=Path(pin['appPath']).resolve()
assert app==package/'package/mac-arm64/WillYou.app'
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
assert sha(app/'Contents/Resources/app.asar')==expected
exe_sha=sha(app/'Contents/MacOS/WillYou')
assert sha(app/'Contents/Resources/native/willyou-process-identity')==pin['native']['native/willyou-process-identity']
base=(old/'driver.mjs').read_text()
base=base[:base.index('const tabs=')]
base=base.replace('willyou-a010-focus','willyou-a010-actions')
base=base.replace("const repo=join(root,'source'), evidence=join(root,'evidence');", f"assert.equal(root,{str(root)!r});\nconst repo=join(root,'source'), evidence=join(root,'evidence');")
base=base.replace('/private/tmp/willyou-a070-provider-diagnostic.BRAR1k2f',str(package))
base=base.replace('82dcb6729b6cb45a1362822339c3bc882e62dbda1c137e7b794fc2e4a2463bbb',expected)
base=base.replace('2b05904384ff9484715e6dfe12bdf07aef34e7b0c2d94ae8058d8741c9979f49',exe_sha)
base=base.replace("'botWorks.get','botWorks.list'","'botWorks.get','botWorks.list','botWorks.requirementHistory','botWorks.launchHistory'")
base=base.replace("case:'M17-A010'", "case:'M17-A010',step:3")
assert "{pid,code:0,signal:null}" in base
(root/'driver.mjs').write_text(base+(root/'driver-tail.mjs').read_text())
(root/'launch.sh').write_text((old/'launch.sh').read_text().replace('/private/tmp/willyou-a070-provider-diagnostic.BRAR1k2f',str(package)))
(root/'launch.sh').chmod(0o700)
(root/'evidence'/'package-verification.json').write_bytes(verification.read_bytes())
