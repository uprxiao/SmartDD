"""C deterministic layer: only harmless fixed statuses and local fixtures."""
from copy import deepcopy
from test_a import Harness,rejects
from candidate import digest
from fixture import work_plan,node,contract,target

CASES={}
def case(k):
    def d(fn): assert k not in CASES; CASES[k]=fn; return fn
    return d

@case('C01-1')
def terminal_vs_gate(h):
    h.open('missing',work_plan('note',independent=False))
    a=h.admit('missing','author'); h.start('missing',a)
    h.event('missing',h.result(a))
    v=h.view('missing'); assert v['attempts'][a['attemptId']]['native']=='completed'
    assert v['items']['author']['state']=='BLOCKED' and not v['currentArtifacts'] and not h.ready('missing')
    rejects('NO_CURRENT_ARTIFACT',lambda:h.host.rework('missing','author','writer-a'))
    h.open('fail',work_plan('note',independent=False)); h.make_art('fail','author','a')
    h.gate('fail','r1','a','FAIL'); assert h.view('fail')['state']=='BLOCKED'
    rejects('REWORK_ORIGINAL_AUTHOR',lambda:h.host.rework('fail','author','writer-b'))
    h.host.rework('fail','author','writer-a')
    assert h.ready('fail')=={'author'}
    h.make_art('fail','author','a',2); h.gate('fail','r1','a'); h.deliver('fail')
    assert h.view('fail')['state']=='COMPLETED' and h.view('missing')==v

@case('C01-2')
def bounded_rework(h):
    h.open(p=work_plan('note',independent=False))
    for ver in range(1,5):
        h.make_art('W','author','a',ver); h.gate('W','r1','a','FAIL')
        assert 'final' not in h.ready('W')
        if ver<4: h.host.rework('W','author','writer-a')
    rejects('REWORK_LIMIT',lambda:h.host.rework('W','author','writer-a'))
    v=h.view(); assert v['state']=='BLOCKED' and len(v['allArtifacts']['a'])==4 and len(v['allGates'])==4
    assert all(g['verdict']=='FAIL' for g in v['allGates']) and not h.ready('W')

@case('C02-1')
def once(h):
    for wid,success in [('retry-success',True),('retry-fail',False)]:
        h.open(wid,work_plan('note',independent=False))
        a=h.admit(wid,'author'); h.start(wid,a); h.event(wid,h.result(a,native='transient'))
        assert h.view(wid)['items']['author']['state']=='TRANSIENT' and not h.ready(wid)
        h.host.retry_transient(wid,'author'); b=h.admit(wid,'author'); h.start(wid,b)
        assert a['target']==b['target'] and a['attemptId']!=b['attemptId']
        if success:
            h.event(wid,h.artifact(b,'a',1,'retry sample')); h.gate(wid,'r1','a'); h.deliver(wid)
            assert h.view(wid)['state']=='COMPLETED'
        else:
            h.event(wid,h.result(b,native='transient'))
            rejects('TRANSIENT_RETRY_LIMIT',lambda:h.host.retry_transient(wid,'author'))
            assert not h.ready(wid) and len(h.view(wid)['attempts'])==2

@case('C02-2')
def not_safe(h):
    p=work_plan('note',independent=True)|{'callLimit':1}
    h.open('budget',p); other=h.intent('budget','other')
    a=h.admit('budget','author'); h.start('budget',a); h.event('budget',h.result(a,native='transient'))
    assert h.view('budget')['budget']=={'limit':1,'accepted':1} and not h.ready('budget')
    rejects('BUDGET_EXHAUSTED',lambda:h.host.retry_transient('budget','author'))
    rejects('BUDGET_EXHAUSTED',lambda:h.host.admit('budget',other['id'],other['body']['target'],'other',other['body']['contractDigest']))
    h.open('drift',work_plan('note',independent=False)); a=h.admit('drift','author'); h.start('drift',a); h.event('drift',h.result(a,native='transient'))
    profile=deepcopy(h.catalogue['profile-writer-a']); profile['revision']='r2'; h.host.set_profile(profile)
    rejects('PROFILE_DRIFT_OR_UNAVAILABLE',lambda:h.host.retry_transient('drift','author'))
    h.host.set_profile(h.catalogue['profile-writer-a'])
    h.open('unknown',work_plan('note',independent=False)); a=h.admit('unknown','author'); h.start('unknown',a); h.event('unknown',h.result(a,native='unknown',drained=False))
    rejects('NOT_SAFE_TRANSIENT',lambda:h.host.retry_transient('unknown','author'))
    assert h.view('unknown')['attempts'][a['attemptId']]['native']=='unknown'

