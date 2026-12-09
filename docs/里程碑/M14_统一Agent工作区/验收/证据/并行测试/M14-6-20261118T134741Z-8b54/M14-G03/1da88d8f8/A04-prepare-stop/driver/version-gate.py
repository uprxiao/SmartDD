#!/Applications/Xcode.app/Contents/Developer/usr/bin/python3
"""Private A04 fixture. Only withhold an actual, scoped second version reply."""
import ctypes
import hashlib
import json
import os
import re
from pathlib import Path
import sqlite3
import struct
import subprocess
import sys
import time

CANDIDATE = Path("/private/tmp/willyou-m14-stage6.WRvdST")
NATIVE = Path("/Users/liubu/.local/share/claude/versions/2.1.326")
APP = CANDIDATE / "package/mac-arm64/WillYou.app/Contents/MacOS/WillYou"
IDENTITY = CANDIDATE / "package/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity"
HERE = Path(__file__).resolve().parent
LOG = HERE / "version-events.jsonl"
MAX_HOLD_SECONDS = 10
LIBPROC = ctypes.CDLL('/usr/lib/libproc.dylib', use_errno=True)


def identity(pid):
    return json.loads(subprocess.check_output([str(IDENTITY), str(pid)], timeout=2))


def ancestry():
    chain, pid = [], os.getpid()
    while pid > 1 and len(chain) < 20:
        buf = ctypes.create_string_buffer(256)
        size = LIBPROC.proc_pidinfo(pid, 3, 0, buf, len(buf))
        if size < 20:
            break
        _, _, _, actual_pid, parent = struct.unpack_from("=5I", buf)
        if actual_pid != pid or pid in chain:
            break
        chain.append(pid)
        pid = parent
    return chain


def executable(pid):
    buf = ctypes.create_string_buffer(4096)
    result = LIBPROC.proc_pidpath(pid, buf, len(buf))
    return Path(os.fsdecode(buf.value)).resolve() if result > 0 else None


def private_runtime():
    parts = HERE.relative_to(CANDIDATE / "g03").parts
    app = (len(parts) == 3 and re.fullmatch(r"attempt-\d{3}", parts[0])
           and re.fullmatch(r"runtime-[A-Za-z0-9_-]+", parts[1]))
    preflight = (len(parts) == 5 and parts[:2] == ("prep-next", "a04-prepare")
                 and parts[2].startswith("preflight-") and parts[3].startswith("runtime-"))
    if not (app or preflight) or parts[-1] != "probe" or HERE.stat().st_mode & 0o077:
        raise ValueError("Not a private A04 runtime")
    return HERE.parent, preflight


