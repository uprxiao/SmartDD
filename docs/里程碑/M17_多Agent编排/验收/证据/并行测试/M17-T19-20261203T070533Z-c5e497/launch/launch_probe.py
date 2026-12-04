#!/usr/bin/env python3
"""Isolated SQLite feasibility candidate of frozen M17 T0.19 §3.9; no product calls."""
import copy
import hashlib
import json
import multiprocessing as mp
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import traceback
import uuid

def canon(x):
    return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(",",":"))
def digest(x):
    return hashlib.sha256(canon(x).encode()).hexdigest()
def new_id():
    return uuid.uuid4().hex

SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE clock(singleton INTEGER PRIMARY KEY CHECK(singleton=1),tick INTEGER NOT NULL,reliable INTEGER NOT NULL CHECK(reliable IN(0,1)),highwater INTEGER NOT NULL);
CREATE TABLE teams(id TEXT PRIMARY KEY, content TEXT NOT NULL);
CREATE TABLE profiles(id TEXT PRIMARY KEY, content TEXT NOT NULL);
CREATE TABLE skills(id TEXT PRIMARY KEY, content TEXT NOT NULL);
CREATE TABLE workflows(id TEXT,revision INTEGER,content TEXT NOT NULL,PRIMARY KEY(id,revision));
CREATE TABLE projects(id TEXT PRIMARY KEY,content TEXT NOT NULL);
CREATE TABLE actors(kind TEXT,id TEXT,can_read INTEGER,can_launch INTEGER,project_id TEXT,bindings TEXT,bot_revision INTEGER NOT NULL,PRIMARY KEY(kind,id));
CREATE TABLE preparation(
 origin_kind TEXT NOT NULL,origin_id TEXT NOT NULL,request_id TEXT NOT NULL,
 prepare_id TEXT NOT NULL UNIQUE, input TEXT NOT NULL,input_digest TEXT NOT NULL,
 config TEXT NOT NULL,config_digest TEXT NOT NULL,intent_digest TEXT NOT NULL,
 created_tick INTEGER NOT NULL,deadline INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('prepared','accepted','rejected')), reason TEXT,
 receipt_id TEXT UNIQUE,run_id TEXT UNIQUE,
 PRIMARY KEY(origin_kind,origin_id,request_id),
 CHECK((state='prepared' AND reason IS NULL AND receipt_id IS NULL AND run_id IS NULL)
  OR (state='accepted' AND reason IS NULL AND receipt_id IS NOT NULL AND run_id IS NOT NULL)
  OR (state='rejected' AND reason IS NOT NULL AND receipt_id IS NOT NULL AND run_id IS NULL))
);
CREATE TABLE confirmation(prepare_id TEXT PRIMARY KEY REFERENCES preparation(prepare_id),intent_digest TEXT NOT NULL,decision TEXT NOT NULL CHECK(decision IN ('allow','deny')));
CREATE TABLE run(run_id TEXT PRIMARY KEY,prepare_id TEXT UNIQUE NOT NULL REFERENCES preparation(prepare_id),
 origin_kind TEXT NOT NULL,origin_id TEXT NOT NULL,project_id TEXT NOT NULL,config TEXT NOT NULL,intent_digest TEXT NOT NULL);
CREATE TABLE initial_event(run_id TEXT PRIMARY KEY REFERENCES run(run_id),event TEXT NOT NULL);
CREATE TABLE admission_stub(run_id TEXT PRIMARY KEY REFERENCES run(run_id),claimed INTEGER NOT NULL DEFAULT 0 CHECK(claimed IN(0,1)));
CREATE TRIGGER freeze_terminal BEFORE UPDATE ON preparation WHEN OLD.state != 'prepared'
 BEGIN SELECT RAISE(ABORT,'terminal immutable'); END;
CREATE TRIGGER immutable_prepare BEFORE UPDATE ON preparation WHEN
 NEW.origin_kind!=OLD.origin_kind OR NEW.origin_id!=OLD.origin_id OR NEW.request_id!=OLD.request_id OR
 NEW.prepare_id!=OLD.prepare_id OR NEW.input!=OLD.input OR NEW.input_digest!=OLD.input_digest OR
 NEW.config!=OLD.config OR NEW.config_digest!=OLD.config_digest OR NEW.intent_digest!=OLD.intent_digest OR
 NEW.created_tick!=OLD.created_tick OR NEW.deadline!=OLD.deadline
 BEGIN SELECT RAISE(ABORT,'identity immutable'); END;
