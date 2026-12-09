"""AR_DESIGN isolated architecture experiment, not downstream production code.
Only writes disposable fictional files beneath this script's authorized directory.
No real fault triggers: injected OSError is raised by this script itself.
"""
from pathlib import Path
import os, tempfile, hashlib, json, platform, sys
ROOT = Path(__file__).resolve().parent
OLD = "旧稿 intact\r\nLONG-previous-tail"
NEW = "新\n🙂"
observations = []


def state(path):
    if not path.exists():
        return {"exists": False, "text": None, "bytes": 0, "sha256": None}
    raw = path.read_bytes()
    return {"exists": True, "text": raw.decode("utf-8", "surrogatepass"),
            "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}


def read_candidate(path):
    try:
        raw = path.read_bytes()
    except FileNotFoundError:
        return None
    return raw.decode("utf-8", "surrogatepass")


def write_payload(stream, payload):
    count = stream.write(payload)
    if count != len(payload):
        raise OSError("ordinary short write")


def commit_temp(temp, target):
    os.replace(temp, target)


def save_candidate(path, content, write=write_payload, commit=commit_temp):
    # This is a miniature mechanism probe, not the final public module.
    if not isinstance(content, str):
        raise TypeError("content must be str")
    payload = content.encode("utf-8", "surrogatepass")
    temp = None
    committed = False
    try:
        handle = tempfile.NamedTemporaryFile(mode="wb", dir=path.parent,
                    prefix="." + path.name + ".", suffix=".tmp", delete=False)
        temp = Path(handle.name)
        with handle:
            write(handle, payload)
        commit(temp, path)
        committed = True
    finally:
        if temp is not None and not committed:
            temp.unlink(missing_ok=True)


def direct_save(path, content, write=write_payload):
    payload = content.encode("utf-8", "surrogatepass")
    with path.open("wb") as stream:
        write(stream, payload)


def run_case(root, cid, strategy, initial, content, failure=None, missing_read=False):
    directory = root / cid
    directory.mkdir()
    target = directory / "draft.txt"
    if initial is not None:
        target.write_bytes(initial.encode("utf-8", "surrogatepass"))
    before = state(target)
    entries_before = sorted(p.name for p in directory.iterdir())
    seam_observations = []
    def observe(stage):
        seam_observations.append({"stage": stage, "target": state(target),
            "temporary_files": [{"name": p.name, "bytes": p.stat().st_size}
                for p in directory.iterdir() if p.name != target.name]})
    def failing_write(stream, payload):
        if failure == "partial_write":
            stream.write(payload[:2]); stream.flush()
        observe("ordinary_write_before_raise")
        raise OSError("injected ordinary write failure")
    def failing_commit(temp, path):
        observe("ordinary_commit_before_replace")
        raise OSError("injected ordinary pre-commit failure")
    error = None; returned = None
    try:
        if missing_read:
            returned = read_candidate(target)
        elif strategy == "direct_overwrite":
            direct_save(target, content, failing_write if failure else write_payload)
            returned = read_candidate(target)
        else:
            save_candidate(target, content,
                failing_write if failure in ("write", "partial_write") else write_payload,
                failing_commit if failure == "pre_commit" else commit_temp)
            returned = read_candidate(target)
    except (TypeError, OSError) as exc:
        error = {"type": type(exc).__name__, "message": str(exc)}
    after = state(target)
    leftovers = sorted(p.name for p in directory.iterdir() if p.name != target.name)
    if missing_read:
        expected = {"error_type": None, "text": None, "exists": False, "temporary_files": []}
    elif not isinstance(content, str):
        expected = {"error_type": "TypeError", "text": initial, "exists": initial is not None, "temporary_files": []}
    elif failure and strategy == "direct_overwrite":
        damaged = content.encode("utf-8", "surrogatepass")[:2].decode("utf-8", "surrogatepass") if failure == "partial_write" else ""
        expected = {"error_type": "OSError", "text": damaged, "exists": True, "temporary_files": []}
    elif failure:
        expected = {"error_type": "OSError", "text": initial, "exists": initial is not None, "temporary_files": []}
    else:
        expected = {"error_type": None, "text": content, "exists": True, "temporary_files": []}
    actual = {"error_type": error["type"] if error else None,
              "text": after["text"], "exists": after["exists"], "temporary_files": leftovers}
    matched = actual == expected
    if not failure and isinstance(content, str) and not missing_read:
        matched = matched and returned == content
    if missing_read:
        matched = matched and returned is None and entries_before == sorted(p.name for p in directory.iterdir())
    record = {"id": cid, "strategy": strategy, "scenario": failure or ("missing_read" if missing_read else "invalid" if not isinstance(content,str) else "success"),
        "input": content, "expected": expected, "actual": actual, "before": before,
        "after": after, "error": error, "returned": returned, "seam_observations": seam_observations,
        "cleanup": {"temporary_files_remaining": leftovers, "target_is_not_cleanup_candidate": True},
        "matches_expected": matched,
        "business_conclusion": "negative comparison: old draft damaged" if strategy == "direct_overwrite" and failure else "selected strategy mechanism check" if strategy != "direct_overwrite" else "successful direct-write comparison"}
    observations.append(record)
    # Delete only explicitly owned files after recording; preserve unexpected artifacts.
    if not leftovers and matched:
        target.unlink(missing_ok=True)
        directory.rmdir()


def main():
    root = Path(tempfile.mkdtemp(prefix="architecture-fictional-", dir=ROOT))
    run_case(root,"D01","direct_overwrite",OLD,NEW)
    run_case(root,"D02","direct_overwrite",OLD,"ASCII-new", "write")
    run_case(root,"D03","direct_overwrite",OLD,"ASCII-new", "partial_write")
    run_case(root,"S01","temp_then_replace",None,None,missing_read=True)
    run_case(root,"S02","temp_then_replace",None,"")
    run_case(root,"S03","temp_then_replace",OLD,"中文🙂 café e\u0301\r\n\n\r\x00\ufeffالعربية")
    run_case(root,"S04","temp_then_replace",OLD,"lone:\ud800:low:\udfff")
    run_case(root,"S05","temp_then_replace",OLD,NEW)
    run_case(root,"S06","temp_then_replace",OLD,"")
    for i,value in enumerate([None, b"bytes", True, 42, ["text"], {"text":"x"}]):
        # JSON display converts bytes only; the actual input to candidate remains bytes.
        prior=len(observations)
        run_case(root,"S07-"+str(i),"temp_then_replace",OLD,value)
        if isinstance(value,bytes): observations[prior]["input"]={"type":"bytes","hex":value.hex()}
    run_case(root,"S08","temp_then_replace",None,False)
    for cid,initial,fail in [("S09",OLD,"write"),("S10",OLD,"partial_write"),("S11",OLD,"pre_commit"),
                             ("S12",None,"partial_write"),("S13",None,"pre_commit")]:
        run_case(root,cid,"temp_then_replace",initial,"ASCII new entire payload",fail)
    remaining=sorted(p.name for p in root.iterdir())
    if not remaining: root.rmdir()
    summary={"experiment":"AR_DESIGN_A1-v1", "python_version":sys.version,"platform":platform.platform(),
        "chosen_strategy":"temp_then_replace", "scenario_count":len(observations),
        "matched_expected_count":sum(o["matches_expected"] for o in observations),
        "scratch_root":str(root),"scratch_remaining":remaining,"scratch_root_removed":not root.exists(),
        "limitations":["mechanism probe, not final module, independent review or QA acceptance",
            "single process and own fictional local files only; no concurrency, hostile paths, network or real refusals",
            "no fsync, crash, power-loss, cleanup-failure or post-commit fault verification"],
        "scenarios":observations}
    print(json.dumps(summary,ensure_ascii=True,sort_keys=True,indent=2))
    return 0 if all(o["matches_expected"] for o in observations) and not remaining else 1

if __name__ == "__main__":
    raise SystemExit(main())
