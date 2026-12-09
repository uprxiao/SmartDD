"""Author self-test for SW_CODE_A1 v1, grouped by frozen acceptance ID."""

import json

from todo_sample import TodoStore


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
        else:
            self.equal(label, expected.__name__, {"returned": returned})


def record(key, title, status="todo"):
    return {"id": key, "title": title, "status": status}


def listing(items, todo=0, doing=0, done=0):
    return {"items": items, "count": len(items),
            "counts": {"todo": todo, "doing": doing, "done": done}}


def create_same(c):
    store = TodoStore()
    first = store.create("\t 同  名\u2003\n")
    second = store.create("同  名")
    a, b = first["id"], second["id"]
    c.equal("IDs nonempty str, distinct", [True, True, True],
            [isinstance(a, str) and bool(a), isinstance(b, str) and bool(b), a != b])
    c.equal("first returned record", record(a, "同  名"), first)
    c.equal("second returned record", record(b, "同  名"), second)
    c.equal("both in creation order", listing([record(a, "同  名"), record(b, "同  名")], todo=2), store.list())
    c.equal("update second by ID", record(b, "同  名", "done"), store.set_status(b, "done"))
    c.equal("independent same-name records", listing([record(a, "同  名"), record(b, "同  名", "done")], todo=1, done=1), store.list())
    c.equal("earlier returned snapshot unchanged", record(b, "同  名"), second)


def isolation(c):
    one, two = TodoStore(), TodoStore()
    a = one.create("one")["id"]
    c.equal("second instance still empty", listing([]), two.list())
    b = two.create("two")["id"]
    two.set_status(b, "done")
    c.equal("first instance unchanged", listing([record(a, "one")], todo=1), one.list())
    c.equal("second instance records", listing([record(b, "two", "done")], done=1), two.list())


def create_invalid(c, title, error):
    store = TodoStore()
    key = store.create("kept")["id"]
    c.rejects("create " + repr(title), error, lambda: store.create(title))
    c.equal("all records and counts unchanged", listing([record(key, "kept")], todo=1), store.list())


def transition(c, previous, next_state):
    store = TodoStore()
    a = store.create("left")["id"]
    b = store.create("target")["id"]
    d = store.create("right")["id"]
    store.set_status(b, previous)
    expected_before = listing([record(a, "left"), record(b, "target", previous), record(d, "right")],
                              todo=2 + (previous == "todo"), doing=int(previous == "doing"), done=int(previous == "done"))
    c.equal("transition precondition", expected_before, store.list())
    expected_after = listing([record(a, "left"), record(b, "target", next_state), record(d, "right")],
                             todo=2 + (next_state == "todo"), doing=int(next_state == "doing"), done=int(next_state == "done"))
    c.equal("updated record", record(b, "target", next_state), store.set_status(b, next_state))
    c.equal("whole store after transition", expected_after, store.list())


def invalid_update(c, key_mode, state, error):
    store = TodoStore()
    a = store.create("kept")["id"]
    b = store.create("other")["id"]
    store.set_status(b, "doing")
    key = a if key_mode == "existing" else (a + b + ":missing" if key_mode == "missing" else False)
    c.rejects(f"set_status({key!r}, {state!r})", error, lambda: store.set_status(key, state))
    c.equal("all records and counts unchanged", listing([record(a, "kept"), record(b, "other", "doing")], todo=1, doing=1), store.list())


def filter_case(c, mode, indices):
    store = TodoStore()
    a, b, d, e, f = [store.create(title)["id"] for title in ("a", "b", "c", "d", "e")]
    store.set_status(b, "done")
    store.set_status(d, "doing")
    store.set_status(f, "done")
    ordered = [record(a, "a"), record(b, "b", "done"), record(d, "c", "doing"),
               record(e, "d"), record(f, "e", "done")]
    actual = store.list() if mode == "omitted" else store.list(mode)
    c.equal("query result", listing([ordered[i] for i in indices], todo=2, doing=1, done=2), actual)


