#!/usr/bin/env python3
'''D15 isolated real Claude Code via prior proven official DeepSeek Anthropic compatible route. Read-only exact selected Skill/support file only; no other tools or external actions.'''
import os,sys,uuid,time,json,re,shutil,importlib.util,secrets,hashlib,subprocess
from pathlib import Path
from native import ROOT,E,RT,REPO,CAT,sha,dump,log,utc,obj_answer,scrub
P=REPO/'docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T17-20261203T032204Z-9_3hc1ob/cross-driver-pairs/claude_pair.py';spec=importlib.util.spec_from_file_location('d15_claude_prior',P);cl=importlib.util.module_from_spec(spec);spec.loader.exec_module(cl)
BIN=Path('/Users/liubu/.local/bin/claude').resolve(); HELPER=REPO/'out/native/willyou-process-identity'; KEY=os.getenv('DEEPSEEK_API_KEY','');MODEL='deepseek-flash';ALT='deepseek-v4-pro';PROXY,PROXY_FACTS=cl.proxy_env();RED=cl.Redact([KEY,*PROXY.values()])

def content_blocks(rows):
 for r in rows:
  m=r.get('message',{})
  if not isinstance(m,dict):continue
  for c in m.get('content',[]) if isinstance(m.get('content'),list) else []:
   if isinstance(c,dict):yield c

