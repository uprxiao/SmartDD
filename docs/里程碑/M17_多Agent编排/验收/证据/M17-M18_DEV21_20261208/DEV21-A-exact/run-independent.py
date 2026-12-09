from pathlib import Path
import json,subprocess,hashlib,shutil,tempfile
D=Path(__file__).resolve().parent;S=D/'source';q=D/'independent';q.mkdir();node=shutil.which('node');assert node
for name in ['home','cache','config','data','cli-home']: (q/name).mkdir()
tmp=Path(tempfile.mkdtemp(prefix='wy21-a-i-',dir='/private/tmp'))
env={'HOME':str(q/'home'),'TMPDIR':str(tmp)+'/', 'PATH':'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','WILLYOU_TEST_CACHE_DIR':str(q/'cache'),'XDG_CONFIG_HOME':str(q/'config'),'XDG_DATA_HOME':str(q/'data'),'XDG_CACHE_HOME':str(q/'cache'),'SMARTDD_CLI_HOME':str(q/'cli-home'),'ZDOTDIR':str(q/'cli-home'),'CODEX_HOME':str(q/'cli-home/.codex'),'CLAUDE_CONFIG_DIR':str(q/'cli-home/.claude'),'SMARTDD_FILES_NATIVE_PATH':str(D/'willyou-files'),'CI':'1','DISABLE_AUTOUPDATER':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'127.0.0.1,localhost','GIT_CONFIG_GLOBAL':'/dev/null','GIT_CONFIG_NOSYSTEM':'1','GIT_TERMINAL_PROMPT':'0','GIT_ALLOW_PROTOCOL':''}
cmd=[node,'scripts/run-tests.mjs','src/main/core/bots/plan-service-dev21-a-private.test.ts','-t','DEV21-A-private:','--maxWorkers=1','--reporter=verbose','--reporter=json',f'--outputFile={q}/vitest.json']
(q/'command.json').write_text(json.dumps({'cwd':str(S),'cmd':cmd,'environment':env},indent=2)+'\n')
with (q/'output.txt').open('w') as f:p=subprocess.run(cmd,cwd=S,env=env,stdout=f,stderr=subprocess.STDOUT,timeout=180)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();r={'name':'independent','exit':p.returncode};(q/'exit').write_text(str(p.returncode)+'\n');r['outputSHA256']=sha(q/'output.txt')
if (q/'vitest.json').is_file():
 j=json.loads((q/'vitest.json').read_text());r['counts']={k:j.get(k) for k in ['numTotalTests','numPassedTests','numFailedTests','numPendingTests']};r['vitestSHA256']=sha(q/'vitest.json')
(D/'evidence/independent-execution.json').write_text(json.dumps(r,indent=2)+'\n');print(r,flush=True)
if tmp.exists() and not any(tmp.iterdir()):tmp.rmdir()
