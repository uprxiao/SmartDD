#!/usr/bin/env python3
"""Prepare a private, dependency-free F3 Git fixture and verify its oracle controls."""
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
MILESTONE = Path("docs/里程碑/M17_多Agent编排")
D22 = MILESTONE / "技研/实验/D22-S1/fixture"
REFERENCE = MILESTONE / "验收/证据/D22-S1_统一宿主真实恢复_20261204/actual/source"
TICKETS = [
    ("X", "count_label", "A", "B", ["AC01", "AC02"]),
    ("Y", "batch_totals", "C", "D", ["AC03", "AC04"]),
    ("Z", "stock_state", "C", "D", ["AC05", "AC06"]),
]
EXPECTED_SOURCE = {
    "count_label": ("repair/count_label.py", "tests/test_count_label.py"),
    "batch_totals": ("repair/batch_totals.py", "tests/test_batch_totals.py"),
    "stock_state": ("repair/stock_state.py", "tests/test_stock_state.py"),
}


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")


def result(command, cwd, *, code=0, env):
    process = subprocess.run(command, cwd=cwd, env=env, text=True, capture_output=True, check=False, timeout=30)
    if process.returncode != code:
        raise AssertionError((command, process.returncode, process.stdout, process.stderr))
    return process.stdout.strip()


