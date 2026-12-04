#!/usr/bin/env python3
"""R11 observed native receipts -> candidate immutable usage ledger; offline only."""
import argparse, hashlib, json, sqlite3, tempfile
from pathlib import Path

def canonical(x): return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'))
def digest(x): return hashlib.sha256(canonical(x).encode()).hexdigest()
def read(path): return json.loads(path.read_text())
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()

a=argparse.ArgumentParser()
a.add_argument('--round',type=Path,required=True)
a.add_argument('--out',type=Path,required=True)
a=a.parse_args(); root=a.round.resolve(strict=True)
assert not a.out.exists()
rows=[]
def add(path, provider, op, state, usage, estimated=None, estimate_basis=None, session=None, turn=None):
    assert state in ('terminal','unknown')
    assert state=='terminal' or usage is None
    if usage is not None: assert all(v is None or type(v) is int and v>=0 for v in usage.values())
    rows.append({'provider':provider,'operation':op,'session':session,'turn':turn,'state':state,
        'usage':usage,'clientEstimateUSD':estimated,'estimateBasis':estimate_basis,'actualBillingUSD':None,
        'source':str(path.relative_to(root)),'sourceSHA256':sha(path)})

def codex_usage(u):
    return {k:u[k] for k in ('totalTokens','inputTokens','outputTokens','cachedInputTokens','cacheWriteInputTokens','reasoningOutputTokens')}
for x in ('single-A','multi-A','multi-B','multi-C'):
    f=root/'workflow/real-001'/x/'receipt.json';r=read(f)
    assert r['terminal'] and r['status']=='completed'
    actual=[u for u in r['usage'] if u['threadId']==r['threadId'] and u['turnId']==r['turnId']]
    assert actual and actual[-1]['tokenUsage']['last']
    add(f,'codex',x,'terminal',codex_usage(actual[-1]['tokenUsage']['last']),session=r['threadId'],turn=r['turnId'])
for x in ('single-review','multi-review'):
    f=root/'workflow/real-001'/x/'receipt.json';r=read(f)
    assert r['terminal'] and r['passed']
    u=r['usage'];specific={k:u.get(k) for k in ('input_tokens','output_tokens','cache_creation_input_tokens','cache_read_input_tokens')}
    specific['thinking_tokens']=u.get('output_tokens_details',{}).get('thinking_tokens')
    add(f,'claude',x,'terminal',specific,r.get('nativeEstimate'),'client-estimate-not-provider-billing',r['sessionId'])
f=root/'reasoning/receipt-summary.json';r=read(f)
for row in r['rows']:
    assert row['terminalStatus']=='completed'
    add(f,'codex','reasoning-'+row['role'],'terminal',codex_usage(row['lastNativeUsage']),session=row['nativeThreadId'],turn=row['nativeTurnId'])
f=root/'workflow/rework-real-001/rework-old-review/receipt.json';r=read(f)
assert not r['terminal']
add(f,'claude','rework-old-review','unknown',None,session=r.get('sessionId'))
for x in ('attempt-001','attempt-002'):
    f=root/'agy'/x/'result.json';r=read(f)
    result=r['promptResultBeforeCleanup'];usage=result.get('usage') if result else None
    if usage is not None:
        assert result['stopReason']=='end_turn'
        specific={k:usage[k] for k in ('totalTokens','inputTokens','outputTokens','cachedReadTokens','cachedWriteTokens','thoughtTokens')}
        add(f,'agy','agy-'+x,'terminal',specific,session=r['sessionId'],turn=str(r['promptRpcId']))
    else:
        assert r['status']=='unknown-no-native-terminal'
        add(f,'agy','agy-'+x,'unknown',None,session=r['sessionId'],turn=str(r['promptRpcId']))
assert len(rows)==12 and len({(x['provider'],x['operation']) for x in rows})==12

# Namespace operation, not just a display model or mutable task ID. Unknown is a real row.
with tempfile.TemporaryDirectory(prefix='m17-usage-',dir='/private/tmp') as tmp:
    p=Path(tmp)/'candidate.sqlite'
    with sqlite3.connect(p) as db:
        db.execute('create table usage (key text primary key, receipt_sha text not null, receipt_json text not null)')
        db.execute('create table conflict (key text, receipt_sha text, primary key(key,receipt_sha))')
        def accept(row):
            key=row['provider']+':'+row['operation'];h=digest(row)
            prior=db.execute('select receipt_sha from usage where key=?',(key,)).fetchone()
            if prior:
                if prior[0]==h:return 'duplicate'
                db.execute('insert or ignore into conflict values (?,?)',(key,h));return 'conflict'
            db.execute('insert into usage values (?,?,?)',(key,h,canonical(row)));return 'accepted'
        first=[accept(r) for r in rows]
        replay=[accept(r) for r in rows]
        assert first==['accepted']*12 and replay==['duplicate']*12
        synthetic=json.loads(canonical(rows[0]));synthetic['usage']['totalTokens']+=1
        assert accept(synthetic)=='conflict' and accept(synthetic)=='conflict'
        db.commit()
        assert db.execute('select count(*) from usage').fetchone()[0]==12
        assert db.execute('select count(*) from conflict').fetchone()[0]==1
    with sqlite3.connect(p) as db:
        persisted=[json.loads(x[0]) for x in db.execute('select receipt_json from usage order by key')]
        assert len(persisted)==12
        assert {digest(r) for r in persisted}=={digest(r) for r in rows}
        assert db.execute('select count(*) from conflict').fetchone()[0]==1
    assert sum(r['state']=='unknown' for r in persisted)==2

by={}
for r in persisted:
    provider=r['provider']
    group=by.setdefault(provider,{'issued':0,'terminalWithUsage':0,'unknown':0,'nativeFieldsSum':{},'actualBillingUSD':None,'clientEstimateUSD':[]})
    group['issued']+=1
    if r['state']=='unknown':
        group['unknown']+=1
        assert r['usage'] is None
        continue
    group['terminalWithUsage']+=1
    for key,value in r['usage'].items():
        if value is None:continue
        group['nativeFieldsSum'][key]=group['nativeFieldsSum'].get(key,0)+value
    if r['clientEstimateUSD'] is not None:group['clientEstimateUSD'].append(r['clientEstimateUSD'])
assert by['codex']['nativeFieldsSum']['totalTokens']==79737
assert by['claude']['nativeFieldsSum']['input_tokens']==3858
assert by['agy']['nativeFieldsSum']['totalTokens']==10297
out={'classification':'R11 actual receipt normalization candidate (offline replays and synthetic conflicting receipt test, no provider calls)',
     'inputSubset':'workflow single/multi + first rework timeout; reasoning three; AGY two; excludes later independent groups',
     'rows':persisted,'byNativeProvider':by,'sameReceiptReplaysDeduplicated':12,'syntheticConflictCount':1,
     'unknownPreserved':2,'allBillingAuthorityVerified':False,'hardUSDLimitCanBeGuaranteed':False,
     'candidateDispatchRule':{'noConfiguredHardMoneyLimit':'report native usage/unknown, no fictitious actual cost',
         'configuredHardMoneyLimitWithoutVerifiableUsageOrReservation':'block next dispatch, preserve already-running/unknown receipt'},
     'formalPassed':0,'limitations':['Codex last per-turn avoids cumulative thread double count','Do not mix unlike provider totals or estimate into actual billing','Usage reported by native tool is not independent vendor billing proof','Unknown-to-later-terminal reconciliation needs separately verified event and identity; this immutable observation probe does not test that transition','No actual production ledger or hard budget enforcement']}
a.out.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
