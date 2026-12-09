from pathlib import Path
import os, json, hashlib, subprocess, sqlite3
D=Path(__file__).resolve().parent
assert D.name=='DEV21-E-B034-A081-B' and str(D).startswith('/private/tmp/willyou-bot-development.')
p=D/'prepared.json'; sha=lambda b:hashlib.sha256(b).hexdigest(); assert sha(p.read_bytes())=='9064a4c417d477aa5ca14742aa7eedfa72504995d83872654dafafcef1c2f9b1'
f=json.loads(p.read_text()); home=Path(f['home']); tree=Path(f['tree']); data=Path(f['privateData']); assert tree.resolve()==tree and tree.is_relative_to(home/'.willyou/worktrees') and home.is_relative_to(D) and data.is_relative_to(D)
assert not (data/'.database-access.sqlite').exists() and not (D/'ordinary-working-attributes.json').exists()
con=sqlite3.connect('file:'+str(data/'smartdd.db')+'?mode=ro',uri=True); rows=con.execute("select count(*) from capability_runs where state in ('preparing','prepared','active','stopping') or ended_at is null").fetchone(); con.close(); assert rows==(0,)
env={'PATH':'/usr/bin:/bin','HOME':str(home),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_CONFIG_SYSTEM':'/dev/null','GIT_NO_LAZY_FETCH':'1','GIT_TERMINAL_PROMPT':'0','GIT_ALLOW_PROTOCOL':'','GIT_OPTIONAL_LOCKS':'0','LANG':'en_US.UTF-8'}
cmds=[]
def git(*a, raw=False):
    p=subprocess.run(['/usr/bin/git',*a],cwd=tree,env=env,timeout=15,capture_output=True,check=True)
    cmds.append({'args':a,'stderr':p.stderr.decode(errors='replace'),'stdoutBytes':len(p.stdout)})
    return p.stdout if raw else p.stdout.decode().strip()
assert git('remote')=='' and git('status','--porcelain')=='' and git('rev-parse','HEAD')==f['later']
for v in [f['v1'],f['v2']]:assert sha(git('show',v['commit']+':local.txt',raw=True))==v['fileHash']
attrs=tree/'.gitattributes'; assert not attrs.exists(); attrs.write_text('local.txt binary\n'); git('add','--','.gitattributes'); commitOutput=git('commit','-m','ordinary later private user file presentation attributes')
now=git('rev-parse','HEAD'); attr=git('check-attr','binary','diff','--','local.txt'); assert 'binary: set' in attr and 'diff: unset' in attr; assert git('rev-parse','HEAD^')==f['later'] and git('status','--porcelain')==''
for v in [f['v1'],f['v2']]:assert sha(git('show',v['commit']+':local.txt',raw=True))==v['fileHash']
assert sha((tree/'local.txt').read_bytes())==f['fileHashes']['later']; obj={'oldUnsealedHead':f['later'],'newUnsealedHead':now,'tree':str(tree),'file':str(attrs),'bytes':attrs.read_text(),'sha256':sha(attrs.read_bytes()),'actualAttributes':attr,'commitOutput':commitOutput,'sealedV1AndV2Unchanged':True,'commands':cmds,'noAppLaunched':True,'noRemote':True,'boundary':'Additional ordinary user-owned local .gitattributes commit AFTER both sealed artifact receipts. Same original repository/worktree and strict immutable original commit IDs; no production source or DB mutation. Tests DEV22 historical view reads old text using sealed attributes rather than today\'s binary attribute.'}; (D/'ordinary-working-attributes.json').write_text(json.dumps(obj,indent=2)+'\n'); print(now,sha((D/'ordinary-working-attributes.json').read_bytes()))
