from pathlib import Path
from hashlib import sha256
import json,os,subprocess
os.umask(0o077)
root=Path(__file__).resolve().parent
assert str(root)=='/private/tmp/willyou-a73-shared-path.l6ymtr50'
assert not (root/'seeds/repo.json').exists(), 'Test project has already been seeded'
for name in ('formal-project','home','tmp','evidence','seeds','cache'):
 (root/name).mkdir(mode=0o700,exist_ok=True)
repo=root/'formal-project'
(root/'formal-project/state.mjs').write_text('export const state = Object.freeze({ ordered: false, preserved: false });\n')
(root/'formal-project/verify.mjs').write_text("""import {state} from './state.mjs';
const stage=process.argv[2];
if(state.ordered!==true||state.preserved!==(stage==='finished'))process.exit(1);
if(stage!=='initial'&&stage!=='finished')process.exit(2);
console.log(stage);
""")
(root/'formal-project/user-notes.txt').write_text('tracked original local notes\n')
def git(*args):
 env={'PATH':'/usr/bin:/bin','HOME':str(root/'home'),'TMPDIR':str(root/'tmp'),'LANG':'C','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_ALLOW_PROTOCOL':'','GIT_TERMINAL_PROMPT':'0','GIT_AUTHOR_NAME':'UIES218 Synthetic Fixture','GIT_AUTHOR_EMAIL':'uies218@example.invalid','GIT_COMMITTER_NAME':'UIES218 Synthetic Fixture','GIT_COMMITTER_EMAIL':'i290@example.invalid','GIT_AUTHOR_DATE':'2026-12-12T17:19:00Z','GIT_COMMITTER_DATE':'2026-12-12T17:19:00Z'}
 return subprocess.check_output(['/usr/bin/git','--no-optional-locks','-c','core.hooksPath=/dev/null',*args],cwd=repo,env=env,timeout=5,text=True).rstrip('\n')
git('init','--quiet','--template=','--initial-branch=main')
git('add','--','state.mjs','verify.mjs','user-notes.txt')
git('commit','--quiet','-m','New synthetic A73 I290 original dirty shared path')
baseline=git('rev-parse','HEAD')
tracked=repo/'user-notes.txt'
tracked.write_text('synthetic staged user edit; retain verbatim\n')
git('add','--','user-notes.txt')
tracked.write_text('synthetic staged user edit; retain verbatim\nsynthetic unstaged user edit; retain verbatim\n')
(repo/'untracked-user.txt').write_text('synthetic untracked notes; retain verbatim\n')
status=git('status','--porcelain=v1','--untracked-files=all')
assert status=='MM user-notes.txt\n?? untracked-user.txt',repr(status)
records={x:{'disk':sha256((repo/x).read_bytes()).hexdigest(),'index':git('rev-parse',':'+x) if x!='untracked-user.txt' else None} for x in ('state.mjs','verify.mjs','user-notes.txt','untracked-user.txt')}
indexTree=git('write-tree')
indexDigest=sha256((repo/'.git/index').read_bytes()).hexdigest()
indexEntries=git('ls-files','--stage')
(root/'seeds/repo.json').write_text(json.dumps(dict(head=baseline,tree=git('rev-parse','HEAD^{tree}'),indexTree=indexTree,indexDigest=indexDigest,indexEntries=indexEntries,status=status,records=records),indent=2)+'\n')
manifest=Path('/private/tmp/willyou-review-runtime-bundle.g46zw5o3/package-verification.json')
assert sha256(manifest.read_bytes()).hexdigest()=='6fda9af724cfb6143978ce9516816419de337ffa135a63d5d0602db3f75405e0'
pkg=json.loads(manifest.read_bytes())
assert pkg['asarSha256']=='4607e2466f178383c06b4db4f5ccbda9080f1b133f627256b67b8786de34ea00'
receipt=dict(root=str(root),project=str(repo),head=baseline,indexSha256=indexDigest,hasRemote=bool(git('remote')),
             dirtyStatus=status,actualAppOpened=False,listenerOpened=False,credentialRootAccessed=False)
assert not receipt['hasRemote']
(root/'evidence/00-seed.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps(receipt))
