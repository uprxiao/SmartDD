from pathlib import Path
import os,subprocess,json,selectors,time,hashlib
D=Path(__file__).resolve().parent;exe=Path((D/'path.txt').read_text().strip());home=D/'protocol-home';home.mkdir(exist_ok=False);(home/'.codex').mkdir();project=D/'protocol-project';project.mkdir(exist_ok=False)
env={'HOME':str(home),'CODEX_HOME':str(home/'.codex'),'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','LANG':'en_US.UTF-8','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'127.0.0.1'}
args=[str(exe),'app-server','-c','model_provider="fixture"','-c','model_providers.fixture={name="Local only",base_url="http://127.0.0.1:1/v1",wire_api="responses",requires_openai_auth=false}','-c','model="fixture-default"','-c','model_reasoning_effort="low"']
assert not any('KEY' in name or 'TOKEN' in name for name in env)
raw=D/'protocol-trace.jsonl';facts={};p=None;s=selectors.DefaultSelector()
with (D/'protocol-stderr.txt').open('wb') as err,raw.open('w') as trace:
 try:
  p=subprocess.Popen(args,env=env,cwd=project,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=err,bufsize=0)
  s.register(p.stdout,selectors.EVENT_READ);buf=b''
  def send(method,params=None,number=None):
   obj={'method':method,'params':params or {}}
   if number is not None:obj['id']=number
   trace.write(json.dumps({'direction':'send','message':obj})+'\n');trace.flush()
   p.stdin.write((json.dumps(obj)+'\n').encode());p.stdin.flush()
  def receive(number,seconds=20):
   global buf
   deadline=time.monotonic()+seconds
   while time.monotonic()<deadline:
    if p.poll() is not None:raise RuntimeError('actual CLI exited')
    if b'\n' not in buf:
     if not s.select(timeout=max(0.,deadline-time.monotonic())):break
     piece=os.read(p.stdout.fileno(),65536)
     if not piece:raise RuntimeError('EOF from actual CLI')
     buf+=piece;continue
    line,buf=buf.split(b'\n',1)
    message=json.loads(line);trace.write(json.dumps({'direction':'recv','message':message})+'\n');trace.flush()
    if message.get('id')==number:return message
   raise RuntimeError('actual CLI response timeout')
  send('initialize',{'clientInfo':{'name':'willyou-local-qualification-fixture','version':'1'},'capabilities':{'experimentalApi':True}},1);facts['initialize']=receive(1)
  send('initialized')
  payload={'cwd':str(project),'model':'fixture-exact-model','config':{'model_reasoning_effort':'high'},'allowProviderModelFallback':False,'sandbox':'read-only','approvalPolicy':'never','developerInstructions':'Local synthetic role setup only. Do not perform any task.'}
  send('thread/start',payload,2);facts['start']=receive(2)
  started=facts['start'].get('result',{});thread=started.get('thread',{}).get('id')
  if thread:
   send('thread/inject_items',{'threadId':thread,'items':[{'type':'message','role':'user','content':[{'type':'input_text','text':'Local fixture history to materialize a private rollout; never execute.'}]}]},4);facts['fixtureMaterialize']=receive(4)
   send('thread/resume',{'threadId':thread,'excludeTurns':True,'cwd':str(project),'model':'fixture-exact-model','config':{'model_reasoning_effort':'high'},'sandbox':'read-only','approvalPolicy':'never','developerInstructions':'Local synthetic role setup only. Do not perform any task.'},3)
   facts['resume']=receive(3)
 except Exception as e:facts['probeError']=str(e)
 finally:
  # This child is the specific Popen handle we own; no unrelated process is touched.
  if p:
   try:p.stdin.close()
   except OSError:pass
   try:p.wait(timeout=4)
   except subprocess.TimeoutExpired:p.terminate();p.wait(timeout=6)
   facts['ownedChildExit']=p.returncode
  s.close()
facts['scope']='Actual installed CLI protocol with new no-account HOME and dummy loopback refusal endpoint; initialize/thread settings and explicit synthetic local history materialization only, no turn/start/prompt/API model calls; not provider proof or ACL/automatic compression qualification'
facts['binarySha256']=hashlib.file_digest(exe.open('rb'),'sha256').hexdigest()
facts['sentNoTurns']=not any(name in raw.read_text() for name in ['"method": "turn/start"','"method": "session/prompt"'])
(D/'probe-selection-result.json').write_text(json.dumps(facts,indent=2)+'\n')
for k in ('start','resume'):
 r=facts.get(k,{});q=r.get('result',{});print(k,'error',r.get('error'),'model',q.get('model'),'effort',q.get('reasoningEffort'),'thread',(q.get('thread') or {}).get('id'))
print('probeError',facts.get('probeError'),'exit',facts.get('ownedChildExit'),'no turns',facts.get('sentNoTurns'))
