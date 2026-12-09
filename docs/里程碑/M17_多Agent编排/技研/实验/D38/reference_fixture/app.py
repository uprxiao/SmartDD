"""D38 synthetic event-registration reference fixture (local only)."""

import argparse
from contextlib import contextmanager
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import sqlite3


class RequestError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code


def invalid(message):
    return RequestError(400, "INVALID_INPUT", message)


def validate_event(data):
    if not isinstance(data, dict) or set(data) != {"title", "capacity", "startsAt"}:
        raise invalid("请填写名称、人数上限与开始时间")
    title, capacity, starts_at = data["title"], data["capacity"], data["startsAt"]
    if not isinstance(title, str) or not 1 <= len(title.strip()) <= 80:
        raise invalid("活动名称需为 1–80 个字符")
    if type(capacity) is not int or not 1 <= capacity <= 500:
        raise invalid("人数上限需为 1–500 的整数")
    if not isinstance(starts_at, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}", starts_at):
        raise invalid("请输入有效开始时间")
    try:
        datetime.strptime(starts_at, "%Y-%m-%dT%H:%M")
    except ValueError:
        raise invalid("请输入有效开始时间") from None
    return title.strip(), capacity, starts_at


def validate_participant(data):
    if not isinstance(data, dict) or set(data) != {"participant"}:
        raise invalid("请填写参与者")
    name = data["participant"]
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 60:
        raise invalid("参与者需为 1–60 个字符")
    return name.strip(), name.strip().casefold()


class Store:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.transaction(write=True) as db:
            db.execute("""CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
                capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 500),
                startsAt TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('draft','open','closed'))
            )""")
            db.execute("""CREATE TABLE IF NOT EXISTS registrations (
                id INTEGER PRIMARY KEY AUTOINCREMENT, eventId INTEGER NOT NULL REFERENCES events(id),
                participant TEXT NOT NULL, participantKey TEXT NOT NULL,
                status TEXT NOT NULL CHECK(status IN ('confirmed','waiting','cancelled'))
            )""")
            db.execute("""CREATE UNIQUE INDEX IF NOT EXISTS unique_active_registration
                ON registrations(eventId,participantKey) WHERE status != 'cancelled'""")
            db.execute("CREATE INDEX IF NOT EXISTS registration_queue ON registrations(eventId,status,id)")

    @contextmanager
    def transaction(self, write=False):
        db = sqlite3.connect(self.path, timeout=10, isolation_level=None)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        try:
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            raise
        finally:
            db.close()

    @staticmethod
    def event(db, event_id):
        row = db.execute("SELECT * FROM events WHERE id=?", (event_id,)).fetchone()
        if row is None:
            raise RequestError(404, "NOT_FOUND", "活动不存在")
        return dict(row)

    @staticmethod
    def registration(db, event_id, registration_id):
        row = db.execute("SELECT id,eventId,participant,status FROM registrations WHERE eventId=? AND id=?",
                         (event_id, registration_id)).fetchone()
        if row is None:
            raise RequestError(404, "NOT_FOUND", "该活动的报名记录不存在")
        return dict(row)

    def create_event(self, data):
        values = validate_event(data)
        with self.transaction(write=True) as db:
            event_id = db.execute("INSERT INTO events(title,capacity,startsAt,state) VALUES (?,?,?,'draft')", values).lastrowid
            return self.event(db, event_id)

    def list_events(self):
        with self.transaction() as db:
            return [dict(row) for row in db.execute("SELECT * FROM events ORDER BY id")]

    def detail(self, event_id):
        with self.transaction() as db:
            event = self.event(db, event_id)
            registrations = [dict(row) for row in db.execute(
                "SELECT id,eventId,participant,status FROM registrations WHERE eventId=? ORDER BY id", (event_id,))]
            stats = {status: 0 for status in ("confirmed", "waiting", "cancelled")}
            for row in registrations:
                stats[row["status"]] += 1
            stats["remaining"] = event["capacity"] - stats["confirmed"]
            return {"event": event, "registrations": registrations, "stats": stats}

    def edit_event(self, event_id, data):
        values = validate_event(data)
        with self.transaction(write=True) as db:
            if self.event(db, event_id)["state"] != "draft":
                raise RequestError(409, "INVALID_STATE", "只有草稿可以编辑")
            db.execute("UPDATE events SET title=?,capacity=?,startsAt=? WHERE id=?", (*values, event_id))
            return self.event(db, event_id)

    def transition(self, event_id, before, after):
        with self.transaction(write=True) as db:
            if self.event(db, event_id)["state"] != before:
                raise RequestError(409, "INVALID_STATE", "当前活动状态不允许此操作")
            db.execute("UPDATE events SET state=? WHERE id=?", (after, event_id))
            return self.event(db, event_id)

    def register(self, event_id, data):
        name, key = validate_participant(data)
        with self.transaction(write=True) as db:
            event = self.event(db, event_id)
            if event["state"] != "open":
                raise RequestError(409, "INVALID_STATE", "活动尚未开放或已经关闭")
            duplicate = db.execute("SELECT 1 FROM registrations WHERE eventId=? AND participantKey=? AND status!='cancelled'",
                                   (event_id, key)).fetchone()
            if duplicate:
                raise RequestError(409, "DUPLICATE", "该参与者已有有效报名")
            count = db.execute("SELECT count(*) FROM registrations WHERE eventId=? AND status='confirmed'", (event_id,)).fetchone()[0]
            status = "confirmed" if count < event["capacity"] else "waiting"
            registration_id = db.execute("INSERT INTO registrations(eventId,participant,participantKey,status) VALUES (?,?,?,?)",
                                         (event_id, name, key, status)).lastrowid
            return self.registration(db, event_id, registration_id)

    def cancel(self, event_id, registration_id):
        with self.transaction(write=True) as db:
            event = self.event(db, event_id)
            old = self.registration(db, event_id, registration_id)
            if old["status"] == "cancelled":
                return {"registration": old, "changed": False, "promotedId": None}
            db.execute("UPDATE registrations SET status='cancelled' WHERE id=?", (registration_id,))
            promoted_id = None
            if old["status"] == "confirmed" and event["state"] == "open":
                first = db.execute("SELECT id FROM registrations WHERE eventId=? AND status='waiting' ORDER BY id LIMIT 1", (event_id,)).fetchone()
                if first:
                    promoted_id = first["id"]
                    db.execute("UPDATE registrations SET status='confirmed' WHERE id=?", (promoted_id,))
            return {"registration": self.registration(db, event_id, registration_id), "changed": True, "promotedId": promoted_id}


