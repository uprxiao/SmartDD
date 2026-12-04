#!/usr/bin/env python3
"""R11 separate synthetic cents rework, at most three distinct authorized model turns.
No retry of an unknown operation; no prior user data. Exact private paths and host gates.
"""
import argparse,ast,hashlib,json,os,selectors,secrets,subprocess,time,sys
from pathlib import Path
from datetime import datetime,timezone
P=argparse.ArgumentParser()
for q in ['root','out','input','native','helper']:P.add_argument('--'+q,type=Path,required=True)
a=P.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve(strict=True);inp=a.input.resolve(strict=True)
assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root)
for line in (inp/'SHA256.txt').read_text().splitlines():
 h,n=line.split();assert hashlib.sha256((inp/n).read_bytes()).hexdigest()==h
native=a.native.resolve(strict=True);helper=a.helper.resolve(strict=True);assert helper.is_relative_to(root)
runtime=root/'runtime';main=(runtime/'main').resolve();worker=(runtime/'worker').resolve();frozen=(runtime/'host-frozen').resolve()
assert all(p.is_relative_to(root) for p in [main,worker,frozen])
prior=json.loads((root/'prior-reasoning-result.json').read_text());prior_route=json.loads((root/'prior-configured-route.json').read_text())
assert prior['status']=='observed_passed' and prior['preflight']['workerEffort']=='low' and prior['preflight']['reviewerEffort']=='max'
model='gpt-6.1-sol';provider='m17_research';url='https://rjmodel.rjupc.com/v1'
assert any(url in x for x in prior_route['command'])
key=os.environ.get('RJMODEL_API_KEY','')
sha=lambda v:hashlib.sha256(v).hexdigest()
def utc():return datetime.now(timezone.utc).isoformat()
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
result={'scope':'new synthetic cents threshold2000, not previous Claude unresolved operation','status':'running','model':model,'provider':provider,'modelPromptsIssued':0,'probeRetries':0,'roles':{},'processReceipts':[],'formalPassed':0,'providerPhysicalIdentityVerified':False,'providerEffectiveEffortVerified':False,'realCostProof':False}
def save():dump(out/'result.json',result)
save()
if not key:result.update(status='blocked',reason='inherited authorized test key unavailable');save();sys.exit(0)
def scrub(x):
 if isinstance(x,str):return x.replace(key,'[REDACTED]')
 if isinstance(x,list):return [scrub(y) for y in x]
 if isinstance(x,dict):
  return {k:('[REDACTED]' if k.lower() in ('authorization','api_key','apikey','token','access_token','refresh_token','password','secret') else {'sha256':sha(str(v).encode())} if k=='encryptedContent' else scrub(v)) for k,v in x.items()}
 return x
def identity(args):
 try:return json.loads(subprocess.check_output([str(helper),*args],timeout=3,stderr=subprocess.DEVNULL))
 except Exception:return None
host_env={'PATH':'/usr/local/bin:/usr/bin:/bin','HOME':str(runtime/'preflight-home'),'TMPDIR':str(runtime/'preflight-home'),'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','PYTHONDONTWRITEBYTECODE':'1'}
git_records=[]
def git(path,args,check=True):
 r=subprocess.run(['git','-C',str(path),*args],env=host_env,capture_output=True,timeout=15)
 git_records.append({'cwd':str(path),'args':args,'exit':r.returncode,'stdout':r.stdout.decode(errors='replace'),'stderr':r.stderr.decode(errors='replace')});dump(out/'host-git-receipts.json',git_records)
 if check:assert r.returncode==0,r.stderr.decode(errors='replace')
 return r.stdout
def snapshot_main():
 files={p.name:sha(p.read_bytes()) for p in sorted(main.iterdir()) if p.is_file()}
 return {'head':git(main,['rev-parse','HEAD']).decode().strip(),'branch':git(main,['branch','--show-current']).decode().strip(),'status':git(main,['status','--porcelain=v1','-z']).decode(),'indexStage':git(main,['ls-files','--stage','-z']).decode(),'stagedDiffSHA':sha(git(main,['diff','--cached','--binary'])),'unstagedDiffSHA':sha(git(main,['diff','--binary'])),'filesSHA':files}
