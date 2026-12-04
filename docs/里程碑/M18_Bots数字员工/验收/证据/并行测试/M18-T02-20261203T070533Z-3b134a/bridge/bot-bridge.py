#!/usr/bin/env python3
"""Connect an actual Bot model proposal to the exact shared launch candidate under a synthetic approval boundary."""
from pathlib import Path
import sys,json,sqlite3,hashlib
lease=Path('/private/tmp/m17-m18-targeted-t83f_5vn').resolve()
proposal_file=lease/'bot-native/evidence/live-001/approved-candidate-bridge-input.json'
out=lease/'coordinator/bot-bridge-result.json'
def dump(v):out.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
if not proposal_file.is_file():
    dump({'status':'blocked','reason':'verified native proposal missing; no candidate launch','formalPassed':0});sys.exit(0)
p=json.loads(proposal_file.read_text())
assert (p['originKind'],p['originId'],p['workflowId'],p['revision'],p['teamId'],p['project'])==('bot','bot-doc-a','doc-review',1,'doc-team','synthetic-docs')
assert p['proposal']['needsConfirmation'] is True and p['proposal']['launch'] is False
sys.path.insert(0,str(lease/'launch'))
from launch_probe import seed,Host,open_db,canon,intent_for,accept
db=lease/'coordinator/bot-bridge.sqlite'
assert not db.exists()
seed(db)
c=open_db(db)
try:
    c.execute('BEGIN IMMEDIATE')
    c.execute('INSERT INTO teams SELECT ?,content FROM teams WHERE id=?',('doc-team','team-a'))
    c.execute('INSERT INTO projects SELECT ?,content FROM projects WHERE id=?',('synthetic-docs','ordinary'))
    for id,rev in [('doc-review',1),('weekly-note',2)]:
        c.execute('INSERT INTO workflows SELECT ?,?,content FROM workflows WHERE id=? AND revision=?',(id,rev,'normal',1))
    actor=('bot','bot-doc-a')
    c.execute('INSERT INTO actors VALUES(?,?,?,?,?,?,?)',(*actor,1,1,'synthetic-docs',canon([['doc-review',1,'doc-team'],['weekly-note',2,'doc-team']]),1))
    c.commit()
finally:c.close()
h=Host(db);key='native-bot-proposal-001'
i=intent_for(actor,workflow=p['workflowId'],revision=p['revision'],team=p['teamId'],project=p['project'],goal='Review an internal synthetic document; model-proposal-sha='+hashlib.sha256(proposal_file.read_bytes()).hexdigest(),confirmationRequired=True)
prep=h.prepare(actor,key,i);pending=accept(h,prep,actor)
assert prep['state']=='prepared' and pending['state']=='prepared' and pending['runId'] is None
# Test-only confirmation, distinct from model output. Current user authorized this isolated research;
# this is not a claim of real product authentication, nor an external action.
conf=h.confirm(actor,key,prep['prepareId'],prep['intentDigest'],'allow')
accepted=accept(h,prep,actor);repeat=accept(h,prep,actor)
assert accepted['state']=='accepted' and accepted['runId'] and repeat==accepted
receipt=Host(db).receipt(actor,key)
assert receipt==accepted
c=open_db(db)
counts={'run':c.execute('select count(*) from run').fetchone()[0],'prepare':c.execute('select count(*) from preparation').fetchone()[0],'admission_stub':c.execute('select count(*) from admission_stub').fetchone()[0],'integrity':c.execute('pragma integrity_check').fetchone()[0]}
c.close();assert counts=={'run':1,'prepare':1,'admission_stub':1,'integrity':'ok'}
dump({'status':'passed','source':'real native Bot proposal to exact current shared candidate Host', 'proposalSHA256':hashlib.sha256(proposal_file.read_bytes()).hexdigest(), 'hostSourceSHA256':hashlib.sha256((lease/'launch/launch_probe.py').read_bytes()).hexdigest(), 'actualProposal':p, 'candidateRegistry':'host fixture with exact selected ID/revision/team/project (not name mapping)', 'prepared':prep,'acceptBeforeConfirmation':pending,'fixtureConfirmation':conf,'accepted':accepted,'repeatEqualsOriginal':True,'reopenReceiptEqual':True,'counts':counts,'formalPassed':0,'limitations':['No product workflow engine or actual Worker dispatch; admission stub only','Confirmation is separate synthetic host decision, not user authentication or grant inferred from model','Fixture registry, not production M13 live registry']})
