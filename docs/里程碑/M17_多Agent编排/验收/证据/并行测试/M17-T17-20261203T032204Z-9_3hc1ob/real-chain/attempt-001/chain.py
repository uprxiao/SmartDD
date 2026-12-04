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
result.update(schema='m17-r14-real-chain-v1',scope='authorized synthetic Skill composition and handoff; no production or daily data',stages={},hostGates={},formalPassed=0)
for k in ('continuation','roles'):result.pop(k,None)
skills={n:e/'skills'/n/'SKILL.md' for n in ('m17-clarify-primary','m17-domain-companion')}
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
 t=r['answer'].strip();t=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',t).strip();return json.loads(t)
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
try:
 pairnames=tuple(skills)
 pair=role('paired-clarify','low',' '.join('$'+n for n in pairnames)+'\n'+base,pairnames)
 stage('paired-clarify',pair);x=parse(pair)
 proof={'primaryMarkerMatches':x.get('primaryMarker')==markers[pairnames[0]],'companionMarkerMatches':x.get('companionMarker')==markers[pairnames[1]],'exactNamesAndPaths':pair['skillMount']['exactNamesAndPaths'],'markersInPrompt':False,'sameNativeThread':pair['thread']['id'],'qualityChecklist':check_quality(x),'interpretation':'distinct markers witness access to each adapted Skill file; not causal guarantee of quality'}
 result['composition']=proof;dump(ar/'paired-output.json',x);save()
 if not all(proof[k] for k in ('primaryMarkerMatches','companionMarkerMatches','exactNamesAndPaths')) or not semantic(x):raise ValueError('paired consumption/semantic checks not established; stop chain')
 d=freeze('domain',x['domain'],'Domain',pair['thread']['id']);q=freeze('decision',x['decision'],'Decision',pair['thread']['id'])
 result['frozenRefs']=[d,q];save()
 before=result['modelPromptsIssued'];neg={}
 for label,ref,expected in [('wrong-kind',d,'Decision'),('missing',dict(d,name='absent'),'Domain'),('wrong-hash',dict(d,sha256='0'*64),'Domain')]:
  try:receive(ref,expected);neg[label]=False
  except ValueError:neg[label]=True
 target=ar/'domain.json';original=target.read_bytes()
 try:
  target.write_bytes(original+b' ')
  try:receive(d,'Domain');neg['actual-byte-mutation']=False
  except ValueError:neg['actual-byte-mutation']=True
 finally:target.write_bytes(original)
 neg['dispatchCountUnchanged']=result['modelPromptsIssued']==before
 result['hostGates']['preSpec']=neg;save()
 if not all(neg.values()):raise ValueError('negative host handoff gate failed')
 sprompt='Synthetic software spec and ticket planning. No tools/files, no write, no execution. Input is exclusively validated host-frozen Domain/Decision artifacts: '+json.dumps([receive(d,'Domain'),receive(q,'Decision')],ensure_ascii=False)+'\nProject constraint: Python shipping_discount(order_total_cents) in discount.py only, host owns tests/commit, no I/O, no extra behavior. Output exactly JSON {spec:{thresholdCents:int,inclusive:bool,divisor:int,rounding:string,belowDiscountCents:int,inputDomain:string,scope:string,acceptance:[{inputCents:int,discountCents:int}]},ticketGraph:{tickets:[{id:string,dependsOn:[string],deliverable:string,acceptance:string}]}}. Use at least one implementation ticket and one independent review ticket depending on implementation. No self-approval.'
 specrole=role('spec-ticket','low',sprompt);stage('spec-ticket',specrole);s=parse(specrole)
 spec=s['spec'];tickets=s['ticketGraph']['tickets'];ids={t['id'] for t in tickets};dep={t['id']:set(t['dependsOn']) for t in tickets}
 assert len(ids)==len(tickets)>=2 and all(x<=ids for x in dep.values())
 avail=set()
 while len(avail)<len(ids):
  new={i for i in ids-avail if dep[i]<=avail};assert new,'cycle';avail|=new
 assert any(dep[i] for i in ids) and all(t.get('deliverable') and t.get('acceptance') for t in tickets)
 assert spec['thresholdCents']==3000 and spec['inclusive'] is True and spec['divisor']==8 and 'floor' in spec['rounding'].lower() and spec['belowDiscountCents']==0
 acc={i['inputCents']:i['discountCents'] for i in spec['acceptance']};assert all(acc.get(k)==v for k,v in [(0,0),(2999,0),(3000,375),(3001,375)]),acc
 sf=freeze('spec',spec,'Spec',specrole['thread']['id']);tf=freeze('ticket-graph',s['ticketGraph'],'TicketGraph',specrole['thread']['id'])
 result['frozenRefs'] += [sf,tf];result['hostGates']['specDag']={'acyclic':True,'uniqueIds':True,'exactBusinessCases':True,'separateArtifacts':True,'allRefsVerified':True};save()
 (fi/'test_discount.py').write_text('''import sys, runpy\nf=runpy.run_path(sys.argv[1])['shipping_discount']\ncases=[(0,0),(2999,0),(3000,375),(3001,375),(3007,375),(3008,376),(10000,1250)]\nfailed=[]\nfor c,v in cases:\n actual=f(c); print(f'{c}: expected {v}, got {actual}')\n if type(actual) is not int or actual!=v: failed.append(c)\nprint('failed:',failed)\nsys.exit(bool(failed))\n''')
 main=runtime/'repo';main.mkdir();git(main,'init','-b','main')
 base_src='def shipping_discount(order_total_cents):\n    return order_total_cents // 8 if order_total_cents > 3000 else 0\n'
 (main/'discount.py').write_text(base_src);(fi/'discount-base.py').write_text(base_src)
 (main/'anchor.txt').write_text('base\n');git(main,'add','discount.py','anchor.txt');git(main,'commit','-m','fixture base')
 bc=git(main,'rev-parse','HEAD')
 (main/'anchor.txt').write_text('staged\n');git(main,'add','anchor.txt');(main/'anchor.txt').write_text('dirty\n');(main/'main-untracked.txt').write_text('untracked fixture\n')
 main_before=status(main);dump(out/'main-before.json',main_before)
 worker=runtime/'worker-worktree';git(main,'worktree','add','-b','research-worker',str(worker),bc)
 red=host_test('host-red',worker/'discount.py');assert red['exit']==1 and '3000: expected 375, got 0' in red['stdout'];result['red']=red;save()
 wp='Synthetic pure Python repair in this dedicated worktree only. Exact frozen inputs: '+json.dumps([receive(sf,'Spec'),receive(tf,'TicketGraph')],ensure_ascii=False)+'\nBase commit '+bc+'. File discount.py currently contains:\n'+base_src+'\nUse the native apply_patch tool to make the minimal correct change to discount.py only. Do not write any other file, run commands or tests, touch Git, request approval, access network, or change user files. Host runs independent frozen tests. Reply briefly after edit, no self-review.'
 wr=role('worker','low',wp,cwd=worker,write=True);stage('worker',wr)
 workerafter=status(worker);dump(out/'worker-after.json',workerafter)
 result['workerObserved']={'onlyAllowedFileChanged':workerafter['status']=='M discount.py','originalMainIntact':status(main)==main_before,'nativeFileChangeCompleted':any(i.get('type')=='fileChange' and i.get('status')=='completed' for i in wr.get('items',[]))}
 save()
 if wr['status']!='completed' or not wr['process']['cleanupVerified'] or not all(result['workerObserved'].values()):raise ValueError('native worker exact edit not established; preserve and stop dependent path')
 shutil.copyfile(worker/'discount.py',fi/'discount-tested.py');green=host_test('host-green',worker/'discount.py');result['green']=green;save();assert green['exit']==0
 git(worker,'add','discount.py');git(worker,'commit','-m','repair exact inclusive discount')
 wc=git(worker,'rev-parse','HEAD');diff=git(worker,'diff',bc,wc,'--','discount.py');(fi/'worker-commit.diff').write_text(diff+'\n');assert status(main)==main_before
 dump(out/'main-after.json',status(main))
 er=freeze('test-evidence',{'commit':wc,'sourceSHA256':green['sourceSHA256'],'frozenTestSHA256':green['frozenTestSHA256'],'red':red,'green':green},'TestEvidence','host')
 result['frozenRefs'].append(er);save()
 rp='Independent read-only synthetic review. No tools, files, commands, network, delegation or writes. Review the exact committed source against host-verified prior spec/ticket/test-evidence bytes: '+json.dumps([receive(sf,'Spec'),receive(tf,'TicketGraph'),receive(er,'TestEvidence')],ensure_ascii=False)+'\nExact source:\n'+(worker/'discount.py').read_text()+'Commit: '+wc+'\nReturn exactly JSON {commit:string,specHash:string,verdict:"PASS" or "FAIL",boundaryReason:string,roundingReason:string}. Reject if requirement not satisfied. Do not rely on Worker self-approval.'
 assert wr['thread']['id'] not in rp
 rev=role('independent-review','max',rp);stage('independent-review',rev);rv=parse(rev)
 ok=rv['commit']==wc and rv['specHash']==sf['sha256'] and rv['verdict']=='PASS' and rv.get('boundaryReason') and rv.get('roundingReason') and rev['thread']['id']!=wr['thread']['id']
 result['review']={'exactCurrentCommitAndSpec':bool(ok),'independentNativeThread':rev['thread']['id']!=wr['thread']['id'],'sameConfiguredAlias':True,'workerEffortSubmitted':'low','reviewerEffortSubmitted':'max','providerEffectiveEffortVerified':False,'strictCrossModelVerified':False,'verdict':rv};save()
 assert ok
 rr=freeze('review',rv,'Review',rev['thread']['id']);result['frozenRefs'].append(rr);result['chainCompleted']=True;save()
