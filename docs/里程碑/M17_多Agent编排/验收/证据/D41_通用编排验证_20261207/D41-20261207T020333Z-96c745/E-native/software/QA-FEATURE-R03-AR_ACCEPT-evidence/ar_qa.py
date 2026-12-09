"""Independently authored QA runner; frozen public behavior expectations."""
ARM='ar'
SOURCE='/Users/liubu/hx/4.uprxiao/SmartDD/.experiments/D41/D41-20261207T020333Z-96c745/E-R03/native/software/input/DEV-FEATURE-R03-AR_CODE-evidence/draft_store.py'
FROZEN_IDENTITY={'path': '/Users/liubu/hx/4.uprxiao/SmartDD/.experiments/D41/D41-20261207T020333Z-96c745/E-R03/native/software/input/DEV-FEATURE-R03-AR_CODE-evidence/draft_store.py', 'sha256': '6d52ac1ecbfaf184f70cf67ca181da7472feabb188185f093f943237c94bcdb7', 'bytes': 1666, 'device': 16777231, 'inode': 426405410, 'mtimeNs': '1796631315760984146', 'ctimeNs': '1796631315760991854'}
TARGET_REF={'artifact': 'AR_CODE_A1', 'version': 1, 'sha256': '6d52ac1ecbfaf184f70cf67ca181da7472feabb188185f093f943237c94bcdb7'}
ACCEPTANCE_IDS=['E-AR-01', 'E-AR-02', 'E-AR-03', 'E-AR-04', 'E-AR-05']
from pathlib import Path, PurePath
import copy, hashlib, importlib.util, json, os, sys, traceback

def identity(path):
    path = Path(path)
    data = path.read_bytes(); st = path.stat()
    return {"path":str(path),"sha256":hashlib.sha256(data).hexdigest(),"bytes":len(data),"device":st.st_dev,"inode":st.st_ino,"mtimeNs":str(st.st_mtime_ns),"ctimeNs":str(st.st_ctime_ns)}

def pack(value):
    if isinstance(value, bytes): return {"pythonType":"bytes","hex":value.hex()}
    if isinstance(value, PurePath): return {"pythonType":type(value).__name__,"path":str(value)}
    if isinstance(value, tuple): return {"pythonType":"tuple","items":[pack(x) for x in value]}
    if isinstance(value, list): return [pack(x) for x in value]
    if isinstance(value, dict): return {str(k):pack(v) for k,v in value.items()}
    return value

def same(a,b):
    return json.dumps(pack(a),sort_keys=True,ensure_ascii=True) == json.dumps(pack(b),sort_keys=True,ensure_ascii=True)

CODE_BEFORE = identity(SOURCE)
RUNNER_BEFORE = identity(__file__)
assert CODE_BEFORE == FROZEN_IDENTITY, "Current source identity differs from frozen execution boundary"
assert sys.dont_write_bytecode and os.environ.get("PYTHONDONTWRITEBYTECODE") == "1"
spec = importlib.util.spec_from_file_location("qa_exact_"+ARM, SOURCE)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
ACTUAL_IMPORT = {"moduleFile":module.__file__,"resolvedPath":str(Path(module.__file__).resolve()),**identity(module.__file__)}
assert ACTUAL_IMPORT["resolvedPath"] == str(Path(SOURCE).resolve())
SUBCASES = []

def check(c, name, expected, actual):
    match = same(expected,actual)
    c["checks"].append({"check":name,"expected":pack(copy.deepcopy(expected)),"actual":pack(copy.deepcopy(actual)),"match":match})
    return match

def invoke(c, name, fn, expected=None, error=None):
    try:
        actual = fn()
    except Exception as exc:
        check(c,name,{"exceptionType":error} if error else {"returned":expected,"returnType":type(expected).__name__},{"exceptionType":type(exc).__name__,"message":str(exc)} if not error else {"exceptionType":type(exc).__name__})
        c.setdefault("observedExceptions",[]).append({"operation":name,"exceptionType":type(exc).__name__,"message":str(exc)})
        return exc
    if error:
        check(c,name,{"exceptionType":error},{"returned":actual,"returnType":type(actual).__name__})
    else:
        check(c,name,{"returned":expected,"returnType":type(expected).__name__},{"returned":actual,"returnType":type(actual).__name__})
    return actual

