"""Domain rules for the device repair ticket service.

This module is intentionally free of storage, time and HTTP concerns.
It exposes:

* :class:`RepairError` - error carrying a machine readable ``code``.
* :func:`validate_new` - normalize a creation payload (AC01/AC02).
* :func:`allowed_transition` - decide whether a state change is legal (AC03).
"""

from __future__ import annotations

#: Fields that must appear exactly once in a creation payload.
NEW_FIELDS = ("device_id", "category", "description", "priority", "reporter")

#: Allowed categories; matching is strictly case-sensitive.
CATEGORIES = frozenset({"electrical", "mechanical", "network"})

#: Allowed priorities; matching is strictly case-sensitive.
PRIORITIES = frozenset({"P1", "P2", "P3"})

#: Ticket lifecycle states.
STATES = frozenset(
    {
        "NEW",
        "ASSIGNED",
        "IN_PROGRESS",
        "AWAITING_ACCEPTANCE",
        "CLOSED",
        "REJECTED",
    }
)

#: Maximum length of each free-text creation field after trimming.
_TEXT_LIMITS = {"device_id": 40, "description": 300, "reporter": 80}

#: The only legal forward edges of the lifecycle.  ``CLOSED`` and
#: ``REJECTED`` have no outgoing edges because they are terminal.
_STATE_TRANSITIONS = {
    "NEW": frozenset({"ASSIGNED"}),
    "ASSIGNED": frozenset({"IN_PROGRESS"}),
    "IN_PROGRESS": frozenset({"AWAITING_ACCEPTANCE"}),
    "AWAITING_ACCEPTANCE": frozenset({"CLOSED", "REJECTED"}),
    "CLOSED": frozenset(),
    "REJECTED": frozenset(),
}

_ERROR_CODES = ("INVALID", "NOT_FOUND", "CONFLICT")


class RepairError(Exception):
    """Domain error with a stable machine readable ``code``.

    ``code`` is one of ``INVALID``, ``NOT_FOUND`` or ``CONFLICT`` and
    ``str(error)`` is always a non-empty readable message.
    """

    def __init__(self, code, message=None):
        if not isinstance(code, str) or code not in _ERROR_CODES:
            raise ValueError(f"invalid RepairError code: {code!r}")
        text = "" if message is None else str(message)
        if not text.strip():
            text = code
        self.code = code
        super().__init__(text)


def _invalid(message):
    return RepairError("INVALID", message)


def validate_new(payload):
    """Return the normalized five-field creation payload or raise INVALID.

    The input mapping is read but never modified.  ``device_id``,
    ``description`` and ``reporter`` are trimmed; ``category`` and
    ``priority`` must match their enumerations exactly (case-sensitive).
    """

    if not isinstance(payload, dict):
        raise _invalid("payload must be a JSON object")

    provided = set(payload.keys())
    expected = set(NEW_FIELDS)

    missing = expected - provided
    if missing:
        raise _invalid("missing field(s): " + ", ".join(sorted(missing)))

    extra = provided - expected
    if extra:
        raise _invalid("unexpected field(s): " + ", ".join(sorted(map(str, extra))))

    normalized = {}

    for field in ("device_id", "description", "reporter"):
        value = payload[field]
        if not isinstance(value, str):
            raise _invalid(f"{field} must be a string")
        text = value.strip()
        limit = _TEXT_LIMITS[field]
        if not 1 <= len(text) <= limit:
            raise _invalid(
                f"{field} must be between 1 and {limit} characters after trimming"
            )
        normalized[field] = text

    category = payload["category"]
    if not isinstance(category, str) or category not in CATEGORIES:
        raise _invalid("category must be one of: electrical, mechanical, network")
    normalized["category"] = category

    priority = payload["priority"]
    if not isinstance(priority, str) or priority not in PRIORITIES:
        raise _invalid("priority must be one of: P1, P2, P3")
    normalized["priority"] = priority

    return normalized


def allowed_transition(old_state, new_state):
    """Return ``True`` iff ``old_state -> new_state`` is a legal edge."""

    if not isinstance(old_state, str) or not isinstance(new_state, str):
        return False
    return new_state in _STATE_TRANSITIONS.get(old_state, frozenset())
