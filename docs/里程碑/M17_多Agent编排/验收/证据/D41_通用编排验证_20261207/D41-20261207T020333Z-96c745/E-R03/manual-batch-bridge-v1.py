"""Manual grouping bridge for ER0.3. One real native call can carry several
separately ready work units of the same member. Candidate admissions are
logical fixture intents, projected serially; they are NEVER additional real
host calls. The frozen candidate is not modified and this bridge does not
dispatch or interpret unverified professional results.
"""
from pathlib import Path
import json
from native_bridge import BASE,ROOT,PUB,FROZEN,Engine,DATABASE,check,inp,config,plan,node,unit,H,J,W,artifact,verify,call,getbook,body_hash,digest,OBS
from native_book import write,now
from native_steps import calls
BOOK=BASE/'native-batch-book.json'
def book():
    return J(BOOK) if BOOK.exists() else {'revision':'ER03-manual-batch-v1','layer':'ONE_NATIVE_CALL_MULTIPLE_SEPARATE_FIXTURE_INTENTS','engineSha256':FROZEN['engineSha256'],'batches':{}}
def save(b):write(BOOK,b)
def snap(label):
    b=book();db=Engine(DATABASE)
    try:v={r[0]:db.view(r[0]) for r in db._rows('SELECT id FROM works ORDER BY id')}
    finally:db.close()
    o={'label':label,'observedAt':now(),'layer':'FIXTURE_PROJECTION_OF_VERIFIED_NATIVE_RESULTS','engineSha256':FROZEN['engineSha256'],
       'singleMappings':getbook()['nativeMappings'],'batchMappings':b['batches'],'views':v,
       'limits':['one actual call receipt can map to multiple logical fixture attempts with distinct current evidence',
                 'the bridge verifies ready intent identity and maps independently checked outcomes; no automatic dispatch, no semantic source classifier',
                 'actual model/effort/session not independently exposed']}
    d=PUB/'native-projections';d.mkdir(exist_ok=True);f=d/(label+'.json');assert not f.exists();W(f,o);W(PUB/'projection-views.json',o)
def prepare_units(arm,step,work_items):
    check();assert len(work_items)>0 and len(set(work_items))==len(work_items)
    entries=[];b=book()
    reserved={(z['workId'],z['itemId']) for q in b['batches'].values() for z in q['entries'] if z['state']!='PROJECTED'}
    assert not (set(work_items)&reserved)
    for w,i in work_items:
        path=unit(arm,w,i,step+'-'+i)
        u=J(path);m=config(arm,w)['members'][u['owner']]
        entries.append({'workId':w,'itemId':i,'unitFile':path.name,'unitSha256':H(path),'effectId':u['candidateEffectId'],
                        'contractDigest':u['contractDigest'],'gateRef':u['gateRef'],'owner':u['owner'],'role':u['role'],
                        'snapshotRevision':u['snapshotRevision'],'nextArtifactVersion':u['nextArtifactVersion'],'access':u['contract']['access'],
                        'target':{k:m[k] for k in ('instanceId','profileId','profileRevision','targetModel','nativeSession')}})
    assert len({e['owner'] for e in entries})==len({e['role'] for e in entries})==1
    assert len({digest(e['target']) for e in entries})==1
    owner=entries[0]['owner'];role=entries[0]['role']
    data={'arm':arm,'step':step,'owner':owner,'role':role,'access':'write' if any(e['access']=='write' for e in entries) else 'read',
          'entries':entries,'meaning':'Each work unit was independently ready before this one actual role request. Separate output, current version and verdict per work; no combined gate, no extra authorization.'}
    a=artifact('E',arm,'E-R03/native/'+arm,step+'-batch-units.json',data)
    return a,[e['unitFile'] for e in entries]
def admit(arm,step):
    check();b=book();d=inp(arm);batch=J(d/(step+'-batch-units.json'))
    q=J(BASE/'native'/arm/'calls'/(step+'-intent.json'));r=q['request'];actualkey=r['requestKey'];assert q['state']=='PREPARED_NOT_SUBMITTED' and actualkey not in b['batches']
    assert str((d/(step+'-batch-units.json')).resolve()) in q['inputHashes']
    assert all(H(p)==v for p,v in q['inputHashes'].items())
    for e in batch['entries']:
        path=d/e['unitFile'];assert H(path)==e['unitSha256'] and str(path.resolve()) in q['inputHashes']
    target=batch['entries'][0]['target']
    if q['operation']=='delegate':
        assert r['profileId']==target['profileId'] and r['profileRevision']==target['profileRevision'] and r['model']==target['targetModel'] and r['access']==batch['access']
    else:
        prev=[x for x in calls('E',arm) if x['role']==batch['role']][-1]
        assert prev['state']=='TERMINAL_COMPLETED' and r['childTaskId']==prev['childTaskId']
    db=Engine(DATABASE)
    try:
        for e in batch['entries']:
            ready=next(x for x in db.ready(e['workId']) if x['item']==e['itemId'])
            assert ready['id']==e['effectId'] and ready['body']['contractDigest']==e['contractDigest'] and ready['body']['gateRef']==e['gateRef'] and ready['body']['target']==e['target']
            assert not db._busy(config(arm,e['workId'])['teamId'],e['owner'])
            e.update(state='LOGICAL_INTENT_CHECKED_NOT_ADMITTED',candidateKey=actualkey+':'+e['workId']+':'+e['itemId'])
        # Keep the shared member busy in the fixture while the real single call
        # is outstanding. Other prepared independent intents remain reserved in
        # this batch and will be admitted/projected after the preceding result.
        e=batch['entries'][0]
        rec=db.admit(e['workId'],e['effectId'],e['target'],e['candidateKey'],e['contractDigest'])
        e.update(state='FIXTURE_ADMITTED_NATIVE_OBSERVATION_PENDING',candidateAttemptId=rec['attemptId'])
    finally:db.close()
    batch.update(nativeRequestKey=actualkey,actualCallCountWhenHostAccepted=1,status='NATIVE_OBSERVATION_PENDING')
    b['batches'][actualkey]=batch;save(b);snap('admitted-batch-'+arm+'-'+step)
    return batch
