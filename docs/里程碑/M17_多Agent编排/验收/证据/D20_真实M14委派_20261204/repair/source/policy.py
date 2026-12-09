"""Validate and assess individual travel expenses using integer cents."""

import re
from collections.abc import Mapping
from datetime import date

_REQUIRED_FIELDS = ("id", "employee", "category", "amount", "date")
_LIMITS = {"transport": 20000, "meal": 10000, "lodging": 50000}
_DATE_PATTERN = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
_AMOUNT_PATTERN = re.compile(r"[0-9]+(?:\.[0-9]{1,2})?")


def assess(record):
    """Return a validated copy with requested and reimbursable cents.

    Invalid records raise ValueError. The input record is never modified.
    """
    if not isinstance(record, Mapping):
        raise ValueError("record must be a mapping")
    for field in _REQUIRED_FIELDS:
        if field not in record or not isinstance(record[field], str):
            raise ValueError("required fields must be strings")

    normalized_id = record["id"].strip()
    employee = record["employee"].strip()
    if not normalized_id or not employee:
        raise ValueError("id and employee must be nonempty")

    category = record["category"]
    if category not in _LIMITS:
        raise ValueError("invalid category")

    date_text = record["date"]
    if _DATE_PATTERN.fullmatch(date_text) is None:
        raise ValueError("invalid date format")
    date(int(date_text[:4]), int(date_text[5:7]), int(date_text[8:10]))

    amount = record["amount"]
    if _AMOUNT_PATTERN.fullmatch(amount) is None:
        raise ValueError("invalid amount format")
    whole, separator, fraction = amount.partition(".")
    significant_whole = whole.lstrip("0") or "0"
    if len(significant_whole) > 5:
        raise ValueError("amount out of range")
    cents = int(significant_whole) * 100
    if separator:
        cents += int(fraction.ljust(2, "0"))
    if not 1 <= cents <= 1000000:
        raise ValueError("amount out of range")

    limit = _LIMITS[category]
    result = dict(record)
    result["id"] = normalized_id
    result["employee"] = employee
    result["cents"] = cents
    result["reimbursable"] = min(cents, limit)
    result["reason"] = "capped" if cents > limit else "ok"
    return result
