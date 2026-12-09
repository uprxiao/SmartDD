from pathlib import Path
import hashlib,json,subprocess,shutil,tempfile,os
D=Path(__file__).resolve().parent;R=D.parent;S=D/'fixture-source';short=Path(tempfile.mkdtemp(prefix='wy23-he-f-',dir='/private/tmp'));node=shutil.which('node');assert node
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
helper=R/'DEV22-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity';assert sha(helper)=='5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'
env={'PATH':'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(D/'fixture-home'),'TMPDIR':str(short)+'/', 'XDG_CONFIG_HOME':str(D/'fixture-config'),'XDG_DATA_HOME':str(D/'fixture-home/data'),'XDG_CACHE_HOME':str(D/'fixture-cache'),'WILLYOU_TEST_CACHE_DIR':str(D/'fixture-cache'),'SMARTDD_USER_DATA':str(D/'userData'),'SMARTDD_CLI_HOME':str(D/'fixture-home'),'ZDOTDIR':str(D/'fixture-home'),'CODEX_HOME':str(D/'fixture-home/.codex'),'CLAUDE_CONFIG_DIR':str(D/'fixture-home/.claude'),'WY_HISTORY_A_ROOT':str(D),'WY_HISTORY_A_HELPER':str(helper),'CI':'1','DISABLE_AUTOUPDATER':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'127.0.0.1,localhost'}
cmd=[node,'scripts/run-tests.mjs','src/main/core/bots/dev23-history-a-precondition.test.ts','--maxWorkers=1','--reporter=verbose','--reporter=json','--outputFile='+str(D/'fixture-vitest.json')]
(D/'fixture-command.json').write_text(json.dumps({'cwd':str(S),'environment':env,'cmd':cmd},indent=2)+'\n')
with (D/'fixture.log').open('w') as f:p=subprocess.run(cmd,cwd=S,env=env,stdout=f,stderr=subprocess.STDOUT,timeout=120)
(D/'fixture.exit').write_text(str(p.returncode)+'\n');r={'exit':p.returncode,'fixtureLogSHA':sha(D/'fixture.log'),'helperSHA':sha(helper),'shortTmp':str(short)}
for n,k in [('fixture-result.json','dataResultSHA'),('fixture-vitest.json','vitestSHA'),('userData/smartdd.db','physicalDatabaseSHA')]:
 if (D/n).is_file():r[k]=sha(D/n)
if (D/'userData/smartdd.db').is_file():
 st=(D/'userData/smartdd.db').stat();r['databaseIdentity']={'device':str(st.st_dev),'inode':str(st.st_ino)}
(D/'fixture-execution.json').write_text(json.dumps(r,indent=2)+'\n');print(r,flush=True)
