import unittest

from repair.stock_state import stock_state


class StockStateTests(unittest.TestCase):
    def test_states_and_boundaries(self):
        cases = [
            (0, 0, "empty"),
            (0, 10, "empty"),
            (1, 2, "low"),
            (2, 2, "low"),
            (3, 2, "ready"),
            (1, 0, "ready"),
            (10**100, 10**100, "low"),
            (10**100 + 1, 10**100, "ready"),
            (10**100 - 1, 10**100, "low"),
        ]
        for on_hand, reorder_point, expected in cases:
            with self.subTest(on_hand=on_hand, reorder_point=reorder_point):
                self.assertEqual(stock_state(on_hand, reorder_point), expected)

    def test_wrong_types_for_each_argument(self):
        for invalid in (True, False, None, 1.0, "1", [], {}, (), complex(1)):
            with self.subTest(argument="on_hand", value=invalid):
                with self.assertRaises(TypeError):
                    stock_state(invalid, 5)
            for on_hand in (0, 1):
                with self.subTest(on_hand=on_hand, reorder_point=invalid):
                    with self.assertRaises(TypeError):
                        stock_state(on_hand, invalid)

    def test_negative_arguments(self):
        for negative in (-1, -(10**100)):
            with self.subTest(on_hand=negative):
                with self.assertRaises(ValueError):
                    stock_state(negative, 5)
            for on_hand in (0, 1):
                with self.subTest(on_hand=on_hand, reorder_point=negative):
                    with self.assertRaises(ValueError):
                        stock_state(on_hand, negative)


if __name__ == "__main__":
    unittest.main()
