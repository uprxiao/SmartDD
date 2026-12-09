#!/usr/bin/env python3
"""Small, distinct source slices of T03/T04, preserving actual lead ownership and reviewed architecture.
Each part is a real native operation by the same assigned Bot; final package is byte-exact union.
"""
import sys,json,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence';H=ROOT/'harness';AR=E/'artifacts'
from phases import current,context,compact_handoff,SPEC_KEYS,DESIGN_KEYS,task
from host_state import freeze_artifact,accept,read
from artifacts import checked_source,materialize_package,extract_test_files,allowed_paths
SPECS={
 'flash':('T03',{'foundation':['inventory/__init__.py','inventory/errors.py','inventory/clock.py','inventory/validation.py','inventory/db.py','inventory/cli.py'],
                 'mutations':['inventory/materials.py','inventory/movements.py','tests/fixtures_ac21.py']}),
 'codex':('T04',{'service':['app.py','web/__init__.py','web/server.py','web/queries.py','web/idempotency.py','tests/test_b_queries.py','tests/test_b_http.py','tests/test_b_restart.py'],
                 'ui':['web/static/index.html','web/static/app.css','web/static/app.js','tests/test_b_browser.py']})
}
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def prepare(owner,part,label,previous=None):
 tid,groups=SPECS[owner];design=read(current('T01'));expected=allowed_paths(design,owner)
 assert set().union(*[set(v) for v in groups.values()])==expected and len(expected)==sum(map(len,groups.values()))
 paths=groups[part]
 body="""你收到研发经理真实分工和已经独立复审通过的架构。为了适应实际模型/时间限制，当前是同一工作包内的一项独立、明确的小交付，不是替换工作成员或重发旧请求。必须真实编写完整可运行源文件；宿主不写业务代码。只使用标准库与本地静态网页，不在模型工具执行源码、不外部操作、不做未授权功能。保持简洁。用逐字可落盘的 JSON 字符串提交全部当前文件及真正可运行的自测；不要给 Markdown 包裹、TODO、片段或虚假的测试结果。
严格 JSON:
{"files":[{"path":string,"content":"完整源码UTF-8"}],"test_files":[{"path":string,"content":"独立自测源文件"}],"summary":string,"rules_implemented":[string],"self_test_commands":[string],"self_test_expected":[string],"risks":[string],"method_evidence":[string]}。
当前 files 必须恰好是下列 paths（不可增加、遗漏或修改另一份文件）；自测若已经包含在架构指定文件中 test_files 可为空。仅在当前工作包的最后一个 part 补必要独立自测文件。
"""
 body+='\n当前文件分组：'+part+' '+json.dumps(paths)+'\n完整工作包其他文件会由同一 Bot 的另一项交付补齐。严格遵循架构函数签名、跨模块边界和公开API。'
 body+=task(tid)
 if owner=='flash':
  keys=['design_version','schema_tables','choices','connection_contract','mutation_contracts','transactions','error_format','utc_and_fixture','file_contracts','experimental_handoff_resolution','architecture_rework_history']
  if part=='foundation':body+='\n基础模块：实现完整 schema DDL、校验及连接/初始化/审计、异常、UTC、启动参数；__init__ 可以引用后续同作者写操作模块，不能留假实现。'
  else:body+='\n写操作模块：严格使用已确定基础实现/签名、事务、时钟回拨与合成夹具。当前工作包末尾可提供一份独立单元测试。'
  body+=compact_handoff('产品业务规则与相关验收',E/'spec-v1.json',['title','goal','business_rules','acceptance','out_of_scope'],[f'AC{i:02}' for i in (1,2,3,4,5,6,7,11,12,13,14,15,16,18,21,26,27,28,29)])
 elif part=='service':
  keys=['design_version','execution_entry','startup','schema_tables','connection_contract','mutation_contracts','transactions','error_format','file_contracts','api_contracts','query_rules','testing','experimental_handoff_resolution','architecture_rework_history']
  body+='\n服务文件：实际线程HTTP、全部约定API、查询和幂等、静态文件路由及实际独立测试；静态HTML/JS由同一 Bot 后续提交。测试文件必须完整且可运行或明确外部前置。'
  body+=compact_handoff('产品业务规则与验收',E/'spec-v1.json',['title','goal','business_rules','acceptance','out_of_scope'])
 else:
  keys=['design_version','execution_entry','file_contracts','api_contracts','ui_contracts','query_rules','experimental_handoff_resolution','architecture_rework_history']
  body+='\nWeb UI：按 S00-S07 的明确控件ID、真实路由及API完成中文单页管理界面，所有操作、空状态、分页、错误、统计、预警、同步与防重复。提供完整可本机静态访问的 HTML/CSS/JS 及架构要求的浏览器测试文件；不引用 CDN。'
  body+=compact_handoff('产品规格',E/'spec-v1.json',SPEC_KEYS)
 body+=compact_handoff('已复审通过的当前精确架构',current('T01'),keys)
 if previous:
  q=Path(previous);p=read(q)
  if owner=='flash':body+=context('同一 Bot 已实际交付的基础源码（原样，仅作兼容接力）',q)
  else:
   # UI is independent of private backend implementation. Its verified interface is the
   # complete frozen API contract and backend producer's actual public handoff.
   body+='\n同一 Bot 服务端实际先前交付 SHA256 '+digest(q)+'，摘要：'+p.get('summary','')+'。按已复审API契约构建UI，不读取/修改服务端私有文件。'
 (H/(label+'.txt')).write_text(body)
 print(H/(label+'.txt'))
