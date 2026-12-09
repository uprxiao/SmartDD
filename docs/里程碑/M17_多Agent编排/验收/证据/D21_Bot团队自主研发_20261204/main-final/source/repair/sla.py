"""Accumulated business time in the fixed UTC+08:00 service timezone."""
import re
from datetime import datetime, timedelta, timezone
from .domain import invalid

LOCAL = timezone(timedelta(hours=8))
_ISO = re.compile(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$')


def parse_time(value):
    if not isinstance(value, str) or not _ISO.fullmatch(value):
        invalid('Time must be a timezone-aware ISO timestamp')
    if not value.endswith('Z'):
        hour, minute = map(int, value[-5:].split(':'))
        if hour > 23 or minute > 59:
            invalid('Invalid timezone offset')
    try:
        parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
        return parsed.astimezone(timezone.utc).replace(microsecond=0)
    except (ValueError, OverflowError):
        invalid('Invalid timestamp')


def format_time(value):
    return value.astimezone(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')


def due_at(start, priority):
    if not isinstance(priority, str) or priority not in ('P1', 'P2', 'P3'):
        invalid('Invalid priority')
    parsed = parse_time(start)
    remaining = timedelta(hours={'P1': 4, 'P2': 8, 'P3': 16}[priority])
    try:
        current = parsed.astimezone(LOCAL)
        while True:
            opening = current.replace(hour=9, minute=0, second=0, microsecond=0)
            closing = opening.replace(hour=17)
            if current.weekday() >= 5 or current >= closing:
                current = (opening + timedelta(days=1))
                continue
            if current < opening:
                current = opening
            available = closing - current
            if remaining <= available:
                return format_time(current + remaining)
            remaining -= available
            current = opening + timedelta(days=1)
    except (ValueError, OverflowError):
        invalid('Timestamp outside supported SLA range')
