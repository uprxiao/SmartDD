"""Copy only sanitized synthetic experimental evidence and exact source snapshots.
No runtime HOME, databases, provider credentials, live native state, bytecode or raw
credential files. Large repetitive native metadata is losslessly compressed.
"""
from pathlib import Path
import os,sys,json,hashlib,gzip,shutil,base64,re,urllib.parse
ROOT=Path(__file__).resolve().parents[1]
DEST=Path(sys.argv[1]).resolve()
assert DEST.name=='Bot-B0.10_D19_20261204' and not DEST.exists()
sources=[]
for n in ('evidence','harness','source-versions'):
 for p in (ROOT/n).rglob('*'):
  if p.is_file() and not p.is_symlink() and '__pycache__' not in p.parts and p.suffix not in ('.pyc','.sqlite','.sqlite3','.db','.wal','.shm'):
   sources.append((p,p.relative_to(ROOT)))
team=ROOT/'qa/team-tests'
for p in team.rglob('*'):
 if p.is_file() and not p.is_symlink() and '__pycache__' not in p.parts and p.suffix in ('.py','.json','.md','.txt'):sources.append((p,p.relative_to(ROOT)))
# In-memory exact credential and encoded-variant scan; do not emit secret names/values
# or ever write an unredacted value to repository. Relevant existing providers were
# access-authorized only for isolated real model requests.
secrets=set()
for k,v in os.environ.items():
 if len(v)>=12 and re.search(r'(?i)(api[_-]?key|auth[_-]?token|access[_-]?token|refresh[_-]?token|secret|password|private[_-]?key|(?:^|_)token(?:_|$))',k):
  if not v.startswith(('http://','https://','/','{')):secrets.add(v)
 if ('PROXY' in k.upper() or 'URL' in k.upper()) and '://' in v and '@' in v:
  try:
   pr=urllib.parse.urlsplit(v)
   if pr.password and len(pr.password)>=8:secrets.add(urllib.parse.unquote(pr.password))
  except ValueError:pass
variants=set()
for s in secrets:
 for t in (s,json.dumps(s,ensure_ascii=True)[1:-1],json.dumps(s,ensure_ascii=False)[1:-1],urllib.parse.quote(s,safe=''),base64.b64encode(s.encode()).decode(),base64.urlsafe_b64encode(s.encode()).decode()):
  if len(t)>=8:variants.add(t.encode())
hits=[]
for p,rel in sources:
 data=p.read_bytes()
 if any(v in data for v in variants):hits.append(str(rel))
assert not hits, 'credential scan matched (paths only): '+repr(hits)
DEST.mkdir(parents=True,exist_ok=False)
arch=[];copied=0
def sha(b):return hashlib.sha256(b).hexdigest()
for p,rel in sorted(sources,key=lambda x:str(x[1])):
 target=DEST/rel;target.parent.mkdir(parents=True,exist_ok=True);raw=p.read_bytes()
 if p.name=='native-redacted.json' and len(raw)>750000:
  # Large stream token-count telemetry, preserve every exact already-redacted byte.
  compressed=gzip.compress(raw,compresslevel=9,mtime=0)
  gzip_path=target.with_name(target.name+'.gz');gzip_path.write_bytes(compressed)
  assert gzip.decompress(gzip_path.read_bytes())==raw
  arch.append({'sourceRelative':str(rel),'archiveRelative':str(gzip_path.relative_to(DEST)),'originalBytes':len(raw),'originalSHA256':sha(raw),'compressedSHA256':sha(compressed),'compression':'gzip; lossless; no additional omission'})
 else:
  target.write_bytes(raw);assert target.read_bytes()==raw;copied+=1
(DEST/'.gitattributes').write_text('# Immutable D19 synthetic and redacted research evidence; preserve exact bytes.\n** -text -whitespace\n')
result={'source':'isolated candidate experiment','exactUncompressedFiles':copied,'losslessCompressedFiles':arch,'totalSourceFiles':len(sources),'candidateCredentialValuesChecked':len(secrets),'encodedVariantsChecked':len(variants),'matches':0,'scan':'read-only scan before copy; native adapters also performed their original redaction; no values recorded','excluded':'runtime/home, qa raw DBs, other runtime files, bytecode; only qa/team-tests exact test source included'}
(DEST/'archive-verification.json').write_text(json.dumps(result,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
print('safe archive files',len(sources),'compressed',len(arch),'candidate credential values and encoded variants',len(secrets),len(variants),'matches',0)
