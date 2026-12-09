"""Fixed E-0 behavior cases. Uses synthetic identities, ordinary inert artifacts,
fixture observation receipts only. Neither providers nor actual program testing."""
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import sys
sys.path.append(str(Path(__file__).resolve().parents[1]))
from candidate import Engine,ContractError,body_hash,digest,POLICY_OBS,validate_plan
from fixture import node,profile,observed,make_config,work_plan

CASES={}
def case(k):
    def register(fn):
        assert k not in CASES
        CASES[k]=fn
        return fn
    return register

def reject(reason,fn):
    try: fn()
    except ContractError as ex:
        assert str(ex)==reason,(reason,str(ex))
    else: raise AssertionError("expected rejection: "+reason)

FACTS=['reproduced','restores-confirmed-rule','bounded-change','author-selftest']
BASELINE={'defectId':'fixture-defect-1','sha256':body_hash('fixed prior inert content')}
PEOPLE={'L':'leader','P':'rules-author','D':'maker','X':'proposal-maker',
        'Y':'independent-checker','Z':'independent-checker','T':'observer'}
def member(mid,role):
    p=profile(mid)
    return dict(instanceId=mid,label='fixture '+mid,role=role,profileId=p['profileId'],
                profileRevision=p['revision'],targetModel=p['models'][0],
                capabilities=['read-input','write-own','submit','review','test','deliver','question'],
                nativeSession='fixture-session-'+mid,duty='fixture',sop='fixture')
def cfg_for(team,p,*,mode='DEFAULT_SKIP',initial=False,alternate=False,revision=1):
    c={'teamId':team,'revision':revision,'owner':'L','askers':['L'],'decisionAuthority':'fixture-user',
       'members':{k:member(k,v) for k,v in PEOPLE.items()},
       'gates':{'proposal':{'design-pass':'review'},'checklist':{'coverage':'review'},
                'made':{'quality':'review','behavior':'test'},'reproduction':{}},
       'gateBindings':{'proposal':{'design-pass':['Y','Z']},'checklist':{'coverage':['P']},
                       'made':{'quality':['Y','Z'],'behavior':['T']},'reproduction':{}},
       'workRules':{'roleBindings':[{'triggerRole':'proposal-maker','reviewerRole':'independent-checker',
                                     'artifactType':'proposal','gate':'design-pass','consumerTypes':['made'],
                                     'consumerReviewGate':'quality'}],
                    'dimensions':{'made':{'quality':['structural','semantic']}},
                    'gateOrder':{'made':{'behavior':['quality']}},
                    'ordinaryRepair':{'made':{'reviewGate':'quality','testGate':'behavior','mode':mode,
                                              'initialRepair':False,'factKeys':FACTS}},
                    'approvedArtifacts':{n['artifact']:{'type':n['artifactType'],'owner':n['owner']}
                                         for n in p['items'] if n['kind']=='produce'}}}
    if initial:
        c['gates']['correction']={'behavior':'test'} if mode=='DEFAULT_SKIP' else {'quality':'review','behavior':'test'}
        c['gateBindings']['correction']={'behavior':['T']} if mode=='DEFAULT_SKIP' else {'quality':['Z' if alternate else 'Y'],'behavior':['T']}
        if mode=='REQUIRED':
            c['workRules']['dimensions']['correction']={'quality':['structural','semantic']}
            c['workRules']['gateOrder']['correction']={'behavior':['quality']}
        c['workRules']['ordinaryRepair']['correction']={'reviewGate':'quality','testGate':'behavior',
            'mode':mode,'initialRepair':True,'factKeys':FACTS,'baselineRef':BASELINE,
            'reproductionType':'reproduction','reproducerRole':'observer','sameReproducerTester':True}
    return deepcopy(c)

def feature(*,paired=False,prepare=True):
    n=[]
    if prepare:
        n+=[node('prepare','T',artifact='checklist',artifact_type='checklist'),
            node('coverage','P','review',[('prepare','artifact')],artifact='checklist',gate='coverage')]
    if paired:
        n += [node('design','X',artifact='proposal',artifact_type='proposal'),
              node('design-review','Y','review',[('design','artifact')],artifact='proposal',gate='design-pass')]
    n+=[node('make','D',deps=[('design','gates')] if paired else [],artifact='result',artifact_type='made',checks=['F1','F2']),
        node('quality','Y','review',[('make','artifact')],artifact='result',gate='quality'),
        node('actual','T','test',[('make','artifact'),('quality','done')]+([('prepare','gates')] if prepare else []),artifact='result',gate='behavior'),
        node('deliver','L','delivery',[('make','gates')]+([('design','gates')] if paired else [])+([('prepare','gates')] if prepare else []))]
    return {'revision':1,'callLimit':30,'items':n}

