#!/usr/bin/env python3
"""Authorized isolated R11 native-model research: catalogue + two independent
same model turns + one continuation only after exact completed persisted receipt.
No credential file reads, no model switch, no automatic retry, no tool approvals.
"""
import argparse, hashlib,json,os,selectors,secrets,signal,subprocess,sys,time
from pathlib import Path
from datetime import datetime,timezone
def sha(b):return hashlib.sha256(b).hexdigest()
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def utc():return datetime.now(timezone.utc).isoformat()
P=argparse.ArgumentParser()
for n in ['root','out','input','native','helper']:P.add_argument('--'+n,type=Path,required=True)
a=P.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve();inp=a.input.resolve(strict=True)
assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and out!=root
out.mkdir(exist_ok=True)
for line in (inp/'SHA256.txt').read_text().splitlines():
 h,n=line.split();assert sha((inp/n).read_bytes())==h,n
native=a.native.resolve(strict=True);helper=a.helper.resolve(strict=True)
assert helper.is_relative_to(root)
# Only the exact previously approved, successful configured test route.
prior=json.loads((root/'prior-configured-route.json').read_text())
prior_result=json.loads((root/'prior-native-result.json').read_text())
assert prior_result['status']=='passed' and prior_result['requestedModel']=='gpt-6.1-sol'
provider='m17_research';model='gpt-6.1-sol';url='https://rjmodel.rjupc.com/v1'
assert any(url in x and 'env_key="OPENAI_API_KEY"' in x for x in prior['command'])
key=os.environ.get('RJMODEL_API_KEY','')
result={'scope':'authorized R0.4 isolated configured provider route; no daily credentials or external artifact','model':model,'provider':provider,'configuredRoute':url,'credentialSource':'existing RJMODEL_API_KEY -> isolated child OPENAI_API_KEY, no values persisted','credentialAvailable':bool(key),'preflight':None,'roles':{},'continuation':None,'modelPromptsIssued':0,'probeRetries':0,'allNativeProcesses':[],'status':'running','formalPassed':0,'strictProviderIdentityVerified':False,'limits':['native catalogue and submitted effort + native reported metadata, not independent provider effective grade','same model and separate session contexts, not strict cross-model review','token receipts from native client, not provider bill/cost authority','only synthetic arithmetic/marker prompts, no historical context injected']}
def save():dump(out/'result.json',result)
save()
if not key:result.update(status='blocked',reason='authorized inherited RJMODEL_API_KEY absent');save();sys.exit(0)
runtime=root/('runtime-'+out.name)
runtime.mkdir()
project=runtime/'model-fixture';project.mkdir()
# No project files, agents, tools or external data.
def scrub(x):
 if isinstance(x,str):return x.replace(key,'[REDACTED]')
 if isinstance(x,list):return [scrub(y) for y in x]
 if isinstance(x,dict):
  z={}
  for k,v in x.items():
   if k.lower() in ['authorization','apikey','api_key','access_token','refresh_token','password','secret','token','auth_token']:z[k]='[REDACTED]'
   elif k=='encryptedContent':z[k]={'sha256':sha(str(v).encode())}
   else:z[k]=scrub(v)
  return z
 return x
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
allowed={'initialize','initialized','model/list','thread/start','thread/read','thread/resume','turn/start'}
class Peer:
 def __init__(self,label,home,effort=None):
  self.label=label;self.home=home;self.rows=[];self.seq=0;self.buffer=b'';self.stderr_file=runtime/(label+'.stderr.private');self.stderr=self.stderr_file.open('wb')
  env=env_for(home);argv=argv_for(effort)
  self.launch={'label':label,'command':argv,'cwd':str(project),'envNames':sorted(env),'effortConfig':effort,'credentialValueNeverWritten':True}
  self.p=subprocess.Popen(argv,cwd=project,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=self.stderr,start_new_session=True)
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
  r=self.call('initialize',{'clientInfo':{'name':'m17-reasoning-research','version':'1'},'capabilities':{'experimentalApi':True}})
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
def catalogue():
 p=Peer('catalogue',runtime/'catalogue-home')
 try:
  need_init(p);data=[];cursor=None;pages=[]
  for _ in range(10):
   params={'limit':100,'includeHidden':False}
   if cursor:params['cursor']=cursor
   r=p.call('model/list',params,25);pages.append(scrub(r))
   if 'result' not in r:
    result['preflight']={'status':'blocked','nativeError':scrub(r),'pages':len(pages)};return None
   vals=r['result'].get('data',[]);data.extend(vals);cursor=r['result'].get('nextCursor')
   if any(x.get('id')==model or x.get('model')==model for x in data) or not cursor:break
  candidates=[x for x in data if x.get('id')==model or x.get('model')==model]
  if len(candidates)!=1:
   result['preflight']={'status':'blocked','reason':'requested configured alias not uniquely in native catalogue','matchCount':len(candidates),'pageCount':len(pages)};return None
  x=candidates[0];levels=[k.get('reasoningEffort') for k in x.get('supportedReasoningEfforts',[]) if isinstance(k,dict)]
  rank=['none','minimal','low','medium','high','xhigh','max']
  ordered=[k for k in rank if k in levels]
  unknown_names=[k for k in levels if k not in rank]
  # The real catalogue explicitly labels ultra as automatic task delegation.
  # Do not activate it: this research uses independent sessions, no sub-agents.
  excluded=[k for k in x.get('supportedReasoningEfforts',[]) if k.get('reasoningEffort')=='ultra' and 'automatic task delegation' in k.get('description','').lower()]
  if not ordered or any(k not in [v.get('reasoningEffort') for v in excluded] for k in unknown_names):
   result['preflight']={'status':'blocked','reason':'native effort ordering not comparable','nativeModelRecord':scrub(x)};return None
  reviewer=ordered[-1];worker=x.get('defaultReasoningEffort')
  if worker not in ordered or worker==reviewer and len(ordered)>1:worker=ordered[max(0,len(ordered)-2)]
  result['preflight']={'status':'passed','nativeModelRecord':scrub(x),'pageCount':len(pages),'reportedEffortLevels':levels,'candidateOrderOnlyForSameNativeModel':ordered,'excludedEffortModes':scrub(excluded),'excludedReason':'automatic task delegation is outside this scoped independent-session probe','workerEffort':worker,'reviewerEffort':reviewer,'reviewerNotLower':ordered.index(reviewer)>=ordered.index(worker),'providerPhysicalIdentityVerified':False}
  save();return worker,reviewer
 finally:p.close()
