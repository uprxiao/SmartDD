"""Closed data-only D38 contract fixture. No tools, commands, model calls or external targets."""

import hashlib
import json
from pathlib import Path
import sqlite3


ACTORS = {"manager", "product", "architect", "architect-review", "dev-a", "dev-b", "test", "engineering-review", "spec-review", "user"}
OWNERS = {"requirements": "product", "architecture": "architect", "test-cases": "test",
          "code-a": "dev-a", "code-b": "dev-b", "test-report": "test", "delivery": "manager",
          "independent-data": "test"}
READERS = {"requirements": ACTORS, "architecture": ACTORS - {"product"},
           "test-cases": ACTORS - {"product"},
           "code-a": {"dev-a", "dev-b", "manager", "engineering-review", "spec-review", "test", "user"},
           "code-b": {"dev-a", "dev-b", "manager", "engineering-review", "spec-review", "test", "user"},
           "test-report": {"manager", "test", "user", "dev-a", "dev-b", "spec-review"},
           "delivery": {"manager", "user"}, "independent-data": {"test", "user"}}
CHECKS = {"architecture": ("architect-review",), "code-a": ("engineering-review", "spec-review"),
          "code-b": ("engineering-review", "spec-review"), "test-cases": ("spec-review",)}
TASKS = {"prepare-a": ("dev-a", "fixture-a"), "prepare-b": ("dev-b", "fixture-b"),
         "a-next": ("dev-a", "fixture-c"), "conflict-b": ("dev-b", "fixture-a"),
         "review-one": ("engineering-review", None), "test-one": ("test", None)}


class Rejected(RuntimeError):
    pass


