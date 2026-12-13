import json,sys,time,urllib.error,urllib.request
from pathlib import Path
class DirectOnlyRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise urllib.error.HTTPError(req.full_url,code,'redirect refused',headers,fp)
endpoint='https://rjmodel.rjupc.com/v1/messages'
model='claude-opus-5-5'
key=sys.stdin.readline().strip()
if not key.startswith('sk-') or len(key)<24:
    raise SystemExit('missing approved private credential on stdin')
request=urllib.request.Request(endpoint,method='POST',data=json.dumps({'model':model,'max_tokens':16,'messages':[{'role':'user','content':'Output only this exact inert code: WY-READY-18'}]}).encode(),headers={'accept':'application/json','content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01'})
del key
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),DirectOnlyRedirect())
start=time.monotonic();result={'route':'approved Anthropic messages endpoint','requestedModel':model,'requests':1}
try:
    with opener.open(request,timeout=18) as response:
        body=json.loads(response.read(65536));result.update(httpStatus=response.status,reportedModel=body.get('model'),exactSyntheticReply=any(x.get('type')=='text' and x.get('text','').strip()=='WY-READY-18' for x in body.get('content',[])))
        usage=body.get('usage') or {};result['numericUsage']={k:usage[k] for k in ('input_tokens','output_tokens') if isinstance(usage.get(k),int)}
except urllib.error.HTTPError as error: result['httpStatus']=error.code
except (urllib.error.URLError,TimeoutError,ValueError,OSError) as error: result['transportState']=type(error).__name__
result['elapsedMs']=round((time.monotonic()-start)*1000);result['workIssued']=False
Path(__file__).with_name('provider-probe.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,ensure_ascii=False))
