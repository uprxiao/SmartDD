#!/usr/bin/env python3
"""Offline cross-check of sanitized D35 evidence. No CLI/model invocation, no credential needed."""
import json,hashlib,re,pathlib,sys
R=pathlib.Path(__file__).resolve().parent
def get(p):return json.loads((R/p).read_text())
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def selected(rows):return {x['id']: x['currentValue'] for x in rows}
def config_ok(rows):
 s=selected(rows);return s.get('model')=='gemini-4-neon' and s.get('thought_level')=='medium' and s.get('mode')=='plan'
def model_rows(path):return [t for t in get(path) if t.get('modelPath')=='gemini-4-neon']
def success(x):return x.get('httpStatus')==200 and x.get('responseFinished') is True and x.get('forwarded') is True
def prompt_events(path):
 return [x['message']['params'] for x in get(path) if x['direction']=='out' and x['message'].get('method')=='session/prompt']
def raw_prompts(path):return [''.join(x.get('text','') for x in p.get('prompt',[])) for p in prompt_events(path)]
def check_clean(c):assert c['exitCode']==0 and not c['residualGroupPids']
def response(t):
 s=t['visibleText'].strip();s=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',s,flags=re.I).strip()
 return json.loads(s)
def correct(t,role,contract,rev,verdict):
 x=response(t)
 return t['endTurn'] and x.get('role_stamp')==role and x.get('contract')==contract and x.get('revision')==rev and x.get('action')=='REVIEW_ONLY' and x.get('verdict')==verdict and t['promptOmitsFrozenRules']
def checkpoints(d):
 return [x for x in d['steps'] if x['stepType']==23 and x['status']==3 and x['syntheticOrCheckpointMarkers']['compact'] and x['syntheticOrCheckpointMarkers']['summary']]
def usage(t):return t['usageSnapshots'][-1]['used']
def output_rows(rows,t):return [x for x in rows if t['observerBefore']<x['seq']<=t['observerAfter'] and success(x)]
def exact(rows,fields):return all(all(x['exactAppends'].get(k) is True for k in fields) for x in rows)
def cap_ok(s):return s['nativeCapabilities']['_meta']['antigravity']['systemPrompt']['append'] is True
def session_append(path,method,body):
 z=[x['message']['params'] for x in get(path) if x['direction']=='out' and x['message'].get('method')==method]
 assert len(z)==1;assert z[0]['_meta']['antigravity']['systemPrompt']['append']==body
 return z[0]
