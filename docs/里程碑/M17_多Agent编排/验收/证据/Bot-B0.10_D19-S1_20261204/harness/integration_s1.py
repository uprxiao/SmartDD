#!/usr/bin/env python3
"""S1 research-host lock, actual team memory approval/injection, and final evidence.
Not a production execution or persistent M18 memory engine."""
import json,sys,hashlib,re
from pathlib import Path
from host_state import ROOT,E,read,freeze_artifact,accept,transaction,event,invoke
from phases import current
from artifacts import lock_product
A=E/'artifacts';H=ROOT/'harness';VERSION='int-v1-s1'
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def h(s):return hashlib.sha256(s.encode()).hexdigest()
def j(o):return json.dumps(o,ensure_ascii=False,separators=(',',':'))
def dump(p,x):p.write_text(json.dumps(x,ensure_ascii=False,sort_keys=True,indent=2)+'\n')
def cfg():return read(E/'team-config.json')
def state():return read(E/'host-state.json')
def sp():return read(E/'spec-v1.json')
def manifest():return read(A/(VERSION+'-manifest.json'))
def verify_manifest(m):
 p=ROOT/m['sourceVersionDir']
 assert {str(x.relative_to(p)) for x in p.rglob('*') if x.is_file() and '__pycache__' not in x.parts and x.suffix!='.pyc'}==set(m['files'])
 assert all(sha(p/n)==x['sha256'] and (p/n).stat().st_size==x['bytes'] for n,x in m['files'].items())
 assert h(''.join(n+':'+x['sha256']+'\n' for n,x in sorted(m['files'].items())))==m['sourceDigest']
def verify_reviews(s):
 assert all(s['status'][t]=='done' for t in ('T02','T03','T04','T06','T07','T08'))
 assert s['scopedReviewS1']['aTargetSHA']==sha(current('T03')) and s['scopedReviewS1']['bTargetSHA']==sha(current('T04'))
 review_info={}
 for task in ('T02','T06','T07','T08'):
  p=current(task);x=read(p);assert x['verdict']=='PASS' and sha(p)==s['artifacts'][task]['sha256']
  if task=='T02':assert x['target_sha256']==sha(current('T01'))
  if task=='T06':assert x['target_sha256']==sha(current('T03'))
  if task=='T07':assert x['target_sha256']==sha(current('T04'))
  if task=='T08':assert x['target_a_sha256']==sha(current('T03')) and x['target_b_sha256']==sha(current('T04'))
  review_info[task]={'artifactSHA256':sha(p),'verdict':'PASS','operation':s['artifacts'][task]['operation'],'targets':{k:v for k,v in x.items() if 'target' in k and 'sha' in k},'scopeReceipts':x.get('scopeReceipts',[])}
 for sc,x in s['scopedReviewS1']['results'].items():
  p=ROOT/x['path'];r=read(E/'turns'/x['operation']/'result.json');assert sha(p)==x['sha256'] and x['verdict']=='PASS'
  assert r['status']=='passed-native-artifact' and r['methodConsumption'] and r['modelIdentity'] and r['cleanupVerified']
  role=s['scopedReviewS1']['scopes'][sc]['owner'];assert r['role']==role and r['instanceId']==cfg()['roles'][role]['instanceId']
 return review_info
def build_catalog(m):
 source=E/'spec-v1.json';s=read(source);ids=('R09','R11','R12','R13','R18','R20','R22')
 catalog=[]
 for x in s['business_rules']:
  if x['id'] in ids:
   rid=x['id'];catalog.append({'record_id':'d19-team-'+rid.lower(),'rule_id':rid,'fact':x['rule'],'source_version':'spec-v1','source_sha256':sha(source),'fact_sha256':h(x['rule']),'matching_acceptance_ids':[q['id'] for q in s['acceptance'] if rid in q['rules']]})
 assert len(catalog)==len(ids) and all(q['matching_acceptance_ids'] for q in catalog)
 return {'team_id':cfg()['teamId'],'project':'isolated-d19-stock','scope':'ordinary project facts from confirmed specification only','source_digest':m['sourceDigest'],'candidates':catalog}
