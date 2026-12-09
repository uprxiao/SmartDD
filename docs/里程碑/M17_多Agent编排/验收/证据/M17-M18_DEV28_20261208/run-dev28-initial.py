from pathlib import Path
import os,sys,subprocess,json,hashlib,tempfile,shlex
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());src=R/'DEV28-source';d=R/'DEV28-narrow-initial';d.mkdir()
m=json.loads((R/'DEV28-source-manifest.json').read_text());sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest();assert all(sha(src/x['path'])==x['sha256'] for x in m['overlay']+m['approvedAssets'])
for n in ('home','cache','config','data'):(d/n).mkdir()
tmp=Path(tempfile.mkdtemp(prefix='wy28initial-',dir='/private/tmp'));(d/'short-tmp.txt').write_text(str(tmp)+'\n')
files=['src/main/core/agent/agent-run-service.test.ts','src/main/core/agent/agent-task-service.test.ts','src/main/core/bots/plan-service.test.ts']
cmd=['/Users/liubu/.local/bin/node','scripts/run-tests.mjs',*files,'--maxWorkers=2','--reporter=verbose','--reporter=json','--outputFile.json='+str(d/'vitest.json'),'-t','A088|DEV-04B AgentRunService']
(d/'run-command.txt').write_text('DEV28 exact frozen initial source.\n'+shlex.join(cmd)+'\n')
env={'HOME':str(d/'home'),'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','TMPDIR':str(tmp),'XDG_CACHE_HOME':str(d/'cache'),'XDG_CONFIG_HOME':str(d/'config'),'XDG_DATA_HOME':str(d/'data'),'LANG':'en_US.UTF-8'}
with (d/'output.txt').open('wb') as log:p=subprocess.run(cmd,cwd=src,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=180)
(d/'exit').write_text(str(p.returncode)+'\n')
r=json.loads((d/'vitest.json').read_text());print({k:r.get(k) for k in ['numPassedTests','numFailedTests','numPendingTests']})
for f in r['testResults']:
 for x in f['assertionResults']:
  if x['status']=='failed':print(x['title'],x['failureMessages'][0][:1400])
assert all(sha(src/x['path'])==x['sha256'] for x in m['overlay']+m['approvedAssets'])
sys.exit(p.returncode)
