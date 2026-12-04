#!/usr/bin/env python3
"""Run each allowed distinct model at most once. Require exact prior local release before next."""
import argparse,json,subprocess,shutil,sys,pathlib
from pathlib import Path
a=argparse.ArgumentParser()
for n in ('root','input','old','r11','r12','helper','agy','probe'):a.add_argument('--'+n,type=Path,required=True)
v=a.parse_args();root=v.root.resolve();assert str(root).startswith('/private/tmp/m17-');models=['gemini-3.6-flash','gemini-4-carbon','gemini-4-argon','gemini-4-hydrogen']
previous=[];records=[]
def save(): (root/'sequence-ledger.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
for idx,model in enumerate(models,1):
    out=root/f'attempt-{idx:03d}';out.mkdir();src=out/'agy_r13_distinct.py';shutil.copy2(v.probe,src)
    cmd=[sys.executable,str(src),'--root',str(root),'--out',str(out),'--input',str(v.input),'--old',str(v.old),'--prior',str(v.r11/'attempt-001'),'--prior2',str(v.r11/'attempt-002'),'--r12',str(v.r12),'--helper',str(v.helper),'--agy',str(v.agy),'--model',model,'--previous',*[str(p) for p in previous]]
    record={'ordinal':idx,'distinctModel':model,'attempt':out.name,'command':cmd,'state':'started-once'};records.append(record);save();print(json.dumps(record,ensure_ascii=False),flush=True)
    with (out/'stdout.txt').open('wb') as o,(out/'launcher-stderr.txt').open('wb') as e:
        p=subprocess.run(cmd,stdout=o,stderr=e)
    (out/'exit.txt').write_text(str(p.returncode)+'\n')
    if not (out/'result.json').exists():
        record.update(state='probe-error-no-result-stop',exit=p.returncode);save();print(json.dumps(record,ensure_ascii=False),flush=True);break
    r=json.loads((out/'result.json').read_text());pg=r.get('process',{}).get('groupAfter',{})
    stopped=pg.get('state')=='stopped' and r.get('runtimeRemoved')
    record.update(state=r['status'],exit=p.returncode,modelPrompts=r.get('modelPrompts'),sessionId=r.get('sessionId'),operationId=r.get('operationId'),nativeGroupStopped=bool(stopped),permissionRequests=r.get('permissionRequests'),actualReadGrantCount=r.get('exactFixtureReadGrantCount'),assistantMarkerExact=r.get('assistantMarkerExact'),nativeStopReason=r.get('stopReason'))
    save();print(json.dumps(record,ensure_ascii=False),flush=True)
    if r['status']=='passed-positive-skill-native':
        print('FULL_POSITIVE_STOP',flush=True);break
    if not stopped:
        print('UNPROVEN_CLEANUP_STOP',flush=True);break
    previous.append(out)
