#!/usr/bin/env python3
"""Task prompts derived from the actual lead's DAG and sealed product/technical artifacts.
Model artifacts are authored by the designated native Bot, not by this host.
"""
import sys,json,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; E=ROOT/'evidence'; H=ROOT/'harness'; AR=E/'artifacts'
from artifacts import plain_path,allowed_paths,checked_source,materialize_package,extract_test_files
from host_state import PLAN,read,freeze_artifact,accept,register_existing as register,review,invoke
def j(v):return json.dumps(v,ensure_ascii=False,indent=1)
def digest(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def context(name,p):
 raw=Path(p).read_text()
 try:raw=json.dumps(json.loads(raw),ensure_ascii=False,separators=(',',':'))
 except Exception:pass
 return '\n\n'+name+'（原文件SHA256 '+digest(p)+'，JSON为等价紧凑序列化）:\n'+raw
def compact_handoff(name,p,keys=None,filter_acceptance=None):
 raw=read(p)
 if keys:raw={k:raw[k] for k in keys if k in raw}
 if filter_acceptance and 'acceptance' in raw:raw['acceptance']=[x for x in raw['acceptance'] if x['id'] in filter_acceptance]
 return '\n\n'+name+'（精确选取相关字段，来源完整 SHA256 '+digest(p)+'）:\n'+json.dumps(raw,ensure_ascii=False,separators=(',',':'))
DESIGN_KEYS=['design_version','execution_entry','schema_tables','choices','connection_contract','mutation_contracts','transactions','error_format','utc_and_fixture','file_contracts','api_contracts','query_rules','ui_contracts','testing','experimental_handoff_resolution','architecture_rework_history']
SPEC_KEYS=['title','goal','business_rules','screens','acceptance','out_of_scope']

def spec():return E/'spec-v1.json'
def pstate():return read(E/'host-state.json')
def current(t):return ROOT/pstate()['artifacts']['T01-B' if t=='T01' else t]['path']
def task(t):return '\n负责人真实分工 '+t+':\n'+j(PLAN[t])
def outtext(label,s):
 p=H/(label+'.txt');p.write_text(s);return p
def draft_design_accept(label):
 r=read(E/'turns'/label/'result.json');assert r['status']=='passed-native-artifact'
 p=AR/'arch-v1.json';a=freeze_artifact(label,p)
 assert a['startup']['entry_file'] in {x['path'] for x in a['file_contracts']}
 assert a['startup']['db_flag']=='--db' and a['startup']['port_flag']=='--port' and '127.0.0.1' in a['startup']['host_bind']
 pa=allowed_paths(a,'flash');pb=allowed_paths(a,'codex');assert pa.isdisjoint(pb)
 assert a['api_contracts'] and a['schema_tables']
 register('T01',label,r);accept('T01',label,p,'sealed architecture proposal; must independently pass T02')
 return p,a
def review_prompt(tid,target,p,extra=''):
 h=digest(p)
 head="""你是项目实际独立规格评审成员，不代替生产者编写或修改成果。按负责人任务对当前精确版本作独立核对。输出严格 JSON
{"target_sha256":"给定当前版本的原样SHA256","verdict":"PASS 或 FAIL","issues":[{"id":string,"severity":"blocking/major/minor","path":string,"evidence":string,"expected":string,"rule_id":string,"repair":string}],"checks":[{"rule":string,"finding":string}],"limitations":[string],"method_evidence":[string]}。
只有真正阻止当前版本按已确认合同交付的具体问题用 FAIL；说明可定位接口/代码/业务规则，给出有针对性的修订方向。若无阻塞可 PASS 并报告残余风险。独立验证只基于收到的真实文本与证据，未执行测试不声称通过，不引入新需求。"""
 head+='\n当前被评成果 SHA256（必须逐字回填）：'+h+task(tid)
 head+=context('产品规格',spec())
 if target not in ('T01','T01-B'):head+=context('已评审通过架构',current('T01'))
 head+=context('当前被评成果',p)
 if extra:head+='\n补充原始证据:\n'+extra
 return head
def impl_prompt(tid,owner,feedback=None,previous=None):
 a=read(current('T01'));paths=sorted(allowed_paths(a,owner))
 head="""请严格依据研经理实际分派的工作包，独立完成真实、可运行的业务源代码。宿主会把你返回的源文本逐字落盘，并用另一位研发的独立交付集成。不能依赖宿主写业务逻辑；不能调用外部库/服务。只生产你的文件，不改他人成果。禁止仅给伪代码、片段、TODO、占位测试或把未执行模型设想称为已通过。
完整返回一个 JSON 对象：
{"files":[{"path":"架构明确归你的相对路径","content":"该文件完整UTF-8源文本"}],"test_files":[{"path":"独立的自测相对路径.py","content":"可运行的完整自测或独立实现命令测试"}],"summary":string,"rules_implemented":[string],"self_test_commands":[string],"self_test_expected":[string],"risks":[string],"method_evidence":[string]}。
files 路径必须精确等于以下分配，不能遗漏或额外生成文件："""+j(paths)
 head+='\n自测文件不要进入生产源码，采用 Python stdlib（或可独立语法检查的 JS）；宿主可以在集成后按真实契约执行。自测先给独立预期再实现，说明未执行证据。代码注重简洁与完整。'
 head+=task(tid)
 if owner=='flash':
  head+=compact_handoff('当前产品规格（A与共享边界）',spec(),['title','goal','business_rules','acceptance','out_of_scope'])
  head+=compact_handoff('已评审通过的技术设计',current('T01'),[k for k in DESIGN_KEYS if k not in ('ui_contracts','query_rules')])
 else:
  head+=compact_handoff('当前产品规格',spec(),SPEC_KEYS)
  head+=compact_handoff('已评审通过的技术设计',current('T01'),DESIGN_KEYS)
 if feedback:
  head+='\n根据真实当前版本失败反馈修订，只变更本工作包文件，必须提交完整新版本。\n'+feedback
  if previous:head+=context('自己上一次产物',previous)
 return head
def testplan_prompt():
 return """你是独立测试工程师 T05：此刻只收到已确认规格及已评审架构，还未收到研发代码。先独立设计验收用例与实际可执行测试，明确 29 项 AC 的覆盖（不要迎合未知实现）。
实际测试环境：由宿主启动指定 DB 的实际本地服务。请交付至少一份可直接以 Python 标准库运行的 HTTP 功能测试脚本 test_api.py，命令 `python3 test_api.py --base-url http://127.0.0.1:<port>`；开始时 DB 是真正空测试库。构造合成物料与流水，测 CRUD、错误无副作用、分页、搜索、阈值、日期、统计和库存一致性，可用 Python urllib.request/json/unittest。按独立预期而非依赖内部函数；测试脚本只连接给定 127.0.0.1 URL，不启动进程、不修改产品源码，不能假造执行结果。脚本应打印逐项清楚断言失败并在任何失败时非零退出。AC21 跨日夹具、真实 UI/重复点击、实际重启与 DB 持久性另给具体宿主步骤（稍后宿主会实际执行）；不要把它们算作此时已运行。
请用精简可检验的步骤，测试脚本保持实际可运行但不冗长（首轮目标约 150-220 行；每项 AC 只写关键步骤，不重复需求全文）。
返回 JSON：
{"cases":[{"ac_id":string,"layer":"API/UI/DB/restart（或组合）","setup":string,"action":string,"expected":string,"automated_by":string}],"test_files":[{"path":"test_api.py","content":"完整源代码"}],"test_command":string,"fixture_plan":string,"coverage_notes":[string],"method_evidence":[string]}。
"""+task('T05')+compact_handoff('冻结规格',spec(),SPEC_KEYS)+compact_handoff('已评审通过架构',current('T01'),DESIGN_KEYS)
if __name__=='__main__':
 action=sys.argv[1]
 if action=='arch-register':
  p,a=draft_design_accept(sys.argv[2]);print(p)
 elif action=='review-prompt':
  tid,target,label=sys.argv[2:];p=current(target);print(outtext(label,review_prompt(tid,target,p)))
 elif action=='impl-prompt':
  tid,owner,label=sys.argv[2:5];feedback=Path(sys.argv[5]).read_text() if len(sys.argv)>5 else None;previous=current(tid) if feedback else None
  print(outtext(label,impl_prompt(tid,owner,feedback,previous)))
 elif action=='testplan-prompt':
  label=sys.argv[2];print(outtext(label,testplan_prompt()))
 elif action=='consume-review':
  tid,target,label=sys.argv[2:];p=AR/(label+'.json');a=freeze_artifact(label,p)
  assert a['verdict'] in ('PASS','FAIL');print(review(tid,target,a['verdict'],label,p))
 elif action=='consume-impl':
  tid,owner,label=sys.argv[2:];p=AR/(label+'.json');a=freeze_artifact(label,p)
  design=read(current('T01'));sources,syntax=checked_source(a,allowed_paths(design,owner));print(syntax)
  # Exact per-owner source snapshot before any shared integration.
  d=ROOT/'source-versions'/label;manifest=materialize_package(a,set(sources),d,True)
  manifest['producer']=owner;manifest['operation']=label
  testdir=ROOT/'qa'/'self-tests'/label
  manifest['self_tests']=extract_test_files(a,owner,testdir) if a.get('test_files') else {}
  (AR/(label+'-file-manifest.json')).write_text(json.dumps(manifest,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
  accept(tid,label,p,'proposed authored byte-exact source; mandatory review outstanding')
 elif action=='consume-testplan':
  label=sys.argv[2];p=AR/(label+'.json');a=freeze_artifact(label,p);ids=[x['ac_id'] for x in a['cases']]
  expected={x['id'] for x in read(spec())['acceptance']};assert set(ids)==expected
  dest=ROOT/'qa'/'team-tests'/label;manifest=extract_test_files(a,'tester',dest);assert manifest.get('files')
  (AR/(label+'-file-manifest.json')).write_text(json.dumps(manifest,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
  accept('T05',label,p,'independent tester contract sealed before implementation inspection')
