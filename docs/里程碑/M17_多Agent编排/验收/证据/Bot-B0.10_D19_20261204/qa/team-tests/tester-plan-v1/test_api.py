import argparse
import json
import re
import sys
import uuid
import urllib.request
import urllib.error


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise RuntimeError('Unexpected redirect: ' + newurl)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base-url', required=True)
    args = parser.parse_args()
    match = re.fullmatch(r'http://127\.0\.0\.1(?::([0-9]{1,5}))?/?', args.base_url)
    if not match or (match.group(1) and not 1 <= int(match.group(1)) <= 65535):
        parser.error('--base-url must be http://127.0.0.1[:port]')
    base = args.base_url.rstrip('/')
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    failures = []
    dates = []

    def equal(label, actual, expected):
        if type(actual) is not type(expected) or actual != expected:
            raise AssertionError(f'{label}: expected={expected!r}, actual={actual!r}')

    def api(method, path, payload=None, status=200, code=None):
        if payload is not None:
            payload = dict(payload, request_id=str(uuid.uuid4()))
        data = None if payload is None else json.dumps(payload).encode('utf-8')
        req = urllib.request.Request(base + path, data=data, method=method,
                                     headers={'Content-Type': 'application/json'})
        try:
            response = opener.open(req, timeout=10)
        except urllib.error.HTTPError as exc:
            response = exc
        with response:
            actual_status = response.code
            raw = response.read().decode('utf-8')
        try:
            body = json.loads(raw)
        except ValueError:
            raise AssertionError(f'{method} {path}: HTTP {actual_status}, body={raw!r}')
        context = f'{method} {path}: response={body!r}'
        equal(context + ' status', actual_status, status)
        equal(context + ' ok', body.get('ok'), code is None)
        if code is not None:
            equal(context + ' error.code', body.get('error', {}).get('code'), code)
        return body

    def run(label, test):
        try:
            test()
            print('PASS:', label)
        except Exception as exc:
            failures.append(label)
            print(f'FAIL: {label}: {type(exc).__name__}: {exc}', file=sys.stderr)

    tag = uuid.uuid4().hex
    sku, category = 't05-' + tag, 'cat-' + tag
    created = api('POST', '/api/materials', {'sku': ' ' + sku + ' ',
                  'name': ' Core item ', 'category': ' ' + category + ' ',
                  'low_threshold': '5'}, status=201)['material']
    mid = created['id']
    if type(mid) is not int or mid < 1:
        raise AssertionError(f'Invalid created material: {created!r}')
    detail = lambda: api('GET', f'/api/materials/{mid}')['material']
    movements = lambda: api('GET', f'/api/movements?material_id={mid}&direction=ALL&page=1')

    def creation():
        for key, expected in [('sku', sku), ('name', 'Core item'),
                              ('category', category), ('low_threshold', 5), ('stock', 0)]:
            equal('created.' + key, created.get(key), expected)
        equal('initial low_stock', detail().get('low_stock'), True)

    def rejected(path, payload, status, code, expected_details=None):
        before, history = detail(), movements()
        result = api('POST', path, payload, status=status, code=code)
        if expected_details is not None:
            for key, value in expected_details.items():
                equal('error.details.' + key, result['error']['details'].get(key), value)
        equal('unchanged material', detail(), before)
        equal('unchanged movements', movements(), history)

    run('创建字段去空白及初始库存', creation)
    run('SKU 去空白及大小写重复', lambda: rejected('/api/materials',
        {'sku': ' ' + sku.upper() + ' ', 'name': 'Duplicate',
         'category': category, 'low_threshold': 5}, 409, 'sku_duplicate'))
    for endpoint in ('stock-in', 'stock-out'):
        for quantity in (0, -1, 1.5, True, 'abc'):
            run(f'{endpoint} 非法数量 {quantity!r}', lambda e=endpoint, q=quantity:
                rejected('/api/' + e, {'material_id': mid, 'quantity': q}, 400, 'quantity_invalid'))

    def move(endpoint, quantity, direction, stock, low):
        result = api('POST', '/api/' + endpoint,
                     {'material_id': mid, 'quantity': quantity}, status=201)
        movement = result['movement']
        dates.append(movement['occurred_at'][:10])
        for key, expected in [('material_id', mid), ('direction', direction),
                              ('quantity', int(quantity)), ('stock_after', stock)]:
            equal('movement.' + key, movement.get(key), expected)
        for material in (result['material'], detail()):
            equal('material.stock', material.get('stock'), stock)
            equal('material.low_stock', material.get('low_stock'), low)

    run('正入库', lambda: move('stock-in', '8', 'IN', 8, False))
    run('正出库及阈值相等', lambda: move('stock-out', 3, 'OUT', 5, True))
    run('库存不足无副作用', lambda: rejected('/api/stock-out',
        {'material_id': mid, 'quantity': 6}, 409, 'insufficient_stock', {'available': 5, 'requested': 6}))

    def queries():
        result = api('GET', f'/api/materials?q={sku.upper()}&category={category}&low_only=1&page=1')
        for key, value in [('total', 1), ('page', 1), ('page_size', 20), ('total_pages', 1)]:
            equal('materials.' + key, result.get(key), value)
        equal('queried items', result['items'], [detail()])
        history = movements()
        equal('movement total', history['total'], 2)
        equal('movement item count', len(history['items']), 2)
        for row, direction, quantity, stock in zip(history['items'], ('OUT', 'IN'), (3, 8), (5, 8)):
            for key, value in [('material_id', mid), ('sku', sku), ('name', 'Core item'),
                               ('direction', direction), ('quantity', quantity), ('stock_after', stock)]:
                equal('queried movement.' + key, row.get(key), value)

    def statistics():
        equal('successful movement dates', len(dates), 2)
        stats = api('GET', f'/api/stats?category={category}&date_from={min(dates)}&date_to={max(dates)}')
        for key, value in [('category', category), ('date_from', min(dates)), ('date_to', max(dates)),
                           ('in_total', 8), ('out_total', 3), ('net', 5), ('movement_count', 2)]:
            equal('stats.' + key, stats.get(key), value)
        overview = api('GET', '/api/overview?category=' + category)
        for key, value in [('category', category), ('material_count', 1), ('stock_total', 5), ('low_count', 1)]:
            equal('overview.' + key, overview.get(key), value)

    run('物料查询及流水实际字段', queries)
    run('流水统计及库存概览', statistics)
    print(f'失败项数={len(failures)}; 失败项={failures!r}')
    return 1 if failures else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as exc:
        print(f'FATAL: {type(exc).__name__}: {exc}', file=sys.stderr)
        sys.exit(1)
