from pathlib import Path
import os,json,subprocess,hashlib,sys,shutil
r=Path(__file__).resolve().parent;src=r/'source'
assert r.name=='A2-B052-App-precondition-final' and r.parent.parent==Path('/private/tmp')
res=(r.parent/'DEV17-release/mac-arm64/WillYou.app/Contents/Resources').resolve()
assert res.is_dir() and (res/'app.asar').is_file() and (res/'native/willyou-process-identity').is_file()
node=shutil.which('node');assert node
env={'HOME':str(r/'home'),'TMPDIR':str(r/'tmp')+'/', 'PATH':'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
 'WILLYOU_TEST_CACHE_DIR':str(r/'cache'),'XDG_CONFIG_HOME':str(r/'config'),'XDG_DATA_HOME':str(r/'data'),'XDG_CACHE_HOME':str(r/'cache'),'ZDOTDIR':str(r/'cli-home'),
 'CODEX_HOME':str(r/'cli-home/.codex'),'CLAUDE_CONFIG_DIR':str(r/'cli-home/.claude'),'SMARTDD_USER_DATA':str(r/'userData'),'SMARTDD_CLI_HOME':str(r/'cli-home'),
 'WY_B052_PRECONDITION_ROOT':str(r),'WY_B052_PACKAGE_RESOURCES':str(res),'CI':'1','DISABLE_AUTOUPDATER':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1',
 'HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'127.0.0.1,localhost'}
e=r/'evidence';cmd=[node,'scripts/run-tests.mjs','src/main/db/b052-app-precondition-verify-existing.private.test.ts','--maxWorkers=1','--reporter=verbose','--reporter=json',f'--outputFile={e}/verify-existing-vitest.json']
(e/'verify-existing-command.json').write_text(json.dumps({'cwd':str(src),'environment':env,'command':cmd},indent=2)+'\n')
with (e/'verify-existing-run.log').open('w') as o:
 p=subprocess.run(cmd,cwd=src,env=env,stdout=o,stderr=subprocess.STDOUT,timeout=90)
(e/'verify-existing-exit').write_text(str(p.returncode)+'\n');print((e/'verify-existing-run.log').read_text());sys.exit(p.returncode)
