#!/usr/bin/env python3
"""Private file/SQLite feasibility candidate, not production/OS isolation."""
import hashlib,json,multiprocessing as mp,os,sqlite3,sys,tempfile,traceback
from pathlib import Path

def canon(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(",",":"))
def digest(x):return hashlib.sha256(canon(x).encode()).hexdigest()
def sha(b):return hashlib.sha256(b).hexdigest()
def eq(a,b):assert a==b,(a,b)
def guarded(p):
    p=Path(p).resolve();lease=Path(__file__).resolve().parent
    assert str(lease).startswith("/private/tmp/") and p.is_relative_to(lease) and p!=lease
    return p
def safe_id(s):return type(s) is str and len(s)<80 and bool(s) and all(c.isascii() and (c.isalnum() or c in "-_") for c in s)
def write_new(path,b):
    path=guarded(path);assert not path.exists()
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,"wb") as f:f.write(b);f.flush();os.fsync(f.fileno())
def replace_file(path,b):
    path=guarded(path);tmp=path.with_name(path.name+".replacement")
    write_new(tmp,b);os.replace(tmp,path)
def pack(identity,memory):
    data={"identity.json":canon(identity).encode(),"memory.json":canon(memory).encode()}
    manifest={k:sha(v) for k,v in data.items()}
    data["manifest.json"]=canon(manifest).encode()
    return data,digest(manifest)
def valid_revision(path,identity,memory):
    p=Path(path);files,d=pack(identity,memory)
    if not p.is_dir() or p.is_symlink() or set(x.name for x in p.iterdir())!=set(files):return False
    return all((p/name).is_file() and not (p/name).is_symlink() and (p/name).read_bytes()==content for name,content in files.items())
def make_revision(path,identity,memory):
    p=guarded(path);p.mkdir(mode=0o700)
    files,d=pack(identity,memory)
    for name,b in files.items():write_new(p/name,b)
    assert valid_revision(p,identity,memory)
    return d

SCHEMA="""
PRAGMA foreign_keys=ON;
CREATE TABLE template(revision INTEGER PRIMARY KEY,identity TEXT NOT NULL);
CREATE TABLE bots(id TEXT PRIMARY KEY,owner TEXT NOT NULL,current_rev INTEGER NOT NULL,current_digest TEXT NOT NULL,template_rev INTEGER NOT NULL REFERENCES template(revision),state TEXT NOT NULL CHECK(state IN ('active','disabled','archived')));
CREATE TABLE revisions(bot TEXT REFERENCES bots(id),rev INTEGER,identity TEXT NOT NULL,memory TEXT NOT NULL,digest TEXT NOT NULL,created_tick INTEGER NOT NULL,
 PRIMARY KEY(bot,rev));
CREATE TABLE private_acl(actor TEXT,bot TEXT REFERENCES bots(id),can_read INTEGER,can_write INTEGER,PRIMARY KEY(actor,bot));
CREATE TABLE projects(id TEXT PRIMARY KEY,relative_path TEXT NOT NULL,mandatory_skill TEXT NOT NULL);
CREATE TABLE project_acl(actor TEXT,project TEXT REFERENCES projects(id),can_read INTEGER,can_write INTEGER,PRIMARY KEY(actor,project));
CREATE TABLE approval(op TEXT PRIMARY KEY,owner TEXT,actor TEXT,bot TEXT REFERENCES bots(id),submission_digest TEXT NOT NULL);
CREATE TABLE journal(op TEXT PRIMARY KEY,actor TEXT,bot TEXT REFERENCES bots(id),expected_rev INTEGER,expected_digest TEXT,
 identity TEXT NOT NULL,memory TEXT NOT NULL,submission_digest TEXT NOT NULL,new_digest TEXT NOT NULL,new_rev INTEGER NOT NULL,tick INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('prepared','committed','blocked')),reason TEXT);
CREATE UNIQUE INDEX single_pending ON journal(bot) WHERE state='prepared';
CREATE TABLE skill(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,display TEXT NOT NULL,scope TEXT NOT NULL,relative_path TEXT NOT NULL,file_digest TEXT NOT NULL,available INTEGER NOT NULL);
CREATE TABLE bot_skill(bot TEXT REFERENCES bots(id),skill_id TEXT REFERENCES skill(id),PRIMARY KEY(bot,skill_id));
CREATE TABLE plan_marker(id TEXT PRIMARY KEY,bot TEXT REFERENCES bots(id),project TEXT REFERENCES projects(id),kind TEXT NOT NULL,snapshot TEXT NOT NULL,snapshot_digest TEXT NOT NULL);
CREATE TABLE clock(singleton INTEGER PRIMARY KEY,tick INTEGER NOT NULL);
INSERT INTO clock VALUES(1,100);
CREATE TRIGGER immutable_revision BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'revision immutable'); END;
CREATE TRIGGER immutable_revision_delete BEFORE DELETE ON revisions BEGIN SELECT RAISE(ABORT,'revision retained'); END;
CREATE TRIGGER immutable_terminal_journal BEFORE UPDATE ON journal WHEN OLD.state!='prepared' BEGIN SELECT RAISE(ABORT,'terminal immutable'); END;
"""
OWNER_A="owner-a";OWNER_B="owner-b";BOT_A="bot-a";BOT_B="bot-b"
IDENTITY={"name":"Common assistant","duty":"Summarize ordinary notes","principles":["Use current approved sources"],"source":"owner-approved-fixture"}
ENTRY={"entryId":"ordinary-note","text":"The draft summary uses short sentences","source":"owner-approved-fixture","verifiedAt":95,"updatedAt":100,"scope":"private"}

