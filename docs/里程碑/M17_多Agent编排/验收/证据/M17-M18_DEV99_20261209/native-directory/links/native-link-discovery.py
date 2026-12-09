from pathlib import Path
import subprocess,os,json,select,time,hashlib,signal,sys
p=Path(__file__).resolve().parent; assert str(p).startswith('/private/tmp/willyou-dev99-codex-links.');assert not (p/'result.json').exists()
exe=Path('/Users/liubu/.local/bin/codex');env={'PATH':'/Users/liubu/.hermes/node/bin:/usr/bin:/bin','HOME':str(p/'home'),'CODEX_HOME':str(p/'codex'),'XDG_CONFIG_HOME':str(p/'xdg-config'),'XDG_CACHE_HOME':str(p/'xdg-cache'),'XDG_DATA_HOME':str(p/'xdg-data'),'TMPDIR':str(p/'tmp'),'LANG':'en_US.UTF-8'}
project=str((p/'project').resolve());names={n:'willyou-dev99-managed-'+n for n in ['project','home','extra']}; links={'home':p/'home/.agents/skills'/names['home'],'project':p/'project/.agents/skills'/names['project'],'extra':p/'run/skills'/names['extra']};source={n:p/'library'/v/'SKILL.md' for n,v in names.items()}; sha=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest(); originals={n:sha(f) for n,f in source.items()}
assert all(x.is_symlink() and x.resolve()==source[n].parent.resolve() for n,x in links.items());res={'kind':'actual native discovery for ordinary authorized managed symlink/extra root; no model/role execution','version':'0.173.0','wrapperSHA256':sha(exe.resolve()),'sourceFiles':{n:{'source':str(f),'sha256':originals[n],'link':str(links[n])} for n,f in source.items()},'runs':[],'calls':[]}
def save(): (p/'result.json').write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n')
allowed={'initialize','initialized','skills/list','skills/extraRoots/set'}
def session(label,check):
 run={'label':label,'steps':[]};res['runs'].append(run);err=(p/(label+'-stderr.txt')).open('wb');ch=subprocess.Popen([str(exe),'app-server','--listen','stdio://'],cwd=project,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=err,start_new_session=True,bufsize=0);run['pid']=ch.pid;state={'id':0,'buf':b''};save()
 def call(method,params=None,notify=False):
  assert method in allowed;state['id']+=1;ident=state['id'];m={'method':method};
  if not notify:m['id']=ident
  if params is not None:m['params']=params
  res['calls'].append({'session':label,**m});save();ch.stdin.write((json.dumps(m,separators=(',',':'))+'\n').encode());ch.stdin.flush()
  if notify:return
  end=time.monotonic()+12
  while time.monotonic()<end:
   if b'\n' not in state['buf']:
    q,_,_=select.select([ch.stdout],[],[],max(0,end-time.monotonic()));assert q,method+' timeout';b=os.read(ch.stdout.fileno(),65536);assert b,'server closed';state['buf']+=b;assert len(state['buf'])<=16*1024*1024;continue
   line,state['buf']=state['buf'].split(b'\n',1);v=json.loads(line)
   if v.get('id')==ident and ('result'in v or 'error'in v):
    if 'error'in v:raise RuntimeError(str(v['error'])[:500])
    return v['result']
   if 'id'in v and 'method'in v:raise RuntimeError('unexpected native request')
  raise TimeoutError(method)
 def listskills(step):
  arr=call('skills/list',{'cwds':[project]})['data'];assert len(arr)==1;ls=arr[0]['skills'];out=[]
  for x in ls:
   if x.get('name') in names.values():
    n=next(n for n,v in names.items() if v==x['name']); raw=Path(x['path']);assert raw.resolve()==source[n].resolve();assert raw==links[n]/'SKILL.md' or raw==source[n];assert x.get('enabled') is True;out.append({'name':x['name'],'path':str(raw),'canonical':str(raw.resolve()),'enabled':True})
  run['steps'].append({'label':step,'synthetic':out,'totalSkills':len(ls),'errors':len(arr[0].get('errors') or [])});save();return {x['name'] for x in out}
 try:
  call('initialize',{'clientInfo':{'name':'willyou-local-link-discovery','version':'1'},'capabilities':{'experimentalApi':True}});call('initialized',notify=True);check(call,listskills)
 finally:
  try:ch.stdin.close()
  except Exception:pass
  try:run['normalExit']=ch.wait(timeout=10)
  except subprocess.TimeoutExpired:
   run['normalExit']=None;os.killpg(ch.pid,signal.SIGTERM)
   try:run['cleanupExit']=ch.wait(timeout=5)
   except subprocess.TimeoutExpired:os.killpg(ch.pid,signal.SIGKILL);run['cleanupExit']=ch.wait(timeout=5)
  err.close();save()
 assert run['normalExit']==0
try:
 def first(call,list):
  assert list('managed-library-links')=={names['home'],names['project']};call('skills/extraRoots/set',{'extraRoots':[str(links['extra'])]});assert list('explicit-managed-private-link')==set(names.values());call('skills/extraRoots/set',{'extraRoots':[]});assert list('clear-explicit-link')=={names['home'],names['project']}
 session('original-selected',first)
 for n in ['home','project','extra']:
  assert links[n].is_symlink() and links[n].resolve()==source[n].parent.resolve();links[n].unlink()
 assert all(sha(f)==originals[n] for n,f in source.items())
 def after(call,list):assert not list('after-selection-removed-new-isolated-server')
 session('after-remove',after);res['passed']=True
except BaseException as e:res['passed']=False;res['error']=str(e)
finally:
 res['sourceFilesUnchanged']=all(sha(f)==originals[n] for n,f in source.items());res['noModelProviderThreadOrCommand']=True;save();print(json.dumps({'passed':res['passed'],'runs':[{k:v for k,v in x.items() if k!='steps'} for x in res['runs']],'sourceUnchanged':res['sourceFilesUnchanged'],'error':res.get('error')},ensure_ascii=False));sys.exit(0 if res.get('passed') and res['sourceFilesUnchanged'] else 1)
