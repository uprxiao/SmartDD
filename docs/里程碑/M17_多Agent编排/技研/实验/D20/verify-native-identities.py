#!/usr/bin/env python3
"""Read only allowlisted session/turn metadata from exactly one D20 private native home."""
import pathlib,sys,json,hashlib
root=pathlib.Path(sys.argv[1]).resolve(strict=True)
assert str(root).startswith(('/private/tmp/willyou-d20-live.','/private/tmp/willyou-d20-repair.'))
ledger=json.loads(pathlib.Path(sys.argv[2]).read_text())
bindings={x['native_id']:x for x in ledger['nativeBindings']}
expected={x['native_turn_id']:x for x in ledger['turns'] if x.get('native_turn_id')}
assert all(bindings)
found_session=set();found_turn={}
result=[]
for p in root.glob('homes/*/sessions/**/*.jsonl'):
    meta=None; contexts=[]
    for n,line in enumerate(p.open(),1):
        try:r=json.loads(line)
        except ValueError:continue
        if r.get('type')=='session_meta':
            x=r['payload']; keys=('id','model_provider','cwd','cli_version','source')
            if meta is None:meta={k:x[k] for k in keys if k in x}
        if r.get('type')=='turn_context':
            x=r['payload'];keys=('turn_id','model','cwd','approval_policy','sandbox_policy')
            if x.get('turn_id') in expected: contexts.append({'line':n,**{k:x[k] for k in keys if k in x}})
    if not meta or meta.get('id') not in bindings:continue
    id=meta['id'];assert id not in found_session
    found_session.add(id);binding=bindings[id];assert meta['model_provider']=='d20_research'
    for c in contexts:
        t=c['turn_id'];assert c['model']=='gpt-6.1-sol' and expected[t]['task_id']==binding['task_id']
        assert c['cwd']==str(root/'work')
        if binding['profile_id']!='lead':assert c['approval_policy']=='never' and c['sandbox_policy']=={'type':'read-only'}
        assert t not in found_turn;found_turn[t]=id
    result.append({'pathRelativeToPrivateFixture':str(p.relative_to(root)),'journalSha256AtReadTime':hashlib.sha256(p.read_bytes()).hexdigest(),
       'session':meta,'m14Binding':binding,'contextsMatchingLedgerOnly':contexts})
assert found_session==set(bindings)
assert set(found_turn)==set(expected),(set(expected)-set(found_turn))
print(json.dumps({'verifiedNativeSessions':len(found_session),'verifiedNativeTurns':len(found_turn),'providerReportedModel':'gpt-6.1-sol','membersExceptLeadReadOnlyNoApprovals':True,
  'boundary':'local native journal metadata; not vendor physical-model attestation, billing, or raw journal export. Original main native journal is shared with explicit resume and hash is at final read time.', 'records':result},ensure_ascii=False,indent=2))
