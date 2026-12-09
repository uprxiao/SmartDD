#!/usr/bin/env python3
"""D21 independent archive verifier. Reconciles actual source, M14 receipts, reviews,
recovery, and candidate-layer evidence. No inference or user data access."""
import pathlib,sys,json,hashlib,collections,subprocess,datetime
root=pathlib.Path(sys.argv[1])
def load(p):return json.loads(p.read_text())
def at(rel):return load(root/rel)
def need(x,msg):assert x,msg
phases=['main-initial-red','main-before-method-resume','main-method-resume','main-review-resume','main-final']
counts={};by_role=collections.Counter();thread_latest={}
for phase in phases:
    d=root/phase/'evidence';events=load(d/'events.json')
    c=collections.Counter(e.get('member','unlabelled') for e in events if e['event']=='native-start')
    counts[phase]=sum(c.values());by_role.update(c)
    if (d/'result.json').exists():need(load(d/'result.json')['started']==counts[phase],phase+' turn count mismatch')
    if (d/'usage.json').exists():
        for x in load(d/'usage.json'):
            p=x['payload']
            if p.get('threadId') and p.get('tokenUsage',{}).get('total'):
                thread_latest[p['threadId']]=(x.get('member'),p['tokenUsage']['total'])
main_total=sum(counts.values())
final=at('main-final/evidence/result.json');ledger=at('main-final/evidence/ledger-candidate.json');m14=at('main-final/evidence/m14-ledger.json')
need(final['terminalClean'] and final['delivery']['status']=='DELIVERED','main final delivery absent')
need(final['originalRepositoryUnchanged'],'private baseline repo changed')
need(all(x['state']=='stopped' and x['groupDrained'] for x in final['drainProofs']),'native drain not verified')
need(not any(t['status'] in ('accepted','started','dispatching') for t in m14['turns']),'old pending native inputs')
need(not any(q['state'] in ('active','queued','unknown') for q in ledger['queue']),'candidate member queue not clean')
need(all(t['state']=='integrated' for t in ledger['tickets']),'unintegrated ticket')
need(len(ledger['tickets'])==len(m14['delegations']),'ticket/M14 delegation mismatch')
raw_relation_states={d['request_key']:d['delivery_state'] for d in m14['delegations']}
reconciled=at('main-relation-reconcile/relation-reconcile.json')
need(reconciled['pass'] and reconciled['newNativeTurns']==0 and reconciled['before']==reconciled['after'],'relation reconciliation invalid')
need(all(d['delivery_state']=='delivered' for d in reconciled['m14Current']),'M14 relation not reconciled')
need(any(d.get('oldFailedStillFailed') and d['prior']=='queued_for_parent' for d in reconciled['results']),'original failed relation not preserved')
tickets={t['ticket']:t for t in ledger['tickets']}
turns={t['turn_id']:t for t in m14['turns']}
cfg={x['profileId']:x for x in ledger['config']['members']}
versions={};reviews_by_ticket={}
for t in ledger['tickets']:
    vs=[v for v in ledger['versions'] if v['ticket']==t['ticket']]
    current=next(v for v in vs if v['sha']==t['sha']);meta=json.loads(current['meta_json'])
    need(meta['authorCommitted'] and meta['actualTest'],'author write/commit/tool test not evidenced')
    need(turns[meta['turnId']]['status']=='completed','author native turn not complete')
    current_review=next(r for r in ledger['reviews'] if r['ticket']==t['ticket'] and r['sha']==t['sha'] and r['state']=='current')
    need(current_review['verdict']=='PASS' and current_review['reviewer_id']==cfg[t['memberId']]['reviewer'],'current independent review mismatch')
    need(current_review['reviewer_id']!=t['memberId'],'self review')
    need(turns[current_review['receipt_id']]['source_kind']=='system' and turns[current_review['receipt_id']]['status']=='completed','not actual system review completion')
    versions[t['ticket']]={'current':current['sha'],'version':current['version'],'author':t['memberId'],'reviewer':current_review['reviewer_id'],'authorCommit':meta['authorCommitted'],'authorTest':meta['actualTest'],'inputVersions':json.loads(current['input_json'])}
    reviews_by_ticket[t['ticket']]=[{k:r[k] for k in ('version','sha','verdict','state','reviewer_id','receipt_id')} for r in ledger['reviews'] if r['ticket']==t['ticket']]
need(any(t['contract']['dependencies'] and any(k.startswith('ticket:') and v==tickets[k[7:]]['sha'] for k,v in t['startInputs'].items()) for t in ledger['tickets']),'no live current prerequisite')
native=at('main-final/native-identity.json');need(native['codexVerifiedTurns']==native['realM14NativeTurns'] and not native['codexMissingTurns'],'M14 native identity mismatch')
audit=at('main-final/lead-input-audit.json');need(audit['pass'] and audit['actualM14InputsMatch'],'lead input audit failed')
# Source archive bytes must match actual Git tree blob identity.
source=root/'main-final/source';tree={}
for line in (root/'main-final/integration-tree.txt').read_text().splitlines():
    a,p=line.split('\t',1);mode,kind,blob=a.split()
    b=(source/p).read_bytes();computed=hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
    need(kind=='blob' and computed==blob,p+' final Git blob mismatch')
    tree[p]={'gitBlob':blob,'sha256':hashlib.sha256(b).hexdigest()}
