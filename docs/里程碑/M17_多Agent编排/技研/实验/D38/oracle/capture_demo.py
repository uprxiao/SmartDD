"""Capture a fixed synthetic demonstration through the actual browser forms."""

from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect
from test_business import service


def main():
    if len(sys.argv) != 3:
        raise SystemExit("usage: capture_demo.py <fresh private db> <private screenshot>")
    db, screenshot = (Path(arg).resolve() for arg in sys.argv[1:])
    if db.exists() or not all(str(p).startswith("/private/tmp/willyou-d38-local.") for p in (db, screenshot)):
        raise SystemExit("fresh private D38 paths required")
    with service(db) as port, sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1260, "height": 840}, device_scale_factor=1)
        page.goto(f"http://127.0.0.1:{port}/")

        def create(title, capacity):
            page.get_by_label("活动名称").fill(title)
            page.get_by_label("开始时间").fill("2026-12-06T14:00")
            page.get_by_label("人数上限").fill(str(capacity))
            page.get_by_role("button", name="创建活动").click()
            expect(page.locator("#event-title")).to_have_text(title)

        create("产品创新分享会", 10)
        create("周末摄影工作坊", 3)
        page.get_by_role("button", name="发布活动").click()
        expect(page.get_by_test_id("event-state")).to_have_text("报名开放")
        for name, state in [("模拟参与者 A", "已确认"), ("模拟参与者 B", "已确认"), ("模拟参与者 C", "已确认"), ("模拟参与者 D", "候补中"), ("模拟参与者 E", "候补中")]:
            page.get_by_label("参与者名称").fill(name)
            page.get_by_role("button", name="报名", exact=True).click()
            expect(page.get_by_role("row").filter(has_text=name)).to_contain_text(state)
        page.get_by_role("button", name="取消 模拟参与者 A").click()
        expect(page.get_by_role("row").filter(has_text="模拟参与者 D")).to_contain_text("已确认")
        for name, count in [("confirmed", "3"), ("waiting", "1"), ("remaining", "0"), ("cancelled", "1")]:
            expect(page.get_by_test_id(f"{name}-count")).to_have_text(count)
        page.screenshot(path=str(screenshot), full_page=True)
        browser.close()
    print("captured actual localhost browser with 2 events and 5 synthetic records; database retained")


if __name__ == "__main__":
    main()
