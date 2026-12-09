#!/usr/bin/env python3
"""Offline audit of allowlisted D22 evidence. No model calls and no private DB reads."""
import collections,hashlib,json,pathlib,sys
root=pathlib.Path(sys.argv[1])
def load(p):return json.loads(p.read_text())
def at(p):return load(root/p)
def need(x,message):assert x,message
def tree(root):
 source=root/'source'
 if not source.is_dir():return 0
 lines=(root/'integration-tree.txt').read_text().splitlines()
 for line in lines:
  a,p=line.split('\t',1);mode,kind,oid=a.split()
  blob=(source/p).read_bytes()
  need(kind=='blob' and hashlib.sha1(b'blob '+str(len(blob)).encode()+b'\0'+blob).hexdigest()==oid,'wrong source blob '+p)
 return len(lines)
pre=at('stage0/preflight/verified-preflight-summary.json')
need(pre['nativeModelTurns']==0,'preflight consumed native calls')
for i in range(1,7):need(pre[f'P0-{i}']['status'] in ('PASS','PASS_COMPOSITE'),'preflight failure')
need('pass 16' in (root/'stage0/plan-ledger-unit.txt').read_text() and 'pass 3' in (root/'stage0/host-state-unit.txt').read_text(),'zero-model unit evidence missing')
result={'stage0':{'nativeTurns':0,'candidateGate':True,'P0-2':'composite host test path; strict native Codex direct tempfile blocked'}}
counts=collections.Counter();by_model=collections.Counter()
def run(d):
 a=load(d/'evidence/result.json');m=load(d/'evidence/m14-ledger.json');h=load(d/'evidence/host-state.json')
 turns=[t for t in m['turns'] if t['native_turn_id']]
 need(len(turns)==a['actualNativeStarts'],'native count mismatch '+str(d))
 ids={t['task_id']:json.loads(t['selection_json']) for t in m['tasks']}
 for t in turns:by_model[ids[t['task_id']].get('model','missing')]+=1
 need(a['allDrained'] and all(x['state']=='stopped' and x['drained'] for x in a['drains']),'owned groups not verified drained '+str(d))
 return a,m,h
s1={}
for phase in ('initial','retry'):
 for d in sorted((root/'stage1'/phase).glob('s1*')):
  a,m,h=run(d);counts['stage1']+=a['actualNativeStarts']
  entry={'nativeTurns':a['actualNativeStarts'],'success':a['success'],'failure':a['fatal'],'elapsedSeconds':a['elapsedSeconds']}
  if phase=='initial':
   need(not a['success'] and 'E_PLAN_SERIAL' in a['fatal'] and not m['delegations'],'initial fixture red mismatch')
  else:
   l=load(d/'evidence/candidate-ledger.json');c=load(d/'evidence/calls.json');methods=load(d/'native-method-delivery-audit.json')
   need(a['success'] and a['humanInterventions']==[] and a['oracle']['passed']==a['oracle']['total']==3,'smoke delivery or oracle missing')
   need(len(l['workSubmissions'])==len(l['reviewSubmissions'])==1,'smoke tool receipt count')
   need(l['reviewSubmissions'][0]['verdict']=='PASS' and l['reviewSubmissions'][0]['sha']==l['workSubmissions'][0]['sha'],'smoke independent current SHA mismatch')
   need(len([x for x in c if x['name']=='wy_submit_work' and x['accepted']])==1 and len([x for x in c if x['name']=='wy_submit_review' and x['accepted']])==1,'native submission tools absent')
   need(methods['allExact'] and len(methods['rows'])==2,'actual native method context absent')
   need(all(x['delivery_state']=='delivered' for x in m['delegations']) and not any(q['state'] in ('queued','unknown','active') for q in l['queue']),'terminal queue or relation residual')
   entry.update(oracle='3/3',files=tree(d),nativeMethodContext=2)
  s1[phase+'/'+d.name]=entry
need(counts['stage1']==8,'stage1 turn ledger mismatch')
result['stage1']={'gate':all(s1['retry/'+x]['success'] for x in ('s1a','s1b')),'nativeTurns':counts['stage1'],'runs':s1}
s2=[]
for d in sorted((root/'stage2').glob('sample-*')):
 a,m,h=run(d);counts['stage2']+=a['actualNativeStarts'];l=load(d/'evidence/candidate-ledger.json');plan=a['plan']
 need(not l['tickets'] and not m['delegations'],'plan-only sample executed work')
 rejected=[x for x in l['planCalls'] if not x['accepted']]
 first=l['planCalls'][0]
 row={'sample':d.name,'success':a['success'],'nativeTurns':a['actualNativeStarts'],'first':first['metrics'],'final':plan['metrics'] if plan else None,'rejections':[x['code'] for x in rejected]}
 if plan:
  need(plan['metrics']['coverage']==28 and plan['metrics']['maxAcceptance']<=10 and plan['metrics']['maxFiles']<=6,'invalid accepted plan')
 s2.append(row)
