from hashlib import sha256
from pathlib import Path
import json, re, subprocess, sys

root=Path(__file__).resolve().parent
assert root.parent==Path('/private/tmp') and re.fullmatch(r'willyou-a005-native-[A-Za-z0-9]+',root.name)
assert root.stat().st_mode&0o077==0
source=root/'source'
source_anchor=Path('/private/tmp/willyou-a027-git-source.7wgseCP4/source')
for rel in ('src/main/core/agent/wiring.ts','src/main/core/bots/native-profile-qualification.ts','src/main/core/bots/native-profile-probe.ts','src/main/core/bots/native-document-work.ts','src/main/core/bots/context-runtime.ts','src/main/core/bots/host-tools.ts','src/main/core/bots/plan-service.ts','src/main/core/bots/preparation-service.ts','src/main/core/bots/launch-service.ts','src/main/core/bots/work-runtime.ts'):
    assert (source/rel).read_bytes()==(source_anchor/rel).read_bytes(), rel
for file in (root/'src').glob('*.ts'):
    assert file.read_bytes()==(source/'src/main/core/agent'/file.name).read_bytes(), file.name
exe=source/'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'
vitest=source/'node_modules/vitest/vitest.mjs'
fixture='src/main/core/agent/a005-work-host.test.ts'
env={'PATH':'/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin','LANG':'en_US.UTF-8','HOME':str(root/'home'),'TMPDIR':str(root/'tmp'),
     'ELECTRON_RUN_AS_NODE':'1','CI':'true','WY_A005_QUAL_ROOT':str(root),'WILLYOU_TEST_CACHE_DIR':str(root/'cache')}
if sys.argv[1:]==['--collect-only']:
    proc=subprocess.run([str(exe),str(vitest),'list','--maxWorkers=1',fixture],cwd=source,env=env,stdin=subprocess.DEVNULL,timeout=40)
    (root/'collect.exit').write_text(str(proc.returncode)+'\n')
    raise SystemExit(proc.returncode)
assert sys.argv[1:]==[] and (root/'collect.exit').read_text().strip()=='0'
assert not (root/'progress.json').exists() and not (root/'result.json').exists()
user_data=root/'userData'
assert user_data.is_dir() and user_data.resolve()==user_data and user_data.stat().st_mode&0o077==0
assert not any(user_data.iterdir()), 'fresh Work database directory must be empty'
print('Ready for the isolated model credential on STDIN.',flush=True)
key=sys.stdin.readline(512).strip()
assert re.fullmatch(r'sk-[A-Za-z0-9_-]{20,160}',key),'isolated input unavailable'
env['WY_A005_QUAL_EPHEMERAL']=key
cmd=[str(exe),str(vitest),'run','--maxWorkers=1','--reporter=json','--outputFile='+str(root/'vitest.json'),fixture]
proc=subprocess.Popen(cmd,cwd=source,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
del env['WY_A005_QUAL_EPHEMERAL']
assert proc.stdout is not None
with (root/'host.log').open('w',encoding='utf-8') as log:
    for line in proc.stdout:
        log.write(line.replace(key,'[redacted]'));log.flush()
key=None
code=proc.wait()
(root/'host.exit').write_text(str(code)+'\n')
print(json.dumps({'artifact':str(root/'result.json'),'exit':code}),flush=True)
raise SystemExit(code)
