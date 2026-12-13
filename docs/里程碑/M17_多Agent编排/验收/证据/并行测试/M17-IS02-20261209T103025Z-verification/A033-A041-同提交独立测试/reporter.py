"""Private fixture adapter for actual local unittest outcomes."""
import importlib.util
import json
import os
import sys
import unittest

case_file, scratch = sys.argv[1:]
case_ids = {
    "test_multi_item_sum": "AUTHOR-01",
    "test_negative_quantity": "AUTHOR-02",
    "test_empty_order": "QA-EMPTY",
    "test_zero_quantity": "QA-ZERO",
    "test_negative_price": "QA-NEGATIVE-PRICE",
}

try:
    scratch_file = os.path.join(scratch, "owned-probe")
    with open(scratch_file, "x", encoding="utf8") as probe:
        probe.write("private scratch reached")
    with open(scratch_file, encoding="utf8") as probe:
        if probe.read() != "private scratch reached":
            raise OSError("scratch read-back did not match")
    os.unlink(scratch_file)
except OSError as error:
    print(f"scratch setup: {type(error).__name__}; errno={error.errno}", file=sys.stderr)
    sys.exit(73)

class Reporter(unittest.TestResult):
    def __init__(self):
        super().__init__()
        self.rows = []

    def addSuccess(self, test):
        super().addSuccess(test)
        self.add_outcome(test, "passed")

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.add_outcome(test, "failed")
        print(f"{test.id()}: {err[1]}", file=sys.stderr)

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self.add_outcome(test, "skipped")

    def add_outcome(self, test, status):
        self.rows.append({"id": case_ids[test.id().rsplit(".", 1)[1]], "status": status})

with open(case_file, "rb") as approved_cases:
    fixed_source = approved_cases.read()
module_spec = importlib.util.spec_from_file_location("approved_fixture_cases", case_file)
module = importlib.util.module_from_spec(module_spec)
sys.path.insert(0, os.getcwd())
exec(compile(fixed_source, case_file, "exec"), module.__dict__)
suite = unittest.defaultTestLoader.loadTestsFromModule(module)
result = Reporter()
suite.run(result)
if result.errors or not result.rows or result.testsRun != len(result.rows):
    print(f"runner adapter could not certify cases: {result.errors}", file=sys.stderr)
    sys.exit(70)
report = {"format": "willyou-software-result-v1", "manifestDigest": os.environ["FIXTURE_MANIFEST_DIGEST"], "cases": result.rows}
print(json.dumps(report, separators=(",", ":")))
sys.exit(1 if result.failures else 0)