class Home:
    def __init__(self,path):self.root=guarded(path);self.db=self.root/"ledger.sqlite"
    def conn(self):
        c=sqlite3.connect(self.db,timeout=5,isolation_level=None);c.row_factory=sqlite3.Row;c.execute("PRAGMA foreign_keys=ON");return c
    def tx(self,f,hold=None,contended=None):
        c=self.conn()
        try:
            if contended:
                c.execute("PRAGMA busy_timeout=0")
                try:c.execute("BEGIN IMMEDIATE")
                except sqlite3.OperationalError as e:
                    assert "lock" in str(e).lower(),str(e)
                    contended(True);c.execute("PRAGMA busy_timeout=5000");c.execute("BEGIN IMMEDIATE")
                else:contended(False)
            else:c.execute("BEGIN IMMEDIATE")
            if hold:hold()
            result=f(c);c.commit();return result
        except BaseException:
            if c.in_transaction:c.rollback()
            raise
        finally:c.close()
    def botroot(self,bot):
        assert safe_id(bot)
        return self.root/"home"/bot
    def finalpath(self,bot,rev):
        assert type(rev) is int and rev>0
        return self.botroot(bot)/"revisions"/f"rev-{rev:06}"
    def stagepath(self,bot,op):
        assert safe_id(op)
        return self.botroot(bot)/f"stage-{op}"
    def _acl(self,c,table,actor,target,column):
        assert table in ("private_acl","project_acl") and column in ("can_read","can_write")
        key="bot" if table=="private_acl" else "project"
        row=c.execute(f"SELECT {column} FROM {table} WHERE actor=? AND {key}=?",(actor,target)).fetchone()
        return bool(row and row[0])
    def _bot(self,c,bot):return c.execute("SELECT * FROM bots WHERE id=?",(bot,)).fetchone()
    def _rev(self,c,bot,rev):return c.execute("SELECT * FROM revisions WHERE bot=? AND rev=?",(bot,rev)).fetchone()
    def _tick(self,c):return c.execute("SELECT tick FROM clock").fetchone()[0]
    def seed(self):
        assert self.root.is_dir() and not self.db.exists()
        for d in ("home","projects","registry"):(self.root/d).mkdir(mode=0o700)
        c=self.conn();c.executescript(SCHEMA);c.execute("PRAGMA journal_mode=WAL");c.close()
        def op(c):
            c.execute("INSERT INTO template VALUES(?,?)",(1,canon(IDENTITY)))
            for bot,owner,text in [(BOT_A,OWNER_A,"User A prefers concise examples"),(BOT_B,OWNER_B,"User B prefers outline examples")]:
                b=self.botroot(bot);b.mkdir(mode=0o700);(b/"revisions").mkdir(mode=0o700)
                entry={**ENTRY,"text":text}
                d=make_revision(self.finalpath(bot,1),IDENTITY,[entry])
                c.execute("INSERT INTO bots VALUES(?,?,?,?,?,?)",(bot,owner,1,d,1,"active"))
                c.execute("INSERT INTO revisions VALUES(?,?,?,?,?,?)",(bot,1,canon(IDENTITY),canon([entry]),d,100))
                for actor in (owner,bot):
                    c.execute("INSERT INTO private_acl VALUES(?,?,1,1)",(actor,bot))
            for id_, allowed in [("shared",[BOT_A,BOT_B,OWNER_A,OWNER_B]),("only-a",[BOT_A,OWNER_A])]:
                rel="projects/"+id_+".txt";write_new(self.root/rel,("Ordinary "+id_+" summary notes\n").encode())
                c.execute("INSERT INTO projects VALUES(?,?,?)",(id_,rel,"project-required"))
                for actor in allowed:c.execute("INSERT INTO project_acl VALUES(?,?,1,?)",(actor,id_,int(actor in (BOT_A,OWNER_A))))
            for id_,lab,scope,content in [
              ("bot-general-a","Draft helper","bot","A general summary style v1"),
              ("bot-general-b","Draft helper","bot","B general summary style v1"),
              ("project-required","Project policy","project","Required ordinary project format"),
              ("node-primary","Node method","node","Primary writing method v1"),
              ("node-aux","Node method","node","Auxiliary reviewing method v1")]:
                rel="registry/"+id_+".txt";b=content.encode();write_new(self.root/rel,b)
                c.execute("INSERT INTO skill VALUES(?,?,?,?,?,?,1)",(id_,1,lab,scope,rel,sha(b)))
            c.execute("INSERT INTO bot_skill VALUES(?,?)",(BOT_A,"bot-general-a"));c.execute("INSERT INTO bot_skill VALUES(?,?)",(BOT_B,"bot-general-b"))
        self.tx(op)
    def private_acl(self,actor,bot,read=True,write=True):
        return self.tx(lambda c:c.execute("INSERT OR REPLACE INTO private_acl VALUES(?,?,?,?)",(actor,bot,int(read),int(write))))
    def project_acl(self,actor,project,read=True,write=True):
        return self.tx(lambda c:c.execute("INSERT OR REPLACE INTO project_acl VALUES(?,?,?,?)",(actor,project,int(read),int(write))))
    def clock(self,t):return self.tx(lambda c:c.execute("UPDATE clock SET tick=?",(t,)))
    def read_home(self,actor,bot,rev=None):
        def op(c):
            if not self._acl(c,"private_acl",actor,bot,"can_read"):return {"state":"denied"}
            b=self._bot(c,bot)
            r=self._rev(c,bot,rev if rev is not None else b["current_rev"])
            if not r:return {"state":"not-found"}
            identity,memory=json.loads(r["identity"]),json.loads(r["memory"])
            if not valid_revision(self.finalpath(bot,r["rev"]),identity,memory):return {"state":"blocked-file-integrity","revision":r["rev"]}
            now=self._tick(c)
            notes=[{**e,"stale":now-e["verifiedAt"]>10} for e in memory]
            return {"state":b["state"],"bot":bot,"revision":r["rev"],"digest":r["digest"],"identity":identity,"memory":notes,"templateRevision":b["template_rev"],"createdAt":r["created_tick"]}
        return self.tx(op)
    def _valid_proposal(self,p,now):
        if set(p)!={"op","actor","bot","expectedRevision","expectedDigest","identity","memory"} or not all(safe_id(p[k]) for k in ("op","actor","bot")):return False
        i=p["identity"]
        if type(i) is not dict or set(i)!={"name","duty","principles","source"} or i["source"]!="owner-approved-fixture" or type(i["principles"]) is not list:return False
        if not all(type(i[k]) is str for k in ("name","duty")) or not all(type(x) is str for x in i["principles"]):return False
        if type(p["expectedRevision"]) is not int or type(p["expectedDigest"]) is not str or type(p["memory"]) is not list:return False
        entries=[]
        for e in p["memory"]:
            if type(e) is not dict or set(e)!=set(ENTRY) or e["scope"]!="private" or e["source"]!="owner-approved-fixture":return False
            if not safe_id(e["entryId"]) or type(e["text"]) is not str or type(e["verifiedAt"]) is not int or type(e["updatedAt"]) is not int:return False
            if not 0<=e["verifiedAt"]<=e["updatedAt"]<=now:return False
            entries.append(e["entryId"])
        return len(entries)==len(set(entries))
    def approve(self,owner,proposal):
        # trusted fixture-side owner approval, not from Agent input or memory
        def op(c):
            if not self._valid_proposal(proposal,self._tick(c)):return {"state":"invalid-draft"}
            b=self._bot(c,proposal["bot"])
            if not b or owner!=b["owner"]:return {"state":"denied"}
            old=c.execute("SELECT * FROM approval WHERE op=?",(proposal["op"],)).fetchone()
            if old:return {"state":"approved" if old["submission_digest"]==digest(proposal) else "approval-conflict"}
            c.execute("INSERT INTO approval VALUES(?,?,?,?,?)",(proposal["op"],owner,proposal["actor"],proposal["bot"],digest(proposal)));return {"state":"approved"}
        return self.tx(op)
    def _journal(self,c,id_):return c.execute("SELECT * FROM journal WHERE op=?",(id_,)).fetchone()
    def _view(self,row):return {"state":row["state"],"op":row["op"],"bot":row["bot"],"revision":row["new_rev"],"digest":row["new_digest"],"reason":row["reason"]}
    def prepare(self,actor,p,**kw):
        def op(c):
            if not self._valid_proposal(p,self._tick(c)):return {"state":"invalid-draft"}
            if p["actor"]!=actor or not self._acl(c,"private_acl",actor,p["bot"],"can_write"):return {"state":"denied"}
            approved=c.execute("SELECT * FROM approval WHERE op=?",(p["op"],)).fetchone()
            if not approved or approved["actor"]!=actor or approved["bot"]!=p["bot"] or approved["submission_digest"]!=digest(p):return {"state":"awaiting-approved-draft"}
            old=self._journal(c,p["op"])
            if old:return self._view(old) if old["submission_digest"]==digest(p) else {"state":"intent-conflict"}
            b=self._bot(c,p["bot"])
            if b["state"]!="active":return {"state":"not-active"}
            if p["expectedRevision"]!=b["current_rev"] or p["expectedDigest"]!=b["current_digest"]:return {"state":"cas-conflict","currentRevision":b["current_rev"],"currentDigest":b["current_digest"]}
            r=self._rev(c,p["bot"],b["current_rev"])
            if not valid_revision(self.finalpath(p["bot"],b["current_rev"]),json.loads(r["identity"]),json.loads(r["memory"])):return {"state":"blocked-old-file-integrity"}
            if c.execute("SELECT 1 FROM journal WHERE bot=? AND state='prepared'",(p["bot"],)).fetchone():return {"state":"busy-prepared"}
            _,d=pack(p["identity"],p["memory"])
            c.execute("INSERT INTO journal VALUES(?,?,?,?,?,?,?,?,?,?,?,'prepared',NULL)",(p["op"],actor,p["bot"],b["current_rev"],b["current_digest"],canon(p["identity"]),canon(p["memory"]),digest(p),d,b["current_rev"]+1,self._tick(c)))
            return self._view(self._journal(c,p["op"]))
        return self.tx(op,**kw)
    def finalize(self,actor,opid,fault=None):
        def op(c):
            row=self._journal(c,opid)
            if not row or row["actor"]!=actor:return {"state":"denied"}
            if row["state"]!="prepared":
                if not self._acl(c,"private_acl",actor,row["bot"],"can_read"):return {"state":"denied"}
                return self._view(row)
            def block(reason):
                c.execute("UPDATE journal SET state='blocked',reason=? WHERE op=? AND state='prepared'",(reason,opid));return self._view(self._journal(c,opid))
            if not self._acl(c,"private_acl",actor,row["bot"],"can_write"):return block("permission-revoked")
            b=self._bot(c,row["bot"])
            if b["state"]!="active":return block("not-active")
            if b["current_rev"]!=row["expected_rev"] or b["current_digest"]!=row["expected_digest"]:return block("cas-conflict")
            i,m=json.loads(row["identity"]),json.loads(row["memory"])
            stage=self.stagepath(row["bot"],opid);final=self.finalpath(row["bot"],row["new_rev"])
            # Same filesystem, known exact journal and owner; never Delete/replace unknown files.
            if final.exists():
                if stage.exists() or not valid_revision(final,i,m):return block("final-unverified")
            else:
                if stage.exists():
                    if not valid_revision(stage,i,m):return block("stage-unverified")
                else:make_revision(stage,i,m)
                if fault=="after-stage":os._exit(62)
                os.rename(stage,final)
                if fault=="after-rename":os._exit(63)
                if not valid_revision(final,i,m):return block("final-unverified")
            c.execute("INSERT INTO revisions VALUES(?,?,?,?,?,?)",(row["bot"],row["new_rev"],row["identity"],row["memory"],row["new_digest"],row["tick"]))
            changed=c.execute("UPDATE bots SET current_rev=?,current_digest=? WHERE id=? AND current_rev=? AND current_digest=?",(row["new_rev"],row["new_digest"],row["bot"],row["expected_rev"],row["expected_digest"]))
            assert changed.rowcount==1
            c.execute("UPDATE journal SET state='committed' WHERE op=? AND state='prepared'",(opid,))
            if fault=="before-commit":os._exit(64)
            return self._view(self._journal(c,opid))
        return self.tx(op)
    def detail(self,opid):
        # internal lab introspection; not API
        return self.tx(lambda c:dict(self._journal(c,opid)))
    def stats(self):
        def op(c):
            return {x:c.execute(f"SELECT COUNT(*) FROM {x}").fetchone()[0] for x in ("bots","revisions","journal","plan_marker")}
        return self.tx(op)
    def upgrade_template(self):
        return self.tx(lambda c:c.execute("INSERT INTO template VALUES(?,?)",(2,canon({**IDENTITY,"principles":["New template style"]}))))
    def set_state(self,owner,bot,state):
        def op(c):
            b=self._bot(c,bot)
            if b["owner"]!=owner:return {"state":"denied"}
            c.execute("UPDATE bots SET state=? WHERE id=?",(state,bot));return {"state":state}
        return self.tx(op)
    def read_project(self,actor,id_):
        def op(c):
            if not self._acl(c,"project_acl",actor,id_,"can_read"):return {"state":"denied"}
            row=c.execute("SELECT * FROM projects WHERE id=?",(id_,)).fetchone();p=guarded(self.root/row["relative_path"])
            return {"state":"read","body":p.read_text(),"digest":sha(p.read_bytes())}
        return self.tx(op)
    def write_project(self,actor,id_,text):
        def op(c):
            if not self._acl(c,"project_acl",actor,id_,"can_write"):return {"state":"denied"}
            row=c.execute("SELECT * FROM projects WHERE id=?",(id_,)).fetchone();replace_file(self.root/row["relative_path"],text.encode())
            return {"state":"written"}
        return self.tx(op)
    def skill_upgrade(self,id_,content,revision):
        def op(c):
            row=c.execute("SELECT * FROM skill WHERE id=?",(id_,)).fetchone()
            # real file replacement, registry row update; no claim this is production atomic.
            b=content.encode();replace_file(self.root/row["relative_path"],b)
            c.execute("UPDATE skill SET revision=?,file_digest=? WHERE id=?",(revision,sha(b),id_))
        return self.tx(op)
    def skill_tamper(self,id_,content):
        # fixture-only controlled drift, do not update authoritative digest
        return self.tx(lambda c:replace_file(self.root/c.execute("SELECT relative_path FROM skill WHERE id=?",(id_,)).fetchone()[0],content.encode()))
    def freeze_plan(self,actor,bot,project,id_,kind,chosen):
        def op(c):
            if not self._acl(c,"private_acl",actor,bot,"can_read") or not self._acl(c,"project_acl",actor,project,"can_read"):return {"state":"denied"}
            if self._bot(c,bot)["state"]!="active":return {"state":"not-active"}
            p=c.execute("SELECT * FROM projects WHERE id=?",(project,)).fetchone()
            required=p["mandatory_skill"]
            if kind not in ("coordinator","worker"):return {"state":"invalid-plan-kind"}
            expected_scope="bot" if kind=="coordinator" else "node"
            seen=set();resolved=[]
            for skill_id,rev in chosen:
                if skill_id in seen:return {"state":"duplicate-skill"}
                seen.add(skill_id)
                r=c.execute("SELECT * FROM skill WHERE id=?",(skill_id,)).fetchone()
                if not r or r["scope"]!=expected_scope:return {"state":"scope-or-id-blocked"}
                if kind=="coordinator" and not c.execute("SELECT 1 FROM bot_skill WHERE bot=? AND skill_id=?",(bot,skill_id)).fetchone():return {"state":"scope-or-id-blocked"}
                if not r["available"] or r["revision"]!=rev:return {"state":"revision-unavailable"}
                f=guarded(self.root/r["relative_path"])
                if not f.is_file() or sha(f.read_bytes())!=r["file_digest"]:return {"state":"skill-file-drift"}
                resolved.append({"stableId":skill_id,"revision":rev,"scope":r["scope"],"digest":r["file_digest"],"body":f.read_text()})
            rr=c.execute("SELECT * FROM skill WHERE id=?",(required,)).fetchone()
            if not rr or rr["scope"]!="project" or not rr["available"]:return {"state":"required-project-skill-unavailable"}
            f=guarded(self.root/rr["relative_path"])
            if not f.is_file() or sha(f.read_bytes())!=rr["file_digest"]:return {"state":"skill-file-drift"}
            # Keep required project rule separate/first; not claiming actual native load/enforcement.
            snap={"projectRule":{"stableId":required,"revision":rr["revision"],"digest":rr["file_digest"],"body":f.read_text(),"scope":"project"},"selected":resolved,"kind":kind}
            c.execute("INSERT INTO plan_marker VALUES(?,?,?,?,?,?)",(id_,bot,project,kind,canon(snap),digest(snap)))
            return {"state":"frozen","snapshot":snap,"digest":digest(snap)}
        return self.tx(op)
    def marker(self,id_):
        return self.tx(lambda c:dict(c.execute("SELECT * FROM plan_marker WHERE id=?",(id_,)).fetchone()))
    def integrity(self):
        return self.tx(lambda c:{"integrity":c.execute("PRAGMA integrity_check").fetchone()[0],"fk":len(c.execute("PRAGMA foreign_key_check").fetchall())})

