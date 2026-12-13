import importlib
import json
import os
import sys
import unittest
from pathlib import Path

mode, dependency = sys.argv[1:]
sys.path.insert(0, dependency)
try:
    module = importlib.import_module("will_you_a107_exact")
except ModuleNotFoundError as error:
    print(f"Dependency resolution: {type(error).__name__} ({error.name})", file=sys.stderr)
    sys.exit(78)

if Path(module.__file__).resolve() != Path(dependency) / "will_you_a107_exact.py":
    sys.exit(79)

sys.path.insert(0, os.getcwd())
from totals import invoice_total
case_id = os.environ["A107_CASE_ID"]

class IndependentInvoice(unittest.TestCase):
    def test_current_label(self):
        expected = '库存 📦 "货架" \\ ' + ("331" if mode == "business-fail" else "330")
        self.assertEqual(module.label(invoice_total([120, 30], [2, 3])), expected)

result = unittest.TestResult()
unittest.defaultTestLoader.loadTestsFromTestCase(IndependentInvoice).run(result)
if result.testsRun != 1 or result.errors or result.skipped:
    print(f"Unexpected unittest status: {result.errors}", file=sys.stderr)
    sys.exit(70)

rows = [{"id": case_id, "status": "failed" if result.failures else "passed"}]
if mode == "wrong-schema":
    rows = {"unexpected": rows}
report = {"format": "willyou-software-result-v1", "manifestDigest": os.environ["A107_MANIFEST"], "cases": rows}
body = (json.dumps(report, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf8")
if mode == "truncated":
    sys.stdout.buffer.write(body[:len(body) // 2])
    sys.stdout.buffer.flush()
    sys.exit(0)

# Force a transport boundary inside a Unicode scalar. No timer or decoder
# determines when the second half is written.
position = body.index("📦".encode()) + 2
sys.stdout.buffer.write(body[:position])
sys.stdout.buffer.flush()
if sys.stdin.buffer.read(1) != b"+":
    sys.exit(71)
sys.stdout.buffer.write(body[position:])
sys.stdout.buffer.flush()
if result.failures:
    print(result.failures[0][1], file=sys.stderr)
sys.exit(1 if result.failures else 0)
