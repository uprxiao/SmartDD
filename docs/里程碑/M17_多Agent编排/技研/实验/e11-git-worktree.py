#!/usr/bin/env python3
"""M17 E11: isolated local-Git experiment, not a WorkflowEngine or acceptance test."""
import argparse
import concurrent.futures
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import platform
import shlex
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import traceback

CHECKS = {
    "E11-01": "冻结源提交与后续主分支推进分离；主仓库没有远端",
    "E11-02": "专属集成 worktree 与两独立执行 worktree 固定在同一冻结基线",
    "E11-03": "两独立成果真实提交且内容互不污染",
    "E11-04": "前置任务虽各有提交，旧基线/只含第一份成果时依赖准入拒绝",
    "E11-05": "依赖执行 worktree 从已同时包含两项前置成果的精确集成提交创建",
    "E11-06": "依赖成果及两前置成果合入专属集成版本；版本可精确引用且可验证",
    "E11-07": "冲突导致集成及证据就绪判定阻塞；未决时不能形成合格版本",
    "E11-08": "预先定义的显式冲突处理后产生新集成提交；历史版证据不会通过新版本",
    "E11-09": "两个独立验证工作树引用相同冻结的新集成提交及相同产物哈希",
    "E11-10": "主工作区 branch、HEAD、索引、tracked/staged/untracked 状态及内容完全不变",
    "E11-11": "仅清理本轮已登记的独占工作区和夹具；所有本轮路径均消失",
}
MARKER = "M17_E11_EXPERIMENT_FIXTURE"
DATE = "2026-01-01T00:00:00Z"


def utc():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def file_digest(p):
    return digest(p.read_bytes())


