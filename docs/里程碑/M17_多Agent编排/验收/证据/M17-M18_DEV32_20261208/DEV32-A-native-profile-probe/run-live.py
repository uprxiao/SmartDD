from pathlib import Path
import hashlib,json,subprocess,os,sys,tempfile
D=Path(__file__).resolve().parent;assert D.name=='DEV32-A-native-profile-probe'
assert os.environ.get('WY_DEV32_A_APPROVED')=='1'
assert os.environ.get('RJMODEL_API_KEY'), 'Original authorised independent Model Hub credential not supplied'
assert not (D/'observation.json').exists() and not (D/'actual-probe.exit').exists(), 'No duplicate actual probe'
S=D/'source';node='/Users/liubu/.local/bin/node'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
m=json.loads((D/'source-overlay.json').read_text());assert all(sha(S/e['path'])==e['sha256'] for e in m['newOverlay'])
short=Path(tempfile.mkdtemp(prefix='wy32-a-tmp-',dir='/private/tmp'))
env={'PATH':'/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(D/'home'),'TMPDIR':str(short)+'/', 'XDG_CONFIG_HOME':str(D/'config'),'XDG_DATA_HOME':str(D/'data'),'XDG_CACHE_HOME':str(D/'cache'),'WILLYOU_TEST_CACHE_DIR':str(D/'cache'),'SMARTDD_CLI_HOME':str(D/'home'),'CODEX_HOME':str(D/'home/.codex'),'CLAUDE_CONFIG_DIR':str(D/'home/.claude'),'ZDOTDIR':str(D/'home'),'WY_DEV32_A_ROOT':str(D),'WY_DEV32_A_APPROVED':'1','CI':'1','DISABLE_AUTOUPDATER':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','LANG':'en_US.UTF-8','TZ':'Asia/Singapore'}
# Pass the exact authorised key and existing proxy transport only in private process environment; never serialize their values.
for k in ['RJMODEL_API_KEY','HTTP_PROXY','HTTPS_PROXY','NO_PROXY','ALL_PROXY','http_proxy','https_proxy','no_proxy','all_proxy']:
 if os.environ.get(k):env[k]=os.environ[k]
cmd=[node,'scripts/run-tests.mjs','src/main/core/bots/dev32-a-native-profile-live.private.test.ts','--maxWorkers=1','--reporter=verbose','--reporter=json','--outputFile='+str(D/'actual-probe-vitest.json')]
(D/'actual-command-redacted.json').write_text(json.dumps({'cmd':cmd,'cwd':str(S),'envNames':sorted(env),'credentialAndProxyValuesRecorded':False,'fixtureSHA':sha(D/'native-profile-live.private.test.ts'),'sourceOverlaySHA':sha(D/'source-overlay.json'),'shortTmp':str(short),'timeoutMs':840000},indent=2)+'\n')
# Raw driver stdout is not displayed or forwarded, even in case of test error.
with (D/'actual-probe.log').open('wb') as f:
 r=subprocess.run(cmd,cwd=S,env=env,stdout=f,stderr=subprocess.STDOUT,timeout=840)
(D/'actual-probe.exit').write_text(str(r.returncode)+'\n')
res={'exit':r.returncode,'logSHA':sha(D/'actual-probe.log'),'shortTmp':str(short),'processFinished':True}
for n,k in [('observation.json','observationSHA'),('actual-probe-vitest.json','vitestSHA')]:
 if (D/n).is_file():res[k]=sha(D/n)
try:short.rmdir();res['shortTmpRemoved']=True
except OSError:res['shortTmpRemoved']=False
(D/'actual-execution.json').write_text(json.dumps(res,indent=2)+'\n');print(res,flush=True)
sys.exit(r.returncode)
