"""Validation shared by repair service components."""


class RepairError(Exception):
    """A public business error with a machine readable code and message."""

    def __init__(self, code, message=None):
        self.code = str(code)
        super().__init__(str(message) if message else self.code)


def validate_text(value, field, limit):
    """Return stripped text within the field's inclusive length limit."""
    if not isinstance(value, str):
        raise RepairError('INVALID', f'{field} must be a string')
    value = value.strip()
    if not 1 <= len(value) <= limit:
        raise RepairError('INVALID', f'{field} must contain 1–{limit} characters')
    return value


def validate_positive_int(value, field='id'):
    """Validate identifiers and versions without accepting bool as int."""
    if type(value) is not int or value <= 0:
        raise RepairError('INVALID', f'{field} must be a positive integer')
    return value


def validate_new(payload):
    """Validate a five-field creation object without mutating it."""
    fields = {'device_id', 'category', 'description', 'priority', 'reporter'}
    if not isinstance(payload, dict) or set(payload) != fields:
        raise RepairError('INVALID', 'Creation requires exactly the five creation fields')
    for field, choices in [('category', ('electrical', 'mechanical', 'network')),
                           ('priority', ('P1', 'P2', 'P3'))]:
        if not isinstance(payload[field], str) or payload[field] not in choices:
            raise RepairError('INVALID', f'Invalid {field}')
    return {
        'device_id': validate_text(payload['device_id'], 'device_id', 40),
        'category': payload['category'],
        'description': validate_text(payload['description'], 'description', 300),
        'priority': payload['priority'],
        'reporter': validate_text(payload['reporter'], 'reporter', 80),
    }


def allowed_transition(old_state, new_state):
    """Return whether the states form one edge of the public state path."""
    if not isinstance(old_state, str) or not isinstance(new_state, str):
        return False
    return (old_state, new_state) in (
        ('NEW', 'ASSIGNED'), ('ASSIGNED', 'IN_PROGRESS'),
        ('IN_PROGRESS', 'AWAITING_ACCEPTANCE'),
        ('AWAITING_ACCEPTANCE', 'CLOSED'), ('AWAITING_ACCEPTANCE', 'REJECTED'),
    )