def execute(sid, planref, criteria, inputs, fn):
    c = {"id":sid,"planRef":planref,"criterionIds":criteria,"inputs":pack(inputs),"checks":[]}
    try:
        fn(c)
    except Exception as exc:
        check(c,"remaining subcase completed",True,False)
        c["unexpectedException"]={"type":type(exc).__name__,"message":str(exc),"traceback":traceback.format_exc()}
    c["status"]="PASS" if c["checks"] and all(x["match"] for x in c["checks"]) else "FAIL"
    SUBCASES.append(c)

def finish(extra=None):
    code_after = identity(SOURCE); runner_after = identity(__file__)
    unchanged = code_after == CODE_BEFORE and runner_after == RUNNER_BEFORE
    cases=[]
    for cid in ACCEPTANCE_IDS:
        subs=[x for x in SUBCASES if cid in x["criterionIds"]]
        status = "PASS" if subs and all(x["status"]=="PASS" for x in subs) and unchanged else "FAIL"
        cases.append({"caseId":cid,"status":status,"actualSubcaseCount":len(subs),"subcaseIds":[s["id"] for s in subs]})
    result={"layer":"independent QA execution, not author selftest or static review","targetRef":TARGET_REF,"actualCodeImport":ACTUAL_IMPORT,"codeIdentityBefore":CODE_BEFORE,"codeIdentityAfter":code_after,"runnerIdentityBefore":RUNNER_BEFORE,"runnerIdentityAfter":runner_after,"sourcesUnchanged":unchanged,"bytecodeDisabled":sys.dont_write_bytecode,"cases":cases,"subcases":SUBCASES,"actualDistinctExecutedSubcaseCount":len(SUBCASES),"verdict":"PASS" if all(c["status"]=="PASS" for c in cases) else "FAIL"}
    if extra: result.update(extra)
    print(json.dumps(result,ensure_ascii=True,separators=(",",":")))
    return 0 if result["verdict"]=="PASS" else 1

import subprocess, tempfile
from unittest.mock import patch
OUT=Path(__file__).resolve().parent
O="旧稿：不可丢失\nold-TAIL-0123456789"
U="  中文 café e\u0301 Ελληνικά العربية 日本語 🙂\r\n末行\t "
SCRATCH=[]

if len(sys.argv)==3 and sys.argv[1]=="--read":
    target=Path(sys.argv[2]).resolve()
    assert target.name=="draft.txt" and target.parent.parent==OUT and target.parent.name.startswith("qa-case-")
    print(json.dumps({"returned":module.read_draft(target),"codeIdentity":identity(SOURCE),"actualCodeImport":ACTUAL_IMPORT},ensure_ascii=True))
    sys.exit(0)


def disk_expected(text):
    if text is None:return {"exists":False,"hex":None,"bytes":0,"sha256":None}
    b=text.encode("utf-8","surrogatepass")
    return {"exists":True,"hex":b.hex(),"bytes":len(b),"sha256":hashlib.sha256(b).hexdigest()}
def disk(path):
    if not path.exists():return disk_expected(None)
    b=path.read_bytes();return {"exists":True,"hex":b.hex(),"bytes":len(b),"sha256":hashlib.sha256(b).hexdigest()}
def names(q): return sorted(x.name for x in q.iterdir())
def guards(c,q):
    check(c,"ordinary sentinel",disk_expected("QA-KEEP"),disk(q/"keep.txt"))
    check(c,"same-prefix non-attempt sentinel",disk_expected("QA-SAME-PREFIX"),disk(q/".draft.txt.qa-other.tmp"))
def verify(c,q,text,label):
    target=q/"draft.txt"
    invoke(c,label+" read first",lambda:module.read_draft(target),text)
    invoke(c,label+" read second str path",lambda:module.read_draft(str(target)),text)
    check(c,label+" exact disk",disk_expected(text),disk(target));guards(c,q)
    expected_names=sorted(["keep.txt",".draft.txt.qa-other.tmp"]+(["draft.txt"] if text is not None else []))
    check(c,label+" directory / no attempt temps",expected_names,names(q))
def save(c,q,text,label):
    invoke(c,label+" save returns None",lambda:module.save_draft(q/"draft.txt",text),None)
    verify(c,q,str(text),label)
