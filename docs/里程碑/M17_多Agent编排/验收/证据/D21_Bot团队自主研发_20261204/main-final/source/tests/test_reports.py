import unittest
from repair.reports import summarize


class ReportTests(unittest.TestCase):
    def test_empty(self):
        self.assertEqual(summarize([]), {'total': 0, 'by_device': {}, 'by_assignee': {},
                                         'sla': {'closed': 0, 'met': 0, 'rate': 0.0}})

    def test_count_records_and_closed_only_inclusive_deadline(self):
        tickets = [dict(device_id=device, assignee=person, state=state,
                        report_count=99, sla_due_at='2026-12-04T05:00:00Z', resolved_at=end)
                   for device, person, state, end in [
                       ('A', None, 'NEW', None),
                       ('A', 'Ann', 'CLOSED', '2026-12-04T05:00:00Z'),
                       ('B', 'Ann', 'CLOSED', '2026-12-04T05:00:01Z'),
                       ('B', 'Bob', 'REJECTED', '2026-12-04T04:00:00Z'),
                       ('C', 'Bob', 'IN_PROGRESS', None)]]
        before = [dict(ticket) for ticket in tickets]
        self.assertEqual(summarize(tickets), {
            'total': 5, 'by_device': {'A': 2, 'B': 2, 'C': 1},
            'by_assignee': {'Ann': 2, 'Bob': 2},
            'sla': {'closed': 2, 'met': 1, 'rate': 0.5}})
        self.assertEqual(tickets, before)
        self.assertEqual(summarize([tickets[3]])['sla'], {'closed': 0, 'met': 0, 'rate': 0.0})
