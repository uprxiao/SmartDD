#!/usr/bin/env python3
"""M17 R0.3/T0.3 isolated candidate SQLite ledger experiment.
No production imports, model/Agent invocations, network, or project mutations.
Run: python3 probe.py --input ../input --output attempt-001
"""
import argparse
import contextlib
import datetime as dt
import hashlib
import json
import os
import pathlib
import platform
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import traceback

UTC = dt.timezone.utc

def now():
    return dt.datetime.now(UTC).isoformat()

def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"))

def digest(value):
    return hashlib.sha256(canonical(value).encode()).hexdigest()

def file_sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

class Rejected(Exception):
    pass

def require(condition, reason):
    if not condition:
        raise Rejected(reason)

def assert_equal(actual, expected):
    if actual != expected:
        raise AssertionError((actual, expected))

def rejects(operation, expected):
    try:
        operation()
    except Rejected as exc:
        assert_equal(str(exc), expected)
        return str(exc)
    raise AssertionError(f"expected rejection: {expected}")

SCHEMA = """
CREATE TABLE biz_run(
 run_id TEXT PRIMARY KEY, plan_revision INTEGER NOT NULL, integration_version TEXT
);
CREATE TABLE plan(
 run_id TEXT NOT NULL REFERENCES biz_run(run_id),
 rev INTEGER NOT NULL,
 spec_json TEXT NOT NULL,
 spec_sha TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('draft','confirmed')),
 PRIMARY KEY(run_id,rev)
);
CREATE TABLE ticket(
 run_id TEXT NOT NULL, rev INTEGER NOT NULL, ticket_id TEXT NOT NULL,
 resource TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
 CHECK(status IN ('pending','running','unknown','succeeded','failed')),
 current_attempt TEXT, artifact_version TEXT,
 PRIMARY KEY(run_id,rev,ticket_id),
 FOREIGN KEY(run_id,rev) REFERENCES plan(run_id,rev)
);
CREATE TABLE dep(
 run_id TEXT NOT NULL, rev INTEGER NOT NULL, target TEXT NOT NULL, source TEXT NOT NULL,
 PRIMARY KEY(run_id,rev,target,source),
 FOREIGN KEY(run_id,rev,target) REFERENCES ticket(run_id,rev,ticket_id),
 FOREIGN KEY(run_id,rev,source) REFERENCES ticket(run_id,rev,ticket_id),
 CHECK(target<>source)
);
CREATE TABLE attempt(
 attempt_id TEXT PRIMARY KEY, run_id TEXT NOT NULL, rev INTEGER NOT NULL,
 ticket_id TEXT NOT NULL, ordinal INTEGER NOT NULL, input_json TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('running','unknown','succeeded','failed')),
 superseded INTEGER NOT NULL DEFAULT 0 CHECK(superseded IN (0,1)),
 UNIQUE(run_id,rev,ticket_id,ordinal),
 FOREIGN KEY(run_id,rev,ticket_id) REFERENCES ticket(run_id,rev,ticket_id)
);
CREATE TABLE lease(
 resource TEXT PRIMARY KEY, attempt_id TEXT NOT NULL UNIQUE REFERENCES attempt(attempt_id)
);
CREATE TABLE receipt(
 kind TEXT NOT NULL, run_id TEXT NOT NULL REFERENCES biz_run(run_id),
 receipt_key TEXT NOT NULL, payload_sha TEXT NOT NULL, reply_json TEXT NOT NULL,
 PRIMARY KEY(kind,run_id,receipt_key)
);
CREATE TABLE artifact(
 run_id TEXT NOT NULL REFERENCES biz_run(run_id), attempt_id TEXT NOT NULL REFERENCES attempt(attempt_id),
 version TEXT NOT NULL, PRIMARY KEY(run_id,version), UNIQUE(attempt_id)
);
CREATE TABLE integration(
 run_id TEXT NOT NULL REFERENCES biz_run(run_id), version TEXT NOT NULL,
 inputs_json TEXT NOT NULL, PRIMARY KEY(run_id,version)
);
CREATE TABLE ticket_evidence(
 run_id TEXT NOT NULL REFERENCES biz_run(run_id), evidence_id TEXT NOT NULL,
 attempt_id TEXT NOT NULL REFERENCES attempt(attempt_id), artifact_version TEXT NOT NULL,
 outcome TEXT NOT NULL CHECK(outcome IN ('pass','fail')),
 PRIMARY KEY(run_id,evidence_id)
);
CREATE TABLE integration_evidence(
 run_id TEXT NOT NULL, evidence_id TEXT NOT NULL, version TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('test','review')), outcome TEXT NOT NULL CHECK(outcome IN ('pass','fail')),
 PRIMARY KEY(run_id,evidence_id), FOREIGN KEY(run_id,version) REFERENCES integration(run_id,version)
);
"""

