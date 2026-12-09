"""Process-local idempotency for callbacks returning (status, payload).

body_hash must be supplied by the caller as the SHA-256 digest of canonical
JSON with request_id removed. Pending operations never expire or get evicted.
Completed responses preserve the callback's payload without reserialization.
"""

import threading
import time


class IdempotencyStore:
    def __init__(self, max_entries=1000, ttl_s=600):
        if isinstance(max_entries, bool) or not isinstance(max_entries, int):
            raise ValueError('max_entries must be a positive integer')
        if max_entries <= 0:
            raise ValueError('max_entries must be a positive integer')
        if isinstance(ttl_s, bool) or not isinstance(ttl_s, (int, float)):
            raise ValueError('ttl_s must be a positive finite number')
        if not 0 < ttl_s < float('inf'):
            raise ValueError('ttl_s must be a positive finite number')
        self._max_entries = max_entries
        self._ttl_s = ttl_s
        self._lock = threading.Lock()
        self._entries = {}

    def _prune(self, now):
        # Called only while holding the global lock.
        for key, entry in list(self._entries.items()):
            completed_at = entry['completed_at']
            if completed_at is not None and now - completed_at >= self._ttl_s:
                del self._entries[key]

    def _evict_oldest_completed(self):
        # Dict insertion order is registration order; cache hits do not refresh it.
        for key, entry in self._entries.items():
            if entry['completed_at'] is not None:
                del self._entries[key]
                return True
        return False

    @staticmethod
    def _conflict():
        return 409, {
            'ok': False,
            'error': {
                'code': 'idempotency_conflict',
                'message': '重复的请求标识',
                'field': None,
                'details': {},
            },
        }

    def run(self, request_id, route, body_hash, fn):
        """Execute fn once for matching concurrent requests and cache non-5xx.

When capacity is occupied entirely by pending operations, new identifiers
wait for capacity. Exceptions release waiters and are never cached; current
waiters receive the same exception. HTTP error mapping belongs to the caller.
"""
        while True:
            with self._lock:
                self._prune(time.monotonic())
                entry = self._entries.get(request_id)
                if entry is not None:
                    if entry['route'] != route or entry['body_hash'] != body_hash:
                        return self._conflict()
                    owner = False
                    capacity_event = None
                else:
                    while len(self._entries) >= self._max_entries:
                        if not self._evict_oldest_completed():
                            break
                    if len(self._entries) >= self._max_entries:
                        capacity_event = next(iter(self._entries.values()))['event']
                    else:
                        capacity_event = None
                        entry = {
                            'route': route,
                            'body_hash': body_hash,
                            'event': threading.Event(),
                            'completed_at': None,
                            'result': None,
                            'error': None,
                        }
                        self._entries[request_id] = entry
                        owner = True
            if capacity_event is None:
                break
            capacity_event.wait()

        if not owner:
            entry['event'].wait()
            with self._lock:
                error = entry['error']
                result = entry['result']
            if error is not None:
                raise error
            return result

        try:
            status, payload = fn()
            result = (status, payload)
            cacheable = not (500 <= status < 600)
            with self._lock:
                completed_at = time.monotonic()
                entry['result'] = result
                entry['completed_at'] = completed_at
                if not cacheable:
                    del self._entries[request_id]
                entry['event'].set()
        except BaseException as error:
            with self._lock:
                entry['error'] = error
                if self._entries.get(request_id) is entry:
                    del self._entries[request_id]
                entry['event'].set()
            raise
        return result
