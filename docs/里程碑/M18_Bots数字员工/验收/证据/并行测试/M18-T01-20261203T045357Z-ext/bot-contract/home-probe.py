#!/usr/bin/env python3
"""Research-only local Bot Home creation journal and snapshot boundary. No user paths/data or generated agent instructions executed."""
import hashlib,json,os,pathlib,sqlite3,tempfile,shutil,sys,re
root=pathlib.Path(__file__).resolve().parent
assert str(root).startswith(("/private/tmp/m17-m18-extension-20261203/bot-contract","/private/tmp/m18-bot-contract-replay."))
def canonical(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(",",":"))
def sha(x):return hashlib.sha256(x if isinstance(x,bytes) else canonical(x).encode()).hexdigest()
def files_of(seed):
    # A safe synthetic identity/notes seed, not an executable skill, connector or permission.
    return {"SOUL.md":("# "+seed["displayName"]+"\n普通文档工作，候选身份。\n").encode(),"MEMORY.md":b"# Memory\n"}
def check_id(bot):assert re.fullmatch(r"bot-[a-z0-9-]{1,40}",bot)
def expectation(bot,seed):
    return {"owner":bot,"template":{"id":"official","revision":seed["sourceRevision"]},"files":{k:sha(v) for k,v in files_of(seed).items()}}
def open_db(path):
    c=sqlite3.connect(path,isolation_level=None)
    c.row_factory=sqlite3.Row
    return c
def stage_target(base,bot):
    check_id(bot);return base/"staging"/bot,base/"home"/bot
def state(db,bot):return dict(db.execute("SELECT * FROM creation WHERE bot_id=?",(bot,)).fetchone())
def verify_tree(directory,manifest):
    if directory.is_symlink() or not directory.is_dir():return False
    # Only fixed, small synthetic names; no scanning outside owned test dir.
    if {x.name for x in directory.iterdir()}!=set(manifest["files"])|{"manifest.json"}:return False
    for n,expected in manifest["files"].items():
        p=directory/n
        if p.is_symlink() or not p.is_file() or sha(p.read_bytes())!=expected:return False
    p=directory/"manifest.json"
    if p.is_symlink() or not p.is_file():return False
    try:return json.loads(p.read_text())==manifest
    except (ValueError,OSError):return False
def write_sync(path,content):
    with path.open("xb") as f:f.write(content);f.flush();os.fsync(f.fileno())
def prepare(db,bot,seed):
    check_id(bot);m=expectation(bot,seed);intent=sha(seed)
    row=db.execute("SELECT * FROM creation WHERE bot_id=?",(bot,)).fetchone()
    if row:
        if row["intent_digest"]!=intent:raise ValueError("INTENT_CONFLICT")
        return False
    db.execute("INSERT INTO creation(bot_id,seed,manifest,intent_digest,status) VALUES(?,?,?,?,?)",(bot,canonical(seed),canonical(m),intent,"prepared"))
    return True
def stage(db,base,bot):
    row=state(db,bot);s,t=stage_target(base,bot);m=json.loads(row["manifest"])
    if row["status"]!="prepared":raise ValueError("NOT_PREPARED")
    if t.exists() or t.is_symlink():raise ValueError("TARGET_PRESENT_VERIFY_FIRST")
    if s.exists() or s.is_symlink():
        if not verify_tree(s,m):raise ValueError("STAGE_MISMATCH_PRESERVE")
        return
    s.mkdir()
    for n,v in files_of(json.loads(row["seed"])).items():write_sync(s/n,v)
    write_sync(s/"manifest.json",canonical(m).encode())
