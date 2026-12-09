"""Record-based ticket totals and closed-ticket SLA achievement."""


def summarize(tickets):
    by_device = {}
    by_assignee = {}
    total = closed = met = 0
    for ticket in tickets:
        total += 1
        device = ticket['device_id']
        by_device[device] = by_device.get(device, 0) + 1
        assignee = ticket['assignee']
        if assignee is not None:
            by_assignee[assignee] = by_assignee.get(assignee, 0) + 1
        if ticket['state'] == 'CLOSED':
            closed += 1
            if ticket['resolved_at'] <= ticket['sla_due_at']:
                met += 1
    return {'total': total, 'by_device': by_device, 'by_assignee': by_assignee,
            'sla': {'closed': closed, 'met': met, 'rate': met / closed if closed else 0.0}}
