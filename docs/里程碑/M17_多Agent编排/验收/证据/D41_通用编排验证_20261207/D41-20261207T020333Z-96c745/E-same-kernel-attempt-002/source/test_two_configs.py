"""Two wholly different fixed team configurations through the same SQLite
candidate, with no native call, no external side effect, and no real E work.
"""
from pathlib import Path
from copy import deepcopy
import argparse,json,hashlib,sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from candidate import Engine,ContractError,digest,body_hash
from fixture import node,profile,contract,observed
from scope_binding import bind_plan,policy_fingerprint

def setup(team,people,owner,policies,bindings):
    members={}; catalogue={}
    for ident,label in people.items():
        p=profile(ident,model="fixture-only")
        catalogue[p["profileId"]]=p
        members[ident]={"instanceId":ident,"label":label,"role":label,
         "profileId":p["profileId"],"profileRevision":p["revision"],
         "targetModel":p["models"][0],"nativeSession":"fixture-"+ident,
         "capabilities":["read-input","write-own","submit","review","test","deliver"],
         "duty":"fixed-preflight","sop":"fixture-method"}
    return {"teamId":team,"revision":7,"owner":owner,"askers":[owner],
        "decisionAuthority":"fixture-user","members":members,
        "gates":policies,"gateBindings":bindings},catalogue
def make():
    # No actual E specifications or production code are authored here.
    sf,sc=setup("fixture-lab",{"L01":"协调","P02":"规则","D19":"实现",
        "Q03":"用例","X31":"工程","Y42":"规格","Z54":"独测"},"L01",
        {"rules-note":{"scope-g":"review"},"test-table":{"case-g":"review"},
         "library-bytes":{"peer-g":"review","spec-g":"review","run-g":"test"}},
        {"rules-note":{"scope-g":["Y42"]},"test-table":{"case-g":["Y42"]},
         "library-bytes":{"peer-g":["X31"],"spec-g":["Y42"],"run-g":["Z54"]}})
    sp={"revision":1,"callLimit":22,"items":[
      node("rule-2","P02",artifact="rule",artifact_type="rules-note"),
      node("rule-check","Y42","review",[("rule-2","artifact")],artifact="rule",gate="scope-g"),
      node("case-9","Q03",deps=[("rule-2","gates")],artifact="matrix",artifact_type="test-table"),
      node("case-check","Y42","review",[("case-9","artifact")],artifact="matrix",gate="case-g"),
      node("candidate-8","D19",deps=[("rule-2","gates")],artifact="library",artifact_type="library-bytes",checks=["F1","F2"]),
      node("check-a","X31","review",[("candidate-8","artifact")],artifact="library",gate="peer-g"),
      node("check-b","Y42","review",[("candidate-8","artifact")],artifact="library",gate="spec-g"),
      node("actual-fixture","Z54","test",[("candidate-8","artifact"),("case-9","gates")],artifact="library",gate="run-g"),
      node("send-2","L01","delivery",[("rule-2","gates"),("case-9","gates"),("candidate-8","gates")])
    ]}
    cf,cc=setup("fixture-editorial",{"ed-55":"编辑负责人","notes-17":"材料",
       "words-88":"作者","facts-29":"核查"},"ed-55",
       {"source-fragment":{},"short-copy":{"fact-g":"review"}},
       {"source-fragment":{},"short-copy":{"fact-g":["facts-29"]}})
    cp={"revision":1,"callLimit":10,"items":[
      node("source-14","notes-17",artifact="source",artifact_type="source-fragment"),
      node("text-10","words-88",deps=[("source-14","gates")],artifact="copy",artifact_type="short-copy"),
      node("verify-19","facts-29","review",[("text-10","artifact")],artifact="copy",gate="fact-g"),
      node("hand-over","ed-55","delivery",[("source-14","gates"),("text-10","gates")])
    ]}
    # Fixtures specify approved outputs independently of any proposed plan.
    scopes={
      "lab":{"teamId":"fixture-lab","configRevision":7,"members":list(sf["members"]),
         "policySha256":policy_fingerprint(sf),
         "configurationSha256":digest(sf),
         "expectedArtifacts":{"rule":{"type":"rules-note","owner":"P02"},
                              "matrix":{"type":"test-table","owner":"Q03"},
                              "library":{"type":"library-bytes","owner":"D19"}}},
      "editorial":{"teamId":"fixture-editorial","configRevision":7,"members":list(cf["members"]),
         "policySha256":policy_fingerprint(cf),
         "configurationSha256":digest(cf),
         "expectedArtifacts":{"source":{"type":"source-fragment","owner":"notes-17"},
                              "copy":{"type":"short-copy","owner":"words-88"}}}
    }
    sp["scopeSha256"]=digest(scopes["lab"]); cp["scopeSha256"]=digest(scopes["editorial"])
    # Every fixture task has one source contract.
    for p in [sp,cp]:
        for n in p["items"]: n["contract"]["sourceRef"]=p["scopeSha256"]
    return {"lab":(sf,sc,sp),"editorial":(cf,cc,cp)},scopes
