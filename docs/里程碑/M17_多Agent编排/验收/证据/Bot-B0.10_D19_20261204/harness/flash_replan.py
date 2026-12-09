#!/usr/bin/env python3
"""Distinct reduced Flash source contracts after real budget failure, using lead's actual decision."""
import json,sys,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence';A=E/'artifacts';H=ROOT/'harness'
from host_state import read,freeze_artifact,accept,accept_scoped_replan
from phases import current
from artifacts import allowed_paths,checked_source,materialize_package,extract_test_files
def j(v):return json.dumps(v,ensure_ascii=False,separators=(',',':'))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def prepare_plan(label):
 p=A/'flash-budget-recovery-plan.json';x=freeze_artifact(label,p)
 assert x['decision']=='REPLAN';rows=x['slices'];expected=allowed_paths(read(current('T01')),'flash')
 flat=[f for row in rows for f in row['files']];assert set(flat)==expected and len(flat)==len(set(flat))
 assert all(q['owner']=='flash' for q in rows)
 accept_scoped_replan('T03',label,p);return x
def plan():
 rows=read(A/'flash-budget-recovery-plan.json')['slices']
 if (A/'flash-salvage-decision.json').exists():
  z=read(A/'flash-salvage-decision.json')
  for i,q in enumerate(rows):
   newer=next((x for x in z['next_slices'] if x['id']==q['id']),None)
   if newer:rows[i]={**q,**newer}
 return rows
def prepare(idx,label,previous_labels):
 row=plan()[idx];files=set(row['files']);a=read(current('T01'));allrules=read(E/'spec-v1.json')['business_rules']
 assert len(previous_labels)==idx
 context={'architecture_sha256':sha(current('T01')),'assigned_files':[x for x in a['file_contracts'] if x['path'] in files],'current_public_error_format':a['error_format']}
 chosen=set()
 if any(p in files for p in ('inventory/errors.py','inventory/validation.py','inventory/clock.py','inventory/cli.py','inventory/__init__.py')):
  chosen.update(['R01','R02','R05','R06','R18','R21','R23'])
  context['choices']=a['choices'] if 'inventory/validation.py' in files else [x for x in a['choices'] if '时间' in x or '时钟' in x];context['clock_regression_contract']=a['transactions'][1:3] if 'inventory/errors.py' in files else []
  context['public_exports']=[x['exports_and_dependencies'] for x in a['file_contracts'] if x['path'] in files or x['path']=='inventory/__init__.py']
 if 'inventory/db.py' in files:
  chosen.update(['R07','R08','R10','R11','R18','R21','R22'])
  context.update(schema_tables=a['schema_tables'],connection_contract=a['connection_contract'],transaction_template=a['transactions'][0],invariant_check=a['transactions'][-1])
 if 'inventory/materials.py' in files:
  chosen.update(['R01','R02','R03','R04','R06','R09','R21','R22','R23'])
  context.update(material_table=next(x for x in a['schema_tables'] if x['table']=='materials'),mutations=a['mutation_contracts'][:2],transaction=a['transactions'][0])
 if 'inventory/movements.py' in files:
  chosen.update(['R05','R07','R08','R09','R10','R11','R18','R22','R23'])
  context.update(tables=[x for x in a['schema_tables']],mutations=a['mutation_contracts'][2:],transactions=a['transactions'][:4])
 if 'tests/fixtures_ac21.py' in files:
  chosen.update(['R11','R18','R19']);context['utc_fixture']=a['utc_and_fixture'];context['fixture_contract']=next(x['exports_and_dependencies'] for x in a['file_contracts'] if x['path']=='tests/fixtures_ac21.py')
 context['relevant_frozen_rules']=[x for x in allrules if x['id'] in chosen and (not files&{'inventory/materials.py','inventory/movements.py'} or x['id'] in ('R04','R05','R09','R10','R11','R18','R22','R23'))]
 # Prior files are actual unchanged sources. Only supply directly relevant public API contracts,
 # plus compact actual code when a needed helper signature is not fully specified by design.
 allactual=[]
 for lp in previous_labels:
  x=read(A/(lp+'.json'));allactual.extend(x['files'])
 needed={'inventory/errors.py','inventory/validation.py','inventory/clock.py','inventory/db.py'} if files&{'inventory/materials.py','inventory/movements.py','tests/fixtures_ac21.py'} else {'inventory/errors.py'}
 context['already_delivered_dependency_files']=[x for x in allactual if x['path'] in needed]
 # Avoid resending all completed source when full function signatures and approved API contract suffice.
 # db.py may be fairly large; exact public method contracts already in architecture.
 if len(j(context).encode())>8500:
  # Actual public interface contracts suffice; preserve their exact design signatures.
  context['already_delivered_dependency_files']=[]
  context['dependency_public_contracts']=[x for x in a['file_contracts'] if x['path'] in needed]
  if 'tables' in context and 'material_table' in context:context.pop('material_table')
  if 'transactions' in context and 'transaction' in context:context.pop('transaction')
 context['previous_part_artifact_sha256']=[sha(A/(x+'.json')) for x in previous_labels]
 if idx>=2:
  context['candidate_status']='18-flash-s2 is a real budget-failed proposal, explicitly preserved by actual lead for downstream review/testing; it is not a passed native task.'
  if 'inventory/errors.py' in files:
   context['exact_previous_errors_source_only_append_class']=next(x['content'] for x in allactual if x['path']=='inventory/errors.py')
   context['required_correction']='Only append ClockRegressionError to exact previous errors.py, retain other S1 content/behavior. This superseding file is explicitly approved by actual lead.'
 prompt="""实际负责人基于明确预算失败已制定新的更小独立任务，而不是重发原任务。你是同一 Flash Bot，预算和模型保持不变。只实现下面这份短合同的指定文件。源代码必须为可运行的完整 Python 标准库文件；不要返回其他模块/全文规格/大段解释。严格遵循精确签名、验证与事务。测试用例可以简洁列出独立期待，未运行不自报通过。当前仅允许 JSON：
{"files":[{"path":string,"content":"完整文件源码"}],"test_files":[{"path":string,"content":"可运行独立自测（如必要）"}],"summary":string,"rules_implemented":[string],"self_test_expected":[string],"method_evidence":[string]}。
当前 files 必须正好等于："""+j(sorted(files))+"。如其他文件尚未落盘，按明确公开接口引用，不造占位。本次尽量小，文件为极简完整代码。\n负责人新任务："+j(row)+"\n精确相关设计摘录："+j(context)
 (H/(label+'.txt')).write_text(prompt)
 print('prompt',len(prompt.encode()),'paths',sorted(files),'methods',','.join(m.removeprefix('d15-') for m in row['selected_methods']))
