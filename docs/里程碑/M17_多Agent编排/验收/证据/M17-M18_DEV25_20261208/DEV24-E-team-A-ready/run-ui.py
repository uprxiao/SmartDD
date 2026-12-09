from pathlib import Path
import hashlib,json,subprocess,tempfile,os,sys
D=Path(__file__).resolve().parent;R=D.parent
assert D.name=='DEV24-E-team-A-ready'
assert os.environ.get('TEAM_UI_APPROVED')=='1','Shared test UI not explicitly authorized for this invocation'
mode=sys.argv[1];assert mode in ['first','second']
receipt=sys.argv[2];assert receipt in ['package.json','package-final.json']
out=D/(mode+'-ui');assert not out.exists()
node='/Users/liubu/.local/bin/node';assert Path(node).is_file()
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
pkg=json.loads((D/receipt).read_text());assert pkg['sourceName'] in ['DEV24-source','DEV25-source']
source=R/pkg['sourceName'];phase='base' if mode=='first' else 'after-edit'
stage=json.loads((D/(phase+'-execution.json')).read_text());assert stage['exit']==0
assert stage['dataResultSHA']==sha(D/('fixture-'+phase+'.json'))
for command in [[node,'--check',str(D/'driver.mjs')],[node,str(source/'scripts/lib/check-cdp-expressions.mjs'),str(D/'driver.mjs')]]:
 checked=subprocess.run(command,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,check=True);print(checked.stdout,end='')
short=Path(tempfile.mkdtemp(prefix='wy24-te-ui-',dir='/private/tmp'));(D/(mode+'-short-tmp.txt')).write_text(str(short)+'\n')
env={'PATH':'/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(D/'ui-runner-home'),'TMPDIR':str(short)+'/', 'XDG_CONFIG_HOME':str(D/'ui-runner-config'),'XDG_DATA_HOME':str(D/'ui-runner-home/data'),'XDG_CACHE_HOME':str(D/'ui-runner-cache'),'SMARTDD_CLI_HOME':str(D/'ui-runner-home'),'ZDOTDIR':str(D/'ui-runner-home'),'CODEX_HOME':str(D/'ui-runner-home/.codex'),'CLAUDE_CONFIG_DIR':str(D/'ui-runner-home/.claude'),'TEAM_UI_APPROVED':'1','CI':'1','DISABLE_AUTOUPDATER':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'127.0.0.1,localhost'}
cmd=[node,str(D/'driver.mjs'),out.name,receipt,mode]
(D/(mode+'-ui-command.json')).write_text(json.dumps({'cwd':str(D),'environment':env,'cmd':cmd,'driverSHA':sha(D/'driver.mjs'),'packageReceiptSHA':sha(D/receipt)},indent=2)+'\n')
try:
 with (D/(mode+'-launch.log')).open('w') as f:
  # Driver itself owns exact bound ChildProcess, normal exit, and bounded waits.
  r=subprocess.run(cmd,cwd=D,env=env,stdout=f,stderr=subprocess.STDOUT,timeout=900)
finally:
 pass
o={'exit':r.returncode,'driverSHA':sha(D/'driver.mjs'),'logSHA':sha(D/(mode+'-launch.log')),'shortTmp':str(short)}
if (out/'result.json').is_file():o['resultSHA']=sha(out/'result.json')
try:short.rmdir();o['shortTmpRemoved']=True
except OSError:o['shortTmpRemoved']=False
(D/(mode+'-ui-exit.json')).write_text(json.dumps(o,indent=2)+'\n');print(o,flush=True)
sys.exit(r.returncode)
