import copy
import unittest

from repair.domain import RepairError, allowed_transition, validate_new


class DomainTests(unittest.TestCase):
    def payload(self):
        return dict(device_id="  Pump-A  ", category="mechanical",
                    description="  Broken Motor  ", priority="P2", reporter="  Li  ")

    def test_normalizes_without_mutating(self):
        payload = self.payload()
        before = copy.deepcopy(payload)
        result = validate_new(payload)
        self.assertEqual(result, dict(device_id="Pump-A", category="mechanical",
                                     description="Broken Motor", priority="P2", reporter="Li"))
        self.assertEqual(payload, before)
        self.assertIsNot(result, payload)

    def test_text_boundaries_and_enumerations(self):
        for field, limit in (("device_id", 40), ("description", 300), ("reporter", 80)):
            for length in (1, limit):
                with self.subTest(field=field, length=length):
                    payload = self.payload()
                    payload[field] = " \t" + "X" * length + "\n "
                    self.assertEqual(validate_new(payload)[field], "X" * length)
        for category in ("electrical", "mechanical", "network"):
            for priority in ("P1", "P2", "P3"):
                payload = self.payload()
                payload.update(category=category, priority=priority)
                result = validate_new(payload)
                self.assertEqual(result["category"], category)
                self.assertEqual(result["priority"], priority)

    def assert_invalid(self, payload):
        before = copy.deepcopy(payload)
        with self.assertRaises(RepairError) as caught:
            validate_new(payload)
        self.assertEqual(caught.exception.code, "INVALID")
        self.assertTrue(str(caught.exception).strip())
        self.assertEqual(payload, before)

    def test_non_objects_and_wrong_keys(self):
        for payload in (None, [], (), "text", 1, True, {}):
            with self.subTest(payload=payload):
                self.assert_invalid(payload)
        for field in self.payload():
            payload = self.payload()
            del payload[field]
            self.assert_invalid(payload)
        payload = self.payload()
        payload["extra"] = "x"
        self.assert_invalid(payload)

    def test_wrong_field_types(self):
        for field in self.payload():
            for value in (None, True, 1, 1.5, [], {}):
                with self.subTest(field=field, value=value):
                    payload = self.payload()
                    payload[field] = value
                    self.assert_invalid(payload)

    def test_empty_and_overlong_text(self):
        for field, limit in (("device_id", 40), ("description", 300), ("reporter", 80)):
            for value in ("", " \t\n", "X" * (limit + 1)):
                with self.subTest(field=field, value=value):
                    payload = self.payload()
                    payload[field] = value
                    self.assert_invalid(payload)

    def test_strict_enumerations(self):
        for field, values in (("category", ("", "Electrical", "NETWORK", " network ", "other")),
                              ("priority", ("", "p1", "P4", " P1 "))):
            for value in values:
                with self.subTest(field=field, value=value):
                    payload = self.payload()
                    payload[field] = value
                    self.assert_invalid(payload)

    def test_all_state_pairs(self):
        states = ("NEW", "ASSIGNED", "IN_PROGRESS", "AWAITING_ACCEPTANCE", "CLOSED", "REJECTED")
        legal = {("NEW", "ASSIGNED"), ("ASSIGNED", "IN_PROGRESS"),
                 ("IN_PROGRESS", "AWAITING_ACCEPTANCE"),
                 ("AWAITING_ACCEPTANCE", "CLOSED"), ("AWAITING_ACCEPTANCE", "REJECTED")}
        for old in states:
            for new in states:
                with self.subTest(old=old, new=new):
                    self.assertIs(allowed_transition(old, new), (old, new) in legal)

    def test_unknown_or_nonstring_states(self):
        for value in ("unknown", "new", " NEW ", "", None, True, 1, [], {}):
            with self.subTest(value=value):
                self.assertIs(allowed_transition(value, "ASSIGNED"), False)
                self.assertIs(allowed_transition("NEW", value), False)

    def test_error_contract(self):
        for code in ("INVALID", "NOT_FOUND", "CONFLICT"):
            error = RepairError(code, "Readable failure")
            self.assertIsInstance(error, Exception)
            self.assertEqual(error.code, code)
            self.assertEqual(str(error), "Readable failure")


if __name__ == "__main__":
    unittest.main()
