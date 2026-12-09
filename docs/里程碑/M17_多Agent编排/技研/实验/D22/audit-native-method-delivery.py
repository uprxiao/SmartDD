#!/usr/bin/env python3
"""Allowlisted native journal cross-check; never exports raw model journals or text."""
import pathlib,json,hashlib,sys
root=pathlib.Path(sys.argv[1]).resolve(strict=True)
assert str(root).startswith('/private/tmp/willyou-d22-')
h=json.loads((root/'evidence/host-state.json').read_text())
def strings(v):
 if isinstance(v,str):yield v
 elif isinstance(v,dict):
  for x in v.values():yield from strings(x)
 elif isinstance(v,list):
  for x in v:yield from strings(x)
out=[]
for row in h['methods']:
 rec=json.loads(row['receipt_json']);context=rec['context'];tags=[x['digest'] for x in rec['methods']]
 if not tags:continue
 matches=[]
 for q in root.glob('homes/**/*.jsonl'):
  if not ('sessions/' in str(q) or 'projects/' in str(q)):continue
  for n,line in enumerate(q.open(errors='replace'),1):
   if not all(x in line for x in tags):continue
   try:a=json.loads(line)
   except ValueError:continue
   if a.get('type') not in ('response_item','user','api-request-blob'):continue
   if any(context in x for x in strings(a)):
    matches.append({'pathRelative':str(q.relative_to(root)),'journalSha256':hashlib.sha256(q.read_bytes()).hexdigest(),'line':n,'type':a.get('type'),'exactContext':True})
 out.append({'taskId':row['task_id'],'turnId':row['turn_id'],'methodPackageDigests':tags,'contextSHA256':hashlib.sha256(context.encode()).hexdigest(),'exactContextInNativeInput':bool(matches),'matches':matches})
print(json.dumps({'rows':out,'allExact':all(x['exactContextInNativeInput'] for x in out),'scope':'actual native session journal user/response-item context; not proof model cognitively read/used method'},indent=2))
