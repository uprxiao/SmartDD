#!/usr/bin/env python3
"""Allowlisted native session/turn identity extraction from one stopped private S root."""
import hashlib,json,pathlib,sqlite3,sys
root=pathlib.Path(sys.argv[1]).resolve(strict=True)
assert str(root).startswith('/private/tmp/willyou-d21-team-restart.')
assert (root/'evidence/prepare-crash-seam.json').is_file()
with sqlite3.connect(f'file:{root/"ledger.sqlite"}?mode=ro',uri=True) as db:
    db.row_factory=sqlite3.Row
    bindings={row['native_id']:dict(row) for row in db.execute('SELECT binding_id,task_id,native_id,native_confirmed_at FROM agent_bindings WHERE native_id IS NOT NULL')}
    turns={row['native_turn_id']:dict(row) for row in db.execute('SELECT task_id,turn_id,native_turn_id,status,source_kind,run_id FROM agent_turns WHERE native_turn_id IS NOT NULL')}
    tasks={row['id']:json.loads(row['selection_json']) for row in db.execute('SELECT tasks.id,agent_tasks.selection_json FROM tasks JOIN agent_tasks ON agent_tasks.task_id=tasks.id')}
    runs={row['run_id']:dict(row) for row in db.execute('SELECT run_id,binding_id,task_id,runner,pid,process_started_at,state FROM capability_runs')}
records=[];seen={}
for file in root.glob('homes/*/sessions/**/*.jsonl'):
    meta=None;contexts=[]
    for number,line in enumerate(file.open(),1):
        try:r=json.loads(line)
        except ValueError:continue
        payload=r.get('payload',{})
        if r.get('type')=='session_meta' and meta is None:
            meta={k:payload[k] for k in ['id','model_provider','cwd','cli_version','source'] if k in payload}
        elif r.get('type')=='turn_context' and payload.get('turn_id') in turns:
            contexts.append({'line':number,**{k:payload[k] for k in ['turn_id','model','cwd','approval_policy','sandbox_policy'] if k in payload}})
    if not meta or meta.get('id') not in bindings:continue
    binding=bindings[meta['id']]
    for ctx in contexts:
        turn=turns[ctx['turn_id']];rid=turn['run_id']
        assert turn['task_id']==binding['task_id'] and runs[rid]['binding_id']==binding['binding_id']
        assert ctx['model']==tasks[turn['task_id']]['model'];assert ctx['cwd'].startswith(str(root)+'/')
        assert meta['model_provider']=='d21_research'
        seen[ctx['turn_id']]={'native_id':meta['id'],'bindingId':binding['binding_id'],'M14TurnId':turn['turn_id'],'status':turn['status']}
    records.append({'pathRelativeToPrivateRoot':str(file.relative_to(root)),'journalSHA256':hashlib.sha256(file.read_bytes()).hexdigest(),'nativeMeta':meta,'M14Binding':binding,'contexts':contexts})
missing=sorted(set(turns)-set(seen))
print(json.dumps({'verifiedNativeTurnCount':len(seen),'M14StartedTurnsWithNativeId':len(turns),'missingNativeJournalTurnIds':missing,'allNativeIdentityVerified':not missing,
 'turnIdentity':seen,'nativeJournals':records,'boundary':'private local-native metadata only, not provider attestation or actual invoice'},ensure_ascii=False,indent=2))
if missing:sys.exit(1)
