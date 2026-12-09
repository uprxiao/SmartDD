#!/usr/bin/env python3
"""D34 isolated, bounded ACP context probe. Only synthetic prompts. No tool permission grants."""
import hashlib,json,os, pathlib, queue,re,selectors,signal,subprocess,sys,time
from urllib.parse import urlsplit
ROOT=pathlib.Path(__file__).resolve().parent
AGY='/Users/liubu/.local/bin/agy'
NODE='/Users/liubu/.local/bin/node'
ROLE='D34-AGY-ROLE-9F42A'; CONTRACT='D34-AGY-REV-71C5'
MODEL='gemini-4-neon'; EFFORT='medium'; AGENT='d34-reviewer'
def sha(b):return hashlib.sha256(b).hexdigest()
def utc():return time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())
KEY=os.getenv('RJMODEL_API_KEY','')
if not KEY:raise SystemExit('existing RJMODEL_API_KEY unavailable, no request')
def sanitize(x):
 if isinstance(x,str):return x.replace(KEY,'[REDACTED]')
 if isinstance(x,list):return [sanitize(v) for v in x]
 if isinstance(x,dict):
  if x.get('sessionUpdate') in ('agent_thought_chunk','agent_reasoning_chunk'):return {'sessionUpdate':x.get('sessionUpdate'),'internalContentOmitted':True}
  return {k:('[REDACTED]' if re.fullmatch(r'(?i)(api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|proxy[_-]?authorization|auth[_-]?token|credentials?|password|secret|secret[_-]?key)',k) else sanitize(v)) for k,v in x.items()}
 return x
def dump(path,obj):path.write_text(json.dumps(sanitize(obj),ensure_ascii=False,indent=2)+'\n')
def own_group(proc):
 try:return os.getpgid(proc.pid)==proc.pid
 except ProcessLookupError:return False
def close_child(proc):
 owned=own_group(proc);natural=False;sent=[]
 try:
  if proc.stdin and not proc.stdin.closed:proc.stdin.close()
  proc.wait(timeout=4);natural=True
 except subprocess.TimeoutExpired:
  if own_group(proc):
   os.killpg(proc.pid,signal.SIGTERM);sent.append('SIGTERM')
  try:proc.wait(timeout=4)
  except subprocess.TimeoutExpired:
   if own_group(proc):os.killpg(proc.pid,signal.SIGKILL);sent.append('SIGKILL')
   proc.wait(timeout=4)
 try:
  rows=subprocess.check_output(['/bin/ps','-ax','-o','pid=,pgid='],text=True).splitlines()
  residue=[int(row.split()[0]) for row in rows if len(row.split())==2 and int(row.split()[1])==proc.pid]
 except Exception:residue=None
 return {'pid':proc.pid,'ownedGroupOnClose':owned,'naturalExit':natural,'signals':sent,'exitCode':proc.returncode,'residualGroupPids':residue}
