'''物料库存管理包公开接口。'''

from __future__ import annotations

from .db import init_db, open_db
from .errors import (
    ClockRegressionError,
    DuplicateSkuError,
    InsufficientStockError,
    InventoryError,
    NotFoundError,
    StartupError,
    ValidationError,
)
from .materials import create_material, update_material
from .movements import stock_in, stock_out

__all__ = [
    'InventoryError',
    'ValidationError',
    'DuplicateSkuError',
    'NotFoundError',
    'InsufficientStockError',
    'StartupError',
    'ClockRegressionError',
    'create_material',
    'update_material',
    'stock_in',
    'stock_out',
    'open_db',
    'init_db',
]
