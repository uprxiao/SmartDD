from contextlib import closing
from hashlib import sha256
from pathlib import Path
import json, sqlite3, subprocess, sys

root=Path(__file__).resolve().parent
assert root.parent==Path('/private/tmp') and root.name.startswith('willyou-a005-native-')
package=Path('/private/tmp/willyou-a005-effort-compat.wxpayCGf')
verify=json.loads((package/'package-verification.json').read_text())
helper=Path(verify['appPath'])/'Contents/Resources/native/willyou-process-identity'
audit=json.loads((root/'closed-physical-audit.json').read_bytes())
latest=json.loads((root/'result.json').read_bytes())
p=root/'userData/will-qualification.sqlite'
sha=lambda b:sha256(b).hexdigest()
assert latest['asarSha256']==verify['asarSha256'] and latest['hostContract']==verify['mainSha256']
assert not Path(str(p)+'-wal').exists() and not Path(str(p)+'-shm').exists()
assert sha(p.read_bytes())==audit['databaseDigest']
observations=json.loads((root/'relay-observations.json').read_bytes())
with closing(sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
    (request,status,body,receipt_digest),=db.execute(
        'SELECT request_id,state,evidence_json,evidence_digest FROM bot_native_profile_probes')
    assert status=='verified' and request==latest['proof']['id'] and receipt_digest==latest['proof']['digest']
    proof=json.loads(body)
    assert proof['automatic']['trigger']=='automatic' and proof['manual']['trigger']=='manual'
    assert proof['restoredSession'] and proof['effectBeforeCurrentDenied'] and all(proof['originalExits'])
    tables=('bot_works','bot_plan_revisions','bot_launch_preparations','bot_work_runs','agent_tasks',
            'agent_turns','bot_execution_attempts','agent_delegations')
    counts={t:db.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0] for t in tables}
    assert counts==dict(zip(tables,(1,0,0,0,1,1,0,0),strict=True))
    (turn,task,turn_status,native_turn),=db.execute('SELECT turn_id,task_id,status,native_turn_id FROM agent_turns')
    assert turn_status=='failed' and native_turn
    selected=[]
    for payload, in db.execute("SELECT payload FROM agent_events WHERE event_type='item.created' AND json_extract(payload,'$.type')='error'"):
        text=json.loads(payload)['payload'].get('message','')
        if 'Bedrock Runtime' in text and 'ValidationException: Malformed input request' in text:
            selected.append({'provider':'Bedrock Runtime','errorClass':'ValidationException · malformed input',
                             'itemDigest':sha(payload.encode())})
    assert selected
    known_processes=db.execute('SELECT pid,kind,state,ended_at FROM capability_run_processes WHERE pid IS NOT NULL').fetchall()
    assert known_processes and all(row[2]=='exited' and row[3] for row in known_processes)
    checks=[]
    for pid,kind,state,_ in known_processes:
        observed=json.loads(subprocess.check_output([helper,str(pid)],text=True,timeout=8))
        assert observed['state']=='stopped'
        checks.append({'pid':pid,'kind':kind,'storedState':state,'actualState':observed['state']})
assert sha(p.read_bytes())==audit['databaseDigest']
prep=[r for r in observations if r['stage']=='preparation']
assert [r['httpStatus'] for r in prep]==[400,400,400]
profile_rows=[r for r in observations if r['stage']=='native qualification']
witness={'asarSha256':verify['asarSha256'],'hostContract':verify['mainSha256'],'verifiedProfile':request,'proofDigest':receipt_digest,
    'qualificationResponses':[r.get('httpStatus') for r in profile_rows],
    'automatic':proof['automatic'],'manual':proof['manual'],'sameNativeSessionRestored':proof['restoredSession'],
    'preparationActual':{'taskId':task,'turnId':turn,'nativeTurnId':native_turn,'status':turn_status,
                         'providerResponses':prep,'originalErrorReceipts':selected},
    'counts':counts,'processChecks':checks,'sqliteUnchangedAfterRead':True}
(root/'current-work-witness.json').write_text(json.dumps(witness,ensure_ascii=False,indent=2)+'\n')
(root/'verified-profile-evidence.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'counts':counts,'qualificationResponses':len(profile_rows),'preparationStatuses':[r['httpStatus'] for r in prep],
                  'closedProcesses':checks,'actualPreparation':turn_status}))
