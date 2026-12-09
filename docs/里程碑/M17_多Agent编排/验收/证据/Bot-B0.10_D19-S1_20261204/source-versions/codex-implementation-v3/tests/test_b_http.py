import concurrent.futures
import contextlib
import datetime as dt
import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

from inventory.db import check_invariants, open_db
from tests.fixtures_ac21 import build_ac21_db
from web.server import create_server


class HTTPContractTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db_path = str(Path(self.tmp.name) / 'inventory.db')
        self.ids = build_ac21_db(self.db_path)
        self.now = dt.datetime(2026, 12, 4, 8, 0, 0, tzinfo=dt.timezone.utc)
        self.server = create_server(self.db_path, port=0, clock=lambda: self.now)
        self.addCleanup(self.server.server_close)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.stop_server)
        self.base = 'http://127.0.0.1:%d' % self.server.server_address[1]
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def stop_server(self):
        self.server.shutdown()
        self.thread.join(timeout=5)
        self.assertFalse(self.thread.is_alive())

    def request(self, method, path, payload=None, raw=None):
        if raw is None and payload is not None:
            raw = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        req = urllib.request.Request(self.base + path, data=raw, method=method,
                                     headers={'Content-Type': 'application/json'})
        try:
            response = self.opener.open(req, timeout=10)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            status = response.code
            headers = response.headers
            body = response.read()
        self.assertEqual(headers.get('Content-Type'), 'application/json; charset=utf-8')
        self.assertEqual(headers.get('Cache-Control'), 'no-store')
        return status, json.loads(body.decode('utf-8')), body

    def get(self, path, **params):
        if params:
            path += '?' + urllib.parse.urlencode(params)
        status, body, _ = self.request('GET', path)
        self.assertEqual(status, 200, body)
        self.assertIs(body['ok'], True)
        return body

    def snapshot(self):
        with contextlib.closing(open_db(self.db_path)) as conn:
            return tuple(tuple(tuple(row) for row in conn.execute(
                'SELECT * FROM ' + table + ' ORDER BY id'))
                for table in ('materials', 'movements'))

    def assert_invariants(self):
        with contextlib.closing(open_db(self.db_path)) as conn:
            self.assertEqual(check_invariants(conn), [])

    def assert_error(self, result, status, code, field=None):
        actual_status, body, _ = result
        self.assertEqual(actual_status, status, body)
        self.assertIs(body['ok'], False)
        error = body['error']
        self.assertEqual(error['code'], code)
        self.assertIsInstance(error['message'], str)
        self.assertTrue(error['message'])
        self.assertIsInstance(error['details'], dict)
        if field is not None:
            self.assertEqual(error['field'], field)
        return error

    def create(self, sku='NEW-001', threshold=0):
        result = self.request('POST', '/api/materials', {
            'request_id': str(uuid.uuid4()), 'sku': sku, 'name': '新物料',
            'category': '测试', 'low_threshold': threshold})
        self.assertEqual(result[0], 201, result[1])
        self.assertIs(result[1]['ok'], True)
        self.assertEqual(result[1]['material']['stock'], 0)
        return result[1]['material']['id']

    def test_ac21_queries_and_current_classification(self):
        self.assertEqual(self.get('/api/categories')['categories'], ['五金', '紧固件'])
        materials = self.get('/api/materials', q=' h-0 ', category='五金', low_only='0')
        self.assertEqual(materials['total'], 1)
        self.assertEqual(materials['items'][0]['id'], self.ids['hw'])
        self.assertEqual(self.get('/api/materials', q='%')['total'], 0)
        self.assertEqual([x['id'] for x in self.get('/api/material-options', q='螺')['items']],
                         [self.ids['fast'], self.ids['hw']])
        moves = self.get('/api/movements', date_from='2026-11-01', date_to='2026-11-30')
        self.assertEqual(moves['total'], 3)
        self.assertEqual([x['id'] for x in moves['items']], [3, 2, 1])
        self.assertEqual([x['stock_after'] for x in moves['items']], [7, 7, 10])
        self.assertEqual([x['id'] for x in self.get('/api/movements',
            date_from='2026-11-30', date_to='2026-11-30')['items']], [3])
        december = self.get('/api/movements', date_from='2026-12-01', date_to='2026-12-01')
        self.assertEqual([(x['id'], x['direction'], x['quantity'], x['stock_after'])
                          for x in december['items']], [(4, 'IN', 5, 12)])
        defaults = self.get('/api/stats')
        self.assertEqual((defaults['date_from'], defaults['date_to'], defaults['category']),
                         ('2026-11-05', '2026-12-04', None))
        self.assertEqual(tuple(defaults[k] for k in ('in_total', 'out_total', 'net', 'movement_count')),
                         (12, 3, 9, 3))
        hw = self.get('/api/materials/%d' % self.ids['hw'])['material']
        result = self.request('PUT', '/api/materials/%d' % self.ids['hw'], {
            'request_id': str(uuid.uuid4()), 'sku': hw['sku'], 'name': hw['name'],
            'category': '紧固件', 'low_threshold': 12})
        self.assertEqual(result[0], 200, result[1])
        self.assertIs(result[1]['material']['low_stock'], True)
        for category, expected in [('紧固件', (17, 3, 14, 3)), ('五金', (0, 0, 0, 0))]:
            stats = self.get('/api/stats', date_from='2026-11-01', date_to='2026-11-30',
                             category=category)
            self.assertEqual(tuple(stats[k] for k in ('in_total', 'out_total', 'net', 'movement_count')),
                             expected)
        self.assertEqual(self.get('/api/overview')['low_count'], 1)
        self.assertEqual([x['id'] for x in self.get('/api/materials', low_only='1')['items']],
                         [self.ids['hw']])
        self.assert_invariants()

    def test_overview_empty_category_ignores_dates_and_returns_integers(self):
        for params, expected in [({}, (2, 19, 0)), ({'category': '五金'}, (1, 12, 0)),
                                 ({'category': '不存在'}, (0, 0, 0))]:
            body = self.get('/api/overview', date_from='bad', date_to='also-bad', **params)
            values = tuple(body[k] for k in ('material_count', 'stock_total', 'low_count'))
            self.assertEqual(values, expected)
            self.assertTrue(all(type(value) is int for value in values))
        self.assertEqual(self.get('/api/materials', low_only='1')['total'], 0)

    def test_pagination_total_and_out_of_range(self):
        for number in range(25):
            self.create('P-%03d' % number)
        second = self.get('/api/materials', page='2')
        self.assertEqual((second['page'], second['page_size'], second['total'], second['total_pages']),
                         (2, 20, 27, 2))
        self.assertEqual(len(second['items']), 7)
        self.assertEqual([x['sku'] for x in second['items']],
                         ['P-018', 'P-019', 'P-020', 'P-021', 'P-022', 'P-023', 'P-024'])
        beyond = self.get('/api/materials', page='3')
        self.assertEqual(beyond['items'], [])
        self.assertEqual(beyond['total'], 27)
        empty = self.get('/api/materials', q='no-matching-sku')
        self.assertEqual((empty['items'], empty['total'], empty['total_pages']), ([], 0, 0))
        self.assertEqual(self.get('/api/movements', material_id='999999')['items'], [])

    def test_query_errors_and_read_only_routes(self):
        cases = [('/api/materials', {'page': value}, 'page_invalid', None)
                 for value in ('0', '-1', '1.5', 'abc', ' 1 ', '١')]
        cases += [('/api/materials', {'low_only': 'true'}, 'low_only_invalid', None),
                  ('/api/materials', {'q': 'x' * 101}, 'q_too_long', None),
                  ('/api/material-options', {'q': 'x' * 101}, 'q_too_long', None),
                  ('/api/movements', {'direction': 'in'}, 'direction_invalid', None),
                  ('/api/movements', {'page': '0'}, 'page_invalid', None)]
        for path in ('/api/movements', '/api/stats'):
            cases.extend([(path, {'date_from': '2026-02-30'}, 'date_invalid', 'date_from'),
                          (path, {'date_to': '2026-1-01'}, 'date_invalid', 'date_to'),
                          (path, {'date_from': '2026-12-02', 'date_to': '2026-12-01'},
                           'date_range_invalid', 'date_from')])
        before = self.snapshot()
        for path, params, code, field in cases:
            with self.subTest(path=path, params=params):
                error = self.assert_error(self.request('GET', path + '?' +
                    urllib.parse.urlencode(params)), 400, code, field)
                if code == 'date_range_invalid':
                    self.assertEqual(error['message'], '起始日期不能晚于结束日期')
        self.assert_error(self.request('GET', '/api/materials/999999'), 404, 'material_not_found')
        error = self.assert_error(self.request('GET', '/api/no-such-route'), 404, 'route_not_found')
        self.assertEqual(error['message'], '接口不存在')
        for method in ('PUT', 'DELETE'):
            with self.subTest(method=method, path='/api/movements/1'):
                error = self.assert_error(self.request(method, '/api/movements/1', {}),
                                          404, 'route_not_found')
                self.assertEqual(error['message'], '接口不存在')
        for method, path in [('PUT', '/api/movements'), ('DELETE', '/api/movements'),
                             ('POST', '/api/stats')]:
            with self.subTest(method=method, path=path):
                self.assert_error(self.request(method, path, {}), 405, 'method_not_allowed')
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(self.get('/api/materials', q=' ' + 'x' * 100 + ' ')['total'], 0)

    def test_direct_invalid_writes_leave_materials_and_movements_unchanged(self):
        for path in ('/api/stock-in', '/api/stock-out'):
            for quantity in (0, -1, 2.5, '2.5', '', None, True):
                with self.subTest(path=path, quantity=quantity):
                    before = self.snapshot()
                    self.assert_error(self.request('POST', path, {
                        'request_id': str(uuid.uuid4()), 'material_id': self.ids['hw'],
                        'quantity': quantity}), 400, 'quantity_invalid')
                    self.assertEqual(self.snapshot(), before)
        material = {'request_id': str(uuid.uuid4()), 'sku': 'VALID-001', 'name': '有效物料',
                    'category': '五金', 'low_threshold': 0}
        stock = {'request_id': str(uuid.uuid4()), 'material_id': self.ids['hw'], 'quantity': 1}
        cases = [('POST', '/api/materials', dict(material, stock=99), 'unknown_field', ['stock']),
                 ('PUT', '/api/materials/%d' % self.ids['hw'], dict(material, stock=99),
                  'unknown_field', ['stock']),
                 ('POST', '/api/stock-in', dict(stock, occurred_at='2020-01-01 00:00:00'),
                  'unknown_field', ['occurred_at']),
                 ('POST', '/api/stock-out', dict(stock, stock=0), 'unknown_field', ['stock']),
                 ('POST', '/api/stock-in', {'material_id': self.ids['hw'], 'quantity': 1},
                  'request_id_required', None)]
        for request_id in ('short', 'x' * 65, 'invalid_id', None, True):
            cases.append(('POST', '/api/materials', dict(material, request_id=request_id),
                          'request_id_invalid', None))
        for method, path, payload, code, keys in cases:
            with self.subTest(path=path, payload=payload):
                before = self.snapshot()
                error = self.assert_error(self.request(method, path, payload), 400, code)
                if keys is not None:
                    self.assertEqual(error['details']['keys'], keys)
                self.assertEqual(self.snapshot(), before)
        for raw in (b'not json', b'{', b'[]', b'null', b'"text"', b'123'):
            before = self.snapshot()
            self.assert_error(self.request('POST', '/api/materials', raw=raw), 400, 'invalid_json')
            self.assertEqual(self.snapshot(), before)
        self.assert_invariants()

    def test_body_size_boundary(self):
        payload = {'request_id': 'body-limit-001', 'sku': 'BODY-001', 'name': '物料',
                   'category': '测试', 'low_threshold': 0}
        raw = json.dumps(payload).encode('utf-8')
        boundary = raw + b' ' * (65536 - len(raw))
        before = self.snapshot()
        self.assert_error(self.request('POST', '/api/materials', raw=boundary + b' '),
                          413, 'body_too_large')
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(self.request('POST', '/api/materials', raw=boundary)[0], 201)

    def test_duplicate_sku_and_insufficient_stock_are_atomic(self):
        before = self.snapshot()
        self.assert_error(self.request('POST', '/api/materials', {
            'request_id': 'duplicate-sku-001', 'sku': ' h-001 ', 'name': '重复',
            'category': '五金', 'low_threshold': 0}), 409, 'sku_duplicate', 'sku')
        self.assertEqual(self.snapshot(), before)
        error = self.assert_error(self.request('POST', '/api/stock-out', {
            'request_id': 'insufficient-001', 'material_id': self.ids['fast'], 'quantity': 8}),
            409, 'insufficient_stock', 'quantity')
        self.assertEqual(error['details'], {'available': 7, 'requested': 8})
        self.assertIn('7', error['message'])
        self.assertEqual(self.snapshot(), before)

    def test_request_id_length_boundaries_and_material_replay(self):
        for request_id, sku in [('a' * 8, 'RID-008'), ('b' * 64, 'RID-064')]:
            payload = {'request_id': request_id, 'sku': sku, 'name': '边界',
                       'category': '测试', 'low_threshold': '5'}
            first = self.request('POST', '/api/materials', payload)
            self.assertEqual(first[0], 201, first[1])
            before = self.snapshot()
            replay = self.request('POST', '/api/materials', payload)
            self.assertEqual((replay[0], replay[2]), (first[0], first[2]))
            self.assertEqual(self.snapshot(), before)
            material_id = first[1]['material']['id']
            edit = {'request_id': str(uuid.uuid4()), 'sku': sku, 'name': '编辑后',
                    'category': '测试', 'low_threshold': 1}
            first_edit = self.request('PUT', '/api/materials/%d' % material_id, edit)
            self.assertEqual(first_edit[0], 200, first_edit[1])
            before = self.snapshot()
            replay_edit = self.request('PUT', '/api/materials/%d' % material_id, edit)
            self.assertEqual((replay_edit[0], replay_edit[2]), (first_edit[0], first_edit[2]))
            self.assertEqual(self.snapshot(), before)

    def parallel_requests(self, path, payloads):
        barrier = threading.Barrier(len(payloads))
        def send(payload):
            barrier.wait(timeout=10)
            return self.request('POST', path, payload)
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(payloads)) as pool:
            return list(pool.map(send, payloads))

    def test_concurrent_same_request_has_one_effect_and_conflict_is_atomic(self):
        payload = {'request_id': 'same-request-001', 'material_id': self.ids['hw'], 'quantity': 1}
        before = self.snapshot()
        responses = self.parallel_requests('/api/stock-in', [dict(payload) for _ in range(10)])
        self.assertEqual([result[0] for result in responses], [201] * 10)
        self.assertEqual(len({result[2] for result in responses}), 1)
        self.assertEqual(self.get('/api/materials/%d' % self.ids['hw'])['material']['stock'], 13)
        self.assertEqual(len(self.snapshot()[1]), len(before[1]) + 1)
        after = self.snapshot()
        self.assert_error(self.request('POST', '/api/stock-in', dict(payload, quantity=2)),
                          409, 'idempotency_conflict')
        self.assertEqual(self.snapshot(), after)
        self.assert_invariants()

    def test_concurrent_outbound_never_overspends(self):
        before = self.snapshot()
        payloads = [{'request_id': 'out-parallel-%02d' % number,
                     'material_id': self.ids['hw'], 'quantity': 3} for number in range(10)]
        responses = self.parallel_requests('/api/stock-out', payloads)
        self.assertEqual(sorted(result[0] for result in responses), [201] * 4 + [409] * 6)
        for result in responses:
            if result[0] == 409:
                self.assert_error(result, 409, 'insufficient_stock')
        self.assertEqual(self.get('/api/materials/%d' % self.ids['hw'])['material']['stock'], 0)
        self.assertEqual(len(self.snapshot()[1]), len(before[1]) + 4)
        self.assert_invariants()

    def test_clock_regression_rejected_then_same_id_retry_succeeds(self):
        material_id = self.create('CLOCK-001')
        self.now = dt.datetime(2026, 12, 4, 12, 0, 1, tzinfo=dt.timezone.utc)
        first = self.request('POST', '/api/stock-in', {
            'request_id': 'clock-in-001', 'material_id': material_id, 'quantity': 5})
        self.assertEqual(first[0], 201, first[1])
        self.assertEqual(first[1]['movement']['stock_after'], 5)
        self.assertEqual(first[1]['movement']['occurred_at'], '2026-12-04 12:00:01')
        self.now = dt.datetime(2026, 12, 4, 12, 0, 0, tzinfo=dt.timezone.utc)
        payload = {'request_id': 'clock-retry-001', 'material_id': material_id, 'quantity': 1}
        before = self.snapshot()
        error = self.assert_error(self.request('POST', '/api/stock-out', payload),
                                  503, 'clock_regressed')
        self.assertEqual(error['message'], '服务器时间早于最近一条流水，操作未执行，请稍后重试')
        self.assertEqual(error['details'], {'last_occurred_at': '2026-12-04 12:00:01',
                                           'now': '2026-12-04 12:00:00'})
        self.assertEqual(self.snapshot(), before)
        self.now = dt.datetime(2026, 12, 4, 12, 0, 1, tzinfo=dt.timezone.utc)
        second = self.request('POST', '/api/stock-out', payload)
        self.assertEqual(second[0], 201, second[1])
        self.assertEqual(second[1]['material']['stock'], 4)
        with contextlib.closing(open_db(self.db_path)) as conn:
            rows = conn.execute('SELECT stock_after, occurred_at FROM movements '
                                'WHERE material_id=? ORDER BY occurred_at, id', (material_id,))
            self.assertEqual([tuple(row) for row in rows],
                             [(5, '2026-12-04 12:00:01'), (4, '2026-12-04 12:00:01')])
        self.assert_invariants()

    def test_same_second_uses_id_order(self):
        material_id = self.create('SAME-SECOND-001')
        for path, quantity, expected in [('/api/stock-in', 2, 2), ('/api/stock-out', 1, 1),
                                         ('/api/stock-in', 3, 4)]:
            result = self.request('POST', path, {'request_id': str(uuid.uuid4()),
                'material_id': material_id, 'quantity': quantity})
            self.assertEqual(result[0], 201, result[1])
            self.assertEqual(result[1]['movement']['stock_after'], expected)
        with contextlib.closing(open_db(self.db_path)) as conn:
            rows = conn.execute('SELECT stock_after, occurred_at FROM movements '
                                'WHERE material_id=? ORDER BY occurred_at, id', (material_id,))
            self.assertEqual([tuple(row) for row in rows],
                             [(2, '2026-12-04 08:00:00'), (1, '2026-12-04 08:00:00'),
                              (4, '2026-12-04 08:00:00')])
        self.assert_invariants()


if __name__ == '__main__':
    unittest.main()
