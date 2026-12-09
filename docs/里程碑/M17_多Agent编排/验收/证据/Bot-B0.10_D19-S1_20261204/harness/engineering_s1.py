"""Independent targeted engineering review of complete critical code seams with exact source metadata."""
import sys,json,hashlib,ast
from pathlib import Path
from phases import current
from host_state import freeze_artifact,review,accept,read,transaction,event
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence';A=E/'artifacts';H=ROOT/'harness'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def j(o):return json.dumps(o,ensure_ascii=False,separators=(',',':'))
def exact(s,ns):
 tr=ast.parse(s);lines=s.splitlines()
 nodes=[n for n in ast.walk(tr) if isinstance(n,(ast.FunctionDef,ast.ClassDef)) and n.name in ns]
 return [{'name':n.name,'lineFrom':min([getattr(d,'lineno',n.lineno) for d in getattr(n,'decorator_list',[])]+[n.lineno]),'lineTo':n.end_lineno,'source':'\n'.join(lines[min([getattr(d,'lineno',n.lineno) for d in getattr(n,'decorator_list',[])]+[n.lineno])-1:n.end_lineno])} for n in sorted(nodes,key=lambda x:x.lineno)]
def prep(label):
 ap,bp=current('T03'),current('T04');a,b=read(ap),read(bp)
 allsrc={x['path']:x['content'] for v in (a,b) for x in v['files']}
 d=read(current('T01'));schema=d['transactions'];query=[x for x in d['query_rules'] if x.startswith('Q9 ')]
 touched={
  'inventory/db.py':['open_db','write_tx'],
  'inventory/movements.py':['_apply','_last','_clock_regressed'],
  'web/idempotency.py':None,
  'web/server.py':['_failure','_dispatch','_read_body','_write','_with_low_stock'],
 }
 ex=[]
 for n,ns in touched.items():
  txt=allsrc[n];ex.append({'file':n,'wholeFileSHA256':hashlib.sha256(txt.encode()).hexdigest(),'scope':'full file' if not ns else 'complete named definitions (including decorators and body), not full file','exact':txt if not ns else exact(txt,ns)})
 # Runtime source identical from B-v2 to B-v3 and verified independently previously.
 diag=read(E/'verified-summary.json');runtime=diag['localFinalDiagnostic']
 txt="""你是实际独立工程规范评审 Bot（实例 d19-def-member-standard，非研发 Flash 实例）。对当前 A/B 精确版本的关键工程质量边界作针对性独立复核。以下都是完整命名函数/类定义或完整文件原始文本，不是截断半行；无需重复规格/UI 全量审查，不虚构运行。核对事务/回滚与原子性、共享幂等并发/缓存生命周期、接口异常与关闭资源、运行合同及可维护性。只针对有证据、确实阻止已确认合同的严重工程缺陷作 FAIL，给文件/具体证据/最小修复。可列后续建议而非未经授权扩大范围。明确覆盖限制。模型或工具成功不能代替 PASS。
严格 JSON {"target_a_sha256":string,"target_b_sha256":string,"verdict":"PASS 或 FAIL","issues":[{"id":string,"path":string,"evidence":string,"repair":string}],"findings":[string],"limitations":[string],"method_evidence":[string]}。
"""
 txt+='\nA完整被评产物SHA（逐字回填）:'+sha(ap)+'；B完整被评产物SHA（逐字回填）:'+sha(bp)+'。\n相关冻结工程合同:'+j({'transactions':schema,'processLocalIdempotency':query})+'\n此前同一运行时版本真实诊断摘要（宿主执行非本评审）:'+j({k:v for k,v in runtime.items() if k in ('hostApi','teamTest','extra')})+'；当前 B-v3 仅两原作者自测文件修订，运行时源文件未改。\n真实高风险原文:'+j(ex)
 (H/(label+'.txt')).write_text(txt);print('engineering prompt bytes',len(txt.encode()))
def consume(label):
 p=A/(label+'.json');x=freeze_artifact(label,p)
 assert x['target_a_sha256']==sha(current('T03')) and x['target_b_sha256']==sha(current('T04')) and x['verdict'] in ('PASS','FAIL') and (x['verdict']=='PASS' or x['issues'])
 if x['verdict']=='PASS':
  accept('T08',label,p,'actual distinct engineering reviewer, complete critical exact functions/one file; no full source or execution claims')
 else:
  with transaction() as s:
   assert s['status']['T08']=='native-ready'
   s.setdefault('engineeringReviewFailures',[]).append({'operation':label,'sha256':sha(p),'targets':[x['target_a_sha256'],x['target_b_sha256']],'issues':x['issues']})
   s['status']['T08']='needs-review';event(s,'engineering-review-fail',task='T08',operation=label)
 print(x['verdict'])
if __name__=='__main__':
 if sys.argv[1]=='prepare':prep(sys.argv[2])
 else:consume(sys.argv[2])
