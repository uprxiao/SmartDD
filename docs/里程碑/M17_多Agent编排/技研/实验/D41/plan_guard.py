"""Research-only plan validation for actual role proposals, not an executor.

A separately frozen Work contract determines permissible producers, required
output kinds and applicable independent gates. A plan cannot reclassify the
required artifact types or declare a smaller delivery scope.
"""
from collections import Counter
class PlanInvalid(ValueError): pass
def check(ok,reason):
    if not ok: raise PlanInvalid(reason)
def validate(plan,contract):
    check(plan.get('workId')==contract['workId'],'WORK_ID')
    check(plan.get('scopeRef')==contract['scopeRef'],'SCOPE_REF')
    items=plan.get('items',[]); check(isinstance(items,list) and items,'EMPTY_PLAN')
    ids=[n.get('id') for n in items]
    check(all(isinstance(k,str) and k for k in ids) and len(set(ids))==len(ids),'ITEM_ID')
    by={n['id']:n for n in items}; ancestors={}
    for n in items:
        check(n.get('owner') in contract['members'],'OWNER')
        check(isinstance(n.get('goal'),str) and bool(n['goal'].strip()),'GOAL')
        deps=n.get('depends')
        check(isinstance(deps,list) and len(deps)==len(set(deps)) and set(deps)<=set(ids),'DEPENDENCY')
        out=n.get('outputType'); check(out in contract['outputOwners'] and n['owner'] in contract['outputOwners'][out],'OUTPUT_OWNER_OR_TYPE')
        check(isinstance(n.get('inputTypes'),list),'INPUTS')
    def visit(k,stack):
        check(k not in stack,'CYCLE')
        if k in ancestors:return ancestors[k]
        prev=set()
        for dep in by[k]['depends']: prev.add(dep); prev.update(visit(dep,stack|{k}))
        ancestors[k]=prev; return prev
    for k in by:visit(k,set())
    count=Counter(n['outputType'] for n in items)
    for out,want in contract['requiredOutputs'].items(): check(count[out]==want,'REQUIRED_OUTPUT_'+out)
    # This experiment permits exactly one producer of each mandatory artifact type.
    producers={n['outputType']:n for n in items if n['outputType'] in contract['requiredOutputs'] and n['outputType']!='delivery'}
    for n in items:
        prev_types={by[k]['outputType'] for k in ancestors[n['id']]}
        check(set(n['inputTypes'])<=prev_types,'MISSING_INPUT_DEPENDENCY')
    gate_items={}
    for n in items:
        gate=n.get('qualityGate')
        if gate is None: continue
        check(isinstance(gate,dict) and isinstance(gate.get('targets'),list) and gate.get('gate'),'GATE_SHAPE')
        check(n['outputType']=='review','GATE_OUTPUT')
        for typ in gate['targets']:
            check(typ in contract['gates'] and typ in producers,'GATE_TARGET')
            required=contract['gates'][typ]
            check(gate['gate'] in required and n['owner'] in required[gate['gate']],'GATE_ELIGIBILITY')
            p=producers[typ]; check(p['owner']!=n['owner'],'NOT_INDEPENDENT')
            check(p['id'] in ancestors[n['id']],'GATE_DEPENDENCY')
            key=(typ,gate['gate']); check(key not in gate_items,'DUPLICATE_GATE')
            gate_items[key]=n
    for typ,gs in contract['gates'].items():
        check(typ in producers,'GATE_TARGET_MISSING')
        used=[]
        for g in gs:
            key=(typ,g); check(key in gate_items,'GATE_MISSING')
            used.append(gate_items[key]['owner'])
        check(len(set(used))==len(used),'NOT_INDEPENDENT')
    end=by.get(plan.get('deliveryItem'))
    check(end is not None and end['outputType']=='delivery','DELIVERY_ITEM')
    check(all(n['id'] in ancestors[end['id']] or n['id']==end['id'] for n in items),'UNACCOUNTED_ITEM')
    for a,b in contract.get('mustPrecede',[]):
        check(a in producers and b in producers and producers[a]['id'] in ancestors[producers[b]['id']],'REQUIRED_PRODUCT_DEPENDENCY')
    return {'items':len(items),'graph':{k:sorted(v) for k,v in ancestors.items()},
            'gateBindings':{typ+':'+g:n['id'] for (typ,g),n in gate_items.items()},
            'deliveryItem':end['id'],'layer':'RESEARCH_PLAN_PREFLIGHT'}
