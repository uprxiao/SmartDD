"""One fixed D38 narrative using actual fixture tests plus explicitly synthetic role events."""

import hashlib
import json
from pathlib import Path
import re
import sys

from fixed_contract import FixedContract, Rejected


HERE = Path(__file__).resolve().parent


def sha_file(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    if len(sys.argv) != 3:
        raise SystemExit("usage: run_fixed_scenario.py <fresh private root> <actual business-test log>")
    output = Path(sys.argv[1]).resolve()
    if not str(output).startswith("/private/tmp/willyou-d38-local.") or output.exists():
        raise SystemExit("fresh D38 isolated path required")
    log = Path(sys.argv[2]).read_text()
    observed = re.findall(r"test_(AC\d{2})_[^\n]+\.\.\. ok$", log, re.M)
    expected = {f"AC{i:02d}" for i in range(1, 29)}
    if len(observed) != len(expected) or set(observed) != expected or not re.search(r"^OK$", log, re.M):
        raise SystemExit("actual complete local business test result required")
    output.mkdir(parents=True)
    ledger = FixedContract(output)
    trace = []

    def record(stage, actor, **facts):
        trace.append({"stage": stage, "actor": actor, "source": "fixed-event-fixture", **facts})

    def submit(actor, kind, content):
        row = ledger.submit(actor, kind, content)
        record("submit", actor, kind=kind, version=row["version"], sha=row["sha"], path=row["file"])
        return row

    def review(actor, kind, row, verdict="PASS"):
        ledger.report_review(actor, kind, row["sha"], verdict, f"review-{len(trace)}")
        record("review", actor, kind=kind, targetVersion=row["version"], sha=row["sha"], verdict=verdict)

    def rejected(stage, actor, action, expected_code):
        try:
            action()
        except Rejected as e:
            if str(e) != expected_code:
                raise
            record(stage, actor, rejection=expected_code)
        else:
            raise AssertionError(f"{expected_code} was accepted")

    spec = submit("product", "requirements", (HERE / "spec.md").read_text())
    record("clarification", "manager", formalRun=ledger.meta("accepted"), requirements=spec["sha"])
    ledger.confirm("user", spec["version"], spec["sha"])
    ledger.accept("user", dispatch_limit=6)
    record("accept", "user", budget=ledger.meta("budget"), formalRun=ledger.meta("accepted"))

    design = submit("architect", "architecture", "# 固定方案\n本机 HTTP、SQLite、事务递补；前端仅访问本机接口。\n")
    review("architect-review", "architecture", design)
    cases = submit("test", "test-cases", "# 冻结用例\n" + "、".join(sorted(expected)) + "。\n")
    ledger.adopt_cases("manager", cases["sha"])
    rejected("dependent-code-before-review", "dev-a", lambda: ledger.submit("dev-a", "code-a", "候选"), "UNREVIEWED_CASES")
    review("spec-review", "test-cases", cases)

    for task, key in [("prepare-a", "original-a"), ("prepare-b", "original-b"), ("a-next", "next-a")]:
        ledger.enqueue(task, key)
    ledger.start("original-a")
    ledger.start("original-b")
    record("parallel-ready", "manager", attempts=ledger.attempts())
    rejected("same-member-waits", "dev-a", lambda: ledger.start("next-a"), "MEMBER_BUSY")
    ledger.finish("original-b", "finished")
    ledger.restart_interrupted()
    record("controlled-interruption", "manager", attempts=ledger.attempts(), paused=ledger.meta("paused"))
    before = ledger.attempts()
    ledger.close()
    ledger = FixedContract(output)
    assert before == ledger.attempts()
    rejected("restore-waits", "manager", lambda: ledger.start("next-a"), "WAIT_CONTINUE")
    ledger.continue_work("user")
    rejected("unknown-not-retried", "manager", lambda: ledger.retry("original-a", "duplicate-a"), "RETRY_FORBIDDEN")
    ledger.finish("original-a", "finished")
    ledger.start("next-a")
    ledger.finish("next-a", "finished")
    record("reconciled-original", "manager", attempts=ledger.attempts(), used=ledger.used())

    # This v1 is an intentionally incomplete *synthetic statement*, not a real model/code failure.
    a1 = submit("dev-a", "code-a", "# 合成作者 V1\n递补检查证据缺失。\n")
    review("engineering-review", "code-a", a1)
    review("spec-review", "code-a", a1, "FAIL")
    assert not ledger.ready("code-a")
    backend = HERE / "reference_fixture" / "app.py"
    a2 = submit("dev-a", "code-a", f"# 对照程序后端版本引用\napp.py SHA-256 {sha_file(backend)}\n来源：本轮协调者编写的合成参考程序。\n")
    rejected("old-review-rejected", "spec-review", lambda: ledger.report_review("spec-review", "code-a", a1["sha"], "PASS", "old"), "STALE")
    review("engineering-review", "code-a", a2)
    review("spec-review", "code-a", a2)
    ui = [HERE / "reference_fixture" / p for p in ("index.html", "styles.css", "client.js")]
    b1 = submit("dev-b", "code-b", "# 对照程序前端版本引用\n" + "\n".join(f"{p.name} SHA-256 {sha_file(p)}" for p in ui) + "\n来源：本轮协调者编写的合成参考程序。\n")
    review("engineering-review", "code-b", b1)
    review("spec-review", "code-b", b1)
    submit("test", "test-report", "# 本机独立测试结果\n28/28 AC 通过；日志 SHA-256 " + sha_file(Path(sys.argv[2])) + "。\n角色归属为固定事件，测试日志为实际执行。\n")
    ledger.mark_fixture_oracle("test", True)
    record("objective-result", "test", source="actual-local-oracle", ids=sorted(expected), logSha=sha_file(Path(sys.argv[2])))
    ledger.deliver("manager")
    record("delivery", "manager", completed=True, codeVersionHashes=[a2["sha"], b1["sha"]])

    ledger.add_memory("dev-a", "lesson-a", "code-a", "取消确认与 FIFO 递补需在同一事务中验证。")
    record("private-memory", "dev-a", visibleToB=len(ledger.memory_for("dev-b", "work-two")))
    ledger.share_memory("manager", "lesson-a")
    record("next-work-read", "dev-b", entries=[row["id"] for row in ledger.memory_for("dev-b", "work-two")])
    ledger.revoke_memory("user", "lesson-a")
    assert ledger.memory_for("dev-b", "work-two") == []
    record("withdrawn", "user", futureVisible=0)
    result = {"schema": "D38-fixed-trace-v1", "roleEvents": "synthetic", "realModelCalls": 0,
              "businessOracle": "actual-local-oracle", "businessPassed": len(observed), "completed": ledger.meta("completed"),
              "usedSyntheticDispatches": ledger.used(), "trace": trace}
    (output / "trace.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    ledger.close()
    print(f"fixed trace completed; {len(trace)} recorded events; local business {len(observed)}/28; real model calls 0")


if __name__ == "__main__":
    main()
