#!/usr/bin/env python3
"""Offline native identity corroboration for exactly one existing RS02 private run."""
from pathlib import Path
import hashlib
import json
import sqlite3
import sys

root = Path(sys.argv[1]).resolve(strict=True)
assert str(root).startswith('/private/tmp/willyou-d20-restart-live.')
seam = json.loads((root / 'evidence/crash-seam.json').read_text())
paths = list(root.glob('native-codex/sessions/**/*.jsonl'))
assert len(paths) == 1
p = paths[0]
records = []
with p.open() as lines:
    for no, line in enumerate(lines, 1):
        try:
            record = json.loads(line)
        except json.JSONDecodeError:
            continue
        if record.get('type') not in ('session_meta', 'turn_context'):
            continue
        payload = record['payload']
        keys = ('id', 'model', 'model_provider', 'turn_id', 'cwd', 'approval_policy', 'sandbox_policy', 'cli_version', 'source')
        records.append({'line': no, 'type': record['type'], 'facts': {k: payload[k] for k in keys if k in payload}})
meta = [r['facts'] for r in records if r['type'] == 'session_meta']
context = [r['facts'] for r in records if r['type'] == 'turn_context']
assert len(meta) == 1 and len(context) == 1
assert context[0]['turn_id'] == seam['nativeTurnId'] and context[0]['model'] == seam['model']
assert meta[0]['model_provider'] == 'd20_research' and context[0]['cwd'] == str(root / 'work')
with sqlite3.connect(f'file:{root / "ledger.sqlite"}?mode=ro', uri=True) as db:
    row = db.execute('SELECT native_id,native_confirmed_at FROM agent_bindings WHERE binding_id=?', (seam['bindingId'],)).fetchone()
assert row and row[0] == meta[0]['id'] and row[1]
result = {
    'nativeJournalRelativePath': str(p.relative_to(root)),
    'nativeJournalSha256': hashlib.sha256(p.read_bytes()).hexdigest(),
    'records': records,
    'actualBindingId': seam['bindingId'],
    'actualNativeSessionId': row[0],
    'nativeConfirmedAt': row[1],
    'checked': {
        'nativeTurnIdentityMatchesM14': True,
        'nativeSessionIdentityMatchesM14': True,
        'actualRequestedModelConfirmedInNativeJournal': True,
        'nativeProviderIdConfirmed': True,
        'nativeReadOnlyNoApprovalConfirmed': context[0]['approval_policy'] == 'never' and context[0]['sandbox_policy'] == {'type': 'read-only'},
    },
    'boundary': 'local native journal confirms executable-selected model/provider identity, not a vendor-side attestation or usage invoice',
}
assert result['checked']['nativeReadOnlyNoApprovalConfirmed']
target = root / 'evidence/native-identity.json'
encoded = json.dumps(result, ensure_ascii=False, indent=2) + '\n'
if target.exists():
    assert target.read_text() == encoded, 'existing native identity evidence differs'
else:
    target.write_text(encoded)
print('D20-RS02 native identity: session/turn match SQLite, model/provider confirmed locally, read-only/no approvals')
