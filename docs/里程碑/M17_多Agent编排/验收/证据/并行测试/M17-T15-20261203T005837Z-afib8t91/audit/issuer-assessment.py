#!/usr/bin/env python3
"""R12 direct provider identity evidence vs native session evidence, offline only."""
import argparse,hashlib,json,itertools
from pathlib import Path
a=argparse.ArgumentParser();a.add_argument('--r11',type=Path,required=True);a.add_argument('--r12-audit',type=Path,required=True);a.add_argument('--direct-identity',type=Path,required=True);a.add_argument('--repo',type=Path,required=True);a.add_argument('--out',type=Path,required=True);a=a.parse_args()
assert not a.out.exists()
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def read(f):return json.loads(f.read_text())
def identity(f,base):return {'path':str(f.relative_to(base)),'sha256':sha(f)}
r11=a.r11; manifest={x['path']:x['sha256'] for x in read(r11/'manifest.json')['files']}
def prev(rel):
 f=r11/rel;assert sha(f)==manifest[rel];return f
def count_fields(rows,keys):
 out={}
 def walk(v):
    if isinstance(v,dict):
        for k,x in v.items():
            if k.lower() in keys:out[k]=out.get(k,0)+1
            walk(x)
    elif isinstance(v,list):
        for x in v:walk(x)
 walk(rows);return out
keys={'modelversion','responseid','requestid','modelprovider','model','modelid','owned_by','system_fingerprint','issuer','resolvedid','canonicalmodelid'}
codex=prev('workflow/real-001/single-A/rpc-redacted.json')
agy=prev('agy/attempt-001/acp-sanitized.json')
claude=prev('workflow/real-001/single-review/stdout.jsonl.txt')
native_fields=[
 {'driver':'codex','source':identity(codex,r11),'structuredProtocolFields':count_fields(read(codex),keys)},
 {'driver':'claude','source':identity(claude,r11),'structuredProtocolFields':count_fields([json.loads(l) for l in claude.read_text().splitlines() if l.startswith('{')],keys)},
 {'driver':'agy','source':identity(agy,r11),'structuredProtocolFields':count_fields(read(agy),keys)}]
# Official issuer contracts used here, not arbitrary strings or display names.
docs=[
 {'authority':'DeepSeek','url':'https://api-docs.deepseek.com/api/list-models/','claim':'Official /models declares API identifier, owner and provider offering name/capabilities.'},
 {'authority':'DeepSeek','url':'https://api-docs.deepseek.com/guides/anthropic_api/','claim':'Official Anthropic compatibility endpoint and model alias-to-offering mapping.'},
 {'authority':'Google Gemini','url':'https://aistudio.google.com/api-reference/models','claim':'Official model resource metadata, not per-call receipt.'},
 {'authority':'Google Gemini','url':'https://aistudio.google.com/api-reference/generate-content','claim':'GenerateContentResponse has output-only modelVersion and responseId when supplied.'},
 {'authority':'Google Gemini','url':'https://aistudio.google.com/docs/api-key','claim':'Gemini API key authenticates official Gemini API.'}]
src=read(a.direct_identity)
assert src['probeRetries']==0 and src['redirectsFollowed']==0
calls=src['calls'];assert len(calls)==4
def actual(label,route):return next(x for x in calls if x['route']==route and x['label']==label)
def verified(call,host):
 return call['state']=='success' and call.get('httpStatus')==200 and call['transport']['tlsVerifiedByExplicitPublicCABundle'] is True and call['transport']['sniHostname']==host and not call['redirectFollowing']
dsCat=actual('catalogue','deepseek');ds=actual('identity-metadata-completion','deepseek')
rjCat=actual('catalogue','rjmodel');rj=actual('identity-metadata-completion','rjmodel')
assert verified(dsCat,'api.deepseek.com') and verified(ds,'api.deepseek.com')
assert verified(rjCat,'rjmodel.rjupc.com') and verified(rj,'rjmodel.rjupc.com')
dsMeta=ds['responseMetadata'];dsRecord=dsCat['selectedModelRecords'][0]
assert dsMeta['model']==dsRecord['id']=='deepseek-flash' and dsRecord['owned_by']=='deepseek' and dsMeta.get('id') and dsMeta.get('stop_reason')=='end_turn'
rjMeta=rj['responseMetadata'];rjRecord=rjCat['selectedModelRecords'][0]
assert rjMeta['model']==rjRecord['id']=='gpt-6.1-sol' and rjMeta.get('id') and rjMeta.get('status')=='completed'
rows=[
 {'name':'DeepSeek direct actual response','proofLevel':'issuer-confirmed-offering','issuer':'api.deepseek.com','canonicalFamily':'DeepSeek:'+dsRecord['name'],'reportedModel':dsMeta['model'],'operationReceiptId':dsMeta['id'],'actualOperationConfirmed':True,'nativeTurnBound':False,'physicalAttestation':False,'sourceSHA256':sha(a.direct_identity)},
 {'name':'RJModel direct actual gateway response','proofLevel':'gateway-assertion-only','issuer':'rjmodel.rjupc.com','canonicalFamily':None,'reportedModel':rjMeta['model'],'reportedOwnerByGateway':rjRecord.get('owned_by'),'operationReceiptId':rjMeta['id'],'actualOperationConfirmed':True,'nativeTurnBound':False,'physicalAttestation':False,'sourceSHA256':sha(a.direct_identity)}]
