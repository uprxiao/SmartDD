import datetime
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import ssl
import sys
import time

root = Path(__file__).resolve().parent
assert root.parent == Path('/private/tmp') and re.fullmatch(r'willyou-a005-relay-[A-Za-z0-9]+', root.name)
assert root.stat().st_mode & 0o077 == 0
target = 'rjmodel.rjupc.com'
model = 'claude-opus-5-5'
marker = 'WY-A005-4172'
request = {'model': model,'max_tokens': 48,'output_config':{'effort':'high'},
           'messages':[{'role':'user','content':'For a synthetic text transport test, reply with exactly '+marker+' and nothing else.'}]}
data = json.dumps(request,separators=(',',':')).encode()
result = {'endpoint':'https://'+target+'/v1/messages','requestedModel':model,'requestedEffort':'high',
          'method':'POST','scope':'one new synthetic text-only request; no tools or project data',
          'bodySha256':hashlib.sha256(data).hexdigest(),'requestCount':0,
          'startedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}
key = sys.stdin.readline(511).strip()
if not re.fullmatch(r'sk-[A-Za-z0-9_-]{20,160}',key):
    result['status']='no-valid-stdin-input'
else:
    tick=time.monotonic()
    conn=None
    try:
        conn=http.client.HTTPSConnection(target,port=443,timeout=28,context=ssl.create_default_context())
        conn.connect()
        result['tlsEstablished']=True
        result['requestCount']=1
        conn.request('POST','/v1/messages',data,{'content-type':'application/json','accept':'application/json',
                      'x-api-key':key,'anthropic-version':'2023-06-01','connection':'close'})
        response=conn.getresponse()
        result['httpStatus']=response.status
        body=response.read(1048577)
        if len(body)>1048576:
            result['status']='bounded-response-exceeded'
        else:
            val=json.loads(body)
            if response.status==200 and isinstance(val,dict):
                result['modelMatches']=val.get('model')==model
                text=''.join(b.get('text','') for b in val.get('content',[]) if isinstance(b,dict) and b.get('type')=='text')
                result['syntheticReplyMatches']=text.strip()==marker
                result['stopReason']=val.get('stop_reason') if val.get('stop_reason') in ('end_turn','max_tokens','stop_sequence','tool_use','refusal') else None
                usage=val.get('usage',{})
                if isinstance(usage,dict):
                    result['reportedTokens']={f:usage[f] for f in ('input_tokens','output_tokens') if type(usage.get(f)) is int}
                result['status']='observed-success' if result['modelMatches'] and result['syntheticReplyMatches'] else 'observed-mismatch'
            else:
                error=(val.get('error') or {}) if isinstance(val,dict) else {}
                if isinstance(error,dict) and error.get('type') in ('authentication_error','permission_error','invalid_request_error','not_found_error','rate_limit_error','overloaded_error','api_error'):
                    result['errorType']=error['type']
                result['status']='http-rejected'
    except (TimeoutError,OSError,ValueError,http.client.HTTPException,TypeError) as error:
        result['status']='outcome-unobserved' if result['requestCount'] and 'httpStatus' not in result else 'probe-incomplete'
        result['failureClass']=type(error).__name__
    finally:
        if conn is not None:conn.close()
        result['elapsedMs']=round((time.monotonic()-tick)*1000)
        key=None
result['endedAt']=datetime.datetime.now(datetime.timezone.utc).isoformat()
with os.fdopen(os.open(root/'result.json',os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600),'w') as f:
    json.dump(result,f,indent=2)
    f.write('\n')
print(json.dumps(result))
