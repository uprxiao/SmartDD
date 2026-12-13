from pathlib import Path
import hashlib
import json
import os
import re
import subprocess

p=Path(__file__).resolve().parent
base=Path('/private/tmp/willyou-a011-diagnostic-build.St3pTL8N')
source=p/'source'
e=p/'evidence'
main_source=Path('/Users/hx/hx/hxWork/SmartDD')
def sha(x):
    return hashlib.sha256(x.read_bytes()).hexdigest()
def posix(p):
    return p.as_posix()
def load(x):
    return json.loads(x.read_text())
dirs=['src','resources','drizzle','build','plugins','docs']
private={'src/main/core/bots/a073-method-digest.private.test.ts','src/main/core/bots/official-methods-fixture-release.private.ts'}
copied=[x for folder in dirs for x in (source/folder).rglob('*')
        if x.is_file() and posix(x.relative_to(source)) not in private and 'resources/fixture-distribution' not in str(x)]
assert len(copied)>2500
assert all(sha(x)==sha(base/'build-source'/x.relative_to(source)) for x in copied)
authority=['src/main/core/agent/managed-context.ts','src/main/core/bots/host-tools.ts','src/main/core/bots/context-runtime.ts',
           'src/main/core/bots/official-methods.ts','src/main/core/bots/launch-service.ts','src/main/core/bots/native-document-work.ts',
           'src/main/core/bots/native-profile-qualification.ts','src/main/core/bots/plan-service.ts']
assert all((source/x).is_file() and sha(source/x)==sha(main_source/x) for x in authority)
app=base/'package/mac-arm64/WillYou.app'
pkg=sha(app/'Contents/Resources/app.asar')
assert pkg=='cb3e355890d7548677b27d8c940e4cda94391a7ba8293e395f902bc5472c00cf'
a=load(e/'actual.json')
v=load(e/'vitest.json')
assert (v['numPassedTests'],v['numFailedTests'])==(1,0)
assert a['old']['identity']['bindingId']!=a['next']['identity']['bindingId']
assert a['old']['originalFiles'][0] is not None
assert a['stage']=='finished'
assert [x['mode'] for x in a['next']['actualAttachment']['pages']]==['partial-read','partial-read','full-read']
assert [x['offset'] for x in a['next']['actualAttachment']['pages']]==[0,32768,65536]
assert len({x['contextReceiptId'] for x in a['next']['actualAttachment']['pages']})==1
before=a['next']['zeroEffectsBeforeFullRead']
after=a['next']['after']
assert after['versions']==before['versions']+1 and after['beforeEffect']==before['beforeEffect']+1
assert all(after[name]==before[name] for name in ['attempts','tasks','turns','evidence'])
assert all(a['closed'][key]==0 for key in ['nativeActive','openUnknownTurns','queuedUnknownAdmissions','pendingPrepared','queuedDelegations','providers','secrets','directoryQueue'])
assert a['closed']['nativeProbe']==1 # in-memory qualified fixture only
assert a['closed']['nonterminalWorkRuns']==2
pids={int((e/'runner.pid').read_text()),a['hostPid']}
def is_present(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True
assert all(not is_present(pid) for pid in pids)
assert not list((p/'scratch').iterdir())
assert (e/'run.exit').read_text().strip()=='0'
archive=[p/name for name in ['original-fixture.ts','derive.py','advance.py','version-case.ts','collect.sh','audit.py']]
archive.extend(p/name for name in ['evidence/actual.json','evidence/vitest.json','evidence/run.log',
       'source/src/main/core/bots/a073-method-digest.private.test.ts','source/src/main/core/bots/official-methods-fixture-release.private.ts',
       'source/resources/fixture-distribution/bot-methods/manifest.json',
       'source/resources/fixture-distribution/bot-methods/code-review/CHECKS.md',
       'source/resources/fixture-distribution/bot-methods/code-review/NOTICE.json'])
m={'scope':'M17-A073 U/I. Correct package revision and new binding, offered-only and partly read attachment negative by actual Work services; inert native and approval fixture; no supplier or real native execution.',
   'session':85424,'package':{'root':str(app),'asarSha256':pkg,'electronBinarySha256':sha(app/'Contents/MacOS/WillYou')},
   'base':{'matchingCopiedInputs':len(copied),'currentWorktreeSourceSha256':{x:sha(source/x) for x in authority}},
   'cleanup':{'nativeCarrierInert':True,'allOwnedRunnerPidsExited':sorted(pids),'isolatedScratchRemoved':True,
       'liveTransportCalls':0,'pendingRunQueues':0,'workRunsWithoutFormalDelivery':2},
   'artifactsSha256':{posix(f.relative_to(p)):sha(f) for f in archive}}
(e/'manifest.json').write_text(json.dumps(m,indent=2)+'\n')
print(json.dumps(m,indent=2))
