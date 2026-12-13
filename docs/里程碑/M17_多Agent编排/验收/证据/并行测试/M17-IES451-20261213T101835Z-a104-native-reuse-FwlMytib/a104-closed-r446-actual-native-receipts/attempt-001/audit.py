import hashlib
import json
import sqlite3
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path

root = Path('/private/tmp/willyou-r446-four-e49.sTSPrlZv')
db = root / 'owned-selection/userData/smartdd.db'
expected = '4f1d85e9ce7bc70912e44ecf9286e7baa080e0370fe5e71c9632c58b42370724'
identifiers = ('taskId', 'runId', 'turnId', 'bindingId', 'generation', 'nativeSessionId', 'nativeTurnId')

def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def identity(payload):
    return tuple(payload[field] for field in identifiers)

assert sha(db) == expected
assert not any(Path(str(db) + suffix).exists() for suffix in ('-wal', '-shm', '-journal'))
owner = json.loads((root / 'proof/owned-app-result.json').read_bytes())['owned']
receipt = json.loads((root / 'normal-exit/confirmed-normal-quit.json').read_bytes())
assert receipt['pid'] == owner['identity']['pid'] and receipt['after']['state'] == 'stopped'
assert db.resolve() == db and {'device': db.stat().st_dev, 'inode': db.stat().st_ino} == owner['dataIdentity']