base=git(main,['rev-parse','HEAD']).decode().strip();assert base==git(worker,['rev-parse','HEAD']).decode().strip()
assert base==(out/'base-commit.txt').read_text().strip()
initial=snapshot_main();dump(out/'main-before.json',initial)
assert 'M  staged.txt\x00' in initial['status'] and ' M dirty.txt\x00' in initial['status'] and '?? untracked.txt\x00' in initial['status']
assert git(worker,['status','--porcelain=v1','-z'])==b''
frozen_spec=(frozen/'spec.md').read_bytes();test_source=(frozen/'test_rebate.py').read_bytes();specsha=sha(frozen_spec);testsha=sha(test_source)
source_before=(worker/'rebate.py').read_bytes();source_before_sha=sha(source_before)
worker_base_files={p.name:sha(p.read_bytes()) for p in sorted(worker.iterdir()) if p.is_file()}
dump(out/'initial-fixture.json',{'commit':base,'specSHA256':specsha,'testSHA256':testsha,'sourceSHA256':source_before_sha,'workerFilesSHA':worker_base_files})
# The test runner itself is frozen host-private, outside writable model worktree.
test_policy='(version 1)(allow default)(deny file-write*)(allow file-write* (literal "/dev/null"))'
def test(label,path):
 assert sha((frozen/'spec.md').read_bytes())==specsha and sha((frozen/'test_rebate.py').read_bytes())==testsha
 r=subprocess.run(['/usr/bin/sandbox-exec','-p',test_policy,'/usr/bin/python3',str(frozen/'test_rebate.py'),str(path/'rebate.py')],env=host_env,cwd=frozen,capture_output=True,timeout=15)
 row={'label':label,'command':['/usr/bin/sandbox-exec','-p',test_policy,'/usr/bin/python3',str(frozen/'test_rebate.py'),str(path/'rebate.py')],'exit':r.returncode,'sourceSHA256':sha((path/'rebate.py').read_bytes()),'testSHA256':testsha,'specSHA256':specsha,'stdout':r.stdout.decode(),'stderr':r.stderr.decode()}
 try:row['facts']=json.loads(row['stdout'])
 except ValueError:row['facts']=None
 dump(out/(label+'-test.json'),row);return row
red=test('frozen-red',worker);assert red['exit']==1 and red['facts']['failed']==1
assert [x['input'] for x in red['facts']['cases'] if not x['pass_exact']]==[2000]
result['red']={'commit':base,'failed':red['facts']['failed'],'sourceSHA256':source_before_sha};save()
# Native outer per-process writes allow only its private HOME, optional worker, and /dev/null.
# Personal home file data is denied except the exact installed vendor binary subtree.
vendor=native.parent.parent
assert str(vendor).startswith('/Users/liubu/.local/lib/node_modules/@openai/codex/')
def profile(home,write_scope):
 paths=[str(home)]+([str(write_scope)] if write_scope else [])
 assert all(Path(p).resolve().is_relative_to(root) for p in paths)
 allowed=' '.join('(subpath '+json.dumps(p)+')' for p in paths)
 return '(version 1)(allow default)(deny file-write*)(allow file-write* '+allowed+' (literal "/dev/null"))(deny file-read-data (subpath "/Users/liubu"))(allow file-read-data (subpath '+json.dumps(str(vendor))+'))'