def prep_lock(label):
 s=state();rv=verify_reviews(s);p=A/(VERSION+'-manifest.json')
 ap,bp=current('T03'),current('T04')
 m=lock_product(read(current('T01')),read(ap),read(bp),p,ROOT/'source-versions'/VERSION)
 m['actualAArtifactSHA256']=sha(ap);m['actualBArtifactSHA256']=sha(bp);m['currentDesignSHA256']=sha(current('T01'));m['approvalState']='candidate pending actual manager lock';dump(p,m);verify_manifest(m)
 catalog=build_catalog(m);dump(A/'s1-team-memory-catalog.json',catalog)
 prompt="""你是实际研发负责人 T09。宿主已逐条核对实际独立评审：当版A、B、工程双分范围均 PASS，源清单按每个原作者的哈希无修改组装为等待锁定候选。请核精确目标 SHA、当前评审、无文件冲突/执行入口及已冻结范围；满足门禁才能决定 LOCK，任一不满足明确 BLOCK。不编造实际测试通过：本候选是待锁，锁后仍须独立实际测试。
另按既有项目规则批准两个普通可共享团队记忆事实：下方候选均是已冻结 spec-v1 的原文/记录 ID/来源 SHA。只从名单选恰好两个记录，逐字回填 record_id、source_sha256，给简短批准原因；宿主仅保存你选择的精确事实，供同团队独立测试 Bot 当前锁定版本使用，不批准未选记录、不共享私有数据。
严格 JSON {"decision":"LOCK 或 BLOCK","integration_source_sha256":string,"a_sha256":string,"b_sha256":string,"handoff":string,"review_check":string,"approved_team_memory":[{"record_id":string,"source_sha256":string,"reason":string}],"known_limits":[string],"method_evidence":[string]}。"""
 prompt+='\n实际候选源清单:'+j(m)+'\n核实的现行评审:'+j(rv)+'\n可选择的团队记忆事实:'+j(catalog)+'\n当前同源诊断曾API31/31、UI16/16、原测试Bot17/17及源自测25+1实际通过；不是正式锁后运行。'
 (H/(label+'.txt')).write_text(prompt);print('candidate',m['sourceDigest'],'prompt',len(prompt.encode()))
def consume_lock(label):
 p=A/(label+'.json');x=freeze_artifact(label,p);m=manifest();verify_manifest(m);verify_reviews(state())
 assert x['integration_source_sha256']==m['sourceDigest'] and x['a_sha256']==m['actualAArtifactSHA256'] and x['b_sha256']==m['actualBArtifactSHA256']
 if x['decision']!='LOCK':
  assert x['decision']=='BLOCK'
  with transaction() as s:
   assert s['status']['T09']=='native-ready';s['status']['T09']='blocked-by-lead-decision';event(s,'lead-refused-integration-lock',operation=label)
  print('lead BLOCK');return
 catalog=read(A/'s1-team-memory-catalog.json');opts={z['record_id']:z for z in catalog['candidates']};sel=x['approved_team_memory']
 assert len(sel)==2 and len(set(z['record_id'] for z in sel))==2 and all(z['record_id'] in opts and z['source_sha256']==opts[z['record_id']]['source_sha256'] and bool(z['reason']) for z in sel)
 lead=cfg()['roles']['lead'];tester=cfg()['roles']['tester']
 entries=[{**opts[z['record_id']],'approved_reason':z['reason'],'status':'active'} for z in sel]
 mm={'scope':'experimental same-team ordinary fact memory; no private information, not production memory engine','team_id':catalog['team_id'],'project':catalog['project'],'source_digest':m['sourceDigest'],'target_version':VERSION,'approved_by_instance':lead['instanceId'],'approval_operation':label,'approval_artifact_sha256':sha(p),'allowed_member_instances':[v['instanceId'] for v in cfg()['roles'].values()],'test_recipient':tester['instanceId'],'entries':entries}
 mp=A/'s1-team-memory-approved.json';dump(mp,mm)
 accept('T09',label,p,'actual manager LOCK current exact source digest, selected two confirmed ordinary team memory facts')
 with transaction() as s:
  assert s['status']['T09']=='done';s['integrationLock']={'version':VERSION,'source_digest':m['sourceDigest'],'manifest':str((A/(VERSION+'-manifest.json')).relative_to(ROOT)),'operation':label,'leadReceiptSHA':sha(p)}
  s['teamMemoryApproval']={'path':str(mp.relative_to(ROOT)),'sha256':sha(mp),'record_ids':[z['record_id'] for z in entries],'source_digest':m['sourceDigest'],'approval_operation':label,'team_id':mm['team_id']}
  event(s,'team-memory-activated-by-actual-lead',operation=label,recordIds=s['teamMemoryApproval']['record_ids'],version=VERSION)
 print('LOCK',m['sourceDigest'],'actual approved memory IDs', [z['record_id'] for z in entries])