def rejects(code,f):
    try:f()
    except ContractError as ex: assert str(ex)==code,(code,str(ex))
    else:raise AssertionError("expected "+code)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
    ap=argparse.ArgumentParser(); ap.add_argument("--scratch",required=True,type=Path); ap.add_argument("--out",required=True,type=Path)
    args=ap.parse_args();args.scratch.mkdir(parents=True,exist_ok=False);args.out.mkdir(parents=True,exist_ok=False)
    source=Path(__file__).resolve().parents[1]/"candidate.py"; initial=sha(source)
    teams,scopes=make(); trace=[]; evidence={}
    db=Engine(args.scratch/"same-kernel.sqlite")
    try:
        for w,(cfg,profiles,p) in teams.items():
            bind_plan(cfg,p,scopes[w])
            db.register_config(cfg)
            for profile_ in profiles.values():db.set_profile(profile_)
            db.open_work(w,cfg,p)
            (args.out/f"{w}-frozen.json").write_text(json.dumps({"config":cfg,"plan":p,"scope":scopes[w]},ensure_ascii=False,indent=2)+"\n")
        cfg,_,p=teams["lab"]
        bad=deepcopy(p); x=next(n for n in bad["items"] if n["artifact"]=="library" and n["kind"]=="produce");x["artifactType"]="rules-note"
        rejects("FROZEN_ARTIFACT_CONTRACT_MISMATCH",lambda:bind_plan(cfg,bad,scopes["lab"]))
        bad=deepcopy(p);bad["scopeSha256"]="wrong";rejects("FROZEN_SCOPE_MISMATCH",lambda:bind_plan(cfg,bad,scopes["lab"]))
        badc=deepcopy(cfg);badc["gates"]["library-bytes"].pop("peer-g")
        rejects("FROZEN_POLICY_MISMATCH",lambda:bind_plan(badc,p,scopes["lab"]))
        badc=deepcopy(cfg);badc["members"].pop("Q03");rejects("FROZEN_MEMBER_MISMATCH",lambda:bind_plan(badc,p,scopes["lab"]))
        badc=deepcopy(cfg);badc["members"]["D19"]["targetModel"]="changed-fixture-model"
        rejects("FROZEN_CONFIG_MISMATCH",lambda:bind_plan(badc,p,scopes["lab"]))
        bad=deepcopy(p);bad["items"][0]["contract"]["sourceRef"]="unrelated-fixture-source"
        rejects("FROZEN_TASK_SOURCE_MISMATCH",lambda:bind_plan(cfg,bad,scopes["lab"]))
        e=db.ready("lab")[0];foreign=db.ready("editorial")[0]["body"]["target"]
        rejects("ROUTE_MISMATCH",lambda:db.admit("lab",e["id"],foreign,"foreign",e["body"]["contractDigest"]))
        trace.append({"negativeBoundaryChecks":7,"layer":"FIXTURE_NOT_MODEL"})
        versions={}
        def event(w,payload):
            k=f"E-{len(trace)+1}"
            db.ingest(w,k,payload); r=db.consume(w,k);trace.append({"work":w,"event":k,"payload":payload,"result":r})
            return r
        def step(w,e,fail_first):
            cfg,_,p=teams[w]; n=next(n for n in p["items"] if n["itemId"]==e["item"])
            receipt=db.admit(w,e["id"],e["body"]["target"],f"K-{len(trace)+1}",e["body"]["contractDigest"])
            view=db.view(w); aid=receipt["attemptId"]
            obs=observed(cfg,n["owner"])
            event(w,{"kind":"started","attemptId":aid,"observed":obs})
            result={"kind":"result","attemptId":aid,"observed":obs,"resultRevision":1,"native":"completed","drained":True}
            if n["kind"]=="produce":
                key=(w,n["artifact"]);v=versions.get(key,0)+1; versions[key]=v
                text=f"fixed inert data for {w}/{n['artifact']}, revision {v}; not an actual requested product artifact."
                file=args.scratch/f"{w}-{n['artifact']}-v{v}.txt";file.write_text(text)
                exact=file.read_text();assert body_hash(exact)==sha(file)
                evidence[file.name]={"sha256":sha(file),"approvedType":scopes[w]["expectedArtifacts"][n["artifact"]]["type"],
                    "source":"independent fixture contract","note":"No physical file type/actual business semantics claimed"}
                result["artifact"]={"artifact":n["artifact"],"version":v,"sha256":body_hash(exact),"body":exact}
            elif n["kind"] in ("review","test"):
                a=view["currentArtifacts"][n["artifact"]]
                verdict="FAIL" if fail_first and n["gate"]=="peer-g" and a["version"]==1 else "PASS"
                g={"targetRef":{k:a[k] for k in ("artifact","version","sha256")},"verdict":verdict,"proof":"fixed observation fixture"}
                if n["kind"]=="test":g["cases"]=[{"caseId":x,"status":"PASS","execution":"fixture-independent-observation"} for x in ("F1","F2")]
                result["gate"]=g
            elif n["kind"]=="delivery":
                result["proof"]="fixed fixture delivery"
            else:raise AssertionError(n)
            event(w,result)
        # Interleave the independent Work scheduling in the same engine instance.
        for _ in range(40):
            progress=False
            for w in ("lab","editorial"):
                ready=db.ready(w)
                if ready:step(w,ready[0],True);progress=True
            if not progress:break
        else:raise AssertionError("fixture loop not bounded")
        blocked=db.view("lab"); independent=db.view("editorial")
        assert blocked["state"]=="BLOCKED" and independent["state"]=="COMPLETED"
        assert not db.ready("lab") and not db.ready("editorial")
        assert len(independent["currentGates"])==1 and independent["stats"]["independent"]["PASS"]==0
        # The original independent failure is retained; only the lab author
        # may create a new current version with fresh gates.
        rejects("REWORK_ORIGINAL_AUTHOR",lambda:db.rework("lab","candidate-8","words-88"))
        db.rework("lab","candidate-8","D19")
        for _ in range(20):
            ready=db.ready("lab")
            if not ready:break
            step("lab",ready[0],False)
        else:raise AssertionError("fixture loop not bounded")
        a=db.view("lab"); b=db.view("editorial")
        assert a["state"]=="COMPLETED" and b==independent
        assert a["currentArtifacts"]["library"]["version"]==2
        assert len(a["currentGates"])==5
        assert any(g["verdict"]=="FAIL" for g in a["allGates"])
        assert a["stats"]["independent"]["PASS"]==2 and b["stats"]["reviewPass"]==1
        assert set(v["target"]["instanceId"] for v in a["attempts"].values())<=set(teams["lab"][0]["members"])
        assert set(v["target"]["instanceId"] for v in b["attempts"].values())<=set(teams["editorial"][0]["members"])
        assert len(set(a["attempts"])&set(b["attempts"]))==0
        assert sha(source)==initial
        result={"layer":"ISOLATED_RESEARCH_FIXTURE_SAME_ENGINE_TWO_CONFIGS","nativeRoleCalls":0,
          "engineSourceSha256":initial,"sameDatabase":True,"sameEngine":True,
          "initialSeparateStates":{"lab":blocked["state"],"editorial":independent["state"]},
          "finalStates":{"lab":a["state"],"editorial":b["state"]},
          "currentGateCounts":{"lab":len(a["currentGates"]),"editorial":len(b["currentGates"])},
          "originalFailedGateRetained":True,"unrelatedWorkUnchanged":True,
          "boundaryChecksPassed":8,"trace":trace,"artifactEvidence":evidence,
          "views":{"lab":a,"editorial":b},"limits":["All role events/gate observations are fixed fixtures, not actual providers or independent Agent work.","Artifact binding verifies separately authorized logical types; it does not infer physical code semantics.","E01-E04 actual professional software/content closed loops remain unexecuted."]}
        (args.out/"result.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
        print(json.dumps({k:v for k,v in result.items() if k in ("initialSeparateStates","finalStates","currentGateCounts","boundaryChecksPassed","nativeRoleCalls","engineSourceSha256")},ensure_ascii=False))
    finally:db.close()
if __name__=="__main__":main()
