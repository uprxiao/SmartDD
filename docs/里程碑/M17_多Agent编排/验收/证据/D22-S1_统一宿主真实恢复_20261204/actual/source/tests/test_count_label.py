import unittest

from repair.count_label import count_label


class CountLabelTests(unittest.TestCase):
    def test_fixed_labels(self):
        cases = [
            (0, "empty"),
            (1, "1 item"),
            (2, "2 items"),
            (42, "42 items"),
            (10**30, "1000000000000000000000000000000 items"),
        ]
        for count, expected in cases:
            with self.subTest(count=count):
                self.assertEqual(count_label(count), expected)

    def test_negative_integers(self):
        for count in (-1, -2, -(10**30)):
            with self.subTest(count=count):
                with self.assertRaises(ValueError):
                    count_label(count)

    def test_wrong_types_including_booleans(self):
        for count in (True, False, None, 0.0, 1.0, -1.0, "1", "", [], {}, (), b"1", 1j):
            with self.subTest(count=count):
                with self.assertRaises(TypeError):
                    count_label(count)


if __name__ == "__main__":
    unittest.main()
