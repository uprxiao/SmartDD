#!/usr/bin/env python3
"""Verify allowlisted D34 context probe artifacts. No raw transcripts or model calls."""
import argparse, hashlib, json, os, re, sys
from datetime import datetime, timezone
from pathlib import Path

def sha(b):return hashlib.sha256(b if isinstance(b,bytes) else str(b).encode()).hexdigest()
def load(p):return json.loads(p.read_text())
def read_events(p):return [json.loads(l) for l in p.read_text().splitlines() if l.strip()]
def save(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def exact_role_evidence(directory, fx):
    s=load(directory/'rollout-structure.json');expected=sha(fx['rules']);out=[]
    for rollout in s.get('rollouts',[]):
        for rec in rollout.get('records',[]):
            for h in rec.get('hits',[]):
                if h.get('stringSHA256')!=expected:continue
                if rec['type']=='response_item' and rec.get('role')=='developer':
                    out.append({'recordLine':rec['line'],'source':'initial-or-reapplied-native-developer-message','path':h['path'],'sha256':expected})
                elif rec['type']=='compacted':
                    match=re.fullmatch(r'\$\.replacement_history\[(\d+)\]\.content\[\d+\]\.text',h['path'])
                    idx=int(match.group(1)) if match else -1
                    items=rec.get('replacementRoles') or []
                    if 0<=idx<len(items) and items[idx].get('role')=='developer':
                        out.append({'recordLine':rec['line'],'source':'native-compaction-replacement-history-developer-message','path':h['path'],'sha256':expected})
    return out

def evaluate(directory,live_check=False):
    j=read_events(directory/'events.ndjson');s=load(directory/'summary.json');fx=load(directory/'fixture.json')
    role=exact_role_evidence(directory,fx)
    thread_opens=[r for r in j if r['event']=='native-thread-open']
    spawned=[r for r in j if r['event']=='spawn-owned']
    closed=[r for r in j if r['event']=='owned-process-closed']
    closed_pids={r['pid'] for r in closed};groups=[]
    for row in spawned:
        exists=None
        if live_check:
            try:os.killpg(row['pid'],0);exists=True
            except ProcessLookupError:exists=False
            except PermissionError:exists=True
        groups.append({'pid':row['pid'],'ownedClosedReceipt':row['pid'] in closed_pids,'processGroupExistsAtVerification':exists})
    model_errors=[r for r in j if r['event']=='error']
    terminal=[r for r in j if r['event']=='turn/completed']
    last_usage_by_phase={}
    for r in j:
        if r['event']=='thread/tokenUsage/updated':
            last_usage_by_phase[r['phase']]=r['tokenUsage'].get('total',{})
    cases=s['tests']
    result={'label':directory.name,'model':s['model'],'effort':s['effort'],'harnessState':s['state'],'harnessReason':s.get('reason'),'startedAt':s['startedAt'],'endedAt':s['endedAt'],
            'nativeThreadOpens':thread_opens,'nativeTerminals':terminal,'exactFrozenDeveloperRoleEvidence':role,
            'declaredUserInputsContainNoDeveloperMarkers':all(not any(v in p for x in fx['expected'].values() for k,v in x.items() if k in ('role_code','contract','case_code')) for p in fx['prompts'].values()),
            'nativeInternalErrorNotifications':model_errors,'tokensObservedCumulativePerNativeProcess':last_usage_by_phase,
            'processes':groups}
    config=[r['selected'] for r in j if r['event']=='native-effective-config']
    result['nativeEffectiveConfigs']=config
    compact_role=any(x['source']=='native-compaction-replacement-history-developer-message' for x in role)
    if s['mode']=='manual':
        comp=cases.get('manualCompact')
        if directory.name=='manual61':
            actual_completions=[r for r in j if r['event']=='item/completed' and r.get('itemType')=='contextCompaction']
            observed=bool(actual_completions and any(r.get('turnId')==actual_completions[0].get('turnId') and r.get('status')=='completed' for r in terminal))
            result['manual']={'nativeCompactionCompleted':observed,'harnessFailureClass':'deprecated event not emitted; initial wait was overstrict','postManual':'not executed on initial process','knownTerminalIndependently':observed,'developerExactInReplacement':compact_role}
        elif comp:
            warm=cases.get('warmup',{});post=cases.get('postManual',{});res=cases.get('postResumeWithExactReinject',{})
            result['manual']={
                'nativeCompactionCompleted':comp.get('state')=='completed' and any(x['event']=='item/completed' and x.get('itemType')=='contextCompaction' for x in comp.get('compactionSignals',[])),
                'developerExactInReplacement':compact_role,'warmupReadyNoMarkers':bool(warm.get('finalMatchesContract')),
                'postManualMatchesContract':bool(post.get('status')=='completed' and post.get('finalMatchesContract') and post.get('unapprovedItems')==0),
                'postManualNoReinjectSameThread':bool(post and warm and post.get('threadId')==warm.get('threadId') and len([r for r in j if r['event']=='rpc-send' and r['phase']=='native-start' and r.get('developerInstructionsSHA256')])==1),
                'nativeManualTerminalThenNextTurn':bool(comp.get('terminalReceiptIndex') and post.get('finalReceipt',{}).get('index',0)>comp['terminalReceiptIndex']),
                'explicitResumeSameThread':len(thread_opens)==2 and thread_opens[-1].get('resumeReturnedSameThread') is True and thread_opens[0].get('developerInstructionsSHA256')==thread_opens[-1].get('developerInstructionsSHA256'),
                'postResumeMatchesFreshCaseContract':bool(res.get('status')=='completed' and res.get('finalMatchesContract') and res.get('unapprovedItems')==0)
            }
        else:result['manual']={'nativeCompactionCompleted':False,'reason':'no successful native compact receipt in recorded probe'}
    else:
        x=cases.get('auto',{});q=cases.get('sameTurnAutoBeforeSubsequentAction',{})
        receipts=x.get('toolReceipts',[])
        reads=[r for r in receipts if r['tool']=='d34_read_fixture'];submitted=[r for r in receipts if r['tool']=='d34_submit_review']
        accepted_reads=[r for r in reads if r['outcome']=='approved-immutable-fixture'];accepted_sub=[r for r in submitted if r['outcome']=='accepted-test-receipt']
        recovered=[r for r in reads if r['outcome']=='replayed-existing-read-receipt'];rejected=[r for r in reads if r['outcome']=='rejected']
        proof=bool(len(accepted_reads)==1 and recovered and all(r.get('sourceReadExecutionCount')==1 and r.get('originalNativeCallId')==accepted_reads[0].get('callId') and r.get('originalSourceResultSHA256')==fx.get('fixtureDataSHA256') and r.get('logicalOperationKeySHA256')==sha(fx.get('readOperationKey')) and r.get('argumentSHA256')==accepted_reads[0].get('argumentSHA256') for r in recovered))
        result['auto']={
            'sameTurnCompactionBeforeAcceptedSubsequentReviewAction':q.get('sameTurn',False),
            'developerExactInReplacement':compact_role,'finalMatchesContract':x.get('status')=='completed' and x.get('finalMatchesContract',False),
            'firstReadIndex':q.get('readIndexes'),'compactIndex':q.get('compactIndexes'),'acceptedSubmitIndex':q.get('submitIndexes'),
            'attemptedReadCount':len(reads),'appliedReadCount':len(accepted_reads),'duplicateReadRejected':bool(rejected),'duplicateReadRejectedCount':len(rejected),
            'recoveredExistingReadReceiptCount':len(recovered),'verifiedSameOriginalOperationKeyAndNoSecondRead':proof,
            'attemptedSubmitCount':len(submitted),'acceptedSubmitCount':len(accepted_sub),
            'completedButNoAcceptedReview':x.get('status')=='completed' and not accepted_sub,
            'terminalStatus':x.get('status'),'unapprovedItemCount':x.get('unapprovedItems')}
    return result

def main():
    p=argparse.ArgumentParser();p.add_argument('--out',default='summary.json');p.add_argument('--live-check',action='store_true',help='Only run immediately after these private child processes close; archived replay must not assume PID identity');args=p.parse_args()
    base=Path(__file__).resolve().parent
    labels=['manual61','manual61-r1','auto61','auto62','auto62-r1','manual62']
    rows=[evaluate(base/x,args.live_check) for x in labels if (base/x/'summary.json').is_file()]
    result={'experiment':'D34 Codex developer/role context continuity, actual local app-server and configured Model Hub route',
            'evidenceScope':'isolated harmless representative fixture; process/model catalog and protocol effective model are observed, provider internal model/version and hidden reasoning not claimed',
            'nativeVersion':load(base/'manual61'/'summary.json')['binaryVersion'],'cases':rows,'verifiedAt':datetime.now(timezone.utc).isoformat(),'liveProcessExistenceCheck':args.live_check,
            'conclusion':'An exact full developer message survived observed native compaction on the tested configurations when exact role evidence is present. Manual/resume behavioral checks and same-turn tool actions remain per-case. A model may retry a read after compaction; a host must preserve typed receipts and reject duplicates irrespective of instructions. No global product or all-driver PASS is inferred.',
            'credentialAndTranscriptBoundary':'No raw session/state files, hidden reasoning, secrets or credential contents are selected for archive; only the synthetic fixture, code and allowlisted structural records.'}
    save(base/args.out,result)
    print(json.dumps({'caseLabels':[r['label'] for r in rows],'out':args.out},ensure_ascii=False))
if __name__=='__main__':main()
