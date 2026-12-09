"""Read-only coordinator oracle over captured QA JSON; does not import or execute
either delivered module or either QA runner. Expectations from E-SW/AR plan and
reviewed current contract, with dynamic IDs/temp names bound from observations.
"""
from pathlib import Path
import copy, hashlib, json, sys

def canonical(value): return json.dumps(value, ensure_ascii=True, sort_keys=True)
def eq(a,b,where):
    assert canonical(a)==canonical(b),(where,canonical(a)[:450],canonical(b)[:450])
def pack(v):
    if type(v) is bytes:return {"pythonType":"bytes","hex":v.hex()}
    return v
class Oracle:
    def __init__(self,s):self.s=s;self.pos=0;self.errors=[]
    def expect(self,name,expect):
        assert self.pos < len(self.s["checks"]),(self.s["id"],name,"missing")
        row=self.s["checks"][self.pos];self.pos+=1
        assert row["check"]==name,(self.s["id"],self.pos,name,row["check"])
        eq(row["expected"],expect,(self.s["id"],name,"declared oracle"))
        eq(row["actual"],expect,(self.s["id"],name,"raw actual"))
        assert row["match"] is True
    def returns(self,name,value):
        self.expect(name,{"returned":value,"returnType":type(value).__name__})
    def error(self,name,etype):
        self.expect(name,{"exceptionType":etype});self.errors.append((name,etype))
    def reject(self):
        assert False,"not expected"
    def finish(self):
        assert self.pos==len(self.s["checks"]),(self.s["id"],self.pos,len(self.s["checks"]))
        assert self.s["status"]=="PASS" and "unexpectedException" not in self.s
        obs=self.s.get("observedExceptions",[])
        assert [(x["operation"],x["exceptionType"]) for x in obs]==self.errors
        assert all(isinstance(x["message"],str) and x["message"] for x in obs)
STATES=("todo","doing","done")
def R(key, title, state="todo"):return {"id":key,"title":title,"status":state}
def L(items,counts=None):
    counts=tuple(sum(x["status"]==s for x in items) for s in STATES) if counts is None else counts
    return {"items":copy.deepcopy(items),"count":len(items),"counts":dict(zip(STATES,counts))}
def get_counts(rows):return tuple(sum(x["status"]==s for x in rows) for s in STATES)
def list_result(o,name,expected):
    o.returns(name,expected)
    o.expect(name+" exact shapes",{"keys":["count","counts","items"],"itemsType":"list","countType":"int","countsKeys":["doing","done","todo"],"countsTypes":["int"]*3,"recordKeys":[["id","status","title"] for _ in expected["items"]]})
def views(o,label,rows):
    counts=get_counts(rows)
    list_result(o,label+" full",L(rows,counts));list_result(o,label+" explicit None",L(rows,counts))
    for state in STATES:list_result(o,label+" filter "+state,L([x for x in rows if x["status"]==state],counts))
def bind_create(o,ids,title):
    o.expect("create ID is nonempty str and unique",True)
    actual=o.s["checks"][o.pos]["actual"];key=actual["id"]
    assert type(key) is str and key and key not in ids
    o.expect("create complete record",R(key,title));ids.append(key);return key
def fixture(o,mixed=False):
    ids=[];titles=["同名","同名","三","四","五"] if mixed else ["同名","同名"]
    for title in titles:bind_create(o,ids,title)
    rows=[R(k,t) for k,t in zip(ids,titles)]
    if mixed:
        for idx,status in [(0,"done"),(2,"doing"),(3,"done")]:
            rows[idx]["status"]=status;o.returns("fixture set "+str(idx),rows[idx])
    list_result(o,"fixture full",L(rows))
    eq(o.s["boundIds"],ids,(o.s["id"],"fixture bound IDs"))
    return ids,rows
def status_change(o,name,rows,idx,state):
    rows[idx]["status"]=state;o.returns(name,rows[idx])