def connect(db, log=None):
    con=sqlite3.connect(db, isolation_level=None, timeout=10)
    con.row_factory=sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    con.execute("PRAGMA busy_timeout=10000")
    if log:
        con.set_trace_callback(log)
    return con

@contextlib.contextmanager
def tx(con):
    con.execute("BEGIN IMMEDIATE")
    try:
        yield
    except BaseException:
        con.rollback()
        raise
    else:
        con.commit()

def init_db(db, log):
    con=connect(db,log)
    assert_equal(con.execute("PRAGMA journal_mode=WAL").fetchone()[0],"wal")
    con.executescript(SCHEMA)
    return con

def row(con, sql, params=()):
    r=con.execute(sql,params).fetchone()
    return dict(r) if r else None

def rows(con, sql, params=()):
    return [dict(r) for r in con.execute(sql,params)]

def scalar(con, sql, params=()):
    return con.execute(sql,params).fetchone()[0]

def get_receipt(con, kind, run, key, payload):
    r=row(con,"SELECT * FROM receipt WHERE kind=? AND run_id=? AND receipt_key=?",(kind,run,key))
    if not r:
        return None
    require(r["payload_sha"]==digest(payload),"receipt_payload_mismatch")
    return json.loads(r["reply_json"])

def put_receipt(con, kind, run, key, payload, reply):
    con.execute("INSERT INTO receipt VALUES(?,?,?,?,?)",(kind,run,key,digest(payload),canonical(reply)))
    return reply

def draft(con, run, rev, specs):
    with tx(con):
        if row(con,"SELECT run_id FROM biz_run WHERE run_id=?",(run,)):
            require(not scalar(con,"SELECT count(*) FROM ticket WHERE run_id=?",(run,)),"plan_frozen")
            con.execute("UPDATE biz_run SET plan_revision=? WHERE run_id=?",(rev,run))
        else:
            con.execute("INSERT INTO biz_run VALUES(?,?,NULL)",(run,rev))
        body=canonical(specs)
        con.execute("INSERT INTO plan VALUES(?,?,?,?, 'draft')",(run,rev,body,digest(specs)))

def validate_specs(specs):
    require(isinstance(specs,list) and 1<=len(specs)<=6,"invalid_size")
    ids=[]
    for s in specs:
        require(set(s)=={"id","kind","resource","deps"} and s["kind"]=="ticket","one_level_only")
        require(isinstance(s["id"],str) and bool(s["id"]) and isinstance(s["resource"],str) and bool(s["resource"]),"invalid_identity")
        require(isinstance(s["deps"],list) and len(set(s["deps"]))==len(s["deps"]),"duplicate_dep")
        ids.append(s["id"])
    require(len(ids)==len(set(ids)),"duplicate_ticket")
    graph={s["id"]:s["deps"] for s in specs}
    require(all(p in graph and p!=k for k,deps in graph.items() for p in deps),"invalid_dep")
    visiting=set(); done=set()
    def visit(k):
        require(k not in visiting,"cycle")
        if k in done: return
        visiting.add(k)
        for p in graph[k]: visit(p)
        visiting.remove(k); done.add(k)
    for k in ids: visit(k)

def confirm(con,run,rev,expected_sha,key,approved):
    payload={"rev":rev,"sha":expected_sha,"approved":approved}
    with tx(con):
        old=get_receipt(con,"confirm",run,key,payload)
        if old: return old
        require(approved is True,"not_confirmed")
        r=row(con,"SELECT * FROM biz_run WHERE run_id=?",(run,))
        require(r is not None and r["plan_revision"]==rev,"plan_revision_stale")
        p=row(con,"SELECT * FROM plan WHERE run_id=? AND rev=?",(run,rev))
        require(p is not None and p["spec_sha"]==expected_sha,"plan_hash_stale")
        require(p["status"]=="draft","already_confirmed_use_receipt")
        specs=json.loads(p["spec_json"])
        validate_specs(specs)
        for s in specs:
            con.execute("INSERT INTO ticket(run_id,rev,ticket_id,resource) VALUES(?,?,?,?)",(run,rev,s["id"],s["resource"]))
        for s in specs:
            for dep in s["deps"]:
                con.execute("INSERT INTO dep VALUES(?,?,?,?)",(run,rev,s["id"],dep))
        con.execute("UPDATE plan SET status='confirmed' WHERE run_id=? AND rev=?",(run,rev))
        return put_receipt(con,"confirm",run,key,payload,{"run":run,"rev":rev,"tickets":[s["id"] for s in specs],"confirmation":key})

