#!/usr/bin/env python3
"""Independent read-only A066 post-close evidence. Never restart App or reissue a key.
All-five actual UI observations/normal original exit are required to verify local budget
diagnostic E. Even success is not whole A066 (actual client-estimator config absent)."""
import sys,json,hashlib,sqlite3,datetime,re
from pathlib import Path
root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-bot-development.g3HVpS/DEV68b-A066-offline.HCDHtN')
assert len(sys.argv)==2 and re.fullmatch('[A-Za-z0-9_-]{1,100}',sys.argv[1])
actual=(root/sys.argv[1]).resolve();assert actual.parent==root and actual.is_dir()
resultPath=actual/'result.json';out=actual/'independent-postclose.json';assert not out.exists()
sha=lambda b:hashlib.sha256(b).hexdigest()
h=lambda p:sha(p.read_bytes());read=lambda p:json.loads(p.read_text())
canon=lambda x:json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()
sig=lambda rows:{'count':len(rows),'sha256':sha(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode())}
seed=read(root/'immutable.json');fixture=read(root/'evidence/A066-E-seed.json');pack=read(root/'package-input.json');r=read(resultPath)
assert h(root/'immutable.json')==r['fixtureSHA']==pack['seedImmutableSHA256']=='61b22b9493f0d6b04372d2d17c8877c864d433c1d954f03a3e44d5b5350d4f7e'
assert r['manifestSHA256']==pack['manifestSHA256']=='590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac'
assert r['asarSHA256']==pack['asarSHA256'];assert len(r['launches'])==len(r['exits'])==1
launch=r['launches'][0];exit=r['exits'][0]['exit'];assert exit['code']==0 and exit['signal'] is None
assert launch['info']['data']==seed['physicalData'] and launch['info']['exec']==r['executable'] and launch['info']['packaged']
assert launch['isolated']['data']==seed['physicalData'] and launch['isolated']['home']==seed['actualHomePaths']['HOME']
p=Path(seed['physicalDB']).resolve();assert p==root/'userData/smartdd.db';st=p.stat();assert {'device':str(st.st_dev),'inode':str(st.st_ino)}==seed['dbIdentity']
assert not any(Path(str(p)+x).exists() for x in ('-wal','-shm','-journal'))
assert r['allFiveActualObservationsPassed'] and [(x['id'],x['state']) for x in r['steps']]==[(str(n),'observed-pass') for n in range(1,6)]
s1,s2,s3,s4,_=[x['details'] for x in r['steps']]
original=h(p);c=sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON')
q=lambda sql,args=():[dict(x) for x in c.execute(sql,args)]
assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and q('PRAGMA foreign_key_check')==[]
s={k:q(sql)[0]['n'] for k,sql in seed['safetySQL'].items()};assert s==seed['safetyCounts'] and not any(s.values())
protected={t:sig(q('SELECT * FROM "'+t+'" ORDER BY rowid')) for t in seed['protectedTables']};assert protected==seed['protectedTables']
append={t:q('SELECT * FROM "'+t+'" ORDER BY rowid') for t in seed['appendBaseline']}
for t,v in append.items():assert sig(v[:seed['appendBaseline'][t]['count']])==seed['appendBaseline'][t]
assert len(append['bot_budget_revisions'])==len(append['bot_launch_preparations'])==2
old=seed['appendBaseline']['bot_work_events']['count'];events=append['bot_work_events'][old:];assert len(events)==6
checks=[]
for label,z,step,flight in [('A','hard',s1,s2),('B','count',s3,s4)]:
 d=fixture['work'+label];v=step['budget']['saved'];k=v['policy'];hReceipt=flight['receipt'];key='budget'
 assert hReceipt['state']=='rejected' and hReceipt['receipt']['reason']=='preflight-blocked' and hReceipt['run'] is None and hReceipt['receipt']['workRunId'] is None
 assert hReceipt['plan']=={'id':d['planId'],'digest':d['planDigest']} and hReceipt['workId']==d['workId']
 assert v['usedManagedTurns']==1 and v['reservedManagedTurns']==v['unknownOperations']==0 and v['operations']==d['budget']['operations']
 budget=next(x for x in hReceipt['settlementChecks'] if x['key']==key);assert budget==flight['check']
 assert any(x['key']=='enforced-access' and x['state']=='blocked' for x in hReceipt['settlementChecks'])
 assert any(x['key']=='role-continuity' and x['state']=='blocked' for x in hReceipt['settlementChecks']) and flight['noConfirmControl']
 if z=='hard':
  assert k['policy']=={'maxManagedTurns':None,'estimateLimit':None,'hardMoneyLimit':{'currency':'USD','maxMicros':1000000}}
  assert v['hard']=={'currency':'USD','knownMicros':0,'unknown':True} and budget['state']=='blocked'
  assert budget['actual']=='当前实际执行端没有可核强制硬金额上限及在途金额证明；不能以客户端估算或次数保证最终费用封顶'
 else:
  assert k['policy']=={'maxManagedTurns':2,'estimateLimit':None,'hardMoneyLimit':None}
  digest=sha(canon({'policy':k['digest'],'used':1,'reserved':0,'unknown':0}))
  assert v['hard'] is None and budget['state']=='verified' and budget['evidence']==[{'id':d['workId'],'digest':digest}]
  assert budget['actual']=='仅可证宿主管理回合预算；未承诺供应商计量/金额硬限'
 assert v['estimate'] is None
 rev=next(x for x in append['bot_budget_revisions'] if x['work_id']==d['workId']);assert rev['id']==k['id'] and rev['digest']==k['digest'] and rev['ordinal']==1 and rev['actor_ref']=='local-user' and json.loads(rev['policy_json'])==k['policy']
 receipt=next(x for x in append['bot_launch_preparations'] if x['work_id']==d['workId']);assert receipt['id']==hReceipt['prepareId'] and receipt['receipt_id']==hReceipt['receipt']['id'] and receipt['state']=='rejected' and receipt['work_run_id'] is None and receipt['reject_reason']=='preflight-blocked' and receipt['client_request_id']==hReceipt['clientRequestId']
 ev=[x for x in events if x['work_id']==d['workId']]
 assert [x['kind'] for x in ev]==['budget-policy-revised','launch-prepared','launch-rejected']
 assert (ev[0]['authority'],ev[0]['causation_id'])==('local-user',rev['id']);assert [x['causation_id'] for x in ev[1:]]==[receipt['id'],receipt['id']]
 assert json.loads(ev[-1]['payload_json'])['actualChecks']==hReceipt['settlementChecks']
 assert q('SELECT state FROM bot_works WHERE id=?',(d['workId'],))==[{'state':'confirmed'}]
 checks.append({'workId':d['workId'],'budgetRevisionId':rev['id'],'priorUsedManagedTurns':1,'budgetPreflight':budget,'businessReceiptId':receipt['receipt_id'],'businessPrepareId':receipt['id'],'workRunId':None,'newBusinessIssuance':False})
c.close();assert h(p)==original and not any(Path(str(p)+x).exists() for x in ('-wal','-shm','-journal'))
summary={'case':'A066','scope':'local exact packaged App budget diagnostic E only; actual client estimator configuration/true native qualification absent, whole A066 still partial','resultPath':str(resultPath),'resultSHA256':h(resultPath),'driverLocalDiagnosticE':r.get('localBudgetDiagnosticE',False),'driverErrorsPreserved':r.get('driverErrors'),'normalExit':exit,'ownedAppPID':launch['info']['pid'],'readOnlyDBBeforeAfterSHA256':original,'sqliteIntegrity':'ok','foreignKeyViolations':[],'protectedTableCount':len(protected),'protectedExact':True,'priorWorkEventsExact':True,'sixActualUserAndHostEvents':True,'actualChecks':checks,'all15SafetyCountersZero':s,'wholeA066Passed':False,'timestamp':datetime.datetime.now(datetime.timezone.utc).isoformat()}
out.write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(str(out),h(out))
