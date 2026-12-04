#!/usr/bin/env python3
"""Official Google Gemini identity probe using the system curl trust store.
First Python TLS failed in environment; no-auth curl validated without -k.
Read-only catalog, then at most one new harmless generation for an exact
previously configured model listed by authenticated API. No old turn reuse."""
import json,hashlib,os,subprocess,urllib.request,urllib.parse,tempfile,time,uuid
from pathlib import Path
p=Path(__file__).resolve().parent;out=p/'google-system-tls';out.mkdir(exist_ok=False)
assert p.parent.name.startswith('m17-t15-r12.')
key=os.environ['GEMINI_API_KEY'];assert key and '\n' not in key and '\r' not in key
root='https://generativelanguage.googleapis.com'
# Only the exact known configured AGY models from R11 native actual catalog.
configured=['gemini-3.8-flash','gemini-3.7-flash','gemini-3.6-flash','gemini-3.1-pro','gemini-4-neon','gemini-4-carbon','gemini-4-hydrogen','gemini-4-argon']
proxies=urllib.request.getproxies()
for name,v in proxies.items():
 if name in ('http','https','all'):
    u=urllib.parse.urlsplit(v)
    assert u.scheme in ('http','https') and u.hostname in ('127.0.0.1','localhost','::1') and not u.username and not u.password
def sha(b):return hashlib.sha256(b).hexdigest()
def dump(file,obj):
 data=(json.dumps(obj,ensure_ascii=False,indent=2)+'\n').encode();assert key.encode() not in data
 for v in proxies.values():
    if v and v.encode() in data:raise AssertionError('proxy literal in archive')
 (out/file).write_bytes(data)
def req(label,path,method='GET',body=None):
 url=root+path;assert urllib.parse.urlsplit(url).hostname=='generativelanguage.googleapis.com'
 b=None if body is None else json.dumps(body,separators=(',',':')).encode()
 row={'operationId':str(uuid.uuid4()),'url':url,'requestMethod':method,'requestBodySHA256':sha(b) if b else None,'issuedAt':time.time(),'keyNameOnly':'GEMINI_API_KEY','tlsValidation':'system curl, verified, no insecure flag','retryCount':0}
 dump(label+'-issued.json',row)
 rawobj=None
 with tempfile.TemporaryDirectory(prefix='request-',dir=p) as t:
    q=Path(t);fp=q/'body';hp=q/'headers'
    cmd=['/usr/bin/curl','--config','-','--proto','=https','--max-redirs','0','--connect-timeout','10','--max-time','35','--silent','--show-error','--request',method,'--output',str(fp),'--dump-header',str(hp),'--write-out','%{http_code}\n%{ssl_verify_result}\n%{url_effective}\n',url]
    if b:cmd+=['--header','Content-Type: application/json','--data-binary',b.decode()]
    # Secret via stdin only; absent from argv, file, screen, output.
    inp=('header = '+json.dumps('x-goog-api-key: '+key)+'\n').encode()
    r=subprocess.run(cmd,input=inp,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=40)
    fields=r.stdout.decode(errors='replace').splitlines();row.update(exit=r.returncode,httpCode=int(fields[0]) if fields and fields[0].isdigit() else None,sslVerifyResult=int(fields[1]) if len(fields)>1 and fields[1].isdigit() else None,urlEffective=fields[2] if len(fields)>2 else None,stderrSHA256=sha(r.stderr),stderrBytes=len(r.stderr))
    if row['urlEffective'] is not None:assert row['urlEffective']==url
    if fp.exists():
       raw=fp.read_bytes();row.update(bodySHA256=sha(raw),bodyBytes=len(raw))
       if len(raw)<=1048576:
          try:rawobj=json.loads(raw)
          except Exception:pass
    if hp.exists():
       row['selectedHeaders']={}
       for l in hp.read_text(errors='replace').splitlines():
          n,sep,v=l.partition(':')
          if sep and n.lower() in ('date','content-type','x-request-id','x-google-request-id','server'):
             row['selectedHeaders'][n.lower()]=v.strip()
    if isinstance(rawobj,dict) and row['httpCode']!=200:
       err=rawobj.get('error',{});row['errorInfo']={k:err[k] for k in ('code','status') if k in err}
 row['endedAt']=time.time()
 return row,rawobj
def meta(raw):return {k:raw[k] for k in ('name','baseModelId','version','displayName','supportedGenerationMethods','inputTokenLimit','outputTokenLimit') if k in raw}
def trusted(row):return row.get('exit')==0 and row.get('sslVerifyResult')==0 and row.get('httpCode')==200
c,raw=req('catalog-exact','/v1beta/models/'+configured[0]);selected=None
c['selectedMetadata']=meta(raw) if isinstance(raw,dict) and trusted(c) else {}
if trusted(c) and isinstance(raw,dict) and raw.get('name')=='models/'+configured[0] and 'generateContent' in raw.get('supportedGenerationMethods',[]):selected=configured[0]
dump('catalog-exact-receipt.json',c)
lst=None
if selected is None and c.get('exit')==0 and c.get('sslVerifyResult')==0 and c.get('httpCode') in (400,404):
    lst,raw=req('catalog-intersection','/v1beta/models?pageSize=100')
    available={r.get('name'):r for r in raw.get('models',[]) if isinstance(r,dict)} if trusted(lst) and isinstance(raw,dict) else {}
    lst['exactConfiguredIntersection']=[meta(available['models/'+x]) for x in configured if 'models/'+x in available]
    lst['listContinues']=bool(raw.get('nextPageToken')) if isinstance(raw,dict) and trusted(lst) else None
    selected=next((x for x in configured if 'generateContent' in available.get('models/'+x,{}).get('supportedGenerationMethods',[])),None)
    dump('catalog-intersection-receipt.json',lst)
g=None
if selected:
    g,raw=req('generation','/v1beta/models/'+selected+':generateContent','POST',{'contents':[{'role':'user','parts':[{'text':'Reply with OK only.'}]}],'generationConfig':{'maxOutputTokens':32}})
    if isinstance(raw,dict) and trusted(g):
       g['selectedMetadata']={k:raw[k] for k in ('modelVersion','responseId','modelStatus','modelStage','usageMetadata') if k in raw}
       g['finishReasons']=[x.get('finishReason') for x in raw.get('candidates',[]) if isinstance(x,dict)]
       g['candidatePresent']=bool(raw.get('candidates'))
       text=''.join(x.get('text','') for a in raw.get('candidates',[]) for x in a.get('content',{}).get('parts',[]) if isinstance(x,dict) and not x.get('thought'))
       g['answerExactOK']=text.strip()=='OK';g['answerSHA256']=sha(text.encode())
    dump('generation-receipt.json',g)
m=g.get('selectedMetadata',{}) if g else {}
res={'scope':'new direct official Gemini API request, never retroactive AGY turn proof','exactCatalogHTTP':c.get('httpCode'),'listHTTP':lst.get('httpCode') if lst else None,'selectedExactConfiguredModel':selected,'generationIssued':g is not None,'generationHTTP':g.get('httpCode') if g else None,'serverReportedModelVersion':m.get('modelVersion'),'generationResponseIdPresent':bool(m.get('responseId')),'directOfficialPerCallModelVersionObserved':bool(g and trusted(g) and m.get('modelVersion') and m.get('responseId')),'boundToAnyExistingNativeTurn':False,'physicalBackendAttestation':False,'unknownGeneration':bool(g is not None and not trusted(g) and g.get('httpCode') in (None,0)),'noProbeRetry':True}
dump('result.json',res);print(json.dumps(res,ensure_ascii=False))
