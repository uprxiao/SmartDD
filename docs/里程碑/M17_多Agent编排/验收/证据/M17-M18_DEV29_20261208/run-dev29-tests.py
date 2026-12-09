from pathlib import Path
import os,sys,subprocess,json,hashlib,tempfile,shlex
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip())
version,group=sys.argv[1:3];src=R/(version+'-source');d=R/(version+'-'+group);d.mkdir()
m=json.loads((R/(version+'-source-manifest.json')).read_text());sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest();assert all(sha(src/x['path'])==x['sha256'] for x in m['overlay']+m['approvedAssets'])
for n in ('home','cache','config','data'):(d/n).mkdir()
tmp=Path(tempfile.mkdtemp(prefix='wy29-',dir='/private/tmp'));(d/'short-tmp.txt').write_text(str(tmp)+'\n')
if group=='narrow':files=['src/main/core/bots/official-methods.test.ts']; filters=['-t','B068 late team failure|B068 failed distribution upgrade']
else:
 files=sorted(str(p.relative_to(src)) for p in (src/'src/main/core/bots').glob('*.test.ts'))
 files+=['src/main/core/capabilities/'+n+'.test.ts' for n in ('capability-registry','skill-projection')]
 files+=['src/renderer/features/bots/bots-workspace.test.tsx','src/renderer/core/navigation.test.ts'];filters=[]
cmd=['/Users/liubu/.local/bin/node','scripts/run-tests.mjs',*files,*filters,'--maxWorkers=2','--reporter=dot','--reporter=json','--outputFile.json='+str(d/'vitest.json')]
(d/'run-command.txt').write_text(shlex.join(cmd)+'\n')
env={'HOME':str(d/'home'),'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','TMPDIR':str(tmp),'XDG_CACHE_HOME':str(d/'cache'),'XDG_CONFIG_HOME':str(d/'config'),'XDG_DATA_HOME':str(d/'data'),'LANG':'en_US.UTF-8'}
with (d/'output.txt').open('wb') as log:p=subprocess.run(cmd,cwd=src,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=500)
(d/'exit').write_text(str(p.returncode)+'\n')
r=json.loads((d/'vitest.json').read_text());print('files',len(r['testResults']),{k:r.get(k) for k in ['numTotalTests','numPassedTests','numFailedTests','numPendingTests']})
for f in r['testResults']:
 for x in f['assertionResults']:
  if x['status']=='failed':print(x['title'],x['failureMessages'][0][:1300])
assert all(sha(src/x['path'])==x['sha256'] for x in m['overlay']+m['approvedAssets'])
sys.exit(p.returncode)
