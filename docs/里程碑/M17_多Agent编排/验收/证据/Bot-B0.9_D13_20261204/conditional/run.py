#!/usr/bin/env python3
"""D13 isolated actual native route candidate. Only small synthetic task-filter semantics; no production files/models secrets published."""
import hashlib,json,os,sys,subprocess,time,selectors,re,signal,secrets,shutil,importlib.util,ast,traceback,tempfile,base64
from pathlib import Path
from datetime import datetime,timezone
if sys.argv[1:]!=['--execute-authorized']:
 raise SystemExit('Preparation only; do not start provider without explicit resource release and execution flag.')
repo=Path('/Users/liubu/hx/4.uprxiao/SmartDD')
root=Path('/tmp/d13-conditional').resolve()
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
result={'scope':'D13 eight manually selected conditional research adapters; two isolated actual native candidate prompts only; not mounted by default or production','actualRoutes':{'AGY':{'model':'gemini-4-hydrogen','demo':'Gemini example; no exact model specified'},'Claude':{'model':'deepseek-flash','demo':'Opus is unverified/unavailable; explicit research candidate, not default proof'},'DeepSeek':{'model':'deepseek-flash','route':'Claude Code via previously configured Anthropic compat'},'Codex':{'model':'gpt-6.1-sol','demo':'GPT example; actual candidate'}},'modelPromptsIssued':0,'roles':{},'checks':[],'allNativeProcesses':[],'artifacts':{},'status':'running','formalPassed':0}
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

# No provider process exists until run_group() after CLI guard. Actual source and adapter bytes frozen during prepare.py.
f=root/'fixtures';a=json.loads((out/'adapter-manifest.json').read_text())
pin=json.loads((out/'source-pins.json').read_text())
def verify_group(label):
 for n,x in a[label].items():
  p=Path(x['path'])
  assert p.resolve().is_relative_to(root/'adapters') and p.name=='SKILL.md' and not p.is_symlink() and sha(p.read_bytes())==x['hash']
  # Recheck exact source bytes, which are read only and never executed.
  q=Path(pin['sourcePins'][n]['sourcePath']);assert sha(q.read_bytes())==pin['sourcePins'][n]['entrySHA256']
def need(x,k):return x.get(k) if isinstance(x,dict) else None
def extract_answer(items):
 ans=[]
 for x in items:
  if x.get('type')!='agentMessage':continue
  t=x.get('text','').strip()
  if t.startswith('```'):t=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$', '',t).strip()
  try:
   q=json.loads(t);assert isinstance(q,dict);ans.append(q)
  except:pass
 return ans[0] if len(ans)==1 else None
def check_object(label,obj,fixture):
 if not isinstance(obj,dict):return {'validJSON':False}
 if label=='workflow':
  w=need(obj,'why') or {};h=need(obj,'how') or {};fig=need(obj,'figure_it_out') or {};st=need(obj,'statechart') or {}
  expected={x['id']:x['expected'] for x in fixture['actual_host_replay']}
  got={x.get('id'):x.get('next_state') for x in st.get('scenarios',[]) if isinstance(x,dict)}
  return {
   'why_documented_rationale_not_guessed':bool(w.get('confirmed_rationale')) and 'WR1' in w.get('requirement_ids',[]) and bool(w.get('missing_evidence')),
   'how_source_entry_and_paths':h.get('entry')=='transition' and all(x in h.get('path_event_names',[]) for x in ['start','submit','approve','reject','provider_unavailable','resume_with_config']),
   'figure_it_out_unverified_scope_and_sequence':fig.get('execution_status')=='proposal_only' and set(fig.get('unknown_ids',[]))=={'crash-after-accept-before-persist','duplicate-across-restart'} and list(fig.get('phase_ids',[]))[:1]==['baseline'] and bool(fig.get('done_predicate')),
   'statechart_exact_current_scenarios':got==expected,
   'statechart_no_external_checker_claim':st.get('formal_checker_executed') is False,
   'stale_and_transport_invariants':set(st.get('invariant_ids',[]))>= {'stale-pass-no-done','transport-no-done','terminal-repeat-no-mutation'}
  }
 d=need(obj,'diagnosis') or {};cre=need(obj,'create_verifier') or {};maint=need(obj,'maintain_verifier') or {};guard=need(obj,'structural_guard') or {}
 expfailed={x['id'] for x in fixture['original_bug']['v1_actual_red_receipt'] if not x['passed']}
 exphash=fixture['original_bug']['v2_source_sha256']
 expguard=fixture['recurring_review_lesson']['expected_guard_fields']
 return {
  'digested_red_green_and_root_cause':set(d.get('failed_before_ids',[]))==expfailed and d.get('after_pass_count')==7 and d.get('target_sha256')==exphash and 'casefold' in str(d.get('minimal_fix','')).lower(),
  'created_verifier_new_case_only':cre.get('scope')=='new-cli' and cre.get('status')=='candidate-only' and cre.get('launch_command')==fixture['new_verification_doc_case']['actual_host_drive']['command'] and cre.get('expected_ids')==['c'] and bool(cre.get('doctor')) and bool(cre.get('drive')) and bool(cre.get('evidence')) and bool(cre.get('cleanup')) and bool(cre.get('feature')),
  'maintenance_separate_existing_fixture':maint.get('scope')=='legacy-verifier' and maint.get('outcome')=='changed-candidate' and set(maint.get('doc_drift_ids',[]))>={'existing-query','existing-empty'} and 'existing-unicode' in maint.get('harness_gap_ids',[]) and bool(maint.get('v1_product_regression')) and maint.get('product_edit') is False,
  'encode_guard_required_fields_exact':set(guard.get('required_fields',[]))==set(expguard),
  'encode_structural_receipt_decisions':guard.get('decisions')=={'missing-verdict':'reject','wrong-digest':'reject','wrong-reviewer':'reject','valid-pass-current':'accept','valid-fail-current':'reject'} and guard.get('production_edit') is False
 }
