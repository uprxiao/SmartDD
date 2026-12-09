'''统一的业务异常。'''

from __future__ import annotations

from typing import Any


class InventoryError(Exception):
    '''可序列化为统一错误响应的业务异常。'''

    def __init__(
        self,
        code: str,
        message: str,
        field: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        self.code = code
        self.message = message
        self.field = field
        self.details = dict(details) if details is not None else {}
        super().__init__(message)

    def to_dict(self) -> dict[str, Any]:
        return {
            'ok': False,
            'error': {
                'code': self.code,
                'message': self.message,
                'field': self.field,
                'details': self.details,
            },
        }


class ValidationError(InventoryError):
    '''输入校验失败。'''


class DuplicateSkuError(ValidationError):
    '''SKU 已存在。'''


class NotFoundError(InventoryError):
    '''资源不存在。'''


class InsufficientStockError(InventoryError):
    '''库存不足。'''


class StartupError(InventoryError):
    '''启动失败。'''


class ClockRegressionError(InventoryError):
    '''服务端时钟回拨，拒绝写入（R10、R18）。'''

    def __init__(
        self,
        last_occurred_at: str,
        now: str,
        message: str = '服务器时间早于最近一条流水，操作未执行，请稍后重试',
    ) -> None:
        super().__init__(
            code='clock_regressed',
            message=message,
            field=None,
            details={'last_occurred_at': last_occurred_at, 'now': now},
        )
