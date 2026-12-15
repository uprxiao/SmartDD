from pathlib import Path
import json,hashlib,sqlite3,subprocess
d=Path(__file__).parent
ev=Path('docs/里程碑/M17_多Agent编排/验收/证据')
original=Path('/private/tmp/willyou-a059-r496-review-gate-owner.Ze0FFL55')
continuation=Path('/private/tmp/willyou-a059-r496-review-gate-continuation.kTSPE4rq')
def load(p):return json.loads(p.read_text())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
checked={}
def check(p,h):
 assert sha(p)==h,p
 checked[str(p.relative_to(ev) if p.is_relative_to(ev) else p.name)]=h
def receipts(folder,manifest,paths):
 m=load(folder/manifest)
 for f in paths:
  check(folder/f,next(i['sha256'] for i in m['files'] if i['path']==f))
 return load(folder/paths[0])
a=receipts(ev/'M17-M18_DEV74_20261208','manifest.json',['actual-e1/result.json','actual-e1/independent-postclose.json','actual-e1/A-actual-budget-preflight-specific-terminal-rejection.png','actual-e1/A-saved-budget-current-unknown-facts.png'])
assert a['allFiveActualObservationsPassed'] and all(x['state']=='observed-pass' for x in a['steps'])
p=a['steps'][0]['details']['budget']['actualPolicy']
assert json.loads(p['policy_json'])['hardMoneyLimit']==dict(currency='USD',maxMicros=1000000)
s=a['steps'][1]['details']
assert s['receipt']['workId']==p['work_id'] and s['check']['state']=='blocked' and s['check']['key']=='budget'
assert s['check']['actual'] in s['actual']['text'] and s['receipt']['state']=='rejected' and s['receipt']['run'] is None and s['noConfirmControl']
real=receipts(ev/'M17-M18_DEV114_20261209','evidence-manifest.json',['actual/live-v2/driver-safe-result.json'])
r=real['budgetPreflight']
assert real['actualExternalProvider'] and real['actualModelTerminal']=='completed' and real['sourceProfileStillExact'] and real['actualClientEstimateProven']
assert r['actualConfiguredProfileId']==real['profile']['id'] and r['providerRevision']==real['profile']['providerRevision']
assert r['budgetCheck']==s['check'] and r['prepareState']==r['acceptState']=='rejected' and r['receiptSame']
assert r['before']==r['after'] and r['after']['bot_work_runs']==0 and r['noNativeBudgetOrWorkIssuance']
early=ev/'M17-M18_DEV09_20261208/DEV09-B-formal/evidence'
case=next(i for i in load(early/'B031-B046-coverage.json')['cases'] if i['id']=='B044')
for f in case['newEvidence']:check(early/Path(f['path']).name,f['sha256'])
adj=load(early/'B043-B044-actual-budget-adjust-ui.json')
assert adj['originalRequestStillUnknown'] and adj['unknown']['state']=='unknown' and '上限 1' in adj['before'] and '上限 2' in adj['afterView'] and '未知操作 1' in adj['afterView']
cold=next(ev.glob('并行测试/M17-IES496-*/recovery/attempt-001'))
check(cold/'result.json',load(cold/'manifest.json')['result.json'])
c=load(cold/'result.json')
for f,h in c['sourceHashes'].items():
 path=original/'proof'/f
 check(path if path.exists() else continuation/f,h)
u=load(d/'ui.json')
assert c['originalExit']['signal']=='SIGKILL' and c['newOwner']==u['owner'] and c['workId']==u['workId'] and c['runId']==u['runId']
assert c['click'] and not c['decisions'] and u['ui']['rejection'] and u['inputs']==0 and u['unchanged']
before=c['before']['f3-y'];after=c['after']['f3-y']
assert before['turn_state']=='started' and after['turn_state']==after['admission_state']=='unknown'
for k in ['turn_id','actual_issues','retained_input_digest','sequence']: assert before[k]==after[k]
assert after['actual_issues']==1
db=sqlite3.connect('file:'+str(original/'carrier/runtime/userData/smartdd.db')+'?mode=ro',uri=True)
db.execute('begin')
ops=db.execute("select state,turn_id,issued_at,json_extract(usage_json,'$.tokens'),json_extract(usage_json,'$.chargedMicros'),json_extract(usage_json,'$.estimateMicros') from bot_budget_operations where work_id=?",(u['workId'],)).fetchall()
issued=[o for o in ops if o[2]!=None]
assert len(issued)==4 and all(o[4:]==(None,None) for o in issued)
unknown,=[o for o in issued if o[0]=='unknown']
assert unknown[1]==after['turn_id'] and unknown[3] is None
assert db.execute('select count(*) from bot_work_decisions where work_run_id=?',(u['runId'],)).fetchone()==(0,)
assert db.execute("select count(*) from bot_work_events where work_run_id=? and kind='native-turn-issue-authorized' and json_extract(payload_json,'$.actualTurnId')=?",(u['runId'],unknown[1])).fetchone()==(1,)
db.close()
tokens=sum(o[3] for o in issued if o[0]=='settled')
card,=u['ui']['budget']
assert card['laidOut'] and u['ui']['info']=='true'
for text in ['已发行 4 · 已预留 0','未知操作 1','尚无可核金额 · 未知 4 个原操作','尚无可核费用 · 未知 4 个原操作',f'已报告 token：{tokens} · 未知 1 个原操作']:
 assert any(text in line for line in card['lines']),text
continuity={}
for path,key,stop in [('src/main/core/bots/native-document-work.ts','  private budget(','  private inspectBudget('),('src/main/core/bots/budget-service.ts','  preview(','  reserve('),('src/renderer/features/bots/work-group.tsx','function BudgetEditor(','\n}'),('src/main/core/bots/budget-service.ts','  summary(','  preview(')]:
 old=subprocess.check_output(['git','show','8acea80a7:'+path],text=True)
 part=old[old.index(key):old.index(stop,old.index(key))].strip()
 assert part in Path(path).read_text()
 continuity[key.strip()]=hashlib.sha256(part.encode()).hexdigest()
print(json.dumps(dict(case='M18-B044',historical=checked,sectionsFrom8acea80a7=continuity,hardUI=dict(asar=a['asarSHA256'],work=p['work_id'],check=s['check'],run=None),providerPreflight=dict(profile=r['actualConfiguredProfileId'],check=r['prepareId'],newRuns=0),coldManifest=c['packageSha256'],unknownTurn=after,observedTokens=tokens,issued=4,reissued=0,decisions=0),ensure_ascii=False,indent=2))