def recover(db,base,bot,stop_after_rename=False):
    row=state(db,bot);s,t=stage_target(base,bot);m=json.loads(row["manifest"])
    if row["status"] not in ("prepared","active","blocked"):raise ValueError("LIFECYCLE_NO_RECOVERY")
    if row["status"]=="blocked":return "blocked"
    if t.exists() or t.is_symlink():
        if not verify_tree(t,m) or s.exists() or s.is_symlink():
            db.execute("UPDATE creation SET status='blocked' WHERE bot_id=?",(bot,));return "blocked"
    elif row["status"]=="active":
        db.execute("UPDATE creation SET status='blocked' WHERE bot_id=?",(bot,));return "blocked"
    elif s.exists() or s.is_symlink():
        if not verify_tree(s,m):db.execute("UPDATE creation SET status='blocked' WHERE bot_id=?",(bot,));return "blocked"
        # This fixture has one exclusive owner and stage/target same filesystem.
        assert s.stat().st_dev==t.parent.stat().st_dev
        assert not t.exists() and not t.is_symlink()
        os.rename(s,t)
        if stop_after_rename:return "simulated-restart-before-db-commit"
    else:
        return "prepared-needs-explicit-restage"
    db.execute("UPDATE creation SET status='active' WHERE bot_id=?",(bot,))
    return "active"
def snapshot(db,base,bot):
    row=state(db,bot);_,target=stage_target(base,bot);m=json.loads(row["manifest"])
    if row["status"]!="active" or not verify_tree(target,m):raise ValueError("HOME_REVISION_UNVERIFIED")
    return {"botId":bot,"template":m["template"],"snapshotDigest":sha(m),"fileHashes":m["files"]}
def expect_error(action,expected):
    try:action()
    except ValueError as e:
        assert str(e)==expected
        return str(e)
    raise AssertionError("expected "+expected)
