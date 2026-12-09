"""Validated business operations using an injected, timezone-aware clock."""

from .domain import RepairError, validate_new, validate_positive_int, validate_text
from .sla import due_at, parse_time, utc_string


class RepairService:
    def __init__(self, store, clock):
        self.store = store
        self.clock = clock

    def _now(self):
        return utc_string(parse_time(self.clock()))

    def create(self, payload):
        fields = validate_new(payload)
        now = self._now()
        return self.store.create_or_merge(fields, now, due_at(now, fields['priority']))

    def get(self, ticket_id):
        validate_positive_int(ticket_id)
        return self.store.get(ticket_id)

    def list(self):
        return self.store.list()

    def transition(self, ticket_id, payload):
        validate_positive_int(ticket_id)
        if not isinstance(payload, dict) or not {'version', 'state'} <= set(payload):
            raise RepairError('INVALID', 'Transition requires version and state')
        version = validate_positive_int(payload['version'], 'version')
        # Preserve stale-version precedence before checking the requested action.
        # Storage rechecks inside its transaction to cover concurrent changes.
        if self.store.get(ticket_id)['version'] != version:
            raise RepairError('CONFLICT', 'Ticket version has changed')
        state = payload['state']
        if not isinstance(state, str):
            raise RepairError('INVALID', 'State must be a string')
        required = {'version', 'state'}
        assignee = reason = None
        if state == 'ASSIGNED':
            required.add('assignee')
        elif state == 'REJECTED':
            required.add('reason')
        if set(payload) != required:
            raise RepairError('INVALID', 'Invalid transition fields')
        if state == 'ASSIGNED':
            assignee = validate_text(payload['assignee'], 'assignee', 80)
        elif state == 'REJECTED':
            reason = validate_text(payload['reason'], 'reason', 300)
        return self.store.transition(ticket_id, version, state, self._now(),
                                     assignee=assignee, reason=reason)
