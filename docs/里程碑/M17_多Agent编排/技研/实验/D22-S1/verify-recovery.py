#!/usr/bin/env python3
"""Offline independent audit of allowlisted D22-S1 evidence; no model or DB writes."""
import pathlib,json,sys,hashlib,collections
root=pathlib.Path(sys.argv[1]); e=root/'evidence'
def load(p):return json.loads(p.read_text())
def at(name):return load(e/name)
def need(c,msg):assert c,msg
def digest(t):return hashlib.sha256(t.encode()).hexdigest()
s=at('crash-seam.json');b=at('recovery-before-continue.json');c=at('recovery-after-continue.json')
r=at('result.json');l=at('candidate-ledger.json');m=at('m14-ledger.json');h=at('host-state.json');ev=at('events.json')
need((root/'driver-before.txt').read_bytes()==(root/'driver-continue.txt').read_bytes(),'start/continue fingerprint drift')
need(int((root/'start-exit.txt').read_text())!=0 and int((root/'exit.txt').read_text())==0,'worker/continue exit status')
A,B,C=s['aTicket'],s['bTicket'],s['cTicket'];qs=s['ledger']['queue'];old=s['author']['turnId'];review=s['pendingReview']['turn_id'];queued=s['queuedAuthorTurn']['turn_id']
need(A['state']=='review_pending' and B['state']=='running' and C['state']=='queued','seam states')
need(B['memberId']==C['memberId'] and A['memberId']!=B['memberId'],'stable member assignment')
def qrow(rows,task,state):
 return next(x for x in rows if x['task_id']==task and x['state']==state)
qa=qrow(qs,s['pendingReview']['task_id'],'queued');qb=qrow(qs,B['taskId'],'active');qc=qrow(qs,C['taskId'],'queued')
need(qb['ordinal']<qc['ordinal'],'original FIFO ordering')
pre={x['turn_id']:x for x in s['m14']['turns']}
need(pre[old]['status']=='started' and pre[old]['native_turn_id'] and pre[review]['status']==pre[queued]['status']=='accepted','actual seam turns')
need(not pre[queued]['native_turn_id'] and not pre[review]['native_turn_id'],'pending work already launched')
need(s['visible']['turnId']==old and s['visible']['payloadSha'],'real native visible evidence')
need(any(x['runId']==s['author']['runId'] and x['groupState']=='running' and x['processState']=='running' for x in s['actualGroups']),'active actual group')
need(b['oldHostStopped'] and b['observationMs']>=1000 and b['originalStarts']==b['startsNow']==s['starts'],'paused interval launched work')
need(b['after']['operation']=='paused' and b['ledger']['state']['paused'],'reopen not paused')
need(all(x['processStopped'] and x['drained'] and x['finalGroupState']=='stopped' for x in b['physicalDrains']),'old physical group drain')
before={x['turn_id']:x for x in b['m14']['turns']};need(before[old]['status']=='unknown' and before[old]['error_code']=='HOST_RESTARTED','old author not unknown')
for tid in (review,queued):
 need(before[tid]['status']=='accepted' and before[tid]['input_ref']==pre[tid]['input_ref'] and before[tid]['client_input_id']==pre[tid]['client_input_id'],'old accepted input drift')
need(all(b['m14'][k]==s['m14'][k] for k in ('delegations','attempts','workspaces')),'paused original work mutated/finalized')
need(c['unknownOriginalStillUnknown'] and c['originalUnknownKeyNeverResent'],'unknown replayed')
for tid in (review,queued):
 wake=next(x for x in c['wakes'] if x['turnId']==tid)
 need(wake['duplicate'] and wake['key']==pre[tid]['client_input_id'] and wake['inputSha']==digest(pre[tid]['input_ref']),'old accepted wake receipt mismatch')
