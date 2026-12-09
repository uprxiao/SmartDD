#!/usr/bin/env python3
"""One independent review of all B runtime source, with exact selected self-test failures.
This is one review per immutable version; test source not in full and independently executed.
"""
import json,hashlib,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence';A=E/'artifacts';H=ROOT/'harness'
from phases import current
from host_state import freeze_artifact,review,read
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def j(a):return json.dumps(a,ensure_ascii=False,separators=(',',':'))
def prepare(label,diag,previous=None):
 p=current('T04');b=read(p);spec=read(E/'spec-v1.json');d=read(current('T01'));files=b['files'];src={x['path']:x['content'] for x in files}
 all_runtime={n:s for n,s in src.items() if not n.startswith('tests/')}
 test_ex={}
 test_need={'tests/test_b_http.py':['low_stock'], 'tests/test_b_queries.py':['def materials','resolve_stats_range'], 'tests/test_b_restart.py':['重启后重复已提交请求','self.assertEqual(replay']}
 for name,terms in test_need.items():
  lines=src[name].splitlines();indices=set()
  for i,line in enumerate(lines):
   if any(x in line for x in terms):indices.update(range(max(0,i-2),min(len(lines),i+3)))
  test_ex[name]='\n'.join(str(i+1)+': '+lines[i] for i in sorted(indices))
 qa=E/'actual-verification';proof={}
 for phase in ('api','ui','team','self'):
  name=diag+'-'+phase; f=qa/name/'result.json'
  if not f.exists():continue
  dat=read(f)
  if phase in ('api','ui'):
   proof[phase]={'passed':dat['passed'],'total':dat['total'],'failed':[x for x in dat['checks'] if not x['passed']]}
  elif phase=='team':
   proof[phase]={'exit':dat.get('exit'),'stdout':dat.get('stdout','')[-1600:],'stderr':dat.get('stderr','')[-1800:]}
  else:
   proof[phase]=[{'file':x['name'],'exit':x.get('exit'),'notExecuted':x.get('notExecuted'),'failures':x.get('stderr','')[x.get('stderr','').find('======================================================================'):] if '======================================================================' in x.get('stderr','') else ''} for x in dat['results']]
 # exact messages and API response examples for all contracts; no full test-code claim.
 ctx={'rules':spec['business_rules'],'api':d['api_contracts'],'query_rules':d['query_rules'],'ui_contracts':d['ui_contracts'],'persistence':d['testing']['persistence_and_startup'],'low_stock_rule':'low_threshold > 0 AND stock <= low_threshold; process-local request_id cache as agreed, not cross restart'}
 txt="""你是同一实际独立规格评审 Bot，负责 B（服务和前端）的当前版本。此次在同一次复审中提供所有运行时源代码，应核对当版、主要接口、业务语义、UI 及初步真实执行反馈；测试源码仅有限相关摘录，其他测试代码已由宿主实际执行，不能声称已逐行审阅所有测试。请将确认业务实现缺陷、测试与已冻结合同矛盾、A 的既有问题/宿主驱动问题分开；不要把 A 的问题算为 B，不修改业务范围。代码真实失败需 FAIL；集中给所有已知需阻止该 B 版本进入正式集成的成组具体问题和最小修复方向，避免遗漏。尤其区分已确认进程内去重与跨重启去重，不能让测试新增后者而改变本期范围。对 UI 独立诊断结果的 AC10 初红，宿主日志确认旧 UI-B002 筛选残留；预期未变，另行同版实际用清除筛选再验，不能直接当作 B 缺陷。仅给实际可定位的结论，不自报执行。若仍有阻塞，严格 FAIL。
严格 JSON {"target_sha256":string,"verdict":"PASS 或 FAIL","issues":[{"id":string,"severity":string,"path":string,"evidence":string,"expected":string,"rule_id":string,"repair":string}],"checks":[{"rule":string,"finding":string}],"limitations":[string],"method_evidence":[string]}。
"""
 txt+='\n完整 B 被评产物SHA（逐字回填）：'+sha(p)+'\n文件清单摘要:'+j({n:hashlib.sha256(s.encode()).hexdigest() for n,s in src.items()})
 txt+='\n已确认精确合同:'+j(ctx)+'\n当前所有运行时代码原文:'+j(all_runtime)+'\n研发自测实际相关片段:'+j(test_ex)+'\n实际宿主诊断结果（仅诊断，不是 T09 门禁通过）：'+j(proof)
 if previous:txt+='\n先前同一独立角色明确 FAIL 的问题：'+j(read(A/(previous+'.json'))['issues'])
 (H/(label+'.txt')).write_text(txt);print('complete runtime review prompt',len(txt.encode()))
def consume(label):
 p=A/(label+'.json');x=freeze_artifact(label,p);print(review('T07','T04',x['verdict'],label,p))
if __name__=='__main__':
 if sys.argv[1]=='prepare':prepare(*sys.argv[2:])
 else:consume(sys.argv[2])
