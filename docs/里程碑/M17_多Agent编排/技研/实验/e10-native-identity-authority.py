#!/usr/bin/env python3
"""Offline evidence authority audit over R4 actual receipts and generated native schema.

No credentials, API, provider query or model execution. Test-only authorities
are explicitly not real vendor attestations and can never authorize actual runs.
"""
import argparse,copy,hashlib,json,shutil
from pathlib import Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def digest(x):return hashlib.sha256(json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def load(p):return json.loads(p.read_text())
def dump(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
a=argparse.ArgumentParser()
for n in ('root','out','input','r4','schemas'):a.add_argument('--'+n,required=True,type=Path)
a=a.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve();r4=a.r4.resolve(strict=True)
assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and out!=root and not out.exists()
assert '/验收/证据/并行测试/M17-T06-' in str(r4)
out.mkdir()
for l in (a.input/'SHA256.txt').read_text().splitlines():h,n=l.split();assert sha(a.input/n)==h
# Revalidate entire selected actual receipt input against round manifest.
round_manifest=load(r4/'manifest.json');rows={x['path']:x for x in round_manifest['files']}
prefix='M17-T06-LIVE'
paths=[f'{prefix}/native-receipt-summary.json',f'{prefix}/preflight-attempt-001/result.json']
for k in ('codex','claude','agy'):paths.append(f'{prefix}/{k}-attempt-001/result.json')
for n in paths:
 p=r4/n;v=rows[n];assert sha(p)==v['sha256'] and p.stat().st_size==v['bytes']
summary=load(r4/paths[0]);samples=load(r4/paths[1])['samples']
checks=[];schemas={}
def ck(id,ok,facts,boundary):
 checks.append({'id':id,'status':'passed' if ok else 'failed','facts':facts,'boundary':boundary})
 assert ok,(id,facts)
names=['ThreadStartResponse','ThreadReadResponse','TurnStartResponse','TurnCompletedNotification','ThreadTokenUsageUpdatedNotification','ModelListResponse','GetAccountTokenUsageResponse']
for n in names:
 p=a.schemas/n;src=p.with_suffix('.json')
 # Generated from the installed CLI, selected schema objects only.
 j=load(src);defs=j.get('definitions',{})
 schemas[n]={'sha256':sha(src),'properties':sorted(j.get('properties',{})),'relevantDefinitions':{k:sorted(v.get('properties',{})) for k,v in defs.items() if k in ('Thread','Turn','Model','ThreadTokenUsage','TokenUsageBreakdown')}}
 shutil.copyfile(src,out/src.name)
# Actual native protocol identifies model configuration/report, session and turn,
# but no authenticated independent physical model issuer in these tested fields.
s=schemas['ThreadStartResponse'];turn=schemas['TurnCompletedNotification'];usage=schemas['ThreadTokenUsageUpdatedNotification']
ck('I01',{'model','modelProvider','thread'}.issubset(s['properties']) and {'threadId','turn'}.issubset(turn['properties']) and {'threadId','turnId','tokenUsage'}.issubset(usage['properties']),
   {'selectedSchemas':schemas,'observation':'client-reported model/provider/turn/usage fields; no independent authority established'},
   'Actual installed native generated schemas only. Unknown extension fields or another provider protocol are not certified.')
actual={k:{x:v.get(x) for x in ('profile','frozenConfig','actualSession','nativeTurn','completed','skillProof','reportedModel','physicalIdentity','cost','nativeEstimate','nativeEstimateBasis','strongReadOnly')} for k,v in samples.items()}
def bind(s):return {k:s.get(k) for k in ('profile','frozenConfig','actualSession','nativeTurn')}
# Host-only authority records. Synthetic test records are an isolated mock for
# contract tests, not something the actual user/model/provider can assert.
# An actual connector must implement and validate authoritative evidence
# (issuer, immutable physical model identity, exact scope, integrity) before
# returning such a record; this audit has no actual trusted connector.
class TestOnlyAuthority:
 def __init__(self,records):self.records=copy.deepcopy(records)
 def look(self,key):return copy.deepcopy(self.records.get(key))
def judge(slots,strict,authority=None,fixture=False,hardCost=False):
 reasons=[];ids=[];sessions=set()
 if len(slots)!=2:reasons.append('slot-count')
 for slot in slots:
  if not slot.get('actualSession') or slot['actualSession'] in sessions:reasons.append('duplicate-or-missing-session')
  sessions.add(slot.get('actualSession'))
  if not slot.get('completed') or not slot.get('skillProof'):reasons.append('actual-qualification-incomplete')
  if hardCost and slot.get('cost') is None:reasons.append('actual-hard-cost-unproved')
  if strict:
   # Discard all textual/client-provided physical identity declarations.
   rec=authority.look(slot.get('authorityRef')) if fixture and authority else None
   if not rec or rec.get('kind')!='TEST_ONLY' or rec.get('binding')!=bind(slot) or rec.get('proofDigest')!=digest({k:v for k,v in rec.items() if k!='proofDigest'}) or not rec.get('canonicalModelKey'):
    reasons.append('independent-authority-unproved')
   else:ids.append(rec['canonicalModelKey'])
 if strict and len(ids)==2 and len(set(ids))!=2:reasons.append('same-canonical-model')
 return {'ready':not reasons,'reasons':sorted(set(reasons)),'scope':'TEST_ONLY' if fixture else 'actual-evidence-only'}
co,cl,ag=actual['codex'],actual['claude'],actual['agy']
ck('I02',co['completed'] and cl['completed'] and not ag['completed'] and co['actualSession']!=cl['actualSession'] and summary['claude']['sameResultSession'],
   {'actualEvidence':actual,'receiptSourceHashes':{n:sha(r4/n) for n in paths}},'R4 actual test model sessions/terminal outcomes, not independent code reviewers.')
nonstrict=judge([co,cl],False);strict=judge([co,cl],True)
ck('I03',nonstrict['ready'] and not strict['ready'] and 'independent-authority-unproved' in strict['reasons'],{'nonStrictQualificationEvidence':nonstrict,'strict':strict},'Separate successful native test sessions may qualify only a non-strict evidence shape; no actual physical identity proof.')
forged=[dict(co,physicalIdentity='provider-attested:claimed-a',authorityRef='untrusted-1'),dict(cl,physicalIdentity='provider-attested:claimed-b',authorityRef='untrusted-2')]
ck('I04',not judge(forged,True)['ready'],{'candidate':judge(forged,True)},'Untrusted text, client report, or receipt reference cannot self-assert authority.')
def test_record(slot,key):
 data={'kind':'TEST_ONLY','binding':bind(slot),'canonicalModelKey':key}
 data['proofDigest']=digest(data);return data
fx_co=dict(co,authorityRef='fixture-a');fx_cl=dict(cl,authorityRef='fixture-b')
auth=TestOnlyAuthority({'fixture-a':test_record(fx_co,'fixture-model-A'),'fixture-b':test_record(fx_cl,'fixture-model-B')})
ck('I05',judge([fx_co,fx_cl],True,auth,True)['ready'] and not judge([fx_co,fx_cl],True,auth,False)['ready'],
   {'syntheticOnly':judge([fx_co,fx_cl],True,auth,True),'actualNeverPromoted':judge([fx_co,fx_cl],True,auth,False)},'Synthetic host verifier contract only; actual path refuses fixture authority.')
same=TestOnlyAuthority({'fixture-a':test_record(fx_co,'fixture-same'),'fixture-b':test_record(fx_cl,'fixture-same')})
ck('I06','same-canonical-model' in judge([fx_co,fx_cl],True,same,True)['reasons'],
   {'differentReportedAliases':[co['reportedModel'],cl['reportedModel']],'syntheticSameCanonical':judge([fx_co,fx_cl],True,same,True)},'Synthetic canonical identity duplicate must reject even if route aliases differ.')
changed=dict(fx_cl,frozenConfig='synthetic-new-config')
replayed=dict(fx_cl,actualSession='synthetic-new-session')
ck('I07',not judge([fx_co,changed],True,auth,True)['ready'] and not judge([fx_co,replayed],True,auth,True)['ready'],
   {'staleRev':judge([fx_co,changed],True,auth,True),'otherAttempt':judge([fx_co,replayed],True,auth,True)},'Proof must bind exact host scope/attempt; synthetic replay negative only.')
damaged=copy.deepcopy(auth.records);damaged['fixture-b']['proofDigest']='0'*64
ck('I08',not judge([fx_co,fx_cl],True,TestOnlyAuthority(damaged),True)['ready'],{'tamperedFixture':judge([fx_co,fx_cl],True,TestOnlyAuthority(damaged),True)},'A fixture integrity guard cannot substitute for a real authoritative signature/verifier.')
unknown=judge([co,ag],True);cost=judge([co,cl],False,hardCost=True)
ck('I09','actual-qualification-incomplete' in unknown['reasons'] and 'actual-hard-cost-unproved' in cost['reasons'],
   {'AGY':unknown,'hardCost':cost,'nativeEstimate':cl.get('nativeEstimate'),'estimateBasis':cl.get('nativeEstimateBasis')},'Unknown operation and unknown billing cannot be promoted to completed or zero; not budget hard cap proof.')
dump(out/'result.json',{'scope':'actual generated local schema + preserved R4 true receipts; test-only authority contract, no actual issuer','checks':checks,'actualStrictQualified':0,'modelCalls':0,'formalPassed':0,
 'limits':['No current external provider attestation or verifier was accessed. The selected schema is not exhaustive for all APIs/providers.','Fixture verifier cannot certify actual physical model or granted authority. Real model calls need explicit additional authorization; unknown AGY not retried.']})
shutil.copyfile(Path(__file__),out/Path(__file__).name)
dump(out/'manifest.json',{'files':[{'path':p.name,'bytes':p.stat().st_size,'sha256':sha(p)} for p in sorted(out.iterdir()) if p.is_file() and p.name!='manifest.json']})
print('9/9 evidence-authority contract observations; 0 actual strict proof, 0 model calls')
