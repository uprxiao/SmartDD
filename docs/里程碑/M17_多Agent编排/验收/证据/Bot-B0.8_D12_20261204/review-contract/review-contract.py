"""D12 isolated SQLite hypothesis: project-Bot binding + current-version review receipt.
No real application storage, model, process dispatch, external services, or production migration.
Actor/grant/actual M14 session identifiers are fixture inputs; real authority and event bridge remain unproved.
"""
import hashlib
import json
import multiprocessing as mp
import sqlite3
import tempfile
import unittest
from pathlib import Path

class Refused(Exception): pass

SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE member(id TEXT PRIMARY KEY, project TEXT NOT NULL, model TEXT NOT NULL, template_rev INTEGER NOT NULL DEFAULT 1, reviewer TEXT REFERENCES member(id), memory TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE work(id TEXT PRIMARY KEY, project TEXT NOT NULL, owner TEXT NOT NULL, reviewer TEXT NOT NULL, a_rev INTEGER NOT NULL, b_rev INTEGER NOT NULL, a_session TEXT NOT NULL, b_session TEXT NOT NULL, limit_n INTEGER NOT NULL, rev INTEGER NOT NULL DEFAULT 0, digest TEXT, phase TEXT NOT NULL DEFAULT 'working');
CREATE TABLE artifact(work TEXT NOT NULL REFERENCES work(id), rev INTEGER NOT NULL, digest TEXT NOT NULL, content TEXT NOT NULL, PRIMARY KEY(work,rev));
CREATE TABLE review_job(work TEXT NOT NULL REFERENCES work(id), rev INTEGER NOT NULL, reviewer TEXT NOT NULL, session TEXT NOT NULL, digest TEXT NOT NULL, outcome TEXT, feedback TEXT, PRIMARY KEY(work,rev), FOREIGN KEY(work,rev) REFERENCES artifact(work,rev));
CREATE TABLE receipt(key TEXT PRIMARY KEY, body TEXT NOT NULL, result TEXT NOT NULL);
"""
def connect(path):
    db = sqlite3.connect(path, isolation_level=None, timeout=10)
    db.row_factory=sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    return db
def require(flag, message):
    if not flag: raise Refused(message)
def row(db,q,*args):
    return db.execute(q,args).fetchone()
def tx(db,operation):
    db.execute('BEGIN IMMEDIATE')
    try:
        result=operation()
        db.commit()
        return result
    except BaseException:
        db.rollback()
        raise
def member(db,id):
    return row(db,'SELECT * FROM member WHERE id=?',id)
def authorized(db,id,project):
    m=member(db,id)
    return m is not None and m['active'] and m['project']==project
def configure(db,a,b):
    def op():
        ma=member(db,a)
        require(ma and authorized(db,b,ma['project']) and a!=b,'invalid reviewer')
        db.execute('UPDATE member SET reviewer=? WHERE id=?',(b,a))
    return tx(db,op)
def freeze(db,work,a,session_a,session_b,limit=2):
    def op():
        ma=member(db,a)
        require(ma and ma['active'] and ma['reviewer'] and ma['reviewer']!=a and authorized(db,ma['reviewer'],ma['project']),'reviewer unavailable')
        require(session_a!=session_b,'independent sessions required')
        mb=member(db,ma['reviewer'])
        db.execute('INSERT INTO work(id,project,owner,reviewer,a_rev,b_rev,a_session,b_session,limit_n) VALUES (?,?,?,?,?,?,?,?,?)',(work,ma['project'],a,mb['id'],ma['template_rev'],mb['template_rev'],session_a,session_b,limit))
    return tx(db,op)
def read_work(db,w):
    x=row(db,'SELECT * FROM work WHERE id=?',w)
    require(x is not None,'unknown work')
    return x
def act(db,key,action,work,actor,session,**data):
    body=json.dumps([action,work,actor,session,data],sort_keys=True,ensure_ascii=False)
    def op():
        old=row(db,'SELECT * FROM receipt WHERE key=?',key)
        if old:
            require(body==old['body'],'same key changed intent')
            return json.loads(old['result'])
        w=read_work(db,work)
        require(authorized(db,actor,w['project']),'actor unavailable')
        is_a=actor==w['owner'] and session==w['a_session']
        is_b=actor==w['reviewer'] and session==w['b_session']
        result={}
        if action=='submit':
            require(is_a and w['phase'] in ('working','rework'),'A not ready')
            require(authorized(db,w['reviewer'],w['project']),'reviewer unavailable')
            rev=w['rev']+1
            digest=hashlib.sha256(data['content'].encode()).hexdigest()
            db.execute('INSERT INTO artifact VALUES(?,?,?,?)',(work,rev,digest,data['content']))
            # exactly one durable independent B work record; dispatch itself remains outside this experiment
            db.execute('INSERT INTO review_job(work,rev,reviewer,session,digest) VALUES(?,?,?,?,?)',(work,rev,w['reviewer'],w['b_session'],digest))
            db.execute("UPDATE work SET rev=?,digest=?,phase='review' WHERE id=?",(rev,digest,work))
            result={'rev':rev,'digest':digest,'reviewer':w['reviewer']}
        elif action=='review':
            require(is_b and w['phase']=='review','B not ready')
            require(data['rev']==w['rev'] and data['digest']==w['digest'],'stale or mismatched artifact')
            r=row(db,'SELECT * FROM review_job WHERE work=? AND rev=?',work,w['rev'])
            require(r and r['outcome'] is None,'unknown or duplicate review')
            require(data['outcome'] in ('pass','fail','unknown'),'explicit verdict required')
            require(data['outcome']!='fail' or bool(data.get('feedback','').strip()),'feedback required')
            # unknown is not a pass. Recovery must reconcile an authoritative original receipt.
            next_phase={'pass':'reviewed','fail':'rework' if w['rev']<w['limit_n'] else 'blocked','unknown':'unknown'}[data['outcome']]
            db.execute('UPDATE review_job SET outcome=?,feedback=? WHERE work=? AND rev=?',(data['outcome'],data.get('feedback',''),work,w['rev']))
            db.execute('UPDATE work SET phase=? WHERE id=?',(next_phase,work))
            result={'phase':next_phase}
        elif action=='deliver':
            require(is_a and w['phase']=='reviewed','delivery not authorized by current review')
            require(authorized(db,w['reviewer'],w['project']),'reviewer now unavailable')
            require(data['rev']==w['rev'] and data['digest']==w['digest'],'wrong delivery version')
            r=row(db,'SELECT * FROM review_job WHERE work=? AND rev=?',work,w['rev'])
            require(r and r['outcome']=='pass' and r['reviewer']==w['reviewer'] and r['digest']==w['digest'],'missing matching approval')
            db.execute("UPDATE work SET phase='delivered' WHERE id=?",(work,))
            result={'phase':'delivered','owner':w['owner']}
        else:
            raise Refused('unknown action')
        db.execute('INSERT INTO receipt VALUES(?,?,?)',(key,body,json.dumps(result,sort_keys=True)))
        return result
    return tx(db,op)
def race_submit(path,start,q):
    db=connect(path);start.wait()
    try:q.put(('ok',act(db,'same-submit','submit','w','A','sa',content='version 1')))
    except Exception as e:q.put((type(e).__name__,str(e)))
    finally:db.close()

class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory(prefix='d12-review-')
        self.path=Path(self.t.name)/'contract.sqlite';self.db=connect(self.path)
        self.db.executescript(SCHEMA)
        self.db.executemany('INSERT INTO member(id,project,model,memory) VALUES (?,?,?,?)',[('A','P','same','A private'),('B','P','same','B private'),('C','P','other','C private'),('D','Q','same','D private')])
        configure(self.db,'A','B')
        configure(self.db,'B','C')
    def tearDown(self):
        self.db.close();self.t.cleanup()
    def start(self):freeze(self.db,'w','A','sa','sb')
    def submit(self,key='s1',content='version 1'):
        return act(self.db,key,'submit','w','A','sa',content=content)
    def review(self,ref,outcome='pass',key='b1',actor='B',session='sb',feedback=''):
        return act(self.db,key,'review','w',actor,session,rev=ref['rev'],digest=ref['digest'],outcome=outcome,feedback=feedback)
    def deliver(self,ref,key='a1',actor='A',session='sa'):
        return act(self.db,key,'deliver','w',actor,session,rev=ref['rev'],digest=ref['digest'])
    def phase(self):return read_work(self.db,'w')['phase']
    def test_same_model_distinct_project_member_no_recursive_review(self):
        self.start();r=self.submit();self.assertEqual(r['reviewer'],'B')
        self.assertEqual(self.db.execute('SELECT count(*) FROM review_job').fetchone()[0],1)
        self.review(r);self.assertEqual(self.deliver(r),{'phase':'delivered','owner':'A'})
        self.assertEqual(self.db.execute('SELECT count(*) FROM review_job WHERE reviewer="C"').fetchone()[0],0)
    def test_reject_self_cross_project_and_same_session(self):
        with self.assertRaises(Refused):configure(self.db,'A','A')
        with self.assertRaises(Refused):configure(self.db,'A','D')
        with self.assertRaises(Refused):freeze(self.db,'w','A','same','same')
        self.assertEqual(member(self.db,'A')['reviewer'],'B')
    def test_reject_missing_or_inactive_reviewer(self):
        self.db.execute("UPDATE member SET active=0 WHERE id='B'")
        with self.assertRaises(Refused):self.start()
        self.assertEqual(self.db.execute('SELECT count(*) FROM work').fetchone()[0],0)
    def test_no_deliver_before_b_and_wrong_actor_session(self):
        self.start();r=self.submit()
        with self.assertRaises(Refused):self.deliver(r)
        for actor,session in [('A','sa'),('C','sb'),('B','sa'),('D','sb')]:
            with self.assertRaises(Refused):self.review(r,actor=actor,session=session)
        self.assertEqual(self.phase(),'review')
        self.review(r)
        with self.assertRaises(Refused):self.deliver(r,actor='B',session='sb')
    def test_fail_rework_v2_requires_new_review_v1_stale(self):
        self.start();v1=self.submit()
        self.assertEqual(self.review(v1,'fail',feedback='Correct sample date')['phase'],'rework')
        v2=self.submit('s2','version 2')
        self.assertNotEqual(v1['digest'],v2['digest'])
        self.assertEqual(self.db.execute('SELECT content FROM artifact WHERE rev=1').fetchone()[0],'version 1')
        with self.assertRaises(Refused):self.review(v1,key='late')
        with self.assertRaises(Refused):self.review({**v2,'digest':v1['digest']},key='wrong-digest')
        with self.assertRaises(Refused):self.deliver(v2)
        self.review(v2,key='b2')
        with self.assertRaises(Refused):self.deliver(v1)
        self.assertEqual(self.deliver(v2)['phase'],'delivered')
    def test_fail_feedback_required_and_bound_limit(self):
        self.start();v1=self.submit()
        with self.assertRaises(Refused):self.review(v1,'fail')
        self.review(v1,'fail',feedback='fix date')
        v2=self.submit('s2','still wrong')
        self.assertEqual(self.review(v2,'fail','b2',feedback='still wrong')['phase'],'blocked')
        with self.assertRaises(Refused):self.submit('s3','try forever')
        with self.assertRaises(Refused):self.deliver(v2)
    def test_unknown_no_silent_retry_or_delivery(self):
        self.start();r=self.submit()
        self.assertEqual(self.review(r,'unknown')['phase'],'unknown')
        with self.assertRaises(Refused):self.review(r,key='new-key')
        with self.assertRaises(Refused):self.deliver(r)
    def test_replay_and_conflict_after_db_reopen(self):
        self.start();r=self.submit();approved=self.review(r);self.db.close();self.db=connect(self.path)
        self.assertEqual(self.review(r),approved)
        with self.assertRaises(Refused):self.review(r,'fail',feedback='different')
        self.assertEqual(self.db.execute('SELECT count(*) FROM review_job').fetchone()[0],1)
        self.assertEqual(self.deliver(r)['phase'],'delivered')
        self.assertEqual(self.deliver(r)['phase'],'delivered')
    def test_revocation_after_submit_blocks_review_and_delivery(self):
        self.start();r=self.submit()
        self.db.execute("UPDATE member SET active=0 WHERE id='B'")
        with self.assertRaises(Refused):self.review(r)
        self.db.execute("UPDATE member SET active=1 WHERE id='B'")
        self.review(r)
        self.db.execute("UPDATE member SET active=0 WHERE id='B'")
        with self.assertRaises(Refused):self.deliver(r)
    def test_template_update_retains_relation_memory_frozen_versions(self):
        self.start()
        self.db.execute("UPDATE member SET template_rev=2 WHERE id='A'")
        self.assertEqual(member(self.db,'A')['reviewer'],'B')
        self.assertEqual(member(self.db,'A')['memory'],'A private')
        configure(self.db,'A','C')
        self.assertEqual(read_work(self.db,'w')['reviewer'],'B')
        self.assertEqual(read_work(self.db,'w')['a_rev'],1)
        freeze(self.db,'next','A','sa2','sc2')
        self.assertEqual(read_work(self.db,'next')['reviewer'],'C')
        self.assertEqual(read_work(self.db,'next')['a_rev'],2)
    def test_other_work_version_and_receipt_cannot_substitute(self):
        self.start();freeze(self.db,'other','A','oa','ob');r=self.submit()
        # both version 1 with different bytes: receipt remains scoped to work, exact B session, digest.
        other=act(self.db,'other-submit','submit','other','A','oa',content='different work')
        with self.assertRaises(Refused):self.review(other)
        with self.assertRaises(Refused):act(self.db,'cross','review','other','B','sb',rev=other['rev'],digest=other['digest'],outcome='pass')
        self.review(r)
        self.assertEqual(read_work(self.db,'other')['phase'],'review')
    def test_two_real_process_duplicate_submission_single_review_job(self):
        self.start();ctx=mp.get_context('spawn');go=ctx.Event();q=ctx.Queue()
        workers=[ctx.Process(target=race_submit,args=(self.path,go,q)) for _ in range(2)]
        for p in workers:p.start()
        go.set();outs=[q.get(timeout=15) for _ in workers]
        for p in workers:p.join(15);self.assertEqual(p.exitcode,0)
        self.assertEqual(outs[0],outs[1]);self.assertEqual(outs[0][0],'ok')
        self.assertEqual(self.db.execute('SELECT count(*) FROM review_job').fetchone()[0],1)
        self.assertEqual(self.db.execute('SELECT count(*) FROM artifact').fetchone()[0],1)
        self.assertEqual(self.db.execute('SELECT count(*) FROM receipt').fetchone()[0],1)
        self.assertEqual(self.db.execute('PRAGMA integrity_check').fetchone()[0],'ok')
if __name__=='__main__':
    unittest.main(verbosity=2)
