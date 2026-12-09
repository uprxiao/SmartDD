import copy
import unittest

from repair.batch_totals import category_totals, grand_total


class BatchTotalsTests(unittest.TestCase):
    def test_totals_sort_case_duplicates_zero_and_no_mutation(self):
        rows = [('z', 3), ('a', 4), ('A', 2), ('z', 5), ('zero', 0)]
        original = copy.deepcopy(rows)
        result = category_totals(rows)
        self.assertEqual(result, {'A': 2, 'a': 4, 'z': 8, 'zero': 0})
        self.assertEqual(list(result), ['A', 'a', 'z', 'zero'])
        self.assertEqual(grand_total(rows), 14)
        self.assertEqual(rows, original)

    def test_empty(self):
        self.assertEqual(category_totals([]), {})
        self.assertEqual(grand_total([]), 0)

    def test_large_and_unicode_values(self):
        rows = [('中', 10**100), ('é', 0), ('中', 1)]
        self.assertEqual(category_totals(rows), {'é': 0, '中': 10**100 + 1})
        self.assertEqual(list(category_totals(rows)), ['é', '中'])
        self.assertEqual(grand_total(rows), 10**100 + 1)

    def test_wrong_container_types(self):
        for function in (category_totals, grand_total):
            for rows in (None, (), {}, '', iter([]), 0, True):
                with self.subTest(function=function.__name__, rows=rows):
                    with self.assertRaises(TypeError):
                        function(rows)

    def test_wrong_rows_and_fields_including_later_rows(self):
        bad_rows = [None, ['a', 1], 'ab', (), ('a',), ('a', 1, 2),
                    (None, 1), (1, 1), (True, 1), ('a', None),
                    ('a', '1'), ('a', 1.0), ('a', True), ('a', False)]
        for function in (category_totals, grand_total):
            for row in bad_rows:
                for rows in ([row], [('valid', 0), row]):
                    with self.subTest(function=function.__name__, rows=rows):
                        original = copy.deepcopy(rows)
                        with self.assertRaises(TypeError):
                            function(rows)
                        self.assertEqual(rows, original)

    def test_invalid_values_including_later_rows(self):
        for function in (category_totals, grand_total):
            for row in [('', 1), (' ', 1), ('\t\n', 1), (' a', 1),
                        ('a ', 1), ('\na', 1), ('a\u2003', 1), ('a', -1)]:
                for rows in ([row], [('valid', 0), row]):
                    with self.subTest(function=function.__name__, rows=rows):
                        original = copy.deepcopy(rows)
                        with self.assertRaises(ValueError):
                            function(rows)
                        self.assertEqual(rows, original)

    def test_internal_whitespace_is_valid(self):
        rows = [('a b', 1), ('a\tb', 2)]
        self.assertEqual(category_totals(rows), {'a\tb': 2, 'a b': 1})
        self.assertEqual(grand_total(rows), 3)


if __name__ == '__main__':
    unittest.main()
