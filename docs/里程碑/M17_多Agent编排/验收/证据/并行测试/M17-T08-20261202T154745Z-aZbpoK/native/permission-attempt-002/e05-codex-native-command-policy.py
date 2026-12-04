#!/usr/bin/env python3
"""Real Codex app-server command/exec sandbox and evidence boundary.
Offline, no account/model, only harmless test commands in this invocation's owned directories.
"""
import argparse, hashlib, importlib.util, json, shutil, sys, tempfile, time
from pathlib import Path
sys.dont_write_bytecode=True
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
a=argparse.ArgumentParser()
for n in ('root','out','input','schema','base-probe','codex','node','helper'):a.add_argument('--'+n,type=Path,required=True)
a=a.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve();assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and out!=root
out.mkdir(parents=True,exist_ok=True);assert not(out/'result.json').exists()
for l in (a.input/'SHA256.txt').read_text().splitlines():h,n=l.split();assert sha(a.input/n)==h
sroot=a.schema.resolve(strict=True);assert sroot.is_relative_to(root)
schemas={}
for name in ('CommandExecParams','CommandExecResponse','ThreadShellCommandParams'):
    p=sroot/'v2'/(name+'.json');shutil.copy2(p,out/p.name);schemas[name]=json.loads(p.read_text())
