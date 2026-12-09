import sqlite3,json,hashlib
from pathlib import Path
r=Path('/private/tmp/willyou-a060-retest-LwcJtF'); e=r/'evidence'
seed=json.loads((e/'A060-original-seed.json').read_text()); positive=json.loads((e/'A060-successor-positive.json').read_text()); closed=json.loads((e/'A060-successor-physical-release.json').read_text())
folder=Path(closed['fixtureRoot']); db=folder/'smartdd.db'
def sha(p):return hashlib.sha256(p.read_bytes() if isinstance(p,Path) else p.encode()).hexdigest()
assert folder.resolve()==folder and folder.parent.parent==r/'tmp' and folder.name=='userData' and db.resolve()==db and sha(db)==closed['dbSHA256']
assert closed['actualWorkerExited'] and closed['noFileHolder'] and not any(closed['safety'].values())
assert not Path(str(db)+'-wal').exists() and not Path(str(db)+'-shm').exists()
con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True); con.row_factory=sqlite3.Row
try:
 selected=con.execute("SELECT id,seq,causation_id,payload_json FROM bot_work_events WHERE work_id=? AND kind='budget-rearmed-after-not-issued' AND causation_id=?",(seed['workId'],seed['originalBudget']['id'])).fetchall()
 assert len(selected)==1
 row=dict(selected[0]); payload=json.loads(row.pop('payload_json')); old=payload['prior']; prev=old['usage']
 assert old==positive['budgetCancelledBeforeExplicit']
 assert old['id']==seed['originalBudget']['id'] and old['operationKey']==seed['originalBudget']['operationKey'] and old['state']=='cancelled' and old['issuedAt'] is None and prev['outcome']=='not-issued'
 assert prev['originalReceiptId']==positive['originalNeverIssued']['receiptId'] and prev['originalDigest']==positive['budgetCancelledBeforeExplicit']['usage']['originalDigest']
 ad=con.execute("SELECT id,seq,causation_id FROM bot_work_events WHERE work_id=? AND kind='member-admission-rearmed-original' AND id=? AND causation_id=?",(seed['workId'],payload['admissionRearmId'],seed['originalAdmission']['id'])).fetchone()
 assert ad and ad['seq']<row['seq']
finally: con.close()
assert sha(db)==closed['dbSHA256']
p=e/'A060-successor-original-accounting-archive.json';assert not p.exists()
out={'scope':'direct actual current immutable append-only event prior.usage, no derived substitute','dbSHA256':sha(db),'sameAdmissionRearmEvent':dict(ad),'sameBudgetRearmEvent':row,'originalStableBudgetKey':old['operationKey'],'actualArchivedState':old['state'],'actualArchivedIssuedAt':old['issuedAt'],'actualArchivedNeverIssuedUsage':prev,'identicalToActualBeforeUserContinueObservation':True,'currentFinalBudgetId':closed['originalBudget']['id'],'currentFinalBudgetOutcome':closed['originalBudget']['outcome'],'noOldRedDBRead':True}
p.write_text(json.dumps(out,indent=2)+'\n');print(sha(p),p)
