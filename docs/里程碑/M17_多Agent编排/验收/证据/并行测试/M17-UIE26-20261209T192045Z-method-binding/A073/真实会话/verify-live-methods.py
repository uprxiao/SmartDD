from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import json

root=Path(__file__).resolve().parent
record=json.loads((root/'actual-method-observation.json').read_text())
result=json.loads((root/'result.json').read_text())
assert (root/'host.exit').is_file()
methods={f"method:{m['id']}:{m['packageDigest']}:{f['name']}":f['sha256'] for m in record['methods'] for f in m['required']}
assert len(methods)==4
assert {m['slug'] for m in record['methods']}=={'code-review','principle-prove-it-works'}
reads=defaultdict(dict)
for value in record['methodReads']:
    assert value['digest']==methods[value['ref']]
    phase=reads[value['phase']]
    old=phase.get(value['ref'])
    if old:
        assert old['taskId']==value['taskId'] and old['generation']==value['generation']
    phase[value['ref']]=value
original=record.get('originalNative'); current=record.get('liveNegative'); restored=record.get('restoredNative')
assert original is not None and current is not None
assert original['sessionId']==current['originalNativeSessionId']
assert original['projection']['binding_id']==original['afterClose']['binding_id']
assert original['projection']['generation']==original['generation']
assert original['afterClose']['ended_at'] is not None and original['afterClose']['state']=='stopped'
assert current['generation']>original['generation']
assert current['oldReceiptRejected'] and current['visibleWithoutReadDenied']
assert set(reads['preparation'])==set(methods)==set(reads['work-execution'])
for ref in methods:
    a=reads['preparation'][ref]; b=reads['work-execution'][ref]
    assert a['taskId']==b['taskId'] and a['receiptId']!=b['receiptId']
    assert a['generation']==original['generation'] and b['generation']==current['generation']
    assert a['runId']==original['runId'] and b['runId']==current['newRunId']
if restored is not None:
    new_projection=restored['projection']
    assert restored['sessionId']==original['sessionId']
    assert new_projection['run_id']==current['newRunId']
    assert new_projection['binding_id']==original['projection']['binding_id']
    assert new_projection['capability_session_id']!=original['projection']['capability_session_id']
    assert new_projection['generation']==current['generation']
summary={'original':original,'observedCurrent':current,'restored':restored,'sameExactFourFiles':methods,'receipts':reads,
         'qualification':result['current']['state'],'fixtureExit':int((root/'host.exit').read_text()),
         'genuineDelivery':result.get('work',{}).get('actualDeliveryState'),'failure':result.get('setupFailure')}
(root/'independent-live-methods.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:summary[k] for k in ('qualification','fixtureExit','genuineDelivery','failure')},ensure_ascii=False))
