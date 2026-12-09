#!/usr/bin/env python3
from pathlib import Path
import sys,json,subprocess,signal,time,hashlib
root=Path(__file__).resolve().parent;source=root/'source';assert root.name=='DEV09-B-formal' and root.parent.name.startswith('willyou-bot-development.')
allowed={'quality-ui-driver-fix':['src/renderer/features/bots/formal-b-dev09-quality-ui-driver-fix.test.tsx'],'retest-ui':['src/renderer/features/bots/formal-b-dev09-ui.test.tsx'],'retest-memory':['src/renderer/features/bots/formal-b-dev09-memory-ui.test.tsx','src/main/core/bots/formal-b-dev09-storage.test.ts'],'retest-group':['src/main/core/bots/formal-b-dev09-group.test.ts'],'baseline':['src/main/core/bots/plan-service.test.ts','src/renderer/features/agent-tasks/workspace-panels.test.tsx','src/renderer/features/agent-tasks/workspace-panels-store.test.ts','src/main/core/agent/project-resources.test.ts'],'new-quality':['src/main/core/bots/formal-b-dev09-quality.test.ts','src/renderer/features/bots/formal-b-dev09-quality-ui.test.tsx'],'new-layout':['src/renderer/features/bots/formal-b-dev09-layout.test.tsx','src/renderer/features/bots/formal-b-dev09-files.test.tsx'],'layout-file-driver-fix':['src/renderer/features/bots/formal-b-dev09-files-driver-fix.test.tsx'],'new-resources':['src/main/core/bots/formal-b-dev09-resources.test.ts','src/renderer/features/bots/formal-b-dev09-resources-ui.test.tsx']}
assert len(sys.argv)==2 and sys.argv[1] in allowed
name=sys.argv[1];out=root/'evidence'/name;assert not out.exists();out.mkdir();[(out/d).mkdir() for d in ('home','tmp','cache','data','config')]
files=allowed[name];cmd=['node','scripts/run-tests.mjs',*files,'--maxWorkers=1','--reporter=verbose','--reporter=json','--outputFile.json='+str(out/'vitest.json')]
env={'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(out/'home'),'TMPDIR':str(out/'tmp')+'/', 'WILLYOU_TEST_CACHE_DIR':str(out/'cache'),'XDG_CONFIG_HOME':str(out/'config'),'XDG_DATA_HOME':str(out/'data'),'XDG_CACHE_HOME':str(out/'cache'),'WY_FORMAL_B_ROOT':str(root),'LANG':'en_US.UTF-8','CI':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'localhost,127.0.0.1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null'}
manifest=json.loads((root/'evidence/source-manifest.json').read_text());assert all(hashlib.sha256((source/x['path']).read_bytes()).hexdigest()==x['sha256'] for k in ('overlay','approvedAssets') for x in manifest[k]);
(out/'command.json').write_text(json.dumps({'cwd':str(source),'argv':cmd,'env':env,'testHashes':{f:hashlib.sha256((source/f).read_bytes()).hexdigest() for f in files},'scope':'private tests and synthetic data only. Not native App/model/system permissions. No external network.'},ensure_ascii=False,indent=2)+'\n');start=time.monotonic();timeout=False
with (out/'output.txt').open('wb') as log:
 proc=subprocess.Popen(cmd,cwd=source,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
 try:proc.wait(timeout=240)
 except subprocess.TimeoutExpired:
  timeout=True;os.killpg(proc.pid,signal.SIGTERM)
  try:proc.wait(timeout=5)
  except subprocess.TimeoutExpired:os.killpg(proc.pid,signal.SIGKILL);proc.wait()
r={'stage':name,'exit':proc.returncode,'waited':True,'timeout':timeout,'elapsedSeconds':round(time.monotonic()-start,2),'stdoutSha256':hashlib.sha256((out/'output.txt').read_bytes()).hexdigest()}
if (out/'vitest.json').exists():
 v=json.loads((out/'vitest.json').read_text());r['counts']={k:v.get(k) for k in ('numTotalTests','numPassedTests','numFailedTests','numPendingTests','numTodoTests')};r['failures']=[{'name':a['fullName'],'message':a.get('failureMessages')} for f in v['testResults'] for a in f.get('assertionResults',[]) if a['status']=='failed'];r['vitestSha256']=hashlib.sha256((out/'vitest.json').read_bytes()).hexdigest()
(out/'result.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n');print(json.dumps(r,ensure_ascii=False,indent=2));raise SystemExit(0 if proc.returncode==0 and not timeout else 1)