accepted={t['turn_id']:t for t in b['m14']['turns'] if t['status']=='accepted'}
need(set(accepted)=={x['turnId'] for x in c['wakes']},'accepted wake set differs from old receipts')
for wake in c['wakes']:
 t=accepted[wake['turnId']]
 need(wake['duplicate'] and wake['key']==t['client_input_id'] and wake['inputSha']==digest(t['input_ref']) and wake['sourceKind']==t['source_kind'],'original accepted exact wake mismatch')
need(all(x['turnId']!=old for x in c['wakes']),'unknown input woken')
continuation=next(x for x in ev if x['event']=='new-system-continuation');new=continuation['newTurn']
need(continuation['originalTurn']==old and continuation['taskId']==B['taskId'] and continuation['newKey']!=continuation['originalKey'],'new system continuation wrong')
post={x['turn_id']:x for x in m['turns']}
need(post[old]['status']=='unknown' and post[old]['native_turn_id']==pre[old]['native_turn_id'],'old unknown rewritten')
need(post[new]['status']=='completed' and post[new]['source_kind']=='system' and post[new]['task_id']==B['taskId'],'same task continuation missing')
need(post[review]['status']==post[queued]['status']=='completed','original accepted review/queued author not completed')
for tid in (old,review,queued):
 need(post[tid]['client_input_id']==pre[tid]['client_input_id'],'original key changed')
need(sum(x['client_input_id']==pre[old]['client_input_id'] for x in m['turns'])==1,'old unknown original replayed')
starts=[x for x in ev if x['event']=='native-start'];idx={x['turnId']:i for i,x in enumerate(starts)}
need(idx[queued]<idx[new] and min(idx[queued],idx[new],idx[review])>=s['starts'],'FIFO/pre-continue ordering')
c_terminal=next(i for i,x in enumerate(ev) if x['event']=='native-terminal' and x['runId']==post[queued]['run_id'] and x['status']=='completed')
c_drained=next(i for i,x in enumerate(ev) if x['event']=='drained' and x['runId']==post[queued]['run_id'] and x['stopped'] and x['drained'])
b_start=next(i for i,x in enumerate(ev) if x['event']=='native-start' and x['turnId']==new)
need(c_terminal<c_drained<b_start,'same member next author before prior physical drain')
recovered_q=qrow(c['ledger']['queue'],B['taskId'],'queued');need(qc['ordinal']<recovered_q['ordinal'],'new continuation queue ordinal not behind original C')
ow=next(x for x in s['m14']['workspaces'] if x['child_task_id']==B['taskId'])
fw=next(x for x in m['workspaces'] if x['child_task_id']==B['taskId'])
need(ow['path']==fw['path']==continuation['worktree'],'worktree identity drift')
ni=load(root/'native-identity.json')
need(ni['codexVerifiedTurns']==r['actualNativeStarts'] and not ni['codexMissingTurns'],'native identity missing')
old_native=pre[old]['native_turn_id'];new_native=post[new]['native_turn_id']
records=[x for x in ni['codexRecords'] if {old_native,new_native}.issubset({t['turn_id'] for t in x['turnContexts']})]
need(len(records)==1 and records[0]['binding']['binding_id']==next(x['binding_id'] for x in s['ownedRuns'] if x['run_id']==s['author']['runId']),'same native binding/session not reused')
owners=load(root/'native-run-owners.json');old_owner=next(x for x in owners if x['run_id']==s['author']['runId']);new_owner=next(x for x in owners if x['run_id']==post[new]['run_id'])
need(old_owner['owner_instance_id']==s['hostId'] and old_owner['owner_pid']==s['birth']['pid'] and new_owner['owner_instance_id']!=old_owner['owner_instance_id'] and new_owner['owner_pid']!=old_owner['owner_pid'],'different real host not proved')
need(len(m['delegations'])==len(s['m14']['delegations'])==3,'duplicate relation')
need({(x['delegation_id'],x['child_task_id'],x['request_key']) for x in m['delegations']}=={(x['delegation_id'],x['child_task_id'],x['request_key']) for x in s['m14']['delegations']},'original relation identity drift')
need(len(m['attempts'])==len(s['m14']['attempts'])+1,'unexpected additional attempts')
need(r['success'] and r['recovered'] and r['allDrained'] and r['baselineUnchanged'] and r['humanInterventions']==[],'delivery/drain failure')
need(r['actualNativeStarts']==len(starts)<=15 and len(idx)==len(starts),'native cap/replay')
need(r['oracle']['pass'] and r['oracle']['passed']==r['oracle']['total']==6,'final oracle')
need(len(l['tickets'])==len(l['workSubmissions'])==len(l['reviewSubmissions'])==3,'submission/review count')
need(all(t['state']=='integrated' and t['version']==1 for t in l['tickets']),'current integrated version')
need(all(x['verdict']=='PASS' and x['state']=='current' for x in l['reviewSubmissions']),'current review PASS')
config={x['profileId']:x for x in l['config']['members']}
for t in l['tickets']:
 rr=next(x for x in l['reviewSubmissions'] if x['ticket']==t['ticket'])
 need(rr['sha']==t['sha'] and rr['reviewer_id']==config[t['memberId']]['reviewer'] and rr['reviewer_id']!=t['memberId'],'wrong independent current reviewer')