def repair(*,mode='DEFAULT_SKIP',reviewer='Y'):
    n=[node('repro','T',artifact='old-observation',artifact_type='reproduction'),
       node('fix','D',deps=[('repro','gates')],artifact='result',artifact_type='correction',checks=['F1','F2'])]
    if mode=='REQUIRED':
        n.append(node('quality',reviewer,'review',[('fix','artifact')],artifact='result',gate='quality'))
    n+=[node('actual','T','test',[('fix','artifact')]+([('quality','done')] if mode=='REQUIRED' else []),artifact='result',gate='behavior'),
        node('deliver','L','delivery',[('repro','gates'),('fix','gates')])]
    return {'revision':1,'callLimit':30,'items':n}

def ref(a):return {k:a[k] for k in ('artifact','version','sha256')}
def by(p,item):return next(n for n in p['items'] if n['itemId']==item)

class Harness:
    def __init__(self,path):
        self.dbpath=path; self.host=Engine(path); self.works={}; self.counter=0;self.trace=[]
    def open(self,w,p,c):
        self.host.register_config(c)
        for k,m in c['members'].items():self.host.set_profile(profile(k,m['targetModel']))
        ans=self.host.open_work(w,c,p); self.works[w]=deepcopy(c); return ans
    def reopen(self):
        self.host.close();self.host=Engine(self.dbpath);self.trace.append({'reopened':True})
    def view(self,w='w'):return self.host.view(w)
    def ready(self,w='w'):return {e['item'] for e in self.host.ready(w)}
    def key(self):
        self.counter+=1;return str(self.counter)
    def consume(self,w,p):
        k='event-'+self.key();self.host.ingest(w,k,p)
        try:
            result=self.host.consume(w,k)
            self.trace.append({'work':w,'event':k,'result':result});return result
        except ContractError as ex:
            self.trace.append({'work':w,'event':k,'rejected':str(ex)});raise
    def result(self,w,a,**fields):
        return {'kind':'result','attemptId':a['attemptId'],'observed':observed(self.works[w],a['target']['instanceId']),
                'resultRevision':1,'native':'completed','drained':True,**fields}
    def admit(self,w,item):
        e=next(x for x in self.host.ready(w) if x['item']==item)
        a=self.host.admit(w,e['id'],e['body']['target'],'key-'+self.key(),e['body']['contractDigest'])
        self.trace.append({'work':w,'admitted':item,'receipt':a})
        self.consume(w,{'kind':'started','attemptId':a['attemptId'],'observed':observed(self.works[w],a['target']['instanceId'])})
        return a
    def produce(self,w,item,aid,v=1,selftest=True):
        a=self.admit(w,item);s='inert fixture artifact '+w+'/'+aid+'/'+str(v)
        fields={'artifact':aid,'version':v,'body':s,'sha256':body_hash(s),'selfTests':['synthetic-author-check'] if selftest else []}
        self.consume(w,self.result(w,a,artifact=fields));return self.view(w)['currentArtifacts'][aid]
    def review(self,w,item,aid,verdict='PASS',dims=None):
        a=self.admit(w,item);g={'targetRef':ref(self.view(w)['currentArtifacts'][aid]),'verdict':verdict,'proof':'fixed review observation'}
        if dims is not None:g['dimensions']=dims
        self.consume(w,self.result(w,a,gate=g));return a
    def quality(self,w='w',verdict='PASS',first='PASS',second='PASS'):
        return self.review(w,'quality','result',verdict,{'structural':{'verdict':first,'proof':'fixture structural'},
                                                        'semantic':{'verdict':second,'proof':'fixture semantic'}})
    def test(self,w='w',verdict='PASS',second='PASS'):
        a=self.admit(w,'actual');cases=[{'caseId':'F1','status':'PASS','execution':'fixture-independent-observation'},
                                        {'caseId':'F2','status':second,'execution':'fixture-independent-observation'}]
        self.consume(w,self.result(w,a,gate={'targetRef':ref(self.view(w)['currentArtifacts']['result']),
            'verdict':verdict,'proof':'fixed independent observation','cases':cases}));return a
    def deliver(self,w='w'):
        a=self.admit(w,'deliver');self.consume(w,self.result(w,a,proof='fixed delivery'))
    def exercise_prepare(self,w='w'):
        self.produce(w,'prepare','checklist');self.review(w,'coverage','checklist')
    def baseline_failure(self,w='w'):
        return {'kind':'baseline',**BASELINE,'reproductionRef':ref(self.view(w)['currentArtifacts']['old-observation'])}
    def qa_failure(self,w='w'):
        v=self.view(w);a=v['allArtifacts']['result'][-1]
        g=next(g for g in reversed(v['allGates']) if ref(g)==ref(a) and g['kind']=='test')
        assert g['verdict']=='FAIL'
        return {'kind':'test-failure','attemptId':g['attemptId'],'targetRef':ref(a),'failedCaseIds':['F2']}
    def facts(self,failure,**updates):
        return {'failureRef':failure,'facts':{**{k:True for k in FACTS},**updates},
                'evidenceRefs':{'reproduction':'fixture actual reproduction ref','change':'fixture verified bounded diff ref','selfTest':'fixture author selftest ref'}}
    def record(self,w,failure,**updates):
        a=ref(self.view(w)['currentArtifacts']['result'])
        rec=self.host.record_repair_facts(w,a,self.facts(failure,**updates),POLICY_OBS)
        self.trace.append({'work':w,'repair':rec});return rec
    def evidence(self):
        return {'works':{w:self.view(w) for w in self.works},'trace':self.trace,
                'eventStates':[dict(x) for x in self.host.db.execute('SELECT work,id,status,result FROM events ORDER BY rowid')]}

