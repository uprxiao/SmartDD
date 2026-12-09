#!/usr/bin/env python3
"""D15 research-only memory service candidate (derived from D14 prepare/stage/commit idea).
SQLite and immutable content objects; does not modify any production schema/configuration.
Logical host authorization; not an OS or runner sandbox.
"""
import sys,json,sqlite3,hashlib,os,datetime,time
from pathlib import Path
H=lambda b: hashlib.sha256(b).hexdigest()

def require(x,msg):
    if not x: raise ValueError(msg)
def canon(x): return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
def jdump(p,x): p.write_text(json.dumps(x,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def db(root):
    c=sqlite3.connect(root/'memory.sqlite',isolation_level=None,timeout=6); c.row_factory=sqlite3.Row
    c.execute('PRAGMA foreign_keys=ON'); c.execute('PRAGMA journal_mode=WAL'); c.execute('PRAGMA synchronous=FULL'); return c
def tx(c,fn):
    c.execute('BEGIN IMMEDIATE')
    try:
        out=fn(); c.execute('COMMIT'); return out
    except BaseException:
        c.execute('ROLLBACK'); raise

def initialize(root):
    root.mkdir(mode=0o700); (root/'objects').mkdir(mode=0o700); (root/'stage').mkdir(mode=0o700)
    c=db(root)
    c.executescript('''
CREATE TABLE template(id TEXT PRIMARY KEY, rev INTEGER NOT NULL);
CREATE TABLE member(id TEXT PRIMARY KEY, team TEXT NOT NULL, template TEXT REFERENCES template(id), instanceRev INTEGER NOT NULL, model TEXT, active INTEGER NOT NULL CHECK(active IN(0,1)));
CREATE TABLE task(id TEXT PRIMARY KEY, team TEXT NOT NULL, actor TEXT REFERENCES member(id), provenance TEXT NOT NULL);
CREATE TABLE proposal(id TEXT PRIMARY KEY, scope TEXT, owner TEXT, mkey TEXT, topic TEXT, base INTEGER, actor TEXT REFERENCES member(id), task TEXT REFERENCES task(id), source TEXT, digest TEXT, approved INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL,
  UNIQUE(scope,owner,mkey,base), CHECK(scope IN('bot','team')));
CREATE TABLE head(scope TEXT,owner TEXT,mkey TEXT,topic TEXT,rev INTEGER,retired INTEGER DEFAULT 0,PRIMARY KEY(scope,owner,mkey));
CREATE TABLE version(scope TEXT,owner TEXT,mkey TEXT,topic TEXT,rev INTEGER,digest TEXT,proposal TEXT UNIQUE REFERENCES proposal(id),source TEXT,PRIMARY KEY(scope,owner,mkey,rev));
CREATE TABLE audit(seq INTEGER PRIMARY KEY, action TEXT,id TEXT,detail TEXT);
INSERT INTO template VALUES('doc-template',1);
INSERT INTO member VALUES('A-alpha','team-alpha','doc-template',1,'deepseek-flash',1),('B-alpha','team-alpha','doc-template',1,'deepseek-flash',1),('C-beta','team-beta','doc-template',1,'deepseek-flash',1);
'''); c.close()

def check_member(c,actor):
    m=c.execute('SELECT * FROM member WHERE id=?',(actor,)).fetchone(); require(m and m['active']==1,'actor inactive or unknown'); return m

def acl(c,actor,scope,owner):
    m=check_member(c,actor); require(scope=='bot' and owner==actor or scope=='team' and owner==m['team'],'scope denied'); return m

def source_check(c,actor,task):
    m=check_member(c,actor); t=c.execute('SELECT * FROM task WHERE id=?',(task,)).fetchone(); require(t and t['actor']==actor and t['team']==m['team'],'source task/actor denied'); return t

def create_task(root,task,actor,provenance):
    c=db(root)
    try:
        m=check_member(c,actor); c.execute('INSERT INTO task VALUES(?,?,?,?)',(task,m['team'],actor,provenance))
    finally:c.close()

def head(c,scope,owner,mkey):
    h=c.execute('SELECT rev,retired FROM head WHERE scope=? AND owner=? AND mkey=?',(scope,owner,mkey)).fetchone(); return tuple(h) if h else (0,0)

def stage(root,id,payload):
    p=root/'stage'/id
    with open(p,'xb') as f:f.write(payload); f.flush(); os.fsync(f.fileno())
    fd=os.open(p.parent,os.O_DIRECTORY); os.fsync(fd); os.close(fd)

def prepare(root,id,actor,scope,owner,mkey,topic,base,task,source,body):
    # Restrict synthetic logical IDs; paths solely derive from explicit private root + digest.
    for x in [id,mkey,topic]: require(x and x.isascii() and x.replace('-','').isalnum(),'invalid logical id')
    c=db(root); payload=canon(body); digest=H(payload)
    try:
        def op():
            acl(c,actor,scope,owner); source_check(c,actor,task); require(head(c,scope,owner,mkey)==(base,0),'stale or retired base')
            c.execute('INSERT INTO proposal VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',(id,scope,owner,mkey,topic,base,actor,task,source,digest,int(scope=='bot'),'prepared'))
        tx(c,op)
    finally:c.close()
    stage(root,id,payload)

def approve(root,id,authority):
    require(authority=='synthetic-owner-confirmed','approval not authorized'); c=db(root)
    try:
        def op():
            q=c.execute('SELECT * FROM proposal WHERE id=?',(id,)).fetchone(); require(q and q['state']=='prepared','no pending proposal'); acl(c,q['actor'],q['scope'],q['owner']); source_check(c,q['actor'],q['task'])
            c.execute('UPDATE proposal SET approved=1 WHERE id=?',(id,)); c.execute('INSERT INTO audit(action,id,detail) VALUES(?,?,?)',('approve',id,authority))
        tx(c,op)
    finally:c.close()

def commit(root,id):
    c=db(root)
    try:
        q=c.execute('SELECT * FROM proposal WHERE id=?',(id,)).fetchone(); require(q,'no proposal')
        if q['state']=='committed':return 'original-receipt'
        require(q['state']=='prepared' and q['approved'],'unapproved'); acl(c,q['actor'],q['scope'],q['owner']); source_check(c,q['actor'],q['task']); require(head(c,q['scope'],q['owner'],q['mkey'])==(q['base'],0),'stale or retired base')
        f=root/'objects'/q['digest']; s=root/'stage'/id
        if not f.exists():
            require(s.is_file() and not s.is_symlink() and H(s.read_bytes())==q['digest'],'altered staging'); os.replace(s,f); fd=os.open(f.parent,os.O_DIRECTORY); os.fsync(fd); os.close(fd)
        require(f.is_file() and not f.is_symlink() and H(f.read_bytes())==q['digest'],'object integrity mismatch')
        def op():
            current=c.execute('SELECT * FROM proposal WHERE id=?',(id,)).fetchone(); require(current and current['state']=='prepared' and current['approved'],'approval lost'); acl(c,q['actor'],q['scope'],q['owner']); source_check(c,q['actor'],q['task']); require(head(c,q['scope'],q['owner'],q['mkey'])==(q['base'],0),'stale or retired base')
            rev=q['base']+1; c.execute('INSERT INTO version VALUES(?,?,?,?,?,?,?,?)',(q['scope'],q['owner'],q['mkey'],q['topic'],rev,q['digest'],id,q['source'])); c.execute('INSERT INTO head VALUES(?,?,?,?,?,0) ON CONFLICT(scope,owner,mkey) DO UPDATE SET rev=excluded.rev,topic=excluded.topic',(q['scope'],q['owner'],q['mkey'],q['topic'],rev)); c.execute('UPDATE proposal SET state="committed" WHERE id=?',(id,)); c.execute('INSERT INTO audit(action,id,detail) VALUES(?,?,?)',('commit',id,str(rev)))
        tx(c,op); return 'committed'
    finally:c.close()

def read(root,actor,scope,owner,mkey,rev=None,history=False):
    c=db(root)
    try:
        acl(c,actor,scope,owner); current,retired=head(c,scope,owner,mkey); require(current and not retired,'not active'); require(rev is None or history or rev==current,'not current revision'); r=c.execute('SELECT * FROM version WHERE scope=? AND owner=? AND mkey=? AND rev=?',(scope,owner,mkey,rev or current)).fetchone(); require(r,'missing revision')
        f=root/'objects'/r['digest']; require(f.is_file() and not f.is_symlink(),'object unavailable'); b=f.read_bytes(); require(H(b)==r['digest'],'object integrity mismatch')
        return {'ref':f'{scope}:{owner}:{mkey}@{r["rev"]}','scope':scope,'owner':owner,'memoryKey':mkey,'topic':r['topic'],'rev':r['rev'],'body':json.loads(b),'digest':r['digest'],'source':r['source']}
    finally:c.close()

def current_context(root,actor,topic,mode,budget):
    c=db(root)
    try:
        m=check_member(c,actor); rows=c.execute("SELECT * FROM head WHERE retired=0 AND ((scope='bot' AND owner=?) OR (scope='team' AND owner=?)) ORDER BY CASE WHEN topic=? THEN 0 ELSE 1 END, scope,mkey",(actor,m['team'],topic)).fetchall()
        authorized=len(rows); member=dict(m); template_rev=c.execute('SELECT rev FROM template WHERE id=?',(m['template'],)).fetchone()[0]
    finally:c.close()
    records=[]; used=0; excluded={'topic':0,'dedup':0,'budget':0}; seen=set()
    for r in rows:
        if mode=='bounded' and r['topic']!=topic: excluded['topic']+=1; continue
        x=read(root,actor,r['scope'],r['owner'],r['mkey'])
        if x['digest'] in seen: excluded['dedup']+=1; continue
        size=len(canon(x)); proposed=records+[x]
        if len(canon(proposed))>budget: excluded['budget']+=1; continue
        records=proposed; used=len(canon(records)); seen.add(x['digest'])
    if not records: used=len(canon(records))
    return {'dbOpenPid':os.getpid(),'actor':actor,'team':member['team'],'memberTemplate':member['template'],'templateRev':template_rev,'instanceRev':member['instanceRev'],'model':member['model'],'authorizedCurrent':authorized,'mode':mode,'bytesBudget':budget,'payloadBytes':used,'included':records,'excluded':excluded}

def change(root,sql,values=()):
    c=db(root)
    try:c.execute(sql,values)
    finally:c.close()

def upgrade(root,actor,expected_template,model=None):
    c=db(root)
    try:
        def op():
            m=check_member(c,actor); new=c.execute('SELECT rev FROM template WHERE id=?',(m['template'],)).fetchone()[0]; require(new==expected_template and new>m['instanceRev'],'no newer template'); c.execute('UPDATE member SET instanceRev=?,model=? WHERE id=?',(new,model or m['model'],actor)); c.execute('INSERT INTO audit(action,id,detail) VALUES(?,?,?)',('upgrade',actor,str(new)))
        tx(c,op)
    finally:c.close()

def retire(root,actor,scope,owner,mkey,authority):
    require(authority=='synthetic-owner-confirmed','retirement not authorized'); c=db(root)
    try:
        def op():
            acl(c,actor,scope,owner); current,retired=head(c,scope,owner,mkey); require(current and not retired,'already inactive'); c.execute('UPDATE head SET retired=1 WHERE scope=? AND owner=? AND mkey=?',(scope,owner,mkey)); c.execute('INSERT INTO audit(action,id,detail) VALUES(?,?,?)',('retire',f'{scope}:{owner}:{mkey}',str(current)))
        tx(c,op)
    finally:c.close()

def snapshot(root):
    c=db(root)
    try:
        return {'integrity':c.execute('PRAGMA integrity_check').fetchone()[0],'members':[dict(r) for r in c.execute('SELECT * FROM member ORDER BY id')], 'template':[dict(r) for r in c.execute('SELECT * FROM template')],'heads':[dict(r) for r in c.execute('SELECT * FROM head ORDER BY scope,owner,mkey')],'proposalCounts':[dict(r) for r in c.execute('SELECT state,count(*) as n FROM proposal GROUP BY state')],'versionCount':c.execute('SELECT count(*) FROM version').fetchone()[0],'audit': [dict(r) for r in c.execute('SELECT * FROM audit ORDER BY seq') ]}
    finally:c.close()

if __name__=='__main__':
    if sys.argv[1]=='context':
        _,_,root,actor,topic,mode,budget=sys.argv
        p=Path(root).resolve(); require(str(p).startswith('/private/tmp/d15-memory/runtime/'),'fixture path only'); print(json.dumps(current_context(p,actor,topic,mode,int(budget)),ensure_ascii=False))
    elif sys.argv[1]=='snapshot':
        p=Path(sys.argv[2]).resolve(); require(str(p).startswith('/private/tmp/d15-memory/runtime/'),'fixture path only'); print(json.dumps(snapshot(p),ensure_ascii=False))
