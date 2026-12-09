from pathlib import Path
import os,subprocess,json,hashlib,select,time,signal,sys
root=Path(__file__).resolve().parent;assert str(root).startswith('/private/tmp/willyou-dev99-codex-guards.');assert not (root/'result.json').exists();exe='/Users/liubu/.local/bin/codex';sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest();results={'kind':'isolated actual native forced current directory and original standalone scope restrictions; no models or commands','version':'0.173.0','runs':[],'noProviderOrThread':True}
def save(): (root/'result.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
def prepare(tag):
 p=root/tag
 for d in ['home/.agents/skills','project/.agents/skills','codex','xdg-config','xdg-data','xdg-cache','tmp','library/willyou-dev99-guard-home','library/willyou-dev99-guard-project']:(p/d).mkdir(parents=True)
 paths={n:p/'library'/('willyou-dev99-guard-'+n)/'SKILL.md' for n in ['home','project']};links={n:p/n/'.agents/skills'/('willyou-dev99-guard-'+n) for n in paths}
 for n,f in paths.items():f.write_text('---\nname: willyou-dev99-guard-'+n+'\ndescription: Benign isolated text format example.\n---\nNo commands, network or actions.\n');links[n].symlink_to(f.parent,target_is_directory=True)
 return p,paths,links

def run(tag,standalone=False):
 p,paths,links=prepare(tag);before={n:sha(f) for n,f in paths.items()};argv=[exe,'app-server','--listen','stdio://'];project=str((p/'project').resolve())
 if standalone:
  # Same restrictive CLI representation used by isolateCodexProject for the ordinary standalone scope, using only this synthetic project.
  dirs=[];x=Path(project)
  while True:
   dirs.append(str(x))
   if x.parent==x:break
   x=x.parent
  argv+=['-c','projects={'+','.join(json.dumps(x)+'={trust_level="untrusted"}' for x in dirs)+'}','-c','skills.config=[{"path"='+json.dumps(str(links['project']/'SKILL.md'))+',"enabled"=false}]']
 env={'PATH':'/Users/liubu/.hermes/node/bin:/usr/bin:/bin','HOME':str(p/'home'),'CODEX_HOME':str(p/'codex'),'XDG_CONFIG_HOME':str(p/'xdg-config'),'XDG_DATA_HOME':str(p/'xdg-data'),'XDG_CACHE_HOME':str(p/'xdg-cache'),'TMPDIR':str(p/'tmp'),'LANG':'en_US.UTF-8'};r={'tag':tag,'argv':argv,'steps':[],'calls':[],'sources':{n:{'sha':before[n],'source':str(paths[n]),'link':str(links[n])} for n in paths}};results['runs'].append(r);err=(p/'stderr.txt').open('wb');child=subprocess.Popen(argv,cwd=project,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=err,start_new_session=True,bufsize=0);r['pid']=child.pid;buf=b'';seq=0;save()
 def call(method,params=None,notify=False):
  nonlocal seq,buf
  assert method in ['initialize','initialized','skills/list'];seq+=1;m={'method':method}
  if not notify:m['id']=seq
  if params is not None:m['params']=params
  r['calls'].append(m);save();child.stdin.write((json.dumps(m,separators=(',',':'))+'\n').encode());child.stdin.flush()
  if notify:return
  end=time.monotonic()+12
  while time.monotonic()<end:
   if b'\n' not in buf:
    ready,_,_=select.select([child.stdout],[],[],max(0,end-time.monotonic()));assert ready;d=os.read(child.stdout.fileno(),65536);assert d;buf+=d;assert len(buf)<=16*1024*1024;continue
   line,buf=buf.split(b'\n',1);v=json.loads(line)
   if v.get('id')==seq and ('result'in v or 'error'in v):
    if 'error'in v:raise RuntimeError(str(v['error'])[:500])
    return v['result']
   if 'id'in v and 'method'in v:raise RuntimeError('unexpected native request')
  raise TimeoutError(method)
 def listed(label,force):
  data=call('skills/list',{'cwds':[project],'forceReload':force})['data'];assert len(data)==1 and data[0]['cwd']==project and isinstance(data[0]['errors'],list);items=[{'name':x['name'],'path':x['path'],'enabled':x['enabled'],'scope':x['scope']} for x in data[0]['skills'] if x.get('name','').startswith('willyou-dev99-guard-')];assert all(Path(x['path']).resolve() in [f.resolve() for f in paths.values()] for x in items);r['steps'].append({'label':label,'synthetic':items,'errorCount':len(data[0]['errors'])});save();
  for x in items:
   assert x['scope']==('repo' if x['name'].endswith('-project') else 'user'),x
  return {x['name'] for x in items if x['enabled']}
 try:
  call('initialize',{'clientInfo':{'name':'willyou-local-guards','version':'1'},'capabilities':{'experimentalApi':True}});call('initialized',notify=True)
  if not standalone:
   assert listed('initial-current-forced-list',True)=={'willyou-dev99-guard-home','willyou-dev99-guard-project'};links['project'].unlink();assert listed('removed-link-forced-current-list',True)=={'willyou-dev99-guard-home'};r['passed']=True
  else:
   actual=listed('original-standalone-restriction',True);r['projectExcluded']='willyou-dev99-guard-project' not in actual;r['homeAvailable']='willyou-dev99-guard-home' in actual;r['passed']=r['projectExcluded'] and r['homeAvailable']
 except BaseException as e:r['passed']=False;r['error']=str(e);save()
 finally:
  child.stdin.close()
  try:r['normalExit']=child.wait(timeout=10)
  except subprocess.TimeoutExpired:
   r['normalExit']=None;os.killpg(child.pid,signal.SIGTERM)
   try:r['cleanupExit']=child.wait(timeout=5)
   except subprocess.TimeoutExpired:os.killpg(child.pid,signal.SIGKILL);r['cleanupExit']=child.wait(timeout=5)
  err.close();r['sourceUnchanged']=all(sha(paths[n])==before[n] for n in paths);save()
 return r
try:
 force=run('forced-list');assert force['passed'] and force['normalExit']==0;standalone=run('standalone-original',True);results['forcedListPassed']=force['passed'];results['standaloneOriginalPassed']=standalone['passed'];results['allNormalExit']=all(x['normalExit']==0 and x['sourceUnchanged'] for x in results['runs']);save()
except BaseException as e:results['error']=str(e);save()
print(json.dumps({k:results.get(k) for k in ('forcedListPassed','standaloneOriginalPassed','allNormalExit','error')},ensure_ascii=False));sys.exit(0 if results.get('forcedListPassed') and results.get('standaloneOriginalPassed') and results.get('allNormalExit') else 1)