def draft(h,op,bot=BOT_A,actor=BOT_A,text="Updated ordinary preference",tick=100,expected=None):
    now=expected or h.read_home(actor,bot)
    return {"op":op,"actor":actor,"bot":bot,"expectedRevision":now["revision"],"expectedDigest":now["digest"],
            "identity":{**IDENTITY,"duty":"Organize approved ordinary notes"},"memory":[{**ENTRY,"text":text,"verifiedAt":tick,"updatedAt":tick}]}
def approved(h,p,owner=OWNER_A):
    eq(h.approve(owner,p)["state"],"approved");r=h.prepare(p["actor"],p);eq(r["state"],"prepared");return r
def complete(h,p,owner=OWNER_A):
    approved(h,p,owner);r=h.finalize(p["actor"],p["op"]);eq(r["state"],"committed");return r

def fault_worker(path,p,fault):
    h=Home(path)
    r=h.prepare(p["actor"],p);assert r["state"]=="prepared"
    if fault=="after-journal":os._exit(61)
    h.finalize(p["actor"],p["op"],fault=fault)
    raise AssertionError("fault not activated")

def race_worker(path,p,which,pipe):
    try:
        h=Home(path)
        kw={}
        if which=="first":
            def hold():pipe.send({"event":"acquired","pid":os.getpid()});assert pipe.recv()=="release"
            kw["hold"]=hold
        else:
            kw["contended"]=lambda locked:pipe.send({"event":"contention","pid":os.getpid(),"locked":locked})
        r=h.prepare(p["actor"],p,**kw);pipe.send({"event":"prepared","result":r})
        if which=="first":
            assert pipe.recv()=="finalize"
            pipe.send({"event":"finalized","result":h.finalize(p["actor"],p["op"])})
    except BaseException:
        pipe.send({"event":"error","error":traceback.format_exc()});raise
    finally:pipe.close()
