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
# Known completed architecture candidate had an ungrounded input/validation scope.
first=ar/'architecture-design.json'; clarification=ar/'architecture-clarification.json'; oldresult=json.loads((e/'attempt-001/result.json').read_text())
old=oldresult['stages']['architect-boundary'];assert old['status']=='completed' and old['terminalStatus']=='completed' and old['process']['cleanupVerified']
oldx=json.loads(first.read_text()); assert oldx['selectedId']=='functions' and 'parcelFee' in json.dumps(oldx)
oldref={'name':'architecture-design','kind':'Architecture','sha256':sha(first.read_bytes()),'bytes':first.stat().st_size,'producer':old['thread']['id']}
clarifref={'name':'architecture-clarification','kind':'ClarifiedResearch','sha256':sha(clarification.read_bytes()),'bytes':clarification.stat().st_size,'producer':'host'}
# Keep exact original clarification, explicit grounded seam (already true in actual frozen spec/source),
# and exact reviewed design findings. No changes to business requirement.
parcel=ar/'parcel-spec.json';parcelref={'name':'parcel-spec','kind':'Spec','sha256':sha(parcel.read_bytes()),'bytes':parcel.stat().st_size,'producer':'host'}
finding={'candidateRef':oldref,'severity':'request_changes','reason':'Structure/path checks passed, but both original candidates introduce parcelFee as a new caller input and validate it. Frozen requirement only supplies one already validated parcel_count and returns fee cents. The reviewed extra API parameter and validation are ungrounded; cannot authorize implementation.','evidence':'Original selected public calculateFee(count, parcelFee), and validateParcelFee(value:unknown), contradict established one existing public seam.','expected':'No new caller/domain fee/tariff config input and no separate fee input validation. The return concept FeeCents remains output. Ground both alternatives on the existing exact parcel_fee(parcel_count: ParcelCount)->FeeCents; count validation at outer boundary only. Domain alternatives may use module/facade structure but not add business inputs or change fixed fee rules.'}
fr=freeze('architecture-review-finding',finding,'ReviewFinding','host')
# Projection explicitly binds original exact SHA but omits prior marker-map evidence, which is not business input.
original=checked(oldref,'Architecture'); projection={'sourceRef':oldref,'data':{k:v for k,v in original.items() if k!='markerMap'}}
projected=freeze('architecture-review-projection',projection,'ArchitectureReviewProjection','host')
assert all(m not in json.dumps(projection) for m in markers.values())
assert sha(first.read_bytes())==oldref['sha256']
result.update(reworkOf=oldref,originalThread=old['thread']['id'],originalNativeCompleted=True,originalStructuralChecksPreserved=True,hostBusinessReview='request_changes',reworkPromptCount=0,priorPreflightBlockedBeforeModel=True,projectionRef=projected)
save()
try:
 names=('m17-architect','m17-boundary-discipline')
 prompt='Bounded independent architecture rework after actual host review. Inputs are exact prior frozen clarification, existing exact pure pricing seam/spec, previous candidate and host review finding: '+json.dumps([receive(clarifref,'ClarifiedResearch'),receive(parcelref,'Spec'),receive(projected,'ArchitectureReviewProjection'),receive(fr,'ReviewFinding')])+'\nRevise only the design: keep exactly one validated parcel count as sole pricing input, fixed tariff already in spec, no new fee/tariff parameter/config validation; compare two genuinely structurally distinct alternatives with existing functionality intact. Preserve external input parsing at adapter, no duplicate inner validation. Final JSON keys markerMap, candidates:[{id,name,callerUsage,publicSignatures:[string],moduleBoundaries:[string],tradeoff,pricingInputs:[string],validationInputs:[string],feeConfigAdded:bool}], selectedId,rationale,boundary:{rawAdapter,validation,validatedDomainType,pureCore,forbiddenCoreBehavior,pricingInputs:[string],validationInputs:[string],feeConfigAdded:bool}, addressedFinding:string. No tools except active Skill reads; no writing/implementation/external operations.'
 row,ax=role_pair('architect-boundary-rework',names,'low',prompt);result['reworkPromptCount']=result['modelPromptsIssued'];save()
 cand=ax['candidates'];ids={d['id'] for d in cand};b=ax['boundary']
 shape_ok=len(cand)>=2 and len(ids)==len(cand) and ax['selectedId'] in ids and all(c['callerUsage'] and c['publicSignatures'] and c['moduleBoundaries'] and c['tradeoff'] for c in cand) and len({json.dumps(c['publicSignatures']) for c in cand})>=2
 semantics_ok=all(c['pricingInputs']==['parcel_count'] and c['validationInputs']==['raw_parcel_count'] and c['feeConfigAdded'] is False for c in [*cand,b])
 # Refuse ungrounded addition even if explicit flags claim no new config. Human-readable signatures and
 # boundary text parsed for extra fee-input names; review actual artifact separately as well.
 sigs=[s for c in cand for s in c['publicSignatures']]
 forbidden=['validateparcelfee','validatefee','parcelfee:','parcelfee,','feeconfig:','tariffconfig:','parcel_fee:','parcel_fee,']
 lower='\n'.join(sigs).lower().replace(' ','')
 static_no_fee_inputs=not any(x in lower for x in forbidden)
 all_boundary=all(b[k] for k in ('rawAdapter','validation','validatedDomainType','pureCore','forbiddenCoreBehavior')) and ax.get('addressedFinding') and ax.get('rationale')
 independent=row['thread']['id']!=old['thread']['id']
 result['reworkChecks']={'twoDistinctStructuredCandidates':bool(shape_ok),'declaredSoleCountPricingAndRawCountValidation':bool(semantics_ok),'signatureScanNoUngroundedFeeInput':bool(static_no_fee_inputs),'completeBoundaryAndFinding':bool(all_boundary),'freshIndependentThread':independent,'samePairMarkerWitness':True}
 rf=freeze('architecture-design-reworked',ax,'Architecture',row['thread']['id']);result['reworkedRef']=rf;result['reworkedOutput']=ax;save()
 assert all(result['reworkChecks'].values()),result['reworkChecks']
 result['status']='observed_passed_candidate'
except Exception as ex:
 result['status']='observed_not_passed';result['error']=scrub(str(ex));(out/'failure.txt').write_text(scrub(traceback.format_exc()))
result['reworkPromptCount']=result['modelPromptsIssued'];result['ownedNativeCleanupVerified']=all(c['cleanupVerified'] for c in result['allNativeProcesses']);result['limits']=['one bounded rework of a known completed candidate, no unknown retry','structure and grounded known seam/validation; no production integration','research-only derivative pair, not upstream raw execution or formal acceptance'];save()
