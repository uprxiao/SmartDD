#!/usr/bin/env python3
"""Materialize exact architect-authored pointer replacements, preserving all untouched fields."""
import json,sys,copy,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence';A=E/'artifacts';H=ROOT/'harness'
from host_state import freeze_artifact,accept,read
from phases import current
label=sys.argv[1];patch_path=A/(label+'.json');p=freeze_artifact(label,patch_path)
base=current('T01-B');b=read(base);old=copy.deepcopy(b)
schema=read(H/'09-arch-rework.schema.json');allow=set(schema['properties']['patches']['items']['properties']['path']['enum'])
seen=set()
for q in p['patches']:
 ptr=q['path'];assert ptr in allow and ptr not in seen and isinstance(q['replacement'],str) and q['replacement'].strip()
 seen.add(ptr);parts=ptr.strip('/').split('/');node=b
 for t in parts[:-1]:node=node[int(t)] if isinstance(node,list) else node[t]
 idx=int(parts[-1]) if isinstance(node,list) else parts[-1];assert isinstance(node[idx],str);node[idx]=q['replacement']
assert '/query_rules/7' in seen and any(x.startswith('/transactions/') for x in seen)
n=int(base.stem.split('-v')[-1])+1
b['design_version']='arch-composed-v'+str(n)
b['architecture_rework_history']=old.get('architecture_rework_history',[])+[{'previous':base.name,'previous_sha256':hashlib.sha256(base.read_bytes()).hexdigest(),'patch_operation':label,'patch_record':patch_path.name,'patch_sha256':hashlib.sha256(patch_path.read_bytes()).hexdigest(),'issue_responses':p['issue_responses'],'new_verification':p['new_verification']}]
dest=A/('arch-composed-v'+str(n)+'.json');dest.write_text(json.dumps(b,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
accept('T01-B',label,dest,'exact original architect targeted repair; mandatory new version review')
print(dest)