def open_feature(h,*,paired=False,prepare=True,mode='DEFAULT_SKIP',w='w'):
    p=feature(paired=paired,prepare=prepare);c=cfg_for('team-'+w,p,mode=mode)
    h.open(w,p,c);return p,c
def open_repair(h,*,mode='DEFAULT_SKIP',alternate=False,w='w'):
    p=repair(mode=mode,reviewer='Z' if alternate else 'Y')
    c=cfg_for('team-'+w,p,mode=mode,initial=True,alternate=alternate)
    h.open(w,p,c);return p,c

@case('E0-01-01')
def reverse_optional(h):
    open_feature(h)
    assert h.ready()=={'prepare','make'}
    h.exercise_prepare(); h.produce('w','make','result')
    assert h.ready()=={'quality'} and h.view()['stats']['independent']['NOT_EXECUTED']==2
    h.quality();assert h.ready()=={'actual'}
    h.test();h.deliver()
    v=h.view();assert v['state']=='COMPLETED' and v['stats']['reviewPass']==2 and not v['currentReviewApplicability']
    assert all(a['target']['instanceId']!='X' for a in v['attempts'].values())

@case('E0-01-02')
def actual_pair(h):
    open_feature(h,paired=True)
    assert h.ready()=={'design','prepare'}
    h.exercise_prepare();h.produce('w','design','proposal')
    assert h.ready()=={'design-review'}
    dra=h.review('w','design-review','proposal');assert h.ready()=={'make'}
    h.produce('w','make','result');assert h.ready()=={'quality'}
    ca=h.quality();assert dra['target']['instanceId']==ca['target']['instanceId']=='Y'
    h.test();h.deliver();assert h.view()['state']=='COMPLETED'

@case('E0-01-03')
def missing_binding(h):
    p=feature();c=cfg_for('invalid',p)
    p['items'].append(node('irrelevant','X','task'))
    reject('BOUND_OUTPUT_MISSING',lambda:validate_plan(c,p))
    p=feature(paired=True);c=cfg_for('invalid2',p)
    bad=deepcopy(p);bad['items']=[n for n in bad['items'] if n['itemId']!='design-review']
    reject('MISSING_OR_EXTRA_GATE',lambda:validate_plan(c,bad))
    bad=deepcopy(p);by(bad,'design-review')['owner']='P';badc=deepcopy(c);badc['gateBindings']['proposal']['design-pass'].append('P')
    reject('BOUND_REVIEWER_MISSING',lambda:validate_plan(badc,bad))

@case('E0-01-04')
def missing_dependency(h):
    p=feature(paired=True);c=cfg_for('invalid',p)
    bad=deepcopy(p);by(bad,'make')['depends']=[]
    reject('BOUND_DESIGN_DEPENDENCY_MISSING',lambda:validate_plan(c,bad))
    bad=deepcopy(p);by(bad,'quality')['owner']='Z'
    reject('BOUND_REVIEWER_CONTINUITY',lambda:validate_plan(c,bad))

