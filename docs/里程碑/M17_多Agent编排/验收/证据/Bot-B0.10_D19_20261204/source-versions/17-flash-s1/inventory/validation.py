'''服务端纯校验函数，不访问数据库。'''

from __future__ import annotations

import re
from typing import Any

from .errors import ValidationError

_DIGITS = re.compile(r'[0-9]+')
_SKU_MAX_LEN = 64
_THRESHOLD_FIELD = 'low_stock_threshold'


def clean_text(value: Any, field: str, max_len: int) -> str:
    if not isinstance(value, str):
        raise ValidationError('invalid_type', f'{field} 必须是文本', field)
    text = value.strip()
    if not text:
        raise ValidationError('required', f'{field} 不能为空', field)
    if len(text) > max_len:
        raise ValidationError(
            'too_long',
            f'{field} 长度不能超过 {max_len} 个字符',
            field,
            {'max_len': max_len},
        )
    return text


def clean_sku(value: Any) -> tuple[str, str]:
    sku = clean_text(value, 'sku', _SKU_MAX_LEN)
    return sku, sku.casefold()


def _parse_uint(value: Any, field: str, allow_zero: bool) -> int:
    expected = '非负整数' if allow_zero else '正整数'
    if isinstance(value, bool):
        raise ValidationError('invalid_integer', f'{field} 必须是{expected}', field)
    if isinstance(value, int):
        number = value
    elif isinstance(value, str):
        text = value.strip()
        if _DIGITS.fullmatch(text) is None:
            raise ValidationError('invalid_integer', f'{field} 必须是{expected}', field)
        try:
            number = int(text)
        except ValueError:
            raise ValidationError(
                'invalid_integer', f'{field} 必须是{expected}', field
            ) from None
    else:
        raise ValidationError('invalid_integer', f'{field} 必须是{expected}', field)
    if number < 0 or (number == 0 and not allow_zero):
        raise ValidationError('out_of_range', f'{field} 必须是{expected}', field)
    return number


def parse_positive_int(value: Any, field: str = 'quantity') -> int:
    return _parse_uint(value, field, allow_zero=False)


def parse_threshold(value: Any) -> int:
    if value is None:
        return 0
    if isinstance(value, str) and not value.strip():
        return 0
    return _parse_uint(value, _THRESHOLD_FIELD, allow_zero=True)


def parse_id(value: Any) -> int:
    return _parse_uint(value, 'id', allow_zero=False)