with closing(sqlite3.connect(db.as_uri() + '?mode=ro&immutable=1', uri=True)) as conn:
    conn.row_factory = sqlite3.Row
    assert conn.execute('PRAGMA quick_check').fetchone()[0] == 'ok'
    events = [(r[0], json.loads(r[1])) for r in conn.execute(
        "SELECT seq,payload FROM agent_events WHERE event_type='managed_context.receipt'")]
    index = {event['receiptId']: (seq,event) for seq,event in events}
    assert len(events) == len(index)
    groups = defaultdict(list)
    for seq,event in events:
        if event['source'] == 'input-read':
            groups[(identity(event), event['contextReceiptId'], event['inputRef'])].append((seq,event))
    operations = {}
    for row in conn.execute("""SELECT item_id,native_key,task_id,run_id,turn_id,payload_ref
        FROM agent_items WHERE type='tool_call' AND json_extract(payload_ref,'$.name') LIKE '%/wy_work_reuse_input'
        AND json_type(payload_ref,'$.output.structuredContent')='object'"""):
        call = json.loads(row['payload_ref'])
        output = call['output']['structuredContent']
        native = call['nativeReceipt']
        assert native['source'] == 'codex-item' and native['complete'] is True
        assert output['receiptId'] not in operations
        operations[output['receiptId']] = (row, call, native, output)

    result = []
    for seq, reuse in sorted(events, key=lambda it: it[0]):
        if reuse['source'] != 'input-reuse':
            continue
        ref = reuse['inputRef']
        ident = identity(reuse)
        old_seq, old = index[reuse['priorActualReadReceiptId']]
        first_seq, first = index[reuse['priorContextReceiptId']]
        second_seq, second = index[reuse['contextReceiptId']]
        assert first_seq < old_seq < second_seq < seq
        assert identity(old) == identity(first) == identity(second) == ident
        assert first['source'] == second['source'] == 'current-read'
        assert first['contractRef'] == second['contractRef'] and first['contractDigest'] == second['contractDigest']
        assert first['roleBundleDigest'] == second['roleBundleDigest']
        assert old['contextReceiptId'] == first['receiptId']
        assert old['source'] == 'input-read' and old['complete'] and old['mode'] == 'full-read'
        assert all(old[k] == reuse[k] for k in ('inputRef', 'inputDigest', 'mime', 'totalBytes'))
        complete_pages = sorted((pos,page) for pos,page in groups[(ident, first['receiptId'], ref)] if pos <= old_seq)
        end = 0
        for pos,page in complete_pages:
            assert first_seq < pos <= old_seq and page['inputDigest'] == reuse['inputDigest']
            assert page['offset'] <= end
            end = max(end,page['offset']+page['bytes'])
        assert end == reuse['totalBytes'] and reuse['deliveredBytes'] == 0
        assert reuse['mode'] == 'verified-same-binding-reuse'

        row,call,native,output = operations.pop(reuse['receiptId'])
        assert tuple(row[x] for x in ('task_id','run_id','turn_id')) == ident[:3]
        assert row['native_key'] == f"{reuse['bindingId']}:{reuse['generation']}:{native['key']}"
        assert (output['ref'], output['digest'], output['priorActualReadReceiptId'], output['deliveredBytes']) == (
            ref, reuse['inputDigest'], old['receiptId'], 0)
        assert 'base64' not in output and 'text' not in output
        exact = conn.execute("""SELECT a.work_run_id,t.native_turn_id,t.status,c.driver_id,b.native_id
             FROM agent_turns t JOIN capability_runs c ON c.run_id=t.run_id AND c.task_id=t.task_id
             JOIN agent_bindings b ON b.binding_id=c.binding_id AND b.task_id=c.task_id
             JOIN bot_admissions a ON a.task_id=t.task_id AND a.turn_id=t.turn_id AND a.state='released'
             WHERE t.turn_id=? AND t.run_id=? AND t.task_id=? AND c.binding_id=? AND c.generation=?
              AND b.native_confirmed_at IS NOT NULL""",
             (reuse['turnId'],reuse['runId'],reuse['taskId'],reuse['bindingId'],reuse['generation'])).fetchall()
        assert len(exact) == 1 and tuple(exact[0])[1:] == (reuse['nativeTurnId'],'completed','codex-app-server',reuse['nativeSessionId'])
        relevant_effects = [(effect_seq, effect) for effect_seq,effect in events if effect_seq > seq
                            and effect.get('contextReceiptId') == second['receiptId'] and effect['source'] == 'before-effect']
        assert len(relevant_effects) == 1
        effect_seq,effect = relevant_effects[0]
        assert identity(effect) == ident and effect['reusedCount'] > 0
        assert effect['contractDigest'] == second['contractDigest']
        result.append({'workRun': exact[0]['work_run_id'], 'identity': dict(zip(identifiers, ident)),
                       'materialType': ref.split(':',1)[0], 'materialDigest': reuse['inputDigest'], 'materialBytes': end,
                       'originalPages': len(complete_pages), 'firstReadReceipt': old['receiptId'], 'secondReuseReceipt': reuse['receiptId'],
                       'contractDigest': first['contractDigest'], 'nativeItem': row['item_id'], 'deliveredBytes': 0,
                       'beforeEffectReceipt': effect['receiptId'], 'action': effect['action'],
                       'beforeEffectWholeReads': effect['fullReadCount'], 'beforeEffectReuseCount': effect['reusedCount'],
                       'receiptOrder': [first_seq,old_seq,second_seq,seq,effect_seq]})
    assert not operations
    denied = []
    for row in conn.execute("""SELECT item_id,native_key,task_id,run_id,turn_id,payload_ref FROM agent_items
            WHERE type='tool_call' AND json_extract(payload_ref,'$.name') LIKE '%/wy_work_reuse_input'
            AND COALESCE(json_type(payload_ref,'$.output.structuredContent'),'null')!='object'"""):
        call = json.loads(row['payload_ref'])
        native = call['nativeReceipt']
        assert native['source'] == 'codex-item' and native['complete'] is True
        failed = json.loads(call['output']['content'][0]['text'])['error']
        assert (failed['code'],failed['message']) == ('INVALID_INPUT','缺同一实际绑定的有效原全文读取回执')
        supplied = call['input']
        original = index.get(supplied['previousReceiptId'])
        if original is None:
            reason = 'no original context receipt with this id'
        else:
            before = original[1]
            if before['source'] != 'input-read' or not before['complete']:
                reason = 'referenced receipt lacks a completed original full read'
            elif (before['taskId'],before['runId'],before['turnId']) != tuple(row[x] for x in ('task_id','run_id','turn_id')):
                reason = 'receipt belongs to another actual task/run/turn'
            elif (before['inputRef'],before['inputDigest']) != (supplied['ref'],supplied['digest']):
                reason = 'receipt belongs to other content'
            else:
                reason = 'original exists but current independent reuse authority rejected'
        denied.append({'nativeItem':row['item_id'], 'nativeKey':row['native_key'],
                       'taskId':row['task_id'],'runId':row['run_id'],'turnId':row['turn_id'],
                       'outcome':failed['code'],'reason':reason,
                       'attemptedOriginalReceipt':supplied['previousReceiptId']})
    assert len(denied) == 39 and not set(x['nativeItem'] for x in denied).intersection(x['nativeItem'] for x in result)
    types = Counter(item['materialType'] for item in result)
    assert types == {'acceptance':16,'artifact':16,'handoff':16,'requirement':16}
    report = {'closedDatabaseSha256':expected, 'successfulActualNativeReuse':len(result), 'materialTypes':dict(types),
              'turns':len({item['identity']['turnId'] for item in result}),
              'actualNativeRejectedReuse':len(denied),'rejectedReasonByPhysicalReceipt':dict(Counter(item['reason'] for item in denied)),
              'exactBeforeEffectReceipts':len({item['beforeEffectReceipt'] for item in result}),
              'coverage':'actual Codex subscription positive, same-turn/full-receipt/digest, 0 delivered bytes, then before-effect',
              'currentBaselineOnly':True,'crossDriverOrACLConclusion':None,'rows':result,'rejected':denied}
assert sha(db) == expected
dest=Path(__file__).resolve().parent / 'verified-closed-native-reuse.json'
with dest.open('x') as stream:
    json.dump(report,stream,ensure_ascii=False,indent=2)
    stream.write('\n')
print(json.dumps({k:v for k,v in report.items() if k not in ('rows','rejected')}))