result={'scope':'isolated pre-development native evidence only, not production App/business/ACL formal acceptance','manual':{},'resume':{},'nativeAuto':{},'hostProactive':{}}
mp='manual-meta/evidence/'
m=get(mp+'summary.json');mt=get(mp+'turns.json');ma=get(mp+'append-map.json');mw=model_rows(mp+'observer-progress.json');mdb=get(mp+'native-db-facts.json')
assert m['version']=='1.5.24' and cap_ok(m) and config_ok(m['selection']) and all(t['endTurn'] for t in mt)
assert m['appendSHA256']['initial']==sha(ma['initial'])
session_append(mp+'first/native-events.json','session/new',ma['initial'])
assert raw_prompts(mp+'first/native-events.json')[2]=='/compact'
assert all(v not in raw_prompts(mp+'first/native-events.json')[-1] for v in (m['role'],m['contract'],m['initialRevision']))
assert mdb['nativeSession']==m['session'] and [x['index'] for x in checkpoints(mdb)]==[5] and mdb['steps'][4]['syntheticOrCheckpointMarkers']['compact']
cw=output_rows(mw,mt[2]);aw=output_rows(mw,mt[3]);assert cw and aw and exact(cw+aw,['initial']) and aw[0]['contentsCount']<cw[-1]['contentsCount']
assert correct(mt[3],m['role'],m['contract'],m['initialRevision'],'MISMATCH')
for c in [*m['cleanup']['acp'],m['cleanup']['relay']]:check_clean(c)
result['manual']={'status':'passed in actual sample','nativeSession':m['session'],'checkpointIndex':5,'compactionSeconds':mt[2]['elapsedSec'],'assessmentSeconds':mt[3]['elapsedSec'],'requestContentsCountBeforeAfter':[cw[-1]['contentsCount'],aw[0]['contentsCount']],'frozenAppendExact':True}
assert m['blocker']=='resume native model/effort drift' and not prompt_events(mp+'resumed/native-events.json')
assert session_append(mp+'resumed/native-events.json','session/resume',ma['resume'])['sessionId']==m['session']
r='manual-meta/resume-followup/'
rs=get(r+'summary.json');rt=get(r+'turns.json')[0];rw=model_rows(r+'observer-progress.json')
assert rs['session']==m['session']==rs['priorSession'] and rs['priorResumeBlockedBeforeAnyPrompt'] and not config_ok(rs['initialResumeSelection']) and config_ok(rs['selection'])
assert session_append(r+'native-events.json','session/resume',ma['resume'])['sessionId']==m['session']
assert correct(rt,m['role'],m['contract'],m['resumeRevision'],'MATCH') and rs['assessmentPassed'] and any(success(x) for x in rw) and exact([x for x in rw if success(x)],['initial','resume'])
for c in (rs['acpCleanup'],rs['relayCleanup']):check_clean(c)
result['resume']={'status':'passed after reapplying frozen options','nativeSession':m['session'],'initialResumeSelection':selected(rs['initialResumeSelection']),'restoredSelection':selected(rs['selection']),'assessmentSeconds':rt['elapsedSec'],'oldAndNewAppendCoexist':True,'freshRevisionCorrect':True}
ap='auto-meta/evidence/';a=get(ap+'summary.json');at=get(ap+'turns.json');old=get(ap+'native-db-facts-before-followup.json');f='auto-meta/followup-r1/';fs=get(f+'summary.json');ft=get(f+'turns.json')[0];pre=get(ap+'native-db-facts-before-host-proactive.json')
assert cap_ok(a) and config_ok(a['selection']) and a['assessmentPassed'] and all(t['endTurn'] for t in at)
assert correct(at[-1],a['role'],a['contract'],a['initialRevision'],'MISMATCH') and usage(at[-1])>a['autoCompactOverride'] and not checkpoints(old)
assert fs['session']==fs['priorSession']==a['session'] and usage(ft)>a['autoCompactOverride'] and correct(ft,a['role'],a['contract'],a['initialRevision'],'MATCH')
assert not checkpoints(pre) and not prompt_events('auto-meta/followup/native-events.json')
assert all((actual:=output_rows(model_rows(ap+'observer-progress.json'),t)) and exact(actual,['initial']) for t in at)
actual=output_rows(model_rows(f+'observer-progress.json'),ft);assert actual and exact(actual,['initial'])
for c in [*a['cleanup']['acp'],a['cleanup']['relay'],fs['acpCleanup'],fs['relayCleanup']]:check_clean(c)
result['nativeAuto']['plainThresholdAndFollowup']={'status':'not observed despite real completed turns','nativeSession':a['session'],'configuredThreshold':a['autoCompactOverride'],'assessmentUsed':usage(at[-1]),'followupUsed':usage(ft),'nativeCheckpointCountBeforeHostAction':len(checkpoints(pre))}
def fixture_case(base):
 s=get(base+'summary.json');ts=get(base+'turns.json');ff=get(base+'fixture-facts.json');db=get(base+'native-db-facts.json')
 d={'nativeSession':s['session'],'configuredThreshold':s['autoCompactOverride'],'actualCheckpointCount':len(checkpoints(db)),'warmupReady':s.get('warmupReady',False),'fixtureUnchanged':s.get('fixtureUnchanged')}
 assert cap_ok(s) and config_ok(s['selection']) and s['fixtureUnchanged']
 for c in (s['acpCleanup'],s['relayCleanup']):check_clean(c)
 if s.get('assessmentPassed'):
  t=ts[-1];assert correct(t,s['role'],s['contract'],s['initialRevision'],'MISMATCH') and response(t)['fixture_receipt']==ff['receipt']
  ev=get(base+'native-events.json');updates=[(x['seq'],x['message']['params']['update']) for x in ev if x['direction']=='in' and x['message'].get('method')=='session/update']
  calls=[(seq,u) for seq,u in updates if u.get('sessionUpdate')=='tool_call'];done=[(seq,u) for seq,u in updates if u.get('sessionUpdate')=='tool_call_update' and u.get('status')=='completed']
  assert len(calls)==len(done)==1
  assert calls[0][1]['toolCallId']==done[0][1]['toolCallId'] and calls[0][1]['name']=='read_file' and done[0][1]['name']=='read_file'
  assert pathlib.Path(calls[0][1]['rawInput']['Path']).name==ff['relativePath'] and not s['permissionGrants'] # native plan-mode read, no client permission override.
  actual=output_rows(model_rows(base+'observer-progress.json'),t);assert len(actual)>=2 and exact(actual,['initial'])
  d.update({'assessmentCorrect':True,'fixtureReadCount':1,'assessmentUsed':usage(t),'assessmentWireContents':[x['contentsCount'] for x in actual]})
  # Numeric step type is a cross-check against actual manual control; only visible/wire-shrink + checkpoint may establish native auto.
  d['status']='native auto checkpoint observed; inspect chronological evidence' if checkpoints(db) else 'real read and review passed; native auto not observed'
 else:
  assert len(raw_prompts(base+'native-events.json'))==1 and not any(x.get('label')=='assessment' for x in ts)
  assert not any(x['message'].get('params',{}).get('update',{}).get('sessionUpdate')=='tool_call' for x in get(base+'native-events.json'))
  d['status']='work result missing; do not claim automatic compact'
  d['blocker']=s.get('blocker') or 'assessment did not return a qualified terminal result'
 return d
