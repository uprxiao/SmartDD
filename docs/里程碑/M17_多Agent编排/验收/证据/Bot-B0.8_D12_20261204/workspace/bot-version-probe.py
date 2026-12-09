"""D12 isolated candidate invariant probe; not production Bot implementation."""
import hashlib, json, sqlite3, tempfile
from pathlib import Path
root=Path(tempfile.mkdtemp(prefix='d12-bot-',dir='/tmp/d12-workspace/tmp'))
db=root/'fixture.sqlite'
def connect():
    c=sqlite3.connect(db,isolation_level=None)
    c.execute('PRAGMA foreign_keys=ON')
    return c
c=connect()
c.executescript('''
CREATE TABLE template_revision(t TEXT, n INTEGER, stamp TEXT, sop TEXT, digest TEXT, PRIMARY KEY(t,n));
CREATE TABLE template_head(t TEXT PRIMARY KEY, n INTEGER, FOREIGN KEY(t,n) REFERENCES template_revision);
CREATE TABLE member(team TEXT, id TEXT, template TEXT, head INTEGER, memory TEXT, PRIMARY KEY(team,id));
CREATE TABLE member_revision(team TEXT,id TEXT,n INTEGER,t TEXT,source INTEGER,reviewer TEXT,sop TEXT,
 PRIMARY KEY(team,id,n), FOREIGN KEY(team,id) REFERENCES member, FOREIGN KEY(t,source) REFERENCES template_revision,
 FOREIGN KEY(team,reviewer) REFERENCES member, CHECK (reviewer IS NULL OR reviewer<>id));
CREATE TABLE work(id TEXT PRIMARY KEY, team TEXT, member TEXT, revision INTEGER,
 FOREIGN KEY(team,member,revision) REFERENCES member_revision);
''')
stamp='2026-12-04T11:40:00+08:00'
def digest(x): return hashlib.sha256(x.encode()).hexdigest()
def version(sop):
    c.execute('BEGIN IMMEDIATE')
    n,same=c.execute('SELECT h.n,r.digest FROM template_head h JOIN template_revision r ON h.t=r.t AND h.n=r.n WHERE h.t=?',('T',)).fetchone()
    if same==digest(sop): c.rollback();return n
    c.execute('INSERT INTO template_revision VALUES(?,?,?,?,?)',('T',n+1,stamp,sop,digest(sop)))
    c.execute('UPDATE template_head SET n=? WHERE t=?',(n+1,'T'));c.commit();return n+1
def initialize():
    c.execute('INSERT INTO template_revision VALUES(?,?,?,?,?)',('T',1,stamp,'old',digest('old')))
    c.execute('INSERT INTO template_head VALUES(?,?)',('T',1))
    for team,id,mem in [('p1','A','a-private'),('p1','B','b-private'),('p2','C','c-private')]:
        c.execute('INSERT INTO member VALUES(?,?,?,?,?)',(team,id,'T',1,mem))
    for team,id,rev in [('p1','A','B'),('p1','B',None),('p2','C',None)]:
        c.execute('INSERT INTO member_revision VALUES(?,?,?,?,?,?,?)',(team,id,1,'T',1,rev,'old'))
    c.execute('INSERT INTO work VALUES(?,?,?,?)',('W-old','p1','A',1))
def upgrade(team,id,expected,preview_n,confirmed,fail=False):
    if not confirmed:return 'cancelled'
    c.execute('BEGIN IMMEDIATE')
    try:
        current=c.execute('SELECT m.head,m.template,r.reviewer FROM member m JOIN member_revision r ON m.team=r.team AND m.id=r.id AND m.head=r.n WHERE m.team=? AND m.id=?',(team,id)).fetchone()
        old,t,reviewer=current
        latest,sop=c.execute('SELECT h.n,r.sop FROM template_head h JOIN template_revision r ON h.t=r.t AND h.n=r.n WHERE h.t=?',(t,)).fetchone()
        if old!=expected or latest!=preview_n: c.rollback();return 'stale-preview'
        source=c.execute('SELECT source FROM member_revision WHERE team=? AND id=? AND n=?',(team,id,old)).fetchone()[0]
        if source==latest:c.rollback();return 'no-change'
        c.execute('INSERT INTO member_revision VALUES(?,?,?,?,?,?,?)',(team,id,old+1,t,latest,reviewer,sop))
        c.execute('UPDATE member SET head=? WHERE team=? AND id=?',(old+1,team,id))
        if fail:raise RuntimeError('fixture exception before commit')
        c.commit();return 'updated'
    except RuntimeError:c.rollback();return 'rolled-back'