def claim(con,run,rev,ticket,key,provided_inputs):
    payload={"rev":rev,"ticket":ticket,"inputs":provided_inputs}
    with tx(con):
        old=get_receipt(con,"claim",run,key,payload)
        if old: return old
        require(row(con,"SELECT p.rev FROM plan p JOIN biz_run r ON r.run_id=p.run_id AND r.plan_revision=p.rev WHERE p.run_id=? AND p.rev=? AND p.status='confirmed'",(run,rev)) is not None,"not_confirmed_current_plan")
        t=row(con,"SELECT * FROM ticket WHERE run_id=? AND rev=? AND ticket_id=?",(run,rev,ticket))
        require(t is not None,"no_ticket")
        require(t["status"]=="pending","ticket_not_pending")
        parents=rows(con,"SELECT t.ticket_id,t.status,t.artifact_version,t.current_attempt,a.state AS attempt_state,a.superseded FROM dep d JOIN ticket t ON t.run_id=d.run_id AND t.rev=d.rev AND t.ticket_id=d.source LEFT JOIN attempt a ON a.attempt_id=t.current_attempt WHERE d.run_id=? AND d.rev=? AND d.target=? ORDER BY t.ticket_id",(run,rev,ticket))
        require(all(x["status"]=="succeeded" and x["artifact_version"] and x["attempt_state"]=="succeeded" and not x["superseded"] for x in parents),"dependency_not_ready")
        expected={x["ticket_id"]:x["artifact_version"] for x in parents}
        require(provided_inputs==expected,"dependency_version_mismatch")
        require(row(con,"SELECT * FROM lease WHERE resource=?",(t["resource"],)) is None,"resource_held")
        ordinal=scalar(con,"SELECT count(*) FROM attempt WHERE run_id=? AND rev=? AND ticket_id=?",(run,rev,ticket))+1
        aid=f"{run}/{rev}/{ticket}/a{ordinal}"
        con.execute("INSERT INTO attempt VALUES(?,?,?,?,?,?, 'running',0)",(aid,run,rev,ticket,ordinal,canonical(provided_inputs)))
        con.execute("INSERT INTO lease(resource,attempt_id) VALUES(?,?)",(t["resource"],aid))
        cur=con.execute("UPDATE ticket SET status='running', current_attempt=? WHERE run_id=? AND rev=? AND ticket_id=? AND status='pending'",(aid,run,rev,ticket))
        assert_equal(cur.rowcount,1)
        return put_receipt(con,"claim",run,key,payload,{"attempt":aid,"input_versions":expected,"resource":t["resource"],"claim":key})

def finish(con,run,attempt,key,state,version=None,verified=False):
    payload={"attempt":attempt,"state":state,"version":version,"verified":verified}
    with tx(con):
        old=get_receipt(con,"finish",run,key,payload)
        if old: return old
        a=row(con,"SELECT * FROM attempt WHERE run_id=? AND attempt_id=?",(run,attempt))
        require(a is not None and not a["superseded"],"attempt_obsolete")
        t=row(con,"SELECT * FROM ticket WHERE run_id=? AND rev=? AND ticket_id=?",(run,a["rev"],a["ticket_id"]))
        require(t["current_attempt"]==attempt,"attempt_obsolete")
        require(a["state"]=="running" or (a["state"]=="unknown" and verified is True),"attempt_not_open_or_unverified")
        require(state in {"unknown","succeeded","failed"} and (bool(version)==(state=="succeeded")),"invalid_outcome")
        con.execute("UPDATE attempt SET state=? WHERE attempt_id=?",(state,attempt))
        con.execute("UPDATE ticket SET status=?,artifact_version=? WHERE run_id=? AND rev=? AND ticket_id=?",(state,version,run,a["rev"],a["ticket_id"]))
        if state!="unknown":
            assert_equal(con.execute("DELETE FROM lease WHERE attempt_id=?",(attempt,)).rowcount,1)
        if state=="succeeded":
            con.execute("INSERT INTO artifact VALUES(?,?,?)",(run,attempt,version))
        return put_receipt(con,"finish",run,key,payload,{"attempt":attempt,"state":state,"artifact_version":version,"receipt":key})

def freeze_integration(con,run,rev,version,inputs):
    with tx(con):
        r=row(con,"SELECT * FROM biz_run WHERE run_id=?",(run,))
        require(r is not None and r["plan_revision"]==rev,"plan_revision_stale")
        ts=rows(con,"SELECT t.ticket_id,t.status,t.artifact_version,a.state AS attempt_state,a.superseded FROM ticket t LEFT JOIN attempt a ON a.attempt_id=t.current_attempt WHERE t.run_id=? AND t.rev=? ORDER BY t.ticket_id",(run,rev))
        require(ts and all(t["status"]=="succeeded" and t["artifact_version"] and t["attempt_state"]=="succeeded" and not t["superseded"] for t in ts),"group_not_ready")
        require(inputs=={t["ticket_id"]:t["artifact_version"] for t in ts},"integration_input_mismatch")
        require(r["integration_version"] is None,"already_frozen")
        con.execute("INSERT INTO integration VALUES(?,?,?)",(run,version,canonical(inputs)))
        con.execute("UPDATE biz_run SET integration_version=? WHERE run_id=?",(version,run))

