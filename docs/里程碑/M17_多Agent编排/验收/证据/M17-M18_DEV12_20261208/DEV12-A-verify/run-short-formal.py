#!/usr/bin/env python3
from pathlib import Path
import argparse, hashlib,json,subprocess,time,signal,os,tempfile,shutil
p=argparse.ArgumentParser();p.add_argument('--name',required=True);p.add_argument('--filter',required=True);p.add_argument('files',nargs='+');a=p.parse_args()
r=Path(__file__).resolve().parent;s=r/'source';out=r/a.name
assert r.name=='DEV12-A-verify' and r.parent.name.startswith('willyou-bot-development.') and r.parent.parent==Path('/private/tmp') and not out.exists()
out.mkdir();[(out/d).mkdir() for d in ['home','tmp','cache','data','config']]
short=Path(tempfile.mkdtemp(prefix='wy-d12A-',dir='/private/tmp'))
assert short.is_dir() and short.parent==Path('/private/tmp') and short.name.startswith('wy-d12A-')
env={'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(out/'home'),'TMPDIR':str(short)+'/', 'WILLYOU_TEST_CACHE_DIR':str(out/'cache'),'XDG_CONFIG_HOME':str(out/'config'),'XDG_DATA_HOME':str(out/'data'),'XDG_CACHE_HOME':str(out/'cache'),'LANG':'en_US.UTF-8','CI':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'localhost,127.0.0.1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','npm_config_offline':'true','npm_config_audit':'false','npm_config_fund':'false','npm_config_update_notifier':'false'}
assert all((s/f).is_file() and '.test.' in f and (s/f).resolve().is_relative_to(s) for f in a.files)
cmd=['node','scripts/run-tests.mjs',*a.files,'--maxWorkers=1','--reporter=verbose','--reporter=json','--outputFile.json='+str(out/'vitest.json'),'--testNamePattern='+a.filter]
(out/'command.json').write_text(json.dumps({'cwd':str(s),'argv':cmd,'env':env,'fixtureSha256':{f:hashlib.sha256((s/f).read_bytes()).hexdigest() for f in a.files},'scope':'private test fixtures only; no daily app/native provider/network; selected testNamePattern excludes unrelated tests'},indent=2)+'\n')
start=time.monotonic();timeout=False
with (out/'output.txt').open('wb') as log:
 proc=subprocess.Popen(cmd,cwd=s,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
 try:proc.wait(timeout=480)
 except subprocess.TimeoutExpired:
  timeout=True;os.killpg(proc.pid,signal.SIGTERM)
  try:proc.wait(timeout=5)
  except subprocess.TimeoutExpired:os.killpg(proc.pid,signal.SIGKILL);proc.wait()
remaining=[str(x.relative_to(short)) for x in short.rglob('*')];shutil.rmtree(short)
result={'shortPrivateTmp':str(short),'shortPrivateTmpRemoved':not short.exists(),'shortPrivateTmpFixtureRemnantsBeforeCleanup':remaining,'exit':proc.returncode,'waited':True,'timeout':timeout,'elapsedSeconds':round(time.monotonic()-start,2),'stdoutSha256':hashlib.sha256((out/'output.txt').read_bytes()).hexdigest()}
if (out/'vitest.json').exists():
 v=json.loads((out/'vitest.json').read_text()); result['vitestSha256']=hashlib.sha256((out/'vitest.json').read_bytes()).hexdigest();result['selected']=[{'file':str(Path(t['name']).relative_to(s)),'title':x.get('fullName'),'status':x['status'],'failureMessages':x.get('failureMessages',[])} for t in v['testResults'] for x in t['assertionResults'] if x['status'] not in ('skipped','pending','todo')];result['counts']={k:v.get(k) for k in ('numTotalTests','numPassedTests','numFailedTests','numPendingTests','numTodoTests')}
(out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False,indent=2))
raise SystemExit(0 if proc.returncode==0 and not timeout else 1)
