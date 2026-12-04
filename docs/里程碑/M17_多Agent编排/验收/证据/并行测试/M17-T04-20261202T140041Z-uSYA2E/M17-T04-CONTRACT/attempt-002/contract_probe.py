#!/usr/bin/env python3
"""M17 candidate SQLite contract experiments, not production Workflow Engine.
No actual model, remote calls, or user data; real local durable DB and process transitions.
"""
import argparse, contextlib, hashlib, json, os, platform, sqlite3, subprocess, sys, tempfile, time, traceback
from pathlib import Path

SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE config_revision(id TEXT PRIMARY KEY, content TEXT NOT NULL);
CREATE TRIGGER immutable_config_revision BEFORE UPDATE ON config_revision
BEGIN SELECT RAISE(ABORT,'immutable revision'); END;
CREATE TABLE config_library(id TEXT PRIMARY KEY, active TEXT NOT NULL REFERENCES config_revision(id));
CREATE TABLE runs(
 id TEXT PRIMARY KEY, owner TEXT, epoch INTEGER NOT NULL DEFAULT 0,
 plan_rev INTEGER NOT NULL DEFAULT 1, config_rev TEXT NOT NULL REFERENCES config_revision(id),
 strict_read INTEGER NOT NULL CHECK(strict_read IN (0,1)),
 state TEXT NOT NULL DEFAULT 'active' CHECK(state IN ('active','cancelled')),
 attempt_cap INTEGER NOT NULL CHECK(attempt_cap>0),
 unit_cap INTEGER NOT NULL CHECK(unit_cap>0));
CREATE TABLE attempts(
 run TEXT NOT NULL REFERENCES runs(id), key TEXT NOT NULL, body_digest TEXT NOT NULL,
 plan_rev INTEGER NOT NULL, epoch INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('reserved','running','unknown','dispatch-confirmed','done','cancelled')),
 PRIMARY KEY(run,key));
CREATE TABLE approvals(
 id TEXT PRIMARY KEY, run TEXT NOT NULL, attempt TEXT NOT NULL,
 envelope TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN
 ('pending','approved','denied','expired','cancelled','consumed')),
 FOREIGN KEY(run,attempt) REFERENCES attempts(run,key));
CREATE TABLE usage(
 receipt TEXT PRIMARY KEY, run TEXT NOT NULL, attempt TEXT NOT NULL,
 units INTEGER CHECK(units>=0), FOREIGN KEY(run,attempt) REFERENCES attempts(run,key),
 UNIQUE(run,attempt));