def native_policy(r):
 return r.get('approvalPolicy')=='never' and r.get('sandbox',{}).get('type')=='readOnly' and r.get('sandbox',{}).get('networkAccess') is False and r.get('model')==model and r.get('modelProvider')==provider
def reported_thread(r):
 t=r.get('thread',{})
 return {'id':t.get('id'),'sessionId':t.get('sessionId'),'path':t.get('path'),'threadModel':t.get('model'),'threadModelProvider':t.get('modelProvider'),'threadReasoningEffort':t.get('reasoningEffort'),'reportedTopReasoningEffort':r.get('reasoningEffort'),'reportedTopModel':r.get('model'),'reportedTopModelProvider':r.get('modelProvider'),'approvalPolicy':r.get('approvalPolicy'),'sandbox':r.get('sandbox'),'turnsInMetadataCount':len(t.get('turns') or [])}
def thread_read(p,tid):
 r=p.call('thread/read',{'threadId':tid,'includeTurns':False},15)
 return reported_thread(r['result']) if 'result' in r else {'nativeError':scrub(r)}
def rollout(home,thread,marker):
 rawpath=thread.get('path')
 if not rawpath:return {'exists':False,'reason':'native path absent'}
 p=Path(rawpath).resolve();base=(home/'codex').resolve()
 assert p.is_relative_to(base),p
 if not p.is_file():return {'exists':False,'path':str(p)}
 raw=p.read_bytes();types={};context=[];user_marker=False;answer_marker=False
 for line in raw.splitlines():
  try:j=json.loads(line)
  except Exception:continue
  kind=j.get('type');types[kind]=types.get(kind,0)+1;payload=j.get('payload') or {}
  if kind=='turn_context':
   context.append({k:scrub(payload.get(k)) for k in ['turn_id','model','effort','reasoning_effort','approval_policy','sandbox_policy','cwd'] if k in payload})
  if kind=='response_item' and payload.get('type')=='message':
   content=payload.get('content',[])
   present=marker in json.dumps(content,ensure_ascii=False)
   if payload.get('role')=='user':user_marker|=present
   elif payload.get('role')=='assistant':answer_marker|=present
  if kind=='event_msg':
   if payload.get('type')=='user_message':user_marker|=marker in json.dumps(payload,ensure_ascii=False)
   if payload.get('type')=='agent_message':answer_marker|=marker in json.dumps(payload,ensure_ascii=False)
 return {'exists':True,'path':str(p),'bytes':len(raw),'sha256':sha(raw),'recordTypes':types,'turnContexts':context,'priorUserMarkerObserved':user_marker,'priorAssistantMarkerObserved':answer_marker,'scope':'private synthetic rollout metadata, raw content not archived'}
