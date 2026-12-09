import os,json,urllib.request,urllib.error,hashlib,sys,time,ssl
from pathlib import Path
from datetime import datetime,timezone
key=os.environ.get('RJMODEL_API_KEY')
if not key:raise SystemExit('existing test credential unavailable')
out=Path(sys.argv[1])
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*a,**k):raise urllib.error.HTTPError(a[0].full_url, a[2], 'redirect refused',a[3],a[4])
uri='https://rjmodel.rjupc.com/v1beta/models/gemini-4-neon:streamGenerateContent?alt=sse'
body={'systemInstruction':{'parts':[{'text':'This is an isolated synthetic inventory check. Return exactly MATCH if the two numbers match, otherwise MISMATCH. Do not use tools.'}]},'contents':[{'role':'user','parts':[{'text':'Synthetic diagnosis item N54: expected count 12; observed count 12.'}]}],'generationConfig':{'temperature':0,'maxOutputTokens':1024,'thinkingConfig':{'thinkingLevel':'MEDIUM'}}}
data=json.dumps(body).encode()
req=urllib.request.Request(uri,data=data,headers={'x-goog-api-key':key,'Content-Type':'application/json','Accept':'text/event-stream','Accept-Encoding':'identity'},method='POST')
receipt={'origin':'https://rjmodel.rjupc.com','model':'gemini-4-neon','requestedEffort':'MEDIUM','requestSHA256':hashlib.sha256(data).hexdigest(),'requestCount':1,'started':datetime.now(timezone.utc).isoformat(),'knownFixtureOnly':True,'events':[]}
try:
 with urllib.request.build_opener(NoRedirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context())).open(req,timeout=90) as r:
  receipt.update(status=r.status,contentType=r.headers.get_content_type(),encoding=r.headers.get('content-encoding'))
  raw=r.read(1024*1024+1);receipt.update(responseBytes=len(raw),responseSHA256=hashlib.sha256(raw).hexdigest())
  lines=raw.decode('utf-8',errors='replace').splitlines()
  for l in lines:
   if l.startswith('data:'): l=l[5:].strip()
   try:x=json.loads(l)
   except:continue
   if not isinstance(x,dict):continue
   row={'keys':list(x),'modelVersion':x.get('modelVersion'),'usage':x.get('usageMetadata'),'hasError':isinstance(x.get('error'),dict),'errorStatus':x.get('error',{}).get('status') if isinstance(x.get('error'),dict) else None,'candidates':[]}
   for c in x.get('candidates',[]):
    row['candidates'].append({'finishReason':c.get('finishReason'),'visibleText':''.join(str(p.get('text','')) for p in c.get('content',{}).get('parts',[]) if p.get('thought') is not True)[:80], 'partShapes':[{k:type(v).__name__ for k,v in p.items()} for p in c.get('content',{}).get('parts',[])]})
   receipt['events'].append(row)
except urllib.error.HTTPError as e:
 receipt['status']=e.code;raw=e.read(65536);receipt.update(responseBytes=len(raw),responseSHA256=hashlib.sha256(raw).hexdigest())
 try:
  o=json.loads(raw);receipt['errorShape']={'keys':list(o),'type':o.get('error',{}).get('type'), 'status':o.get('error',{}).get('status')}
 except: pass
except Exception as e:
 receipt['errorClass']=type(e).__name__
finally:
 receipt['ended']=datetime.now(timezone.utc).isoformat()
 out.write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({k:receipt.get(k) for k in ('status','contentType','responseBytes','errorClass')},ensure_ascii=False))
