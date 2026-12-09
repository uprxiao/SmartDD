"""Read-only inventory queries. IDs are validated by the service layer.

List queries return pagination dictionaries; option/category queries return
lists; get_material returns a dictionary or None. Date helpers return date
objects, and resolve_stats_range returns (start, end).
"""

import re
from datetime import date, timedelta

from inventory.errors import ValidationError

PAGE_SIZE = 20
_MATERIAL_COLUMNS = (
    'id, sku, name, category, low_threshold, stock, '
    '(low_threshold > 0 AND stock <= low_threshold) AS low_stock, '
    'created_at, updated_at'
)


def _error(code, message, field):
    raise ValidationError(code=code, message=message, field=field)


def _register_fold(conn):
    conn.create_function('fold', 1, str.casefold, deterministic=True)


def _rows(cursor):
    names = [column[0] for column in cursor.description]
    return [dict(zip(names, row)) for row in cursor.fetchall()]


def _keyword(q):
    value = '' if q is None else q.strip()
    if len(value) > 100:
        _error('q_too_long', '搜索关键词不能超过100个字符', 'q')
    return value.casefold()


def _page(page):
    if type(page) is int:
        value = page
    elif isinstance(page, str) and re.fullmatch(r'[0-9]+', page):
        value = 0
        for digit in page:
            value = value * 10 + ord(digit) - ord('0')
    else:
        _error('page_invalid', '页码必须为大于等于1的整数', 'page')
    if value < 1:
        _error('page_invalid', '页码必须为大于等于1的整数', 'page')
    return value


def _pagination(conn, select_sql, count_sql, params, page):
    total = int(conn.execute(count_sql, params).fetchone()[0])
    offset = (page - 1) * PAGE_SIZE
    # Out-of-range pages also avoid passing an oversized integer to SQLite.
    items = []
    if offset < total:
        paging = dict(params, limit=PAGE_SIZE, offset=offset)
        items = _rows(conn.execute(select_sql + ' LIMIT :limit OFFSET :offset', paging))
    return {
        'items': items,
        'page': page,
        'page_size': PAGE_SIZE,
        'total': total,
        'total_pages': (total + PAGE_SIZE - 1) // PAGE_SIZE,
    }


def _material_filter(q, category):
    clauses = []
    params = {}
    keyword = _keyword(q)
    if keyword:
        clauses.append('(instr(fold(sku), :k) > 0 OR instr(fold(name), :k) > 0)')
        params['k'] = keyword
    if category:
        clauses.append('category = :c')
        params['c'] = category
    return clauses, params


def _where(clauses):
    return ' WHERE ' + ' AND '.join(clauses) if clauses else ''


def list_materials(conn, q='', category=None, page=1, low_only=0):
    page = _page(page)
    if not ((type(low_only) is int and low_only in (0, 1)) or
            (isinstance(low_only, str) and low_only in ('0', '1'))):
        _error('low_only_invalid', '低库存筛选必须为0或1', 'low_only')
    clauses, params = _material_filter(q, category)
    if low_only in (1, '1'):
        clauses.append('(low_threshold > 0 AND stock <= low_threshold)')
    _register_fold(conn)
    where = _where(clauses)
    result = _pagination(
        conn,
        'SELECT ' + _MATERIAL_COLUMNS + ' FROM materials' + where +
        ' ORDER BY sku_key ASC, id ASC',
        'SELECT COUNT(*) FROM materials' + where,
        params, page,
    )
    for item in result['items']:
        item['low_stock'] = bool(item['low_stock'])
    return result


def material_options(conn, q=''):
    clauses, params = _material_filter(q, None)
    _register_fold(conn)
    return _rows(conn.execute(
        'SELECT id, sku, name, stock FROM materials' + _where(clauses) +
        ' ORDER BY sku_key ASC, id ASC', params,
    ))


def get_material(conn, id):
    items = _rows(conn.execute(
        'SELECT ' + _MATERIAL_COLUMNS + ' FROM materials WHERE id = :id',
        {'id': id},
    ))
    if not items:
        return None
    items[0]['low_stock'] = bool(items[0]['low_stock'])
    return items[0]


def list_categories(conn):
    return [row[0] for row in conn.execute(
        'SELECT DISTINCT category FROM materials ORDER BY category'
    ).fetchall()]