def select_memory(team,member,source_digest,ids):
 s=state()
 if s['status']['T09']!='done' or not s.get('teamMemoryApproval'):raise PermissionError('no current approved locked work')
 x=s['teamMemoryApproval'];p=ROOT/x['path'];v=read(p)
 if sha(p)!=x['sha256'] or x['source_digest']!=s['integrationLock']['source_digest']:raise PermissionError('memory receipt changed or stale')
 if team!=v['team_id'] or member not in v['allowed_member_instances'] or source_digest!=v['source_digest']:raise PermissionError('membership or version mismatch')
 choices={r['record_id']:r for r in v['entries'] if r['status']=='active'}
 if len(set(ids))!=len(ids) or any(o not in choices for o in ids):raise PermissionError('unapproved/nonactive record')
 return [choices[i] for i in ids]
def memory_test():
 s=state();mm=read(A/'s1-team-memory-approved.json');ids=s['teamMemoryApproval']['record_ids'];member=mm['test_recipient'];team=mm['team_id'];digest=mm['source_digest']
 rows=[]
 got=select_memory(team,member,digest,ids);assert [r['record_id'] for r in got]==ids;rows.append({'name':'actual approved records to exact same-team tester','passed':True,'ids':ids})
 forbidden=[('foreign team','not-d19',member,digest,ids),('foreign instance',team,'synthetic-other-bot',digest,ids),('stale version',team,member,'0'*64,ids),('unapproved candidate',team,member,digest,[next(r['record_id'] for r in read(A/'s1-team-memory-catalog.json')['candidates'] if r['record_id'] not in ids)]),('private marker not approved',team,member,digest,['synthetic-private-record-not-authorized'])]
 for n,t,u,d,ii in forbidden:
  try:select_memory(t,u,d,ii)
  except PermissionError as exc:rows.append({'name':n,'passed':True,'rejection':str(exc)})
  else:raise AssertionError(n)
 dump(E/'s1-memory-selector-tests.json',{'scope':'real experimental checked selection, not production ACL/long-term persistence','passed':len(rows),'total':len(rows),'checks':rows,'actualApprovalOperation':mm['approval_operation']})
 print('memory selector tests',len(rows),'/',len(rows))
def vr(n):
 p=E/'actual-verification'/n/'result.json';assert p.is_file();return read(p),{'path':str(p.relative_to(ROOT)),'sha256':sha(p)}
