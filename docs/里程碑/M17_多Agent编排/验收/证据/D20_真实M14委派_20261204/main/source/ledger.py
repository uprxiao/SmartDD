import policy


def build(records):
    accepted = []
    rejected = []
    seen_ids = set()

    for record in records:
        try:
            assessed = policy.assess(record)
        except ValueError:
            raw_id = (record.get('id') or '') if isinstance(record, dict) else ''
            rejected.append({'id': raw_id, 'reason': 'invalid'})
            continue

        normalized_id = assessed['id']
        if normalized_id in seen_ids:
            raw_id = (record.get('id') or '') if isinstance(record, dict) else ''
            rejected.append({'id': raw_id, 'reason': 'duplicate'})
            continue

        seen_ids.add(normalized_id)
        accepted.append(assessed)

    return {'accepted': accepted, 'rejected': rejected}
