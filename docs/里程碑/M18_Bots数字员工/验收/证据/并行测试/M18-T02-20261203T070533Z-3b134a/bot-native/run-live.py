from pathlib import Path
import os,subprocess,json,sys,hashlib
r=Path('/private/tmp/m17-m18-targeted-t83f_5vn/bot-native')
assert os.environ.get('RJMODEL_API_KEY'),'configured research route unavailable'
env={k:v for k,v in {'PATH':'/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(r/'runtime/runner-home'),'TMPDIR':str(r/'runtime/runner-tmp')+'/','WILLYOU_TEST_CACHE_DIR':str(r/'runtime/runner-cache'),'ELECTRON_RUN_AS_NODE':'1','M18_BOT_PROBE_ROOT':str(r),'M18_CODEX_NATIVE':'/Users/liubu/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex','M18_LIVE':'1','M18_ATTEMPT':'live-001','RJMODEL_API_KEY':os.environ['RJMODEL_API_KEY']}.items()}
cmd=['./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron','./node_modules/vitest/vitest.mjs','run','--config','research/vitest.config.mjs']
(r/'evidence/runner-command.json').write_text(json.dumps({'command':cmd,'envNames':sorted(env),'cwd':str(r/'source'),'actualModelMode':True},indent=2)+'\n')
with (r/'runtime/runner-private.log').open('wb') as f:
    p=subprocess.run(cmd,cwd=r/'source',env=env,stdout=f,stderr=subprocess.STDOUT)
raw=(r/'runtime/runner-private.log').read_bytes()
(r/'evidence/live-run.log').write_bytes(raw.replace(env['RJMODEL_API_KEY'].encode(),b'[REDACTED]'))
(r/'evidence/live-exit.txt').write_text(str(p.returncode)+'\n')
sys.exit(p.returncode)
