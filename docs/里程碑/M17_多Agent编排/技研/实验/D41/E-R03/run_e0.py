"""Execute the frozen E0 scenarios and persist independent per-case evidence."""
from pathlib import Path
import argparse,hashlib,json,sys,time,traceback
from test_rules import CASES,Harness,reject
from candidate import ContractError
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--scratch',type=Path,required=True);ap.add_argument('--out',type=Path,required=True)
    a=ap.parse_args();a.scratch.mkdir(parents=True,exist_ok=False);a.out.mkdir(parents=True,exist_ok=False)
    root=Path(__file__).resolve().parent; contract=json.loads((root/'E0-contract.json').read_text())
    keys=[x[0] for v in contract['cases'].values() for x in v]
    assert __debug__ and len(keys)==len(set(keys)) and set(keys)==set(CASES)
    reject('fixture-check',lambda:(_ for _ in ()).throw(ContractError('fixture-check')))
    try:reject('should-fail',lambda:None)
    except AssertionError:pass
    else:raise AssertionError('oracle must reject missing negative')
    results=[]
    for key in keys:
        h=None;start=time.time_ns();raw={'id':key,'layer':contract['layer'],'startedNs':str(start)}
        try:
            h=Harness(a.scratch/(key+'.sqlite'));CASES[key](h);raw['status']='PASS'
        except BaseException as ex:
            raw.update(status='FAIL',error=repr(ex),traceback=traceback.format_exc())
        if h:
            try:raw['evidence']=h.evidence()
            except BaseException as ex:raw.update(status='FAIL',evidenceError=repr(ex))
            finally:h.host.close()
        raw['endedNs']=str(time.time_ns());file=a.out/(key+'.json');save(file,raw)
        results.append({'id':key,'status':raw['status'],'sha256':sha(file),'durationNs':str(int(raw['endedNs'])-start),'ref':file.name,
                        **({'error':raw.get('error',raw.get('evidenceError'))} if raw['status']=='FAIL' else {})})
        print(key,raw['status'],raw.get('error',''),flush=True)
    status={g:('PASS' if all(r['status']=='PASS' for r in results if r['id'].startswith(g+'-')) else 'FAIL') for g in contract['cases']}
    s={'layer':contract['layer'],'actualRoleCalls':0,'scenarioCount':len(results),'caseStatus':status,'results':results,
       'sourceSha256':{str(x.relative_to(root)) if x.is_relative_to(root) else '../'+x.name:sha(x) for x in [root/'E0-contract.json',root/'candidate.py',root/'run_e0.py',root/'test_rules.py',root.parent/'fixture.py']},
       'limits':['No native agents, model, production DB or semantic source-code classifier. This is execution of the frozen synthetic contract and fixture observations.']}
    save(a.out/'summary.json',s);print(json.dumps(status));return 0 if all(v=='PASS' for v in status.values()) else 1
if __name__=='__main__':sys.exit(main())
