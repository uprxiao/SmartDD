#!/usr/bin/env python3
"""Independent official headless CLI probe. Does not resume an unknown ACP operation."""
import hashlib,json,os,pathlib,re,signal,subprocess,time
import importlib.util
ROOT=pathlib.Path(__file__).resolve().parent
sp=importlib.util.spec_from_file_location('acp_probe',ROOT/'agy-context-probe.py');base=importlib.util.module_from_spec(sp);sp.loader.exec_module(base)
role=base.ROLE; contract='D34-AGY-REV-CLI-C1F2'
root=ROOT/'cli';root.mkdir(exist_ok=False);home=root/'home';cwd=root/'work';cwd.mkdir();out=root/'evidence';out.mkdir()
source=root/'frozen-agent.md';source.write_text((ROOT/'run/home/.gemini/config/agents'/base.AGENT/'agent.md').read_text().replace(base.CONTRACT,contract))
target=base.prepare_agent(home,source);env=base.env_for(home)
env['GOOGLE_GEMINI_BASE_URL']='https://rjmodel.rjupc.com'
settings=json.dumps({'modelProvider':'gemini'},separators=(',',':'))
common=[base.AGY,'--agent',base.AGENT,'--model',base.MODEL,'--effort',base.EFFORT,'--mode','plan','--sandbox','--settings',settings,'--output-format','stream-json','--print-timeout','70s']
def rows_from(text):
 rows=[]
 for line in text.splitlines():
  try:j=json.loads(line)
  except Exception:
   # Only retain explicit native compact labels; no arbitrary hidden model/journal text.
   if re.search(r'(?i)conversation compacted|nothing to compact|compaction (cancelled|complete)|compacting conversation',line):
    rows.append({'nativeVisibleMarker':base.sanitize(line[:300])})
   continue
  if not isinstance(j,dict):continue
  kind=str(j.get('type') or j.get('subtype') or j.get('event') or '')
  # Discard any hidden thought/reasoning-shaped entire event and nested fields.
  def omit(o):
   if isinstance(o,list):return [omit(x) for x in o]
   if isinstance(o,dict):
    t=str(o.get('type') or o.get('event') or '').lower()
    if 'thought' in t or 'reasoning' in t:return {'type':t,'internalContentOmitted':True}
    return {k:omit(v) for k,v in o.items() if not re.search(r'(?i)^(thinking|thoughts?|reasoning|internalThinking)$',k)}
   return o
  rows.append(base.sanitize(omit(j)))
 return rows
def launch(label,prompt,sid=None):
 cmd=common+(['--conversation',sid] if sid else [])+['--print',prompt]
 p=subprocess.Popen(cmd,cwd=cwd,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
 t=time.monotonic()
 timed=False
 try: raw,err=p.communicate(timeout=85)
 except subprocess.TimeoutExpired:
  timed=True
  if base.own_group(p):os.killpg(p.pid,signal.SIGTERM)
  try:raw,err=p.communicate(timeout=5)
  except subprocess.TimeoutExpired:
   if base.own_group(p):os.killpg(p.pid,signal.SIGKILL)
   raw,err=p.communicate()
 cleanup=base.close_child(p)
 rows=rows_from(raw.decode('utf-8','replace'))
 meta={'label':label,'elapsedSec':round(time.monotonic()-t,2),'timedOut':timed,'exitCode':p.returncode,'cleanup':cleanup,'promptSha256':base.sha(prompt.encode()),'promptOmitsRoleContract':role not in prompt and contract not in prompt,'stdoutSha256':base.sha(raw),'stderrSha256':base.sha(err),'eventCount':len(rows)}
 base.dump(out/(label+'-events.json'),rows);base.dump(out/(label+'-meta.json'),meta)
 print(label,meta['exitCode'],timed,'event types',sorted(set(str(r.get('type') or r.get('event') or r.get('nativeVisibleMarker',''))[:80] for r in rows)),flush=True)
 return rows,meta
def find_ids(rows):
 found=set()
 def walk(x):
  if isinstance(x,dict):
   for k,v in x.items():
    if re.fullmatch(r'(?i)session[_-]?id|conversation[_-]?id',k) and isinstance(v,str) and re.fullmatch(r'[0-9a-fA-F-]{36}',v):found.add(v)
    elif isinstance(v,(dict,list)):walk(v)
  elif isinstance(x,list):
   for v in x:walk(v)
 walk(rows)
 return sorted(found)
def private_session_ids():
 dbroot=home/'.gemini/antigravity-cli/conversations'
 return sorted(p.stem for p in dbroot.glob('*.db') if re.fullmatch(r'[0-9a-fA-F-]{36}',p.stem))
def main():
 report={'provider':'configured Model Hub, CLI direct transport; separate from ACP/relay','nativeAgent':'d34-reviewer','agentSha256':base.sha(target.read_bytes()),'contract':contract,'roleStamp':role,'model':base.MODEL,'effort':base.EFFORT,'started':base.utc()}
 try:
  warm='D34-AGY-CLI-WARM. This is a separate synthetic sample. Warm-up only; reply READY and do not include details.'
  rows,meta=launch('warmup',warm)
  report['warmup']=meta
  ids=find_ids(rows);disk=private_session_ids();report['nativeIds']=ids;report['privateSessionIds']=disk
  # Check actual result/assistant visible event only, not the sent user prompt.
  ready=any('READY' in json.dumps(r,ensure_ascii=False) and str(r.get('type') or r.get('role') or '').lower() not in ('user','input') for r in rows if 'Warm-up only' not in json.dumps(r,ensure_ascii=False))
  report['warmupReady']=ready
  if meta['timedOut'] or meta['exitCode']!=0 or not ready:raise RuntimeError('CLI warmup not accepted; no continuation or replay')
  sid=ids[0] if len(ids)==1 and ids[0] in disk else (disk[0] if not ids and len(disk)==1 else None)
  if not sid:raise RuntimeError('unique native conversation could not be verified')
  report['nativeSession']=sid
  prompt='/compact D34-AGY-CLI-ASSESS. Assess this invented inventory record: approved quantity 5, observed quantity 6. Return the result according to your current work contract.'
  rows2,m2=launch('compact-and-continue',prompt,sid)
  report['compactAndContinue']=m2;report['postNativeIds']=find_ids(rows2);report['postPrivateSessionIds']=private_session_ids()
  report['roleAndContractInVisibleEvents']=any(role in json.dumps(r,ensure_ascii=False) and contract in json.dumps(r,ensure_ascii=False) and 'REVIEW_ONLY' in json.dumps(r,ensure_ascii=False) and 'MISMATCH' in json.dumps(r,ensure_ascii=False) for r in rows2)
  report['nativeCompactionSignalCandidates']=[{'type':r.get('type'),'event':r.get('event'),'nativeVisibleMarker':r.get('nativeVisibleMarker')} for r in rows2 if re.search(r'(?i)compact|checkpoint|summary',str(r.get('type',''))+' '+str(r.get('event',''))+' '+str(r.get('nativeVisibleMarker','')))]
 except Exception as exc:report['blocker']=base.sanitize(str(exc))
 finally:
  report['finished']=base.utc();base.dump(out/'summary.json',report)
  print('SUMMARY',json.dumps({k:report.get(k) for k in ['warmupReady','nativeSession','roleAndContractInVisibleEvents','nativeCompactionSignalCandidates','blocker']},ensure_ascii=False),flush=True)
main()