need(all(x['state']=='released' for x in l['queue']) and all(x['delivery_state']=='delivered' for x in m['delegations']),'queue/relation residual')
need(all(x['state']=='stopped' and x['drained'] for x in r['drains']),'final physical groups')
need(sum(t['status']=='unknown' for t in m['turns'])==1 and not any(t['status'] in ('accepted','dispatching','started','failed') for t in m['turns']),'unfinished/failed turn')
need(post[r['delivery']['turnId']]['status']=='completed' and r['delivery']['integrationCommit']==r['finalIntegration']==r['oracle']['integrationSha'],'final native delivery')
need(any(x['ticket']==A['ticket'] and x['sha']==A['sha'] for x in l['reviewSubmissions']),'A prior SHA not preserved')
ind=load(root/'independent-final-oracle.json')
need(ind['sha']==r['finalIntegration'] and ind['objective']['passed']==ind['objective']['cases']==6 and ind['authorTests']['status']==0 and ind['archiveSHA256']==r['oracle']['exact']['archiveSHA256'],'independent exact final oracle')
for line in (root/'integration-tree.txt').read_text().splitlines():
 a,p=line.split('\t',1);_,kind,oid=a.split();blob=(root/'source'/p).read_bytes()
 need(kind=='blob' and hashlib.sha1(b'blob '+str(len(blob)).encode()+b'\0'+blob).hexdigest()==oid,'source blob drift')
methods=load(root/'native-method-delivery-audit.json');need(methods['allExact'],'native method context mismatch')
out={'gate':True,'R01-R06':'PASS controlled fixture; D22 natural stage3 original red remains','actualNativeStarts':r['actualNativeStarts'],'unknownOldTurns':1,'completedNativeTurns':sum(t['status']=='completed' and bool(t['native_turn_id']) for t in m['turns']),'preCrashStarts':s['starts'],'beforeContinueStarts':b['startsNow'],'oldHostPid':old_owner['owner_pid'],'newHostPid':new_owner['owner_pid'],'originalAuthorTask':B['taskId'],'originalUnknownTurn':old,'newSystemTurn':new,'sameNativeBinding':True,'sameOriginalWorktree':True,'originalReviewTurn':review,'originalQueuedAuthorTurn':queued,'duplicateWakeReceipts':len(c['wakes']),'sameMemberFIFO':True,'currentReviews':3,'deliveredRelations':3,'physicalGroupsDrained':len(r['drains']),'oracle':'6/6','independentOracle':'6/6','finalIntegration':r['finalIntegration'],'methodReceipts':len(methods['rows']),'humanInterventions':0,'nativeRoles':dict(collections.Counter(x['member'] for x in starts))}
print(json.dumps(out,ensure_ascii=False,indent=2))