def sw_verify(data):
    by={s["id"]:s for s in data["subcases"]};expected_ids=[]
    def get(sid,ref,mapping,inputs):
        expected_ids.append(sid);s=by[sid];eq(s["planRef"],"SW_TESTPLAN_A1-v1#"+ref,sid)
        eq(s["criterionIds"],["E-SW-"+m for m in mapping],sid);eq(s["inputs"],inputs,sid)
        return Oracle(s)
    o=get("SW-01","SW-01",["01","02"],{"create":["\t  同名  \n","同名","  中 间  空 格  ","尾"],"setFirst":"done"})
    ids=[];rows=[R(bind_create(o,ids,t),t) for t in ["同名","同名","中 间  空 格"]]
    views(o,"three created",rows);list_result(o,"repeat full ID stability",L(rows));status_change(o,"same-title update first only",rows,0,"done");views(o,"after local update",rows)
    rows.append(R(bind_create(o,ids,"尾"),"尾"));views(o,"append preserves prior IDs",rows);eq(o.s["boundIds"],ids,o.s["id"]);o.finish()
    invalid=[("", "ValueError"),(" \t\r\n ","ValueError"),(None,"TypeError"),(7,"TypeError"),(True,"TypeError"),(b"text","TypeError"),([],"TypeError"),({},"TypeError")]
    for n,(val,err) in enumerate(invalid):
        o=get(f"SW-02-{n}","SW-02",["02"],{"title":pack(val),"expectedError":err})
        ids,rows=fixture(o);views(o,"before rejected create",rows);o.error("create rejected",err);views(o,"after rejected create",rows)
        rows.append(R(bind_create(o,ids,"有效"),"有效"));views(o,"recovery create",rows);o.finish()
    for src in STATES:
        for dst in STATES:
            o=get(f"SW-03-{src}-{dst}","SW-03",["03","01"],{"source":src,"target":dst})
            ids,rows=fixture(o);status_change(o,"prepare source state",rows,0,src);views(o,"source state",rows);status_change(o,"transition",rows,0,dst);views(o,"target state",rows);o.finish()
    bad=[("a","blocked","ValueError"),("a","","ValueError"),("a","DONE","ValueError"),("a",None,"TypeError"),("a",7,"TypeError"),("a",True,"TypeError"),("a",[],"TypeError"),(None,"done","TypeError"),(7,"done","TypeError"),([],"done","TypeError"),(None,"blocked","TypeError"),("m",7,"TypeError"),("m","blocked","ValueError"),("m","todo","KeyError"),("m","doing","KeyError"),("m","done","KeyError"),("","done","KeyError")]
    for n,(token,state,err) in enumerate(bad):
        o=get(f"SW-04-{n}","SW-04",["04","05"],{"recordToken":token,"status":state,"expectedError":err})
        ids,rows=fixture(o);missing="__qa_missing__"
        while missing in ids:missing+="_"
        rid=ids[0] if token=="a" else missing if token=="m" else token
        eq(o.s["actualParameters"],{"record_id":rid,"status":state},o.s["id"])
        views(o,"before invalid update",rows);o.error("invalid update",err);views(o,"after invalid update",rows);status_change(o,"valid update recovery",rows,0,"done");views(o,"update recovery",rows);o.finish()
    selectors=["omitted",None,*STATES]
    for n,sel in enumerate(selectors):
        o=get(f"SW-05-{n}","SW-05",["06"],{"selector":sel});ids,rows=fixture(o,True)
        selected=rows if sel in ("omitted",None) else [x for x in rows if x["status"]==sel]
        list_result(o,"selected mixed result",L(selected,get_counts(rows)));views(o,"mixed after filter",rows);o.finish()
    badfilter=[("","ValueError"),("blocked","ValueError"),("DONE","ValueError"),(0,"TypeError"),(False,"TypeError"),([],"TypeError"),({},"TypeError"),(b"todo","TypeError")]
    for n,(val,err) in enumerate(badfilter):
        o=get(f"SW-06-invalid-{n}","SW-06",["06","07"],{"selector":pack(val),"expectedError":err});ids,rows=fixture(o,True)
        views(o,"before invalid filter",rows);o.error("invalid filter",err);views(o,"after invalid filter",rows);o.finish()
    for n,sel in enumerate(selectors):
        o=get(f"SW-06-empty-{n}","SW-06",["07"],{"selector":sel,"empty":True});list_result(o,"empty selected result",L([]));o.finish()
    for state in STATES:
        o=get(f"SW-06-nonempty-{state}","SW-06",["07"],{"selector":state});ids,rows=fixture(o)
        list_result(o,"nonempty selection",L(rows if state=="todo" else [],(2,0,0)));views(o,"no-match does not empty store",rows);o.finish()
    mapping=["01","03","06"]
    def snap(name):return get("SW-07-"+name,"SW-07",mapping,{"scenario":name,"callerMutation":True})
    o=snap("create");ids=[];rows=[R(bind_create(o,ids,"同名"),"同名") for _ in range(2)]
    o.expect("caller mutated create snapshot",{"id":"changed","title":"changed","status":"done","extra":"injected"});views(o,"after create snapshot mutation",rows);o.finish()
    o=snap("update");ids,rows=fixture(o);status_change(o,"update snapshot",rows,0,"done");views(o,"after update snapshot mutation",rows);o.finish()
    o=snap("list");ids,rows=fixture(o,True);mut=L(rows);list_result(o,"list snapshot",mut)
    mut["items"][0]=R("changed","changed","todo");observations=[("record fields",copy.deepcopy(mut))]
    mut["items"].append(R("fake","fake","todo"));observations.append(("append fake",copy.deepcopy(mut)))
    mut["items"].reverse();observations.append(("reverse",copy.deepcopy(mut)))
    mut["items"].clear();observations.append(("clear",copy.deepcopy(mut)))
    mut.update(count=999,extra=True);mut["counts"]={s:999 for s in STATES};observations.append(("count/counts/keys",copy.deepcopy(mut)))
    eq(o.s["snapshotMutations"],[{"name":n,"actualCallerSnapshot":x} for n,x in observations],o.s["id"])
    for label,_ in observations:views(o,"after "+label,rows)
    o.finish()
    o=snap("filter");ids,rows=fixture(o,True);list_result(o,"filtered snapshot",L([rows[0],rows[3]],get_counts(rows)));views(o,"after filtered record mutation",rows);o.finish()
    o=snap("isolation");ids,rows=fixture(o,True);list_result(o,"second store empty",L([]));ids2=[];rows2=[R(bind_create(o,ids2,"隔离"),"隔离")]
    status_change(o,"second store doing",rows2,0,"doing");views(o,"second store",rows2);views(o,"first store unchanged by second",rows);status_change(o,"first store changes",rows,0,"todo");views(o,"first changed",rows);views(o,"second unchanged by first",rows2);o.finish()
    assert expected_ids==[s["id"] for s in data["subcases"]] and len(expected_ids)==len(by)==61
    return 61
