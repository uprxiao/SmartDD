# Only the previous already closed relay's schema-limited safe projections.
# Do not open its config, DB, raw payload or native/credential state.
import hashlib,json,pathlib
old=pathlib.Path('/private/tmp/willyou-dev115-native-qualification.R0TzxS')
now=pathlib.Path('/private/tmp/willyou-dev116-native-batch.iBtfBR/qualification-carrier')
p=old/'live-v3/relay-state.json'; raw=p.read_bytes();s=json.loads(raw)
approved_bytes=(now/'original/approved-probe-contract.json').read_bytes();approved=json.loads(approved_bytes)
assert s['mode']=='live' and s['closed'] and s['upstreamCount']==9 and s['unknown'] is False and s['scopeClosed']
assert len(s['requests'])>=10
rows=[]
allowed_header_names={'anthropic-version','anthropic-beta','user-agent','x-app','x-stainless-lang','x-stainless-package-version','x-stainless-runtime','x-stainless-runtime-version'}
for r in s['requests'][:10]:
 headers=r['protocolHeaders'];assert set(headers)<=allowed_header_names
 base={k:r[k] for k in ('seq','stage','path','forwarded','status','known','complete')}
 base['protocolHeaders']=headers
 if r.get('rejected'):base['rejected']=r['rejected']
 a=r.get('admission')
 if a:
  base['admission']={k:a[k] for k in ['ok','kind','model','effort','declaredTools','systemDigest','toolsDigest','rolePayloadDigest','roleCodeDigest','nativeSessionIdDigest','actualGeneratedDeviceChecked','maxPage','historicalTools','historicalResults'] if k in a}
 e=r.get('response')
 if e:base['response']={k:e[k] for k in ('sse','complete','messageStop','verifiedToolBlocks') if k in e}
 if r.get('observedToolUses'):
  base['observedToolUses']=[{k:t[k] for k in ('stage','name','idDigest','inputDigest')} for t in r['observedToolUses']]
 rows.append(base)
for r in rows[:9]:assert r['forwarded'] and r['known'] and r['complete'] and r['status'] in (200,400)
r=rows[9];assert r['seq']==10 and r['forwarded'] is False and r['rejected']=='exact-public-native-protocol-headers' and 'admission' not in r
assert {k:v for k,v in r['protocolHeaders'].items() if k!='anthropic-beta'}==approved['nativeHeaderBase']
assert set(r['protocolHeaders']['anthropic-beta'].split(','))-set(approved['approvedNativeBetaTokens'])=={'fallback-credit-2026-06-01'}
out={'schema':1,'scope':'original exact public protocol headers and already-safe prior request/response/role/session digests only; no body, token, raw provider text or actual new admission','retainedRelayByteSha256':hashlib.sha256(raw).hexdigest(),
'approvedContractByteSha256':hashlib.sha256(approved_bytes).hexdigest(),'observedPriorHttpCount':9,'unknown':False,'actualOriginalSeq10BodyAdmissionObserved':False,
'approved':{k:approved[k] for k in ('systemDigest','toolsDigest','pingProtocolHeaders','nativeHeaderBase','approvedNativeBetaTokens')},'rows':rows,'oldPhysicalScopeRecorded':bool(s.get('ownedScope',{}).get('nativeMemoryDirExistsAndEmpty'))}
(now/'archive/retained-live-v3-public-protocol.json').write_text(json.dumps(out,indent=2)+'\n')
