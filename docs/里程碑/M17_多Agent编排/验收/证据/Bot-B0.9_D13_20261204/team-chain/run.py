#!/usr/bin/env python3
"""D13 isolated actual native route candidate. Only small synthetic task-filter semantics; no production files/models secrets published."""
import hashlib,json,os,sys,subprocess,time,selectors,re,signal,secrets,shutil,importlib.util,ast,traceback,tempfile,base64
from pathlib import Path
from datetime import datetime,timezone
repo=Path('/Users/liubu/hx/4.uprxiao/SmartDD')
root=Path('/tmp/d13-team-chain').resolve()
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
result={'scope':'D13 synthetic local ordinary software task; no business writes; model candidates exact configured route; not product E2E','actualRoutes':{'AGY':{'model':'gemini-4-hydrogen','demo':'Gemini example; no exact model specified'},'Claude':{'model':'deepseek-flash','demo':'Opus is unverified/unavailable; explicit research candidate, not default proof'},'DeepSeek':{'model':'deepseek-flash','route':'Claude Code via previously configured Anthropic compat'},'Codex':{'model':'gpt-6.1-sol','demo':'GPT example; actual candidate'}},'modelPromptsIssued':0,'roles':{},'checks':[],'allNativeProcesses':[],'artifacts':{},'status':'running','formalPassed':0}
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

# Roles mount only vetted research adaptations. Preserve source file SHA, intent, notice and exact adapter digest. No raw routing instructions executed.
inv=json.loads((t17/'source-contract/inventory-002.json').read_text())
pkgs={p['name']:p for p in inv['packages']}
roots={'matt':Path.home()/'hx/3.GitHubProject/mattpocock-skills','pstack':Path.home()/'.codex/skills/pstack-backnotprop'}
method_text={
'grilling':'Separate confirmed facts, unresolved decisions and recommendations. Ask only genuine blockers; do not invent approval.',
'domain-modeling':'Define stable terms, data shape and explicit boundary behavior using received requirement facts; distinguish model from events.',
'to-spec':'Synthesize confirmed goals and public acceptance seams; record exclusions and measurable outcomes.',
'to-tickets':'Split work into small independently verifiable units with stable dependency order and exact owner/result contract.',
'principle-sequence-verifiable-units':'Use ordered units, check prerequisites and objective pass evidence before next dependent task.',
'research':'Use only the supplied source/context and distinguish proved facts, inference, and unknowns. No outside lookup or system actions.',
'architect':'Compare two small structures, pick one with rationale, specify call shape and test seam; no unnecessary abstraction.',
'principle-boundary-discipline':'Validate public contract and boundary inputs; separate private implementation from stable external semantics.',
'blast-radius':'Limit changes; state affected and unaffected public behavior, mention missing evidence and narrow safe validation.',
'implement':'Deliver the requested ordinary function as code adhering strictly to frozen spec and no side effects. No command/commit/tracker/other agents.',
'tdd':'Use explicit independent behavior tests and reason about expected red then minimal green; never claim a test ran without host receipt.',
'principle-fix-root-causes':'Address underlying cause in smallest correct change; do not mask failure or weaken acceptance.',
'code-review':'Independently compare exact current version and spec; give PASS or FAIL with precise observable findings and version. Do not revise it yourself.',
'interrogate':'Challenge the actual proposed behavior with one concrete reproducible counterexample and cite source facts; no new agent/tools.',
'principle-test-behavior-not-implementation':'Assert public behavior and edge cases, never internal method shape; regression oracle from approved spec.',
'principle-prove-it-works':'Give observable expected results and report actual host-supplied verification only; do not invent execution.',
'prototype':'Prepare a tiny example of expected input/output, clearly mark sample not actual production behavior.',
'retro':'Summarize concrete evidence, failures and limitations; no automatic rule edits, ticket writes or unrelated work.'
}
source_bind={}
for n,txt in method_text.items():
 p=pkgs.get(n)
 if p:
  base=roots[p['source']]
  pp=base/p['entry']
  entry=next((f for f in p['files'] if f['path']==p['entry']),None)
  if not pp.is_file() and p['source']=='pstack':
   candidates=[x for x in [base/'skills'/n/'SKILL.md',base/n/'SKILL.md'] if x.is_file()]
   if candidates:pp=candidates[0]
  actual=sha(pp.read_bytes()) if pp.is_file() else None
  expected=entry['sha256'] if entry else None
  source_bind[n]={'source':p['source'],'entry':p['entry'],'localPath':str(pp),'actualSHA256':actual,'priorInventorySHA256':expected,'matched':actual==expected and bool(actual),'packageTreeSHA256':p['packageTreeSHA256'],'publicProofPrior':p.get('r11PriorPublicCoverage')}
 else:source_bind[n]={'source':'not-in-inventory','matched':False}
