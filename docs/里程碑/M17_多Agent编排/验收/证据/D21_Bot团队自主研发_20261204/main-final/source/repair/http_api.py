"""Explicitly started, loopback-only JSON HTTP adapter."""
import json
import re
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlsplit

from .domain import RepairError
from .reports import summarize


def make_server(service, host='127.0.0.1', port=0):
    if host != '127.0.0.1':
        raise ValueError('HTTP service must bind to 127.0.0.1')

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            pass

        def send_json(self, status, body, allow=None):
            data = json.dumps(body, ensure_ascii=False).encode('utf-8')
            self.send_response(status)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(data)))
            if allow:
                self.send_header('Allow', allow)
            self.end_headers()
            if self.command != 'HEAD':
                self.wfile.write(data)

        def error(self, status, code, message, allow=None):
            self.send_json(status, {'error': {'code': code, 'message': message}}, allow)

        def send_error(self, code, message=None, explain=None):
            self.error(code, 'INVALID', message or 'Invalid HTTP request')

        def read_payload(self):
            if self.headers.get_content_type() != 'application/json':
                raise RepairError('INVALID', 'Content-Type must be application/json')
            try:
                length = int(self.headers.get('Content-Length', ''))
                if length < 0 or self.headers.get('Transfer-Encoding'):
                    raise ValueError()
                payload = json.loads(self.rfile.read(length).decode('utf-8'),
                                     parse_constant=lambda value: self.reject_constant(value))
            except (ValueError, UnicodeError):
                raise RepairError('INVALID', 'Body must be a UTF-8 JSON object') from None
            if not isinstance(payload, dict):
                raise RepairError('INVALID', 'Body must be a JSON object')
            return payload

        @staticmethod
        def reject_constant(value):
            raise ValueError('Invalid JSON constant')

        def dispatch(self):
            try:
                path = urlsplit(self.path).path
                match = re.fullmatch(r'/tickets/([^/]+)(/transition)?', path)
                if path == '/tickets':
                    allowed = 'GET, POST'
                elif path == '/reports':
                    allowed = 'GET'
                elif match:
                    allowed = 'POST' if match[2] else 'GET'
                else:
                    self.error(404, 'NOT_FOUND', 'Path does not exist')
                    return
                if self.command not in allowed.split(', '):
                    self.error(405, 'METHOD_NOT_ALLOWED', 'Method is not allowed', allowed)
                    return
                ticket_id = None
                if match:
                    if not re.fullmatch(r'[0-9]+', match[1]):
                        raise RepairError('INVALID', 'Ticket ID must be a positive integer')
                    try:
                        ticket_id = int(match[1])
                    except ValueError:
                        raise RepairError('INVALID', 'Invalid ticket ID') from None
                    if ticket_id <= 0:
                        raise RepairError('INVALID', 'Ticket ID must be a positive integer')
                if path == '/tickets' and self.command == 'POST':
                    result = service.create(self.read_payload())
                    self.send_json(200 if result['merged'] else 201, result)
                elif path == '/tickets':
                    self.send_json(200, service.list())
                elif path == '/reports':
                    self.send_json(200, summarize(service.list()))
                elif match[2]:
                    self.send_json(200, service.transition(ticket_id, self.read_payload()))
                else:
                    self.send_json(200, service.get(ticket_id))
            except RepairError as error:
                status = {'INVALID': 400, 'NOT_FOUND': 404, 'CONFLICT': 409}.get(error.code, 500)
                self.error(status, error.code, str(error))
            except Exception:
                self.error(500, 'INTERNAL', 'Internal server error')

        # All method names take the same routing path, including extension methods.
        def __getattr__(self, name):
            if name.startswith('do_'):
                return self.dispatch
            raise AttributeError(name)

    return HTTPServer((host, port), Handler)
