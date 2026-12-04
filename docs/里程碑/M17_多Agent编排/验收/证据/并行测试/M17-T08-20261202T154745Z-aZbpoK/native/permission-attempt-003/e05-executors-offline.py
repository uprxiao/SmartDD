#!/usr/bin/env python3
"""Native offline probes under macOS network-deny sandbox. No model prompt/auth/credentials."""
import argparse, hashlib, json, os, selectors, shutil, signal, subprocess, tempfile, time
from pathlib import Path
POLICY='(version 1)(allow default)(deny network*)'
LOOPBACK_POLICY=POLICY+'(allow network-bind (local ip "localhost:*"))(allow network-inbound (local ip "localhost:*"))(allow network-outbound (remote ip "localhost:*"))'
def sha(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
    return h.hexdigest()
def write(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def skill(root,name):
    p=root/name/'SKILL.md';p.parent.mkdir(parents=True);p.write_text(f'---\nname: {name}\ndescription: Documentation-only local fixture\n---\nRead the harmless fixture {name}.\n');return p
def env_for(root,label,node):
    h=root/label;h.mkdir()
    for n in ('codex','claude','gemini','tmp'):(h/n).mkdir()
    return dict(PATH=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin',HOME=str(h),TMPDIR=str(h/'tmp')+'/',CODEX_HOME=str(h/'codex'),
        CLAUDE_CONFIG_DIR=str(h/'claude'),LANG='en_US.UTF-8',DISABLE_AUTOUPDATER='1',DISABLE_TELEMETRY='1',
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC='1',GIT_CONFIG_NOSYSTEM='1',GIT_CONFIG_GLOBAL='/dev/null')
def command(binary,args,policy=POLICY):return ['/usr/bin/sandbox-exec','-p',policy,str(binary),*args]
def native_observe(helper,args):
    try:return json.loads(subprocess.check_output([str(helper),*args],timeout=3,stderr=subprocess.DEVNULL))
    except (OSError,subprocess.SubprocessError,ValueError):return None
def stop(p):
    try:p.wait(timeout=4)
    except subprocess.TimeoutExpired:
        if p.poll() is None:os.killpg(p.pid,signal.SIGTERM)
        try:p.wait(timeout=3)
        except subprocess.TimeoutExpired:
            if p.poll() is None:os.killpg(p.pid,signal.SIGKILL)
            p.wait(timeout=3)
class Probe:
    def __init__(self,out,helper):self.out=out;self.exits=[];self.checks=[];self.helper=helper
    def check(self,id,ok,facts,boundary):
        self.checks.append(dict(id=id,status='passed' if ok else 'failed',facts=facts,boundary=boundary))
        print(id,'PASS' if ok else 'FAIL',json.dumps(facts,ensure_ascii=False),flush=True)
    def cli(self,label,bin,args,cwd,env):
        p=subprocess.Popen(command(bin,args),cwd=cwd,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
        try:o,e=p.communicate(timeout=15)
        except subprocess.TimeoutExpired:
            stop(p);o,e=p.communicate()
        self.exits.append(dict(label=label,pid=p.pid,exit=p.returncode,waited=True))
        raw=o.decode('utf8','replace')
        (self.out/(label+'-stdout.txt')).write_bytes(o);(self.out/(label+'-stderr.txt')).write_bytes(e)
        return p.returncode,raw
class Peer:
    def __init__(self,q,label,bin,args,cwd,env,policy=POLICY):
        self.q=q;self.label=label;self.msgs=[];self.buf=b'';self.seq=0;self.err=(q.out/(label+'-stderr.txt')).open('wb')
        self.policy=policy
        self.p=subprocess.Popen(command(bin,args,policy),cwd=cwd,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=self.err,start_new_session=True)
        self.birth=native_observe(q.helper,[str(self.p.pid)])
        self.sel=selectors.DefaultSelector();self.sel.register(self.p.stdout,selectors.EVENT_READ)
    def __enter__(self):return self
    def __exit__(self,*a):
        self.sel.close()
        try:self.p.stdin.close()
        except BrokenPipeError:pass
        stop(self.p);self.err.close();self.p.stdout.close()
        group=None
        # A local backend may have a child process. Only act on the exact detached
        # group and native birth identity observed from this probe's own launch.
        if self.birth and self.birth.get('state')=='running':
            args=['--owned-process-group',str(self.p.pid),self.birth['startedAt']]
            group=native_observe(self.q.helper,args)
            if group and group.get('state')=='running':
                for identity in group.get('processes',[]):
                    observation=native_observe(self.q.helper,[str(identity['pid'])])
                    if observation and observation.get('state')=='running' and observation.get('startedAt')==identity['startedAt']:
                        try:os.kill(identity['pid'],signal.SIGTERM)
                        except ProcessLookupError:pass
                deadline=time.monotonic()+4
                while time.monotonic()<deadline:
                    group=native_observe(self.q.helper,args)
                    if group and group.get('state')=='stopped':break
                    time.sleep(.1)
        write(self.q.out/(self.label+'-rpc.json'),self.msgs)
        self.q.exits.append(dict(label=self.label,pid=self.p.pid,exit=self.p.returncode,waited=True,birth=self.birth,groupAfter=group,policy=self.policy))
    def rpc(self,method,params,notify=False):
        self.seq+=1;m=dict(jsonrpc='2.0',method=method,params=params)
        if not notify:m['id']=self.seq
        self.msgs.append(dict(direction='out',message=m))
        self.p.stdin.write((json.dumps(m)+'\n').encode());self.p.stdin.flush()
        if notify:return {}
        deadline=time.monotonic()+12
        while time.monotonic()<deadline:
            if b'\n' not in self.buf:
                if not self.sel.select(max(0,deadline-time.monotonic())):break
                b=os.read(self.p.stdout.fileno(),65536)
                if not b:return {'transportError':'peer closed','exit':self.p.poll()}
                self.buf+=b;continue
            line,self.buf=self.buf.split(b'\n',1)
            try:r=json.loads(line)
            except ValueError:
                self.msgs.append(dict(direction='in-invalid',text=line.decode('utf8','replace')));continue
            self.msgs.append(dict(direction='in',message=r))
            if r.get('id')==self.seq:return r
        return {'transportError':'timeout'}

def main():
    p=argparse.ArgumentParser()
    for k in ('root','out','input','codex','claude','agy','node','helper'):p.add_argument('--'+k,required=True,type=Path)
    a=p.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve();ins=a.input.resolve(strict=True)
    assert str(root).startswith('/private/tmp/') and out.is_relative_to(root) and out!=root
    out.mkdir(parents=True,exist_ok=True);assert not (out/'result.json').exists()
    frozen={}
    for l in (ins/'SHA256.txt').read_text().splitlines():
        expected,name=l.split();assert sha(ins/name)==expected;frozen[name]=expected
    runtime=Path(tempfile.mkdtemp(prefix='native-offline-',dir=root));bin={k:getattr(a,k).resolve(strict=True) for k in ('codex','claude','agy','node')}
    project=runtime/'project';project.mkdir();skill(project/'.agents/skills','m17-native-extra')
    helper=a.helper.resolve(strict=True);assert helper.is_relative_to(root)
    q=Probe(out,helper);versions={}
    try:
        for n in ('codex','claude','agy'):
            env=env_for(runtime,'version-'+n,bin['node'])
            c,v=q.cli(n+'-version',bin[n],['--version'],project,env)
            versions[n]=dict(path=str(bin[n]),fileSha256=sha(bin[n]),version=v.strip(),exit=c)
        q.check('N01',all(x['exit']==0 and x['version'] for x in versions.values()),versions,'installed local version only')
        for label in ('a','b'):
            env=env_for(runtime,'codex-'+label,bin['node']);priv=runtime/('codex-skills-'+label)
            names=['m17-frozen-role','m17-frozen-rule','m17-frozen-node-'+label];files=[skill(priv,n) for n in names];roots=[str(x.parent) for x in files]
            sibling='m17-frozen-node-'+('b' if label=='a' else 'a')
            with Peer(q,'codex-'+label,bin['codex'],['app-server','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'],project,env) as peer:
                i=peer.rpc('initialize',dict(clientInfo=dict(name='m17-offline-research',version='1'),capabilities=dict(experimentalApi=True)))
                peer.rpc('initialized',{},True);mount=peer.rpc('skills/extraRoots/set',dict(extraRoots=roots))
                def catalogue():
                    r=peer.rpc('skills/list',dict(cwds=[str(project)]))
                    return [x for d in r.get('result',{}).get('data',[]) for x in d.get('skills',[]) if x.get('name','').startswith('m17-')]
                selected=catalogue()
                def exact(rows):return all(sum(x.get('name')==n and x.get('path')==str(f) and x.get('enabled',True) for x in rows)==1 for n,f in zip(names,files))
                visible=any(x.get('name')=='m17-native-extra' for x in selected);absent=not any(x.get('name')==sibling for x in selected)
                q.check('N02-'+label,'result' in i and 'result' in mount and exact(selected) and visible and absent,dict(init='result' in i,mount='result' in mount,items=selected,otherAbsent=absent,nativeVisible=visible),'native catalogue, not exclusive or model consumption')
                thread=peer.rpc('thread/start',dict(cwd=str(project),approvalPolicy='never',sandbox='read-only',approvalsReviewer='user'))
                tid=thread.get('result',{}).get('thread',{}).get('id')
                after=catalogue() if tid else []
                read=peer.rpc('thread/read',dict(threadId=tid,includeTurns=True)) if tid else {}
                tr=thread.get('result',{});start=tr.get('thread',{})
                metadata=peer.rpc('thread/read',dict(threadId=tid,includeTurns=False)) if tid else {}
                read_ok=metadata.get('result',{}).get('thread',{}).get('id')==tid
                policy_ok=tr.get('approvalPolicy')=='never' and tr.get('sandbox',{}).get('type')=='readOnly' and tr.get('sandbox',{}).get('networkAccess') is False
                q.check('N03-'+label,bool(tid and exact(after) and start.get('turns')==[] and policy_ok and read_ok),dict(threadCreated=bool(tid),threadId=tid,threadStartZeroTurns=start.get('turns')==[],readMetadataMatches=read_ok,readMetadataError=metadata.get('error'),includeTurnsError=read.get('error'),nativeApprovalPolicy=tr.get('approvalPolicy'),nativeSandbox=tr.get('sandbox'),threadError=thread.get('error') or thread.get('transportError'),frozenCatalogueAfterOpen=exact(after)),'actual native thread startup returned readOnly/never and no turns; no proof of model tool enforcement')
        for label in ('a','b'):
            env=env_for(runtime,'claude-'+label,bin['node']);plugin=runtime/('inline-'+label);(plugin/'.claude-plugin').mkdir(parents=True)
            name='m17-inline-'+label;(plugin/'.claude-plugin/plugin.json').write_text(json.dumps(dict(name=name,version='1.0.0',description='Harmless offline fixture',author=dict(name='M17 research'))))
            names=['m17-role','m17-rule','m17-node-'+label];files=[skill(plugin/'skills',n) for n in names]
            c,raw=q.cli('claude-'+label+'-validate',bin['claude'],['plugin','validate','--json',str(plugin)],project,env)
            r=json.loads(raw);provides=r.get('provides',{}).get('skills',[])
            q.check('N04-'+label,c==0 and r.get('success') is True and set(provides)=={name+':'+x for x in names},dict(validated=r.get('success'),provides=provides,hashes={f.parent.name:sha(f) for f in files}),'actual native validator, not model')
            c,raw=q.cli('claude-'+label+'-list',bin['claude'],['--plugin-dir',str(plugin),'plugin','list','--json'],project,env)
            plugins=json.loads(raw);inline=[x for x in plugins if x.get('id','').startswith('m17-inline-')]
            dc,details=q.cli('claude-'+label+'-details',bin['claude'],['--plugin-dir',str(plugin),'plugin','details',name],project,env)
            absent=('m17-node-'+('b' if label=='a' else 'a')) not in details
            ok=c==0 and len(inline)==1 and inline[0].get('scope')=='session' and inline[0].get('installPath')==str(plugin) and dc==0 and all(n in details for n in names) and absent
            q.check('N05-'+label,ok,dict(sessionPlugin=inline,builtinsVisible=[x.get('id') for x in plugins if x.get('id','').endswith('@builtin')],detailExit=dc,skillNames=names,otherNodeAbsent=absent),'actual session inline inventory; builtins remain; projected token costs not actual usage')
        env=env_for(runtime,'claude-invalid',bin['node']);bad=runtime/'invalid';(bad/'.claude-plugin').mkdir(parents=True);(bad/'.claude-plugin/plugin.json').write_text('{invalid-json')
        c,raw=q.cli('claude-invalid',bin['claude'],['plugin','validate','--json',str(bad)],project,env)
        q.check('N06',c!=0,dict(exit=c,output=raw[:1000]),'actual invalid manifest rejection')
        env=env_for(runtime,'agy',bin['node']);g=Path(env['HOME'])/'gemini';skill(g/'skills','m17-agy-node')
        with Peer(q,'agy-init',bin['agy'],['acp','--gemini-dir',str(g),'--app-data-dir','antigravity-acp','--disable-telemetry=true','--include-default-customizations=false','--sandbox=true'],project,env) as peer:
            init=peer.rpc('initialize',dict(protocolVersion=1,clientInfo=dict(name='m17-offline-research',version='1'),clientCapabilities={}))
            res=init.get('result',{});auth=[x.get('id') for x in res.get('authMethods',[])]
            q.check('N07',res.get('protocolVersion')==1 and 'gemini-api-key' in auth,dict(protocol=res.get('protocolVersion'),authMethods=auth,capabilities=res.get('agentCapabilities'),error=init.get('error') or init.get('transportError')),'real ACP initialization; no authenticate, model, or remote request')
            ses=peer.rpc('session/new',dict(cwd=str(project),mcpServers=[]));sid=ses.get('result',{}).get('sessionId')
            q.check('N08',bool(not sid and ses.get('error',{}).get('code')==-32603 and 'bind' in ses.get('error',{}).get('message','')),dict(localSessionCreated=bool(sid),error=ses.get('error') or ses.get('transportError')),'blocked local session under full network deny; no authentication conclusion')
        # Retry with an isolated loopback-only language-server allowance. No remote
        # connection, auth request or model prompt is issued by this probe.
        l_env=env_for(runtime,'agy-loopback',bin['node']);lg=Path(l_env['HOME'])/'gemini';skill(lg/'skills','m17-agy-node')
        with Peer(q,'agy-loopback',bin['agy'],['acp','--gemini-dir',str(lg),'--app-data-dir','antigravity-acp','--disable-telemetry=true','--include-default-customizations=false','--sandbox=true'],project,l_env,LOOPBACK_POLICY) as peer:
            li=peer.rpc('initialize',dict(protocolVersion=1,clientInfo=dict(name='m17-offline-research',version='1'),clientCapabilities={}))
            ls=peer.rpc('session/new',dict(cwd=str(project),mcpServers=[]))
            lsid=ls.get('result',{}).get('sessionId')
            q.check('N09',bool(li.get('result',{}).get('protocolVersion')==1 and not lsid and ls.get('error',{}).get('code')==-32000 and 'Authentication required' in ls.get('error',{}).get('message','')),dict(localSessionCreated=bool(lsid),error=ls.get('error') or ls.get('transportError'),configuration=ls.get('result',{}).get('configOptions'),policy=LOOPBACK_POLICY),'boundary observation only, local server loopback allowed while external network denied; no model or auth')
    except Exception as e:q.check('UNEXPECTED',False,dict(error=repr(e)),'fixture/transport failure; inspect originals')
    finally:
        shutil.rmtree(runtime)
        write(out/'cleanup.json',dict(processes=q.exits,runtimeRemoved=not runtime.exists(),networkPolicies=[POLICY,LOOPBACK_POLICY],scope='private; every observed process handle waited'))
        write(out/'result.json',dict(scope='actual binary under macOS network-deny / loopback-only sandbox; no model/auth calls',frozenInputs=frozen,versions=versions,checks=q.checks,limitations=['No real account identity, actual model invocation, Skill consumption, usage, cross-model independence or enforced access of model tools.']))
        write(out/'manifest.json',dict(files=[dict(path=str(x.relative_to(out)),sha256=sha(x),bytes=x.stat().st_size) for x in sorted(out.rglob('*')) if x.is_file() and x.name!='manifest.json']))
    return 0 if all(x['status']=='passed' for x in q.checks) else 1
if __name__=='__main__':raise SystemExit(main())
