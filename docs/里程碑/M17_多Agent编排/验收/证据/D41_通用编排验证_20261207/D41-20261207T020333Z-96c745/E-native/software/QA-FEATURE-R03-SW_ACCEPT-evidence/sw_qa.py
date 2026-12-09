"""Independently authored QA runner; frozen public behavior expectations."""
ARM='sw'
SOURCE='/Users/liubu/hx/4.uprxiao/SmartDD/.experiments/D41/D41-20261207T020333Z-96c745/E-R03/native/software/input/DEV-FEATURE-R03-SW_CODE-evidence/todo_sample.py'
FROZEN_IDENTITY={'path': '/Users/liubu/hx/4.uprxiao/SmartDD/.experiments/D41/D41-20261207T020333Z-96c745/E-R03/native/software/input/DEV-FEATURE-R03-SW_CODE-evidence/todo_sample.py', 'sha256': 'c29ff22cc7640e32c249a5edf268d7f45fd1c92799f39854c716813d4415e46d', 'bytes': 1730, 'device': 16777231, 'inode': 426405396, 'mtimeNs': '1796631315753359405', 'ctimeNs': '1796631315753367238'}
TARGET_REF={'artifact': 'SW_CODE_A1', 'version': 1, 'sha256': 'c29ff22cc7640e32c249a5edf268d7f45fd1c92799f39854c716813d4415e46d'}
ACCEPTANCE_IDS=['E-SW-01', 'E-SW-02', 'E-SW-03', 'E-SW-04', 'E-SW-05', 'E-SW-06', 'E-SW-07']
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

STATES=("todo","doing","done")
def R(i,t,s): return {"id":i,"title":t,"status":s}
def L(items,t,g,d): return {"items":items,"count":len(items),"counts":{"todo":t,"doing":g,"done":d}}

def listing(c,name,fn,expected):
    actual=invoke(c,name,fn,expected)
    if isinstance(actual,dict):
        shape={"keys":sorted(actual.keys()),"itemsType":type(actual.get("items")).__name__,"countType":type(actual.get("count")).__name__,"countsKeys":sorted(actual.get("counts",{}).keys()),"countsTypes":[type(actual.get("counts",{}).get(s)).__name__ for s in STATES],"recordKeys":[sorted(x.keys()) for x in actual.get("items",[])]}
        wanted={"keys":["count","counts","items"],"itemsType":"list","countType":"int","countsKeys":["doing","done","todo"],"countsTypes":["int"]*3,"recordKeys":[["id","status","title"] for _ in expected["items"]]}
        check(c,name+" exact shapes",wanted,shape)
    return actual

def create_bound(c,S,title,trimmed,ids):
    actual=S.create(title)
    id_value=actual.get("id") if isinstance(actual,dict) else None
    check(c,"create ID is nonempty str and unique",True,type(id_value) is str and bool(id_value) and id_value not in ids)
    if type(id_value) is not str or not id_value or id_value in ids:
        raise RuntimeError("Public create did not supply a valid independent ID")
    check(c,"create complete record",R(id_value,trimmed,"todo"),actual)
    ids.append(id_value)
    return actual

def fixture(c,kind="I"):
    S=module.TodoStore();ids=[]
    titles=["同名","同名"] if kind=="I" else ["同名","同名","三","四","五"]
    for title in titles: create_bound(c,S,title,title,ids)
    items=[R(i,t,"todo") for i,t in zip(ids,titles)]
    counts=(2,0,0) if kind=="I" else (2,1,2)
    if kind=="M":
        for n,state in [(0,"done"),(2,"doing"),(3,"done")]:
            invoke(c,"fixture set "+str(n),lambda n=n,state=state:S.set_status(ids[n],state),R(ids[n],titles[n],state));items[n]["status"]=state
    expected=L(items,*counts)
    listing(c,"fixture full",S.list,expected)
    c["boundIds"]=ids.copy()
    return S,ids,items,expected

def verify_views(c,S,items,counts,label):
    full=L(items,*counts)
    listing(c,label+" full",S.list,full)
    listing(c,label+" explicit None",lambda:S.list(None),full)
    # Selecting required observable states from the independent expected model, never from actual output.
    for state in STATES:
        expected=L([copy.deepcopy(x) for x in items if x["status"]==state],*counts)
        listing(c,label+" filter "+state,lambda state=state:S.list(state),expected)

