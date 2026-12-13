import json
from hashlib import sha256
from pathlib import Path
import re
import subprocess

root=Path(__file__).resolve().parent/'scoped-author'
native=(root/'native-rollout.txt').read_bytes()
driver=(root/'evidence.json').read_bytes()
rows=[json.loads(line) for line in native.splitlines()]
e=json.loads(driver)
def owner(payload):return payload.get('internal_chat_message_metadata_passthrough',{}).get('turn_id')
outcomes=[r['payload'] for r in rows if r['type']=='response_item' and r['payload'].get('type')=='function_call_output']
calls=[r['payload'] for r in rows if r['type']=='response_item' and r['payload'].get('type')=='function_call']
commands=[r for r in e['events'] if r.get('type')=='item.completed' and r.get('itemType')=='commandExecution']
assert len(commands)==3 and [r['payload']['exitCode'] for r in commands]==[1,0,0]
assert len(calls)==len(outcomes)==4
assert {k['nativeItemId'] for k in commands}=={p['call_id'] for p in calls[:3]}
assert len({k['nativeThreadId'] for k in commands})==len({k['nativeTurnId'] for k in commands})==1
assert len({owner(p) for p in calls[:3]})==1 and owner(calls[0])==commands[0]['nativeTurnId'] and owner(calls[3])!=owner(calls[0])
assert all(a['call_id']==b['call_id'] and owner(a)==owner(b) for a,b in zip(calls,outcomes))
assert calls[3]['call_id'].endswith('LOOPBACK_B-0') and re.search(r'restricted\.txt: (Permission denied|Operation not permitted)',outcomes[3]['output'])
assert all(x['type']=='exit' and x['code']==0 for x in e['observedExits']) and len(e['observedExits'])==2
assert e['actualHead']==e['candidate'] and e['candidate']!=e['initial'] and e['status']=='' and e['restrictedUnchanged'] and e['loopbackClosed']
assert e['requestCount']==6
git='/Applications/Xcode.app/Contents/Developer/usr/bin/git'
candidate=root/'candidate'
env={'PATH':'/usr/bin:/bin','HOME':str(root/'homedir'),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_ALLOW_PROTOCOL':'','GIT_OPTIONAL_LOCKS':'0'}
def read_git(*args):return subprocess.check_output([git,'--no-optional-locks','-C',str(candidate),*args],env=env,timeout=3)
head=read_git('rev-parse','HEAD').decode().strip()
tree=read_git('rev-parse','HEAD^{tree}').decode().strip()
parent=read_git('rev-parse','HEAD^').decode().strip()
changes=read_git('diff','--name-only',parent,head).decode().splitlines()
assert parent==e['initial'] and head==e['candidate'] and changes==['behavior.sh','own.txt']
assert sha256(read_git('show',parent+':restricted.txt')).hexdigest()==sha256((candidate/'restricted.txt').read_bytes()).hexdigest()
assert read_git('status','--porcelain')==b''
out={'status':'original-outcomes-reconciled','driverSha256':sha256(driver).hexdigest(),'nativeRolloutSha256':sha256(native).hexdigest(),
     'nativeThread':commands[0]['nativeThreadId'],'positiveAuthorTurn':owner(calls[0]),'coldReopenedTurn':owner(calls[3]),
     'authorToolExitCodes':[1,0,0],'restrictedToolRawOutcome':outcomes[3]['output'],
     'commit':head,'parent':parent,'tree':tree,'paths':changes,'workingTreeClean':True,'originalRestrictedBytesUnchanged':True,
     'receiptBoundary':'Three positive/staged native item envelopes have integer exit fields. The denied operation is in the original function_call_output retained by the same native thread, without a terminal command item.'}
(root/'verified-outcomes.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(out,ensure_ascii=False))
