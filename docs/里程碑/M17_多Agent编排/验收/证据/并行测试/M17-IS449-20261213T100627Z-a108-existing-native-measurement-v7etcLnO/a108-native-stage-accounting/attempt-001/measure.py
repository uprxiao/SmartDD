import hashlib
import json
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

ROOT = Path('/private/tmp/willyou-r446-four-e49.sTSPrlZv')
DB = ROOT / 'owned-selection/userData/smartdd.db'
EXPECTED = '4f1d85e9ce7bc70912e44ecf9286e7baa080e0370fe5e71c9632c58b42370724'
PROOF = ROOT / 'proof'
DEST = Path(__file__).resolve().parent / 'result-with-native-capacity.json'
owner = json.loads((PROOF / 'owned-app-result.json').read_bytes())['owned']
receipt = json.loads((ROOT / 'normal-exit/confirmed-normal-quit.json').read_bytes())
assert receipt['pid'] == owner['identity']['pid'] and receipt['after']['state'] == 'stopped'
assert DB.resolve() == DB and {'device': DB.stat().st_dev, 'inode': DB.stat().st_ino} == owner['dataIdentity']
assert not any(Path(str(DB) + ext).exists() for ext in ('-wal', '-shm', '-journal'))

def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def ms(value):
    stamp = datetime.fromisoformat(value)
    assert stamp.tzinfo is not None
    return int(round(stamp.timestamp() * 1000))

def coverage(window, intervals):
    begin, end = window
    cuts = sorted({begin, end, *(p for _, a, b in intervals for p in (a, b))})
    assert cuts[0] == begin and cuts[-1] == end
    buckets, simultaneous = {}, {}
    for left, right in zip(cuts, cuts[1:]):
        active = [k for k, a, b in intervals if a < right and b > left]
        labels = sorted(set(active))
        simultaneous[len(active)] = simultaneous.get(len(active), 0) + right - left
        key = '+'.join(labels) if labels else 'unattributed'
        buckets[key] = buckets.get(key, 0) + right - left
    assert sum(buckets.values()) == end - begin
    assert sum(simultaneous.values()) == end - begin
    return buckets, simultaneous

assert coverage((0, 9), [('queue', 1, 4), ('native', 3, 8)]) == ({'unattributed': 2, 'queue': 2, 'native+queue': 1, 'native': 4}, {0: 2, 1: 6, 2: 1})
assert digest(DB) == EXPECTED
acceptance = PROOF / 'A057-four-work-four-real-acceptance-receipts.json'
accepted = {item['run']: item['key'] for item in json.loads(acceptance.read_bytes())}
assert len(accepted) == 4
report = {'closedDatabaseSha256': EXPECTED, 'originalAcceptancesSha256': digest(acceptance),
          'usageBoundary': 'Per-turn host receipt deltas. Separate from provider ground truth and invoice.',
          'providerLatency': 'unknown', 'humanDecisionDuration': 'unknown',
          'qualityComparison': 'not performed in this existing batch', 'works': {}}
