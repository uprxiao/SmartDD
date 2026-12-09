"""Offline verification of D38 evidence and the frozen role/product baseline."""

import hashlib
import json
from pathlib import Path
import re
import struct

HERE = Path(__file__).resolve().parent
M17 = HERE.parents[2]
REPO = M17.parents[2]
EVIDENCE = M17 / "验收" / "证据" / "D38_活动报名演练_20261205"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def passed_log(path, prefix, count):
    log = path.read_text()
    ids = re.findall(rf"test_({prefix}\d{{2}})_[^\n]+\.\.\. ok$", log, re.M)
    assert len(ids) == count and set(ids) == {f"{prefix}{i:02d}" for i in range(1, count + 1)}
    assert re.search(rf"Ran {count} tests in [\d.]+s", log) and re.search(r"^OK$", log, re.M)
    return sorted(ids)


def verify():
    manifest = json.loads((HERE / "role-manifest.json").read_text())
    assert sha(REPO / manifest["baseline"]["D37"]["path"]) == manifest["baseline"]["D37"]["sha256"]
    for item in manifest["baseline"]["frozenSources"]:
        assert sha(REPO / item["path"]) == item["sha256"], item["path"]
    assert len(manifest["members"]) == 9
    business = passed_log(EVIDENCE / "business-first.txt", "AC", 28)
    assert set(re.findall(r"test_(AC\d{2})_[^\n]+\(__main__\.Browser\.", (EVIDENCE / "business-first.txt").read_text())) == {"AC25", "AC26", "AC27", "AC28"}
    contract = passed_log(EVIDENCE / "contract-first.txt", "H", 20)
    negative = (EVIDENCE / "oracle-negative-fifo.txt").read_text()
    assert set(re.findall(r"^test_(AC\d{2})_[^\n]+\.\.\. FAIL$", negative, re.M)) == {"AC12", "AC13"}
    assert re.search(r"^FAILED \(failures=2\)$", negative, re.M)
    trace = json.loads((EVIDENCE / "fixed-scenario.json").read_text())
    assert trace["roleEvents"] == "synthetic" and trace["realModelCalls"] == 0 and trace["completed"] and trace["businessPassed"] == 28
    rows = [r for r in trace["trace"] if r["stage"] == "submit"]
    assert len(rows) == 7
    for row in rows:
        archived = EVIDENCE / "fixture-work-one" / Path(row["path"]).relative_to("work-one")
        assert sha(archived) == row["sha"], archived
    a2 = (EVIDENCE / "fixture-work-one/artifacts/code-a/v0002.md").read_text()
    assert sha(HERE / "reference_fixture/app.py") in a2
    b1 = (EVIDENCE / "fixture-work-one/artifacts/code-b/v0001.md").read_text()
    for file in ("index.html", "styles.css", "client.js"):
        assert sha(HERE / "reference_fixture" / file) in b1
    oracle = next(r for r in trace["trace"] if r["stage"] == "objective-result")
    assert oracle["source"] == "actual-local-oracle" and oracle["ids"] == business and oracle["logSha"] == sha(EVIDENCE / "business-first.txt")
    preflight = json.loads((EVIDENCE / "role-preflight.json").read_text())
    assert preflight["actualModelCalls"] == 0 and len(preflight["roles"]) == len(manifest["members"]) == 9
    for observed, target in zip(preflight["roles"], manifest["members"]):
        assert observed["slot"] == target["id"] and observed["model"] == target["model"] and observed["targetEffort"] == target["targetEffort"]
        assert observed["catalogAvailable"] and not observed["actualEffortVerified"] and not observed["roleExecuted"]
    image = (EVIDENCE / "demo.png").read_bytes()
    assert image[:8] == b"\x89PNG\r\n\x1a\n"
    width, height = struct.unpack(">II", image[16:24])
    return {"status": "PARTIAL", "business": {"passed": business, "http": 24, "browser": 4},
            "contract": {"passed": contract, "scope": "fixed data-only fixture"},
            "negativeControl": {"detected": ["AC12", "AC13"], "kind": "isolated reverse FIFO mutant"},
            "fixedTrace": {"events": len(trace["trace"]), "artifacts": len(rows), "realModelCalls": 0},
            "rolePreflight": {"catalogOffers": 9, "executed": 0, "actualEffortVerified": 0, "status": "BLOCKED_PRECONDITION"},
            "screenshot": {"width": width, "height": height, "sha256": sha(EVIDENCE / "demo.png")},
            "inputsSha256": {str(p.relative_to(HERE)): sha(p) for p in sorted(HERE.rglob("*")) if p.is_file() and "__pycache__" not in p.parts}}


if __name__ == "__main__":
    print(json.dumps(verify(), ensure_ascii=False, indent=2))
