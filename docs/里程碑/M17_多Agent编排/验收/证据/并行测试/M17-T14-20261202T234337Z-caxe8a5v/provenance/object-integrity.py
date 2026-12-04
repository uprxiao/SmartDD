#!/usr/bin/env python3
"""Offline read of already-fetched private bare Git objects only; records hashes/counts, never contents."""
import argparse,json,hashlib,subprocess,collections
from pathlib import Path
H=lambda b:hashlib.sha256(b).hexdigest()
def oid(kind,b):return hashlib.sha1(f'{kind} {len(b)}\0'.encode()+b).hexdigest()
a=argparse.ArgumentParser();a.add_argument('--runtime',type=Path,required=True);a.add_argument('--verified',type=Path,required=True);a.add_argument('--out',type=Path,required=True);v=a.parse_args()
runtime=v.runtime.resolve();assert str(runtime).startswith('/private/tmp/m17-')
r=json.loads(v.verified.read_text());out=[]
for x in r['results']:
    name=x['source'];base=runtime/name;repo=base/'objects.git';trace=[]
    env={'PATH':'/usr/bin:/bin','HOME':str(base/'home'),'XDG_CONFIG_HOME':str(base/'home'/'config'),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_ALLOW_PROTOCOL':'','GIT_NO_LAZY_FETCH':'1','GIT_OPTIONAL_LOCKS':'0','LC_ALL':'C'}
    def git(*args):
        argv=['/usr/bin/git','-c','credential.helper=','--git-dir='+str(repo),*args];p=subprocess.run(argv,env=env,cwd=base,capture_output=True,timeout=10)
        trace.append({'argv':argv,'exit':p.returncode,'stdoutBytes':len(p.stdout),'stdoutSHA256':H(p.stdout),'stderr':p.stderr.decode('utf8','replace')});assert p.returncode==0
        return p.stdout
    commit=x['actualCommit'];tree=x['publicTreeOid']
    cb=git('cat-file','commit',commit);tb=git('cat-file','tree',tree)
    assert oid('commit',cb)==commit and oid('tree',tb)==tree and cb.splitlines()[0]==('tree '+tree).encode()
    rows=git('cat-file','--batch-all-objects','--batch-check=%(objectname) %(objecttype)').decode().splitlines()
    types=collections.Counter(line.split()[1] for line in rows);blob_oids={line.split()[0] for line in rows if line.endswith(' blob')}
    expect={f['publicTreeEntry']['oid'] for f in x['files']}
    assert blob_oids==expect, 'unexpected or missing blob objects'
    assert types['commit']==1 and len(expect)==len(x['files'])
    refs=git('for-each-ref','--format=%(refname) %(objectname)');assert not refs.strip()
    actual=git('rev-parse','FETCH_HEAD^{commit}').decode().strip();assert actual==commit
    out.append({'source':name,'canonicalCommitObjectHash':commit,'canonicalRootTreeObjectHash':tree,'commitHeaderBindsTree':True,'objectTypeCounts':dict(types),'onlyExpectedBoundedBlobObjectsPresent':True,'expectedBlobOids':sorted(expect),'noOtherRefsOrTags':True,'exactFetchHead':actual,'localOnly':True,'trace':trace})
v.out.write_text(json.dumps(out,indent=2,sort_keys=True)+'\n')
print(json.dumps([{k:x[k] for k in ('source','objectTypeCounts','commitHeaderBindsTree','onlyExpectedBoundedBlobObjectsPresent','noOtherRefsOrTags')} for x in out]))
