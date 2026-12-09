"""ER0.3 research-only adapter from actual manager plan proposal to candidate.
No native dispatch. Authoritative role/quality rule/acceptance inputs are separate."""
from copy import deepcopy
import re
from candidate import digest,validate_plan,require,ContractError

def compile_plan(team,work,proposal):
    require(isinstance(proposal,dict) and set(proposal)<= {'workId','scopeRef','revision','items','deliveryItem','planningNotes'},
            'PROPOSAL_SHAPE')
    require(proposal.get('workId')==work['workId'] and proposal.get('scopeRef')==work['scopeRef'],'APPROVAL_SCOPE_MISMATCH')
    require(proposal.get('revision')==work['planRevision'],'PLAN_REVISION')
    require(isinstance(proposal.get('items'),list) and bool(proposal['items']),'EMPTY_PLAN')
    raw=proposal['items']; expected=work['expectedArtifacts']; members=team['members']; qg=work['qualityGates']
    ids=lambda i:isinstance(i,str) and re.fullmatch('[A-Za-z0-9_-]{1,48}',i)
    require(all(isinstance(x,dict) and ids(x.get('id')) for x in raw) and len({x['id'] for x in raw})==len(raw),'ITEM_ID')
    amap={}; gmap={}; delivery=[]
    for x in raw:
        require(set(x)<={'id','owner','kind','goal','depends','artifact','artifactType','gate'},'PLAN_ITEM_SHAPE')
        require(x.get('owner') in members and x.get('kind') in work['allowedKinds'] and isinstance(x.get('goal'),str) and bool(x['goal'].strip()),'ITEM_OWNER_KIND_GOAL')
        require(isinstance(x.get('depends'),list) and all(isinstance(d,list) and len(d)==2 and ids(d[0]) and d[1] in ('artifact','gates','done') for d in x['depends']),'DEPENDENCIES_SHAPE')
        k=x['kind'];typ=x.get('artifactType')
        if k=='produce':
            require(typ in expected and x['owner']==expected[typ] and typ not in amap and ids(x.get('artifact')) and x.get('gate') is None,'OUTPUT_TYPE_OWNER')
            amap[typ]=x
        elif k in ('review','test'):
            require(typ is None and ids(x.get('artifact')) and ids(x.get('gate')),'GATE_ITEM_SHAPE')
            key=(x['artifact'],x['gate']);require(key not in gmap,'DUPLICATE_GATE');gmap[key]=x
        else:
            require(typ is None and x.get('artifact') is None and x.get('gate') is None and x['owner']==work['deliveryOwner'],'DELIVERY_SHAPE')
            delivery.append(x)
    require(set(amap)==set(expected) and len({x['artifact'] for x in amap.values()})==len(amap),'REQUIRED_ARTIFACTS')
    require(len(delivery)==1 and delivery[0]['id']==proposal['deliveryItem'],'DELIVERY_ITEM')
    require(set(gmap)=={(x['artifact'],g) for typ,x in amap.items() for g in qg[typ]},'REQUIRED_GATES')
    for typ,x in amap.items():
        for g,rule in qg[typ].items():
            a=gmap[(x['artifact'],g)]
            require(a['kind']==rule['kind'] and a['owner'] in rule['eligible'],'GATE_BINDING')
    for typ,deps in work['requiredArtifactDeps'].items():
        require(all([amap[d]['id'],'gates'] in amap[typ]['depends'] for d in deps),'REQUIRED_ARTIFACT_DEPENDENCY')
    for typ,deps in work['testPreconditions'].items():
        for g,rule in qg[typ].items():
            if rule['kind']=='test':
                a=gmap[(amap[typ]['artifact'],g)]
                require(all([amap[d]['id'],'gates'] in a['depends'] for d in deps),'REQUIRED_TEST_PRECONDITION')
    config=deepcopy(team);config.update(revision=work['snapshotRevision'],
        gates={typ:{g:r['kind'] for g,r in gs.items()} for typ,gs in qg.items()},
        gateBindings={typ:{g:r['eligible'] for g,r in gs.items()} for typ,gs in qg.items()},
        workRules={**deepcopy(work['workRules']),
          'approvedArtifacts':{x['artifact']:{'type':typ,'owner':x['owner']} for typ,x in amap.items()}})
    source=digest({'team':team,'work':work})
    items=[]
    for n in raw:
        k=n['kind'];typ=n.get('artifactType'); m=members[n['owner']]
        allowed={'read-input','submit'}
        if k=='produce' and typ in ('code','repair-code','design','reproduction'):allowed|={'write-own','test'}
        if k=='review':allowed.add('review')
        if k=='test':allowed|={'test','write-own'}
        if k=='delivery':allowed.add('deliver')
        require(allowed<=set(m['capabilities']),'ROLE_CAPABILITY_MISSING')
        access='write' if 'write-own' in allowed or not m['trustedReadReported'] else 'read'
        items.append({'itemId':n['id'],'owner':n['owner'],'kind':k,'depends':n['depends'],'artifact':n.get('artifact'),
            'artifactType':typ,'gate':n.get('gate'),'requiredDecision':None,'acceptanceCases':work['acceptanceCases'].get(typ,[]) if k=='produce' else [],
            'contract':{'access':access,'allowed':sorted(allowed),'denied':['production-write','external-action','edit-other','grant-authority'],
                        'sourceRef':source,'scope':work['workId']+' authorized ordinary synthetic only; write-managed does not authorize extra writes','goal':n['goal']},
            'title':n['goal']})
    plan={'revision':proposal['revision'],'scopeSha256':source,'items':items}
    validate_plan(config,plan)
    # All actual proposed nodes must contribute to the final item, not merely be registered.
    by={x['itemId']:x for x in items};end=delivery[0]['id']
    # A 'gates' edge also depends on all actual gate nodes of that producer.
    # Check the effective relation rather than requiring redundant explicit
    # edges; reject cycles introduced by the implicit gate dependency.
    graph={}
    for k,x in by.items():
        deps={d for d,_ in x['depends']}
        for d,c in x['depends']:
            if c=='gates':
                aid=by[d]['artifact']
                deps.update(g['itemId'] for g in items if g['artifact']==aid and g['kind'] in ('review','test'))
        graph[k]=deps
    ancestors={}
    def prev(k,stack=frozenset()):
        require(k not in stack,'EFFECTIVE_GATE_CYCLE')
        if k in ancestors:return ancestors[k]
        a=graph[k]|{x for d in graph[k] for x in prev(d,stack|{k})}
        ancestors[k]=a;return a
    for k in graph:prev(k)
    require(ancestors[end]==set(by)-{end},'UNACCOUNTED_ITEM')
    return config,plan
