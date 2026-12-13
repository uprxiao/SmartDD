from hashlib import sha256
from pathlib import Path
import json
import os
import re
import subprocess
import sys

root=Path(__file__).resolve().parent
assert root.parent==Path('/private/tmp') and re.fullmatch(r'willyou-a005-native-[A-Za-z0-9]+',root.name)
assert root.stat().st_mode&0o077==0
top=Path('/private/tmp/willyou-m17-full-cd4lle9o')
source_root=Path((top/'a005-work-i-root').read_text().strip()).resolve()
assert source_root.parent==Path('/private/tmp') and re.fullmatch(r'willyou-a005-work-i-[A-Za-z0-9]+',source_root.name)
source=source_root/'source'
record=json.loads((source_root/'source-receipt.json').read_text())
for name, expected in record['verifiedProductionFiles'].items():
    assert sha256((source/name).read_bytes()).hexdigest()==expected
for item in record['copiedIntegrationTools']:
    copied=Path(item['target'])
    assert copied.is_relative_to(source) and sha256(copied.read_bytes()).hexdigest()==item['sha256']
fixture=source/'src/main/core/agent/a005-work-host.test.ts'
assert fixture.read_bytes()==(root/'a005-work-host.test.ts').read_bytes()
executable=source/'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'
runner=source/'node_modules/vitest/vitest.mjs'
fixture_arg=str(fixture.relative_to(source))
args=[str(executable),str(runner)]
env={'PATH':'/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin','LANG':'en_US.UTF-8','HOME':str(root/'home'),'TMPDIR':str(root/'tmp'),
     'ELECTRON_RUN_AS_NODE':'1','CI':'true','WY_A005_QUAL_ROOT':str(root)}
if sys.argv[1:]==['--collect-only']:
    args+=['list','--maxWorkers=1',fixture_arg]
    code=subprocess.run(args,cwd=source,env=env,stdin=subprocess.DEVNULL).returncode
    (root/'collect.exit').write_text(str(code)+'\n')
    raise SystemExit(code)
assert sys.argv[1:]==[] and (root/'collect.exit').read_text().strip()=='0'
assert not (root/'progress.json').exists() and not (root/'result.json').exists()
assert (source_root/'bridge-types.log').read_bytes()==b''
print('Ready for in-memory isolated test credential.',flush=True)
key=sys.stdin.readline(512).strip()
assert re.fullmatch(r'sk-[A-Za-z0-9_-]{20,160}',key),'isolated input unavailable'
env['WY_A005_QUAL_EPHEMERAL']=key
args+=['run','--maxWorkers=1','--reporter=default',fixture_arg]
process=subprocess.Popen(args,cwd=source,env=env,stdin=subprocess.DEVNULL)
del env['WY_A005_QUAL_EPHEMERAL']
key=None
code=process.wait()
(root/'host.exit').write_text(str(code)+'\n')
raise SystemExit(code)