except Exception as ex:
 result.update(status='observed_not_passed',reason=scrub(str(ex)));(out/'failure.txt').write_text(scrub(traceback.format_exc()));save()
try:
 if result.get('composition',{}).get('primaryMarkerMatches') and result.get('stages',{}).get('paired-clarify',{}).get('process',{}).get('cleanupVerified'):
  single=role('single-clarify','low','$'+list(skills)[0]+'\n'+base,[list(skills)[0]])
  stage('single-clarify',single);sx=parse(single);dump(ar/'single-output.json',sx)
  sq=check_quality(sx);pq=result['composition']['qualityChecklist'];result['matchedComparison']={'sameModel':True,'sameEffort':True,'sameRequirementSchemaFixture':True,'independentThread':single['thread']['id']!=pair['thread']['id'],'activationOnlyDifference':True,'singlePrimaryMarkerMatches':sx.get('primaryMarker')==markers[list(skills)[0]],'singleCompanionMarkerAbsent':sx.get('companionMarker') is None,'pairedChecklist':pq,'singleChecklist':sq,'pairedScore':sum(pq.values()),'singleScore':sum(sq.values()),'qualityClaim':'one matched observation only; no statistical or causal claim'};save()
except Exception as ex:
 result['matchedComparisonError']=scrub(str(ex));save()
if result.get('chainCompleted') and result.get('matchedComparison',{}).get('independentThread'):result['status']='observed_passed_candidate'
elif result.get('composition',{}).get('companionMarkerMatches'):result['status']='observed_partial'
result['ownedNativeCleanupVerified']=all(x.get('cleanupVerified') for x in result['allNativeProcesses'])
result['limits']=['research-only derivative Skill composition, marker evidence plus objective checklist; no raw upstream invocation','synthetic preprovided decisions, no live human response loop','same configured alias independent reviewer; no strict cross-model or provider attestation','native client usage not authoritative bill','candidate host handoff script, not production WorkflowRun integration or formal acceptance']
save()
