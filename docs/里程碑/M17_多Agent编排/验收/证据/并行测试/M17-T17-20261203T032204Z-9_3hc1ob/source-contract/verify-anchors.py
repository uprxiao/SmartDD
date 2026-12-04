#!/usr/bin/env python3
"""Hash the concrete source line anchors from local audited SKILL.md; do not archive bodies."""
import json,hashlib,sys
from pathlib import Path
c,inventory,matt,pstack,out=map(Path,sys.argv[1:])
contracts=json.loads(c.read_text()); inv=json.loads(inventory.read_text())
rows=[]
for pkg in inv['packages']:
 id=f"{pkg['source']}:{pkg['name']}"; root=matt if pkg['source']=='matt' else pstack
 b=(root/pkg['entry']).read_bytes()
 expect=next(f['sha256'] for f in pkg['files'] if f['path']==pkg['entry'])
 assert hashlib.sha256(b).hexdigest()==expect
 lines=b.splitlines()
 for n in contracts['sourceContract'][id]['anchors']:
  assert 1<=n<=len(lines),(id,n,len(lines))
  assert lines[n-1].strip(),(id,n)
  rows.append({'package':id,'path':pkg['entry'],'line':n,'lineSHA256':hashlib.sha256(lines[n-1]).hexdigest()})
out.write_text(json.dumps({'scope':'local audited bytes targeted manual anchor metadata, no source body copied','count':len(rows),'anchors':rows},ensure_ascii=False,sort_keys=True,indent=2)+'\n')
