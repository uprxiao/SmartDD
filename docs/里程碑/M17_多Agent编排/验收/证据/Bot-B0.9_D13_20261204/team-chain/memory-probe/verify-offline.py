"""Reconcile original native terminal records: initial collector concatenated commentary and final separate agentMessage items, causing JSON parse error. Do not reissue model prompts."""
import json,hashlib
from pathlib import Path
r=Path('/tmp/d13-team-chain/memory-probe');e=r/'evidence';out={}
for label in ['A','B']:
 j=json.loads((e/f'memory-{label.lower()}-rpc-redacted.json').read_text())
 orig=json.loads((e/f'{label}-result.json').read_text());manifest=json.loads((e/f'{label}-frozen'/'manifest.json').read_text())
 raw=[x['message'] for x in j if x['direction']=='in']
 tid=orig['turnId'];term=[x for x in raw if x.get('method')=='turn/completed' and x.get('params',{}).get('turn',{}).get('id')==tid]
 items=[x.get('params',{}).get('item',{}) for x in raw if x.get('method')=='item/completed' and x.get('params',{}).get('turnId')==tid]
 cmds=[x for x in items if x.get('type')=='commandExecution']
 ans=[]
 for i in items:
  if i.get('type')=='agentMessage':
   try:
    v=json.loads(i.get('text',''));assert isinstance(v,dict);ans.append(v)
   except:continue
 a=ans[-1] if len(ans)==1 else {}
 bykind={}
 for k,m in manifest.items():
  path=(r/'runtime'/label/'project'/m['file']).resolve()
  read=[x for x in cmds if str(path) in str(x.get('command','')) and m['text'] in x.get('aggregatedOutput','') and x.get('exitCode')==0]
  digest=hashlib.sha256(m['text'].encode()).hexdigest()
  bykind[k]={'actualReadCompleted':bool(read),'exactReadSHA256':digest if read else None,'expectedSHA256':m['sha256'],'itemIds':[x.get('id') for x in read]}
 def field(k,field):return next(line.split('=',1)[1] for line in manifest[k]['text'].splitlines() if line.startswith(field+'='))
 actual_markers=all(a.get(outkey)==field(k,'marker') for k,outkey in [('private','private_marker'),('team','team_marker'),('task','task_marker')])
 prefs=a.get('preference')==field('private','preference') and a.get('team_decision')==field('team','team_decision') and a.get('assignment')==field('task','assignment')
 other=json.loads((e/f'{"B" if label=="A" else "A"}-frozen'/'manifest.json').read_text())['private']['text'];othermarker=next(line.split('=',1)[1] for line in other.splitlines() if line.startswith('marker='))
 foreign_not_in_response=othermarker not in json.dumps(a)
 exact_scope=all(f'/runtime/{label}/project/' in x.get('command','') and f'/runtime/{"B" if label=="A" else "A"}/' not in x.get('command','') and x.get('exitCode')==0 for x in cmds)
 clear=all(x['actualReadCompleted'] and x['exactReadSHA256']==x['expectedSHA256'] for x in bykind.values())
 passed=bool(len(term)==1 and term[0]['params']['turn']['status']=='completed' and actual_markers and prefs and foreign_not_in_response and exact_scope and clear)
 out[label]={'passed':passed,'nativeSessionId':orig['nativeSessionId'],'turnId':tid,'terminal':term[-1]['params']['turn']['status'],'readReceipts':bykind,'markerCheck':actual_markers,'preferencesDecisionAssignmentCorrect':prefs,'otherPrivateMarkerAbsent':foreign_not_in_response,'onlyOwnFixturePathsObserved':exact_scope,'assistant':a}
summary={'status':'passed' if all(x['passed'] for x in out.values()) else 'failed','actualNewCalls':0,'roles':out,'sameTeamDigest':out['A']['readReceipts']['team']['expectedSHA256']==out['B']['readReceipts']['team']['expectedSHA256'],'distinctPrivateDigests':out['A']['readReceipts']['private']['expectedSHA256']!=out['B']['readReceipts']['private']['expectedSHA256'],'distinctNativeSessions':out['A']['nativeSessionId']!=out['B']['nativeSessionId'],'boundary':'actual native read consumption from preselected synthetic project bytes; no ACL proof, cross-project live denial or production memory persistence claim','originalCollectorStatus':'JSON parse failed due separate commentary message preceding final JSON; original receipts preserved'}
(e/'offline-reconciled.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:v for k,v in summary.items() if k!='roles'},ensure_ascii=False))