def race(h,p,q):
    ctx=mp.get_context("spawn");a1,b1=ctx.Pipe();a2,b2=ctx.Pipe()
    c1=ctx.Process(target=race_worker,args=(str(h.root),p,"first",b1));c2=ctx.Process(target=race_worker,args=(str(h.root),q,"second",b2))
    children=[]
    def msg(p):
        assert p.poll(10);m=p.recv();assert m["event"]!="error",m;return m
    try:
        c1.start();children.append(c1);b1.close()
        m1=msg(a1);eq(m1["event"],"acquired")
        c2.start();children.append(c2);b2.close()
        m2=msg(a2);eq(m2["event"],"contention");eq(m2["locked"],True)
        a1.send("release")
        r1=msg(a1);eq(r1["result"]["state"],"prepared")
        r2=msg(a2);eq(r2["result"]["state"],"busy-prepared")
        a1.send("finalize");done=msg(a1);eq(done["result"]["state"],"committed")
        for c in children:c.join(10);eq(c.exitcode,0)
        assert m1["pid"]!=m2["pid"] and os.getpid() not in (m1["pid"],m2["pid"])
        return {"actualOSProcesses":[m1["pid"],m2["pid"]],"sqliteBusyObserved":True,"first":done["result"],"second":r2["result"],"bothExit0":True}
    finally:
        for p in (a1,b1,a2,b2):p.close()
        for c in children:
            if c.is_alive():c.terminate();c.join(10)

