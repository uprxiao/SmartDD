"""Register separately confirmed complete plan blocks from a truncated native
result. No missing original characters are reconstructed. The subsequent
native receipt is distinct evidence with its own complete reading list.
"""
from pathlib import Path
import sys,json,hashlib
from manager_intake import BASE,ROOT,PROJECT,SRC,DATABASE,FROZEN,check,Engine,digest,compile_plan,artifact,verify,J,H
from native_steps import call,parsed,E
def sha_canonical(value):
    return hashlib.sha256(json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode('utf-8')).hexdigest()
def register():
    check();arm='software';step='PLAN-FIX1-RECEIPT-R03';source_step='PLAN-FIX1-R03'
    c,receipt=parsed('E',arm,step,['CONFIRM_EXPOSED_PLAN']);d=BASE/'native/software/input'
    source=call('E',arm,source_step);first=call('E',arm,'PLAN-R03')
    assert source['state']==first['state']=='TERMINAL_COMPLETED'
    assert source['resultRevision']==2 and first['resultRevision']==1 and c['resultRevision']==3
    assert first['childTaskId']==source['childTaskId']==c['childTaskId']
    exfile=d/'PLAN-FIX1-R03-extracted-blocks.json';ex=J(exfile)
    raw=J(ROOT/source['hostResult'])['summary']
    assert H(ROOT/source['hostResult'])==source['hostResultSha256']==ex['actualHostResultSha256']
    assert hashlib.sha256(raw.encode()).hexdigest()==ex['rawSummarySha256']
    for k,bounds in ex['extractionBounds'].items():
        text=raw[bounds['startChar']:bounds['endChar']]
        assert hashlib.sha256(text.encode()).hexdigest()==bounds['rawSliceSha256']
        assert json.loads(text)==ex['extractedOriginalBlocks'][k]
    a=ex['extractedOriginalBlocks']
    assert len(receipt['actualReading'])==17 and receipt['sourceStep']==source_step
    assert receipt['sourceHostResultSha256']==source['hostResultSha256']
    assert receipt['extractedBlockFileSha256']==H(exfile)
    assert receipt['plansCanonicalSha256']==sha_canonical(a['plans'])
    assert receipt['technicalContractCanonicalSha256']==sha_canonical(a['technicalContract'])
    assert receipt['targetCorrections']==11 and receipt['onlyApprovedCorrections'] is True
    orig=J(d/'PLAN-R03-actual-rejected.json');rejection=J(d/'PLAN-R03-rejection-evidence.json')
    expected={(w['workId'],z['gateNodeId']):(z['reportedArtifact'],z['expectedTargetArtifact']) for w in rejection['compilerErrors'] for z in w['targetMismatches']}
    changes={}
    assert a['technicalContract']==orig['technicalContract'] and len(a['plans'])==len(orig['plans'])==3
    for old,new in zip(orig['plans'],a['plans']):
        assert {k:v for k,v in old.items() if k!='items'}=={k:v for k,v in new.items() if k!='items'} and len(old['items'])==len(new['items'])
        for x,y in zip(old['items'],new['items']):
            assert {k:v for k,v in x.items() if k!='artifact'}=={k:v for k,v in y.items() if k!='artifact'}
            if x['artifact']!=y['artifact']:changes[(old['workId'],x['id'])]=(x['artifact'],y['artifact'])
    assert changes==expected and len(changes)==11
    frozen=J(BASE/'native/software/material-freeze.json');assert all(H(d/n)==v for n,v in frozen['inputs'].items())
    team=J(d/'team-config.json');works=J(d/'work-contracts.json')['works'];result=[]
    for w in works:
        pp=next(z for z in a['plans'] if z['workId']==w['workId'])
        cfg,cp=compile_plan(team,w,pp);result.append((w,cfg,cp))
    current={'status':'PLAN_READY_CONFIRMED_FROM_EXPOSED_ACTUAL_BLOCKS',
             'layer':'COMPOSITE_EVIDENCE_NOT_RECONSTRUCTED_ORIGINAL_SUMMARY',
             'planBlockSource':{'step':source_step,'hostResultSha256':source['hostResultSha256'],'resultRevision':source['resultRevision'],
                                'originalTruncated':True,'extractedBlockFileSha256':H(exfile),'extractionBounds':ex['extractionBounds']},
             'readingReceiptSource':{'step':step,'hostResultSha256':c['hostResultSha256'],'resultRevision':c['resultRevision'],'actualReading':receipt['actualReading']},
             **a}
    artifact('E',arm,'E-R03/native/software','PLAN-FIX1-RECEIPT-R03-current.json',receipt)
    artifact('E',arm,'E-R03/native/software','PLAN-R03-current.json',current)
    db=Engine(DATABASE)
    try:
        for target in J(BASE/'targets-r03.json')['targets']:db.set_profile(target)
        for w,cfg,cp in result:
            wid=w['workId'];db.register_config(cfg)
            if db._row('SELECT 1 FROM works WHERE id=?',wid):
                before=db._get(wid);assert before['config']==cfg and before['plan']==cp
            else:db.open_work(wid,cfg,cp)
            artifact('E',arm,'E-R03/native/software',wid+'-candidate-config.json',cfg)
            artifact('E',arm,'E-R03/native/software',wid+'-candidate-plan.json',cp)
    finally:db.close()
    binding={'selectedStep':step,'childTaskId':c['childTaskId'],'attemptId':c['attemptId'],'resultRevision':c['resultRevision'],
             'actualHostResultSha256':c['hostResultSha256'],'planBlockSourceStep':source_step,
             'planBlockSourceHostResultSha256':source['hostResultSha256'],'planBlockSourceResultRevision':source['resultRevision'],
             'acceptedPlanFile':'PLAN-R03-current.json','acceptedPlanFileSha256':H(d/'PLAN-R03-current.json'),'actualPlanBlockAndReceiptSeparate':True}
    artifact('E',arm,'E-R03/native/software','selected-manager-plan.json',binding)
    verify('E',arm,step,c,{'actualManagerPlanValidated':True,'initialCorrectionsVerified':11,'actualPlanSourceTruncationPreserved':True,
                         'completeReadingReceiptSeparate':True,'actualPlanBlockSourceSha256':source['hostResultSha256'],'sameFrozenCandidateSha256':FROZEN['engineSha256'],
                         'candidatePlans':[{'workId':w['workId'],'planDigest':digest(cp),'configDigest':digest(cfg),'nodeCount':len(cp['items'])} for w,cfg,cp in result],
                         'actualManagerOnlyPlanned':True,'actualModelEffortUnverified':True})
    from native_batch import snap
    snap('registered-software-confirmed-plan')
    print(json.dumps({'registeredWorks':[w['workId'] for w,_,_ in result],'exactCorrections':11,'readReceiptCount':17},ensure_ascii=False))
if __name__=='__main__':register()