def ticket_evidence(con,run,key,attempt,version,outcome="pass"):
    with tx(con):
        con.execute("INSERT INTO ticket_evidence VALUES(?,?,?,?,?)",(run,key,attempt,version,outcome))

def integration_evidence(con,run,key,version,kind,outcome="pass"):
    with tx(con):
        con.execute("INSERT INTO integration_evidence VALUES(?,?,?,?,?)",(run,key,version,kind,outcome))

def gate(con,run):
    r=row(con,"SELECT * FROM biz_run WHERE run_id=?",(run,))
    version=r["integration_version"]
    rev=r["plan_revision"]
    # Candidate gate: one current artifact proof per ticket and both current integration proof kinds.
    # Missing/failing proof blocks. A real gate also includes trusted execution, model/session identity,
    # exact Git/tool receipt, actual policy and budgets; those are not part of this SQLite experiment.
    tickets=rows(con,"""SELECT t.ticket_id,t.current_attempt,t.artifact_version,t.status,
       COALESCE(a.superseded,1) AS superseded,
       CASE WHEN EXISTS(SELECT 1 FROM ticket_evidence e WHERE e.run_id=t.run_id AND e.attempt_id=t.current_attempt AND e.artifact_version=t.artifact_version AND e.outcome='pass')
                 AND NOT EXISTS(SELECT 1 FROM ticket_evidence e WHERE e.run_id=t.run_id AND e.attempt_id=t.current_attempt AND e.artifact_version=t.artifact_version AND e.outcome='fail')
            THEN 1 ELSE 0 END AS proof
       FROM ticket t LEFT JOIN attempt a ON a.attempt_id=t.current_attempt WHERE t.run_id=? AND t.rev=? ORDER BY t.ticket_id""",(run,rev))
    kinds=rows(con,"SELECT kind, sum(outcome='pass') AS passed,sum(outcome='fail') AS failed FROM integration_evidence WHERE run_id=? AND version=? GROUP BY kind ORDER BY kind",(run,version)) if version else []
    ok=bool(version and tickets and all(t["proof"] and t["status"]=="succeeded" and not t["superseded"] for t in tickets)
         and {x["kind"] for x in kinds if x["passed"] and not x["failed"]}=={"test","review"})
    return {"pass":ok,"integration_version":version,"tickets":tickets,"integration_proof":kinds}

def rework(con,run,rev,target):
    with tx(con):
        affected=[x["ticket_id"] for x in rows(con,"""WITH RECURSIVE affected(ticket_id) AS (
          SELECT ticket_id FROM ticket WHERE run_id=? AND rev=? AND ticket_id=?
          UNION SELECT d.target FROM dep d JOIN affected a ON a.ticket_id=d.source WHERE d.run_id=? AND d.rev=?
        ) SELECT ticket_id FROM affected ORDER BY ticket_id""",(run,rev,target,run,rev))]
        require(affected,"no_ticket")
        marks=",".join("?" for _ in affected)
        args=(run,rev,*affected)
        require(not scalar(con,f"SELECT count(*) FROM ticket WHERE run_id=? AND rev=? AND ticket_id IN ({marks}) AND status IN ('running','unknown')",args),"affected_attempt_not_settled")
        con.execute(f"UPDATE attempt SET superseded=1 WHERE run_id=? AND rev=? AND ticket_id IN ({marks})",args)
        con.execute(f"UPDATE ticket SET status='pending',current_attempt=NULL,artifact_version=NULL WHERE run_id=? AND rev=? AND ticket_id IN ({marks})",args)
        con.execute("UPDATE biz_run SET integration_version=NULL WHERE run_id=?",(run,))
        return affected

def spec(id,resource,parents=()):
    return {"id":id,"kind":"ticket","resource":resource,"deps":list(parents)}

def confirm_current(con,run,rev,key="confirm-1"):
    sha=scalar(con,"SELECT spec_sha FROM plan WHERE run_id=? AND rev=?",(run,rev))
    return confirm(con,run,rev,sha,key,True)

def counts(con,run):
    return {tbl:scalar(con,f"SELECT count(*) FROM {tbl} WHERE run_id=?",(run,)) for tbl in ["plan","ticket","dep","attempt","receipt","artifact","integration","ticket_evidence","integration_evidence"]}

