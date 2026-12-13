from copy import deepcopy
from datetime import datetime, timezone
from getpass import getpass
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener, HTTPRedirectHandler, ProxyHandler
import json,re

class DirectOnly(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

root=Path(__file__).resolve().parent
out=root/'stream-format-control.json'
assert not out.exists()
secret=getpass('Authorized isolated test key: ')
assert re.fullmatch(r'sk-[a-zA-Z0-9_-]{20,160}',secret)
model='claude-opus-5-5'
base={'model':model,'stream':True,'max_tokens':40,'output_config':{'effort':'high'},
      'system':[{'type':'text','text':'Short synthetic connector diagnostic only.'}],
      'tools':[{'name':'diagnostic_fact','description':'Reports the one synthetic marker only.',
              'input_schema':{'type':'object','properties':{'marker':{'type':'string'}},'additionalProperties':False,'required':['marker']}}],
      'messages':[{'role':'user','content':'Reply with the word CHECK. Do not use the test tool.'}]}
# Two deliberately small independent requests, never a replay of the failed Work.
variants=(('plain-stream-with-declared-tool',{}),('adaptive-stream-with-declared-tool',{'thinking':{'type':'adaptive'}}))
responses=[]
report={'model':model,'endpointPath':'/v1/messages','identicalDeclaredTool':True,'startedAt':datetime.now(timezone.utc).isoformat(),'responses':responses}
opener=build_opener(ProxyHandler({}),DirectOnly())
for label,extra in variants:
    payload=deepcopy(base); payload.update(extra)
    row={'variant':label,'actualRequestedEffort':'high','maxTokens':base['max_tokens'],'stream':True}
    try:
        req=Request('https://authorized-relay.invalid/v1/messages',method='POST',headers={'x-api-key':secret,'anthropic-version':'2023-06-01','Content-Type':'application/json'},data=json.dumps(payload,separators=(',',':')).encode())
        try: response=opener.open(req,timeout=27)
        except HTTPError as error: response=error
        with response:
            raw=response.read(32768).decode('utf-8','replace')
            row['status']=response.code
            if response.code==200:
                framed=[]
                for line in raw.splitlines():
                    if line.startswith('data:') and line[5:].strip().startswith('{'):
                        try:framed.append(json.loads(line[5:]))
                        except ValueError:pass
                allowed={'message_start','content_block_start','content_block_delta','content_block_stop','message_delta','message_stop','error','ping'}
                row['eventTypes']=sorted({e.get('type') for e in framed if e.get('type') in allowed})
                row['terminalSeen']=any(e.get('type')=='message_stop' for e in framed)
                row['errorEventSeen']=any(e.get('type')=='error' for e in framed)
                row['sameModelReported']=any(e.get('type')=='message_start' and e.get('message',{}).get('model')==model for e in framed)
                row['toolEventSeen']=any(e.get('content_block',{}).get('type')=='tool_use' for e in framed)
            else:
                lower=raw.lower()
                row['providerValidation']=bool(re.search(r'validationexception|malformed input|invalid.request',lower))
                row['knownFieldsMentioned']=[f for f in ('thinking','adaptive','temperature','tools','output_config','anthropic-beta','tool_choice') if re.search(r'(?<![\w-])'+f+r'(?![\w-])',lower)]
    except (TimeoutError,URLError,OSError,ValueError) as error:
        row['failureClass']=type(error).__name__
    responses.append(row)
    out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
del secret
report['finishedAt']=datetime.now(timezone.utc).isoformat()
out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(report,ensure_ascii=False))
