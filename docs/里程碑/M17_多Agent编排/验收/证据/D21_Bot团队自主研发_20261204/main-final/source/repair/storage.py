"""SQLite persistence with serialized writes and optimistic version checks."""
import sqlite3
import threading
from contextlib import contextmanager
from .domain import RepairError, allowed_transition, invalid, positive_integer, text

_ABSENT = object()

_SCHEMA = '''CREATE TABLE IF NOT EXISTS tickets (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 device_id TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL,
 priority TEXT NOT NULL, reporter TEXT NOT NULL, state TEXT NOT NULL,
 assignee TEXT, rejection_reason TEXT, version INTEGER NOT NULL,
 report_count INTEGER NOT NULL, created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL, sla_due_at TEXT NOT NULL, resolved_at TEXT
)'''


class Storage:
    def __init__(self, path):
        self._lock = threading.RLock()
        self._connection = sqlite3.connect(str(path), timeout=30, isolation_level=None,
                                           check_same_thread=False)
        self._connection.row_factory = sqlite3.Row
        with self._lock:
            self._connection.execute(_SCHEMA)
            self._connection.execute('''CREATE UNIQUE INDEX IF NOT EXISTS active_key
                ON tickets(device_id, category)
                WHERE state NOT IN ('CLOSED', 'REJECTED')''')

    @contextmanager
    def _write(self):
        with self._lock:
            self._connection.execute('BEGIN IMMEDIATE')
            try:
                yield self._connection
                self._connection.execute('COMMIT')
            except BaseException:
                self._connection.execute('ROLLBACK')
                raise

    @staticmethod
    def _fetch(connection, ticket_id):
        # SQLite row IDs are signed 64-bit; larger valid IDs cannot exist.
        if ticket_id > 2**63 - 1:
            raise RepairError('NOT_FOUND', 'Ticket does not exist')
        row = connection.execute('SELECT * FROM tickets WHERE id = ?', (ticket_id,)).fetchone()
        if row is None:
            raise RepairError('NOT_FOUND', 'Ticket does not exist')
        return dict(row)

    def create_or_merge(self, fields, now, due):
        with self._write() as connection:
            row = connection.execute('''SELECT id FROM tickets WHERE device_id = ?
                AND category = ? AND state NOT IN ('CLOSED', 'REJECTED')''',
                (fields['device_id'], fields['category'])).fetchone()
            if row:
                ticket_id = row['id']
                connection.execute('''UPDATE tickets SET report_count = report_count + 1,
                    version = version + 1, updated_at = ? WHERE id = ?''', (now, ticket_id))
                merged = True
            else:
                cursor = connection.execute('''INSERT INTO tickets
                    (device_id, category, description, priority, reporter, state,
                     version, report_count, created_at, updated_at, sla_due_at)
                    VALUES (?, ?, ?, ?, ?, 'NEW', 1, 1, ?, ?, ?)''',
                    (fields['device_id'], fields['category'], fields['description'],
                     fields['priority'], fields['reporter'], now, now, due))
                ticket_id = cursor.lastrowid
                merged = False
            return {'ticket': self._fetch(connection, ticket_id), 'merged': merged}

    def get(self, ticket_id):
        positive_integer(ticket_id, 'ticket_id')
        with self._lock:
            return self._fetch(self._connection, ticket_id)

    def list(self):
        with self._lock:
            return [dict(row) for row in self._connection.execute('SELECT * FROM tickets ORDER BY id')]

    def transition(self, ticket_id, expected_version, next_state, now, assignee=_ABSENT, reason=_ABSENT):
        positive_integer(ticket_id, 'ticket_id')
        positive_integer(expected_version, 'version')
        with self._write() as connection:
            current = self._fetch(connection, ticket_id)
            if current['version'] != expected_version:
                raise RepairError('CONFLICT', 'Ticket version has changed')
            if not isinstance(next_state, str) or not allowed_transition(current['state'], next_state):
                invalid('Illegal state transition')
            if next_state == 'ASSIGNED':
                assignee = text(assignee, 80, 'assignee')
            elif assignee is not _ABSENT:
                invalid('assignee is only allowed when assigning')
            if next_state == 'REJECTED':
                reason = text(reason, 300, 'reason')
            elif reason is not _ABSENT:
                invalid('reason is only allowed when rejecting')
            cursor = connection.execute('''UPDATE tickets SET state = ?, version = version + 1,
                updated_at = ?, assignee = ?, rejection_reason = ?, resolved_at = ?
                WHERE id = ? AND version = ?''',
                (next_state, now, assignee if next_state == 'ASSIGNED' else current['assignee'],
                 reason if next_state == 'REJECTED' else None,
                 now if next_state in ('CLOSED', 'REJECTED') else None, ticket_id, expected_version))
            if cursor.rowcount != 1:
                raise RepairError('CONFLICT', 'Ticket version has changed')
            return self._fetch(connection, ticket_id)
