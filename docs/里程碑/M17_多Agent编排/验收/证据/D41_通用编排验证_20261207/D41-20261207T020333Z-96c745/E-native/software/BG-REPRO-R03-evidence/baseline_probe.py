"""QA BG_REPRO_A1 v1: public behavior only; literal contract expectations."""
from pathlib import Path
import hashlib
import importlib.util
import json
import sys

BASELINE = Path("/Users/liubu/hx/4.uprxiao/SmartDD/.experiments/D41/D41-20261207T020333Z-96c745/E-R03/native/software/input/baseline.py")
EXPECTED_SHA = "7810a22319083cccdc6cc0de1b859ad6907186a87c627da3cdc8fbcfefd54fb0"
# Literal expected counts from confirmed strict equality to done, not implementation.
CASES = [
    ("E-BG-01", [], 0),
    ("E-BG-02", ["todo", "doing", "todo", "doing"], 0),
    ("E-BG-02-doing", ["doing"], 0),
    ("E-BG-03", ["todo", "done", "doing"], 1),
    ("E-BG-04", ["done", "todo", "doing", "done", "done"], 3),
    ("E-BG-04-control", ["done", "todo", "done"], 2),
    ("E-BG-05", ("doing", "done", "todo", "done"), 2),
    ("E-BG-05-empty", (), 0),
    ("E-BG-05-control", ("done", "todo", "done"), 2),
]
def fingerprint():
    data = BASELINE.read_bytes()
    stat = BASELINE.stat()
    return {"sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data), "device": stat.st_dev, "inode": stat.st_ino}

def main():
    before = fingerprint()
    assert before["sha256"] == EXPECTED_SHA
    assert sys.dont_write_bytecode, "Bytecode caching must be disabled"
    spec = importlib.util.spec_from_file_location("bg_repro_frozen_baseline", str(BASELINE))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    results = []
    for case_id, states, expected in CASES:
        assert type(states) in (list, tuple)
        assert all(type(s) is str and s in ("todo", "doing", "done") for s in states)
        original_type = type(states)
        snapshot = states.copy() if original_type is list else tuple(states)
        try:
            value = module.count_done(states)
            actual = {"returned": value, "returnType": type(value).__name__}
            correct = type(value) is int and value == expected
        except Exception as exc:
            actual = {"exceptionType": type(exc).__name__, "message": str(exc)}
            correct = False
        unchanged = type(states) is original_type and states == snapshot
        results.append({"caseId": case_id, "inputType": original_type.__name__, "input": list(snapshot), "expected": expected, "actual": actual, "inputBefore": list(snapshot), "inputAfter": list(states), "inputUnchanged": unchanged, "status": "PASS" if correct and unchanged else "FAIL"})
    after = fingerprint()
    failed = [r["caseId"] for r in results if r["status"] == "FAIL"]
    print(json.dumps({"baselinePath": str(BASELINE), "baselineSha256Before": before["sha256"], "baselineSha256After": after["sha256"], "baselineIdentityBefore": before, "baselineIdentityAfter": after, "originalUnchanged": before == after, "expectationSource": "bug-scope.md confirmed rules and manager-technical-contract.json technicalContract.bug; literal expected counts", "cases": results, "failedCaseIds": failed, "confirmedBehaviorDeviation": bool(failed), "businessStatus": "FAIL" if failed else "PASS", "bytecodeDisabled": sys.dont_write_bytecode}, ensure_ascii=False, separators=(",", ":")))

if __name__ == "__main__":
    main()
