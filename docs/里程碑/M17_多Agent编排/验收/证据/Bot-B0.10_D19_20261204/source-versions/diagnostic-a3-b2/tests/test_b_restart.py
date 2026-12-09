import json
import re
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[1]
APP = PROJECT_ROOT / 'app.py'


class RestartAndStartupTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.processes = []
        self.addCleanup(self.stop_all)
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def stop_all(self):
        for process in reversed(self.processes):
            self.stop(process)

    def stop(self, process):
        if process.poll() is None:
            process.terminate()
            try:
                process.communicate(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.communicate(timeout=5)
                self.fail('app.py 在 SIGTERM 后未及时退出')
        else:
            process.communicate(timeout=5)

    def available_port(self):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
            listener.bind(('127.0.0.1', 0))
            return listener.getsockname()[1]

    def request(self, port, method, path, payload=None):
        raw = None if payload is None else json.dumps(payload, ensure_ascii=False).encode('utf-8')
        req = urllib.request.Request('http://127.0.0.1:%d%s' % (port, path), data=raw,
                                     method=method, headers={'Content-Type': 'application/json'})
        try:
            response = self.opener.open(req, timeout=1)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            return response.code, response.read()

    def start(self, db_path, port):
        process = subprocess.Popen([sys.executable, str(APP), '--db', str(db_path), '--port', str(port)],
                                   cwd=str(PROJECT_ROOT), stdout=subprocess.PIPE,
                                   stderr=subprocess.PIPE)
        self.processes.append(process)
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            if process.poll() is not None:
                stdout, stderr = process.communicate(timeout=5)
                self.fail('app.py 启动失败：code=%s stdout=%r stderr=%r' %
                          (process.returncode, stdout, stderr))
            try:
                status, body = self.request(port, 'GET', '/')
            except (urllib.error.URLError, TimeoutError, OSError):
                time.sleep(0.05)
                continue
            self.assertEqual(status, 200)
            self.assertIsNotNone(re.search(r'<nav(?:\s|>)', body.decode('utf-8'), re.IGNORECASE))
            return process
        self.fail('app.py 未在 10 秒内就绪')

    def api(self, port, method, path, payload=None, expected_status=200):
        status, raw = self.request(port, method, path, payload)
        body = json.loads(raw.decode('utf-8'))
        self.assertEqual(status, expected_status, body)
        self.assertIs(body['ok'], True)
        return body

    def test_new_database_persists_exact_responses_after_restart(self):
        db_path = Path(self.tmp.name) / 'new.db'
        self.assertFalse(db_path.exists())
        port = self.available_port()
        first = self.start(db_path, port)
        initial = self.api(port, 'GET', '/api/materials')
        self.assertEqual((initial['items'], initial['total'], initial['total_pages']), ([], 0, 0))
        overview = self.api(port, 'GET', '/api/overview')
        self.assertEqual(tuple(overview[k] for k in ('material_count', 'stock_total', 'low_count')),
                         (0, 0, 0))
        self.assertTrue(all(type(overview[k]) is int for k in
                            ('material_count', 'stock_total', 'low_count')))
        created = self.api(port, 'POST', '/api/materials', {
            'request_id': 'restart-create-001', 'sku': 'RESTART-001', 'name': '重启验证物料',
            'category': '测试', 'low_threshold': 6}, expected_status=201)
        material_id = created['material']['id']
        entered = self.api(port, 'POST', '/api/stock-in', {
            'request_id': 'restart-in-001', 'material_id': material_id, 'quantity': 10},
            expected_status=201)
        departed = self.api(port, 'POST', '/api/stock-out', {
            'request_id': 'restart-out-001', 'material_id': material_id, 'quantity': 4},
            expected_status=201)
        self.assertEqual(entered['movement']['stock_after'], 10)
        self.assertEqual(departed['movement']['stock_after'], 6)
        # 固定已提交流水的日期，避免默认日期随重启时间变化。
        dates = sorted([entered['movement']['occurred_at'][:10],
                        departed['movement']['occurred_at'][:10]])
        stats_path = '/api/stats?' + urllib.parse.urlencode({
            'date_from': dates[0], 'date_to': dates[-1]})
        paths = ['/api/materials', '/api/movements', stats_path, '/api/overview']
        before = {path: self.api(port, 'GET', path) for path in paths}
        self.assertEqual(before['/api/materials']['total'], 1)
        self.assertEqual(before['/api/materials']['items'][0]['stock'], 6)
        self.assertEqual(before['/api/movements']['total'], 2)
        self.assertEqual(tuple(before[stats_path][k] for k in
            ('in_total', 'out_total', 'net', 'movement_count')), (10, 4, 6, 2))
        self.assertEqual(tuple(before['/api/overview'][k] for k in
            ('material_count', 'stock_total', 'low_count')), (1, 6, 1))
        # 去重在同一进程的有效缓存期内验证；重复提交不改变四类查询。
        replay = self.api(port, 'POST', '/api/stock-in', {
            'request_id': 'restart-in-001', 'material_id': material_id, 'quantity': 10},
            expected_status=201)
        self.assertEqual(replay, entered)
        self.assertEqual({path: self.api(port, 'GET', path) for path in paths}, before)
        self.stop(first)
        self.assertIsNotNone(first.returncode)
        self.assertTrue(db_path.exists())
        self.start(db_path, port)
        after = {path: self.api(port, 'GET', path) for path in paths}
        self.assertEqual(after, before)
        # 重启只验证持久化恢复；after == before 已逐字段核对四类查询，
        # 包括物料数、库存、流水行数及期间统计，不要求跨进程缓存去重。

    def test_existing_empty_file_initializes_without_example_data(self):
        db_path = Path(self.tmp.name) / 'empty.db'
        db_path.touch()
        port = self.available_port()
        self.start(db_path, port)
        materials = self.api(port, 'GET', '/api/materials')
        movements = self.api(port, 'GET', '/api/movements')
        self.assertEqual((materials['items'], materials['total']), ([], 0))
        self.assertEqual((movements['items'], movements['total']), ([], 0))
        self.assertEqual(self.api(port, 'GET', '/api/categories')['categories'], [])

    def test_invalid_database_exits_one_without_overwriting_bytes(self):
        db_path = Path(self.tmp.name) / 'not-sqlite.db'
        original = '这是已有文本，禁止覆写。\n'.encode('utf-8')
        db_path.write_bytes(original)
        result = subprocess.run([sys.executable, str(APP), '--db', str(db_path),
                                 '--port', str(self.available_port())], cwd=str(PROJECT_ROOT),
                                capture_output=True, timeout=10)
        self.assertEqual(result.returncode, 1, (result.stdout, result.stderr))
        self.assertEqual(db_path.read_bytes(), original)

    def test_invalid_ports_exit_two(self):
        for value in ('0', 'abc'):
            with self.subTest(port=value):
                result = subprocess.run([sys.executable, str(APP), '--db',
                    str(Path(self.tmp.name) / ('invalid-port-' + value + '.db')), '--port', value],
                    cwd=str(PROJECT_ROOT), capture_output=True, timeout=10)
                self.assertEqual(result.returncode, 2, (result.stdout, result.stderr))

    def test_listener_accepts_only_configured_loopback_address(self):
        port = self.available_port()
        self.start(Path(self.tmp.name) / 'loopback.db', port)
        with socket.create_connection(('127.0.0.1', port), timeout=1):
            pass
        # 绑定 0.0.0.0 的错误实现也会接受另一个 IPv4 回环地址。
        with self.assertRaises(OSError):
            with socket.create_connection(('127.0.0.2', port), timeout=1):
                pass


if __name__ == '__main__':
    unittest.main()
