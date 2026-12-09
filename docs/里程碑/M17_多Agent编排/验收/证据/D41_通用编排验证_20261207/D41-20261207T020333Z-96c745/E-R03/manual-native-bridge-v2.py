"""ER0.3 manual mapping of actual native role results to the frozen fixture engine.

This script does not dispatch any external operation and has no authority to
infer code semantics. The coordinator verifies actual results, artifacts and
scope before projection. The fixture's observation marker is not provider
metadata, and the fixture acceptance is never a second actual native call.
"""
from pathlib import Path
import sys,json,hashlib,shutil
from manager_intake import BASE,ROOT,PROJECT,SRC,DATABASE,FROZEN,check,Engine,digest
from candidate import OBS,body_hash
from native_steps import H,J,W,parsed,artifact,verify,E,prepare,call
from native_book import write,now
BOOK=BASE/'native-bridge-book.json'
PUB=E/'E-R03'
ACTIVE={'accepted','running','unknown','draining'}
def getbook():
    return J(BOOK) if BOOK.exists() else {'revision':'ER0.3-manual-bridge-2','layer':'FIXTURE_PROJECTION_OF_VERIFIED_ACTUAL_NATIVE_RESULTS','engineSha256':FROZEN['engineSha256'],'nativeMappings':{},'events':[]}
def save(b):write(BOOK,b)
def inp(arm):return BASE/'native'/arm/'input'
def config(arm,w):return J(inp(arm)/(w+'-candidate-config.json'))
def plan(arm,w):return J(inp(arm)/(w+'-candidate-plan.json'))
def node(arm,w,item):return next(n for n in plan(arm,w)['items'] if n['itemId']==item)
def snapshot(label):
    check();b=getbook();db=Engine(DATABASE)
    try:views={r[0]:db.view(r[0]) for r in db._rows('SELECT id FROM works ORDER BY id')}
    finally:db.close()
    data={'label':label,'observedAt':now(),'layer':'FIXTURE_PROJECTION_NOT_NATIVE_DISPATCH','candidateSha256':FROZEN['engineSha256'],'nativeMappings':b['nativeMappings'],'events':b['events'],'views':views,
          'limits':['fixture slot/observation and candidate attempt identity are not raw native provider metadata','actual host child/attempt/receipt and actual artifact/gate/test evidence are separately verified','semantic classifications are not inferred by this script']}
    d=PUB/'native-projections';d.mkdir(exist_ok=True)
    path=d/(label+'.json');assert not path.exists();W(path,data)
    W(PUB/'projection-views.json',data)
def unit(arm,w,item,step):
    # Current real manager plan is frozen; only an actually ready effect is eligible.
    check();b=getbook();db=Engine(DATABASE)
    try:
        n=node(arm,w,item);v=db.view(w);cfg=config(arm,w);m=cfg['members'][n['owner']]
        e=next(x for x in db.ready(w) if x['item']==item)
        require_pending=[x for x in b['nativeMappings'].values() if x['workId']==w and x['item']==item and x['status']!='PROJECTED']
        assert not require_pending
        assert not db._busy(cfg['teamId'],m['instanceId'])
        refs=[]
        for dep,cond in n['depends']:
            pn=node(arm,w,dep)
            if pn['kind']=='produce':
                a=v['currentArtifacts'][pn['artifact']]
                refs.append({'item':dep,'condition':cond,'artifact':a['artifact'],'version':a['version'],'sha256':a['sha256']})
            else:refs.append({'item':dep,'condition':cond,'state':v['items'][dep]['state']})
        selected=inp(arm)/'selected-manager-plan.json'
        selected_step=J(selected)['selectedStep'] if selected.exists() else 'PLAN-R03'
        manager=call('E',arm,selected_step);assert manager['state']=='TERMINAL_COMPLETED'
        if selected.exists():
            binding=J(selected);assert manager['hostResultSha256']==binding['actualHostResultSha256'] and H(inp(arm)/binding['acceptedPlanFile'])==binding['acceptedPlanFileSha256']
        data={'workId':w,'itemId':item,'step':step,'owner':n['owner'],'role':m['role'],'kind':n['kind'],'goal':n['title'],'artifactId':n.get('artifact'),'artifactType':n.get('artifactType'),'gate':n.get('gate'),
              'nextArtifactVersion':len(v['allArtifacts'].get(n['artifact'],[]))+1 if n['kind']=='produce' else None,
              'gateRef':e['body']['gateRef'],'predecessors':refs,'planRevision':e['body']['planRevision'],'snapshotRevision':e['body']['snapshotRevision'],
              'scopeRef':e['body']['contract']['sourceRef'],'contractDigest':e['body']['contractDigest'],'candidateEffectId':e['id'],'actualManagerPlanResultSha256':manager['hostResultSha256'],'candidateEngineSha256':FROZEN['engineSha256'],'contract':n['contract'],
              'layer':'actual manager proposal compiled to fixture-ready intent; no real task completed by this packet'}
    finally:db.close()
    return artifact('E',arm,'E-R03/native/'+arm,step+'-work-unit.json',data)
