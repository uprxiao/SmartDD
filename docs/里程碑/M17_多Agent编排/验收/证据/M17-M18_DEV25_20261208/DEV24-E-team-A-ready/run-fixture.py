from pathlib import Path
import hashlib,json,subprocess,shutil,tempfile,os,sys
D=Path(__file__).resolve().parent;R=D.parent;S=D/'fixture-source';phase=sys.argv[1];assert phase in ['base','after-edit']
node='/Users/liubu/.local/bin/node';assert Path(node).is_file();sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert not (D/(phase+'.exit')).exists()
if phase=='after-edit':
 assert (D/'fixture-base.json').is_file() and (D/'first-ui/result.json').is_file()
 b=json.loads((D/'fixture-base.json').read_text());r=json.loads((D/'first-ui/result.json').read_text());assert r.get('samePhysicalDB') and r.get('actualEditedA')
 assert any(s.get('id')=='B016-E-edit-A' and s.get('state')=='observed-pass' for s in r['steps'])
 assert all(e.get('exit',{}).get('code')==0 and e['exit'].get('signal') is None for e in r['exits']) and r['exits']
 assert r['actualEditedA']['instanceId']==b['memberIds']['A'] and r['actualEditedA']['sop']==b['newSOP'] and r['actualEditedA']['model']==b['newModel']
 for a in r['launches']:
  pid=a['info']['pid'];k=subprocess.run(['/bin/ps','-p',str(pid),'-o','pid='],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
  assert k.returncode==1 and not k.stdout.strip(),'Own preceding App must be fully exited'

short=Path(tempfile.mkdtemp(prefix='wy24-te-f-',dir='/private/tmp'))
helper=R/'DEV24-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity';assert sha(helper)=='5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080'
env={'PATH':'/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(D/'fixture-home'),'TMPDIR':str(short)+'/', 'XDG_CONFIG_HOME':str(D/'fixture-config'),'XDG_DATA_HOME':str(D/'fixture-home/data'),'XDG_CACHE_HOME':str(D/'fixture-cache'),'WILLYOU_TEST_CACHE_DIR':str(D/'fixture-cache'),'SMARTDD_USER_DATA':str(D/'userData'),'SMARTDD_CLI_HOME':str(D/'fixture-home'),'ZDOTDIR':str(D/'fixture-home'),'CODEX_HOME':str(D/'fixture-home/.codex'),'CLAUDE_CONFIG_DIR':str(D/'fixture-home/.claude'),'WY_TEAM_A_ROOT':str(D),'WY_TEAM_A_HELPER':str(helper),'WY_TEAM_A_PHASE':phase,'CI':'1','DISABLE_AUTOUPDATER':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'127.0.0.1,localhost'}
cmd=[node,'scripts/run-tests.mjs','src/main/core/bots/dev24-team-a-precondition.test.ts','--maxWorkers=1','--reporter=verbose','--reporter=json','--outputFile='+str(D/(phase+'-vitest.json'))]
(D/(phase+'-command.json')).write_text(json.dumps({'cwd':str(S),'environment':env,'cmd':cmd},indent=2)+'\n')
with (D/(phase+'.log')).open('w') as f:p=subprocess.run(cmd,cwd=S,env=env,stdout=f,stderr=subprocess.STDOUT,timeout=140)
(D/(phase+'.exit')).write_text(str(p.returncode)+'\n');r={'exit':p.returncode,'fixtureLogSHA':sha(D/(phase+'.log')),'helperSHA':sha(helper),'fixtureSourceSHA':sha(D/'fixture.test.ts'),'shortTmp':str(short)}
for n,k in [('fixture-'+phase+'.json','dataResultSHA'),(phase+'-vitest.json','vitestSHA'),('userData/smartdd.db','physicalDatabaseSHA')]:
 if (D/n).is_file():r[k]=sha(D/n)
if (D/'userData/smartdd.db').is_file():
 st=(D/'userData/smartdd.db').stat();r['databaseIdentity']={'device':str(st.st_dev),'inode':str(st.st_ino)}
try: short.rmdir();r['shortTmpRemoved']=True
except OSError:r['shortTmpRemoved']=False
(D/(phase+'-execution.json')).write_text(json.dumps(r,indent=2)+'\n');print(r,flush=True)
sys.exit(p.returncode)
