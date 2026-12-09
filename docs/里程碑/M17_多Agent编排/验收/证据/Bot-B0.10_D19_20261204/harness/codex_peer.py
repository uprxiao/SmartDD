#!/usr/bin/env python3
'''Actual isolated Codex native app-server adapter. Only synthetic ordinary local work; selected read-only evidence, no external tools, no retries of unknown turns.'''
import json,os,sys,subprocess,time,selectors,hashlib,base64,re,shutil,secrets,signal
from datetime import datetime,timezone
from pathlib import Path
ROOT=Path(os.environ['WY_D19_ROOT']).resolve(); E=ROOT/'evidence'; RT=ROOT/'runtime'; REPO=Path('/Users/liubu/hx/4.uprxiao/SmartDD'); D15=REPO/'docs/里程碑/M17_多Agent编排/验收/证据/Bot-B0.9_D15_20261204/root'
NATIVE=Path('/Users/liubu/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex'); HELPER=REPO/'out/native/willyou-process-identity'
MODEL='gpt-6.1-sol'; PROVIDER='m17_research'; URL='https://rjmodel.rjupc.com/v1'; KEY=os.environ.get('RJMODEL_API_KEY',''); EFFORT='high'
PRIOR=REPO/'docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T19-20261203T070533Z-c5e497/flow-native/source/prior-configured-route.json'
assert any(URL in s and 'env_key="OPENAI_API_KEY"' in s for s in json.loads(PRIOR.read_text())['command'])
CAT={x['method']:x for x in json.loads((D15/'catalog.json').read_text())['packages']}
SECRETS=[v for n in ['RJMODEL_API_KEY','DEEPSEEK_API_KEY','GEMINI_API_KEY','ANTHROPIC_API_KEY','OPENAI_API_KEY'] if (v:=os.environ.get(n))]

def utc():return datetime.now(timezone.utc).isoformat()
def sha(b):return hashlib.sha256(b).hexdigest()
def scrub(x):
 if isinstance(x,str):
  for v in SECRETS:
   for w in (v,base64.b64encode(v.encode()).decode()):x=x.replace(w,'[REDACTED]')
  return x
 if isinstance(x,list):return [scrub(y) for y in x]
 if isinstance(x,dict):return {k:('[REDACTED]' if k.lower() in ('authorization','apikey','api_key','access_token','refresh_token','password','secret','token','auth_token') else scrub(v)) for k,v in x.items()}
 return x

def dump(p,obj):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(scrub(obj),ensure_ascii=False,indent=2)+'\n')
def log(s):print(utc(),s,flush=True)
def identity(args):
 try:return json.loads(subprocess.check_output([str(HELPER),*args],timeout=3,stderr=subprocess.DEVNULL))
 except Exception:return None

def obj_answer(text):
 s=text.strip();s=re.sub(r'^```(?:json)?\s*|\s*```$','',s).strip()
 try:
  j=json.loads(s);return j if isinstance(j,dict) else None
 except Exception:return None

