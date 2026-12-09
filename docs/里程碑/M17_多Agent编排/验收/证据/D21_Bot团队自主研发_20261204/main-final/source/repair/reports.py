"""Record-based reporting for complete public ticket dictionaries."""
from collections import Counter


def summarize(tickets):
    devices = Counter()
    assignees = Counter()
    total = closed = met = 0
    for ticket in tickets:
        total += 1
        devices[ticket['device_id']] += 1
        if ticket['assignee'] is not None:
            assignees[ticket['assignee']] += 1
        if ticket['state'] == 'CLOSED':
            closed += 1
            # Public timestamps are normalized UTC strings at second precision.
            met += ticket['resolved_at'] <= ticket['sla_due_at']
    return {'total': total, 'by_device': dict(devices), 'by_assignee': dict(assignees),
            'sla': {'closed': closed, 'met': met, 'rate': met / closed if closed else 0.0}}