def reopen_check(db):
    db=pathlib.Path(db).resolve()
    # Only the isolated fixture database created by the parent probe may be used.
    if db.name!="ledger.sqlite3" or not (db.parent/".m17-ledger-fixture").is_file():
        raise ValueError("refusing non-fixture database")
    con=connect(db)
    try:
        a=row(con,"SELECT * FROM attempt WHERE attempt_id=? ",("unknown/1/U/a1",))
        lease=row(con,"SELECT * FROM lease WHERE resource='shared-fixture'")
        assert_equal(a["state"],"unknown")
        assert_equal(lease["attempt_id"],a["attempt_id"])
        prior=claim(con,"unknown",1,"U","c-u",{})
        assert_equal(prior["attempt"],a["attempt_id"])
        same=rejects(lambda:claim(con,"unknown",1,"U","c-u2",{}),"ticket_not_pending")
        shared=rejects(lambda:claim(con,"unknown",1,"V","c-v",{}),"resource_held")
        wrong=rejects(lambda:finish(con,"unknown",a["attempt_id"],"new-unverified","succeeded","U-v1"),"attempt_not_open_or_unverified")
        rb=rejects(lambda:rework(con,"unknown",1,"U"),"affected_attempt_not_settled")
        fact={"pid":os.getpid(),"attempt":a,"lease":lease,"prior_claim":prior,"rejected":[same,shared,wrong,rb],
              "counts":counts(con,"unknown")}
        print(canonical(fact))
    finally:
        con.close()

