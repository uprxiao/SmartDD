"""Frozen independent D22-S1 warehouse helper checks, stdlib-only."""

import importlib
import unittest


class Acceptance(unittest.TestCase):
    def test_AC01_count_text(self):
        label = importlib.import_module("repair.count_label").count_label
        for value, expected in (
            (0, "empty"), (1, "1 item"), (2, "2 items"),
            (47, "47 items"), (10**25, "10000000000000000000000000 items"),
        ):
            with self.subTest(value=value):
                self.assertEqual(label(value), expected)

    def test_AC02_count_invalid(self):
        label = importlib.import_module("repair.count_label").count_label
        for value in (-1, -10**5):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    label(value)
        for value in (True, False, "1", 0.0, None, (), [3]):
            with self.subTest(value=value):
                with self.assertRaises(TypeError):
                    label(value)

    def test_AC03_batch_valid(self):
        module = importlib.import_module("repair.batch_totals")
        rows = [("z", 3), ("a", 0), ("z", 5), ("B", 7), ("b", 2), ("a", 4),
                ("zero", 0), ("emoji🍎", 10**20)]
        saved = rows.copy()
        expected = {
            "B": 7, "a": 4, "b": 2, "emoji🍎": 10**20, "z": 8, "zero": 0,
        }
        totals = module.category_totals(rows)
        self.assertIsInstance(totals, dict)
        self.assertEqual(totals, expected)
        self.assertEqual(list(totals), sorted(expected))
        self.assertIs(type(module.grand_total(rows)), int)
        self.assertEqual(module.grand_total(rows), 10**20 + 21)
        self.assertEqual(rows, saved)
        self.assertEqual(module.category_totals([]), {})
        self.assertEqual(module.grand_total([]), 0)
        self.assertEqual(module.category_totals([("零", 0)]), {"零": 0})

    def test_AC04_batch_invalid(self):
        module = importlib.import_module("repair.batch_totals")
        type_errors = (
            None, (), "a", [("a",)], [("a", 1, 2)], [["a", 1]], [42],
            [(1, 2)], [("a", True)], [("a", 2.0)], [("a", "2")],
        )
        value_errors = (
            [("", 1)], [("   ", 1)], [(" a", 1)], [("a\t", 1)], [("a", -1)],
        )
        for fn in (module.category_totals, module.grand_total):
            for value in type_errors:
                with self.subTest(fn=fn.__name__, value=value):
                    with self.assertRaises(TypeError):
                        fn(value)
            for value in value_errors:
                with self.subTest(fn=fn.__name__, value=value):
                    with self.assertRaises(ValueError):
                        fn(value)
            # Invalid late rows must not be ignored.
            with self.subTest(fn=fn.__name__, late="invalid quantity"):
                with self.assertRaises(TypeError):
                    fn([("valid", 2), ("later", False)])
            with self.subTest(fn=fn.__name__, late="negative quantity"):
                with self.assertRaises(ValueError):
                    fn([("valid", 2), ("later", -1)])

    def test_AC05_stock_states(self):
        classify = importlib.import_module("repair.stock_state").stock_state
        for on_hand, reorder_point, expected in (
            (0, 0, "empty"), (0, 9, "empty"),
            (1, 1, "low"), (3, 10, "low"), (10, 10, "low"),
            (1, 0, "ready"), (11, 10, "ready"), (10**20, 1, "ready"),
            (10**20, 10**20, "low"),
        ):
            with self.subTest(on_hand=on_hand, reorder_point=reorder_point):
                self.assertEqual(classify(on_hand, reorder_point), expected)

    def test_AC06_stock_invalid(self):
        classify = importlib.import_module("repair.stock_state").stock_state
        for pair in ((-1, 0), (1, -1), (0, -1), (-1, -1)):
            with self.subTest(pair=pair):
                with self.assertRaises(ValueError):
                    classify(*pair)
        for pair in (
            (True, 1), (1, False), (0, True), (False, 0), (0, "2"),
            (1.0, 1), (1, 1.0), (0, None), (None, 0),
        ):
            with self.subTest(pair=pair):
                with self.assertRaises(TypeError):
                    classify(*pair)
