#!/usr/bin/env python3
"""Local Codex protocol catalogue probe; no thread/start, turn/start, account or model call."""
import argparse
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import selectors
import signal
import subprocess
import tempfile
import time

def skill(root, name):
    folder = root / name
    folder.mkdir(parents=True)
    (folder / "SKILL.md").write_text(f"---\nname: {name}\ndescription: A harmless research fixture about documentation.\n---\nRead the example documentation.\n", encoding="utf-8")
    return folder

def minimal_env(home, state):
    home.mkdir()
    state.mkdir()
    proxy = "http://127.0.0.1:1"
    return {"PATH": os.environ["PATH"], "HOME": str(home), "CODEX_HOME": str(state),
            "TMPDIR": str(home), "LANG": "en_US.UTF-8", "HTTP_PROXY": proxy,
            "HTTPS_PROXY": proxy, "ALL_PROXY": proxy, "NO_PROXY": "", "http_proxy": proxy,
            "https_proxy": proxy, "all_proxy": proxy, "no_proxy": "",
            "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null"}

def probe(binary, root, project, label):
    home, state = root / f"home-{label}", root / f"state-{label}"
    env = minimal_env(home, state)
    private = root / f"private-{label}"
    names = ["m17-rt-role", "m17-rt-project-rule", f"m17-rt-node-{label}"]
    roots = [skill(private, n) for n in names]
    log = root / f"stderr-{label}.txt"
    outcome = {"label": label, "expected": names, "rpc_calls": [], "ok": False}
    with log.open("wb") as stderr:
        proc = subprocess.Popen([binary, "app-server", "-c", "features.hooks=false",
                                 "-c", "features.plugins=false", "-c", "features.remote_plugin=false"],
                                cwd=project, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                stderr=stderr, start_new_session=True)
        seq, buffer = 0, b""
        sel = selectors.DefaultSelector()
        sel.register(proc.stdout, selectors.EVENT_READ)
        def rpc(method, params, notify=False):
            nonlocal seq, buffer
            seq += 1
            msg = {"jsonrpc": "2.0", "method": method, "params": params}
            if not notify:
                msg["id"] = seq
            proc.stdin.write((json.dumps(msg) + "\n").encode())
            proc.stdin.flush()
            outcome["rpc_calls"].append(method)
            if notify:
                return
            deadline = time.monotonic() + 15
            while time.monotonic() < deadline:
                if b"\n" not in buffer:
                    if not sel.select(max(0, deadline - time.monotonic())):
                        break
                    chunk = os.read(proc.stdout.fileno(), 65536)
                    if not chunk:
                        raise RuntimeError("RPC ended")
                    buffer += chunk
                    continue
                line, buffer = buffer.split(b"\n", 1)
                response = json.loads(line)
                if response.get("id") == seq:
                    if "error" in response:
                        raise RuntimeError(str(response["error"]))
                    return response["result"]
            raise TimeoutError(method)
        try:
            rpc("initialize", {"clientInfo": {"name": "m17-catalog-probe", "version": "1"},
                               "capabilities": {"experimentalApi": True}})
            rpc("initialized", {}, notify=True)
            raw = rpc("skills/list", {"cwds": [str(project)]})
            outcome["before"] = sorted(s["name"] for d in raw["data"] for s in d.get("skills", [])
                                       if s["name"].startswith("m17-rt-") and s.get("enabled", True))
            rpc("skills/extraRoots/set", {"extraRoots": [str(p) for p in roots]})
            raw = rpc("skills/list", {"cwds": [str(project)]})
            items = [s for d in raw["data"] for s in d.get("skills", []) if s["name"].startswith("m17-rt-")]
            outcome["after"] = [{"name": s["name"], "path": s["path"], "enabled": s.get("enabled", True)} for s in items]
            outcome["private_exact"] = all(sum(s["name"] == n and s.get("enabled", True) and
                                                   s["path"] == str(p / "SKILL.md") for s in items) == 1 and
                                               sum(s["name"] == n and s.get("enabled", True) for s in items) == 1
                                               for n, p in zip(names, roots))
            other = "b" if label == "a" else "a"
            outcome["other_node_absent"] = not any(s["name"] == f"m17-rt-node-{other}" for s in items)
            outcome["ordinary_native_visible"] = any(s["name"] == "m17-rt-native-extra" and s.get("enabled", True) for s in items)
            outcome["ok"] = outcome["private_exact"] and outcome["other_node_absent"]
        except Exception as exc:
            outcome["error"] = str(exc)
        finally:
            sel.close()
            proc.stdin.close()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid, signal.SIGTERM)
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    os.killpg(proc.pid, signal.SIGKILL)
                    proc.wait(timeout=3)
            outcome["process_exit"] = proc.returncode
    outcome["stderr_bytes"] = log.stat().st_size
    outcome["stderr_sha256"] = hashlib.sha256(log.read_bytes()).hexdigest()
    return outcome

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--codex", required=True)
    parser.add_argument("--private-root", required=True, type=Path)
    parser.add_argument("--result", required=True, type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="catalog-", dir=args.private_root) as tmp:
        root = Path(tmp).resolve()
        project = root / "project"
        project.mkdir()
        skill(project / ".agents" / "skills", "m17-rt-native-extra")
        version_home, version_state = root / "version-home", root / "version-state"
        version = subprocess.check_output([args.codex, "--version"], cwd=project,
                                          env=minimal_env(version_home, version_state), text=True, timeout=15).strip()
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda label: probe(args.codex, root, project, label), ["a", "b"]))
        result = {"scope": "Actual local catalogue only, no model or Agent turn", "version": version,
                  "results": results, "fixture_removed": False}
    result["fixture_removed"] = not root.exists()
    args.result.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if all(r["ok"] for r in results) else 1

if __name__ == "__main__":
    raise SystemExit(main())