@case('E0-02-01')
def dims_shape(h):
    open_feature(h,prepare=False);h.produce('w','make','result');a=h.admit('w','quality')
    base={'targetRef':ref(h.view()['currentArtifacts']['result']),'proof':'fixture','verdict':'PASS'}
    one={'structural':{'verdict':'PASS','proof':'fixture'}}
    reject('REVIEW_DIMENSIONS_REQUIRED',lambda:h.consume('w',h.result('w',a,gate={**base,'dimensions':one})))
    both={**one,'semantic':{'verdict':'FAIL','proof':'fixture failure'}}
    reject('REVIEW_DIMENSION_VERDICT',lambda:h.consume('w',h.result('w',a,gate={**base,'dimensions':both})))
    both['semantic']={'verdict':'PASS','proof':''}
    reject('REVIEW_DIMENSIONS_REQUIRED',lambda:h.consume('w',h.result('w',a,gate={**base,'dimensions':both})))
    assert not h.view()['currentGates'] and not h.ready()

@case('E0-02-02')
def dim_fail_or_blocked(h):
    for w,status in [('fail','FAIL'),('blocked','BLOCKED')]:
        open_feature(h,w=w,prepare=False);h.produce(w,'make','result');h.quality(w,status,second=status)
        assert h.view(w)['state']=='BLOCKED' and not h.ready(w)
        assert h.view(w)['stats']['independent']['NOT_EXECUTED']==2

@case('E0-02-03')
def order_and_target(h):
    p=feature(prepare=False);c=cfg_for('team-w',p)
    bad=deepcopy(p);by(bad,'actual')['depends']=[['make','artifact']]
    reject('GATE_ORDER_MISSING',lambda:validate_plan(c,bad))
    h.open('w',p,c);h.produce('w','make','result');a=h.admit('w','quality')
    wrong=ref(h.view()['currentArtifacts']['result']);wrong['version']=99
    reject('GATE_TARGET_MISMATCH',lambda:h.consume('w',h.result('w',a,gate={'targetRef':wrong,'verdict':'PASS','proof':'bad'})))
    assert 'actual' not in h.ready()

@case('E0-03-01')
def initial_default(h):
    open_repair(h)
    assert h.ready()=={'repro'}
    h.produce('w','repro','old-observation');assert h.ready()=={'fix'}
    h.produce('w','fix','result');assert not h.ready() and len(h.view()['pendingRepairFacts'])==1
    rec=h.record('w',h.baseline_failure());assert rec['disposition']=='NOT_REQUIRED'
    assert h.ready()=={'actual'} and h.view()['stats']['reviewPass']==0 and h.view()['stats']['reviewNotRequired']==1
    assert h.view()['stats']['independent']['NOT_EXECUTED']==2 and h.view()['state']!='COMPLETED'
    h.reopen();assert h.ready()=={'actual'}
    h.test();h.deliver();v=h.view();assert v['state']=='COMPLETED' and v['stats']['independent']['PASS']==2
    assert {a['target']['instanceId'] for a in v['attempts'].values()}=={'L','D','T'}

@case('E0-03-02')
def initial_required(h):
    open_repair(h,mode='REQUIRED',alternate=True);h.produce('w','repro','old-observation');h.produce('w','fix','result')
    assert not h.ready();rec=h.record('w',h.baseline_failure())
    assert rec['disposition']=='REQUIRED' and h.ready()=={'quality'}
    a=h.quality();assert a['target']['instanceId']=='Z' and h.ready()=={'actual'}
    h.test();h.deliver();v=h.view();assert v['state']=='COMPLETED' and v['stats']['reviewPass']==1 and v['stats']['reviewNotRequired']==0

@case('E0-03-03')
def unknown_initial(h):
    p=repair();c=cfg_for('team-w',p,initial=True)
    bad=deepcopy(p);by(bad,'fix')['depends']=[]
    reject('REPRODUCTION_DEPENDENCY_MISSING',lambda:validate_plan(c,bad))
    h.open('w',p,c);h.produce('w','repro','old-observation');h.produce('w','fix','result')
    rec=h.record('w',h.baseline_failure(),**{'bounded-change':None});assert rec['disposition']=='BLOCKED'
    assert not h.ready() and h.view()['state']=='BLOCKED'

