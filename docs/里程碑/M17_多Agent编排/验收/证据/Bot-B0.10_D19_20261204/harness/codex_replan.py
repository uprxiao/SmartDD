#!/usr/bin/env python3
"""Actual same-owner Codex smaller source contracts, manager-approved after old unknown."""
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
 p=A/'codex-scoped-plan.json';x=freeze_artifact(label,p);assert x['decision']=='REPLAN' and x['effort']=='medium'
 ori=read(A/'codex-budget-recovery-initial.json');rows=x['slices'];assert [(q['id'],q['owner'],q['files'],q['dependency']) for q in rows]==[(q['id'],q['owner'],q['files'],q['dependency']) for q in ori['slices']]
 expected=allowed_paths(read(current('T01')),'codex');flat=[f for q in rows for f in q['files']]
 assert set(flat)==expected and len(flat)==len(set(flat))
 cfg=read(E/'team-config.json')['roles']['codex']['methods']
 assert all(q['owner']=='codex' and q['selected_methods'] and all(m.removeprefix('d15-') in cfg for m in q['selected_methods']) for q in rows)
 accept_scoped_replan('T04',label,p);print('corrected current selected methods',[(q['id'],q['selected_methods']) for q in rows])
def plan():return read(A/'codex-scoped-plan.json')['slices']
def prepare(idx,label,previous_labels):
 row=plan()[idx];files=set(row['files']);a=read(current('T01'));allrules=read(E/'spec-v1.json')['business_rules']
 assert len(previous_labels)==idx
 context={'architecture_sha256':sha(current('T01')),'assigned_files':[x for x in a['file_contracts'] if x['path'] in files]}
 chosen=set();allapi=a['api_contracts']
 def api(ids=None):
  rows=allapi if ids is None else [x for x in allapi if x['id'] in ids]
  return [{k:x[k] for k in ('id','method','path','request_example','success_status','success_example','error_contract')} for x in rows]
 prev=[]
 for lp in previous_labels:
  p=A/(lp+'.json');prev.extend(read(p)['files'])
 if 'web/queries.py' in files:
  context.update(schema_tables=a['schema_tables'],query_rules=a['query_rules'][:8],api_contract=api(['API-01','API-02','API-03','API-04','API-09','API-10','API-11']),error_format=a['error_format'])
  chosen.update(['R03','R13','R14','R15','R16','R18','R19','R20'])
 if 'web/idempotency.py' in files:
  context.update(query_rule_Q9=a['query_rules'][8],error_format=a['error_format'],idempotency_scope=a['experimental_handoff_resolution']['resolution'][1],new_clock_failure=a['api_contracts'][6]['error_contract'])
  chosen.update(['R09','R12'])
 if 'web/server.py' in files or 'app.py' in files:
  context.update(startup=a['startup'],execution_entry=a['execution_entry'],api_contract=api(),mutation_signatures=[x['signature'] for x in a['mutation_contracts']],error_format=a['error_format'],public_query_and_idempotency=[x for x in a['file_contracts'] if x['path'] in ('web/queries.py','web/idempotency.py','inventory/db.py','inventory/errors.py','inventory/cli.py','inventory/__init__.py')],query_rule_Q9=a['query_rules'][8])
  chosen.update(['R05','R09','R10','R12','R18','R21','R22','R23'])
 if files&{'web/static/index.html','web/static/app.css'}:
  context.update(ui_contracts=a['ui_contracts'],startup=a['startup']);chosen.update(['R12','R13','R16','R17'])
 if 'web/static/app.js' in files:
  context.update(ui_contracts=a['ui_contracts'],api_contract=[{k:x[k] for k in ('id','method','path','request_example','success_status','success_example')} for x in allapi],common_error_contract=a['error_format'],html_actual=[x for x in prev if x['path']=='web/static/index.html'])
  chosen.update(['R09','R12','R13','R16','R17','R18','R19','R20'])
 if files&{'tests/test_b_queries.py','tests/test_b_http.py','tests/test_b_restart.py'}:
  context.update(api_contract=api(),schema_tables=a['schema_tables'],testing=a['testing'],public_test_apis=[x for x in a['file_contracts'] if x['path'] in ('inventory/db.py','tests/fixtures_ac21.py','web/server.py','web/queries.py')])
  chosen.update(['R09','R11','R12','R13','R18','R19','R20','R21','R22','R23'])
 if 'tests/test_b_browser.py' in files:
  context.update(ui_contracts=a['ui_contracts'],browser_scenario=a['testing']['persistence_and_startup'],execution_entry=a['execution_entry']);chosen.update(['R12','R13','R14','R17'])
 context['relevant_frozen_rules']=[x for x in allrules if x['id'] in chosen]
 context['previous_part_artifact_sha256']=[sha(A/(x+'.json')) for x in previous_labels]
 prompt="""这是研发经理实际明确的新小粒度任务，不重发已中断的旧服务操作。你是原 codex 研发 Bot；仅提供当前相关合同，medium 方案已由负责人确认，模型 gpt-6.1-sol 不变。按当前独立复审通过技术设计编写完整可运行文件，必须精确遵循分配接口、与其他子成果兼容，无外部依赖/CDN，不产生权限或业务范围外动作。项目其他文件由同一工作包或原 Flash 负责。禁止TODO、伪代码或声称测试已执行。
返回单个 JSON {"files":[{"path":string,"content":"完整UTF-8源码文件"}],"test_files":[],"summary":string,"rules_implemented":[string],"self_test_expected":[string],"method_evidence":[string]}。files 路径必须恰好："""+j(sorted(files))+"。请保持实际实现简洁，只返回对应文件。\n实际新任务："+j(row)+"\n精确相关合同："+j(context)
 (H/(label+'.txt')).write_text(prompt);print('prompt',len(prompt.encode()),'paths',sorted(files),'methods',','.join(m.removeprefix('d15-') for m in row['selected_methods']))
