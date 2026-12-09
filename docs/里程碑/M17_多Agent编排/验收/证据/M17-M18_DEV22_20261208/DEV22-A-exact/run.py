from pathlib import Path
import json,subprocess,hashlib,shutil,tempfile
D=Path(__file__).resolve().parent;S=D/'source';node=shutil.which('node');assert node
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();results=[]
cases=[('old-exact-replay',['src/main/core/bots/plan-service-dev22-a-replay.test.ts','-t','DEV21-A-private:']),
('sealed-md-and-renderer',['src/main/core/files/attachment-routing-acceptance.test.ts','src/main/core/files/controller.test.ts','src/renderer/features/agent-tasks/message-attachment-preview.test.tsx','src/renderer/features/agent-tasks/workspace-panels-store.test.ts','src/renderer/features/agent-tasks/workspace-panels.test.tsx','src/renderer/features/bots/bots-workspace.test.tsx','src/renderer/core/navigation.test.ts']),
('ordinary-diff-git',['src/main/core/agent/turn-diffs.test.ts','src/main/core/agent/git-workspaces.test.ts']),
('artifact-plan-main',['src/main/core/bots/plan-service.test.ts'])]
for n,tests in cases:
 q=D/n;q.mkdir()
 for name in ['home','cache','config','data','cli-home']: (q/name).mkdir()
 tmp=Path(tempfile.mkdtemp(prefix='wy22-a-',dir='/private/tmp'))
 env={'HOME':str(q/'home'),'TMPDIR':str(tmp)+'/', 'PATH':'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','WILLYOU_TEST_CACHE_DIR':str(q/'cache'),'XDG_CONFIG_HOME':str(q/'config'),'XDG_DATA_HOME':str(q/'data'),'XDG_CACHE_HOME':str(q/'cache'),'SMARTDD_CLI_HOME':str(q/'cli-home'),'ZDOTDIR':str(q/'cli-home'),'CODEX_HOME':str(q/'cli-home/.codex'),'CLAUDE_CONFIG_DIR':str(q/'cli-home/.claude'),'SMARTDD_FILES_NATIVE_PATH':str(D/'willyou-files'),'CI':'1','DISABLE_AUTOUPDATER':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'127.0.0.1,localhost','GIT_CONFIG_GLOBAL':'/dev/null','GIT_CONFIG_NOSYSTEM':'1','GIT_TERMINAL_PROMPT':'0'}
 cmd=[node,'scripts/run-tests.mjs',*tests,'--maxWorkers=1','--reporter=verbose','--reporter=json',f'--outputFile={q}/vitest.json']
 (q/'command.json').write_text(json.dumps({'cwd':str(S),'cmd':cmd,'environment':env},indent=2)+'\n')
 with (q/'output.txt').open('w') as f: p=subprocess.run(cmd,cwd=S,env=env,stdout=f,stderr=subprocess.STDOUT,timeout=250)
 result={'name':n,'exit':p.returncode};(q/'exit').write_text(str(p.returncode)+'\n');result['outputSHA256']=sha(q/'output.txt')
 if (q/'vitest.json').is_file():
  j=json.loads((q/'vitest.json').read_text());result['counts']={k:j.get(k) for k in ['numTotalTests','numPassedTests','numFailedTests','numPendingTests']};result['vitestSHA256']=sha(q/'vitest.json')
 results.append(result);(D/'evidence/execution.json').write_text(json.dumps(results,indent=2)+'\n');print(result,flush=True)
