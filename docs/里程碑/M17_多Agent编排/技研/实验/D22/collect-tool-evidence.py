#!/usr/bin/env python3
"""Allowlisted actual private M14 command/file receipts, offline; no raw DB export."""
import os,sys,json,pathlib,sqlite3,base64,urllib.parse
root=pathlib.Path(sys.argv[1]).resolve(strict=True)
assert str(root).startswith('/private/tmp/willyou-d22-')
secrets=[os.environ[k] for k in ('RJMODEL_API_KEY','DEEPSEEK_API_KEY','GEMINI_API_KEY','OPENAI_API_KEY','ANTHROPIC_AUTH_TOKEN','ANTHROPIC_API_KEY') if len(os.environ.get(k,''))>=8]
secrets+= [v for x in secrets for v in (base64.b64encode(x.encode()).decode(),urllib.parse.quote(x,safe=''))]
def clean(x):
 if isinstance(x,str):
  for s in secrets:x=x.replace(s,'[REDACTED]')
  return x
 if isinstance(x,list):return [clean(y) for y in x]
 if isinstance(x,dict):return {k:clean(y) for k,y in x.items() if k.lower() not in ('env','authorization','token','thinking','reasoning')}
 return x
db=sqlite3.connect('file:'+str(root/'ledger.sqlite')+'?mode=ro',uri=True);db.row_factory=sqlite3.Row
tasks={t['task_id']:json.loads(t['selection_json'])['profileId'] for t in db.execute('SELECT task_id,selection_json FROM agent_tasks')}
roles={m['profileId']:m['role'] for m in json.loads((root/'evidence/setup.json').read_text())['config']['members']}
rows=[]
for raw in db.execute("SELECT item_id,task_id,turn_id,run_id,type,terminal_state,ordinal,payload_ref FROM agent_items WHERE type IN ('command_execution','file_change','file_search') ORDER BY task_id,ordinal"):
 r=dict(raw);member=tasks[r['task_id']]
 if roles.get(member) not in ('author','reviewer'):continue
 p=json.loads(r.pop('payload_ref'));r['member']=member;r['payload']=p;rows.append(clean(r))
print(json.dumps({'rows':rows,'scope':'actual M14 timeline command/file receipts; no reasoning or full private journal; not used as status parser'},ensure_ascii=False,indent=2))