O="旧稿：不可丢失\nold-TAIL-0123456789"
U="  中文 café e\u0301 Ελληνικά العربية 日本語 🙂\r\n末行\t "
SENT_NAMES=sorted(["keep.txt",".draft.txt.qa-other.tmp"])
def ar_disk(text):
    if text is None:return {"exists":False,"hex":None,"bytes":0,"sha256":None}
    b=text.encode("utf-8","surrogatepass")
    return {"exists":True,"hex":b.hex(),"bytes":len(b),"sha256":hashlib.sha256(b).hexdigest()}
def ar_names(text):return sorted(SENT_NAMES+(["draft.txt"] if text is not None else []))
def ar_guard(o):
    o.expect("ordinary sentinel",ar_disk("QA-KEEP"))
    o.expect("same-prefix non-attempt sentinel",ar_disk("QA-SAME-PREFIX"))
def ar_view(o,label,text):
    o.returns(label+" read first",text);o.returns(label+" read second str path",text);o.expect(label+" exact disk",ar_disk(text));ar_guard(o);o.expect(label+" directory / no attempt temps",ar_names(text))
def ar_save(o,label,text):
    o.returns(label+" save returns None",None);ar_view(o,label,text)
def ar_cross(o,text,data,run):
    fresh=o.s["freshProcessRead"];scratch=Path(o.s["scratchPath"])
    eq(fresh["argv"],[run["pythonExecutable"],"-B",run["argv"][2],"--read",str(scratch/"draft.txt")],o.s["id"]);assert fresh["cwd"]==run["cwd"] and fresh["returncode"]==0 and fresh["stderr"]==""
    child=json.loads(fresh["stdout"])
    eq(child,{"returned":text,"codeIdentity":data["codeIdentityBefore"],"actualCodeImport":data["actualCodeImport"]},o.s["id"])
    o.expect("fresh process rc",0);o.expect("fresh process stderr",pack(b""));o.expect("fresh process actual module identity",data["codeIdentityBefore"]);o.expect("fresh process exact read",text)
