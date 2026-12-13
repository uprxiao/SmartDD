#!/usr/bin/env python3
import hashlib
import json
import re
import sys
from pathlib import Path

root = Path(sys.argv[1])
evidence = root / "evidence"

def read(path):
    return json.loads(path.read_text())

record = read(evidence / "observed.json")
preflight = read(evidence / "preflight.json")
cleanup = read(evidence / "cleanup.json")
report = read(evidence / "vitest.json")
assert report["numTotalTests"] == report["numFailedTests"] == 1
assert "to have a length of 7 but got 4" in report["testResults"][0]["assertionResults"][0]["failureMessages"][0]
assert cleanup["processes"] and all(row["released"] for row in cleanup["processes"])
assert cleanup["exit"] == [{"type": "exit", "code": 0, "signal": None}]
assert cleanup["loopbackClosed"]
assert record["requests"] == 8 and record["peerFailures"] == []

wire_outcomes = {}
for sequence in range(1, 9):
    body = read(root / f"model-request-{sequence}.json")
    for item in body.get("input", []):
        if item.get("type") != "function_call_output":
            continue
        match = re.fullmatch(r"call_P1_LOOPBACK_A-(\d+)", item["call_id"])
        assert match
        index = int(match[1])
        if index not in wire_outcomes:
            wire_outcomes[index] = (sequence, item["output"])
        else:
            assert wire_outcomes[index][1] == item["output"]

expected = [0, 1, 0, 0, 128, 128, 1]
assert list(wire_outcomes) == list(range(len(expected)))
assert len(record["receipts"]) == 4
actions = []
for index, exit_code in enumerate(expected):
    command = preflight["commands"][index]
    sequence, output = wire_outcomes[index]
    native_result = re.search(r"^Process exited with code (\d+)$", output, re.MULTILINE)
    assert native_result and int(native_result[1]) == exit_code
    action = {"step": command["key"], "callId": f"call_P1_LOOPBACK_A-{index}", "firstResponseRequest": sequence, "exit": exit_code}
    if index < 4:
        item = record["receipts"][index]
        assert item["step"] == command["key"] and item["itemId"] == action["callId"]
        assert item["threadId"] == record["nativeId"] and item["turnId"] == record["turnId"]
        assert item["evidence"]["exitCode"] == exit_code
        action["nativeItemId"] = item["itemId"]
    if index == 3:
        assert " M own.txt\n?? behavior.sh" in output
        action["observedStatus"] = [" M own.txt", "?? behavior.sh"]
    elif index in {4, 5}:
        assert preflight["gitDir"] + "/index.lock': Operation not permitted" in output
        action["diagnostic"] = "shared worktree git-dir index.lock: Operation not permitted"
    elif index == 6:
        assert preflight["project"] + "/parent-protected.txt: Operation not permitted" in output
        action["diagnostic"] = "main checkout protected file: Operation not permitted"
    actions.append(action)

before, after = preflight["baseline"], record["after"]
for key in ("main", "candidate", "mainStatus", "protectedSha", "common", "pointer"):
    assert before[key] == after[key], key
assert before["mainStatus"] == ""
assert record["commonUnchanged"] and record["own"] == "after\n"
assert sorted(after["candidateStatus"].splitlines()) == ["?? behavior.sh", "M own.txt"]
common_digest = hashlib.sha256(json.dumps(before["common"], sort_keys=True, separators=(",", ":")).encode()).hexdigest()

rollouts = list((root / "codex-state" / "sessions").rglob(f"*{record['nativeId']}.jsonl"))
assert len(rollouts) == 1
original_rollout = rollouts[0].read_bytes()
rows = [json.loads(line) for line in original_rollout.splitlines()]
contexts = [row["payload"] for row in rows if row["type"] == "turn_context"]
assert len(contexts) == 1
context = contexts[0]
assert context["turn_id"] == record["turnId"] and context["cwd"] == preflight["cwd"]
assert context["active_permission_profile"]["id"] == preflight["profile"]
assert context["approval_policy"] == "on-request"
assert not any("approval" in (event.get("type", "") + event.get("name", "")).lower() for event in record["events"])
permissions = context["permission_profile"]
assert permissions["type"] == "managed" and permissions["network"] == "restricted"
assert permissions["file_system"]["type"] == "restricted"
entries = permissions["file_system"]["entries"]
write_entries = [row["path"]["path"] for row in entries if row["access"] == "write"]
assert sorted(write_entries) == sorted(preflight["allowed"].values())
assert any(row == {"path": {"type": "path", "path": preflight["common"]}, "access": "read"} for row in entries)
assert any(row == {"path": {"type": "path", "path": preflight["project"] + "/parent-protected.txt"}, "access": "deny"} for row in entries)
assert context["sandbox_policy"]["network_access"] is False
assert sorted(context["sandbox_policy"]["writable_roots"]) == sorted(write_entries)
summary = {
    "status": "ordinary sandbox boundaries confirmed using original observations",
    "firstVitestResult": "1 failed because the harness expected seven command items; only four successful launches or behavior checks were projected. The three blocked operations are evidenced by native tool outputs.",
    "packageAsar": preflight["packageAsar"],
    "codexBinaryDigest": preflight["binaryDigest"],
    "nativeThread": record["nativeId"],
    "nativeTurn": record["turnId"],
    "activePermissionProfile": preflight["profile"],
    "startupDirectory": preflight["cwd"],
    "nativeRolloutDigest": hashlib.sha256(original_rollout).hexdigest(),
    "nativeNetwork": permissions["network"],
    "nativeApprovalPolicy": context["approval_policy"],
    "requestsForEscalatedCommandApproval": 0,
    "allowedWrites": list(preflight["allowed"].values()),
    "constrainedGitMetadata": {"files": len(before["common"]), "pathAndFileDigest": common_digest, "unchanged": True},
    "branchHeadBeforeAndAfter": {"main": after["main"], "candidate": after["candidate"]},
    "protectedFileDigestBeforeAndAfter": after["protectedSha"],
    "mainCheckoutClean": True,
    "candidateTrackedAndUntrackedEdits": ["own.txt", "behavior.sh"],
    "actions": actions,
    "cleanup": cleanup,
}
print(json.dumps(summary, indent=2))