@case('C03-1')
def prep_contract(h):
    p=work_plan('note',independent=False); p['items'][0]['contract']['denied']=['write-own']
    args=('fixture-user','fixture-user-input')
    reject=h.host.prepare('fixed','K1',h.c,p,*args)
    assert reject['status']=='rejected' and reject['reason']=='CONFLICTING_PERMISSIONS'
    rejects('PREPARATION_NOT_ACCEPTABLE',lambda:h.host.accept_prepared('fixed','K1',reject['intentDigest'],*args))
    corrected=deepcopy(p); corrected['items'][0]['contract']['denied']=[]
    rejects('PREPARE_KEY_CONFLICT',lambda:h.host.prepare('fixed','K1',h.c,corrected,*args))
    ok=h.host.prepare('fixed','K2',h.c,corrected,*args); assert ok['status']=='prepared'
    rejects('PREPARE_DIGEST_MISMATCH',lambda:h.host.accept_prepared('fixed','K2',reject['intentDigest'],*args))
    a=h.host.accept_prepared('fixed','K2',ok['intentDigest'],*args)
    assert h.host.accept_prepared('fixed','K2',ok['intentDigest'],*args)==a
    h.work_ids.append('fixed'); h.make_art('fixed','author','a'); h.gate('fixed','r1','a'); h.deliver('fixed')
    assert h.view('fixed')['state']=='COMPLETED'
    rows=[dict(r) for r in h.host.db.execute('SELECT * FROM preparations ORDER BY rowid')]
    assert [r['status'] for r in rows]==['rejected','accepted'] and rows[0]['hash']==reject['intentDigest']
    h.trace.append({'preparations':rows})

@case('C03-2')
def permission(h):
    p=deepcopy(h.catalogue['profile-reader']); p['trustedRead']=False; h.host.set_profile(p)
    n=node('read','reader','task',con=contract('read',allow=['read-input'],deny=['write-own']))
    h.open(p={'revision':1,'items':[n]}); e=h.intent('W','read')
    rejects('TRUSTED_READ_UNPROVEN',lambda:h.host.admit('W',e['id'],e['body']['target'],'unsafe',e['body']['contractDigest']))
    assert not h.view()['attempts'] and e['body']['contract']['access']=='read'
    # A new, explicit fixed fixture fact does not mean real OS ACL qualification.
    p['trustedRead']=True; h.host.set_profile(p)
    a=h.admit('W','read'); h.start('W',a); h.event('W',h.result(a,proof='ordinary document inspection'))
    assert h.view()['state']=='COMPLETED'

@case('C04-1')
def independent_chain(h):
    h.open(p=work_plan('note',independent=True)); a=h.admit('W','author'); h.start('W',a)
    h.event('W',h.result(a,native='refused')) # fixed harmless synthetic status only
    rejects('NOT_SAFE_TRANSIENT',lambda:h.host.retry_transient('W','author'))
    assert h.ready('W')=={'other'}
    h.make_art('W','other','b'); h.gate('W','r-other','b')
    v=h.view(); assert v['state']=='BLOCKED' and v['items']['author']['state']=='REFUSED'
    assert v['items']['other']['state']=='DONE' and v['items']['r-other']['state']=='DONE'
    assert v['items']['final']['state']=='WAITING' and set(v['currentArtifacts'])=={'b'}
    assert not h.ready('W') and len([x for x in v['attempts'].values() if x['item']=='author'])==1

@case('C04-2')
def no_new_authority(h):
    h.open('A',work_plan('note',independent=False)); a=h.admit('A','author'); h.start('A',a); h.event('A',h.result(a,native='refused'))
    v=h.view('A'); p=work_plan('note',independent=False)
    rejects('USER_AUTHORITY_REQUIRED',lambda:h.host.prepare('unapproved','K',h.c,p,'fixture-user','notification'))
    assert h.host.db.execute("SELECT COUNT(*) FROM preparations WHERE work='unapproved'").fetchone()[0]==0
    ok=h.host.prepare('B','K',h.c,p,'fixture-user','fixture-user-input')
    h.host.accept_prepared('B','K',ok['intentDigest'],'fixture-user','fixture-user-input')
    h.work_ids.append('B'); h.make_art('B','author','a'); h.gate('B','r1','a'); h.deliver('B')
    assert h.view('B')['state']=='COMPLETED' and h.view('A')==v

