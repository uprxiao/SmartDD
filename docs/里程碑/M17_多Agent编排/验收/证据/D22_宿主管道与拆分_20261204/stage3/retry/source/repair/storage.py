"""SQLite persistence with serialized writes and optimistic version checks."""

import sqlite3
import threading
from contextlib import contextmanager

from .domain import (RepairError, allowed_transition, validate_positive_int,
                     validate_text)


class Storage:
    """Persist complete tickets; each write holds a database write transaction.

    A connection remains open to support both file paths and SQLite :memory:.
    The local lock permits sharing an instance between threads; BEGIN IMMEDIATE
    additionally protects operations made through other instances/connections.
    """

    def __init__(self, path):
        self._lock = threading.RLock()
        self._connection = sqlite3.connect(str(path), timeout=30,
                                          isolation_level=None, check_same_thread=False)
        self._connection.row_factory = sqlite3.Row
        with self._write() as connection:
            connection.execute('''CREATE TABLE IF NOT EXISTS tickets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id TEXT NOT NULL,
                category TEXT NOT NULL,
                description TEXT NOT NULL,
                priority TEXT NOT NULL,
                reporter TEXT NOT NULL,
                state TEXT NOT NULL,
                assignee TEXT,
                rejection_reason TEXT,
                version INTEGER NOT NULL,
                report_count INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                sla_due_at TEXT NOT NULL,
                resolved_at TEXT
            )''')
            connection.execute('''CREATE UNIQUE INDEX IF NOT EXISTS active_ticket_key
                ON tickets(device_id, category)
                WHERE state NOT IN ('CLOSED', 'REJECTED')''')

    @contextmanager
    def _write(self):
        with self._lock:
            self._connection.execute('BEGIN IMMEDIATE')
            try:
                yield self._connection
                self._connection.commit()
            except BaseException:
                self._connection.rollback()
                raise

    @staticmethod
    def _get(connection, ticket_id):
        row = connection.execute('SELECT * FROM tickets WHERE id = ?', (ticket_id,)).fetchone()
        if row is None:
            raise RepairError('NOT_FOUND', 'Ticket does not exist')
        return dict(row)

    def create_or_merge(self, fields, now, due):
        """Create normalized input or merge into its existing active ticket."""
        with self._write() as connection:
            row = connection.execute('''SELECT id FROM tickets
                WHERE device_id = ? AND category = ?
                AND state NOT IN ('CLOSED', 'REJECTED')''',
                (fields['device_id'], fields['category'])).fetchone()
            merged = row is not None
            if merged:
                ticket_id = row['id']
                connection.execute('''UPDATE tickets SET report_count = report_count + 1,
                    version = version + 1, updated_at = ? WHERE id = ?''', (now, ticket_id))
            else:
                cursor = connection.execute('''INSERT INTO tickets
                    (device_id, category, description, priority, reporter, state,
                     version, report_count, created_at, updated_at, sla_due_at)
                    VALUES (?, ?, ?, ?, ?, 'NEW', 1, 1, ?, ?, ?)''',
                    (fields['device_id'], fields['category'], fields['description'],
                     fields['priority'], fields['reporter'], now, now, due))
                ticket_id = cursor.lastrowid
            return {'ticket': self._get(connection, ticket_id), 'merged': merged}

    def get(self, ticket_id):
        validate_positive_int(ticket_id)
        with self._lock:
            return self._get(self._connection, ticket_id)

    def list(self):
        with self._lock:
            return [dict(row) for row in self._connection.execute('SELECT * FROM tickets ORDER BY id')]

    def transition(self, ticket_id, expected_version, next_state, now, assignee=None, reason=None):
        validate_positive_int(ticket_id)
        validate_positive_int(expected_version, 'version')
        with self._write() as connection:
            ticket = self._get(connection, ticket_id)
            if ticket['version'] != expected_version:
                raise RepairError('CONFLICT', 'Ticket version has changed')
            if not allowed_transition(ticket['state'], next_state):
                raise RepairError('INVALID', 'Illegal state transition')
            if next_state == 'ASSIGNED':
                assignee = validate_text(assignee, 'assignee', 80)
            elif assignee is not None:
                raise RepairError('INVALID', 'Assignee is only allowed when assigning')
            if next_state == 'REJECTED':
                reason = validate_text(reason, 'reason', 300)
            elif reason is not None:
                raise RepairError('INVALID', 'Reason is only allowed when rejecting')
            cursor = connection.execute('''UPDATE tickets SET state = ?, assignee = ?,
                rejection_reason = ?, resolved_at = ?, updated_at = ?, version = version + 1
                WHERE id = ? AND version = ?''',
                (next_state, assignee if next_state == 'ASSIGNED' else ticket['assignee'],
                 reason if next_state == 'REJECTED' else ticket['rejection_reason'],
                 now if next_state in ('CLOSED', 'REJECTED') else None,
                 now, ticket_id, expected_version))
            if cursor.rowcount != 1:
                raise RepairError('CONFLICT', 'Ticket version has changed')
            return self._get(connection, ticket_id)
