import unittest
from repair.sla import due_at
from repair.domain import RepairError

class SlaTests(unittest.TestCase):
    def test_literal_dates(self):
        for start, priority, expected in [
            ('2026-12-04T09:00:00+08:00','P1','2026-12-04T05:00:00Z'),
            ('2026-12-04T09:00:00+08:00','P2','2026-12-04T09:00:00Z'),
            ('2026-12-04T09:00:00+08:00','P3','2026-12-07T09:00:00Z'),
            ('2026-12-04T17:00:00+08:00','P1','2026-12-07T05:00:00Z'),
            ('2026-12-05T12:00:00+08:00','P1','2026-12-07T05:00:00Z'),
            ('2026-12-07T08:00:00+08:00','P1','2026-12-07T05:00:00Z'),
            ('2026-12-04T05:00:00Z','P1','2026-12-04T09:00:00Z')]:
            self.assertEqual(due_at(start,priority),expected)
    def test_invalid(self):
        for start, priority in [('2026-12-04T09:00:00','P1'),('garbage','P1'),('2026-02-30T09:00:00Z','P1'),('2026-12-04T09:00:00Z','p1')]:
            with self.assertRaises(RepairError): due_at(start,priority)
