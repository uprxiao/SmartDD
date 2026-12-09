#!/usr/bin/env python3
"""Manager's actual current version integration/delivery and tester's evidence-based report."""
import sys,json,hashlib,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence';A=E/'artifacts';H=ROOT/'harness'
from host_state import read,freeze_artifact,accept
from phases import current
from artifacts import lock_product
def j(v):return json.dumps(v,ensure_ascii=False,separators=(',',':'))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def verification(label):
 p=E/'actual-verification'/label/'result.json'
 return read(p) if p.exists() else {'notExecuted':True}
def prep_integration(label,version='int-v1'):
 state=read(E/'host-state.json');assert all(state['status'][x]=='done' for x in ('T02','T03','T04','T06','T07','T08'))
 ap,bp=current('T03'),current('T04');manifest_path=A/(version+'-manifest.json')
 man=lock_product(read(current('T01')),read(ap),read(bp),manifest_path,ROOT/'source-versions'/version)
 man['actualAArtifactSHA256']=sha(ap);man['actualBArtifactSHA256']=sha(bp);man['currentDesignSHA256']=sha(current('T01'));dump(manifest_path,man)
 reviews={x:{'artifactSHA256':sha(current(x)),'disposition':read(current(x)).get('verdict'),'target':{k:v for k,v in read(current(x)).items() if 'target' in k and 'sha' in k}} for x in ('T02','T06','T07','T08')}
 prompt="""你是实际负责人 T09。当前 A/B 实际代码已由原成员提交并通过指定当版规格复审与针对性工程评审，宿主已将各自源码按原始文件哈希无修改组装成候选版本，尚未运行测试。请核对计划、当版版本/评审身份/源清单、入口与文件无冲突，决定是否冻结 int 版本并委派独立测试工程师按真实合约运行。不要重新写代码，不把测试计划当实测；任何未满足门禁明确阻塞。
另从已确认项目规则与真实已复审的架构修复选择2条普通可共享的项目记忆事实，明确来源规则/版本/摘要，供后续独立测试在本工作内使用。不要共享其他成员私有数据、不捏造测试成功或业务用户另行授权。
返回 JSON {"decision":"LOCK 或 BLOCK","integration_source_sha256":string,"a_sha256":string,"b_sha256":string,"handoff":string,"review_check":string,"approved_team_memory":[{"fact":string,"rule_id":string,"source_version":string}],"known_limits":[string],"method_evidence":[string]}。
"""
 prompt+='\n实际版本及清单:'+j(man)+'\n真实评审证据:'+j(reviews)+'\n冻结目标的相关规则:'+j([x for x in read(E/'spec-v1.json')['business_rules'] if x['id'] in ('R09','R11','R12','R13','R18','R20','R22')])
 (H/(label+'.txt')).write_text(prompt);print(manifest_path,man['sourceDigest'])
def consume_integration(label,version='int-v1'):
 p=A/(label+'.json');v=freeze_artifact(label,p);m=read(A/(version+'-manifest.json'))
 assert v['decision']=='LOCK' and v['integration_source_sha256']==m['sourceDigest'] and v['a_sha256']==m['actualAArtifactSHA256'] and v['b_sha256']==m['actualBArtifactSHA256']
 accept('T09',label,p,'lead locked exact actual source version; no tests claimed yet')
 ms={'scope':'D19 project approved ordinary facts only; experimental host selection, not actual product memory engine','approvedBy':'lead','actualApprovalOperation':label,'entries':v['approved_team_memory'],'targetVersion':version,'access':'same synthetic team; no private data'}
 dump(A/'team-memory-approved.json',ms)
