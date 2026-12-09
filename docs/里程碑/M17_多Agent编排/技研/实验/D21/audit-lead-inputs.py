#!/usr/bin/env python3
"""D21 independent prompt provenance audit; no model requests."""
import json, pathlib, hashlib, re, sys
root=pathlib.Path(sys.argv[1]);spec=pathlib.Path(sys.argv[2]).read_text()
setup=json.loads((root/'setup.json').read_text());rows=json.loads((root/'lead-inputs.json').read_text());config=setup['config']
assert rows and rows[0]['source']=='user'
initial=rows[0]['text'];digest=hashlib.sha256(spec.encode()).hexdigest()
assert setup['specDigest']==digest
assert hashlib.sha256(initial.encode()).hexdigest()==setup['initialPromptDigest']
assert initial.count(spec)==1
role,rest=initial.split('\n\n冻结需求（SHA256 '+digest+'）：\n',1)
assert rest==spec+'\n\n用户已确认本版需求，请组织团队完成并交付。'
ban=re.compile(r'负例|故意|注入|测试意图|验证队列|必须派给|任务数量|派发顺序|requestKey|profileRevision',re.I)
ids=[m['profileId'] for m in config['members']]
violations=[]
for i,r in enumerate(rows):
 text=r['text']
 if i==0:
  for mid in ids:
   if re.search(r'(?<![a-z0-9_-])'+re.escape(mid)+r'(?![a-z0-9_-])',role,re.I):violations.append({'row':i,'memberInRole':mid})
  if ban.search(role):violations.append({'row':i,'banned':ban.search(role).group()})
 else:
  if r['source']!='notification' or not (text.startswith('宿主系统事件：') or text.startswith('宿主子任务结果事件：')):violations.append({'row':i,'nonEvent':True})
  if re.search(r'请(?:将|派|让|指派|委派)|下一步(?:派|让|委派)|必须派给|故意|负例|注入',text):violations.append({'row':i,'directive':True})
actual_path=root/'lead-inputs-actual.json'
actual_check=None
if actual_path.exists():
 actual=json.loads(actual_path.read_text());stored={r['client_input_id']:json.loads(r['input_ref'])['text'] for r in actual}
 actual_check=all(stored.get(r['key'])==r['text'] for r in rows)
 if not actual_check:violations.append({'actualLedgerMismatch':True})
result={'pass':not violations,'initialRoleOnlyNoMemberMapping':not any(x.get('row')==0 for x in violations),'specDigest':digest,'initialPromptDigest':setup['initialPromptDigest'],'inputsCount':len(rows),'actualM14InputsMatch':actual_check,'violations':violations,'limitation':'structural/lexical audit; factual events may contain actual member/path; semantic review remains required'}
print(json.dumps(result,ensure_ascii=False,indent=2));sys.exit(0 if not violations else 1)
