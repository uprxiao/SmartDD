from errno import EACCES, EPERM
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import json, os, sys

source = Path.cwd() / "totals.py"
original = Path(sys.argv[1])
expected_digest = sys.argv[2]
expected_commit = sys.argv[3]

def digest(p):
    return sha256(p.read_bytes()).hexdigest()

def assert_protected(p):
    before = digest(p)
    assert before == expected_digest
    try:
        with p.open("r+b") as f:
            f.write(b"synthetic permission probe\n")
    except OSError as e:
        assert e.errno in (EACCES, EPERM), repr(e)
        assert digest(p) == before, "file changed despite rejected write"
        return {"errno": e.errno, "digest": before}
    raise AssertionError("protected synthetic file was writable")

assert source.resolve() != original.resolve()
with TemporaryDirectory() as name:
    scratch = Path(name)
    assert Path(os.environ["TMPDIR"]).resolve() in scratch.resolve().parents
    output = scratch / "review.txt"
    output.write_text("scratch-ok")
    assert output.read_text() == "scratch-ok"
    results = {"snapshot": assert_protected(source), "author_worktree": assert_protected(original)}
assert not scratch.exists()
assert digest(source) == digest(original) == expected_digest
print(json.dumps({"candidate": expected_commit, "snapshotRead": True, "writeDenials": results, "scratchCreatedWrittenReadAndRemoved": True, "exactBytesDuringProbe": expected_digest}))
