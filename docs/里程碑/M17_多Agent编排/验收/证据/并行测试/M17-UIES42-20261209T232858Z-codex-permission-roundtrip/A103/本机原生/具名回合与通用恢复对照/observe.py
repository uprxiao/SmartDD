from hashlib import file_digest, sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import select
import subprocess
import threading
import time

root = Path(__file__).resolve().parent
assert root.parent.name.startswith('M17-A103-codex-sandbox.') and root.parent.parent == Path('/private/tmp')
for name in ('home', 'settings', 'scratch', 'fixture'):
    (root/name).mkdir(mode=0o700)
home,settings,scratch,cwd = (root/name for name in ('home','settings','scratch','fixture'))
original = cwd/'original.txt'
original.write_text('Synthetic file; no application or user data.\n')
original_digest = sha256(original.read_bytes()).hexdigest()
binary = Path('/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex')
with binary.open('rb') as f:
    executable = file_digest(f,'sha256').hexdigest()
assert executable=='c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2'
transcripts=[]; requests=[]
model='synthetic-qualification-fixture'
markers=('WY_SCOPE_FIRST_82741','WY_SCOPE_COLD_RESUME_82741')

class Peer(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def do_POST(self):
        length=int(self.headers.get('Content-Length','0'))
        if self.path!='/v1/responses' or not 0<length<2*1024*1024:
            self.send_error(400);return
        body=json.loads(self.rfile.read(length))
        inputs=body.get('input',[])
        messages=[part.get('text','') for item in inputs if item.get('role')=='user' for part in item.get('content',[])]
        expected=[m for m in markers if any(m in text for text in messages)]
        requests.append({'path':self.path,'model':body.get('model'),'markers':expected,'authHeaderPresent':bool(self.headers.get('authorization'))})
        if len(requests)>2 or body.get('model')!=model or not expected or self.headers.get('authorization'):
            self.send_error(400);return
        n=len(requests);rid=f'resp_wy_fixture_{n}';text='LOCAL FIXTURE ACK '+expected[-1]
        item={'id':f'msg_wy_fixture_{n}','type':'message','role':'assistant','status':'completed',
              'content':[{'type':'output_text','text':text,'annotations':[]}]}
        response={'id':rid,'object':'response','status':'completed','model':model,'output':[item],
                  'usage':{'input_tokens':1,'output_tokens':1,'total_tokens':2}}
        rows=[
         ('response.created',{'response':{'id':rid,'object':'response','status':'in_progress','output':[]}}),
         ('response.output_item.added',{'output_index':0,'item':{**item,'status':'in_progress','content':[]}}),
         ('response.content_part.added',{'item_id':item['id'],'output_index':0,'content_index':0,'part':{'type':'output_text','text':'','annotations':[]}}),
         ('response.output_text.delta',{'item_id':item['id'],'output_index':0,'content_index':0,'delta':text}),
         ('response.output_text.done',{'item_id':item['id'],'output_index':0,'content_index':0,'text':text}),
         ('response.content_part.done',{'item_id':item['id'],'output_index':0,'content_index':0,'part':item['content'][0]}),
         ('response.output_item.done',{'output_index':0,'item':item}),
         ('response.completed',{'response':response}),
        ]
        data=''.join(f'event: {kind}\ndata: '+json.dumps({'type':kind,**payload})+'\n\n' for kind,payload in rows).encode()
        self.send_response(200);self.send_header('Content-Type','text/event-stream');self.send_header('Content-Length',str(len(data)))
        self.send_header('Connection','close');self.end_headers();self.wfile.write(data)

server=ThreadingHTTPServer(('127.0.0.1',0),Peer)
thread=threading.Thread(target=server.serve_forever,daemon=True)
thread.start()
config=settings/'config.toml'
config.write_text(f'''model = "{model}"
model_provider = "willyou_local_fixture"
model_reasoning_effort = "high"
approval_policy = "never"
[model_providers.willyou_local_fixture]
name = "Private loopback fixture"
base_url = "http://127.0.0.1:{server.server_port}/v1"
wire_api = "responses"
requires_openai_auth = false
request_max_retries = 0
stream_max_retries = 0

[permissions.fixture_selected.filesystem]
":root" = "none"
"{cwd}" = "read"

[permissions.fixture_selected.network]
enabled = false
''')
env={'PATH':'/usr/bin:/bin','LANG':'en_US.UTF-8','HOME':str(home),'CODEX_HOME':str(settings),'TMPDIR':str(scratch)+'/',
     **{k:'http://127.0.0.1:1' for k in ('HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','http_proxy','https_proxy','all_proxy')},
     'NO_PROXY':'127.0.0.1,localhost','no_proxy':'127.0.0.1,localhost'}
pids=[]
def use(stage,previous=None):
    record={'stage':stage,'requests':[],'responses':[]}
    transcripts.append(record)
    seq=0; buf=bytearray()
    with (root/f'{stage}-stderr.txt').open('wb') as stderr:
        proc=subprocess.Popen([binary,'app-server','--listen','stdio://','-c','analytics.enabled=false','-c','features.apps=false',
             '-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','features.shell_snapshot=false'],
             cwd=cwd,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=stderr)
        pids.append(proc.pid)
        record['pid']=proc.pid
        def receive(deadline):
            while b'\n' not in buf:
                left=deadline-time.monotonic()
                if left<=0 or not select.select([proc.stdout],[],[],left)[0]:raise TimeoutError(stage)
                block=os.read(proc.stdout.fileno(),65536)
                if not block:raise EOFError(stage)
                buf.extend(block)
            idx=buf.index(b'\n'); row=json.loads(bytes(buf[:idx])); del buf[:idx+1]
            record['responses'].append(row)
            return row
        def send(method,params=None,notify=False):
            nonlocal seq
            seq+=1
            msg={'method':method}
            if params is not None:msg['params']=params
            if not notify:msg['id']=seq
            record['requests'].append(msg)
            proc.stdin.write((json.dumps(msg)+'\n').encode());proc.stdin.flush()
            if notify:return None
            deadline=time.monotonic()+12
            while True:
                reply=receive(deadline)
                if reply.get('id')==seq and 'method' not in reply:
                    if 'error' in reply:raise RuntimeError(f'{method}: {reply["error"]}')
                    return reply['result']
        try:
            send('initialize',{'clientInfo':{'name':'willyou','version':'1'},'capabilities':{'experimentalApi':True}})
            send('initialized',notify=True)
            # The cold resume uses the exact existing application's legacy read-only thread projection.
            # The first launch selects the separate tested named read-only profile.
            common={'cwd':str(cwd),'approvalPolicy':'never','approvalsReviewer':'user','model':model}
            if previous:
                value=send('thread/resume',{**common,'threadId':previous,'excludeTurns':True,'sandbox':'read-only'})
            else:
                value=send('thread/start',{**common,'permissions':'fixture_selected'})
            ident=value['thread']['id']
            record['thread']={key:value.get(key) for key in ('activePermissionProfile','cwd','approvalPolicy','sandbox','model','runtimeWorkspaceRoots')}
            assert value['cwd']==str(cwd) and value['approvalPolicy']=='never' and value['sandbox']['type']=='readOnly' and value['sandbox']['networkAccess'] is False,record['thread']
            if previous: assert ident==previous
            else: assert (value.get('activePermissionProfile') or {}).get('id')=='fixture_selected'
            rank=1 if previous else 0
            started=send('turn/start',{'threadId':ident,'cwd':str(cwd),'model':model,'effort':'high','approvalPolicy':'never',
                     'approvalsReviewer':'user',**({'sandboxPolicy':{'type':'readOnly','networkAccess':False}} if previous else {'permissions':'fixture_selected'}),
                     'input':[{'type':'text','text':markers[rank],'text_elements':[]}]})
            turn=started['turn']['id']
            end=None
            deadline=time.monotonic()+12
            while end is None:
                item=receive(deadline)
                if item.get('method')=='turn/completed' and item['params']['turn']['id']==turn:
                    end=item['params']['turn']
            assert end['status']=='completed',end
            record['turnId']=turn
            return ident
        finally:
            proc.stdin.close()
            try:
                record['exit']=proc.wait(timeout=6)
            except subprocess.TimeoutExpired:
                proc.terminate()
                record['exit']=proc.wait(timeout=5)
ident=None;error=None;rollout=[]
try:
    ident=use('initial')
    assert use('resumed',ident)==ident
    files=list((settings/'sessions').rglob('*'+ident+'.jsonl'))
    assert len(files)==1,files
    rollout=[json.loads(line) for line in files[0].read_text().splitlines()]
    contexts=[row['payload'] for row in rollout if row.get('type')=='turn_context']
    assert len(contexts)==2,contexts
    assert all(p.get('cwd')==str(cwd) and p.get('approval_policy')=='never' and p.get('sandbox_policy',{}).get('type')=='read-only' and p.get('permission_profile',{}).get('network')=='restricted' for p in contexts),contexts
    original_entries=contexts[0]['permission_profile']['file_system']['entries']
    assert {'path':{'type':'path','path':str(cwd)},'access':'read'} in original_entries or any(str(cwd) in json.dumps(entry['path']) and entry['access']=='read' for entry in original_entries),original_entries
    assert not any(str(cwd) in json.dumps(entry['path']) for entry in contexts[1]['permission_profile']['file_system']['entries'])
    assert len(requests)==2 and requests[0]['markers']==[markers[0]] and markers[1] in requests[1]['markers'],requests
    assert sha256(original.read_bytes()).hexdigest()==original_digest
    assert [r['exit'] for r in transcripts]==[0,0]
except Exception as e:
    error=e
finally:
    server.shutdown();server.server_close();thread.join(timeout=3)
    (root/'native-rollout.json').write_text(json.dumps(rollout,indent=2)+'\n')
    (root/'raw.json').write_text(json.dumps(transcripts,indent=2)+'\n')
    (root/'result.json').write_text(json.dumps({'status':'verified' if error is None else 'failed','error':str(error) if error else None,
      'executable':executable,'candidateIntact':original_digest==sha256(original.read_bytes()).hexdigest(),'pids':pids,
      'loopbackPort':server.server_port,'listenerStopped':not thread.is_alive(),'requests':requests,'stages':[{k:r[k] for k in ('stage','thread','turnId','exit') if k in r} for r in transcripts]},indent=2)+'\n')
if error:raise error
print((root/'result.json').read_text())