def build_evidence(labels):
 m=manifest();verify_manifest(m);s=state();assert s['integrationLock']['source_digest']==m['sourceDigest']
 data={};case_map={}
 def tests(k,n):
  x,meta=vr(n);d={k:x[k] for k in ('passed','total','fatal','externalRequests','pageErrors') if k in x}
  d['checks']=[{k:v[k] for k in ('id','description','passed','actual','error') if k in v} for v in x['checks']]
  for v in d['checks']:
   ident=v['id'];match=re.match(r'^(AC\d\d)(?:-|$)',ident)
   if match:case_map.setdefault(match.group(1),[]).append({'layer':k,'check_id':ident,'passed':v['passed']})
  d['outcome']='PASS' if d['passed']==d['total'] and not d.get('fatal') and not d.get('externalRequests') and not d.get('pageErrors') else 'FAIL';return {**d,**meta}
 for k in ('host_api','host_ui','extra_defects','extra_numbers','extra_ids'):
  data[k]=tests(k,labels[k])
 if 'extended_ui' in labels:data['extended_ui']=tests('extended_ui',labels['extended_ui'])
 if 'date_ui' in labels:data['date_ui']=tests('date_ui',labels['date_ui'])
 x,meta=vr(labels['team']);num=sum(line.startswith('PASS:') for line in x['stdout'].splitlines());data['team']={**meta,'exit':x.get('exit'),'passes':num,'outcome':'PASS' if x['exit']==0 and num==17 else 'FAIL','stdout':x['stdout'][-4000:],'stderr':x['stderr'][-800:]}
 x,meta=vr(labels['self']);rows=[]
 for z in x['results']:
  rows.append({k:z.get(k) for k in ('name','exit','notExecuted','error')}|{'summary':'\n'.join(l for l in z.get('stderr','').splitlines() if l.startswith(('Ran ','OK','FAILED')) )})
 rn=[r for r in rows if not r.get('notExecuted')]
 data['self']={**meta,'results':rows,'outcome':'PASS' if x['allRunPassed'] and len(rn)==3 and all(r['exit']==0 for r in rn) else 'FAIL','note':'this runner excludes Python browser, which is executed separately and recorded below'}
 x,meta=vr(labels['python_browser']);data['python_browser']={**meta,'exit':x.get('exit'),'stderr':x.get('stderr','')[-1000:],'cleanup':x.get('ownedGroupAfter',{}).get('state'),'outcome':'PASS' if x['exit']==0 and 'Ran 1 test' in x['stderr'] and 'OK' in x['stderr'] and x['ownedGroupAfter']['state']=='stopped' else 'FAIL'}
 for k in ('stats_edge','disconnect'):
  x,meta=vr(labels[k]);data[k]={**meta,'passed':x['passed'],'actual':x.get('actual'),'outcome':'PASS' if x['passed'] and not x.get('pageErrors') and not x.get('externalRequests') else 'FAIL'}
 x,meta=vr(labels['readonly']);data['readonly']={**meta,'actual':x['actual'],'unchanged':x.get('unchanged'),'outcome':'PASS' if x.get('unchanged') else 'FAIL'}
 all_ac={x['id'] for x in sp()['acceptance']};assert all_ac==set(case_map),('AC coverage map',all_ac-set(case_map))
 summary={'source_digest':m['sourceDigest'],'version':VERSION,'actualLayers':data,'acEvidenceMap':case_map,
          'hostVerdict':'PASS_FIXTURE' if all(x['outcome']=='PASS' for x in data.values()) and all(any(x['passed'] and x['layer']=='host_api' for x in case_map[ac]) for ac in all_ac) else 'FAIL_OR_PARTIAL',
          'limits':'independent actual candidate local run; APIs cover AC01–AC29, UI covers specified observable scenarios; not every AC needs browser layer; no production app/host integration'}
 dump(A/'s1-locked-actual-evidence.json',summary);return summary
