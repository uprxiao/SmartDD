"""Author self-test for AR_CODE_A1 v1; all fixtures are fictional and local."""

from contextlib import ExitStack
from hashlib import sha256
import json
from pathlib import Path, PurePath
from tempfile import mkdtemp
from unittest.mock import patch

import draft_store as draft


class Checks:
    def __init__(self):
        self.rows = []

    def equal(self, label, expected, actual):
        self.rows.append(dict(check=label, expected=expected, actual=actual,
                              match=json.dumps(expected, sort_keys=True) ==
                                    json.dumps(actual, sort_keys=True)))

    def rejects(self, label, expected, call):
        try:
            returned = call()
        except Exception as exc:
            self.equal(label, expected.__name__, type(exc).__name__)
            return exc
        self.equal(label, expected.__name__, {"returned": returned})
        return None


def byte_ref(data):
    return {"bytes": len(data), "sha256": sha256(data).hexdigest()}


def target_ref(path):
    return byte_ref(path.read_bytes()) if path.exists() else None


def names(path):
    return sorted(child.name for child in path.iterdir())


def verify_saved(c, target, text, expected_bytes, expected_names=None):
    c.equal("public re-read", text, draft.read_draft(target))
    data = target.read_bytes() if target.exists() else None
    c.equal("disk byte count and SHA256", byte_ref(expected_bytes), None if data is None else byte_ref(data))
    c.equal("exact disk bytes", True, data == expected_bytes)
    c.equal("directory after save", expected_names if expected_names is not None else [target.name], names(target.parent))


def missing(c, target):
    c.equal("directory before", [], names(target.parent))
    c.equal("missing result", None, draft.read_draft(target))
    c.equal("target absent", False, target.exists())
    c.equal("directory after", [], names(target.parent))


def roundtrip(c, target, text, expected_bytes):
    c.equal("save returns None", None, draft.save_draft(str(target), text))
    verify_saved(c, target, text, expected_bytes)


def replace(c, target, new_text, new_bytes):
    old_text = "Old draft line with trailing content.\n" * 96
    c.equal("create long old draft via API", None, draft.save_draft(target, old_text))
    c.equal("verify old disk bytes", byte_ref(b"Old draft line with trailing content.\n" * 96), target_ref(target))
    c.equal("replace via API", None, draft.save_draft(target, new_text))
    verify_saved(c, target, new_text, new_bytes)


OLD_TEXT = "Old local draft\r\n"
OLD_BYTES = b"Old local draft\r\n"


def establish(c, target, has_old, extra=()):
    if has_old:
        c.equal("seed old draft via public API", None, draft.save_draft(target, OLD_TEXT))
    expected = sorted([*extra, *([target.name] if has_old else [])])
    c.equal("initial directory entries", expected, names(target.parent))
    check_old(c, target, has_old, "initial")
    return expected


def check_old(c, target, has_old, stage):
    c.equal(stage + " public read", OLD_TEXT if has_old else None, draft.read_draft(target))
    c.equal(stage + " target SHA256/size", byte_ref(OLD_BYTES) if has_old else None, target_ref(target))


def invalid_content(c, target, has_old, value):
    expected = establish(c, target, has_old)
    c.rejects("save rejects " + repr(value), TypeError, lambda: draft.save_draft(target, value))
    check_old(c, target, has_old, "after rejection")
    c.equal("directory unchanged", expected, names(target.parent))


def invalid_path(c, target, has_old, operation):
    expected = establish(c, target, has_old)
    # PurePath is path-like and points to the fixture but is not a concrete Path.
    bad = PurePath(target)
    action = (lambda: draft.read_draft(bad)) if operation == "read" else (lambda: draft.save_draft(bad, "new"))
    c.rejects(operation + " rejects PurePath", TypeError, action)
    check_old(c, target, has_old, "after rejection")
    c.equal("directory unchanged", expected, names(target.parent))


SENTINEL = ".draft.txt.own-unrelated.tmp"
SENTINEL_BYTES = b"unrelated fixture: must remain"
NEW_TEXT = "ASCII payload for fault; 中"
NEW_BYTES = b"ASCII payload for fault; \xe4\xb8\xad"


