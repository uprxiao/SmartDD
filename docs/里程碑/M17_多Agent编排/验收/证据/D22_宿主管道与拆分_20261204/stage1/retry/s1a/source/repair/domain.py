"""Validation and state rules for repair tickets."""


class RepairError(Exception):
    """A readable domain failure with a machine-readable code."""

    def __init__(self, code: str, message: str = ""):
        self.code = str(code)
        super().__init__(message or self.code)


_TEXT_LIMITS = {"device_id": 40, "description": 300, "reporter": 80}
_ENUMS = {
    "category": frozenset(("electrical", "mechanical", "network")),
    "priority": frozenset(("P1", "P2", "P3")),
}
_FIELDS = frozenset((*_TEXT_LIMITS, *_ENUMS))
_TRANSITIONS = frozenset((
    ("NEW", "ASSIGNED"),
    ("ASSIGNED", "IN_PROGRESS"),
    ("IN_PROGRESS", "AWAITING_ACCEPTANCE"),
    ("AWAITING_ACCEPTANCE", "CLOSED"),
    ("AWAITING_ACCEPTANCE", "REJECTED"),
))


def validate_new(payload):
    """Return a fresh normalized creation dict, or raise INVALID."""
    if not isinstance(payload, dict) or payload.keys() != _FIELDS:
        raise RepairError("INVALID", "Creation requires exactly five fields")
    result = {}
    for field, value in payload.items():
        if not isinstance(value, str):
            raise RepairError("INVALID", f"{field} must be a string")
        if field in _TEXT_LIMITS:
            value = value.strip()
            if not 1 <= len(value) <= _TEXT_LIMITS[field]:
                raise RepairError("INVALID", f"{field} has an invalid text length")
        elif value not in _ENUMS[field]:
            raise RepairError("INVALID", f"{field} has an invalid value")
        result[field] = value
    return result


def allowed_transition(old_state, new_state):
    """Whether a pair represents one permitted forward state change."""
    if not isinstance(old_state, str) or not isinstance(new_state, str):
        return False
    return (old_state, new_state) in _TRANSITIONS
