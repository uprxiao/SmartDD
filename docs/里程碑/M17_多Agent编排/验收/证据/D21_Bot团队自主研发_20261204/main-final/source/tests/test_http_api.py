import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest

from repair.http_api import make_server
from repair.reports import summarize
from repair.service import RepairService
from repair.storage import Storage

FIELDS = dict(device_id=' Pump ', category='mechanical', description=' Fault ',
              priority='P1', reporter=' Ann ')


class HTTPTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'tickets.sqlite'
        self.start()

    def start(self):
        self.service = RepairService(Storage(self.path), lambda: '2026-12-04T01:00:00Z')
        self.server = make_server(self.service)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.stop)

    def stop(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)

    def request(self, method, path, payload=None, raw=None, content_type='application/json'):
        connection = http.client.HTTPConnection(*self.server.server_address, timeout=3)
        try:
            body = raw if raw is not None else (json.dumps(payload) if payload is not None else None)
            connection.request(method, path, body, {'Content-Type': content_type})
            response = connection.getresponse()
            data = response.read().decode('utf-8')
            self.assertTrue(response.getheader('Content-Type').startswith('application/json'))
            self.assertNotIn('Traceback', data)
            return response.status, json.loads(data), response.getheader('Allow')
        finally:
            connection.close()

    def error(self, method, path, status, code, **kwargs):
        actual, body, allow = self.request(method, path, **kwargs)
        self.assertEqual(actual, status)
        self.assertEqual(set(body), {'error'})
        self.assertEqual(set(body['error']), {'code', 'message'})
        self.assertEqual(body['error']['code'], code)
        self.assertTrue(body['error']['message'])
        return allow

    def test_create_merge_get_list_reports_and_restart(self):
        status, result, _ = self.request('POST', '/tickets', FIELDS)
        self.assertEqual(status, 201)
        self.assertFalse(result['merged'])
        ticket = result['ticket']
        self.assertEqual(ticket['device_id'], 'Pump')
        status, result, _ = self.request('POST', '/tickets', dict(FIELDS, priority='P3'))
        self.assertEqual(status, 200)
        self.assertTrue(result['merged'])
        self.assertEqual(result['ticket']['id'], ticket['id'])
        self.assertEqual(result['ticket']['report_count'], 2)
        self.assertEqual(self.request('GET', '/tickets')[:2], (200, self.service.list()))
        self.assertEqual(self.request('GET', f"/tickets/{ticket['id']}")[:2], (200, result['ticket']))
        self.assertEqual(self.request('GET', '/reports')[:2], (200, summarize(self.service.list())))
        self.stop()
        self.start()
        self.assertEqual(self.request('GET', '/tickets')[:2], (200, [result['ticket']]))

    def test_transition_and_conflict(self):
        ticket = self.request('POST', '/tickets', FIELDS)[1]['ticket']
        path = f"/tickets/{ticket['id']}/transition"
        for version, state, extras in [(1, 'ASSIGNED', {'assignee': ' Bob '}),
                                       (2, 'IN_PROGRESS', {}), (3, 'AWAITING_ACCEPTANCE', {}),
                                       (4, 'CLOSED', {})]:
            status, ticket, _ = self.request('POST', path, dict(version=version, state=state, **extras))
            self.assertEqual((status, ticket['version'], ticket['state']), (200, version + 1, state))
        self.assertEqual(ticket['assignee'], 'Bob')
        self.error('POST', path, 409, 'CONFLICT', payload={'version': 1, 'state': 'ASSIGNED', 'assignee': 'X'})
        self.assertEqual(self.service.list(), [ticket])
        self.assertEqual(self.request('GET', '/reports')[1]['sla'], {'closed': 1, 'met': 1, 'rate': 1.0})

    def test_invalid_and_unknown_have_no_writes(self):
        for raw in ['{', '[]', 'null', '{"device_id": "A"}', '\ufffd']:
            self.error('POST', '/tickets', 400, 'INVALID', raw=raw.encode('utf-8'))
        self.error('POST', '/tickets', 400, 'INVALID', payload=FIELDS, content_type='text/plain')
        for id_ in ['abc', '0', '-1', '1.5', '+1']:
            self.error('GET', '/tickets/' + id_, 400, 'INVALID')
            self.error('POST', '/tickets/' + id_ + '/transition', 400, 'INVALID', payload={})
        self.error('GET', '/tickets/999', 404, 'NOT_FOUND')
        self.error('POST', '/tickets/999/transition', 404, 'NOT_FOUND', payload={'version': 1, 'state': 'ASSIGNED', 'assignee': 'A'})
        for path in ['/unknown', '/tickets/1/other', '/tickets/1/transition/extra']:
            self.error('POST', path, 404, 'NOT_FOUND', payload=FIELDS)
        self.assertEqual(self.service.list(), [])

    def test_methods_and_host(self):
        for path, method, expected in [('/tickets', 'PUT', {'GET', 'POST'}),
                                       ('/tickets/1', 'POST', {'GET'}),
                                       ('/tickets/1/transition', 'GET', {'POST'}),
                                       ('/reports', 'DELETE', {'GET'})]:
            allow = self.error(method, path, 405, 'METHOD_NOT_ALLOWED', payload=FIELDS)
            self.assertEqual(set(part.strip() for part in allow.split(',')), expected)
        for host in ['0.0.0.0', 'localhost', '::1', '127.0.0.2']:
            with self.assertRaises(ValueError):
                make_server(self.service, host=host)