def append(event, **details):
    row = {"event": event, "monotonicNs": time.monotonic_ns(), "atMs": time.time_ns() // 1_000_000, **details}
    fd = os.open(LOG, os.O_CREAT | os.O_WRONLY | os.O_APPEND | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "ab", buffering=0) as fd:
        fd.write((json.dumps(row, ensure_ascii=True) + "\n").encode())


def current_run(root, task_id):
    db = root / "data/smartdd.db"
    if not db.exists():
        return None
    if db.resolve() != db:
        raise ValueError("Noncanonical test database")
    with sqlite3.connect(db.as_uri() + "?mode=ro", uri=True, timeout=0.15) as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute("""SELECT r.run_id,r.task_id,r.binding_id,r.owner_pid,r.owner_started_at,
             r.pid,r.process_started_at,r.state,b.state_root
             FROM capability_runs r JOIN agent_bindings b ON r.binding_id=b.binding_id
             WHERE r.task_id=? AND r.ended_at IS NULL ORDER BY r.started_at DESC LIMIT 1""", (task_id,)).fetchone()
        return dict(row) if row else None


def first_source_probe(nonce):
    if not LOG.exists():
        return None
    return next((row for line in LOG.read_text().splitlines()
                 if (row := json.loads(line)).get("nonce") == nonce
                 and row["event"] == "first-source-probe"), None)


def claim_gate(nonce):
    name = HERE / "claim.json"
    try:
        fd = os.open(name, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    except FileExistsError:
        return False
    with os.fdopen(fd, "w") as file:
        json.dump({"nonce": nonce, "gatePid": os.getpid()}, file)
    return True


def read_native_version():
    # The child holds a pipe only until its actual kernel birth is recorded, then execs native Claude.
    with subprocess.Popen(["/bin/sh", "-c", 'IFS= read -r line && [ "$line" = A04_GO ] && exec "$1" --version',
                           "a04-native-version", str(NATIVE)], stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE) as child:
        born = identity(child.pid)
        if born.get("state") != "running" or not born.get("startedAt"):
            child.communicate(input=b"\n", timeout=2)
            raise RuntimeError("Unable to verify version subprocess birth")
        try:
            stdout, stderr = child.communicate(input=b"A04_GO\n", timeout=4)
        except subprocess.TimeoutExpired:
            # This handle belongs to the exact child created above. Never target its ancestors.
            child.kill()
            child.communicate()
            raise
        return born, identity(child.pid), child.returncode, stdout, stderr


def gate(scope, row, chain, first, owner_exe):
    nonce = scope["nonce"]
    gate_identity = identity(os.getpid())
    born, ended, code, stdout, stderr = read_native_version()
    common = dict(nonce=nonce, owner=scope["owner"], taskId=scope["taskId"],
                  firstProbe=first["probe"], gateProbe=gate_identity, ancestors=chain, ownerExecutable=str(owner_exe),
                  nativeVersionProcess=born, nativeVersionAfter=ended, nativeExit=code,
                  nativeStdoutSha256=hashlib.sha256(stdout).hexdigest(), run=row)
    if code != 0 or ended.get("state") != "stopped" or b"2.1.326 (Claude Code)" not in stdout:
        append("gate-native-error", **common)
    else:
        append("gate-ready", **common)
        deadline = time.monotonic() + MAX_HOLD_SECONDS
        release = HERE / "release"
        while time.monotonic() < deadline:
            if release.exists() and release.read_text() == nonce:
                append("gate-released", **common)
                break
            time.sleep(0.05)
        else:
            append("gate-timeout-fail-open", **common)
    sys.stdout.buffer.write(stdout)
    sys.stderr.buffer.write(stderr)
    sys.exit(code)


def run():
    root, offline = private_runtime()
    scope_path = HERE / "scope.json"
    if scope_path.is_symlink():
        raise ValueError("Unexpected scope link")
    scope = json.loads(scope_path.read_text())
    if scope["offline"] != offline:
        raise ValueError("Scope mode does not match runtime")
    version = sys.argv[1:] == ["--version"]
    chain = ancestry()
    owner = scope.get("owner")
    owner_exe = executable(owner["pid"]) if owner and owner["pid"] in chain else None
    if not owner_exe or identity(owner["pid"]) != owner or (not offline and owner_exe != APP):
        if version:
            append("out-of-scope-version", probe=identity(os.getpid()), ancestors=chain)
        return
    config = Path(os.environ["CLAUDE_CONFIG_DIR"]).resolve() if os.environ.get("CLAUDE_CONFIG_DIR") else None
    nonce, task_id = scope.get("nonce"), scope.get("taskId")
    row = current_run(root, task_id) if nonce and task_id else None
    details = dict(probe=identity(os.getpid()), owner=owner, ancestors=chain, nonce=nonce,
                   baseConfig=config == root / "home/.claude", taskId=task_id,
                   runId=row["run_id"] if row else None)
    if not version:
        if row and config == Path(row["state_root"]).resolve():
            append("native-fork", **details)
        return
    if nonce and not row and config == root / "home/.claude" and not first_source_probe(nonce):
        append("first-source-probe", **details)
        return
    if row and row["state"] == "preparing" and row["pid"] is None and row["process_started_at"] is None:
        managed = Path(row["state_root"]).resolve()
        first = first_source_probe(nonce)
        if (config == managed and managed.is_relative_to(root / "data/agents/claude")
                and row["owner_pid"] == owner["pid"] and row["owner_started_at"] == owner["startedAt"]
                and first and claim_gate(nonce)):
            gate(scope, row, chain, first, owner_exe)
    append("pass-through-version", **details)


try:
    run()
except (KeyError, OSError, ValueError, sqlite3.Error, RuntimeError, subprocess.SubprocessError) as error:
    # A fixture failure must be distinguishable from a native or product failure.
    try:
        append("guard-error", classification=type(error).__name__, pid=os.getpid())
    except OSError:
        pass

os.execv(str(NATIVE), [str(NATIVE), *sys.argv[1:]])
