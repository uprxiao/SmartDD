"""Behavior tests for repair.domain covering AC01-AC03.

Expected values are literal constants chosen independently of the
implementation; tests exercise only the public interface.
"""

import copy
import unittest

from repair.domain import RepairError, allowed_transition, validate_new


VALID = {
    "device_id": "dev-1",
    "category": "electrical",
    "description": "lights flicker",
    "priority": "P2",
    "reporter": "alice",
}

FIELDS = {"device_id", "category", "description", "priority", "reporter"}


def make_valid(**overrides):
    payload = dict(VALID)
    payload.update(overrides)
    return payload


class ValidateNewNormalizationTests(unittest.TestCase):
    """AC01: the five creation fields are normalized without mutating input."""

    def test_returns_exactly_the_five_normalized_fields(self):
        result = validate_new(make_valid())
        self.assertEqual(
            result,
            {
                "device_id": "dev-1",
                "category": "electrical",
                "description": "lights flicker",
                "priority": "P2",
                "reporter": "alice",
            },
        )
        self.assertIsInstance(result, dict)
        self.assertEqual(set(result), FIELDS)

    def test_strips_leading_and_trailing_whitespace(self):
        result = validate_new(
            make_valid(
                device_id="  dev 1  ",
                description="\tbroken fan\n",
                reporter="  bob  ",
            )
        )
        self.assertEqual(result["device_id"], "dev 1")
        self.assertEqual(result["description"], "broken fan")
        self.assertEqual(result["reporter"], "bob")

    def test_preserves_inner_whitespace_and_case(self):
        result = validate_new(
            make_valid(
                device_id="Device-A",
                description="WiFi is Down",
                reporter="Alice Smith",
                category="network",
                priority="P3",
            )
        )
        self.assertEqual(result["device_id"], "Device-A")
        self.assertEqual(result["description"], "WiFi is Down")
        self.assertEqual(result["reporter"], "Alice Smith")
        self.assertEqual(result["category"], "network")
        self.assertEqual(result["priority"], "P3")

    def test_input_object_is_not_modified(self):
        payload = make_valid(
            device_id="  dev-1  ",
            description="  lights  ",
            reporter="  alice  ",
            category="mechanical",
        )
        before = copy.deepcopy(payload)
        validate_new(payload)
        self.assertEqual(payload, before)

    def test_returned_dict_is_a_new_object(self):
        payload = make_valid()
        result = validate_new(payload)
        self.assertIsNot(result, payload)
        result["device_id"] = "mutated"
        self.assertEqual(payload["device_id"], "dev-1")