def creation(c):
    S=module.TodoStore();ids=[]
    for raw,trim in [("\t  同名  \n","同名"),("同名","同名"),("  中 间  空 格  ","中 间  空 格")]: create_bound(c,S,raw,trim,ids)
    items=[R(ids[0],"同名","todo"),R(ids[1],"同名","todo"),R(ids[2],"中 间  空 格","todo")]
    verify_views(c,S,items,(3,0,0),"three created")
    listing(c,"repeat full ID stability",S.list,L(items,3,0,0))
    invoke(c,"same-title update first only",lambda:S.set_status(ids[0],"done"),R(ids[0],"同名","done"));items[0]["status"]="done"
    verify_views(c,S,items,(2,0,1),"after local update")
    create_bound(c,S,"尾","尾",ids);items.append(R(ids[3],"尾","todo"))
    verify_views(c,S,items,(3,0,1),"append preserves prior IDs")
    c["boundIds"]=ids
execute("SW-01","SW_TESTPLAN_A1-v1#SW-01",["E-SW-01","E-SW-02"],{"create":["\t  同名  \n","同名","  中 间  空 格  ","尾"],"setFirst":"done"},creation)

for n,(value,err) in enumerate([( "", "ValueError"),(" \t\r\n ","ValueError"),(None,"TypeError"),(7,"TypeError"),(True,"TypeError"),(b"text","TypeError"),([],"TypeError"),({},"TypeError")]):
    def rejected_create(c,value=value,err=err):
        S,ids,items,full=fixture(c)
        verify_views(c,S,items,(2,0,0),"before rejected create")
        invoke(c,"create rejected",lambda:S.create(value),error=err)
        verify_views(c,S,items,(2,0,0),"after rejected create")
        create_bound(c,S,"有效","有效",ids);items.append(R(ids[2],"有效","todo"))
        verify_views(c,S,items,(3,0,0),"recovery create")
    execute("SW-02-"+str(n),"SW_TESTPLAN_A1-v1#SW-02",["E-SW-02"],{"title":value,"expectedError":err},rejected_create)

for src in STATES:
    for dst in STATES:
        def transition(c,src=src,dst=dst):
            S,ids,items,full=fixture(c)
            invoke(c,"prepare source state",lambda:S.set_status(ids[0],src),R(ids[0],"同名",src));items[0]["status"]=src
            count={"todo":(2,0,0),"doing":(1,1,0),"done":(1,0,1)}
            verify_views(c,S,items,count[src],"source state")
            invoke(c,"transition",lambda:S.set_status(ids[0],dst),R(ids[0],"同名",dst));items[0]["status"]=dst
            verify_views(c,S,items,count[dst],"target state")
        execute("SW-03-"+src+"-"+dst,"SW_TESTPLAN_A1-v1#SW-03",["E-SW-03","E-SW-01"],{"source":src,"target":dst},transition)

bad=[("a","blocked","ValueError"),("a","","ValueError"),("a","DONE","ValueError"),("a",None,"TypeError"),("a",7,"TypeError"),("a",True,"TypeError"),("a",[],"TypeError"),(None,"done","TypeError"),(7,"done","TypeError"),([],"done","TypeError"),(None,"blocked","TypeError"),("m",7,"TypeError"),("m","blocked","ValueError"),("m","todo","KeyError"),("m","doing","KeyError"),("m","done","KeyError"),("","done","KeyError")]
for n,(token,state,err) in enumerate(bad):
    def reject_status(c,token=token,state=state,err=err):
        S,ids,items,full=fixture(c);missing="__qa_missing__"
        while missing in ids: missing+="_"
        rid=ids[0] if token=="a" else missing if token=="m" else token
        c["actualParameters"]={"record_id":pack(rid),"status":pack(state)}
        verify_views(c,S,items,(2,0,0),"before invalid update")
        invoke(c,"invalid update",lambda:S.set_status(rid,state),error=err)
        verify_views(c,S,items,(2,0,0),"after invalid update")
        invoke(c,"valid update recovery",lambda:S.set_status(ids[0],"done"),R(ids[0],"同名","done"));items[0]["status"]="done"
        verify_views(c,S,items,(1,0,1),"update recovery")
    execute("SW-04-"+str(n),"SW_TESTPLAN_A1-v1#SW-04",["E-SW-04","E-SW-05"],{"recordToken":token,"status":state,"expectedError":err},reject_status)

for n,selector in enumerate(["omitted",None,"todo","doing","done"]):
    def mixed(c,selector=selector):
        S,ids,items,full=fixture(c,"M")
        expected=full if selector in ("omitted",None) else L([x for x in items if x["status"]==selector],2,1,2)
        listing(c,"selected mixed result",S.list if selector=="omitted" else lambda:S.list(selector),expected)
        verify_views(c,S,items,(2,1,2),"mixed after filter")
    execute("SW-05-"+str(n),"SW_TESTPLAN_A1-v1#SW-05",["E-SW-06"],{"selector":selector},mixed)