def main():
    if len(sys.argv) != 2:
        raise SystemExit("usage: python3 prepare.py <SmartDD-checkout>")
    checkout = Path(sys.argv[1]).resolve(strict=True)
    d22 = checkout / D22
    reference = checkout / REFERENCE
    assert HERE.parent == Path("/private/tmp") and HERE.name.startswith("willyou-a058-f3.")
    root = Path(tempfile.mkdtemp(prefix="fixture-", dir=HERE))
    project = root / "author-project"
    oracle = root / "independent-oracle"
    artifacts = root / "fixture-receipts"
    isolated_home = root / "home"
    for directory in (project, oracle, artifacts, isolated_home):
        directory.mkdir(mode=0o700)
    env = {
        "PATH": "/opt/homebrew/bin:/usr/bin:/bin",
        "HOME": str(isolated_home),
        "GIT_CONFIG_NOSYSTEM": "1",
        "GIT_CONFIG_GLOBAL": "/dev/null",
        "GIT_TERMINAL_PROMPT": "0",
        "PYTHONDONTWRITEBYTECODE": "1",
        "LANG": "en_US.UTF-8",
    }
    git_command = shutil.which("git", path=env["PATH"])
    python_command = str(Path(sys.executable).resolve())
    def git(directory, *arguments):
        return result([git_command, *arguments], directory, env=env)
    def configure(directory):
        git(directory, "config", "user.name", "WillYou F3 Fixture")
        git(directory, "config", "user.email", "willyou-f3@example.invalid")
        git(directory, "config", "commit.gpgsign", "false")
        git(directory, "config", "core.hooksPath", "/dev/null")
    def revision(directory):
        return git(directory, "rev-parse", "HEAD")
    def oracle_run(root_dir, name, ids, expected):
        output = artifacts / (name + ".json")
        command = [python_command, str(oracle / "run_oracle.py"), "--project", str(root_dir),
                   "--ac", *ids, "--json-out", str(output)]
        result(command, root, code=0 if expected == len(ids) else 1, env=env)
        report = json.loads(output.read_text())
        assert report["selected"] == ids and report["passed"] == expected and len(report["results"]) == len(ids)
        return report

    for name in ("run_oracle.py", "test_acceptance.py"):
        shutil.copyfile(d22 / "oracle" / name, oracle / name)
    old_scope = json.loads((d22 / "review-test-scope.json").read_text())
    assert sha256((oracle / "test_acceptance.py").read_bytes()).hexdigest() == old_scope["oracleSourceSHA256"]
    now = datetime.now(timezone.utc).replace(microsecond=0)
    expires_at = now + timedelta(hours=72)
    original_spec = (d22 / "spec.md").read_text().replace("D22-S1 ·", "M17 A058 F3 ·", 1)
    for before, after in (("## A ·", "## X ·"), ("## B ·", "## Y ·"), ("## C ·", "## Z ·")):
        assert original_spec.count(before) == 1
        original_spec = original_spec.replace(before, after)
    original_spec += "\n## 本轮 F3 分配\n\n"
    original_spec += f"各票从 {now.isoformat()} 起至 {expires_at.isoformat()} 有效。"
    original_spec += "X 由 A 执行、B 审核；Y 与 Z 共享同一成员实例 C，均由独立成员 D 审核。三票各有两条 AC，无相互依赖。\n"
    (project / "spec.md").write_text(original_spec)
    shutil.copyfile(reference / ".gitignore", project / ".gitignore")

    git(project, "init", "-q", "--template=", "-b", "main")
    configure(project)
    git(project, "add", "--", ".gitignore", "spec.md")
    git(project, "commit", "-q", "-m", "Freeze M17 A058 F3 empty warehouse fixture")
    base = revision(project)
    all_ac = [ac for ticket in TICKETS for ac in ticket[-1]]
    oracle_run(project, "empty-author-base", all_ac, 0)

    control = root / "verified-control-repository"
    control.mkdir(mode=0o700)
    git(control, "init", "-q", "--template=", "-b", "main")
    configure(control)
    git(control, "fetch", "-q", "--no-tags", str(project), "main")
    git(control, "reset", "-q", "--hard", "FETCH_HEAD")
    assert revision(control) == base and git(control, "remote") == ""

    plans = []
    controls = []
    seen_paths = set()
    for ticket, module, author, reviewer, ids in TICKETS:
        paths = EXPECTED_SOURCE[module]
        assert not seen_paths.intersection(paths)
        seen_paths.update(paths)
        wt = root / ("control-worktree-" + ticket)
        branch = "control/" + ticket
        git(control, "worktree", "add", "-q", "-b", branch, str(wt), base)
        assert Path(git(wt, "rev-parse", "--show-toplevel")).resolve() == wt
        for relative in paths:
            target = wt / relative
            target.parent.mkdir(exist_ok=True)
            shutil.copyfile(reference / relative, target)
        git(wt, "add", "--", *paths)
        git(wt, "commit", "-q", "-m", "Frozen D22 control for F3 ticket " + ticket)
        assert git(wt, "rev-parse", "HEAD^") == base
        assert set(git(wt, "diff", "--name-only", base, "HEAD").splitlines()) == set(paths)
        assert not git(wt, "status", "--porcelain")
        oracle_run(wt, "positive-" + ticket, ids, 2)
        foreign_ac = [ac for ac in all_ac if ac not in ids]
        oracle_run(wt, "cross-ticket-negative-" + ticket, foreign_ac, 0)
        author_tests = result([python_command, "-m", "unittest", "discover", "-s", "tests"], wt, env=env)
        plans.append({"ticket": ticket, "module": module, "owner": author, "reviewer": reviewer,
                      "notBefore": now.isoformat(), "expiresAt": expires_at.isoformat(), "acceptance": ids,
                      "paths": paths, "dependencies": []})
        controls.append({"ticket": ticket, "path": str(wt), "branch": branch, "revision": revision(wt),
                         "base": base, "positive": "2/2", "unrelatedControls": "0/4",
                         "authorTestExitCode": 0})

    for control_case in controls:
        git(control, "merge", "-q", "--no-ff", "-m", "Integrate frozen positive control " + control_case["ticket"],
            control_case["branch"])
    oracle_run(control, "integrated-positive", all_ac, 6)
    result([python_command, "-m", "unittest", "discover", "-s", "tests"], control, env=env)
    assert git(project, "status", "--porcelain") == ""
    assert git(project, "remote") == ""
    assert git(project, "branch", "--list").splitlines() == ["* main"]
    assert git(project, "ls-tree", "-r", "--name-only", "HEAD").splitlines() == [".gitignore", "spec.md"]
    assert len(git(project, "worktree", "list").splitlines()) == 1
    write_json(root / "f3-plan.json", {"fixture": "M17-A058 F3", "authorProject": str(project),
        "sameMemberQueue": ["Y", "Z"], "tickets": plans, "initialCommit": base})
    write_json(artifacts / "git-controls.json", {"emptyBase": base, "expectedAuthorTree": [".gitignore", "spec.md"],
        "realControlWorktrees": controls, "integratedControlTree": revision(control), "integrated": "6/6",
        "independentOracle": str(oracle), "python": result([python_command, "--version"], root, env=env),
        "git": git(project, "--version"), "fixtureOnly": True, "formalPass": False})
    good_files = [root / "f3-plan.json", HERE / "prepare.py", *oracle.iterdir(), *artifacts.iterdir()]
    write_json(root / "fixture-manifest.json", {str(file.relative_to(HERE)): sha256(file.read_bytes()).hexdigest()
        for file in sorted(good_files)})
    print(root)
    print("Independent oracle: fresh untouched author base 0/6, each control 2/2 + 0/4 unrelated, integrated control 6/6.")
    print("Three actual control Git worktrees kept separate from the fresh author repository.")
    print("No App, model, login, or production software approval was used.")


if __name__ == "__main__":
    main()
