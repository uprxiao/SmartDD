import copy
import unittest

from repair.domain import RepairError
from repair.storage import Storage
from repair.service import RepairService
from repair.reports import summarize

FIELDS = dict(device_id=' Pump ', category='electrical', description=' Broken ',
              priority='P1', reporter=' Alice ')
NOW = '2026-12-04T01:00:00Z'


class ServiceTests(unittest.TestCase):
    def setUp(self):
        self.now = '2026-12-04T09:00:00.999+08:00'
        self.service = RepairService(Storage(':memory:'), lambda: self.now)

    def error(self, code, function, *args):
        before = self.service.list()
        with self.assertRaises(RepairError) as caught:
            function(*args)
        self.assertEqual(caught.exception.code, code)
        self.assertTrue(str(caught.exception))
        self.assertEqual(self.service.list(), before)

    def create(self):
        return self.service.create(FIELDS)['ticket']

    def advance(self, ticket, state, **fields):
        payload = dict(version=ticket['version'], state=state, **fields)
        original = copy.deepcopy(payload)
        result = self.service.transition(ticket['id'], payload)
        self.assertEqual(payload, original)
        self.assertEqual(result['version'], ticket['version'] + 1)
        return result

    def test_create_normalization_complete_result_and_merge(self):
        original = dict(FIELDS)
        self.assertEqual(self.service.list(), [])
        result = self.service.create(FIELDS)
        expected = dict(device_id='Pump', category='electrical', description='Broken',
                        priority='P1', reporter='Alice', id=1, state='NEW', assignee=None,
                        rejection_reason=None, version=1, report_count=1, created_at=NOW,
                        updated_at=NOW, sla_due_at='2026-12-04T05:00:00Z', resolved_at=None)
        self.assertEqual(result, {'merged': False, 'ticket': expected})
        self.assertEqual(FIELDS, original)
        self.now = '2026-12-04T03:00:00.123Z'
        self.assertEqual(self.service.create(dict(FIELDS, priority='P3', description='New')),
                         {'merged': True, 'ticket': dict(expected, version=2, report_count=2,
                                                       updated_at='2026-12-04T03:00:00Z')})

    def test_complete_paths_and_terminal_immutability(self):
        for terminal in ['CLOSED', 'REJECTED']:
            ticket = self.create()
            ticket = self.advance(ticket, 'ASSIGNED', assignee=' Bob ')
            ticket = self.advance(ticket, 'IN_PROGRESS')
            ticket = self.advance(ticket, 'AWAITING_ACCEPTANCE')
            self.now = '2026-12-04T07:30:45.123+02:30'
            ticket = self.advance(ticket, terminal, **({'reason': ' No parts '} if terminal == 'REJECTED' else {}))
            self.assertEqual(ticket['version'], 5)
            self.assertEqual(ticket['resolved_at'], '2026-12-04T05:00:45Z')
            self.assertEqual(ticket['updated_at'], '2026-12-04T05:00:45Z')
            self.assertEqual(ticket['assignee'], 'Bob')
            self.assertEqual(ticket['rejection_reason'], 'No parts' if terminal == 'REJECTED' else None)
            self.error('INVALID', self.service.transition, ticket['id'], dict(version=5, state=terminal))
            self.error('CONFLICT', self.service.transition, ticket['id'], dict(version=4, state='NEW'))

    def test_invalid_creation_and_clock_do_not_write(self):
        invalid = [None, [], {}, dict(FIELDS, extra=1), dict(FIELDS, device_id=True),
                   dict(FIELDS, description=' '), dict(FIELDS, reporter='x'*81),
                   dict(FIELDS, category='Electrical'), dict(FIELDS, priority='p1')]
        for payload in invalid:
            self.error('INVALID', self.service.create, payload)
        for bad in ['2026-12-04T09:00:00', 'bad', None, '2026-02-30T01:00:00Z']:
            self.now = bad
            self.error('INVALID', self.service.create, FIELDS)
        self.now = NOW
        ticket = self.create()
        self.now = 'bad'
        self.error('INVALID', self.service.transition, ticket['id'],
                   dict(version=1, state='ASSIGNED', assignee='Bob'))

    def test_transition_request_validation_and_unchanged_fields(self):
        ticket = self.create()
        invalid = [None, [], {}, {'state':'ASSIGNED'}, {'version':1},
                   dict(version=1, state='ASSIGNED', assignee='Bob', extra=1),
                   dict(version=1, state='ASSIGNED'),
                   dict(version=1, state='ASSIGNED', assignee=None),
                   dict(version=1, state='ASSIGNED', assignee=' '),
                   dict(version=1, state='ASSIGNED', assignee=3),
                   dict(version=1, state='ASSIGNED', assignee='x'*81),
                   dict(version=1, state='ASSIGNED', assignee='Bob', reason=None),
                   dict(version=1, state=[]), dict(version=1, state='assigned')]
        invalid += [dict(version=v, state='ASSIGNED', assignee='Bob') for v in [True, False, 0, -1, '1', 1.0, None]]
        for payload in invalid:
            self.error('INVALID', self.service.transition, 1, payload)
        self.error('INVALID', self.service.transition, 1, dict(version=1, state='CLOSED'))
        ticket = self.advance(ticket, 'ASSIGNED', assignee='x'*80)
        for payload in [dict(version=2, state='ASSIGNED', assignee='Bob'),
                        dict(version=2, state='NEW'),
                        dict(version=2, state='IN_PROGRESS', assignee=None),
                        dict(version=2, state='IN_PROGRESS', reason=None)]:
            self.error('INVALID', self.service.transition, 1, payload)
        self.error('CONFLICT', self.service.transition, 1, dict(version=1, state='ASSIGNED'))
        ticket = self.advance(ticket, 'IN_PROGRESS')
        ticket = self.advance(ticket, 'AWAITING_ACCEPTANCE')
        for reason in [None, '', ' ', 2, 'x'*301]:
            self.error('INVALID', self.service.transition, 1, dict(version=4, state='REJECTED', reason=reason))
        self.error('INVALID', self.service.transition, 1, dict(version=4, state='REJECTED'))
        ticket = self.advance(ticket, 'REJECTED', reason='x'*300)
        self.assertEqual(ticket['rejection_reason'], 'x'*300)

    def test_all_illegal_state_edges_preserve_ticket(self):
        states = ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_ACCEPTANCE', 'CLOSED', 'REJECTED']
        legal = {'NEW': {'ASSIGNED'}, 'ASSIGNED': {'IN_PROGRESS'},
                 'IN_PROGRESS': {'AWAITING_ACCEPTANCE'},
                 'AWAITING_ACCEPTANCE': {'CLOSED', 'REJECTED'},
                 'CLOSED': set(), 'REJECTED': set()}
        for old in states:
            service = RepairService(Storage(':memory:'), lambda: NOW)
            ticket = service.create(FIELDS)['ticket']
            path = [] if old == 'NEW' else ['ASSIGNED']
            if old in states[2:]:
                path.append('IN_PROGRESS')
            if old in states[3:]:
                path.append('AWAITING_ACCEPTANCE')
            if old in ['CLOSED', 'REJECTED']:
                path.append(old)
            for state in path:
                payload = dict(version=ticket['version'], state=state)
                if state == 'ASSIGNED':
                    payload['assignee'] = 'Bob'
                if state == 'REJECTED':
                    payload['reason'] = 'No parts'
                ticket = service.transition(1, payload)
            for target in states:
                if target in legal[old]:
                    continue
                with self.subTest(old=old, target=target):
                    payload = dict(version=ticket['version'], state=target)
                    if target == 'ASSIGNED':
                        payload['assignee'] = 'Bob'
                    if target == 'REJECTED':
                        payload['reason'] = 'No parts'
                    with self.assertRaises(RepairError) as caught:
                        service.transition(1, payload)
                    self.assertEqual(caught.exception.code, 'INVALID')
                    self.assertEqual(service.get(1), ticket)

    def test_ids_and_not_found(self):
        for bad in [True, False, 0, -1, '1', 1.0, None, []]:
            self.error('INVALID', self.service.get, bad)
            self.error('INVALID', self.service.transition, bad, dict(version=1, state='ASSIGNED', assignee='Bob'))
        self.error('NOT_FOUND', self.service.get, 99)
        self.error('NOT_FOUND', self.service.transition, 99, dict(version=1, state='ASSIGNED', assignee='Bob'))