def ar_setup(o,old):
    if old:ar_save(o,"old public API setup",O)
    else:ar_view(o,"missing setup",None)
def ar_finish(o,text,q):
    eq(o.s["directoryBeforeQATeardown"],ar_names(text),o.s["id"]);eq(o.s["unexpectedFilesPreserved"],[],o.s["id"])
    o.expect("no unexpected scratch files",[]);o.expect("own scratch removed after observations",False);o.finish()
    assert not q.exists()
def ar_verify(data,run):
    by={s["id"]:s for s in data["subcases"]};ids=[];scratch=[];fresh_count=0;fault_count=0;output=Path(run["cwd"])
    def get(sid,ref,criteria,inputs):
        ids.append(sid);s=by[sid];eq(s["planRef"],ref,sid);eq(s["criterionIds"],["E-AR-"+m for m in criteria],sid);eq(s["inputs"],inputs,sid)
        q=Path(s["scratchPath"]);assert q.parent==output and q.name.startswith("qa-case-") and str(q)==s["scratchPath"] and q not in scratch
        scratch.append(q);return Oracle(s),q
    o,q=get("AR-01","AR_TESTPLAN_A1-v1#AR-01",["01"],{"initial":"N"})
    ar_view(o,"initial missing",None);o.expect("reading missing keeps directory",ar_names(None));eq(o.s["attemptTempPaths"],[],o.s["id"]);ar_finish(o,None,q)
    rt=[("empty","","str"),("U",U,"str"),("whitespace"," \t\r\n ","str"),("CR-LF-NUL-BOM-combining","\r\nLF\nCR\rNUL\x00BOM\ufeffe\u0301","str"),("isolated-surrogates","\ud800X\udfff","str"),("str-subclass","子类\r\n","OrdinaryStr")]
    for n,(label,txt,typ) in enumerate(rt):
        o,q=get(f"AR-02-{n}","AR_TESTPLAN_A1-v1#AR-02 + AR_DESIGN_A1-v1#E-AR-02",["02"],{"label":label,"content":txt,"contentType":typ})
        ar_view(o,"pre-save missing",None);ar_save(o,"roundtrip",txt);ar_cross(o,txt,data,run);fresh_count+=1;eq(o.s["attemptTempPaths"],[],o.s["id"]);ar_finish(o,txt,q)
    for n,txt in enumerate(["新\n短",""]):
        o,q=get(f"AR-03-{n}","AR_TESTPLAN_A1-v1#AR-03",["03","02"],{"old":O,"new":txt})
        ar_save(o,"old public API setup",O);eq(o.s["oldDisk"],ar_disk(O),o.s["id"]);ar_save(o,"complete replacement",txt);ar_save(o,"repeat same successful replacement",txt);ar_cross(o,txt,data,run);fresh_count+=1;eq(o.s["attemptTempPaths"],[],o.s["id"]);ar_finish(o,txt,q)
    invalid=[None,7,True,b"text",[],{}]
    for old in (False,True):
        for n,val in enumerate(invalid):
            o,q=get(f"AR-04-content-{int(old)}-{n}","AR_TESTPLAN_A1-v1#AR-04",["04"],{"oldExists":old,"content":pack(val),"contentType":type(val).__name__})
            text=O if old else None;ar_setup(o,old);o.error("reject non-string content","TypeError");ar_view(o,"after content refusal",text)
            o.expect("target before/after unchanged",ar_disk(text));o.expect("directory unchanged",ar_names(text));ar_save(o,"recovery after content refusal","恢复");eq(o.s["attemptTempPaths"],[],o.s["id"]);ar_finish(o,"恢复",q)
    for old in (False,True):
        for n,token in enumerate(invalid+["pure-path"]):
            for operation in ("read","save"):
                o,q=get(f"AR-04-path-{int(old)}-{n}-{operation}","AR_TESTPLAN_A1-v1#AR-04 + AR_DESIGN_A1-v1#public API",["04"],{"oldExists":old,"pathToken":pack(token),"operation":operation})
                actual_param={"pythonType":"PurePosixPath","path":str(q/"draft.txt")} if token=="pure-path" else pack(token)
                eq(o.s["actualPathParameter"],actual_param,o.s["id"])
                text=O if old else None;ar_setup(o,old);o.error("reject bad path "+operation,"TypeError");ar_view(o,"after path refusal",text)
                o.expect("target invariant",ar_disk(text));o.expect("directory invariant",ar_names(text));ar_save(o,"recovery after path refusal","恢复");eq(o.s["attemptTempPaths"],[],o.s["id"]);ar_finish(o,"恢复",q)
    for old in (False,True):
        for stage in ("pre-write","partial-write","pre-commit"):
            text=O if old else None
            o,q=get(f"AR-05-{int(old)}-{stage}","AR_TESTPLAN_A1-v1#AR-05 + AR_DESIGN_A1-v1#QA seams",["05","03"],{"oldExists":old,"old":text,"new":U,"faultStage":stage})
            ar_setup(o,old)
            temps=o.s["attemptTempPaths"];assert len(temps)==1;temp=Path(temps[0])
            assert temp.parent==q and temp.name.startswith(".draft.txt.") and temp.name.endswith(".tmp") and temp.name not in SENT_NAMES and not temp.exists()
            observed=[]
            def seam(phase,temp_text):
                observed.append({"phase":phase,"tempPath":str(temp),"tempDisk":ar_disk(temp_text),"targetDisk":ar_disk(text),"directory":sorted(ar_names(text)+[temp.name])})
                o.expect(phase+" temp only in own case",str(q));o.expect(phase+" target at seam unchanged",ar_disk(text));ar_guard(o)
            o.expect("write seam actual payload",pack(U.encode("utf-8","surrogatepass")));seam("write entry","");o.expect("new temp at write entry is empty",ar_disk(""))
            if stage=="partial-write":
                o.expect("partial byte count",2);seam("partial flush","AS");o.expect("partial bytes visible",ar_disk("AS"))
            if stage=="pre-commit":
                seam("pre-commit",U);o.expect("commit target",str(q/"draft.txt"));o.expect("commit sees full new temp",ar_disk(U))
            eq(o.s["seamObservations"],observed,o.s["id"])
            o.error("ordinary failure reported","OSError");o.expect("same injected OSError propagated",True);o.expect("write seam hit once",1);o.expect("commit count before replacement",int(stage=="pre-commit"))
            o.expect("write patch restored",True);o.expect("commit patch restored",True);o.expect("exactly one this-attempt path",1);o.expect("this-attempt temp absent before QA teardown",[False])
            o.expect("after failure target bytes/SHA invariant",ar_disk(text));o.expect("after failure directory baseline",ar_names(text));ar_view(o,"after ordinary failure",text);ar_save(o,"normal save after patches restored","恢复后新稿");ar_finish(o,"恢复后新稿",q);fault_count+=1
    assert ids==[s["id"] for s in data["subcases"]] and len(ids)==len(scratch)==len(by)==55
    assert fresh_count==8 and fault_count==6
    eq(data["scratchCleanup"],[{"path":str(q),"removed":True,"unexpectedFilesPreserved":[]} for q in scratch],"AR exact scratch identities")
    assert data["allOwnScratchRemoved"] is True and run["scratchCleanup"]==data["scratchCleanup"]
    return 55,fresh_count,fault_count

def run(sw_raw,ar_raw,ar_run):
    sw=json.loads(Path(sw_raw).read_text());ar=json.loads(Path(ar_raw).read_text());ar_meta=json.loads(Path(ar_run).read_text())
    nsw=sw_verify(sw);nar,nfresh,nfault=ar_verify(ar,ar_meta)
    sw_checks=sum(len(s["checks"]) for s in sw["subcases"]);ar_checks=sum(len(s["checks"]) for s in ar["subcases"])
    assert (sw_checks,ar_checks)==(1925,1406)
    return {"SW":{"distinctSubcases":nsw,"rawChecksIndependentlyReconstructed":sw_checks},"AR":{"distinctSubcases":nar,"rawChecksIndependentlyReconstructed":ar_checks,"freshProcessReadCount":nfresh,"ordinaryFaultCount":nfault},"didNotExecuteDeliveredModulesOrQaRunners":True}
if __name__=="__main__":print(json.dumps(run(*sys.argv[1:]),ensure_ascii=True))