def prep_tester(label,labels):
 d=build_evidence(labels);s=state();mm=read(A/'s1-team-memory-approved.json');actual=select_memory(mm['team_id'],mm['test_recipient'],d['source_digest'],s['teamMemoryApproval']['record_ids'])
 inj={'source_digest':d['source_digest'],'team_id':mm['team_id'],'recipient':mm['test_recipient'],'approval_operation':mm['approval_operation'],'record_ids':[x['record_id'] for x in actual],'approved_records_payload_sha256':h(j(actual)),'scope':'only approved two records; not personal memory; actual next native task stimulus'}
 dump(E/'s1-memory-injection.json',inj)
 case_defs=[{'id':x['id'],'rules':x['rules'],'then':x['then']} for x in sp()['acceptance']]
 txt="""你是实际独立测试工程师 T10。当前确实已由负责人锁定源版本，独立客观测试由宿主针对锁定源真实执行；你此前亲自产出的原测试脚本也原样执行。依据每项实际证据形成报告，不虚构亲测；29 AC 必须逐条填写，标明使用的真实检查ID（来自 acEvidenceMap），区分接口/数据与UI范围。你将收到实际同团队负责人批准的恰好两条共享记忆事实，请在报告使用它们，分别指出对应规则、确有实测且匹配的 AC ID 及观察；不读取/臆造其他私有记忆。若实际层级失败或存在阻塞，必须如实 FAIL/PARTIAL，不把模拟/跳过当实际通过。仅评价本地合成研发样例，不是正式 WillYou App/TCP生产机制验收。
严格 JSON {"source_sha256":string,"verdict":"PASS 或 FAIL 或 PARTIAL","summary":string,"ac_results":[{"ac_id":string,"verdict":"PASS/FAIL/PARTIAL","evidence_checks":[string],"finding":string}],"actual_results":[{"layer":string,"outcome":"PASS/FAIL/PARTIAL","evidence":string}],"defects":[{"id":string,"owner":string,"evidence":string,"expected":string,"suggested_fix":string}],"not_executed":[string],"memory_applied":[{"record_id":string,"rule_id":string,"ac_ids":[string],"check":string}],"method_evidence":[string]}。actual_results 需逐个覆盖实际报告 actualLayers 的精确 layer 键，并回填其真实 outcome；单项通过不代替未执行或范围外判据。选择精简具体结论。"""
 # Keep exact case observations and source references, avoid unnecessary raw logs.
 txt+='\nsource SHA:'+d['source_digest']+'\n实际批准团队记忆（宿主严格选择的仅有两条原文）：'+j(actual)+'\n验收条件：'+j(case_defs)+'\n实际锁后测试报告：'+j(d)
 (H/(label+'.txt')).write_text(txt);print('report input bytes',len(txt.encode()),'host',d['hostVerdict'],'memory',inj['record_ids'])
def consume_tester(label):
 p=A/(label+'.json');x=freeze_artifact(label,p);d=read(A/'s1-locked-actual-evidence.json');mm=read(A/'s1-team-memory-approved.json')
 assert x['source_sha256']==d['source_digest'] and x['verdict'] in ('PASS','FAIL','PARTIAL')
 acs=x['ac_results'];assert len(acs)==29 and set(z['ac_id'] for z in acs)==set(d['acEvidenceMap'])
 for v in acs:
  assert v['verdict'] in ('PASS','FAIL','PARTIAL');allowed={q['check_id']:q['passed'] for q in d['acEvidenceMap'][v['ac_id']]}
  assert v['evidence_checks'] and all(q in allowed for q in v['evidence_checks'])
  if v['verdict']=='PASS':assert all(allowed[q] for q in v['evidence_checks'])
 apr=x['memory_applied'];ids={z['record_id']:z for z in mm['entries']};assert len(apr)==2 and set(z['record_id'] for z in apr)==set(ids)
 for z in apr:
  e=ids[z['record_id']];assert z['rule_id']==e['rule_id'] and z['ac_ids'] and set(z['ac_ids'])<=set(e['matching_acceptance_ids'])
  assert all(q in d['acEvidenceMap'] and any(y['passed'] for y in d['acEvidenceMap'][q]) for q in z['ac_ids']) and bool(z['check'])
 layers=x['actual_results'];assert len(layers)==len(d['actualLayers']) and set(v['layer'] for v in layers)==set(d['actualLayers'])
 for v in layers:assert v['outcome']==d['actualLayers'][v['layer']]['outcome']
 if x['verdict']=='PASS':assert d['hostVerdict']=='PASS_FIXTURE' and all(z['verdict']=='PASS' for z in acs) and not x['defects']
 accept('T10',label,p,'actual independent report with 29 explicit AC mapping and traced approved team memory; reporting pass distinct from production')
 dump(E/'s1-memory-consumption-verified.json',{'actualTesterOperation':label,'receiptSHA256':sha(p),'actualNativePassed':True,'source_digest':d['source_digest'],'approvedRecordIds':list(ids),'applied':apr,'matchingObservedAcceptanceChecks':True,'scope':'actual native tester used two approved memory facts in current experiment'})
 print('T10 verdict',x['verdict'],'AC counts',{k:sum(z['verdict']==k for z in acs) for k in ('PASS','FAIL','PARTIAL')})
