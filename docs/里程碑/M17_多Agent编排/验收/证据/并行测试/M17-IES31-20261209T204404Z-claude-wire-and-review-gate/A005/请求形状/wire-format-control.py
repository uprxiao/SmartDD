from copy import deepcopy
from datetime import datetime, timezone
from getpass import getpass
from hashlib import sha256
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener, HTTPRedirectHandler, ProxyHandler
import json,re,sys

class DirectOnly(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

root=Path(__file__).resolve().parent
assert re.fullmatch(r'willyou-a005-request-shape\.[a-zA-Z0-9]{8}',root.name)
phase=sys.argv[1] if len(sys.argv)==2 else 'display'
assert phase in ('display','catalog','inline','minimum','native-controls','native-content')
result=root/(phase+'-wire-controls.json')
assert not result.exists()
secret=getpass('Authorized isolated test key: ')
assert re.fullmatch(r'sk-[a-zA-Z0-9_-]{20,160}',secret)
model='claude-opus-5-5'
url='https://authorized-relay.invalid/v1/messages'
fixtures={}
for kind,count in [('qualification-tools',3),('preparation-tools',28)]:
    source=root/kind/'private-wire-body.json'
    private_headers=json.loads((root/kind/'private-wire-headers.json').read_bytes())
    x=json.loads(source.read_bytes())
    assert x['model']==model and x['stream'] is True and len(x['tools'])==count
    assert x['output_config']=={'effort':'high'} and x['thinking']=={'type':'adaptive','display':'updates'}
    assert any('private, newly created synthetic request shape comparison' in json.dumps(m) for m in x['messages'])
    fixtures[kind]=(x,private_headers,sha256(source.read_bytes()).hexdigest())
watch=('unsupported parameter','unknown parameter','extra inputs','not permitted','not supported','ValidationException','malformed input','thinking.display','thinking','adaptive','anthropic-beta','max_tokens','context_management','input_schema','output_config','oneOf','anyOf','additionalProperties','tool schema','Bedrock Runtime','too long','too many','rate limit','credit','quota','overloaded','messages.1.output_config','messages[1].output_config','messages.1.role','messages[1].role','unexpected role','system role','role must be')
clock=lambda:datetime.now(timezone.utc).isoformat()
rows=[]
report={'scope':'new independent synthetic SDK-generated format controls only; never a replay of the failed Work','phase':phase,'model':model,'startedAt':clock(),'responses':rows,'inputFixtures':{k:x[2] for k,x in fixtures.items()}}
opener=build_opener(ProxyHandler({}),DirectOnly())
display_beta='thinking-display-updates-2026-08-18'

def run(label,kind,*,without_display,without_beta,other_tools=None,inline=None,minimum=False):
    payload,headers,_=fixtures[kind]
    payload=deepcopy(payload); headers=dict(headers)
    if without_display:del payload['thinking']['display']
    if without_beta:headers['anthropic-beta']=','.join(flag for flag in headers['anthropic-beta'].split(',') if flag!=display_beta)
    if other_tools is not None:payload['tools']=deepcopy(fixtures[other_tools][0]['tools'])
    if inline is not None:
        held=[m for m in payload['messages'] if m.get('role')=='system' and m.get('output_config')==payload['output_config']]
        assert len(held)==1 and held[0]['content'] and all(b.get('type')=='text' for b in held[0]['content'])
        del held[0]['output_config']
        if inline=='move-blocks':
            payload['system'].extend(held[0]['content'])
            payload['messages'].remove(held[0])

    if minimum:
        native_max=payload['max_tokens']; native_context=payload['context_management']; native_betas=headers['anthropic-beta']
        native_system=payload['system']; native_metadata=payload['metadata']; native_messages=payload['messages']
        tool_list=payload['tools']
        if minimum=='plan-only':tool_list=[t for t in tool_list if t['name'].endswith('__wy_work_submit_plan')]
        payload={'model':model,'stream':True,'max_tokens':40,'output_config':{'effort':'high'},'thinking':{'type':'adaptive'},
                 'system':[{'type':'text','text':'Short synthetic connector diagnostic only.'}], 'tools':tool_list,
                 'messages':[{'role':'user','content':'Reply with the word CHECK. Do not use any test tool.'}]}
        headers.pop('anthropic-beta')
        if minimum=='max':payload['max_tokens']=native_max
        if minimum=='context':
            payload['context_management']=native_context
            headers['anthropic-beta']='context-management-2025-06-27'
        if minimum=='beta':headers['anthropic-beta']=native_betas
        if minimum=='system':
            payload['system']=native_system
            payload['metadata']=native_metadata
        if minimum=='messages':payload['messages']=native_messages


    wire=json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode()
    row={'variant':label,'fixture':kind,'toolCount':len(payload['tools']),'bodyDigest':sha256(wire).hexdigest(),'requestBytes':len(wire),'maxTokens':payload['max_tokens'],'display':payload['thinking'].get('display'),'displayBeta':display_beta in headers.get('anthropic-beta',''),'startedAt':clock()}
    try:
        req=Request(url,method='POST',headers={**headers,'x-api-key':secret,'Content-Type':'application/json'},data=wire)
        try:resp=opener.open(req,timeout=32)
        except HTTPError as failure:resp=failure
        with resp:
            row['httpStatus']=resp.code
            if resp.code==200:
                seen=set(); limit=0
                for line in resp:
                    limit+=len(line)
                    if limit>196608:row['boundedResponseLimitReached']=True;break
                    if not line.startswith(b'data:'):continue
                    try: event=json.loads(line[5:])
                    except ValueError:continue
                    typ=event.get('type')
                    if typ in {'message_start','content_block_start','content_block_delta','content_block_stop','message_delta','message_stop','error','ping'}:seen.add(typ)
                    if typ=='message_start':row['sameReportedModel']=event.get('message',{}).get('model')==model
                    if typ=='message_stop':break
                    if typ=='content_block_start' and event.get('content_block',{}).get('type')=='tool_use':row['toolProposedExternally']=True
                row['streamTerminal']='message_stop' in seen
                row['providerErrorEvent']='error' in seen
            else:
                raw=resp.read(32768).decode('utf8','replace').lower()
                row['knownTerms']=[term for term in watch if term.lower() in raw]
    except (TimeoutError,URLError,OSError,ValueError) as error:
        row['failureClass']=type(error).__name__
    row['finishedAt']=clock();rows.append(row)
    result.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(row,ensure_ascii=False),flush=True)

