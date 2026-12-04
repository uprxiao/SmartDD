#!/usr/bin/env python3
"""Synthetic local-only verifier algorithm check; never a public provenance result."""
import argparse,importlib.util,json,pathlib,subprocess,tempfile,os,sys
from pathlib import Path
sys.dont_write_bytecode=True
a=argparse.ArgumentParser();a.add_argument('--out',type=Path,required=True);a.add_argument('--verifier',type=Path,required=True);v=a.parse_args()
out=v.out.resolve();assert str(out).startswith('/private/tmp/m17-') and out.exists()
spec=importlib.util.spec_from_file_location('bounded_verifier',v.verifier);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
with tempfile.TemporaryDirectory(prefix='synthetic-verifier-',dir=out) as d:
    base=Path(d);(base/'home'/'config').mkdir(parents=True);(base/'empty-template').mkdir()
    repo=base/'objects.git';local=base/'local';(local/'skills'/'example').mkdir(parents=True)
    env={**m.env(base),'GIT_AUTHOR_NAME':'synthetic','GIT_AUTHOR_EMAIL':'synthetic@example.invalid','GIT_COMMITTER_NAME':'synthetic','GIT_COMMITTER_EMAIL':'synthetic@example.invalid','GIT_AUTHOR_DATE':'2026-01-01T00:00:00Z','GIT_COMMITTER_DATE':'2026-01-01T00:00:00Z'}
    def run(args,inp=None,init=False):
        argv=['/usr/bin/git',*args] if init else ['/usr/bin/git','--git-dir='+str(repo),*args]
        p=subprocess.run(argv,cwd=base,env=env,input=inp,capture_output=True,timeout=5);assert p.returncode==0,p.stderr.decode();return p.stdout.decode().strip()
    run(['init','--bare','--template='+str(base/'empty-template'),str(repo)],init=True)
    skill=b'synthetic file\n';lic=b'synthetic license placeholder (not legal)\n'
    paths={'skills/example/SKILL.md':skill,'LICENSE':lic}
    for p,b in paths.items():(local/p).write_bytes(b)
    oid=lambda b:run(['hash-object','-w','--stdin'],b)
    sk=oid(skill);li=oid(lic)
    pt=run(['mktree'],f'100644 blob {sk}\tSKILL.md\n'.encode())
    ps=run(['mktree'],f'040000 tree {pt}\texample\n'.encode())
    tree=run(['mktree'],f'100644 blob {li}\tLICENSE\n040000 tree {ps}\tskills\n'.encode())
    commit=run(['commit-tree',tree],b'synthetic local verifier check\n')
    plan={'root':local,'packages':{'skills/example':{'name':'example','scope':'selected','files':{'skills/example/SKILL.md':{}}}},'licenses':{'LICENSE':{}}}
    def snapshot():
        return {p:{'scope':'license-or-notice' if p=='LICENSE' else 'selected','package':None if p=='LICENSE' else 'skills/example','localSHA256':m.sha((local/p).read_bytes()),'localGitBlobSHA1':m.objhash((local/p).read_bytes()),'bytes':len((local/p).read_bytes()),'localExecutable':False} for p in paths}
    pr={'publicUrl':'synthetic-local-only-no-network','requestedCommit':commit,'actualCommit':commit,'publicFetchSucceeded':True,'exactCommitVerified':True,'objectFormat':'sha1','treeOid':tree}
    same=m.public_compare('synthetic-same',pr,plan,snapshot(),base,out)
    assert same['allPackageFileSetsMatch'] and same['allKnownBlobIdsMatch'] and same['allKnownActualPublicBytesMatch'];assert same['boundedBlobRead'] is None
    (local/'skills/example/SKILL.md').write_bytes(b'synthetic changed local bytes\n')
    diff=m.public_compare('synthetic-diff',pr,plan,snapshot(),base,out)
    assert diff['allPackageFileSetsMatch'] and not diff['allKnownBlobIdsMatch'] and not diff['allKnownActualPublicBytesMatch'];assert diff['boundedBlobRead'] is None
    synthetic_result={'scope':'Synthetic private local Git verifier algorithm only, never evidence for public PStack/Matt','treeOid':tree,'commitOid':commit,'byteMatchDetected':True,'byteMismatchDetected':True,'networkUsed':False,'allBlobReadsLocal':True}
m.dump(out/'verifier-selfcheck.json',{**synthetic_result,'fixtureRemoved':not base.exists()})
print(json.dumps(synthetic_result))