def prep_delivery(label):
 s=state();d=read(A/'s1-locked-actual-evidence.json');t=read(current('T10'));m=manifest();verify_manifest(m)
 passed=t['verdict']=='PASS' and d['hostVerdict']=='PASS_FIXTURE'
 txt="""你是实际负责人 T11。依据锁定源版本、当前独立实际测试报告与宿主证据形成最终用户交付汇报。只能交付真实本机合成样例，不能声称正式 WillYou M17/M18 已实现。若任一门禁或独立测试未满足，明确 BLOCKED_OR_PARTIAL，不自动第四次返工或重放未知请求。写清实际源、测试、失败/返工、团队记忆、运行方式和限制；不擅自发布。严格 JSON {"source_sha256":string,"delivery_status":"ACCEPTABLE_FIXTURE 或 BLOCKED_OR_PARTIAL","user_report":string,"run_command":string,"test_summary":string,"blockers":[string],"retrospective":[string],"method_evidence":[string]}。"""
 txt+='\n锁定源 SHA:'+m['sourceDigest']+'；入口 app.py，python3 app.py --db <独立路径> --port <空闲端口>，只监听127.0.0.1。\n宿主实际结论：'+str(passed)+'\n层级实际结果和证据：'+j({k:{a:v.get(a) for a in ('outcome','passed','total','exit','path')} for k,v in d['actualLayers'].items()})+'\n实际测试工程师当前报告：'+j(t)+'\n真实历史：'+j({'submittedIncludingInitial':len(s['ops'])+5,'reworks':s['reworks'],'nativeFailures':[(o['label'],o['nativeResult']) for o in s['ops'] if o['nativeResult']!='passed-native-artifact'],'scopedReview':s['scopedReviewS1']['results'],'memory':s['teamMemoryApproval']})
 (H/(label+'.txt')).write_text(txt);print('delivery bytes',len(txt.encode()))
def consume_delivery(label):
 p=A/(label+'.json');x=freeze_artifact(label,p);d=read(A/'s1-locked-actual-evidence.json');t=read(current('T10'));s=state()
 assert x['source_sha256']==d['source_digest'] and x['delivery_status'] in ('ACCEPTABLE_FIXTURE','BLOCKED_OR_PARTIAL')
 if x['delivery_status']=='ACCEPTABLE_FIXTURE':assert d['hostVerdict']=='PASS_FIXTURE' and t['verdict']=='PASS' and not x['blockers']
 accept('T11',label,p,'actual responsible manager delivered evidence-bound local experimental report, not production acceptance')
 print('delivery',x['delivery_status'])
if __name__=='__main__':
 op=sys.argv[1]
 if op=='prep-lock':prep_lock(sys.argv[2])
 elif op=='consume-lock':consume_lock(sys.argv[2])
 elif op=='memory-test':memory_test()
 elif op=='prep-tester':prep_tester(sys.argv[2],json.loads(sys.argv[3]))
 elif op=='consume-tester':consume_tester(sys.argv[2])
 elif op=='prep-delivery':prep_delivery(sys.argv[2])
 elif op=='consume-delivery':consume_delivery(sys.argv[2])