def member(team,id):
    return c.execute('SELECT m.memory,m.head,r.source,r.reviewer,r.sop FROM member m JOIN member_revision r ON m.team=r.team AND m.id=r.id AND m.head=r.n WHERE m.team=? AND m.id=?',(team,id)).fetchone()
rows=[]
def record(id, check, data):
    if not check:raise AssertionError((id,data))
    rows.append(dict(id=id,passed=True,observed=data))
initialize()
v2=version('second');v3=version('third');same=version('third')
record('T01-same-second-immutable', [v2,v3,same]==[2,3,3] and c.execute('SELECT count(*),count(distinct stamp) FROM template_revision').fetchone()==(3,1), [v2,v3,same])
before=member('p1','A'); record('T02-no-auto-update', before==('a-private',1,1,'B','old'),before)
cancel=upgrade('p1','A',1,3,False);record('T03-cancel-no-write',cancel=='cancelled' and member('p1','A')==before,cancel)
v4=version('fourth');stale=upgrade('p1','A',1,3,True);record('T04-drift-preview',stale=='stale-preview' and member('p1','A')==before,stale)
failure=upgrade('p1','A',1,v4,True,True)
record('T05-transaction-rollback',failure=='rolled-back' and member('p1','A')==before and c.execute('SELECT count(*) FROM member_revision WHERE team=? AND id=?',('p1','A')).fetchone()[0]==1,failure)
updated=upgrade('p1','A',1,v4,True); now=member('p1','A')
record('T06-upgrade-preserves-local-fields',updated=='updated' and now==('a-private',2,4,'B','fourth') and member('p2','C')==('c-private',1,1,None,'old'),{'new':now,'other':member('p2','C')})
again=upgrade('p1','A',1,v4,True);idem=upgrade('p1','A',2,v4,True);record('T07-retry-same-or-stale',again=='stale-preview' and idem=='no-change',[again,idem])
c.execute('INSERT INTO work VALUES(?,?,?,?)',('W-new','p1','A',2))
def frozen():
    return c.execute('SELECT w.id,r.n,r.source,r.reviewer,r.sop FROM work w JOIN member_revision r ON w.team=r.team AND w.member=r.id AND w.revision=r.n ORDER BY w.id').fetchall()
fresh=frozen()
record('T08-frozen-history',fresh==[('W-new',2,4,'B','fourth'),('W-old',1,1,'B','old')],fresh)
c.close(); c=connect()
record('T09-reopen', member('p1','A')==now and frozen()==fresh and c.execute('PRAGMA integrity_check').fetchone()==('ok',),{'reopen': member('p1','A'),'works':frozen()})
# Separate immutable snapshot source experiment; does not imply production FS capabilities.
live=root/'current.md'; snapshots=root/'snapshots'; snapshots.mkdir()
def seal(version,text):
    live.write_text(text)
    p=snapshots/f'{version}.md'; p.write_bytes(live.read_bytes()); return {'path':str(p),'digest':digest(text),'version':version}
old=seal('V1','reviewed V1'); new=seal('V2','unreviewed V2')
record('T10-exact-content-identity',digest(Path(old['path']).read_text())==old['digest']!=digest(live.read_text()) and digest(Path(new['path']).read_text())==new['digest'],[old,new])
c.close()
print(json.dumps({'boundary':'Isolated candidate SQLite + files; no official API/ACL/schema/native apps or model. No actual artifact capabilities; snapshot proof only identity.', 'root':str(root),'passed':len(rows),'results':rows},ensure_ascii=False,indent=2))