def consume(owner,part,label):
 tid,groups=SPECS[owner];p=AR/(label+'.json');a=freeze_artifact(label,p)
 wanted=set(groups[part]);sources,syntax=checked_source(a,wanted)
 target=ROOT/'source-versions'/label;man=materialize_package(a,wanted,target,True)
 man['producer']=owner;man['part']=part;man['operation']=label
 if a.get('test_files'):man['extraTests']=extract_test_files(a,owner,ROOT/'qa'/'self-tests'/label)
 dump(AR/(label+'-file-manifest.json'),man)
 print('part',owner,part,'files',len(sources),'syntax',syntax)
 return p
def assemble(owner,label1,label2):
 tid,groups=SPECS[owner];p1=AR/(label1+'.json');p2=AR/(label2+'.json');a,b=read(p1),read(p2)
 joined={'summary':a.get('summary','')+'\n'+b.get('summary',''),'files':a['files']+b['files'],'test_files':a.get('test_files',[])+b.get('test_files',[]),'rules_implemented':list(dict.fromkeys(a.get('rules_implemented',[])+b.get('rules_implemented',[]))),'self_test_commands':a.get('self_test_commands',[])+b.get('self_test_commands',[]),'self_test_expected':a.get('self_test_expected',[])+b.get('self_test_expected',[]),'risks':a.get('risks',[])+b.get('risks',[]),'actualParts':[{'operation':label1,'artifactSHA256':digest(p1)},{'operation':label2,'artifactSHA256':digest(p2)}],'assembly':'host union of distinct same-owner actual generated sources; no source editing or shared native writes'}
 design=read(current('T01'));expected=allowed_paths(design,owner)
 checked_source(joined,expected);p=AR/(owner+'-implementation-v1.json');dump(p,joined)
 # Verify actual byte addresses for full source; no writes to shared product until integration.
 man=materialize_package(joined,expected,ROOT/'source-versions'/(owner+'-implementation-v1'),True)
 if joined['test_files']:man['extras']=extract_test_files(joined,owner,ROOT/'qa'/'self-tests'/(owner+'-implementation-v1'))
 dump(AR/(owner+'-implementation-v1-file-manifest.json'),man)
 accept(tid,label2,p,'two distinct small source slices by same authorized Bot; exact union, mandatory independent spec review outstanding')
 print(p)
if __name__=='__main__':
 op=sys.argv[1]
 if op=='prepare':
  owner,part,label,*rest=sys.argv[2:];prepare(owner,part,label,rest[0] if rest else None)
 elif op=='consume':consume(*sys.argv[2:])
 elif op=='assemble':assemble(*sys.argv[2:])
