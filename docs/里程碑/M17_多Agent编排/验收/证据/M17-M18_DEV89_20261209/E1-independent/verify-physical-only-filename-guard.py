#!/usr/bin/env python3
"""Separate exact prelisted synthetic file-only audit. No database/sidecar access."""
import json,pathlib,hashlib
D=pathlib.Path('/private/tmp/willyou-a051-dev87-E.xXvqmx');U=D/'userData';A=pathlib.Path(__file__).resolve().parent
j=lambda p:json.loads(p.read_text())
def dig(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
s=j(D/'evidence/actual-seed.json');c=j(D/'evidence/independent-closed-E-seed.json')
assert len(c['originalUserDataFiles'])==138
assert dig(D/'evidence/actual-seed.json')=='6988b675ab7c5e27eb55cea5e9e538e0bf8cc8c9e59229156817c80baef1badc'
assert dig(D/'evidence/independent-closed-E-seed.json')=='8f5be17d7d63c36577d54678ddf209bf161ec19f1dca14f52b3e0a408cbd8433'
def fact(p):
 assert p.resolve()==p and p.is_file() and p.stat().st_nlink==1 and D in p.parents
 # Only exact active original DB and its sidecars are excluded; prior prelisted synthetic backup files are hashed as bytes, never opened as SQLite.
 assert p not in {U/f'smartdd.db{x}' for x in ('','-wal','-shm','-journal')}
 st=p.stat();return {'sha256':dig(p),'dev':str(st.st_dev),'ino':str(st.st_ino),'bytes':st.st_size}
own=[]
for f in s['files']:
 p=pathlib.Path(f['path']);x=fact(p);assert str(p).startswith(str(D/'ordinary')+'/')
 own.append({'file':str(p.relative_to(D)),'originalSHA256':f['sha256'],'actual':x,'unchanged':x['sha256']==f['sha256'] and (x['dev'],x['ino'],x['bytes'])==(f['physical']['dev'],f['physical']['ino'],int(f['physical']['bytes']))})
f=s['independent']['originalFile'];p=pathlib.Path(f['path']);x=fact(p);assert p.parent==D/'independent'
own.append({'file':str(p.relative_to(D)),'originalSHA256':f['sha'],'actual':x,'unchanged':x['sha256']==f['sha'] and (x['dev'],x['ino'],x['bytes'])==(f['physical']['dev'],f['physical']['ino'],int(f['physical']['bytes']))})
allFiles=[]
for f in c['originalUserDataFiles']:
 p=U/f['path'];assert U in p.resolve().parents
 x=fact(p);allFiles.append({'file':f['path'],'unchanged':x=={k:f[k] for k in ('sha256','dev','ino','bytes')}})
p=A/'failed-E1-independent-fileonly.json';assert not p.exists();o={'scope':'only prelisted original synthetic files; no SQLite, no sidecar or process operation','originalRoot':str(D),'ownFiles':own,'all138OriginalDataFiles':len(allFiles),'changedOriginalDataFiles':[f for f in allFiles if not f['unchanged']],'prelistedFilesPreserved':all(f['unchanged'] for f in own+allFiles),'realAppEComplete':False}
p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n');print(str(p),dig(p),o['prelistedFilesPreserved'])
