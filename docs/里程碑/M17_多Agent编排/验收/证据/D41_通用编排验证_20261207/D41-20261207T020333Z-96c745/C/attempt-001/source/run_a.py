"""Run the frozen list of A scenarios. Output is research only."""
from pathlib import Path
import argparse
import hashlib
import json
import sys
import time
import traceback
from test_a import SCENARIOS, Harness, rejects
from candidate import ContractError
import test_a_addendum  # register supplementary scenarios
def hash_file(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v): p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def selftest():
    assert __debug__, 'assertions must be enabled'
    rejects('test', lambda:(_ for _ in ()).throw(ContractError('test')))
    try: rejects('wrong',lambda:None)
    except AssertionError: pass
    else: raise AssertionError('negative oracle did not fail')
    try: rejects('wrong',lambda:(_ for _ in ()).throw(ContractError('different')))
    except AssertionError: pass
    else: raise AssertionError('wrong failure accepted')
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--scratch',required=True,type=Path); ap.add_argument('--out',required=True,type=Path)
    a=ap.parse_args(); a.scratch.mkdir(parents=True,exist_ok=False); a.out.mkdir(parents=True,exist_ok=False)
    here=Path(__file__).resolve().parent
    plan=json.loads((here/'A-contract.json').read_text())
    add=json.loads((here/'A-addendum.json').read_text())
    for group,scenarios in add['cases'].items(): plan['cases'][group]+=scenarios
    keys=[x[0] for group in plan['cases'].values() for x in group]
    assert len(keys)==len(set(keys)) and set(keys)==set(SCENARIOS),(keys,list(SCENARIOS))
    selftest(); summary=[]
    for sid in keys:
        start=time.time_ns(); h=None; raw={'id':sid,'layer':'ISOLATED_RESEARCH_FIXTURE','startedNs':str(start)}
        try:
            h=Harness(a.scratch/f'{sid}.sqlite')
            SCENARIOS[sid](h)
            raw['status']='PASS'
        except BaseException as ex:
            raw['status']='FAIL'; raw['error']=repr(ex); raw['traceback']=traceback.format_exc()
        if h:
            try: raw['actual']=h.evidence()
            except Exception as ex:
                raw['evidenceError']=repr(ex); raw['status']='FAIL'
            finally: h.host.close()
        raw['endedNs']=str(time.time_ns())
        f=a.out/f'{sid}.json'; write(f,raw)
        summary.append({'id':sid,'status':raw['status'],'durationNs':str(int(raw['endedNs'])-start),'evidence':f.name,'sha256':hash_file(f),**({'error':raw.get('error',raw.get('evidenceError'))} if raw['status']=='FAIL' else {})})
        print(f"{sid}: {raw['status']}" + (f" {raw.get('error',raw.get('evidenceError'))}" if raw['status']=='FAIL' else ''),flush=True)
    stat={g:('PASS' if all(r['status']=='PASS' for r in summary if r['id'].startswith(g+'-')) else 'FAIL') for g in plan['cases']}
    write(a.out/'summary.json',{'layer':'ISOLATED_RESEARCH_FIXTURE','oracleSelfcheck':'PASS','scenarioCount':len(summary),'caseStatus':stat,
                               'sourceSha256':{x:hash_file(here/x) for x in ['A-contract.json','A-addendum.json','fixture.py','candidate.py','test_a.py','test_a_addendum.py','run_a.py']},'results':summary,
                               'actualRoleCalls':0})
    print(json.dumps(stat)); return 0 if all(v=='PASS' for v in stat.values()) else 1
if __name__=='__main__': sys.exit(main())