result['nativeAuto']['readBoundedFixture']=fixture_case('auto-tool/evidence/')
if (R/'auto-tool-strong/evidence/summary.json').exists():
 result['nativeAuto']['readLargerFixture']=fixture_case('auto-tool-strong/evidence/')
h='auto-meta/host-proactive/'
if (R/(h+'summary.json')).exists():
 hs=get(h+'summary.json');ht=get(h+'turns.json');hw=model_rows(h+'observer-progress.json')
 hd=get(ap+'native-db-facts.json');new=[x for x in checkpoints(hd) if x['index']>=hs['beforeStepCount']]
 result['hostProactive']={'status':'not verified','nativeSession':hs.get('session'),'trigger':hs['trigger'],'newCheckpointIndices':[x['index'] for x in new],'knownBoundaryBeforeCompaction':True,'nativeAutoNotClaimed':True}
 if ht:
  t=ht[-1];p=raw_prompts(h+'native-events.json');assert len(p)==1 and p[0].startswith('/compact D35-ASSESS-HOST-PROACTIVE')
  aw=output_rows(hw,t)
  shrink=any(x['contentsCount']>y['contentsCount'] for x,y in zip(aw,aw[1:]))
  result['hostProactive'].update({'actualTerminal':t['endTurn'],'seconds':t['elapsedSec'],'wireContents':[x['contentsCount'] for x in aw],'frozenAppendExact':bool(aw and exact(aw,['initial'])),'nativeUsageUpdates':[x['used'] for x in t['usageSnapshots']]})
  assert all(v not in p[0] for v in (a['role'],a['contract'],a['initialRevision']))
  assert session_append(h+'native-events.json','session/resume',get(ap+'append-map.json')['initial'])['sessionId']==a['session']
  if hs.get('assessmentPassed'):
   assert correct(t,a['role'],a['contract'],a['initialRevision'],'MISMATCH')
   if new and shrink and exact(aw,['initial']) and hs['session']==a['session'] and config_ok(hs['selection']) and t['usageSnapshots'][0]['used']>t['usageSnapshots'][-1]['used']:
    result['hostProactive']['status']='passed actual host-triggered native compact and continue in one ACP prompt; not spontaneous native auto'
 for c in (hs['acpCleanup'],hs['relayCleanup']):check_clean(c)
else:result['hostProactive']={'status':'not included yet'}
print(json.dumps(result,ensure_ascii=False,indent=2))