CREATE TRIGGER no_delete_prepare BEFORE DELETE ON preparation BEGIN SELECT RAISE(ABORT,'receipt ledger retained'); END;
"""
# Actor tuples are minted by a test host fixture, never taken from intent text.
# This candidate probes authority separation/lookup rules, NOT production IPC authentication.
MANUAL=("user","u1"); ALIEN=("user","u2"); BOT_A=("bot","bot-a"); BOT_B=("bot","bot-b"); ADMIN=("host","cleanup")
ALL_ACTORS=(MANUAL,ALIEN,BOT_A,BOT_B)
BASE={
 "workflow":"normal","revision":1,"team":"team-a","project":"ordinary","goal":"make a neutral task summary",
 "role":"reviewer","selection":"m1","selectedNodeSkills":["node-method"],"confirmationRequired":False,"botRevision":0
}

def fixture_path(p):
    q=Path(p).resolve();lease=Path(__file__).resolve().parent.parent
    assert str(lease).startswith("/private/tmp/") and q.is_relative_to(lease) and q.suffix==".sqlite" and "input" not in q.relative_to(lease).parts,"candidate requires own private SQLite fixture"
    return str(q)

def open_db(p,timeout=5):
    c=sqlite3.connect(fixture_path(p),timeout=timeout,isolation_level=None)
    c.row_factory=sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    return c

def seed(p):
    c=open_db(p)
    c.executescript(SCHEMA)
    c.execute("PRAGMA journal_mode=WAL")
    c.execute("BEGIN IMMEDIATE")
    try:
        c.execute("INSERT INTO clock VALUES(1,100,1,100)")
        team={"enabled":True,"name":"Review Team","avatar":"blue","description":"display only",
              "members":[{"id":"m1","role":"reviewer","profile":"p1","skills":["generic"],"enabled":True,"name":"Mapper"},
                         {"id":"m2","role":"writer","profile":"p2","skills":["generic"],"enabled":True,"name":"Backup"}],
              "defaults":{"reviewer":"m1","writer":"m2"},"candidates":{"reviewer":["m1"],"writer":["m2"]}}
        other=copy.deepcopy(team)
        other["members"]=[{"id":"other1","role":"reviewer","profile":"p3","skills":["other"],"enabled":True,"name":"Other"}]
        other["defaults"]={"reviewer":"other1"};other["candidates"]={"reviewer":["other1"]}
        for id_, obj in [("team-a",team),("team-other",other)]: c.execute("INSERT INTO teams VALUES(?,?)",(id_,canon(obj)))
        for id_ in ("p1","p2","p3"):
            c.execute("INSERT INTO profiles VALUES(?,?)",(id_,canon({"revision":1,"model":id_+"-model","identity":id_+"-id","effort":"medium","available":True,"capabilities":["read"]})))
        for id_ in ("generic","project-rule","node-method","other"):
            c.execute("INSERT INTO skills VALUES(?,?)",(id_,canon({"source":"fixture:"+id_,"revision":1,"contentDigest":digest({"text":id_}),"available":True})))
        c.execute("INSERT INTO workflows VALUES(?,?,?)",("normal",1,canon({"active":True,"roles":["reviewer"],"nodeAllowed":["node-method"],"roleSkills":{"reviewer":["generic"]}})))
        c.execute("INSERT INTO projects VALUES(?,?)",("ordinary",canon({"skills":["project-rule"],"available":True})))
        for actor in ALL_ACTORS:
            c.execute("INSERT INTO actors VALUES(?,?,?,?,?,?,?)",(*actor,1,1,"ordinary",canon([["normal",1,"team-a"]]),1 if actor[0]=="bot" else 0))
        c.commit()
    finally:c.close()

class Fault(Exception):pass
class ResponseLost(Exception):pass

class Host:
    def __init__(self,p): self.path=str(p)
    def _transaction(self,fn,hold=None,contended=None,before_commit=False,lose_response=False):
        c=open_db(self.path)
        try:
            if contended:
                c.execute("PRAGMA busy_timeout=0")
                try:
                    c.execute("BEGIN IMMEDIATE")
                except sqlite3.OperationalError as e:
                    if "lock" not in str(e).lower():raise
                    contended(True); c.execute("PRAGMA busy_timeout=5000"); c.execute("BEGIN IMMEDIATE")
                else: contended(False)
            else: c.execute("BEGIN IMMEDIATE")
            if hold: hold()
            result=fn(c)
            if before_commit: raise Fault("injected before-commit failure")
            c.commit()
            if lose_response: raise ResponseLost("injected after-commit response loss")
            return result
        except BaseException:
            if c.in_transaction:c.rollback()
            raise
        finally:c.close()
    def _actor(self,c,actor):
        if not isinstance(actor,tuple) or len(actor)!=2:return None
        a=c.execute("SELECT * FROM actors WHERE kind=? AND id=?",actor).fetchone()
        return a if a and a["can_read"] else None
    def _key(self,c,actor,key):
        return c.execute("SELECT * FROM preparation WHERE origin_kind=? AND origin_id=? AND request_id=?",(*actor,key)).fetchone()
    def _row(self,c,id_):
        return c.execute("SELECT * FROM preparation WHERE prepare_id=?",(id_,)).fetchone()
    def _lookup(self,c,table,id_):
        r=c.execute(f"SELECT content FROM {table} WHERE id=?",(id_,)).fetchone()  # internal constant table
        return json.loads(r[0]) if r else {"missing":True}
    def _clock(self,c):
        row=c.execute("SELECT * FROM clock").fetchone()
        if not row["reliable"] or row["tick"]<row["highwater"]: return None
        c.execute("UPDATE clock SET highwater=?",(row["tick"],))
        return row["tick"]
    def _terminal(self,c,r,state,reason=None,run_id=None):
        res=c.execute("UPDATE preparation SET state=?,reason=?,receipt_id=?,run_id=? WHERE prepare_id=? AND state='prepared'",(state,reason,new_id(),run_id,r["prepare_id"]))
        assert res.rowcount==1
        return self._row(c,r["prepare_id"])
    def _lifecycle(self,c,r):
        if r["state"]!="prepared":return r,True
        now=self._clock(c)
        if now is None:return r,False
        if now>=r["deadline"]: return self._terminal(c,r,"rejected","expired"),True
        return r,True
    def _view(self,r,reliable=True):
        state=r["state"]
        return {"origin":[r["origin_kind"],r["origin_id"]],"key":r["request_id"],"prepareId":r["prepare_id"],
                "inputDigest":r["input_digest"],"configDigest":r["config_digest"],"intentDigest":r["intent_digest"],
                "state":state if reliable or state!="prepared" else "time-unverified",
                "reason":r["reason"],"receiptId":r["receipt_id"],"runId":r["run_id"],
                "canContinue":state=="prepared" and reliable, "deadline":r["deadline"]}
    def _intent(self,intent):
        if set(intent)!=set(BASE):return False
        return all(type(intent[k]) is type(BASE[k]) for k in BASE) and all(type(x) is str for x in intent["selectedNodeSkills"])
    def _scope(self,c,a,intent):
        return bool(a["can_launch"] and a["project_id"]==intent["project"] and
                    a["bot_revision"]==intent["botRevision"] and
                    (a["kind"]=="user" or [intent["workflow"],intent["revision"],intent["team"]] in json.loads(a["bindings"])))
    def _snapshot(self,c,i):
        team=self._lookup(c,"teams",i["team"]);proj=self._lookup(c,"projects",i["project"])
        row=c.execute("SELECT content FROM workflows WHERE id=? AND revision=?",(i["workflow"],i["revision"])).fetchone()
        wf=json.loads(row[0]) if row else {"missing":True}
        def skill(id_):return {"id":id_,**self._lookup(c,"skills",id_)}
        def skills(ids):return [skill(s) for s in sorted(set(ids))]
        members=[]
        for m in sorted(team.get("members",[]),key=lambda m:m["id"]):
            members.append({"id":m["id"],"role":m["role"],"enabled":m["enabled"],
                            "profile":{"id":m["profile"],**self._lookup(c,"profiles",m["profile"])},"skills":skills(m["skills"])})
        candidates={k:sorted(v) for k,v in team.get("candidates",{}).items()}
        selected=i["selection"] or team.get("defaults",{}).get(i["role"])
        effective={"role":i["role"],"selected":selected,"roleSkills":skills(wf.get("roleSkills",{}).get(i["role"],[])),
                   "projectSkills":skills(proj.get("skills",[])),"nodeSkills":skills(i["selectedNodeSkills"])}
        snap={"team":{"id":i["team"],"enabled":team.get("enabled",False),"missing":team.get("missing",False),
                      "members":members,"defaults":team.get("defaults",{}),"candidates":candidates},
              "workflow":{"id":i["workflow"],"revision":i["revision"],"active":wf.get("active",False),"roles":wf.get("roles",[]),"nodeAllowed":wf.get("nodeAllowed",[])},
              "project":{"id":i["project"],"available":proj.get("available",False)},
              "effective":effective}
        selected_member=next((m for m in members if m["id"]==selected),None)
        necessary=bool(team.get("enabled") and wf.get("active") and proj.get("available") and i["role"] in wf.get("roles",[]) and
          selected_member and selected_member["enabled"] and selected_member["role"]==i["role"] and selected in candidates.get(i["role"],[]) and
          selected_member["profile"].get("available") and "read" in selected_member["profile"].get("capabilities",[]) and
          set(i["selectedNodeSkills"]).issubset(wf.get("nodeAllowed",[])))
        if necessary:
            necessary=all(s.get("available") for s in selected_member["skills"]+effective["roleSkills"]+effective["projectSkills"]+effective["nodeSkills"])
        return snap,necessary
    def prepare(self,actor,key,intent,**kw):
        def op(c):
            a=self._actor(c,actor)
            if not a:return {"state":"denied"}
            if not self._intent(intent):return {"state":"invalid-input"}
            old=self._key(c,actor,key)
            if old:
                if old["input"]!=canon(intent):return {"state":"intent-conflict"}
                return self._view(*self._lifecycle(c,old))
            if not self._scope(c,a,intent):return {"state":"denied"}
            tick=self._clock(c)
            if tick is None:return {"state":"time-unverified"}
            snap,ready=self._snapshot(c,intent)
            cd=digest(snap);inp=canon(intent);ide=digest({"input":digest(intent),"configuration":cd});pid=new_id()
            c.execute("INSERT INTO preparation VALUES(?,?,?,?,?,?,?,?,?,?,?,'prepared',NULL,NULL,NULL)",(*actor,key,pid,inp,digest(intent),canon(snap),cd,ide,tick,tick+10))
            r=self._row(c,pid)
            return self._view(r if ready else self._terminal(c,r,"rejected","invalid-configuration"))
        return self._transaction(op,**kw)
    def _validated(self,c,actor,key,prepare_id,dig=None):
        a=self._actor(c,actor)
        if not a:return None,None,{"state":"denied"}
        r=self._key(c,actor,key)
        if not r or r["prepare_id"]!=prepare_id or (dig is not None and r["intent_digest"]!=dig):
            return None,None,{"state":"binding-conflict"}
        return a,r,None
    def confirm(self,actor,key,prepare_id,dig,decision):
        # privileged fixture action records explicit human decision bound to original preparation,
        # not an assertion in the launch text. No actual human authentication in this candidate.
        def op(c):
            a,r,err=self._validated(c,actor,key,prepare_id,dig)
            if err:return err
            r,known=self._lifecycle(c,r)
            if r["state"]!="prepared" or not known:return self._view(r,known)
            old=c.execute("SELECT * FROM confirmation WHERE prepare_id=?",(prepare_id,)).fetchone()
            if old:return {"state":"confirmation-recorded" if old["decision"]==decision else "confirmation-conflict"}
            c.execute("INSERT INTO confirmation VALUES(?,?,?)",(prepare_id,dig,decision));return {"state":"confirmation-recorded"}
        return self._transaction(op)
    def accept(self,actor,key,prepare_id,dig,**kw):
        def op(c):
            a,r,err=self._validated(c,actor,key,prepare_id,dig)
            if err:return err
            r,known=self._lifecycle(c,r)
            if r["state"]!="prepared" or not known:return self._view(r,known)
            i=json.loads(r["input"]); snap,ready=self._snapshot(c,i)
            reason=None
            if a["bot_revision"]!=i["botRevision"]:reason="bot-revision-stale"
            elif not self._scope(c,a,i):reason="authority-revoked"
            elif digest(snap)!=r["config_digest"]:reason="config-drift"
            elif not ready:reason="invalid-configuration"
            elif i["confirmationRequired"]:
                decision=c.execute("SELECT * FROM confirmation WHERE prepare_id=?",(prepare_id,)).fetchone()
                if not decision:return self._view(r)
                assert decision["intent_digest"]==dig
                if decision["decision"]=="deny":reason="declined"
            if reason:return self._view(self._terminal(c,r,"rejected",reason))
            run_id=new_id()
            c.execute("INSERT INTO run VALUES(?,?,?,?,?,?,?)",(run_id,prepare_id,*actor,i["project"],r["config"],dig))
            c.execute("INSERT INTO initial_event VALUES(?,?)",(run_id,"accepted"))
            c.execute("INSERT INTO admission_stub(run_id) VALUES(?)",(run_id,))
            return self._view(self._terminal(c,r,"accepted",run_id=run_id))
        return self._transaction(op,**kw)
    def withdraw(self,actor,key,prepare_id,**kw):
        def op(c):
            _,r,err=self._validated(c,actor,key,prepare_id)
            if err:return err
            r,known=self._lifecycle(c,r)
            if r["state"]!="prepared" or not known:return self._view(r,known)
            return self._view(self._terminal(c,r,"rejected","withdrawn"))
        return self._transaction(op,**kw)
    def receipt(self,actor,key,**kw):
        def op(c):
            if not self._actor(c,actor):return {"state":"denied"}
            r=self._key(c,actor,key)
            return self._view(*self._lifecycle(c,r)) if r else {"state":"not-found"}
        return self._transaction(op,**kw)
    def list(self,actor,only_pending=False):
        def op(c):
            if not self._actor(c,actor):return {"state":"denied"}
            rows=c.execute("SELECT * FROM preparation WHERE origin_kind=? AND origin_id=? ORDER BY request_id",actor).fetchall()
            views=[self._view(*self._lifecycle(c,r)) for r in rows]
            if only_pending:views=[v for v in views if v["state"] in ("prepared","time-unverified")]
            return views
        return self._transaction(op)
    def cleanup(self,actor):
        def op(c):
            if actor!=ADMIN:return {"state":"denied"}
            rows=c.execute("SELECT * FROM preparation WHERE state='prepared' ORDER BY request_id").fetchall()
            return [self._view(*self._lifecycle(c,r)) for r in rows]
        return self._transaction(op)
    def mutate(self,table,id_,f):
        def op(c):
            old=self._lookup(c,table,id_);f(old);c.execute(f"UPDATE {table} SET content=? WHERE id=?",(canon(old),id_))
        self._transaction(op)
    def clock(self,tick,reliable=True):
        self._transaction(lambda c:c.execute("UPDATE clock SET tick=?,reliable=?",(tick,int(reliable))))
    def grant(self,actor,*,read=True,launch=True):
        self._transaction(lambda c:c.execute("UPDATE actors SET can_read=?,can_launch=? WHERE kind=? AND id=?",(int(read),int(launch),*actor)))
    def bot_revision(self,actor,rev):
        assert actor[0]=="bot"
        self._transaction(lambda c:c.execute("UPDATE actors SET bot_revision=? WHERE kind=? AND id=?",(rev,*actor)))
    def counts(self):
        c=open_db(self.path)
        try:
            return {name:c.execute(f"SELECT COUNT(*) FROM {name}").fetchone()[0] for name in ("preparation","run","initial_event","admission_stub")}
        finally:c.close()
    def details(self,actor,key):
        c=open_db(self.path)
        try:
            r=self._key(c,actor,key);return dict(r) if r else None
        finally:c.close()
    def claim_stub(self):
        # explicit post-commit stub consumer; no Agent/Worker started
        def op(c):
            ids=[r[0] for r in c.execute("SELECT run_id FROM admission_stub WHERE claimed=0 ORDER BY run_id")]
            c.executemany("UPDATE admission_stub SET claimed=1 WHERE run_id=? AND claimed=0",[(i,) for i in ids]);return ids
        return self._transaction(op)
    def integrity(self):
        c=open_db(self.path)
        try:
            return {"integrity":c.execute("PRAGMA integrity_check").fetchone()[0],"fk":len(c.execute("PRAGMA foreign_key_check").fetchall())}
        finally:c.close()

def accept(h,p,actor=MANUAL,**kw):return h.accept(actor,p["key"],p["prepareId"],p["intentDigest"],**kw)
def withdraw(h,p,actor=MANUAL,**kw):return h.withdraw(actor,p["key"],p["prepareId"],**kw)
def intent_for(actor,**changes):return {**BASE,"botRevision":1 if actor[0]=="bot" else 0,**changes}
def fresh(h,key,actor=MANUAL,**changes):return h.prepare(actor,key,intent_for(actor,**changes))
def eq(a,b):assert a==b,(a,b)
def state(r,s,reason=None):
    eq(r["state"],s)
    if reason is not None:eq(r["reason"],reason)
    if s in ("prepared","rejected"):eq(r["runId"],None)
    if s=="rejected":assert r["receiptId"]
    if s=="accepted":assert r["receiptId"] and r["runId"]
    return r
def retry_gate(receipt):
    # caller only on original verified terminal; unknown and accepted never constitute retry authorization.
    return receipt.get("state")=="rejected" and bool(receipt.get("receiptId")) and receipt.get("runId") is None

def worker(path,actor,prep,action,mode,pipe):
    try:
        h=Host(path)
        kw={}
        if mode=="first":
            def hold():
                pipe.send({"event":"locked","pid":os.getpid()});assert pipe.recv()=="release"
            kw["hold"]=hold
        elif mode=="second":
            kw["contended"]=lambda locked:pipe.send({"event":"contention","pid":os.getpid(),"sqliteLocked":locked})
        result=accept(h,prep,actor,**kw) if action=="accept" else withdraw(h,prep,actor,**kw)
        pipe.send({"event":"result","pid":os.getpid(),"result":result})
    except BaseException:
        pipe.send({"event":"error","trace":traceback.format_exc()})
        raise
    finally:pipe.close()

def race(h,p,first,second,actor=MANUAL):
    ctx=mp.get_context("spawn")
    r1,w1=ctx.Pipe();r2,w2=ctx.Pipe()
    a=ctx.Process(target=worker,args=(h.path,actor,p,first,"first",w1));b=ctx.Process(target=worker,args=(h.path,actor,p,second,"second",w2))
    def get(pipe):
        assert pipe.poll(10),"process response timeout"
        msg=pipe.recv();assert msg["event"]!="error",msg
        return msg
    started=[]
    try:
        a.start();started.append(a);w1.close()
        m1=get(r1);eq(m1["event"],"locked")
        b.start();started.append(b);w2.close()
        m2=get(r2);eq(m2["event"],"contention");eq(m2["sqliteLocked"],True)
        r1.send("release")
        z1=get(r1);z2=get(r2);eq(z1["event"],"result");eq(z2["event"],"result")
        for c in started:c.join(10);eq(c.exitcode,0)
        assert m1["pid"]!=m2["pid"] and m1["pid"]!=os.getpid() and m2["pid"]!=os.getpid()
        eq(z1["result"],z2["result"])
        return {"first":first,"second":second,"actualOSProcesses":[m1["pid"],m2["pid"]],"secondObservedSQLiteBusy":True,
                "bothExit0":True,"childResultsIdentical":True,"receipt":z1["result"]}
    finally:
        for pipe in (r1,r2,w1,w2):pipe.close()
        for c in started:
            if c.is_alive():c.terminate();c.join(10)

def tests(base_dir):
    checks=[]
    def run(name,description,fn):
        directory=base_dir/name;directory.mkdir()
        h=Host(directory/"probe.sqlite");seed(h.path)
        evidence=fn(h);eq(h.integrity(),{"integrity":"ok","fk":0})
        total=h.counts()
        eq(total["run"],total["initial_event"]);eq(total["run"],total["admission_stub"])
        checks.append({"id":name,"description":description,"status":"passed","evidence":evidence,"counts":total,"dbIntegrity":"ok"})
        print(name,"PASS",description,flush=True)
    def L01(h):
        p=state(fresh(h,"r"),"prepared");eq(h.counts(),{"preparation":1,"run":0,"initial_event":0,"admission_stub":0})
        eq(fresh(h,"r"),p);eq(fresh(h,"r",goal="another neutral summary")["state"],"intent-conflict")
        reopened=Host(h.path);eq(reopened.receipt(MANUAL,"r"),p)
        q=state(fresh(h,"wait",confirmationRequired=True),"prepared");eq(accept(h,q),q)
        eq(h.confirm(MANUAL,q["key"],q["prepareId"],"wrong","allow")["state"],"binding-conflict")
        eq(h.confirm(MANUAL,q["key"],q["prepareId"],q["intentDigest"],"allow")["state"],"confirmation-recorded")
        eq(h.confirm(MANUAL,q["key"],q["prepareId"],q["intentDigest"],"allow")["state"],"confirmation-recorded")
        a=state(accept(h,q),"accepted");eq(h.claim_stub(),[a["runId"]]);eq(h.claim_stub(),[])
        return {"first":p,"waiting":q,"acceptedAfterBoundConfirmation":a,"sameKeyReplay":True,"wrongInputConflict":True,"stubClaimOnce":True}
    run("L01","durable prepare, same key replay/conflict, bound waiting with idempotent explicit approval, post-commit stub claim",L01)
    def L02(h):
        p=fresh(h,"r")
        for req,pid,di,actor in [("missing",p["prepareId"],p["intentDigest"],MANUAL),("r","bad",p["intentDigest"],MANUAL),("r",p["prepareId"],"bad",MANUAL),("r",p["prepareId"],p["intentDigest"],BOT_A),("r",p["prepareId"],p["intentDigest"],ALIEN),("r",p["prepareId"],p["intentDigest"],("bot","fabricated"))]:
            assert h.accept(actor,req,pid,di)["state"] in ("binding-conflict","denied")
        eq(h.prepare(MANUAL,"unused",{**BASE,"origin":["bot","bot-a"]})["state"],"invalid-input")
        eq(h.prepare(("user","fake"),"r",BASE)["state"],"denied")
        eq(h.details(MANUAL,"r")["state"],"prepared");eq(h.counts()["preparation"],1);eq(h.counts()["run"],0)
        return {"wrongPrepareKeyDigestAndSourceBlocked":True,"cannotReserveOthersKey":True,"forgedOriginFieldRejected":True,"original":p}
    run("L02","trusted origin/prepare/key/digest binding negatives without poisoning valid key",L02)
    def L03(h):
        p=fresh(h,"r",confirmationRequired=True);h.confirm(MANUAL,"r",p["prepareId"],p["intentDigest"],"deny")
        d=state(accept(h,p),"rejected","declined");eq(fresh(h,"r",confirmationRequired=True),d)
        eq(withdraw(h,p),d)
        return {"rejected":d,"sameTerminalAfterWithdraw":True,"retryGate":retry_gate(d)}
    run("L03","explicit denial is immutable no-run rejected, same original receipt",L03)
    def L04(h):
        p=state(fresh(h,"r"),"prepared"); h.mutate("profiles","p1",lambda x:x.update(revision=2,effort="high"))
        eq(fresh(h,"r"),p) # no recanonicalizing of changed current directory on replay
        d=state(accept(h,p),"rejected","config-drift");eq(withdraw(h,p),d);assert retry_gate(d)
        q=fresh(h,"new");assert q["prepareId"]!=p["prepareId"] and q["configDigest"]!=p["configDigest"]
        a=state(accept(h,q),"accepted")
        snap=h.details(MANUAL,"new")["config"]
        h.mutate("profiles","p1",lambda x:x.update(revision=3))
        eq(accept(h,q),a);eq(h.details(MANUAL,"new")["config"],snap)
        return {"old":d,"new":a,"oldPrepareReplayUnchanged":True,"acceptedSnapshotFrozen":True,"oldAndNewRunCounts":[0,1]}
    run("L04","selected Profile execution drift blocks old prepare, verified rejection allows new key, accepted never rechecks directory",L04)
    def L05(h):
        p=fresh(h,"r");h.mutate("profiles","p2",lambda x:x.update(revision=2,available=False))
        d=state(accept(h,p),"rejected","config-drift")
        a=state(accept(h,fresh(h,"fresh")),"accepted") # unused unavailable recorded, required m1 still ready
        return {"unusedDriftRejected":d,"currentUnusedUnavailableStillReady":a}
    run("L05","unused selected-team member profile drift invalidates prepared; fresh optional unavailability does not alone block",L05)
    def L06(h):
        p=fresh(h,"role-change");h.mutate("teams","team-a",lambda x:x["members"][1].update(enabled=False))
        d=state(accept(h,p),"rejected","config-drift")
        q=fresh(h,"skill-change");h.mutate("skills","generic",lambda x:x.update(revision=2,contentDigest="changed"))
        e=state(accept(h,q),"rejected","config-drift")
        r=fresh(h,"project-change");h.mutate("skills","project-rule",lambda x:x.update(revision=2))
        f=state(accept(h,r),"rejected","config-drift")
        return {"memberEnabledChange":d,"skillRevisionChange":e,"projectSkillChange":f}
    run("L06","all-member, effective skill and project execution reference drift",L06)
    def L07(h):
        p=fresh(h,"display")
        h.mutate("teams","team-a",lambda x:(x.update(name="renamed",avatar="new",description="new display"),x["members"][0].update(name="new member name"),x["members"].reverse()))
        a=state(accept(h,p),"accepted")
        q=fresh(h,"other");h.mutate("profiles","p3",lambda x:x.update(revision=2,effort="high"))
        b=state(accept(h,q),"accepted");eq(a["configDigest"],b["configDigest"])
        return {"displayOnlyAccepted":a,"unreferencedOtherTeamAccepted":b,"canonicalOrderStable":True}
    run("L07","presentation-only and order-only selected-team changes, unrelated team profile changes do not invalidate",L07)
    def L08(h):
        p=fresh(h,"authority");h.grant(MANUAL,launch=False)
        r=state(accept(h,p),"rejected","authority-revoked")
        eq(h.receipt(MANUAL,"authority"),r);eq(h.prepare(MANUAL,"new",BASE)["state"],"denied")
        h.grant(MANUAL);h.mutate("profiles","p1",lambda x:x.update(available=False))
        d=state(fresh(h,"invalid"),"rejected","invalid-configuration")
        eq(fresh(h,"invalid"),d)
        h.mutate("profiles","p1",lambda x:x.update(available=True))
        eq(accept(h,d),d)
        return {"revoked":r,"missingRequired":d,"restoredAuthorityDoesNotResurrect":True}
    run("L08","permissions checked again and actual required fixture dependency unavailable; rejected no run, no revival",L08)
    def L09(h):
        p=fresh(h,"race")
        case=race(h,p,"accept","accept");state(case["receipt"],"accepted")
        eq(h.counts()["run"],1);eq(h.claim_stub(),[case["receipt"]["runId"]]);eq(h.claim_stub(),[])
        return case
    run("L09","two actual OS processes duplicate accept, observed SQLite writer contention, one accepted",L09)
    def L10(h):
        p=fresh(h,"race")
        case=race(h,p,"withdraw","accept");r=state(case["receipt"],"rejected","withdrawn")
        eq(h.counts()["run"],0);assert retry_gate(r)
        a=state(accept(h,fresh(h,"retry")),"accepted");eq(h.counts()["run"],1)
        return {**case,"replacementAfterVerifiedRejection":a,"oldRunCount":0,"newRunCount":1}
    run("L10","two actual processes withdraw obtains transaction first, accept returns same rejection; explicit verified replacement",L10)
    def L11(h):
        p=fresh(h,"race")
        case=race(h,p,"accept","withdraw");r=state(case["receipt"],"accepted");assert not retry_gate(r)
        eq(h.counts()["run"],1);eq(withdraw(h,p),r)
        return {**case,"replacementPermitted":False,"runCount":1}
    run("L11","two actual processes accept obtains transaction first; withdraw returns same accepted, no replacement",L11)
    def L12(h):
        p=fresh(h,"r")
        try:accept(h,p,before_commit=True);raise AssertionError("expected rollback")
        except Fault:pass
        eq(h.receipt(MANUAL,"r"),p);eq(h.counts(),{"preparation":1,"run":0,"initial_event":0,"admission_stub":0})
        h=Host(h.path)
        try:accept(h,p,lose_response=True);raise AssertionError("expected response loss")
        except ResponseLost:pass
        eq(h.counts()["run"],1);eq(retry_gate({"state":"unknown"}),False)
        h=Host(h.path);a=state(h.receipt(MANUAL,"r"),"accepted");eq(accept(h,p),a)
        return {"rollbackObservedNoRunEventAdmission":True,"responseLost":"after-commit injected","reopen":a,"replayedSameReceipt":True}
    run("L12","before-commit rollback, after-commit response loss, durable recovery and original receipt",L12)
    def L13(h):
        p=fresh(h,"r")
        try:withdraw(h,p,lose_response=True);raise AssertionError("expected lost withdrawal response")
        except ResponseLost:pass
        eq(retry_gate({"state":"unknown"}),False)
        h=Host(h.path);r=state(h.receipt(MANUAL,"r"),"rejected","withdrawn");assert retry_gate(r)
        eq(withdraw(h,p),r);eq(accept(h,p),r)
        a=state(accept(h,fresh(h,"new")),"accepted");eq(h.counts()["run"],1)
        return {"afterLostWithdrawalKnownByOriginalKey":r,"secondLaunchOnlyAfterVerifiedRejection":a}
    run("L13","lost withdraw response: no new key until original rejected no-Run receipt verified",L13)
    # Independent DB per expiry entry instead of counting one list-sweep as multiple proof points.
    def expiry(h,method):
        p=fresh(h,"target",actor=BOT_A);h.clock(110)
        ri={
          "accept":lambda:accept(h,p,BOT_A),
          "prepare":lambda:fresh(h,"target",BOT_A),
          "receipt":lambda:h.receipt(BOT_A,"target"),
          "history":lambda:h.list(BOT_A)[0],
          "pending":lambda:(eq(h.list(BOT_A,True),[]),h.receipt(BOT_A,"target"))[1],
          "withdraw":lambda:withdraw(h,p,BOT_A),
          "cleanup":lambda:h.cleanup(ADMIN)[0]
        }[method]()
        state(ri,"rejected","expired");eq(h.details(BOT_A,"target")["state"],"rejected")
        h=Host(h.path);h.clock(90)
        eq(h.receipt(BOT_A,"target"),ri);eq(withdraw(h,p,BOT_A),ri);eq(accept(h,p,BOT_A),ri)
        eq(h.list(BOT_A,True),[])
        return {"entry":method,"clockAtDeadline":110,"terminal":ri,"reopenThenClockRollback":90,"stillSameTerminal":True,"backgroundCleanupWasNotUsed":method!="cleanup"}
    for idx,m in enumerate(("accept","prepare","receipt","history","pending","withdraw","cleanup"),14):
        run("L%02d"%idx,"uniform expiry via "+m+" on independent database (cleanup off unless explicitly named)",lambda h,m=m:expiry(h,m))
    def L21(h):
        p=fresh(h,"r");h.clock(90)
        state(h.receipt(MANUAL,"r"),"time-unverified");state(accept(h,p),"time-unverified");state(withdraw(h,p),"time-unverified")
        v=h.list(MANUAL,True)[0];eq(v["canContinue"],False)
        h=Host(h.path);h.clock(105,False);state(accept(h,p),"time-unverified")
        h.clock(110,True);d=state(accept(h,p),"rejected","expired")
        return {"clockRollbackAndUnavailableTimeFailClosed":True,"uncertainNotReportedAsContinue":True,"confirmedExpiry":d}
    run("L21","time failure and backwards clock candidate fail closed, only verified expiry terminal",L21)
    def L22(h):
        p=fresh(h,"shared",MANUAL);q=fresh(h,"shared",BOT_A);r=fresh(h,"shared",BOT_B)
        ids={p["prepareId"],q["prepareId"],r["prepareId"]};eq(len(ids),3)
        a=state(accept(h,p,MANUAL),"accepted");b=state(withdraw(h,q,BOT_A),"rejected","withdrawn")
        h=Host(h.path);eq(h.list(MANUAL),[a]);eq(h.list(BOT_A),[b]);eq(h.list(BOT_B),[r])
        eq(h.list(MANUAL,True),[]);eq(h.list(BOT_A,True),[]);eq(h.list(BOT_B,True),[r])
        x=state(accept(h,r,BOT_B),"accepted")
        eq(len(h.list(BOT_B)),1);eq(h.list(BOT_B)[0]["runId"],x["runId"]);eq(h.receipt(ALIEN,"shared")["state"],"not-found")
        h.grant(BOT_B,read=False);eq(h.list(BOT_B)["state"],"denied");eq(h.receipt(BOT_B,"shared")["state"],"denied")
        return {"manualAccepted":a,"botARejected":b,"botBOriginallyPending":r,"botBAcceptedSameOneHistoryItem":x,"actualSharedLedgerIndependentOriginCount":3,"crossSourceNotVisible":True}
    run("L22","same client key across trusted actors stays independent; history recovers no-run/accepted associations after reopen, permission scope",L22)
    def L23(h):
        p=fresh(h,"target");h.clock(110)
        eq(h.accept(BOT_A,"target",p["prepareId"],p["intentDigest"])["state"],"binding-conflict")
        eq(fresh(h,"target",goal="different")["state"],"intent-conflict")
        h.grant(MANUAL,read=False)
        eq(h.receipt(MANUAL,"target")["state"],"denied")
        eq(h.details(MANUAL,"target")["state"],"prepared") # direct lab inspection not product API
        h.grant(MANUAL);r=state(h.receipt(MANUAL,"target"),"rejected","expired")
        return {"expiredRowNotPoisonedByUnauthorizedOrConflictingEntrypoints":True,"authorizedReadTerminal":r}
    run("L23","unauthorized/wrong input cannot mutate even expired valid row; authorized read does",L23)
    def L24(h):
        x=fresh(h,"a");y=fresh(h,"b");a=state(accept(h,x),"accepted");b=state(accept(h,y),"accepted")
        assert a["runId"]!=b["runId"]
        eq(h.counts()["run"],2)
        return {"intentDigestsEqual":a["intentDigest"]==b["intentDigest"],"differentValidKeys":True,"separateRunIds":True,
                "scope":"host does not infer same human intent across keys; caller replacement gate is separate"}
    run("L24","deliberately independent different keys not silently content-deduplicated",L24)
    def L25(h):
        p=fresh(h,"bot",BOT_A);eq(p["state"],"prepared")
        eq(fresh(h,"wrong-rev",BOT_A,botRevision=0)["state"],"denied")
        eq(fresh(h,"wrong-binding",BOT_A,workflow="other")["state"],"denied")
        h.bot_revision(BOT_A,2)
        d=state(accept(h,p,BOT_A),"rejected","bot-revision-stale")
        eq(h.details(BOT_A,"bot")["state"],"rejected")
        q=fresh(h,"bot-new",BOT_A,botRevision=2);a=state(accept(h,q,BOT_A),"accepted")
        h.bot_revision(BOT_A,3);eq(accept(h,q,BOT_A),a);eq(withdraw(h,q,BOT_A),a)
        return {"staleBotRevisionBlocked":d,"newExplicitRevision":a,"acceptedOldRevisionStillStable":True}
    run("L25","actual fixture BotRevision binding, unbound workflow/false revision denied, old prepared staleness, accepted immutable",L25)
    def L26(h):
        p=fresh(h,"default",selection="")
        selected=json.loads(h.details(MANUAL,"default")["config"])["effective"]["selected"];eq(selected,"m1")
        a=state(accept(h,p),"accepted")
        h.mutate("teams","team-a",lambda x:(x["members"].append({"id":"m3","role":"reviewer","profile":"p2","skills":["generic"],"enabled":True,"name":"Second reviewer"}),x["candidates"]["reviewer"].append("m3"),x["defaults"].update(reviewer="m3")))
        q=fresh(h,"new-default",selection="")
        eq(json.loads(h.details(MANUAL,"new-default")["config"])["effective"]["selected"],"m3")
        r=fresh(h,"explicit",selection="m1")
        eq(json.loads(h.details(MANUAL,"explicit")["config"])["effective"]["selected"],"m1")
        b=state(accept(h,q),"accepted");c=state(accept(h,r),"accepted")
        eq(fresh(h,"invalid-choice",selection="m2")["reason"],"invalid-configuration")
        return {"firstDefault":a,"updatedDefault":b,"explicitOverride":c,"noncandidateSelectionBlocked":True}
    run("L26","default role resolution then explicit valid member override; noncandidate choice blocked",L26)
    return checks

def run_all(out):
    out=Path(out)
    root=Path(__file__).resolve().parent
    assert out.parent.resolve()==root,"result path must be in leased directory"
    work=Path(tempfile.mkdtemp(prefix="runtime-",dir=root))
    try:
        checks=tests(work)
        res={"schema":"m17-launch-candidate-v1","scope":"private standard-library SQLite candidate, fixture host identities/permissions/configuration and controlled time; no production driver, IPC, native/model/actual App, or actual authority",
             "sqliteVersion":sqlite3.sqlite_version,"pythonVersion":sys.version.split()[0],"checks":checks,"status":"passed","summary":{"matched":len(checks),"failed":0},"formalPassed":0}
        out.write_text(json.dumps(res,ensure_ascii=False,indent=2)+"\n")
    finally:
        import shutil
        shutil.rmtree(work)
    print("runtime DB/WAL/SHM tree removed:",not work.exists())

if __name__=="__main__": run_all(sys.argv[1])
