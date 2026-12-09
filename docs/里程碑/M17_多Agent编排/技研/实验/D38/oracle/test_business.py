"""Independent public-contract tests for the fixed D38 local sample."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import http.client
import json
from pathlib import Path
import sys
import tempfile
from threading import Thread
import unittest


FIXTURE = Path(__file__).resolve().parents[1] / "reference_fixture"
sys.path.insert(0, str(FIXTURE))
from app import make_server  # only the local listener lifecycle; all assertions use HTTP


@contextmanager
def service(db):
    server = make_server(db)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield server.server_port
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)
        if thread.is_alive():
            raise RuntimeError("isolated HTTP fixture did not stop")


class Client:
    def __init__(self, port):
        self.port = port

    def call(self, method, path, data=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        try:
            raw = None if data is None else json.dumps(data).encode()
            headers = {} if raw is None else {"Content-Type": "application/json"}
            conn.request(method, path, body=raw, headers=headers)
            result = conn.getresponse()
            return result.status, json.loads(result.read())
        finally:
            conn.close()


class Business(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="d38-business-")
        self.addCleanup(self.directory.cleanup)
        self.db = Path(self.directory.name) / "business.sqlite"
        self.http = service(self.db)
        self.client = Client(self.http.__enter__())
        self.addCleanup(self.close_service)

    def close_service(self):
        if self.http:
            self.http.__exit__(None, None, None)
            self.http = None

    def expect(self, method, path, data=None, status=200):
        actual, result = self.client.call(method, path, data)
        self.assertEqual(actual, status, (method, path, result))
        if status >= 400:
            self.assertTrue(result.get("error"))
            self.assertTrue(result.get("message"))
        return result

    def form(self, title="合成活动", capacity=2, starts_at="2026-12-06T10:30"):
        return {"title": title, "capacity": capacity, "startsAt": starts_at}

    def event(self, capacity=2, title="合成活动", opened=True):
        created = self.expect("POST", "/api/events", self.form(title, capacity), 201)
        if opened:
            return self.expect("POST", f"/api/events/{created['id']}/publish")
        return created

    def signup(self, event_id, name, status=201):
        return self.expect("POST", f"/api/events/{event_id}/registrations", {"participant": name}, status)

    def cancel(self, event_id, registration_id, status=200):
        return self.expect("POST", f"/api/events/{event_id}/registrations/{registration_id}/cancel", status=status)

    def detail(self, event_id):
        return self.expect("GET", f"/api/events/{event_id}")

    def records(self, event_id):
        return {r["id"]: r for r in self.detail(event_id)["registrations"]}

    def names(self, event_id, status):
        return [r["participant"] for r in self.detail(event_id)["registrations"] if r["status"] == status]

    def test_AC01_create_and_list(self):
        first = self.event(opened=False, title="第一活动")
        second = self.event(opened=False, title="第二活动")
        self.assertNotEqual(first["id"], second["id"])
        self.assertEqual(first["state"], "draft")
        self.assertEqual(first["title"], "第一活动")
        self.assertEqual(first["capacity"], 2)
        self.assertEqual(self.expect("GET", "/api/events"), [first, second])

    def test_AC02_invalid_titles(self):
        for title in ["", "   ", "A" * 81]:
            self.expect("POST", "/api/events", self.form(title=title), 400)
        self.assertEqual(self.expect("GET", "/api/events"), [])

    def test_AC03_invalid_capacities(self):
        for capacity in [0, -1, 1.5, "2", 501, True]:
            self.expect("POST", "/api/events", self.form(capacity=capacity), 400)
        self.assertEqual(self.expect("GET", "/api/events"), [])

    def test_AC04_time_validation(self):
        for starts_at in ["2026-02-30T15:00", "2026-12-05 15:00", "2026-12-05T25:00", "not-date"]:
            self.expect("POST", "/api/events", self.form(starts_at=starts_at), 400)
        good = self.expect("POST", "/api/events", self.form(starts_at="2028-02-29T09:05"), 201)
        self.assertEqual(good["startsAt"], "2028-02-29T09:05")

    def test_AC05_draft_edit(self):
        e = self.event(opened=False)
        revised = self.expect("PATCH", f"/api/events/{e['id']}", self.form("修改活动", 4))
        self.assertEqual((revised["title"], revised["capacity"]), ("修改活动", 4))
        opened = self.expect("POST", f"/api/events/{e['id']}/publish")
        self.expect("PATCH", f"/api/events/{e['id']}", self.form("非法修改", 1), 409)
        self.assertEqual(self.detail(e["id"])["event"], opened)

    def test_AC06_publish_once(self):
        e = self.event(opened=False)
        opened = self.expect("POST", f"/api/events/{e['id']}/publish")
        self.assertEqual(opened["state"], "open")
        self.expect("POST", f"/api/events/{e['id']}/publish", status=409)
        self.assertEqual(self.detail(e["id"])["event"], opened)

    def test_AC07_draft_signup(self):
        eid = self.event(opened=False)["id"]
        self.signup(eid, "模拟甲", 409)
        self.assertEqual(self.detail(eid)["registrations"], [])

    def test_AC08_available_signup(self):
        eid = self.event(capacity=3)["id"]
        self.assertEqual(self.signup(eid, "模拟甲")["status"], "confirmed")
        self.assertEqual(self.detail(eid)["stats"], {"confirmed": 1, "waiting": 0, "cancelled": 0, "remaining": 2})

    def test_AC09_duplicate_normalized(self):
        eid = self.event()["id"]
        first = self.signup(eid, "  Alice  ")
        self.assertEqual(first["participant"], "Alice")
        self.signup(eid, "aLIce", 409)
        self.assertEqual(len(self.detail(eid)["registrations"]), 1)

    def test_AC10_waitlist(self):
        eid = self.event(capacity=1)["id"]
        self.signup(eid, "甲")
        b, c = self.signup(eid, "乙"), self.signup(eid, "丙")
        self.assertEqual([b["status"], c["status"]], ["waiting", "waiting"])
        self.assertLess(b["id"], c["id"])
        self.assertEqual(self.names(eid, "waiting"), ["乙", "丙"])

    def test_AC11_cancel_waiting(self):
        eid = self.event(capacity=1)["id"]
        self.signup(eid, "甲")
        b = self.signup(eid, "乙")
        self.signup(eid, "丙")
        self.assertIsNone(self.cancel(eid, b["id"])["promotedId"])
        self.assertEqual(self.names(eid, "confirmed"), ["甲"])
        self.assertEqual(self.names(eid, "waiting"), ["丙"])

    def test_AC12_fifo_promotion(self):
        eid = self.event(capacity=1)["id"]
        a, b, _c = [self.signup(eid, name) for name in ["甲", "乙", "丙"]]
        result = self.cancel(eid, a["id"])
        self.assertEqual(result["promotedId"], b["id"])
        self.assertEqual(self.names(eid, "confirmed"), ["乙"])
        self.assertEqual(self.names(eid, "waiting"), ["丙"])

    def test_AC13_skip_cancelled_fifo(self):
        eid = self.event(capacity=2)["id"]
        a, b, c, d, e = [self.signup(eid, name) for name in ["甲", "乙", "丙", "丁", "戊"]]
        self.cancel(eid, c["id"])
        self.assertEqual(self.cancel(eid, a["id"])["promotedId"], d["id"])
        self.assertEqual(self.cancel(eid, b["id"])["promotedId"], e["id"])
        self.assertEqual(self.names(eid, "confirmed"), ["丁", "戊"])

    def test_AC14_idempotent_cancel(self):
        eid = self.event(capacity=1)["id"]
        a, b, c = [self.signup(eid, name) for name in ["甲", "乙", "丙"]]
        first, second = self.cancel(eid, a["id"]), self.cancel(eid, a["id"])
        self.assertTrue(first["changed"])
        self.assertFalse(second["changed"])
        self.assertEqual(first["promotedId"], b["id"])
        self.assertIsNone(second["promotedId"])
        self.assertEqual(self.records(eid)[c["id"]]["status"], "waiting")

    def test_AC15_rejoin_new_position(self):
        eid = self.event(capacity=1)["id"]
        self.signup(eid, "甲")
        b = self.signup(eid, "乙")
        c = self.signup(eid, "丙")
        self.cancel(eid, b["id"])
        b2 = self.signup(eid, "乙")
        self.assertGreater(b2["id"], c["id"])
        self.assertEqual(self.names(eid, "waiting"), ["丙", "乙"])
        self.assertEqual(self.records(eid)[b["id"]]["status"], "cancelled")

    def test_AC16_close(self):
        eid = self.event()["id"]
        self.assertEqual(self.expect("POST", f"/api/events/{eid}/close")["state"], "closed")
        self.signup(eid, "甲", 409)
        self.assertEqual(self.detail(eid)["event"]["state"], "closed")
        self.assertEqual(self.detail(eid)["registrations"], [])

    def test_AC17_closed_cancel_no_promotion(self):
        eid = self.event(capacity=1)["id"]
        a, b = self.signup(eid, "甲"), self.signup(eid, "乙")
        self.expect("POST", f"/api/events/{eid}/close")
        self.assertIsNone(self.cancel(eid, a["id"])["promotedId"])
        self.assertEqual(self.records(eid)[b["id"]]["status"], "waiting")
        self.assertEqual(self.detail(eid)["stats"]["confirmed"], 0)

    def test_AC18_missing_or_foreign_records(self):
        x, y = self.event(title="X")["id"], self.event(title="Y")["id"]
        a = self.signup(x, "甲")
        self.expect("GET", "/api/events/123456", status=404)
        self.cancel(y, a["id"], 404)
        self.cancel(x, 123456, 404)
        self.assertEqual(self.records(x)[a["id"]]["status"], "confirmed")

    def test_AC19_invalid_participant(self):
        eid = self.event()["id"]
        for name in ["", "   ", "x" * 61]:
            self.signup(eid, name, 400)
        self.assertEqual(self.detail(eid)["stats"]["confirmed"], 0)

    def test_AC20_event_isolation(self):
        a, b = self.event(1, "A")["id"], self.event(1, "B")["id"]
        self.signup(a, "甲")
        self.signup(b, "甲")
        self.signup(a, "乙")
        self.expect("POST", f"/api/events/{a}/close")
        self.assertEqual(self.detail(b)["event"]["state"], "open")
        self.assertEqual(self.detail(b)["stats"], {"confirmed": 1, "waiting": 0, "cancelled": 0, "remaining": 0})
        self.assertEqual(self.names(a, "waiting"), ["乙"])

    def test_AC21_consistent_stats(self):
        eid = self.event(2)["id"]
        a, b, c, d = [self.signup(eid, n) for n in ["甲", "乙", "丙", "丁"]]
        self.cancel(eid, d["id"])
        detail = self.detail(eid)
        self.assertEqual(detail["event"], self.expect("GET", "/api/events")[0])
        self.assertEqual(detail["stats"], {"confirmed": 2, "waiting": 1, "cancelled": 1, "remaining": 0})
        self.assertEqual(len(detail["registrations"]), 4)

    def test_AC22_concurrent_signups(self):
        eid = self.event(4)["id"]
        def signup(n):
            return self.client.call("POST", f"/api/events/{eid}/registrations", {"participant": n})
        with ThreadPoolExecutor(max_workers=8) as workers:
            results = list(workers.map(signup, [f"虚构-{n}" for n in range(12)] + ["重复标识"] * 3))
        self.assertEqual(sum(status == 201 for status, _ in results), 13)
        self.assertEqual(sum(status == 409 for status, _ in results), 2)
        detail = self.detail(eid)
        self.assertEqual(detail["stats"], {"confirmed": 4, "waiting": 9, "cancelled": 0, "remaining": 0})
        self.assertEqual(len({r["participant"] for r in detail["registrations"]}), 13)
        self.assertEqual([r["status"] for r in detail["registrations"]], ["confirmed"] * 4 + ["waiting"] * 9)

    def test_AC23_concurrent_cancel(self):
        eid = self.event(1)["id"]
        a, b, c = [self.signup(eid, name) for name in ["甲", "乙", "丙"]]
        def cancel(_):
            return self.client.call("POST", f"/api/events/{eid}/registrations/{a['id']}/cancel")
        with ThreadPoolExecutor(max_workers=4) as workers:
            results = list(workers.map(cancel, range(4)))
        self.assertTrue(all(status == 200 for status, _ in results))
        self.assertEqual(sum(result["changed"] for _, result in results), 1)
        self.assertEqual([result["promotedId"] for _, result in results if result["promotedId"] is not None], [b["id"]])
        self.assertEqual(self.records(eid)[c["id"]]["status"], "waiting")

    def test_AC24_restart_persistence(self):
        eid = self.event(1)["id"]
        a, b = self.signup(eid, "甲"), self.signup(eid, "乙")
        original = self.detail(eid)
        self.close_service()
        self.http = service(self.db)
        self.client = Client(self.http.__enter__())
        self.assertEqual(self.detail(eid), original)
        self.assertEqual(self.cancel(eid, a["id"])["promotedId"], b["id"])


class Browser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from playwright.sync_api import sync_playwright
        cls.playwright = sync_playwright().start()
        try:
            cls.browser = cls.playwright.chromium.launch(headless=True)
        except BaseException:
            cls.playwright.stop()
            raise

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="d38-browser-")
        self.addCleanup(self.directory.cleanup)
        self.http = service(Path(self.directory.name) / "browser.sqlite")
        self.port = self.http.__enter__()
        self.addCleanup(lambda: self.http.__exit__(None, None, None))
        self.context = self.browser.new_context(viewport={"width": 1200, "height": 900})
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.page.goto(f"http://127.0.0.1:{self.port}/")
        from playwright.sync_api import expect
        self.expect = expect

    def create(self, title="活动测试", capacity=1):
        self.page.get_by_label("活动名称").fill(title)
        self.page.get_by_label("开始时间").fill("2026-12-06T10:30")
        self.page.get_by_label("人数上限").fill(str(capacity))
        self.page.get_by_role("button", name="创建活动").click()
        self.expect(self.page.locator("#event-title")).to_have_text(title)

    def publish(self):
        self.page.get_by_role("button", name="发布活动").click()
        self.expect(self.page.get_by_test_id("event-state")).to_have_text("报名开放")

    def signup(self, name, status):
        self.page.get_by_label("参与者名称").fill(name)
        self.page.get_by_role("button", name="报名", exact=True).click()
        self.expect(self.page.get_by_role("row").filter(has_text=name)).to_contain_text(status)

    def stat(self, name, value):
        self.expect(self.page.get_by_test_id(f"{name}-count")).to_have_text(str(value))

    def test_AC25_real_create_edit_publish(self):
        self.create("原始活动", 2)
        self.expect(self.page.get_by_test_id("event-state")).to_have_text("草稿")
        self.page.get_by_role("button", name="编辑草稿").click()
        self.page.get_by_label("活动名称").fill("修改后活动")
        self.page.get_by_label("人数上限").fill("3")
        self.page.get_by_role("button", name="保存草稿").click()
        self.expect(self.page.locator("#event-title")).to_have_text("修改后活动")
        self.expect(self.page.get_by_role("button", name="选择活动 修改后活动")).to_be_visible()
        self.publish()
        self.stat("remaining", 3)

    def test_AC26_real_signup_waitlist(self):
        self.create()
        self.publish()
        self.signup("合成甲", "已确认")
        self.signup("合成乙", "候补中")
        self.stat("confirmed", 1)
        self.stat("waiting", 1)
        self.stat("remaining", 0)
        self.stat("cancelled", 0)

    def test_AC27_real_cancel_promote_close(self):
        self.create()
        self.publish()
        self.signup("合成甲", "已确认")
        self.signup("合成乙", "候补中")
        self.page.get_by_role("button", name="取消 合成甲").click()
        self.expect(self.page.get_by_role("row").filter(has_text="合成甲")).to_contain_text("已取消")
        self.expect(self.page.get_by_role("row").filter(has_text="合成乙")).to_contain_text("已确认")
        self.stat("waiting", 0)
        self.stat("cancelled", 1)
        self.page.get_by_role("button", name="关闭报名").click()
        self.expect(self.page.get_by_test_id("event-state")).to_have_text("报名已关闭")
        self.expect(self.page.locator("#registration-help")).to_have_text("活动已关闭，无法新增报名")
        self.expect(self.page.get_by_role("button", name="报名", exact=True)).to_be_disabled()
        self.expect(self.page.get_by_role("row").filter(has_text="合成甲")).to_contain_text("已取消")

    def test_AC28_refresh_and_switch(self):
        self.create("活动一")
        self.publish()
        self.signup("合成甲", "已确认")
        self.create("活动二", 3)
        self.page.reload()
        self.page.get_by_role("button", name="选择活动 活动二").click()
        self.expect(self.page.locator("#event-title")).to_have_text("活动二")
        self.expect(self.page.locator("#registrations")).not_to_contain_text("合成甲")
        self.stat("remaining", 3)
        self.page.get_by_role("button", name="选择活动 活动一").click()
        self.expect(self.page.get_by_role("row").filter(has_text="合成甲")).to_contain_text("已确认")
        self.stat("confirmed", 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
