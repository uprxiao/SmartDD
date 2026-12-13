#!/usr/bin/env python3
"""Local filesystem projection of two legitimate distinct Git tree entries."""
from pathlib import Path
import hashlib
import importlib.util
import json
import subprocess

ROOT=Path(__file__).resolve(strict=True).parent
spec=importlib.util.spec_from_file_location('a041_local_fixture',ROOT/'prepare.py')
assert spec and spec.loader
f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)
box=ROOT/'case-alias'
box.mkdir(mode=0o700)
repo=box/'repo';repo.mkdir(mode=0o700)
snapshot=box/'physical';snapshot.mkdir(mode=0o700)
assert repo.is_relative_to('/private/tmp')
f.git(repo,'init','--initial-branch=main')
base=[f.GIT,'-c','core.hooksPath=/dev/null','-c','protocol.allow=never']

def with_input(args,content):
    return subprocess.run([*base,*args],cwd=repo,env=f.FIXED_ENV,input=content,capture_output=True,check=True,timeout=3).stdout.decode().strip()

files={'Case.mjs':b'export const marker = 1;\n','case.mjs':b'export const marker = 2;\n'}
objects={name:with_input(['hash-object','-w','--stdin'], bytes_) for name,bytes_ in files.items()}
listing=''.join('100644 blob '+oid+'\t'+name+'\n' for name,oid in objects.items())
tree=with_input(['mktree'],listing.encode()); commit=with_input(['commit-tree',tree],b'A041 exact case path sample\n')
raw=f.git(repo,'ls-tree','-r',commit).decode();assert all(name in raw for name in objects)
observed={}
for name,data in files.items():
    path=snapshot/name
    try:
        with path.open('xb') as fd:fd.write(data)
    except FileExistsError:
        observed[name]='refused-existing-physical-name'
    else:
        observed[name]='created'
physical={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in snapshot.iterdir()}
assert physical['Case.mjs']==hashlib.sha256(files['Case.mjs']).hexdigest()
report={'commit':commit,'gitTree':tree,'literalGitEntries':raw,'sharedNameCurrentVolume':observed.get('case.mjs')=='refused-existing-physical-name',
        'physicalCreation':observed,'physicalBytes':physical,'firstFileUnchanged':True,
        'scope':'detached direct object output primitive; this is not a clean author worktree nor production authorization'}
(box/'result.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
