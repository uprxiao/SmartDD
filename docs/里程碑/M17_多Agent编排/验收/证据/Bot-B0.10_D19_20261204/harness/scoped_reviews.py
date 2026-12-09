#!/usr/bin/env python3
"""Current-version independent specification/engineering review prompts; exact source slices."""
import sys,json,hashlib,ast
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence';A=E/'artifacts';H=ROOT/'harness'
from phases import current
from host_state import freeze_artifact,review,accept,read
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def j(v):return json.dumps(v,ensure_ascii=False,separators=(',',':'))
def dump(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
HEAD="""你是实际独立规格评审 Bot。请核对当前唯一精确版本的实际源文本与已确认规则、接口，不代替原作者修改代码，不虚构已经执行测试。只有明确阻止完成合同的具体问题才 FAIL，给可定位路径/实际代码或确定反例/预期/修复方向；不能引入未批准的新范围。无阻塞时 PASS，报告限制。为减少循环，优先集中最多4个真正重大问题。
严格 JSON {"target_sha256":"给定当前完整被评产物摘要","verdict":"PASS 或 FAIL","issues":[{"id":string,"severity":string,"path":string,"evidence":string,"expected":string,"rule_id":string,"repair":string}],"checks":[{"rule":string,"finding":string}],"limitations":[string],"method_evidence":[string]}。
"""
def spec_prompt(owner,scope,label):
 target='T03' if owner=='flash' else 'T04';p=current(target);doc=read(p);a=read(current('T01'));spec=read(E/'spec-v1.json')
 files=doc['files'];chosen=[];ctx={}
 if owner=='flash':
  chosen=files;rules=[x for x in spec['business_rules'] if int(x['id'][1:])<=13 or x['id'] in ('R18','R21','R22','R23')]
  ctx={'schema_tables':a['schema_tables'],'mutation_contracts':a['mutation_contracts'],'transactions':a['transactions'],'error_format':a['error_format'],'file_contracts':[x for x in a['file_contracts'] if x['owner']=='flash'],'source_candidacy':doc.get('previousFailedBudgetOperation'),'reviewed_clock_and_empty_fix':a['architecture_rework_history'][-1]['issue_responses']}
 elif scope=='service':
  chosen=[x for x in files if x['path'].endswith('.py') and not x['path'].startswith('tests/')];rules=spec['business_rules']
  ctx={'api_contracts':a['api_contracts'],'query_rules':a['query_rules'],'error_format':a['error_format'],'mutation_signatures':[x['signature'] for x in a['mutation_contracts']],'execution_entry':a['execution_entry'],'source_interfaces':a['file_contracts']}
 else:
  chosen=[x for x in files if x['path'] in ('web/static/index.html','web/static/app.js')]
  # CSS visual layout is separately tested in real browser; note explicit review boundary.
  rules=spec['business_rules'];ctx={'ui_contracts':a['ui_contracts'],'api_contracts':[{k:x[k] for k in ('id','method','path','request_example','success_example','success_status')} for x in a['api_contracts']],'error_format':a['error_format'],'scope_limit':'UI规格代码审查含原始完整HTML/JS，不逐行审CSS；真实浏览器验收独立。测试文件由宿主真实执行。'}
 manifest={x['path']:hashlib.sha256(x['content'].encode()).hexdigest() for x in files}
 txt=HEAD+'\n当前完整'+owner+'产物 SHA256（逐字回填）：'+sha(p)+'；本轮范围 '+scope+'。'
 txt+='\n实际代码文件 manifest:'+j(manifest)+'\n当前相关规则:'+j(rules)+'\n架构精确相关合同:'+j(ctx)+'\n本轮实际源文本（原样）：'+j(chosen)
 (H/(label+'.txt')).write_text(txt);print('review scope',scope,'prompt bytes',len(txt.encode()))
def consume_a(label):
 p=A/(label+'.json');r=freeze_artifact(label,p);print(review('T06','T03',r['verdict'],label,p))
def consume_b(first,second=None):
 ps=[A/(first+'.json')]
 if not ps[0].exists():freeze_artifact(first,ps[0])
 if second:
  ps.append(A/(second+'.json'));freeze_artifact(second,ps[-1])
 xs=[read(x) for x in ps];h=sha(current('T04'));assert all(x['target_sha256']==h and x['verdict'] in ('PASS','FAIL') for x in xs)
 # All required service/UI scopes must pass together, or the current version is failed.
 verdict='PASS' if len(xs)==2 and all(x['verdict']=='PASS' for x in xs) else 'FAIL'
 if len(xs)==1:assert xs[0]['verdict']=='FAIL'
 issues=[]
 for i,x in enumerate(xs):
  for z in x['issues']:issues.append({**z,'scope':['service','ui'][i]})
 combined={'target_sha256':h,'verdict':verdict,'issues':issues,'checks':[y for x in xs for y in x['checks']],'limitations':[y for x in xs for y in x['limitations']],'independentScopes':[{'source':p.name,'sha256':sha(p)} for p in ps]}
 p=A/((second or first)+'-combined-review.json');dump(p,combined)
 print(review('T07','T04',verdict,second or first,p))
def code_excerpt(text,need):
 try:
  tr=ast.parse(text);lines=text.splitlines()
  out=[]
  for n in tr.body:
   if isinstance(n,(ast.FunctionDef,ast.ClassDef)) and any(x in n.name.lower() for x in need):
    start=min([getattr(d,'lineno',n.lineno) for d in getattr(n,'decorator_list',[])]+[n.lineno]);out.append('\n'.join(lines[start-1:n.end_lineno]))
  return '\n\n'.join(out)
 except Exception:return ''
def engineering_prompt(label):
 # Targeted exact high-risk seams from both full current modules. Scope explicit; no full-code
 # claim from a small Flash prompt, actual functional tests separately.
 pa=current('T03');pb=current('T04');a=read(pa);b=read(pb)
 raw={x['path']:x['content'] for z in (a,b) for x in z['files']}
 needles={'inventory/db.py':['write_tx'],'inventory/movements.py':['move','stock_in','stock_out'],'web/idempotency.py':['idempotencystore'],'web/server.py':['error','mutation','write','json']}
 ex=[]
 for name,n in needles.items():
  txt=code_excerpt(raw[name],n)
  # Keep bounded exact snippets (never rewrite input source).
  if len(txt.encode())>2200:txt=txt[:2200]
  ex.append({'file':name,'sourceSHA256':hashlib.sha256(raw[name].encode()).hexdigest(),'exactExcerpt':txt,'partial':True})
 # Favor explicit actual source of write transaction and idempotent coordination over all files.
 if len(j(ex).encode())>7500:
  for row in ex:row['exactExcerpt']=row['exactExcerpt'][:1600]
 txt="""你是实际独立工程规范评审 Bot（不是原 Flash 研发实例）。对当前 A/B 两个已提交的精确版本进行**针对性工程复核**：下列真实源码切片覆盖写事务/回拨、入出库原子性、幂等并发和 HTTP 错误边界；其他代码功能由规格评审和宿主真实回归验证，不冒称逐行全工程审查。核对本地标准库、异常处理、版本/接口一致性和可维护性。仅对明确严重问题 FAIL，给定位依据/最小修复；不改源码、不声称运行。输出非常精简 JSON {"target_a_sha256":string,"target_b_sha256":string,"verdict":"PASS 或 FAIL","issues":[{"id":string,"path":string,"evidence":string,"repair":string}],"findings":[string],"limitations":[string],"method_evidence":[string]}。
"""
 txt+='\n当前 A sha '+sha(pa)+'，当前 B sha '+sha(pb)+'。本轮典型真实源码摘录（截断明确，不完整行末勿臆断）：'+j(ex)
 (H/(label+'.txt')).write_text(txt);print('engineering prompt bytes',len(txt.encode()))
def engineering_consume(label):
 p=A/(label+'.json');x=freeze_artifact(label,p);assert x['target_a_sha256']==sha(current('T03')) and x['target_b_sha256']==sha(current('T04')) and x['verdict'] in ('PASS','FAIL')
 if x['verdict']=='PASS':accept('T08',label,p,'independent targeted engineering review over exact critical excerpts; functional tests independent')
 print(x['verdict'])
if __name__=='__main__':
 op=sys.argv[1]
 if op=='spec-prompt':spec_prompt(*sys.argv[2:])
 elif op=='consume-a':consume_a(sys.argv[2])
 elif op=='consume-b':consume_b(*sys.argv[2:])
 elif op=='engineering-prompt':engineering_prompt(sys.argv[2])
 elif op=='engineering-consume':engineering_consume(sys.argv[2])
