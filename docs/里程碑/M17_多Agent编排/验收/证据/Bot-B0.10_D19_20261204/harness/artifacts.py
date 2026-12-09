#!/usr/bin/env python3
"""Immutable proposed source packages, path/ownership checks, exact host materialization."""
import json,sys,re,hashlib,ast,shutil
from pathlib import Path,PurePosixPath
ROOT=Path(__file__).resolve().parents[1]; E=ROOT/'evidence'; PROJ=ROOT/'project'
def h(b):return hashlib.sha256(b).hexdigest()
def dump(p,o):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(o,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def read(p):return json.loads(Path(p).read_text())
def plain_path(p):
 assert isinstance(p,str) and p and not '\\' in p and not '\x00' in p and not p.startswith('/') and all(s not in ('.','..','') for s in p.split('/')) and len(p)<200
 assert re.fullmatch(r'[A-Za-z0-9_.\-/]+',p)
 return PurePosixPath(p)
def allowed_paths(design,owner):
 matches=[x['path'] for x in design['file_contracts'] if x['owner']==owner]
 assert len(matches)==len(set(matches)) and matches
 for p in matches:plain_path(p)
 return set(matches)
def checked_source(doc,expected,source_only=True):
 rows=doc.get('files')
 assert isinstance(rows,list) and rows
 found={};code_size=0
 for row in rows:
  p=row['path'];plain_path(p);text=row['content']
  assert p not in found and p in expected and isinstance(text,str) and text.strip() and '\x00' not in text
  assert len(text.encode())<=180000
  code_size+=len(text.encode());found[p]=text
 assert set(found)==expected,(sorted(expected),sorted(found))
 assert code_size<=300000
 syntax={}
 for p,t in found.items():
  suffix=PurePosixPath(p).suffix.lower()
  if suffix=='.py':
   # Syntax inspection only; executable code is independently reviewed and run in
   # a separate local sandbox without native/user credentials.
   try:ast.parse(t,filename=p);syntax[p]='syntax-ok'
   except SyntaxError as x:syntax[p]='syntax-error: '+str(x)
  elif suffix not in ('.html','.htm','.js','.mjs','.css','.json','.md','.txt','.sql'):
   raise ValueError('unsupported source file type '+p)
 return found,syntax
def materialize_package(doc,expected,destination,complete=False):
 sources,syntax=checked_source(doc,expected)
 d=Path(destination).resolve();assert d.is_relative_to(ROOT) and (d==PROJ or d.is_relative_to(ROOT/'qa') or d.is_relative_to(ROOT/'source-versions'))
 d.mkdir(parents=True,exist_ok=True)
 if complete:assert not any(d.iterdir()),'fresh immutable materialization expected'
 manifest={}
 for rel,txt in sources.items():
  p=d.joinpath(*plain_path(rel).parts)
  assert p.resolve().is_relative_to(d) and not p.is_symlink()
  p.parent.mkdir(parents=True,exist_ok=True);b=txt.encode('utf-8');p.write_bytes(b)
  assert p.read_bytes()==b;manifest[rel]={'bytes':len(b),'sha256':h(b)}
 return {'files':manifest,'syntax':syntax}
def lock_product(design,a,b,out,version_dir):
 expected={x['path'] for x in design['file_contracts']}
 assert allowed_paths(design,'flash').isdisjoint(allowed_paths(design,'codex'))
 srca,_=checked_source(a,allowed_paths(design,'flash'))
 srcb,_=checked_source(b,allowed_paths(design,'codex'))
 joined={'files':[{'path':p,'content':s} for p,s in {**srca,**srcb}.items()]}
 assert expected==set(srca)|set(srcb)
 # A/B proposals don't share writable files; host combines unchanged into a new snapshot.
 d=Path(version_dir);manifest=materialize_package(joined,expected,d,True)
 manifest['sourceVersionDir']=str(d.relative_to(ROOT));manifest['sourceDigest']=h(''.join(p+':'+v['sha256']+'\n' for p,v in sorted(manifest['files'].items())).encode())
 dump(Path(out),manifest)
 return manifest
def extract_test_files(doc,owner,dest):
 # Testing code is a separate artifact, never product source.
 rows=doc.get('test_files',[])
 if not rows:return {}
 allowed=set()
 for r in rows:
  p=r['path'];plain_path(p);assert p.endswith(('.py','.mjs','.js','.json','.md','.txt')) and p not in allowed
  allowed.add(p)
 return materialize_package({'files':rows},allowed,dest,True)
