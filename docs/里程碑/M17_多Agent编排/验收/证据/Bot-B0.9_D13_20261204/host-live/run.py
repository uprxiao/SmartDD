from pathlib import Path
import os,subprocess,json,sys
r=Path('/tmp/d13-host-live')
root=Path('/Users/liubu/hx/4.uprxiao/SmartDD')
live=len(sys.argv)>1 and sys.argv[1]=='live'
if live and not os.environ.get('RJMODEL_API_KEY'):raise SystemExit('approved configured test route key absent')
tag='live-001' if live else 'offline-001'
env={'PATH':'/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(r/'home'),'TMPDIR':str(r/'tmp')+'/','WILLYOU_TEST_CACHE_DIR':str(r/'cache'),'ELECTRON_RUN_AS_NODE':'1','D13_HOST_ROOT':str(r),'D13_HOST_LIVE':'1' if live else '0','D13_HOST_TAG':tag,'D13_NATIVE':'/Users/liubu/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex'}
if live:env['RJMODEL_API_KEY']=os.environ['RJMODEL_API_KEY']
cmd=[str(root/'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'),str(root/'node_modules/vitest/vitest.mjs'),'run','--config',str(r/'vitest.config.mjs'),'--reporter=verbose']
(r/'evidence'/f'{tag}-command.json').write_text(json.dumps({'command':cmd,'envNames':sorted(env),'cwd':str(root),'actualModelMode':live},indent=2)+'\n')
with (r/'runtime'/f'{tag}-runner-private.log').open('wb') as f:
    p=subprocess.run(cmd,cwd=root,env=env,stdout=f,stderr=subprocess.STDOUT)
raw=(r/'runtime'/f'{tag}-runner-private.log').read_bytes()
if live:raw=raw.replace(env['RJMODEL_API_KEY'].encode(),b'[REDACTED]')
(r/'evidence'/f'{tag}-run.log').write_bytes(raw)
(r/'evidence'/f'{tag}-exit.txt').write_text(str(p.returncode)+'\n')
sys.exit(p.returncode)
