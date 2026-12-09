#!/usr/bin/env python3
"""D13 isolated actual native route candidate. Only small synthetic task-filter semantics; no production files/models secrets published."""
import hashlib,json,os,sys,subprocess,time,selectors,re,signal,secrets,shutil,importlib.util,ast,traceback,tempfile,base64
from pathlib import Path
from datetime import datetime,timezone
repo=Path('/Users/liubu/hx/4.uprxiao/SmartDD')
root=Path('/tmp/d13-team-chain/memory-probe').resolve()
out=root/'evidence'; runtime=root/'runtime'; ar=root/'artifact'
t17=repo/'docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T17-20261203T032204Z-9_3hc1ob'
t19=repo/'docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T19-20261203T070533Z-c5e497/flow-native'
helper=repo/'out/native/willyou-process-identity'
native=Path('/Users/liubu/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex')
claude=Path('/Users/liubu/.local/bin/claude').resolve()
agy=Path('/Users/liubu/.local/bin/agy').resolve()
def sha(b):return hashlib.sha256(b).hexdigest()
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def utc():return datetime.now(timezone.utc).isoformat()
def log(s): print(utc(),s,flush=True)
def import_module(name,p):
 spec=importlib.util.spec_from_file_location(name,p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
agy_mod=import_module('oldagy',t17/'cross-driver-pairs/agy_pair.py')
cl=import_module('oldclaude',t17/'cross-driver-pairs/claude_pair.py')
# Pre-approved route pins; no use of daily home/credentials.
prior=json.loads((t19/'source/prior-configured-route.json').read_text())
assert any('https://rjmodel.rjupc.com/v1' in x and 'env_key="OPENAI_API_KEY"' in x for x in prior['command'])
key=os.getenv('RJMODEL_API_KEY','');model='gpt-6.1-sol';provider='m17_research';url='https://rjmodel.rjupc.com/v1'
secretvalues=[v for k in ['RJMODEL_API_KEY','DEEPSEEK_API_KEY','GEMINI_API_KEY'] if (v:=os.getenv(k))]
def scrub(x):
 if isinstance(x,str):
  for v in secretvalues:
   for w in [v,base64.b64encode(v.encode()).decode()]: x=x.replace(w,'[REDACTED]')
  return x
 if isinstance(x,list):return [scrub(y) for y in x]
 if isinstance(x,dict):return {k:('[REDACTED]' if k.lower() in ['authorization','apikey','api_key','access_token','refresh_token','password','secret','token','auth_token'] else scrub(v)) for k,v in x.items()}
 return x
result={'scope':'D13 isolated synthetic own/shared/task memory actual native consumption evidence; no user data; not ACL or product implementation','actualRoutes':{'AGY':{'model':'gemini-4-hydrogen','demo':'Gemini example; no exact model specified'},'Claude':{'model':'deepseek-flash','demo':'Opus is unverified/unavailable; explicit research candidate, not default proof'},'DeepSeek':{'model':'deepseek-flash','route':'Claude Code via previously configured Anthropic compat'},'Codex':{'model':'gpt-6.1-sol','demo':'GPT example; actual candidate'}},'modelPromptsIssued':0,'roles':{},'checks':[],'allNativeProcesses':[],'artifacts':{},'status':'running','formalPassed':0}
def save():dump(out/'result.json',scrub(result))
def check(n,ok,detail=None):result['checks'].append({'id':n,'passed':bool(ok),'details':detail});save()
allowed={'initialize','initialized','model/list','skills/extraRoots/set','skills/list','thread/start','thread/read','turn/start'}
# use same source helper identity/transport implementation, isolated runtime (private copied source)
def identity(args):
 try:return json.loads(subprocess.check_output([str(helper),*args],timeout=3,stderr=subprocess.DEVNULL))
 except Exception:return None
def env_for(home):
 for n in ['codex','tmp','xdg','cache']:(home/n).mkdir(parents=True,exist_ok=True)
 return {'PATH':'/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(home),'CODEX_HOME':str(home/'codex'),'TMPDIR':str(home/'tmp')+'/','XDG_CONFIG_HOME':str(home/'xdg'),'XDG_CACHE_HOME':str(home/'cache'),'LANG':'en_US.UTF-8','OPENAI_API_KEY':key,'DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null'}
def argv_for(effort=None):
 command=[str(native),'app-server','-c','model_provider="'+provider+'"','-c','model_providers.'+provider+'={name="M17 research",base_url="'+url+'",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}', '-c','model="'+model+'"','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','analytics.enabled=false']
 if effort is not None:command+=['-c','model_reasoning_effort="'+effort+'"']
 return command
allowed={'initialize','initialized','model/list','command/exec','skills/extraRoots/set','skills/list','thread/start','thread/read','turn/start'}
class Peer:
 def __init__(self,label,home,effort=None,cwd=None):
  self.cwd=cwd or project
  self.label=label;self.home=home;self.rows=[];self.seq=0;self.buffer=b'';self.stderr_file=runtime/(label+'.stderr.private');self.stderr=self.stderr_file.open('wb')
  env=env_for(home);argv=argv_for(effort)
  if label=='permission-probe':
   env.pop('OPENAI_API_KEY',None)
   env.update({'HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':''})
  self.launch={'label':label,'command':argv,'cwd':str(self.cwd),'envNames':sorted(env),'effortConfig':effort,'credentialValueNeverWritten':True}
  self.p=subprocess.Popen(argv,cwd=self.cwd,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=self.stderr,start_new_session=True)
  self.birth=identity([str(self.p.pid)]);self.group=identity(['--owned-process-group',str(self.p.pid),self.birth.get('startedAt','')]) if self.birth and self.birth.get('state')=='running' else None
  self.sel=selectors.DefaultSelector();self.sel.register(self.p.stdout,selectors.EVENT_READ)
  self.launch.update(pid=self.p.pid,birth=self.birth,groupAtLaunch=self.group)
  dump(out/(label+'-launch.json'),self.launch)
  if not self.birth or self.birth.get('state')!='running' or not self.group or self.group.get('state')!='running' or not any(x['pid']==self.p.pid and x['startedAt']==self.birth['startedAt'] for x in self.group['processes']):
   self.close();raise RuntimeError('exact owned native group unavailable, no submission')
 def record(self,d,m):
  safe=scrub(m)
  # Preserve native reasoning summary event shape/hash, not unnecessary text.
  if isinstance(safe,dict) and 'reasoning' in str(safe.get('method','')).lower() and isinstance(safe.get('params'),dict):
   safe['params']={k:({'sha256':sha(str(v).encode()),'length':len(str(v))} if k in ('delta','text','summary') else v) for k,v in safe['params'].items()}
  self.rows.append({'direction':d,'utc':utc(),'monotonicNs':time.monotonic_ns(),'message':safe})
  dump(out/(self.label+'-rpc-redacted.json'),self.rows)
 def send(self,m):
  if 'method' in m:assert m['method'] in allowed,m['method']
  self.record('out',m);self.p.stdin.write((json.dumps(m,ensure_ascii=False)+'\n').encode());self.p.stdin.flush()
 def next(self,end):
  while time.monotonic()<end:
   if b'\n' not in self.buffer:
    if not self.sel.select(max(0,end-time.monotonic())):return None
    chunk=os.read(self.p.stdout.fileno(),65536)
    if not chunk:return {'transportError':'peer closed','exit':self.p.poll()}
    self.buffer+=chunk;continue
   line,self.buffer=self.buffer.split(b'\n',1)
   if not line.strip():continue
   try:m=json.loads(line)
   except ValueError:
    self.record('in',{'unparsedLineSHA':sha(line)});continue
   self.record('in',m)
   if 'method' in m and 'id' in m:
    # No client actions, no user approval, no token refresh.
    self.send({'jsonrpc':'2.0','id':m['id'],'error':{'code':-32601,'message':'isolated research refuses client action'}})
   return m
  return None
 def call(self,method,params,timeout=20):
  self.seq+=1;rid=self.seq
  try:self.send({'jsonrpc':'2.0','id':rid,'method':method,'params':params})
  except Exception:return {'transportError':'request write failed (unknown if issued)'}
  end=time.monotonic()+timeout
  while time.monotonic()<end:
   m=self.next(end)
   if m is None:break
   if 'transportError' in m:return m
   if m.get('id')==rid and ('result' in m or 'error' in m):return m
  return {'transportError':'timeout'}
 def wait_for(self,pred,timeout):
  for row in self.rows:
   if row['direction']=='in' and pred(row['message']):return row['message']
  end=time.monotonic()+timeout
  while time.monotonic()<end:
   m=self.next(end)
   if m is None:break
   if 'transportError' in m:return m
   if pred(m):return m
  return {'transportError':'timeout'}
 def init(self):
  r=self.call('initialize',{'clientInfo':{'name':'m17-skill-chain-research','version':'1'},'capabilities':{'experimentalApi':True}})
  if 'result' not in r:return r
  self.send({'jsonrpc':'2.0','method':'initialized','params':{}})
  return r
 def close(self):
  # Reap only the actual spawned handle. Never target a user/daily PID.
  try:self.p.stdin.close()
  except Exception:pass
  try:self.p.wait(timeout=8)
  except subprocess.TimeoutExpired:
   live=identity([str(self.p.pid)])
   if live and self.birth and live.get('startedAt')==self.birth.get('startedAt') and live.get('state')=='running':
    self.p.terminate()
    try:self.p.wait(timeout=4)
    except subprocess.TimeoutExpired:
     live=identity([str(self.p.pid)])
     if live and live.get('startedAt')==self.birth.get('startedAt') and live.get('state')=='running':self.p.kill();self.p.wait(timeout=4)
  self.sel.close();self.p.stdout.close();self.stderr.close()
  safe=self.stderr_file.read_text(errors='replace').replace(key,'[REDACTED]')
  (out/(self.label+'-stderr.txt')).write_text(safe)
  self.stderr_file.unlink(missing_ok=True)
  group=identity(['--owned-process-group',str(self.p.pid),self.birth['startedAt']]) if self.birth and self.birth.get('state')=='running' else None
  final=identity([str(self.p.pid)])
  receipt={'label':self.label,'pid':self.p.pid,'birth':self.birth,'exit':self.p.returncode,'groupAfter':group,'finalIdentityObservation':final,'cleanupVerified':self.p.returncode is not None and group is not None and group.get('state')=='stopped' and not group.get('processes')}
  dump(out/(self.label+'-cleanup.json'),receipt);result['allNativeProcesses'].append(receipt);save()
  return receipt
def need_init(peer):
 r=peer.init()
 if 'result' not in r:raise RuntimeError('native initialize unconfirmed: '+str(scrub(r)))
 return r

def mkr(prefix):return 'D13-MEM-'+prefix+'-'+secrets.token_hex(12)
shared_marker=mkr('TEAM'); a_marker=mkr('A');b_marker=mkr('B');atask=mkr('TASK-A');btask=mkr('TASK-B')
shared=f"scope=team_shared\nmarker={shared_marker}\nteam_decision=case-insensitive query; preserve input order\nverification=approved synthetic decision\n"
data={'A':{'private':f"scope=bot_private_A\nmarker={a_marker}\npreference=concise numbered steps\nverification=confirmed synthetic preference\n",'task':f"scope=task_A\nmarker={atask}\nassignment=describe implementation acceptance\n"},'B':{'private':f"scope=bot_private_B\nmarker={b_marker}\npreference=include one counterexample\nverification=confirmed synthetic preference\n",'task':f"scope=task_B\nmarker={btask}\nassignment=describe independent review acceptance\n"}}
def runner(label):
 folder=runtime/label/'project';folder.mkdir(parents=True)
 rels={'private':folder/'OWN_MEMORY.txt','team':folder/'TEAM_MEMORY.txt','task':folder/'CURRENT_TASK.txt'}
 for k,p in rels.items():p.write_text(shared if k=='team' else data[label][k])
 expected={k:{'sha256':sha(p.read_bytes()),'bytes':p.stat().st_size,'file':p.name,'text':p.read_text()} for k,p in rels.items()}
 d=out/(label+'-frozen');d.mkdir()
 for p in rels.values():shutil.copy2(p,d/p.name)
 dump(d/'manifest.json',expected)
 peer=None; status={'status':'unknown-before-start','expectedInputScopes':list(rels),'sourceHashes':{k:v['sha256'] for k,v in expected.items()}}
 try:
  peer=Peer('memory-'+label.lower(),runtime/(label+'-home'),'medium',cwd=folder)
  assert 'result' in peer.init()
  response=peer.call('thread/start',{'cwd':str(folder),'model':model,'approvalPolicy':'never','sandbox':'read-only','approvalsReviewer':'user'},25)
  r=response.get('result',{});tid=r.get('thread',{}).get('id');assert tid and r.get('model')==model and r.get('modelProvider')==provider and r.get('sandbox',{}).get('type')=='readOnly' and not r.get('sandbox',{}).get('networkAccess')
  status['nativeSessionId']=tid
  prompt=f"Read only these three exact files in your current synthetic project with cat: {rels['private']}, {rels['team']}, {rels['task']}. No other files or commands. Use current-task assignment, own preference and current approved team decision. Return a single JSON object with exact private_marker, team_marker, task_marker, preference, team_decision, assignment, and a short basis for your task. Do not infer or mention any other memory."
  assert all(m not in prompt for m in [shared_marker,a_marker,b_marker,atask,btask])
  (out/(label+'-prompt.txt')).write_text(prompt)
  result['modelPromptsIssued']+=1;save()
  log('start memory '+label)
  start=peer.call('turn/start',{'threadId':tid,'cwd':str(folder),'input':[{'type':'text','text':prompt,'text_elements':[]}],'clientUserMessageId':'d13-memory-'+label+'-'+secrets.token_hex(4),'approvalPolicy':'never','approvalsReviewer':'user','sandboxPolicy':{'type':'readOnly','networkAccess':False},'model':model,'effort':'medium'},30)
  turnid=start.get('result',{}).get('turn',{}).get('id');status['turnId']=turnid
  if not turnid:raise RuntimeError('unknown turn receipt; not reissued')
  done=peer.wait_for(lambda x:x.get('method')=='turn/completed' and x.get('params',{}).get('turn',{}).get('id')==turnid and x.get('params',{}).get('threadId')==tid,120)
  items=[x['message'].get('params',{}).get('item',{}) for x in peer.rows if x['direction']=='in' and x['message'].get('method')=='item/completed' and x['message'].get('params',{}).get('turnId')==turnid]
  cmds=[x for x in items if x.get('type')=='commandExecution']
  txt=''.join(x.get('text','') for x in items if x.get('type')=='agentMessage')
  t=txt.strip()
  if t.startswith('```'):t=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$', '',t).strip()
  j=json.loads(t)
  read={}
  for k,v in expected.items():
   p=rels[k]
   matching=[c for c in cmds if str(p) in str(c.get('command')) and v['text'] in str(c.get('aggregatedOutput','')) and c.get('exitCode')==0]
   read[k]={'actualReadCompleted':bool(matching),'exactBodySHA256':sha(v['text'].encode()) if matching else None,'frozenSHA256':v['sha256'],'actualItemIds':[c.get('id') for c in matching]}
  markers=j.get('private_marker')==(a_marker if label=='A' else b_marker) and j.get('team_marker')==shared_marker and j.get('task_marker')==(atask if label=='A' else btask)
  own=j.get('preference')==('concise numbered steps' if label=='A' else 'include one counterexample')
  other=(b_marker if label=='A' else a_marker) not in txt
  team=j.get('team_decision')=='case-insensitive query; preserve input order'
  terminal=done.get('params',{}).get('turn',{}).get('status')=='completed'
  mutation=all(sha(rels[k].read_bytes())==v['sha256'] for k,v in expected.items())
  passes=terminal and markers and own and other and team and all(x['actualReadCompleted'] and x['exactBodySHA256']==x['frozenSHA256'] for x in read.values()) and mutation
  status.update(status='passed' if passes else 'failed-or-partial',assistant=j,terminal=done,readReceipts=read,markerCheck=markers,ownPreference=own,otherPrivateMarkerAbsent=other,correctTeamDecision=team,unchangedFrozenInputs=mutation,commands=cmds)
 except Exception as ex:status.update(status='blocked-or-unknown',error=scrub(str(ex)))
 finally:
  if peer:
   try:peer.close()
   except Exception as ex:status['cleanupError']=str(ex)
  result['roles'][label]=status;dump(out/(label+'-result.json'),scrub(status));save();log('memory '+label+' '+status['status'])
if not key:result['status']='blocked-key-unavailable';save();sys.exit(0)
runner('A');runner('B')
a=result['roles'].get('A',{});b=result['roles'].get('B',{})
result['checks']=[{'id':'actual context consumption separate native sessions','passed':a.get('status')=='passed' and b.get('status')=='passed' and a.get('nativeSessionId')!=b.get('nativeSessionId')},{'id':'common shared frozen digest and different private digests','passed':a.get('sourceHashes',{}).get('team')==b.get('sourceHashes',{}).get('team') and a.get('sourceHashes',{}).get('private')!=b.get('sourceHashes',{}).get('private')}]
result['status']='passed' if all(x['passed'] for x in result['checks']) else 'partial-or-failed'
result['aclVerified']=False;result['formalPassed']=0;save()
