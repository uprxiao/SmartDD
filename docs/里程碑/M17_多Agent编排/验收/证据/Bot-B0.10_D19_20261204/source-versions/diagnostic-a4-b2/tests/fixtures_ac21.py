'''AC21 合成跨日夹具，仅供测试使用。'''

from __future__ import annotations

from datetime import datetime, timezone

from inventory import create_material, init_db, open_db, stock_in, stock_out


def _clock_at(text: str):
    moment = datetime.strptime(text, '%Y-%m-%d %H:%M:%S').replace(tzinfo=timezone.utc)
    return lambda: moment


def build_ac21_db(path: str) -> dict[str, int]:
    init_db(path)
    conn = open_db(path)
    try:
        hw = create_material(conn, 'H-001', '螺丝刀', '五金',
                             clock=_clock_at('2026-11-01 00:00:00'))['id']
        fast = create_material(conn, 'F-001', '螺栓', '紧固件',
                               clock=_clock_at('2026-11-15 12:00:00'))['id']
        stock_in(conn, hw, 10, clock=_clock_at('2026-11-01 00:00:00'))
        stock_in(conn, fast, 7, clock=_clock_at('2026-11-15 12:00:00'))
        stock_out(conn, hw, 3, clock=_clock_at('2026-11-30 23:59:59'))
        stock_in(conn, hw, 5, clock=_clock_at('2026-12-01 00:00:00'))
    finally:
        conn.close()
    return {'hw': hw, 'fast': fast}
