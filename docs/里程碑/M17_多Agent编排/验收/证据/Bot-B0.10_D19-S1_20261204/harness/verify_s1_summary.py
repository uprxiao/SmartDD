"""Cross-check actual final experimental receipts; no new model request."""
import json,hashlib,collections
from pathlib import Path
from integration_s1 import verify_manifest,manifest,verify_reviews,state,E,A,ROOT
def read(p):return json.loads(Path(p).read_text())
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def run():
 s=state();auth=read(E/'s1-authorization.json');m=manifest();verify_manifest(m);rv=verify_reviews(s)
 assert len(s['ops'])+len(s['active'])+5==50 and not s['active'] and auth['additionalMaximum']==12
 assert s['limits']['totalNativeTurns']==50 and s['limits']['globalActive']==2 and s['limits']['memberActive']==1 and s['limits']['reviewReworks']==3
 assert sha(E/'host-state-before-s1.json')==auth['priorStateSHA256']
 xs=[]
 for p in sorted((E/'turns').glob('*/result.json')):
  q=read(p);xs.append(q)
 assert len(xs)==50 and len({x['operationId'] for x in xs})==50 and all(x['cleanupVerified'] for x in xs)
 old=read(E/'host-state-before-s1.json');assert s['ops'][:len(old['ops'])]==old['ops']
 assert s['review_rounds']['T06'][:3]==old['review_rounds']['T06']
 first_ids={x['operationId'] for x in xs if int(x['operationId'].split('-')[0])<=40};assert len(first_ids)==38
 add=[x for x in xs if x['operationId'] not in first_ids];assert len(add)==12
 roles=read(E/'team-config.json')['roles'];data=[]
 for role,r in roles.items():
  rr=[x for x in xs if x['role']==role];assert rr
  data.append({'role':role,'name':r['name'],'instanceId':r['instanceId'],'binding':r['binding'],'submitted':len(rr),'strictArtifacts':sum(x['status']=='passed-native-artifact' for x in rr),'selectedStrictMethods':sorted({v for x in rr if x.get('methodConsumption') for v in x.get('selectedMethods',[])})})
 def counts(rr):return dict(collections.Counter(x['status'] for x in rr))
 # Validate S1 real lease chronology. The initial five native pre-DAG turns were
 # recorded separately and were already checked in the first batch.
 active={};peaks=0;by_label={x['label']:x for x in s['ops']}
 for ev in s['events']:
  if ev['type'] in ('admit','admit-scoped-recovery-decision'):
   l=ev['label'];role=by_label[l]['role'];assert l not in active and role not in active.values();active[l]=role;peaks=max(peaks,len(active));assert len(active)<=2
  elif ev['type']=='release':
   l=ev['label'];assert l in active;del active[l]
 assert not active and peaks==s['maxNativeActive']==2
 assert s['status']['T09']=='done' and s['integrationLock']['source_digest']==m['sourceDigest'] and s['teamMemoryApproval']['source_digest']==m['sourceDigest']
 for t in ('T01-A','T01-B','T02','T03','T04','T05','T06','T07','T08','T09','T10','T11'):assert s['status'][t]=='done'
 actual=read(A/'s1-locked-actual-evidence.json');tester=read(A/'51-tester-final.json');lead=read(A/'52-lead-delivery.json')
 assert actual['source_digest']==m['sourceDigest']==tester['source_sha256']==lead['source_sha256']
 assert len(actual['acEvidenceMap'])==29 and len(tester['ac_results'])==29
 assert len(s['review_rounds']['T06'])==4 and [x['verdict'] for x in s['review_rounds']['T06']]==['FAIL','FAIL','FAIL','PASS'] and s['reworks']['T03']==3
 assert [x['verdict'] for x in s['review_rounds']['T07']]==['FAIL','PASS'] and s['reworks']['T04']==2
 mem=read(E/'s1-memory-consumption-verified.json');sel=read(E/'s1-memory-selector-tests.json');assert sel['passed']==sel['total']==6 and mem['matchingObservedAcceptanceChecks']
 assert set(mem['approvedRecordIds'])==set(s['teamMemoryApproval']['record_ids'])=={'d19-team-r11','d19-team-r22'}
 # Every recorded private process group cleanup terminal in local execution evidence.
 local={}
 def walk(x):
  if isinstance(x,dict):
   if 'rootPid' in x and 'rootStartedAt' in x and x.get('state') in ('running','stopped','unknown'):
    local[(x['rootPid'],x['rootStartedAt'])]=x['state']
   for y in x.values():walk(y)
  elif isinstance(x,list):
   for y in x:walk(y)
 for p in (E/'actual-verification').rglob('*.json'):
  try:walk(read(p))
  except ValueError:pass
 assert all(v=='stopped' for v in local.values())
 final_pass=(actual['hostVerdict']=='PASS_FIXTURE' and tester['verdict']=='PASS' and lead['delivery_status']=='ACCEPTABLE_FIXTURE')
 summary={'sourceDigest':m['sourceDigest'],'sourceFileCount':len(m['files']),'lockedVersion':s['integrationLock'],'formalProductionImplemented':False,
          'initialSubmissions':38,'supplementAuthorizedMaximum':12,'supplementActualSubmissions':12,'cumulativeNativeSubmissions':50,'nativeStatusCounts':counts(xs),'supplementStatusCounts':counts(add),
          'nativeActualIdentityVerified':sum(x.get('modelIdentity') is True for x in xs),'nativeAllProcessCleanupVerified':True,'localResearchOwnedGroupsRecordedStopped':len(local),'maxConcurrentNative':peaks,'sameRoleConcurrentNeverAdmitted':True,
          'actualTeam':data,'distinctStrictConsumedMethods':sorted({v for x in xs if x.get('methodConsumption') for v in x.get('selectedMethods',[])}),
          'nonSuccessNativeResults':[{k:x.get(k) for k in ('operationId','role','status','resultKind','clientEstimatedUSD','wallSec','cleanupVerified')} for x in xs if x['status']!='passed-native-artifact'],
          'reviewRounds':s['review_rounds'],'scopedReviews':s['scopedReviewS1'],'reworks':s['reworks'],'taskStates':s['status'],
          'actualReviews':rv,'teamMemory':{'selectorTests':sel,'actualTesterConsumption':mem,'approval':s['teamMemoryApproval']},
          'lockedActualResult':{'hostVerdict':actual['hostVerdict'],'layers':{k:{a:v.get(a) for a in ('outcome','passed','total','exit','passes','path','sha256')} for k,v in actual['actualLayers'].items()},'actualTesterVerdict':tester['verdict'],'actualTesterACCounts':dict(collections.Counter(x['verdict'] for x in tester['ac_results'])),'actualLeadDelivery':lead['delivery_status'],'actualLeadReceiptSHA256':sha(A/'52-lead-delivery.json')},
          'experimentConclusion':'ACCEPTABLE_FIXTURE' if final_pass else 'BLOCKED_OR_PARTIAL','boundary':'actual native role and real local app/host acceptance for D19 synthetic fixture; not WillYou production runner, policy, memory, App, distributed or system acceptance.'}
 dump(E/'verified-summary-s1.json',summary)
 print('conclusion',summary['experimentConclusion'],'native',summary['nativeStatusCounts'],'methods',len(summary['distinctStrictConsumedMethods']),'role count',len(data),'local process groups stopped',len(local))
 return summary
if __name__=='__main__':run()
