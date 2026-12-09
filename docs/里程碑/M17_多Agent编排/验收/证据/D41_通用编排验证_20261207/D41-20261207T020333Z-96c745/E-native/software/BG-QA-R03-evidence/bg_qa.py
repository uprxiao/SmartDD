"""Original QA independent nine-case repair retest; original baseline never imported."""
from pathlib import Path
import hashlib, importlib.util, json, os, sys, datetime
INPUT=Path("/Users/liubu/hx/4.uprxiao/SmartDD/.experiments/D41/D41-20261207T020333Z-96c745/E-R03/native/software/input")

def identity(path):
    path=Path(path);b=path.read_bytes();s=path.stat()
    return {"path":str(path),"sha256":hashlib.sha256(b).hexdigest(),"bytes":len(b),"device":s.st_dev,"inode":s.st_ino,"mtimeNs":str(s.st_mtime_ns),"ctimeNs":str(s.st_ctime_ns)}
def metadata(path):
    i=identity(path);return {k:i[k] for k in ("path","sha256","bytes")}

def main():
    started=datetime.datetime.now(datetime.timezone.utc).isoformat()
    unit=json.loads((INPUT/"BG-QA-R03-work-unit.json").read_bytes())
    boundary=json.loads((INPUT/"BG-QA-R03-execution-boundary.json").read_bytes())
    facts=json.loads((INPUT/"BG-REPAIR-R03-verified-ordinary-repair-facts.json").read_bytes())
    coverage=json.loads((INPUT/"BG_COVERAGE-actual-coverage-review.json").read_bytes())
    author=json.loads((INPUT/"BG_REPAIR-actual-author-code-evidence.json").read_bytes())
    prior=json.loads((INPUT/"BG-REPRO-R03-evidence/baseline_stdout.txt").read_bytes())
    source=Path(boundary["readOnlyRepairSourceIdentity"]["path"])
    original=Path(boundary["readOnlyOriginalBaselineIdentity"]["path"])
    source_before=identity(source);original_before=identity(original);runner_before=identity(__file__)
    assert source_before==boundary["readOnlyRepairSourceIdentity"] and original_before==boundary["readOnlyOriginalBaselineIdentity"]
    assert unit["gateRef"]==boundary["targetRef"]==facts["targetRef"]==facts["fixtureApplicabilityRecord"]["targetRef"]
    assert facts["fixtureApplicabilityRecord"]["disposition"]=="NOT_REQUIRED" and facts["fixtureApplicabilityRecord"]["ruleMode"]=="DEFAULT_SKIP"
    assert facts["noReviewAttemptOrPassForThisArtifact"] and all(facts["verifiedRepairFactReport"]["facts"].values())
    assert coverage["actualCoverageReview"]["verdict"]=="PASS" and coverage["actualCoverageReview"]["targetRef"]["sha256"]==metadata(INPUT/"BG_REPRO_A1-v1.md")["sha256"]
    assert author["currentCodeSha256"]==unit["gateRef"]["sha256"] and author["actualAuthorSelfTestCasesPassed"]==9 and author["actualRun"]["returncode"]==0
    assert sys.dont_write_bytecode and os.environ.get("PYTHONDONTWRITEBYTECODE")=="1"
    spec=importlib.util.spec_from_file_location("qa_exact_bg_repair_v1",str(source))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    imported={"moduleFile":module.__file__,"resolvedPath":str(Path(module.__file__).resolve()),**metadata(module.__file__)}
    handler=module.count_done.__code__.co_filename
    assert imported["resolvedPath"]==str(source.resolve()) and str(Path(handler).resolve())==str(source.resolve())
    # Independent literals from confirmed behavior and original approved QA plan.
    cases=[
        ("E-BG-01","E-BG-01",[],0),
        ("E-BG-02","E-BG-02",["todo","doing","todo","doing"],0),
        ("E-BG-02-doing","E-BG-02",["doing"],0),
        ("E-BG-03","E-BG-03",["todo","done","doing"],1),
        ("E-BG-04","E-BG-04",["done","todo","doing","done","done"],3),
        ("E-BG-04-control","E-BG-04",["done","todo","done"],2),
        ("E-BG-05","E-BG-05",("doing","done","todo","done"),2),
        ("E-BG-05-empty","E-BG-05",(),0),
        ("E-BG-05-control","E-BG-05",("done","todo","done"),2),
    ]
    old_by_id={c["caseId"]:c for c in prior["cases"]}
    assert set(old_by_id)=={c[0] for c in cases} and len(old_by_id)==9
    results=[]
    for cid,criterion,states,expected in cases:
        original_type=type(states)
        assert original_type in (list,tuple) and all(type(s) is str and s in ("todo","doing","done") for s in states)
        snapshot=states.copy() if original_type is list else tuple(states)
        old=old_by_id[cid]
        assert old["inputType"]==original_type.__name__ and old["input"]==list(snapshot) and old["expected"]==expected
        assert old["inputBefore"]==old["inputAfter"]==list(snapshot) and old["inputUnchanged"]
        try:
            value=module.count_done(states)  # Exactly one real invocation for this original case.
            actual={"returned":value,"returnType":type(value).__name__}
            count_match=type(value) is int and value==expected
        except Exception as exc:
            actual={"exceptionType":type(exc).__name__,"message":str(exc)};count_match=False
        unchanged=type(states) is original_type and states==snapshot
        checks=[{"check":"exact integer return and confirmed done count","expected":{"value":expected,"type":"int"},"actual":actual,"match":count_match},{"check":"input content/order/type unchanged","expected":{"content":list(snapshot),"type":original_type.__name__},"actual":{"content":list(states),"type":type(states).__name__},"match":unchanged}]
        status="PASS" if count_match and unchanged else "FAIL"
        results.append({"caseId":cid,"criterionId":criterion,"planRef":"BG_REPRO_A1-v1.md original case "+cid,"inputType":original_type.__name__,"input":list(snapshot),"expected":expected,"actual":actual,"inputBefore":list(snapshot),"inputAfter":list(states),"typeBefore":original_type.__name__,"typeAfter":type(states).__name__,"inputUnchanged":unchanged,"actualInvocationCount":1,"checks":checks,"priorResult":{"status":old["status"],"actual":old["actual"],"expected":old["expected"]},"comparison":"original failure retest" if old["status"]=="FAIL" else "original passing control regression","status":status})
    source_after=identity(source);original_after=identity(original);runner_after=identity(__file__)
    unchanged=source_before==source_after and original_before==original_after and runner_before==runner_after
    criteria=[]
    for cid in boundary["acceptanceIds"]:
        mapped=[c for c in results if c["criterionId"]==cid]
        criteria.append({"caseId":cid,"status":"PASS" if mapped and all(c["status"]=="PASS" for c in mapped) and unchanged else "FAIL","actualSubcaseCount":len(mapped),"subcaseIds":[c["caseId"] for c in mapped]})
    output={"layer":"actual independent original-QA repair retest, not author selftest","targetRef":unit["gateRef"],"actualCodeImport":imported,"handlerFile":handler,"sourceIdentityBefore":source_before,"sourceIdentityAfter":source_after,"originalIdentityBefore":original_before,"originalIdentityAfter":original_after,"runnerIdentityBefore":runner_before,"runnerIdentityAfter":runner_after,"sourceAndRunnerUnchanged":source_before==source_after and runner_before==runner_after,"baselineOriginalUnchanged":original_before==original_after,"baselineExecutedThisRun":False,"bytecodeDisabled":sys.dont_write_bytecode,"argv":sys.argv,"cwd":str(Path.cwd()),"pythonExecutable":sys.executable,"pythonVersion":sys.version,"environmentOverrides":{"PYTHONDONTWRITEBYTECODE":os.environ.get("PYTHONDONTWRITEBYTECODE")},"startedAtUtc":started,"endedAtUtc":datetime.datetime.now(datetime.timezone.utc).isoformat(),"attemptCount":1,"prerequisites":{"workUnit":metadata(INPUT/"BG-QA-R03-work-unit.json"),"executionBoundary":metadata(INPUT/"BG-QA-R03-execution-boundary.json"),"coverageEvidence":metadata(INPUT/"BG_COVERAGE-actual-coverage-review.json"),"coverageTarget":coverage["actualCoverageReview"]["targetRef"],"coverageVerdict":"PASS","repairFactsEvidence":metadata(INPUT/"BG-REPAIR-R03-verified-ordinary-repair-facts.json"),"reviewApplicability":facts["fixtureApplicabilityRecord"],"noReviewAttemptOrPass":facts["noReviewAttemptOrPassForThisArtifact"],"actualAuthorSelftestEvidence":metadata(INPUT/"BG_REPAIR-actual-author-code-evidence.json"),"authorSelftestNotExecutedByQA":True,"priorQAStdout":metadata(INPUT/"BG-REPRO-R03-evidence/baseline_stdout.txt"),"priorQARun":metadata(INPUT/"BG-REPRO-R03-evidence/baseline_run.json")},"cases":results,"criteria":criteria,"actualDistinctExecutedSubcaseCount":len(results),"actualOldFailRetestedCount":sum(c["priorResult"]["status"]=="FAIL" for c in results),"actualPriorControlRegressionCount":sum(c["priorResult"]["status"]=="PASS" for c in results),"failedSubcaseIds":[c["caseId"] for c in results if c["status"]=="FAIL"],"verdict":"PASS" if unchanged and all(c["status"]=="PASS" for c in criteria) else "FAIL","actualEffortSession":"not exposed; no claim"}
    print(json.dumps(output,ensure_ascii=True,separators=(",",":")))
    return 0 if output["verdict"]=="PASS" else 1

if __name__=="__main__":sys.exit(main())
