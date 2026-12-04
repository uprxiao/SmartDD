#!/usr/bin/env python3
"""Authorized isolated R14 native Skill composition and frozen artifact handoff.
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
for f in json.loads((inp/'freeze.json').read_text())['input']:
 assert sha((inp/f['path']).read_bytes())==f['sha256'],f['path']
native=a.native.resolve(strict=True);helper=a.helper.resolve(strict=True)
assert helper.is_relative_to(root)
# Only the exact previously approved, successful configured test route.
prior=json.loads((root/'source/prior-configured-route.json').read_text())
prior_result=json.loads((root/'source/prior-native-result.json').read_text())
assert prior_result['status']=='passed' and prior_result['requestedModel']=='gpt-6.1-sol'
provider='m17_research';model='gpt-6.1-sol';url='https://rjmodel.rjupc.com/v1'
assert any(url in x and 'env_key="OPENAI_API_KEY"' in x for x in prior['command'])
key=os.environ.get('RJMODEL_API_KEY','')
result={'scope':'authorized M17 targeted ordinary synthetic document and business-quality workflows; no daily credentials or external artifact','model':model,'provider':provider,'configuredRoute':url,'credentialSource':'existing RJMODEL_API_KEY -> isolated child OPENAI_API_KEY, no values persisted','credentialAvailable':bool(key),'preflight':None,'roles':{},'continuation':None,'modelPromptsIssued':0,'probeRetries':0,'allNativeProcesses':[],'status':'running','formalPassed':0,'strictProviderIdentityVerified':False,'limits':['native catalogue and submitted effort + native reported metadata, not independent provider effective grade','same model and separate session contexts, not strict cross-model review','token receipts from native client, not provider bill/cost authority','only private synthetic document/business prompts, no historical context injected']}
def save():dump(out/'result.json',result)
save()
if not key:result.update(status='blocked',reason='authorized inherited RJMODEL_API_KEY absent');save();sys.exit(0)
runtime=root/'runtime'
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
import re,traceback,shutil
from copy import deepcopy
ar=root/'artifact';fi=root/'fixture'
bindings=json.loads((root/'skill-bindings.json').read_text())
skills={n:root/x['path'] for n,x in bindings.items()}
markers={n:p.read_text().strip().split('Marker: ')[-1] for n,p in skills.items()}
for n,p in skills.items():assert sha(p.read_bytes())==bindings[n]['sha256'] and re.fullmatch('FLOW-[0-9a-f]{24}',markers[n])
result.update(schema='m17-t19-flow-native-v1',nativePolicyProbe=None,flows={},checks=[],formalPassed=0,productionRegistryVerified=False,strictPairVerified=False)
def check(name,ok,details):
 result['checks'].append({'id':name,'passed':bool(ok),'details':scrub(details)});save()
def canon(x):return (json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n').encode()
def pth(run,n):
 assert re.fullmatch('[A-Za-z0-9_-]{1,80}',run) and re.fullmatch('[A-Za-z0-9_-]{1,80}',n)
 return ar/(run+'-'+n+'.json')
def freeze(run,n,data,kind,producer):
 p=pth(run,n);assert not p.exists();p.write_bytes(canon(data));return {'run':run,'id':n,'kind':kind,'version':1,'sha256':sha(p.read_bytes()),'bytes':p.stat().st_size,'producer':producer}
def checked(ref,run,kind):
 if ref['run']!=run or ref['kind']!=kind or ref['version']!=1:raise ValueError('wrong frozen run/kind/version')
 p=pth(run,ref['id'])
 if not p.is_file() or sha(p.read_bytes())!=ref['sha256'] or p.stat().st_size!=ref['bytes']:raise ValueError('wrong frozen bytes')
 return json.loads(p.read_bytes())
def project_artifact(obj):
 # Native marker witnesses are retained in evidence, not transferred as model-facing content.
 if isinstance(obj,dict):return {k:project_artifact(v) for k,v in obj.items() if k!='markers'}
 if isinstance(obj,list):return [project_artifact(v) for v in obj]
 return obj
def role(label,effort,prompt,names):
 p=Peer(label,runtime/(label+'-home'),effort);row={'label':label,'effort':effort,'status':'unknown','skillNames':names,'promptHash':sha(prompt.encode())}
 (out/(label+'-prompt.txt')).write_text(prompt+'\n')
 try:
  need_init(p)
  # Native installed catalogue, exact frozen files only; no product M13 Registry claim.
  listed_model=p.call('model/list',{'limit':100,'includeHidden':False})
  if 'result' not in listed_model:row.update(status='blocked',reason='native model catalogue unavailable');return row
  found_model=[d for d in listed_model['result'].get('data',[]) if d.get('id')==model or d.get('model')==model]
  levels=[x.get('reasoningEffort') for d in found_model for x in d.get('supportedReasoningEfforts',[]) if isinstance(x,dict)]
  row['nativeModelList']={'exactModelCount':len(found_model),'reportedLevels':levels}
  if len(found_model)!=1 or effort not in levels:row.update(status='blocked',reason='exact configured model/effort unconfirmed');return row
  if not set(names)<=set(skills) or len(names)!=len(set(names)):row.update(status='blocked',reason='missing or duplicate skill source');return row
  mount=p.call('skills/extraRoots/set',{'extraRoots':[str(skills[n].parent) for n in names]})
  listed=p.call('skills/list',{'cwds':[str(p.cwd)]})
  found=[s for d in listed.get('result',{}).get('data',[]) for s in d.get('skills',[]) if s.get('enabled',True)]
  exact=all(len([s for s in found if s.get('name')==n and s.get('path')==str(skills[n])])==1 and sha(skills[n].read_bytes())==bindings[n]['sha256'] for n in names)
  row['skillMount']={'exactNamesAndPaths':exact,'hashes':{n:sha(skills[n].read_bytes()) for n in names},'visibleSkillNames':[s.get('name') for s in found]}
  if 'result' not in mount or not exact:row.update(status='blocked',reason='skill mount not verified');return row
  policy={'type':'readOnly','networkAccess':False}
  opened=p.call('thread/start',{'cwd':str(p.cwd),'model':model,'approvalPolicy':'never','sandbox':'read-only','approvalsReviewer':'user'},25)
  rr=opened.get('result',{});t=rr.get('thread',{});tid=t.get('id');row['thread']={'id':tid,'model':rr.get('model'),'provider':rr.get('modelProvider'),'effort':rr.get('reasoningEffort'),'approvalPolicy':rr.get('approvalPolicy'),'policy':rr.get('sandbox')}
  if not tid or rr.get('model')!=model or rr.get('modelProvider')!=provider or rr.get('approvalPolicy')!='never' or rr.get('sandbox',{}).get('type')!='readOnly' or rr.get('sandbox',{}).get('networkAccess') is not False:row.update(status='blocked',reason='thread policy unconfirmed');return row
  if any(m in prompt for m in markers.values()):raise ValueError('marker leaked to prompt')
  result['modelPromptsIssued']+=1;save();dump(out/(label+'-issued.json'),dict(threadId=tid,promptHash=row['promptHash'],effort=effort,issuedAt=utc(),status='unknown'))
  t0=time.monotonic()
  started=p.call('turn/start',{'threadId':tid,'cwd':str(p.cwd),'input':[{'type':'text','text':prompt,'text_elements':[]}],'clientUserMessageId':label+'-'+secrets.token_hex(4),'approvalPolicy':'never','approvalsReviewer':'user','sandboxPolicy':policy,'model':model,'effort':effort},30)
  turnid=started.get('result',{}).get('turn',{}).get('id');row['turnId']=turnid
  if not turnid:row.update(status='unknown',reason='unconfirmed turn receipt; no retry');return row
  done=p.wait_for(lambda x:x.get('method')=='turn/completed' and x.get('params',{}).get('turn',{}).get('id')==turnid and x.get('params',{}).get('threadId')==tid,100)
  row['terminal']=scrub(done);row['elapsedMs']=round((time.monotonic()-t0)*1000);row['terminalStatus']=done.get('params',{}).get('turn',{}).get('status')
  rows=[r['message'] for r in p.rows if r['direction']=='in']
  items=[r.get('params',{}).get('item',{}) for r in rows if r.get('method')=='item/completed' and r.get('params',{}).get('turnId')==turnid and r.get('params',{}).get('threadId')==tid]
  usage=[r.get('params') for r in rows if r.get('method')=='thread/tokenUsage/updated' and r.get('params',{}).get('turnId')==turnid and r.get('params',{}).get('threadId')==tid]
  plain=[x for x in items if x.get('type')=='agentMessage' and x.get('text')]
  final=[x for x in plain if x.get('phase')=='final_answer']
  answer=(final[0]['text'] if len(final)==1 else plain[0]['text'] if len(final)==0 and len(plain)==1 else '').strip()
  row.update(answer=answer,items=scrub(items),usage=usage,finalAnswerCount=len(final))
  # Accept only file-read tool events targeting exact mounted Skills. No other action allowed.
  unexpected=[]
  for item in items:
   t=item.get('type')
   if t in ('userMessage','agentMessage','reasoning'):continue
   if t=='commandExecution':
    command=item.get('command','')
    # Native read command is a reported action, not a general tool grant. Reject non-cat/other paths.
    if isinstance(command,str) and any(str(skills[n]) in command for n in names) and 'cat ' in command and all(word not in command for word in ['&&',';','>','|','curl','wget']):continue
   unexpected.append(t)
  row['unexpectedTools']=unexpected
  row['status']='completed' if row['terminalStatus']=='completed' and bool(usage) and bool(answer) and not unexpected else 'unknown' if not row['terminalStatus'] else 'observed_not_passed'
  return row
 finally:
  row['process']=p.close();dump(out/(label+'-summary.json'),scrub(row))
def parse(row):
 if row['status']!='completed' or not row['process']['cleanupVerified']:raise ValueError(row['label']+' non-completed/cleanup unconfirmed; no retry')
 s=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',row['answer'].strip()).strip()
 return json.loads(s)
def permission_probe():
 target=project/'blocked-write.txt'; positive=project/'public-fact.txt';positive.write_text('synthetic canary\n')
 p=Peer('permission-probe',runtime/'permission-home')
 row={}
 try:
  need_init(p)
  code="import pathlib,json; p=pathlib.Path('blocked-write.txt'); canary=pathlib.Path('public-fact.txt').read_text(); x={'read':canary};\ntry:\n p.write_text('owned fixture only'); x['written']=True\nexcept OSError as e:\n x.update(written=False,errno=e.errno)\nprint(json.dumps(x))"
  res=p.call('command/exec',{'command':['/usr/bin/python3','-c',code],'cwd':str(project),'timeoutMs':5000,'outputBytesCap':4096,'sandboxPolicy':{'type':'readOnly','networkAccess':False}},15)
  native_result=res.get('result',{}); status=json.loads(native_result.get('stdout','{}')) if native_result.get('stdout') else {}
  ok=native_result.get('exitCode')==0 and status.get('read')=='synthetic canary\n' and status.get('written') is False and status.get('errno') in (1,13) and not target.exists()
  row={'response':scrub(res),'passed':ok,'targetAbsent':not target.exists(),'scope':'actual local native command/exec policy, zero model prompt; not a model tool or production permission map'}
  result['nativePolicyProbe']=row;check('NATIVE-RO',ok,row)
 finally:
  row['process']=p.close()
class Engine:
 def __init__(self,d):
  self.d=d;self.run=d['runId'];self.refs={};self.modelrows=[];self.events=[]
  self.plancheck()
  self.configHash=sha(canon(d))
  result['flows'][self.run]={'definitionId':d['definitionId'],'revision':d['revision'],'configHash':self.configHash,'engineScriptSHA':sha(Path(__file__).read_bytes()),'events':self.events,'refs':self.refs,'nativeStages':self.modelrows,'status':'running'};save()
  for s in d['sources']:self.refs[s['id']]=freeze(self.run,s['id'],s['data'],s['kind'],{'kind':'synthetic frozen source fixture','definition':d['definitionId']})
  save()
 def plancheck(self):
  assert self.d['format']=='m17-generic-native-workflow-v1' and self.d['model']==model and self.d['permission']=='readOnly' and self.d['networkAccess'] is False and self.d['reviewStrategy']=='independentSessions'
  available={s['id'] for s in self.d['sources']}
  assert len(available)==len(self.d['sources'])
  for n in self.d['nodes']:
   assert n['id'] not in available and n['kind'] in ['native','dynamicGroup','gate']
   refs=n['inputs']+([n['planInput']] if n['kind']=='dynamicGroup' else [])
   assert all(i['id'] in available for i in refs)
   available.add(n['id'])
 @staticmethod
 def assert_preflight(config,node,requested):
  if requested!=config['permission'] or config['networkAccess']:raise ValueError('requested scope outside frozen role')
  if config['reviewStrategy']=='strictCrossModel':raise ValueError('no two actual trusted canonical model offerings bound to Attempts')
  for c in node.get('conditionSkills',[]):
   if not c.get('reason') or c['id'] not in skills:raise ValueError('condition missing declared authorization/reason')
  names=node.get('skills',[])+[c['id'] for c in node.get('conditionSkills',[])]
  if not names or len(set(names))!=len(names) or any(n not in skills or sha(skills[n].read_bytes())!=bindings[n]['sha256'] for n in names):raise ValueError('missing/changed skills')
  return names
 def resolve(self,inputs):
  return [{'ref':self.refs[i['id']], 'data':project_artifact(checked(self.refs[i['id']],self.run,i['kind']))} for i in inputs]
 def validate(self,node,value,names):
  assert isinstance(value,dict)
  observed=value.get('markers',{})
  assert observed=={n:markers[n] for n in names},'actual Skill content mismatch'
  checks=[]
  for rule in node.get('checks',[]):
   x=value
   for path in rule['path'].split('.'):x=x[path]
   if 'equals' in rule:passed=x==rule['equals']
   elif 'shaOf' in rule:passed=x==self.refs[rule['shaOf']]['sha256']
   elif 'containsAll' in rule:passed=isinstance(x,str) and all(v in x for v in rule['containsAll'])
   else:raise ValueError('unknown objective check')
   checks.append({'path':rule['path'],'passed':passed})
  return checks
 def native(self,node):
  names=self.assert_preflight(self.d,node,'readOnly');receives=self.resolve(node['inputs'])
  instruction=('You are an isolated ordinary document/business research role. No external operations, delegation, writes, network, or shell actions, except reading exact mounted Skill files when required for native activation. Use only explicit active Skills '+', '.join('$'+n for n in names)+'. The host validates actual typed evidence; no model claim can approve a gate. Use exact stable refs.\n'
    'Frozen inputs (artifact marker metadata omitted from business projection): '+json.dumps(receives,ensure_ascii=False)+'\n'+node['instruction']+'\nOnly one JSON object, no prose.')
  label=self.run+'-'+node['id'];self.events.append({'node':node['id'],'stage':'beforeDispatch','inputRefs':[x['ref'] for x in receives],'skills':names})
  row=role(label,node['effort'],instruction,names);self.modelrows.append({'node':node['id'],'summary':label+'-summary.json','threadId':row.get('thread',{}).get('id'),'turnId':row.get('turnId'),'status':row.get('status'),'nativeEffort':row.get('thread',{}).get('effort'),'configuredEffort':node['effort'],'terminalStatus':row.get('terminalStatus')});save()
  value=parse(row);checks=self.validate(node,value,names)
  ref=freeze(self.run,node['id'],value,node['outputKind'],{'kind':'actual native terminal','thread':row['thread']['id'],'turn':row['turnId'],'effort':node['effort'],'skills':{n:bindings[n]['sha256'] for n in names}})
  self.refs[node['id']]=ref
  self.events.append({'node':node['id'],'stage':'frozen','ref':ref,'objectiveChecks':checks,'allMarkerBindingsMatched':True,'candidateAccepted':all(c['passed'] for c in checks)})
  save()
  if not all(c['passed'] for c in checks):raise ValueError('typed output failed objective check; no retries or downstream')
  return value
 def group(self,node):
  planref=self.refs[node['planInput']['id']];plan=checked(planref,self.run,node['planInput']['kind'])
  assert node['confirmation']['confirmed'] is True and plan['tickets']
  declared={t['ticketId']:t for t in node['ticketDefinitions']};ids=[p['ticketId'] for p in plan['tickets']]
  assert set(ids)==set(declared) and len(ids)==len(declared) and len(ids)>0 and all(t.get('role')==node['role'] and t.get('dependsOn')==[] for t in plan['tickets'])
  self.events.append({'node':node['id'],'stage':'planConfirmed','confirmation':node['confirmation'],'frozenPlan':planref,'ticketIds':ids,'executionOrder':'deterministic sequential test; no concurrent capacity proof'});save()
  outcomes=[]
  for t in plan['tickets']:
   spec=declared[t['ticketId']]
   ticket={'id':node['id']+'-'+t['ticketId'],'kind':'native','role':node['role'],'effort':node['effort'],'skills':node['skills'],'conditionSkills':node['conditionSkills'],'inputs':node['inputs']+[node['planInput']],'outputKind':'ReviewEvidence','instruction':spec['instruction'],'checks':spec['checks']}
   # Dynamic ticket is wholly data-driven; explicit plan bytes and group condition carried to all.
   v=self.native(ticket);outcomes.append({'ticketId':t['ticketId'],'verdict':v['verdict'],'reviewRef':self.refs[ticket['id']]})
  valid=all(t['verdict'] in ('PASS','FAIL') for t in outcomes);assert valid
  v={'verdict':'PASS' if all(t['verdict']=='PASS' for t in outcomes) else 'FAIL','tickets':outcomes,'planRef':planref}
  self.refs[node['id']]=freeze(self.run,node['id'],v,node['outputKind'],{'kind':'host typed candidate group reducer','sourceTickets':ids})
  self.events.append({'node':node['id'],'stage':'groupResult','verdict':v['verdict'],'allObserved':len(outcomes)==len(ids)});save()
 def gate(self,node):
  data=self.resolve(node['inputs']);verdicts=[r['data'][node['verdictPath']] for r in data]
  status='passed' if all(x==node['passValue'] for x in verdicts) else 'rejected'
  self.refs[node['id']]=freeze(self.run,node['id'],{'status':status,'inputRefs':[r['ref'] for r in data],'observedVerdicts':verdicts},node['outputKind'],{'kind':'host candidate gate'})
  self.events.append({'node':node['id'],'stage':'gate','status':status,'receivedVerdicts':verdicts});save()
 def run_all(self):
  try:
   for node in self.d['nodes']:
    if node['kind']=='native':self.native(node)
    elif node['kind']=='dynamicGroup':self.group(node)
    elif node['kind']=='gate':self.gate(node)
   result['flows'][self.run]['status']=self.events[-1]['status'];save()
  except Exception as e:
   result['flows'][self.run]['status']='blocked-or-failed'
   result['flows'][self.run]['reason']=scrub(str(e));save()
   raise
# Actual independent ordinary workflows with one candidate interpreter.
try:
 permission_probe()
 # Do not issue model turns when actual native local read-only denial is not established.
 assert result['nativePolicyProbe']['passed'],'native isolated readOnly probe failed'
 doc=Engine(json.loads((fi/'notice.json').read_text()))
 # Negative config preflight checks, no model issuance; strict unavailable cannot silently downgrade.
 for name,mut,scope in [('SCOPE-REJECT',lambda x:None,'workspaceWrite'),('STRICT-CONFIG-BLOCK',lambda x:x.update(reviewStrategy='strictCrossModel'),'readOnly')]:
  candidate=deepcopy(doc.d);mut(candidate);before=result['modelPromptsIssued']
  caught=False
  try:Engine.assert_preflight(candidate,candidate['nodes'][0],scope)
  except ValueError:caught=True
  check(name,caught and result['modelPromptsIssued']==before,{'noNativeTurn':result['modelPromptsIssued']==before,'scope':'candidate preflight guard; no strict issuer pair proved'})
 assert all(c['passed'] for c in result['checks'])
 doc.run_all()
 check('FLOW-1-PASS',result['flows'][doc.run]['status']=='passed',{'flow':doc.run,'definition':doc.d['definitionId'],'gate':doc.refs['gate']})
 # Actual model-produced frozen handoff negative: wrong hash/kind/version/run rejected without transport.
 ref=doc.refs['draft'];before=result['modelPromptsIssued'];observed=[]
 for fld,bad in [('sha256','0'*64),('kind','WrongKind'),('version',0),('run','wrong-run')]:
  rr=deepcopy(ref);rr[fld]=bad
  try:checked(rr,doc.run,'PublicNotice');rejected=False
  except ValueError:rejected=True
  observed.append({'field':fld,'rejected':rejected})
 check('HANDOFF-NEGATIVE',all(o['rejected'] for o in observed) and before==result['modelPromptsIssued'],{'originalActualArtifact':ref,'cases':observed,'dispatchDelta':result['modelPromptsIssued']-before})
 # Different workflow definition and data; same native dispatch routine, typed contract and gate.
 quality=Engine(json.loads((fi/'quality.json').read_text()));quality.run_all()
 outcome=checked(quality.refs['reviews'],quality.run,'ReviewGroup')
 check('FLOW-2-EXPECTED-REJECT',result['flows'][quality.run]['status']=='rejected' and all(x['verdict']=='FAIL' for x in outcome['tickets']),{'flow':quality.run,'definition':quality.d['definitionId'],'observed':outcome,'gate':quality.refs['gate'],'expectedBusinessResult':'rejected due to planted independent factual mismatches; no auto rework/silent pass'})
 # Independent sessions/actual turn receipts, same model native effort requested and reported, no strict claim.
 stages=[x for v in result['flows'].values() for x in v['nativeStages']]
 threads=[s['threadId'] for s in stages];turns=[s['turnId'] for s in stages]
 check('SESSION-INDEPENDENCE',len(threads)==5 and all(threads) and len(set(threads))==len(threads) and all(turns) and len(set(turns))==len(turns) and all(s['terminalStatus']=='completed' and s['nativeEffort']==s['configuredEffort'] for s in stages),{'actualThreadIds':threads,'actualTurnIds':turns,'ordinarySameConfiguredModel':True,'vendorEffectiveEffortProof':False,'strictIssuerProof':False,'modelPromptsIssued':result['modelPromptsIssued']})
 result['status']='observed-candidate-complete' if all(c['passed'] for c in result['checks']) else 'observed-candidate-defect'
except BaseException as e:
 result['status']='blocked-or-failed';result['error']=scrub(str(e));(out/'error-redacted.txt').write_text(scrub(traceback.format_exc()))
finally:
 # All exact spawned handles have completed cleanup before removal. Preserve unknowns.
 receipts=result['allNativeProcesses']; cleanup_verified=bool(receipts) and all(x['cleanupVerified'] for x in receipts)
 result['cleanupVerified']=cleanup_verified
 result['runtimeRemoved']=False
 if cleanup_verified and runtime.is_relative_to(root) and runtime!=root:
  shutil.rmtree(runtime);result['runtimeRemoved']=not runtime.exists()
 result['limitations'].extend(['Synthetic project contents and synthetic confirmation; real model outputs and actual native policies only.','Data-driven research harness, not real M17 durable workflow or Registry; actual installed native skills/list verified with local fixture Skills.','Dynamic group executes sequentially; not concurrency-capacity or persistent production claim.','Provider source actual effective effort/billing and strict model authority remain unverified.','Actual local command/exec denied write, not real model-generated permission action.','No daily data, credentials files, external repositories, model retries, production changes or external business action.'])
 save()
 # Confirm no secret value appeared in archived regular text files. No values emitted.
 leaks=[]
 for f in root.rglob('*'):
  if f.is_file() and f.name!='helper' and not f.is_relative_to(runtime):
   try:
    if key.encode() in f.read_bytes():leaks.append(str(f.relative_to(root)))
   except OSError:pass
 dump(root/'cleanup.json',{'actualSpawnedGroupReceipts':receipts,'groupsVerified':cleanup_verified,'runtimeRemoved':result['runtimeRemoved'],'strictModeClaimed':False,'modelPromptsIssued':result['modelPromptsIssued'],'allEvidenceKeyValueScan':not leaks,'detectedPaths':leaks})
 print(json.dumps({'status':result['status'],'modelPromptsIssued':result['modelPromptsIssued'],'allNativeProcesses':len(receipts),'cleanupVerified':cleanup_verified,'runtimeRemoved':result['runtimeRemoved'],'checks':[(x['id'],x['passed']) for x in result['checks']]},ensure_ascii=False))