def admit(arm,w,item,step):
    check();b=getbook();d=inp(arm);u=J(d/(step+'-work-unit.json'));q=J(BASE/'native'/arm/'calls'/(step+'-intent.json'));r=q['request'];key=r['requestKey']
    assert q['state']=='PREPARED_NOT_SUBMITTED' and key not in b['nativeMappings']
    assert u['workId']==w and u['itemId']==item
    n=node(arm,w,item);cfg=config(arm,w);member=cfg['members'][n['owner']]
    assert all(H(path)==sha for path,sha in q['inputHashes'].items())
    assert str((d/(step+'-work-unit.json')).resolve()) in q['inputHashes']
    if q['operation']=='delegate':
        assert r['model']==member['targetModel'] and r['profileId']==member['profileId'] and r['profileRevision']==member['profileRevision'] and r['access']==n['contract']['access']
    else:
        from native_steps import calls
        prev=[x for x in calls('E',arm) if x['role']==member['role']][-1]
        assert prev['state']=='TERMINAL_COMPLETED' and r['childTaskId']==prev['childTaskId']
    db=Engine(DATABASE)
    try:
        e=next(x for x in db.ready(w) if x['item']==item)
        assert e['id']==u['candidateEffectId'] and e['body']['contractDigest']==u['contractDigest'] and e['body']['gateRef']==u['gateRef']
        receipt=db.admit(w,e['id'],e['body']['target'],key,e['body']['contractDigest'])
    finally:db.close()
    rec={'arm':arm,'workId':w,'item':item,'step':step,'owner':n['owner'],'role':member['role'],'effectId':e['id'],'candidateAttemptId':receipt['attemptId'],'gateRef':e['body']['gateRef'],'nativeRequestKey':key,'status':'FIXTURE_ADMITTED_NATIVE_OBSERVATION_PENDING','candidateAdmissionIsFixtureOnly':True}
    b['nativeMappings'][key]=rec;save(b);snapshot('admitted-'+arm+'-'+step)
    return rec
def save_text(arm,step,filename,data):
    # The exact body was produced in the native result; the coordinator merely
    # copies those bytes into an immutable evidence handoff. No content changes.
    assert Path(filename).name==filename and isinstance(data['body'],str)
    raw=data['body'].encode('utf-8');assert len(raw)==data['bytes'] and body_hash(data['body'])==data['sha256']
    dest=inp(arm)/filename;public=E/'E-native'/arm/filename
    for p in (dest,public):
        if p.exists():assert p.read_bytes()==raw,p
        else:
            with p.open('xb') as f:f.write(raw)
    return dest
def project(arm,step,*,artifact_path=None,self_tests=None,verdict=None,dimensions=None,case_results=None,proof=None):
    check();c=call('E',arm,step);assert c['state'].startswith('TERMINAL_')
    b=getbook();key=c['requestKey'];m=b['nativeMappings'][key]
    assert m['arm']==arm and m['status']!='PROJECTED'
    w=m['workId'];n=node(arm,w,m['item']);member=config(arm,w)['members'][n['owner']]
    assert c['role']==m['role']==member['role'] and n['owner']==m['owner']
    assert H(ROOT/c['hostResult'])==c['hostResultSha256']
    obs={'source':OBS,'profileId':member['profileId'],'profileRevision':member['profileRevision'],'nativeSession':member['nativeSession'],'model':None,
         'actualChildTaskId':c['childTaskId'],'actualAttemptId':c['attemptId'],'actualResultRevision':c['resultRevision'],'actualHostResultSha256':c['hostResultSha256'],
         'interpretation':'fixture marker for recorded actual result; provider model/effort/session not independently exposed'}
    native='completed' if c['state']=='TERMINAL_COMPLETED' else 'failed'
    p={'kind':'result','attemptId':m['candidateAttemptId'],'observed':obs,'resultRevision':c['resultRevision'],'native':native,'drained':True,'drainMeaning':'host terminal observed; physical native drainage not proven'}
    db=Engine(DATABASE)
    try:
        v=db.view(w)
        if native=='completed':
            if n['kind']=='produce' and artifact_path is not None:
                f=Path(artifact_path);s=f.read_bytes().decode('utf-8');assert H(f)==body_hash(s)
                p['artifact']={'artifact':n['artifact'],'version':len(v['allArtifacts'].get(n['artifact'],[]))+1,'sha256':H(f),'body':s,'selfTests':self_tests or []}
            elif n['kind'] in ('review','test'):
                assert verdict in ('PASS','FAIL','BLOCKED') and proof
                p['gate']={'targetRef':m['gateRef'],'verdict':verdict,'proof':proof}
                if dimensions is not None:p['gate']['dimensions']=dimensions
                if n['kind']=='test':
                    assert case_results is not None
                    p['gate']['cases']=[{'caseId':z['caseId'],'status':z['status'],**({'execution':'fixture-independent-observation','nativeEvidenceRef':proof} if z['status'] in ('PASS','FAIL') else {})} for z in case_results]
            elif n['kind']=='delivery' and proof:p['proof']=proof
        raw=ROOT/c['hostResult'];body=raw.read_bytes().decode('utf-8')
        ev=db.put_evidence(w,'native-'+key,body,{'source':'fixture','targetRef':{'actualChildTaskId':c['childTaskId'],'actualAttemptId':c['attemptId'],'actualResultRevision':c['resultRevision'],'actualHostResultSha256':c['hostResultSha256']},'sha256':body_hash(body),'summaryLength':len(body),'mtimeNs':str(raw.stat().st_mtime_ns)})
        evkey='actual-projection-'+key;db.ingest(w,evkey,p);result=db.consume(w,evkey)
    finally:db.close()
    m.update(status='PROJECTED',actualChildTaskId=c['childTaskId'],actualAttemptId=c['attemptId'],actualResultRevision=c['resultRevision'],actualHostResultSha256=c['hostResultSha256'],actualHostTerminalState=c['state'],projectionDisposition=result['result'],actualEvidenceHash=ev['hash'],actualArtifactPath=str(artifact_path) if artifact_path else None,actualArtifactSha256=p.get('artifact',{}).get('sha256'),actualGateVerdict=verdict)
    b['events'].append({'requestKey':key,'workId':w,'item':n['itemId'],'eventDigest':digest(p),'projectionDisposition':result['result'],'actualHostResultSha256':c['hostResultSha256']})
    save(b);snapshot('settled-'+arm+'-'+step)
    return m
