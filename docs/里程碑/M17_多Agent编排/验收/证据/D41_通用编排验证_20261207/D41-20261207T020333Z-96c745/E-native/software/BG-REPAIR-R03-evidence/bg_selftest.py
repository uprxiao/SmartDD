"""Author self-test for BG_REPAIR_A1 v1 against the frozen legal-input cases."""
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

CASES = [
    ('E-BG-01', 'list', (), 0),
    ('E-BG-02', 'list', ('todo', 'doing', 'todo', 'doing'), 0),
    ('E-BG-02-doing', 'list', ('doing',), 0),
    ('E-BG-03', 'list', ('todo', 'done', 'doing'), 1),
    ('E-BG-04', 'list', ('done', 'todo', 'doing', 'done', 'done'), 3),
    ('E-BG-04-control', 'list', ('done', 'todo', 'done'), 2),
    ('E-BG-05', 'tuple', ('doing', 'done', 'todo', 'done'), 2),
    ('E-BG-05-empty', 'tuple', (), 0),
    ('E-BG-05-control', 'tuple', ('done', 'todo', 'done'), 2),
]
EXPECTED_SOURCE_SHA = 'b87b1cc1fcb1611ab24ae3753015669784fb0b2461d799dcfe37e100ea22706f'


def main():
    path = Path(__file__).absolute().with_name("count_done_fixed.py")
    if not sys.dont_write_bytecode or path.resolve() != path:
        raise RuntimeError("unexpected execution boundary")
    source = path.read_bytes()
    digest = hashlib.sha256(source).hexdigest()
    if digest != EXPECTED_SOURCE_SHA or Path(importlib.util.cache_from_source(str(path))).exists():
        raise RuntimeError("unexpected repair source or pre-existing cache")
    spec = importlib.util.spec_from_file_location("count_done_fixed", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    actual_path = Path(module.count_done.__code__.co_filename)
    if actual_path != path or Path(module.__file__) != path or path.read_bytes() != source:
        raise RuntimeError("bound handler did not match the repair source")
    results = []
    for case_id, kind, values, expected in CASES:
        states = list(values) if kind == "list" else tuple(values)
        initial_type, before = type(states), list(states)
        try:
            returned = module.count_done(states)
        except Exception as exc:
            actual = {"exceptionType": type(exc).__name__, "message": str(exc)}
            matches = False
        else:
            actual = {"returned": returned if type(returned) in (int, bool, str, float, type(None)) else repr(returned),
                      "returnType": type(returned).__name__}
            matches = type(returned) is int and returned == expected
        after = list(states)
        unchanged = type(states) is initial_type and before == list(values) == after
        results.append(dict(caseId=case_id, inputType=kind, input=list(values), expected=expected,
                            expectedReturnType="int", actual=actual, inputBefore=before, inputAfter=after,
                            inputTypeBefore=initial_type.__name__, inputTypeAfter=type(states).__name__,
                            inputUnchanged=unchanged, status="PASS" if matches and unchanged else "FAIL"))
    passed = sum(row["status"] == "PASS" for row in results)
    print(json.dumps(dict(handler=dict(path=str(actual_path), sha256=digest, bytes=len(source)),
                          importPath=module.__file__, bytecodeDisabled=sys.dont_write_bytecode,
                          pythonVersion=sys.version, actualCaseCount=len(results), passed=passed,
                          failed=len(results)-passed, cases=results)))
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
