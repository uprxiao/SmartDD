#!/usr/bin/env python3
"""Check actual persisted M14 inputs for autonomous D22 planning samples."""
import json,pathlib,hashlib,re,sys
base=pathlib.Path(sys.argv[1]);spec=pathlib.Path(sys.argv[2]).read_text()
digest=hashlib.sha256(spec.encode()).hexdigest()
expected_tail='\n\n冻结需求（SHA256 '+digest+'）：\n'+spec+'\n\n用户已确认本版需求，请组织团队完成并交付。'
rows=[]
for e in sorted(base.glob('sample-*/evidence')):
 setup=json.loads((e/'setup.json').read_text())
 src=json.loads((e/'lead-inputs-actual.json').read_text())
 user=[r for r in src if r['source_kind']=='user']
 first=json.loads(user[0]['input_ref'])['text'] if len(user)==1 else ''
 role=first[:-len(expected_tail)] if first.endswith(expected_tail) else ''
 # Do not search frozen business specification for module names: the role prefix
 # and later host system inputs are independently checked.
 forbidden=re.compile(r'至少\s*[0-9一二三四五六七八九十]+\s*(?:票|项|任务)|接口先行|先做接口|固定分工|dev-[123]|rev-[12]|(?:故意|负例|注入)')
 notifications=[]
 for x in src:
  if x['source_kind']=='user':continue
  t=json.loads(x['input_ref'])['text']
  notifications.append({'turnId':x['turn_id'],'source':x['source_kind'],'textSHA256':hashlib.sha256(t.encode()).hexdigest(),'noPartitionGuidance':bool(not forbidden.search(t))})
 ok=bool(role and '先用 wy_plan 提交计划' in role and not forbidden.search(role) and first==setup['rolePrompt'] and len(user)==1 and all(x['noPartitionGuidance'] for x in notifications))
 rows.append({'sample':e.parent.name,'actualInitialInputMatches':first==setup['rolePrompt'],'frozenSpecSha':digest,'roleNoPartitionGuidance':bool(role and not forbidden.search(role)),'exactPayloadSha256':hashlib.sha256(first.encode()).hexdigest(),'notifications':notifications,'pass':ok})
out={'samples':rows,'pass':len(rows)==5 and all(x['pass'] for x in rows),'boundary':'actual stored M14 input; tool schema PL1-PL6 and optional interface field are explicit plan contract, not role hints'}
print(json.dumps(out,ensure_ascii=False,indent=2))