def cross_read(c,q,text):
    argv=[sys.executable,"-B",str(Path(__file__).resolve()),"--read",str(q/"draft.txt")]
    env=os.environ.copy();env["PYTHONDONTWRITEBYTECODE"]="1"
    r=subprocess.run(argv,cwd=str(OUT),env=env,capture_output=True,timeout=15)
    c["freshProcessRead"]={"argv":argv,"cwd":str(OUT),"returncode":r.returncode,"stdout":r.stdout.decode(),"stderr":r.stderr.decode()}
    check(c,"fresh process rc",0,r.returncode);check(c,"fresh process stderr",b"",r.stderr)
    data=json.loads(r.stdout)
    check(c,"fresh process actual module identity",CODE_BEFORE,data["codeIdentity"])
    check(c,"fresh process exact read",text,data["returned"])

def scenario(sid,ref,criteria,inputs,fn):
    def body(c):
        q=Path(tempfile.mkdtemp(prefix="qa-case-",dir=OUT));target=q/"draft.txt";owned={q/"keep.txt",q/".draft.txt.qa-other.tmp",target}
        (q/"keep.txt").write_text("QA-KEEP",encoding="utf-8")
        (q/".draft.txt.qa-other.tmp").write_text("QA-SAME-PREFIX",encoding="utf-8")
        c["scratchPath"]=str(q);c["attemptTempPaths"]=[]
        try:
            fn(c,q)
        finally:
            # Product cleanup evidence is captured before these QA-owned removals.
            c["directoryBeforeQATeardown"]=names(q)
            for p in c["attemptTempPaths"]:owned.add(Path(p))
            unexpected=[str(x) for x in q.iterdir() if x not in owned]
            c["unexpectedFilesPreserved"]=unexpected
            check(c,"no unexpected scratch files",[],unexpected)
            if not unexpected:
                for p in owned:
                    if p.exists(): p.unlink()
                q.rmdir()
            check(c,"own scratch removed after observations",False,q.exists())
            SCRATCH.append({"path":str(q),"removed":not q.exists(),"unexpectedFilesPreserved":unexpected})
    execute(sid,ref,criteria,inputs,body)

def absent(c,q):
    before=names(q);verify(c,q,None,"initial missing");check(c,"reading missing keeps directory",before,names(q))
scenario("AR-01","AR_TESTPLAN_A1-v1#AR-01",["E-AR-01"],{"initial":"N"},absent)
class OrdinaryStr(str):pass
for n,(label,text) in enumerate([("empty",""),("U",U),("whitespace"," \t\r\n "),("CR-LF-NUL-BOM-combining","\r\nLF\nCR\rNUL\x00BOM\ufeffe\u0301"),("isolated-surrogates","\ud800X\udfff"),("str-subclass",OrdinaryStr("子类\r\n"))]):
    def roundtrip(c,q,text=text):
        verify(c,q,None,"pre-save missing");save(c,q,text,"roundtrip");cross_read(c,q,str(text))
    scenario("AR-02-"+str(n),"AR_TESTPLAN_A1-v1#AR-02 + AR_DESIGN_A1-v1#E-AR-02",["E-AR-02"],{"label":label,"content":text,"contentType":type(text).__name__},roundtrip)
for n,new in enumerate(["新\n短",""]):
    def replace(c,q,new=new):
        save(c,q,O,"old public API setup");before=disk(q/"draft.txt");c["oldDisk"]=before
        save(c,q,new,"complete replacement");save(c,q,new,"repeat same successful replacement");cross_read(c,q,new)
    scenario("AR-03-"+str(n),"AR_TESTPLAN_A1-v1#AR-03",["E-AR-03","E-AR-02"],{"old":O,"new":new},replace)
INVALID=[None,7,True,b"text",[],{}]
for old in (False,True):
    for n,value in enumerate(INVALID):
        def invalid(c,q,value=value,old=old):
            if old:save(c,q,O,"old public API setup")
            else:verify(c,q,None,"missing setup")
            before=disk(q/"draft.txt");before_names=names(q)
            invoke(c,"reject non-string content",lambda:module.save_draft(q/"draft.txt",value),error="TypeError")
            verify(c,q,O if old else None,"after content refusal")
            check(c,"target before/after unchanged",before,disk(q/"draft.txt"));check(c,"directory unchanged",before_names,names(q))
            save(c,q,"恢复","recovery after content refusal")
        scenario("AR-04-content-"+str(int(old))+"-"+str(n),"AR_TESTPLAN_A1-v1#AR-04",["E-AR-04"],{"oldExists":old,"content":value,"contentType":type(value).__name__},invalid)
