import copy
import unittest

from repair.domain import (RepairError, allowed_transition, validate_new,
                           validate_positive_int, validate_text)
from repair.sla import due_at, parse_time, utc_string


class DomainTests(unittest.TestCase):
    def setUp(self):
        self.payload = dict(device_id=' AbC ', category='network',
                            description=' Fault ', priority='P1', reporter=' Alice ')

    def invalid(self, value):
        with self.assertRaises(RepairError) as caught:
            validate_new(value)
        self.assertEqual(caught.exception.code, 'INVALID')
        self.assertTrue(str(caught.exception))

    def test_normalization_without_mutation(self):
        original = copy.deepcopy(self.payload)
        self.assertEqual(validate_new(self.payload), dict(device_id='AbC', category='network',
                         description='Fault', priority='P1', reporter='Alice'))
        self.assertEqual(self.payload, original)

    def test_exact_text_boundaries(self):
        for field, limit in [('device_id', 40), ('description', 300), ('reporter', 80)]:
            for size in [1, limit]:
                value = dict(self.payload, **{field: ' ' + '字' * size + ' '})
                self.assertEqual(validate_new(value)[field], '字' * size)
            for value in ['', ' \t\n', 'x' * (limit + 1), True, 1, None, [], {}]:
                with self.subTest(field=field, value=value):
                    self.invalid(dict(self.payload, **{field: value}))

    def test_shape_and_enums(self):
        for value in [None, [], True, 'text', 1]:
            self.invalid(value)
        for field in self.payload:
            value = dict(self.payload)
            del value[field]
            self.invalid(value)
        self.invalid(dict(self.payload, extra='x'))
        for field, values in [('category', ['Network', ' network', '', True, None]),
                              ('priority', ['p1', 'P4', 'P1 ', True, None])]:
            for value in values:
                self.invalid(dict(self.payload, **{field: value}))
        for category in ['electrical', 'mechanical', 'network']:
            for priority in ['P1', 'P2', 'P3']:
                self.assertEqual(validate_new(dict(self.payload, category=category,
                                                 priority=priority))['priority'], priority)

    def test_transition_matrix(self):
        states = ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_ACCEPTANCE', 'CLOSED', 'REJECTED']
        legal = {('NEW', 'ASSIGNED'), ('ASSIGNED', 'IN_PROGRESS'),
                 ('IN_PROGRESS', 'AWAITING_ACCEPTANCE'), ('AWAITING_ACCEPTANCE', 'CLOSED'),
                 ('AWAITING_ACCEPTANCE', 'REJECTED')}
        for old in states:
            for new in states:
                self.assertIs(allowed_transition(old, new), (old, new) in legal)
        for bad in [None, True, [], {}, 'new', 'UNKNOWN']:
            self.assertIs(allowed_transition(bad, 'ASSIGNED'), False)
            self.assertIs(allowed_transition('NEW', bad), False)

    def test_shared_validation_and_error_interface(self):
        for code in ['INVALID', 'NOT_FOUND', 'CONFLICT']:
            error = RepairError(code, 'Readable message')
            self.assertEqual(error.code, code)
            self.assertEqual(str(error), 'Readable message')
        self.assertEqual(validate_positive_int(1, 'version'), 1)
        for bad in [True, False, 0, -1, 1.0, '1', None]:
            with self.assertRaises(RepairError) as caught:
                validate_positive_int(bad, 'version')
            self.assertEqual(caught.exception.code, 'INVALID')
        for field, limit in [('assignee', 80), ('reason', 300)]:
            self.assertEqual(validate_text(' ' + 'a' * limit + ' ', field, limit), 'a' * limit)
            for bad in [' ', 'a' * (limit + 1), True]:
                with self.assertRaises(RepairError):
                    validate_text(bad, field, limit)


class SLATests(unittest.TestCase):
    def test_durations(self):
        for priority, expected in [('P1', '2026-12-04T05:00:00Z'),
                                   ('P2', '2026-12-04T09:00:00Z'),
                                   ('P3', '2026-12-07T09:00:00Z')]:
            self.assertEqual(due_at('2026-12-04T09:00:00+08:00', priority), expected)

    def test_working_boundaries(self):
        for start, priority, expected in [
            ('2026-12-04T16:30:00+08:00', 'P1', '2026-12-07T04:30:00Z'),
            ('2026-12-05T12:00:00+08:00', 'P1', '2026-12-07T05:00:00Z'),
            ('2026-12-06T12:00:00+08:00', 'P1', '2026-12-07T05:00:00Z'),
            ('2026-12-07T08:59:59+08:00', 'P1', '2026-12-07T05:00:00Z'),
            ('2026-12-04T17:00:00+08:00', 'P1', '2026-12-07T05:00:00Z'),
            ('2026-12-04T13:00:00+08:00', 'P1', '2026-12-04T09:00:00Z'),
            ('2026-12-07T09:00:01.987+08:00', 'P1', '2026-12-07T05:00:01Z'),
            ('2026-12-04T16:59:59+08:00', 'P1', '2026-12-07T04:59:59Z'),
            ('2026-07-06T09:00:00+08:00', 'P2', '2026-07-06T09:00:00Z'),
        ]:
            with self.subTest(start=start):
                self.assertEqual(due_at(start, priority), expected)

    def test_offsets_and_parser(self):
        for start in ['2026-12-07T01:00:01Z', '2026-12-07T09:00:01+08:00',
                      '2026-12-06T19:30:01-05:30', '2026-12-07T06:45:01+05:45']:
            self.assertEqual(due_at(start, 'P1'), '2026-12-07T05:00:01Z')
            self.assertEqual(utc_string(parse_time(start)), '2026-12-07T01:00:01Z')

    def test_invalid(self):
        for start in [None, True, 1, '', '2026-12-07T09:00:00',
                      '2026-02-30T09:00:00Z', '2026-12-07T25:00:00Z',
                      '2026-12-07T09:00:00+24:00', '2026-12-07T09:00:00+08:60',
                      '2026-12-07 09:00:00Z', '2026-12-07T09:00Z',
                      '9999-12-31T16:00:00+08:00']:
            with self.subTest(start=start), self.assertRaises(RepairError) as caught:
                due_at(start, 'P1')
            self.assertEqual(caught.exception.code, 'INVALID')
        for priority in [None, True, [], 'p1', 'P4', ' P1']:
            with self.assertRaises(RepairError) as caught:
                due_at('2026-12-07T01:00:00Z', priority)
            self.assertEqual(caught.exception.code, 'INVALID')


if __name__ == '__main__':
    unittest.main()
