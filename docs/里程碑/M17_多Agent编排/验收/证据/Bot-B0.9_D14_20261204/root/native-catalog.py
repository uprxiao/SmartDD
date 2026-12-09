'''Native offline skill catalog validation (no model prompts or external connection).
Fixture repository + linked worktree; never change user's project skill config.'''
import os,sys,tempfile,pathlib,subprocess,shutil,json,hashlib,selectors,time,signal
P=pathlib.Path;sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
OUT=P('/tmp/d14-root/evidence');CODEX=shutil.which('codex');assert CODEX
cases=[]
def git(repo,*args):
    return subprocess.run(['git','-C',str(repo),*args],check=True,capture_output=True,env=env).stdout.decode()
def fixture(root,name,body):
    p=root/name/'SKILL.md';p.parent.mkdir(parents=True,exist_ok=True);p.write_text(f'---\nname: {name}\ndescription: Ordinary isolated worktree test\n---\n{body}\n');return p
class Peer:
    def __init__(self,cwd,home,flags):
        home.mkdir();codex=home/'.codex';codex.mkdir();local={**env,'HOME':str(home),'CODEX_HOME':str(codex),'XDG_CONFIG_HOME':str(home/'config'),'XDG_CACHE_HOME':str(home/'cache'),'TMPDIR':str(home/'tmp')};(home/'tmp').mkdir()
        self.p=subprocess.Popen([CODEX,'app-server','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','analytics.enabled=false',*flags],cwd=cwd,env=local,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,start_new_session=True);self.seq=0;self.buf=b'';self.sel=selectors.DefaultSelector();self.sel.register(self.p.stdout,selectors.EVENT_READ)
    def rpc(self,name,params,notify=False):
        self.seq+=1;q={'jsonrpc':'2.0','method':name,'params':params};
        if not notify:q['id']=self.seq
        self.p.stdin.write((json.dumps(q)+'\n').encode());self.p.stdin.flush()
        if notify:return {}
        end=time.monotonic()+12
        while time.monotonic()<end:
            if b'\n' not in self.buf:
                if not self.sel.select(max(0,end-time.monotonic())):break
                x=os.read(self.p.stdout.fileno(),65536)
                if not x:break
                self.buf+=x;continue
            line,self.buf=self.buf.split(b'\n',1);r=json.loads(line)
            if r.get('id')==self.seq:assert 'result' in r,(name,r);return r['result']
        raise RuntimeError('timeout '+name)
    def close(self):
        self.p.stdin.close();self.sel.close()
        try:self.p.wait(5)
        except subprocess.TimeoutExpired:os.killpg(self.p.pid,signal.SIGTERM);self.p.wait(5)
        self.p.stdout.close();return self.p.returncode
with tempfile.TemporaryDirectory(prefix='d14-native-') as d:
    root=P(d).resolve();home=root/'git-home';home.mkdir();env={'PATH':os.environ['PATH'],'HOME':str(home),'LANG':'en_US.UTF-8','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null'}
    repo=root/'source';repo.mkdir();git(repo,'init','-q');git(repo,'config','user.email','fixture@example.invalid');git(repo,'config','user.name','D14 fixture')
    rule=repo/'AGENTS.md';rule.write_text('Ordinary fixture: always report test evidence honestly.\n')
    tracked=fixture(repo/'.agents/skills','d14-selected','project duplicate, different content');other=fixture(repo/'.agents/skills','d14-optional','ordinary unselected method');git(repo,'add','.');git(repo,'commit','-qm','initial');work=root/'linked';git(repo,'worktree','add','--quiet','--detach',str(work),'HEAD')
    selected=fixture(root/'frozen','d14-selected','approved frozen method');rulesha=sha(rule);assert sha(work/'AGENTS.md')==rulesha
    paths=[work/tracked.relative_to(repo),work/other.relative_to(repo)];origin=[sha(tracked),sha(other)]
    def probe(label,flags,cwd=work):
        p=Peer(cwd,root/('home-'+label),flags)
        try:
            p.rpc('initialize',{'clientInfo':{'name':'d14-offline','version':'1'},'capabilities':{'experimentalApi':True}});p.rpc('initialized',{},True);p.rpc('skills/extraRoots/set',{'extraRoots':[str(selected.parent)]})
            def catalog():
                res=p.rpc('skills/list',{'cwds':[str(cwd)]});return [{'name':s['name'],'path':s['path'],'scope':s.get('scope'),'enabled':s.get('enabled',True),'sha256':sha(P(s['path']))} for d in res['data'] for s in d['skills'] if s['name'].startswith('d14-')]
            before=catalog();tr=p.rpc('thread/start',{'cwd':str(cwd),'approvalPolicy':'never','sandbox':'read-only','approvalsReviewer':'user'});assert tr['thread']['turns']==[];after=catalog();return {'before':before,'after':after,'emptyTurns':True,'threadId':tr['thread']['id'],'exit':None}
        finally:
            e=p.close();assert e==0,('native process exit',e)
    red=probe('ambient',[]);red['exit']=0;assert any(x['path']==str(paths[0]) and x['enabled'] for x in red['after']);assert any(x['name']=='d14-optional' and x['enabled'] for x in red['after']);cases.append({'name':'private HOME alone does not remove tracked project discovery','result':'confirmed unsafe for exact selected catalog','actual':red})
    # Native per-path flags are the existing M13 mechanism, not a new sandbox.
    flags=['-c','skills.config=['+','.join('{path='+json.dumps(str(p))+',enabled=false}' for p in paths)+']']
    result=probe('path-flags',flags);result['exit']=0;enabled=[x for x in result['after'] if x['enabled']];exact=len(enabled)==1 and enabled[0]['path']==str(selected) and enabled[0]['sha256']==sha(selected)
    cases.append({'name':'native flags on actual linked worktree','result':'enabled catalog exact' if exact else 'blocked: exact enabled catalog not achieved','actual':result,'ruleFileSha':rulesha,'rulePreservedInGitWorktree':True,'ruleContentConsumptionNotTested':True})
    # No fresh model request. If enabled catalog remains wrong, no authorized start.
    assert [sha(tracked),sha(other)]==origin and sha(rule)==rulesha and git(repo,'status','--porcelain')==''
    cases.append({'name':'project source unchanged and project rules retained','sourceClean':True,'sourceHashes':origin,'worktreeRuleSHA':rulesha})
    version=subprocess.run([CODEX,'--version'],env=env,capture_output=True,text=True,timeout=10).stdout.strip()
OUT.joinpath('native-catalog-results.json').write_text(json.dumps({'nativeVersion':version,'modelTurns':0,'cases':cases,'scope':'native offline catalogue and actual linked Git worktree, no model instructions executed; project rule bytes present not proof of consumption; enabled catalog not OS isolation. Candidate preflight blocks when exact enabled selected catalog not proven.'},ensure_ascii=False,indent=2)+'\n');print(json.dumps({'version':version,'successExact':exact,'cases':[x['name']+': '+x.get('result','confirmed') for x in cases]},ensure_ascii=False))