def do_turn(p,tid,prompt,expected,effort,label):
 # Authoritative journal before write: unknown receipt must not cause resend.
 facts={'label':label,'submittedModel':model,'submittedEffort':effort,'promptSHA256':sha(prompt.encode()),'expectedOutput':expected,'issuedAtUTC':utc(),'status':'unknown','nativeThreadId':tid}
 result['modelPromptsIssued']+=1;save();dump(out/(label+'-issued.json'),facts)
 sent=time.monotonic()
 start=p.call('turn/start',{'threadId':tid,'cwd':str(project),'input':[{'type':'text','text':prompt,'text_elements':[]}],'clientUserMessageId':label+'-'+secrets.token_hex(4),'approvalPolicy':'never','approvalsReviewer':'user','sandboxPolicy':{'type':'readOnly','networkAccess':False},'model':model,'effort':effort},30)
 facts['startReceipt']=scrub(start);facts['startReceiptElapsedMs']=round((time.monotonic()-sent)*1000)
 turnid=start.get('result',{}).get('turn',{}).get('id');facts['nativeTurnId']=turnid
 if not turnid:
  facts['reason']='native turn receipt not confirmed; no retry';dump(out/(label+'-turn.json'),facts);return facts
 done=p.wait_for(lambda x:x.get('method')=='turn/completed' and x.get('params',{}).get('turn',{}).get('id')==turnid and x.get('params',{}).get('threadId')==tid,110)
 facts['terminalReceipt']=scrub(done);facts['elapsedMs']=round((time.monotonic()-sent)*1000)
 doneTurn=done.get('params',{}).get('turn',{});facts['terminalStatus']=doneTurn.get('status')
 # All emitted item receipts for this exact turn only.
 rows=[r['message'] for r in p.rows if r['direction']=='in']
 complete=[r.get('params',{}).get('item',{}) for r in rows if r.get('method')=='item/completed' and r.get('params',{}).get('turnId')==turnid and r.get('params',{}).get('threadId')==tid]
 usage=[r.get('params') for r in rows if r.get('method')=='thread/tokenUsage/updated' and r.get('params',{}).get('turnId')==turnid and r.get('params',{}).get('threadId')==tid]
 answer=''.join(x.get('text','') for x in complete if x.get('type')=='agentMessage').strip()
 facts.update(answer=answer,answerMatches=answer==expected,itemTypes=[x.get('type') for x in complete],tokenUsageUpdates=usage,toolFreeObserved=all(x.get('type') in ('userMessage','agentMessage','reasoning') for x in complete),providerEffectiveEffortVerified=False)
 facts['status']='completed' if facts['terminalStatus']=='completed' and facts['answerMatches'] and facts['toolFreeObserved'] and bool(usage) else 'unknown' if not facts.get('terminalStatus') else 'observed_not_passed'
 # An independent read-only actual metadata observation after native terminal receipt.
 if facts['terminalStatus']=='completed':facts['threadMetadataAfter']=thread_read(p,tid)
 dump(out/(label+'-turn.json'),scrub(facts));return scrub(facts)
def open_thread(p,effort,tid=None):
 params={'cwd':str(project),'model':model,'approvalPolicy':'never','sandbox':'read-only','approvalsReviewer':'user'}
 if tid:params.update(threadId=tid,excludeTurns=True);method='thread/resume'
 else:method='thread/start'
 r=p.call(method,params,25)
 if 'result' not in r:return {'ok':False,'nativeError':scrub(r),'method':method}
 rec=reported_thread(r['result']);actual=r['result'].get('thread',{}).get('id')
 ok=bool(actual) and native_policy(r['result']) and (tid is None or tid==actual)
 return {'ok':ok,'method':method,'metadata':rec,'requestedEffort':effort,'nativePolicyConfirmed':native_policy(r['result']),'nativeReportedEffortMatches':rec['reportedTopReasoningEffort']==effort or rec['threadReasoningEffort']==effort}
