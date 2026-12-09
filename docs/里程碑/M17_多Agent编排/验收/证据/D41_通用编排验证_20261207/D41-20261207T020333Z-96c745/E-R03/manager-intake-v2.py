"""Consume already settled native manager plan; no host call. Manual semantic
scope/quality review of the actual response is still required before calling.
Research projection only, not a native execution adapter."""
from pathlib import Path
from copy import deepcopy
import sys,json,hashlib
BASE=Path(__file__).resolve().parent;ROOT=BASE.parent;PROJECT=ROOT.parents[2]
SRC=PROJECT/'docs/里程碑/M17_多Agent编排/技研/实验/D41/E-R03'
sys.path.insert(0,str(ROOT));from native_steps import J,H,W,parsed,artifact,verify,E
sys.path.insert(0,str(SRC));from candidate import Engine,digest
from compile_plan import compile_plan
FROZEN=J(BASE/'freeze.json');DATABASE=BASE/'same-kernel.sqlite'
def check():
    assert all(H(SRC/n)==v for n,v in FROZEN['sourceSha256'].items())
    assert H(SRC/'candidate.py')==FROZEN['engineSha256']
def register(arm,step='PLAN-R03'):
    assert arm in ('software','content');check()
    c,a=parsed('E',arm,step,['PLAN_READY']);d=BASE/'native'/arm/'input'
    original=J(BASE/'native'/arm/'material-freeze.json');assert all(H(d/n)==v for n,v in original['inputs'].items())
    team=J(d/'team-config.json');contracts=J(d/'work-contracts.json')['works'];plans=a['plans']
    assert isinstance(plans,list) and len(plans)==len(contracts)
    assert {p['workId'] for p in plans}=={w['workId'] for w in contracts}
    if arm=='software':
        assert isinstance(a['technicalContract'],dict) and 'todo_sample.py' in json.dumps(a['technicalContract'],ensure_ascii=False)
    else:assert a.get('technicalContract') is None
    result=[]
    # Validate all plans before registering any; never use a synthetic plan as an actual manager result.
    for w in contracts:
        p=next(x for x in plans if x['workId']==w['workId']);cfg,cp=compile_plan(team,w,p)
        result.append((w,p,cfg,cp))
    artifact('E',arm,'E-R03/native/'+arm,'PLAN-R03-current.json',a)
    db=Engine(DATABASE)
    try:
        for target in J(BASE/'targets-r03.json')['targets']:db.set_profile(target)
        for w,p,cfg,cp in result:
            wid=w['workId'];db.register_config(cfg)
            if db._row('SELECT 1 FROM works WHERE id=?',wid):
                before=db._get(wid);assert before['config']==cfg and before['plan']==cp
            else:db.open_work(wid,cfg,cp)
            artifact('E',arm,'E-R03/native/'+arm,wid+'-candidate-config.json',cfg)
            artifact('E',arm,'E-R03/native/'+arm,wid+'-candidate-plan.json',cp)
        allviews={r[0]:db.view(r[0]) for r in db._rows('SELECT id FROM works ORDER BY id')}
        path=E/'E-R03'/'projection-views.json';W(path,{'layer':'FIXTURE_PROJECTION_OF_ACTUAL_PLAN','candidateSha256':FROZEN['engineSha256'],'views':allviews})
    finally:db.close()
    verify('E',arm,step,c,{'actualManagerPlanValidated':True,'workIds':[w['workId'] for w,_,_,_ in result],
        'sameFrozenCandidateSha256':FROZEN['engineSha256'],'candidatePlans':[{'workId':w['workId'],'planDigest':digest(cp),'configDigest':digest(cfg),'nodeCount':len(cp['items'])} for w,_,cfg,cp in result],
        'actualManagerOnlyPlanned':True,'actualModelEffortUnverified':True})
    artifact('E',arm,'E-R03/native/'+arm,'selected-manager-plan.json',{'selectedStep':step,'childTaskId':c['childTaskId'],'attemptId':c['attemptId'],'resultRevision':c['resultRevision'],'actualHostResultSha256':c['hostResultSha256'],'acceptedPlanFile':'PLAN-R03-current.json','acceptedPlanFileSha256':H(d/'PLAN-R03-current.json')})
    print(json.dumps({'arm':arm,'works':[w['workId'] for w,_,_,_ in result]},ensure_ascii=False))
if __name__=='__main__':
    assert len(sys.argv) in (2,3);register(*sys.argv[1:])
