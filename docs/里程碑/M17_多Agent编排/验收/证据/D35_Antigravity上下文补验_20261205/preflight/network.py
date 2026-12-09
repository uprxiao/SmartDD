#!/usr/bin/env python3
import os,subprocess,json, pathlib,time,re
from urllib.parse import urlsplit
root=pathlib.Path(__file__).resolve().parent
key=os.getenv('RJMODEL_API_KEY','')
assert key
url='https://rjmodel.rjupc.com'
meta='\nD35_META %{http_code} %{ssl_verify_result} %{num_redirects} %{time_total}'
def run(label,path,auth=False,direct=False):
 cmd=['/usr/bin/curl','-q','--silent','--show-error','--proto','=https','--max-redirs','0','--connect-timeout','12','--max-time','25','--max-filesize','1048576','--write-out',meta]
 if direct:cmd.extend(['--noproxy','*'])
 if auth:cmd.extend(['--config','-'])
 else:cmd.extend(['--head'])
 cmd.append(url+path)
 inp=('header = '+json.dumps('x-goog-api-key: '+key)+'\n').encode() if auth else None
 start=time.time()
 try:p=subprocess.run(cmd,input=inp,capture_output=True,timeout=30)
 except subprocess.TimeoutExpired:return {'label':label,'timeout':True}
 raw,_,m=p.stdout.rpartition(b'\nD35_META ');parts=m.decode('ascii','replace').strip().split()
 try:d=json.loads(raw)
 except:d={}
 vals={k:d.get(k) for k in ('name','displayName','version','supportedGenerationMethods','inputTokenLimit','outputTokenLimit') if k in d}
 e=d.get('error',{}) if isinstance(d,dict) else {}
 return {'label':label,'curlExit':p.returncode,'elapsedSec':round(time.time()-start,3),'http':int(parts[0]) if len(parts)==4 else None,'tlsVerify':int(parts[1]) if len(parts)==4 else None,'redirects':int(parts[2]) if len(parts)==4 else None,'providerModelFields':vals,'errorStatus':e.get('status') if isinstance(e,dict) else None,'stderrClass':next((c for c in ['SSL','Operation timed out','Connection reset','Could not resolve','Failed to connect'] if c.lower() in p.stderr.decode('utf-8','replace').lower()),None)}
rows=[run('head-current-route','/'),run('head-direct-configured-origin','/',direct=True),run('exact-catalog-current-route','/v1beta/models/gemini-4-neon',auth=True),run('exact-catalog-direct-route','/v1beta/models/gemini-4-neon',auth=True,direct=True)]
(root/'network.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n');print(json.dumps(rows,ensure_ascii=False))
