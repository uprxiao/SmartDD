# Only immutable current own closed private fixture. Export event identities,
# hashes, and minimal accounting semantics. Never export business body.
import sqlite3,json,hashlib
from pathlib import Path
r=Path('/private/tmp/willyou-a060-retest-LwcJtF'); e=r/'evidence'
seed=json.loads((e/'A060-original-seed.json').read_text()); green=json.loads((e/'A060-successor-positive.json').read_text()); closed=json.loads((e/'A060-successor-physical-release.json').read_text())
folder=Path(closed['fixtureRoot']); db=folder/'smartdd.db'
assert folder.resolve()==folder and folder.parent.parent==r/'tmp' and folder.name=='userData' and db.resolve()==db
def sha(p):return hashlib.sha256(p.read_bytes() if isinstance(p,Path) else p.encode()).hexdigest()
assert closed['fixtureRoot']==seed['fixtureRoot']==green['fixtureRoot']
assert closed['noFileHolder'] and closed['actualWorkerExited'] and not any(closed['safety'].values())
assert sha(db)==closed['dbSHA256'] and not Path(str(db)+'-wal').exists() and not Path(str(db)+'-shm').exists()
con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True);con.row_factory=sqlite3.Row
keys=[seed['originalAdmission']['id'],seed['originalBudget']['id'],green['decision']['id']]
events=[]
try:
 for row in con.execute('SELECT seq,kind,authority,causation_id,persisted_at,payload_json FROM bot_work_events WHERE work_id=? AND causation_id IN (?,?,?) ORDER BY seq',(seed['workId'],*keys)):
  d=dict(row); raw=d.pop('payload_json'); payload=json.loads(raw)
  d['originalPayloadSHA256']=sha(raw); kind=d['kind']
  if kind=='member-admission-rearmed-original':
   p=payload['prior']; assert p['id']==keys[0] and p['sequence']==seed['originalAdmission']['sequence'] and p['budgetOperationId']==keys[1] and p['state']=='released' and p['runId'] is None
   assert p['drain']['originalReceiptId']==green['originalNeverIssued']['receiptId']
   d['rearm']={'decisionId':payload['decisionId'],'originalAdmissionId':p['id'],'originalSequence':p['sequence'],'previousBudgetId':p['budgetOperationId'],'originalNeverIssuedReceiptId':p['drain']['originalReceiptId']}
  elif kind=='member-admission-released':
   d['drain']={k:payload['drain'].get(k) for k in ('originalReceiptId','nativeSafe','actualQueueReleased','descendantsSafe','businessSafe','admissionFrozen')}
  elif kind=='budget-actual-receipt':
   d['accounting']={k:payload[k] for k in ('operationKey','state','usageDigest')}
  elif kind=='budget-rearmed-after-not-issued':
   d['sameBudgetRearm']={'admissionRearmId':payload['admissionRearmId'],'previousReceiptId':payload['prior']['originalReceiptId'] if 'originalReceiptId' in payload['prior'] else green['budgetCancelledBeforeExplicit']['usage']['originalReceiptId'],'previousReceiptDigest':green['budgetCancelledBeforeExplicit']['usage']['originalDigest']}
  elif kind=='native-turn-issue-authorized':
   d['actualTurnId']=payload['actualTurnId'];d['actualRunId']=payload['actualRunId']
  elif kind=='work-user-decision':
   d['decision']={k:payload[k] for k in ('action','state','pendingDrain')}
  events.append(d)
finally: con.close()
def select(kind,condition=lambda x:True):
 a=[e for e in events if e['kind']==kind and condition(e)]
 assert len(a)==1,(kind,len(a)); return a[0]
old_budget=select('budget-actual-receipt',lambda e:e['accounting']['state']=='cancelled')
old_release=select('member-admission-released',lambda e:e['drain']['originalReceiptId']==green['originalNeverIssued']['receiptId'])
decision=select('work-user-decision'); rearm=select('member-admission-rearmed-original'); budget_rearm=select('budget-rearmed-after-not-issued'); issue=select('native-turn-issue-authorized'); settled=select('budget-actual-receipt',lambda e:e['accounting']['state']=='settled')
assert old_budget['seq'] < old_release['seq'] < decision['seq'] < rearm['seq'] < budget_rearm['seq'] < issue['seq'] < settled['seq']
assert decision['authority']=='local-user' and decision['causation_id']==keys[2] and rearm['rearm']['decisionId']==keys[2] and issue['actualTurnId']==seed['originalTurn']['turnId']
assert sha(db)==closed['dbSHA256']
p=e/'A060-successor-event-chain.json'; assert not p.exists()
out={'scope':'current exact own immutable closed A060 only; no old red data or business body','dbSHA256':sha(db),'root':str(folder),'originalIDs':{'admissionId':keys[0],'budgetId':keys[1],'currentDecisionId':keys[2],'taskId':seed['childTaskId'],'turnId':seed['originalTurn']['turnId']},'events':events,'verifiedSequence':{k:v['seq'] for k,v in [('notIssuedBudget',old_budget),('oldRelease',old_release),('currentLocalUserContinue',decision),('sameOriginalAdmissionRearm',rearm),('sameBudgetRearm',budget_rearm),('onlyOriginalRealIssueAuthorization',issue),('originalSettled',settled)]},'exactOriginalIssueCount':1,'zeroNewDelegationAttempts':True}
p.write_text(json.dumps(out,indent=2)+'\n'); print(out['verifiedSequence'],sha(p))