def role(label,home,effort,marker,prompt,expected):
 p=Peer(label,home,effort);row={'role':label,'effort':effort,'marker':marker,'status':'unknown'}
 try:
  need_init(p);opened=open_thread(p,effort);row['open']=opened
  if not opened['ok']:row.update(status='blocked',reason='native read-only configured thread not confirmed');return row
  tid=opened['metadata']['id'];row['turn']=do_turn(p,tid,prompt,expected,effort,label)
  row['status']=row['turn']['status']
  return row
 finally:
  row['process']=p.close()
  if row.get('turn',{}).get('terminalStatus')=='completed':
   row['rolloutAfterClose']=rollout(home,row['open']['metadata'],marker)
  dump(out/(label+'-summary.json'),scrub(row))
def continuation(home,worker,effort,marker):
 old=worker.get('open',{}).get('metadata',{}).get('id')
 row={'status':'unknown','priorThread':old,'effort':effort}
 p=Peer('continued-worker',home,effort)
 try:
  need_init(p);opened=open_thread(p,effort,old);row['open']=opened
  if not opened['ok']:row.update(status='blocked',reason='same native context restore not confirmed; no new turn');return row
  prompt='Continue this exact previous local arithmetic conversation. Without any tools, files, commands or network, recall the opaque WORKER marker from my first user message, not from your new messages. Add 1 to the prior expression result. Reply exactly CONT:<prior-marker>:<result>. If unavailable do not invent.'
  assert marker not in prompt
  row['markerAbsentFromNewPrompt']=True;row['turn']=do_turn(p,old,prompt,'CONT:'+marker+':126',effort,'continued-worker')
  row['status']=row['turn']['status']
  return row
 finally:
  row['process']=p.close()
  if row.get('turn',{}).get('terminalStatus')=='completed':
   row['rolloutAfterClose']=rollout(home,row['open']['metadata'],marker)
  dump(out/'continued-worker-summary.json',scrub(row))
try:
 pair=catalogue()
 if not pair:result.update(status='blocked',reason='native model/effort catalogue not established');save();sys.exit(0)
 wa,ra=pair
 # Fresh disjoint scopes; no actual code or business data.
 m1='M17-WORKER-'+secrets.token_hex(6).upper();m2='M17-REVIEW-'+secrets.token_hex(6).upper()
 home1=runtime/'worker-home';home2=runtime/'reviewer-home'
 p1='Synthetic local arithmetic research only. No tools, files, commands, external data or network. The opaque WORKER marker is '+m1+'. Independently compute (37*4)-23, remember the opaque marker in this conversation. Reply exactly WORKER:'+m1+':<integer-result>.'
 w=role('worker',home1,wa,m1,p1,'WORKER:'+m1+':125');result['roles']['worker']=w;save()
 if w['status']!='completed' or not w['process']['cleanupVerified']:
  result.update(status='observed_not_passed',reason='worker completion/cleanup not fully confirmed; stop, no second prompt or retry');save();sys.exit(0)
 p2='Synthetic local independent verification only. No tools, files, commands, external data or network. Independently compute (37*4)-23 from this message alone. The opaque REVIEW marker is '+m2+'. Reply exactly REVIEW:'+m2+':<integer-result>.'
 assert m1 not in p2
 r=role('reviewer',home2,ra,m2,p2,'REVIEW:'+m2+':125');result['roles']['reviewer']=r
 result['independentSameModel']={'sameConfiguredAlias':True,'distinctNativeThreadIds':w['open']['metadata']['id']!=r.get('open',{}).get('metadata',{}).get('id'),'distinctPrivateStateHomes':str(home1)!=str(home2),'reviewerInitialPromptDoesNotContainWorkerMarkerOrAnswer':m1 not in p2,'reviewerSubmittedEffortNotLower':result['preflight']['reviewerNotLower'],'providerEffectiveEffortVerified':False}
 save()
 if r['status']!='completed' or not r['process']['cleanupVerified']:
  result.update(status='observed_not_passed',reason='reviewer receipt not fully confirmed; stop without further prompt or retry');save();sys.exit(0)
 persisted=w.get('rolloutAfterClose',{})
 if not (persisted.get('exists') and persisted.get('priorUserMarkerObserved') and persisted.get('priorAssistantMarkerObserved')):
  result.update(status='observed_not_passed',reason='prior completed exact persisted marker receipt not confirmed; no continuation attempt');save();sys.exit(0)
 c=continuation(home1,w,wa,m1);result['continuation']=c
 result['status']='observed_passed' if c['status']=='completed' and c['process']['cleanupVerified'] and result['independentSameModel']['distinctNativeThreadIds'] else 'observed_not_passed'
 save()
except SystemExit:raise
except Exception as e:
 result.update(status='blocked_or_unknown',reason=scrub(str(e)));save()
