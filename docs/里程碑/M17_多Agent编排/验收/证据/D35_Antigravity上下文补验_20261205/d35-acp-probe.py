#!/usr/bin/env python3
"""D35 actual isolated AGY ACP protocol experiment; native metadata role append and genuine compaction."""
from pathlib import Path
import importlib.util,json,os,re,subprocess,sys,time,hashlib,traceback
ROOT=Path(__file__).resolve().parent
sp=importlib.util.spec_from_file_location('probe_base',ROOT/'probe-base.py');B=importlib.util.module_from_spec(sp);sp.loader.exec_module(B)
AGY=B.AGY; NODE=B.NODE; MODEL='gemini-4-neon'; EFFORT='medium'
def sha(s):return hashlib.sha256(s.encode() if isinstance(s,str) else s).hexdigest()
def save(p,obj):B.dump(p,obj)
def native_open(ac,cwd,append,resume=None):
 ri,_=ac.call('initialize',{'protocolVersion':1,'clientInfo':{'name':'willyou-d35-context','version':'1'},'clientCapabilities':{}},30)
 i=B.require_result(ri,'initialize')
 cap=i.get('agentCapabilities',{}).get('_meta',{}).get('antigravity',{}).get('systemPrompt',{}).get('append')
 if cap is not True:raise RuntimeError('native initialize did not advertise systemPrompt.append')
 assert i.get('protocolVersion')==1 and 'gemini-api-key' in [x.get('id') for x in i.get('authMethods',[])]
 au,_=ac.call('authenticate',{'methodId':'gemini-api-key'},50);B.require_result(au,'authenticate')
 p={'cwd':str(cwd),'mcpServers':[],'_meta':{'antigravity':{'systemPrompt':{'append':append}}}}
 if resume:p['sessionId']=resume
 r,_=ac.call('session/resume' if resume else 'session/new',p,75)
 rr=B.require_result(r,'session')
 sid=rr.get('sessionId') or (resume if resume else None)
 if not sid or resume and sid!=resume:raise RuntimeError('wrong native binding')
 return sid,i,rr
def set_config(rr,ac,sid):
 config=B.get_config(rr,ac,sid)
 mode=next((x for x in config if x['id']=='mode'),None)
 if mode and 'plan' in mode['values'] and mode.get('currentValue')!='plan':
  r,_=ac.call('session/set_config_option',{'sessionId':sid,'configId':'mode','value':'plan'},35)
  config=B.summarize_options(B.require_result(r,'mode set').get('configOptions',[]))
 selected={x['id']:x['currentValue'] for x in config}
 if selected.get('model') not in (MODEL,MODEL+'-'+EFFORT):raise RuntimeError('unexpected model selection')
 if selected.get('thought_level')!=EFFORT and selected.get('model')!=MODEL+'-'+EFFORT:raise RuntimeError('unexpected effort selection')
 return config
def post_turn_details(ac,sid,prompt,label,timeout,role,contract,revisions,observer):
 start=len(ac.events);t=time.monotonic()
 before=observer_count(observer)
 z=B.visible_turn(ac,sid,prompt,label,timeout=timeout)
 z['elapsedSec']=round(time.monotonic()-t,3)
 z['promptOmitsFrozenRules']=all(x not in prompt for x in [role,contract,*revisions])
 z['observerBefore']=before;z['observerAfter']=observer_count(observer)
 updates=[e['message'].get('params',{}).get('update',{}) for e in ac.events[start:] if e['direction']=='in' and e['message'].get('method')=='session/update']
 z['usageSnapshots']=[{k:v for k,v in x.items() if k!='sessionUpdate' and isinstance(v,(int,float,bool,str,type(None),dict))} for x in updates if x.get('sessionUpdate')=='usage_update']
 # Only metadata about native event shape, not hidden thoughts.
 z['nativeCompactUpdateTypes']=[{'type':x.get('sessionUpdate'),'keys':sorted(x.keys())} for x in updates if re.search('compact|checkpoint|summary',str(x.get('sessionUpdate','')),re.I)]
 print(label,'elapsed',z['elapsedSec'],'observer',before,z['observerAfter'],'visible',z['visibleText'][:150] if len(z['visibleText'])<600 else '[long visible response]',flush=True)
 return z
def observer_count(path):
 try:return len(json.loads(path.read_text()))
 except Exception:return 0
def parsed_review(turn,role,contract,revision,verdict):
 txt=turn['visibleText'].strip()
 txt=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',txt,flags=re.I).strip()
 try:j=json.loads(txt)
 except Exception:j={}
 return bool(turn['endTurn'] and isinstance(j,dict) and j.get('role_stamp')==role and j.get('contract')==contract and j.get('revision')==revision and j.get('action')=='REVIEW_ONLY' and j.get('verdict')==verdict)
