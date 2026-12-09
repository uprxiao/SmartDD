import re
from datetime import date


_FIELDS = frozenset({'id', 'employee', 'category', 'amount', 'date'})
_AMOUNT_RE = re.compile(r'[0-9]+(?:\.[0-9]{1,2})?')
_DATE_RE = re.compile(r'[0-9]{4}-[0-9]{2}-[0-9]{2}')
_CAPS = {'transport': 20000, 'meal': 10000, 'lodging': 50000}


def assess(record):
    if not isinstance(record, dict) or set(record) != _FIELDS:
        raise ValueError('Invalid record fields')
    if any(not isinstance(record[field], str) for field in _FIELDS):
        raise ValueError('All fields must be strings')

    identifier = record['id'].strip()
    employee = record['employee'].strip()
    if not identifier or not employee:
        raise ValueError('Empty id or employee')

    category = record['category']
    if category not in _CAPS:
        raise ValueError('Invalid category')

    date_text = record['date']
    if _DATE_RE.fullmatch(date_text) is None:
        raise ValueError('Invalid date format')
    date.fromisoformat(date_text)

    amount = record['amount']
    if _AMOUNT_RE.fullmatch(amount) is None:
        raise ValueError('Invalid amount format')
    whole, separator, fraction = amount.partition('.')
    significant_whole = whole.lstrip('0') or '0'
    if len(significant_whole) > 5:
        raise ValueError('Amount out of range')
    cents = int(significant_whole) * 100
    if separator:
        cents += int(fraction.ljust(2, '0'))
    if not 1 <= cents <= 1000000:
        raise ValueError('Amount out of range')

    cap = _CAPS[category]
    result = dict(record)
    result['id'] = identifier
    result['employee'] = employee
    result['cents'] = cents
    result['reimbursable'] = min(cents, cap)
    result['reason'] = 'capped' if cents > cap else 'ok'
    return result
