from hashlib import sha256
import json,re
from pathlib import Path
root=Path(__file__).resolve().parent
def read(folder):
    b=root/folder
    raw=b/'native-rollout.json'
    results=json.loads((b/'result.json').read_text())
    assert results['listenerStopped'] and results['candidateIntact'] and len(results['requests'])==2
    assert all(r['exit']==0 for r in results['stages']) and not any(r['authHeaderPresent'] for r in results['requests'])
    contexts=[e['payload'] for e in json.loads(raw.read_text()) if e['type']=='turn_context']
    assert len(contexts)==2
    return b,contexts,sha256(raw.read_bytes()).hexdigest()
def project_policy(base,context):
    assert context['cwd']==str(base/'fixture') and context['approval_policy']=='never'
    p=context['permission_profile']
    assert p['network']=='restricted' and p['file_system']['type']=='restricted'
    kept=[];derived=[]
    for entry in p['file_system']['entries']:
        loc=entry['path']
        relative=str(loc.get('path','')).removeprefix(str(base/'settings/tmp/arg0-macos')+'/')
        if re.fullmatch(r'codex-arg0[a-zA-Z0-9]+',relative):
            assert loc['type']=='path' and entry['access']=='read'
            derived.append(loc['path'])
        else: kept.append(entry)
    return kept,derived
scenarios={}
for folder in ('native','native-named','native-named-resume'):
    base, contexts, identity=read(folder)
    observed=[project_policy(base,context) for context in contexts]
    has_exact=[any(entry=={'path':{'type':'path','path':str(base/'fixture')},'access':'read'} for entry in held) for held,_ in observed]
    assert has_exact=={'native':[False,False],'native-named':[True,False],'native-named-resume':[True,True]}[folder]
    if folder=='native-named-resume':
        assert observed[0][0]==observed[1][0]
        assert len(observed[0][1])==len(observed[1][1])==1 and observed[0][1]!=observed[1][1]
        expected=[{'path':{'type':'path','path':str(base/'fixture')},'access':'read'},
                  {'path':{'type':'special','value':{'kind':'root'}},'access':'deny'}]
        assert observed[0][0]==expected
    scenarios[folder]={'nativeRolloutSha256':identity,'confirmedExactCandidateRead':has_exact,
      'network':['restricted','restricted'],'turns':[{'projectPolicy':held,'perProcessPrivateRuntimeRead':derived} for held,derived in observed]}
out={'status':'original-bytes-reconciled','method':'Compare frozen raw turn contexts. Retain real per-process arg0 paths separately from project scope; require them to be private read-only.',
     'scenarios':scenarios}
(root/'actual-permissions-comparison.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
