'''UTC 时钟与固定格式输出。'''

from __future__ import annotations

from datetime import datetime, timezone
from typing import Callable

Clock = Callable[[], datetime]
_TIME_FORMAT = '%Y-%m-%d %H:%M:%S'


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def utc_now_str(clock: Clock | None = None) -> str:
    '''返回 UTC 时间，格式为 YYYY-MM-DD HH:MM:SS。'''
    current = _utc_now() if clock is None else clock()
    if not isinstance(current, datetime):
        raise TypeError('clock 必须返回 datetime')
    if current.tzinfo is None or current.utcoffset() is None:
        raise ValueError('clock 必须返回带时区的 datetime')
    return current.astimezone(timezone.utc).strftime(_TIME_FORMAT)