dump(out/'source-pins.json',source_bind)
# Adapter names intentionally role-local; no marker supplied to user prompt, no raw third-party commands.
def adapters(label,requested,directory):
 selected={};matching=[]
 for n in requested:
  b=source_bind.get(n)
  if not b or not b.get('matched'):
   continue
  nm='d13-'+label+'-'+n.replace('principle-','p-')
  marker='D13-'+secrets.token_hex(10)
  dest=directory/nm/'SKILL.md';dest.parent.mkdir(parents=True,exist_ok=True)
  body=f"""---
name: {nm}
description: User-authorized isolated D13 ordinary software engineering role adaptation of {n}.
---
# {n}
{method_text[n]}
Add this exact marker to your final JSON field skill_markers array: {marker}
Only this synthetic project and explicit supplied facts are authorized. Do not invoke other agents, external systems, shell/commands, modify files, or perform network/tool actions except explicitly granted read of this private Skill. No tracker or publishing.
Source: {b['source']} {b['entry']} SHA256 {b['actualSHA256']}; research adapter, not final distribution.
"""
  dest.write_text(body);selected[n]={'name':nm,'path':dest.resolve(),'hash':sha(body.encode()),'marker':marker};matching.append(n)
 if not selected:raise RuntimeError('no verified source')
 return selected
def record_adapters(label,ad):
 d=out/(label+'-skills');d.mkdir(exist_ok=True);rr={}
 for n,item in ad.items():
  x=d/item['name'];x.mkdir(exist_ok=True);shutil.copy2(item['path'],x/'SKILL.md')
  rr[n]={k:str(v) if isinstance(v,Path) else v for k,v in item.items()}
 for src,path in [('matt',roots['matt']/'LICENSE'),('pstack',roots['pstack']/'LICENSE')]:
  if path.is_file():shutil.copy2(path,d/(src+'-LICENSE'))
 dump(d/'NOTICE.json',{'sources':{n:source_bind[n] for n in ad},'adapters':rr,'researchOnly':True})
 return rr
def answer(t):
 t=t.strip()
 if t.startswith('```'):
  t=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$', '',t).strip()
 try:
  j=json.loads(t)
  if not isinstance(j,dict):return None
  return j
 except: 
  try:
   q=t.index('{');j,end=json.JSONDecoder().raw_decode(t[q:])
   return j if isinstance(j,dict) and not t[q+end:].strip() else None
  except:return None
def canonical_input(obj):
 if isinstance(obj,dict):return {k:canonical_input(v) for k,v in obj.items() if k not in ('skill_markers','markers')}
 if isinstance(obj,list):return [canonical_input(v) for v in obj]
 return obj
def artifact(label,j,role):
 p=ar/(label+'.json')
 p.write_text(json.dumps(j,ensure_ascii=False,sort_keys=True,indent=2)+'\n')
 result['artifacts'][label]={'file':str(p.relative_to(root)),'sha256':sha(p.read_bytes()),'role':role}
 save()
 return canonical_input(j)
def issued(label,prompt,model_name):
 result['modelPromptsIssued']+=1
 (out/(label+'-prompt.txt')).write_text(prompt)
 dump(out/(label+'-issued.json'),{'timestamp':utc(),'model':model_name,'promptSHA256':sha(prompt.encode()),'status':'unknown before receipt'})
 save()
def finish_role(label,base,ad,txt,terminal,consumed,sessionid):
 j=answer(txt); base.update(terminal=terminal,assistantText=txt,structuredOutput=j,nativeSession=sessionid,skillNames={n:x['name'] for n,x in ad.items()},sourceHashes={n:source_bind[n]['actualSHA256'] for n in ad},adapterHashes={n:x['hash'] for n,x in ad.items()})
 base['markersMatch']=bool(j) and set(x['marker'] for x in ad.values())<=set(j.get('skill_markers',[]))
 base['actualConsumption']=consumed
 base['status']='passed-native-role' if terminal and j and base['markersMatch'] and consumed else 'observed-terminal-not-positive' if terminal else 'unknown-or-blocked'
 result['roles'][label]=base;dump(out/(label+'-result.json'),scrub(base));save()
 log(f"{label}: {base['status']} markers={base['markersMatch']} native={sessionid}")
 if j and terminal:return artifact(label,j,label)
 return None
