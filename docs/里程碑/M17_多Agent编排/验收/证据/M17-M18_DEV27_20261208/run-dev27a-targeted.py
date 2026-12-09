from pathlib import Path
import os,sys,subprocess,json,hashlib,tempfile,shlex
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());src=R/'DEV27a-source';d=R/'DEV27a-targeted-final';d.mkdir()
m=json.loads((R/'DEV27a-source-manifest.json').read_text());sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest();assert all(sha(src/x['path'])==x['sha256'] for x in m['overlay']+m['approvedAssets'])
for n in ('home','cache','config','data'):(d/n).mkdir()
tmp=Path(tempfile.mkdtemp(prefix='wy27atest-',dir='/private/tmp'));(d/'short-tmp.txt').write_text(str(tmp)+'\n')
files=sorted(str(p.relative_to(src)) for p in (src/'src/main/core/bots').glob('*.test.ts'))
files += ['src/main/core/agent/agent-task-service.test.ts','src/main/core/agent/git-workspaces.test.ts','src/main/core/agent/delegation-service.test.ts','src/renderer/features/agent-tasks/agent-task-view.test.tsx','src/renderer/features/bots/bots-workspace.test.tsx','src/renderer/core/navigation.test.ts']
cmd=['/Users/liubu/.local/bin/node','scripts/run-tests.mjs',*files,'--maxWorkers=2','--reporter=dot','--reporter=json','--outputFile.json='+str(d/'vitest.json')]
(d/'run-command.txt').write_text('DEV27a exact frozen files.\n'+shlex.join(cmd)+'\n')
env={'HOME':str(d/'home'),'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','TMPDIR':str(tmp),'XDG_CACHE_HOME':str(d/'cache'),'XDG_CONFIG_HOME':str(d/'config'),'XDG_DATA_HOME':str(d/'data'),'LANG':'en_US.UTF-8'}
with (d/'output.txt').open('wb') as log:p=subprocess.run(cmd,cwd=src,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=600)
(d/'exit').write_text(str(p.returncode)+'\n')
r=json.loads((d/'vitest.json').read_text());print({k:r.get(k) for k in ['numTotalTestSuites','numPassedTestSuites','numTotalTests','numPassedTests','numFailedTests','numPendingTests']})
assert all(sha(src/x['path'])==x['sha256'] for x in m['overlay']+m['approvedAssets'])
sys.exit(p.returncode)