def run(args):
    source=pathlib.Path(args.input).resolve()
    hashes={}
    for line in (source/"SHA256.txt").read_text().splitlines():
        sha,name=line.split(maxsplit=1)
        assert_equal(file_sha(source/name),sha)
        hashes[name]=sha
    assert_equal(set(hashes),{"需求.md","技术方案.md"})
    out=pathlib.Path(args.output).resolve()
    out.mkdir(parents=False,exist_ok=False)
    fixture=pathlib.Path(tempfile.mkdtemp(prefix="fixture-",dir=out))
    (fixture/".m17-ledger-fixture").write_text("M17 candidate only")
    db=fixture/"ledger.sqlite3"
    start=now()
    trace_lock=threading.Lock()
    log_file=(out/"sql-trace.txt").open("w",encoding="utf-8")
    def log(text):
        with trace_lock:
            log_file.write(f"{threading.current_thread().name}: {text}\n");log_file.flush()
    con=None
    results=[]
    cleanup={"fixture":str(fixture),"db_connections_closed":False,"fixture_removed":False,"external_processes":[]}
    def case(id, check, function):
        t=time.perf_counter()
        try:
            fact=function()
        except BaseException as exc:
            results.append({"id":id,"criterion":check,"status":"FAIL","error":repr(exc),"traceback":traceback.format_exc(),"ms":round((time.perf_counter()-t)*1000,3)})
            raise
        results.append({"id":id,"criterion":check,"status":"PASS","facts":fact,"ms":round((time.perf_counter()-t)*1000,3)})
    def p01():
        s1=[spec("OLD","solo")]
        s2=[spec("ONE","solo")]
        draft(con,"single",1,s1); draft(con,"single",2,s2)
        rejected=[rejects(lambda:claim(con,"single",2,"ONE","no-claim",{}),"not_confirmed_current_plan"),
                  rejects(lambda:confirm(con,"single",2,digest(s2),"no-auth",False),"not_confirmed"),
                  rejects(lambda:confirm(con,"single",1,digest(s1),"stale-rev",True),"plan_revision_stale"),
                  rejects(lambda:confirm(con,"single",2,digest(s1),"stale-hash",True),"plan_hash_stale")]
        c=counts(con,"single")
        assert_equal(c["ticket"],0);assert_equal(c["attempt"],0);assert_equal(c["receipt"],0)
        return {"rejections":rejected,"row_counts":c,"drafts":rows(con,"SELECT rev,status,spec_sha FROM plan WHERE run_id='single' ORDER BY rev")}
    def p02():
        bad={"nested":[{"id":"X","kind":"group","resource":"g","deps":[]}],
             "duplicate":[spec("X","a"),spec("X","b")],
             "cycle":[spec("X","a",["Y"]),spec("Y","b",["X"])],
             "dangling":[spec("X","a",["MISSING"])]}
        expected={"nested":"one_level_only","duplicate":"duplicate_ticket","cycle":"cycle","dangling":"invalid_dep"}
        facts={}
        for k,s in bad.items():
            run="bad-"+k;draft(con,run,1,s)
            facts[k]={"rejected":rejects(lambda:confirm_current(con,run,1),expected[k]),"counts":counts(con,run)}
            assert_equal(facts[k]["counts"]["ticket"],0);assert_equal(facts[k]["counts"]["receipt"],0)
        # Force a fixture-only SQL abort after initial ticket INSERT. The transaction must roll back
        # ticket, plan status and confirmation receipt together.
        s=[spec("FIRST","first"),spec("SECOND","second")];draft(con,"rollback",1,s)
        con.execute("""CREATE TEMP TRIGGER fixture_abort BEFORE INSERT ON ticket
          WHEN NEW.run_id='rollback' AND NEW.ticket_id='SECOND'
          BEGIN SELECT RAISE(ABORT,'fixture_transaction_abort'); END""")
        try:
            try: confirm_current(con,"rollback",1)
            except sqlite3.IntegrityError as exc: assert_equal(str(exc),"fixture_transaction_abort")
            else: raise AssertionError("fixture abort not raised")
        finally: con.execute("DROP TRIGGER fixture_abort")
        c=counts(con,"rollback"); assert_equal(c["ticket"],0);assert_equal(c["receipt"],0)
        assert_equal(scalar(con,"SELECT status FROM plan WHERE run_id='rollback'"),"draft")
        facts["transaction_abort"]={"counts":c,"plan_status":"draft","reason":"fixture_transaction_abort"}
        return facts
    def p03():
        s=[spec("ONE","solo")];sha=digest(s)
        a=confirm(con,"single",2,sha,"ok",True)
        assert_equal(confirm(con,"single",2,sha,"ok",True),a)
        r1=rejects(lambda:confirm(con,"single",2,sha,"ok",False),"receipt_payload_mismatch")
        r2=rejects(lambda:confirm(con,"single",2,sha,"new",True),"already_confirmed_use_receipt")
        t=claim(con,"single",2,"ONE","claim-1",{})
        assert_equal(claim(con,"single",2,"ONE","claim-1",{}),t)
        f=finish(con,"single",t["attempt"],"finish-1","succeeded","one-v1")
        assert_equal(finish(con,"single",t["attempt"],"finish-1","succeeded","one-v1"),f)
        r3=rejects(lambda:finish(con,"single",t["attempt"],"finish-1","succeeded","different"),"receipt_payload_mismatch")
        c=counts(con,"single")
        assert_equal((c["ticket"],c["attempt"],c["receipt"],c["artifact"]),(1,1,3,1))
        return {"confirmation":a,"claim":t,"result":f,"rejected":[r1,r2,r3],"counts":c}
    def p04():
        s=[spec("A","wt-a"),spec("B","wt-b"),spec("C","wt-c",["A","B"])]
        draft(con,"dag",1,s)
        confirmation=confirm_current(con,"dag",1)
        before=rejects(lambda:claim(con,"dag",1,"C","early",{}),"dependency_not_ready")
        barrier=threading.Barrier(2,timeout=5)
        outcomes=[]; lock=threading.Lock()
        def competitor(key):
            conn=connect(db,log)
            try:
                barrier.wait()
                result=claim(conn,"dag",1,"A",key,{})
                result={"claim_key":key,"accepted":True,"reply":result}
            except Rejected as exc: result={"claim_key":key,"accepted":False,"reason":str(exc)}
            except BaseException as exc: result={"claim_key":key,"error":repr(exc)}
            finally: conn.close()
            with lock: outcomes.append(result)
        threads=[threading.Thread(target=competitor,name=f"claim-{k}",args=(k,)) for k in ("racer-1","racer-2")]
        for t in threads:t.start()
        for t in threads:t.join(timeout=15); assert_equal(t.is_alive(),False)
        assert_equal(len(outcomes),2)
        assert_equal(sum(x.get("accepted",False) for x in outcomes),1)
        assert_equal([x.get("reason") for x in outcomes if not x.get("accepted")],["ticket_not_pending"])
        assert_equal(scalar(con,"SELECT count(*) FROM attempt WHERE run_id='dag' AND ticket_id='A'"),1)
        a=next(x["reply"] for x in outcomes if x.get("accepted"))
        b=claim(con,"dag",1,"B","b-1",{})
        assert_equal(scalar(con,"SELECT count(*) FROM lease WHERE resource IN ('wt-a','wt-b')"),2)
        finish(con,"dag",a["attempt"],"ra1","succeeded","A-v1")
        still=rejects(lambda:claim(con,"dag",1,"C","early2",{"A":"A-v1"}),"dependency_not_ready")
        finish(con,"dag",b["attempt"],"rb1","succeeded","B-v1")
        stale=rejects(lambda:claim(con,"dag",1,"C","stale-deps",{"A":"A-v0","B":"B-v1"}),"dependency_version_mismatch")
        missing=rejects(lambda:claim(con,"dag",1,"C","missing-deps",{"A":"A-v1"}),"dependency_version_mismatch")
        c=claim(con,"dag",1,"C","c-1",{"A":"A-v1","B":"B-v1"})
        assert_equal(json.loads(scalar(con,"SELECT input_json FROM attempt WHERE attempt_id=?",(c["attempt"],))),{"A":"A-v1","B":"B-v1"})
        no_merge=rejects(lambda:freeze_integration(con,"dag",1,"I-v1",{"A":"A-v1","B":"B-v1"}),"group_not_ready")
        finish(con,"dag",c["attempt"],"rc1","succeeded","C-v1")
        return {"confirmation":confirmation,"concurrent_claims":outcomes,"independent_active":2,"C_claim":c,"rejected":[before,still,stale,missing,no_merge],"attempts":rows(con,"SELECT attempt_id,state,input_json FROM attempt WHERE run_id='dag' ORDER BY ticket_id")}
    def p05():
        nonlocal con
        s=[spec("U","shared-fixture"),spec("V","shared-fixture")]
        draft(con,"unknown",1,s);confirm_current(con,"unknown",1)
        a=claim(con,"unknown",1,"U","c-u",{})
        f=finish(con,"unknown",a["attempt"],"unknown-1","unknown")
        assert_equal(finish(con,"unknown",a["attempt"],"unknown-1","unknown"),f)
        con.close();con=None
        child=subprocess.run([sys.executable,str(pathlib.Path(__file__).resolve()),"--verify-reopen",str(db)],capture_output=True,text=True,timeout=20)
        cleanup["external_processes"].append({"kind":"same-probe child persistence check","exit_code":child.returncode})
        if child.returncode: raise AssertionError(child.stderr)
        child_fact=json.loads(child.stdout);assert_equal(child_fact["pid"]==os.getpid(),False)
        assert_equal(child_fact["counts"]["attempt"],1)
        con=connect(db,log)
        verified=finish(con,"unknown",a["attempt"],"verified","succeeded","U-v1",True)
        v=claim(con,"unknown",1,"V","c-v",{})
        assert_equal(v["attempt"],"unknown/1/V/a1")
        finish(con,"unknown",v["attempt"],"rv","succeeded","V-v1")
        assert_equal(scalar(con,"SELECT count(*) FROM lease WHERE resource='shared-fixture'"),0)
        return {"parent_pid":os.getpid(),"unknown_receipt":f,"child_actual":child_fact,"verified_receipt":verified,"next_claim":v,"post_counts":counts(con,"unknown")}
    def p06():
        first={"A":"A-v1","B":"B-v1","C":"C-v1"}
        freeze_integration(con,"dag",1,"I-v1",first)
        empty=gate(con,"dag");assert_equal(empty["pass"],False)
        for ticket,v in first.items():
            ticket_evidence(con,"dag","unit-"+ticket+"/1",f"dag/1/{ticket}/a1",v)
        integration_evidence(con,"dag","test/1","I-v1","test")
        missing_review=gate(con,"dag");assert_equal(missing_review["pass"],False)
        integration_evidence(con,"dag","review/1","I-v1","review")
        first_pass=gate(con,"dag");assert_equal(first_pass["pass"],True)
        affected=rework(con,"dag",1,"A");assert_equal(affected,["A","C"])
        after=gate(con,"dag");assert_equal(after["pass"],False)
        b=next(t for t in after["tickets"] if t["ticket_id"]=="B")
        assert_equal((b["current_attempt"],b["artifact_version"],b["proof"]),("dag/1/B/a1","B-v1",1))
        old_new_receipt=rejects(lambda:finish(con,"dag","dag/1/A/a1","late-old","succeeded","A-v99"),"attempt_obsolete")
        old_receipt=finish(con,"dag","dag/1/A/a1","ra1","succeeded","A-v1")
        assert_equal(row(con,"SELECT status,artifact_version FROM ticket WHERE run_id='dag' AND ticket_id='A'"),{"status":"pending","artifact_version":None})
        a=claim(con,"dag",1,"A","a-2",{})
        finish(con,"dag",a["attempt"],"ra2","succeeded","A-v2")
        new_c_old_input=rejects(lambda:claim(con,"dag",1,"C","old-c-input",{"A":"A-v1","B":"B-v1"}),"dependency_version_mismatch")
        c=claim(con,"dag",1,"C","c-2",{"A":"A-v2","B":"B-v1"})
        finish(con,"dag",c["attempt"],"rc2","succeeded","C-v2")
        old_integration=rejects(lambda:freeze_integration(con,"dag",1,"I-v2",first),"integration_input_mismatch")
        freeze_integration(con,"dag",1,"I-v2",{"A":"A-v2","B":"B-v1","C":"C-v2"})
        # Record late historical proof and a candidate current-attempt proof for the wrong artifact version.
        ticket_evidence(con,"dag","late-unit/A/1","dag/1/A/a1","A-v1")
        ticket_evidence(con,"dag","wrong-artifact/A/2",a["attempt"],"A-v1")
        integration_evidence(con,"dag","late-review/1","I-v1","review")
        stale_only=gate(con,"dag");assert_equal(stale_only["pass"],False)
        assert_equal(stale_only["integration_proof"],[])
        assert_equal({t["ticket_id"]:t["proof"] for t in stale_only["tickets"]},{"A":0,"B":1,"C":0})
        ticket_evidence(con,"dag","unit-A/2",a["attempt"],"A-v2")
        ticket_evidence(con,"dag","unit-C/2",c["attempt"],"C-v2")
        integration_evidence(con,"dag","test/2","I-v2","test")
        integration_evidence(con,"dag","review/2","I-v2","review")
        second_pass=gate(con,"dag");assert_equal(second_pass["pass"],True)
        integration_evidence(con,"dag","review-fail/2","I-v2","review","fail")
        failure=gate(con,"dag");assert_equal(failure["pass"],False)
        return {"empty_proof":empty,"missing_review":missing_review,"first_gate":first_pass,"affected":affected,
                "after_rework":after,"old_receipt_replay":old_receipt,"rejected":[old_new_receipt,new_c_old_input,old_integration],
                "stale_only":stale_only,"second_gate":second_pass,"failure_blocks":failure,
                "attempt_history":rows(con,"SELECT attempt_id,state,superseded,input_json FROM attempt WHERE run_id='dag' ORDER BY ticket_id,ordinal"),
                "integration_history":rows(con,"SELECT * FROM integration WHERE run_id='dag' ORDER BY version"),
                "evidence_history":{"ticket":rows(con,"SELECT * FROM ticket_evidence WHERE run_id='dag' ORDER BY evidence_id"),
                                    "integration":rows(con,"SELECT * FROM integration_evidence WHERE run_id='dag' ORDER BY evidence_id")}}
    exit_code=0; error=None
    try:
        con=init_db(db,log)
        for id,criterion,fn in [
            ("L01","当前草稿、显式确认及 SHA/修订校验；禁止未确认派发",p01),
            ("L02","一层清单、重复/环/悬空拒绝；实际 SQLite 中途失败原子回滚",p02),
            ("L03","确认、领取、完成重复收据不新增且异载荷拒绝；单 Ticket",p03),
            ("L04","两个连接竞争同一就绪 Ticket 恰一领取；依赖版本及汇合边界",p04),
            ("L05","未知结果跨进程保留收据/占用、拒绝重派；确定收尾释放",p05),
            ("L06","旧 attempt/旧集成版本证据不得通过；局部返工且无关成果保留",p06),
        ]:
            case(id,criterion,fn)
    except BaseException as exc:
        error=repr(exc);exit_code=1
        traceback.print_exc()
    finally:
        if con is not None: con.close()
        log_file.close()
        cleanup["db_connections_closed"]=True
        # Failed fixture retained to support diagnosis. On success remove only owned fixture.
        if not exit_code and (fixture/".m17-ledger-fixture").is_file() and fixture.parent==out:
            shutil.rmtree(fixture)
            cleanup["fixture_removed"]=not fixture.exists()
        cleanup["other_paths_mutated"]=False
        result={
            "schema":"m17-sqlite-candidate-probe-v1","started_at":start,"finished_at":now(),
            "scope":"E02/E03/E04 候选持久契约、普通软件研发合成收据。不是产品实现、真实 Agent 或真实 Git/独立评审验收。",
            "environment":{"python":sys.version,"sqlite":sqlite3.sqlite_version,"platform":platform.platform(),"journal_mode":"WAL","foreign_keys":True},
            "input_hashes":hashes,"command":f"python3 probe.py --input {args.input} --output {args.output}",
            "results":results,"expected":6,"passed":sum(x["status"]=="PASS" for x in results),"error":error,
            "limitations":["自建候选 schema + Python sqlite3；不是正式 SmartDD migrations 或 better-sqlite3 集成。",
                           "竞争只测两个独立连接、一次真实事务竞争；不是全应用并发/吞吐。",
                           "未知跨独立 Python 进程持久化并核实候选收据，不涉及真实 Worker 进程、主机关闭、孤儿任务、真实排空/取消。",
                           "产物/集成版本、测试/评审凭据均为明确合成令牌；不证明实际 Git、工具真实性、模型/会话独立性。",
                           "此固定模型一组且必需 Ticket，无通用流水线、实际权限/预算、IPC、迁移或完整失败恢复。"],
            "cleanup":cleanup
        }
        (out/"result.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        (out/"cleanup.json").write_text(json.dumps(cleanup,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        manifest={"script_sha256":file_sha(pathlib.Path(__file__)),"files":[{"name":p.name,"sha256":file_sha(p)} for p in sorted(out.iterdir()) if p.is_file() and p.name!="manifest.json"]}
        (out/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        print(f"SQLite candidate probe {result['passed']}/{result['expected']} PASS; result={out/'result.json'}; fixture_removed={cleanup['fixture_removed']}")
    return exit_code

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--input",default="../input")
    ap.add_argument("--output",default="attempt-001")
    ap.add_argument("--verify-reopen")
    args=ap.parse_args()
    if args.verify_reopen:
        reopen_check(args.verify_reopen);return 0
    return run(args)

if __name__=="__main__":
    sys.exit(main())