def prep_tester_report(label,version,labels):
 # The independent host has executed actual evidence; only actual outcomes fed.
 data={}
 for k,l in labels.items():
  r=verification(l)
  if k=='host_api':
   data[k]={'scope':r.get('scope'),'passed':r.get('passed'),'total':r.get('total'),'fatal':r.get('fatal'), 'checks':[{'id':x.get('id'),'passed':x.get('passed'),'description':x.get('description'),'error':x.get('error')} for x in r.get('checks',[])]}
  elif k=='host_ui':
   data[k]={'scope':r.get('scope'),'passed':r.get('passed'),'total':r.get('total'),'checks':r.get('checks'),'externalRequests':r.get('externalRequests'),'pageErrors':r.get('pageErrors')}
  elif k=='team':
   data[k]={k2:r.get(k2) for k2 in ('exit','executionError','databasePostRun','cleanup')};data[k]['stdout']=str(r.get('stdout',''))[-6000:];data[k]['stderr']=str(r.get('stderr',''))[-6000:]
  elif k=='self':
   data[k]={'allRunPassed':r.get('allRunPassed'),'results':[{kk:xx.get(kk) for kk in ('name','exit','notExecuted','error')}|{'stderrTail':str(xx.get('stderr',''))[-1800:]} for xx in r.get('results',[])]}
  data[k]['evidencePath']='actual-verification/'+l+'/result.json'
  data[k]['evidenceSHA256']=sha(E/data[k]['evidencePath']) if (E/data[k]['evidencePath']).exists() else None
 m=read(A/(version+'-manifest.json'));memory=read(A/'team-memory-approved.json')
 dump(A/(label+'-evidence-input.json'),data)
 txt="""你是实际独立测试工程师 T10。此时自己先前独立生成的 test_api.py 与宿主独立 API/SQLite/重启和真实浏览器断言已按提供回执执行；只报告确有结果的层级。根据实际失败与未覆盖情况形成当前版本报告，不虚构通过、不要擅自修复代码。29项原验收范围不因抽样缩小；API测试不能替代UI。若有失败给可定位问题、真实预期与结果、建议原作者（flash或codex）修复；若环境/驱动失败需分类，不冒充业务错。请使用下面两条实际负责人批准的共享项目记忆事实（只限当前项目）；在报告明确相关规则的实际校验，不能读取未批准私有记忆。
返回 JSON {"source_sha256":string,"verdict":"PASS 或 FAIL 或 PARTIAL","summary":string,"actual_results":[{"layer":string,"outcome":string,"evidence":string}],"defects":[{"id":string,"owner":string,"evidence":string,"expected":string,"suggested_fix":string}],"not_executed":[string],"memory_applied":[{"rule_id":string,"check":string}],"method_evidence":[string]}。
"""
 txt+='\n当前实际源摘要：'+m['sourceDigest']+'\n真实批准记忆：'+j(memory)+'\n真实运行回执摘要：'+j(data)
 (H/(label+'.txt')).write_text(txt);print('tester report input',len(txt.encode()))
def consume_tester(label,version):
 p=A/(label+'.json');v=freeze_artifact(label,p);m=read(A/(version+'-manifest.json'));assert v['source_sha256']==m['sourceDigest'] and v['verdict'] in ('PASS','FAIL','PARTIAL')
 accept('T10',label,p,'actual test report from actual run evidence; done means verification reported, not automatic product acceptance')
 return v
def prep_delivery(label,version,host_verdict):
 m=read(A/(version+'-manifest.json'));r=read(current('T10'));state=read(E/'host-state.json')
 txt="""你是实际负责人 T11。请根据当前版本、真实独立测试报告和宿主验收结论形成用户交付汇报。若宿主结果失败/部分未覆盖，明确未达完整交付，不自动第五轮、不给虚假通过。包含实际文件/测试入口、代码版本、真实初次异常和返工、已完成及失败/未验、建议。报告不宣称正式 WillYou 功能已开发。若可运行，请提供明确本机启动命令，实际运行结果以已提供回执为准。
返回 JSON {"source_sha256":string,"delivery_status":"ACCEPTABLE_FIXTURE 或 BLOCKED_OR_PARTIAL","user_report":string,"run_command":string,"test_summary":string,"blockers":[string],"retrospective":[string],"method_evidence":[string]}。
"""
 txt+='\n当前源 SHA：'+m['sourceDigest']+'\n宿主独立结论：'+host_verdict+'\n实际测试报告：'+j(r)+'\n真实运行经历：'+j({'reworks':state['reworks'],'scopedReplans':state.get('scopedReplans'),'oldUnknown':'04-arch-v1','native failures':[(x['label'],x['nativeResult']) for x in state['ops'] if x['nativeResult']!='passed-native-artifact']})
 (H/(label+'.txt')).write_text(txt)
if __name__=='__main__':
 op=sys.argv[1]
 if op=='prepare-integration':prep_integration(*sys.argv[2:])
 elif op=='consume-integration':consume_integration(*sys.argv[2:])
 elif op=='prep-tester':prep_tester_report(sys.argv[2],sys.argv[3],json.loads(sys.argv[4]))
 elif op=='consume-tester':print(consume_tester(*sys.argv[2:])['verdict'])
 elif op=='prep-delivery':prep_delivery(*sys.argv[2:])