for folder,model in [('google-system-tls','gemini-3.8-flash'),('google-system-tls-alt','gemini-3.7-flash'),('google-system-tls-neon','gemini-4-neon')]:
 d=a.r12_audit/folder
 cf=d/'catalog-exact-receipt.json';gf=d/'generation-receipt.json'
 c=read(cf);g=read(gf)
 assert c['exit']==0 and c['sslVerifyResult']==0 and c['httpCode']==200 and c['selectedMetadata']['name']=='models/'+model
 assert g['exit']==0 and g['sslVerifyResult']==0 and g['httpCode'] in (503,429) and not g.get('selectedMetadata',{}).get('modelVersion')
 rows.append({'name':'Google official '+model,'proofLevel':'issuer-catalog-only','issuer':'generativelanguage.googleapis.com','canonicalFamily':None,'catalogModel':c['selectedMetadata'],'generationHttp':g['httpCode'],'generationError':g.get('errorInfo'),'operationReceiptId':None,'actualOperationConfirmed':False,'nativeTurnBound':False,'physicalAttestation':False,'sources':[identity(cf,a.r12_audit),identity(gf,a.r12_audit)]})
def compare(left,right,requireNative=False):
 if not all(r['proofLevel']=='issuer-confirmed-offering' and r['actualOperationConfirmed'] and r.get('operationReceiptId') and r.get('canonicalFamily') for r in (left,right)):return 'blocked:missing-issuer-per-operation-proof'
 if requireNative and not all(r['nativeTurnBound'] for r in (left,right)):return 'blocked:proof-not-bound-to-native-attempt'
 if left['operationReceiptId']==right['operationReceiptId']:return 'blocked:same-operation'
 if left['canonicalFamily']==right['canonicalFamily']:return 'blocked:same-canonical-family'
 return 'eligible-distinct-issuer-offerings'
pairs=[{'left':x['name'],'right':y['name'],'directComparison':compare(x,y),'nativeComparison':compare(x,y,True)} for x,y in itertools.combinations(rows,2)]
assert all(p['directComparison'].startswith('blocked') and p['nativeComparison'].startswith('blocked') for p in pairs)
# Negative tests use actual row copied with explicit altered display metadata, never label as a new observation.
same=dict(rows[0],name='TEST_ONLY same receipt different display alias',reportedModel='display_alias')
assert compare(rows[0],same)=='blocked:same-operation'
same_family=dict(rows[0],name='TEST_ONLY separate receipt same canonical family',operationReceiptId='TEST_ONLY-2')
assert compare(rows[0],same_family)=='blocked:same-canonical-family'
# TEST_ONLY positive comparison demonstrates contract shape only, not actual supplier evidence.
test_distinct=dict(rows[0],name='TEST_ONLY different authority',issuer='fixture.invalid',canonicalFamily='fixture:Other',operationReceiptId='TEST_ONLY-3')
assert compare(rows[0],test_distinct)=='eligible-distinct-issuer-offerings'
assert compare(rows[0],test_distinct,True)=='blocked:proof-not-bound-to-native-attempt'
repo=a.repo
paths=['src/main/core/agent/drivers/gemini-response-relay.ts','src/main/core/agent/drivers/antigravity-acp.ts','src/main/core/agent/drivers/claude-sdk.ts','src/main/core/agent/drivers/codex-app-server.ts']
source=[identity(repo/x,repo) for x in paths]
relay=(repo/paths[0]).read_text();assert 'last={count,credentialMatched:matched,httpStatus:null}' in relay and 'diagnostics:()=>({...last})' in relay
sdk=(repo/paths[2]).read_text();assert "model: m.message?.model" in sdk
result={'scope':'R12 actual authenticated provider evidence + native evidence audit; no physical or production attestation','officialSourceContracts':docs,
 'nativePriorReceipts':native_fields,'nativeSourceFiles':source,
 'actualAuthorityRows':rows,'actualPairComparisons':pairs,'actualDirectDistinctPairProved':False,'actualStrictNativePairProved':False,'oneActualIssuerConfirmedOffering':True,
 'candidateComparisonTestOnly':{'sameReceiptDifferentDisplayBlocked':True,'sameFamilyDifferentReceiptBlocked':True,'syntheticDifferentOfferingShapeEligible':True,'unboundNativeProofBlocked':True},
 'driverBoundaries':['Existing optional Gemini relay diagnostics contains count/credentialMatched/httpStatus, no per-response modelVersion/responseId proof','Claude SDK current assistant item payload model is reported metadata; no independent HTTP issuer binding in the captured evidence','Codex native historical receipts show selected/reported model/provider labels; gateway does not supply upstream issuer proof','Official catalogue alone is not per-call proof; direct standalone receipt cannot retroactively authorize unrelated native turn'],
 'formalPassed':0}
a.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