class ReportTests(unittest.TestCase):
    def test_empty_and_no_closed(self):
        self.assertEqual(summarize([]), {'total':0, 'by_device':{}, 'by_assignee':{},
                                       'sla':{'closed':0, 'met':0, 'rate':0.0}})
        ticket = RepairService(Storage(':memory:'), lambda: NOW).create(FIELDS)['ticket']
        self.assertEqual(summarize([ticket]), {'total':1, 'by_device':{'Pump':1},
                         'by_assignee':{}, 'sla':{'closed':0, 'met':0, 'rate':0.0}})

    def test_record_counts_and_sla_boundary(self):
        base = RepairService(Storage(':memory:'), lambda: NOW).create(FIELDS)['ticket']
        tickets = [dict(base, state='CLOSED', assignee='Bob', report_count=9,
                        resolved_at='2026-12-04T05:00:00Z'),
                   dict(base, id=2, state='CLOSED', assignee='Bob', resolved_at='2026-12-04T05:00:01Z'),
                   dict(base, id=3, device_id='Fan', state='REJECTED', assignee='Carol', resolved_at=NOW),
                   dict(base, id=4, device_id='Fan'),
                   dict(base, id=5, state='CLOSED', assignee='Carol', resolved_at=NOW)]
        before = copy.deepcopy(tickets)
        self.assertEqual(summarize(tickets), {'total':5, 'by_device':{'Pump':3, 'Fan':2},
                         'by_assignee':{'Bob':2, 'Carol':2}, 'sla':{'closed':3, 'met':2, 'rate':2/3}})
        self.assertEqual(tickets, before)


if __name__ == '__main__':
    unittest.main()