def project(arm,step,outcomes):
    """Outcomes are coordinator-verified actual subresults, keyed by item ID.
    Evidence bytes are copied separately; never construct a successful outcome
    from current ready state or a synthetic fixture.
    """
    check();c=call('E',arm,step);assert c['state'].startswith('TERMINAL_')
    b=book();key=c['requestKey'];batch=b['batches'][key]
    assert batch['arm']==arm and batch['role']==c['role']
    assert H(ROOT/c['hostResult'])==c['hostResultSha256']
    assert set(outcomes)=={e['itemId'] for e in batch['entries']},'every actual unit needs an independently adjudicated outcome'
    raw=ROOT/c['hostResult'];rawbody=raw.read_bytes().decode('utf-8')
    for e in batch['entries']:
        if e['state']=='PROJECTED':continue
        w=e['workId'];i=e['itemId'];out=outcomes[i];n=node(arm,w,i);m=config(arm,w)['members'][n['owner']]
        assert n['owner']==batch['owner'] and isinstance(out,dict)
        db=Engine(DATABASE)
        try:
            rec=db.admit(w,e['effectId'],e['target'],e['candidateKey'],e['contractDigest'])
            if e.get('candidateAttemptId'):assert e['candidateAttemptId']==rec['attemptId']
            e['candidateAttemptId']=rec['attemptId']
            obs={'source':OBS,'profileId':m['profileId'],'profileRevision':m['profileRevision'],'nativeSession':m['nativeSession'],'model':None,
                 'actualChildTaskId':c['childTaskId'],'actualAttemptId':c['attemptId'],'actualResultRevision':c['resultRevision'],'actualHostResultSha256':c['hostResultSha256'],
                 'actualSubresultItem':i,'interpretation':'separate fixture logical intent mapped to one native role call; session/model/effort not independently exposed'}
            native='completed' if c['state']=='TERMINAL_COMPLETED' else 'failed'
            p={'kind':'result','attemptId':rec['attemptId'],'observed':obs,'resultRevision':c['resultRevision'],'native':native,'drained':True,
               'drainMeaning':'host terminal observed; no physical drainage proof'}
            if native=='completed':
                if out.get('missingOrInvalid'):
                    # Do not invent an independent Gate verdict. Map the
                    # unavailable business output to a blocked fixture attempt;
                    # actual host completed state remains in the mapping.
                    p.update(native='failed',projectionReason='missing or invalid verified actual subresult: '+out['missingOrInvalid'])
                elif n['kind']=='produce':
                    f=Path(out['artifactPath']);body=f.read_bytes().decode('utf-8');assert H(f)==out['sha256']==body_hash(body)
                    p['artifact']={'artifact':n['artifact'],'version':e['nextArtifactVersion'],'sha256':H(f),'body':body,'selfTests':out.get('selfTests',[])}
                elif n['kind'] in ('review','test'):
                    assert out['verdict'] in ('PASS','FAIL','BLOCKED') and out['proof'] and out['targetRef']==e['gateRef']
                    p['gate']={'targetRef':e['gateRef'],'verdict':out['verdict'],'proof':out['proof']}
                    if 'dimensions' in out:p['gate']['dimensions']=out['dimensions']
                    if n['kind']=='test':
                        p['gate']['cases']=[{'caseId':z['caseId'],'status':z['status'],**({'execution':'fixture-independent-observation','nativeEvidenceRef':out['proof']} if z['status'] in ('PASS','FAIL') else {})} for z in out['cases']]
                elif n['kind']=='delivery':
                    assert out['proof'];p['proof']=out['proof']
            ev=db.put_evidence(w,'native-'+e['candidateKey'],rawbody,{'source':'fixture','targetRef':{'actualChildTaskId':c['childTaskId'],'actualAttemptId':c['attemptId'],'resultRevision':c['resultRevision'],'actualHostResultSha256':c['hostResultSha256'],'subresultItem':i},'sha256':body_hash(rawbody),'summaryLength':len(rawbody),'mtimeNs':str(raw.stat().st_mtime_ns)})
            evkey='actual-projection-'+e['candidateKey'];db.ingest(w,evkey,p);result=db.consume(w,evkey)
        finally:db.close()
        e.update(state='PROJECTED',actualHostResultSha256=c['hostResultSha256'],actualChildTaskId=c['childTaskId'],actualAttemptId=c['attemptId'],
                 actualResultRevision=c['resultRevision'],actualHostTerminalState=c['state'],projectionDisposition=result['result'],
                 actualEvidenceHash=ev['hash'],eventDigest=digest(p),actualArtifactSha256=p.get('artifact',{}).get('sha256'),
                 actualArtifactPath=out.get('artifactPath'),actualGateVerdict=out.get('verdict'),missingOrInvalid=out.get('missingOrInvalid'))
        save(b)
    batch.update(status='PROJECTED',actualSubresultCount=len(outcomes),actualChildTaskId=c['childTaskId'],actualAttemptId=c['attemptId'],actualResultRevision=c['resultRevision'],actualHostResultSha256=c['hostResultSha256'])
    save(b);snap('settled-batch-'+arm+'-'+step);return batch
