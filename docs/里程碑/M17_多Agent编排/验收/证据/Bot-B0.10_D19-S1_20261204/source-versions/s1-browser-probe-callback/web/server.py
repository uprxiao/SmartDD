"""HTTP transport for the local inventory application."""
import hashlib
import json
import re
import traceback
from contextlib import closing
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from inventory import create_material, update_material, stock_in, stock_out
from inventory.cli import HOST
from inventory.db import open_db
from inventory.errors import (
    InventoryError, ValidationError, NotFoundError,
    DuplicateSkuError, InsufficientStockError,
)
from inventory.validation import parse_id
from web import queries
from web.idempotency import IdempotencyStore


MAX_BODY = 64 * 1024
REQUEST_ID = re.compile(r"[A-Za-z0-9-]{8,64}\Z")
MATERIAL_PATH = re.compile(r"/api/materials/([^/]+)\Z")
STATIC_ROOT = Path(__file__).resolve().parent / "static"
STATIC_FILES = {
    "/": (STATIC_ROOT / "index.html", "text/html; charset=utf-8"),
    "/static/app.css": (STATIC_ROOT / "app.css", "text/css; charset=utf-8"),
    "/static/app.js": (STATIC_ROOT / "app.js", "application/javascript; charset=utf-8"),
}
API_METHODS = {
    "/api/categories": {"GET"},
    "/api/materials": {"GET", "POST"},
    "/api/material-options": {"GET"},
    "/api/stock-in": {"POST"},
    "/api/stock-out": {"POST"},
    "/api/movements": {"GET"},
    "/api/stats": {"GET"},
    "/api/overview": {"GET"},
}


def _error(status, code, message, field=None, details=None):
    return status, {
        "ok": False,
        "error": {
            "code": code, "message": message,
            "field": field, "details": {} if details is None else details,
        },
    }


def _failure(exc):
    if isinstance(exc, InventoryError):
        if exc.code == "clock_regressed":
            return 503, exc.to_dict()
        if isinstance(exc, (DuplicateSkuError, InsufficientStockError)):
            return 409, exc.to_dict()
        if isinstance(exc, NotFoundError):
            return 404, exc.to_dict()
        if isinstance(exc, ValidationError):
            return 400, exc.to_dict()
    traceback.print_exc()
    return _error(500, "internal_error", "服务器内部错误")


def _json_bytes(payload):
    return json.dumps(
        payload, ensure_ascii=False, allow_nan=False, separators=(",", ":")
    ).encode("utf-8")


def _reject_constant(value):
    raise ValueError("Invalid JSON constant")


def _today(clock):
    value = datetime.now(timezone.utc) if clock is None else clock()
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc).strftime("%Y-%m-%d")
    if isinstance(value, str):
        return value[:10]
    raise TypeError("Clock must return a datetime or UTC timestamp string")


def _with_low_stock(material):
    result = dict(material)
    result["low_stock"] = (
        result["low_threshold"] > 0
        and result["stock"] <= result["low_threshold"]
    )
    return result


