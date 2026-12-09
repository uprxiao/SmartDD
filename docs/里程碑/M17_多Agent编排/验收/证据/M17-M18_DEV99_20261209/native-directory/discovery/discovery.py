from pathlib import Path
import subprocess,os,json,select,time,hashlib,signal,sys
p=Path(__file__).resolve().parent
assert str(p).startswith('/private/tmp/willyou-dev99-codex-discovery.')
assert (p/'version.txt').read_text().strip()=='codex-cli 0.173.0'
assert not (p/'result.json').exists()
allowed=['initialize','initialized','skills/list','skills/extraRoots/set']
exe=Path('/Users/liubu/.local/bin/codex'); env={'PATH':'/Users/liubu/.hermes/node/bin:/usr/bin:/bin','HOME':str(p/'home'),'CODEX_HOME':str(p/'codex'),'XDG_CONFIG_HOME':str(p/'xdg-config'),'XDG_CACHE_HOME':str(p/'xdg-cache'),'XDG_DATA_HOME':str(p/'xdg-data'),'TMPDIR':str(p/'tmp'),'LANG':'en_US.UTF-8'}
project=str((p/'project').resolve());other=str((p/'other-project').resolve());selected=str((p/'explicit/willyou-dev99-selected').resolve());hidden=str((p/'unselected/willyou-dev99-unselected').resolve());homeSkill=str((p/'home/.agents/skills/willyou-dev99-home').resolve());projectSkill=str((p/'project/.agents/skills/willyou-dev99-project').resolve())
sha=lambda f:hashlib.file_digest(f.open('rb'),'sha256').hexdigest(); skills=[Path(x)/'SKILL.md' for x in [selected,hidden,homeSkill,projectSkill]]
res={'kind':'isolated local official app-server skill discovery; no account, provider, thread, turn or actual skill consumption','version':'0.173.0','exePath':str(exe),'wrapperRealPath':str(exe.resolve()),'wrapperSHA256':sha(exe.resolve()),'env':env,'cwd':project,'schema':{n:sha(next((p/'schema').rglob(n))) for n in ['SkillsListParams.json','SkillsExtraRootsSetParams.json','SkillsListResponse.json','SkillsExtraRootsSetResponse.json','InitializeParams.json']},'fixtures':[{ 'path':str(f),'sha256':sha(f)} for f in skills],'calls':[],'events':[],'steps':[],'noProviderOrThread':True}
def save(): (p/'result.json').write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n')
save()
stderr=(p/'native-stderr.txt').open('wb'); child=None; seq=0
try:
 child=subprocess.Popen([str(exe),'app-server','--listen','stdio://'],cwd=project,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=stderr,start_new_session=True,bufsize=0);res['wrapperPid']=child.pid;save();buf=b''
 def call(method,params=None,notice=False):
  global seq,buf
  assert method in allowed
  seq+=1; ident=seq;req={'method':method};
  if not notice:req['id']=ident
  if params is not None:req['params']=params
  # This allowlist cannot issue a model turn, read account data or run tools.
  res['calls'].append(req);save();child.stdin.write((json.dumps(req,separators=(',',':'))+'\n').encode());child.stdin.flush()
  if notice:return None
  deadline=time.monotonic()+12
  while time.monotonic()<deadline:
   if b'\n' not in buf:
    ready,_,_=select.select([child.stdout],[],[],max(0,deadline-time.monotonic()));
    if not ready:raise TimeoutError(method)
    chunk=os.read(child.stdout.fileno(),65536)
    if not chunk:raise RuntimeError('server closed before '+method)
    buf+=chunk;assert len(buf)<=16*1024*1024
    continue
   line,buf=buf.split(b'\n',1)
   msg=json.loads(line)
   if msg.get('id')==ident and ('result'in msg or 'error'in msg):
    if 'error'in msg:raise RuntimeError(method+' rejected: '+str(msg['error'])[:500])
    return msg['result']
   if 'method' in msg and 'id' in msg:raise RuntimeError('unexpected server request: '+str(msg['method']))
   res['events'].append({'method':msg.get('method','unclassified'), 'hasParams':'params'in msg});save()
  raise TimeoutError(method)
 def summarize(result):
  assert isinstance(result,dict) and isinstance(result.get('data'),list)
  allRows=[]
  for item in result['data']:
   assert isinstance(item.get('skills'),list)
   matches=[{'name':s.get('name'),'path':s.get('path'),'enabled':s.get('enabled')} for s in item['skills'] if isinstance(s.get('name'),str) and s['name'].startswith('willyou-dev99-')]
   assert all(x['path'] in [str(f) for f in skills] for x in matches)
   allRows.append({'cwd':item.get('cwd'),'totalSkillCount':len(item['skills']),'synthetic':matches,'errorCount':len(item.get('errors') or [])})
  return allRows
 def listed(label,cwds):
  rows=summarize(call('skills/list',{'cwds':cwds}));res['steps'].append({'label':label,'data':rows});save();return rows
 def one(rows,name):return [x for row in rows for x in row['synthetic'] if x['name']==name]
 init=call('initialize',{'clientInfo':{'name':'willyou-local-discovery','version':'1'},'capabilities':{'experimentalApi':True}});res['initializeFields']=sorted(init.keys()) if isinstance(init,dict) else [];save();call('initialized',notice=True)
 a=listed('before-extra-root',[project]);assert not one(a,'willyou-dev99-selected') and not one(a,'willyou-dev99-unselected')
 call('skills/extraRoots/set',{'extraRoots':[selected]});b=listed('selected-extra-root',[project]);assert one(b,'willyou-dev99-selected')==[{'name':'willyou-dev99-selected','path':str(Path(selected)/'SKILL.md'),'enabled':True}];assert not one(b,'willyou-dev99-unselected')
 call('skills/extraRoots/set',{'extraRoots':[]});c=listed('removed-extra-root',[project]);assert not one(c,'willyou-dev99-selected') and not one(c,'willyou-dev99-unselected')
 d=listed('separate-project-scopes',[project,other]);res['projectScopeObserved']=d
 res['actualDiscoveryPassed']=True;save()
except BaseException as e:
 res['actualDiscoveryPassed']=False;res['error']=str(e);save()
finally:
 if child is not None:
  try:child.stdin.close()
  except Exception:pass
  try:code=child.wait(timeout=10);res['normalExit']=code
  except subprocess.TimeoutExpired:
   res['normalExit']=None;res['cleanupOwnedGroup']=child.pid;os.killpg(child.pid,signal.SIGTERM)
   try:res['cleanupExit']=child.wait(timeout=5)
   except subprocess.TimeoutExpired:os.killpg(child.pid,signal.SIGKILL);res['cleanupExit']=child.wait(timeout=5)
 stderr.close();res['originalFilesUnchanged']=all(sha(f)==n['sha256'] for f,n in zip(skills,res['fixtures']));res['finished']=True;save()
 print(json.dumps({'actualDiscoveryPassed':res.get('actualDiscoveryPassed'),'calls':[r['method'] for r in res['calls']],'steps':[s['label'] for s in res['steps']],'normalExit':res.get('normalExit'),'error':res.get('error'),'pid':res.get('wrapperPid')},ensure_ascii=False))
 sys.exit(0 if res.get('actualDiscoveryPassed') and res.get('normalExit')==0 and res['originalFilesUnchanged'] else 1)
