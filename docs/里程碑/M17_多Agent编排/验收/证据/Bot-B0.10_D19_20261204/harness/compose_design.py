#!/usr/bin/env python3
import sys,json,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; E=ROOT/'evidence'; H=ROOT/'harness'; AR=E/'artifacts'
from host_state import read,freeze_artifact,accept
from artifacts import plain_path,allowed_paths
def j(x):return json.dumps(x,ensure_ascii=False,indent=1)
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
if sys.argv[1]=='consume-a':
 label=sys.argv[2];p=AR/'arch-part-a-v1.json';a=freeze_artifact(label,p)
 assert a['schema_tables'] and a['module_a_files'] and a['mutation_contracts']
 for x in a['module_a_files']:plain_path(x['path'])
 accept('T01-A',label,p,'new data/transaction task, distinct from permanent original T01 unknown')
 spec=read(E/'spec-v1.json');recovery=read(E/'recovery-plan-v1.json')['new_tasks'][1]
 relevant='\n'.join(f"{x['id']}: {x['rule']}" for x in spec['business_rules'])
 screens='\n'.join(j(x) for x in spec['screens'])
 txt="""你现在执行研发经理明确的后续 T01-B 新任务，只基于已经完成的 T01-A 设计，与同一份产品规格，给出模块B、API及UI集成契约。不重跑/改写T01-A数据事务设计，不重发原完整架构请求。设计结构须简单、可直接开发。
B 由 Codex 实现查询、统计、HTTP路由入口及 Web UI，A 由 Flash 实现已有数据层写操作。明确 B 所有文件及与 A 接口调用，不能重叠。实际启动 entry 接受 --db、--port，固定127.0.0.1，GET / 返回 UI。
每个 JSON API route 给 method/path、实际 query/body字段、成功HTTP及精确响应JSON示例、错误格式；分页/分类搜索、库存预警、入出库流水日期/统计准确，所有已确认业务规则有实现路径。接口只在本地，不能增加库、外部服务、新功能。
UI按8个屏幕提供薄的中文HTML/CSS/JS交互，所有关键表单/操作可通过实际可访问label或明确id定位；测试契约给AC21合成库字段、浏览器及重启路径。不编完整代码。保持精炼（建议 <5000 中文字或相当长度），不要重复整份业务说明，用精确字段名、短JSON示例及编号。按 schema 返回。
"""
 txt+='\n实际任务:\n'+j(recovery)+'\n已完成 A 的精确成果 SHA256 '+digest(p)+':\n'+p.read_text()+'\n冻结业务规则:\n'+relevant+'\n界面范围:\n'+screens
 (H/'07-arch-interface.txt').write_text(txt);print(p)
elif sys.argv[1]=='consume-b':
 label=sys.argv[2];p=AR/'arch-part-b-v1.json';b=freeze_artifact(label,p);a=read(AR/'arch-part-a-v1-recovered.json')
 assert '--db' in b['startup']['db_flag'] and '--port' in b['startup']['port_flag'] and '127.0.0.1' in b['startup']['host_bind'] and 'GET /' in b['startup']['homepage']
 # Compose without replacing any model-authored facts. Derived ownership index is only for routing.
 c={'design_version':'arch-composed-v1','composition':{'part_a':{'path':'artifacts/arch-part-a-v1-recovered.json','sha256':digest(AR/'arch-part-a-v1-recovered.json')},'part_b':{'path':'artifacts/arch-part-b-v1.json','sha256':digest(p)},'source_recovery':'05-lead-recovery; original operation 04-arch-v1 unknown, no reused result'}}
 assert not ((set(a)&set(b))-{'handoff','unresolved'}),set(a)&set(b)
 for key,value in a.items():
  if key in ('handoff','unresolved'):c['part_a_'+key]=value
  else:c[key]=value
 for key,value in b.items():
  if key in ('handoff','unresolved'):c['part_b_'+key]=value
  else:c[key]=value
 c['file_contracts']=[{**x,'owner':'flash','layer':'A'} for x in a['module_a_files']]+[{**x,'owner':'codex','layer':'B'} for x in b['module_b_files']]
 assert allowed_paths(c,'flash').isdisjoint(allowed_paths(c,'codex'))
 entry=next(x['path'] for x in b['module_b_files'] if c['startup']['entry_file'].startswith(x['path']))
 c['execution_entry']={'path':entry,'db_flag':'--db','port_flag':'--port','bind':'127.0.0.1','homepage':'/'}
 c['experimental_handoff_resolution']=read(E/'architecture-handoff-resolution.json')
 assert entry in allowed_paths(c,'codex')
 combined=AR/'arch-composed-v1.json';dump(combined,c)
 accept('T01-B',label,combined,'separately authored A/B artifacts composed without semantic edits per actual manager recovery, mandatory independent T02 required')
 print(combined)