reqs={
 'workflow':"""Act as ordinary synthetic workflow engineer. Explicitly use the four condition methods in this single research task because (1) owner wants rationale; (2) existing source flow is supplied; (3) durable migration crash/restart gap lacks a playbook; (4) finite-state contract needs deterministic statechart.
Return exactly one JSON object with these keys:
why:{confirmed_rationale,requirement_ids:[...],missing_evidence:[...]}
how:{entry, path_event_names:[...],walkthrough, caveats}
figure_it_out:{execution_status:"proposal_only",unknown_ids:["crash-after-accept-before-persist","duplicate-across-restart"],phase_ids:["baseline",...],done_predicate,decision_gate}
statechart:{scenarios:[{id,next_state}] for each of ALL eleven actual host scenario ids supplied below, formal_checker_executed:false,invariant_ids:["stale-pass-no-done","transport-no-done","terminal-repeat-no-mutation"],invariant_explanation, forbidden_transition}
skill_markers:[...]
Do not invent tests or external checker execution. Keep the rationale anchored to WR1; missing evidence includes actual durable recovery and absent external sources. No real code changes, network, new commands or installation requested.""",
 'verification':"""This research combines separate triggered ordinary cases, not forcing incompatible steps onto one project: exact actual defect evidence (diagnosing-bugs), a NEW local CLI with NO verification document (create-verification-skill), a SEPARATE EXISTING stale verification feature map (maintain-verification-skill), and repeated deterministic receipt schema error (encode lessons). Use only provided source and host receipts.
Return exactly one JSON object:
diagnosis:{symptom,repro,failed_before_ids:[all ids that actually failed in supplied V1 red receipt],cause,minimal_fix,after_pass_count:7,target_sha256: exact current V2 digest}
create_verifier:{scope:"new-cli",status:"candidate-only",launch_command:[exact argument vector from supplied actual_host_drive],doctor,drive,evidence,cleanup,feature,expected_ids:["c"]}
maintain_verifier:{scope:"legacy-verifier",outcome:"changed-candidate",doc_drift_ids:[...],harness_gap_ids:[...],v1_product_regression,proposed_verification_only_changes,product_edit:false}
structural_guard:{required_fields:[all five supplied expected_guard_fields],decisions:{"missing-verdict":"reject","wrong-digest":"reject","wrong-reviewer":"reject","valid-pass-current":"accept","valid-fail-current":"reject"},rationale,production_edit:false}
skill_markers:[...]
Separate known actual CLI drive evidence from future verifier candidate text. Do not claim installed skill, shipped fix, new tests, external publication or production changes. The candidate maintenance should identify expected case sensitivity and empty behavior are doc drift and Unicode coverage is a harness gap."""
}
def run_group(label):
 verify_group(label)
 rows=a[label];fix=json.loads((f/(label+'.json')).read_text())
 cwd=runtime/(label+'-project');cwd.mkdir()
 peer=None;base={'status':'unknown-before-start','selectedResearchMethods':list(rows),'methodHashes':{n:pin['sourcePins'][n]['entrySHA256'] for n in rows},'adapterHashes':{n:x['hash'] for n,x in rows.items()}}
 try:
  peer=Peer(label,runtime/(label+'-home'),'medium',cwd=cwd)
  need_init(peer)
  ls=peer.call('model/list',{'limit':100,'includeHidden':False})
  match=[x for x in ls.get('result',{}).get('data',[]) if x.get('id')==model or x.get('model')==model]
  levels=[x.get('reasoningEffort') for d in match for x in d.get('supportedReasoningEfforts',[]) if isinstance(x,dict)]
  assert len(match)==1 and 'medium' in levels
  mount=peer.call('skills/extraRoots/set',{'extraRoots':[str(Path(x['path']).parent) for x in rows.values()]})
  listing=peer.call('skills/list',{'cwds':[str(cwd)]})
  names=[x for d in listing.get('result',{}).get('data',[]) for x in d.get('skills',[]) if x.get('enabled',True)]
  assert 'result' in mount and all(any(y.get('name')==x['name'] and y.get('path')==x['path'] for y in names) for x in rows.values())
  base['skillCatalogVerified']=True
  rs=peer.call('thread/start',{'cwd':str(cwd),'model':model,'approvalPolicy':'never','sandbox':'read-only','approvalsReviewer':'user'},25)
  rr=rs.get('result',{});tid=rr.get('thread',{}).get('id')
  assert tid and rr.get('model')==model and rr.get('modelProvider')==provider and rr.get('approvalPolicy')=='never' and rr.get('sandbox',{}).get('type')=='readOnly' and not rr.get('sandbox',{}).get('networkAccess')
  base['nativeSessionId']=tid;base['threadMeta']={k:rr.get(k) for k in ['model','modelProvider','reasoningEffort','approvalPolicy','sandbox']}
  prompt='Explicitly read these private research-only Skill files via read-only cat in the same turn, no other files or commands: '+', '.join(x['path'] for x in rows.values())+'.\n'+reqs[label]+'\nFrozen fixture and actual host evidence JSON:\n'+json.dumps(fix,ensure_ascii=False,separators=(',',':'))+'\nFinal answer single JSON only, populate skill_markers from actual read.'
  assert all(x['marker'] not in prompt for x in rows.values())
  (out/(label+'-prompt.txt')).write_text(prompt)
  # Freeze one issuance key and retain UNKNOWN if no native terminal; never retry.
  uid='d13-conditional-'+label+'-'+secrets.token_hex(6);result['modelPromptsIssued']+=1
  dump(out/(label+'-issued.json'),{'issuedAt':utc(),'promptSHA256':sha(prompt.encode()),'userMessageId':uid,'nativeSessionId':tid,'state':'unknown-before-receipt'})
  save();log('start '+label+' exact selected four conditional research Skills')
  started=peer.call('turn/start',{'threadId':tid,'cwd':str(cwd),'input':[{'type':'text','text':prompt,'text_elements':[]}],'clientUserMessageId':uid,'approvalPolicy':'never','approvalsReviewer':'user','sandboxPolicy':{'type':'readOnly','networkAccess':False},'model':model,'effort':'medium'},30)
  turnid=started.get('result',{}).get('turn',{}).get('id');base['turnId']=turnid
  if not turnid:raise RuntimeError('no native receipt; unknown not reissued')
  done=peer.wait_for(lambda x:x.get('method')=='turn/completed' and x.get('params',{}).get('turn',{}).get('id')==turnid and x.get('params',{}).get('threadId')==tid,130)
  messages=[x['message'] for x in peer.rows if x['direction']=='in']
  items=[x.get('params',{}).get('item',{}) for x in messages if x.get('method')=='item/completed' and x.get('params',{}).get('turnId')==turnid and x.get('params',{}).get('threadId')==tid]
  cmds=[x for x in items if x.get('type')=='commandExecution']
  receipts={}
  for n,x in rows.items():
   body=Path(x['path']).read_text()
   matched=[c for c in cmds if x['path'] in str(c.get('command','')) and body in str(c.get('aggregatedOutput','')) and c.get('exitCode')==0]
   receipts[n]={'actualReadCompleted':bool(matched),'actualBodySHA256':sha(body.encode()) if matched else None,'adapterSHA256':x['hash'],'readItemIds':[y.get('id') for y in matched]}
  obj=extract_answer(items)
  markers=bool(obj) and set(x['marker'] for x in rows.values())==set(obj.get('skill_markers',[]))
  consumed=all(v['actualReadCompleted'] and v['actualBodySHA256']==v['adapterSHA256'] for v in receipts.values())
  terminal=done.get('params',{}).get('turn',{}).get('status')=='completed'
  checks=check_object(label,obj,fix)
  base.update(terminal=done,structuredOutput=obj,readReceipts=receipts,markerCheck=markers,actualConsumption=consumed,objectiveChecks=checks,actualUsage=[x.get('params') for x in messages if x.get('method')=='thread/tokenUsage/updated' and x.get('params',{}).get('turnId')==turnid],status='passed' if terminal and markers and consumed and all(checks.values()) else 'observed-terminal-not-positive' if terminal else 'unknown-no-terminal')
  if obj:dump(root/'artifact'/(label+'.json'),obj)
 except Exception as ex:
  base.update(status='blocked-or-unknown',reason=scrub(str(ex)))
 finally:
  if peer:
   try:peer.close()
   except Exception as ex:base['cleanupError']=scrub(str(ex))
  result['roles'][label]=base;dump(out/(label+'-result.json'),scrub(base));save()
  log(label+' '+base['status'])
if not key:result['status']='blocked-configuration-absent';save();sys.exit(0)
assert result['modelPromptsIssued']==0
for label in ['workflow','verification']:run_group(label)
result['status']='passed-all-8' if all(x.get('status')=='passed' for x in result['roles'].values()) else 'partial-or-failed'
result['formalPassed']=0;result['conditionLibraryNotDefault']=True;save()
