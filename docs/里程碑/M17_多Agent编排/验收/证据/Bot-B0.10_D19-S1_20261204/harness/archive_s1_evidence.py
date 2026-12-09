"""Archive S1 deltas against immutable D19 first-batch evidence, preserving native
redacted receipts and exact source snapshots. No runtime profiles or DBs."""
from pathlib import Path
import os,sys,json,hashlib,gzip,base64,re,urllib.parse
ROOT=Path(__file__).resolve().parents[1];DEST=Path(sys.argv[1]).resolve();BASE=Path(sys.argv[2]).resolve()
assert DEST.name=='Bot-B0.10_D19-S1_20261204' and BASE.name=='Bot-B0.10_D19_20261204' and not DEST.exists()
def digest(b):return hashlib.sha256(b).hexdigest()
replay={
 'evidence/spec-v1.json','evidence/team-config.json','evidence/lead-plan-current.json','evidence/experiment.json',
 'evidence/artifacts/arch-composed-v2.json','evidence/artifacts/flash-implementation-v4.json','evidence/artifacts/tester-plan-v1.json',
 'evidence/artifacts/37-spec-b.json','evidence/artifacts/codex-implementation-v1.json','evidence/artifacts/codex-implementation-v2.json'
}
all_files=[];sources=[];inherited=[]
for n in ('evidence','harness','source-versions','qa/team-tests'):
 for p in (ROOT/n).rglob('*'):
  if not p.is_file() or p.is_symlink() or '__pycache__' in p.parts or p.suffix in ('.pyc','.sqlite','.sqlite3','.db','.wal','.shm'):continue
  if n=='qa/team-tests' and p.suffix not in ('.py','.json','.md','.txt'):continue
  rel=p.relative_to(ROOT);raw=p.read_bytes();bp=BASE/rel;gz=bp.with_name(bp.name+'.gz')
  identical=(bp.is_file() and bp.read_bytes()==raw) or (gz.is_file() and p.name=='native-redacted.json' and gzip.decompress(gz.read_bytes())==raw)
  if identical and str(rel) not in replay and n not in ('harness','qa/team-tests'):
   inherited.append({'path':str(rel),'sha256':digest(raw)});continue
  sources.append((p,rel))
secrets=set()
for k,v in os.environ.items():
 if len(v)>=12 and re.search(r'(?i)(api[_-]?key|auth[_-]?token|access[_-]?token|refresh[_-]?token|secret|password|private[_-]?key|(?:^|_)token(?:_|$))',k):
  if not v.startswith(('http://','https://','/','{')):secrets.add(v)
 if ('PROXY' in k.upper() or 'URL' in k.upper()) and '://' in v and '@' in v:
  try:
   q=urllib.parse.urlsplit(v)
   if q.password and len(q.password)>=8:secrets.add(urllib.parse.unquote(q.password))
  except ValueError:pass
variants=set()
for v in secrets:
 for s in (v,json.dumps(v,ensure_ascii=True)[1:-1],json.dumps(v,ensure_ascii=False)[1:-1],urllib.parse.quote(v,safe=''),base64.b64encode(v.encode()).decode(),base64.urlsafe_b64encode(v.encode()).decode()):
  if len(s)>=8:variants.add(s.encode())
hits=[]
for p,rel in sources:
 raw=p.read_bytes()
 if any(v in raw for v in variants):hits.append(str(rel))
assert not hits,'credential match paths only: '+repr(hits)
DEST.mkdir(parents=True);compressed=[];count=0
for p,rel in sorted(sources,key=lambda x:str(x[1])):
 dest=DEST/rel;dest.parent.mkdir(parents=True,exist_ok=True);raw=p.read_bytes()
 if p.name=='native-redacted.json' and len(raw)>750000:
  z=gzip.compress(raw,mtime=0,compresslevel=9);dest=dest.with_name(dest.name+'.gz');dest.write_bytes(z);assert gzip.decompress(dest.read_bytes())==raw
  compressed.append({'sourceRelative':str(rel),'archiveRelative':str(dest.relative_to(DEST)),'originalBytes':len(raw),'originalSHA256':digest(raw),'compressedSHA256':digest(z)})
 else:
  dest.write_bytes(raw);assert dest.read_bytes()==raw;count+=1
(DEST/'.gitattributes').write_text('# Immutable S1 synthetic and redacted research evidence, preserve exact bytes.\n** -text -whitespace\n')
(DEST/'archive-verification.json').write_text(json.dumps({'exactUncompressedFiles':count,'compressed':compressed,'copiedSourceFiles':len(sources),'inheritedFirstBatchUnchanged':len(inherited),'priorArchive':'../Bot-B0.10_D19_20261204','candidateCredentialValuesChecked':len(secrets),'encodedVariantsChecked':len(variants),'matches':0,'excluded':'runtime, raw DBs, bytecode; only original test source under qa/team-tests; earlier identical evidence inherited', 'firstBatchArchiveRetained':True},ensure_ascii=False,indent=2,sort_keys=True)+'\n')
(DEST/'inherited-first-batch-index.json').write_text(json.dumps(inherited,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
print('archive',len(sources),'compressed',len(compressed),'inherited',len(inherited),'credential scan matches 0')
