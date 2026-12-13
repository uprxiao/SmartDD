"""Run the F2 author's selected unittest files against the current candidate."""
import argparse
from contextlib import redirect_stdout
from pathlib import Path
import io
import sys
import unittest

GROUPS = {
    "domain": "test_domain_sla.py",
    "storage": "test_storage.py",
    "service-reports": "test_service_reports.py",
    "http": "test_http_api.py",
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("group", choices=(*GROUPS, "all"))
    group = parser.parse_args().group
    names = tuple(GROUPS.values()) if group == "all" else (GROUPS[group],)
    tests_dir = Path(__file__).resolve().parent / "tests"
    outcomes = []
    output = io.StringIO()
    with redirect_stdout(output):
        for name in names:
            if not (tests_dir / name).is_file():
                print(f"Missing author test file: {name}", file=sys.stderr)
                return 1
            suite = unittest.TestLoader().discover(str(tests_dir), pattern=name)
            outcome = unittest.TestResult()
            suite.run(outcome)
            outcomes.append(outcome)

    for outcome, name in zip(outcomes, names):
        if outcome.testsRun == 0 or not outcome.wasSuccessful() or outcome.skipped or outcome.expectedFailures:
            if output.getvalue():
                print(output.getvalue(), file=sys.stderr, end="")
            print(f"Author tests did not fully pass: {name} ({outcome.testsRun} run)", file=sys.stderr)
            for test, detail in outcome.failures + outcome.errors + outcome.skipped + outcome.expectedFailures:
                print(f"{test}: {detail}", file=sys.stderr)
            return 1

    print(f'{{"group":"{group}","verdict":"PASS"}}')
    return 0


if __name__ == "__main__":
    sys.exit(main())
