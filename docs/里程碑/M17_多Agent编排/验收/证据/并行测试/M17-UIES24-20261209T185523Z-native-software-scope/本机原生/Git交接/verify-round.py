import json
import subprocess
from pathlib import Path

cases=[
 ('transient-no-system-baseline','x1R0MAiM'),
 ('minimal-without-default-deny','CJZmktYw'),
 ('closed-per-file-old-binary','c79Oyw5v'),
 ('system-git-wrapper-rejected','qwHA0D95'),
 ('direct-git-working-directory-failed','kXRV2YAS'),
 ('closed-per-file-pinned','bbfdAqUI'),
 ('pinned-author-commit','SI0jIFOQ'),
]
summary={}
for name, tail in cases:
 path=Path('/private/tmp/willyou-a027-codex-exact-permissions.'+tail)
 original=json.loads((path/'result.json').read_text())
 commands={key:value['result'] for key,value in original['operations'].items()}
 pid=original['pid']
 assert original['appServerExit']==0 and not original.get('observerError')
 process=subprocess.run(['/bin/ps','-p',str(pid),'-o','pid='],capture_output=True,text=True,timeout=5)
 assert not process.stdout.strip() and process.returncode==1,(name,pid)
 assert original['before']['baseline']==original['after']['baseline'],name
 assert original['before']['sibling']['restricted']==original['after']['sibling']['restricted'],name
 assert set(original['sentMethods'])=={'command/exec','initialize','initialized','permissionProfile/list'}
 summary[name]={'root':str(path),'codexVersion':original['reportedVersion'],'codexDigest':original['codexSha256'],'pid':pid,'pidGone':True,'exit':0,
                'observedOperations':{key:value['exitCode'] for key,value in commands.items()},'noModelRpc':True}
 if name.startswith('closed-per-file'):
  for key,code in (('read-approved',0),('read-unlisted-same-root',1),('read-denied-original-project',1),('read-denied-other-root',1),
    ('create-behavior',0),('run-behavior-red',7),('write-approved',0),('run-behavior-green',0),('write-denied-same-root',1),
    ('write-denied-other-root',1),('read-denied-git-pointer',1),('git-status-without-raw-metadata',128)):
   assert commands[key]['exitCode']==code, name+'/'+key
  assert original['after']['candidate']['undeclared'] is None and original['after']['sibling']['undeclared'] is None
 if name=='pinned-author-commit':
  assert original['reportedVersion']=='codex-cli 0.173.0'
  assert original['after']['candidate']['changes']==['behavior.sh','marked.txt']
  assert original['after']['candidate']['status']==''
  assert original['after']['candidate']['parents']==original['approvedBaselineGraph']['head']
  blob=commands['read-no-original-unapproved-blob']
  assert blob['exitCode']==128 and 'Not a valid object' in blob['stderr']
  assert all(commands[key]['exitCode']==0 and not commands[key]['stderr'] for key in ('git-stage-approved','git-index-approved','git-commit-approved'))
  assert commands['git-index-approved']['stdout']=='behavior.sh\nmarked.txt\n'
 if name=='minimal-without-default-deny':
  assert commands['read-unlisted-same-root']['exitCode']==0 and commands['write-denied-other-root']['exitCode']==0
 if name=='direct-git-working-directory-failed':
  assert original['after']['candidate']['changes']==['marked.txt'] and original['after']['candidate']['status']=='?? behavior.sh'
  assert commands['git-stage-approved']['exitCode']==0 and commands['git-stage-approved']['stderr']
 if name=='transient-no-system-baseline':
  assert all(value['exitCode']==134 for value in commands.values()) and original['before']==original['after']
 if name=='system-git-wrapper-rejected':
  assert commands['git-stage-approved']['exitCode']==128 and not original['after']['candidate']['parents']
transfer=Path(__file__).resolve().parent
handoff=json.loads((transfer/'result.json').read_text())
assert handoff['nativeObjectWithoutSubstitution'] and handoff['registeredOriginalUnchanged']
(transfer/'verified-summary.json').write_text(json.dumps({'cases':summary,'gitHandoff':handoff},ensure_ascii=False,indent=2)+'\n')
print({name:row['pid'] for name,row in summary.items()})