def parse_date(s, field):
    if s is None or s == '':
        return None
    if not isinstance(s, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', s):
        _error('date_invalid', '日期必须为合法的YYYY-MM-DD日期', field)
    try:
        return date.fromisoformat(s)
    except ValueError:
        _error('date_invalid', '日期必须为合法的YYYY-MM-DD日期', field)


def _date_value(value, field):
    if type(value) is date:
        return value
    return parse_date(value, field)


def _validate_range(start, end):
    if start is not None and end is not None and start > end:
        _error('date_range_invalid', '起始日期不能晚于结束日期', 'date_from')


def resolve_stats_range(date_from, date_to, today):
    default_end = _date_value(today, 'date_to')
    if default_end is None:
        _error('date_invalid', '当前UTC日期不能为空', 'date_to')
    start = _date_value(date_from, 'date_from')
    end = _date_value(date_to, 'date_to')
    if start is None:
        try:
            start = default_end - timedelta(days=29)
        except OverflowError:
            _error('date_invalid', '当前UTC日期无法计算最近30天范围', 'date_from')
    if end is None:
        end = default_end
    _validate_range(start, end)
    return start, end


def _date_filter(date_from, date_to, column):
    start = _date_value(date_from, 'date_from')
    end = _date_value(date_to, 'date_to')
    _validate_range(start, end)
    clauses = []
    params = {}
    if start is not None:
        clauses.append(column + ' >= :date_start')
        params['date_start'] = start.isoformat() + ' 00:00:00'
    if end is not None:
        clauses.append(column + ' < :date_end')
        if end == date.max:
            # No representable next date; this exclusive lexical boundary
            # still includes the entire final supported calendar day.
            params['date_end'] = end.isoformat() + ' 24:00:00'
        else:
            params['date_end'] = (end + timedelta(days=1)).isoformat() + ' 00:00:00'
    return clauses, params, start, end


def list_movements(conn, material_id=None, direction='ALL', date_from=None,
                   date_to=None, page=1):
    page = _page(page)
    if direction not in ('ALL', 'IN', 'OUT'):
        _error('direction_invalid', '流水类型必须为ALL、IN或OUT', 'direction')
    clauses, params, _, _ = _date_filter(date_from, date_to, 'm.occurred_at')
    if material_id is not None and material_id != '':
        clauses.append('m.material_id = :material_id')
        params['material_id'] = material_id
    if direction != 'ALL':
        clauses.append('m.direction = :direction')
        params['direction'] = direction
    source = ' FROM movements m JOIN materials t ON t.id = m.material_id'
    where = _where(clauses)
    return _pagination(
        conn,
        'SELECT m.id, m.occurred_at, m.material_id, t.sku, t.name, '
        'm.direction, m.quantity, m.stock_after' + source + where +
        ' ORDER BY m.occurred_at DESC, m.id DESC',
        'SELECT COUNT(*)' + source + where,
        params, page,
    )


def stats(conn, date_from, date_to, category=None):
    clauses, params, start, end = _date_filter(date_from, date_to, 'm.occurred_at')
    if start is None:
        _error('date_invalid', '统计起始日期不能为空', 'date_from')
    if end is None:
        _error('date_invalid', '统计结束日期不能为空', 'date_to')
    if category:
        clauses.append('t.category = :c')
        params['c'] = category
    row = conn.execute(
        "SELECT COALESCE(SUM(CASE WHEN m.direction = 'IN' THEN m.quantity END), 0), "
        "COALESCE(SUM(CASE WHEN m.direction = 'OUT' THEN m.quantity END), 0), "
        'COUNT(*) FROM movements m JOIN materials t ON t.id = m.material_id' +
        _where(clauses), params,
    ).fetchone()
    in_total, out_total, movement_count = map(int, row)
    return {
        'date_from': start.isoformat(),
        'date_to': end.isoformat(),
        'category': category or None,
        'in_total': in_total,
        'out_total': out_total,
        'net': in_total - out_total,
        'movement_count': movement_count,
    }


def overview(conn, category=None):
    clauses = ['category = :c'] if category else []
    params = {'c': category} if category else {}
    row = conn.execute(
        'SELECT COUNT(*), COALESCE(SUM(stock), 0), '
        'COALESCE(SUM(low_threshold > 0 AND stock <= low_threshold), 0) '
        'FROM materials' + _where(clauses), params,
    ).fetchone()
    material_count, stock_total, low_count = map(int, row)
    return {
        'category': category or None,
        'material_count': material_count,
        'stock_total': stock_total,
        'low_count': low_count,
    }
