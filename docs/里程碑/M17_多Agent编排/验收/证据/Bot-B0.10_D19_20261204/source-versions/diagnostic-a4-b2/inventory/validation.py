'''服务端纯校验函数，不访问数据库。'''

from __future__ import annotations

import re
from typing import Any

from .errors import NotFoundError, ValidationError

_DIGITS = re.compile(r'[0-9]+')
_SKU_MAX_LEN = 64


def _clean(value: Any, field: str, max_len: int, required_code: str, too_long_code: str) -> str:
    if not isinstance(value, str):
        raise ValidationError(required_code, f'{field} 必须是文本', field)
    text = value.strip()
    if not text:
        raise ValidationError(required_code, f'{field} 不能为空', field)
    if len(text) > max_len:
        raise ValidationError(
            too_long_code,
            f'{field} 长度不能超过 {max_len} 个字符',
            field,
            {'max_len': max_len},
        )
    return text


def clean_text(value: Any, field: str, max_len: int) -> str:
    return _clean(value, field, max_len, f'{field}_required', f'{field}_too_long')


def clean_sku(value: Any) -> tuple[str, str]:
    sku = _clean(value, 'sku', _SKU_MAX_LEN, 'sku_required', 'sku_too_long')
    return sku, sku.casefold()


def _parse_uint(value: Any, label: str, allow_zero: bool, code: str, field: str) -> int:
    expected = '非负整数' if allow_zero else '正整数'
    if isinstance(value, bool):
        raise ValidationError(code, f'{label} 必须是{expected}', field)
    if isinstance(value, int):
        number = value
    elif isinstance(value, str):
        text = value.strip()
        if _DIGITS.fullmatch(text) is None:
            raise ValidationError(code, f'{label} 必须是{expected}', field)
        try:
            number = int(text)
        except ValueError:
            raise ValidationError(code, f'{label} 必须是{expected}', field) from None
    else:
        raise ValidationError(code, f'{label} 必须是{expected}', field)
    if number < 0 or (number == 0 and not allow_zero):
        raise ValidationError(code, f'{label} 必须是{expected}', field)
    return number


def parse_positive_int(value: Any, field: str = 'quantity') -> int:
    return _parse_uint(value, field, False, 'quantity_invalid', field)


_SQLITE_INT_MAX = 2**63 - 1


def parse_threshold(value: Any) -> int:
    if value is None:
        return 0
    if isinstance(value, str) and not value.strip():
        return 0
    number = _parse_uint(value, 'low_threshold', True, 'threshold_invalid', 'low_threshold')
    if number > _SQLITE_INT_MAX:
        raise ValidationError(
            'threshold_invalid',
            f'low_threshold 不能超过 {_SQLITE_INT_MAX}',
            'low_threshold',
            {'max': _SQLITE_INT_MAX},
        )
    return number


def parse_id(value: Any) -> int:
    number = _parse_uint(value, 'id', False, 'material_id_invalid', 'id')
    if number > _SQLITE_INT_MAX:
        # 超出 SQLite INTEGER 可表示范围的正整数不可能是库中存在的物料，
        # 在参数绑定前按物料不存在返回，避免绑定阶段溢出为非业务异常。
        raise NotFoundError(
            'material_not_found',
            '物料不存在',
            'material_id',
            {'material_id': number},
        )
    return number
