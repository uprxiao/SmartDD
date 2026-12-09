"""Exercise the public API over real loopback sockets."""
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest

from repair.http_api import make_server
from repair.service import RepairService
from repair.storage import Storage


class HTTPTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name) / 'tickets.sqlite'
        self.start()

    def start(self):
        self.service = RepairService(Storage(self.path), lambda: '2026-12-04T01:00:00Z')
        self.server = make_server(self.service)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def stop(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
        self.assertFalse(self.thread.is_alive())

    def tearDown(self):
        self.stop()
        self.temp.cleanup()

    def request(self, method, path, payload=None, raw=None, content_type='application/json'):
        body = raw if raw is not None else (json.dumps(payload, ensure_ascii=False).encode('utf-8')
                                           if payload is not None else None)
        connection = http.client.HTTPConnection(*self.server.server_address, timeout=3)
        try:
            connection.request(method, path, body=body, headers={'Content-Type': content_type})
            response = connection.getresponse()
            data = response.read()
            self.assertEqual(response.getheader('Content-Type').split(';')[0], 'application/json')
            self.assertEqual(int(response.getheader('Content-Length')), len(data))
            self.assertNotIn(b'Traceback', data)
            return response.status, json.loads(data.decode('utf-8')), response.getheader('Allow')
        finally:
            connection.close()

    def error(self, method, path, status, code, **kwargs):
        actual, body, allow = self.request(method, path, **kwargs)
        self.assertEqual(actual, status)
        self.assertEqual(set(body), {'error'})
        self.assertEqual(set(body['error']), {'code', 'message'})
        self.assertEqual(body['error']['code'], code)
        self.assertIsInstance(body['error']['message'], str)
        self.assertTrue(body['error']['message'])
        return allow

    def create(self, device='设备甲'):
        return self.request('POST', '/tickets', {
            'device_id': device, 'category': 'network', 'description': '  无连接  ',
            'priority': 'P1', 'reporter': ' 小王 '})

    def test_create_merge_list_get(self):
        self.assertEqual(self.request('GET', '/tickets')[:2], (200, []))
        status, result, _ = self.create()
        self.assertEqual(status, 201)
        self.assertFalse(result['merged'])
        original = result['ticket']
        self.assertEqual(original['description'], '无连接')
        self.assertEqual(original['reporter'], '小王')
        self.assertEqual(original['version'], 1)
        self.assertEqual(original['report_count'], 1)
        status, result, _ = self.create(' 设备甲 ')
        self.assertEqual(status, 200)
        self.assertTrue(result['merged'])
        expected = dict(original, version=2, report_count=2)
        self.assertEqual(result['ticket'], expected)
        self.assertEqual(self.request('GET', '/tickets')[:2], (200, [expected]))
        self.assertEqual(self.request('GET', f"/tickets/{original['id']}")[:2], (200, expected))
        self.assertEqual(self.service.get(original['id']), expected)
        self.error('GET', '/tickets/999', 404, 'NOT_FOUND')
        self.error('POST', '/tickets/999/transition', 404, 'NOT_FOUND',
                   payload={'version': 1, 'state': 'ASSIGNED', 'assignee': '人'})

    def test_transitions_reports_and_restart(self):
        closed = None
        for device, final in [('设备甲', 'CLOSED'), ('设备乙', 'REJECTED')]:
            _, created, _ = self.create(device)
            ticket_id = created['ticket']['id']
            for version, state in enumerate(['ASSIGNED', 'IN_PROGRESS', 'AWAITING_ACCEPTANCE', final], 1):
                payload = {'version': version, 'state': state}
                if state == 'ASSIGNED':
                    payload['assignee'] = ' 技师 '
                if state == 'REJECTED':
                    payload['reason'] = ' 无故障 '
                status, ticket, _ = self.request('POST', f'/tickets/{ticket_id}/transition', payload)
                self.assertEqual(status, 200)
                self.assertEqual(ticket['state'], state)
                self.assertEqual(ticket['version'], version + 1)
                self.assertEqual(ticket['assignee'], '技师')
            self.error('POST', f'/tickets/{ticket_id}/transition', 409, 'CONFLICT',
                       payload={'version': 1, 'state': 'ASSIGNED', 'assignee': '其他人'})
            self.assertEqual(self.request('GET', f'/tickets/{ticket_id}')[1], ticket)
            self.assertEqual(ticket['resolved_at'], '2026-12-04T01:00:00Z')
            if final == 'CLOSED':
                closed = ticket
                self.assertIsNone(ticket['rejection_reason'])
            else:
                self.assertEqual(ticket['rejection_reason'], '无故障')
        expected_report = {'total': 2, 'by_device': {'设备甲': 1, '设备乙': 1},
                           'by_assignee': {'技师': 2}, 'sla': {'closed': 1, 'met': 1, 'rate': 1.0}}
        self.assertEqual(self.request('GET', '/reports')[:2], (200, expected_report))
        before = self.request('GET', '/tickets')[1]
        self.stop()
        self.start()
        self.assertEqual(self.request('GET', '/tickets')[:2], (200, before))
        self.assertEqual(self.request('GET', f"/tickets/{closed['id']}")[:2], (200, closed))
        self.assertEqual(self.request('GET', '/reports')[:2], (200, expected_report))

    def test_invalid_requests_have_no_side_effects(self):
        for raw in [b'{', b'', b'[]', b'null', b'{}', b'\xff', b'{"priority":NaN}']:
            with self.subTest(raw=raw):
                self.error('POST', '/tickets', 400, 'INVALID', raw=raw)
        self.error('POST', '/tickets', 400, 'INVALID', raw=b'{}', content_type='text/plain')
        valid = {'device_id': 'd', 'category': 'network', 'description': 'x', 'priority': 'P1', 'reporter': 'r'}
        for invalid in [dict(valid, extra=1), dict(valid, priority='p1'), dict(valid, device_id=True),
                        dict(valid, reporter=' '), dict(valid, description='x' * 301)]:
            self.error('POST', '/tickets', 400, 'INVALID', payload=invalid)
        for identifier in ['abc', '0', '-1', '1.0', '+1', '%31', '１']:
            # http.client requires ASCII paths; percent escapes also must not become IDs.
            if not identifier.isascii():
                identifier = '%EF%BC%91'
            self.error('GET', '/tickets/' + identifier, 400, 'INVALID')
            self.error('POST', '/tickets/' + identifier + '/transition', 400, 'INVALID', payload={})
        self.assertEqual(self.request('GET', '/tickets')[:2], (200, []))
        _, created, _ = self.create()
        tid = created['ticket']['id']
        for payload in [{'version': True, 'state': 'ASSIGNED', 'assignee': 'a'},
                        {'version': 1, 'state': 'CLOSED'},
                        {'version': 1, 'state': 'ASSIGNED'},
                        {'version': 1, 'state': 'ASSIGNED', 'assignee': 'a', 'reason': 'x'}]:
            self.error('POST', f'/tickets/{tid}/transition', 400, 'INVALID', payload=payload)
        self.assertEqual(self.request('GET', f'/tickets/{tid}')[1], created['ticket'])

    def test_routing_methods_and_empty_report(self):
        self.assertEqual(self.request('GET', '/reports')[:2], (200, {
            'total': 0, 'by_device': {}, 'by_assignee': {},
            'sla': {'closed': 0, 'met': 0, 'rate': 0.0}}))
        for path, allow in [('/tickets', 'GET, POST'), ('/tickets/1', 'GET'),
                            ('/tickets/1/transition', 'POST'), ('/reports', 'GET')]:
            for method in ['PUT', 'DELETE', 'PATCH', 'OPTIONS', 'CUSTOM']:
                self.assertEqual(self.error(method, path, 405, 'METHOD_NOT_ALLOWED'), allow)
        self.assertEqual(self.error('GET', '/tickets/1/transition', 405, 'METHOD_NOT_ALLOWED'), 'POST')
        for path in ['/unknown', '/tickets/', '/tickets/1/extra', '/reports/', '/tickets/1/transition/extra']:
            for method in ['GET', 'POST', 'PUT']:
                self.error(method, path, 404, 'NOT_FOUND', raw=b'{}')
        self.assertEqual(self.request('GET', '/tickets')[:2], (200, []))

    def test_reject_other_hosts(self):
        for host in ['0.0.0.0', 'localhost', '::1', '127.0.0.2', '', None]:
            with self.subTest(host=host):
                with self.assertRaises(ValueError):
                    make_server(self.service, host=host)
        self.assertEqual(self.server.server_address[0], '127.0.0.1')