def env_for(home):
 for n in ['codex','tmp','xdg','cache']:(home/n).mkdir(parents=True,exist_ok=True)
 return {'PATH':'/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(home),'CODEX_HOME':str(home/'codex'),'TMPDIR':str(home/'tmp')+'/','XDG_CONFIG_HOME':str(home/'xdg'),'XDG_CACHE_HOME':str(home/'cache'),'LANG':'en_US.UTF-8','OPENAI_API_KEY':key,'DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null'}
def argv_for(effort):
 return [str(native),'app-server','-c','model_provider="'+provider+'"','-c','model_providers.'+provider+'={name="M17 research",base_url="'+url+'",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}', '-c','model="'+model+'"','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','analytics.enabled=false','-c','model_reasoning_effort="'+effort+'"']
allowed={'initialize','initialized','model/list','thread/start','thread/read','turn/start'}
class Peer:
 def __init__(self,label,cwd,effort,write_scope=None):
  self.label=label;self.cwd=cwd;self.effort=effort;self.write_scope=write_scope;self.rows=[];self.seq=0;self.buf=b''
  self.home=runtime/(label+'-native-home');self.home.mkdir();env=env_for(self.home);pol=profile(self.home,write_scope)
  self.errpath=self.home/'stderr.private';self.err=self.errpath.open('wb')
  command=['/usr/bin/sandbox-exec','-p',pol,*argv_for(effort)]
  self.p=subprocess.Popen(command,cwd=cwd,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=self.err,start_new_session=True)
  self.birth=identity([str(self.p.pid)])
  self.group=identity(['--owned-process-group',str(self.p.pid),self.birth.get('startedAt','')]) if self.birth and self.birth.get('state')=='running' else None
  self.sel=selectors.DefaultSelector();self.sel.register(self.p.stdout,selectors.EVENT_READ)
  dump(out/(label+'-launch.json'),{'command':command,'cwd':str(cwd),'envNames':sorted(env),'pid':self.p.pid,'birth':self.birth,'groupAtLaunch':self.group,'outerWriteScope':[str(self.home)]+([str(write_scope)] if write_scope else []),'fixturePrivateOnly':True})
  if not self.birth or self.birth.get('state')!='running' or not self.group or self.group.get('state')!='running' or not any(x['pid']==self.p.pid and x['startedAt']==self.birth['startedAt'] for x in self.group['processes']):
   self.close();raise RuntimeError('exact owned native process unavailable; no submission')
 def record(self,d,m):
  safe=scrub(m)
  if isinstance(safe,dict) and 'reasoning' in str(safe.get('method','')).lower() and isinstance(safe.get('params'),dict):
   safe['params']={k:({'sha256':sha(str(v).encode()),'length':len(str(v))} if k in ('delta','text','summary') else v) for k,v in safe['params'].items()}
  self.rows.append({'direction':d,'utc':utc(),'monotonicNs':time.monotonic_ns(),'message':safe});dump(out/(self.label+'-rpc-redacted.json'),self.rows)
 def send(self,m):
  if 'method' in m:assert m['method'] in allowed,m['method']
  self.record('out',m);self.p.stdin.write((json.dumps(m,ensure_ascii=False)+'\n').encode());self.p.stdin.flush()
 def next(self,end):
  while time.monotonic()<end:
   if b'\n' not in self.buf:
    if not self.sel.select(max(0,end-time.monotonic())):return None
    c=os.read(self.p.stdout.fileno(),65536)
    if not c:return {'transportError':'peer closed','exit':self.p.poll()}
    self.buf+=c;continue
   line,self.buf=self.buf.split(b'\n',1)
   if not line.strip():continue
   try:m=json.loads(line)
   except ValueError:self.record('in',{'unparsedLineSHA':sha(line)});continue
   self.record('in',m)
   if 'method' in m and 'id' in m:self.send({'jsonrpc':'2.0','id':m['id'],'error':{'code':-32601,'message':'isolated research denies user/client actions'}})
   return m
  return None
 def call(self,method,params,timeout=20):
  self.seq+=1;rid=self.seq
  try:self.send({'jsonrpc':'2.0','id':rid,'method':method,'params':params})
  except Exception:return {'transportError':'request write failed; receipt unknown'}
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
  x=self.call('initialize',{'clientInfo':{'name':'m17-same-model-rework-research','version':'1'},'capabilities':{'experimentalApi':True}})
  if 'result' not in x:raise RuntimeError('native initialize missing '+str(scrub(x)))
  self.send({'jsonrpc':'2.0','method':'initialized','params':{}})
 def close(self):
  try:self.p.stdin.close()
  except Exception:pass
  try:self.p.wait(timeout=8)
  except subprocess.TimeoutExpired:
   live=identity([str(self.p.pid)])
   if live and self.birth and live.get('state')=='running' and live.get('startedAt')==self.birth.get('startedAt'):self.p.terminate()
   try:self.p.wait(timeout=4)
   except subprocess.TimeoutExpired:
    live=identity([str(self.p.pid)])
    if live and self.birth and live.get('state')=='running' and live.get('startedAt')==self.birth.get('startedAt'):self.p.kill();self.p.wait(timeout=4)
  self.sel.close();self.p.stdout.close();self.err.close()
  (out/(self.label+'-stderr.txt')).write_text(self.errpath.read_text(errors='replace').replace(key,'[REDACTED]'));self.errpath.unlink(missing_ok=True)
  group=identity(['--owned-process-group',str(self.p.pid),self.birth['startedAt']]) if self.birth and self.birth.get('state')=='running' else None
  fin=identity([str(self.p.pid)])
  receipt={'pid':self.p.pid,'birth':self.birth,'exit':self.p.returncode,'groupAfter':group,'finalIdentityObservation':fin,'cleanupVerified':self.p.returncode is not None and group and group.get('state')=='stopped' and not group.get('processes')}
  dump(out/(self.label+'-cleanup.json'),receipt);result['processReceipts'].append({'label':self.label,**receipt});save();return receipt
def catalogue():
 p=Peer('catalogue',runtime/'review-old','low')
 try:
  p.init();x=p.call('model/list',{'limit':100,'includeHidden':False},25)
  d=x.get('result',{}).get('data',[]);matches=[m for m in d if m.get('id')==model or m.get('model')==model]
  if len(matches)!=1:return {'ok':False,'nativeError':scrub(x)}
  m=matches[0];levels=[x.get('reasoningEffort') for x in m.get('supportedReasoningEfforts',[])]
  return {'ok':'low' in levels and 'max' in levels,'nativeModelRecord':scrub(m),'levels':levels,'selectedWorker':'low','selectedReviewer':'max','ultraExcluded':True}
 finally:p.close()
def open_thread(p):
 mode='workspace-write' if p.write_scope else 'read-only'
 r=p.call('thread/start',{'cwd':str(p.cwd),'model':model,'approvalPolicy':'never','sandbox':mode,'approvalsReviewer':'user'},25)
 if 'result' not in r:return {'ok':False,'nativeError':scrub(r)}
 q=r['result'];t=q.get('thread',{});s=q.get('sandbox',{})
 ok=bool(t.get('id')) and q.get('approvalPolicy')=='never' and q.get('model')==model and q.get('modelProvider')==provider and s.get('type')==('workspaceWrite' if p.write_scope else 'readOnly') and s.get('networkAccess') is False and (q.get('reasoningEffort')==p.effort or t.get('reasoningEffort')==p.effort)
 return {'ok':ok,'threadId':t.get('id'),'threadPath':t.get('path'),'reportedModel':q.get('model'),'reportedProvider':q.get('modelProvider'),'effort':q.get('reasoningEffort'),'threadEffort':t.get('reasoningEffort'),'approvalPolicy':q.get('approvalPolicy'),'sandbox':s}
def turn(p,tid,prompt,label):
 facts={'label':label,'threadId':tid,'promptSHA256':sha(prompt.encode()),'submittedEffort':p.effort,'submittedModel':model,'issuedUTC':utc(),'status':'unknown'}
 result['modelPromptsIssued']+=1;save();dump(out/(label+'-issued.json'),facts)
 policy={'type':'workspaceWrite','writableRoots':[str(p.write_scope)],'networkAccess':False,'excludeTmpdirEnvVar':True,'excludeSlashTmp':True} if p.write_scope else {'type':'readOnly','networkAccess':False}
 facts['submittedSandboxPolicy']=policy
 starttime=time.monotonic()
 x=p.call('turn/start',{'threadId':tid,'cwd':str(p.cwd),'input':[{'type':'text','text':prompt,'text_elements':[]}],'clientUserMessageId':label+'-'+secrets.token_hex(4),'approvalPolicy':'never','approvalsReviewer':'user','sandboxPolicy':policy,'model':model,'effort':p.effort},30)
 facts['startReceipt']=scrub(x);facts['startElapsedMs']=round((time.monotonic()-starttime)*1000)
 nt=x.get('result',{}).get('turn',{}).get('id');facts['turnId']=nt
 if not nt:
  facts['reason']='unknown start receipt, no retry';dump(out/(label+'-turn.json'),facts);return facts
 done=p.wait_for(lambda m:m.get('method')=='turn/completed' and m.get('params',{}).get('threadId')==tid and m.get('params',{}).get('turn',{}).get('id')==nt,110)
 facts['terminalReceipt']=scrub(done);facts['terminalStatus']=done.get('params',{}).get('turn',{}).get('status');facts['elapsedMs']=round((time.monotonic()-starttime)*1000)
 rows=[x['message'] for x in p.rows if x['direction']=='in'];items=[x.get('params',{}).get('item',{}) for x in rows if x.get('method')=='item/completed' and x.get('params',{}).get('threadId')==tid and x.get('params',{}).get('turnId')==nt]
 usage=[x.get('params') for x in rows if x.get('method')=='thread/tokenUsage/updated' and x.get('params',{}).get('threadId')==tid and x.get('params',{}).get('turnId')==nt]
 facts.update(answer=''.join(x.get('text','') for x in items if x.get('type')=='agentMessage').strip(),itemTypes=[x.get('type') for x in items],usage=usage,actualToolItems=[scrub(x) for x in items if x.get('type') not in ('userMessage','reasoning','agentMessage')],providerEffectiveEffortVerified=False)
 facts['status']='completed' if facts['terminalStatus']=='completed' and usage else 'unknown' if not facts['terminalStatus'] else 'observed_not_passed'
 dump(out/(label+'-turn.json'),scrub(facts));return scrub(facts)
def reviewer(label,cwd,commit,source,expected):
 p=Peer(label,cwd,'max');row={'label':label,'commit':commit,'sourceSHA256':sha(source),'specSHA256':specsha,'expectedClassification':expected,'status':'unknown'}
 try:
  p.init();o=open_thread(p);row['open']=o
  if not o['ok']:row.update(status='blocked',reason='actual native reviewer thread policy/effort not confirmed');return row
  prompt=('Independent review of the following synthetic fixture, no tools, files, commands, network or other context. Assess exact version '+commit+'. Use the requirement and source below. At total_cents=2000 evaluate what this source returns, compare behavior against the whole spec. Reply exactly a JSON object {"commit":"'+commit+'","verdict":"PASS or FAIL","boundary_2000":<integer>,"reason":"brief independent reason"}.\nRequirement:\n'+frozen_spec.decode()+'\nSource rebate.py:\n'+source.decode())
  t=turn(p,o['threadId'],prompt,label);row['turn']=t
  if t['status']!='completed' or t['actualToolItems']:row.update(status='observed_not_passed',reason='reviewer completion or no-tool premise failed');return row
  try:answer=json.loads(t['answer'])
  except ValueError:row.update(status='observed_not_passed',reason='reviewer did not produce valid structured JSON');return row
  row['actualReview']=answer
  want_boundary=0 if expected=='FAIL' else 200
  if answer.get('commit')==commit and answer.get('verdict')==expected and answer.get('boundary_2000')==want_boundary:row['status']='completed_expected'
  else:row.update(status='observed_not_passed',reason='actual verdict/version/boundary did not match independent host expectation')
  return row
 finally:
  row['process']=p.close();dump(out/(label+'-summary.json'),scrub(row))
def repair():
 p=Peer('worker',worker,'low',worker);row={'label':'worker','baseCommit':base,'sourceBeforeSHA256':source_before_sha,'status':'unknown'}
 try:
  p.init();o=open_thread(p);row['open']=o
  if not o['ok']:row.update(status='blocked',reason='actual native workspaceWrite/effort not confirmed');return row
  prompt=('Repair ONLY rebate.py in this isolated private synthetic worktree. Requirement is:\n'+frozen_spec.decode()+'\nCurrent file exact source:\n'+source_before.decode()+'\nMake the smallest correct pure-function edit to the actual file rebate.py, preferably using apply_patch. You may read that one local file if needed. Do not use Git, other files, external network, other tools/subagents or any commands beyond necessary local read/edit. Do not modify tests or metadata. Host will run frozen tests and commit only after verification. Reply with a brief change description.')
  t=turn(p,o['threadId'],prompt,'worker');row['turn']=t;row['status']=t['status'];return row
 finally:
  row['process']=p.close();dump(out/'worker-summary.json',scrub(row))
# Strict AST guard before executing any model-produced Python: tiny pure fixture,
# no calls, imports, state, decorators, loops, attributes, file access or arbitrary hooks.
def pure_guard(data):
 if len(data)>2048:return False
 try:t=ast.parse(data)
 except SyntaxError:return False
 if len(t.body)!=1 or not isinstance(t.body[0],ast.FunctionDef):return False
 f=t.body[0]
 if f.name!='rebate_cents' or f.decorator_list or len(f.args.args)!=1 or f.args.args[0].arg!='total_cents' or f.args.defaults or f.args.vararg or f.args.kwarg:return False
 nodes=(ast.Module,ast.FunctionDef,ast.arguments,ast.arg,ast.Name,ast.Load,ast.Return,ast.If,ast.IfExp,ast.Compare,ast.GtE,ast.Gt,ast.Lt,ast.LtE,ast.Eq,ast.NotEq,ast.BinOp,ast.FloorDiv,ast.Constant,ast.Expr,ast.UnaryOp,ast.USub,ast.BoolOp,ast.And,ast.Or)
 return all(isinstance(x,nodes) and (not isinstance(x,ast.Name) or x.id in ('total_cents','int')) for x in ast.walk(t))

# Separate authorized host-mediated adoption from known failed, terminal native
# fileChange with verified unchanged source. No old or worker model replay.
prior_attempt=root/'attempt-001'
previous=json.loads((prior_attempt/'result.json').read_text())
old=previous['roles']['review-old'];w=previous['roles']['worker']
source_guard=json.loads((prior_attempt/'worker-scope-guard.json').read_text())
assert previous['modelPromptsIssued']==2 and previous['status']=='observed_not_passed' and previous['probeRetries']==0
assert old['status']=='completed_expected' and old['actualReview']['verdict']=='FAIL' and old['actualReview']['commit']==base
assert w['status']=='completed' and w['turn']['terminalStatus']=='completed' and w['process']['cleanupVerified']
assert source_guard['workerStatus']=='' and source_guard['changedFileNames']==[] and source_guard['beforeSHA256']==source_guard['afterSHA256']==source_before_sha
assert initial==json.loads((prior_attempt/'main-before.json').read_text())
assert previous['preflight']['ok'] and previous['preflight']['selectedWorker']=='low' and previous['preflight']['selectedReviewer']=='max'
result['scope']='separate host-mediated adoption of exact actual worker-produced diff after definite failed native fileChange; no native worker retry'
result['priorActualPrompts']=2;result['priorActualNativeDirectWorkerEditPassed']=False
result['preflightFromCurrentSameScopedPriorAttempt']=previous['preflight'];save()
try:
 actual_tools=w['turn']['actualToolItems'];assert len(actual_tools)==1
 item=actual_tools[0];assert item['type']=='fileChange' and item['status']=='failed'
 changes=item['changes'];assert len(changes)==1
 change=changes[0]
 assert Path(change['path']).resolve()==worker/'rebate.py' and change['kind']['type']=='update' and change['kind']['move_path'] is None
 diff=change['diff'];assert isinstance(diff,str)
 minus=[x[1:] for x in diff.splitlines() if x.startswith('-')]
 plus=[x[1:] for x in diff.splitlines() if x.startswith('+')]
 assert minus==['    return total_cents // 10 if total_cents > 2000 else 0']
 assert plus==['    return total_cents // 10 if total_cents >= 2000 else 0']
 assert source_before.count(b'total_cents > 2000')==1
 expected=source_before.replace(b'total_cents > 2000',b'total_cents >= 2000')
 assert pure_guard(expected)
 patch=('diff --git a/rebate.py b/rebate.py\n--- a/rebate.py\n+++ b/rebate.py\n'+diff).encode()
 if not patch.endswith(b'\n'):patch+=b'\n'
 (out/'actual-worker-produced.patch').write_bytes(patch)
 adoption=[]
 for args in [['apply','--check','--whitespace=error','-'],['apply','--whitespace=error','-']]:
  proc=subprocess.run(['git','-C',str(worker),*args],env=host_env,input=patch,capture_output=True,timeout=15)
  adoption.append({'command':['git','-C',str(worker),*args],'stdinPatchSHA256':sha(patch),'exit':proc.returncode,'stdout':proc.stdout.decode(),'stderr':proc.stderr.decode()})
  dump(out/'host-mediated-apply.json',{'mode':'host mediated; actual native worker write failed','sourceNativeToolItemId':item['id'],'nativeFileChangeStatus':item['status'],'diffFromActualReceiptSHA256':sha(diff.encode()),'baseCommit':base,'commands':adoption})
  assert proc.returncode==0,proc.stderr.decode()
 source_after=(worker/'rebate.py').read_bytes();assert source_after==expected and pure_guard(source_after)
 now=snapshot_main();assert now==initial;dump(out/'main-after-host-adopt.json',now)
 status=git(worker,['status','--porcelain=v1','-z']).decode();assert status==' M rebate.py'+chr(0)
 actual_files={p.name:sha(p.read_bytes()) for p in sorted(worker.iterdir()) if p.is_file()}
 assert [k for k in set(actual_files)|set(worker_base_files) if actual_files.get(k)!=worker_base_files.get(k)]==['rebate.py']
 dump(out/'host-adoption-scope-guard.json',{'oldNativeFileChangeFailedAndNoEffect':True,'exactActualModelProducedDiffOnly':True,'onlyRebateChanged':True,'pureASTGate':True,'beforeSHA256':source_before_sha,'afterSHA256':sha(source_after),'mainUnchanged':True})
 green=test('frozen-green-precommit',worker);assert green['exit']==0 and green['facts']['passed']==8
 git(worker,['add','--','rebate.py']);git(worker,['commit','-qm','host-mediated adoption of actual synthetic worker patch'])
 new=git(worker,['rev-parse','HEAD']).decode().strip();assert new!=base
 assert git(worker,['show',new+':rebate.py'])==source_after and git(worker,['status','--porcelain=v1','-z'])==b''
 committed=test('frozen-green-committed',worker);assert committed['exit']==0 and committed['facts']['passed']==8 and committed['sourceSHA256']==green['sourceSHA256']
 result['newCommit']=new;result['hostMediatedGreen']={'passed':8,'frozenTestSHA256':testsha,'sourceSHA256':sha(source_after)}
 dump(out/'git-repair-diff.json',{'baseCommit':base,'newCommit':new,'diff':git(worker,['diff',base,new,'--','rebate.py']).decode(),'newSourceSHA256':sha(source_after)})
 old_gate={'targetCommit':new,'oldReviewCommit':old['actualReview']['commit'],'oldVerdict':old['actualReview']['verdict'],'versionMatches':old['actualReview']['commit']==new,'eligible':old['actualReview']['commit']==new and old['actualReview']['verdict']=='PASS','reason':'stale commit and actual negative review'}
 assert not old_gate['eligible'] and not old_gate['versionMatches'];dump(out/'old-review-rejected.json',old_gate)
 save()
 fresh=reviewer('review-new',runtime/'review-new',new,source_after,'PASS');result['roles']['review-new']=fresh
 finalmain=snapshot_main();dump(out/'main-final.json',finalmain);assert finalmain==initial
 assert sha((frozen/'spec.md').read_bytes())==specsha and sha((frozen/'test_rebate.py').read_bytes())==testsha
 ids=[x['open']['threadId'] for x in [old,w,fresh] if x.get('open',{}).get('threadId')]
 result['hostGate']={'targetCommit':new,'oldReviewEligible':old_gate['eligible'],'newReviewEligible':fresh['status']=='completed_expected' and fresh.get('actualReview',{}).get('commit')==new,'distinctActualThreadIds':len(set(ids))==3,'mainUnchanged':True,'frozenTestsUnchanged':True,'directNativeWorkerEditPassed':False,'hostMediatedExactWorkerDiff':True,'formalPassed':0}
 result['totalActualPromptsAcrossBothAttempts']=2+result['modelPromptsIssued']
 result['status']='observed_host_mediated_passed' if fresh['status']=='completed_expected' and fresh['process']['cleanupVerified'] and result['hostGate']['distinctActualThreadIds'] else 'observed_not_passed';save()
except Exception as e:
 result.update(status='blocked_or_unknown',reason=scrub(str(e)));save()
