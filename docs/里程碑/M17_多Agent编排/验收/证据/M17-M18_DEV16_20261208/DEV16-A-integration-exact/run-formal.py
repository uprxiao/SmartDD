#!/usr/bin/env python3
from pathlib import Path
import argparse,hashlib,json,subprocess,time,signal,os,tempfile,shutil,platform
p=argparse.ArgumentParser();p.add_argument('--name',required=True);p.add_argument('--old',action='store_true');p.add_argument('--filter',required=True);p.add_argument('--test-timeout',type=int);p.add_argument('--wrapper-timeout',type=int,default=180);p.add_argument('files',nargs='+');a=p.parse_args()
r=Path(__file__).resolve().parent;s=r/('old-source' if a.old else 'source');out=r/a.name
assert r.name=='DEV16-A-integration-exact' and r.parent.parent==Path('/private/tmp') and not out.exists()
out.mkdir();[(out/d).mkdir() for d in ['home','cache','data','config']]
short=Path(tempfile.mkdtemp(prefix='wy16A-',dir='/private/tmp'));(out/'short-tmp.txt').write_text(str(short)+'\n')
env={'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(out/'home'),'TMPDIR':str(short)+'/', 'WILLYOU_TEST_CACHE_DIR':str(out/'cache'),'XDG_CONFIG_HOME':str(out/'config'),'XDG_DATA_HOME':str(out/'data'),'XDG_CACHE_HOME':str(out/'cache'),'CLANG_MODULE_CACHE_PATH':str(out/'cache'/'clang'),'SWIFT_MODULECACHE_PATH':str(out/'cache'/'swift'),'LANG':'en_US.UTF-8','CI':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'localhost,127.0.0.1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_TERMINAL_PROMPT':'0','npm_config_offline':'true','npm_config_audit':'false','npm_config_fund':'false','npm_config_update_notifier':'false'}
assert all((s/f).is_file() and '.test.' in f and (s/f).resolve().is_relative_to(s) for f in a.files)
cmd=['node','scripts/run-tests.mjs',*a.files,'--maxWorkers=1','--reporter=verbose','--reporter=json','--outputFile.json='+str(out/'vitest.json'),'--testNamePattern='+a.filter]
if a.test_timeout:cmd.append('--testTimeout='+str(a.test_timeout))
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
(out/'command.json').write_text(json.dumps({'cwd':str(s),'argv':cmd,'env':env,'fixtureSha256':{f:h(s/f) for f in a.files},'wrapperTimeoutSec':a.wrapper_timeout,'testTimeoutOverrideMs':a.test_timeout,'scope':'isolated private own test; no daily App, credentials, or external network; actual mail fixtures loopback-only; local private Git only'},indent=2)+'\n')
start=time.monotonic();timeout=False
try:
 with (out/'output.txt').open('wb') as log:
  proc=subprocess.Popen(cmd,cwd=s,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
  try:proc.wait(timeout=a.wrapper_timeout)
  except subprocess.TimeoutExpired:
   timeout=True;os.killpg(proc.pid,signal.SIGTERM)
   try:proc.wait(timeout=5)
   except subprocess.TimeoutExpired:os.killpg(proc.pid,signal.SIGKILL);proc.wait()
finally:pass
result={'exit':proc.returncode,'waited':True,'timeout':timeout,'elapsedSeconds':round(time.monotonic()-start,2),'stdoutSha256':h(out/'output.txt'),'shortTmp':str(short),'testTimeoutOverrideMs':a.test_timeout}
if (out/'vitest.json').exists():
 v=json.loads((out/'vitest.json').read_text());result['vitestSha256']=h(out/'vitest.json');result['selected']=[{'file':str(Path(t['name']).relative_to(s)),'title':x.get('fullName'),'status':x['status'],'durationMs':x.get('duration'),'failureMessages':x.get('failureMessages',[])} for t in v['testResults'] for x in t['assertionResults'] if x['status'] not in ('skipped','pending','todo')];result['counts']={k:v.get(k) for k in ('numTotalTests','numPassedTests','numFailedTests','numPendingTests','numTodoTests')}
# Preserve any leftovers instead of deleting failed evidence or active foreign files.
left=sorted(str(x.relative_to(short)) for x in short.iterdir());result['shortTmpLeftovers']=left
if not left:short.rmdir();result['shortTmpRemoved']=True
else:result['shortTmpRemoved']=False
(out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False,indent=2))
raise SystemExit(0 if proc.returncode==0 and not timeout else 1)