audit=at('stage2/input-audit.json');need(len(s2)==5 and audit['pass'],'planning sample input audit missing')
gate=sum(x['success'] for x in s2)>=4 and all(len(x['rejections'])<=2 for x in s2)
need(gate and counts['stage2']<=15,'stage2 gate mismatch')
result['stage2']={'gate':gate,'nativeTurns':counts['stage2'],'samples':s2,'inputAudit':audit['pass']}
stage3={}
for phase in ('initial','retry'):
 d=root/'stage3'/phase
 if not (d/'evidence/result.json').exists():continue
 a,m,h=run(d);counts['stage3']+=a['actualNativeStarts'];l=load(d/'evidence/candidate-ledger.json')
 p=a['plan'];o=a['oracle'];delivery=a['delivery'];calls=load(d/'evidence/calls.json')
 stage={'gate':a['success'],'nativeTurns':a['actualNativeStarts'],'elapsedSeconds':a['elapsedSeconds'],'error':(a['fatal'] or a['error'] or '').split(' {')[0],'delivery':delivery,'planMetrics':p['metrics'] if p else None,
  'actualM14Relations':collections.Counter(r['delivery_state'] for r in m['delegations']),
  'tickets':[{k:t.get(k) for k in ('ticket','state','sha','version','memberId','reviewer','startInputs','failCount')} for t in l['tickets']],
  'oracle':{k:o.get(k) for k in ('pass','complete','passed','total','integrationSha')} if o else None,
  'methodReceipts':len(h['methods']),'humanInterventions':a['humanInterventions'],'actualRejections':[{'name':c['name'],'error':c.get('error')} for c in calls if not c['accepted']],
  'crashInjected':(d/'evidence/crash-seam.json').exists(),'recovered':bool(a['recovered']),'peak':a['peak'],'queuePeak':a['queuePeak'],'allDrained':a['allDrained'],
  'structuredReviews':[{'ticket':r['ticket'],'sha':r['sha'],'verdict':r['verdict'],'state':r['state']} for r in l['reviewSubmissions']]}
 if delivery:
  need(o and o['pass'] and o['integrationSha']==delivery['integrationCommit']==a['finalIntegration'],'delivery is not current oracle commit')
  need(all(r['delivery_state']=='delivered' for r in m['delegations']),'final relation not reconciled')
  need(all(t['state']=='integrated' for t in l['tickets']),'delivery without current tickets')
  stage['files']=tree(d)
  independent=load(d/'independent-final-oracle.json')
  methods=load(d/'native-method-delivery-audit.json')
  need(independent['sha']==a['finalIntegration'] and independent['objective']['passed']==independent['objective']['cases']==28 and independent['authorTests']['status']==0 and independent['archiveSHA256']==o['exact']['archiveSHA256'],'independent exact final oracle mismatch')
  need(methods['allExact'] and len(methods['rows'])==len(h['methods'])==8,'final native method delivery mismatch')
  need(len(l['tickets'])==len(l['workSubmissions'])==len(l['reviewSubmissions'])==4 and all(r['verdict']=='PASS' and r['state']=='current' for r in l['reviewSubmissions']),'four current structured reviews required')
  ticket_by_id={t['ticket']:t for t in l['tickets']};cfg={m['profileId']:m for m in l['config']['members']}
  for t in l['tickets']:
   rr=next(r for r in l['reviewSubmissions'] if r['ticket']==t['ticket'])
   need(rr['sha']==t['sha'] and rr['reviewer_id']==cfg[t['memberId']]['reviewer'] and rr['reviewer_id']!=t['memberId'],'wrong current reviewer')
   for dep in t['contract']['dependencies']:
    need(t['startInputs']['ticket:'+dep]==ticket_by_id[dep]['sha'],'wrong passed dependency SHA')
  need(all(t['status']=='completed' for t in m['turns']) and len(m['turns'])==15 and all(q['state']=='released' for q in l['queue']),'final native queue not fully terminal')
  need(any(t['turn_id']==delivery['turnId'] and t['status']=='completed' for t in m['turns']),'delivery model turn did not complete')
  stage['independentOracle']='28/28';stage['hostRanAuthorTests']='28/28 (HTTP native direct socket blocked, host exact snapshot reruns)'
 if a['success']:
  need(stage['crashInjected'] and stage['recovered'],'stage3 success without required crash and recovery')
 if phase=='initial':
  need(a['actualNativeStarts']==9 and not a['success'] and not a['delivery'],'initial full red changed')
  blocked=next(r for r in l['reviewSubmissions'] if r['verdict']=='BLOCKED')
  t=next(t for t in l['tickets'] if t['ticket']==blocked['ticket'])
  need(t['failCount']==0 and t['sha']==blocked['sha'],'BLOCKED counted as business FAIL')
  scope=at('stage3/retry-preflight/blocked-review-replay.json')
  need(scope['pass'] and scope['nativeTurns']==0 and scope['original']['sha']==blocked['sha'] and len(scope['decision']['deferred'])==7 and not scope['decision']['selected'] and scope['exactNewFixture']['objective'] is None,'scope replay mismatch')
  stage['actualBlockedAndScopeReplay']=True
 stage3[phase]=stage
if stage3:
 result['stage3']={'gate':stage3.get('retry',stage3['initial'])['gate'],'nativeTurns':counts['stage3'],'runs':stage3}
result['usage']=at('usage-summary.json') if (root/'usage-summary.json').exists() else None
result['nativeTurns']={'byStage':dict(counts),'total':sum(counts.values()),'byModel':dict(by_model),'maxTotal':60}
need(counts['stage1']<=10 and counts['stage2']<=15 and counts['stage3']<=30 and sum(counts.values())<=60,'budget exceeded')
print(json.dumps(result,ensure_ascii=False,indent=2))