@case('E0-03-04')
def repair_observation_identity(h):
    open_repair(h);h.produce('w','repro','old-observation');h.produce('w','fix','result')
    a=ref(h.view()['currentArtifacts']['result']);f=h.baseline_failure();r=h.facts(f)
    reject('REPAIR_OBSERVATION_AUTHORITY',lambda:h.host.record_repair_facts('w',a,r,source='author'))
    reject('REPAIR_TARGET_MISMATCH',lambda:h.host.record_repair_facts('w',{**a,'version':0},r,POLICY_OBS))
    reject('REPAIR_FAILURE_REF',lambda:h.host.record_repair_facts('w',a,{**r,'failureRef':{}},POLICY_OBS))
    reject('REPAIR_EVIDENCE_REQUIRED',lambda:h.host.record_repair_facts('w',a,{**r,'evidenceRefs':{}},POLICY_OBS))
    assert not h.ready()
    rec=h.host.record_repair_facts('w',a,r,POLICY_OBS);assert h.host.record_repair_facts('w',a,r,POLICY_OBS)==rec
    reject('REPAIR_FACT_CONFLICT',lambda:h.host.record_repair_facts('w',a,h.facts(f,**{'bounded-change':False}),POLICY_OBS))
    assert len(h.view()['allReviewApplicability'])==1 and h.ready()=={'actual'}

@case('E0-03-05')
def repair_plan_guard(h):
    p=feature(prepare=False);c=cfg_for('team-x',p);bad=deepcopy(p);bad['reviewMode']='DEFAULT_SKIP'
    reject('PLAN_RULE_OVERRIDE',lambda:validate_plan(c,bad))
    p=repair(mode='REQUIRED',reviewer='Z');c=cfg_for('team-w',p,mode='REQUIRED',initial=True,alternate=True)
    bad=deepcopy(p);by(bad,'fix')['artifactType']='made'
    # Both types have the same named gates here, so the independent type
    # contract is the necessary final guard. Make the roles eligible first.
    reject('APPROVED_ARTIFACT_MISMATCH',lambda:validate_plan(c,bad))
    for actor in ['D','T']:
        bad=deepcopy(p);by(bad,'quality')['owner']=actor
        reject('REVIEW_NOT_INDEPENDENT',lambda:validate_plan(c,bad))

def qa_then_fix(h,mode='DEFAULT_SKIP'):
    open_feature(h,prepare=False,mode=mode);h.produce('w','make','result');a=h.quality()
    h.test(verdict='FAIL',second='FAIL');assert h.view()['state']=='BLOCKED'
    fail=h.qa_failure();h.host.rework('w','make','D');assert h.ready()=={'make'}
    h.produce('w','make','result',2);assert not h.ready()
    return fail,a

@case('E0-04-01')
def qa_ordinary_skip(h):
    failure,a=qa_then_fix(h)
    assert h.record('w',failure)['disposition']=='NOT_REQUIRED' and h.ready()=={'actual'}
    v=h.view();assert v['items']['quality']['state']=='NOT_REQUIRED' and v['items']['quality']['attemptId'] is None
    assert v['stats']['reviewPass']==0 and v['stats']['reviewNotRequired']==1 and len(v['allGates'])==2
    assert any(g['attemptId']==a['attemptId'] and g['version']==1 and g['verdict']=='PASS' for g in v['allGates'])
    h.test();h.deliver();v=h.view();assert v['state']=='COMPLETED' and len(v['allGates'])==3
    assert all(g['version']==2 and g['kind']=='test' for g in v['currentGates'])

@case('E0-04-02')
def qa_ordinary_review(h):
    failure,a=qa_then_fix(h,'REQUIRED')
    assert h.record('w',failure)['disposition']=='REQUIRED' and h.ready()=={'quality'}
    b=h.quality();assert a['target']['instanceId']==b['target']['instanceId']=='Y'
    assert h.ready()=={'actual'};h.test();h.deliver()
    assert h.view()['state']=='COMPLETED' and h.view()['stats']['reviewPass']==1

@case('E0-04-03')
def review_fail_not_bug(h):
    open_feature(h,prepare=False);h.produce('w','make','result');h.quality(verdict='FAIL',second='FAIL')
    h.host.rework('w','make','D');h.produce('w','make','result',2)
    a=ref(h.view()['currentArtifacts']['result'])
    reject('REPAIR_CONTEXT_REQUIRED',lambda:h.host.record_repair_facts('w',a,h.facts({'kind':'fake-test'}),POLICY_OBS))
    assert h.ready()=={'quality'};h.quality();h.test();h.deliver()
    assert h.view()['state']=='COMPLETED' and not h.view()['allReviewApplicability']