def consume(idx,label):
 row=plan()[idx];path=A/(label+'.json');x=freeze_artifact(label,path)
 sources,syntax=checked_source(x,set(row['files']));m=materialize_package(x,set(row['files']),ROOT/'source-versions'/label,True)
 dump(A/(label+'-file-manifest.json'),m);print('actual slice',idx,syntax)
def assemble(labels):
 rows=plan();assert len(rows)==len(labels)
 xs=[read(A/(l+'.json')) for l in labels]
 combined={}
 for x in xs:
  for v in x['files']:
   if v['path'] in combined:assert v['path']=='inventory/errors.py' and (A/'flash-salvage-decision.json').exists()
   combined[v['path']]=v
 jn={'files':list(combined.values()),'test_files':[v for x in xs for v in x.get('test_files',[])],'summary':'\n'.join(x.get('summary','') for x in xs),'rules_implemented':list(dict.fromkeys(v for x in xs for v in x.get('rules_implemented',[]))),'self_test_expected':[v for x in xs for v in x.get('self_test_expected',[])],'actualParts':[{'operation':l,'artifactSHA256':sha(A/(l+'.json'))} for l in labels],'previousFailedBudgetOperation':'11-flash-foundation and 18-flash-s2 (both not retried; db.py retained only as explicit candidate with review/test gate)', 'candidateDisposition':'32-lead-flash-salvage', 'supersededS1File':'inventory/errors.py by same author S4, historical original retained','assembly':'byte-exact union of distinct lead-approved native source slices'}
 expected=allowed_paths(read(current('T01')),'flash');checked_source(jn,expected);p=A/'flash-implementation-v1.json';dump(p,jn)
 m=materialize_package(jn,expected,ROOT/'source-versions'/'flash-implementation-v1',True)
 if jn['test_files']:m['extras']=extract_test_files(jn,'flash',ROOT/'qa'/'self-tests'/'flash-implementation-v1')
 dump(A/'flash-implementation-v1-file-manifest.json',m)
 accept('T03',labels[-1],p,'actual original Flash same-model, distinct lead-approved slices after explicit budget failure; unchanged cap; strong review required')
 print(p)
if __name__=='__main__':
 op=sys.argv[1]
 if op=='plan':prepare_plan(sys.argv[2])
 elif op=='prepare':prepare(int(sys.argv[2]),sys.argv[3],sys.argv[4:])
 elif op=='consume':consume(int(sys.argv[2]),sys.argv[3])
 elif op=='assemble':assemble(sys.argv[2:])
