"""A added negative checks.  No external services; child process uses test DB only."""
from copy import deepcopy
import os
from pathlib import Path
import subprocess
import sys
from candidate import digest
from fixture import work_plan, node
from test_a import case, rejects

@case('A01-4')
def model_facts(h):
    p=deepcopy(h.catalogue['profile-writer-a']); p['defaultModel']='fixture-default'
    p['models']=['fixture-default','fixture-model']; h.host.set_profile(p)
    h.c['members']['writer-a']['configuredDefaultModel']='fixture-default'
    h.open(p=work_plan('note',independent=False)); a=h.admit('W','author')
    h.start('W',a,model=None)
    v=h.view()['attempts'][a['attemptId']]
    assert v['configuredDefaultModel']=='fixture-default' and v['target']['targetModel']=='fixture-model' and v['observed']['model'] is None

@case('A03-3')
def delivery_and_qualified_review(h):
    p=work_plan('note',independent=False)
    next(n for n in p['items'] if n['itemId']=='final')['depends']=[]
    rejects('MISSING_DELIVERY_GATE',lambda:h.open('missing-final',p))
    # A dynamic plan cannot declare a smaller delivery scope to avoid
    # actually applicable configured quality rules without a new contract.
    p=work_plan('note',independent=False)
    final=next(n for n in p['items'] if n['itemId']=='final')
    final['depends']=[]; final['deliveryArtifacts']=[]
    rejects('MISSING_DELIVERY_GATE',lambda:h.open('override-final',p))

    # Exact eligible instances are configuration, not role label or identity guess.
    c=deepcopy(h.c)
    c['gateBindings']={'note':{'semantic':['review-a']}}
    p=work_plan('note',independent=False)
    next(n for n in p['items'] if n['itemId']=='r1')['owner']='review-b'
    rejects('REVIEWER_NOT_CONFIGURED',lambda:h.open('wrong-reviewer',p,c))
    p=work_plan('note',independent=False); h.open('allowed',p,c)
    h.make_art('allowed','author','a'); assert h.ready('allowed')=={'r1'}

@case('A04-4')
def physical_exit(h):
    h.open(p=work_plan('note',independent=False)); a=h.admit('W','author'); h.start('W',a)
    p=h.artifact(a,'a',1,'process crash sample'); key=h.event('W',p,'crash-event',consume=False)
    before=h.view(); h.host.close()
    script="""import os,sys
from candidate import Engine
host=Engine(sys.argv[1])
orig=host._save
def kill_before_commit(w):
    orig(w)
    os._exit(73)
host._save=kill_before_commit
host.consume('W',sys.argv[2])
raise AssertionError('injection did not run')
"""
    r=subprocess.run([sys.executable,'-c',script,str(h.path),key],cwd=Path(__file__).resolve().parent,
                     env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'},capture_output=True,timeout=20)
    from candidate import Engine
    h.host=Engine(h.path)
    h.trace.append({'isolated_child_exit':r.returncode,'stdout':r.stdout.decode(),'stderr':r.stderr.decode()})
    assert r.returncode==73,(r.returncode,r.stderr)
    after=h.view(); assert before==after and after['pendingEvents']==1
    assert h.host.consume('W',key)['result']=='DONE' and h.ready('W')=={'r1'}
    v=h.view(); h.event('W',p,'same-after-crash')
    assert v['effects']==h.view()['effects'] and len(h.view()['allArtifacts']['a'])==1

@case('A06-4')
def unconsumed(h):
    h.open(p=work_plan('note',independent=False)); a=h.admit('W','author'); h.start('W',a)
    key=h.event('W',h.artifact(a,'a',1,'received not consumed'),'pending',consume=False)
    v=h.view(); assert v['pendingEvents']==1 and v['state']=='ACTIVE' and not v['currentArtifacts'] and not v['currentGates']
    assert v['attempts'][a['attemptId']]['native']=='running' and h.ready('W')==set()
    assert h.host.consume('W',key)['result']=='DONE'
    assert h.view()['pendingEvents']==0 and h.ready('W')=={'r1'} and h.view()['state']=='ACTIVE'

@case('A08-4')
def scope_pause(h):
    p=work_plan('note',independent=True)
    h.open(p=p); h.make_art('W','author','a')
    v=h.view(); assert h.ready('W')=={'r1','other'}
    new=deepcopy(p); new['revision']=2
    next(n for n in new['items'] if n['itemId']=='author')['contract']['goal']='approved expansion'
    h.host.ask('W','Scope','lead','scope','approve change?',digest(new),affectedItems=['author'])
    assert h.ready('W')=={'other'} and h.view()['currentArtifacts']['a']==v['currentArtifacts']['a']
    h.make_art('W','other','b')
    assert h.ready('W')=={'r-other'}
    h.host.answer('W','Scope','fixture-user','fixture-user-input',1,'approve',True)
    assert h.ready('W')=={'r-other'} # approval alone does not activate a new plan
    h.host.revise_plan('W',new,'Scope')
    assert h.ready('W')=={'author','r-other'} and set(h.view()['currentArtifacts'])=={'b'}

@case('A08-5')
def own_method_proposal(h):
    h.open(p=work_plan('note',independent=False))
    rejects('PROPOSAL_AUTHORITY',lambda:h.host.propose_config('team-one','wrong',1,{'member':'writer-a','sop':'bad'},'fixture evidence','writer-b'))
    p=h.host.propose_config('team-one','own',1,{'member':'writer-a','sop':'learned method'},'fixture review','writer-a')
    assert p['status']=='pending' and p['data']['diff']['before']=='method-v1'
    rejects('USER_AUTHORITY_REQUIRED',lambda:h.host.approve_config('team-one','own','writer-a'))
    h.host.approve_config('team-one','own','fixture-user')
    assert h.host.latest_config('team-one')['members']['writer-a']['sop']=='learned method'
    assert h.host._get('W')['config']['members']['writer-a']['sop']=='method-v1'
