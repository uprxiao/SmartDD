"""SLA arithmetic in a fixed UTC+08 weekday working calendar."""

import re
from datetime import datetime, timedelta, timezone

from .domain import RepairError


SERVICE_TZ = timezone(timedelta(hours=8))
_ISO = re.compile(
    r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}'
    r'(?:\.[0-9]+)?(?:Z|[+-][0-9]{2}:[0-9]{2})'
)


def parse_time(value):
    """Parse an aware ISO timestamp and return an aware UTC datetime at seconds.

    Fractional seconds are discarded consistently for storage and SLA arithmetic.
    Malformed input raises RepairError(INVALID), never a datetime parser error.
    """
    if not isinstance(value, str) or _ISO.fullmatch(value) is None:
        raise RepairError('INVALID', 'Time must be an ISO timestamp with timezone')
    if not value.endswith('Z'):
        if int(value[-5:-3]) > 23 or int(value[-2:]) > 59:
            raise RepairError('INVALID', 'Invalid timezone offset')
    try:
        parsed = datetime.fromisoformat(value[:-1] + '+00:00' if value.endswith('Z') else value)
        return parsed.astimezone(timezone.utc).replace(microsecond=0)
    except (ValueError, OverflowError) as error:
        raise RepairError('INVALID', 'Invalid timestamp') from error


def utc_string(value):
    """Format an aware datetime as YYYY-MM-DDTHH:MM:SSZ in UTC."""
    if not isinstance(value, datetime) or value.tzinfo is None or value.utcoffset() is None:
        raise RepairError('INVALID', 'Time must have a timezone')
    try:
        return value.astimezone(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')
    except (ValueError, OverflowError) as error:
        raise RepairError('INVALID', 'Invalid timestamp') from error


def _working_start(value):
    while value.weekday() >= 5 or value.hour >= 17:
        value = (value + timedelta(days=1)).replace(hour=9, minute=0, second=0)
    if value.hour < 9:
        value = value.replace(hour=9, minute=0, second=0)
    return value


def due_at(start, priority):
    """Return the UTC deadline after 4/8/16 actual working hours."""
    if not isinstance(priority, str) or priority not in ('P1', 'P2', 'P3'):
        raise RepairError('INVALID', 'Invalid priority')
    value = parse_time(start)
    remaining = timedelta(hours={'P1': 4, 'P2': 8, 'P3': 16}[priority])
    try:
        value = value.astimezone(SERVICE_TZ)
        while True:
            value = _working_start(value)
            closing = value.replace(hour=17, minute=0, second=0)
            available = closing - value
            if remaining <= available:
                return utc_string(value + remaining)
            remaining -= available
            value = closing
    except (ValueError, OverflowError) as error:
        raise RepairError('INVALID', 'SLA deadline exceeds supported date range') from error
