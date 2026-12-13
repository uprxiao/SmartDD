from datetime import datetime, timezone
from getpass import getpass
from hashlib import sha256
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener, HTTPRedirectHandler, ProxyHandler
import json, re, ssl, sys

class DirectOnly(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

root=Path(__file__).resolve().parent
output=root/'provider-control.json'
assert not output.exists()
secret=getpass('Authorized isolated test key: ')
assert re.fullmatch(r'sk-[a-zA-Z0-9_-]{20,160}',secret), 'Missing authorized credential'
kind='claude-opus-5-5'
request=Request('https://authorized-relay.invalid/v1/messages',method='POST',headers={
    'x-api-key':secret,'anthropic-version':'2023-06-01','Content-Type':'application/json',
},data=json.dumps({'model':kind,'max_tokens':24,'output_config':{'effort':'high'},'messages':[{'role':'user','content':'Reply only with ISOLATED-CONTROL-17.'}]},separators=(',',':')).encode())
del secret
clock=lambda:datetime.now(timezone.utc).isoformat()
result={'environment':'isolated one-shot HTTP Anthropic control, synthetic content','endpointPath':'/v1/messages','model':kind,'requestedEffort':'high','startedAt':clock(),'responseLimit':32768}
try:
    opener=build_opener(ProxyHandler({}),DirectOnly())
    try:
        response=opener.open(request,timeout=25)
    except HTTPError as failure:
        response=failure
    with response:
        body=response.read(result['responseLimit'])
        value=json.loads(body) if body.lstrip().startswith(b'{') else {}
        key=response.headers.get('request-id') or response.headers.get('x-request-id')
        result.update({'status':response.code,'requestIdentifierSha256':sha256(key.encode()).hexdigest() if key else None})
        if response.code==200:
            usage=value.get('usage',{})
            result.update({'exactReportedModel':value.get('model')==kind,'exactReply':''.join(x.get('text','') for x in value.get('content',[]) if x.get('type')=='text').strip()=='ISOLATED-CONTROL-17.','inputTokens':usage.get('input_tokens'),'outputTokens':usage.get('output_tokens')})
        else:
            allowed={'invalid_request_error','authentication_error','permission_error','not_found_error','rate_limit_error','api_error','overloaded_error','billing_error'}
            code=str((value.get('error') or {}).get('type'))
            result['errorType']=code if code in allowed else 'other-or-unavailable'
except (TimeoutError,URLError,OSError,ValueError) as error:
    result['failureClass']=type(error).__name__
finally:
    del request
    result['finishedAt']=clock()
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(result,ensure_ascii=False))
