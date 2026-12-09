from pathlib import Path
from contextlib import closing
import hashlib,json,os,stat,sqlite3,sys
root=Path(__file__).resolve().parent.parent
meta=json.loads((root/'evidence/integrated-app-precondition.json').read_text())
audit=json.loads((root/'evidence/immutable-integration-ready.json').read_text())
home=Path(meta['home']);data=Path(meta['privateData']);assert root==Path('/private/tmp/willyou-a082-integrated-dev72-w5crbG')
assert home==root/'home' and data==root/'userData' and home.resolve()==home and data.resolve()==data
repo=Path(meta['actualGit'][0]['workspace']['repo_root']);wt=[Path(x['workspace']['path']) for x in meta['actualGit']]
assert repo==data/'project-P1' and all(home in q.parents and q.resolve()==q for q in wt) and len(wt)==3 and len(set(wt))==3
def sha(v):return hashlib.sha256(v).hexdigest()
def digest(v):return sha(json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode())
def item(path):
 s=path.lstat()
 assert not path.is_symlink()
 out={'mode':oct(stat.S_IMODE(s.st_mode)),'dev':s.st_dev,'ino':s.st_ino}
 if path.is_file():out.update(kind='file',bytes=s.st_size,sha256=sha(path.read_bytes()))
 else:assert path.is_dir();out['kind']='directory'
 return out
def scan(path):
 assert path.resolve()==path
 result={str(path.relative_to(root)):item(path)}
 for current,dirs,files in os.walk(path,followlinks=False):
  current=Path(current)
  for name in sorted(dirs+files):
   x=current/name;result[str(x.relative_to(root))]=item(x)
 return result
raw={}
for path in [repo,*wt]:raw.update(scan(path))
# Physical Git worktree root and files are exact only, no arbitrary HOME read.
expected={}
for side in ('one','two','integrate'):
 record=next(x for x in meta['actualGit'] if x['key']==side);p=Path(record['workspace']['path'])
 files={x.name for x in p.iterdir()};names={'.git','base.txt','local.txt'} if side=='one' else {'.git','base.txt','service.txt'} if side=='two' else {'.git','base.txt','local.txt','service.txt','integration.txt'}
 assert files==names,(side,files,names)
 for q in p.iterdir():assert q.is_file() and not q.is_symlink()
 gdir=Path(next(x for x in audit['realGitObjects'] if x['node']==side)['gitDir']);pointer=(p/'.git').read_text().strip()
 assert pointer=='gitdir: '+str(gdir) and repo in gdir.parents
 expected[str(p.relative_to(home))]=sorted(names)
report={'physicalFiles':raw,'protectedGitPhysicalSha256':digest(raw),'registeredHOMEAllowlist':expected,'repo':str(repo),'repositoryNoRemote':True,'scope':'Only exact produced physical Git workspace files/metadata; no daily roots, no credentials, no Git writes or new network requests.'}
if len(sys.argv)==2 and sys.argv[1]=='--initial':
  # Before App: all HOME paths are exactly registered worktree files and
  # their parents (plus HOME itself), so no hidden auth/config material.
  allhome=scan(home)
  wanted={str(home.relative_to(root))}
  for path in wt:
   for direct in [path,*path.iterdir()]:
    x=direct
    while x==home or home in x.parents:
     wanted.add(str(x.relative_to(root)))
     if x==home:break
     x=x.parent
  assert set(allhome)==wanted,(set(allhome)-wanted,wanted-set(allhome))
  cfg=(repo/'.git/config').read_text()
  assert not any(x in cfg.lower() for x in ('[remote','[credential','[http','oauth','token','password','ssh://','https://'))
  assert all(x['provider_id'] is None and x['models']=='[]' and x['default_model'] is None for x in audit['runConfigsBefore'])
  assert audit['counts']['ai_providers']==audit['counts']['app_secrets']==audit['counts']['application_connections']==0
  report['initialFullHOMEPathAllowlist']=allhome;report['noCredentialHOMEOrGitOrDB']=True
  out=root/'evidence/git-physical-baseline.json';out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
  print(json.dumps({'hash':report['protectedGitPhysicalSha256'],'homePaths':len(allhome),'physicalObjects':len(raw),'noCredentialHOMEOrGitOrDB':True}))
elif len(sys.argv)==2 and sys.argv[1]=='--snapshot':
  print(json.dumps({'hash':report['protectedGitPhysicalSha256'],'physicalObjects':len(raw),'allowlist':expected}))
else:raise SystemExit('only --initial or --snapshot; no write except initial private evidence')