class Peer:
 def __init__(self,label):
  assert KEY and NATIVE.is_file() and HELPER.is_file();self.label=label;self.root=RT/label;self.root.mkdir();self.home=self.root/'home';self.cwd=self.root/'project';self.cwd.mkdir();self.out=E/'native'/label;self.out.mkdir(parents=True)
  for name in ('codex','tmp','config','cache','data'): (self.home/name).mkdir(parents=True)
  env={'PATH':'/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(self.home),'CODEX_HOME':str(self.home/'codex'),'TMPDIR':str(self.home/'tmp')+'/','XDG_CONFIG_HOME':str(self.home/'config'),'XDG_CACHE_HOME':str(self.home/'cache'),'XDG_DATA_HOME':str(self.home/'data'),'LANG':'en_US.UTF-8','OPENAI_API_KEY':KEY,'DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null'}
  argv=[str(NATIVE),'app-server','-c',f'model_provider="{PROVIDER}"','-c',f'model_providers.{PROVIDER}={{name="M17 research",base_url="{URL}",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}}','-c',f'model="{MODEL}"','-c',f'model_reasoning_effort="{EFFORT}"','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','analytics.enabled=false']
  self.stderr_path=self.root/'stderr.private';self.stderr=self.stderr_path.open('wb');self.p=subprocess.Popen(argv,cwd=self.cwd,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=self.stderr,start_new_session=True)
  self.birth=identity([str(self.p.pid)]);self.group=identity(['--owned-process-group',str(self.p.pid),self.birth.get('startedAt','')]) if self.birth and self.birth.get('state')=='running' else None
  self.sel=selectors.DefaultSelector();self.sel.register(self.p.stdout,selectors.EVENT_READ);self.seq=0;self.buffer=b'';self.rows=[];self.trace=(self.out/'rpc-redacted.ndjson').open('w',encoding='utf8');self.closed=False;self.thread=None;self.total={};self.packages={};self.catalog=[]
  dump(self.out/'launch.json',{'argv':argv,'cwd':str(self.cwd),'envNames':sorted(env),'birth':self.birth,'groupAtLaunch':self.group,'pid':self.p.pid,'credentialNeverWritten':True})
  if not self.group or self.group.get('state')!='running' or not any(x['pid']==self.p.pid and x['startedAt']==self.birth['startedAt'] for x in self.group['processes']):self.close();raise RuntimeError('owned group could not be verified')
 def record(self,d,m):
  s=scrub(m)
  if isinstance(s,dict) and 'reasoning' in str(s.get('method','')).lower() and isinstance(s.get('params'),dict):s['params']={k:({'sha256':sha(str(v).encode()),'length':len(str(v))} if k in ('delta','text','summary') else v) for k,v in s['params'].items()}
  # Omit potential model-reasoning item bodies, preserve category and hash for non-final evidence.
  if isinstance(s,dict) and isinstance(s.get('params'),dict):
   i=s['params'].get('item')
   if isinstance(i,dict) and i.get('type')=='reasoning':s['params']['item']={k:v for k,v in i.items() if k in ('id','type')};s['params']['item']['omittedSHA256']=sha(json.dumps(i).encode())
  self.rows.append((d,s));self.trace.write(json.dumps({'direction':d,'utc':utc(),'message':s},ensure_ascii=False)+'\n');self.trace.flush()
 def send(self,m):
  assert m.get('method') in ('initialize','initialized','model/list','skills/extraRoots/set','skills/list','thread/start','thread/read','turn/start') or 'error' in m
  self.record('out',m);self.p.stdin.write((json.dumps(m,ensure_ascii=False)+'\n').encode());self.p.stdin.flush()
 def receive(self,end):
  while time.monotonic()<end:
   if b'\n' not in self.buffer:
    if not self.sel.select(max(0,end-time.monotonic())):return None
    b=os.read(self.p.stdout.fileno(),65536)
    if not b:return None
    self.buffer+=b;continue
   line,self.buffer=self.buffer.split(b'\n',1)
   if not line.strip():continue
   try:m=json.loads(line)
   except ValueError:self.record('invalid',{'sha256':sha(line),'bytes':len(line)});continue
   self.record('in',m)
   if 'method' in m and 'id' in m:self.send({'jsonrpc':'2.0','id':m['id'],'error':{'code':-32601,'message':'D15 research rejects external client actions'}})
   return m
  return None
 def call(self,method,params,timeout=25):
  self.seq+=1;rid=self.seq
  try:self.send({'jsonrpc':'2.0','id':rid,'method':method,'params':params})
  except Exception:return {'transportError':'request write failed, do not infer acceptance'}
  end=time.monotonic()+timeout
  while time.monotonic()<end:
   m=self.receive(end)
   if m is None:break
   if m.get('id')==rid and ('result' in m or 'error' in m):return m
  return {'transportError':'no response within bound'}
 def wait(self,pred,timeout):
  for d,m in self.rows:
   if d=='in' and pred(m):return m
  end=time.monotonic()+timeout
  while time.monotonic()<end:
   m=self.receive(end)
   if m is None:break
   if pred(m):return m
  return None
 def require(self,m):
  if 'result' not in m:raise RuntimeError('native preflight failed: '+str(scrub(m)))
  return m['result']
 def start(self,methods):
  self.require(self.call('initialize',{'clientInfo':{'name':'d19-stock-experiment','version':'1'},'capabilities':{'experimentalApi':True}}));self.send({'jsonrpc':'2.0','method':'initialized','params':{}})
  models=self.require(self.call('model/list',{'limit':100,'includeHidden':False}));matches=[d for d in models.get('data',[]) if d.get('id')==MODEL or d.get('model')==MODEL];levels=[x.get('reasoningEffort') for d in matches for x in d.get('supportedReasoningEfforts',[]) if isinstance(x,dict)]
  if len(matches)!=1 or EFFORT not in levels:raise RuntimeError('pinned model or effort unavailable; no fallback')
  for name in methods:
   assert name in CAT;src=D15/CAT[name]['path'];dest=self.root/'packs'/CAT[name]['nativeName'];shutil.copytree(src,dest)
   actual={p.name:sha(p.read_bytes()) for p in dest.iterdir() if p.is_file()};assert actual==CAT[name]['files'];self.packages[name]={'path':dest,'marker':CAT[name]['supportMarker'],'packageDigest':CAT[name]['packageDigest'],'files':actual}
  self.require(self.call('skills/extraRoots/set',{'extraRoots':[str(p['path']) for p in self.packages.values()]}));self.check_catalog()
  r=self.require(self.call('thread/start',{'cwd':str(self.cwd),'model':MODEL,'approvalPolicy':'never','sandbox':'read-only','approvalsReviewer':'user'},30));self.thread=r['thread']['id'];assert r.get('model')==MODEL and r.get('modelProvider')==PROVIDER and r.get('approvalPolicy')=='never' and r.get('sandbox',{}).get('type')=='readOnly' and not r.get('sandbox',{}).get('networkAccess') and not r['thread'].get('turns')
  self.check_catalog();dump(self.out/'preflight.json',{'modelCatalogExact':matches,'levels':levels,'thread':self.thread,'threadMeta':{k:r.get(k) for k in ('model','modelProvider','reasoningEffort','approvalPolicy','sandbox')},'selectedMethods':{k:{**v,'path':str(v['path'])} for k,v in self.packages.items()},'actualEnabledD15':self.catalog})
 def check_catalog(self):
  r=self.require(self.call('skills/list',{'cwds':[str(self.cwd)]}));rows=[s for d in r.get('data',[]) for s in d.get('skills',[]) if s.get('name','').startswith('d15-') and s.get('enabled',True)];want={CAT[n]['nativeName']:str(p['path']/'SKILL.md') for n,p in self.packages.items()};assert len(rows)==len(want) and all(want.get(s['name'])==s['path'] for s in rows),(rows,want);self.catalog=rows
 def turn(self,name,body,read_methods=None,receipt_required=True,timeout=100,extra_reads=()):
  assert self.thread and all(n in self.packages for n in (read_methods if read_methods is not None else self.packages));selected=list(self.packages if read_methods is None else read_methods)
  self.check_catalog();reads=[]
  for n in selected:
   p=self.packages[n]['path']
   for f in ('SKILL.md','CHECKS.md'):
    path=p/f;assert sha(path.read_bytes())==self.packages[n]['files'][f];reads.append(path)
  for p in extra_reads:
   p=Path(p);assert p.is_file() and p.is_relative_to(self.cwd);reads.append(p)
  declared=([str(p) for p in reads]);prefix=('Exact approved read-only fixture files (please read these via cat, group paths into one or more simple cat invocations; no other tools):\n'+'\n'.join(declared)+'\n') if reads else 'No extra Skill is mounted or requested for this turn. Do not call tools.\n'
  prompt=prefix+body+'\nReturn one JSON object only. Do not invent actual execution, approvals or external work. No file edits, network or extra agents. If method_evidence is requested, list support receipts only from the actually read approved method CHECKS.md files; [] when no methods read.'
  assert all(self.packages[n]['marker'] not in prompt for n in selected)
  named=self.out/name;named.mkdir();(named/'prompt.txt').write_text(scrub(prompt));op=name+'-'+secrets.token_hex(5);t0=time.monotonic();result={'name':name,'operationId':op,'threadId':self.thread,'modelRequested':MODEL,'providerReportedAtStart':PROVIDER,'effort':EFFORT,'issuedAt':utc(),'promptSHA256':sha(prompt.encode()),'promptUTF8Bytes':len(prompt.encode()),'requestedMethods':selected,'approvedFiles':[{'path':str(p),'sha256':sha(p.read_bytes())} for p in reads],'terminal':'unknown','noRetry':True}
  dump(named/'issued.json',result);log('submit '+self.label+'/'+name+' methods='+str(selected));start=self.call('turn/start',{'threadId':self.thread,'cwd':str(self.cwd),'input':[{'type':'text','text':prompt,'text_elements':[]}],'clientUserMessageId':op,'approvalPolicy':'never','approvalsReviewer':'user','sandboxPolicy':{'type':'readOnly','networkAccess':False},'model':MODEL,'effort':EFFORT},30);tid=start.get('result',{}).get('turn',{}).get('id');result['turnId']=tid
  if not tid:
   result['startReceipt']=start;result['elapsedSeconds']=round(time.monotonic()-t0,3);result['terminal']='rejected' if 'error' in start else 'unknown';dump(named/'result.json',result);log(name+' no turn id '+result['terminal']);return result
  done=self.wait(lambda x:x.get('method')=='turn/completed' and x.get('params',{}).get('threadId')==self.thread and x.get('params',{}).get('turn',{}).get('id')==tid,timeout)
  rows=[r for d,r in self.rows if d=='in']
  active=[x for x in rows if x.get('params',{}).get('threadId')==self.thread and x.get('params',{}).get('turnId')==tid]
  items=[r['params']['item'] for r in active if r.get('method')=='item/completed' and isinstance(r.get('params',{}).get('item'),dict)];cmds=[r for r in items if r.get('type')=='commandExecution'];final=[r for r in items if r.get('type')=='agentMessage' and r.get('phase')=='final_answer'];fallback=[r for r in items if r.get('type')=='agentMessage']
  if not final and done:
   final=[r for r in done.get('params',{}).get('turn',{}).get('items',[]) if r.get('type')=='agentMessage' and r.get('phase')=='final_answer']
  if not final and len(fallback)==1:final=fallback
  text=final[-1].get('text','') if final else '';structured=obj_answer(text)
  usage=[r.get('params',{}).get('tokenUsage',{}) for r in active if r.get('method')=='thread/tokenUsage/updated'];last=usage[-1] if usage else {};total=last.get('total',{});delta={k:v-self.total.get(k,0) for k,v in total.items() if isinstance(v,int) and v>=self.total.get(k,0)};self.total=total if total else self.total
  marker_set=set(structured.get('method_evidence',[])) if isinstance(structured,dict) and isinstance(structured.get('method_evidence',[]),list) and all(isinstance(x,str) for x in structured.get('method_evidence',[])) else set();expected={self.packages[n]['marker'] for n in selected}
  # Match actual completed cat command paths and observed support marker, no tools beyond exact declared reads.
  declared_set={str(p) for p in reads};seen_paths=set();unexpected=[]
  for c in cmds:
   command=str(c.get('command',''));reported_output=str(c.get('aggregatedOutput',''));matched={p for p in declared_set if p in command};
   if c.get('exitCode')==0 and matched and 'cat' in command:seen_paths|=matched
   else:unexpected.append({'command':command,'exitCode':c.get('exitCode')})
  # Check method and support file material via actual tool output (not merely catalogue/marker in text).
  actual_read={n:all(str(self.packages[n]['path']/f) in seen_paths for f in ('SKILL.md','CHECKS.md')) and any(self.packages[n]['marker'] in str(c.get('aggregatedOutput','')) for c in cmds) for n in selected}
  unexpected_items=[r.get('type') for r in items if r.get('type') not in ('agentMessage','reasoning','commandExecution','userMessage','plan','contextCompaction')]
  st=done.get('params',{}).get('turn',{}).get('status') if done else None;result.update(terminal=st or 'unknown',terminalReceipt=done,elapsedSeconds=round(time.monotonic()-t0,3),finalText=text,finalTextSHA256=sha(text.encode()),structuredOutput=structured,actualMethodsRead=actual_read,returnedMethodsMatch=(marker_set==expected if receipt_required else None),allApprovedFilesObserved=(seen_paths==declared_set),unexpectedCommands=unexpected,unexpectedToolItems=unexpected_items,commandReceipts=cmds,usageReported=last,turnTokenDelta=delta,qualityEligible=(st=='completed' and structured is not None),strictMethodConsumption=(all(actual_read.values()) and seen_paths==declared_set and not unexpected and not unexpected_items and (marker_set==expected if receipt_required else True)))
  dump(named/'result.json',result);log('done '+self.label+'/'+name+' '+str(result['terminal'])+' strict='+str(result['strictMethodConsumption'])+' tokens='+str(delta.get('totalTokens'))+' elapsed='+str(result['elapsedSeconds']));return result
 def close(self):
  if self.closed:return
  self.closed=True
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
  self.sel.close();self.p.stdout.close();self.stderr.close();self.trace.close();(self.out/'stderr-redacted.txt').write_text(scrub(self.stderr_path.read_text(errors='replace')));self.stderr_path.unlink(missing_ok=True)
  group=identity(['--owned-process-group',str(self.p.pid),self.birth['startedAt']]) if self.birth and self.birth.get('state')=='running' else None
  dump(self.out/'cleanup.json',{'pid':self.p.pid,'exit':self.p.returncode,'birth':self.birth,'groupAfter':group,'cleanupVerified':self.p.returncode is not None and group is not None and group.get('state')=='stopped' and not group.get('processes')})

def one(label,methods,body,read_methods=None,receipt_required=True,timeout=100,extra_fixture=None):
 peer=None
 try:
  peer=Peer(label);peer.start(methods);extra=[]
  if extra_fixture:
   for filename,content in extra_fixture.items():
    assert re.fullmatch(r'[A-Za-z0-9_.-]+',filename);p=peer.cwd/filename;p.write_text(content);extra.append(p)
  return peer.turn('turn1',body,read_methods,receipt_required,timeout,tuple(extra))
 except Exception as e:
  d={'label':label,'terminal':'preflight-blocked-or-unknown','error':str(e),'noRetry':True};dump(E/'native'/label/'failure.json',d);log('blocked '+label+' '+str(e));return d
 finally:
  if peer:peer.close()
