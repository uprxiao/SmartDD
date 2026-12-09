"""Validation and state rules shared by the local service and storage."""

class RepairError(Exception):
    def __init__(self, code, message):
        self.code = code
        super().__init__(message)


def invalid(message):
    raise RepairError('INVALID', message)


def text(value, limit, name):
    if not isinstance(value, str):
        invalid(f'{name} must be text')
    value = value.strip()
    if not 1 <= len(value) <= limit:
        invalid(f'{name} must contain 1–{limit} characters')
    return value


def positive_integer(value, name):
    if type(value) is not int or value <= 0:
        invalid(f'{name} must be a positive integer')
    return value


def validate_new(payload):
    required = {'device_id', 'category', 'description', 'priority', 'reporter'}
    if not isinstance(payload, dict) or set(payload) != required:
        invalid('Creation requires exactly five fields')
    if not isinstance(payload['category'], str) or payload['category'] not in ('electrical', 'mechanical', 'network'):
        invalid('Invalid category')
    if not isinstance(payload['priority'], str) or payload['priority'] not in ('P1', 'P2', 'P3'):
        invalid('Invalid priority')
    return dict(device_id=text(payload['device_id'], 40, 'device_id'),
                category=payload['category'],
                description=text(payload['description'], 300, 'description'),
                priority=payload['priority'], reporter=text(payload['reporter'], 80, 'reporter'))


def allowed_transition(old_state, new_state):
    edges = [('NEW', 'ASSIGNED'), ('ASSIGNED', 'IN_PROGRESS'),
             ('IN_PROGRESS', 'AWAITING_ACCEPTANCE'),
             ('AWAITING_ACCEPTANCE', 'CLOSED'), ('AWAITING_ACCEPTANCE', 'REJECTED')]
    return (old_state, new_state) in edges