def read_manifest(directory):
    items = {}
    for line in (directory / "SHA256.txt").read_text().splitlines():
        wanted, name = line.split(maxsplit=1)
        path = directory / name
        have = file_digest(path)
        if have != wanted:
            raise RuntimeError("Frozen input hash mismatch: " + name)
        items[name] = have
    if set(items) != {"需求.md", "技术方案.md"}:
        raise RuntimeError("Unexpected frozen input manifest scope")
    return items


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", required=True, type=Path, help="new evidence directory (must not exist)")
    ap.add_argument("--input", required=True, type=Path, help="frozen docs with SHA256.txt")
    args = ap.parse_args()
    out = args.out.resolve()
    if out.exists():
        ap.error("--out must not already exist")
    if not out.parent.is_dir():
        ap.error("--out parent directory must already exist")
    out.mkdir()
    shutil.copyfile(Path(__file__).resolve(), out / "experiment_e11.py")
    start = time.monotonic()
    result = {
        "schema": "m17-e11-git-probe-v1",
        "scope": "R19/E11; supplements E02/E04 via actual local Git versions only",
        "startedAtUtc": utc(),
        "commandEntry": "python3 experiment_e11.py --out <new-evidence-dir> --input <frozen-input-dir>",
        "environment": {
            "platform": platform.platform(),
            "machine": platform.machine(),
            "python": sys.version.split()[0],
            "git": None,
        },
        "frozenInputs": {},
        "fixture": {},
        "checks": [],
        "commits": {},
        "evidence": {},
        "failure": None,
    }
    fixture = None
    repo = None
    worktrees = []
    log_lock = threading.Lock()
    commands = out / "commands.log.txt"
    cleanup = {
        "schema": "m17-e11-cleanup-v1",
        "ownedFixture": None,
        "registeredWorktrees": [],
        "removed": [],
        "remaining": [],
        "gitCommonDirectoryInfo": None,
        "errors": [],
    }
    before_main = None
    env = {}

    def log(text):
        with log_lock:
            with commands.open("a", encoding="utf-8") as f:
                f.write(text.rstrip() + "\n")

    def check(key, cond, actual):
        result["checks"].append({
            "id": key, "criterion": CHECKS[key],
            "status": "passed" if cond else "failed", "actual": actual,
        })
        if not cond:
            raise AssertionError(key + " " + CHECKS[key])

    def guard(root):
        path = Path(root).resolve()
        if fixture is None or not path.is_relative_to(fixture.resolve()):
            raise RuntimeError("Refusing Git operation outside the owned fixture")
        return path

    def git(root, *args, expected=(0,), raw=False):
        path = guard(root)
        command = ["/usr/bin/git", "--no-pager", "-C", str(path), *map(str, args)]
        t0 = time.monotonic_ns()
        p = subprocess.run(command, env=env, capture_output=True, timeout=45)
        t1 = time.monotonic_ns()
        out_text = p.stdout.decode("utf-8", "replace").rstrip()
        err_text = p.stderr.decode("utf-8", "replace").rstrip()
        log(json.dumps({"kind": "git", "argv": shlex.join(command),
                        "startMonotonicNs": t0, "endMonotonicNs": t1,
                        "exit": p.returncode, "stdout": out_text,
                        "stderr": err_text}, ensure_ascii=False))
        if p.returncode not in expected:
            raise RuntimeError(f"Unexpected git exit {p.returncode} for {args}: {err_text}")
        if raw:
            return p
        return out_text

    def git_path(root, name):
        p = Path(git(root, "rev-parse", "--git-path", name))
        return guard(p if p.is_absolute() else Path(root) / p)

    def head(root):
        return git(root, "rev-parse", "HEAD")

    def parent_commits(root, sha):
        return git(root, "show", "-s", "--format=%P", sha).split()

    def add_tree(name, commit, branch=None):
        path = guard(fixture / name)
        args = ["worktree", "add", "--quiet"]
        if branch:
            args.extend(["-b", branch])
        else:
            args.append("--detach")
        git(repo, *args, str(path), commit)
        worktrees.append(path)
        return path

    def write(root, name, contents):
        path = guard(Path(root) / name)
        path.write_text(contents, encoding="utf-8")
        return path

    def read(root, name):
        return guard(Path(root) / name).read_text(encoding="utf-8")

    def commit(root, tracked_files, message):
        git(root, "add", "--", *tracked_files)
        git(root, "commit", "--quiet", "-m", message)
        return head(root)

    def contains(root, candidate, required):
        # This is a candidate dependency admission assertion, not the WillYou runtime.
        missing = []
        for sha in required:
            git(root, "cat-file", "-e", sha + "^{commit}")
            test = git(root, "merge-base", "--is-ancestor", sha, candidate,
                       expected=(0, 1), raw=True)
            if test.returncode == 1:
                missing.append(sha)
        return {"claimedVersion": candidate,
                "requiredCommitShas": list(required),
                "missingCommitShas": missing,
                "allowed": not missing}

    def ready(root, required):
        current = head(root)
        missing = contains(root, current, required)["missingCommitShas"]
        merge_started = git_path(root, "MERGE_HEAD").exists()
        unmerged = git(root, "ls-files", "-u")
        status = git(root, "status", "--porcelain=v1")
        return {"head": current, "missingCommitShas": missing,
                "mergeInProgress": merge_started, "unmerged": unmerged,
                "status": status,
                "allowed": not missing and not merge_started and not unmerged and not status}

    def main_snapshot():
        files = ["api.txt", "ui.txt", "config.txt", "tracked.txt", "staged.txt",
                 "user-advance.txt", "user-private-note.txt"]
        return {
            "branch": git(repo, "symbolic-ref", "--short", "HEAD"),
            "head": head(repo),
            "indexSha256": file_digest(git_path(repo, "index")),
            "porcelainV1ZHex": git(repo, "status", "--porcelain=v1", "-z",
                                  raw=True).stdout.hex(),
            "unstagedDiffSha256": digest(git(repo, "diff", "--binary",
                                             raw=True).stdout),
            "stagedDiffSha256": digest(git(repo, "diff", "--cached", "--binary",
                                           raw=True).stdout),
            "fileSha256": {name: file_digest(repo / name) for name in files},
        }

    try:
        result["frozenInputs"] = read_manifest(args.input.resolve())
        fixture = Path(tempfile.mkdtemp(prefix="owned-fixture-", dir=out)).resolve()
        marker = fixture / MARKER
        marker.write_text("owner=" + str(out) + "\n", encoding="utf-8")
        cleanup["ownedFixture"] = str(fixture)
        home = fixture / "isolated-home"
        home.mkdir()
        template = fixture / "empty-git-template"
        template.mkdir()
        hooks = fixture / "empty-hooks"
        hooks.mkdir()
        repo = fixture / "user-main"
        repo.mkdir()
        env = {
            "PATH": "/usr/bin:/bin", "HOME": str(home), "XDG_CONFIG_HOME": str(home / ".config"),
            "LC_ALL": "C", "LANG": "C", "TZ": "UTC",
            "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null",
            "GIT_TERMINAL_PROMPT": "0", "GIT_OPTIONAL_LOCKS": "0",
            "GIT_AUTHOR_DATE": DATE, "GIT_COMMITTER_DATE": DATE,
        }
        result["environment"]["git"] = git(repo, "--version")
        result["fixture"] = {"root": str(fixture), "main": str(repo),
                             "isolatedHome": str(home), "externalNetworkCommands": []}
        git(repo, "init", "--quiet", "--initial-branch=main", "--template=" + str(template))
        for key, value in [
            ("user.name", "M17 E11 Fixture"), ("user.email", "m17-e11@example.invalid"),
            ("core.autocrlf", "false"), ("commit.gpgsign", "false"),
            ("gc.auto", "0"), ("core.hooksPath", str(hooks)),
        ]:
            git(repo, "config", "--local", key, value)
        initial = {
            "api.txt": "api=base\n", "ui.txt": "ui=base\n",
            "config.txt": "theme=default\n", "tracked.txt": "committed\n",
            "staged.txt": "committed\n",
        }
        for name, body in initial.items():
            write(repo, name, body)
        source = commit(repo, list(initial), "base")
        write(repo, "user-advance.txt", "new user-only committed file\n")
        main_advanced = commit(repo, ["user-advance.txt"], "main advances after source freeze")
        # Preserve staged, unstaged, and untracked state while the workflow runs.
        write(repo, "tracked.txt", "private unstaged work\n")
        write(repo, "staged.txt", "private staged work\n")
        git(repo, "add", "--", "staged.txt")
        write(repo, "user-private-note.txt", "untracked user note\n")
        before_main = main_snapshot()
        result["commits"].update(frozenSource=source, userMainAdvanced=main_advanced)
        result["evidence"]["mainBefore"] = before_main
        remotes = git(repo, "remote", "-v")
        check("E11-01",
              source != main_advanced and parent_commits(repo, main_advanced) == [source]
              and before_main["head"] == main_advanced and not remotes,
              {"frozenSource": source, "advancedMain": main_advanced, "remotes": remotes})

        integrated = add_tree("workflow-integration", source, "m17/integration")
        t1 = add_tree("ticket-1", source, "m17/t1")
        t2 = add_tree("ticket-2", source, "m17/t2")
        actual_heads = {p.name: head(p) for p in (integrated, t1, t2)}
        actual_branches = {p.name: git(p, "symbolic-ref", "--short", "HEAD")
                           for p in (integrated, t1, t2)}
        private_paths = {p.name: git(p, "rev-parse", "--show-toplevel")
                         for p in (integrated, t1, t2)}
        main_private_checks = {
            p.name: {
                "advancedMainOnlyFilePresent": (p / "user-advance.txt").exists(),
                "untrackedMainFilePresent": (p / "user-private-note.txt").exists(),
                "trackedBaseEqual": read(p, "tracked.txt") == initial["tracked.txt"],
                "stagedBaseEqual": read(p, "staged.txt") == initial["staged.txt"],
            } for p in (integrated, t1, t2)
        }
        check("E11-02",
              set(actual_heads.values()) == {source}
              and set(actual_branches.values()) == {"m17/integration", "m17/t1", "m17/t2"}
              and len(set(private_paths.values())) == 3
              and all(not x["advancedMainOnlyFilePresent"] and not x["untrackedMainFilePresent"]
                      and x["trackedBaseEqual"] and x["stagedBaseEqual"]
                      for x in main_private_checks.values()),
              {"heads": actual_heads, "branches": actual_branches, "paths": private_paths,
               "mainPrivateChecks": main_private_checks})

        # The two worktrees coexist and use separate indexes/branches. Their benign local
        # edit+commit work is launched via a barrier; this does not measure host scheduling.
        barrier = threading.Barrier(2)
        def ticket_worker(root, filename, body, message):
            barrier.wait(timeout=10)
            started = time.monotonic_ns()
            write(root, filename, body)
            sha = commit(root, [filename], message)
            return {"root": str(root), "commit": sha, "startedMonotonicNs": started,
                    "endedMonotonicNs": time.monotonic_ns()}
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            a = pool.submit(ticket_worker, t1, "api.txt", "api=frontend-ready\n", "ticket 1 API")
            b = pool.submit(ticket_worker, t2, "ui.txt", "ui=consumer-ready\n", "ticket 2 UI")
            a_result, b_result = a.result(timeout=50), b.result(timeout=50)
        c1, c2 = a_result["commit"], b_result["commit"]
        result["commits"].update(ticket1=c1, ticket2=c2)
        overlap = min(a_result["endedMonotonicNs"], b_result["endedMonotonicNs"]) > max(
            a_result["startedMonotonicNs"], b_result["startedMonotonicNs"])
        content_checks = {
            "t1ApiChanged": read(t1, "api.txt") == "api=frontend-ready\n",
            "t1UiUnchanged": read(t1, "ui.txt") == initial["ui.txt"],
            "t2UiChanged": read(t2, "ui.txt") == "ui=consumer-ready\n",
            "t2ApiUnchanged": read(t2, "api.txt") == initial["api.txt"],
        }
        check("E11-03",
              c1 != c2 and parent_commits(t1, c1) == [source]
              and parent_commits(t2, c2) == [source] and all(content_checks.values()),
              {"ticket1": a_result, "ticket2": b_result, "editCommitIntervalsOverlap": overlap,
               "parents": {c1: parent_commits(t1, c1), c2: parent_commits(t2, c2)},
               "contentChecks": content_checks})

        # Both commits exist, but the dependency worker must not be started from an
        # unrelated/old checkout. Preflight checks actual commit ancestry.
        rejected_old = contains(integrated, source, [c1, c2])
        git(integrated, "merge", "--no-ff", "--no-edit", c1)
        integrated_a = head(integrated)
        rejected_partial = contains(integrated, integrated_a, [c1, c2])
        t3_absent = not (fixture / "ticket-3").exists()
        branch_absent = not git(repo, "branch", "--list", "m17/t3")
        check("E11-04",
              not rejected_old["allowed"] and set(rejected_old["missingCommitShas"]) == {c1, c2}
              and not rejected_partial["allowed"] and rejected_partial["missingCommitShas"] == [c2]
              and t3_absent and branch_absent,
              {"oldVersion": rejected_old, "partialVersion": rejected_partial,
               "ticket3CreatedBeforeAdmission": not (t3_absent and branch_absent)})

        git(integrated, "merge", "--no-ff", "--no-edit", c2)
        base_for_t3 = head(integrated)
        accepted = contains(integrated, base_for_t3, [c1, c2])
        if not accepted["allowed"]:
            raise RuntimeError("Dependency admission refused")
        t3 = add_tree("ticket-3", base_for_t3, "m17/t3")
        t3_before_head = head(t3)
        actual_inputs = {"api.txt": read(t3, "api.txt"), "ui.txt": read(t3, "ui.txt")}
        result["commits"].update(integrationAfterTicket1=integrated_a,
                                 dependencyInputCommit=base_for_t3, ticket3InitialHead=t3_before_head)
        check("E11-05",
              t3_before_head == base_for_t3 and accepted["allowed"]
              and contains(t3, t3_before_head, [c1, c2])["allowed"]
              and t3_before_head != source
              and actual_inputs == {"api.txt": "api=frontend-ready\n", "ui.txt": "ui=consumer-ready\n"}
              and not (t3 / "user-advance.txt").exists(),
              {"admission": accepted, "worktreeHead": t3_before_head,
               "actualInputFileSha256": {k: digest(v.encode()) for k, v in actual_inputs.items()}})

        write(t3, "integration-notes.txt", actual_inputs["api.txt"] + actual_inputs["ui.txt"])
        c3 = commit(t3, ["integration-notes.txt"], "ticket 3 consumes both earlier outputs")
        git(integrated, "merge", "--ff-only", c3)
        prior_integration = head(integrated)
        required_initial = [c1, c2, c3]
        first_gate = ready(integrated, required_initial)
        result["commits"].update(ticket3=c3, preConflictIntegration=prior_integration)
        old_evidence = {"kind": "actual-local-artifact-check", "targetCommitSha": prior_integration,
                        "artifactSha256": file_digest(integrated / "integration-notes.txt")}
        check("E11-06",
              parent_commits(t3, c3) == [base_for_t3]
              and prior_integration == c3 and first_gate["allowed"]
              and read(integrated, "integration-notes.txt") ==
              "api=frontend-ready\nui=consumer-ready\n",
              {"integration": first_gate, "evidence": old_evidence})

        # Conflict probe on a subsequent pair of benign, independent changes.
        t4 = add_tree("ticket-conflict-left", prior_integration, "m17/conflict-left")
        t5 = add_tree("ticket-conflict-right", prior_integration, "m17/conflict-right")
        write(t4, "config.txt", "theme=blue\n")
        left = commit(t4, ["config.txt"], "left ordinary configuration change")
        write(t5, "config.txt", "theme=green\n")
        right = commit(t5, ["config.txt"], "right ordinary configuration change")
        git(integrated, "merge", "--no-ff", "--no-edit", left)
        before_conflict_attempt = head(integrated)
        failed = git(integrated, "merge", "--no-ff", "--no-edit", right, expected=(1,), raw=True)
        conflict_gate = ready(integrated, required_initial + [left, right])
        conflict_paths = git(integrated, "diff", "--name-only", "--diff-filter=U").splitlines()
        result["commits"].update(conflictLeft=left, conflictRight=right,
                                 integrationBeforeConflictingMerge=before_conflict_attempt)
        check("E11-07",
              failed.returncode == 1 and head(integrated) == before_conflict_attempt
              and conflict_gate["mergeInProgress"] and bool(conflict_gate["unmerged"])
              and conflict_paths == ["config.txt"] and not conflict_gate["allowed"]
              and right in conflict_gate["missingCommitShas"],
              {"mergeExit": failed.returncode, "unresolvedPaths": conflict_paths,
               "candidateGate": conflict_gate,
               "checkpoint": "No automatic commit, merge completion or readiness certification at this point."})

        # Explicit, predetermined resolution of this disposable fixture only.
        # It demonstrates the Git primitive, not user approval or policy of real conflicts.
        log(json.dumps({"kind": "explicit-fixture-resolution",
                        "reason": "predeclared disposable test resolution after blocked checkpoint",
                        "path": "config.txt", "value": "theme=blue-green"},
                       ensure_ascii=False))
        write(integrated, "config.txt", "theme=blue-green\n")
        final_integration = commit(integrated, ["config.txt"], "explicit fixture conflict resolution")
        required = required_initial + [left, right]
        final_gate = ready(integrated, required)
        historical_current = old_evidence["targetCommitSha"] == final_integration
        result["commits"]["finalIntegration"] = final_integration
        check("E11-08",
              final_integration != prior_integration and final_gate["allowed"]
              and parent_commits(integrated, final_integration) == [before_conflict_attempt, right]
              and read(integrated, "config.txt") == "theme=blue-green\n"
              and not historical_current,
              {"explicitResolution": "theme=blue-green (fixture-only)",
               "newCandidateGate": final_gate, "oldEvidence": old_evidence,
               "oldEvidenceCurrent": historical_current,
               "newIntegrationParents": parent_commits(integrated, final_integration)})

        verify_t = add_tree("verification-test-read", final_integration)
        verify_r = add_tree("verification-review-read", final_integration)
        targets = {}
        for p in (verify_t, verify_r):
            targets[p.name] = {
                "path": str(p), "head": head(p),
                "configSha256": file_digest(p / "config.txt"),
                "artifactSha256": file_digest(p / "integration-notes.txt"),
                "dirty": git(p, "status", "--porcelain=v1"),
                "requiredCommitsPresent": contains(p, head(p), required)["allowed"],
            }
        check("E11-09",
              len({v["path"] for v in targets.values()}) == 2
              and all(v["head"] == final_integration and not v["dirty"]
                      and v["requiredCommitsPresent"]
                      and v["configSha256"] == file_digest(integrated / "config.txt")
                      and v["artifactSha256"] == file_digest(integrated / "integration-notes.txt")
                      for v in targets.values()),
              {"frozenTarget": final_integration, "verificationPaths": targets,
               "limitation": "Real Git detached worktrees and file hashes, not AI review/test receipts"})
        after = main_snapshot()
        result["evidence"]["mainAfterBeforeCleanup"] = after
        remotes_after = git(repo, "remote", "-v")
        check("E11-10", before_main == after and not remotes_after,
              {"allMainSnapshotFieldsEqual": before_main == after,
               "head": after["head"], "branch": after["branch"],
               "indexSha256": after["indexSha256"], "remotes": remotes_after})

    except BaseException as exc:
        result["failure"] = {"class": type(exc).__name__, "message": str(exc)}
        log(traceback.format_exc())
    finally:
        # All cleanup paths are from this invocation. Even on failure, never remove a path
        # outside the fixture rooted beneath the newly created evidence directory.
        try:
            if fixture is not None:
                if not (fixture / MARKER).is_file() or fixture.parent.resolve() != out:
                    raise RuntimeError("Owned fixture guard failed; retained directory for inspection")
                if repo and (repo / ".git").exists():
                    cleanup["gitCommonDirectoryInfo"] = git(repo, "rev-parse", "--git-common-dir")
                    cleanup["registeredWorktrees"] = git(repo, "worktree", "list", "--porcelain").splitlines()
                    # First try normal removal of worktrees, never force-removing a path
                    # not created and tracked in this exact invocation.
                    for p in reversed(worktrees):
                        guard(p)
                        if p.exists():
                            response = git(repo, "worktree", "remove", str(p),
                                           expected=(0, 1, 128), raw=True)
                            cleanup["removed"].append({"path": str(p), "gitRemoveExit": response.returncode})
                    cleanup["remainingRegisteredBeforeFixtureRemoval"] = git(
                        repo, "worktree", "list", "--porcelain").splitlines()
                    if before_main is not None:
                        final_main = main_snapshot()
                        result["evidence"]["mainAfterWorktreeRemoval"] = final_main
                        if final_main != before_main:
                            raise RuntimeError("Main snapshot changed during worktree removal")
                shutil.rmtree(fixture)
                cleanup["fixtureRemoved"] = not fixture.exists()
                cleanup["remaining"] = [str(p) for p in worktrees + [fixture] if p.exists()]
        except BaseException as exc:
            cleanup["errors"].append(str(exc))
            log(traceback.format_exc())
            if result["failure"] is None:
                result["failure"] = {"class": type(exc).__name__, "message": str(exc)}
        if fixture is not None:
            cleanup["remaining"] = [str(p) for p in worktrees + [fixture] if p.exists()]
        cleanup["finishedAtUtc"] = utc()
        cleanup_good = bool(fixture is not None and cleanup.get("fixtureRemoved")
                            and not cleanup["remaining"] and not cleanup["errors"])
        result["checks"].append({
            "id": "E11-11", "criterion": CHECKS["E11-11"],
            "status": "passed" if cleanup_good else "failed",
            "actual": {"fixtureRemoved": cleanup.get("fixtureRemoved", False),
                       "remaining": cleanup["remaining"], "errors": cleanup["errors"]},
        })
        completed = {item["id"] for item in result["checks"]}
        for key, criterion in CHECKS.items():
            if key not in completed:
                result["checks"].append({"id": key, "criterion": criterion,
                                         "status": "not_executed", "actual": None})
        result["checks"].sort(key=lambda x: x["id"])
        result["status"] = ("passed" if result["failure"] is None and
                            all(c["status"] == "passed" for c in result["checks"]) else "failed")
        result["counts"] = {s: sum(c["status"] == s for c in result["checks"])
                            for s in ("passed", "failed", "not_executed")}
        result["finishedAtUtc"] = utc()
        result["elapsedSeconds"] = round(time.monotonic() - start, 3)
        result["boundaries"] = [
            "Only local disposable Git and standard Python filesystem assertions",
            "The commit-ancestry/readiness functions are candidate checks, not existing SmartDD host code",
            "No actual Agent, model, Skill, network, user repository, shared resource lease, or product persistence",
            "Equal-version detached worktrees prove immutable Git checkout feasibility, not native read-only permissions or independent model review",
            "Explicit conflict resolution is hard-coded fixture data after a blocked checkpoint; real conflict policy remains for product/architecture review",
            "No automatic merge back to the user main branch, push, or release",
        ]
        for filename, data in [("result.json", result), ("cleanup.json", cleanup)]:
            (out / filename).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                                        encoding="utf-8")
        manifest = {"files": [{"path": p.name, "sha256": file_digest(p)}
                              for p in sorted(out.iterdir()) if p.is_file()]}
        (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
                                           encoding="utf-8")
        print(json.dumps({"status": result["status"], "counts": result["counts"],
                          "elapsedSeconds": result["elapsedSeconds"],
                          "evidence": str(out)}, ensure_ascii=False))
    return 0 if result["status"] == "passed" else 1


if __name__ == "__main__":
    sys.exit(main())
