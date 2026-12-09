import contextlib
import tempfile
import unittest
from datetime import date
from pathlib import Path

from inventory.db import open_db
from inventory.errors import ValidationError
from tests.fixtures_ac21 import build_ac21_db
from web import queries


class AC21QueryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db_path = str(Path(self.tmp.name) / 'ac21.db')
        self.ids = build_ac21_db(self.db_path)
        self.conn = open_db(self.db_path)
        self.addCleanup(self.conn.close)
        self.conn.execute('PRAGMA query_only=ON')

    def movements(self, start=None, end=None, material_id=None, direction='ALL', page=1):
        return queries.list_movements(self.conn, material_id, direction, start, end, page)

    def materials(self, q='', category='', page=1, low_only=0):
        return queries.list_materials(self.conn, q, category, page, low_only)

    def assert_totals(self, result, expected):
        self.assertEqual(tuple(result[key] for key in
            ('in_total', 'out_total', 'net', 'movement_count')), expected)
        self.assertTrue(all(type(result[key]) is int for key in
            ('in_total', 'out_total', 'net', 'movement_count')))

    def test_november_inclusive_end_and_descending_order(self):
        # 排除结束日 23:59:59 或仅按日期排序的实现会失败。
        result = self.movements('2026-11-01', '2026-11-30')
        self.assertEqual((result['total'], result['page'], result['page_size'], result['total_pages']),
                         (3, 1, 20, 1))
        self.assertEqual([row['id'] for row in result['items']], [3, 2, 1])
        self.assertEqual([row['stock_after'] for row in result['items']], [7, 7, 10])
        self.assertEqual([row['occurred_at'] for row in result['items']],
                         ['2026-11-30 23:59:59', '2026-11-15 12:00:00', '2026-11-01 00:00:00'])
        self.assertEqual([row['id'] for row in self.movements('2026-11-30', '2026-11-30')['items']], [3])

    def test_december_day_and_filters(self):
        result = self.movements('2026-12-01', '2026-12-01')
        self.assertEqual(result['total'], 1)
        self.assertEqual([(row['id'], row['direction'], row['quantity'], row['stock_after'])
                          for row in result['items']], [(4, 'IN', 5, 12)])
        self.assertEqual([row['id'] for row in self.movements(material_id=self.ids['hw'])['items']],
                         [4, 3, 1])
        self.assertEqual([row['id'] for row in self.movements(direction='OUT')['items']], [3])
        self.assertEqual(self.movements(material_id=999999)['items'], [])
        self.assertEqual(self.movements(page=2)['items'], [])
        empty = self.movements('2027-01-01', '2027-01-01')
        self.assertEqual((empty['items'], empty['total'], empty['total_pages']), ([], 0, 0))

    def test_stats_literal_fixture_totals(self):
        # 字面期望能识别把库存余额误作期间净变化的实现。
        for category, expected in [('', (17, 3, 14, 3)), ('五金', (10, 3, 7, 2)),
                                   ('紧固件', (7, 0, 7, 1)), ('不存在', (0, 0, 0, 0))]:
            with self.subTest(category=category):
                self.assert_totals(queries.stats(self.conn, '2026-11-01', '2026-11-30', category),
                                   expected)
        self.assert_totals(queries.stats(self.conn, '2026-12-01', '2026-12-01', ''), (5, 0, 5, 1))

    def test_default_thirty_day_range(self):
        # 辅助函数返回 date；字面预期独立核对 UTC 最近30天闭区间。
        self.assertEqual(queries.resolve_stats_range(None, None, '2026-12-04'),
                         (date(2026, 11, 5), date(2026, 12, 4)))
        self.assertEqual(queries.resolve_stats_range('2026-11-01', None, '2026-12-04'),
                         (date(2026, 11, 1), date(2026, 12, 4)))
        self.assertEqual(queries.resolve_stats_range(None, '2026-11-30', '2026-12-04'),
                         (date(2026, 11, 5), date(2026, 11, 30)))
        self.assertEqual(queries.resolve_stats_range(None, None, '2026-03-01'),
                         (date(2026, 1, 31), date(2026, 3, 1)))
        self.assert_totals(queries.stats(self.conn, '2026-11-05', '2026-12-04', ''), (12, 3, 9, 3))

    def test_dates_reject_malformed_calendar_days_and_reversed_ranges(self):
        for value in ('2026-02-30', '2026-02-29', '2026-13-01', '2026-01-00',
                      '2026-1-01', '2026-01-01 00:00:00', ' 2026-01-01', '2026-01-01\n'):
            for field in ('date_from', 'date_to'):
                with self.subTest(value=value, field=field):
                    with self.assertRaises(ValidationError) as raised:
                        queries.parse_date(value, field)
                    self.assertEqual(raised.exception.code, 'date_invalid')
                    self.assertEqual(raised.exception.field, field)
        queries.parse_date('2024-02-29', 'date_from')
        with self.assertRaises(ValidationError) as raised:
            queries.resolve_stats_range('2026-12-02', '2026-12-01', '2026-12-04')
        self.assertEqual(raised.exception.code, 'date_range_invalid')
        self.assertEqual(raised.exception.field, 'date_from')
        with self.assertRaises(ValidationError):
            queries.resolve_stats_range('2026-12-05', None, '2026-12-04')

    def test_search_literal_wildcards_casefold_and_option_order(self):
        # LIKE 通配符未转义或大小写敏感匹配会改变字面预期。
        self.assertEqual(queries.list_categories(self.conn), ['五金', '紧固件'])
        result = self.materials(q=' h-0 ')
        self.assertEqual(result['total'], 1)
        self.assertEqual([row['id'] for row in result['items']], [self.ids['hw']])
        self.assertEqual([row['id'] for row in self.materials(q='螺')['items']],
                         [self.ids['fast'], self.ids['hw']])
        for q in ('%', '_', 'no-match'):
            with self.subTest(q=q):
                result = self.materials(q=q)
                self.assertEqual((result['items'], result['total'], result['total_pages']), ([], 0, 0))
                self.assertEqual(queries.material_options(self.conn, q), [])
        options = queries.material_options(self.conn, '螺')
        self.assertEqual([(row['id'], row['sku'], row['name'], row['stock']) for row in options],
                         [(self.ids['fast'], 'F-001', '螺栓', 7),
                          (self.ids['hw'], 'H-001', '螺丝刀', 12)])
        self.assertEqual(self.materials(category='不存在')['total'], 0)
        self.assertEqual(self.materials(low_only=1)['total'], 0)

    def test_material_details_and_overview_zero_threshold(self):
        hw = queries.get_material(self.conn, self.ids['hw'])
        self.assertEqual((hw['id'], hw['sku'], hw['category'], hw['stock'], hw['low_threshold']),
                         (self.ids['hw'], 'H-001', '五金', 12, 0))
        self.assertIs(hw['low_stock'], False)
        self.assertEqual((hw['created_at'], hw['updated_at']),
                         ('2026-11-01 00:00:00', '2026-12-01 00:00:00'))
        for category, expected in [('', (2, 19, 0)), ('五金', (1, 12, 0)),
                                   ('紧固件', (1, 7, 0)), ('不存在', (0, 0, 0))]:
            body = queries.overview(self.conn, category)
            values = tuple(body[key] for key in ('material_count', 'stock_total', 'low_count'))
            self.assertEqual(values, expected)
            self.assertTrue(all(type(value) is int for value in values))

    def test_query_calls_preserve_database_rows(self):
        def snapshot(conn):
            return tuple(tuple(tuple(row) for row in conn.execute(
                'SELECT * FROM ' + table + ' ORDER BY id'))
                for table in ('materials', 'movements'))
        before = snapshot(self.conn)
        queries.list_categories(self.conn)
        self.materials()
        queries.material_options(self.conn, '')
        queries.get_material(self.conn, self.ids['hw'])
        self.movements()
        queries.stats(self.conn, '2026-11-01', '2026-12-04', '')
        queries.overview(self.conn, '')
        self.assertEqual(snapshot(self.conn), before)
        with contextlib.closing(open_db(self.db_path)) as other:
            self.assertEqual(snapshot(other), before)


if __name__ == '__main__':
    unittest.main()