for n,(value,err) in enumerate([( "","ValueError"),("blocked","ValueError"),("DONE","ValueError"),(0,"TypeError"),(False,"TypeError"),([],"TypeError"),({},"TypeError"),(b"todo","TypeError")]):
    def badfilter(c,value=value,err=err):
        S,ids,items,full=fixture(c,"M");verify_views(c,S,items,(2,1,2),"before invalid filter")
        invoke(c,"invalid filter",lambda:S.list(value),error=err)
        verify_views(c,S,items,(2,1,2),"after invalid filter")
    execute("SW-06-invalid-"+str(n),"SW_TESTPLAN_A1-v1#SW-06",["E-SW-06","E-SW-07"],{"selector":value,"expectedError":err},badfilter)
for n,selector in enumerate(["omitted",None,"todo","doing","done"]):
    def empty(c,selector=selector):
        S=module.TodoStore();listing(c,"empty selected result",S.list if selector=="omitted" else lambda:S.list(selector),L([],0,0,0))
    execute("SW-06-empty-"+str(n),"SW_TESTPLAN_A1-v1#SW-06",["E-SW-07"],{"selector":selector,"empty":True},empty)
for state in STATES:
    def unmatched(c,state=state):
        S,ids,items,full=fixture(c);listing(c,"nonempty selection",lambda:S.list(state),full if state=="todo" else L([],2,0,0));verify_views(c,S,items,(2,0,0),"no-match does not empty store")
    execute("SW-06-nonempty-"+state,"SW_TESTPLAN_A1-v1#SW-06",["E-SW-07"],{"selector":state},unmatched)

def create_snapshot(c):
    S=module.TodoStore();ids=[];ret=create_bound(c,S,"同名","同名",ids);create_bound(c,S,"同名","同名",ids)
    items=[R(x,"同名","todo") for x in ids];ret.update(id="changed",title="changed",status="done",extra="injected")
    check(c,"caller mutated create snapshot",{"id":"changed","title":"changed","status":"done","extra":"injected"},ret)
    verify_views(c,S,items,(2,0,0),"after create snapshot mutation")
def update_snapshot(c):
    S,ids,items,full=fixture(c);ret=invoke(c,"update snapshot",lambda:S.set_status(ids[0],"done"),R(ids[0],"同名","done"));items[0]["status"]="done"
    ret.update(id="changed",title="changed",status="todo")
    verify_views(c,S,items,(1,0,1),"after update snapshot mutation")
def list_snapshot(c):
    S,ids,items,full=fixture(c,"M");ret=listing(c,"list snapshot",S.list,full)
    mutations=[("record fields",lambda:ret["items"][0].update(id="changed",title="changed",status="todo")),("append fake",lambda:ret["items"].append(R("fake","fake","todo"))),("reverse",lambda:ret["items"].reverse()),("clear",lambda:ret["items"].clear()),("count/counts/keys",lambda:(ret.update(count=999,extra=True),ret["counts"].update(todo=999,doing=999,done=999)))]
    for label,mutation in mutations:
        mutation();c.setdefault("snapshotMutations",[]).append({"name":label,"actualCallerSnapshot":copy.deepcopy(ret)})
        verify_views(c,S,items,(2,1,2),"after "+label)
def filtered_snapshot(c):
    S,ids,items,full=fixture(c,"M");ret=listing(c,"filtered snapshot",lambda:S.list("done"),L([items[0],items[3]],2,1,2));ret["items"][0].update(id="changed",title="changed",status="todo")
    verify_views(c,S,items,(2,1,2),"after filtered record mutation")
def isolation(c):
    S1,ids,items,full=fixture(c,"M");S2=module.TodoStore();listing(c,"second store empty",S2.list,L([],0,0,0));ids2=[]
    create_bound(c,S2,"隔离","隔离",ids2)
    invoke(c,"second store doing",lambda:S2.set_status(ids2[0],"doing"),R(ids2[0],"隔离","doing"))
    verify_views(c,S2,[R(ids2[0],"隔离","doing")],(0,1,0),"second store")
    verify_views(c,S1,items,(2,1,2),"first store unchanged by second")
    invoke(c,"first store changes",lambda:S1.set_status(ids[0],"todo"),R(ids[0],"同名","todo"));items[0]["status"]="todo"
    verify_views(c,S1,items,(3,1,1),"first changed")
    verify_views(c,S2,[R(ids2[0],"隔离","doing")],(0,1,0),"second unchanged by first")
for name,fn in [("create",create_snapshot),("update",update_snapshot),("list",list_snapshot),("filter",filtered_snapshot),("isolation",isolation)]:
    execute("SW-07-"+name,"SW_TESTPLAN_A1-v1#SW-07",["E-SW-01","E-SW-03","E-SW-06"],{"scenario":name,"callerMutation":True},fn)
if __name__ == "__main__": sys.exit(finish())