class Handler(BaseHTTPRequestHandler):
    def __getattr__(self, name):
        if name.startswith("do_"):
            return self._dispatch
        raise AttributeError(name)

    def do_GET(self):
        self._dispatch()

    def do_POST(self):
        self._dispatch()

    def do_PUT(self):
        self._dispatch()

    def do_HEAD(self):
        self._dispatch()

    def _dispatch(self):
        content_type = "application/json; charset=utf-8"
        try:
            parsed = urlsplit(self.path)
            query = {
                key: values[0]
                for key, values in parse_qs(
                    parsed.query, keep_blank_values=True
                ).items()
            }
            with closing(open_db(self.server.db_path)) as conn:
                status, payload, content_type = self._route(
                    conn, parsed.path, query
                )
            data = payload if isinstance(payload, bytes) else _json_bytes(payload)
        except Exception as exc:
            status, payload = _failure(exc)
            content_type = "application/json; charset=utf-8"
            data = _json_bytes(payload)

        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def _route(self, conn, path, query):
        json_type = "application/json; charset=utf-8"
        if path in STATIC_FILES:
            if self.command not in {"GET", "HEAD"}:
                status, payload = _error(
                    405, "method_not_allowed", "请求方法不支持"
                )
                return status, payload, json_type
            filename, content_type = STATIC_FILES[path]
            return 200, filename.read_bytes(), content_type

        match = MATERIAL_PATH.fullmatch(path)
        methods = {"GET", "PUT"} if match else API_METHODS.get(path)
        if methods is None:
            status, payload = _error(404, "route_not_found", "接口不存在")
        elif self.command not in methods:
            status, payload = _error(
                405, "method_not_allowed", "请求方法不支持"
            )
        elif self.command == "GET":
            status, payload = self._get(conn, path, query, match)
        else:
            status, payload = self._write(conn, path, match)
        return status, payload, json_type

    def _get(self, conn, path, query, match):
        if match:
            material_id = parse_id(match.group(1))
            material = queries.get_material(conn, material_id)
            if material is None:
                return _error(404, "material_not_found", "物料不存在")
            return 200, {"ok": True, "material": material}
        if path == "/api/categories":
            return 200, {"ok": True, "categories": queries.list_categories(conn)}
        if path == "/api/materials":
            result = queries.list_materials(
                conn, query.get("q", ""), query.get("category", ""),
                query.get("page", "1"), query.get("low_only", "0"),
            )
        elif path == "/api/material-options":
            return 200, {
                "ok": True,
                "items": queries.material_options(conn, query.get("q", "")),
            }
        elif path == "/api/movements":
            material_id = query.get("material_id", "")
            material_id = parse_id(material_id) if material_id else None
            result = queries.list_movements(
                conn, material_id, query.get("direction", "ALL"),
                query.get("date_from", ""), query.get("date_to", ""),
                query.get("page", "1"),
            )
        elif path == "/api/stats":
            date_from, date_to = queries.resolve_stats_range(
                query.get("date_from", ""), query.get("date_to", ""),
                _today(self.server.clock),
            )
            result = queries.stats(
                conn, date_from, date_to, query.get("category", "")
            )
        else:
            result = queries.overview(conn, query.get("category", ""))
        return 200, {**result, "ok": True}

    def _read_body(self):
        if self.headers.get("Transfer-Encoding") is not None:
            raise ValidationError("invalid_json", "请求内容必须是 JSON 对象")
        lengths = self.headers.get_all("Content-Length", [])
        if len(lengths) != 1 or re.fullmatch(r"[0-9]+", lengths[0]) is None:
            raise ValidationError("invalid_json", "请求内容必须是 JSON 对象")
        length_text = lengths[0].lstrip("0") or "0"
        if len(length_text) > len(str(MAX_BODY)):
            return None
        length = int(length_text)
        if length > MAX_BODY:
            return None
        raw = self.rfile.read(length)
        try:
            if len(raw) != length:
                raise ValueError("Incomplete request body")
            body = json.loads(raw.decode("utf-8"), parse_constant=_reject_constant)
        except (ValueError, UnicodeError, RecursionError):
            raise ValidationError(
                "invalid_json", "请求内容必须是 JSON 对象"
            ) from None
        if not isinstance(body, dict):
            raise ValidationError("invalid_json", "请求内容必须是 JSON 对象")
        return body

    def _write(self, conn, path, match):
        body = self._read_body()
        if body is None:
            return _error(413, "body_too_large", "请求内容超过 64KB")
        material_route = path == "/api/materials" or match is not None
        allowed = (
            {"request_id", "sku", "name", "category", "low_threshold"}
            if material_route else {"request_id", "material_id", "quantity"}
        )
        unknown = sorted(set(body) - allowed)
        if unknown:
            return _error(
                400, "unknown_field", "请求包含不允许的字段",
                details={"keys": unknown},
            )
        if "request_id" not in body:
            return _error(
                400, "request_id_required", "缺少请求标识", "request_id"
            )
        request_id = body["request_id"]
        if not isinstance(request_id, str) or REQUEST_ID.fullmatch(request_id) is None:
            return _error(
                400, "request_id_invalid", "请求标识无效", "request_id"
            )
        fields = {key: value for key, value in body.items() if key != "request_id"}
        # Valid JSON exponent literals can overflow Python floats. Permit their
        # internal digest representation so A receives the unchanged fields
        # and rejects invalid values with its field-specific 400 response.
        # _read_body still rejects NaN/Infinity literals; _json_bytes remains
        # strict, and ordinary floats such as 3.0 are never converted to ints.
        canonical = json.dumps(
            fields, ensure_ascii=False, allow_nan=True,
            sort_keys=True, separators=(",", ":"),
        ).encode("utf-8")
        body_hash = hashlib.sha256(canonical).hexdigest()

        def execute():
            try:
                clock = self.server.clock
                if material_route:
                    values = {
                        "sku": fields.get("sku"),
                        "name": fields.get("name"),
                        "category": fields.get("category"),
                        "low_threshold": fields.get("low_threshold"),
                        "clock": clock,
                    }
                    if match:
                        material_id = parse_id(match.group(1))
                        material = update_material(conn, material_id, **values)
                        return 200, {
                            "ok": True, "material": _with_low_stock(material)
                        }
                    material = create_material(conn, **values)
                    return 201, {"ok": True, "material": material}
                material_id = parse_id(fields.get("material_id"))
                operation = stock_in if path == "/api/stock-in" else stock_out
                result = dict(operation(
                    conn, material_id, fields.get("quantity"), clock=clock
                ))
                result["material"] = _with_low_stock(result["material"])
                return 201, {**result, "ok": True}
            except Exception as exc:
                return _failure(exc)

        return self.server.idempotency.run(
            request_id, f"{self.command} {path}", body_hash, execute
        )


def create_server(db_path: str, port: int, clock=None) -> ThreadingHTTPServer:
    server = ThreadingHTTPServer((HOST, port), Handler)
    server.db_path = db_path
    server.clock = clock
    server.idempotency = IdempotencyStore()
    return server
