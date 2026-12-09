#!/usr/bin/env python3
"""Lead-approved distinct small reviews for current A/B. Prior unknown/budget errors
stay closed and are never reissued; all four exact scopes must have strict PASS."""
import sys,json,hashlib,difflib,ast
from pathlib import Path
from host_state import E,ROOT,read,freeze_artifact,transaction,event,invoke,review,accept,PLAN
from phases import current
A=E/'artifacts';H=ROOT/'harness'
S={
 'T07-SERVICE':('T07','spec','46-spec-b-service'),
 'T07-UI-TEST':('T07','spec','47-spec-b-ui-test'),
 'T08-A-TXN':('T08','standard','48-engineering-a-txn'),
 'T08-B-IDEMPOTENCY':('T08','standard','49-engineering-b-idempotency')
}
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def h(s):return hashlib.sha256(s.encode()).hexdigest()
def j(o):return json.dumps(o,ensure_ascii=False,separators=(',',':'))
def dump(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def accept_plan():
 p=A/'45-lead-review-replan.json';v=freeze_artifact('45-lead-review-replan',p);r=read(E/'turns/45-lead-review-replan/result.json')
 assert r['role']=='lead' and r['cleanupVerified'] and v['decision']=='REPLAN'
 assert v['a_target_sha']==sha(current('T03')) and v['b_target_sha']==sha(current('T04'))
 assert v['preserve_previous_failures'] is True and v['limits_unchanged'] is True
 assert len(v['scope_ids'])==4 and set(v['scope_ids'])==set(S)
 assert set(x['scope_id'] for x in v['scope_contracts'])==set(S)
 # Manager returned descriptive role aliases; map to the exact original same owner,
 # not a new instance or a model substitution.
 alias={'spec-b-reviewer':'spec','engineering-reviewer-flash':'standard'}
 assert all(alias.get(x['owner'])==S[x['scope_id']][1] for x in v['scope_contracts'])
 u=read(E/'s1-spec-unknown-reconciliation.json');b=read(E/'turns/44-engineering-review/result.json')
 assert u['originalOperation']=='43-spec-b-v3' and u['noOriginalReissue'] and u['cleanupVerified']
 assert any(x['type']=='turn_aborted' for x in u['events']) and not any(x['type'] in ('task_complete','turn_completed') for x in u['events'])
 assert b['status']=='terminal-not-accepted' and b['resultKind']=='error_max_budget_usd' and b['cleanupVerified'] and not b['artifact']
 with transaction() as s:
  assert s['status']['T07']=='blocked-unknown' and s['status']['T08']=='blocked-native-terminal' and not s['active']
  assert s['status']['T06']=='done'
  for task,label in [('T07','43-spec-b-v3'),('T08','44-engineering-review')]:
   prior=next(x for x in reversed(s['ops']) if x['task']==task);assert prior['label']==label and prior['cleanup']
   s['status'][task]='pending'
  s['scopedReviewS1']={'leadOperation':'45-lead-review-replan','planSHA256':sha(p),'aTargetSHA':v['a_target_sha'],'bTargetSHA':v['b_target_sha'],'scopes':{x:{'task':S[x][0],'owner':S[x][1],'label':S[x][2]} for x in S},'priorFailureOps':['43-spec-b-v3','44-engineering-review'],'results':{}}
  event(s,'s1-distinct-scoped-review-plan-approved',decisionOp='45-lead-review-replan',scopes=list(S),priorFailures=s['scopedReviewS1']['priorFailureOps'],noOriginalReissue=True)
 print('accepted exact lead plan four scope IDs')
def exact(s,ns):
 tr=ast.parse(s);lines=s.splitlines()
 nodes=[n for n in ast.walk(tr) if isinstance(n,(ast.FunctionDef,ast.ClassDef)) and n.name in ns]
 return [{'name':n.name,'line':min([getattr(d,'lineno',n.lineno) for d in getattr(n,'decorator_list',[])]+[n.lineno]),'source':'\n'.join(lines[min([getattr(d,'lineno',n.lineno) for d in getattr(n,'decorator_list',[])]+[n.lineno])-1:n.end_lineno])} for n in sorted(nodes,key=lambda x:x.lineno)]
def info(n):
 return read(E/'actual-verification'/n/'result.json')
def test_summary(n):
 q=info(n);return {k:q[k] for k in ('passed','total','exit','fatal','allRunPassed') if k in q}
def prepare(scope):
 task,role,label=S[scope];state=read(E/'host-state.json');plan=state['scopedReviewS1']
 ap,bp=current('T03'),current('T04');assert plan['aTargetSHA']==sha(ap) and plan['bTargetSHA']==sha(bp)
 a,b=read(ap),read(bp);old=read(A/'codex-implementation-v1.json')
 src={x['path']:x['content'] for x in b['files']};prev={x['path']:x['content'] for x in old['files']}
 assert set(src)==set(prev);manifest={k:{'old':h(prev[k]),'now':h(src[k]),'unchanged':src[k]==prev[k]} for k in sorted(src)}
 a_src={x['path']:x['content'] for x in a['files']};design=read(current('T01'));spec=read(E/'spec-v1.json')
 prior=read(A/'37-spec-b.json');assert prior['verdict']=='FAIL' and prior['target_sha256']==sha(A/'codex-implementation-v1.json')
 diff={k:'\n'.join(difflib.unified_diff(prev[k].splitlines(),src[k].splitlines(),fromfile=k+' v1',tofile=k+' v3',n=5)) for k in src if src[k]!=prev[k]}
 expected={'web/server.py','web/static/app.js','tests/test_b_http.py','tests/test_b_queries.py','tests/test_b_restart.py','tests/test_b_browser.py'}
 assert set(diff)==expected
 header=f"""你是负责人真实45方案指定的独立评审成员。只审核该新范围 {scope}，针对当前精确版本，旧43/44失败不得重发或算通过。真实宿主测试证据非你亲测；不得修改源码或扩大已冻结范围。明确 PASS 或有可定位合同阻塞的 FAIL（具体证据和最小修复），简洁给覆盖限制。"""
 if role=='spec':
  base={'priorFullBReviewOp':'37-spec-b','priorFullBVersionSHA':prior['target_sha256'],'priorFullBReviewObservedRuntime':True,'priorFullReviewIssues':prior['issues'],'currentManifestOldVsNew':manifest,
        'changesAreExactDiffsNotWholeCode':True,'hostRuntimeSelection':'B-v1全运行时已由同一配置独立审阅；本次负责人指定 v1→v3 增量；未改源码以精确hash绑定。43无最终回执不计。'}
  if scope=='T07-SERVICE':
   base['diff']={k:diff[k] for k in ['web/server.py']}
   base['currentRelevantNewDefinitions']=exact(src['web/server.py'],['_with_low_stock','_failure','_get','_write'])
   base['currentAExactClockErrorClass']=exact(a_src['inventory/errors.py'],['ClockRegressionError'])
   base['rules']=[x for x in spec['business_rules'] if x['id'] in ('R05','R06','R09','R10','R11','R12','R13','R18','R23')]
   base['api']=[x for x in design['api_contracts'] if x['id'] in ('API-04','API-06','API-07','API-08','API-ERR')]
   base['actualCurrentDiagnostics']={k:test_summary(k) for k in ['s1-a4b3-api','s1-a4b3-team','s1-a4b3-self']}
   base['sameRuntimeEarlierExtraDiagnostics']={k:test_summary(k) for k in ['diag-a4b2-defects','diag-a4b2-number','diag-a4b2-id']}
   base['actualClockRegressionChecks']=[{'id':x['id'],'passed':x['passed'],'actual':x.get('actual')} for x in info('s1-a4b3-api')['checks'] if 'clock' in x['id']]
   base['reminder']='当前 A-v4 的实际时钟异常已按冻结文案修复且独立复审通过，并由 B 现有错误映射透传；核对当前配对契约及真实HTTP，而不是机械要求再重复定义同一文案。'
  else:
   base['diff']={k:diff[k] for k in diff if k!='web/server.py'}
   base['ui_contracts']=design['ui_contracts']
   base['actualCurrentDiagnostics']={k:test_summary(k) for k in ['s1-a4b3-api','s1-a4b3-ui','s1-a4b3-self','s1-a4b3-author-browser','s1-a4b3-team']}
   base['authorBrowserSeparate']=info('s1-a4b3-author-browser')['stderr'][-800:]
   base['actualCurrentSelfTestSummary']=[{'name':x['name'],'exit':x.get('exit'),'notExecuted':x.get('notExecuted')} for x in info('s1-a4b3-self')['results']]
   base['priorRouteObservation']=info('diag-a4b2-readonly-route')['actual']
   base['oldUiDriverIssue']='旧 AC10 筛选、编辑异步加载为宿主驱动前置；同版修正驱动后实际16/16，当前B-v3再次实际16/16。原Python浏览器不再skip：单独实际执行1/1。'
   base['sameRuntimeEarlierStatsDateError']=test_summary('diag-a4b2-stats-edge')
  schema='{"scope_id":string,"target_sha256":string,"verdict":"PASS 或 FAIL","issues":[{"id":string,"severity":string,"path":string,"evidence":string,"expected":string,"rule_id":string,"repair":string}],"checks":[{"rule":string,"finding":string}],"limitations":[string],"method_evidence":[string]}'
  txt=header+'\n这是 B 规格增量中的一个正式范围，两个范围都需独立 PASS 才算该版本通过。B 产物SHA（逐字回填）：'+sha(bp)+'\n严格简洁JSON '+schema+'\n范围证据：'+j(base)
 else:
  if scope=='T08-A-TXN':
   chosen={'inventory/db.py':exact(a_src['inventory/db.py'],['open_db','write_tx']),
           'inventory/movements.py':exact(a_src['inventory/movements.py'],['_apply','_last','_clock_regressed'])}
   rules='BEGIN IMMEDIATE→读/检查/写/COMMIT；异常ROLLBACK重抛；锁内单次UTC时间、拒绝回拨；库存及流水原子，不足失败无写；成功响应已持久化。'
   context={'exactCode':chosen,'sourceSHA256':{p:h(a_src[p]) for p in chosen},'actualHostChecks':'当前A-v4完整规格第四轮41 PASS；当前API31/31、并发和回拨均实测。'}
  else:
   # Small targeted engineering scope, whole cache implementation and exact
   # exception/connection boundaries plus precise canonical/dispatch call seam.
   s=src['web/server.py'];lines=s.splitlines()
   i=next(i for i,x in enumerate(lines) if 'fields = {key: value' in x);z=next(i for i,x in enumerate(lines[i:],i) if 'body_hash = hashlib.sha256' in x)
   k=next(i for i,x in enumerate(lines) if 'return self.server.idempotency.run(' in x)
   ex=['\n'.join(lines[i:z+1]),'\n'.join(lines[k:k+3])]
   context={'idempotencyFullSource':src['web/idempotency.py'],'httpCompleteFailure':exact(s,['_failure']),'httpCompleteDispatch':exact(s,['_dispatch']),'httpCanonicalAndCacheCallExactExcerpts':ex,'sourceSHA256':{p:h(src[p]) for p in ('web/idempotency.py','web/server.py')},'actualHostChecks':'当前真实API31/31、团队17/17、原作者自测25/25；B-v3仅测试改；不声称全文件逐行工程审查。'}
   rules='进程内 request_id 幂等：同ID同route/body仅一次，冲突409；失败5xx不缓存；pending不能提前驱逐；缓存10分钟/1000条。明确HTTP错误和连接关闭；不要求跨重启持久去重。'
  schema='{"scope_id":string,"target_a_sha256":string,"target_b_sha256":string,"verdict":"PASS 或 FAIL","issues":[{"id":string,"path":string,"evidence":string,"repair":string}],"findings":[string],"limitations":[string],"method_evidence":[string]}'
  txt=header+'\n你是独立标准评审例而非开发 Flash。当前短工程范围，仅检查这些完整定义和明确标记摘录。不要给长推理，只返回精简JSON和实际方法凭据。A SHA:'+sha(ap)+'；B SHA:'+sha(bp)+'。\n相关冻结合同：'+rules+'\n严格JSON '+schema+'\n'+j(context)
 (H/(label+'.txt')).write_text(txt);print(scope,'prompt bytes',len(txt.encode()))
def invoke_scope(scope):
 task,role,label=S[scope];s=read(E/'host-state.json');p=s['scopedReviewS1']
 assert p['scopes'][scope]['label']==label and p['aTargetSHA']==sha(current('T03')) and p['bTargetSHA']==sha(current('T04'))
 assert scope not in p['results'] and not (E/'turns'/label/'result.json').exists()
 r=invoke(task,label,['code-review'],(H/(label+'.txt')).read_text(),None,'45 actual lead approved distinct '+scope+'; same current artifact; not a replay')
 print(scope,r['status'])
 if r['status']=='passed-native-artifact':
  path=A/(label+'.json');v=freeze_artifact(label,path)
  assert v['scope_id']==scope and v['verdict'] in ('PASS','FAIL') and (v['verdict']=='PASS' or v['issues'])
  if task=='T07':assert v['target_sha256']==p['bTargetSHA']
  else:assert v['target_a_sha256']==p['aTargetSHA'] and v['target_b_sha256']==p['bTargetSHA']
  with transaction() as s:
   assert s['status'][task]=='native-ready';s['scopedReviewS1']['results'][scope]={'operation':label,'path':str(path.relative_to(ROOT)),'sha256':sha(path),'verdict':v['verdict']}
   event(s,'s1-distinct-scope-receipt',scope=scope,operation=label,verdict=v['verdict'])
 else:
  with transaction() as s:
   s['scopedReviewS1']['results'][scope]={'operation':label,'status':r['status'],'cleanup':r.get('cleanupVerified')}
def finalize(task):
 s=read(E/'host-state.json');plan=s['scopedReviewS1'];scopes=[k for k in S if S[k][0]==task]
 receipts=[plan['results'].get(k) for k in scopes];assert all(receipts)
 # Native failure or missing final is NOT a formal FAIL/PASS. Keep blocked status.
 if not all(x.get('verdict') in ('PASS','FAIL') for x in receipts):
  print(task,'blocked native incomplete',receipts);return
 vs=[read(ROOT/x['path']) for x in receipts];verdict='PASS' if all(x['verdict']=='PASS' for x in vs) else 'FAIL'
 target=plan['bTargetSHA'];combined={'verdict':verdict,'scopeReceipts':receipts,'issues':[y for v in vs for y in v['issues']],'limitations':[y for v in vs for y in v['limitations']],'leadPlanSHA256':plan['planSHA256']}
 if task=='T07':
  combined.update({'target_sha256':target,'checks':[y for v in vs for y in v['checks']],'scope':'actual same independent reviewer two distinct incremental scopes against prior full B review and exact changes; not a full re-read'})
  p=A/'s1-spec-b-combined.json';dump(p,combined)
  print('T07 formal combined',review('T07','T04',verdict,receipts[-1]['operation'],p))
 else:
  combined.update({'target_a_sha256':plan['aTargetSHA'],'target_b_sha256':target,'findings':[y for v in vs for y in v['findings']],'scope':'actual same distinct engineering reviewer two short targeted critical engineering scopes; not whole code audit'})
  p=A/'s1-engineering-combined.json';dump(p,combined)
  if verdict=='PASS':accept('T08',receipts[-1]['operation'],p,'both lead-authorized current-version engineering scopes passed')
  else:
   with transaction() as s:
    s['status']['T08']='needs-review';s.setdefault('engineeringReviewFailures',[]).append({'operation':receipts[-1]['operation'],'sha256':sha(p),'issues':combined['issues'],'targets':[plan['aTargetSHA'],target]})
    event(s,'engineering-review-fail',task='T08',operation=receipts[-1]['operation'])
  print('T08 formal combined',verdict)
if __name__=='__main__':
 op=sys.argv[1]
 if op=='accept-plan':accept_plan()
 elif op=='prepare':
  for scope in sys.argv[2:] or S:prepare(scope)
 elif op=='invoke':invoke_scope(sys.argv[2])
 elif op=='finalize':finalize(sys.argv[2])