def crash(h,p,fault,expected_code):
    ctx=mp.get_context("spawn");proc=ctx.Process(target=fault_worker,args=(str(h.root),p,fault))
    proc.start()
    try:
        proc.join(10);eq(proc.exitcode,expected_code)
        return {"pid":proc.pid,"exitCode":proc.exitcode,"fault":fault}
    finally:
        if proc.is_alive():proc.terminate();proc.join(10)

def tests(root):
    checks=[]
    def run(id_,description,f):
        path=root/id_;path.mkdir(mode=0o700);h=Home(path);h.seed();data=f(h);eq(h.integrity(),{"integrity":"ok","fk":0})
        checks.append({"id":id_,"description":description,"status":"passed","evidence":data,"counts":h.stats(),"integrity":"ok"})
        print(id_,"PASS",description,flush=True)
    def H01(h):
        a=h.read_home(BOT_A,BOT_A);b=h.read_home(BOT_B,BOT_B)
        eq(a["identity"]["name"],b["identity"]["name"]);assert a["memory"][0]["text"]!=b["memory"][0]["text"]
        assert h.botroot(BOT_A)!=h.botroot(BOT_B)
        eq(h.read_home(BOT_A,BOT_B)["state"],"denied");eq(h.read_home(BOT_B,BOT_A)["state"],"denied")
        eq(h.read_project(BOT_A,"shared"),h.read_project(BOT_B,"shared"));eq(h.read_project(BOT_B,"only-a")["state"],"denied")
        eq(h.read_project(BOT_B,"only-a")["state"],"denied")
        eq(h.botroot(BOT_A).stat().st_mode & 0o777,0o700)
        eq((h.finalpath(BOT_A,1)/"memory.json").stat().st_mode & 0o777,0o600)
        return {"separatePrivateStableIdsDespiteSameDisplayName":True,"sharedProjectEqual":True,"crossPrivateDenied":True,"ownerFileModes":["0700","0600"],"a":a,"b":b}
    run("H01","real separate stable BotId paths, private scope and shared project ACL; modes not OS sandbox",H01)
    def H02(h):
        a=h.read_home(BOT_A,BOT_A);p=draft(h,"edit")
        eq(h.prepare(BOT_A,p)["state"],"awaiting-approved-draft");eq(h.read_home(BOT_A,BOT_A),a)
        eq(h.approve(OWNER_B,p)["state"],"denied")
        eq(h.approve(OWNER_A,p)["state"],"approved")
        q={**p,"memory":[{**p["memory"][0],"text":"Different ordinary preference"}]}
        eq(h.prepare(BOT_A,q)["state"],"awaiting-approved-draft")
        r=h.prepare(BOT_A,p);eq(r["state"],"prepared");eq(h.read_home(BOT_A,BOT_A),a)
        d=h.finalize(BOT_A,"edit");eq(d["state"],"committed")
        new=h.read_home(BOT_A,BOT_A);eq(new["revision"],2);eq(new["memory"][0]["text"],p["memory"][0]["text"])
        eq(h.read_home(BOT_A,BOT_A,1),a);eq(h.finalize(BOT_A,"edit"),d)
        h.clock(120);stale=h.read_home(BOT_A,BOT_A);eq(stale["memory"][0]["stale"],True);eq(stale["memory"][0]["source"],"owner-approved-fixture")
        bad=draft(h,"unknown-field",tick=120);bad["memory"][0]["unexpectedCredentialField"]="synthetic disallowed field"
        eq(h.approve(OWNER_A,bad)["state"],"invalid-draft")
        return {"old":a,"new":new,"pendingDoesNotChangeCurrent":True,"tamperedDraftApprovalDenied":True,"oldRevisionRetained":True,"staleSourceRetained":stale,"unknownFieldBlocked":True}
    run("H02","explicit approved revision, immutable old identity/memory, source/time and stale marker; draft not authority",H02)
    def H03(h):
        p=draft(h,"edit",text="Prior note said shared writing was allowed; verify current grant.")
        complete(h,p)
        eq(h.write_project(BOT_A,"shared","Updated neutral project notes")["state"],"written")
        frozen=h.read_project(BOT_A,"shared")
        h.project_acl(BOT_A,"shared",False,False);eq(h.read_project(BOT_A,"shared")["state"],"denied")
        eq(h.write_project(BOT_A,"shared","Rejected later change")["state"],"denied")
        eq(h.read_project(BOT_B,"shared"),frozen)
        eq(h.read_home(BOT_A,BOT_A)["revision"],2)
        h.private_acl(BOT_A,BOT_A,False,False);eq(h.read_home(BOT_A,BOT_A)["state"],"denied")
        eq(h.read_home(OWNER_A,BOT_A)["revision"],2)
        return {"readWriteCheckedAgainAfterPermissionRevocation":True,"memoryTextDoesNotGrant":True,"projectFileUnchangedAfterDeniedAction":True,"unrelatedOwnerStillAuthorized":True}
    run("H03","per-action current project/private grants, memory not authority, actual file protected by candidate API",H03)
    def H04(h):
        p=draft(h,"race-a",text="First approved summary style")
        q=draft(h,"race-b",text="Second approved summary style")
        eq(h.approve(OWNER_A,p)["state"],"approved");eq(h.approve(OWNER_A,q)["state"],"approved")
        res=race(h,p,q);after=h.read_home(BOT_A,BOT_A);eq(after["memory"][0]["text"],p["memory"][0]["text"])
        eq(h.prepare(BOT_A,q)["state"],"cas-conflict");eq(h.read_home(BOT_A,BOT_A)["revision"],2)
        eq(h.stats()["revisions"],3)
        return {**res,"staleReattemptCASConflict":True,"currentRevision":after,"oldFolderRetained":h.finalpath(BOT_A,1).exists()}
    run("H04","two actual OS processes compete same Bot version; DB contention, one pending and one commit, stale CAS rejected",H04)
    def fault_case(h,fault,code):
        old=h.read_home(BOT_A,BOT_A);p=draft(h,"crash")
        eq(h.approve(OWNER_A,p)["state"],"approved")
        o=crash(h,p,fault,code);h=Home(h.root)
        eq(h.detail("crash")["state"],"prepared");eq(h.read_home(BOT_A,BOT_A),old)
        stage=h.stagepath(BOT_A,"crash").exists();final=h.finalpath(BOT_A,2).exists()
        expected={"after-journal":(False,False),"after-stage":(True,False),"after-rename":(False,True),"before-commit":(False,True)}[fault]
        eq((stage,final),expected);eq(h.stats()["revisions"],2)
        r=h.finalize(BOT_A,"crash");eq(r["state"],"committed")
        h=Home(h.root);eq(h.read_home(BOT_A,BOT_A)["revision"],2);eq(h.read_home(BOT_A,BOT_A,1),old)
        eq(h.finalize(BOT_A,"crash"),r)
        return {"realProcess":o,"lastConfirmedBeforeRecovery":old,"observedStageExists":stage,"observedFinalExists":final,"recovered":r,"sameReceiptAfterActualReopen":True,"oldRevisionRetained":True}
    for idx,(fault,code) in enumerate([("after-journal",61),("after-stage",62),("after-rename",63),("before-commit",64)],5):
        run(f"H{idx:02}","real child exits "+fault+"; recover exact journal and file state",lambda h,f=fault,c=code:fault_case(h,f,c))
    def H09(h):
        old=h.read_home(BOT_A,BOT_A);p=draft(h,"corrupt-stage")
        eq(h.approve(OWNER_A,p)["state"],"approved");a=crash(h,p,"after-stage",62)
        stage=h.stagepath(BOT_A,p["op"]);replace_file(stage/"memory.json",b"ordinary but unverified candidate data")
        corrupted=sha((stage/"memory.json").read_bytes())
        h=Home(h.root);r=h.finalize(BOT_A,p["op"]);eq(r["state"],"blocked");eq(r["reason"],"stage-unverified")
        eq(h.read_home(BOT_A,BOT_A),old);eq(sha((stage/"memory.json").read_bytes()),corrupted)
        eq(h.finalize(BOT_A,p["op"]),r)
        return {"realProcess":a,"blocked":r,"unknownStagePreserved":True,"oldCurrentUnaffected":True}
    run("H09","stage content mismatch blocks recovery; retain files and confirmed old version",H09)
    def H10(h):
        old=h.read_home(BOT_A,BOT_A);p=draft(h,"corrupt-final")
        eq(h.approve(OWNER_A,p)["state"],"approved");a=crash(h,p,"after-rename",63)
        final=h.finalpath(BOT_A,2);replace_file(final/"identity.json",b"ordinary but unverified identity")
        bad=sha((final/"identity.json").read_bytes())
        h=Home(h.root);r=h.finalize(BOT_A,p["op"]);eq(r["state"],"blocked");eq(r["reason"],"final-unverified")
        eq(h.read_home(BOT_A,BOT_A),old);eq(sha((final/"identity.json").read_bytes()),bad)
        return {"realProcess":a,"blocked":r,"unknownFinalPreserved":True,"oldCurrentUnaffected":True}
    run("H10","renamed but unverified files after crash cannot activate; preserve evidence",H10)
    def H11(h):
        old=h.read_home(BOT_A,BOT_A);p=draft(h,"revoke-after-prepare")
        approved(h,p);h.private_acl(BOT_A,BOT_A,True,False)
        r=h.finalize(BOT_A,p["op"]);eq(r["state"],"blocked");eq(r["reason"],"permission-revoked")
        eq(h.read_home(BOT_A,BOT_A),old);eq(h.finalpath(BOT_A,2).exists(),False);eq(h.stagepath(BOT_A,p["op"]).exists(),False)
        h.private_acl(BOT_A,BOT_A,True,True);eq(h.finalize(BOT_A,p["op"]),r)
        return {"blocked":r,"revokedBeforeFileAction":True,"oldCurrentUnaffected":True,"laterPermissionDoesNotResurrect":True}
    run("H11","permission rechecked at finalization, no files/writes after revocation; immutable blocked",H11)
    def H12(h):
        p=draft(h,"ordinary-edit");complete(h,p);old=h.read_home(BOT_A,BOT_A);other=h.read_home(BOT_B,BOT_B)
        saved=(h.finalpath(BOT_A,2)/"identity.json").read_bytes();h.upgrade_template()
        eq(h.read_home(BOT_A,BOT_A),old);eq(h.read_home(BOT_B,BOT_B),other);eq((h.finalpath(BOT_A,2)/"identity.json").read_bytes(),saved)
        m=h.freeze_plan(BOT_A,BOT_A,"shared","baseline","coordinator",[("bot-general-a",1)]);eq(m["state"],"frozen")
        mark=h.marker("baseline")
        h.set_state(OWNER_A,BOT_A,"disabled");eq(h.freeze_plan(BOT_A,BOT_A,"shared","later","coordinator",[("bot-general-a",1)])["state"],"not-active")
        eq(h.marker("baseline"),mark)
        h.set_state(OWNER_A,BOT_A,"active");h.set_state(OWNER_A,BOT_A,"archived")
        eq(h.read_home(BOT_A,BOT_A)["state"],"archived");eq(h.marker("baseline"),mark);assert h.finalpath(BOT_A,2).exists()
        return {"templateUpgradeDoesNotWriteExistingIdentityOrMemory":True,"archivedHistoryPresent":True,"previousPlanMarkerUnchanged":True,"newEntryDisabled":True,"otherBotUnaffected":True}
    run("H12","template upgrade leaves edited Home and other Bot intact; disabled/archived candidate marker history",H12)
    def H13(h):
        a=h.freeze_plan(BOT_A,BOT_A,"shared","first-bot","coordinator",[("bot-general-a",1)]);eq(a["state"],"frozen")
        b=h.freeze_plan(BOT_A,BOT_A,"shared","first-worker","worker",[("node-primary",1),("node-aux",1)]);eq(b["state"],"frozen")
        eq(a["snapshot"]["projectRule"],b["snapshot"]["projectRule"])
        eq([x["stableId"] for x in a["snapshot"]["selected"]],["bot-general-a"])
        eq([x["stableId"] for x in b["snapshot"]["selected"]],["node-primary","node-aux"])
        eq(h.freeze_plan(BOT_A,BOT_A,"shared","wrong-source","coordinator",[("bot-general-b",1)])["state"],"scope-or-id-blocked")
        eq(h.freeze_plan(BOT_A,BOT_A,"shared","wrong-worker","worker",[("bot-general-a",1)])["state"],"scope-or-id-blocked")
        eq(h.freeze_plan(BOT_A,BOT_A,"shared","wrong-display","worker",[("Node method",1)])["state"],"scope-or-id-blocked")
        old=h.marker("first-worker")
        h.skill_upgrade("node-primary","Primary writing method v2",2)
        eq(h.marker("first-worker"),old)
        eq(h.freeze_plan(BOT_A,BOT_A,"shared","stale","worker",[("node-primary",1)])["state"],"revision-unavailable")
        newer=h.freeze_plan(BOT_A,BOT_A,"shared","newer","worker",[("node-primary",2),("node-aux",1)]);eq(newer["state"],"frozen")
        assert newer["digest"]!=b["digest"]
        h.skill_tamper("node-primary","Unverified ordinary method")
        eq(h.freeze_plan(BOT_A,BOT_A,"shared","tamper","worker",[("node-primary",2)])["state"],"skill-file-drift")
        eq(h.marker("first-worker"),old)
        h.project_acl(BOT_A,"shared",False,False)
        eq(h.freeze_plan(BOT_A,BOT_A,"shared","revoked","coordinator",[("bot-general-a",1)])["state"],"denied")
        return {"coordinator":a,"worker":b,"newWorker":newer,"sameDisplayDifferentIdBlocked":True,"oldFrozenBodyAndDigestRetained":True,"staleAndTamperedContentBlocked":True,"currentProjectGrantChecked":True}
    run("H13","real stable-ID/revision/content-bound Skill projection; scope separation and mandatory project rule; no native load",H13)
    def H14(h):
        old=h.read_home(BOT_A,BOT_A);p=draft(h,"new-edit")
        # missing file in active revision protects against silently publishing new data
        (h.finalpath(BOT_A,1)/"memory.json").unlink()
        eq(h.read_home(BOT_A,BOT_A)["state"],"blocked-file-integrity")
        eq(h.approve(OWNER_A,p)["state"],"approved")
        eq(h.prepare(BOT_A,p)["state"],"blocked-old-file-integrity")
        eq(h.stats()["revisions"],2);eq(h.stats()["journal"],0)
        eq(h.read_home(BOT_B,BOT_B)["revision"],1)
        return {"missingConfirmedFileBlocksReadAndEdit":True,"unaffectedOtherBot":True,"priorDigest":old["digest"]}
    run("H14","confirmed actual file missing: block rather than fabricate revision or affect other Bot",H14)
    def H15(h):
        eq(h.freeze_plan(BOT_A,BOT_A,"shared","duplicate","worker",[("node-primary",1),("node-primary",1)])["state"],"duplicate-skill")
        eq(h.freeze_plan(BOT_A,BOT_A,"shared","kind","other",[("node-primary",1)])["state"],"invalid-plan-kind")
        base=h.freeze_plan(BOT_A,BOT_A,"shared","frozen","worker",[("node-primary",1)]);eq(base["state"],"frozen")
        before=h.marker("frozen")
        (h.root/"registry"/"project-required.txt").unlink()
        eq(h.freeze_plan(BOT_A,BOT_A,"shared","required-missing","worker",[("node-primary",1)])["state"],"skill-file-drift")
        eq(h.marker("frozen"),before)
        return {"duplicateAndUnknownKindBlocked":True,"missingMandatoryActualFileBlocks":True,"priorFrozenMarker":base}
    run("H15","missing mandatory project Skill actual file, duplicate ID and invalid scope blocked without rewriting frozen content",H15)
    def H16(h):
        old=h.read_home(BOT_A,BOT_A);p=draft(h,"crash-revoke")
        eq(h.approve(OWNER_A,p)["state"],"approved");a=crash(h,p,"after-rename",63)
        final=h.finalpath(BOT_A,2);d=sha((final/"manifest.json").read_bytes())
        h=Home(h.root);h.private_acl(BOT_A,BOT_A,True,False)
        r=h.finalize(BOT_A,p["op"]);eq(r["state"],"blocked");eq(r["reason"],"permission-revoked")
        eq(h.read_home(BOT_A,BOT_A),old);eq(sha((final/"manifest.json").read_bytes()),d)
        eq(h.stats()["revisions"],2)
        return {"realProcess":a,"blocked":r,"unactivatedFinalPreserved":True,"priorRevisionStillCurrent":True}
    run("H16","revocation during crash/rename recovery blocks activation and preserves unconfirmed final files",H16)
    return checks

def main(out):
    out=Path(out).resolve();parent=Path(__file__).resolve().parent;assert out.parent==parent
    root=Path(tempfile.mkdtemp(prefix="runtime-",dir=parent))
    try:
        checks=tests(root)
        result={"schema":"m18-home-file-db-candidate-v1","scope":"private real SQLite/file and child process; synthetic host ACL/approvals/Skill references; no actual Bot/Agent/native/OS sandbox/production files",
                "sqliteVersion":sqlite3.sqlite_version,"pythonVersion":sys.version.split()[0],"checks":checks,"status":"passed","summary":{"matched":len(checks),"failed":0},"formalPassed":0}
        out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
    finally:
        import shutil
        shutil.rmtree(root)
    print("runtime DB/WAL/SHM and Home/project/registry files removed:",not root.exists())
if __name__=="__main__":main(sys.argv[1])
