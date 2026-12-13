from pathlib import Path
import hashlib,datetime,json,subprocess,sys,os,re
base=Path(__file__).resolve().parent
assert base==Path('/private/tmp/willyou-received-base.lip34_rv')
record=Path('/private/tmp/willyou-ordered-source-retest.f8ducfuk/evidence')
read=lambda name:json.loads((record/(name+'.json')).read_text())
snap=sys.argv[2];assert re.fullmatch(r'transaction-[0-9]+',snap);s=json.loads((base/(snap+'.json')).read_text())
owner=read('owned-app-result');fixture=owner['fixtureTree']
assert owner['owned']['identity']==dict(schema=1,state='running',pid=14357,startedAt='darwin-proc-v1:1797111893:784065')
main=Path('/private/tmp/willyou-ordered-source-retest.f8ducfuk/formal-project')
allowed=Path('/private/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home/.willyou/worktrees/i337-d98981')
assert str(main)==fixture['gitTop'] and main.resolve()==main and allowed.resolve()==allowed
def git(p,*args):
 assert p==main or p.parent==allowed
 return subprocess.check_output(['/usr/bin/git','--no-optional-locks','-C',str(p),'-c','core.fsmonitor=false','-c','core.hooksPath=/dev/null',*args],env={'HOME':str(base),'PATH':'/usr/bin:/bin','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_TERMINAL_PROMPT':'0','GIT_NO_LAZY_FETCH':'1','GIT_NO_REPLACE_OBJECTS':'1','GIT_ALLOW_PROTOCOL':''},timeout=5).decode().strip()
assert git(main,'rev-parse','HEAD')==fixture['head']=='4d8261a773d04276830efdc0caf7762daf40e5a5'
assert git(main,'status','--porcelain')==fixture['status']
for name,x in fixture['files'].items():
 assert name in ('state.mjs','verify.mjs','user-notes.txt','untracked-user.txt')
 assert hashlib.sha256((main/name).read_bytes()).hexdigest()==x['disk']
 if x.get('index'):assert git(main,'rev-parse',':'+name)==x['index']
mode=sys.argv[1];assert mode in ('author-start','author-finished','first','second-claim','second-written','second')
expected=['first'] if mode in ('author-start','author-finished') else ['first','integrate-first']
if mode not in ('first','author-start','author-finished'):expected+=['second']
if mode=='second':expected+=['integrate-second']
results={}
for name in expected:
 row,=[x for x in s['attempts'] if x['node_key']==name]
 d=Path(row['path'])
 assert d.parent==allowed and d.name==row['branch'] and re.fullmatch(r'[A-Za-z0-9_-]+',d.name) and d.resolve()==d and d.stat().st_mode & 0o777==0o700
 assert row['workspace_state']=='ready' and row['repo_root']==str(main)
 assert git(d,'symbolic-ref','--short','HEAD')==d.name
 root=git(d,'rev-parse','--path-format=absolute','--git-common-dir')
 wd=git(d,'rev-parse','--absolute-git-dir')
 assert root==str(main/'.git') and Path(wd).parent==main/'.git/worktrees'
 head=git(d,'rev-parse','HEAD');baseline=row['base_commit']
 assert git(d,'merge-base',baseline,head)==baseline
 if name=='second':assert baseline==results['first']['head']!=fixture['head']
 if name in ('first','integrate-first'):assert baseline==fixture['head']
 change=git(d,'diff','--name-only','--no-ext-diff','--no-textconv',baseline,head).splitlines()
 if mode=='author-start':assert change in ([],['state.mjs'])
 elif mode=='second-claim' and name=='second':assert change in ([],['state.mjs'])
 else:assert change==['state.mjs']
 if name.startswith('integrate-'):
  evt,=[x for x in s['journal'] if x['kind']=='git-integration-applied' and x['causation_id']==row['id']]
  actual=evt['payload']['observation']
  assert evt['authority']=='host' and actual['after']==head==evt['payload']['candidate']['commitSha']==results[name[10:]]['head']
  assert actual['before']==baseline and actual['checkout']['path']==str(d) and int(actual['checkout']['inode'])==d.stat().st_ino
  assert row['workspace_id']==evt['payload']['candidate']['workspaceId']
 elif mode!='author-start' and (name!='second' or mode!='second-claim'):
  v,=[x for x in s['versions'] if x['node_key']==name and x['id']==x['current_version_id']]
  assert v['git']['commitSha']==head and v['git']['baseCommit']==baseline
 results[name]=dict(base=baseline,head=head,change=change,branch=d.name,path=str(d),metadata=wd,common=root,baseState=git(d,'show',baseline+':state.mjs'),mode=oct(d.stat().st_mode&0o777),treeState=git(d,'show',head+':state.mjs'))
for k in ('path','metadata','branch'):assert len({x[k] for x in results.values()})==len(expected)
result=dict(main=fixture,mainMatches=True,trees=results,when=datetime.datetime.now(datetime.timezone.utc).isoformat(),effective=mode)
with (base/('physical-'+mode+'.json')).open('x') as f:json.dump(result,f,ensure_ascii=False,indent=2);f.write('\n')
print([(k,x['head'][:8],x['change']) for k,x in results.items()])
