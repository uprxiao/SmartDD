#!/usr/bin/env python3
"""D18 supplementary: distinct frozen contracts after both first attempts definitively completed; no budget increase or original reissue."""
from pathlib import Path
from datetime import datetime, timezone
import os,sys,re,json,hashlib,sqlite3,shutil,importlib.util,urllib.request,urllib.error,urllib.parse,uuid
ROOT=Path(__file__).resolve().parent
E=ROOT/'evidence'; RT=ROOT/'runtime'; E.mkdir(); RT.mkdir()
REPO=Path('/Users/liubu/hx/4.uprxiao/SmartDD')
M17=REPO/'docs/里程碑/M17_多Agent编排'
D15=M17/'验收/证据/Bot-B0.9_D15_20261204/root'
HELPER=REPO/'out/native/willyou-process-identity'
PRIOR=M17/'验收/证据/并行测试/M17-T17-20261203T032204Z-9_3hc1ob/cross-driver-pairs/claude_pair.py'
BIN=Path('/Users/liubu/.local/bin/claude').resolve()
def module(name,p):
 s=importlib.util.spec_from_file_location(name,p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
cl=module('d18_claude_helper',PRIOR)
PROXY,PROXYFACTS=cl.proxy_env()
KEYS={k:os.environ.get(k,'') for k in ('RJMODEL_API_KEY','DEEPSEEK_API_KEY')}
ALLSECRET=[*KEYS.values(),*PROXY.values(),*[os.environ.get(k,'') for k in ('GEMINI_API_KEY','ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','OPENAI_API_KEY','ZHIPU_API_KEY','GLM_API_KEY')]]
red=cl.Redact(ALLSECRET)
def sha(b):return hashlib.sha256(b).hexdigest()
def utc():return datetime.now(timezone.utc).isoformat()
def dump(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(red.obj(v),ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def log(*args):print(utc(),*args,flush=True)
def inventory():
 db=Path.home()/'Library/Application Support/SmartDD/smartdd.db'
 c=sqlite3.connect(db.as_uri()+'?mode=ro',uri=True,timeout=4);c.execute('PRAGMA query_only=ON');c.row_factory=sqlite3.Row
 raw_provider={};prov=[];prof=[]
 names=lambda x:bool(re.search(r'opus|glm|deepseek|gpt-6\.1-sol|hydrogen',str(x),re.I))
 for p in c.execute("SELECT id,name,preset,endpoints,models,recommended,auth_type,identity_revision,secret_ref IS NOT NULL AS configured FROM ai_providers"):
  ms=json.loads(p['models']); eps=json.loads(p['endpoints']); raw_provider[p['id']]={'name':p['name'],'auth':p['auth_type'],'endpoints':eps,'models':ms,'revision':p['identity_revision']}
  ep={}
  for k,url in eps.items():
   if not url:continue
   u=urllib.parse.urlsplit(url);ep[k]=u.scheme+'://'+str(u.hostname)+((':'+str(u.port)) if u.port else '')+(u.path if u.path in ('','/','/v1','/anthropic') else '[configured path]')
  prov.append({'name':p['name'],'preset':p['preset'],'authType':p['auth_type'],'credentialConfigured':bool(p['configured']),'identityRevision':p['identity_revision'],'endpoints':ep,'models':[{'id':m.get('id'),'name':m.get('name'),'availability':m.get('availability'),'offline':bool(m.get('offline'))} for m in ms if names(m.get('id'))]})
 for p in c.execute("SELECT c.profile_id,p.name,c.source,c.provider_id,c.models,c.default_model,c.logged_out,c.home_visible,t.kind,t.installed FROM ai_run_configs c JOIN ai_profiles p ON p.id=c.profile_id JOIN ai_tools t ON t.id=c.tool_id ORDER BY c.sort_order"):
  ms=json.loads(p['models']);provrow=raw_provider.get(p['provider_id'])
  prof.append({'name':p['name'],'stableProfileHash':sha(p['profile_id'].encode()),'kind':p['kind'],'source':p['source'],'provider':provrow['name'] if provrow else None,'available':bool(p['installed'] and not p['logged_out']),'homeVisible':bool(p['home_visible']),'defaultModel':p['default_model'],'models':ms,'matching':[m for m in ms if names(m)]})
 c.close()
 dump(E/'profile-inventory.json',{'time':utc(),'source':'read-only AI profile and provider metadata, no secret field values queried','providers':prov,'agents':prof,'credentialPresence':{k:bool(v) for k,v in KEYS.items()},'proxyFacts':PROXYFACTS})
 return prov,prof
P,F=inventory()
routes=[
 {'label':'opus','profile':'CC·MH','provider':'Model Hub','model':'claude-opus-5-5','display':'claude-opus-5-5','base':'https://rjmodel.rjupc.com','keyEnv':'RJMODEL_API_KEY','budget':'0.30','methods':['to-spec','architect']},
 {'label':'flash','profile':'Claude Code · DeepSeek','provider':'DeepSeek','model':'deepseek-flash','display':'DeepSeek-V4.1-Flash','base':'https://api.deepseek.com/anthropic','keyEnv':'DEEPSEEK_API_KEY','budget':'0.20','methods':['implement']}
]
catalogs=[]
for key,url in [('RJMODEL_API_KEY','https://rjmodel.rjupc.com/v1/models'),('DEEPSEEK_API_KEY','https://api.deepseek.com/models')]:
 r={'url':url,'credentialPresent':bool(KEYS[key]),'generationCalls':0}
 if KEYS[key]:
  try:
   req=urllib.request.Request(url,headers={'Authorization':'Bearer '+KEYS[key],'Accept':'application/json'})
   with urllib.request.urlopen(req,timeout=12) as response:
    data=json.load(response);r['httpStatus']=response.status;ids=[m.get('id') for m in data.get('data',[]) if isinstance(m,dict)]
    r['count']=len(ids);r['matches']=[i for i in ids if isinstance(i,str) and (re.search(r'opus|glm|deepseek',i,re.I))]
  except urllib.error.HTTPError as e:r['httpStatus']=e.code
  except Exception as e:r['failureClass']=type(e).__name__
 catalogs.append(r)
dump(E/'current-catalogs.json',catalogs)
# D15 oracle is reviewed, bounded AST; freeze copy before any new model response.
OFILE=D15/'oracle.py'
if not OFILE.exists():OFILE=Path('/tmp/d15-root/oracle.py')
assert OFILE.is_file()
shutil.copyfile(OFILE,E/'frozen-oracle.py')
O=module('d18_frozen_oracle',E/'frozen-oracle.py');O.self_test()
CAT={m['method']:m for m in json.loads((D15/'catalog.json').read_text())['packages']}
fixture={'rows':[{'id':'k','label':'ROAD','enabled':False},{'id':'k','label':'Road','enabled':True},{'id':'m','label':'Trail','enabled':True},{'id':'k','label':'ROADS','enabled':True},{'id':'n','label':'roadside','enabled':True}],
 'cases':{'C1':{'query':'RO','limit':2},'C2':{'query':'','limit':2},'C3':{'query':'RO','limit':3},'C4':{'query':'zzz','limit':1}},
 'rules':{'R01':'eligible only enabled true; case-insensitive substring; empty query matches all eligible rows',
 'R02':'deduplicate by exact id AFTER eligibility; keep first eligible occurrence in original order',
 'R03':'limit integer from 1 to 2 inclusive; invalid returns {"error":"INVALID_LIMIT"}; slice only after dedup, no mutation; public successful output is an array of exact ID strings, NOT row objects'}}
def expected_one(c):
 limit=c['limit']
 if type(limit) is not int or not (1<=limit<=2):return {'error':'INVALID_LIMIT'}
 out=[];seen=set()
 for row in fixture['rows']:
  if not row['enabled'] or c['query'].casefold() not in row['label'].casefold() or row['id'] in seen:continue
  seen.add(row['id']);out.append(row['id'])
 return out[:limit]
expected_cases={k:expected_one(v) for k,v in fixture['cases'].items()}
str_array={'type':'array','items':{'type':'string'}}
def obj(props):return {'type':'object','properties':props,'required':list(props),'additionalProperties':False}
string={'type':'string'}
OPUS_SCHEMA=obj({'rules':{'type':'array','items':obj({'id':{'type':'string','enum':['R01','R02','R03']},'description':string})},'cases':obj({'C1':str_array,'C2':str_array,'C3':obj({'error':string}),'C4':str_array}),'design':obj({'choice':{'type':'string','enum':['pure','cache']},'reason':string,'publicInterface':string,'error':string}),'method_evidence':str_array})
dump(E/'opus-output-schema.json',OPUS_SCHEMA)
dump(E/'frozen-plan.json',{'time':utc(),'routes':routes,'opusFixture':fixture,'opusHostExpected':expected_cases,'flashOracleSHA256':sha((E/'frozen-oracle.py').read_bytes()),'flashTask':O.A,'newSyntheticOperationsOnly':True,'noRetry':True,'budgetIsClientEstimateNotHardMoneyCap':True})
def binding(route):
 p=next((x for x in F if x['name']==route['profile'] and x['kind']=='claude' and x['provider']==route['provider']),None)
 v=next((x for x in P if x['name']==route['provider']),None)
 if p is None or v is None or not p['available'] or route['model'] not in p['models']:return None
 m=next((m for m in v['models'] if m['id']==route['model']),None)
 if m is None or m['offline'] or m['availability'].get('claude')!='available' or v['authType']!='bearer' or v['endpoints'].get('anthropic','').rstrip('/')!=route['base'].rstrip('/'):return None
 return {'profile':p['name'],'profileHash':p['stableProfileHash'],'provider':v['name'],'providerRevision':v['identityRevision'],'modelEntry':m,'protocol':'anthropic','authType':'bearer','base':route['base']}
def json_answer(t):
 if not isinstance(t,str):return None
 t=t.strip()
 if t.startswith('```'):t=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',t,flags=re.I)
 try:
  v=json.loads(t);return v if isinstance(v,dict) else None
 except Exception:return None
def validate_route(route):
 label=route['label']; out=E/label;out.mkdir()
 b=binding(route)
 if b is None or not KEYS[route['keyEnv']]:
  result={'label':label,'status':'preflight-blocked','reason':'no matching active native profile/route or session env credential','generationCalls':0}
  dump(out/'result.json',result);return result
 work=RT/label;home=work/'home';cwd=work/'project';plugin=cwd/'.approved-skill-package';namespace='d18-'+label+'-'+uuid.uuid4().hex[:6]
 for p in [home/'claude',home/'tmp',home/'config',home/'data',home/'cache',plugin/'.claude-plugin'] :p.mkdir(parents=True,exist_ok=True)
 package={}
 for method in route['methods']:
  row=CAT[method];src=D15/row['path'];dest=plugin/'skills'/row['nativeName'];shutil.copytree(src,dest)
  assert {p.name:sha(p.read_bytes()) for p in dest.iterdir() if p.is_file()}==row['files']
  package[method]={'name':namespace+':'+row['nativeName'],'support':str(dest/'CHECKS.md'),'digest':row['packageDigest'],'marker':row['supportMarker'],'files':row['files']}
 dump(plugin/'.claude-plugin'/'plugin.json',{'name':namespace,'version':'0.1.0','description':'Private D18 synthetic role validation'})
 key=KEYS[route['keyEnv']]
 env={'PATH':str(BIN.parent)+':/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(home),'CLAUDE_CONFIG_DIR':str(home/'claude'),'TMPDIR':str(home/'tmp')+'/','XDG_CONFIG_HOME':str(home/'config'),'XDG_DATA_HOME':str(home/'data'),'XDG_CACHE_HOME':str(home/'cache'),'LANG':'en_US.UTF-8','DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL':'1','CLAUDE_CODE_DISABLE_1M_CONTEXT':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','ENABLE_TOOL_SEARCH':'false','PYTHONDONTWRITEBYTECODE':'1',**PROXY,'ANTHROPIC_BASE_URL':route['base'],'ANTHROPIC_AUTH_TOKEN':key,'ANTHROPIC_API_KEY':''}
 for n in ['ANTHROPIC_MODEL','ANTHROPIC_DEFAULT_HAIKU_MODEL','ANTHROPIC_DEFAULT_SONNET_MODEL','ANTHROPIC_DEFAULT_OPUS_MODEL','ANTHROPIC_DEFAULT_FABLE_MODEL','ANTHROPIC_SMALL_FAST_MODEL','CLAUDE_CODE_SUBAGENT_MODEL']:env[n]=route['model']
 names=[m['name'] for m in package.values()];paths=[m['support'] for m in package.values()]
 trace=[]
 try:
  bv,ev,pv=cl.run([str(BIN),'plugin','validate','--json',str(plugin)],cwd,env,HELPER,red,trace,timeout=20,hide_stdout=True);v=json.loads(bv)
  bl,el,pl=cl.run([str(BIN),'--plugin-dir',str(plugin),'plugin','list','--json'],cwd,env,HELPER,red,trace,timeout=20,hide_stdout=True);l=json.loads(bl)
  assert pv['exit']==0 and v.get('success') and set(v.get('provides',{}).get('skills',[]))==set(names)
  assert pl['exit']==0 and any(x.get('id')==namespace+'@inline' and x.get('scope')=='session' and x.get('installPath')==str(plugin) for x in l)
 except Exception as e:
  result={'label':label,'status':'preflight-blocked','reason':type(e).__name__,'generationCalls':0,'binding':b};dump(out/'preflight-trace.json',trace);dump(out/'result.json',result);return result
 dump(out/'preflight.json',{'binding':b,'fullPackageManifest':package,'nativePluginValidation':v,'nativePluginInventory':l,'trace':trace,'isolatedHome':str(home),'noDailyProviderSecretsRead':True})
 if label=='opus':
  body='Ordinary local product/architecture fixture. Apply the confirmed requirements exactly. '+json.dumps(fixture,ensure_ascii=False)+'\nCompare pure transformation with a mutable global cache; choose a structure and explain why. Confirm the public interface, error, and stable IDs. Return JSON {"rules":[{"id":"R01","description":"..."},{"id":"R02","description":"..."},{"id":"R03","description":"..."}],"cases":{"C1":...,"C2":...,"C3":...,"C4":...},"design":{"choice":"pure" or "cache","reason":"...","publicInterface":"...","error":"INVALID_LIMIT"},"method_evidence":[]}. Cases must be literal arrays of ID strings or the exact error object, never row objects. Use the supplied structured-output schema to return the object. No preamble, markdown or afterword. Do not claim running tests.'
 else:
  body=O.SPECS[O.A]+'\nReturn JSON {"code":"the single Python function as source","method_evidence":[]} only. The host uses a restricted pure AST. Use the exact agreed signature, a single function, no imports, no decorators, no identifiers starting with an underscore (including local loop variables), no attribute outside normal pure list/dict/set/string operations, no I/O. The local host will independently verify; no claim of execution.'
 prompt='Explicitly invoke each selected local Skill once via Skill tool: '+', '.join(names)+'.\nUse Read only for these exact authorized CHECKS.md files: '+', '.join(paths)+'.\n'+body+'\nFor method_evidence return only the exact receipts you actually read in the support files. Do not use any other tools, delegate, edit files, publish or perform external actions.'
 assert all(m['marker'] not in prompt for m in package.values())
 cmd=[str(BIN),'--print','--output-format','stream-json','--verbose','--model',route['model'],'--restricted','--strict-mcp-config','--setting-sources','','--no-session-persistence','--tools','Skill,Read','--permission-mode','dontAsk','--permission-prompts','none','--max-turns','10' if label=='opus' else '8','--max-budget-usd',route['budget'],'--allowedTools',*[f'Skill({x})' for x in names],*[f'Read(/{p})' for p in paths],'--plugin-dir',str(plugin),'--',prompt]
 if label=='opus':
  cmd[1:1]=['--json-schema',json.dumps(OPUS_SCHEMA,separators=(',',':'))]
 dump(out/'issued.json',{'operationId':'d18-'+label+'-'+uuid.uuid4().hex,'time':utc(),'model':route['model'],'profile':b['profile'],'promptSHA256':sha(prompt.encode()),'clientEstimateCapUSD':route['budget'],'generationCalls':1,'noRetry':True})
 (out/'prompt.txt').write_text(prompt)
 log('issued',label,route['profile'],route['model'])
 tr=[]
 try:raw,stderr,run=cl.run(cmd,cwd,env,HELPER,red,tr,timeout=135,hide_stdout=True)
 except Exception as e:
  r={'label':label,'status':'unknown','generationCalls':1,'reason':type(e).__name__,'noRetry':True};dump(out/'trace.json',tr);dump(out/'result.json',r);return r
 rows=[]
 for line in red.text(raw.decode('utf8','replace')).splitlines():
  try:x=json.loads(line)
  except Exception:continue
  if not isinstance(x,dict):continue
  m=x.get('message',{})
  if isinstance(m,dict) and isinstance(m.get('content'),list):
   for k in m['content']:
    if isinstance(k,dict) and k.get('type') in ('thinking','redacted_thinking'):k.clear();k['type']='reasoning-omitted'
  rows.append(x)
 dump(out/'native-redacted.json',rows);dump(out/'trace.json',tr)
 ini=next((r for r in rows if r.get('type')=='system' and r.get('subtype')=='init'),{})
 end=next((r for r in reversed(rows) if r.get('type')=='result'),{})
 models={r['message'].get('model') for r in rows if r.get('type')=='assistant' and isinstance(r.get('message'),dict)}-{None}
 ok=run['exit']==0 and not run['timedOut'] and end.get('subtype')=='success' and not end.get('is_error')
 session=ini.get('session_id');session_match=bool(session) and end.get('session_id')==session
 parsed=end.get('structured_output') if isinstance(end.get('structured_output'),dict) else json_answer(end.get('result'))
 calls={};returns={}
 for r in rows:
  m=r.get('message',{})
  for k in m.get('content',[]) if isinstance(m,dict) and isinstance(m.get('content'),list) else []:
   if isinstance(k,dict):
    if k.get('type')=='tool_use':calls[k.get('id')]=k
    if k.get('type')=='tool_result':returns[k.get('tool_use_id')]=k
 found_skills=[];found_files=[];unexpected=[]
 for cid,call in calls.items():
  t=call.get('name');inp=call.get('input',{});ret=returns.get(cid,{});good=bool(ret) and not ret.get('is_error')
  if t=='Skill' and inp.get('skill') in names and good:found_skills.append(inp['skill'])
  elif t=='Read' and inp.get('file_path') in paths and good and next(m['marker'] for m in package.values() if m['support']==inp['file_path']) in json.dumps(ret,ensure_ascii=False):found_files.append(inp['file_path'])
  elif label=='opus' and t=='StructuredOutput' and good:pass
  else:unexpected.append({'name':t,'input':inp,'good':good})
 actual_markers=parsed.get('method_evidence') if isinstance(parsed,dict) else None
 markers={m['marker'] for m in package.values()}
 marker_match=isinstance(actual_markers,list) and all(isinstance(x,str) for x in actual_markers) and set(actual_markers)==markers
 strict=bool(ok and session_match and ini.get('model')==route['model'] and models=={route['model']} and sorted(found_skills)==sorted(names) and sorted(found_files)==sorted(paths) and not unexpected and marker_match)
 quality={}
 if ok and parsed is not None:
  if label=='opus':
   got_cases=parsed.get('cases',{});case_pass={k:isinstance(got_cases,dict) and got_cases.get(k)==v for k,v in expected_cases.items()}
   rules=parsed.get('rules',[]);ids={r.get('id') for r in rules if isinstance(r,dict) and isinstance(r.get('description'),str) and r['description'].strip()} if isinstance(rules,list) else set()
   d=parsed.get('design',{});design_ok=isinstance(d,dict) and d.get('choice')=='pure' and d.get('error')=='INVALID_LIMIT' and isinstance(d.get('publicInterface'),str) and bool(d['publicInterface'].strip()) and isinstance(d.get('reason'),str) and bool(d['reason'].strip())
   quality={'casePass':case_pass,'caseCount':len(case_pass),'rulesMapped':sorted(ids),'designObservableFields':design_ok,'businessPass':all(case_pass.values()) and ids=={'R01','R02','R03'} and design_ok}
  else:
   score=O.run_candidate(O.A,parsed.get('code'),O.HIDDEN[O.A]);quality={'implementation':score,'businessPass':score.get('validAST') and score.get('passed')==score.get('total')==len(O.HIDDEN[O.A])}
 result={'label':label,'profile':b['profile'],'configuredOffering':route['model'],'status':'completed' if ok else 'unknown' if run['timedOut'] or not end else 'failed','nativeInitModel':ini.get('model'),'nativeAssistantModels':sorted(models),'sessionId':session,'sessionMatch':session_match,'nativeResultSubtype':end.get('subtype'),'rawResultError':end.get('is_error'),'nativeStructuredOutput':isinstance(end.get('structured_output'),dict),'generationCalls':1,'strictMethodRead':strict,'skillsCompleted':found_skills,'supportReadsCompleted':found_files,'supportReceiptMatch':marker_match,'unexpectedToolCalls':unexpected,'parsed':parsed,'quality':quality,'nativeUsage':end.get('usage'),'nativeCostEstimateUSD':end.get('total_cost_usd'),'clientEstimateCapUSD':route['budget'],'elapsedSec':run['elapsedSec'],'cleanupVerified':run.get('process',{}).get('groupAfter',{}).get('state')=='stopped','exit':run['exit'],'noRetry':True}
 dump(out/'result.json',result)
 log('result',label,result['status'],'strict',strict,'business',quality.get('businessPass'),'native',sorted(models),'cleanup',result['cleanupVerified'])
 return result
results=[]
for route in routes:
 try:result=validate_route(route)
 except Exception as ex:
  # Do not retry or switch the old request. A separate agreed fallback role stays independent.
  result={'label':route['label'],'status':'unknown-or-preflight-blocked','generationCalls':'check issued receipt','reason':type(ex).__name__,'noRetry':True};dump(E/route['label']/'runner-error.json',result);log('blocked',route['label'],type(ex).__name__)
 results.append(result);dump(E/'summary.json',{'results':results,'priorGLM':'D14 direct Model Hub Responses/Chat probes, not native Agent; current both GLM offerings unavailable for all drivers, no selected native profile','boundary':'actual Claude native configured offering on existing session credentials (not vendor upstream physical guarantee or formal production Bot acceptance); independent Flash new task, no old requests repeated; estimated cost only'})
assert red.scan(E),'credential scan failed'
log('finished, credential variant scan clean')
