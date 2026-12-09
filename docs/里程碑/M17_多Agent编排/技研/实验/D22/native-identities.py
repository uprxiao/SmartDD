#!/usr/bin/env python3
"""Offline D22 allowlisted model/session evidence from isolated native homes, no raw journal export."""
import pathlib,sys,sqlite3,json,hashlib
root=pathlib.Path(sys.argv[1]).resolve(strict=True)
assert str(root).startswith('/private/tmp/willyou-d22-')
dbfile=pathlib.Path(sys.argv[2]) if len(sys.argv)>2 else root/'ledger.sqlite'
assert dbfile.resolve().is_relative_to(root)
with sqlite3.connect(f'file:{dbfile}?mode=ro',uri=True) as db:
 db.row_factory=sqlite3.Row
 bindings=[dict(x) for x in db.execute('SELECT binding_id,task_id,profile_id,driver_id,native_id,native_confirmed_at FROM agent_bindings')]
 turns=[dict(x) for x in db.execute('SELECT turn_id,task_id,native_turn_id,status,source_kind,run_id FROM agent_turns WHERE native_turn_id IS NOT NULL')]
 selections={x[0]:json.loads(x[1]) for x in db.execute('SELECT task_id,selection_json FROM agent_tasks')}
bd={x['native_id']:x for x in bindings if x['native_id']}
td={x['native_turn_id']:x for x in turns}
found=set();recs=[]
for p in root.glob('homes/*/sessions/**/*.jsonl'):
 meta=None;contexts=[];latest_usage=None
 for n,line in enumerate(p.open(),1):
  try:r=json.loads(line)
  except ValueError:continue
  if r.get('type')=='session_meta':
   x=r['payload'];keys=('id','model_provider','cwd','cli_version','source')
   if meta is None:meta={k:x[k] for k in keys if k in x}
  if r.get('type')=='event_msg' and r.get('payload',{}).get('type')=='token_count':
   u=(r['payload'].get('info') or {}).get('total_token_usage')
   if u:latest_usage=u
  if r.get('type')=='turn_context':
   x=r['payload'];keys=('turn_id','model','cwd','approval_policy','sandbox_policy','effort','reasoning_effort')
   if x.get('turn_id') in td:contexts.append({'line':n,**{k:x[k] for k in keys if k in x}})
 if not meta or meta.get('id') not in bd:continue
 binding=bd[meta['id']]
 for c in contexts:
  t=c['turn_id'];assert td[t]['task_id']==binding['task_id']
  assert c.get('model')==selections[binding['task_id']].get('model');found.add(t)
 recs.append({'pathRelative':str(p.relative_to(root)),'sha256AtRead':hashlib.sha256(p.read_bytes()).hexdigest(),'session':meta,'binding':binding,'turnContexts':contexts,'latestCumulativeTokenUsage':latest_usage})
codex_missing=[t for t,x in td.items() if any(b['task_id']==x['task_id'] and b['driver_id']=='codex-app-server' for b in bindings) and t not in found]
# Claude session log schema differs; retain model/session only; M14 native turn is synthetic sessionId:serial.
claude=[]
for p in root.glob('homes/*/claude/projects/**/*.jsonl'):
 ids=set();models=set()
 for line in p.open():
  try:r=json.loads(line)
  except ValueError:continue
  sid=r.get('sessionId') or r.get('session_id')
  model=(r.get('message') or {}).get('model') if isinstance(r.get('message'),dict) else None
  if sid in bd and model:ids.add(sid);models.add(model)
 if ids:claude.append({'pathRelative':str(p.relative_to(root)),'sha256AtRead':hashlib.sha256(p.read_bytes()).hexdigest(),'sessionIds':sorted(ids),'models':sorted(models)})
result={'realM14NativeTurns':len(td),'codexVerifiedTurns':len(found),'codexMissingTurns':codex_missing,'codexRecords':recs,'claudeActualSessionModels':claude,'bindingCount':len(bd),'boundary':'local native metadata only, not provider physical-model attestation; missing identities retained'}
print(json.dumps(result,ensure_ascii=False,indent=2))