with closing(sqlite3.connect(DB.as_uri() + '?mode=ro&immutable=1', uri=True)) as conn:
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA query_only=ON')
    assert conn.execute('PRAGMA quick_check').fetchone()[0] == 'ok'
    assert set(accepted) == {r[0] for r in conn.execute('SELECT id FROM bot_work_runs')}
    all_intervals, windows = [], []
    for run_id, label in accepted.items():
        begin, end, state = conn.execute(
            'SELECT created_at,ended_at,state FROM bot_work_runs WHERE id=?', (run_id,)).fetchone()
        assert begin < end
        windows.append((begin, end))
        rows = conn.execute('''
            SELECT a.id,a.attempt_id,n.node_key,n.reason,a.state,a.created_at,a.claimed_at,a.released_at,
                   t.started_at,t.ended_at,t.accepted_at,t.source_kind,t.status,t.native_turn_id,
                   b.state AS budget_state,b.usage_json
              FROM bot_admissions a
              JOIN agent_turns t ON t.turn_id=a.turn_id AND t.task_id=a.task_id
              LEFT JOIN bot_execution_attempts n ON n.id=a.attempt_id AND n.work_run_id=a.work_run_id
              LEFT JOIN bot_budget_operations b ON b.id=a.budget_operation_id AND b.turn_id=t.turn_id AND b.task_id=t.task_id
             WHERE a.work_run_id=? ORDER BY a.sequence''', (run_id,)).fetchall()
        intervals = []
        receipts = []
        human_inputs = []
        out_of_window = []
        for row in rows:
            if row['state'] == 'cancelled':
                assert row['status'] == 'canceled' and row['native_turn_id'] is None and row['usage_json'] is None
                assert begin <= row['created_at'] <= ms(row['ended_at']) <= end
                intervals.append(('queue_cancelled_before_issue', row['created_at'], ms(row['ended_at'])))
                continue
            assert row['state'] == 'released' and row['status'] == 'completed' and row['native_turn_id']
            start, stop = ms(row['started_at']), ms(row['ended_at'])
            assert row['created_at'] <= row['claimed_at'] <= start <= stop <= row['released_at']
            role = 'coordinator_native' if row['attempt_id'] is None else (
                'review_native' if row['node_key'] == 'independent-review' else
                'author_rework_native' if row['reason'] == 'business-rework' else 'author_native')
            # Some cancellation/delivery notifications run after the business end.
            # Keep their original durations outside the business diagram.
            possible = [('queue_until_claim', row['created_at'], row['claimed_at']),
                        ('claim_until_native_start', row['claimed_at'], start), (role, start, stop),
                        ('native_end_until_release', stop, row['released_at'])]
            intervals.extend((kind, max(begin, a), min(end, b)) for kind, a, b in possible
                             if max(begin, a) < min(end, b))
            out_of_window.extend({'stage': kind, 'preAcceptanceMs': max(0,min(begin,b)-a),
                                  'postTerminalMs': max(0,b-max(end,a))}
                                 for kind,a,b in possible if a < begin or b > end)
            if row['source_kind'] == 'user':
                human_inputs.append(ms(row['accepted_at']))
            assert row['budget_state'] == 'settled' and row['usage_json']
            usage = json.loads(row['usage_json'])
            receipts.append({k: usage.get(k) for k in ('tokens', 'estimateMicros', 'chargedMicros', 'currency')})
        seen_events = conn.execute('''SELECT kind,persisted_at FROM bot_work_events
            WHERE work_run_id=? AND authority='local-user' AND persisted_at BETWEEN ? AND ?
            ORDER BY seq''', (run_id, begin, end)).fetchall()
        by_label, simultaneous = coverage((begin, end), intervals)
        all_intervals += [(kind, a, b) for kind, a, b in intervals]
        report['works'][label] = {
            'terminal': state, 'wallMs': end-begin, 'disjointStageMs': by_label,
            'outOfWindowStageMeasurements': out_of_window,
            'overlapMs': sum(v for k, v in simultaneous.items() if k > 1),
            'concurrentIntervalsMs': simultaneous,
            'humanInputMsFromWorkAcceptance': [t-begin for t in human_inputs],
            'userEvents': [{'kind': k, 'msFromWorkAcceptance': t-begin} for k, t in seen_events],
            'exactNativeReceipts': len(receipts), 'neverIssuedCancelled': len(rows)-len(receipts),
            'knownTokenReceipts': sum(x['tokens'] is not None for x in receipts),
            'unknownTokenReceipts': sum(x['tokens'] is None for x in receipts),
            'reportedPartialTokenDelta': sum(x['tokens'] for x in receipts if x['tokens'] is not None),
            'quotedMoneyReceipts': sum(x['estimateMicros'] is not None for x in receipts),
            'chargedMoneyReceipts': sum(x['chargedMicros'] is not None for x in receipts),
        }
    across = min(a for a, _ in windows), max(b for _, b in windows)
    report['totalWindowMs'] = across[1]-across[0]
    report['totalDisjointStageMs'], report['totalConcurrentIntervalsMs'] = coverage(across, all_intervals)
    preparation = conn.execute("""SELECT a.work_id,t.started_at,t.ended_at,t.status,t.native_turn_id,b.usage_json,
            EXISTS(SELECT 1 FROM bot_work_runs w WHERE w.work_id=a.work_id) AS matches
        FROM bot_admissions a JOIN agent_turns t ON a.task_id=t.task_id AND a.turn_id=t.turn_id
        JOIN bot_budget_operations b ON b.id=a.budget_operation_id
        WHERE a.work_run_id IS NULL AND a.state='released' """).fetchall()
    assert len(preparation) == 4 and len({r['work_id'] for r in preparation}) == 4
    assert all(r['matches'] and r['status'] == 'completed' and r['native_turn_id'] for r in preparation)
    prep_usage = [json.loads(r['usage_json']) for r in preparation]
    report['outOfRunPlanning'] = {
        'exactNativeReceipts': len(preparation),
        'nativeIntervalLengthsMs': [ms(r['ended_at'])-ms(r['started_at']) for r in preparation],
        'knownTokenReceipts': sum(u.get('tokens') is not None for u in prep_usage),
        'unknownTokenReceipts': sum(u.get('tokens') is None for u in prep_usage),
    }
    assert all(n > 0 for n in report['outOfRunPlanning']['nativeIntervalLengthsMs'])
    context = conn.execute('''SELECT json_extract(e.payload,'$.model') AS model,
            json_extract(e.payload,'$.windowTokens') AS window,
            count(*) AS events, count(DISTINCT a.turn_id) AS turns
        FROM agent_events e
        JOIN agent_bindings binding ON binding.binding_id=json_extract(e.payload,'$.bindingId')
             AND binding.task_id=e.task_id AND binding.native_id=json_extract(e.payload,'$.nativeId')
             AND binding.native_confirmed_at IS NOT NULL AND binding.driver_id='codex-app-server'
        JOIN capability_runs r ON r.binding_id=binding.binding_id AND r.task_id=e.task_id
        JOIN agent_turns t ON t.run_id=r.run_id AND t.task_id=e.task_id
        JOIN bot_admissions a ON a.task_id=t.task_id AND a.turn_id=t.turn_id AND a.work_run_id IS NOT NULL
        WHERE e.event_type='binding.context_usage' AND t.status='completed'
          AND t.native_turn_id IS NOT NULL AND e.created_at BETWEEN t.started_at AND t.ended_at
        GROUP BY 1,2 ORDER BY 1,2''').fetchall()
    assert context and all(x['events']>0 and x['turns']>0 and x['window']>0 for x in context)
    report['nativeReportedContextCapacity'] = [dict(r) for r in context]
    report['nativeCapacityBoundary'] = 'Binding-confirmed native observations within exact formal admitted turns.'

assert digest(DB) == EXPECTED
assert sum(r['exactNativeReceipts'] for r in report['works'].values()) == 24
assert sum(r['neverIssuedCancelled'] for r in report['works'].values()) == 1
with DEST.open('x') as out:
    json.dump(report, out, ensure_ascii=False, indent=2)
    out.write('\n')
print(json.dumps({k:{'wallMs':r['wallMs'],'overlapMs':r['overlapMs'],'knownTokenReceipts':r['knownTokenReceipts']}
                  for k,r in report['works'].items()}))
