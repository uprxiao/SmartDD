from pathlib import Path
import os,sys,subprocess,json,hashlib,shutil
D=Path(__file__).resolve().parent;node=shutil.which('node');assert node
files=['src/renderer/features/bots/bots-workspace.test.tsx','src/main/core/bots/configuration-service.test.ts','src/main/core/bots/team-service.test.ts']
groups=[('red',D/'old-source',[node,'scripts/run-tests.mjs',files[0],'-t','B015: cancels','--maxWorkers=1','--reporter=verbose','--reporter=json',f'--outputFile={D}/red/vitest.json']),
('green',D/'source',[node,'scripts/run-tests.mjs',*files,'--maxWorkers=1','--reporter=verbose','--reporter=json',f'--outputFile={D}/green/vitest.json']),
('type-node',D/'source',[node,str(D/'source/node_modules/typescript/bin/tsc'),'--noEmit','-p','tsconfig.node.json']),
('type-web',D/'source',[node,str(D/'source/node_modules/typescript/bin/tsc'),'--noEmit','-p','tsconfig.web.json'])]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();result=[]
for name,src,cmd in groups:
 q=D/name; env={'HOME':str(q/'home'),'TMPDIR':str(q/'tmp')+'/', 'PATH':'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','WILLYOU_TEST_CACHE_DIR':str(q/'cache'),'XDG_CONFIG_HOME':str(q/'config'),'XDG_DATA_HOME':str(q/'data'),'XDG_CACHE_HOME':str(q/'cache'),'SMARTDD_CLI_HOME':str(q/'cli-home'),'ZDOTDIR':str(q/'cli-home'),'CODEX_HOME':str(q/'cli-home/.codex'),'CLAUDE_CONFIG_DIR':str(q/'cli-home/.claude'),'CI':'1','DISABLE_AUTOUPDATER':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'127.0.0.1,localhost'}; (q/'command.json').write_text(json.dumps({'cwd':str(src),'cmd':cmd,'environment':env},indent=2)+'\n')
 with (q/'output.txt').open('w') as f: p=subprocess.run(cmd,cwd=src,env=env,stdout=f,stderr=subprocess.STDOUT,timeout=180)
 (q/'exit').write_text(str(p.returncode)+'\n'); val={'name':name,'exit':p.returncode,'outputSHA256':sha(q/'output.txt')}
 if (q/'vitest.json').exists():
  j=json.loads((q/'vitest.json').read_text());val['counts']={k:j.get(k) for k in ['numTotalTests','numPassedTests','numFailedTests','numPendingTests']};val['vitestSHA256']=sha(q/'vitest.json')
 result.append(val);(D/'evidence/executions.json').write_text(json.dumps(result,indent=2)+'\n');print(val,flush=True)
