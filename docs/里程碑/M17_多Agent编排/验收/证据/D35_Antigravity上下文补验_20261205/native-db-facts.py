#!/usr/bin/env python3
"""Read only isolated D35 native conversation DB; export structural evidence, not payload/summary/hidden thoughts."""
from pathlib import Path
import sqlite3,hashlib,json,re,sys
root=Path(__file__).resolve().parent
def sha(b):return hashlib.sha256(b).hexdigest()
for name in sys.argv[1:]:
 assert re.fullmatch(r'[a-z0-9-]+',name)
 run=root/name;out=run/'evidence';summary=json.loads((out/'summary.json').read_text())
 sid=summary.get('session')
 assert sid and re.fullmatch('[a-zA-Z0-9_-]{8,80}',sid)
 p=run/'home/.gemini/antigravity-acp/conversations'/(sid+'.db')
 assert p.resolve().is_relative_to(run.resolve()) and p.is_file()
 c=sqlite3.connect(f'file:{p}?mode=ro',uri=True)
 facts=[]
 for i,typ,status,b,meta in c.execute('SELECT idx,step_type,status,step_payload,metadata FROM steps ORDER BY idx'):
  payload=b or b'';metadata=meta or b''
  low=payload.lower()
  terms={label:bool(needle in low) for label,needle in [('compact',b'compact'),('compaction',b'compaction'),('summary',b'summary'),('checkpoint',b'checkpoint'),('warmupMarker',b'd35-warm-'),('assessmentMarker',b'd35-assess-')]}
  # Specific known synthetic user prompts and roles only as booleans, not other native content.
  facts.append({'index':i,'stepType':typ,'status':status,'payloadBytes':len(payload),'payloadSha256':sha(payload),'metadataSha256':sha(metadata),'syntheticOrCheckpointMarkers':terms})
 c.close()
 result={'nativeSession':sid,'dbSha256':sha(p.read_bytes()),'scope':'actual isolated native DB structure after process exit; numeric native step type and booleans only, no raw payload; use with ACP/wire receipts','steps':facts}
 (out/'native-db-facts.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
 print(name,[(x['index'],x['stepType'],x['status'],x['syntheticOrCheckpointMarkers']['compact']) for x in facts])
