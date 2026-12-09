"""物料新增与编辑（R04）。"""
import sqlite3
from . import db, validation
from .clock import utc_now_str
from .errors import DuplicateSkuError, NotFoundError

COLS = "id, sku, name, category, low_threshold, stock, created_at, updated_at"


def _mat(row):
    return {"id": row[0], "sku": row[1], "name": row[2], "category": row[3],
            "low_threshold": row[4], "stock": row[5],
            "created_at": row[6], "updated_at": row[7]}


def _get(conn, material_id):
    row = conn.execute("SELECT " + COLS + " FROM materials WHERE id = ?", (material_id,)).fetchone()
    return None if row is None else _mat(row)


def _taken(conn, sku_key, exclude_id=None):
    if exclude_id is None:
        row = conn.execute("SELECT 1 FROM materials WHERE sku_key = ?", (sku_key,)).fetchone()
    else:
        row = conn.execute("SELECT 1 FROM materials WHERE sku_key = ? AND id <> ?",
                           (sku_key, exclude_id)).fetchone()
    return row is not None


def _dup(sku):
    return DuplicateSkuError("sku_duplicate", "该 SKU 已存在，请更换后重试",
                             field="sku", details={"sku": sku})


def _nf(material_id):
    return NotFoundError("material_not_found", "物料不存在",
                         field="material_id", details={"material_id": material_id})


def _fields(sku, name, category, low_threshold):
    sku_value, sku_key = validation.clean_sku(sku)
    name_value = validation.clean_text(name, "name", 100)
    category_value = validation.clean_text(category, "category", 50)
    threshold = validation.parse_threshold(low_threshold)
    return sku_value, sku_key, name_value, category_value, threshold


def _conflict(exc):
    m = str(exc).upper()
    return "UNIQUE" in m and "SKU" in m


def create_material(conn, sku, name, category, low_threshold=None, *, clock=None):
    """新增物料，初始库存固定为 0；返回物料字典。"""
    sku_v, sku_key, name_v, cat_v, threshold = _fields(sku, name, category, low_threshold)
    try:
        with db.write_tx(conn):
            if _taken(conn, sku_key):
                raise _dup(sku_v)
            now = utc_now_str(clock)
            cur = conn.execute(
                "INSERT INTO materials (sku, sku_key, name, category, low_threshold, "
                "stock, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)",
                (sku_v, sku_key, name_v, cat_v, threshold, now, now))
            material = _get(conn, cur.lastrowid)
    except sqlite3.IntegrityError as exc:
        if _conflict(exc):
            raise _dup(sku_v) from exc
        raise
    return material


def update_material(conn, material_id, sku, name, category, low_threshold=None, *, clock=None):
    """编辑 SKU/名称/分类/低库存阈值，不触碰库存；返回更新后物料字典。"""
    mid = validation.parse_id(material_id)
    sku_v, sku_key, name_v, cat_v, threshold = _fields(sku, name, category, low_threshold)
    try:
        with db.write_tx(conn):
            if _get(conn, mid) is None:
                raise _nf(mid)
            if _taken(conn, sku_key, exclude_id=mid):
                raise _dup(sku_v)
            now = utc_now_str(clock)
            conn.execute(
                "UPDATE materials SET sku = ?, sku_key = ?, name = ?, category = ?, "
                "low_threshold = ?, updated_at = ? WHERE id = ?",
                (sku_v, sku_key, name_v, cat_v, threshold, now, mid))
            material = _get(conn, mid)
    except sqlite3.IntegrityError as exc:
        if _conflict(exc):
            raise _dup(sku_v) from exc
        raise
    return material
