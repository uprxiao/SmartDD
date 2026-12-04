#!/usr/bin/env python3
"""R12 actual configured provider identity metadata.
Direct authenticated HTTPS on two pre-approved exact origins only. No proxy,
no redirects, no retries/fallback routes, no credential file reads. Each route
one model catalogue GET + at most one tiny synthetic completion, as necessary.
Persist only selected response metadata and original byte SHA, never content/key.
"""
import argparse,hashlib,http.client,json,os,ssl,time,certifi
from pathlib import Path
from urllib.parse import urlsplit
from datetime import datetime,timezone
P=argparse.ArgumentParser()
for n in ['root','out','input']:P.add_argument('--'+n,type=Path,required=True)
a=P.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve(strict=True);inp=a.input.resolve(strict=True)
assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root)
sha=lambda x:hashlib.sha256(x).hexdigest()
def utc():return datetime.now(timezone.utc).isoformat()
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
for line in (inp/'SHA256.txt').read_text().splitlines():
 h,n=line.split();assert sha((inp/n).read_bytes())==h
prior=json.loads((root/'prior-rj-configured-route.json').read_text())
assert any('https://rjmodel.rjupc.com/v1' in x and 'env_key="OPENAI_API_KEY"' in x for x in prior['command'])
# Current R11 authenticated actual native receipt provenance, not proof of
# physical model identities. Explicit route names fixed, never inferred from user inputs.
routes=[
 {'name':'rjmodel','host':'rjmodel.rjupc.com','model':'gpt-6.1-sol','keyEnv':'RJMODEL_API_KEY','cataloguePath':'/v1/models','completionPath':'/v1/responses','methodKind':'responses'},
 {'name':'deepseek','host':'api.deepseek.com','model':'deepseek-flash','keyEnv':'DEEPSEEK_API_KEY','cataloguePath':'/models','completionPath':'/anthropic/v1/messages','methodKind':'anthropic-messages'},
]
result={'scope':'R12 current authorized configured identities only, official metadata + actual per-call response; no self-report or physical attestation inferred','probeRetries':0,'redirectsFollowed':0,'calls':[],'routes':{},'modelCompletionRequestsIssued':0,'formalPassed':0}
def save():dump(out/'result.json',result)
save()
secrets=[os.environ.get(r['keyEnv'],'') for r in routes]
def safe(v):
 if isinstance(v,str):
  for k in secrets:
   if k:v=v.replace(k,'[REDACTED]')
  return v
 if isinstance(v,list):return [safe(x) for x in v]
 if isinstance(v,dict):return {k:('[REDACTED]' if k.lower() in ('authorization','api_key','apikey','access_token','refresh_token','secret','token','password') else safe(x)) for k,x in v.items()}
 return v
safe_headers={'date','content-type','server','via','x-request-id','request-id','x-deepseek-request-id','x-model-id','x-model','x-model-version','x-provider','openai-version','anthropic-version','x-upstream-request-id','x-upstream-model','x-provider-request-id','x-issuer'}
fields={'id','object','type','name','model','model_id','model_version','canonical_model','canonical_model_id','version','owned_by','provider','issuer','model_provider','system_fingerprint','created','created_at','status','service_tier','usage','stop_reason','stop_sequence','effort','api_capabilities','context_window','max_output_tokens','input_modalities','output_modalities'}
def selected(d):
 if not isinstance(d,dict):return {}
 return {k:safe(v) for k,v in d.items() if k in fields}
def cert_names(c):
 return {k:v for k,v in c}
