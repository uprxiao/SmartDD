import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from repair.domain import RepairError
from repair.storage import Storage

NOW = '2026-12-04T01:00:00Z'
LATER = '2026-12-04T02:00:00Z'
DUE = '2026-12-04T05:00:00Z'
FIELDS = dict(device_id='Pump', category='electrical', description='Broken',
              priority='P1', reporter='Alice')


class StorageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / 'tickets.sqlite'
        self.store = Storage(self.path)

    def create(self, **fields):
        return self.store.create_or_merge(dict(FIELDS, **fields), NOW, DUE)['ticket']

    def error(self, code, function, *args, **kwargs):
        with self.assertRaises(RepairError) as caught:
            function(*args, **kwargs)
        self.assertEqual(caught.exception.code, code)
        self.assertTrue(str(caught.exception))

    def test_initial_complete_and_reopen(self):
        self.assertEqual(self.store.list(), [])
        ticket = self.create()
        self.assertEqual(ticket, dict(FIELDS, id=1, state='NEW', assignee=None,
                         rejection_reason=None, version=1, report_count=1,
                         created_at=NOW, updated_at=NOW, sla_due_at=DUE, resolved_at=None))
        self.assertEqual(Storage(str(self.path)).get(1), ticket)
        ticket['description'] = 'Changed locally'
        self.assertEqual(self.store.get(1)['description'], 'Broken')

    def test_merge_preserves_every_other_field(self):
        original = self.create()
        original = self.store.transition(1, 1, 'ASSIGNED', NOW, assignee=' Bob ')
        result = self.store.create_or_merge(dict(FIELDS, priority='P3', description='Other',
                                                reporter='Carol'), LATER, '2026-12-08T09:00:00Z')
        self.assertEqual(result, {'merged': True, 'ticket': dict(original, version=3,
                         report_count=2, updated_at=LATER)})
        self.assertEqual(Storage(self.path).list(), [result['ticket']])

    def test_distinct_keys_and_both_terminal_paths(self):
        self.create()
        self.assertEqual(self.create(category='network')['id'], 2)
        self.assertEqual(self.create(device_id='pump')['id'], 3)
        for terminal in ['CLOSED', 'REJECTED']:
            ticket = self.store.list()[-1] if terminal == 'REJECTED' else self.store.get(1)
            for state, kwargs in [('ASSIGNED', {'assignee': ' Bob '}),
                                  ('IN_PROGRESS', {}), ('AWAITING_ACCEPTANCE', {}),
                                  (terminal, {'reason': ' No parts '} if terminal == 'REJECTED' else {})]:
                ticket = self.store.transition(ticket['id'], ticket['version'], state, LATER, **kwargs)
            self.assertEqual(ticket, dict(FIELDS,
                             id=ticket['id'], state=terminal, assignee='Bob',
                             rejection_reason='No parts' if terminal == 'REJECTED' else None,
                             version=5, report_count=1, created_at=NOW, updated_at=LATER,
                             sla_due_at=DUE, resolved_at=LATER))
            self.error('INVALID', self.store.transition, ticket['id'], 5, terminal, NOW)
            self.error('CONFLICT', self.store.transition, ticket['id'], 4, terminal, NOW)
            self.assertEqual(self.store.get(ticket['id']), ticket)
            self.assertEqual(ticket['version'], 5)
            self.assertEqual(ticket['resolved_at'], LATER)
            self.assertEqual(ticket['assignee'], 'Bob')
            self.assertEqual(ticket['rejection_reason'], 'No parts' if terminal == 'REJECTED' else None)
            result = self.store.create_or_merge(FIELDS, NOW, DUE)
            self.assertFalse(result['merged'])
            self.assertGreater(result['ticket']['id'], ticket['id'])
        reopened = Storage(self.path).list()
        self.assertEqual([t['id'] for t in reopened], [1, 2, 3, 4, 5])
        self.assertEqual(reopened[0]['state'], 'CLOSED')
        self.assertEqual(reopened[3]['state'], 'REJECTED')

    def test_errors_leave_data_unchanged_and_stale_wins(self):
        ticket = self.create()
        for args, kwargs in [((1, 1, 'CLOSED', NOW), {}),
                             ((1, True, 'ASSIGNED', NOW), {'assignee': 'Bob'}),
                             ((1, 1, 'ASSIGNED', NOW), {}),
                             ((1, 1, 'ASSIGNED', NOW), {'assignee': 'x' * 81}),
                             ((1, 1, 'ASSIGNED', NOW), {'assignee': 'Bob', 'reason': 'No'})]:
            self.error('INVALID', self.store.transition, *args, **kwargs)
            self.assertEqual(self.store.get(1), ticket)
        ticket = self.store.transition(1, 1, 'ASSIGNED', NOW, assignee='Bob')
        self.error('CONFLICT', self.store.transition, 1, 1, 'ASSIGNED', NOW, assignee='Bob')
        self.assertEqual(self.store.get(1), ticket)
        self.error('NOT_FOUND', self.store.get, 99)
        self.error('NOT_FOUND', self.store.transition, 99, 1, 'ASSIGNED', NOW, assignee='Bob')
        for bad in [True, 0, -1, '1', 1.0]:
            self.error('INVALID', self.store.get, bad)

    def concurrent(self, operation):
        barrier = threading.Barrier(2)
        def run(_):
            store = Storage(self.path)
            barrier.wait(timeout=5)
            try:
                return operation(store)
            except RepairError as error:
                return error.code
        with ThreadPoolExecutor(max_workers=2) as pool:
            return list(pool.map(run, range(2)))

    def test_same_second_cross_instance_create(self):
        results = self.concurrent(lambda store: store.create_or_merge(FIELDS, NOW, DUE))
        self.assertEqual(sorted(r['merged'] for r in results), [False, True])
        self.assertEqual([r['ticket']['id'] for r in results], [1, 1])
        self.assertEqual(self.store.list(), [dict(FIELDS, id=1, state='NEW', assignee=None,
                         rejection_reason=None, version=2, report_count=2, created_at=NOW,
                         updated_at=NOW, sla_due_at=DUE, resolved_at=None)])

    def test_same_second_cross_instance_transition(self):
        self.create()
        results = self.concurrent(lambda store: store.transition(1, 1, 'ASSIGNED', NOW, assignee='Bob'))
        self.assertEqual(sum(isinstance(r, dict) for r in results), 1)
        self.assertIn('CONFLICT', results)
        self.assertEqual(self.store.get(1)['version'], 2)
        self.assertEqual(Storage(self.path).get(1)['assignee'], 'Bob')


if __name__ == '__main__':
    unittest.main()