@case('E0-04-04')
def broad_fix_review(h):
    f,_=qa_then_fix(h)
    assert h.record('w',f,**{'bounded-change':False})['disposition']=='REQUIRED' and h.ready()=={'quality'}
    h.quality();h.test();h.deliver();assert h.view()['state']=='COMPLETED'

@case('E0-04-05')
def rework_version(h):
    f,_=qa_then_fix(h);r=h.record('w',f)
    h.test(verdict='FAIL',second='FAIL');f2=h.qa_failure();v2=ref(h.view()['currentArtifacts']['result'])
    reject('REWORK_ORIGINAL_AUTHOR',lambda:h.host.rework('w','make','T'))
    h.host.rework('w','make','D');h.produce('w','make','result',3)
    reject('REPAIR_TARGET_MISMATCH',lambda:h.host.record_repair_facts('w',v2,h.facts(f),POLICY_OBS))
    assert not h.view()['currentReviewApplicability'] and not h.ready()
    assert h.record('w',f2)['disposition']=='NOT_REQUIRED';h.test();h.deliver()
    v=h.view();assert v['state']=='COMPLETED' and v['allReviewApplicability'][0]==r and len(v['allReviewApplicability'])==2

@case('E0-05-01')
def independent_other_team(h):
    legacy,_=make_config();bad=work_plan(independent=False);by(bad,'r2')['owner']='review-a'
    reject('REVIEW_NOT_INDEPENDENT',lambda:validate_plan(legacy,bad))
    open_feature(h,prepare=False);h.produce('w','make','result');h.quality(verdict='FAIL',second='FAIL')
    before=h.view()
    cp={'revision':1,'items':[node('source','P',artifact='notes',artifact_type='source'),
        node('text','D',deps=[('source','gates')],artifact='copy',artifact_type='text'),
        node('truth','Z','review',[('text','artifact')],artifact='copy',gate='facts'),
        node('deliver','L','delivery',[('source','gates'),('text','gates')])]}
    cc={'teamId':'other-team','revision':1,'owner':'L','askers':['L'],'decisionAuthority':'fixture-user',
        'members':{k:member(k,PEOPLE[k]) for k in ['P','D','Z','L']},'gates':{'source':{},'text':{'facts':'review'}},
        'gateBindings':{'source':{},'text':{'facts':['Z']}}}
    h.open('content',cp,cc);h.produce('content','source','notes');h.produce('content','text','copy')
    h.review('content','truth','copy');h.deliver('content')
    assert h.view('content')['state']=='COMPLETED' and h.view()==before
    assert h.view('content')['stats']['independent']['PASS']==0

@case('E0-05-02')
def freeze_mode(h):
    p,c=open_repair(h);frozen=digest(c['workRules'])
    p2=repair(mode='REQUIRED')
    c2=cfg_for(c['teamId'],p2,mode='REQUIRED',initial=True,revision=2)
    h.host.register_config(c2);assert h.host.latest_config(c['teamId'])['revision']==2
    h.produce('w','repro','old-observation');h.produce('w','fix','result')
    assert h.record('w',h.baseline_failure())['disposition']=='NOT_REQUIRED'
    assert h.view()['workRulesDigest']==frozen
    h.test();h.deliver();assert h.view()['state']=='COMPLETED'
    h.open('new',p2,c2);h.produce('new','repro','old-observation');h.produce('new','fix','result')
    assert h.record('new',h.baseline_failure('new'))['disposition']=='REQUIRED'
    assert h.ready('new')=={'quality'} and h.view()['state']=='COMPLETED'

@case('E0-05-03')
def duplicate_instance(h):
    p=feature();c=cfg_for('duplicate',p);c['members']['Y']['instanceId']=c['members']['T']['instanceId']
    reject('DUPLICATE_INSTANCE',lambda:validate_plan(c,p))

@case('E0-05-04')
def revise_cannot_bypass(h):
    p,c=open_feature(h,paired=True,prepare=False)
    new=deepcopy(p);new['revision']=2;by(new,'make')['depends']=[]
    h.host.ask('w','q','L','scope','fixture change',digest(new),affectedItems=['make'])
    h.host.answer('w','q','fixture-user','fixture-user-input',1,'approve',True)
    reject('BOUND_DESIGN_DEPENDENCY_MISSING',lambda:h.host.revise_plan('w',new,'q'))
    assert h.view()['planRevision']==1