def injected(c, target, has_old, stage):
    parent = target.parent
    sentinel = parent / SENTINEL
    with sentinel.open("xb") as stream:
        stream.write(SENTINEL_BYTES)
    expected = establish(c, target, has_old, (SENTINEL,))
    failure = OSError("synthetic " + stage)
    seen = []
    original_write = draft._write_payload
    original_commit = draft._commit_temp

    def at_seam(temp, expected_bytes):
        seen.append(temp)
        c.equal("temp in target parent", str(parent), str(temp.parent))
        c.equal("temp distinct from existing files", True, temp.name not in expected and temp != target)
        c.equal("one temporary filename, matching design", True,
                temp.name.startswith("." + target.name + ".") and temp.name.endswith(".tmp"))
        c.equal("entries at seam", sorted([*expected, temp.name]), names(parent))
        c.equal("temp SHA256/size at seam", byte_ref(expected_bytes), target_ref(temp))
        check_old(c, target, has_old, "at seam")

    def fail_write(stream, payload):
        c.equal("write seam receives full encoding", byte_ref(NEW_BYTES), byte_ref(payload))
        if stage == "partial-write":
            c.equal("two bytes written", 2, stream.write(payload[:2]))
            stream.flush()
        at_seam(Path(stream.name), b"AS" if stage == "partial-write" else b"")
        raise failure

    def fail_commit(temp, destination):
        c.equal("commit target", str(target), str(destination))
        at_seam(temp, NEW_BYTES)
        raise failure

    with ExitStack() as patches:
        write = patches.enter_context(patch.object(draft, "_write_payload", side_effect=fail_write if stage != "pre-commit" else original_write))
        commit = patches.enter_context(patch.object(draft, "_commit_temp", side_effect=fail_commit))
        error = c.rejects("reports OSError", OSError, lambda: draft.save_draft(target, NEW_TEXT))
        c.equal("original injected exception propagated", True, error is failure)
        c.equal("actual error message", str(failure), str(error) if error is not None else None)
        c.equal("write patch called once", 1, write.call_count)
        c.equal("commit patch called only at pre-commit", int(stage == "pre-commit"), commit.call_count)
    c.equal("patches restored", [True, True], [draft._write_payload is original_write, draft._commit_temp is original_commit])
    c.equal("observed exactly one attempt-specific temp", 1, len(seen))
    c.equal("exact observed temp existence after failure", [False], [path.exists() for path in seen])
    c.equal("directory additions after failure", [], sorted(set(names(parent)) - set(expected)))
    c.equal("directory removals after failure", [], sorted(set(expected) - set(names(parent))))
    check_old(c, target, has_old, "after failure")
    c.equal("sentinel unchanged after failure", byte_ref(SENTINEL_BYTES), target_ref(sentinel))
    c.equal("normal save recovers after patch", None, draft.save_draft(target, "Recovered\n"))
    verify_saved(c, target, "Recovered\n", b"Recovered\n", sorted([SENTINEL, target.name]))
    c.equal("sentinel unchanged after recovery", byte_ref(SENTINEL_BYTES), target_ref(sentinel))


def main():
    class Text(str):
        pass

    groups = {
        "E-AR-01": [("missing", missing, ())],
        "E-AR-02": [("empty", roundtrip, ("", b"")),
                    ("unicode-and-controls", roundtrip, ("中é🙂e\u0301\r\n\n\r\0\ufeffع", b"\xe4\xb8\xad\xc3\xa9\xf0\x9f\x99\x82e\xcc\x81\r\n\n\r\x00\xef\xbb\xbf\xd8\xb9")),
                    ("lone-surrogates", roundtrip, ("\ud800X\udfff", b"\xed\xa0\x80X\xed\xbf\xbf")),
                    ("str-subclass", roundtrip, (Text("sample"), b"sample"))],
        "E-AR-03": [("long-to-short", replace, ("短", b"\xe7\x9f\xad")),
                    ("long-to-empty", replace, ("", b""))],
        "E-AR-04": [(f"old={old}:{type(value).__name__}", invalid_content, (old, value))
                    for old in (True, False) for value in (None, b"bad", True, 42, [], {})] +
                   [(f"old={old}:{op}-path-type", invalid_path, (old, op))
                    for old in (True, False) for op in ("read", "save")],
        "E-AR-05": [(f"old={old}:{stage}", injected, (old, stage)) for old in (True, False)
                    for stage in ("pre-write", "partial-write", "pre-commit")],
    }
    root = Path(__file__).resolve().parent
    passed = True
    for case_id, scenarios in groups.items():
        subcases = []
        for name, test, args in scenarios:
            checks = Checks()
            scratch = Path(mkdtemp(prefix="author-ar-", dir=root))
            target = scratch / "draft.txt"
            try:
                test(checks, target, *args)
            except Exception as exc:
                checks.equal("unexpected exception", None, {"type": type(exc).__name__, "message": str(exc)})
            finally:
                # Delete only our specific fixture names, not a scan of the temp files.
                try:
                    target.unlink(missing_ok=True)
                    if test is injected:
                        (scratch / SENTINEL).unlink(missing_ok=True)
                    remaining = names(scratch)
                    checks.equal("unexpected scratch entries (preserved)", [], remaining)
                    if not remaining:
                        scratch.rmdir()
                    checks.equal("own scratch removed", False, scratch.exists())
                except OSError as exc:
                    checks.equal("scratch cleanup error", None, {"type": type(exc).__name__, "message": str(exc)})
            ok = bool(checks.rows) and all(row["match"] for row in checks.rows)
            subcases.append(dict(name=name, status="PASS" if ok else "FAIL", scratch=str(scratch), checks=checks.rows))
        ok = all(row["status"] == "PASS" for row in subcases)
        passed &= ok
        print(json.dumps(dict(caseId=case_id, status="PASS" if ok else "FAIL",
                              actualSubcaseCount=len(subcases), subcases=subcases)))
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