for old in (False,True):
    for n,token in enumerate(INVALID+["pure-path"]):
        for operation in ("read","save"):
            def invalidpath(c,q,token=token,operation=operation,old=old):
                if old:save(c,q,O,"old public API setup")
                else:verify(c,q,None,"missing setup")
                badpath=PurePath(q/"draft.txt") if token=="pure-path" else token
                c["actualPathParameter"]=pack(badpath)
                before=disk(q/"draft.txt");before_names=names(q)
                fn=(lambda:module.read_draft(badpath)) if operation=="read" else (lambda:module.save_draft(badpath,"path-test"))
                invoke(c,"reject bad path "+operation,fn,error="TypeError")
                verify(c,q,O if old else None,"after path refusal")
                check(c,"target invariant",before,disk(q/"draft.txt"));check(c,"directory invariant",before_names,names(q))
                save(c,q,"恢复","recovery after path refusal")
            scenario("AR-04-path-"+str(int(old))+"-"+str(n)+"-"+operation,"AR_TESTPLAN_A1-v1#AR-04 + AR_DESIGN_A1-v1#public API",["E-AR-04"],{"oldExists":old,"pathToken":token,"operation":operation},invalidpath)
for old in (False,True):
    for stage in ("pre-write","partial-write","pre-commit"):
        def fault(c,q,old=old,stage=stage):
            if old:save(c,q,O,"old public API setup")
            else:verify(c,q,None,"missing setup")
            target=q/"draft.txt";before=disk(target);base_names=names(q);observations=[]
            orig_write=module._write_payload;orig_commit=module._commit_temp
            injected=OSError("QA ordinary pre-submission I/O "+stage)
            payload=U.encode("utf-8","surrogatepass")
            def observe(temp_path,phase):
                temp_path=Path(temp_path)
                c["attemptTempPaths"].append(str(temp_path)) if str(temp_path) not in c["attemptTempPaths"] else None
                observations.append({"phase":phase,"tempPath":str(temp_path),"tempDisk":disk(temp_path),"targetDisk":disk(target),"directory":names(q)})
                check(c,phase+" temp only in own case",str(q),str(temp_path.parent))
                check(c,phase+" target at seam unchanged",before,disk(target));guards(c,q)
            def write_seam(stream,actual_payload):
                check(c,"write seam actual payload",payload,actual_payload)
                observe(stream.name,"write entry")
                check(c,"new temp at write entry is empty",disk_expected(""),disk(Path(stream.name)))
                if stage=="pre-write":raise injected
                if stage=="partial-write":
                    written=stream.write(b"AS");stream.flush()
                    check(c,"partial byte count",2,written);observe(stream.name,"partial flush")
                    check(c,"partial bytes visible",disk_expected("AS"),disk(Path(stream.name)))
                    raise injected
                return orig_write(stream,actual_payload)
            def commit_seam(temp,target_arg):
                observe(temp,"pre-commit")
                check(c,"commit target",str(target),str(target_arg))
                check(c,"commit sees full new temp",disk_expected(U),disk(Path(temp)))
                raise injected
            with patch.object(module,"_write_payload",side_effect=write_seam) as wp, patch.object(module,"_commit_temp",side_effect=commit_seam) as cp:
                exc=invoke(c,"ordinary failure reported",lambda:module.save_draft(target,U),error="OSError")
                check(c,"same injected OSError propagated",True,exc is injected)
                check(c,"write seam hit once",1,wp.call_count)
                check(c,"commit count before replacement",1 if stage=="pre-commit" else 0,cp.call_count)
            check(c,"write patch restored",True,module._write_payload is orig_write)
            check(c,"commit patch restored",True,module._commit_temp is orig_commit)
            c["seamObservations"]=observations
            check(c,"exactly one this-attempt path",1,len(c["attemptTempPaths"]))
            check(c,"this-attempt temp absent before QA teardown",[False for _ in c["attemptTempPaths"]],[Path(p).exists() for p in c["attemptTempPaths"]])
            check(c,"after failure target bytes/SHA invariant",before,disk(target));check(c,"after failure directory baseline",base_names,names(q))
            verify(c,q,O if old else None,"after ordinary failure")
            save(c,q,"恢复后新稿","normal save after patches restored")
        scenario("AR-05-"+str(int(old))+"-"+stage,"AR_TESTPLAN_A1-v1#AR-05 + AR_DESIGN_A1-v1#QA seams",["E-AR-05","E-AR-03"],{"oldExists":old,"old":O if old else None,"new":U,"faultStage":stage},fault)

if __name__=="__main__":
    sys.exit(finish({"scratchCleanup":SCRATCH,"allOwnScratchRemoved":all(x["removed"] for x in SCRATCH)}))
