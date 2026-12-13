from pathlib import Path
import os,re,shutil,subprocess,sys
root=Path(__file__).resolve().parent
assert root.parent==Path('/private/tmp') and re.fullmatch(r'willyou-a005-native-[A-Za-z0-9]+',root.name)
assert root.stat().st_mode&0o077==0
top=Path('/private/tmp/willyou-m17-full-cd4lle9o')
source=Path((top/'current-a011-root').read_text().strip()).resolve()/'source'
assert source.parent.parent==top
expected={str(path):hash_digest for path,hash_digest in __import__('json').loads((top/'a005-fixed-package-verification.json').read_text())['sourceFiles'].items()}
assert all(__import__('hashlib').sha256((source/p).read_bytes()).hexdigest()==d for p,d in expected.items())
fixture=source/'src/main/core/agent/a005-native-isolated.test.ts'
assert not fixture.exists() and not (root/'progress.json').exists() and not (root/'result.json').exists()
diagnostic=sys.argv[1:]==['--resolve-only']
key='sk-'+'isolatedSyntheticInput'*2 if diagnostic else sys.stdin.readline(512).strip()
assert re.fullmatch(r'sk-[A-Za-z0-9_-]{20,160}',key),'isolated input unavailable'
env={'PATH':'/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin','LANG':'en_US.UTF-8','HOME':str(root/'home'),'TMPDIR':str(root/'tmp'),
     'ELECTRON_RUN_AS_NODE':'1','WY_A005_QUAL_DIAGNOSTIC':'1' if diagnostic else '0','WY_A005_QUAL_ROOT':str(root),'WY_A005_QUAL_EPHEMERAL':key}
try:
    shutil.copyfile(root/'a005-native.test.ts',fixture)
    executable=source/'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'
    runner=source/'node_modules/vitest/vitest.mjs'
    process=subprocess.Popen([str(executable),str(runner),'run','--maxWorkers=1','--reporter=default',str(fixture.relative_to(source))],
                             cwd=source,env=env,stdin=subprocess.DEVNULL)
    del env['WY_A005_QUAL_EPHEMERAL']
    key=None
    code=process.wait()
    (root/'host.exit').write_text(str(code)+'\n')
    raise SystemExit(code)
finally:
    fixture.unlink(missing_ok=True)
