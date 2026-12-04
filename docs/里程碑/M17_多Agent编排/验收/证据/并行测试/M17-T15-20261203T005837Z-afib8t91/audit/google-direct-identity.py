#!/usr/bin/env python3
"""R12 direct official Google Gemini API identity metadata, isolated one-time probe.
Not a receipt for AGY's native turn. Existing configured GEMINI_API_KEY only,
the publicly documented official API origin and previously selected exact model ID.
No credential values or raw model thought / user data stored. No redirects/retries.
"""
import json,hashlib,os,ssl,urllib.request,urllib.error,urllib.parse,time,uuid
from pathlib import Path
p=Path(__file__).resolve().parent
assert p.parent.name.startswith('m17-t15-r12.')
out=p/'google-direct';out.mkdir(exist_ok=False)
key=os.environ.get('GEMINI_API_KEY','')
assert key,'configured Gemini API key unavailable'
model='gemini-3.8-flash'
origin='https://generativelanguage.googleapis.com'
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
proxies=urllib.request.getproxies()
safe={}
for name,value in proxies.items():
    if name not in ('http','https','all'): continue
    u=urllib.parse.urlsplit(value)
    if u.scheme in ('http','https') and u.hostname in ('127.0.0.1','localhost','::1') and not u.username and not u.password:
        safe[name]=value
    else:
        raise RuntimeError('unexpected proxy configuration; refusing secret transmission')
if proxies.get('no'): safe['no']=proxies['no']
ctx=ssl.create_default_context()
opener=urllib.request.build_opener(urllib.request.ProxyHandler(safe),urllib.request.HTTPSHandler(context=ctx),NoRedirect())
def sha(b):return hashlib.sha256(b).hexdigest()
def dump(file,obj):
    b=(json.dumps(obj,ensure_ascii=False,indent=2)+'\n').encode()
    assert key.encode() not in b,'credential literal would be archived'
    for v in safe.values():
        if v and v.encode() in b:raise AssertionError('proxy literal would be archived')
    (out/file).write_bytes(b)
def cert_info(resp):
    try:
        sock=resp.fp.raw._sock
        return {'peerCertSHA256':sha(sock.getpeercert(binary_form=True)),'subject':sock.getpeercert().get('subject'),'issuer':sock.getpeercert().get('issuer'),'tlsVersion':sock.version(),'hostnameVerifiedByDefaultSSLContext':True}
    except Exception:return {'hostnameVerifiedByDefaultSSLContext':True,'peerCertificateDetailsAvailable':False}
def request(label,path,method='GET',body=None):
    url=origin+path
    assert urllib.parse.urlsplit(url).hostname=='generativelanguage.googleapis.com'
    data=None if body is None else json.dumps(body,separators=(',',':')).encode()
    req=urllib.request.Request(url,data,method=method,headers={'x-goog-api-key':key,'Accept':'application/json',**({'Content-Type':'application/json'} if data else {})})
    receipt={'operationId':str(uuid.uuid4()),'method':method,'url':url,'requestBodySHA256':sha(data) if data else None,'issuedAt':time.time(),'requestKind':label,'keyNameOnly':'GEMINI_API_KEY','proxyMode':'existing unauthenticated loopback only' if safe else 'direct','retryCount':0,'tlsDefaultVerify':True}
    dump(label+'-issued.json',receipt)
    actual=None
    try:
        with opener.open(req,timeout=35) as r:
            receipt.update(status=r.status,returnedURL=r.geturl(),peer=cert_info(r),headers={n:r.headers[n] for n in ('Date','Content-Type','X-Request-Id','x-google-request-id','server') if n in r.headers})
            assert r.geturl()==url, 'unexpected redirect'
            raw=r.read(262145);assert len(raw)<=262144
            receipt.update(bodySHA256=sha(raw),bodyBytes=len(raw))
            actual=json.loads(raw)
    except urllib.error.HTTPError as e:
        raw=e.read(131073)
        receipt.update(status=e.code,returnedURL=e.geturl(),bodySHA256=sha(raw),bodyBytes=len(raw),errorType='HTTPError')
        try:
            error=json.loads(raw).get('error',{})
            receipt['errorInfo']={k:error[k] for k in ('code','status') if k in error and isinstance(error[k],(int,str))}
        except Exception:pass
    except Exception as e:
        # No raw error string in archive (could contain credentials/proxy details).
        receipt['errorType']=type(e).__name__
    receipt['endedAt']=time.time()
    return receipt,actual
catalog,raw=request('catalog','/v1beta/models/'+model)
if isinstance(raw,dict):
    catalog['selectedMetadata']={k:raw[k] for k in ('name','baseModelId','version','displayName','supportedGenerationMethods','inputTokenLimit','outputTokenLimit') if k in raw}
dump('catalog-receipt.json',catalog)
receipt=None
if isinstance(raw,dict) and catalog.get('status')==200 and raw.get('name')=='models/'+model and 'generateContent' in raw.get('supportedGenerationMethods',[]):
    body={'contents':[{'role':'user','parts':[{'text':'Reply with OK only.'}]}],'generationConfig':{'maxOutputTokens':32}}
    receipt,raw=request('generation','/v1beta/models/'+model+':generateContent','POST',body)
    if isinstance(raw,dict):
        receipt['selectedMetadata']={k:raw[k] for k in ('modelVersion','responseId','modelStatus','modelStage','usageMetadata') if k in raw}
        receipt['candidateFinishReason']=[c.get('finishReason') for c in raw.get('candidates',[]) if isinstance(c,dict)]
        receipt['candidatePresent']=bool(raw.get('candidates'))
        # Content is not identity evidence; retain equality/hash only.
        parts=[part.get('text','') for c in raw.get('candidates',[]) for part in c.get('content',{}).get('parts',[]) if isinstance(part,dict) and not part.get('thought')]
        text=''.join(parts)
        receipt['answerSHA256']=sha(text.encode());receipt['answerExactOK']=text.strip()=='OK'
    dump('generation-receipt.json',receipt)
meta=receipt.get('selectedMetadata',{}) if receipt else {}
result={'scope':'new direct official Google API request, not AGY/native session','catalogHTTP':catalog.get('status'),'catalogExactMatch':catalog.get('selectedMetadata',{}).get('name')=='models/'+model,
        'generationIssued':receipt is not None,'generationHTTP':receipt.get('status') if receipt else None,'generationResponseIdPresent':bool(meta.get('responseId')),'serverReportedModelVersion':meta.get('modelVersion'),
        'directOfficialPerCallModelVersionObserved':bool(receipt and receipt.get('status')==200 and meta.get('modelVersion') and meta.get('responseId')),'boundToAnyExistingNativeTurn':False,'physicalBackendAttestation':False,'unknownGeneration':bool(receipt and not receipt.get('status')),'noProbeRetry':True}
dump('result.json',result)
print(json.dumps(result,ensure_ascii=False))