"""

class Rejected(Exception): pass

def require(condition, reason):
    if not condition:
        raise Rejected(reason)

def connect(path):
    db = sqlite3.connect(path, timeout=10, isolation_level=None)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA busy_timeout=10000")
    db.execute("PRAGMA synchronous=FULL")
    return db

@contextlib.contextmanager
def tx(db):
    db.execute("BEGIN IMMEDIATE")
    try:
        yield
    except BaseException:
        db.rollback()
        raise
    else:
        db.commit()

def scalar(db, sql, *args):
    return db.execute(sql,args).fetchone()[0]

def digest(v):
    return hashlib.sha256(json.dumps(v, sort_keys=True, separators=(',',':')).encode()).hexdigest()

def lookup(db, run):
    row = db.execute("SELECT * FROM runs WHERE id=?",(run,)).fetchone()
    require(row is not None, 'unknown run')
    return row

def guard(db, run, owner, epoch):
    row=lookup(db,run)
    require(row['owner']==owner and row['epoch']==epoch,'stale owner/epoch')
    return row

def owner_claim(db,run,owner):
    with tx(db):
        row=lookup(db,run)
        if row['owner'] is not None:
            return None
        epoch=row['epoch']+1
        db.execute("UPDATE runs SET owner=?,epoch=? WHERE id=?",(owner,epoch,run))
        return epoch

def takeover(db,run,old_owner,old_epoch,new_owner,stopped_proof):
    # 'stopped_proof' represents trusted external evidence. In this probe it is
    # computed from the original child handles and observed exit records.
    # This is NOT a production OS identity verifier.
    with tx(db):
        guard(db,run,old_owner,old_epoch)
        require(stopped_proof,'owner not proved stopped')
        new_epoch=old_epoch+1
        db.execute("UPDATE runs SET owner=?,epoch=? WHERE id=?",(new_owner,new_epoch,run))
        db.execute("UPDATE attempts SET state='unknown' WHERE run=? AND state IN ('reserved','running','dispatch-confirmed')",(run,))
        return new_epoch

def create_run(db,run,strict=0,attempt_cap=3,unit_cap=100,config_rev='cfg-v1'):
    db.execute("INSERT INTO runs(id,strict_read,attempt_cap,unit_cap,config_rev) VALUES(?,?,?,?,?)",
               (run,strict,attempt_cap,unit_cap,config_rev))

def claim_attempt(db,run,owner,epoch,key,body):
    with tx(db):
        r=guard(db,run,owner,epoch)
        require(r['state']=='active','run not active')
        signature=digest(body)
        old=db.execute("SELECT * FROM attempts WHERE run=? AND key=?",(run,key)).fetchone()
        if old is not None:
            require(old['body_digest']==signature and old['plan_rev']==r['plan_rev'],'receipt key mismatch')
            return {'duplicate':True,'state':old['state']}
        require(not scalar(db,"SELECT COUNT(*) FROM attempts WHERE run=? AND state IN ('reserved','running','unknown','dispatch-confirmed')",run),
                'active or unknown original attempt')
        require(not scalar(db,"SELECT COUNT(*) FROM usage WHERE run=? AND units IS NULL",run),'usage unknown')
        require(scalar(db,"SELECT COUNT(*) FROM attempts WHERE run=?",run)<r['attempt_cap'],'attempt cap')
        require(scalar(db,"SELECT IFNULL(SUM(units),0) FROM usage WHERE run=?",run)<r['unit_cap'],'usage cap')
        db.execute("INSERT INTO attempts VALUES(?,?,?,?,?,'reserved')",(run,key,signature,r['plan_rev'],epoch))
        return {'duplicate':False,'state':'reserved'}

def enter_running(db,run,owner,epoch,key):
    with tx(db):
        guard(db,run,owner,epoch)
        n=db.execute("UPDATE attempts SET state='running' WHERE run=? AND key=? AND epoch=? AND state='reserved'",
                     (run,key,epoch)).rowcount
        require(n==1,'not current reservation')

def reconcile_effect(db,run,owner,epoch,key,effect_db):
    # Read, don't resend, external fixture ledger. A missing ledger record is
    # unknown, not proof that a dispatch never happened.
    r=effect_db.execute("SELECT body_digest FROM effects WHERE run=? AND key=?",(run,key)).fetchone()
    with tx(db):
        guard(db,run,owner,epoch)
        a=db.execute("SELECT * FROM attempts WHERE run=? AND key=?",(run,key)).fetchone()
        require(a is not None and a['state']=='unknown','not an unknown original')
        require(r is not None and r['body_digest']==a['body_digest'],'original result not proved')
        # This only reconciles the observed fixture dispatch receipt, not model/task success.
        db.execute("UPDATE attempts SET state='dispatch-confirmed' WHERE run=? AND key=?",(run,key))
    return {'admitted':True,'state':'dispatch-confirmed','source':'independent fixture operation ledger; not real model completion'}

def finish(db,run,owner,epoch,key,receipt,units):
    with tx(db):
        guard(db,run,owner,epoch)
        r=db.execute("SELECT * FROM usage WHERE receipt=?",(receipt,)).fetchone()
        if r is not None:
            require((r['run'],r['attempt'],r['units'])==(run,key,units),'usage receipt mismatch')
            return False
        require(units is None or (isinstance(units,int) and units>=0),'invalid meter')
        a=db.execute("SELECT state FROM attempts WHERE run=? AND key=?",(run,key)).fetchone()
        require(a and a['state']=='running','no running attempt to settle')
        db.execute("INSERT INTO usage VALUES(?,?,?,?)",(receipt,run,key,units))
        db.execute("UPDATE attempts SET state='done' WHERE run=? AND key=?",(run,key))
        return True

def approval_envelope(run,key,rev,scope):
    return json.dumps(dict(run=run,attempt=key,plan_rev=rev,scope=scope),sort_keys=True,separators=(',',':'))

def open_approval(db,run,owner,epoch,key,rid,scope):
    with tx(db):
        r=guard(db,run,owner,epoch)
        a=db.execute("SELECT * FROM attempts WHERE run=? AND key=?",(run,key)).fetchone()
        require(r['state']=='active' and a and a['state']=='running' and a['plan_rev']==r['plan_rev'],'inactive request')
        require(not (r['strict_read'] and scope!='read'),'strict read cannot upgrade')
        e=approval_envelope(run,key,r['plan_rev'],scope)
        old=db.execute("SELECT envelope FROM approvals WHERE id=?",(rid,)).fetchone()
        if old:
            require(old[0]==e,'approval id mismatch')
            return e
        db.execute("INSERT INTO approvals VALUES(?,?,?,?,'pending')",(rid,run,key,e))
        return e

def approval_check(db,run,owner,epoch,rid,envelope,expected):
    r=guard(db,run,owner,epoch)
    p=db.execute("SELECT * FROM approvals WHERE id=?",(rid,)).fetchone()
    require(p is not None and p['state']==expected and p['run']==run and p['envelope']==envelope,'wrong request/envelope/state')
    a=db.execute("SELECT * FROM attempts WHERE run=? AND key=?",(run,p['attempt'])).fetchone()
    e=json.loads(envelope)
    require(r['state']=='active' and a and a['state']=='running' and e['plan_rev']==r['plan_rev'] and a['plan_rev']==r['plan_rev'],
            'stale or inactive run/attempt/revision')
    require(not (r['strict_read'] and e['scope']!='read'),'strict read cannot upgrade')
    return p

def decide(db,run,owner,epoch,rid,envelope,outcome,decision_source):
    # Policy shape only. Source value is synthetic; no identity provider/UI is tested.
    with tx(db):
        require(decision_source=='fixture-host-user-event','not a host decision')
        approval_check(db,run,owner,epoch,rid,envelope,'pending')
        require(outcome in ('approved','denied','expired','cancelled'),'invalid decision')
        db.execute("UPDATE approvals SET state=? WHERE id=?",(outcome,rid))

def consume(db,run,owner,epoch,rid,envelope):
    with tx(db):
        approval_check(db,run,owner,epoch,rid,envelope,'approved')
        db.execute("UPDATE approvals SET state='consumed' WHERE id=?",(rid,))

def denied(func,expected):
    try:
        func()
    except (Rejected,sqlite3.IntegrityError) as e:
        if expected not in str(e):
            raise AssertionError(f'wanted rejection {expected!r}, got {str(e)!r}') from e
        return str(e)
    raise AssertionError(f'expected rejection {expected!r}')

def child_mode(a):
    with contextlib.closing(connect(a.db)) as db:
        # Independent interpreter process waits for the parent to release a pipe barrier.
        sys.stdin.readline()
        epoch=owner_claim(db,a.run,a.owner)
        if a.child=='contend':
            print(json.dumps(dict(pid=os.getpid(),owner=a.owner,epoch=epoch)),flush=True)
            return
        assert epoch
        body=dict(intent='fixture-local-side-effect',run=a.run)
        assert not claim_attempt(db,a.run,a.owner,epoch,'one',body)['duplicate']
        if a.child=='crash-effect':
            enter_running(db,a.run,a.owner,epoch,'one')
            # A second actual SQLite ledger acts as a local fixture service.
            # Write and close before deliberately losing host receipt.
            with contextlib.closing(connect(a.effects)) as e:
                with tx(e):
                    e.execute("INSERT INTO effects VALUES(?,?,?)",(a.run,'one',digest(body)))
        # Simulate host dying after commit but before acknowledgement.
        os._exit(73 if a.child=='crash-effect' else 74)

def run_probe(a):
    out=Path(a.output).resolve()
    inputs=Path(a.input).resolve()
    checks=[]
    children=[]
    result=dict(schema='m17-t04-candidate-contract-v1',scope='development research, candidate only',
                started_at_utc=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),
                python=platform.python_version(),sqlite=sqlite3.sqlite_version,platform=platform.platform(),checks=checks,
                limitations=[
                    'Local candidate schema and policy, not production SQLite migrations or actual Workflow Engine/IPC/driver',
                    'External side effect is a local independent SQLite fixture and dispatch receipt, not real worker execution or billing',
                    'Owner exits are observed via child process handles; production exact host identity/fencing recovery is not tested',
                    'Approval identity is synthetic host-event classification, not real user/OS/driver authorization',
                    'Usage units synthetic, not token or cost measurements; unknown meter reconciliation, provider support and in-flight hard limits not tested; C09 explicitly shows potential usage overshoot under admission-only caps',
                    'Revision fixture is a minimal immutable config record, not production team/template configuration lifecycle'])
    def check(id,name,fn):
        facts=fn()
        checks.append(dict(id=id,name=name,status='passed',facts=facts))
        print(f'{id} PASS {name} {json.dumps(facts,ensure_ascii=False,sort_keys=True)}',flush=True)
    def spawn(dbfile,effects,run,owner,mode):
        cmd=[sys.executable,'-B',str(Path(__file__).resolve()),'--child',mode,'--db',str(dbfile),'--effects',str(effects),'--run',run,'--owner',owner]
        p=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        children.append(p)
        return p
    def gather(p):
        stdout,stderr=p.communicate(timeout=15)
        assert not stderr,stderr
        return stdout,p.returncode
    def launch(p):
        assert p.stdin is not None
        p.stdin.write('\n'); p.stdin.flush()
    runtime=Path(tempfile.mkdtemp(prefix='candidate-db-',dir=out.parent))
    dbfile=runtime/'host.sqlite'
    effectfile=runtime/'effect.sqlite'
    try:
        input_hashes={}
        for line in (inputs/'SHA256.txt').read_text().splitlines():
            expected,name=line.split()
            actual=hashlib.sha256((inputs/name).read_bytes()).hexdigest()
            assert expected==actual,(name,expected,actual)
            input_hashes[name]=actual
        result['frozen_inputs']=input_hashes
        with contextlib.closing(connect(dbfile)) as db, contextlib.closing(connect(effectfile)) as e:
            assert scalar(db,'PRAGMA journal_mode=WAL')=='wal'
            assert scalar(e,'PRAGMA journal_mode=WAL')=='wal'
            db.executescript(SCHEMA)
            e.execute("CREATE TABLE effects(run TEXT, key TEXT, body_digest TEXT NOT NULL, PRIMARY KEY(run,key))")
            db.execute("INSERT INTO config_revision VALUES('cfg-v1','team-A/default-X/skill-v1')")
            db.execute("INSERT INTO config_library VALUES('official-copy','cfg-v1')")
            def c01():
                create_run(db,'r-owner')
                ps=[spawn(dbfile,effectfile,'r-owner',f'child-{i}','contend') for i in range(4)]
                for p in ps: launch(p)
                rows=[]
                for p in ps:
                    stdout,code=gather(p)
                    assert code==0 and stdout
                    row=json.loads(stdout); assert row['pid']==p.pid
                    rows.append({**row,'exit_code':code})
                winners=[row for row in rows if row['epoch']]
                assert len(winners)==1
                winner=winners[0]; before=lookup(db,'r-owner')
                assert before['owner']==winner['owner'] and before['epoch']==1
                unknown=denied(lambda:takeover(db,'r-owner',winner['owner'],1,'recovery',False),'not proved')
                old_child=next(p for p in ps if p.pid==winner['pid'])
                epoch=takeover(db,'r-owner',winner['owner'],1,'recovery',old_child.poll()==0)
                stale=denied(lambda:claim_attempt(db,'r-owner',winner['owner'],1,'old',{}),'stale owner')
                assert epoch==2 and lookup(db,'r-owner')['owner']=='recovery'
                return dict(contenders=rows,unproved_takeover=unknown,after_recovery=dict(owner='recovery',epoch=2),stale_owner_write=stale)
            check('C01','cross-process exclusive authority, observed exit and stale epoch fencing',c01)
            def crash(run,mode):
                create_run(db,run)
                p=spawn(dbfile,effectfile,run,'crashed-owner',mode)
                launch(p)
                stdout,code=gather(p)
                assert code==(73 if mode=='crash-effect' else 74) and stdout==''
                pre=db.execute("SELECT state FROM attempts WHERE run=? AND key='one'",(run,)).fetchone()[0]
                assert pre==('running' if mode=='crash-effect' else 'reserved')
                assert owner_claim(db,run,'new') is None
                epoch=takeover(db,run,'crashed-owner',1,'new',p.poll()==code)
                assert epoch==2
                body=dict(intent='fixture-local-side-effect',run=run)
                duplicate=claim_attempt(db,run,'new',epoch,'one',body)
                assert duplicate==dict(duplicate=True,state='unknown')
                mismatch=denied(lambda:claim_attempt(db,run,'new',epoch,'one',{'other':'body'}),'receipt key mismatch')
                new_rejected=denied(lambda:claim_attempt(db,run,'new',epoch,'new-key',body),'active or unknown')
                effect_count=scalar(e,"SELECT COUNT(*) FROM effects WHERE run=?",run)
                if mode=='crash-effect':
                    assert effect_count==1
                    recovered=reconcile_effect(db,run,'new',epoch,'one',e)
                    assert scalar(db,"SELECT state FROM attempts WHERE run=? AND key='one'",run)=='dispatch-confirmed'
                    assert scalar(e,"SELECT COUNT(*) FROM effects WHERE run=?",run)==1
                    recovered['still_blocks_new_attempt']=denied(lambda:claim_attempt(db,run,'new',epoch,'after-receipt',body),'active or unknown')
                    recovered['no_usage_settlement_from_receipt']=denied(lambda:finish(db,run,'new',epoch,'one','fixture-receipt-only',0),'no running attempt')
                    recovered['same_key_state']=claim_attempt(db,run,'new',epoch,'one',body)
                    assert recovered['same_key_state']==dict(duplicate=True,state='dispatch-confirmed')
                else:
                    assert effect_count==0
                    recovered=denied(lambda:reconcile_effect(db,run,'new',epoch,'one',e),'result not proved')
                    assert scalar(db,"SELECT state FROM attempts WHERE run=? AND key='one'",run)=='unknown'
                return dict(pid=p.pid,exit_code=code,prior_state=pre,duplicate=duplicate,mismatched_body=mismatch,
                            new_attempt=new_rejected,effect_rows=effect_count,reconciliation=recovered)
            check('C02','durable claim, committed fixture dispatch, lost host response, read-only reconciliation',lambda:crash('r-effect','crash-effect'))
            check('C03','crash before observable effect retains unknown; no automatic re-dispatch',lambda:crash('r-noeffect','crash-reserve'))
            def start(run,strict=0,attempt_cap=3,unit_cap=100):
                create_run(db,run,strict,attempt_cap,unit_cap)
                epoch=owner_claim(db,run,'host')
                assert epoch==1
                claim_attempt(db,run,'host',epoch,'a1',dict(spec='one'))
                enter_running(db,run,'host',epoch,'a1')
                return epoch
            def c04():
                ep=start('r-approve')
                env=open_approval(db,'r-approve','host',ep,'a1','req1','write')
                altered=approval_envelope('r-approve','a1',1,'network')
                bad_scope=denied(lambda:decide(db,'r-approve','host',ep,'req1',altered,'approved','fixture-host-user-event'),'wrong request')
                bad_actor=denied(lambda:decide(db,'r-approve','host',ep,'req1',env,'approved','agent-text'),'not a host decision')
                wrong_run=denied(lambda:consume(db,'r-approve','host',ep,'req1',approval_envelope('another','a1',1,'write')),'wrong request')
                wrong_attempt=denied(lambda:decide(db,'r-approve','host',ep,'req1',approval_envelope('r-approve','a2',1,'write'),'approved','fixture-host-user-event'),'wrong request')
                decide(db,'r-approve','host',ep,'req1',env,'approved','fixture-host-user-event')
                consume(db,'r-approve','host',ep,'req1',env)
                repeat=denied(lambda:consume(db,'r-approve','host',ep,'req1',env),'wrong request')
                assert scalar(db,"SELECT state FROM approvals WHERE id='req1'")=='consumed'
                return dict(wrong_scope=bad_scope,nonhost_decision=bad_actor,foreign_run=wrong_run,wrong_attempt=wrong_attempt,
                            valid_state='consumed',duplicate_consume=repeat)
            check('C04','approval exact Run/Attempt/revision/scope and one-use consumption',c04)
            def c05():
                reasons={}
                for outcome in ['denied','expired','cancelled']:
                    run='r-'+outcome; ep=start(run)
                    env=open_approval(db,run,'host',ep,'a1','req-'+outcome,'write')
                    decide(db,run,'host',ep,'req-'+outcome,env,outcome,'fixture-host-user-event')
                    reasons[outcome]=denied(lambda:consume(db,run,'host',ep,'req-'+outcome,env),'wrong request')
                ep=start('r-stale')
                env=open_approval(db,'r-stale','host',ep,'a1','req-stale','write')
                # Explicit revision is fixture action only; not a runtime graph-editing contract.
                db.execute("UPDATE runs SET plan_rev=2 WHERE id='r-stale'")
                reasons['stale_revision']=denied(lambda:decide(db,'r-stale','host',ep,'req-stale',env,'approved','fixture-host-user-event'),'stale or inactive')
                ep=start('r-cancel')
                env=open_approval(db,'r-cancel','host',ep,'a1','req-cancel','write')
                decide(db,'r-cancel','host',ep,'req-cancel',env,'approved','fixture-host-user-event')
                db.execute("UPDATE runs SET state='cancelled' WHERE id='r-cancel'")
                reasons['cancelled_run']=denied(lambda:consume(db,'r-cancel','host',ep,'req-cancel',env),'stale or inactive')
                ep=start('r-read',strict=1)
                reasons['strict_upgrade']=denied(lambda:open_approval(db,'r-read','host',ep,'a1','req-upgrade','write'),'strict read')
                assert scalar(db,"SELECT COUNT(*) FROM approvals WHERE id='req-upgrade'")==0
                env=open_approval(db,'r-read','host',ep,'a1','req-read','read')
                decide(db,'r-read','host',ep,'req-read',env,'approved','fixture-host-user-event')
                consume(db,'r-read','host',ep,'req-read',env)
                assert scalar(db,"SELECT strict_read FROM runs WHERE id='r-read'")==1
                return dict(blocked=reasons,strict_read_remains=1,read_approval_state='consumed')
            check('C05','denial/expiration/cancellation/stale revision blocked; strict read not upgraded',c05)
            def c06():
                ep=start('r-budget',attempt_cap=3,unit_cap=10)
                a=finish(db,'r-budget','host',ep,'a1','usage-1',3)
                b=finish(db,'r-budget','host',ep,'a1','usage-1',3)
                assert a and not b
                mismatch=denied(lambda:finish(db,'r-budget','host',ep,'a1','usage-1',4),'receipt mismatch')
                assert scalar(db,"SELECT SUM(units) FROM usage WHERE run='r-budget'")==3
                claim_attempt(db,'r-budget','host',ep,'a2',dict(spec='two'))
                enter_running(db,'r-budget','host',ep,'a2')
                finish(db,'r-budget','host',ep,'a2','usage-2',7)
                deny_cap=denied(lambda:claim_attempt(db,'r-budget','host',ep,'a3',dict(spec='three')),'usage cap')
                assert scalar(db,"SELECT COUNT(*) FROM attempts WHERE run='r-budget'")==2
                ep=start('r-count',attempt_cap=1,unit_cap=100)
                finish(db,'r-count','host',ep,'a1','usage-count',0)
                count_cap=denied(lambda:claim_attempt(db,'r-count','host',ep,'a2',dict(spec='two')),'attempt cap')
                return dict(total_units=10,receipt_count=2,duplicate_charge='no',mismatched_receipt=mismatch,
                            next_dispatch=deny_cap,zero_units_measured=True,attempt_limit_rejection=count_cap)
            check('C06','idempotent synthetic usage settlement and bounded next dispatch',c06)
            def c07():
                ep=start('r-usage-unknown')
                assert finish(db,'r-usage-unknown','host',ep,'a1','usage-unknown',None)
                assert not finish(db,'r-usage-unknown','host',ep,'a1','usage-unknown',None)
                reject=denied(lambda:claim_attempt(db,'r-usage-unknown','host',ep,'a2',dict(spec='two')),'usage unknown')
                assert scalar(db,"SELECT units FROM usage WHERE receipt='usage-unknown'") is None
                assert scalar(db,"SELECT COUNT(*) FROM attempts WHERE run='r-usage-unknown'")==1
                return dict(units=None,is_not_zero=True,next_dispatch=reject)
            check('C07','unknown usage distinctly persisted and conservatively blocks next dispatch',c07)
            def c08():
                create_run(db,'r-history')
                db.execute("INSERT INTO config_revision VALUES('cfg-v2','team-B/default-Y/skill-v2')")
                db.execute("UPDATE config_library SET active='cfg-v2' WHERE id='official-copy'")
                create_run(db,'r-new',config_rev='cfg-v2')
                old=scalar(db,"SELECT content FROM config_revision JOIN runs ON config_revision.id=runs.config_rev WHERE runs.id='r-history'")
                new=scalar(db,"SELECT content FROM config_revision JOIN runs ON config_revision.id=runs.config_rev WHERE runs.id='r-new'")
                assert old=='team-A/default-X/skill-v1' and new=='team-B/default-Y/skill-v2'
                mutation=denied(lambda: db.execute("UPDATE config_revision SET content='different' WHERE id='cfg-v1'"),'immutable revision')
                deletion=denied(lambda: db.execute("DELETE FROM config_revision WHERE id='cfg-v1'"),'FOREIGN KEY')
                return dict(history_revision='cfg-v1',new_revision='cfg-v2',history_content=old,new_content=new,
                            referenced_deletion=deletion,old_revision_mutation=mutation)
            check('C08','minimal immutable config revision and referenced history protection',c08)
            def c09():
                ep=start('r-budget-overshoot',attempt_cap=3,unit_cap=10)
                finish(db,'r-budget-overshoot','host',ep,'a1','overshoot-first',9)
                claim_attempt(db,'r-budget-overshoot','host',ep,'a2',dict(spec='two'))
                enter_running(db,'r-budget-overshoot','host',ep,'a2')
                finish(db,'r-budget-overshoot','host',ep,'a2','overshoot-second',5)
                total=scalar(db,"SELECT SUM(units) FROM usage WHERE run='r-budget-overshoot'")
                assert total==14
                refused=denied(lambda:claim_attempt(db,'r-budget-overshoot','host',ep,'a3',dict(spec='three')),'usage cap')
                return dict(admission_cap=10,billed_fixture_units=14,overshoot_units=4,next_dispatch=refused,
                            finding='admission-only accounting is not an in-flight hard cost cap')
            check('C09','measure and expose in-flight cap overshoot; next dispatch refused',c09)
        with contextlib.closing(connect(dbfile)) as db:
            assert scalar(db,'PRAGMA integrity_check')=='ok'
            assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
            # Reopen final persistent graph without prior connections.
            assert scalar(db,"SELECT config_rev FROM runs WHERE id='r-history'")=='cfg-v1'
            assert scalar(db,"SELECT state FROM attempts WHERE run='r-noeffect'")=='unknown'
            assert scalar(db,"SELECT state FROM attempts WHERE run='r-effect'")=='dispatch-confirmed'
            result['final_reopen']=dict(integrity_check='ok',foreign_key_check='no rows',history='cfg-v1',unknown='preserved',receipt_only='dispatch-confirmed')
        result['status']='passed'
    except BaseException as exc:
        result['status']='failed'
        result['error']=dict(type=type(exc).__name__,message=str(exc),traceback=traceback.format_exc())
        print(result['error']['traceback'],file=sys.stderr)
    finally:
        # Only handles spawned by this script and runtime it created. Artifacts remain.
        for p in children:
            if p.poll() is None:
                p.kill();p.communicate(timeout=5)
        removed=[]
        for path in runtime.iterdir():
            path.unlink(); removed.append(path.name)
        runtime.rmdir()
        cleanup=dict(children=[dict(pid=p.pid,exit_code=p.poll(),exited=p.poll() is not None) for p in children],
                     runtime=str(runtime),removed_files=removed,runtime_absent=not runtime.exists(),
                     checked_only_private_fixture=True)
        result['completed_at_utc']=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())
        (out/'cleanup.json').write_text(json.dumps(cleanup,indent=2)+'\n')
        (out/'result.json').write_text(json.dumps(result,indent=2)+'\n')
        print(json.dumps(dict(status=result['status'],passed=len(checks),cleanup=cleanup),sort_keys=True),flush=True)
    return 0 if result['status']=='passed' else 1

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--input');p.add_argument('--output')
    p.add_argument('--child',choices=['contend','crash-effect','crash-reserve'])
    p.add_argument('--db');p.add_argument('--effects');p.add_argument('--run');p.add_argument('--owner')
    a=p.parse_args()
    return child_mode(a) if a.child else run_probe(a)

if __name__=='__main__': sys.exit(main())
