#!/usr/bin/env python3
"""Independent QA helpers shared by host-only acceptance tests (not product implementation)."""
import urllib.request,urllib.error,urllib.parse,json,hashlib,traceback,sys,time
from pathlib import Path
class Client:
 def __init__(self,base):
  assert base.startswith('http://127.0.0.1:');self.base=base;self.requests=[]
 def request(self,method,path,body=None,query=None):
  assert path.startswith('/') and not path.startswith('//')
  if query:path+='?'+urllib.parse.urlencode(query)
  data=None if body is None else json.dumps(body,ensure_ascii=False).encode('utf-8')
  r=urllib.request.Request(self.base+path,data=data,method=method,headers={'Content-Type':'application/json','Accept':'application/json'})
  try:
   with urllib.request.urlopen(r,timeout=5) as h:code=h.status;raw=h.read()
  except urllib.error.HTTPError as h:code=h.code;raw=h.read()
  try:x=json.loads(raw.decode('utf-8')) if raw else None
  except (ValueError,UnicodeDecodeError):x=raw.decode('utf-8','replace')[:1500]
  self.requests.append({'method':method,'path':path,'body':body,'status':code,'response':x})
  return code,x
 def get(self,path,query=None):return self.request('GET',path,query=query)
 def post(self,path,body):return self.request('POST',path,body)
 def put(self,path,body):return self.request('PUT',path,body)
class Checks:
 def __init__(self):self.rows=[]
 def check(self,id,desc,fn):
  t=time.monotonic()
  try:r=fn();result={'id':id,'description':desc,'passed':True,'actual':r}
  except Exception as e:result={'id':id,'description':desc,'passed':False,'error':type(e).__name__+': '+str(e),'trace':traceback.format_exc(limit=4)}
  result['elapsedSeconds']=round(time.monotonic()-t,3);self.rows.append(result);print(id,'PASS' if result['passed'] else 'FAIL',desc,'',str(result.get('error',''))[:200],flush=True)
 def result(self):return {'passed':sum(x['passed'] for x in self.rows),'total':len(self.rows),'checks':self.rows}
def eq(got,want):
 assert got==want,('got',got,'expected',want)
 return got
def status(row,allowed):
 a,b=row; assert a in allowed,('HTTP',a,'expected',allowed,b);return b
