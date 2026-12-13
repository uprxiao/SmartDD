import hashlib
import json
import sqlite3
from contextlib import closing
from pathlib import Path

root = Path('/private/tmp/willyou-r446-four-e49.sTSPrlZv/owned-selection/userData')
db = root/'smartdd.db'
expected = '4f1d85e9ce7bc70912e44ecf9286e7baa080e0370fe5e71c9632c58b42370724'

def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()

assert sha(db) == expected
assert not any(Path(str(db)+ext).exists() for ext in ('-wal','-shm','-journal'))
with closing(sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)) as conn:
    conn.row_factory = sqlite3.Row
    rows = conn.execute("""WITH denied AS (
      SELECT item_id,native_key,task_id,turn_id,run_id,created_at,
             json_extract(payload_ref,'$.input.previousReceiptId') AS requested,
             json_extract(payload_ref,'$.input.ref') AS ref,
             json_extract(payload_ref,'$.input.digest') AS digest
        FROM agent_items WHERE json_extract(payload_ref,'$.name') LIKE '%/wy_work_reuse_input'
         AND json_extract(payload_ref,'$.nativeReceipt.complete')=1
         AND json_extract(json_extract(payload_ref,'$.output.content[0].text'),'$.error.code')='INVALID_INPUT'
         AND json_extract(json_extract(payload_ref,'$.output.content[0].text'),'$.error.message')='缺同一实际绑定的有效原全文读取回执'
    )
    SELECT denied.item_id,denied.native_key,denied.task_id,denied.turn_id,denied.run_id,
           denied.created_at AS operationAt,denied.requested,
           previous.seq AS originalReadSeq,previous.created_at AS originalReadAt,
           original.seq AS originalContextSeq,original.created_at AS originalContextAt,
           json_extract(original.payload,'$.contractDigest') AS originalContract,
           (SELECT rowid FROM agent_events next WHERE next.task_id=denied.task_id
             AND next.event_type='managed_context.receipt' AND next.created_at<=denied.created_at
             AND json_extract(next.payload,'$.runId')=denied.run_id AND json_extract(next.payload,'$.turnId')=denied.turn_id
             AND json_extract(next.payload,'$.source')='current-read' ORDER BY next.seq DESC LIMIT 1) AS latestRow,
           (SELECT json_extract(recent.payload,'$.receiptId') FROM agent_events recent WHERE recent.task_id=denied.task_id
             AND recent.event_type='managed_context.receipt' AND recent.created_at<=denied.created_at
             AND json_extract(recent.payload,'$.runId')=denied.run_id AND json_extract(recent.payload,'$.turnId')=denied.turn_id
             AND json_extract(recent.payload,'$.source')='input-read' AND json_extract(recent.payload,'$.complete')=1
             AND json_extract(recent.payload,'$.inputRef')=denied.ref ORDER BY recent.seq DESC LIMIT 1) AS lastCompleteRead
      FROM denied JOIN agent_events previous ON previous.task_id=denied.task_id AND previous.event_type='managed_context.receipt'
       AND json_extract(previous.payload,'$.receiptId')=denied.requested
      JOIN agent_events original ON original.task_id=denied.task_id AND original.event_type='managed_context.receipt'
       AND json_extract(original.payload,'$.receiptId')=json_extract(previous.payload,'$.contextReceiptId')
      WHERE json_extract(previous.payload,'$.turnId')=denied.turn_id AND json_extract(previous.payload,'$.runId')=denied.run_id
       AND json_extract(previous.payload,'$.inputRef')=denied.ref AND json_extract(previous.payload,'$.inputDigest')=denied.digest
       AND json_extract(previous.payload,'$.mode')='full-read' AND json_extract(previous.payload,'$.complete')=1
      ORDER BY denied.turn_id,denied.created_at,denied.item_id""").fetchall()
    assert len(rows) == 39 and len({row['item_id'] for row in rows}) == 39
    result = []
    for row in rows:
        item = dict(row)
        assert item.pop('lastCompleteRead') == item['requested']
        current = conn.execute('SELECT seq,created_at,payload FROM agent_events WHERE rowid=?',(item.pop('latestRow'),)).fetchone()
        actual = json.loads(current['payload'])
        assert item['originalContextSeq'] < item['originalReadSeq'] < current['seq']
        assert item['originalContextAt'] <= item['originalReadAt'] <= current['created_at'] <= item['operationAt']
        assert len(actual['contractDigest']) == len(item['originalContract']) == 64
        assert actual['contractDigest'] != item['originalContract']
        assert actual['taskId'] == item['task_id'] and actual['runId'] == item['run_id'] and actual['turnId'] == item['turn_id']
        assert item['native_key'].startswith(f"{actual['bindingId']}:{actual['generation']}:")
        item.update(currentContract=actual['contractDigest'],currentContextReceipt=actual['receiptId'],
                    currentContextAt=current['created_at'],currentContextSeq=current['seq'])
        result.append(item)
assert sha(db) == expected
report = {'sourceDatabaseSha256':expected,'rejectedAfterActualContractChanged':len(result),
          'originalWasLatestCompletedFullRead':len(result),'turns':len({r['turn_id'] for r in result}),
          'scope':'actual same native binding, latest original full read, current work contract changed',
          'rows':result}
with (Path(__file__).resolve().parent/'denials-with-contract-change.json').open('x') as stream:
    json.dump(report,stream,ensure_ascii=False,indent=2)
    stream.write('\n')
print({k:v for k,v in report.items() if k!='rows'})