def consume(idx,label):
 row=plan()[idx];p=A/(label+'.json');x=freeze_artifact(label,p)
 sources,syntax=checked_source(x,set(row['files']));m=materialize_package(x,set(row['files']),ROOT/'source-versions'/label,True);dump(A/(label+'-file-manifest.json'),m);print('part',idx,syntax)
def assemble(labels):
 rows=plan();assert len(rows)==len(labels);xs=[read(A/(l+'.json')) for l in labels]
 z={'files':[v for x in xs for v in x['files']],'test_files':[v for x in xs for v in x.get('test_files',[])],'summary':'\n'.join(x.get('summary','') for x in xs),'rules_implemented':list(dict.fromkeys(v for x in xs for v in x.get('rules_implemented',[]))),'self_test_expected':[v for x in xs for v in x.get('self_test_expected',[])],'actualParts':[{'operation':l,'artifactSHA256':sha(A/(l+'.json'))} for l in labels],'previousUnknown':'13-codex-service interrupted (never retried)','assembly':'byte-exact union of manager-approved same-owner distinct source scopes'}
 expected=allowed_paths(read(current('T01')),'codex');checked_source(z,expected);p=A/'codex-implementation-v1.json';dump(p,z)
 m=materialize_package(z,expected,ROOT/'source-versions'/'codex-implementation-v1',True);dump(A/'codex-implementation-v1-file-manifest.json',m)
 accept('T04',labels[-1],p,'actual same-owner new native small slices, strict current review required')
 print(p)
if __name__=='__main__':
 op=sys.argv[1]
 if op=='plan':prepare_plan(sys.argv[2])
 elif op=='prepare':prepare(int(sys.argv[2]),sys.argv[3],sys.argv[4:])
 elif op=='consume':consume(int(sys.argv[2]),sys.argv[3])
 elif op=='assemble':assemble(sys.argv[2:])
