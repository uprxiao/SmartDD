"""入库/出库原子事务（R07、R08、R09、R11、R18）。"""
from . import db, validation
from .clock import utc_now_str
from .errors import InsufficientStockError, InventoryError, NotFoundError, ValidationError

try:
    from .errors import ClockRegressionError
except ImportError:  # errors.py 尚未导出该子类时的本地兼容定义
    class ClockRegressionError(InventoryError):
        """服务端时钟回拨。"""

MAX_STOCK = 2 ** 63 - 1
COLS = "id, sku, name, category, low_threshold, stock, created_at, updated_at"


def _mat(row):
    return {"id": row[0], "sku": row[1], "name": row[2], "category": row[3],
            "low_threshold": row[4], "stock": row[5],
            "created_at": row[6], "updated_at": row[7]}


def _get(conn, material_id):
    row = conn.execute("SELECT " + COLS + " FROM materials WHERE id = ?", (material_id,)).fetchone()
    return None if row is None else _mat(row)


def _last(conn):
    row = conn.execute("SELECT MAX(occurred_at) FROM movements").fetchone()
    return None if row is None else row[0]


def _nf(material_id):
    return NotFoundError("material_not_found", "物料不存在",
                         field="material_id", details={"material_id": material_id})


def _clock_regressed(last, now):
    return ClockRegressionError("clock_regressed", "系统时钟异常，请稍后重试",
                                details={"last_occurred_at": last, "now": now})


def _apply(conn, material_id, quantity, direction, clock):
    mid = validation.parse_id(material_id)
    qty = validation.parse_positive_int(quantity)
    with db.write_tx(conn):
        last = _last(conn)
        now = utc_now_str(clock)
        if last is not None and now < last:
            raise _clock_regressed(last, now)
        row = conn.execute("SELECT stock FROM materials WHERE id = ?", (mid,)).fetchone()
        if row is None:
            raise _nf(mid)
        stock = row[0]
        if direction == "IN":
            new_stock = stock + qty
            if new_stock > MAX_STOCK:
                raise ValidationError("quantity_too_large", "入库后库存数量超出允许范围",
                                      field="quantity", details={"stock": stock, "quantity": qty})
        else:
            if qty > stock:
                raise InsufficientStockError("insufficient_stock",
                                             f"库存不足，当前可用库存 {stock} 件",
                                             field="quantity",
                                             details={"available": stock, "requested": qty})
            new_stock = stock - qty
        cur = conn.execute(
            "UPDATE materials SET stock = ?, updated_at = ? WHERE id = ? AND stock = ?",
            (new_stock, now, mid, stock))
        if cur.rowcount != 1:
            raise RuntimeError("物料库存更新冲突")
        cur = conn.execute(
            "INSERT INTO movements (material_id, direction, quantity, stock_after, occurred_at) "
            "VALUES (?, ?, ?, ?, ?)", (mid, direction, qty, new_stock, now))
        movement = {"id": cur.lastrowid, "material_id": mid, "direction": direction,
                    "quantity": qty, "stock_after": new_stock, "occurred_at": now}
        material = _get(conn, mid)
    return {"movement": movement, "material": material}


def stock_in(conn, material_id, quantity, *, clock=None):
    return _apply(conn, material_id, quantity, "IN", clock)


def stock_out(conn, material_id, quantity, *, clock=None):
    return _apply(conn, material_id, quantity, "OUT", clock)