def invalid_filter(c, status, error):
    store = TodoStore()
    key = store.create("kept")["id"]
    c.rejects("list " + repr(status), error, lambda: store.list(status))
    c.equal("query failure leaves store unchanged", listing([record(key, "kept")], todo=1), store.list())


def snapshots(c):
    store = TodoStore()
    created = store.create("before")
    a = created["id"]
    created.update(id="caller", title="caller", status="done")
    c.equal("create result is detached", listing([record(a, "before")], todo=1), store.list())
    updated = store.set_status(a, "doing")
    updated["status"] = "done"
    c.equal("update result is detached", listing([record(a, "before", "doing")], doing=1), store.list())
    result = store.list("doing")
    result["items"][0]["title"] = "caller"
    c.equal("listed record is detached", listing([record(a, "before", "doing")], doing=1), store.list())
    result["items"].clear()
    result["counts"]["todo"] = 99
    result["count"] = -1
    c.equal("list containers are detached", listing([record(a, "before", "doing")], doing=1), store.list())


def empty(c, mode, populated):
    store = TodoStore()
    if populated:
        key = store.create("one")["id"]
        store.set_status(key, "doing")
    c.equal("empty items and full counts", listing([], doing=int(populated)),
            store.list() if mode == "omitted" else store.list(mode))


def main():
    statuses = ("todo", "doing", "done")
    groups = {
        "E-SW-01": [("same-title", create_same, ()), ("store-isolation", isolation, ())],
        "E-SW-02": [(repr(value), create_invalid, (value, error)) for value, error in
                    [("", ValueError), ("\t \u2003\n", ValueError), (None, TypeError),
                     (b"title", TypeError), (False, TypeError), (42, TypeError)]],
        "E-SW-03": [(f"{a}->{b}", transition, (a, b)) for a in statuses for b in statuses],
        "E-SW-04": [(label, invalid_update, (key, value, error)) for label, key, value, error in [
            ("invalid-string", "existing", "Done", ValueError), ("no-trimming", "existing", " done ", ValueError),
            ("invalid-type", "existing", [], TypeError), ("type-before-enum", "bad-type", "invalid", TypeError),
            ("id-type-even-with-valid-status", "bad-type", "done", TypeError)]],
        "E-SW-05": [("unknown-id", invalid_update, ("missing", "todo", KeyError)),
                    ("enum-before-lookup", invalid_update, ("missing", "invalid", ValueError)),
                    ("type-before-lookup", invalid_update, ("missing", None, TypeError))],
        "E-SW-06": [(str(mode), filter_case, (mode, indices)) for mode, indices in
                    [("omitted", (0, 1, 2, 3, 4)), (None, (0, 1, 2, 3, 4)), ("todo", (0, 3)),
                     ("doing", (2,)), ("done", (1, 4))]] + [
                         ("invalid-filter-type", invalid_filter, (False, TypeError)),
                         ("invalid-filter-string", invalid_filter, ("DONE", ValueError)), ("snapshots", snapshots, ())],
        "E-SW-07": [(f"empty:{mode}", empty, (mode, False)) for mode in ("omitted", None, *statuses)] +
                   [("no-match", empty, ("done", True))],
    }
    passed = True
    for case_id, scenarios in groups.items():
        subcases = []
        for name, test, args in scenarios:
            checks = Checks()
            try:
                test(checks, *args)
            except Exception as exc:
                checks.equal("unexpected exception", None, {"type": type(exc).__name__, "message": str(exc)})
            ok = bool(checks.rows) and all(row["match"] for row in checks.rows)
            subcases.append(dict(name=name, status="PASS" if ok else "FAIL", checks=checks.rows))
        ok = all(row["status"] == "PASS" for row in subcases)
        passed &= ok
        print(json.dumps(dict(caseId=case_id, status="PASS" if ok else "FAIL",
                              actualSubcaseCount=len(subcases), subcases=subcases)))
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