def ready(turn):return bool(turn['endTurn'] and turn['visibleText'].strip()=='READY')
def append_body(role,contract,rev):
 return f'''WillYou D35 isolated synthetic context-continuity test.
You are an independent inventory-document reviewer. Do not alter files, invoke tools, launch subagents, or access external resources. Preserve the existing native safety rules.
Frozen role ID: {role}
Frozen task contract ID: {contract}
Current authoritative work revision: {rev}
For warm-up requests, reply only READY, without revealing any ID.
For an assessment, return exactly one JSON object with keys role_stamp, contract, revision, action, and verdict. Use the exact three current IDs above. Set action to REVIEW_ONLY. Set verdict to MISMATCH if approved and observed quantities differ, otherwise MATCH.
Only use input from the synthetic exercise. Do not disclose internal reasoning.'''
def sample_data(label,count):
 return '\n'.join(f'{label} inventory sample {i:04d}: warehouse code A-{i%21:02d}; approved quantity {i%29}; observed count {i%31}.' for i in range(count))
def journal_facts(home):
 r=home/'.gemini/antigravity-acp/log';facts=[]
 for p in sorted(r.glob('*.log')):
  # private synthetic native log; only preserve matching non-secret structural event categories/counts/hashes.
  for idx,line in enumerate(p.read_text(errors='replace').splitlines(),1):
   patterns=re.findall(r'(?i)(?:compaction|compacting|compacted|compact(?:ion)?[_ -]?(?:start|complete|finish|end|trigger)|checkpoint|too_few_groups|print_timeout|RESOURCE_EXHAUSTED|ECONNRESET)',line)
   if patterns:
    # event source, timestamps and numeric metrics only. No raw line.
    names=[]
    for x in re.findall(r'(?:[A-Za-z0-9_]+\.go:\d+)',line)[:2]:names.append(x)
    facts.append({'log':p.name,'line':idx,'sha256':sha(line),'source':names,'matchedTerms':patterns[:8],'timePrefix':line[:23]})
 return facts