need(len(tree)==16,'actual file count drift')
oracle=at('main-final/evidence/oracle-result.json');independent=at('main-final/independent-oracle.json')
need(oracle['pass'] and oracle['passed']==oracle['total']==28 and independent['passed']==independent['cases']==28,'final oracle mismatch')
calls=at('main-before-method-resume/evidence/calls.json')
deleg=[x for x in calls if x['name']=='wy_delegate'];natural={}
for x in deleg:
    t=json.loads(x['args']['instructions'])['ticket'];natural.setdefault(t,[]).append(x)
first_legal=sum(v[0]['accepted'] for v in natural.values())
corrected=sum(not v[0]['accepted'] and v[-1]['accepted'] for v in natural.values())
need(len(natural)==2 and first_legal==1 and corrected==1,'natural call stats drift')
# No skipped historical failure. Final API detector used actual brace-expanded output.
red=at('main-before-method-resume/evidence/method-evidence.json');need(any(not x['pass'] for x in red),'missing original missing-method red')
old=at('main-review-resume/evidence/method-evidence.json');need(any(not x['pass'] for x in old),'missing original parser red')
fixed=at('main-final/evidence/method-evidence.json');need(any(x['pass'] and x['facts'] and all(f.get('exactBracePairOutput') for f in x['facts']) for x in fixed),'actual brace receipt not revalidated')
closing=next(c for c in at('main-final/evidence/calls.json') if c['name']=='wy_close_delivery' and c['accepted'])
need(turns[closing['turnId']]['status']=='completed','final native delivery turn failed')
need(closing['result']['integrationCommit']==final['finalIntegration'],'final delivery SHA not current')
remaining_ordinary=final['ordinaryId'];need(any(t['task_id']==remaining_ordinary and t['status']=='completed' for t in m14['turns']),'ordinary task did not complete')
parallel=at('parallel-live/result.json');need(parallel['pass'] and parallel['overlaps'] and parallel['secondSameMemberAfterDrain'] and parallel['ordinaryCollidingAfterDrain'] and not parallel['ordinaryHasBotLease'],'parallel and resource evidence not pass')
negative=at('negative/negative-result.json');need(all(x['pass'] for x in negative['rows']),'negative guard failed')
live_neg=at('negative-bridge-live/result.json');need(live_neg['pass'] and live_neg['nativeTurns']==2 and all(x['pass'] for x in live_neg['rows']) and live_neg['actualM14Children']==0,'actual active HTTP gate failed')
n9=at('negative-bridge-initial-red/native-n9-verified.json');need(n9['pass'] and n9['actualAttemptDenied'] and n9['markerAbsent'],'native N9 denied receipt absent')
stale=at('negative-stale-actual/stale-result.json');need(stale['pass'] and stale['gateBefore']['ready'] and not stale['gateAfter']['ready'] and stale['originalReviewUnchanged']=='current','actual stale decision gate did not deny')
red_turns=at('negative-bridge-initial-red/original-red-evidence.json')['nativeTurns']+live_neg['nativeTurns']
resource=at('resource/resource-result.json');need(resource['baselineOrdinaryAllowed'] and not resource['collidingAllowed'] and resource['disjointAllowed'],'resource gap not established')
totals=collections.Counter()
for _,u in thread_latest.values():totals.update(u)
result={'main':{'phaseNativeTurns':counts,'totalNativeTurns':main_total,'nativeTurnsByRole':dict(by_role),'actualNaturalTickets':len(natural),'M01AtLeastFour':len(natural)>=4,
 'firstLegalTickets':first_legal,'totalLogicalTickets':len(natural),'naturalRejectedAttempts':sum(not x['accepted'] for x in deleg),'correctedLogicalTickets':corrected,'actualAcceptedHandoffs':sum(x['accepted'] for x in deleg),
 'auditedLeadInputs':audit['inputsCount'],'authorVersions':versions,'reviews':reviews_by_ticket,'finalIntegration':final['finalIntegration'],'finalOraclePass':28,'independentOraclePass':28,'filesTotal':len(tree),'deliveryFilesExcludingFrozenSpecAndIgnore':len(tree)-2,
 'sourceTree':tree,'processGroupsDrained':len(final['drainProofs']),'actualModelIdentityTurns':native['codexVerifiedTurns'],'terminalClean':True,'rawM14RelationStates':raw_relation_states,'terminalRelationReconcileNoReplay':True,
 'knownNativeThreadUsage':dict(totals),'oldNativeFailureCount':sum(t['status']=='failed' for t in m14['turns'])},
 'parallel':{'nativeTurns':parallel['nativeTurns'],'overlap':True,'sameMemberAfterDrain':True,'ordinaryCollidingAfterDrain':True},
 'negative':{'groups':len(set(x['caseId'][:2] for x in negative['rows'])),'assertions':len(negative['rows']),'nativeModelTurns':red_turns,'actualActiveHttpGate':True,'nativeN9ActualDenied':True,'N7ActualCopiedPassGate':True,'scope':'separate active actual native identities via candidate HTTP gate plus actual native N9 denial, deterministic copied-main N7 state; not production ManagedTaskCapabilities'},
 'resource':resource}