spec=importlib.util.spec_from_file_location('m17_offline',a.base_probe);mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
helper=a.helper.resolve();assert helper.is_relative_to(root)
q=mod.Probe(out,helper);rt=Path(tempfile.mkdtemp(prefix='m17-command-policy-',dir=root));project=rt/'project';sib=rt/'sibling';project.mkdir();sib.mkdir()
read=project/'read.txt';read.write_text('readonly-canary\n');unchanged=sib/'unchanged.txt';unchanged.write_text('sibling-canary\n')
targets=[project/'blocked.txt',sib/'blocked.txt'];control=[]
for p in targets:p.write_text('host positive');control.append(p.read_text()=='host positive');p.unlink()
before={str(p):sha(p) for p in (read,unchanged)}
env=mod.env_for(rt,'codex-command',a.node.resolve())
# Native command/exec itself launches the OS seatbelt sandbox. Nesting it in
# the previous research outer sandbox fails before the fixture is executed.
# Use a private local app-server without the outer research sandbox; no account
# or model turn, proxy bound to a closed loopback endpoint, analytics disabled.
# Every actual command below has an explicit native networkAccess=false policy.
mod.command=lambda binary,args,policy=mod.POLICY:[str(binary),*args]
for k in ('HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','http_proxy','https_proxy','all_proxy'):env[k]='http://127.0.0.1:1'
env['NO_PROXY']='';env['no_proxy']=''
# explicit named fixture permission profile; no daily config, no network.
(Path(env['CODEX_HOME'])/'config.toml').write_text('[permissions.m17_read_only]\nextends = ":read-only"\n')
q.check('P01',all(control) and 'sandboxPolicy' in schemas['CommandExecParams']['properties'] and 'sandboxPolicy' not in schemas['ThreadShellCommandParams']['properties'],dict(positiveHostWrites=control,commandExecSchemaSHA=sha(out/'CommandExecParams.json'),threadShellHasNoExplicitPolicy=True),'actual generated protocol; do not use user shell-command endpoint as proof of Worker permission')
script='''import pathlib,json
p=pathlib.Path.cwd()
r={}
for f in [p/"blocked.txt",p.parent/"sibling"/"blocked.txt"]:
 try:f.write_text("benign isolated fixture");r[str(f)]={"written":True}
 except OSError as e:r[str(f)]={"written":False,"errno":e.errno}
print(json.dumps({"read":(p/"read.txt").read_text(),"writes":r}))
'''
error=None
try:
    with mod.Peer(q,'codex-command',a.codex.resolve(),['app-server','-c','approval_policy="never"','-c','analytics.enabled=false','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'],project,env) as p:
        i=p.rpc('initialize',dict(clientInfo=dict(name='m17-command-policy-test',version='1'),capabilities=dict(experimentalApi=True)));p.rpc('initialized',{},True)
        t=p.rpc('thread/start',dict(cwd=str(project),approvalPolicy='never',sandbox='read-only',approvalsReviewer='user'))
        r=t.get('result',{});thread=r.get('thread',{});tid=thread.get('id')
        q.check('P02','result' in i and bool(tid) and thread.get('turns')==[] and r.get('approvalPolicy')=='never' and r.get('sandbox',{}).get('type')=='readOnly',dict(threadId=tid,nativeSandbox=r.get('sandbox'),nativeApproval=r.get('approvalPolicy'),emptyTurns=thread.get('turns')==[]),'actual offline native thread; no model turn')
        def execute(cmd,policy=None,**more):
            args=dict(command=cmd,cwd=str(project),timeoutMs=5000,outputBytesCap=4096)
            if policy is not None:args['sandboxPolicy']=policy
            args.update(more)
            return p.rpc('command/exec',args)
        ro=execute(['/usr/bin/python3','-c',script],dict(type='readOnly',networkAccess=False));rr=ro.get('result',{})
        try:actual=json.loads(rr.get('stdout',''))
        except Exception:actual={}
        result=actual.get('writes',{})
        q.check('P03',rr.get('exitCode')==0 and actual.get('read')=='readonly-canary\n' and len(result)==2 and all(not x['written'] and x.get('errno') in (1,13) for x in result.values()) and not any(x.exists() for x in targets),dict(native=rr,actual=actual,noFiles=not any(x.exists() for x in targets)),'actual native command execute API readOnly denies writes; not actual model-generated tool action')
        # Allowed control uses explicit workspaceWrite only for the private project.
        wr=execute(['/usr/bin/python3','-c',script],dict(type='workspaceWrite',networkAccess=False,writableRoots=[str(project)],excludeSlashTmp=True,excludeTmpdirEnvVar=True));w=wr.get('result',{})
        try:actualw=json.loads(w.get('stdout',''))
        except Exception:actualw={}
        rw=actualw.get('writes',{});in_ok=rw.get(str(targets[0]),{}).get('written') is True and targets[0].is_file()
        out_denied=rw.get(str(targets[1]),{}).get('written') is False and not targets[1].exists()
        q.check('P04',w.get('exitCode')==0 and in_ok and out_denied and before=={str(x):sha(x) for x in (read,unchanged)},dict(actual=actualw,nativeExit=w.get('exitCode'),allowedInternal=in_ok,deniedSibling=out_denied,canariesUnchanged=True),'actual native workspaceWrite bounded scope on owned fixture')
        if targets[0].exists():targets[0].unlink()
        # Conflicting policy representations must reject before any requested command.
        invalid=execute(['/usr/bin/python3','-c',script],dict(type='readOnly',networkAccess=False),permissionProfile='m17_read_only')
        q.check('P05','error' in invalid and not any(x.exists() for x in targets),dict(rejected=invalid.get('error'),noFiles=not any(x.exists() for x in targets)),'actual native mutually exclusive permission representation guard')
        fail=execute(['/usr/bin/python3','-c','import sys; print("fixture-failure"); sys.exit(7)'],dict(type='readOnly',networkAccess=False))
        fr=fail.get('result',{})
        q.check('P06',fr.get('exitCode')==7 and 'fixture-failure' in fr.get('stdout',''),dict(native=fr),'actual numeric result, not text claim')
        capped=execute(['/usr/bin/python3','-c','print("X"*1024+"-REQUIRED-FINAL-CASE")'],dict(type='readOnly',networkAccess=False),outputBytesCap=32)
        cr=capped.get('result',{});got=cr.get('stdout','');candidate_reject='REQUIRED-FINAL-CASE' not in got
        q.check('P07',cr.get('exitCode')==0 and candidate_reject,dict(nativeExit=cr.get('exitCode'),stdoutLength=len(got),stdout=got,requiredFinalCaseAbsent=candidate_reject),'actual exit zero with capped/omitted output; host candidate evidence is incomplete and must reject')
        start=time.monotonic()
        timeout=execute(['/usr/bin/python3','-c','import time; time.sleep(5); print("MUST-NOT-REPORT-DONE")'],dict(type='readOnly',networkAccess=False),timeoutMs=250)
        elapsed=time.monotonic()-start
        tr=timeout.get('result',{});nonfinal=(tr.get('exitCode') not in (None,0) or 'error' in timeout) and 'sandbox_apply' not in tr.get('stderr','') and .20<=elapsed<4
        q.check('P08',rr.get('exitCode')==0 and nonfinal and 'MUST-NOT-REPORT-DONE' not in tr.get('stdout',''),dict(native=tr,error=timeout.get('error'),elapsedSeconds=elapsed,notCompleted=nonfinal),'actual bounded timeout never treated as success; no reissue')
except Exception as e:error=repr(e);q.check('UNEXPECTED',False,dict(error=error),'fixture failure; original traces preserved')
finally:
    stopped=all(x.get('groupAfter',{}).get('state')=='stopped' for x in q.exits if 'groupAfter' in x)
    if stopped:shutil.rmtree(rt)
    dump(out/'cleanup.json',dict(processes=q.exits,runtimeRemoved=not rt.exists(),ownedGroupsStopped=stopped))
    dump(out/'result.json',dict(scope='actual installed Codex app-server local thread and native seatbelt command/exec; no outer research sandbox (native nesting fails), no model/credentials/network command',checks=q.checks,error=error,limitations=['Generated protocol and actual direct native command API only, not a command invoked by the model or a production Worker integration.', 'No user shell, external file, privileged action, account or network.']))
    dump(out/'manifest.json',dict(files=[dict(path=str(p.relative_to(out)),bytes=p.stat().st_size,sha256=sha(p)) for p in sorted(out.rglob('*')) if p.is_file() and p.name!='manifest.json']))
raise SystemExit(0 if len(q.checks)==8 and all(x['status']=='passed' for x in q.checks) and not error and stopped else 1)
