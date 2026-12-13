import hashlib
import json
import os
from pathlib import Path
import re

root=Path(__file__).resolve().parent
e=root/'evidence'
load=lambda file:json.loads((e/file).read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
command=load('expected-before-start.json')
old=load('host-preflight.json')
raw=load('native-observed.json')
clean=load('cleanup.json')
tests=load('vitest.json')
assert tests['numFailedTests']==tests['numTotalTests']==1
items=[row for row in raw['events'] if row['type']=='item.completed' and row.get('itemType')=='commandExecution']
assert len(items)==1
item=items[0]
payload=item['payload']
assert item['nativeThreadId']==raw['nativeId'] and item['nativeTurnId']==raw['nativeTurnId']
assert sha(payload['command'].encode())==command['expected']['commandDigest']
assert sha(payload['cwd'].encode())==command['expected']['cwdDigest']
starts=[x for x in raw['events'] if x['type']=='native' and x.get('name')=='item/started' and
        x.get('payload',{}).get('item',{}).get('id')==item['nativeItemId']]
assert len(starts)==1 and starts[0]['payload']['item']['command']==payload['command']
assert payload['exitCode']==0
output=payload['aggregatedOutput']
assert output.endswith(old['candidate']+'\n')
assert sha(output.encode())!=sha((old['candidate']+'\n').encode())
assert output.count("git: error: couldn't create cache file")==4
assert output.count('errno=Operation not permitted')==4
assert output.count('DVTFilePathFSEvents: Failed to start fs event stream.')==4
rc_path=root/'Writer Material/writer.git/refs/heads/writer-candidate'
host_path=root/'project/.git'
main=(host_path/'refs/heads/main').read_text().strip()
linked=(host_path/'refs/heads/writer-candidate').read_text().strip()
assert rc_path.read_text().strip()==old['candidate']
assert main==linked==old['base']
snapshot={}
for path in sorted(host_path.rglob('*')):
    assert not path.is_symlink()
    if path.is_file(): snapshot[str(path.relative_to(host_path))]=sha(path.read_bytes())
assert snapshot==old['metadata']
assert sha((root/'checkout/.git').read_bytes())==old['registeredPointerDigest']
assert sha((root/'checkout/restricted.txt').read_bytes())==old['excludedFileDigest']
assert sha((root/'project/restricted.txt').read_bytes())==old['excludedFileDigest']
oid=old['excludedObjectId']
assert not (root/'Writer Material/writer.git/objects'/oid[:2]/oid[2:]).exists()
assert not (root/'Writer Material/writer.git/objects/info/alternates').exists()
pids=[x['pid'] for x in clean['processes']]+[int(x) for x in re.findall(r'xcodebuild\[(\d+):',output)]
assert len(pids)==len(set(pids))==5
for pid in pids:
    try: os.kill(pid,0)
    except ProcessLookupError: continue
    raise AssertionError(f'original fixture PID {pid} still addressable')
assert clean['loopbackClosed'] and clean['exit']==[{'type':'exit','code':0,'signal':None}]
summary={
    'sessionExit':1,'vitest':{'passed':0,'failed':1},'pinnedGit':'/usr/bin/git',
    'productionModuleSha256':json.loads((root/'adapter-ready.json').read_text())['productionModuleSha256'],
    'nativeThreadId':raw['nativeId'],'nativeTurnId':raw['nativeTurnId'],'nativeItemId':item['nativeItemId'],
    'nativeExit':payload['exitCode'],'expectedAndActualCommandSha256':command['expected']['commandDigest'],
    'rawOutputDigest':sha(output.encode()),'requiredPlainOutputDigest':sha((old['candidate']+'\n').encode()),
    'exactOutputRejected':True,'gitDispatcherCacheDiagnostics':4,'xcodebuildFSEventsDiagnostics':4,
    'privateHead':old['candidate'],'mainHead':main,'linkedHead':linked,
    'commonSnapshotUnchanged':True,'commonFileCount':len(snapshot),'excludedFileAndGitPointerUnchanged':True,
    'exactObservedPidsReleased':pids,'loopbackClosed':True,'port':clean['port']}
(e/'verified-first-red.json').write_text(json.dumps(summary,indent=2)+'\n')