class ClaudeRole:
 def __init__(self,label,methods,persist=False,model=MODEL):
  assert KEY and model in (MODEL,ALT);self.label=label;self.model=model;self.methods=methods;self.persist=persist;self.root=RT/label;self.root.mkdir();self.out=E/'claude'/label;self.out.mkdir(parents=True);self.home=self.root/'home';self.cwd=self.root/'project';self.plugin=self.cwd/'.d15-approved-plugin';self.session=None;self.turn_count=0;self.terminal=True;self.namespace='d15-'+label;self.package={}
  for d in [self.home/'claude',self.home/'tmp',self.home/'config',self.home/'data',self.home/'cache',self.cwd,self.plugin/'.claude-plugin']:d.mkdir(parents=True)
  self.env={'PATH':str(BIN.parent)+':/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(self.home),'CLAUDE_CONFIG_DIR':str(self.home/'claude'),'TMPDIR':str(self.home/'tmp')+'/','XDG_CONFIG_HOME':str(self.home/'config'),'XDG_DATA_HOME':str(self.home/'data'),'XDG_CACHE_HOME':str(self.home/'cache'),'LANG':'en_US.UTF-8','DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','ENABLE_TOOL_SEARCH':'false','PYTHONDONTWRITEBYTECODE':'1',**PROXY,'ANTHROPIC_BASE_URL':'https://api.deepseek.com/anthropic','ANTHROPIC_AUTH_TOKEN':KEY,'ANTHROPIC_API_KEY':'','ANTHROPIC_MODEL':model,'ANTHROPIC_DEFAULT_HAIKU_MODEL':model,'ANTHROPIC_DEFAULT_SONNET_MODEL':model,'ANTHROPIC_DEFAULT_OPUS_MODEL':model}
  for n in methods:
   src=E/CAT[n]['path'];dest=self.plugin/'skills'/CAT[n]['nativeName'];shutil.copytree(src,dest);assert {f.name:sha(f.read_bytes()) for f in dest.iterdir()}==CAT[n]['files'];self.package[n]={'name':self.namespace+':'+CAT[n]['nativeName'],'path':str(dest),'support':str(dest/'CHECKS.md'),'digest':CAT[n]['packageDigest'],'marker':CAT[n]['supportMarker']}
  if self.package:dump(self.plugin/'.claude-plugin/plugin.json',{'name':self.namespace,'version':'0.1.0','description':'D15 isolated role method candidates','author':{'name':'WillYou research'}})
  self.validated=False
 def preflight(self):
  if self.validated:return
  trace=[]
  if self.package:
   b,e,r=cl.run([str(BIN),'plugin','validate','--json',str(self.plugin)],self.cwd,self.env,HELPER,RED,trace,timeout=20,hide_stdout=True);v=json.loads(b);want={x['name'] for x in self.package.values()};assert r['exit']==0 and v.get('success') and set(v.get('provides',{}).get('skills',[]))==want,(r['exit'],v)
   b,e,r2=cl.run([str(BIN),'--plugin-dir',str(self.plugin),'plugin','list','--json'],self.cwd,self.env,HELPER,RED,trace,timeout=20,hide_stdout=True);v2=json.loads(b);assert r2['exit']==0 and any(x.get('id')==self.namespace+'@inline' and x.get('scope')=='session' and x.get('installPath')==str(self.plugin) for x in v2)
  dump(self.out/'preflight.json',{'model':self.model,'officialEndpoint':'https://api.deepseek.com/anthropic','methods':self.package,'pluginValidationTrace':RED.obj(trace),'credentialValueNeverWritten':True,'persistSyntheticSession':self.persist});self.validated=True
 def turn(self,name,body,selected=None,timeout=110,expect_support=True):
  assert self.terminal, 'prior native turn is unknown; no further prompts to this session';self.preflight();selected=self.methods if selected is None else selected;assert all(x in self.package for x in selected);self.turn_count+=1
  pk=[self.package[x] for x in selected];names=[x['name'] for x in pk];paths=[x['support'] for x in pk];prior=self.session
  # A new private session uses explicit ID; resume after terminal only. Native init and terminal IDs must match.
  if prior and self.persist:session_args=['--resume',prior]
  elif self.persist:session_args=['--session-id',str(uuid.uuid4())]
  else:session_args=['--no-session-persistence']
  pre=('Explicitly invoke each private Skill once using Skill tool: '+', '.join(names)+'.\n') if names else 'No additional Skill is selected or mounted for this task. Do not use any tool.\n'
  if paths and expect_support:pre+='Read these exact approved sibling CHECKS.md support files via Read (absolute file path) only: '+', '.join(paths)+'.\n'
  prompt=pre+body+'\nReturn one JSON object only. Do not invent actual execution, approvals or external work. For method_evidence list only the support receipts actually read in approved CHECKS.md (empty list if not read). No other tools, file edits, networking or delegation.'
  assert all(x['marker'] not in prompt for x in pk)
  named=self.out/name;named.mkdir();(named/'prompt.txt').write_text(scrub(prompt));cmd=[str(BIN),'--print','--output-format','stream-json','--verbose','--model',self.model,'--restricted','--strict-mcp-config','--setting-sources','',*session_args,'--tools','Skill,Read' if names and expect_support else 'Skill' if names else '','--permission-mode','dontAsk','--permission-prompts','none','--max-turns',str(max(5,len(names)*2+4)),'--max-budget-usd','0.15']
  if names:
   cmd.extend(['--allowedTools',*[f'Skill({x})' for x in names],*([f'Read(/{p})' for p in paths] if expect_support else [])])
  if self.package:cmd.extend(['--plugin-dir',str(self.plugin)])
  cmd.extend(['--',prompt]);issued={'name':name,'operationId':name+'-'+secrets.token_hex(5),'modelRequested':self.model,'issuedAt':utc(),'promptSHA256':sha(prompt.encode()),'promptUTF8Bytes':len(prompt.encode()),'selectedMethods':selected,'sessionBefore':prior,'explicitSessionArgs':session_args,'expectedExactSupport':paths if expect_support else [],'noRetry':True,'terminal':'unknown'};dump(named/'issued.json',issued);log('submit '+self.label+'/'+name+' (Claude) '+str(selected));trace=[];start=time.monotonic();self.terminal=False
  try:b,e,rt=cl.run(cmd,self.cwd,self.env,HELPER,RED,trace,timeout=timeout,hide_stdout=True)
  except Exception as ex:
   result={**issued,'error':str(ex),'terminal':'unknown','elapsedSeconds':round(time.monotonic()-start,3)};dump(named/'result.json',result);return result
  clean=RED.text(b.decode('utf8','replace'));rows=[]
  for line in clean.splitlines():
   try:r=json.loads(line)
   except Exception:continue
   if isinstance(r,dict):rows.append(r)
  for r in rows:
   m=r.get('message',{})
   if isinstance(m,dict):
    for c in m.get('content',[]) if isinstance(m.get('content'),list) else []:
     if isinstance(c,dict) and c.get('type') in ('thinking','redacted_thinking'):c.clear();c['type']='reasoning-omitted'
  dump(named/'native-redacted.json',RED.obj(rows));dump(named/'trace.json',RED.obj(trace));init=next((r for r in rows if r.get('type')=='system' and r.get('subtype')=='init'),{});end=next((r for r in reversed(rows) if r.get('type')=='result'),{});session=init.get('session_id') or end.get('session_id');models={r.get('message',{}).get('model') for r in rows if r.get('type')=='assistant' and isinstance(r.get('message'),dict)}-{None};terminal=rt['exit']==0 and not rt['timedOut'] and end.get('subtype')=='success' and not end.get('is_error');same=bool(session) and (not prior or not self.persist or prior==session);self.terminal=terminal and same
  if terminal and same:self.session=session
  txt=end.get('result','');structured=obj_answer(txt) if isinstance(txt,str) else None;calls={};returns={};
  for c in content_blocks(rows):
   if c.get('type')=='tool_use':calls[c.get('id')]=c
   if c.get('type')=='tool_result':returns[c.get('tool_use_id')]=c
  tool_skill=[];tool_support=[];unexpected=[]
  for cid,c in calls.items():
   t=c.get('name');inp=c.get('input',{});resp=returns.get(cid,{});ok=bool(resp) and not resp.get('is_error');
   if t=='Skill' and inp.get('skill') in names and ok:tool_skill.append(inp['skill'])
   elif t=='Read' and expect_support and inp.get('file_path') in paths and ok:
    x=next(x for x in pk if x['support']==inp['file_path']);text=json.dumps(resp,ensure_ascii=False);tool_support.append(inp['file_path']) if x['marker'] in text else unexpected.append({'name':t,'input':inp,'reason':'support receipt not in returned bytes'})
   else:unexpected.append({'name':t,'input':inp,'completed':ok})
  expected={x['marker'] for x in pk} if expect_support else set();actual=set(structured.get('method_evidence',[])) if isinstance(structured,dict) and isinstance(structured.get('method_evidence'),list) and all(isinstance(x,str) for x in structured['method_evidence']) else set();exact=terminal and same and init.get('model')==self.model and models=={self.model} and sorted(tool_skill)==sorted(names) and sorted(tool_support)==sorted(paths if expect_support else []) and not unexpected and actual==expected
  usage=end.get('usage') or {};reported_total=sum(usage.get(k,0) for k in ('input_tokens','cache_creation_input_tokens','cache_read_input_tokens','output_tokens') if isinstance(usage.get(k,0),(int,float))) if usage else None
  result={**issued,'terminal':'completed' if terminal else 'unknown' if rt['timedOut'] or not end else 'failed','qualityEligible':bool(terminal and same and structured is not None),'sessionId':session,'sessionSameAsExpected':same,'modelAtInit':init.get('model'),'nativeAssistantModels':sorted(models),'nativeResultSubtype':end.get('subtype'),'elapsedSeconds':rt['elapsedSec'],'struct':structured,'finalText':txt,'finalTextSHA256':sha(str(txt).encode()),'strictMethodConsumption':bool(exact),'skillToolsCompleted':tool_skill,'supportToolsCompleted':tool_support,'unexpectedTools':unexpected,'supportMarkersMatch':actual==expected,'usage':usage,'reportedTotalTokens':reported_total,'nativeCostEstimateUSD':end.get('total_cost_usd'),'exit':rt['exit'],'cleanupVerified':rt.get('process',{}).get('groupAfter',{}).get('state')=='stopped','process':rt.get('process',{})}
  dump(named/'result.json',result);log('done '+self.label+'/'+name+' '+result['terminal']+' strict='+str(exact)+' tokens='+str(reported_total)+' elapsed='+str(result['elapsedSeconds']));return result

def one(label,methods,body,model=MODEL,timeout=110,expect_support=True):
 try:r=ClaudeRole(label,methods,False,model);return r.turn('turn1',body,timeout=timeout,expect_support=expect_support)
 except Exception as ex:
  result={'terminal':'preflight-blocked-or-unknown','error':str(ex),'label':label,'noRetry':True};dump(E/'claude'/label/'blocked.json',result);log(label+' blocked '+str(ex));return result
