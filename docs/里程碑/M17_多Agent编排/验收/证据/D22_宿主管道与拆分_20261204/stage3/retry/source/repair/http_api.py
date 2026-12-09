"""Loopback-only JSON transport for the repair service; import has no side effects."""
import json
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .domain import RepairError
from .reports import summarize


def make_server(service, host='127.0.0.1', port=0):
    """Return a stopped HTTPServer compatible instance bound to 127.0.0.1."""
    if host != '127.0.0.1':
        raise ValueError('The HTTP API must bind to 127.0.0.1')

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            # Avoid emitting request data or exception details to stderr.
            pass

        def _json(self, status, payload, allow=None):
            body = json.dumps(payload, ensure_ascii=False, allow_nan=False).encode('utf-8')
            self.send_response(status)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Connection', 'close')
            if allow is not None:
                self.send_header('Allow', allow)
            self.end_headers()
            self.close_connection = True
            if self.command != 'HEAD':
                self.wfile.write(body)

        def _error(self, status, code, message, allow=None):
            self._json(status, {'error': {'code': code, 'message': message}}, allow)

        def send_error(self, code, message=None, explain=None):
            # BaseHTTPRequestHandler's parsing errors must also be JSON.
            self._error(code, 'INVALID', 'Invalid HTTP request')

        def _route(self):
            if self.path == '/tickets':
                return 'tickets', None, 'GET, POST'
            if self.path == '/reports':
                return 'reports', None, 'GET'
            match = re.fullmatch(r'/tickets/([^/]+)(/transition)?', self.path)
            if match:
                return ('transition' if match[2] else 'ticket', match[1],
                        'POST' if match[2] else 'GET')
            return None, None, None

        def _payload(self):
            if self.headers.get_content_type() != 'application/json':
                raise RepairError('INVALID', 'Content-Type must be application/json')
            if self.headers.get('Transfer-Encoding') is not None:
                raise RepairError('INVALID', 'Transfer-Encoding is not supported')
            lengths = self.headers.get_all('Content-Length', [])
            if len(lengths) != 1 or not re.fullmatch(r'[0-9]+', lengths[0]):
                raise RepairError('INVALID', 'A valid Content-Length is required')
            try:
                length = int(lengths[0])
                raw = self.rfile.read(length)
                if len(raw) != length:
                    raise ValueError('Incomplete body')
                def invalid_constant(value):
                    raise ValueError('Invalid JSON constant')
                payload = json.loads(raw.decode('utf-8'), parse_constant=invalid_constant)
            except (ValueError, UnicodeError, RecursionError):
                raise RepairError('INVALID', 'Body must be valid UTF-8 JSON') from None
            if not isinstance(payload, dict):
                raise RepairError('INVALID', 'Body must be a JSON object')
            return payload

        def _dispatch(self):
            route, identifier, allow = self._route()
            if route is None:
                self._error(404, 'NOT_FOUND', 'Path does not exist')
                return
            if self.command not in allow.split(', '):
                self._error(405, 'METHOD_NOT_ALLOWED', 'Method is not allowed for this path', allow)
                return
            try:
                ticket_id = None
                if identifier is not None:
                    if not re.fullmatch(r'[0-9]+', identifier):
                        raise RepairError('INVALID', 'ID must be a positive integer')
                    try:
                        ticket_id = int(identifier)
                    except ValueError:
                        raise RepairError('INVALID', 'ID must be a positive integer') from None
                    if ticket_id <= 0:
                        raise RepairError('INVALID', 'ID must be a positive integer')
                if route == 'tickets':
                    if self.command == 'POST':
                        result = service.create(self._payload())
                        status = 200 if result['merged'] else 201
                    else:
                        result, status = service.list(), 200
                elif route == 'ticket':
                    result, status = service.get(ticket_id), 200
                elif route == 'transition':
                    result, status = service.transition(ticket_id, self._payload()), 200
                else:
                    result, status = summarize(service.list()), 200
                self._json(status, result)
            except RepairError as error:
                self._error({'INVALID': 400, 'NOT_FOUND': 404, 'CONFLICT': 409}[error.code],
                            error.code, str(error))
            except OverflowError:
                # SQLite cannot represent arbitrarily large positive integer IDs.
                self._error(404, 'NOT_FOUND', 'Ticket does not exist')
            except Exception:
                self._error(500, 'INTERNAL_ERROR', 'Internal server error')

        def __getattr__(self, name):
            # Route even extension methods through the same 404/405 contract.
            if name.startswith('do_'):
                return self._dispatch
            raise AttributeError(name)

    return ThreadingHTTPServer((host, port), Handler)
