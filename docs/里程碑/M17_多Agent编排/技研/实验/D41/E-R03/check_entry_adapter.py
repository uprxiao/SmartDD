"""Synthetic adapter smoke for the fixed authorized Work contracts, not a manager result."""
import argparse,json
from pathlib import Path
from copy import deepcopy
from compile_plan import compile_plan
from candidate import ContractError,digest
def J(p):return json.loads(p.read_text())
def make(w):
    items=[];g={}
    f={}
    # Fixed test proposal assembled only for validation; actual role never sees it.
    for typ,actor in w['expectedArtifacts'].items():
        aid='art-'+typ; f[typ]='p-'+typ
        deps=[['p-'+d,'gates'] for d in w['requiredArtifactDeps'].get(typ,[])]
        items.append(dict(id=f[typ],owner=actor,kind='produce',goal='fixture '+typ,depends=deps,artifact=aid,artifactType=typ,gate=None))
        for gate,rule in w['qualityGates'][typ].items():
            gid='g-'+typ+'-'+gate
            deps=[[f[typ],'artifact']]
            deps += [['g-'+typ+'-'+other,'done'] for other in w['workRules'].get('gateOrder',{}).get(typ,{}).get(gate,[])]
            if rule['kind']=='test':deps += [['p-'+d,'gates'] for d in w['testPreconditions'].get(typ,[])]
            items.append(dict(id=gid,owner=rule['eligible'][0],kind=rule['kind'],goal='fixture '+gate,depends=deps,artifact=aid,artifactType=None,gate=gate))
    items.append(dict(id='end',owner=w['deliveryOwner'],kind='delivery',goal='fixture final',depends=[[f[d],'gates'] for d in f],artifact=None,artifactType=None,gate=None))
    return dict(workId=w['workId'],scopeRef=w['scopeRef'],revision=1,deliveryItem='end',items=items)
def reject(code,fn):
    try:fn()
    except ContractError as e:assert str(e)==code,(code,str(e));return code
    raise AssertionError('expected '+code)
def main():
    a=argparse.ArgumentParser();a.add_argument('--input',type=Path,required=True);a.add_argument('--out',type=Path,required=True);args=a.parse_args()
    result=[]
    for arm in ('software','content'):
        base=args.input/arm/'input';t=J(base/'team-config.json')
        for w in J(base/'work-contracts.json')['works']:
            p=make(w);c,cp=compile_plan(t,w,p)
            misses=[]
            bad=deepcopy(p);bad['scopeRef']='wrong'
            misses.append(reject('APPROVAL_SCOPE_MISMATCH',lambda:compile_plan(t,w,bad)))
            bad=deepcopy(p);bad['reviewMode']='DEFAULT_SKIP'
            misses.append(reject('PROPOSAL_SHAPE',lambda:compile_plan(t,w,bad)))
            if w['workRules'].get('gateOrder'):
                bad=deepcopy(p);next(x for x in bad['items'] if x['kind']=='test')['depends']=[d for d in next(x for x in bad['items'] if x['kind']=='test')['depends'] if d[1]!='done']
                misses.append(reject('GATE_ORDER_MISSING',lambda:compile_plan(t,w,bad)))
                # Explicit edges are acyclic, but spec completion now waits
                # for code whose own preparation waits for spec gates.
                bad=deepcopy(p)
                next(x for x in bad['items'] if x['id']=='g-spec-scope-check')['depends'].append(['p-code','gates'])
                misses.append(reject('EFFECTIVE_GATE_CYCLE',lambda:compile_plan(t,w,bad)))
            result.append({'workId':w['workId'],'configDigest':digest(c),'candidatePlanDigest':digest(cp),'fixtureNodeCount':len(cp['items']),'negativeChecks':misses})
    args.out.write_text(json.dumps({'layer':'SYNTHETIC_ADAPTER_SMOKE','actualRoleCalls':0,'results':result},ensure_ascii=False,indent=2)+'\n')
    print('4 authorized work contracts positive; '+str(sum(len(x['negativeChecks']) for x in result))+' negative checks; fixture only')
if __name__=='__main__':main()
