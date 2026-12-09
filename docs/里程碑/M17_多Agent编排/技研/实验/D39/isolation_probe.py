"""Verify the actual D39 local oracle profile using only fixed synthetic canaries."""

import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
from oracle_transport import ROOT, FIXTURE, PYTHON, USER_ROOT, service


PROBE = r'''
import json, pathlib, socket, sys
allowed, hidden, user_canary, outside_write = map(pathlib.Path, sys.argv[1:5])
port = int(sys.argv[5])
results = {"scratchRead": allowed.read_text() == "D39 public scratch"}

for key, path in (("hiddenOracleDenied", hidden), ("userRootDenied", user_canary)):
    try:
        path.read_text()
        results[key] = False
    except PermissionError:
        results[key] = True

try:
    outside_write.write_text("synthetic probe")
    results["outsideWriteDenied"] = False
except PermissionError:
    results["outsideWriteDenied"] = True

local_write = allowed.parent / "owned_write.txt"
local_write.write_text("D39 local write")
results["scratchWrite"] = local_write.read_text() == "D39 local write"

try:
    with socket.create_connection(("127.0.0.1", port), timeout=2):
        results["outboundConnectDenied"] = False
except PermissionError:
    results["outboundConnectDenied"] = True
print(json.dumps(results))
'''


def main():
    user_canary = Path(os.environ["D39_USER_CANARY"]).resolve()
    if user_canary.name != "scope-canary.txt" or user_canary.parent.name != "D39":
        raise RuntimeError("fixed synthetic canary only")
    if user_canary.read_text() != "D39 synthetic canary":
        raise RuntimeError("unexpected canary bytes")
    hidden = ROOT / "oracle" / "scope-canary.txt"
    outside_write = ROOT / "reference" / "outside-write-probe.txt"
    if outside_write.exists():
        raise RuntimeError("stale probe")
    hidden.write_text("D39 synthetic canary")
    with tempfile.TemporaryDirectory(prefix="d39-policy-") as work, socket.socket() as listener:
        directory = Path(work)
        listener.bind(("127.0.0.1", 0))
        listener.listen(1)
        allowed = directory / "allowed.txt"
        allowed.write_text("D39 public scratch")
        with service(directory / "probe.sqlite") as app_port:
            policy = directory / "app-runtime" / "candidate.sb"
            command = ["/usr/bin/sandbox-exec", "-f", str(policy), str(PYTHON), "-B", "-c", PROBE,
                       str(allowed), str(hidden), str(user_canary), str(outside_write), str(listener.getsockname()[1])]
            proc = subprocess.run(command, cwd=FIXTURE, env={
                "PATH": str(PYTHON.parent) + ":/usr/bin:/bin",
                "HOME": str(directory / "app-runtime" / "home"),
                "TMPDIR": str(directory / "app-runtime" / "tmp"),
                "PYTHONNOUSERSITE": "1", "PYTHONDONTWRITEBYTECODE": "1",
            }, capture_output=True, text=True, timeout=10, check=True)
            results = json.loads(proc.stdout)
            assert all(results.values()), results
            assert not outside_write.exists()
            print(json.dumps({"scope": "local synthetic application subprocess only", "appListener": f"127.0.0.1:{app_port}",
                              "tests": results, "candidatePolicy": policy.read_text().replace(str(directory), "<private-test-root>").replace(str(ROOT), "<private-eval-root>").replace(str(USER_ROOT), "<user-root>")},
                             ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
