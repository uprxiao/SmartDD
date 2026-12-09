"""Process lifecycle adapter for the frozen D38 synthetic business oracle."""

from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import selectors
import signal
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
import http.client


ROOT = Path(os.environ["D39_EVAL_ROOT"]).resolve()
FIXTURE = Path(os.environ["D39_APP_DIR"]).resolve()
PYTHON = Path(sys.executable).resolve()
USER_ROOT = Path(os.environ["D39_REAL_USER_ROOT"]).resolve()

if not str(ROOT).startswith("/private/tmp/willyou-d39-eval."):
    raise RuntimeError("D39 isolated test root required")
if FIXTURE.parent != ROOT or FIXTURE.name not in ("reference", "candidate"):
    raise RuntimeError("D39 only supports the two frozen synthetic application snapshots")
if (FIXTURE / "app.py").is_symlink() or not (FIXTURE / "app.py").is_file():
    raise RuntimeError("missing fixed application entry")


@contextmanager
def service(db):
    db = Path(db).resolve()
    if not db.is_relative_to(ROOT / "tmp"):
        raise RuntimeError("private synthetic database root required")
    runtime = db.parent / "app-runtime"
    runtime.mkdir(exist_ok=True)
    for name in ("home", "tmp"):
        (runtime / name).mkdir(exist_ok=True)
    policy = runtime / "candidate.sb"
    # The candidate is a reviewed local business program. Network needed only for accepting HTTP.
    policy.write_text(
        "(version 1)\n(allow default)\n"
        "(deny network-outbound)\n"
        '(deny network-bind (require-not (local ip "localhost:*")))\n'
        "(deny file-read-data (subpath " + json.dumps(str(USER_ROOT)) + ") "
        "(subpath " + json.dumps(str(ROOT / "oracle")) + "))\n"
        "(deny file-write* (require-not (require-any (subpath "
        + json.dumps(str(db.parent)) + ') (literal "/dev/null"))))\n'
    )
    env = {
        "PATH": str(PYTHON.parent) + ":/usr/bin:/bin",
        "HOME": str(runtime / "home"),
        "TMPDIR": str(runtime / "tmp") + "/",
        "PYTHONNOUSERSITE": "1",
        "PYTHONDONTWRITEBYTECODE": "1",
        "LANG": "en_US.UTF-8",
        "LC_ALL": "en_US.UTF-8",
    }
    with (runtime / "stderr.txt").open("wb") as error_output:
        proc = subprocess.Popen(
            ["/usr/bin/sandbox-exec", "-f", str(policy), str(PYTHON), "-B", "app.py",
             "--db", str(db), "--port", "0"],
            cwd=FIXTURE, env=env, stdout=subprocess.PIPE, stderr=error_output,
            text=True, encoding="utf-8", bufsize=1,
        )
        try:
            with selectors.DefaultSelector() as selection:
                selection.register(proc.stdout, selectors.EVENT_READ)
                if not selection.select(timeout=10):
                    raise RuntimeError("local candidate did not report its listener")
                line = proc.stdout.readline().strip()
            found = re.fullmatch(r"http://127\.0\.0\.1:([1-9][0-9]{0,4})", line)
            if not found or int(found[1]) > 65535:
                raise RuntimeError("local candidate listener contract failed: " + line[:150])
            yield int(found[1])
        finally:
            if proc.poll() is None:
                proc.send_signal(signal.SIGINT)
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.terminate()
                    try:
                        proc.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait(timeout=5)
            proc.stdout.close()
            error_output.flush()
            if proc.returncode not in (0, -signal.SIGINT):
                diagnostic = (runtime / "stderr.txt").read_text(encoding="utf-8", errors="replace")[-1200:]
                raise RuntimeError(f"local candidate stopped with {proc.returncode}: {diagnostic}")
