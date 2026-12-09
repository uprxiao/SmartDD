#!/usr/bin/env python3
"""Native-role adapter for a local, authorized stock-management research experiment.
No production writes, no provider credential files, no native delegation/edits. Model
files are proposed as JSON and materialized verbatim by the separate experimental host.
"""
import os,sys,json,hashlib,base64,importlib.util,uuid,re,time,subprocess,shutil,selectors,signal
from datetime import datetime,timezone
from pathlib import Path
ROOT=Path(os.environ.get('WY_D19_ROOT',Path(__file__).resolve().parents[1])).resolve()
os.environ['WY_D19_ROOT']=str(ROOT)
REPO=Path('/Users/liubu/hx/4.uprxiao/SmartDD')
E=ROOT/'evidence'; RT=ROOT/'runtime'
D15=REPO/'docs/里程碑/M17_多Agent编排/验收/证据/Bot-B0.9_D15_20261204/root'
D18=REPO/'docs/里程碑/M17_多Agent编排/验收/证据/Bot-B0.10_D18_20261204/supplement'
AGYP=REPO/'docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T17-20261203T032204Z-9_3hc1ob/cross-driver-pairs/agy_pair.py'
HELPER=REPO/'out/native/willyou-process-identity'
CLAUDE=Path('/Users/liubu/.local/bin/claude').resolve()
AGY=Path('/Users/liubu/.local/bin/agy').resolve()
NODE=Path(shutil.which('node')).resolve()
CAT={p['method']:p for p in json.loads((D15/'catalog.json').read_text())['packages']}
CFG=json.loads((E/'team-config.json').read_text())['roles']
INV=json.loads((D18/'profile-inventory.json').read_text())
def module(name,p):
 s=importlib.util.spec_from_file_location(name,p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
cl=module('reused_claude',D15/'native-claude-runner-reused.py')
agy=module('reused_agy',AGYP)
cx=module('reused_codex',ROOT/'harness/codex_peer.py')
PROXY,PROXYFACTS=cl.proxy_env()
KEYS={k:os.getenv(k,'') for k in ('RJMODEL_API_KEY','DEEPSEEK_API_KEY','GEMINI_API_KEY','ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','OPENAI_API_KEY')}
red=cl.Redact(list(KEYS.values())+list(PROXY.values()))
def utc():return datetime.now(timezone.utc).isoformat()
def sha(b):return hashlib.sha256(b).hexdigest()
def fsha(p):return sha(p.read_bytes())
def sanitized_business(x):
 if isinstance(x,dict):
  ret={}
  for k,v in x.items():
   k=red.text(str(k))
   if re.fullmatch(r'(?i)(api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|proxy[_-]?authorization|auth[_-]?token|credentials?|password|secret|secret[_-]?key|key)',k) and isinstance(v,str):ret[k]='[REDACTED]'
   elif k=='thinking' and isinstance(v,str):ret[k]={'omitted':True,'bytes':len(v.encode()),'sha256':sha(red.text(v).encode())}
   else:ret[k]=sanitized_business(v)
  return ret
 if isinstance(x,list):return [sanitized_business(v) for v in x]
 return red.text(x) if isinstance(x,str) else x
def dump(p,o):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(sanitized_business(o),ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def log(*s):print(utc(),*s,flush=True)
def parse_answer(s):
 if not isinstance(s,str):return None
 s=s.strip();s=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',s,flags=re.I).strip()
 try:j=json.loads(s);return j if isinstance(j,dict) else None
 except Exception:return None
def verify_binding(b):
 profile=next((p for p in INV['agents'] if p['name']==b['profile'] and p['kind']==b['kind'] and p['provider']==b['provider']),None)
 provider=next((p for p in INV['providers'] if p['name']==b['provider']),None)
 assert profile and profile['available'] and b['model'] in profile['models'] and provider
 m=next(x for x in provider['models'] if x['id']==b['model'])
 assert not m.get('offline') and m['availability'][b['kind']]=='available'
 return profile,provider,m
def selected(role,methods):
 want=CFG[role]['methods']
 for m in methods:
  assert m in CAT and (m in want or (m=='technical-writing-candidate' and 'technical-writing' in want)),(role,m,want)
 assert len(set(methods))==len(methods)
 return methods
def copy_packs(methods,dirp):
 rows={}
 for method in methods:
  row=CAT[method];src=D15/row['path'];dst=dirp/row['nativeName'];shutil.copytree(src,dst)
  actual={p.name:fsha(p) for p in dst.iterdir() if p.is_file() and not p.is_symlink()}
  assert actual==row['files'],(method,'package hash')
  rows[method]={'path':str(dst),'nativeName':row['nativeName'],'sha':row['packageDigest'],'files':actual,'marker':row['supportMarker'],'main':str(dst/'SKILL.md'),'support':str(dst/'CHECKS.md')}
 return rows
def exact_markers(obj,packs):
 v=obj.get('method_evidence') if isinstance(obj,dict) else None
 return isinstance(v,list) and all(isinstance(x,str) for x in v) and len(v)==len(set(v)) and set(v)=={x['marker'] for x in packs.values()}
def body_for(role,task):
 c=CFG[role]
 return ('你是本次独立物料库存管理项目的真实数字员工。团队稳定实例：'+repr(c['instanceId'])+'，角色：'+c['name']+'。\n'
  '冻结的 SOUL:\n'+c['soul']+'\n冻结的 SOP:\n'+c['sop']+'\n'
  '仅当前实验授权，其他文件/真实业务/外部服务一律不访问。只作当前具体交付；不启动子 agent、不发布、不直接改文件。'
  '实际工具限于下面授权的本地 Skill 文件读取。业务源代码请作为 JSON 中的文件内容提交，由宿主按版本无修改落盘和真实测试。'
  '严格区分模型提出的方案与宿主已运行的结果，不自报未执行测试为通过。中文业务交付，源代码可用英语标识。\n\n'+task)
def safe_rows(rows):
 # Suppress native internal reasoning content, not user-visible messages or receipts.
 for x in rows:
  m=x.get('message',{})
  if isinstance(m,dict):
   if isinstance(m.get('content'),list):
    for item in m['content']:
     if isinstance(item,dict) and item.get('type') in ('thinking','redacted_thinking'):
      item.clear();item['type']='reasoning-omitted'
 return rows
def claude_turn(label,role,methods,body,schema,out):
 b=CFG[role]['binding'];profile,provider,modelentry=verify_binding(b)
 rt=RT/label;home=rt/'home';cwd=rt/'work';plugin=cwd/'.approved-methods';ns='d19-'+label.replace('_','-')+'-'+uuid.uuid4().hex[:5]
 for d in [home/'claude',home/'tmp',home/'config',home/'cache',home/'data',plugin/'.claude-plugin']:d.mkdir(parents=True,exist_ok=True)
 pack=copy_packs(methods,plugin/'skills')
 names={m:ns+':'+p['nativeName'] for m,p in pack.items()}
 paths=[p['support'] for p in pack.values()]
 dump(plugin/'.claude-plugin/plugin.json',{'name':ns,'version':'0.1.0','description':'D19 project-specific frozen research method'})
 keyname='RJMODEL_API_KEY' if b['provider']=='Model Hub' else 'DEEPSEEK_API_KEY'
 key=KEYS[keyname]; assert key
 base=provider['endpoints']['anthropic']
 env={'PATH':str(CLAUDE.parent)+':/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(home),'CLAUDE_CONFIG_DIR':str(home/'claude'),'TMPDIR':str(home/'tmp')+'/','XDG_CONFIG_HOME':str(home/'config'),'XDG_DATA_HOME':str(home/'data'),'XDG_CACHE_HOME':str(home/'cache'),'LANG':'en_US.UTF-8','DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL':'1','CLAUDE_CODE_DISABLE_1M_CONTEXT':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','ENABLE_TOOL_SEARCH':'false','PYTHONDONTWRITEBYTECODE':'1','CLAUDE_CODE_MAX_OUTPUT_TOKENS':'22000',**PROXY,'ANTHROPIC_BASE_URL':base,'ANTHROPIC_AUTH_TOKEN':key,'ANTHROPIC_API_KEY':''}
 model=b['model']
 reduced_flash=os.environ.get('D19_FLASH_REDUCED_THINKING')=='1' and model=='deepseek-flash'
 if reduced_flash:
  env['MAX_THINKING_TOKENS']='2048'
  env['CLAUDE_CODE_MAX_OUTPUT_TOKENS']='8192'
 for n in ['ANTHROPIC_MODEL','ANTHROPIC_DEFAULT_HAIKU_MODEL','ANTHROPIC_DEFAULT_SONNET_MODEL','ANTHROPIC_DEFAULT_OPUS_MODEL','ANTHROPIC_DEFAULT_FABLE_MODEL','ANTHROPIC_SMALL_FAST_MODEL','CLAUDE_CODE_SUBAGENT_MODEL']:env[n]=model
 trace=[]
 bv,ev,pv=cl.run([str(CLAUDE),'plugin','validate','--json',str(plugin)],cwd,env,HELPER,red,trace,timeout=20,hide_stdout=True);v=json.loads(bv)
 bl,el,pl=cl.run([str(CLAUDE),'--plugin-dir',str(plugin),'plugin','list','--json'],cwd,env,HELPER,red,trace,timeout=20,hide_stdout=True);l=json.loads(bl)
 assert pv['exit']==0 and v.get('success') and set(v.get('provides',{}).get('skills',[]))==set(names.values())
 assert pl['exit']==0 and any(x.get('id')==ns+'@inline' and x.get('scope')=='session' and x.get('installPath')==str(plugin) for x in l)
 dump(out/'preflight.json',{'binding':b,'nativePluginValidation':v,'nativePluginInventory':l,'selectedCompletePacks':pack,'trace':trace,'credentialSource':keyname+' (existing session env, value never stored)','base':base,'profileSnapshot':profile['stableProfileHash']})
 prompt=('Required local methodology: invoke each exact Skill once via Skill tool: '+', '.join(names.values())+'.\n'
  'Use Read only for these exact CHECKS.md support files: '+', '.join(paths)+'.\n'+body+
  '\nReturn ONE JSON object only, not Markdown or surrounding prose. Include top-level method_evidence array with the exact receipts read from each support file, not guessed. Do not call tools outside the listed skills and support. Do not claim execution or approval not supplied.')
 assert all(p['marker'] not in prompt for p in pack.values())
 budget='1.20' if model=='claude-opus-5-5' else '0.60'
 cmd=[str(CLAUDE),'--print','--output-format','stream-json','--verbose','--model',model,'--restricted','--strict-mcp-config','--setting-sources','','--no-session-persistence','--tools','Skill,Read','--permission-mode','dontAsk','--permission-prompts','none','--max-turns',str(max(10,3*len(methods)+6)),'--max-budget-usd',budget,'--allowedTools',*[f'Skill({n})' for n in names.values()],*[f'Read(/{p})' for p in paths],'--plugin-dir',str(plugin),'--',prompt]
 if reduced_flash:cmd[1:1]=['--effort','low']
 if schema and model=='claude-opus-5-5':
  cmd[1:1]=['--json-schema',json.dumps(schema,separators=(',',':'))]
 (out/'prompt.txt').write_text(prompt);dump(out/'issued.json',{'operationId':label,'role':role,'model':model,'profile':b['profile'],'time':utc(),'inputSHA256':sha(prompt.encode()),'clientEstimateCapUSD':budget,'reducedFlashThinking':reduced_flash,'maxThinkingTokens':env.get('MAX_THINKING_TOKENS'),'maxOutputTokens':env.get('CLAUDE_CODE_MAX_OUTPUT_TOKENS'),'noAutoRetry':True})
 tr=[];raw,_,run=cl.run(cmd,cwd,env,HELPER,red,tr,timeout=240,hide_stdout=True)
 rows=[]
 for line in red.text(raw.decode('utf8','replace')).splitlines():
  try:x=json.loads(line)
  except Exception:continue
  if isinstance(x,dict):rows.append(x)
 rows=safe_rows(rows);dump(out/'native-redacted.json',rows);dump(out/'trace.json',tr)
 ini=next((x for x in rows if x.get('type')=='system' and x.get('subtype')=='init'),{})
 fin=next((x for x in reversed(rows) if x.get('type')=='result'),{})
 actualmodels={x['message'].get('model') for x in rows if x.get('type')=='assistant' and isinstance(x.get('message'),dict)}-{None}
 sid=ini.get('session_id'); identity=bool(sid and fin.get('session_id')==sid and ini.get('model')==model and actualmodels=={model})
 terminal=bool(run['exit']==0 and not run['timedOut'] and fin.get('subtype')=='success' and not fin.get('is_error'))
 ans=fin.get('structured_output') if isinstance(fin.get('structured_output'),dict) else parse_answer(fin.get('result'))
 calls={};rets={}
 for x in rows:
  msg=x.get('message',{})
  for item in msg.get('content',[]) if isinstance(msg,dict) and isinstance(msg.get('content'),list) else []:
   if not isinstance(item,dict):continue
   if item.get('type')=='tool_use':calls[item['id']]=item
   if item.get('type')=='tool_result':rets[item['tool_use_id']]=item
 realnames=[];realpaths=[];unexpected=[]
 for i,c in calls.items():
  a=c.get('input',{});r=rets.get(i,{});ok=bool(r and not r.get('is_error'));n=c.get('name')
  if n=='Skill' and a.get('skill') in names.values() and ok:realnames.append(a['skill'])
  elif n=='Read' and a.get('file_path') in paths and ok and next(p['marker'] for p in pack.values() if p['support']==a['file_path']) in json.dumps(r,ensure_ascii=False):realpaths.append(a['file_path'])
  elif n=='StructuredOutput' and schema and model=='claude-opus-5-5' and ok:pass
  else:unexpected.append({'name':n,'input':a,'good':ok})
 methodok=set(realnames)==set(names.values()) and set(realpaths)==set(paths) and not unexpected and exact_markers(ans,pack)
 clean=run['process']['groupAfter'].get('state')=='stopped' and not run['process']['groupAfter'].get('processes') and run['exit'] is not None
 status='passed-native-artifact' if terminal and identity and methodok and ans is not None and clean else ('unknown' if run['timedOut'] or not fin else 'terminal-not-accepted')
 return {'status':status,'nativeTerminal':terminal,'modelIdentity':identity,'nativeSession':sid,'actualModels':sorted(actualmodels),'methodConsumption':methodok,'readSkillNames':realnames,'readSupportPaths':realpaths,'unexpectedTools':unexpected,'resultKind':fin.get('subtype'),'resultError':fin.get('is_error'),'nativeStructuredOutput':isinstance(fin.get('structured_output'),dict),'artifact':ans,'usage':fin.get('usage'),'clientEstimatedUSD':fin.get('total_cost_usd'),'elapsedSec':run['elapsedSec'],'cleanupVerified':clean,'cleanup':run['process']['groupAfter']}
def codex_turn(label,role,methods,body,schema,out):
 b=CFG[role]['binding'];profile,provider,modelentry=verify_binding(b)
 peer=None;r={}
 cx.EFFORT=os.environ.get('D19_CODEX_EFFORT','high');assert cx.EFFORT in ('medium','high')
 try:
  peer=cx.Peer(label);peer.start(methods)
  r=peer.turn('turn1',body+'\nReturn exactly the requested object with method_evidence. Do not call tools except the predeclared exact cat reads. Submit code text only; host materializes and tests.',methods,True,240)
 finally:
  if peer:peer.close()
 # Original replayable RPC evidence kept under evidence/native/label.
 pp=E/'native'/label
 clean=json.loads((pp/'cleanup.json').read_text()).get('cleanupVerified') if (pp/'cleanup.json').exists() else False
 meta=json.loads((pp/'preflight.json').read_text()) if (pp/'preflight.json').exists() else {}
 identity=meta.get('threadMeta',{}).get('model')==b['model'] and meta.get('threadMeta',{}).get('modelProvider')=='m17_research'
 terminal=r.get('terminal')=='completed'
 status='passed-native-artifact' if terminal and identity and r.get('strictMethodConsumption') and r.get('qualityEligible') and clean else ('unknown' if r.get('terminal')=='unknown' else 'terminal-not-accepted')
 # Check that all model-issued commands were plain cat of exact authorized paths; no hidden extra shell commands.
 # Native read-only sandbox blocks writes; guard below validates reported actual completed commands.
 import shlex
 declared={x['path'] for x in r.get('approvedFiles',[])}
 suspicious=[]
 for cmd in r.get('commandReceipts',[]):
  c=cmd.get('command','')
  # App server metadata may report shell wrapper; parse its final -lc argument.
  try:
   args=shlex.split(c)
   if args and Path(args[0]).name in ('zsh','bash','sh') and '-lc' in args:args=shlex.split(args[args.index('-lc')+1])
   # multiple plain cat commands separated by &&/; permitted only if every component uses exact paths.
   chunks=[];a=[]
   for t in args:
    if t in ('&&',';'):chunks.append(a);a=[]
    else:a.append(t)
   if a:chunks.append(a)
   if not chunks or any(not ch or Path(ch[0]).name!='cat' or any(x not in declared for x in ch[1:]) for ch in chunks):suspicious.append(c)
  except Exception:suspicious.append(c)
 # Prior native runner recognizes exact reads; stricter plain command check is documented separately.
 # Some executors wrap commands in path quoting, but any extra shell action makes artifact ineligible.
 if suspicious: status='terminal-not-accepted'
 return {'status':status,'nativeTerminal':terminal,'modelIdentity':identity,'nativeSession':r.get('threadId'),'nativeTurnId':r.get('turnId'),'actualModels':[b['model']] if identity else [],'methodConsumption':bool(r.get('strictMethodConsumption') and not suspicious),'actualMethodsRead':r.get('actualMethodsRead'),'extraCommandGuard':suspicious,'nativeEvidence':str(pp.relative_to(E)),'selectedEffort':cx.EFFORT,'artifact':r.get('structuredOutput'),'usage':r.get('turnTokenDelta'),'elapsedSec':r.get('elapsedSeconds'),'cleanupVerified':clean,'nativeStatus':r.get('terminal')}
def get_line(p,seconds=8):
 s=selectors.DefaultSelector();s.register(p.stdout,selectors.EVENT_READ)
 try:
  if not s.select(seconds):raise RuntimeError('relay response timeout')
  line=p.stdout.readline()
  if not line:raise RuntimeError('relay closed')
  return json.loads(line)
 finally:s.close()
def agy_turn(label,role,methods,body,schema,out):
 b=CFG[role]['binding'];profile,provider,modelentry=verify_binding(b)
 rt=RT/label;rt.mkdir();cwd=rt/'work';cwd.mkdir()
 key=KEYS['RJMODEL_API_KEY'];assert key
 env,config,pfacts,pvalues=agy.env_for(rt,key)
 pack=copy_packs(methods,config/'skills')
 allowed={}
 for name,x in pack.items():
  for kind in ('main','support'):
   p=Path(x[kind]).resolve();allowed[name+'/'+kind]=(p,fsha(p))
 relayenv={**env,'D19_GEMINI_ENDPOINT':provider['endpoints']['gemini']}
 relay=subprocess.Popen([str(NODE),str(ROOT/'harness/relay.cjs')],env=relayenv,cwd=cwd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
 relaybirth=cl.helper_json(HELPER,[str(relay.pid)]);ac=None;diag={};cleanup={};sid=None
 try:
  ready=get_line(relay);assert ready.get('ready')
  env['GOOGLE_GEMINI_BASE_URL']=ready['endpoint']
  cmd=[str(AGY),'acp','--gemini-dir',str(config),'--app-data-dir','antigravity-acp','--disable-telemetry=true','--include-default-customizations=false','--sandbox=true']
  p=subprocess.Popen(cmd,cwd=cwd,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
  ac=agy.ACP(p,HELPER,red)
  assert ac.birth.get('state')=='running' and ac.initialGroup.get('state')=='running'
  _,i=ac.call('initialize',{'protocolVersion':1,'clientInfo':{'name':'willyou-d19-stock','version':'1'},'clientCapabilities':{}},20)
  assert i.get('result',{}).get('protocolVersion')==1 and 'gemini-api-key' in [x.get('id') for x in i['result'].get('authMethods',[])]
  _,au=ac.call('authenticate',{'methodId':'gemini-api-key'},20);assert 'result'in au
  _,s=ac.call('session/new',{'cwd':str(cwd),'mcpServers':[]},35);sr=s.get('result',{});sid=sr.get('sessionId');assert sid
  mo=next(x for x in sr.get('configOptions',[]) if x.get('category')=='model' or x.get('id')=='model')
  assert any(x.get('value')==b['model'] for x in mo.get('options',[]))
  if mo.get('currentValue')!=b['model']:
   _,ch=ac.call('session/set_config_option',{'sessionId':sid,'configId':mo['id'],'value':b['model']},20)
   sel=next(x for x in ch.get('result',{}).get('configOptions',[]) if x.get('id')==mo['id'])
   assert sel.get('currentValue')==b['model']
  else:sel=mo
  ac.allowedSkills=allowed;ac.allowedSession=sid
  docs='\n'.join(f'{name}: {path}' for name,(path,h) in allowed.items())
  prompt='Read the exact approved local Skill main and support files via read_file. Use no other tools or agents. Required actual reads:\n'+docs+'\n'+body+'\nReturn exactly one JSON object (no Markdown or prose outside it), include method_evidence array containing only actual exact support receipts. No external actions; do not invent execution.'
  assert all(x['marker'] not in prompt for x in pack.values())
  dump(out/'preflight.json',{'binding':b,'modelSelected':sel,'completeSelectedPacks':pack,'credentialSource':'RJMODEL_API_KEY existing session env → native GEMINI_API_KEY; no value stored','route':'existing WillYou Gemini relay → '+provider['endpoints']['gemini'],'sourceProfile':profile['stableProfileHash'],'proxy':pfacts})
  (out/'prompt.txt').write_text(prompt);dump(out/'issued.json',{'operationId':label,'role':role,'model':b['model'],'nativeSession':sid,'time':utc(),'inputSHA256':sha(prompt.encode()),'noAutoRetry':True})
  t=time.monotonic();rid,response=ac.call('session/prompt',{'sessionId':sid,'prompt':[{'type':'text','text':prompt}]},240)
  updates=agy.updates(ac,sid);txt=''.join(u.get('content',{}).get('text','') for u in updates if u.get('sessionUpdate')=='agent_message_chunk')
  rr=response.get('result',{});ans=parse_answer(txt)
  events=[u for u in updates if u.get('sessionUpdate') in ('tool_call','tool_call_update')]
  grants=[g for g in ac.permissionDecisions if g['choice']=='allow_once']
  completed={g['matchedSkill'] for g in grants if any(u.get('toolCallId')==g['toolCallId'] and u.get('status')=='completed' for u in events)}
  denied=[g for g in ac.permissionDecisions if g['choice']!='allow_once']
  # Require every exact authorized path through the same prior ACP permission guard and actual terminal tool event.
  methodsok=completed==set(allowed) and len(grants)==len(allowed) and not denied and exact_markers(ans,pack)
  relay.stdin.write('diag\n');relay.stdin.flush();diag=get_line(relay).get('diagnostics',{})
  terminal=rr.get('stopReason')=='end_turn'
  identity=sel.get('currentValue')==b['model'] and diag.get('credentialMatched') is True and diag.get('httpStatus')==200 and diag.get('count',0)>=1
  returnvalue={'status':'pending-cleanup','nativeTerminal':terminal,'modelIdentity':identity,'nativeSession':sid,'actualModels':[b['model']] if identity else [],'methodConsumption':methodsok,'actualReadSet':sorted(completed),'expectedReadSet':sorted(allowed),'permissions':ac.permissionDecisions,'toolEvents':events,'stopReason':rr.get('stopReason'),'artifact':ans,'usage':rr.get('usage'),'elapsedSec':round(time.monotonic()-t,3),'nativeRelayDiagnostics':diag,'responseError':response.get('error') or response.get('transportError')}
  if not terminal: returnvalue['status']='unknown' if 'transportError' in response else 'terminal-not-accepted'
  elif identity and methodsok and ans is not None:returnvalue['status']='passed-native-artifact'
  else:returnvalue['status']='terminal-not-accepted'
 except Exception as exc:
  returnvalue={'status':'unknown' if (out/'issued.json').exists() else 'preflight-blocked','error':red.text(str(exc)),'nativeSession':sid,'nativeRelayDiagnostics':diag}
 finally:
  if ac:
   cleanup=ac.close()
   # Keep visible message/tool evidence while omitting internal thoughts.
   for event in ac.events:
    u=event.get('message',{}).get('params',{}).get('update',{})
    if isinstance(u,dict) and ('thought' in str(u.get('sessionUpdate','')).lower() or 'reason' in str(u.get('sessionUpdate','')).lower()):u.pop('content',None);u['internalContentOmitted']=True
   dump(out/'native-redacted.json',ac.events);dump(out/'native-cleanup.json',cleanup)
  try:
   if relay.poll() is None:relay.stdin.write('close\n');relay.stdin.flush();relay.stdin.close()
   relay.wait(timeout=7)
  except Exception:
   if relay.poll() is None:relay.terminate();relay.wait(timeout=6)
  relaygroup=cl.helper_json(HELPER,['--owned-process-group',str(relay.pid),relaybirth.get('startedAt','')]) if relaybirth.get('state')=='running' else {'state':'unknown'}
  dump(out/'relay-cleanup.json',{'pid':relay.pid,'exit':relay.poll(),'groupAfter':relaygroup,'diagnostics':diag})
  clean=bool(cleanup.get('groupAfter',{}).get('state')=='stopped' and relaygroup.get('state')=='stopped')
  returnvalue['cleanupVerified']=clean
  if returnvalue['status']=='passed-native-artifact' and not clean:returnvalue['status']='terminal-not-accepted'
 return returnvalue
def dispatch(label,role,methods,task,schema=None):
 assert re.fullmatch(r'[a-z0-9][a-z0-9-]{1,65}',label) and role in CFG
 selected(role,methods)
 out=E/'turns'/label;out.mkdir(parents=True,exist_ok=False)
 (out/'task.txt').write_text(task)
 if schema:dump(out/'output-schema.json',schema)
 b=CFG[role]['binding'];body=body_for(role,task)
 dump(out/'request.json',{'operationId':label,'role':role,'stableInstance':CFG[role]['instanceId'],'binding':b,'selectedMethods':methods,'issuedAt':utc(),'bodySHA256':sha(body.encode()),'noRetryOfUnknown':True})
 log('begin',label,role,b['profile'],b['model'],'methods',methods)
 t=time.monotonic()
 try:
  f={'antigravity':agy_turn,'claude':claude_turn,'codex':codex_turn}[b['kind']]
  result=f(label,role,methods,body,schema,out)
 except Exception as e:
  result={'status':'unknown' if (out/'issued.json').exists() else 'preflight-blocked-or-driver-error','errorType':type(e).__name__,'error':red.text(str(e))}
 result.update(operationId=label,role=role,instanceId=CFG[role]['instanceId'],configuredBinding=b,selectedMethods=methods,wallSec=round(time.monotonic()-t,3),completedAt=utc())
 dump(out/'result.json',result)
 log('end',label,result.get('status'),'skills',result.get('methodConsumption'),'identity',result.get('modelIdentity'),'cleanup',result.get('cleanupVerified'),'sec',result['wallSec'])
 return result
if __name__=='__main__':
 label,role,methods,tf,*rest=sys.argv[1:]
 task=Path(tf).read_text();schema=json.loads(Path(rest[0]).read_text()) if rest else None
 r=dispatch(label,role,methods.split(',') if methods else [],task,schema)
 sys.exit(0 if r['status']=='passed-native-artifact' else 2)
