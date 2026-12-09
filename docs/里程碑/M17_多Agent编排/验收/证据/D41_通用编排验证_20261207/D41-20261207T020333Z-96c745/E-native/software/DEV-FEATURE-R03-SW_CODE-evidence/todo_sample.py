"""In-memory todo store for the isolated software sample."""

__all__ = ["TodoStore"]

_STATUSES = ("todo", "doing", "done")


class TodoStore:
    def __init__(self):
        self._records: dict[str, dict] = {}

    def create(self, title: str) -> dict:
        if not isinstance(title, str):
            raise TypeError("title must be a str")
        title = title.strip()
        if not title:
            raise ValueError("title must not be empty")
        # No deletion: the next position is unique within this store.
        record_id = str(len(self._records) + 1)
        record = {"id": record_id, "title": title, "status": "todo"}
        self._records[record_id] = record
        return record.copy()

    def set_status(self, record_id: str, status: str) -> dict:
        if not isinstance(record_id, str) or not isinstance(status, str):
            raise TypeError("record_id and status must be str")
        if status not in _STATUSES:
            raise ValueError("unknown status")
        record = self._records[record_id]
        record["status"] = status
        return record.copy()

    def list(self, status: str | None = None) -> dict:
        if status is not None:
            if not isinstance(status, str):
                raise TypeError("status must be a str or None")
            if status not in _STATUSES:
                raise ValueError("unknown status")
        items = []
        counts = dict.fromkeys(_STATUSES, 0)
        for record in self._records.values():
            state = record["status"]
            counts[state] += 1
            if status is None or state == status:
                items.append(record.copy())
        return {"items": items, "count": len(items), "counts": counts}
