'''数据库连接、初始化、事务与一致性审计辅助。'''

from __future__ import annotations

import contextlib
import os
import sqlite3
from collections.abc import Iterator

from inventory.errors import StartupError

SCHEMA_VERSION = 1

_DDL: tuple[str, ...] = (
    '''CREATE TABLE IF NOT EXISTS materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL CHECK (length(sku) BETWEEN 1 AND 64),
  sku_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  category TEXT NOT NULL CHECK (length(category) BETWEEN 1 AND 50),
  low_threshold INTEGER NOT NULL DEFAULT 0 CHECK (typeof(low_threshold)='integer' AND low_threshold >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (typeof(stock)='integer' AND stock >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)''',
    'CREATE INDEX IF NOT EXISTS idx_materials_category ON materials(category)',
    '''CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE RESTRICT,
  direction TEXT NOT NULL CHECK (direction IN ('IN','OUT')),
  quantity INTEGER NOT NULL CHECK (typeof(quantity)='integer' AND quantity > 0),
  stock_after INTEGER NOT NULL CHECK (typeof(stock_after)='integer' AND stock_after >= 0),
  occurred_at TEXT NOT NULL CHECK (occurred_at GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9] [0-2][0-9]:[0-5][0-9]:[0-5][0-9]')
)''',
    'CREATE INDEX IF NOT EXISTS idx_movements_time ON movements(occurred_at, id)',
    'CREATE INDEX IF NOT EXISTS idx_movements_material ON movements(material_id, occurred_at, id)',
    '''CREATE TRIGGER IF NOT EXISTS movements_no_update BEFORE UPDATE ON movements BEGIN SELECT RAISE(ABORT, 'movement is immutable'); END''',
    '''CREATE TRIGGER IF NOT EXISTS movements_no_delete BEFORE DELETE ON movements BEGIN SELECT RAISE(ABORT, 'movement is immutable'); END''',
)


def open_db(path: str) -> sqlite3.Connection:
    '''打开数据库连接并应用统一 PRAGMA。'''
    conn = sqlite3.connect(path, isolation_level=None, timeout=5)
    try:
        conn.row_factory = sqlite3.Row
        conn.execute('PRAGMA foreign_keys = ON')
        conn.execute('PRAGMA journal_mode = WAL')
        conn.execute('PRAGMA synchronous = FULL')
        conn.execute('PRAGMA busy_timeout = 5000')
    except BaseException:
        conn.close()
        raise
    return conn


@contextlib.contextmanager
def write_tx(conn: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    '''BEGIN IMMEDIATE 写事务：正常 COMMIT，异常 ROLLBACK 后原样重抛。'''
    conn.execute('BEGIN IMMEDIATE')
    try:
        yield conn
        conn.execute('COMMIT')
    except BaseException:
        if conn.in_transaction:
            try:
                conn.execute('ROLLBACK')
            except sqlite3.Error:
                pass
        raise


def _apply_ddl(conn: sqlite3.Connection) -> None:
    for statement in _DDL:
        conn.execute(statement)


def init_db(path: str) -> None:
    '''初始化或校验数据库结构；不写入任何业务数据。'''
    parent = os.path.dirname(os.path.abspath(path))
    if not os.path.isdir(parent):
        raise StartupError('db_path_invalid', '数据库文件所在目录不存在，请先创建目录。')

    try:
        conn = open_db(path)
    except sqlite3.Error as exc:
        raise StartupError('db_not_sqlite', '数据库文件无法打开或不是有效的 SQLite 文件。') from exc

    try:
        try:
            version = int(conn.execute('PRAGMA user_version').fetchone()[0])
            user_tables = conn.execute(
                '''SELECT name FROM sqlite_master
                   WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
                '''
            ).fetchall()
        except sqlite3.DatabaseError as exc:
            raise StartupError('db_not_sqlite', '数据库文件不是有效的 SQLite 文件。') from exc

        if version == SCHEMA_VERSION:
            with write_tx(conn):
                _apply_ddl(conn)
        elif version == 0 and not user_tables:
            with write_tx(conn):
                _apply_ddl(conn)
                conn.execute(f'PRAGMA user_version = {SCHEMA_VERSION}')
        else:
            raise StartupError('schema_mismatch', '数据库结构版本不匹配，请使用匹配版本的数据文件。')
    finally:
        conn.close()


def check_invariants(conn: sqlite3.Connection) -> list[str]:
    '''R11 一致性审计：返回违规说明列表，无违规返回空列表。'''
    violations: list[str] = []

    totals = conn.execute(
        '''SELECT m.id AS material_id,
                  m.sku AS sku,
                  m.stock AS stock,
                  COALESCE(SUM(CASE WHEN mv.direction = 'IN' THEN mv.quantity ELSE -mv.quantity END), 0) AS expected
           FROM materials AS m
           LEFT JOIN movements AS mv ON mv.material_id = m.id
           GROUP BY m.id, m.sku, m.stock
           ORDER BY m.id'''
    ).fetchall()
    for row in totals:
        sku = row['sku']
        stock = row['stock']
        expected = row['expected']
        if stock != expected:
            violations.append(f'物料 {sku} 的库存 {stock} 与流水累计 {expected} 不一致')
        if stock < 0:
            violations.append(f'物料 {sku} 的库存为负数：{stock}')

    running: dict[int, int] = {}
    movements = conn.execute(
        '''SELECT id, material_id, direction, quantity, stock_after
           FROM movements
           ORDER BY material_id, occurred_at, id'''
    ).fetchall()
    for row in movements:
        material_id = row['material_id']
        delta = row['quantity'] if row['direction'] == 'IN' else -row['quantity']
        running[material_id] = running.get(material_id, 0) + delta
        movement_id = row['id']
        stock_after = row['stock_after']
        if running[material_id] != stock_after:
            violations.append(
                f'流水 {movement_id} 的变动后库存 {stock_after} 与按时间累计 {running[material_id]} 不一致'
            )

    return violations