if phase=='display':
    run('original-preparation-shape','preparation-tools',without_display=False,without_beta=False)
    run('preparation-without-display-value','preparation-tools',without_display=True,without_beta=False)
    run('preparation-without-display-feature','preparation-tools',without_display=True,without_beta=True)
    run('qualification-without-display-feature','qualification-tools',without_display=True,without_beta=True)
elif phase=='minimum':
    run('minimal-wire-qualification-catalog','qualification-tools',without_display=True,without_beta=True,minimum=True)
    run('minimal-wire-preparation-catalog','preparation-tools',without_display=True,without_beta=True,minimum=True)
    if rows[0].get('streamTerminal') and not rows[1].get('streamTerminal'):
        run('minimal-wire-preparation-plan-only','preparation-tools',without_display=True,without_beta=True,minimum='plan-only')
elif phase=='native-controls':
    run('minimal-preparation-plus-native-output-limit','preparation-tools',without_display=True,without_beta=True,minimum='max')
    run('minimal-preparation-plus-native-context-policy','preparation-tools',without_display=True,without_beta=True,minimum='context')
    if all(row.get('streamTerminal') for row in rows):
        run('minimal-preparation-plus-native-beta-headers','preparation-tools',without_display=True,without_beta=True,minimum='beta')
elif phase=='native-content':
    run('minimal-preparation-plus-native-system-metadata','preparation-tools',without_display=True,without_beta=True,minimum='system')
    run('minimal-preparation-plus-native-inline-messages','preparation-tools',without_display=True,without_beta=True,minimum='messages')
elif phase=='inline':
    run('preparation-with-single-effort-declaration','preparation-tools',without_display=True,without_beta=True,inline='omit-duplicate')
    if rows[-1].get('httpStatus')==200 and rows[-1].get('streamTerminal'):
        run('preparation-with-duplicate-effort-restored','preparation-tools',without_display=True,without_beta=True)
    else:
        run('preparation-with-inline-blocks-relocated','preparation-tools',without_display=True,without_beta=True,inline='move-blocks')
else:
    run('preparation-envelope-with-qualification-tools','preparation-tools',without_display=True,without_beta=True,other_tools='qualification-tools')
    run('qualification-envelope-with-preparation-tools','qualification-tools',without_display=True,without_beta=True,other_tools='preparation-tools')
del secret
report['finishedAt']=clock()
result.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
