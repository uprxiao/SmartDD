from pathlib import Path
import argparse,hashlib,json,sys,time,traceback
from test_c import CASES
from test_a import Harness
from run_a import selftest
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,v): p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--scratch',required=True,type=Path); ap.add_argument('--out',required=True,type=Path)
    a=ap.parse_args(); a.scratch.mkdir(parents=True,exist_ok=False); a.out.mkdir(parents=True,exist_ok=False)
    s=Path(__file__).resolve().parent; cfg=json.loads((s/'C-contract.json').read_text())
    keys=[x[0] for g in cfg['cases'].values() for x in g]; assert len(set(keys))==len(keys) and set(keys)==set(CASES)
    selftest(); results=[]
    for sid in keys:
        start=time.time_ns(); h=None; raw={'id':sid,'layer':'ISOLATED_RESEARCH_FIXTURE','startedNs':str(start)}
        try: h=Harness(a.scratch/f'{sid}.sqlite'); CASES[sid](h); raw['status']='PASS'
        except BaseException as ex: raw.update(status='FAIL',error=repr(ex),traceback=traceback.format_exc())
        if h:
            try: raw['actual']=h.evidence()
            except Exception as ex: raw.update(status='FAIL',evidenceError=repr(ex))
            finally: h.host.close()
        raw['endedNs']=str(time.time_ns()); f=a.out/f'{sid}.json'; save(f,raw)
        results.append({'id':sid,'status':raw['status'],'sha256':sha(f),'evidence':f.name,'durationNs':str(int(raw['endedNs'])-start),**({'error':raw.get('error',raw.get('evidenceError'))} if raw['status']=='FAIL' else {})})
        print(f"{sid}: {raw['status']} {raw.get('error','')}".rstrip(),flush=True)
    stat={g:('PASS' if all(r['status']=='PASS' for r in results if r['id'].startswith(g+'-')) else 'FAIL') for g in cfg['cases']}
    save(a.out/'summary.json',{'layer':cfg['layer'],'scenarioCount':len(results),'caseStatus':stat,'actualRoleNeeded':cfg['actualRoleNeeded'],'actualRoleCalls':0,
        'sourceSha256':{k:sha(s/k) for k in ['candidate.py','fixture.py','test_a.py','test_a_addendum.py','run_a.py','test_c.py','C-contract.json','run_c.py']},'results':results})
    print(json.dumps(stat)); return 0 if all(s=='PASS' for s in stat.values()) else 1
if __name__=='__main__':sys.exit(main())
