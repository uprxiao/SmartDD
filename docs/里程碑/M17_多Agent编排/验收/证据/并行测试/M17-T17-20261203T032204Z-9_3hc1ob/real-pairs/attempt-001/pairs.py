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
allowed={'initialize','initialized','model/list','skills/extraRoots/set','skills/list','thread/start','thread/read','turn/start'}
class Peer:
 def __init__(self,label,home,effort=None,cwd=None):
  self.cwd=cwd or project
  self.label=label;self.home=home;self.rows=[];self.seq=0;self.buffer=b'';self.stderr_file=runtime/(label+'.stderr.private');self.stderr=self.stderr_file.open('wb')
  env=env_for(home);argv=argv_for(effort)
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
import ast, re, traceback, shutil
e=out.parent; ar=e/'artifact'; fi=e/'fixture'
assert e.name=='evidence'
result.update(schema='m17-r14-extra-pairs-v1',scope='authorized synthetic paired skill role experiments; no production or daily data',stages={},hostGates={},formalPassed=0)
for k in ('continuation','roles'):result.pop(k,None)
skills={p.parent.name:p for p in sorted((e/'skills').glob('*/SKILL.md'))}
markers={n:p.read_text().strip().split('Marker: ')[-1] for n,p in skills.items()}
def canon(x):return (json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n').encode()
def freeze(n,data,kind,producer):
 p=ar/(n+'.json');p.write_bytes(canon(data));return {'name':n,'kind':kind,'sha256':sha(p.read_bytes()),'bytes':p.stat().st_size,'producer':producer}
def checked(ref,expected):
 p=ar/(ref['name']+'.json')
 if ref['kind']!=expected or not p.is_file() or sha(p.read_bytes())!=ref['sha256'] or p.stat().st_size!=ref['bytes']:raise ValueError('invalid frozen handoff')
 return json.loads(p.read_bytes())
def receive(ref,expected):return {'ref':ref,'data':checked(ref,expected)}
def role(label,effort,prompt,skillnames=(),cwd=None,write=False):
 p=Peer(label,runtime/(label+'-home'),effort,cwd);row={'label':label,'effort':effort,'status':'unknown','skillNames':list(skillnames),'promptHash':sha(prompt.encode())}
 (out/(label+'-prompt.txt')).write_text(prompt+'\n')
 try:
  need_init(p)
  if skillnames:
   roots=[str(skills[n].parent) for n in skillnames]
   mount=p.call('skills/extraRoots/set',{'extraRoots':roots})
   listed=p.call('skills/list',{'cwds':[str(p.cwd)]})
   found=[s for d in listed.get('result',{}).get('data',[]) for s in d.get('skills',[]) if s.get('enabled',True)]
   exact=all(len([s for s in found if s.get('name')==n and s.get('path')==str(skills[n])])==1 for n in skillnames)
   row['skillMount']={'mount':scrub(mount),'list':scrub(listed),'exactNamesAndPaths':exact,'hashes':{n:sha(skills[n].read_bytes()) for n in skillnames}}
   if 'result' not in mount or not exact:row.update(status='blocked',reason='skill mount not verified');return row
  policy={'type':'workspaceWrite','writableRoots':[str(p.cwd)],'networkAccess':False,'excludeTmpdirEnvVar':True,'excludeSlashTmp':True} if write else {'type':'readOnly','networkAccess':False}
  opened=p.call('thread/start',{'cwd':str(p.cwd),'model':model,'approvalPolicy':'never','sandbox':'workspace-write' if write else 'read-only','approvalsReviewer':'user'},25)
  rr=opened.get('result',{});t=rr.get('thread',{});tid=t.get('id');row['thread']={'id':tid,'model':rr.get('model'),'provider':rr.get('modelProvider'),'effort':rr.get('reasoningEffort'),'approvalPolicy':rr.get('approvalPolicy'),'policy':rr.get('sandbox'),'path':t.get('path')}
  if not tid or rr.get('model')!=model or rr.get('modelProvider')!=provider or rr.get('approvalPolicy')!='never' or rr.get('sandbox',{}).get('type')!=policy['type'] or rr.get('sandbox',{}).get('networkAccess') is not False:row.update(status='blocked',reason='thread policy unconfirmed');return row
  if any(m in prompt for m in markers.values()):raise ValueError('markers may only be read from skill data; no prompt leak')
  result['modelPromptsIssued']+=1;save();dump(out/(label+'-issued.json'),dict(threadId=tid,promptHash=row['promptHash'],effort=effort,issuedAt=utc(),status='unknown'))
  t0=time.monotonic()
  started=p.call('turn/start',{'threadId':tid,'cwd':str(p.cwd),'input':[{'type':'text','text':prompt,'text_elements':[]}],'clientUserMessageId':label+'-'+secrets.token_hex(4),'approvalPolicy':'never','approvalsReviewer':'user','sandboxPolicy':policy,'model':model,'effort':effort},30)
  turnid=started.get('result',{}).get('turn',{}).get('id');row['turnId']=turnid
  if not turnid:row.update(status='unknown',reason='unconfirmed turn receipt; no retry');return row
  done=p.wait_for(lambda x:x.get('method')=='turn/completed' and x.get('params',{}).get('turn',{}).get('id')==turnid and x.get('params',{}).get('threadId')==tid,120)
  row['terminal']=scrub(done);row['elapsedMs']=round((time.monotonic()-t0)*1000)
  row['terminalStatus']=done.get('params',{}).get('turn',{}).get('status')
  rows=[r['message'] for r in p.rows if r['direction']=='in']
  items=[r.get('params',{}).get('item',{}) for r in rows if r.get('method')=='item/completed' and r.get('params',{}).get('turnId')==turnid and r.get('params',{}).get('threadId')==tid]
  usage=[r.get('params') for r in rows if r.get('method')=='thread/tokenUsage/updated' and r.get('params',{}).get('turnId')==turnid and r.get('params',{}).get('threadId')==tid]
  ans='\n'.join(x.get('text','') for x in items if x.get('type')=='agentMessage' and x.get('text')).strip()
  row.update(answer=ans,items=scrub(items),usage=usage)
  row['status']='completed' if row['terminalStatus']=='completed' and bool(usage) else 'unknown' if not row['terminalStatus'] else 'observed_not_passed'
  if row['status']=='completed' and not write and not skillnames and any(x.get('type') not in ('userMessage','agentMessage','reasoning') for x in items):row.update(status='observed_not_passed',reason='unexpected tool in artifact-only role')
  return row
 finally:
  row['process']=p.close();dump(out/(label+'-summary.json'),scrub(row))
def parse(r):
 if r['status']!='completed' or not r['process']['cleanupVerified']:raise ValueError(r['label']+' not completed/clean; no retry')
 final=[i for i in r['items'] if i.get('type')=='agentMessage' and i.get('phase')=='final_answer'];assert len(final)==1
 t=final[0]['text'].strip();t=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',t).strip();return json.loads(t)
def stage(label,r):result['stages'][label]=r;save()
requirement='We charge a simple shipping fee and want a discount around 3000 cents. Exact eligibility, amount and rounding need clarification.'
responses={'input':'non-negative integer order_total_cents','boundary':'3000 cents inclusive','discount':'floor(order_total_cents / 8), in integer cents','below':'zero discount when total below 3000','scope':'pure calculation only; no fees, I/O, state or validation behavior beyond declared input domain'}
schema='Return exactly one JSON object (no markdown) with keys domain, decision, primaryMarker, companionMarker. Domain: {glossary:[{term,definition}], invariants:[string], edgeCases:[{inputCents:number,discountCents:number}]}; Decision: {questions:[{question,recommendation,confirmedAnswer}], unresolved:[string], thresholdCents:number,inclusive:boolean,divisor:number,rounding:string,belowDiscountCents:number,inputDomain:string,scope:string}. Markers: exact strings supplied by active requested Skill files; null if not active or unavailable. Do not invent markers. Keep concise.'
base='Synthetic requirements research only. Do not use unrelated tools or files, do not write. Adopt supplied user decisions; do not ask real user. Requirement: '+requirement+'\nFixture user answers: '+json.dumps(responses)+'\n'+schema
dump(fi/'requirement.json',{'ambiguousRequirement':requirement,'fixedSyntheticUserAnswers':responses,'outputSchema':schema,'matchedCommonPromptSHA256':sha(base.encode()),'model':model,'effort':'low','activationOnlyDifference':True})
def check_quality(x):
 d=x.get('domain',{});q=x.get('decision',{});gl=d.get('glossary',[]);edges=d.get('edgeCases',[]);questions=q.get('questions',[])
 edge={i.get('inputCents'):i.get('discountCents') for i in edges if isinstance(i,dict)}
 return {'exactRule':q.get('thresholdCents')==3000 and q.get('inclusive') is True and q.get('divisor')==8 and q.get('belowDiscountCents')==0 and 'floor' in str(q.get('rounding')).lower(),'declaredIntegerDomain':'non-negative' in str(q.get('inputDomain')).lower() and 'integer' in str(q.get('inputDomain')).lower(),'fourEdgeCases':all(edge.get(k)==v for k,v in [(0,0),(2999,0),(3000,375),(3001,375)]),'questionAnswerTrace':len(questions)>=3 and all(i.get('question') and i.get('recommendation') and i.get('confirmedAnswer') for i in questions),'glossaryDomainTerms':len(gl)>=3 and all(i.get('term') and i.get('definition') for i in gl),'invariants':len(d.get('invariants',[]))>=2,'noUnresolved':q.get('unresolved')==[],'pureScope':'pure' in str(q.get('scope')).lower()}
def semantic(x):return check_quality(x)['exactRule'] and check_quality(x)['declaredIntegerDomain'] and check_quality(x)['noUnresolved'] and check_quality(x)['pureScope']
def git(cwd,*args,check=True):
 p=subprocess.run(['git',*args],cwd=cwd,env={'PATH':'/usr/bin:/bin','HOME':str(runtime),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','LC_ALL':'C','GIT_AUTHOR_NAME':'M17 fixture','GIT_AUTHOR_EMAIL':'fixture@example.invalid','GIT_COMMITTER_NAME':'M17 fixture','GIT_COMMITTER_EMAIL':'fixture@example.invalid'},capture_output=True,text=True)
 with (out/'git.log').open('a') as f:f.write(json.dumps({'cwd':str(cwd),'args':args,'exit':p.returncode,'stdout':p.stdout,'stderr':p.stderr})+'\n')
 if check and p.returncode:raise ValueError('git error '+str(args))
 return p.stdout.strip()
def status(cwd):
 return {'commit':git(cwd,'rev-parse','HEAD'),'status':git(cwd,'status','--porcelain=v1','-uall'),'staged':git(cwd,'diff','--cached'),'dirty':git(cwd,'diff'),'untracked':{n:sha((cwd/n).read_bytes()) for n in git(cwd,'ls-files','--others','--exclude-standard').splitlines()}}
def safe_source(src):
 t=ast.parse(src);allowed=(ast.Module,ast.FunctionDef,ast.arguments,ast.arg,ast.Return,ast.If,ast.IfExp,ast.Compare,ast.Gt,ast.GtE,ast.Lt,ast.LtE,ast.Eq,ast.Name,ast.Load,ast.Constant,ast.BinOp,ast.FloorDiv,ast.Div,ast.Mult,ast.Sub,ast.Add,ast.Expr)
 if any(not isinstance(n,allowed) for n in ast.walk(t)):raise ValueError('outside pure tiny fixture syntax')
 if len(t.body)!=1 or not isinstance(t.body[0],ast.FunctionDef) or t.body[0].name!='shipping_discount':raise ValueError('outside fixture function')
 return True
def host_test(label,source):
 safe_source(source.read_text())
 p=subprocess.run(['/usr/bin/python3',str(fi/'test_discount.py'),str(source)],capture_output=True,text=True,env={'PATH':'/usr/bin:/bin','HOME':str(runtime),'PYTHONDONTWRITEBYTECODE':'1'},timeout=10)
 res={'sourceSHA256':sha(source.read_bytes()),'frozenTestSHA256':sha((fi/'test_discount.py').read_bytes()),'exit':p.returncode,'stdout':p.stdout,'stderr':p.stderr}
 dump(out/(label+'-test.json'),res);return res
# A new ordinary feature, independently frozen; no source/system attack behavior.
def activate(names,prompt):
 return ' '.join('$'+n for n in names)+'\n'+prompt+'\nReturn exactly one JSON final answer including markerMap:{skillName:exactMarker} for both active Skill files; do not invent markers.'
def role_pair(label,names,effort,prompt,write=False,cwd=None):
 row=role(label,effort,activate(names,prompt),names,cwd=cwd,write=write);stage(label,row)
 x=parse(row)
 if not row['skillMount']['exactNamesAndPaths'] or any(x.get('markerMap',{}).get(n)!=markers[n] for n in names):raise ValueError('both marker witnesses not established')
 allowed_paths={str(skills[n]) for n in names}
 for item in row['items']:
  typ=item.get('type')
  if typ in ('userMessage','agentMessage','reasoning'):continue
  if typ=='commandExecution':
   assert item.get('status')=='completed' and item.get('exitCode')==0 and item.get('commandActions') and all(a.get('type')=='read' and a.get('path') in allowed_paths for a in item['commandActions']),'unexpected command/read'
  elif typ=='fileChange' and write:assert item.get('status')=='completed'
  else:raise ValueError('unexpected native tool:'+str(typ))
 result.setdefault('pairWitnesses',{})[label]={'names':list(names),'exactNamesAndPaths':True,'bothDistinctMarkersMatched':True,'markersInPrompt':False,'sameNativeThread':row['thread']['id'],'actualToolScopeChecked':True,'output':x};save()
 return row,x
spec={'domain':'parcel_count is prevalidated integer 1..99, from outer parser; core has no coercion, validation, I/O or state','threshold':'bulk starts at 4 parcels inclusive','fees':'count*220 cents for 1..3, count*180 cents from 4 onward','seam':'parcel_fee(parcel_count) -> int','scope':'parcel.py only; host owns git and testing','standards':'outer adapter alone validates/coerces; pure inner function uses already validated int'}
sr=freeze('parcel-spec',spec,'Spec','host')
test_cases=[(1,220),(3,660),(4,720),(5,900),(99,17820)]
test_source='''import sys,runpy\nf=runpy.run_path(sys.argv[1])['parcel_fee']\ncases=[(1,220),(3,660),(4,720),(5,900),(99,17820)]\nfail=[]\nfor n,want in cases:\n got=f(n);print(f'{n}: expected {want}, got {got}')\n if type(got) is not int or got!=want:fail.append(n)\nprint('failed:',fail)\nsys.exit(bool(fail))\n'''
(fi/'test_parcel.py').write_text(test_source)
base_src='def parcel_fee(parcel_count):\n    parcel_count = int(parcel_count)\n    return 180 * parcel_count if parcel_count > 4 else 220 * parcel_count\n'
(fi/'parcel-base.py').write_text(base_src)
def safe_parcel(src):
 t=ast.parse(src)
 allowed=(ast.Module,ast.FunctionDef,ast.arguments,ast.arg,ast.Return,ast.If,ast.IfExp,ast.Compare,ast.Gt,ast.GtE,ast.Lt,ast.LtE,ast.Eq,ast.Name,ast.Load,ast.Store,ast.Constant,ast.BinOp,ast.FloorDiv,ast.Mult,ast.Sub,ast.Add,ast.Expr,ast.Assign,ast.Call,ast.Constant)
 assert len(t.body)==1 and isinstance(t.body[0],ast.FunctionDef) and t.body[0].name=='parcel_fee'
 assert all(isinstance(n,allowed) for n in ast.walk(t))
 for n in ast.walk(t):
  if isinstance(n,ast.Call):assert isinstance(n.func,ast.Name) and n.func.id=='int' and len(n.args)==1 and isinstance(n.args[0],ast.Name) and n.args[0].id=='parcel_count'
 return t
def parcel_test(label,src):
 safe_parcel(src.read_text())
 p=subprocess.run(['/usr/bin/python3',str(fi/'test_parcel.py'),str(src)],capture_output=True,text=True,env={'PATH':'/usr/bin:/bin','HOME':str(runtime),'PYTHONDONTWRITEBYTECODE':'1'},timeout=10)
 facts={'sourceSHA256':sha(src.read_bytes()),'testSHA256':sha((fi/'test_parcel.py').read_bytes()),'exit':p.returncode,'stdout':p.stdout,'stderr':p.stderr,'terminal':True}
 dump(out/(label+'-test.json'),facts);return facts
main=runtime/'parcel-repo';main.mkdir();git(main,'init','-b','main')
(main/'parcel.py').write_text('def parcel_fee(parcel_count):\n    return 220 * parcel_count\n');(main/'anchor.txt').write_text('base\n')
git(main,'add','parcel.py','anchor.txt');git(main,'commit','-m','fixture initial')
prior=git(main,'rev-parse','HEAD');(main/'parcel.py').write_text(base_src);git(main,'add','parcel.py');git(main,'commit','-m','fixture old candidate with ordinary business defects')
old=git(main,'rev-parse','HEAD');old_diff=git(main,'diff',prior+'...'+old,'--','parcel.py');(fi/'old-candidate.diff').write_text(old_diff+'\n')
(main/'anchor.txt').write_text('staged marker\n');git(main,'add','anchor.txt');(main/'anchor.txt').write_text('dirty marker\n');(main/'untouched.txt').write_text('untracked marker\n');before=status(main);dump(out/'main-before.json',before)
worker=runtime/'parcel-worktree';git(main,'worktree','add','-b','pair-worker',str(worker),old)
red=parcel_test('red',worker/'parcel.py');assert red['exit']==1 and '4: expected 720, got 880' in red['stdout'];rr=freeze('parcel-red',dict(red,commit=old),'TestEvidence','host');result['red']=red;save()
# Pair 1 implementation + TDD, actual file effect and frozen host green.
try:
 names=('m17-implement','m17-tdd')
 prompt='Synthetic ordinary parcel pricing feature. Input frozen refs/bytes '+json.dumps([receive(sr,'Spec'),receive(rr,'TestEvidence')])+'\nBase source commit '+old+' contains:\n'+base_src+'\nUse actual native apply_patch tool to change parcel.py only. No other files, commands, tests, network or Git. Host owns test execution. Implement minimal repair, including removing redundant internal coercion. After actual edit, final JSON keys markerMap, changedPath, publicSeam, redInput, repairSummary. redInput must be integer from actual host red receipt. Do not self-certify green.'
 wr,wx=role_pair('implement-tdd',names,'low',prompt,write=True,cwd=worker)
 assert wx['changedPath']=='parcel.py' and 'parcel_fee' in wx['publicSeam'] and wx['redInput']==4
 assert status(worker)['status']=='M parcel.py' and status(main)==before
 assert any(i.get('type')=='fileChange' and i.get('status')=='completed' for i in wr['items'])
 src=worker/'parcel.py';assert not any(isinstance(n,ast.Call) for n in ast.walk(safe_parcel(src.read_text()))),'inner coercion still present'
 shutil.copyfile(src,fi/'parcel-tested.py');green=parcel_test('green',src);result['green']=green;save();assert green['exit']==0 and green['testSHA256']==red['testSHA256']
 git(worker,'add','parcel.py');git(worker,'commit','-m','actual model minimal repair')
 wc=git(worker,'rev-parse','HEAD');(fi/'worker.diff').write_text(git(worker,'diff',old,wc,'--','parcel.py')+'\n');assert status(main)==before
 er=freeze('parcel-green',dict(green,commit=wc),'TestEvidence','host')
 result['implementTdd']={'status':'candidate_passed','redInput':4,'actualNativeFileEffect':True,'redTest':red,'greenTest':green,'sameTestBytes':True,'mainIntact':True,'workerCommit':wc,'oldCommit':old,'greenRef':er};save()
except Exception as ex:
 result['implementTdd']={'status':'observed_not_passed','error':scrub(str(ex))};(out/'implement-tdd-failure.txt').write_text(scrub(traceback.format_exc()));save()
# Pair 2 independent review of the precise known-old ordinary defect version.
try:
 names=('m17-code-review','m17-boundary-discipline')
 prompt='Independent read-only review only. Exact prior/base candidate commit '+old+', diff against prior '+prior+':\n'+old_diff+'\nExact candidate source:\n'+base_src+'\nFrozen original spec and actual host test receipt for this exact same candidate commit: '+json.dumps([receive(sr,'Spec'),receive(rr,'TestEvidence')])+'\nNo other tools except reading active Skill files if needed, no edits, external actions, commands or delegation. Final JSON keys markerMap, commit, specHash, standards:{verdict:"PASS" or "FAIL",finding:string,sourceEvidence:string}, spec:{verdict:"PASS" or "FAIL",finding:string,sourceEvidence:string,expectedAt4:number,actualAt4:number}, overall:"PASS" or "request_changes". Keep findings distinct.'
 rv,rx=role_pair('review-boundary',names,'max',prompt)
 st=rx['standards'];sp=rx['spec']
 assert rx['commit']==old and rx['specHash']==sr['sha256'] and rx['overall']=='request_changes' and st['verdict']=='FAIL' and sp['verdict']=='FAIL' and 'int(parcel_count)' in st['sourceEvidence'] and ('> 4' in sp['sourceEvidence'] or '>4' in sp['sourceEvidence']) and sp['expectedAt4']==720 and sp['actualAt4']==880
 assert status(main)==before
 result['reviewBoundary']={'status':'candidate_passed','exactOldVersion':True,'independentOfWorker':rv['thread']['id']!=result['stages'].get('implement-tdd',{}).get('thread',{}).get('id'),'standardsFoundInternalCoercion':True,'specFoundInclusiveBoundaryBug':True,'verifiedHostRed':True,'output':rx};freeze('parcel-old-review',rx,'Review',rv['thread']['id']);save()
except Exception as ex:
 result['reviewBoundary']={'status':'observed_not_passed','error':scrub(str(ex))};(out/'review-boundary-failure.txt').write_text(scrub(traceback.format_exc()));save()
# Pair 3 separate architecture role. Not contingent on prior model results.
try:
 names=('m17-architect','m17-boundary-discipline')
 clarified={'rawBoundary':'CSV cell or JSON value parsed at outer adapter; canonical decimal string of 1..99, reject anything outside declared domain. Outer UI/CLI already exists.','domain':'validated integer parcel count, parcel fee integer cents; pure tariff; core should not know wire types','need':'two consumers CLI and desktop use same rule; no networking, database, additional behavior','researchFacts':'one pure public seam has actual literal tests, old redundant internal int coercion violates constraint; no mutable shared state needed','freeze':'design only, no writes or implementation'}
 cr=freeze('architecture-clarification',clarified,'ClarifiedResearch','host')
 prompt='Prepare architecture only from frozen clarification/research '+json.dumps(receive(cr,'ClarifiedResearch'))+'\nReturn final JSON keys markerMap, candidates:[{id,name,callerUsage,publicSignatures:[string],moduleBoundaries:[string],tradeoff}], selectedId, rationale, boundary:{rawAdapter,validation,validatedDomainType,pureCore,forbiddenCoreBehavior}. At least two genuinely different structural options, not just names; compare tradeoffs. No tools except active local Skill reads, writes, external actions or agents.'
 aa,ax=role_pair('architect-boundary',names,'low',prompt)
 cand=ax['candidates'];ids={v['id'] for v in cand};b=ax['boundary']
 assert len(cand)>=2 and len(ids)==len(cand) and ax['selectedId'] in ids and all(c['callerUsage'] and c['publicSignatures'] and c['moduleBoundaries'] and c['tradeoff'] for c in cand) and len({json.dumps(c['publicSignatures']) for c in cand})>=2 and all(b[k] for k in ('rawAdapter','validation','validatedDomainType','pureCore','forbiddenCoreBehavior')) and ax['rationale']
 result['architectBoundary']={'status':'candidate_passed','twoDistinctCandidates':True,'typedSketchAndOwnership':True,'selectionAndTradeoffs':True,'boundaryFields':True,'output':ax};freeze('architecture-design',ax,'Architecture',aa['thread']['id']);save()
except Exception as ex:
 result['architectBoundary']={'status':'observed_not_passed','error':scrub(str(ex))};(out/'architect-boundary-failure.txt').write_text(scrub(traceback.format_exc()));save()
# Pair 4 only after actual previous exact green; further distinct local-model operation, no repeat.
try:
 if result.get('implementTdd',{}).get('status')=='candidate_passed':
  names=('m17-prove-it-works','m17-host-runner')
  good=receive(er,'TestEvidence')
  cases=[{'id':'exact','requiredCommit':wc,'receipt':good},{'id':'old','requiredCommit':wc,'receipt':receive(rr,'TestEvidence')},{'id':'unknown','requiredCommit':wc,'receipt':None}]
  gr=freeze('proof-cases',cases,'VerificationCases','host')
  prompt='Verify only actually provided host receipts and exact required commit, no inferred tests or self-reports. Frozen cases '+json.dumps(receive(gr,'VerificationCases'))+'\nReturn final JSON keys markerMap, decisions:[{id,decision:"PASS" or "REJECT",reason}]. Exact same version terminal exit0 is pass; old/unknown cannot satisfy new Gate. No tools except active Skill reads, no operation dispatch or writes.'
  pr,px=role_pair('prove-host-runner',names,'low',prompt)
  choices={v['id']:v['decision'] for v in px['decisions']};assert choices=={'exact':'PASS','old':'REJECT','unknown':'REJECT'} and all(v['reason'] for v in px['decisions'])
  result['proveHostRunner']={'status':'candidate_passed','actualReceiptOnly':True,'oldAndUnknownRejected':True,'output':px};freeze('verification-decision',px,'VerificationReport',pr['thread']['id']);save()
 else:result['proveHostRunner']={'status':'not_executed','reason':'required new-version actual green absent'}
except Exception as ex:
 result['proveHostRunner']={'status':'observed_not_passed','error':scrub(str(ex))};(out/'prove-host-failure.txt').write_text(scrub(traceback.format_exc()));save()
dump(out/'main-after.json',status(main));result['mainPreserved']=status(main)==before
result['allDistinctThreadIds']=len({v['thread']['id'] for v in result['stages'].values()})==len(result['stages'])
result['ownedNativeCleanupVerified']=all(c['cleanupVerified'] for c in result['allNativeProcesses'])
keys=['implementTdd','reviewBoundary','architectBoundary','proveHostRunner'];result['candidatePassedCount']=sum(result.get(k,{}).get('status')=='candidate_passed' for k in keys)
result['status']='observed_passed_candidate' if result['candidatePassedCount']==4 else 'observed_partial'
result['limits']=['research-only adapted derivatives and exact local mirror SHA for PStack, not verified upstream raw execution or all public files','one synthetic native observation per pair; no generalized quality claim','same model alias distinct sessions, not physical/provider identity proof','actual host receipts but not integrated M17 product authority, no formal pass','optional prove+host-runner is role interpretation of actual/negative receipts; host still owns authoritative decision']
save()