STATIC_FILES = {"/": ("index.html", "text/html; charset=utf-8"),
                "/styles.css": ("styles.css", "text/css; charset=utf-8"),
                "/client.js": ("client.js", "application/javascript; charset=utf-8")}
STATIC_ROOT = Path(__file__).resolve().parent


def make_server(database, port=0):
    store = Store(database)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def respond(self, status, body, content_type="application/json; charset=utf-8"):
            if not isinstance(body, bytes):
                body = json.dumps(body, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def read_json(self):
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length < 1 or length > 16384:
                    raise ValueError
                return json.loads(self.rfile.read(length).decode("utf-8"))
            except (ValueError, UnicodeError):
                raise invalid("请求必须为有效 JSON") from None

        def handle_api(self, method):
            path = self.path.split("?", 1)[0]
            if method == "GET" and path in STATIC_FILES:
                filename, mime = STATIC_FILES[path]
                return self.respond(200, (STATIC_ROOT / filename).read_bytes(), mime)
            if path == "/api/events":
                if method == "GET":
                    return self.respond(200, store.list_events())
                if method == "POST":
                    return self.respond(201, store.create_event(self.read_json()))
            event_match = re.fullmatch(r"/api/events/([1-9][0-9]{0,17})(?:/(publish|close|registrations))?", path)
            if event_match:
                event_id, action = int(event_match[1]), event_match[2]
                if action is None and method == "GET":
                    return self.respond(200, store.detail(event_id))
                if action is None and method == "PATCH":
                    return self.respond(200, store.edit_event(event_id, self.read_json()))
                if method == "POST" and action == "publish":
                    return self.respond(200, store.transition(event_id, "draft", "open"))
                if method == "POST" and action == "close":
                    return self.respond(200, store.transition(event_id, "open", "closed"))
                if method == "POST" and action == "registrations":
                    return self.respond(201, store.register(event_id, self.read_json()))
            cancel = re.fullmatch(r"/api/events/([1-9][0-9]{0,17})/registrations/([1-9][0-9]{0,17})/cancel", path)
            if cancel and method == "POST":
                return self.respond(200, store.cancel(int(cancel[1]), int(cancel[2])))
            raise RequestError(404, "NOT_FOUND", "接口不存在")

        def dispatch(self, method):
            try:
                self.handle_api(method)
            except RequestError as exc:
                self.respond(exc.status, {"error": exc.code, "message": str(exc)})
            except sqlite3.Error:
                self.respond(503, {"error": "STORE_UNAVAILABLE", "message": "本机数据库暂不可用"})

        def do_GET(self):
            self.dispatch("GET")

        def do_POST(self):
            self.dispatch("POST")

        def do_PATCH(self):
            self.dispatch("PATCH")

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


def main():
    parser = argparse.ArgumentParser(description="D38 活动报名合成示例，仅本机运行")
    parser.add_argument("--db", type=Path, required=True)
    parser.add_argument("--port", type=int, default=0)
    args = parser.parse_args()
    server = make_server(args.db, args.port)
    print(f"http://127.0.0.1:{server.server_port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