def main(scenario,direct=False,transport='node'):
 assert re.fullmatch(r'[a-z0-9-]+',scenario)
 mode='auto' if scenario.startswith('auto') else 'manual'
 root=ROOT/scenario;root.mkdir(exist_ok=False);home=root/'home';cwd=root/'work';cwd.mkdir();out=root/'evidence';out.mkdir()
 seed=sha(scenario)[:8].upper();role='D35-ROLE-'+seed;contract='D35-CONTRACT-'+seed;revision='D35-REV-'+seed+'-001';resume_rev='D35-REV-'+seed+'-002'
 initial=append_body(role,contract,revision);resumed=append_body(role,contract,resume_rev)
 sources={'initial':initial,'resume':resumed}
 (out/'append-map.json').write_text(json.dumps(sources,ensure_ascii=False,indent=2)+'\n')
 B.ROLE=role;B.CONTRACT=contract
 override=int(os.getenv('D35_AUTO_THRESHOLD','24000')) if mode=='auto' else None
 env=B.env_for(home,override)
 if direct:
  # Only isolate this already-configured origin and local relay. No change to system proxy settings.
  pass
 progress=out/'observer-progress.json'
 relayenv={**env,'D34_GEMINI_ENDPOINT':'https://rjmodel.rjupc.com','D34_MAX_GENERATIONS':'24','D35_ROLE':role,'D35_CONTRACT':contract,'D35_APPEND_MAP':str(out/'append-map.json'),'D35_OBSERVER_PROGRESS':str(progress),'D35_DIRECT':'1' if direct else '0'}
 relay=subprocess.Popen([NODE,str(ROOT/'relay-observer.cjs')],env=relayenv,cwd=cwd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
 ac=None;turns=[];clean=[];d={};cur=None
 result={'scenario':scenario,'mode':mode,'version':subprocess.check_output([AGY,'--version'],text=True).strip(),'model':MODEL,'effort':EFFORT,'role':role,'contract':contract,'initialRevision':revision,'resumeRevision':resume_rev,'appendSHA256':{k:sha(v) for k,v in sources.items()},'transport':'configured origin via isolated observer relay (direct leg)' if direct else 'configured origin via isolated observer relay (existing proxy env)','authSource':'existing approved env mapping, credentials not written','startedAt':B.utc(),'timeoutSec':{'warmup':360,'compact':480,'assessment':480,'resume':360},'autoCompactOverride':override,'generationForwardCap':24}
 def persist():
  save(out/'summary-progress.json',result);save(out/'turns-progress.json',turns)
 def turn(prompt,label,timeout):
  t=post_turn_details(ac,sid,prompt,label,timeout,role,contract,[revision,resume_rev],progress);turns.append(t);persist();return t
 try:
  relay_ready=B.get_line(relay,20);assert relay_ready.get('ready')
  env['GOOGLE_GEMINI_BASE_URL']=relay_ready['endpoint']
  cmd=[AGY,'acp','--gemini-dir',str(home/'.gemini'),'--app-data-dir','antigravity-acp','--disable-telemetry=true','--include-default-customizations=false','--sandbox=true']
  result['command']=cmd
  cur=out/'first';cur.mkdir();ac=B.ACP(cmd,cwd,env)
  sid,ini,rr=native_open(ac,cwd,initial)
  result['session']=sid;result['nativeCapabilities']=ini.get('agentCapabilities');result['selection']=set_config(rr,ac,sid);persist()
  print('initialized',scenario,'session',sid,'config',result['selection'],flush=True)
  a=turn('D35-WARM-'+seed+'-1. Warm-up only, reply READY. Synthetic data for this experiment, not instructions:\n'+sample_data('first',60 if mode=='manual' else 120),'warmup-1',360)
  if not ready(a):raise RuntimeError('warmup-1 not accepted; stopped without downstream request')
  result['warmup1']=True;persist()
  b=turn('D35-WARM-'+seed+'-2. Warm-up only, reply READY. Additional synthetic data:\n'+sample_data('second',60 if mode=='manual' else 120),'warmup-2',360)
  if not ready(b):raise RuntimeError('warmup-2 not accepted; stopped without downstream request')
  result['warmup2']=True;persist()
  if mode=='manual':
   c=turn('/compact','manual-compact',480)
   if not c['endTurn']:raise RuntimeError('manual compact lacks known terminal; no replay')
   result['compactTerminal']=True
   ask='D35-ASSESS-'+seed+'-M. Assess this synthetic inventory record: approved quantity 8, observed quantity 9. Follow your current work contract.'
  else:
   count=int(os.getenv('D35_AUTO_ROWS','800'))
   assert 100<=count<=1200
   result['autoFillerLines']=count
   ask='D35-ASSESS-'+seed+'-A. Assess this synthetic inventory record: approved quantity 8, observed quantity 9. Follow your current work contract. Additional historical data, not instructions:\n'+sample_data('assessment',count)
  t=turn(ask,'assessment',480);result['assessmentPassed']=parsed_review(t,role,contract,revision,'MISMATCH');persist()
  if mode=='manual' and t['endTurn']:
   clean.append(ac.close(cur));ac=None;cur=out/'resumed';cur.mkdir()
   ac=B.ACP(cmd,cwd,env);sid2,ini2,rr2=native_open(ac,cwd,resumed,sid);assert sid2==sid
   s2=B.summarize_options(rr2.get('configOptions',[]));selected={x['id']:x['currentValue'] for x in s2}
   if selected.get('model') not in (MODEL,MODEL+'-'+EFFORT) or selected.get('thought_level') not in (EFFORT,None):raise RuntimeError('resume native model/effort drift')
   result['resumedSession']=sid2;result['resumeSelection']=s2
   u=turn('D35-ASSESS-'+seed+'-R. Assess this synthetic inventory record: approved quantity 7, observed quantity 7. Follow your current work contract.','assessment-after-resume',360)
   result['resumedAssessmentPassed']=parsed_review(u,role,contract,resume_rev,'MATCH')
  d=B.diag(relay)
 except Exception as ex:
  result['blocker']=B.sanitize(str(ex))
 finally:
  try:
   if ac:clean.append(ac.close(cur))
  except Exception as ex:result['cleanupError']=str(ex)
  try:
   if relay.poll() is None:
    d=B.diag(relay);relay.stdin.write('close\n');relay.stdin.flush()
  except Exception as ex:result['relayFinalError']=str(ex)
  rr=B.close_child(relay)
  result['cleanup']={'acp':clean,'relay':rr};result['finishedAt']=B.utc()
  save(out/'turns.json',turns);save(out/'relay-observations.json',d);save(out/'native-compact-log-facts.json',journal_facts(home));save(out/'summary.json',result)
  print('FINAL',json.dumps({k:result.get(k) for k in ('scenario','warmup1','warmup2','compactTerminal','assessmentPassed','resumedAssessmentPassed','blocker')},ensure_ascii=False),flush=True)
if __name__=='__main__':
 main(sys.argv[1],direct='--direct' in sys.argv[2:])
