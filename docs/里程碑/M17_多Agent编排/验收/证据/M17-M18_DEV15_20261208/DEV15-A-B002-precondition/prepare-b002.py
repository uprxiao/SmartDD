#!/usr/bin/env python3
from pathlib import Path
import os,json,hashlib,subprocess,signal,time
r=Path(__file__).resolve().parent;b=r.parent;s=r/'source'
assert r.name=='DEV15-A-B002-precondition' and r.parent.parent==Path('/private/tmp') 
run=r/'evidence'/'run';assert not run.exists();run.mkdir()
exe=Path('/Users/liubu/.local/lib/node_modules/@openai/codex/bin/codex.js').resolve()
# Known installed CLI from DEV12's prior isolated evidence; only --version.
assert exe.is_file() and os.access(exe,os.X_OK)
helper=(b/'DEV15-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity').resolve();assert helper.is_file()
env={'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(r/'home'),'TMPDIR':str(r/'tmp')+'/', 'WILLYOU_TEST_CACHE_DIR':str(r/'cache'),'XDG_CONFIG_HOME':str(r/'config'),'XDG_DATA_HOME':str(r/'data'),'XDG_CACHE_HOME':str(r/'cache'),'LANG':'en_US.UTF-8','CI':'1','CODEX_HOME':str(r/'cli-home/.codex'),'CLAUDE_CONFIG_DIR':str(r/'cli-home/.claude'),'ZDOTDIR':str(r/'cli-home'),'SMARTDD_CLI_HOME':str(r/'cli-home'),'SMARTDD_USER_DATA':str(r/'userData'),'DISABLE_AUTOUPDATER':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','npm_config_offline':'true','npm_config_audit':'false','npm_config_fund':'false','npm_config_update_notifier':'false','WY_B002_ROOT':str(r),'WY_B002_CODEX_EXECUTABLE':str(exe),'WY_B002_PROCESS_HELPER':str(helper)}
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
cmd=['node','scripts/run-tests.mjs','src/main/db/b002-precondition-private.test.ts','--maxWorkers=1','--reporter=verbose','--reporter=json','--outputFile.json='+str(run/'vitest.json')]
(run/'command.json').write_text(json.dumps({'cwd':str(s),'argv':cmd,'env':env,'fixtureSha256':h(s/'src/main/db/b002-precondition-private.test.ts'),'userDataMustRemainExactPhysicalPath':str(r/'userData'),'providerOperationsAllowed':'none; offline canonical preset save only','scope':'no real account/credentials/network/App/GUI; tool install version only, no login'},indent=2)+'\n')
start=time.monotonic();timeout=False
with (run/'output.txt').open('wb') as log:
 p=subprocess.Popen(cmd,cwd=s,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
 try:p.wait(timeout=90)
 except subprocess.TimeoutExpired:
  timeout=True;os.killpg(p.pid,signal.SIGTERM)
  try:p.wait(timeout=5)
  except subprocess.TimeoutExpired:os.killpg(p.pid,signal.SIGKILL);p.wait()
result={'exit':p.returncode,'timeout':timeout,'waited':True,'elapsedSeconds':round(time.monotonic()-start,2),'outputSha256':h(run/'output.txt')}
if (run/'vitest.json').exists():result['vitestSha256']=h(run/'vitest.json')
if (r/'evidence/profile-precondition.json').exists():result['profileEvidenceSha256']=h(r/'evidence/profile-precondition.json')
(run/'result.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2))
raise SystemExit(p.returncode or int(timeout))