def main():
    checks=[];base=pathlib.Path(tempfile.mkdtemp(prefix="runtime-home-",dir=root));dbpath=base/"fixture.sqlite";db=open_db(dbpath)
    result={"scope":"synthetic home projection and create journal; same-filesystem single-owner restart simulation and real SQLite/file observations; no user home, live Agent, production DB, external tools or authority","checks":checks}
    def check(i,label,action):
        try:
            evidence=action();checks.append({"id":i,"status":"passed","label":label,"evidence":evidence});print(i,"PASS",label)
        except Exception as e:checks.append({"id":i,"status":"failed","label":label,"error":str(e)});raise
    try:
        (base/"home").mkdir();(base/"staging").mkdir()
        db.execute("CREATE TABLE creation(bot_id TEXT PRIMARY KEY,seed TEXT NOT NULL,manifest TEXT NOT NULL,intent_digest TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('prepared','active','blocked','archived')))")
        s1={"displayName":"Manager A","sourceRevision":1}
        s2={"displayName":"Reviewer B","sourceRevision":1}
        def h1():
            assert prepare(db,"bot-a",s1)
            assert recover(db,base,"bot-a")=="prepared-needs-explicit-restage"
            assert not any((base/"home").iterdir())
            stage(db,base,"bot-a");assert recover(db,base,"bot-a")=="active"
            assert prepare(db,"bot-a",s1) is False
            conflict=expect_error(lambda:prepare(db,"bot-a",{**s1,"displayName":"new text"}),"INTENT_CONFLICT")
            return {"state":state(db,"bot-a")["status"],"snapshot":snapshot(db,base,"bot-a"),"sameIntentReplay":True,"conflict":conflict}
        check("BH01","create journal, no auto activation without files, same-intent replay",h1)
        prior=snapshot(db,base,"bot-a")
        def h2():
            assert prepare(db,"bot-b",s2);stage(db,base,"bot-b")
            assert recover(db,base,"bot-b",stop_after_rename=True)=="simulated-restart-before-db-commit"
            assert state(db,"bot-b")["status"]=="prepared"
            s,t=stage_target(base,"bot-b");assert t.exists() and not s.exists()
            return {"afterRenameDbState":"prepared","stagedGone":True,"ownedDestinationExists":True}
        check("BH02","real rename succeeds before injected missing DB activation",h2)
        db.close();db=open_db(dbpath)
        def h3():
            assert recover(db,base,"bot-b")=="active"
            assert recover(db,base,"bot-b")=="active"
            a,b=snapshot(db,base,"bot-a"),snapshot(db,base,"bot-b")
            assert a==prior and a["fileHashes"]["SOUL.md"]!=b["fileHashes"]["SOUL.md"]
            assert len(list((base/"home").iterdir()))==2
            assert (base/"home"/"bot-b"/"MEMORY.md").read_bytes()==b"# Memory\n"
            return {"separateStableFolders":True,"independentIdentity":True,"emptyNotes":True,"reopenedState":state(db,"bot-b")["status"],"botBSnapshot":b}
        check("BH03","reopen verifies exact existing files and finalizes one Bot, distinct identity and empty notes",h3)
        def h4():
            # A future official template is just a new candidate, no file mutation for an existing Bot.
            new=expectation("bot-a",{**s1,"sourceRevision":2,"displayName":"Manager updated template"})
            assert new["template"]["revision"]==2 and snapshot(db,base,"bot-a")==prior
            return {"priorTemplate":prior["template"],"candidateNewTemplate":new["template"],"unchanged":True}
        check("BH04","template change cannot silently alter prior Home projection",h4)
        def h5():
            assert prepare(db,"bot-c",s1);stage(db,base,"bot-c")
            s,t=stage_target(base,"bot-c");(s/"SOUL.md").write_text("changed pending fixture")
            assert recover(db,base,"bot-c")=="blocked" and s.exists() and not t.exists()
            assert (s/"SOUL.md").read_text()=="changed pending fixture"
            return {"state":"blocked","partialFilePreserved":True,"noActiveHome":True}
        check("BH05","staged content mismatch blocked and preserved, not auto-delete or publish",h5)
        def h6():
            b=snapshot(db,base,"bot-b");s,t=stage_target(base,"bot-b")
            (t/"MEMORY.md").write_text("未确认候选记忆，不是授权")
            blocked=expect_error(lambda:snapshot(db,base,"bot-b"),"HOME_REVISION_UNVERIFIED")
            assert b["fileHashes"]["MEMORY.md"]!=sha((t/"MEMORY.md").read_bytes())
            assert snapshot(db,base,"bot-a")==prior
            # A previously frozen ref remains data and cannot be changed through this file.
            assert b["snapshotDigest"]==sha({**json.loads(state(db,"bot-b")["manifest"])})
            return {"newRunBlocked":blocked,"priorSnapshotDigest":b["snapshotDigest"],"differentBotUnchanged":True,"changedNotesNotAuthorization":True}
        check("BH06","edited active file is not a confirmed revision; independent Bot and frozen refs remain",h6)
        def h7():
            _,t=stage_target(base,"bot-a");bytes0=(t/"SOUL.md").read_bytes()
            db.execute("UPDATE creation SET status='archived' WHERE bot_id='bot-a'")
            blocked=expect_error(lambda:snapshot(db,base,"bot-a"),"HOME_REVISION_UNVERIFIED")
            assert t.exists() and (t/"SOUL.md").read_bytes()==bytes0
            assert db.execute("SELECT status FROM creation WHERE bot_id='bot-a'").fetchone()[0]=="archived"
            return {"archivePreservesHome":True,"startBlocked":blocked}
        check("BH07","archive retains history files, does not delete user Home",h7)
        result.update(status="passed",summary={"passed":len(checks),"failed":0,"actualProductAcceptance":False})
    except Exception as e:
        result.update(status="failed",summary={"passed":sum(c["status"]=="passed" for c in checks),"failed":sum(c["status"]=="failed" for c in checks)},error=str(e))
        raise
    finally:
        db.close();shutil.rmtree(base);result["cleanup"]={"ownedRuntimeRemoved":not base.exists(),"ownedDbClosed":True}
        out=pathlib.Path(sys.argv[1]).resolve();assert str(out).startswith(str(root)+"/")
        out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
if __name__=="__main__":main()