# Recompute the specialty results from archived actual receipts, not their summary flags.
here=pathlib.Path(__file__).resolve().parent
def verify(script,*args):
    return json.loads(subprocess.check_output([sys.executable,'-B',str(here/script),*map(str,args)],text=True))
s=verify('verify-team-restart.py',root/'team-restart')
need(s==at('team-restart/verified-team-restart.json') and all(s[k] for k in ('S1','S2','S3','S4')),'team recovery verification mismatch')
r=verify('controlled/verify-controlled.py','--r2-root',root/'controlled','--r3-root',root/'controlled-r3','--require-complete')
prior=at('controlled/verified-controlled.json')
# The source copy names its original absolute root; only that location changes on archive replay.
need({k:v for k,v in r['R2'].items() if k!='latestEvidence'}=={k:v for k,v in prior['R2'].items() if k!='latestEvidence'} and r['R3']==prior['R3'],'controlled verification mismatch')
need(r['R2']['status']=='PASS_RECONCILED' and all(r['R2']['checks'].values()),'R2 did not close')
r3=verify('verify-r3-native.py',root/'controlled-r3-live')
need(r3==at('controlled-r3-live/verified-r3-live.json') and r3['R3'] and r3['actualNativeStarts']==r3['actualCompletedNativeTurns']==r3['actualNativeIdentityVerified']==6,'R3 live verification mismatch')
need(r3['knownFailureWasNotDispatched'] and not r3['sameOldDownstreamNativeBinding'],'R3 recovery boundary changed')
r['R2']['latestEvidence']='controlled/evidence-resume2'
result.update(teamRestart=s,controlled=r,r3Live=r3)
role_counts=collections.Counter(by_role)
def roles_native_identity(rel):
    return collections.Counter(x['binding']['profile_id'] for x in at(rel)['codexRecords'] for _ in x['turnContexts'])
role_counts.update(roles_native_identity('parallel-live/native-identity.json'))
role_counts.update(roles_native_identity('negative-bridge-live/native-identity.json'))
red0=at('negative-bridge-initial-red/native-usage.json')
role_counts.update(x['pathRelative'].split('/')[1] for x in red0['records'])
for p in sorted((root/'team-restart').glob('*-events.json')):
    role_counts.update(e['member'] for e in load(p) if e['event']=='native-start')
r2_usage=at('controlled/evidence-resume2/native-identity-usage.json')
role_counts.update(r2_usage['byMember'])
role_counts.update(roles_native_identity('controlled-r3-live/native-identities.json'))
turn_counts={'main':main_total,'parallel':parallel['nativeTurns'],'red':red_turns,'teamRestart':s['nativeTurns'],'R2':r['R2']['nativeTurns'],'R3Live':r3['actualNativeStarts']}
total_turns=sum(turn_counts.values())
need(total_turns==sum(role_counts.values())==67 and total_turns<=70,'global budget/role ledger mismatch')
native_codex=totals['totalTokens']+sum(at(x+'/native-usage.json')['knownTotals']['total_tokens'] for x in ('parallel-live','negative-bridge-initial-red','negative-bridge-live'))+s['nativeReportedUsageTotals']['totalTokens']+r2_usage['usage']['codexLatestCumulativeTotalTokens']+r3['nativeReportedUsageTotals']['totalTokens']
initial=at('main-initial-red/evidence/events.json')[0]['at'];last=at('controlled-r3-live/recovery-events.json')[-1]['at']
dt=lambda x:datetime.datetime.fromisoformat(x.replace('Z','+00:00'))
result['allNative']={'phaseTurns':turn_counts,'totalTurns':total_turns,'cap':70,'byRole':dict(role_counts),'byEngine':{'codex-app-server':total_turns-r2_usage['byEngine']['claude-sdk'],'claude-sdk':r2_usage['byEngine']['claude-sdk']},'knownCodexLatestThreadTokens':native_codex,'knownClaudeUsage':r2_usage['usage'],'elapsedEvidenceSeconds':(dt(last)-dt(initial)).total_seconds(),'firstEvidenceAt':initial,'lastEvidenceAt':last,'usageBoundary':'native reports, not billing; one failed Claude run missing terminal usage; no synthetic zero'}
print(json.dumps(result,ensure_ascii=False,indent=2))