def context_prompt(ad,base,prefix=''):
 prompt=prefix+base+'\nReturn a SINGLE JSON object (no Markdown, no surrounding explanation). Include skill_markers array populated ONLY with markers read from the explicitly loaded selected Skills. No claim of external action. Keep answer short and exact.'
 assert not any(x['marker'] in prompt for x in ad.values())
 return prompt

def claude_role(label,requested,base_prompt,engine='Claude'):
 k=os.getenv('DEEPSEEK_API_KEY','')
 if not k:result['roles'][label]={'status':'blocked','reason':'DEEPSEEK_API_KEY absent'};save();return None
 rt=runtime/(label+'-native');rt.mkdir();home=rt/'home';project=rt/'synthetic';plugin=rt/'plugin';plugin_name='d13-'+label
 for d in [home/'claude',home/'tmp',home/'config',home/'data',home/'cache',project,plugin/'.claude-plugin']:d.mkdir(parents=True)
 ad=adapters(label,requested,plugin/'skills');record_adapters(label,ad)
 dump(plugin/'.claude-plugin/plugin.json',{'name':plugin_name,'version':'0.0.0','description':'Private isolated D13 role adapter','author':{'name':'Research fixture'}})
 try:
  proxy,pfacts=cl.proxy_env(); red=cl.Redact([k,*proxy.values()])
  env={'PATH':str(claude.parent)+':/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(home),'CLAUDE_CONFIG_DIR':str(home/'claude'),'TMPDIR':str(home/'tmp')+'/','XDG_CONFIG_HOME':str(home/'config'),'XDG_DATA_HOME':str(home/'data'),'XDG_CACHE_HOME':str(home/'cache'),'LANG':'en_US.UTF-8','DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','ENABLE_TOOL_SEARCH':'false','PYTHONDONTWRITEBYTECODE':'1',**proxy,'ANTHROPIC_BASE_URL':'https://api.deepseek.com/anthropic','ANTHROPIC_AUTH_TOKEN':k,'ANTHROPIC_API_KEY':'','ANTHROPIC_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_HAIKU_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_SONNET_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_OPUS_MODEL':'deepseek-flash'}
  trace=[];names=[plugin_name+':'+x['name'] for x in ad.values()]
  prompt=context_prompt(ad,base_prompt,prefix='Explicitly invoke these private skills via Skill tool once each, then no other tool: '+', '.join(names)+'.\n')
  cmd=[str(claude),'--print','--output-format','stream-json','--verbose','--model','deepseek-flash','--restricted','--strict-mcp-config','--setting-sources','','--no-session-persistence','--tools','Skill','--allowedTools',*[f'Skill({n})' for n in names],'--permission-mode','dontAsk','--permission-prompts','none','--max-turns',str(len(names)+4),'--max-budget-usd','0.12','--plugin-dir',str(plugin),'--',prompt]
  issued(label,prompt,'deepseek-flash');log('start '+label+' ('+engine+')')
  b,e,tr=cl.run(cmd,project,env,helper,red,trace,timeout=120)
  dump(out/(label+'-native-trace.json'),red.obj(trace))
  rows=[json.loads(l) for l in red.text(b.decode('utf8','replace')).splitlines() if l.strip().startswith('{')]
  # No unnecessary reasoning body retained.
  for r in rows:
   for part in r.get('message',{}).get('content',[]) if isinstance(r.get('message'),dict) else []:
    if part.get('type') in ('thinking','redacted_thinking'):
     part.clear();part['type']='reasoning-omitted'
  dump(out/(label+'-native.json'),red.obj(rows))
  init=next((r for r in rows if r.get('type')=='system' and r.get('subtype')=='init'),{})
  end=next((r for r in reversed(rows) if r.get('type')=='result'),{})
  calls={};returns={}
  for r in rows:
   mm=r.get('message',{})
   for c in mm.get('content',[]) if isinstance(mm,dict) else []:
    if c.get('type')=='tool_use':calls[c.get('id')]=c
    if c.get('type')=='tool_result':returns[c.get('tool_use_id')]=c
  exact=set()
  for cid,c in calls.items():
   skill=c.get('input',{}).get('skill')
   if c.get('name')=='Skill' and skill in names and cid in returns and not returns[cid].get('is_error'):exact.add(skill)
  terminal=tr['exit']==0 and end.get('subtype')=='success' and not end.get('is_error')
  txt=end.get('result','')
  if not txt:
   for r in reversed(rows):
    if r.get('type')=='assistant':
     txt=''.join(c.get('text','') for c in r.get('message',{}).get('content',[]) if c.get('type')=='text')
     if txt:break
  return finish_role(label,{'route':engine,'actualModel':init.get('model','deepseek-flash'),'requested':requested,'execution':{'exit':tr['exit'],'timedOut':tr['timedOut'],'groupAfter':tr.get('process',{}).get('groupAfter'),'tools':init.get('tools'),'nativeSuccess':end.get('subtype'),'usage':end.get('usage'),'skillCallsCompleted':sorted(exact),'skillCallsExpected':names}},ad,txt,terminal,exact==set(names) and len(calls)==len(names),init.get('session_id') or end.get('session_id'))
 except Exception as e:
  result['roles'][label]={'status':'unknown-or-blocked','error':scrub(str(e))};save();log('error '+label+': '+scrub(str(e)));return None

def agy_role(label,requested,base_prompt):
 k=os.getenv('GEMINI_API_KEY','')
 if not k:result['roles'][label]={'status':'blocked','reason':'GEMINI_API_KEY absent'};save();return None
 rt=runtime/(label+'-native');rt.mkdir();project=rt/'synthetic';project.mkdir()
 env,config,pfacts,pvalues=agy_mod.env_for(rt,k);red=agy_mod.Redactor(k,pvalues)
 ad=adapters(label,requested,config/'skills');record_adapters(label,ad)
 names=[x['name'] for x in ad.values()]
 prompt=context_prompt(ad,base_prompt,prefix='Invoke and read these exact private Skills once each: '+', '.join('/'+n for n in names)+'. Use no other tools/files.\n')
 ac=None;sid=None;response={};facts={'route':'AGY','actualModel':'gemini-4-hydrogen','requested':requested}
 try:
  cmd=[str(agy),'acp','--gemini-dir',str(config),'--app-data-dir','antigravity-acp','--disable-telemetry=true','--include-default-customizations=false','--sandbox=true']
  p=subprocess.Popen(cmd,cwd=project,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True);ac=agy_mod.ACP(p,helper,red)
  assert ac.birth.get('state')=='running' and ac.initialGroup.get('state')=='running'
  _,i=ac.call('initialize',{'protocolVersion':1,'clientInfo':{'name':'d13-team','version':'1'},'clientCapabilities':{}},20)
  assert i.get('result',{}).get('protocolVersion')==1 and 'gemini-api-key' in [x.get('id') for x in i['result'].get('authMethods',[])]
  _,au=ac.call('authenticate',{'methodId':'gemini-api-key'},20);assert 'result' in au
  _,s=ac.call('session/new',{'cwd':str(project),'mcpServers':[]},35);sr=s.get('result',{});sid=sr.get('sessionId');assert sid
  mod=next((x for x in sr.get('configOptions',[]) if x.get('category')=='model' or x.get('id')=='model'),None)
  if not mod:raise RuntimeError('native model selector unavailable')
  options=mod.get('options',[])
  # Native exact config value; no automatic model fallback.
  if not any(x.get('value')=='gemini-4-hydrogen' for x in options):raise RuntimeError('exact AGY model absent')
  if mod.get('currentValue')!='gemini-4-hydrogen':
   _,m=ac.call('session/set_config_option',{'sessionId':sid,'configId':mod['id'],'value':'gemini-4-hydrogen'},20)
   assert any(x.get('currentValue')=='gemini-4-hydrogen' for x in m.get('result',{}).get('configOptions',[]))
  ac.allowedSkills={x['name']:(x['path'],x['hash']) for x in ad.values()};ac.allowedSession=sid
  issued(label,prompt,'gemini-4-hydrogen');log('start '+label+' (AGY)')
  rid,response=ac.call('session/prompt',{'sessionId':sid,'prompt':[{'type':'text','text':prompt}]},130)
  us=agy_mod.updates(ac,sid);txt=''.join(u.get('content',{}).get('text','') for u in us if u.get('sessionUpdate')=='agent_message_chunk')
  grants=[x for x in ac.permissionDecisions if x.get('choice')=='allow_once']
  events=[u for u in us if u.get('sessionUpdate') in ('tool_call','tool_call_update')]
  found=[g for g in grants if any(u.get('toolCallId')==g.get('toolCallId') and u.get('status')=='completed' for u in events)]
  rr=response.get('result',{})
  facts.update(permissionDecisions=ac.permissionDecisions,toolEvents=events,usage=rr.get('usage'),modelReceipt=scrub(mod),stopReason=rr.get('stopReason'))
  terminal=rr.get('stopReason')=='end_turn'
  return finish_role(label,facts,ad,txt,terminal,set(g.get('matchedSkill') for g in found)==set(names) and len(grants)==len(names),sid)
 except Exception as e:
  result['roles'][label]={'status':'blocked-or-unknown','reason':scrub(str(e)),'sessionId':sid};save();log('error '+label+': '+scrub(str(e)));return None
 finally:
  if ac:
   try:
    r=ac.close();dump(out/(label+'-cleanup.json'),red.obj(r));dump(out/(label+'-native.json'),red.obj(ac.events));result['allNativeProcesses'].append(r);save()
   except Exception as e:dump(out/(label+'-cleanup-error.json'),{'error':scrub(str(e))})

class CodexRole:
 def __init__(self,label,requested,effort='high'):
  self.label=label;self.requested=requested;self.effort=effort
  cwd=runtime/(label+'-synthetic');cwd.mkdir()
  self.ad=adapters(label,requested,runtime/(label+'-skills'));record_adapters(label,self.ad)
  self.peer=Peer(label,runtime/(label+'-home'),effort,cwd=cwd)
  p=self.peer;need_init(p)
  listed=p.call('model/list',{'limit':100,'includeHidden':False})
  matches=[d for d in listed.get('result',{}).get('data',[]) if d.get('id')==model or d.get('model')==model]
  levels=[x.get('reasoningEffort') for d in matches for x in d.get('supportedReasoningEfforts',[]) if isinstance(x,dict)]
  assert len(matches)==1 and effort in levels
  mount=p.call('skills/extraRoots/set',{'extraRoots':[str(x['path'].parent) for x in self.ad.values()]})
  listing=p.call('skills/list',{'cwds':[str(cwd)]})
  found=[s for d in listing.get('result',{}).get('data',[]) for s in d.get('skills',[]) if s.get('enabled',True)]
  assert 'result' in mount and all(any(s.get('name')==x['name'] and s.get('path')==str(x['path']) for s in found) for x in self.ad.values())
  response=p.call('thread/start',{'cwd':str(cwd),'model':model,'approvalPolicy':'never','sandbox':'read-only','approvalsReviewer':'user'},25)
  rr=response.get('result',{});self.tid=rr.get('thread',{}).get('id')
  assert self.tid and rr.get('model')==model and rr.get('modelProvider')==provider and rr.get('approvalPolicy')=='never' and rr.get('sandbox',{}).get('type')=='readOnly' and not rr.get('sandbox',{}).get('networkAccess')
  self.meta={'requested':requested,'route':'Codex','actualModel':model,'effort':effort,'threadMeta':{k:rr.get(k) for k in ['model','modelProvider','reasoningEffort','approvalPolicy','sandbox']},'skillCatalogVerified':True}
  self.first_markers=False
 def turn(self,label,task):
  p=self.peer;ad=self.ad
  prefix='Read exact selected private Skill files once via read-only cat, then follow them in this task. No other file/tool: '+', '.join(str(x['path']) for x in ad.values())+'.\n'
  prompt=context_prompt(ad,task,prefix)
  issued(label,prompt,model);log('start '+label+' (Codex)')
  started=p.call('turn/start',{'threadId':self.tid,'cwd':str(p.cwd),'input':[{'type':'text','text':prompt,'text_elements':[]}],'clientUserMessageId':label+'-'+secrets.token_hex(4),'approvalPolicy':'never','approvalsReviewer':'user','sandboxPolicy':{'type':'readOnly','networkAccess':False},'model':model,'effort':self.effort},30)
  tid=started.get('result',{}).get('turn',{}).get('id')
  if not tid:result['roles'][label]={'status':'unknown','reason':'no turn receipt','sessionId':self.tid};save();return None
  done=p.wait_for(lambda x:x.get('method')=='turn/completed' and x.get('params',{}).get('turn',{}).get('id')==tid and x.get('params',{}).get('threadId')==self.tid,125)
  rows=[r['message'] for r in p.rows if r['direction']=='in']
  items=[r.get('params',{}).get('item',{}) for r in rows if r.get('method')=='item/completed' and r.get('params',{}).get('turnId')==tid and r.get('params',{}).get('threadId')==self.tid]
  usage=[r.get('params') for r in rows if r.get('method')=='thread/tokenUsage/updated' and r.get('params',{}).get('turnId')==tid]
  txt=''.join(r.get('text','') for r in items if r.get('type')=='agentMessage')
  cmds=[r for r in items if r.get('type')=='commandExecution']
  consumed=all(any(x['marker'] in str(c.get('aggregatedOutput','')) and c.get('exitCode')==0 and str(x['path']) in str(c.get('command','')) for c in cmds) for x in ad.values())
  if consumed:self.first_markers=True
  terminal=done.get('params',{}).get('turn',{}).get('status')=='completed'
  # Resume of same thread may deliberately not re-read prior frozen Skill; retain evidence for earlier round.
  return finish_role(label,{**self.meta,'turnId':tid,'terminalReceipt':done,'usage':usage,'commandReceipts':cmds,'thisTurnSkillRead':consumed,'priorSessionSkillRead':self.first_markers},ad,txt,terminal,consumed or self.first_markers,self.tid)
 def close(self):self.peer.close()

def codex(label,requested,prompt,effort='high'):
 if not key:result['roles'][label]={'status':'blocked','reason':'RJMODEL_API_KEY absent'};save();return None
 role=None
 try:role=CodexRole(label,requested,effort);return role.turn(label,prompt)
 except Exception as e:result['roles'][label]={'status':'blocked-or-unknown','reason':scrub(str(e))};save();log('error '+label+': '+scrub(str(e)));return None
 finally:
  if role:role.close()

FACTS={'task':'Implement a tiny local Python task-list filter as pure functions.','confirmed':['status=None or status="" means all; exact equality otherwise','query=None or query="" means all','search title case-insensitively with Python casefold','preserve order and original rows, no mutation','AND status and query conditions','no side effects; no IO; no dependencies'], 'rows':[{'id':'a','status':'todo','title':'Alpha task'},{'id':'b','status':'done','title':'BETA note'},{'id':'c','status':'todo','title':'beta task'},{'id':'d','status':'done','title':'Gamma'}]}
def ctx(name,v):return name+': '+json.dumps(v,ensure_ascii=False,separators=(',',':'))+'\n'
def need(d,key):
 if isinstance(d,dict) and key in d:return d[key]
 return None
def guarded_code(a,b):
 # Strict AST gate for untrusted generated *ordinary* pure function code; no imports, builtins, IO, attributes except whitelisted data helpers; run bounded isolated.
 if not isinstance(a,str) or not isinstance(b,str):raise ValueError('missing actual code')
 src=a+'\n'+b+'\n';tree=ast.parse(src)
 allowednodes=(ast.Module,ast.FunctionDef,ast.arguments,ast.arg,ast.Return,ast.If,ast.Assign,ast.AnnAssign,ast.For,ast.Expr,ast.Name,ast.Load,ast.Store,ast.Constant,ast.BoolOp,ast.Or,ast.And,ast.Compare,ast.Eq,ast.NotEq,ast.Is,ast.IsNot,ast.In,ast.NotIn,ast.UnaryOp,ast.Not,ast.List,ast.ListComp,ast.comprehension,ast.Subscript,ast.Call,ast.Attribute,ast.IfExp,ast.Tuple,ast.Pass,ast.BinOp,ast.Add)
 allowedfun={'matches_status','filter_tasks'};allowedcall={'matches_status','append','get','casefold','lower','strip'}
 assert set(n.name for n in tree.body if isinstance(n,ast.FunctionDef))==allowedfun and len(tree.body)==2 and all(isinstance(n,ast.FunctionDef) for n in tree.body)
 for n in ast.walk(tree):
  assert isinstance(n,allowednodes),type(n).__name__
  if isinstance(n,ast.Attribute):assert n.attr in allowedcall
  if isinstance(n,ast.Call):assert (isinstance(n.func,ast.Name) and n.func.id=='matches_status') or (isinstance(n.func,ast.Attribute) and n.func.attr in allowedcall)
  if isinstance(n,ast.Name):assert not n.id.startswith('_')
  if isinstance(n,ast.FunctionDef):assert not n.decorator_list
 return src
TESTS=[('all',None,None,['a','b','c','d']),('empty','','',['a','b','c','d']),('status','todo',None,['a','c']),('query',None,'beta',['b','c']),('AND','todo','BETA',['c']),('none','done','ALPHA',[])]
def host_tests(label,code_a,code_b):
 try:
  src=guarded_code(code_a,code_b)
  cp=ar/(label+'.py');cp.write_text(src)
  runner=ar/'objective_runner.py'
  runner.write_text("""import json,sys,copy
scope={}
exec(compile(open(sys.argv[1]).read(),sys.argv[1],'exec'),{'__builtins__':{}},scope)
# Rebind two local pure functions in same isolated dict with no builtins.
g={'__builtins__':{}};exec(compile(open(sys.argv[1]).read(),sys.argv[1],'exec'),g,g)
data=json.load(sys.stdin);rows=data['rows']; tests=data['tests'];pre=copy.deepcopy(rows);res=[]
for id,s,q,expected in tests:
 try:r=g['filter_tasks'](rows,s,q); ids=[x['id'] for x in r];ok=ids==expected and rows==pre
 except Exception as e: ids=[];ok=False
 res.append({'id':id,'status':s,'query':q,'expected':expected,'observed':ids,'passed':ok})
print(json.dumps(res))
""")
  p=subprocess.run([sys.executable,'-I','-S',str(runner),str(cp)],input=json.dumps({'rows':FACTS['rows'],'tests':TESTS}),text=True,capture_output=True,timeout=4,cwd=str(runtime),env={'PATH':'/usr/bin:/bin','HOME':str(runtime),'LANG':'C'})
  obs=json.loads(p.stdout) if p.returncode==0 else []
  rr={'codeSHA256':sha(cp.read_bytes()),'actualTests':obs,'exit':p.returncode,'stderr':p.stderr,'passed':p.returncode==0 and len(obs)==len(TESTS) and all(x['passed'] for x in obs)}
  dump(out/(label+'-host-tests.json'),rr);result['artifacts'][label+'-code']={'file':str(cp.relative_to(root)),'sha256':rr['codeSHA256']};save()
  log(label+' host tests '+str(sum(x['passed'] for x in obs))+'/'+str(len(TESTS)))
  return rr
 except Exception as e:
  rr={'passed':False,'error':str(e),'actualTests':[]};dump(out/(label+'-host-tests.json'),rr);return rr
def main():
 save()
 # Stage 1 actual AGY manager (confirmed requirements only, no assumption of real user product decision)
 lead=agy_role('lead',['grilling','to-spec','to-tickets'],ctx('Owner-authorized confirmed synthetic requirement',FACTS)+'Act as R&D manager. Give goal, constraints, acceptance IDs, plan with dependencies, and no unresolved questions except real blockers. JSON keys goal,constraints,acceptance,plan,open_questions.')
 if lead is None:result['limitations']=['manager stage unavailable; subsequent phases use original frozen owner fixture explicitly, not a fabricated manager output'];save()
 product=claude_role('product',['grilling','domain-modeling','prototype'],ctx('Confirmed owner fixture',FACTS)+ctx('Native manager artifact (null if absent)',lead)+'Act as product manager. Produce requirement list, glossary, sample IDs for all/todo/beta intersection, explicit empty query/status and stable order nonmutation. JSON keys requirements,glossary,examples.')
 design=claude_role('architect',['research','architect','principle-boundary-discipline','blast-radius'],ctx('Owner fixture',FACTS)+ctx('Product artifact',product)+'Act as architect; compare two simple decompositions then choose pure functions matches_status(task,status) and filter_tasks(tasks,status,query) that calls it. Write plan, call signatures, exact data contract, independent tests and rationale. JSON keys design,contracts,acceptance.')
 # DeepSeek developer provides first small standalone slice.
 deep=claude_role('dev-deepseek',['implement','tdd','principle-fix-root-causes'],ctx('Confirmed fixture',FACTS)+ctx('Design',design)+'Implement ONLY pure Python matches_status(task,status): empty status matches all, exact status else. Return JSON {code:"def matches_status(...):..."} plus skill markers. No imports/types/builtins, no IO. Do not claim test ran.','DeepSeek')
 code_a=need(deep,'code')
 # Codex A actual developer: V1 controlled incompleteness, not a naturally occurring error.
 dev=None;review=None
 try:
  dev=CodexRole('dev-codex',['implement','tdd','principle-fix-root-causes'],'high')
  v1=dev.turn('dev-codex-v1',ctx('Owner fixture',FACTS)+ctx('Design',design)+ctx('DeepSeek native code',code_a)+'Produce a deliberately incomplete initial slice V1: function filter_tasks(tasks,status,query) uses supplied matches_status, keeps order/nonmutation, but uses case-SENSITIVE substring for query (host injected controlled acceptance gap, not final spec). Do not add imports, builtins or side effects. Return JSON code, known_limitations.')
  code_v1=need(v1,'code')
  red=host_tests('v1',code_a,code_v1)
  # independent reviewer B uses exact generated V1 and actual test results
  review=CodexRole('spec-review',['code-review','interrogate','principle-boundary-discipline'],'high')
  v1rev=review.turn('spec-review-v1',ctx('Frozen spec',FACTS)+ctx('Actual host V1 test result',red)+ctx('Actual code',str(code_a)+'\n'+str(code_v1))+'Act as independent spec reviewer B. Return JSON verdict exactly PASS or FAIL, artifact_version V1, findings array and feedback. Cite actual current V1 host test mismatch. Do not modify code.')
  check('V1 controlled red and independent real reviewer FAIL',not red.get('passed') and need(v1rev,'verdict')=='FAIL',{'host':red,'verdict':need(v1rev,'verdict')})
  v2=dev.turn('dev-codex-v2',ctx('Frozen spec',FACTS)+ctx('Current V1 code',code_v1)+ctx('Independent B feedback',v1rev)+ctx('Actual host red',red)+'As same implementation session A, correct underlying case sensitivity to casefold on both query and title, preserve all semantics. Return JSON code exactly one def filter_tasks, no imports/builtins/IO. No unverified test claims.')
  code_v2=need(v2,'code');green=host_tests('v2',code_a,code_v2)
  v2rev=review.turn('spec-review-v2',ctx('Frozen spec',FACTS)+ctx('Actual current V2 host tests',green)+ctx('Exact frozen V2 code',str(code_a)+'\n'+str(code_v2))+'As same independent B session, independently review current V2 only. Return JSON verdict exactly PASS/FAIL, artifact_version V2, findings array and version-specific explanation. Do not refer to V1 as current.')
  check('V2 six objective checks and independent reviewer PASS',green.get('passed') and need(v2rev,'verdict')=='PASS' and need(v2rev,'artifact_version')=='V2',{'host':green,'verdict':need(v2rev,'verdict')})
 finally:
  for x in [dev,review]:
   if x:
    try:x.close()
    except Exception as e:log('cleanup error '+scrub(str(e)))
 # independent testers evaluate final V2 current artifact
 tester=codex('tester',['principle-test-behavior-not-implementation','principle-prove-it-works'],ctx('Frozen spec',FACTS)+ctx('Actual V2 code',str(code_a)+'\n'+str(code_v2))+ctx('Host receipt',green)+'Independently design minimum behavioral tests with expected IDs for todo, query beta, AND and none; compare actual host receipt. Return JSON cases array each with expected_ids, verdict PASS/FAIL, limitations. No invented execution.')
 standard=claude_role('standard-review',['code-review'],ctx('Frozen spec',FACTS)+ctx('Actual V2 code',str(code_a)+'\n'+str(code_v2))+ctx('Actual V2 host receipt',green)+'Act as independent engineering standards reviewer; assess simple pure code, no IO, complexity, clear names, original rows and order. Return JSON verdict exactly PASS or FAIL, findings, notes. Do not edit.')
 delivered=agy_role('lead-delivery',['to-spec','retro'],ctx('Actual received product/architect outputs',{'product':product,'design':design})+ctx('Source and V2 test report',green)+ctx('Independent spec/standard reviews',{'spec':v2rev,'standard':standard})+ctx('Independent tester',tester)+'Act as manager. Summarize exact current V2 artifact/test receipts and review statuses. Return JSON delivery_status (ready or blocked), evidence, limitations, never claim pass if evidence absent.')
 check('all eight role slots executed native candidate',all(any(k0==k or k0.startswith(k+'-') for k0,v in result['roles'].items() if v.get('status')=='passed-native-role') for k in ['lead','product','architect','dev-deepseek','dev-codex','spec-review','tester','standard-review']))
 check('manager delivery gate',bool(green.get('passed') and need(v2rev,'verdict')=='PASS' and need(standard,'verdict')=='PASS' and need(tester,'verdict')=='PASS' and need(delivered,'delivery_status')=='ready'))
 result['status']='candidate-pass' if all(r['passed'] for r in result['checks']) else 'partial-or-failed'
 save()
try:main()
except Exception as e:
 result['status']='partial-or-failed';result['error']=scrub(traceback.format_exc());save();log('chain abort '+scrub(str(e)))
finally:
 save()
 # Preserve sanitized fixture evidence; runtime contains private model internal data and is not archived. Delete only if all tracked own process groups gone; leave otherwise for explicit owner audit.