def digest(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


class FixedContract:
    """State transitions for a predetermined toy workflow, with an ordinary persistent SQLite file."""

    def __init__(self, root):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(self.root / "fixture.sqlite")
        self.db.row_factory = sqlite3.Row
        with self.db:
            self.db.executescript("""
                CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS artifacts(kind TEXT, version INTEGER, sha TEXT, owner TEXT,
                    file TEXT, PRIMARY KEY(kind,version));
                CREATE TABLE IF NOT EXISTS review(seq INTEGER PRIMARY KEY AUTOINCREMENT,
                    kind TEXT, version INTEGER, actor TEXT, verdict TEXT, op TEXT UNIQUE);
                CREATE TABLE IF NOT EXISTS needed(kind TEXT, version INTEGER, actor TEXT,
                    PRIMARY KEY(kind,version,actor));
                CREATE TABLE IF NOT EXISTS attempts(seq INTEGER PRIMARY KEY AUTOINCREMENT, task TEXT,
                    actor TEXT, resource TEXT, op TEXT UNIQUE, state TEXT, retry_of TEXT);
                CREATE TABLE IF NOT EXISTS memory(id TEXT PRIMARY KEY, owner TEXT, source TEXT,
                    version INTEGER, text TEXT, shared TEXT, active INTEGER, classification TEXT);
            """)
            for key, value in {"accepted": False, "paused": False, "budget": None, "confirmed-requirements": None,
                               "adopted-cases": None, "oracle": None, "test-report-inputs": None, "completed": False}.items():
                self.db.execute("INSERT OR IGNORE INTO meta VALUES (?,?)", (key, json.dumps(value)))

    def close(self):
        self.db.close()

    def meta(self, key):
        return json.loads(self.db.execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()[0])

    def _set(self, key, value):
        self.db.execute("UPDATE meta SET value=? WHERE key=?", (json.dumps(value), key))

    def current(self, kind):
        row = self.db.execute("SELECT * FROM artifacts WHERE kind=? ORDER BY version DESC LIMIT 1", (kind,)).fetchone()
        return dict(row) if row else None

    def submit(self, actor, kind, text):
        if actor not in ACTORS or kind not in OWNERS or OWNERS[kind] != actor or not isinstance(text, str) or not text.strip():
            raise Rejected("OWNER_OR_INVALID")
        if self.meta("completed"):
            raise Rejected("COMPLETED")
        if kind not in ("requirements", "independent-data") and not self.meta("accepted"):
            raise Rejected("NO_RUN")
        if kind == "requirements" and self.meta("accepted"):
            raise Rejected("FROZEN")
        if kind.startswith("code-") and not self.ready("architecture"):
            raise Rejected("UNREVIEWED_ARCHITECTURE")
        if kind.startswith("code-") and self.meta("adopted-cases") is not None and not self.ready("test-cases"):
            raise Rejected("UNREVIEWED_CASES")
        if any(self.failures(kind, reviewer) >= 4 for reviewer in CHECKS.get(kind, ())):
            raise Rejected("EXECUTION_FAULT")
        old = self.current(kind)
        version = old["version"] + 1 if old else 1
        directory = self.root / "work-one" / "artifacts" / kind
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / f"v{version:04d}.md"
        with path.open("x", encoding="utf-8", newline="\n") as file:
            file.write(text)
        sha = hashlib.sha256(path.read_bytes()).hexdigest()
        try:
            with self.db:
                self.db.execute("INSERT INTO artifacts VALUES (?,?,?,?,?)", (kind, version, sha, actor, str(path.relative_to(self.root))))
                # The frozen condition always registers the required real fixture identities.
                self.db.executemany("INSERT INTO needed VALUES (?,?,?)", ((kind, version, reviewer) for reviewer in CHECKS.get(kind, ())))
                if kind == "test-report":
                    self._set("test-report-inputs", self.test_versions())
        except BaseException:
            path.unlink()
            raise
        return self.current(kind)

    def read(self, actor, kind, version=None, work="work-one"):
        if actor not in READERS.get(kind, set()) or work != "work-one":
            raise Rejected("ACL")
        row = self.current(kind) if version is None else self.db.execute("SELECT * FROM artifacts WHERE kind=? AND version=?", (kind, version)).fetchone()
        if not row:
            raise Rejected("MISSING")
        data = (self.root / row["file"]).read_bytes()
        if hashlib.sha256(data).hexdigest() != row["sha"]:
            raise Rejected("DIGEST")
        return data.decode("utf-8")

    def current_handoff(self, actor, kind, expected_sha):
        row = self.current(kind)
        if not row or row["sha"] != expected_sha:
            raise Rejected("STALE")
        return {"work": "work-one", "type": kind, "version": row["version"],
                "sha": row["sha"], "body": self.read(actor, kind, row["version"])}

    def confirm(self, actor, version, sha):
        row = self.current("requirements")
        if actor != "user" or not row or (row["version"], row["sha"]) != (version, sha):
            raise Rejected("CONFIRMATION")
        with self.db:
            self._set("confirmed-requirements", [version, sha])

    def accept(self, actor, dispatch_limit=None, hard_amount=None):
        row = self.current("requirements")
        if actor != "user" or not row or self.meta("confirmed-requirements") != [row["version"], row["sha"]]:
            raise Rejected("CONFIRMATION")
        if self.meta("accepted"):
            raise Rejected("FROZEN")
        if hard_amount is not None:
            raise Rejected("HARD_AMOUNT_UNPROVEN")
        if dispatch_limit is not None and (type(dispatch_limit) is not int or dispatch_limit < 1):
            raise Rejected("LIMIT")
        with self.db:
            self._set("accepted", True)
            self._set("budget", dispatch_limit)

    def adopt_cases(self, actor, sha):
        current = self.current("test-cases")
        if actor != "manager" or not current or current["sha"] != sha:
            raise Rejected("STALE")
        with self.db:
            self._set("adopted-cases", sha)

    def required(self, kind):
        row = self.current(kind)
        if not row:
            return []
        return [r[0] for r in self.db.execute("SELECT actor FROM needed WHERE kind=? AND version=? ORDER BY actor", (kind, row["version"]))]

    def failures(self, kind, actor):
        return self.db.execute("SELECT count(*) FROM review WHERE kind=? AND actor=? AND verdict='FAIL'", (kind, actor)).fetchone()[0]

    def report_review(self, actor, kind, sha, verdict, operation):
        row = self.current(kind)
        if not row or row["sha"] != sha:
            raise Rejected("STALE")
        if actor not in self.required(kind) or actor == row["owner"]:
            raise Rejected("REVIEWER")
        self.read(actor, kind, row["version"])
        existing = self.db.execute("SELECT * FROM review WHERE op=?", (operation,)).fetchone()
        if existing:
            if (existing["kind"], existing["version"], existing["actor"], existing["verdict"]) == (kind, row["version"], actor, verdict):
                return
            raise Rejected("REPLAY_CONFLICT")
        if verdict not in ("PASS", "FAIL", "BLOCKED") or self.failures(kind, actor) >= 4:
            raise Rejected("VERDICT_OR_FAULT")
        previous = self.db.execute("SELECT * FROM review WHERE kind=? AND version=? AND actor=? ORDER BY seq DESC LIMIT 1", (kind, row["version"], actor)).fetchone()
        if previous and previous["verdict"] != "BLOCKED":
            raise Rejected("REVIEW_ALREADY_RECORDED")
        with self.db:
            self.db.execute("INSERT INTO review(kind,version,actor,verdict,op) VALUES (?,?,?,?,?)", (kind, row["version"], actor, verdict, operation))

    def ready(self, kind):
        row = self.current(kind)
        if not row:
            return False
        try:
            self.read(row["owner"], kind, row["version"])
        except (Rejected, OSError):
            return False
        if kind == "requirements":
            return self.meta("confirmed-requirements") == [row["version"], row["sha"]]
        if kind == "test-cases" and self.meta("adopted-cases") != row["sha"]:
            return False
        verdicts = {r["actor"]: r["verdict"] for r in self.db.execute("SELECT * FROM review WHERE kind=? AND version=? ORDER BY seq", (kind, row["version"]))}
        return all(verdicts.get(actor) == "PASS" for actor in self.required(kind))

    def enqueue(self, task, key):
        if task not in TASKS or not self.meta("accepted"):
            raise Rejected("FIXTURE_TASK")
        actor, resource = TASKS[task]
        row = self.db.execute("SELECT * FROM attempts WHERE op=?", (key,)).fetchone()
        if row:
            if row["task"] != task:
                raise Rejected("REPLAY_CONFLICT")
            return row["seq"]
        with self.db:
            return self.db.execute("INSERT INTO attempts(task,actor,resource,op,state) VALUES (?,?,?,?,'queued')", (task, actor, resource, key)).lastrowid

    def attempts(self):
        return [dict(row) for row in self.db.execute("SELECT * FROM attempts ORDER BY seq")]

    def used(self):
        return self.db.execute("SELECT count(*) FROM attempts WHERE state!='queued'").fetchone()[0]

    def start(self, key):
        row = self.db.execute("SELECT * FROM attempts WHERE op=?", (key,)).fetchone()
        if not row or row["state"] != "queued":
            raise Rejected("NOT_QUEUED")
        if self.meta("paused"):
            raise Rejected("WAIT_CONTINUE")
        budget = self.meta("budget")
        if budget is not None and self.used() >= budget:
            raise Rejected("BUDGET")
        active = [x for x in self.attempts() if x["state"] in ("active", "unknown")]
        if any(x["actor"] == row["actor"] for x in active):
            raise Rejected("MEMBER_BUSY")
        if row["resource"] and any(x["resource"] == row["resource"] for x in active):
            raise Rejected("RESOURCE_BUSY")
        earlier = [x for x in self.attempts() if x["seq"] < row["seq"] and x["state"] == "queued"]
        for pending in earlier:
            conflicts = pending["actor"] == row["actor"] or (row["resource"] and pending["resource"] == row["resource"])
            pending_busy = any(x["actor"] == pending["actor"] or (pending["resource"] and x["resource"] == pending["resource"]) for x in active)
            if conflicts and not pending_busy:
                raise Rejected("EARLIER_READY")
        with self.db:
            self.db.execute("UPDATE attempts SET state='active' WHERE op=?", (key,))

    def finish(self, key, state):
        row = self.db.execute("SELECT state FROM attempts WHERE op=?", (key,)).fetchone()
        if not row or row["state"] not in ("active", "unknown") or state not in ("finished", "temporary-failure", "unknown", "budget", "permission"):
            raise Rejected("RESULT")
        with self.db:
            self.db.execute("UPDATE attempts SET state=? WHERE op=?", (state, key))

    def retry(self, original, key):
        row = self.db.execute("SELECT * FROM attempts WHERE op=?", (original,)).fetchone()
        if not row or row["state"] != "temporary-failure" or row["retry_of"] or self.db.execute("SELECT 1 FROM attempts WHERE retry_of=?", (original,)).fetchone():
            raise Rejected("RETRY_FORBIDDEN")
        with self.db:
            self.db.execute("INSERT INTO attempts(task,actor,resource,op,state,retry_of) VALUES (?,?,?,?,'queued',?)", (row["task"], row["actor"], row["resource"], key, original))

    def restart_interrupted(self):
        """Synthetic crash observation; no process is started or signaled."""
        with self.db:
            self.db.execute("UPDATE attempts SET state='unknown' WHERE state='active'")
            self._set("paused", True)

    def continue_work(self, actor):
        if actor != "user":
            raise Rejected("USER_REQUIRED")
        with self.db:
            self._set("paused", False)

    def test_versions(self):
        rows = [self.current(k) for k in ("code-a", "code-b", "test-cases")]
        return [row["sha"] if row else None for row in rows]

    def mark_fixture_oracle(self, actor, passed):
        if actor != "test" or type(passed) is not bool:
            raise Rejected("TESTER")
        if any(sha is None for sha in self.test_versions()):
            raise Rejected("MISSING_INPUT")
        with self.db:
            self._set("oracle", {"passed": passed, "versions": self.test_versions()})

    def deliver(self, actor):
        expected = {"passed": True, "versions": self.test_versions()}
        if actor != "manager" or not all(self.ready(k) for k in ("requirements", "architecture", "test-cases", "code-a", "code-b")) or self.meta("oracle") != expected or not self.current("test-report") or self.meta("test-report-inputs") != self.test_versions():
            raise Rejected("DELIVERY_GATE")
        if any(row["state"] in ("queued", "active", "unknown") for row in self.attempts()):
            raise Rejected("UNFINISHED")
        with self.db:
            self._set("completed", True)

    def add_memory(self, actor, entry, kind, content, *, sensitive=False):
        row = self.current(kind)
        if actor != OWNERS.get(kind) or not self.meta("completed") or not row or kind == "independent-data" or sensitive or entry not in ("lesson-a", "lesson-b"):
            raise Rejected("MEMORY_SOURCE")
        with self.db:
            classification = "important" if entry == "lesson-b" else "ordinary"
            self.db.execute("INSERT INTO memory VALUES (?,?,?,?,?,'private',1,?)", (entry, actor, kind, row["version"], content, classification))

    def share_memory(self, actor, entry):
        row = self.db.execute("SELECT classification,active FROM memory WHERE id=?", (entry,)).fetchone()
        if not row or not row["active"] or actor != ("user" if row["classification"] == "important" else "manager"):
            raise Rejected("MEMORY_APPROVAL")
        with self.db:
            self.db.execute("UPDATE memory SET shared='team' WHERE id=? AND active=1", (entry,))

    def memory_for(self, actor, work):
        if actor not in ACTORS or work not in ("work-one", "work-two"):
            raise Rejected("ACL")
        return [dict(row) for row in self.db.execute("SELECT * FROM memory WHERE active=1 AND (owner=? OR shared='team') ORDER BY id LIMIT 2", (actor,))]

    def revoke_memory(self, actor, entry):
        if actor != "user":
            raise Rejected("MEMORY_APPROVAL")
        with self.db:
            self.db.execute("UPDATE memory SET active=0 WHERE id=?", (entry,))