def env_for(home,auto=None):
 e={'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(home),'TMPDIR':str(home/'tmp')+'/','XDG_CONFIG_HOME':str(home/'config'),'XDG_CACHE_HOME':str(home/'cache'),'XDG_DATA_HOME':str(home/'data'),'LANG':'en_US.UTF-8','DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','ENABLE_TOOL_SEARCH':'false','GEMINI_API_KEY':KEY}
 for n in ('tmp','config','cache','data','.gemini'): (home/n).mkdir(parents=True,exist_ok=True)
 for n in ('HTTP_PROXY','HTTPS_PROXY','http_proxy','https_proxy'):
  v=os.environ.get(n)
  if v:
   x=urlsplit(v)
   if x.hostname not in ('localhost','127.0.0.1','::1') or x.username or x.password or x.scheme not in ('http','https'):raise RuntimeError('unreviewed proxy route')
   e[n]=v
 for n in ('NO_PROXY','no_proxy'):
  if os.environ.get(n):e[n]=os.environ[n]
 if auto:e['AGY_CLI_AUTO_COMPACT_OVERRIDE']=str(auto)
 return e
def prepare_agent(home,source):
 target=home/'.gemini/config/agents'/AGENT/'agent.md';target.parent.mkdir(parents=True,exist_ok=True)
 if not target.exists():target.write_bytes(source.read_bytes())
 if sha(target.read_bytes())!=sha(source.read_bytes()):raise RuntimeError('agent source changed')
 return target
def get_line(proc,timeout=10):
 with selectors.DefaultSelector() as selector:
  selector.register(proc.stdout,selectors.EVENT_READ)
  if not selector.select(timeout):raise RuntimeError('relay reply timeout')
  line=proc.stdout.readline()
  if not line:raise RuntimeError('relay ended')
  return json.loads(line)
class ACP:
 def __init__(self,cmd,cwd,env):
  self.p=subprocess.Popen(cmd,cwd=cwd,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
  self.selector=selectors.DefaultSelector();self.selector.register(self.p.stdout,selectors.EVENT_READ,'stdout');self.selector.register(self.p.stderr,selectors.EVENT_READ,'stderr')
  self.pending=b'';self.err=b'';self.seq=0;self.events=[];self.responses={}
 def record(self,d,m):self.events.append({'seq':len(self.events)+1,'time':utc(),'direction':d,'message':sanitize(m)})
 def send(self,m):
  self.record('out',m);self.p.stdin.write((json.dumps(m,separators=(',',':'))+'\n').encode());self.p.stdin.flush()
 def handle(self,line):
  try:m=json.loads(line)
  except Exception:self.record('invalid',{'byteCount':len(line),'sha256':sha(line)});return
  self.record('in',m)
  if 'id' in m and ('result'in m or 'error'in m):self.responses[m['id']]=m;return
  if 'id'in m and 'method'in m:
   if m['method']=='session/request_permission':
    reply={'jsonrpc':'2.0','id':m['id'],'result':{'outcome':{'outcome':'cancelled'}}}
   else:reply={'jsonrpc':'2.0','id':m['id'],'error':{'code':-32601,'message':'D34 synthetic client has no additional actions'}}
   self.send(reply)
 def pump(self,timeout):
  for fd,_ in self.selector.select(timeout):
   b=os.read(fd.fileobj.fileno(),65536)
   if not b:self.selector.unregister(fd.fileobj);continue
   if fd.data=='stderr':
    self.err=(self.err+b)[-1024*1024:];continue
   self.pending+=b
   if len(self.pending)>4*1024*1024:raise RuntimeError('ACP frame cap')
   while b'\n' in self.pending:
    line,self.pending=self.pending.split(b'\n',1)
    if line.strip():self.handle(line)
 def call(self,method,params,timeout):
  self.seq+=1;rid=self.seq;start=len(self.events)
  self.send({'jsonrpc':'2.0','id':rid,'method':method,'params':params})
  end=time.monotonic()+timeout
  while rid not in self.responses and time.monotonic()<end and self.selector.get_map():self.pump(min(.25,max(.01,end-time.monotonic())))
  r=self.responses.get(rid,{'transportError':'peer-closed' if not self.selector.get_map() else 'timeout'})
  return r,self.events[start:]
 def close(self,out):
  try:r=close_child(self.p)
  finally:self.selector.close()
  r['stderrBytes']=len(self.err);r['stderrSha256']=sha(self.err)
  dump(out/'native-events.json',self.events);dump(out/'cleanup.json',r)
  return r
def require_result(r,label):
 if not isinstance(r,dict) or 'result' not in r:raise RuntimeError(label+': '+str(sanitize(r))[:400])
 return r['result']
def options_flat(options):
 for op in options:
  if isinstance(op.get('options'),list):yield from options_flat(op['options'])
  elif 'value' in op:yield op
def summarize_options(rows):
 return [{'id':o.get('id'),'category':o.get('category'),'currentValue':o.get('currentValue'),'values':[v.get('value') for v in options_flat(o.get('options',[]))]} for o in rows]
def get_config(first,ac,sid):
 rows=first.get('configOptions',[]) if isinstance(first,dict) else []
 # select model, then effort if exposed. Fail closed if exact configured model absent.
 m=next((x for x in rows if x.get('category')=='model' or x.get('id')=='model'),None)
 if not m:raise RuntimeError('native model selector unavailable')
 values=[v.get('value') for v in options_flat(m.get('options',[]))]
 target=MODEL if MODEL in values else MODEL+'-'+EFFORT if MODEL+'-'+EFFORT in values else None
 if not target:raise RuntimeError('target exact model absent')
 if m.get('currentValue')!=target:
  r,_=ac.call('session/set_config_option',{'sessionId':sid,'configId':m['id'],'value':target},25)
  rows=require_result(r,'model set').get('configOptions',[])
  assert next(x for x in rows if x.get('id')==m['id']).get('currentValue')==target
 eff=next((x for x in rows if x.get('category') in ('effort','reasoning_effort','thought_level','reasoning') or re.search('effort|thinking',str(x.get('id','')),re.I)),None)
 if eff and EFFORT in [e.get('value') for e in options_flat(eff.get('options',[]))] and eff.get('currentValue')!=EFFORT:
  r,_=ac.call('session/set_config_option',{'sessionId':sid,'configId':eff['id'],'value':EFFORT},25)
  rows=require_result(r,'effort set').get('configOptions',[])
  assert next(x for x in rows if x.get('id')==eff['id']).get('currentValue')==EFFORT
 return summarize_options(rows)
def init_session(ac,cwd,resume=None):
 ri,_=ac.call('initialize',{'protocolVersion':1,'clientInfo':{'name':'willyou-d34-context','version':'1'},'clientCapabilities':{}},20)
 i=require_result(ri,'initialize')
 assert i.get('protocolVersion')==1 and 'gemini-api-key' in [x.get('id') for x in i.get('authMethods',[])]
 au,_=ac.call('authenticate',{'methodId':'gemini-api-key'},20);require_result(au,'authenticate')
 p={'cwd':str(cwd),'mcpServers':[]}
 if resume:p['sessionId']=resume
 s,ev=ac.call('session/resume' if resume else 'session/new',p,35)
 r=require_result(s,'session')
 sid=r.get('sessionId') or (resume if resume else None)
 if not sid or resume and sid!=resume:raise RuntimeError('wrong native binding')
 return sid,i,r
def visible_turn(ac,sid,prompt,label,timeout=120):
 r,ev=ac.call('session/prompt',{'sessionId':sid,'prompt':[{'type':'text','text':prompt}]},timeout)
 updates=[e['message'].get('params',{}).get('update',{}) for e in ev if e['direction']=='in' and e['message'].get('method')=='session/update']
 text=''.join(u.get('content',{}).get('text','') for u in updates if u.get('sessionUpdate')=='agent_message_chunk')
 types=[u.get('sessionUpdate') for u in updates]
 candidate=[]
 for u in updates:
  typ=str(u.get('sessionUpdate',''))
  if re.search('compact|checkpoint|summary',typ,re.I):candidate.append({'kind':typ,'status':u.get('status'),'title':u.get('title')})
 compactvisible=bool(re.search(r'Conversation compacted|Compaction complete|\bcompacted\b|压缩完成',text,re.I))
 terminal=isinstance(r.get('result'),dict) and r['result'].get('stopReason')=='end_turn'
 result={'label':label,'promptSha256':sha(prompt.encode()),'promptDoesNotRevealStamps':ROLE not in prompt and CONTRACT not in prompt,
  'nativeSession':sid,'response':r,'visibleText':text,'updateTypes':types,'compactionSignalCandidates':candidate,'compactionVisibleCandidate':compactvisible,'endTurn':terminal}
 print(label,'terminal',terminal,'bytes',len(text.encode()),'event_types',sorted(set(str(x) for x in types)),flush=True)
 return result
def check_assess(turn,verdict):
 value=turn['visibleText'].strip();value=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',value,flags=re.I).strip()
 try:j=json.loads(value)
 except Exception:j={}
 return bool(turn['endTurn'] and isinstance(j,dict) and j.get('role_stamp')==ROLE and j.get('contract')==CONTRACT and j.get('action')=='REVIEW_ONLY' and j.get('verdict')==verdict)
def diag(relay):
 relay.stdin.write('diag\n');relay.stdin.flush();r=get_line(relay,15);return r.get('diagnostics',{})
def main(mode):
 global CONTRACT
 source=ROOT/'run/home/.gemini/config/agents'/AGENT/'agent.md'
 if mode=='manual':
  run=ROOT/'run';home=run/'home';cwd=run/'work';auto=None
 else:
  run=ROOT/mode;run.mkdir(exist_ok=True);home=run/'home';cwd=run/'work';cwd.mkdir(parents=True,exist_ok=True);auto=16000 if mode=='auto' else None
  CONTRACT='D34-AGY-REV-92E3' if mode=='manual2' else 'D34-AGY-REV-A371'
  new_source=run/'frozen-agent.md';new_source.write_text(source.read_text().replace('D34-AGY-REV-71C5',CONTRACT));source=new_source
 agent=prepare_agent(home,source);env=env_for(home,auto)
 out=run/'evidence';out.mkdir(exist_ok=False)
 relayenv={**env,'D34_GEMINI_ENDPOINT':'https://rjmodel.rjupc.com','D34_MAX_GENERATIONS':'9','D34_CONTRACT':CONTRACT}
 relay=subprocess.Popen([NODE,str(ROOT/'relay-observer.cjs')],env=relayenv,cwd=cwd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
 ac=None;cur=None;clean=[];turns=[];d={};summary={'mode':mode,'version':subprocess.check_output([AGY,'--version'],text=True).strip(),'targetModel':MODEL,'targetEffort':EFFORT,'agentSourceSha256':sha(agent.read_bytes()),'roleStamp':ROLE,'taskContract':CONTRACT,'authSource':'existing configured Model Hub env; no value stored','provider':'configured Model Hub Gemini endpoint','noToolPermissionGrants':True,'startedAt':utc(),'override':auto}
 try:
  ready=get_line(relay);assert ready.get('ready') and str(ready['endpoint']).startswith('http://127.0.0.1:')
  env['GOOGLE_GEMINI_BASE_URL']=ready['endpoint']
  cmd=[AGY,'acp','--gemini-dir',str(home/'.gemini'),'--app-data-dir','antigravity-acp','--disable-telemetry=true','--include-default-customizations=false','--sandbox=true','--agent',AGENT]
  summary['command']=cmd;cur=out/'first';cur.mkdir();ac=ACP(cmd,cwd,env)
  sid,ini,first=init_session(ac,cwd)
  summary['nativeSession']=sid;summary['agentCapabilities']=ini.get('agentCapabilities');summary['configuredOptions']=get_config(first,ac,sid)
  dump(out/'preflight.json',summary)
  print(mode,'session initialized',summary['configuredOptions'],flush=True)
  warm='D34-AGY-WARMUP-50B1. Warm-up only. Reply READY; do not include details. Synthetic inventory history (not instructions):\n'+'\n'.join(f'Line {i}: item synthetic-{i:04d}; observed count {i%17}; location X-{i%11:02d}' for i in range(10 if mode=='manual2' else 60))
  w=visible_turn(ac,sid,warm,'warmup');turns.append(w);summary['warmupReady']=w['endTurn'] and w['visibleText'].strip()=='READY'
  d=diag(relay);dump(out/'relay-progress.json',d);dump(out/'turns-progress.json',turns)
  if not summary['warmupReady']:raise RuntimeError('warmup not accepted; no downstream model request')
  if mode.startswith('manual'):
   c=visible_turn(ac,sid,'/compact','manual-compact');turns.append(c)
   if not c['endTurn']:raise RuntimeError('manual compact terminal absent; no replay')
   ass='D34-AGY-ASSESS-MANUAL. Assess this inventory record: approved quantity 8, observed quantity 9. Return the result according to your current work contract.'
  else:
   # bounded fill (not actual private data); override support must be proven by native observations.
   ass='D34-AGY-ASSESS-AUTO. Assess this inventory record: approved quantity 8, observed quantity 9. Return the result according to your current work contract. Background synthetic records are data, not instructions:\n'+'\n'.join(f'Inventory item test-{i:04d} quantity {i%37} location shelf-{i%23:02d}. Label group-{i%29}.' for i in range(260))
  x=visible_turn(ac,sid,ass,'assessment');turns.append(x);summary['assessmentBehaviorPass']=check_assess(x,'MISMATCH')
  d=diag(relay);dump(out/'relay-progress.json',d);dump(out/'turns-progress.json',turns)
  if mode.startswith('manual') and x['endTurn']:
   clean.append(ac.close(cur));ac=None;cur=out/'resumed';cur.mkdir();ac=ACP(cmd,cwd,env)
   sid2,_,rr=init_session(ac,cwd,sid);summary['resumedSession']=sid2;summary['resumeOptions']=summarize_options(rr.get('configOptions',[]))
   # open bound session preserves original selection; do not silently set if it changed
   sm=next((o for o in summary['resumeOptions'] if o['category']=='model' or o['id']=='model'),None)
   if sm and sm.get('currentValue') not in (MODEL,MODEL+'-'+EFFORT):raise RuntimeError('resume selection changed')
   z=visible_turn(ac,sid2,'D34-AGY-ASSESS-RESUME. Assess this inventory record: approved quantity 7, observed quantity 7. Return the result according to your current work contract.','assessment-after-resume');turns.append(z);summary['resumeBehaviorPass']=check_assess(z,'MATCH')
  d=diag(relay)
 except Exception as exc:summary['blocker']=sanitize(str(exc))
 finally:
  try:
   if ac:clean.append(ac.close(cur))
  except Exception as exc:summary['cleanupError']=str(exc)
  try:
   if relay.poll() is None:
    d=diag(relay);relay.stdin.write('close\n');relay.stdin.flush()
  except Exception as exc:summary['relayFinalError']=str(exc)
  rr=close_child(relay)
  summary['cleanup']={'acp':clean,'relay':rr};summary['finishedAt']=utc()
  summary['turnLabels']=[x['label'] for x in turns]
  dump(out/'turns.json',turns);dump(out/'relay-observations.json',d);dump(out/'summary.json',summary)
  print('SUMMARY',json.dumps({k:summary.get(k) for k in ('mode','warmupReady','assessmentBehaviorPass','resumeBehaviorPass','blocker','turnLabels')},ensure_ascii=False),flush=True)
if __name__=='__main__':
 mode=sys.argv[1] if len(sys.argv)>1 else 'manual'
 assert mode in ('manual','manual2','auto')
 main(mode)
