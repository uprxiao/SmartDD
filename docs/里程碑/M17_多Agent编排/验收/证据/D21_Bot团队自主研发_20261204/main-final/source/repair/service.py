"""Validated public operations with an injected clock."""
from .domain import invalid, positive_integer, validate_new
from .sla import due_at, format_time, parse_time


class RepairService:
    def __init__(self, store, clock):
        self.store = store
        self.clock = clock

    def _now(self):
        return format_time(parse_time(self.clock()))

    def create(self, payload):
        fields = validate_new(payload)
        now = self._now()
        return self.store.create_or_merge(fields, now, due_at(now, fields['priority']))

    def get(self, ticket_id):
        positive_integer(ticket_id, 'ticket_id')
        return self.store.get(ticket_id)

    def list(self):
        return self.store.list()

    def transition(self, ticket_id, payload):
        positive_integer(ticket_id, 'ticket_id')
        if not isinstance(payload, dict) or not {'version', 'state'} <= set(payload):
            invalid('Transition requires version and state')
        if set(payload) - {'version', 'state', 'assignee', 'reason'}:
            invalid('Unexpected transition field')
        positive_integer(payload['version'], 'version')
        # Storage validates optional fields after checking the version atomically.
        extras = {key: payload[key] for key in ('assignee', 'reason') if key in payload}
        return self.store.transition(ticket_id, payload['version'], payload['state'],
                                     self._now(), **extras)