@case('C05-1')
def paused_and_original(h):
    h.open(p=work_plan('note',independent=True))
    e=h.intent('W','other'); a=h.admit('W','author'); h.start('W',a); b=h.admit('W','other',key='original-b')
    old=h.view(); h.reopen()
    h.host.recover('W',proven_unstarted=[b['attemptId']])
    v=h.view(); assert v['paused'] and not h.ready('W')
    assert v['attempts'][a['attemptId']]['native']=='unknown' and v['attempts'][b['attemptId']]['native']=='accepted'
    assert v['attempts'][b['attemptId']]['ordinal']==old['attempts'][b['attemptId']]['ordinal']
    assert h.host.admit('W',e['id'],e['body']['target'],'original-b',e['body']['contractDigest'])==b
    rejects('USER_AUTHORITY_REQUIRED',lambda:h.host.resume('W','fixture-user','notification'))
    h.host.resume('W','fixture-user','fixture-user-input')
    h.start('W',b); h.event('W',h.artifact(b,'b',1,'ordinary B'))
    assert h.ready('W')=={'r-other'} and h.view()['attempts'][a['attemptId']]['native']=='unknown'
    rejects('NOT_SAFE_TRANSIENT',lambda:h.host.retry_transient('W','author'))
    h.event('W',h.artifact(a,'a',1,'reconciled original A'))
    assert h.ready('W')=={'r1','r-other'} and len(h.view()['attempts'])==2

@case('C05-2')
def receipt_while_paused(h):
    h.open(p=work_plan('note',independent=False)); a=h.admit('W','author'); h.start('W',a)
    data=h.artifact(a,'a',1,'pending original'); key=h.event('W',data,'result-pending',consume=False)
    h.reopen(); h.host.recover('W')
    assert h.view()['paused'] and h.view()['pendingEvents']==1 and not h.ready('W')
    h.host.consume('W',key)
    assert h.view()['currentArtifacts']['a']['version']==1 and not h.ready('W') and h.view()['paused']
    h.host.resume('W','fixture-user','fixture-user-input')
    assert h.ready('W')=={'r1'}
    v=h.view(); h.event('W',data,'duplicate-late')
    assert h.view()['effects']==v['effects'] and len(h.view()['allArtifacts']['a'])==1

@case('C06-1')
def logical_diagnostic(h):
    h.open(p=work_plan('note',independent=False)); a=h.admit('W','author'); h.start('W',a)
    for _ in range(4): h.event('W',{'kind':'activity','attemptId':a['attemptId']})
    v=h.view(); d=h.host.diagnose('W',threshold=3)
    assert d[0]['state']=='ACTIVE_WITHOUT_PROGRESS' and d[0]['lastProgress'] is None
    assert h.view()==v
    h.trace.append({'diagnostic':d,'beforeProgress':v['progress']})
    h.event('W',h.artifact(a,'a',1,'real fixture stage result'))
    assert h.view()['progress']==v['progress']+1 and not h.host.diagnose('W')

@case('C06-2')
def partial(h):
    h.open(p=work_plan('note',independent=True)); a=h.admit('W','author'); h.start('W',a); h.event('W',h.result(a))
    h.make_art('W','other','b'); h.gate('W','r-other','b')
    v=h.view(); assert v['state']=='BLOCKED' and v['items']['final']['state']=='WAITING'
    assert v['items']['other']['state']=='DONE' and v['items']['author']['state']=='BLOCKED'
    p=deepcopy(h.host._get('W')['plan']); p['revision']=2; p['items'][0]['contract']['goal']='proposed scope'
    h.host.ask('W','Q','lead','scope','Is additional ordinary scope authorized?',digest(p),affectedItems=['author'])
    rejects('SCOPE_APPROVAL_REQUIRED',lambda:h.host.revise_plan('W',p,'Q'))
    v2=h.view(); assert v2['state']=='BLOCKED' and v2['currentArtifacts']==v['currentArtifacts']
    assert not h.ready('W') and len(v2['attempts'])==len(v['attempts'])
