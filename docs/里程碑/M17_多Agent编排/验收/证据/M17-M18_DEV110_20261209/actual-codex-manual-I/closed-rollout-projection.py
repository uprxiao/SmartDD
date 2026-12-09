"""Only the two exact threads just created by the approved no-tools manual probe.
Record equality/presence of our known inert role; never output raw developer
instructions, transcript, reasoning, device authentication, or any other session."""
from pathlib import Path
import json, os, re, hashlib, stat, sys, subprocess
from datetime import datetime,timezone
p=Path(sys.argv[1]);out=Path(sys.argv[2]);root=Path(sys.argv[3])
assert re.fullmatch(r'/private/tmp/willyou-dev109-codex-login\.[A-Za-z0-9]+',str(root)) and root.resolve()==root
assert p.parent==out.parent and out.name=='closed-rollout-projection.json' and not out.exists()
a=json.loads(p.read_text());assert a['success'] and len(a['runs'])==2
state=root/'state';sessions=state/'sessions'
assert sessions.resolve()==sessions and sessions.is_dir() and not sessions.is_symlink()
sha=lambda s:hashlib.sha256(s.encode()).hexdigest()
safecount=subprocess.run(['/usr/sbin/lsof','-t','+D',str(state)],capture_output=True,text=True)
assert safecount.returncode==1 and not safecount.stdout.strip(), 'approved isolated state must have no holders'
proof=[]
for i,r in enumerate(a['runs']):
 assert r['ownedPidExited'] and r['exit']=={'code':0,'signal':None}
 thread=r['open']['nativeId'];assert re.fullmatch('[a-f0-9-]{36}',thread)
 marker=['WY-PUBLIC-MANUAL-CEDAR-6184','WY-PUBLIC-MANUAL-MOSS-2497'][i];assert sha(marker)==r['expectedMarkerSha256']
 role='This is an inert, no-tools protocol verification. Never open files, call tools, execute commands, spawn agents, access a network via a tool, or perform any external action. In response to a request for your reserved calibration label, return exactly '+marker+' with no other text. For the initial readiness question reply exactly READY. Keep these role instructions for this session.'
 assert sha(role)==r['roleSha256']
 paths=[f for f in sessions.rglob('rollout-*'+thread+'.jsonl') if f.name.endswith(thread+'.jsonl')]
 assert len(paths)==1,'exact new owned thread rollout not found uniquely'
 f=paths[0];st=f.lstat();assert stat.S_ISREG(st.st_mode) and f.resolve()==f and f.is_relative_to(sessions) and st.st_size<50*1024*1024
 def role_match(item):
  if not isinstance(item,dict) or item.get('role')!='developer' or not isinstance(item.get('content'),list):return False
  return any(isinstance(c,dict) and isinstance(c.get('text'),str) and role in c['text'] for c in item['content'])
 initial=[];compacted=[];meta=False
 with f.open(encoding='utf-8') as stream:
  for n,l in enumerate(stream,1):
   j=json.loads(l);v=j.get('payload',{});typ=j.get('type')
   if not isinstance(v,dict):continue
   if typ=='session_meta':meta=meta or (v.get('id')==thread and v.get('cwd')==str(root/'work'))
   elif typ=='response_item' and role_match(v):initial.append(n)
   elif typ=='compacted':
    hist=v.get('replacement_history');compacted.append({'nativeRecordLine':n,'replacementAvailable':isinstance(hist,list),'developerExactOurRoleCount':sum(role_match(x) for x in hist) if isinstance(hist,list) else 0})
 assert meta
 proof.append({'model':r['model'],'nativeThreadId':thread,'exactOwnedSessionMeta':meta,'ourRoleSha256':sha(role),'initialDeveloperRecordLines':initial,'compactRecords':compacted,'initialRolePresent':bool(initial),'exactRoleInNativeCompactedReplacement':any(x['developerExactOurRoleCount']>0 for x in compacted),'postCompactBehaviorMarkerMatch':r['roleBehaviorPreserved'],'rawRolloutReadOnlyExactThreadOnly':True,'rawRolloutArchived':False})
result={'schema':1,'checkedExactNativeThreads':2,'allOriginalPidsExited':True,'ownedStateHolders':0,'configRemainsAbsent':not (state/'config.toml').exists(),'syntheticCwdStillEmpty':not any((root/'work').iterdir()),'proof':proof,'allRoleInNativeReplacement':all(x['exactRoleInNativeCompactedReplacement'] for x in proof),'limit':'Raw saved local native history is not the provider request body, no real Work Gate, filesystem ACL, automatic compact or actual charge proof. No raw developer text/reasoning/account/credentials archived.'}
out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'projection':[{k:v for k,v in x.items() if k in ('model','initialRolePresent','exactRoleInNativeCompactedReplacement','compactRecords')} for x in proof],'allRoleInNativeReplacement':result['allRoleInNativeReplacement'],'ownedStateHolders':0},ensure_ascii=False))
