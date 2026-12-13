import collections
import datetime
import hashlib
import json
import sqlite3
from contextlib import closing
from pathlib import Path

root = Path(__file__).resolve().parent
proof = root/'proof'
db = root/'owned-selection/userData/smartdd.db'
load = lambda path: json.loads(path.read_bytes())

def sha(path):
    with path.open('rb') as source:
        return hashlib.file_digest(source,'sha256').hexdigest()

def instant(value):
    return round(datetime.datetime.fromisoformat(value).timestamp()*1000)

owner = load(proof/'owned-app-result.json')
assert owner.get('finishedAt') and owner['cleanup']['exit']['code']==0 and not owner.get('closeFailure')
assert owner['cleanup']['exit']['pid']==owner['owned']['identity']['pid']
assert all(x=='ECONNREFUSED' for x in owner['cleanup']['ports'].values())
assert owner['owned']['dataIdentity']=={'device':db.stat().st_dev,'inode':db.stat().st_ino}
assert not any(Path(str(db)+ext).exists() for ext in ('-wal','-shm','-journal'))
digest=sha(db)
pair = next(step['data'] for step in owner['steps'] if step['name']=='A108-material-pair-original-works-verified')
with closing(sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)) as conn:
    conn.row_factory = sqlite3.Row
    assert conn.execute('PRAGMA quick_check').fetchone()[0]=='ok'
    assert not list(conn.execute('PRAGMA foreign_key_check'))
    all_runs = {row[0] for row in conn.execute('SELECT id FROM bot_work_runs')}
    assert all_runs=={pair[arm]['run'] for arm in ('AA','BB')}
    reports = {}
    for arm in ('AA','BB'):
        source=pair[arm]; run=source['run']
        assert source['qualityPassed']==3 and source['independentDimensionsPassed']==2 and source['delivered']
        begin,end,state = conn.execute('SELECT created_at,ended_at,state FROM bot_work_runs WHERE id=?',(run,)).fetchone()
        assert state=='delivered' and end>begin
        rows = conn.execute("""SELECT a.created_at AS queued, a.claimed_at AS claimed, a.released_at AS released,
          t.started_at,t.ended_at,t.status,t.native_turn_id, n.node_key,n.reason,b.usage_json
          FROM bot_admissions a JOIN agent_turns t ON t.task_id=a.task_id AND t.turn_id=a.turn_id
          LEFT JOIN bot_execution_attempts n ON n.id=a.attempt_id AND n.work_run_id=a.work_run_id
          LEFT JOIN bot_budget_operations b ON b.id=a.budget_operation_id AND b.turn_id=t.turn_id
          WHERE a.work_run_id=? AND a.state='released' ORDER BY a.sequence""",(run,)).fetchall()
        assert len(rows)>=4
        intervals=[]; tokensKnown=[]; moneyKnown=[]; missingUsage=0; natural=[]
        for row in rows:
            assert row['status']=='completed' and row['native_turn_id'] and row['usage_json']
            nativeStart,nativeEnd=instant(row['started_at']),instant(row['ended_at'])
            assert row['queued']<=row['claimed']<=nativeStart<=nativeEnd<=row['released']
            role='coordination-native' if row['node_key'] is None else (
                'independent-review-native' if row['node_key']=='independent-review' else 'author-rework-native' if row['reason']=='business-rework' else 'author-native')
            for stage,left,right in [('queue',row['queued'],row['claimed']),('dispatch',row['claimed'],nativeStart),
                                     (role,nativeStart,nativeEnd),('release',nativeEnd,row['released'])]:
                clipped=(max(left,begin),min(right,end))
                if clipped[0]<clipped[1]:
                    intervals.append((stage,*clipped))
            usage=json.loads(row['usage_json'])
            if usage.get('tokens') is None: missingUsage+=1
            else: tokensKnown.append(usage['tokens'])
            if usage.get('chargedMicros') is not None: moneyKnown.append([usage.get('currency'),usage['chargedMicros']])
        all_points=sorted({begin,end,*(point for _,left,right in intervals for point in (left,right))})
        buckets=collections.Counter(); overlap=0
        for left,right in zip(all_points,all_points[1:]):
            active=[stage for stage,start,stop in intervals if start<right and stop>left]
            buckets['+'.join(sorted(set(active))) if active else 'unattributed']+=right-left
            if len(active)>1: overlap+=right-left
        assert sum(buckets.values())==end-begin
        artifacts=conn.execute("""SELECT count(*) FROM bot_work_events
          WHERE work_run_id=? AND kind='work-delivery-verified' AND authority='host'""",(run,)).fetchone()[0]
        assert artifacts==1
        nativeReuse=None
        if arm=='BB':
            exact=load(proof/'raw-control-BB.json')['source']
            native=conn.execute('''SELECT item_id,native_key,payload_ref FROM agent_items WHERE
                task_id=? AND run_id=? AND turn_id=? AND type='tool_call'
                AND json_extract(payload_ref,'$.name') LIKE '%/wy_work_reuse_input'
                AND json_extract(payload_ref,'$.output.structuredContent.receiptId')=?''',
                (exact['taskId'],exact['runId'],exact['turnId'],source['material']['secondReuse'])).fetchall()
            assert len(native)==1
            call=json.loads(native[0]['payload_ref'])
            output=call['output']['structuredContent']
            receipt=call['nativeReceipt']
            assert receipt['complete'] and receipt['source']=='codex-item'
            assert native[0]['native_key']==f"{exact['bindingId']}:{exact['generation']}:{receipt['key']}"
            assert output['priorActualReadReceiptId']==call['input']['previousReceiptId']==source['material']['firstRead']
            assert output['deliveredBytes']==0 and 'text' not in output and 'base64' not in output
            nativeReuse={'nativeItemId':native[0]['item_id'],'nativeOriginalKey':receipt['key'],'deliveredBytes':0}
        compaction = [e for row in source['native'] for e in row['naturalCompaction']]
        reports[arm]={**source,'wallMs':end-begin,'disjointStageBucketsMs':dict(buckets),'overlappingIntervalsMs':overlap,
                      'actualNativeTurns':len(rows),'tokenReceiptsKnown':tokensKnown,'tokenReceiptsUnknown':missingUsage,
                      'actualChargeReceipts':moneyKnown,'providerOnlyLatency':'unknown','humanDecisionDuration':'unknown',
                      'nativeDiscontinuityObserved':compaction,'confirmedOriginalReuseOperation':nativeReuse}
assert sha(db)==digest
assert reports['AA']['material']['repeatDeliveredBytes']==reports['AA']['material']['materialBytes']>0
assert reports['BB']['material']['repeatDeliveredBytes']==0
assert reports['AA']['material']['materialBytes']==reports['BB']['material']['materialBytes']
report={'closedDatabaseSha256':digest,'cases':reports,'comparison':'one frozen matched, fixed-capacity material-supply pair',
        'separateCapacityExperimentCompleted':False,'scope':'Original native/host event boundaries; provider-only time unknown.'}
with (proof/'closed-material-pair-measurement.json').open('x') as sink:
    json.dump(report,sink,ensure_ascii=False,indent=2)
    sink.write('\n')
print(json.dumps({arm:{'wallMs':item['wallMs'],'material':item['material'],
                       'nativeDiscontinuities':len(item['nativeDiscontinuityObserved'])} for arm,item in reports.items()}))
