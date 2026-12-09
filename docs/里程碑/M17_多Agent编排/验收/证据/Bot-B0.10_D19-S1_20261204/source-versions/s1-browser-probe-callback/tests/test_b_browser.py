"""S00–S07 public browser acceptance tests.

Host execution is required. Missing Playwright or its browser is reported as
SKIP / 未执行, never as a passing browser test. No application logic is mocked.
"""

import re
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from datetime import date
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen
from uuid import UUID

try:
    from playwright.sync_api import Error, expect, sync_playwright
except ImportError:
    sync_playwright = None


class BrowserAcceptance(unittest.TestCase):
    def setUp(self):
        if sync_playwright is None:
            self.skipTest("未执行：宿主未安装 Playwright；不算通过")
        self.runtime = sync_playwright().start()
        self.addCleanup(self.runtime.stop)
        try:
            self.browser = self.runtime.chromium.launch(headless=True)
        except Error as exc:
            if "Executable doesn't exist" in str(exc):
                self.skipTest("未执行：宿主未安装 Playwright Chromium；不算通过")
            raise
        self.addCleanup(self.browser.close)
        self.temp = tempfile.TemporaryDirectory(prefix="inventory-browser-")
        self.addCleanup(self.temp.cleanup)
        self.log = tempfile.TemporaryFile()
        self.addCleanup(self.log.close)
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        self.base = f"http://127.0.0.1:{port}"
        root = Path(__file__).resolve().parents[1]
        self.process = subprocess.Popen(
            [sys.executable, str(root / "app.py"), "--db",
             str(Path(self.temp.name) / "new.db"), "--port", str(port)],
            cwd=str(root), stdout=self.log, stderr=subprocess.STDOUT,
        )
        self.addCleanup(self._stop_server)
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            if self.process.poll() is not None:
                self.log.seek(0)
                self.fail("服务启动失败：" + self.log.read().decode("utf-8", "replace"))
            try:
                with urlopen(self.base + "/", timeout=0.3) as response:
                    if response.status == 200:
                        break
            except (URLError, TimeoutError, OSError):
                pass
            time.sleep(0.05)
        else:
            self.fail("服务未在 15 秒内返回首页 200")
        self.page = self.browser.new_page()
        self.addCleanup(self.page.close)
        self.page.set_default_timeout(8000)
        self.requests = []
        self.date_responses = []
        self.request_ids = set()
        self.page.on("request", lambda request: self.requests.append(request))
        self.page.on("response", self._capture_dates)
        self.page.goto(self.base + "/")

    def _stop_server(self):
        if self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait(timeout=5)

    def _capture_dates(self, response):
        if response.request.resource_type not in ("fetch", "xhr") or not response.ok:
            return
        try:
            payload = response.json()
        except (ValueError, Error):
            return
        # Accept a public JSON envelope without assuming an undocumented API path.
        pending = [payload]
        while pending:
            item = pending.pop()
            if isinstance(item, dict):
                if "date_from" in item and "date_to" in item:
                    self.date_responses.append(
                        (response.request.url, item["date_from"], item["date_to"])
                    )
                pending.extend(item.values())
            elif isinstance(item, list):
                pending.extend(item)

    def _nav(self, name):
        self.page.locator("#nav-" + name).click()
        expect(self.page).to_have_url(re.compile(r"/#/" + re.escape(name) + r"$"))
        expect(self.page.locator("nav a[aria-current='page']")).to_have_count(1)
        expect(self.page.locator("nav a.active")).to_have_count(1)
        expect(self.page.locator("#nav-" + name)).to_have_attribute("aria-current", "page")
        expect(self.page.locator("#nav-" + name)).to_have_class(re.compile(r"\bactive\b"))

    def _toast(self, text, kind):
        expect(self.page.locator("#toast")).to_be_visible()
        expect(self.page.locator("#toast")).to_have_attribute("role", "alert")
        expect(self.page.locator("#toast")).to_have_attribute("data-kind", kind)
        expect(self.page.locator("#toast-text")).to_have_text(text)
        expect(self.page.locator("#toast-close")).to_have_text("关闭提示")

    def _submit(self, selector, settled):
        """Observe real submit disabling and exactly one outgoing mutation."""
        before = len(self.requests)
        self.page.evaluate("""selector => {
            const button = document.querySelector(selector);
            window.__submitChanges = [];
            if (window.__submitObserver) window.__submitObserver.disconnect();
            window.__submitObserver = new MutationObserver(records => {
                for (const record of records) {
                    window.__submitChanges.push(record.oldValue);
                }
            });
            window.__submitObserver.observe(button, {
                attributes: true, attributeFilter: ['disabled'],
                attributeOldValue: true
            });
        }""", selector)
        self.page.locator(selector).click()
        settled()
        expect(self.page.locator(selector)).to_be_enabled() if selector != "#f-save" else None
        changes = self.page.evaluate("window.__submitChanges")
        self.assertIn(None, changes, "提交必须设置 disabled 属性")
        self.assertTrue(any(value is not None for value in changes),
                        "finally 必须解除提交按钮 disabled")
        mutations = [request for request in self.requests[before:]
                     if request.method in ("POST", "PUT", "PATCH", "DELETE")]
        self.assertEqual(len(mutations), 1, "一次提交必须只发出一次业务变更请求")
        body = mutations[0].post_data_json
        self.assertIsInstance(body, dict)
        request_id = body.get("request_id")
        self.assertIsInstance(request_id, str)
        self.assertEqual(str(UUID(request_id)), request_id.lower())
        self.assertNotIn(request_id, self.request_ids, "每次提交必须生成新的 request_id")
        self.request_ids.add(request_id)

    def _create(self, sku, name, category, threshold):
        self.page.locator("#mat-new").click()
        expect(self.page).to_have_url(re.compile(r"/#/materials/new$"))
        expect(self.page.locator("#f-sku")).to_have_attribute("maxlength", "64")
        expect(self.page.locator("#f-name")).to_have_attribute("maxlength", "100")
        expect(self.page.locator("#f-category")).to_have_attribute("maxlength", "50")
        expect(self.page.locator("#f-category")).to_have_attribute("list", "category-options")
        expect(self.page.locator("#f-threshold")).to_have_value("0")
        expect(self.page.get_by_text("0 表示不预警", exact=True)).to_be_visible()
        self.page.locator("#f-sku").fill(sku)
        self.page.locator("#f-name").fill(name)
        self.page.locator("#f-category").fill(category)
        self.page.locator("#f-threshold").fill(str(threshold))
        self._submit("#f-save", lambda: expect(self.page).to_have_url(
            re.compile(r"/#/materials$")))
        self._toast("物料已保存", "success")
        expect(self.page.locator("#mat-rows")).to_contain_text(name)

    def _card_number(self, selector, expected):
        expect(self.page.locator(selector)).to_contain_text(str(expected))
        numbers = re.findall(r"-?\d+", self.page.locator(selector).inner_text())
        self.assertEqual(numbers, [str(expected)])

    def test_b_browser(self):
        # Empty states distinguish a fresh database from fabricated demo data.
        labels = {"materials": "物料", "stock-in": "入库", "stock-out": "出库",
                  "stock": "库存与预警", "movements": "流水", "stats": "统计"}
        expect(self.page.locator("nav a")).to_have_count(6)
        for name, label in labels.items():
            expect(self.page.locator("#nav-" + name)).to_have_text(label)
            self._nav(name)
            if name == "materials":
                expect(self.page.locator("#mat-empty")).to_have_text("暂无物料，请先新增物料")
                expect(self.page.locator("#mat-clear")).to_be_hidden()
                expect(self.page.locator("#mat-prev")).to_be_disabled()
                expect(self.page.locator("#mat-next")).to_be_disabled()
            elif name in ("stock-in", "stock-out"):
                prefix = "in" if name == "stock-in" else "out"
                expect(self.page.locator(f"#{prefix}-empty")).to_have_text("暂无物料，请先新增物料")
                expect(self.page.locator(f"#{prefix}-submit")).to_be_disabled()
            elif name == "stock":
                expect(self.page.locator("#stock-empty")).to_have_text("暂无物料")
                self.page.locator("#stock-tab-low").click()
                expect(self.page.locator("#stock-empty")).to_have_text("当前没有低库存物料")
            elif name == "movements":
                expect(self.page.locator("#mv-empty")).to_have_text("暂无库存流水")
                expect(self.page.locator("#mv-prev")).to_be_disabled()
                expect(self.page.locator("#mv-next")).to_be_disabled()
            else:
                expect(self.page.locator("#st-hint")).to_have_text("所选期间没有出入库记录")
                expect(self.page.locator("#st-from")).to_have_value(re.compile(r"\d{4}-\d{2}-\d{2}"))

        self._nav("materials")
        self._create("a-001", "Alpha", "Fixture", 10)
        self.page.locator("#mat-new").click()
        self.page.locator("#f-sku").fill("A-001 ")
        self.page.locator("#f-name").fill("Duplicate")
        self.page.locator("#f-category").fill("Fixture")
        self._submit("#f-save", lambda: expect(self.page.locator("#err-sku")).to_have_text(
            re.compile(r"\S")))
        expect(self.page.locator("#f-save")).to_be_enabled()
        expect(self.page.locator("#f-sku")).to_have_value("A-001 ")
        expect(self.page.locator("#f-name")).to_have_value("Duplicate")
        self.page.locator("#f-cancel").click()
        expect(self.page.locator("#mat-rows tr")).to_have_count(1)
        row = self.page.locator("#mat-rows tr").first
        sku = row.locator("td").first.inner_text().strip()
        self.assertEqual(sku.casefold(), "a-001")
        row.get_by_role("button", name="编辑", exact=True).click()
        expect(self.page.locator("#f-stock")).to_have_value("0")
        expect(self.page.locator("#f-stock")).to_have_attribute("readonly", re.compile(r".*"))
        expect(self.page.locator("#f-name")).to_have_value("Alpha")
        self.page.locator("#f-name").fill("Alpha Updated")
        self._submit("#f-save", lambda: expect(self.page).to_have_url(re.compile(r"/#/materials$")))
        self._toast("物料已保存", "success")
        self._create("b-002", "beta", "Other", 0)
        expect(self.page.locator("#mat-rows tr")).to_have_count(2)
        expect(self.page.get_by_role("button", name="删除", exact=True)).to_have_count(0)

        # Literal matching cases catch case-sensitive search and union filtering.
        self.page.locator("#mat-q").fill(" AL ")
        self.page.locator("#mat-category").select_option(label="Fixture")
        self.page.locator("#mat-search").click()
        expect(self.page.locator("#mat-rows tr")).to_have_count(1)
        expect(self.page.locator("#mat-rows")).to_contain_text("Alpha Updated")
        self.page.locator("#mat-q").fill("beta")
        self.page.locator("#mat-search").click()
        expect(self.page.locator("#mat-empty")).to_have_text("没有符合条件的物料")
        expect(self.page.locator("#mat-clear")).to_be_visible()
        self.page.locator("#mat-clear").click()
        expect(self.page.locator("#mat-rows tr")).to_have_count(2)
        expect(self.page.locator("#mat-page-info")).to_have_text("第 1 页 / 共 2 条")

        self._nav("stock-in")
        self.page.locator("#in-qty").fill("10")
        self.page.locator("#in-submit").click()
        self._toast("请选择物料", "error")
        option = self.page.locator("#in-material option").filter(has_text="Alpha Updated")
        expect(option).to_have_count(1)
        material_id = option.get_attribute("value")
        self.page.locator("#in-material").select_option(material_id)
        self._submit("#in-submit", lambda: self._toast(
            f"入库成功：{sku} +10，当前库存 10", "success"))
        expect(self.page.locator("#in-qty")).to_have_value("")
        expect(self.page.locator("#in-material option").filter(has_text="Alpha Updated")).to_contain_text("库存 10 件")

        # Equality warns; threshold zero with stock zero must remain unaffected.
        self._nav("stock")
        self.page.locator("#stock-tab-low").click()
        expect(self.page.locator("#stock-tab-low")).to_have_attribute("role", "tab")
        expect(self.page.locator("#stock-tab-low")).to_have_attribute("aria-selected", "true")
        expect(self.page.locator("#stock-tab-all")).to_have_attribute("aria-selected", "false")
        expect(self.page.locator("#stock-rows tr")).to_have_count(1)
        expect(self.page.locator("#stock-rows")).to_contain_text("Alpha Updated")
        expect(self.page.locator("#stock-rows")).not_to_contain_text("beta")
        self.page.locator("#stock-rows tr").get_by_role("button", name="入库", exact=True).click()
        expect(self.page).to_have_url(self.base + "/#/stock-in?material_id=" + material_id)
        expect(self.page.locator("#in-material")).to_have_value(material_id)

        self._nav("stock-out")
        self.page.locator("#out-material").select_option(material_id)
        self.page.locator("#out-qty").fill("11")
        self._submit("#out-submit", lambda: self._toast(
            "库存不足：当前库存 10 件，申请出库 11 件", "error"))
        expect(self.page.locator("#out-qty")).to_have_value("11")
        expect(self.page.locator("#out-material")).to_have_value(material_id)
        self.page.locator("#out-qty").fill("4")
        self._submit("#out-submit", lambda: self._toast(
            f"出库成功：{sku} -4，当前库存 6", "success"))

        self._nav("movements")
        expect(self.page.locator("#mv-rows tr")).to_have_count(2)
        expect(self.page.locator("#mv-rows")).to_contain_text("入库")
        expect(self.page.locator("#mv-rows")).to_contain_text("出库")
        for movement in self.page.locator("#mv-rows tr").all():
            expect(movement).to_contain_text(" UTC")
            expect(movement.get_by_role("button", name=re.compile("编辑|删除"))).to_have_count(0)
        self.page.locator("#mv-direction").select_option("IN")
        self.page.locator("#mv-query").click()
        expect(self.page.locator("#mv-rows tr")).to_have_count(1)
        expect(self.page.locator("#mv-rows")).to_contain_text("入库")
        self.page.locator("#mv-from").fill("2026-02-02")
        self.page.locator("#mv-to").fill("2026-02-01")
        before = len(self.requests)
        self.page.locator("#mv-query").click()
        expect(self.page.locator("#mv-date-error")).to_have_text("起始日期不能晚于结束日期")
        expect(self.page.locator("#mv-rows tr")).to_have_count(0)
        self.page.wait_for_timeout(200)
        self.assertEqual(len(self.requests), before, "颠倒日期不得发出请求")
        self.page.locator("#mv-clear").click()
        expect(self.page.locator("#mv-rows tr")).to_have_count(2)

        self._nav("stats")
        for selector, number in (("#st-in", 10), ("#st-out", 4), ("#st-net", 6),
                                 ("#ov-count", 2), ("#ov-stock", 6), ("#ov-low", 1)):
            self._card_number(selector, number)
        cards = ["#st-in", "#st-out", "#st-net", "#ov-count", "#ov-stock", "#ov-low"]
        previous = [self.page.locator(selector).inner_text() for selector in cards]
        self.page.locator("#st-from").fill("2026-02-02")
        self.page.locator("#st-to").fill("2026-02-01")
        self.page.locator("#st-apply").click()
        expect(self.page.locator("#st-date-error")).to_have_text("起始日期不能晚于结束日期")
        expect(self.page.locator("#st-stale")).to_have_text("结果未更新")
        self.assertEqual([self.page.locator(selector).inner_text() for selector in cards], previous)
        before_dates = len(self.date_responses)
        self.page.locator("#st-reset").click()
        expect(self.page.locator("#st-from")).not_to_have_value("2026-02-02")
        self.page.wait_for_function("document.querySelector('#st-to').value !== '2026-02-01'")
        self.assertGreater(len(self.date_responses), before_dates)
        response_url, start, end = self.date_responses[-1]
        self.assertNotRegex(response_url, r"[?&](?:date_from|date_to|from|to)=")
        expect(self.page.locator("#st-from")).to_have_value(start)
        expect(self.page.locator("#st-to")).to_have_value(end)
        self.assertEqual((date.fromisoformat(end) - date.fromisoformat(start)).days, 29,
                         "默认区间必须包含首尾共 30 天，日期以服务响应为准")

        # A real stopped service must clear previously displayed data.
        self._nav("materials")
        expect(self.page.locator("#mat-rows tr")).to_have_count(2)
        self._stop_server()
        self.page.locator("#mat-search").click()
        self._toast("无法连接服务，请确认程序已启动", "error")
        expect(self.page.locator("#mat-rows tr")).to_have_count(0)
        self.page.locator("#toast-close").click()
        expect(self.page.locator("#toast")).to_be_hidden()
        self._nav("stats")
        self._toast("无法连接服务，请确认程序已启动", "error")
        for selector in cards:
            expect(self.page.locator(selector)).not_to_have_text(re.compile(r".*\d.*", re.S))


if __name__ == "__main__":
    unittest.main(verbosity=2)
