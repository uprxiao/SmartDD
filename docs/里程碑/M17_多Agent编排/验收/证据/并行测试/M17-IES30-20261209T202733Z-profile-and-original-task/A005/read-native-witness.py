from contextlib import closing
from hashlib import sha256
from pathlib import Path
import json,sqlite3,sys

root=Path(sys.argv[1]).resolve()
assert root.parent==Path('/private/tmp') and root.name.startswith('willyou-a005-native-')
audit=json.loads((root/'closed-physical-audit.json').read_bytes()); latest=json.loads((root/'result.json').read_bytes())
p=root/'userData/will-qualification.sqlite'
assert not Path(str(p)+'-wal').exists() and sha256(p.read_bytes()).hexdigest()==audit['databaseDigest']
observations=json.loads((root/'relay-observations.json').read_bytes())
with closing(sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
    row,=db.execute('SELECT request_id,state,evidence_json,evidence_digest FROM bot_native_profile_probes').fetchall()
    request_id,status,body,receipt_digest=row
    assert status=='verified' and request_id==latest['proof']['id'] and receipt_digest==latest['proof']['digest']
    proof=json.loads(body)
    assert proof['automatic']['trigger']=='automatic' and proof['manual']['trigger']=='manual' and proof['restoredSession'] and proof['effectBeforeCurrentDenied'] and proof['postEventReads']
    assert proof['driverId']=='claude-sdk' and len(proof['readReceipts'])>=8 and all(proof['originalExits'])
    counts={table:db.execute('SELECT COUNT(*) FROM '+table).fetchone()[0] for table in ('bot_works','bot_plan_revisions','bot_launch_preparations','bot_work_runs','agent_tasks','agent_turns','bot_execution_attempts','agent_delegations')}
    a_turn,=db.execute('SELECT turn_id,task_id,status,native_turn_id FROM agent_turns').fetchall()
    assert a_turn[2]=='failed' and a_turn[3]
    failures=[]
    for payload, in db.execute("SELECT payload FROM agent_events WHERE event_type='item.created' AND json_extract(payload,'$.type')='error'"):
        text=json.loads(payload)['payload'].get('message','')
        if 'Bedrock Runtime' in text and 'ValidationException: Malformed input request' in text:
            failures.append({'source':'original native error item','httpStatus':400,'upstreamService':'Bedrock Runtime','providerKind':'ValidationException','safeMessageClass':'malformed input request','receiptSha256':sha256(payload.encode()).hexdigest()})
    assert len(failures)>=1
    assert counts['bot_plan_revisions']==counts['bot_launch_preparations']==counts['bot_work_runs']==counts['bot_execution_attempts']==0
assert sha256(p.read_bytes()).hexdigest()==audit['databaseDigest']
(root/'verified-profile-evidence.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n')
requests=[{k:v for k,v in row.items() if k in ('sequence','httpStatus','categories','responseBytes','otherBetaFlagCount')} for row in observations if row['stage']=='preparation']
assert len(requests)==4 and all(row['httpStatus']==400 for row in requests)
result={'asarSha256':latest['asarSha256'],'originalProfileRequest':request_id,'profileEvidenceDigest':receipt_digest,'successfulQualification':True,'automatic':proof['automatic'],'manual':proof['manual'],'sameNativeSessionRestored':proof['restoredSession'],'preparationTurn':{'turnId':a_turn[0],'taskId':a_turn[1],'status':a_turn[2],'nativeTurnId':a_turn[3]},'providerRequestsInOnePreparationTurn':requests,'nativeErrorWitnesses':failures,'counts':counts,'closedDatabaseSha256':audit['databaseDigest'],'openCapabilityRuns':audit['openCapabilityRuns'],'hostExit':audit['hostExit']}
(root/'native-witness.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(result,ensure_ascii=False))
