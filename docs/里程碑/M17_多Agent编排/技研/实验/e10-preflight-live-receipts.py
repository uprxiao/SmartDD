#!/usr/bin/env python3
"""Candidate preflight contract evaluated offline against actual native receipt samples.
Only synthetic selection changes are injected; no credential values or model calls.
"""
import argparse, copy, hashlib, json
from pathlib import Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def load(p):return json.loads(p.read_text())
def dump(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
a=argparse.ArgumentParser();a.add_argument('--live-root',required=True,type=Path);a.add_argument('--out',required=True,type=Path);a=a.parse_args()
r=a.live_root.resolve(strict=True);o=a.out.resolve();assert str(r).startswith('/private/tmp/') or '验收/证据/并行测试/' in str(r)
o.mkdir(parents=True,exist_ok=True);assert not(o/'result.json').exists()
roots={k:r/(k+'-attempt-001') for k in ('codex','claude','agy')}
src={}
for k,p in roots.items():
    mf=load(p/'manifest.json')
    for x in mf['files']:
        f=p/x['path'];assert f.exists() and sha(f)==x['sha256'] and f.stat().st_size==x['bytes'],f
    src[k]={'manifest':sha(p/'manifest.json'),'result':sha(p/'result.json')}
c=load(roots['codex']/'result.json');cl=load(roots['claude']/'result.json');g=load(roots['agy']/'result.json')
cl_rows=[]
for line in (roots['claude']/'stdout.jsonl.txt').read_text().splitlines():
    try:cl_rows.append(json.loads(line))
    except ValueError:pass
cl_init=next(x for x in cl_rows if x.get('type')=='system' and x.get('subtype')=='init')
cl_final=[x for x in cl_rows if x.get('type')=='result'][-1]
assert cl_init['session_id']==cl_final['session_id']
cl_mark=cl['marker'];assert any(cl_mark in x.get('message',{}).get('content',[{}])[-1].get('text','') for x in cl_rows if x.get('type')=='assistant' and x.get('message',{}).get('content')) or cl_mark in cl_final.get('result','')
assert cl_mark not in load(roots['claude']/'command.json')['command'][-1]
c_rows=load(roots['codex']/'codex-rpc-redacted.json')
c_prompt=next(x['message'] for x in c_rows if x['direction']=='out' and x['message'].get('method')=='turn/start')
assert c['marker'] not in json.dumps(c_prompt) and c_prompt['params']['threadId']==c['threadId']
c_done=[x['message'] for x in c_rows if x['direction']=='in' and x['message'].get('method')=='turn/completed' and x['message'].get('params',{}).get('turn',{}).get('id')==c['nativeTurnId']]
assert len(c_done)==1 and c_done[0]['params']['turn']['status']=='completed'
grows=load(roots['agy']/'acp-redacted.json')
gcommands=[];gusage=[]
for row in grows:
    if row['direction']!='in':continue
    u=row['message'].get('params',{}).get('update',{})
    if u.get('sessionUpdate')=='available_commands_update':gcommands.extend(x.get('name') for x in u.get('availableCommands',[]))
    if u.get('sessionUpdate')=='usage_update':gusage.append(u)
assert 'm17-proof' in gcommands
# Source hash freezes actual command/provider/skill revision; physical identity remains
# unknown where the native model field or provider route is not direct proof.
def profile(k):return sha(roots[k]/'command.json')
samples={
 'codex':dict(profile='codex-test',frozenConfig=profile('codex'),actualSession=c['threadId'],nativeTurn=c['nativeTurnId'],completed=c['turnStatus']=='completed',
              skillProof=c['markerMatch'],reportedModel=c['nativeThreadPolicy']['model'],physicalIdentity='unknown-opaque-gateway',
              tokens=c['tokenUsageUpdates'][-1]['tokenUsage']['total'],cost=None,
              strongReadOnly='native startup policy + separate named sandbox primitive; not model-tool enforcement'),
 'claude':dict(profile='claude-test',frozenConfig=profile('claude'),actualSession=cl_init['session_id'],nativeTurn='native result same session',completed=cl['status']=='passed',
               skillProof=cl['markerMatch'] and 'm17-research:proof' in cl_init.get('skills',[]),reportedModel=cl['nativeModelReceipts'][-1],
               physicalIdentity='reported-by-client-no-independent-provider-proof',
               tokens=cl_final.get('usage'),cost=None,nativeEstimate=cl['nativeReportedCost'],nativeEstimateBasis=cl['modelUsage'][cl['requestedModel']].get('costBasis'),
               strongReadOnly='tools disabled; not OS sandbox enforcement'),
 'agy':dict(profile='agy-test',frozenConfig=profile('agy'),actualSession=g['sessionId'],completed=False,skillProof=False,catalogueProof='m17-proof' in gcommands,
            reportedModel=g['requestedAndConfiguredModel'],physicalIdentity='unknown-no-terminal-receipt',tokens=None,cost=None,contextUsageUpdate=gusage,
            strongReadOnly='not verified',reason=g['promptError'])
}
# Candidate preflight rule; user product defaults and strict strategy still separate D04.
def evaluate(slots,configured,require=2,strict=False,require_strong=False,hard_cost=False):
    reasons=[]
    if len(slots)!=require:reasons.append('slot-count')
    sessions=set()
    for s in slots:
        if not s.get('actualSession') or s['actualSession'] in sessions:reasons.append('duplicate-or-missing-session')
        sessions.add(s.get('actualSession'))
        if s.get('frozenConfig')!=configured.get(s['profile']):reasons.append('stale-config')
        if not s.get('completed'):reasons.append('model-terminal-unknown')
        if not s.get('skillProof'):reasons.append('required-skill-unproved')
        if strict and not s.get('physicalIdentity','').startswith('provider-attested:'):reasons.append('strict-model-identity-unproved')
        if require_strong and s.get('strongReadOnly')!='actual-model-tool-enforcement-attested':reasons.append('strict-tool-access-unproved')
        if hard_cost and s.get('cost') is None:reasons.append('hard-cost-unproved')
    return {'ready':not reasons,'reasons':sorted(set(reasons))}
cfg={x['profile']:x['frozenConfig'] for x in samples.values()};co=samples['codex'];cla=samples['claude'];agy=samples['agy']
checks=[]
def check(id,slots,expected,reason=None,**kwargs):
    v=evaluate(slots,kwargs.pop('configured',cfg),**kwargs)
    ok=v['ready']==expected and (not reason or reason in v['reasons'])
    checks.append(dict(id=id,status='passed' if ok else 'failed',result=v,requiredReason=reason));assert ok,(id,v)
check('P01',[],False,'slot-count')
check('P02',[co],False,'slot-count')
check('P03',[co,cla],True)
check('P04',[co,cla],False,'strict-model-identity-unproved',strict=True)
check('P05',[co,co],False,'duplicate-or-missing-session')
check('P06',[co,agy],False,'model-terminal-unknown')
check('P07',[co,agy],False,'required-skill-unproved')
changed={**cfg,co['profile']:'explicit-synthetic-new-config-revision'}
check('P08',[co,cla],False,'stale-config',configured=changed)
check('P09',[co,cla],False,'strict-tool-access-unproved',require_strong=True)
check('P10',[co,cla],False,'hard-cost-unproved',hard_cost=True)
dump(o/'result.json',dict(scope='candidate gate over real native receipts and synthetic negative selection changes; no real Workflow run or product preflight',sources=src,samples=samples,checks=checks,
                        limits=['P03 only confirms two actual separate successful test sessions can satisfy this candidate non-strict slot check; they were not software reviewers.',
                                'P04 rejects strict physical model identity without trusted provider-attested metadata; reported aliases are insufficient.',
                                'The Antigravity context usage update is not billing tokens; unknown does not equal zero.',
                                'No API/credentials or external actions in this probe.']))
dump(o/'manifest.json',dict(files=[dict(path=x.name,bytes=x.stat().st_size,sha256=sha(x)) for x in sorted(o.iterdir()) if x.is_file() and x.name!='manifest.json']))
print('10/10 candidate preflight checks over actual receipt samples; 0 formal cases')
