"""Synthetic data only, no provider, external execution or product write."""
from copy import deepcopy
def profile(member, model='fixture-model', trusted=True):
    return dict(profileId=f'profile-{member}', revision='r1', models=[model], available=True, trustedRead=trusted)
def make_config():
    people = [
        ('writer-a','Same Name','author'), ('writer-b','Same Name','author'),
        ('review-a','Peer','review'),('review-b','Spec','review'),
        ('checker','Checker','test'),('lead','Lead','lead'),('product','Product','product'),
        ('reader','Reader','reader')
    ]
    members={}
    catalogue={}
    for mid,name,role in people:
        p=profile(mid)
        catalogue[p['profileId']]=p
        members[mid]=dict(instanceId=mid,label=name,role=role,profileId=p['profileId'],
                          profileRevision=p['revision'],targetModel=p['models'][0],
                          capabilities=['read-input','write-own','submit','review','test','deliver','question'],
                          nativeSession=f'session-{mid}-v1',duty=f'synthetic duty {role}',
                          sop='method-v1')
    return dict(teamId='team-one',revision=1,owner='lead',askers=['lead','product'],
                decisionAuthority='fixture-user',
                members=members,
                gates={'note':{'semantic':'review'},'module':{'engineering':'review','specification':'review','acceptance':'test'}},
                gateBindings={'note':{'semantic':['review-a','review-b','checker']},'module':{
                    'engineering':['review-a'],'specification':['review-b'],'acceptance':['checker']}}),catalogue
def contract(access='write', allow=None, deny=None, source='fixture-spec-v1'):
    capabilities=allow if allow is not None else ['read-input','write-own','submit']
    return dict(access=access,allowed=capabilities,denied=deny if deny is not None else [],
                sourceRef=source,scope='synthetic-work-only',goal='produce registered ordinary artifact')
def node(item,owner,kind='produce',deps=(),artifact=None,artifact_type=None,gate=None,required_decision=None,checks=None,con=None,title=None):
    return dict(itemId=item,owner=owner,kind=kind,depends=[list(x) for x in deps],
                artifact=artifact,artifactType=artifact_type,gate=gate,
                requiredDecision=required_decision,acceptanceCases=checks or [],
                contract=deepcopy(con or contract()),title=title or f'Item {item}')
def work_plan(kind='module', *, independent=True, final=True, decision=False):
    items=[node('author','writer-a',artifact='a',artifact_type=kind,checks=['T1','T2'] if kind=='module' else [],required_decision='Q1' if decision else None)]
    if kind=='module':
        items.extend([node('r1','review-a','review',[('author','artifact')],artifact='a',gate='engineering'),
                      node('r2','review-b','review',[('author','artifact')],artifact='a',gate='specification'),
                      node('tc','checker','test',[('author','artifact')],artifact='a',gate='acceptance')])
    else:
        items.append(node('r1','review-a','review',[('author','artifact')],artifact='a',gate='semantic'))
    final_deps=[('author','gates')]
    if independent:
        items.extend([node('other','writer-b',artifact='b',artifact_type='note'),node('r-other','review-b','review',[('other','artifact')],artifact='b',gate='semantic')])
        final_deps.append(('other','gates'))
    if final:
        items.append(node('final','lead','delivery',final_deps))
    return dict(revision=1,items=items)
def target(config,member,**override):
    m=config['members'][member]
    return dict(instanceId=member,profileId=m['profileId'],profileRevision=m['profileRevision'],
                targetModel=m['targetModel'],nativeSession=m['nativeSession'])|override
def observed(config,member,**override):
    t=target(config,member)
    return dict(profileId=t['profileId'],profileRevision=t['profileRevision'],model=t['targetModel'],
                nativeSession=t['nativeSession'],source='fixture-host-observation')|override