class ValidateNewRejectionTests(unittest.TestCase):
    """AC02: every malformed creation input raises RepairError(INVALID)."""

    def assert_invalid(self, payload):
        with self.assertRaises(RepairError) as ctx:
            validate_new(payload)
        self.assertEqual(ctx.exception.code, "INVALID")
        self.assertIsInstance(str(ctx.exception), str)
        self.assertTrue(str(ctx.exception).strip())

    def test_non_object_payloads_are_rejected(self):
        for payload in (None, [], ["device_id"], "ticket", 42, 3.14, True, ()):
            with self.subTest(payload=payload):
                self.assert_invalid(payload)

    def test_each_missing_field_is_rejected(self):
        for field in sorted(FIELDS):
            payload = dict(VALID)
            del payload[field]
            with self.subTest(field=field):
                self.assert_invalid(payload)

    def test_extra_fields_are_rejected(self):
        self.assert_invalid(make_valid(extra="nope"))
        self.assert_invalid(make_valid(version=1))
        self.assert_invalid(make_valid(id=1, state="NEW"))

    def test_wrong_field_types_are_rejected(self):
        self.assert_invalid(make_valid(device_id=123))
        self.assert_invalid(make_valid(device_id=None))
        self.assert_invalid(make_valid(device_id=True))
        self.assert_invalid(make_valid(category=1))
        self.assert_invalid(make_valid(category=None))
        self.assert_invalid(make_valid(description=None))
        self.assert_invalid(make_valid(description=5))
        self.assert_invalid(make_valid(priority=["P1"]))
        self.assert_invalid(make_valid(priority=None))
        self.assert_invalid(make_valid(reporter=False))
        self.assert_invalid(make_valid(reporter=80))

    def test_blank_text_fields_are_rejected(self):
        for field in ("device_id", "description", "reporter"):
            for blank in ("", " ", "   ", "\t", "\n  "):
                with self.subTest(field=field, blank=blank):
                    self.assert_invalid(make_valid(**{field: blank}))

    def test_length_boundaries(self):
        result = validate_new(
            make_valid(device_id="a", description="b", reporter="c")
        )
        self.assertEqual(result["device_id"], "a")
        self.assertEqual(result["description"], "b")
        self.assertEqual(result["reporter"], "c")

        result = validate_new(
            make_valid(
                device_id="d" * 40,
                description="e" * 300,
                reporter="f" * 80,
            )
        )
        self.assertEqual(len(result["device_id"]), 40)
        self.assertEqual(len(result["description"]), 300)
        self.assertEqual(len(result["reporter"]), 80)

        self.assert_invalid(make_valid(device_id="d" * 41))
        self.assert_invalid(make_valid(description="e" * 301))
        self.assert_invalid(make_valid(reporter="f" * 81))

    def test_boundaries_are_measured_after_stripping(self):
        accepted = validate_new(make_valid(device_id=" " + "a" * 40 + " "))
        self.assertEqual(accepted["device_id"], "a" * 40)
        self.assert_invalid(make_valid(device_id=" " + "a" * 41 + " "))

    def test_enums_are_strict_and_case_sensitive(self):
        for category in (
            "Electrical",
            "ELECTRICAL",
            "plumbing",
            " electrical ",
            "network ",
            "",
        ):
            with self.subTest(category=category):
                self.assert_invalid(make_valid(category=category))
        for priority in ("p1", "P4", "P0", " P1", "P1 ", "", "high"):
            with self.subTest(priority=priority):
                self.assert_invalid(make_valid(priority=priority))

    def test_all_valid_enum_values_are_accepted(self):
        for category in ("electrical", "mechanical", "network"):
            for priority in ("P1", "P2", "P3"):
                with self.subTest(category=category, priority=priority):
                    result = validate_new(
                        make_valid(category=category, priority=priority)
                    )
                    self.assertEqual(result["category"], category)
                    self.assertEqual(result["priority"], priority)


class AllowedTransitionTests(unittest.TestCase):
    """AC03: only the frozen forward path is allowed."""

    STATES = (
        "NEW",
        "ASSIGNED",
        "IN_PROGRESS",
        "AWAITING_ACCEPTANCE",
        "CLOSED",
        "REJECTED",
    )
    ALLOWED = {
        ("NEW", "ASSIGNED"),
        ("ASSIGNED", "IN_PROGRESS"),
        ("IN_PROGRESS", "AWAITING_ACCEPTANCE"),
        ("AWAITING_ACCEPTANCE", "CLOSED"),
        ("AWAITING_ACCEPTANCE", "REJECTED"),
    }

    def test_forward_path_is_allowed(self):
        for old, new in sorted(self.ALLOWED):
            with self.subTest(old=old, new=new):
                self.assertIs(allowed_transition(old, new), True)

    def test_every_other_state_pair_is_rejected(self):
        for old in self.STATES:
            for new in self.STATES:
                expected = (old, new) in self.ALLOWED
                with self.subTest(old=old, new=new):
                    self.assertIs(allowed_transition(old, new), expected)

    def test_unknown_or_non_string_states_are_rejected(self):
        cases = (
            ("BOGUS", "ASSIGNED"),
            ("NEW", "BOGUS"),
            ("new", "assigned"),
            ("", ""),
            (None, "ASSIGNED"),
            ("NEW", None),
        )
        for old, new in cases:
            with self.subTest(old=old, new=new):
                self.assertIs(allowed_transition(old, new), False)


class RepairErrorTests(unittest.TestCase):
    def test_code_and_readable_message(self):
        err = RepairError("NOT_FOUND", "ticket missing")
        self.assertEqual(err.code, "NOT_FOUND")
        self.assertEqual(str(err), "ticket missing")
        self.assertTrue(str(err).strip())

    def test_is_an_exception(self):
        with self.assertRaises(RepairError):
            raise RepairError("CONFLICT", "stale version")

    def test_supported_codes_are_strings(self):
        for code in ("INVALID", "NOT_FOUND", "CONFLICT"):
            with self.subTest(code=code):
                err = RepairError(code, "message")
                self.assertIsInstance(err.code, str)
                self.assertEqual(err.code, code)


if __name__ == "__main__":
    unittest.main()