def call(r,label,method,path,body=None):
 assert r['host'] in ('rjmodel.rjupc.com','api.deepseek.com')
 assert (method,path) in [('GET',r['cataloguePath']),('POST',r['completionPath'])]
 key=os.environ.get(r['keyEnv'],'')
 reqraw=json.dumps(body,separators=(',',':'),ensure_ascii=False).encode() if body is not None else None
 row={'route':r['name'],'label':label,'method':method,'origin':'https://'+r['host'],'path':path,'modelRequested':r['model'] if body else None,'requestBodySHA256':sha(reqraw) if reqraw else None,'credentialEnvNameOnly':r['keyEnv'],'credentialPresent':bool(key),'proxyUsed':False,'redirectFollowing':False,'issuedAtUTC':utc(),'state':'not_sent','credentialValuePersisted':False}
 result['calls'].append(row);save()
 if not key:
  row.update(state='blocked',error='authorized inherited key absent');save();return row
 ctx=ssl.create_default_context(cafile=certifi.where());ctx.check_hostname=True;ctx.verify_mode=ssl.CERT_REQUIRED
 con=http.client.HTTPSConnection(r['host'],443,timeout=35,context=ctx)
 start=time.monotonic()
 try:
  con.connect()
  cert=con.sock.getpeercert();der=con.sock.getpeercert(binary_form=True)
  row['transport']={'tlsVerifiedByExplicitPublicCABundle':True,'caBundleSHA256':sha(Path(certifi.where()).read_bytes()),'caBundlePath':certifi.where(),'sniHostname':r['host'],'tlsVersion':con.sock.version(),'cipher':con.sock.cipher()[0],'certificateSHA256':sha(der),'subject':cert.get('subject'),'issuerCA':cert.get('issuer'),'subjectAltName':cert.get('subjectAltName'),'notBefore':cert.get('notBefore'),'notAfter':cert.get('notAfter'),'peerIP':con.sock.getpeername()[0],'certificateIssuerIsNotModelAuthority':True}
  # Direct verified target, fixed host and path; never log outgoing headers.
  headers={'Authorization':'Bearer '+key,'Accept':'application/json','Accept-Encoding':'identity','User-Agent':'WillYou-M17-identity-research/1','Connection':'close'}
  if body is not None:headers['Content-Type']='application/json'
  if r['methodKind']=='anthropic-messages' and method=='POST':headers['anthropic-version']='2023-06-01'
  row['requestHeaderNames']=sorted(headers);row['state']='issued'
  if method=='POST':result['modelCompletionRequestsIssued']+=1
  save()
  con.request(method,path,body=reqraw,headers=headers)
  resp=con.getresponse();row['httpStatus']=resp.status
  row['selectedResponseHeaders']={k.lower():safe(v) for k,v in resp.getheaders() if k.lower() in safe_headers}
  if 300<=resp.status<400:
   loc=resp.getheader('Location')
   # Never follow or send credential to redirect target.
   row['redirectOffered']=bool(loc);row['redirectOfferedOrigin']=urlsplit(loc).netloc if loc else None
   row['state']='redirect-denied';row['elapsedMs']=round((time.monotonic()-start)*1000);save();return row
  raw=resp.read(2*1024*1024+1)
  if len(raw)>2*1024*1024:
   row.update(state='response-too-large',elapsedMs=round((time.monotonic()-start)*1000));save();return row
  row['responseBytes']=len(raw);row['responseSHA256']=sha(raw)
  try:j=json.loads(raw)
  except Exception:
   row.update(state='non-json-response',elapsedMs=round((time.monotonic()-start)*1000));save();return row
  row['responseTopLevelFields']=sorted(j.keys()) if isinstance(j,dict) else None
  if not (200<=resp.status<300):
   # Error classification fields only, not provider text/content or credentials.
   e=j.get('error') if isinstance(j,dict) else None
   row['errorMetadata']={k:safe(v) for k,v in e.items() if k in ['type','code','param','status']} if isinstance(e,dict) else None
   row.update(state='http-error',elapsedMs=round((time.monotonic()-start)*1000));save();return row
  row['state']='success';row['responseMetadata']=selected(j)
  if label=='catalogue':
   data=j.get('data',[]) if isinstance(j,dict) else []
   row['catalogueRecordCount']=len(data) if isinstance(data,list) else None
   # Scope to requested model, plus official DeepSeek catalogue model IDs to
   # document the issuer's current public family/alias mapping. No account data.
   matches=[x for x in data if isinstance(x,dict) and (x.get('id')==r['model'] or x.get('model')==r['model'])] if isinstance(data,list) else []
   row['selectedModelRecords']=[selected(x) for x in matches]
   row['catalogueRelatedOfficialOfferings']=[selected(x) for x in data if isinstance(x,dict) and r['name']=='deepseek' and isinstance(x.get('id'),str) and x['id'].startswith('deepseek-')]
  else:
   # Never persist assistant text. Only count/type and terminal status/usage;
   # identity uses the authenticated response envelope, not self-report.
   items=j.get('output',j.get('content',[])) if isinstance(j,dict) else []
   row['responseItemTypes']=[x.get('type') for x in items if isinstance(x,dict)] if isinstance(items,list) else []
   row['responseContentPersisted']=False
  row['elapsedMs']=round((time.monotonic()-start)*1000);save();return row
 except Exception as e:
  row['state']='transport-unknown' if row['state']=='issued' else 'transport-blocked-before-request'
  row['errorType']=type(e).__name__;row['safeError']=safe(str(e));row['elapsedMs']=round((time.monotonic()-start)*1000);save();return row
 finally:con.close()
for r in routes:
 cat=call(r,'catalogue','GET',r['cataloguePath'])
 # If the origin/API authentication is not confirmed, do not resend or
 # initiate a completion unless a definite 404/405 indicates only catalogue unsupported.
 if cat['state']!='success' and not (cat.get('httpStatus') in (404,405) and cat['state']=='http-error'):
  result['routes'][r['name']]={'catalogue':cat,'completion':None,'reason':'catalogue transport/auth/response not confirmed; no completion'};save();continue
 if cat['state']=='success' and not cat.get('selectedModelRecords'):
  cat['requestedAliasAbsentFromCatalogue']=True # Current prior actual configured alias; initiate at most its one distinct per-call probe, never switch model.
  save()
 if r['name']=='rjmodel':
  payload={'model':r['model'],'input':'Reply only with OK.','max_output_tokens':32,'store':False,'stream':False}
 else:
  payload={'model':r['model'],'max_tokens':32,'messages':[{'role':'user','content':'Reply only with OK.'}],'thinking':{'type':'disabled'},'stream':False}
 complete=call(r,'identity-metadata-completion','POST',r['completionPath'],payload)
 result['routes'][r['name']]={'catalogue':cat,'completion':complete}
 save()
result['terminalStatus']='observed'
save()
# Strict secret check without outputting any key. Only selected metadata artifact persisted.
data=(out/'result.json').read_bytes()
assert all(not k or k.encode() not in data for k in secrets)
dump(out/'secret-audit.json',{'exactExistingCredentialValuesAbsent':True,'rawResponseBodyNotPersisted':True,'assistantContentNotPersisted':True,'requestBodyOnlySyntheticPromptSHA256':True})
