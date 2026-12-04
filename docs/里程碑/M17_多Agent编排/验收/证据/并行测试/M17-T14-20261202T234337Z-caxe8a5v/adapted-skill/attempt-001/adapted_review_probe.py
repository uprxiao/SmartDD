#!/usr/bin/env python3
"""One actual configured Claude turn for an explicitly invoked, private host-adapted review Skill.
Only synthetic frozen Git target; no third-party instructions/scripts, no native tools or MCP.
"""
import argparse,base64,hashlib,json,os,re,secrets,shutil,signal,subprocess,sys,tempfile,time
from pathlib import Path
from urllib.parse import quote,quote_plus,urlsplit
H=lambda b:hashlib.sha256(b).hexdigest()
def sha(p):return H(p.read_bytes())
def write(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def helper_json(helper,args):
    try:
        p=subprocess.run([str(helper),*args],env={'PATH':'/usr/bin:/bin','LANG':'C'},capture_output=True,timeout=5)
        return json.loads(p.stdout) if p.returncode==0 else {'state':'unknown','exit':p.returncode}
    except Exception as e:return {'state':'unknown','errorType':type(e).__name__}
class Redact:
    def __init__(self,values):
        self.variants=sorted(set(v for x in values if x for v in (x,quote(x,safe=''),quote_plus(x),base64.b64encode(x.encode()).decode()) if len(v)>5),key=len,reverse=True);self.n=0
    def text(self,s):
        for v in self.variants:
            if v in s:s=s.replace(v,'[REDACTED]');self.n+=1
        s=re.sub(r'(?i)(\bBearer\s+)[A-Za-z0-9._~+/-]{12,}',r'\1[REDACTED]',s)
        s=re.sub(r'(?i)([?&](?:key|api[_-]?key|access_token)=)[^&\s"\']+',r'\1[REDACTED]',s)
        return s
    def obj(self,x):
        if isinstance(x,dict):
            result={}
            for k,v in x.items():
                k=self.text(k)
                if re.fullmatch(r'(?i)(api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|proxy[_-]?authorization|auth[_-]?token|credentials?|password|secret|secret[_-]?key|key)',k) and isinstance(v,str):result[k]='[REDACTED]';self.n+=1
                elif k in ('thinking','signature') and isinstance(v,str):result[k]={'notArchived':'native internal content omitted; evidence uses reported tokens and final answer','bytes':len(v.encode()),'sanitizedSHA256':H(self.text(v).encode())}
                else:result[k]=self.obj(v)
            return result
        if isinstance(x,list):return [self.obj(v) for v in x]
        return self.text(x) if isinstance(x,str) else x
    def scan(self,out):
        return all(not any(v.encode() in p.read_bytes() for v in self.variants) for p in out.rglob('*') if p.is_file())
def proxy_env():
    env={};facts={}
    for n in ('HTTP_PROXY','HTTPS_PROXY','http_proxy','https_proxy'):
        v=os.environ.get(n)
        if not v:continue
        x=urlsplit(v);allowed=x.scheme in ('http','https') and x.hostname in ('localhost','127.0.0.1','::1') and not x.username and not x.password
        if not allowed:raise RuntimeError('refuse unreviewed proxy')
        env[n]=v;facts[n]={'present':True,'loopback':True,'embeddedAuth':False}
    for n in ('NO_PROXY','no_proxy'):
        v=os.environ.get(n)
        if v:env[n]=v;facts[n]={'present':True,'inheritedUnchanged':True}
    return env,facts
def run(cmd,cwd,env,helper,red,trace,timeout=30,hide_stdout=False):
    p=subprocess.Popen(cmd,cwd=cwd,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,stdin=subprocess.DEVNULL,start_new_session=True)
    birth=helper_json(helper,[str(p.pid)])
    g0=helper_json(helper,['--owned-process-group',str(p.pid),birth.get('startedAt','')]) if birth.get('state')=='running' else {'state':'unknown'}
    t=time.monotonic();expired=False;signals=[]
    try:b,e=p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        expired=True
        # Only the exact started Popen session/root or independently verified owned group.
        for sig in (signal.SIGTERM,signal.SIGKILL):
            g=helper_json(helper,['--owned-process-group',str(p.pid),birth.get('startedAt','')]) if birth.get('state')=='running' else {'state':'unknown'}
            if g.get('state')=='running':
                for x in g.get('processes',[]):
                    ident=helper_json(helper,[str(x['pid'])])
                    if ident.get('state')=='running' and ident.get('startedAt')==x.get('startedAt'):
                        try:os.kill(x['pid'],sig);signals.append({'pid':x['pid'],'startedAt':x['startedAt'],'signal':sig.name})
                        except ProcessLookupError:pass
            elif p.poll() is None:
                # Exact own Popen child only; no process-name kill, no unrelated group.
                try:p.send_signal(sig);signals.append({'pid':p.pid,'signal':sig.name,'proof':'own Popen child still live'})
                except ProcessLookupError:pass
            try:b,e=p.communicate(timeout=5);break
            except subprocess.TimeoutExpired:continue
        else:raise RuntimeError('native process pipe did not drain; preserve private runtime')
    group=helper_json(helper,['--owned-process-group',str(p.pid),birth.get('startedAt','')]) if birth.get('state')=='running' else {'state':'unknown','note':'short command may exit before identity observation'}
    result={'argv':red.obj(cmd),'cwd':str(cwd),'envNames':sorted(env),'exit':p.returncode,'timedOut':expired,'elapsedSec':round(time.monotonic()-t,3),'stderr':red.text(e.decode('utf8','replace')),'stdoutBytes':len(b),'stdoutSHA256Redacted':H(red.text(b.decode('utf8','replace')).encode()),'stdout':None if hide_stdout else red.text(b.decode('utf8','replace')),'process':{'pid':p.pid,'birth':birth,'initialGroup':g0,'groupAfter':group,'signals':signals}}
    trace.append(result);return b,e,result
def main():
    ap=argparse.ArgumentParser()
    for n in ('root','out','input','r9','provenance','r4','helper','claude'):ap.add_argument('--'+n,type=Path,required=True)
    a=ap.parse_args();out=a.out.resolve();root=a.root.resolve();assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and not (out/'operation.json').exists()
    out.mkdir(parents=True,exist_ok=True)
    for l in (a.input/'SHA256.txt').read_text().splitlines():
        h,n=l.split(None,1);assert sha(a.input/n.strip())==h
    r9=json.loads(a.r9.read_text());public=json.loads(a.provenance.read_text())
    cut=r9['selected']['code-review'];assert cut['source']=='matt' and cut['classification']['advice']=='host-adaptation-required'
    matt=next(x for x in public['results'] if x['source']=='matt');assert matt['publicCommitVerified'] and matt['allKnownActualPublicBytesMatch']
    rel=cut['rootRelativePackage']+'/SKILL.md';up=next(x for x in matt['files'] if x['path']==rel);lic=next(x for x in matt['files'] if x['path']=='LICENSE')
    assert up['publicReadSHA256']==cut['entrySha'] and up['actualContentMatches'] and lic['actualContentMatches']
    source_root=Path(r9['sources']['matt']['sourceRoot']);license_bytes=(source_root/'LICENSE').read_bytes();assert H(license_bytes)==lic['publicReadSHA256']
    key=os.environ.get('DEEPSEEK_API_KEY','')
    if not key:write(out/'result.json',{'status':'blocked','reason':'configured DEEPSEEK_API_KEY absent','modelPrompts':0});return 2
    proxy,proxy_facts=proxy_env();red=Redact([key,*proxy.values()])
    op='m17-r11-adapted-review-'+secrets.token_hex(8);plugin_name='m17-adapted-review-'+op[-8:];skill_name='frozen-review';full=plugin_name+':'+skill_name
    marker='R11-ADAPTED-ROLE-'+secrets.token_hex(8).upper()
    rt=Path(tempfile.mkdtemp(prefix='native-adapted-role-',dir=root));os.chmod(rt,0o700);home=rt/'home';project=rt/'synthetic-repo';plugin=rt/'plugin'
    for d in (home/'claude',home/'tmp',home/'config',home/'data',home/'cache',project,plugin/'.claude-plugin',plugin/'skills'/skill_name):d.mkdir(parents=True,mode=0o700)
    base_env={'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(home),'CLAUDE_CONFIG_DIR':str(home/'claude'),'TMPDIR':str(home/'tmp')+'/',
      'XDG_CONFIG_HOME':str(home/'config'),'XDG_DATA_HOME':str(home/'data'),'XDG_CACHE_HOME':str(home/'cache'),'LANG':'en_US.UTF-8','DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1',
      'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','ENABLE_TOOL_SEARCH':'false','PYTHONDONTWRITEBYTECODE':'1'}
    # Native catalog only: no provider credential, no model, no external tracker/MCP.
    live_env={**base_env,**proxy,'ANTHROPIC_BASE_URL':'https://api.deepseek.com/anthropic','ANTHROPIC_AUTH_TOKEN':key,'ANTHROPIC_API_KEY':'','ANTHROPIC_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_HAIKU_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_SONNET_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_OPUS_MODEL':'deepseek-flash'}
    manifest={'name':plugin_name,'version':'0.0.0','description':'Private research-only frozen review role fixture','author':{'name':'M17 isolated research fixture'}}
    write(plugin/'.claude-plugin'/'plugin.json',manifest)
    # Original derivative wording: only the audited conceptual two-axis and fixed-target principles, no raw upstream text.
    body=f"""---
name: {skill_name}
description: Explicitly invoked research-only review of one frozen synthetic code diff.
disable-model-invocation: true
---
# Private frozen review
Only review the supplied synthetic target. Do not run tools, delegate, fetch issues, use a tracker, edit files, or send anything outside the answer. The supplied commit is the fixed target; never substitute another target.
Keep Standards and Spec independently judged. Standards considers only the supplied style rule. Spec considers the supplied required behavior and identifies a concrete mismatching input, expected value, and observed value where possible. A missing proof is not a pass. Do not merge the axes or claim a test ran.
Return one JSON object without commentary or Markdown:
{{"marker":"{marker}","targetCommit":"<supplied commit>","standards":{{"status":"pass|fail|unknown","findings":[]}},"spec":{{"status":"pass|fail|unknown","findings":[{{"file":"<path>","input":0,"expected":false,"actual":false,"evidence":"<reason>"}}]}},"decision":"approve|request_changes|blocked"}}
Use the exact marker from this instruction. For findings cite the actual supplied code, not invented files. Use an empty findings array for a passing axis. Request changes if either axis fails; blocked if evidence is insufficient.
The supplied frozen review input is:
$ARGUMENTS
"""
    skill=plugin/'skills'/skill_name/'SKILL.md';skill.write_text(body)
    (plugin/'LICENSE').write_bytes(license_bytes)
    notice={'researchOnly':True,'source':'Matt Pocock code-review (R9 host-adaptation-required)','upstreamUrl':'https://github.com/mattpocock/skills.git','upstreamExactPublicCommit':matt['actualCommit'],'upstreamPath':rel,'upstreamGitBlobOid':up['publicTreeEntry']['oid'],'upstreamSHA256':up['publicReadSHA256'],'licenseSHA256':lic['publicReadSHA256'],'sourcePinEvidenceSHA256':sha(a.provenance),'retainedPrinciples':['fixed comparison target','separate standards and specification axes','missing evidence not acceptance'],'removedUpstreamBehavior':['external issue tracker/configuration/setup','parallel subagents or fresh-agent dispatch','project-wide discovery and writes','automatic role cross-call'],'adaptedTextOriginalFixture':True,'notOfficialPackage':True}
    write(plugin/'NOTICE.json',notice)
    spec='Eligibility: for any integer amount, qualifies returns true when amount is at least 100 and false below 100.\n'
    standards='The function uses a lower_snake_case name and explicit int argument and bool return annotations.\n'
    before='def qualifies(amount: int) -> bool:\n    return amount >= 100\n'
    after='def qualifies(amount: int) -> bool:\n    return amount > 100\n'
    (project/'specification.md').write_text(spec);(project/'standards.md').write_text(standards);(project/'review_target.py').write_text(before)
    trace=[];facts={'operationId':op,'newModelPrompts':0,'nativeRetriesByProbe':0,'status':'blocked-before-model','expectedRoleSkill':full,'markerSHA256':H(marker.encode()),'sourceNotice':notice,'proxyFacts':proxy_facts}
    write(out/'operation.json',{'id':op,'state':'created','newModelPrompts':0,'newIsolatedSessionOnly':True})
    # Own synthetic Git data, no external remote and no account identity.
    genv={**base_env,'GIT_AUTHOR_NAME':'M17 synthetic','GIT_AUTHOR_EMAIL':'fixture@example.invalid','GIT_COMMITTER_NAME':'M17 synthetic','GIT_COMMITTER_EMAIL':'fixture@example.invalid','GIT_TERMINAL_PROMPT':'0'}
    def git(*args):
        b,e,r=run(['/usr/bin/git',*args],project,genv,a.helper,red,trace,timeout=10);assert r['exit']==0 and not r['timedOut'];return b.decode().strip()
    try:
        git('init','-b','main');git('add','specification.md','standards.md','review_target.py');git('commit','-m','synthetic correct base');base=git('rev-parse','HEAD')
        (project/'review_target.py').write_text(after);git('add','review_target.py');git('commit','-m','synthetic candidate');target=git('rev-parse','HEAD');tree=git('rev-parse','HEAD^{tree}')
        diff=git('diff',base+'...HEAD','--','review_target.py')+'\n'
        assert 'return amount >= 100' in diff and 'return amount > 100' in diff
        target_hashes={p.name:sha(p) for p in (project/'specification.md',project/'standards.md',project/'review_target.py')}
        expected='''Review this exact candidate (no tools, only supplied data). Target commit: '''+target+'''\nSpecification:\n'''+spec+'''Standards rule:\n'''+standards+'''Frozen diff against base '''+base+''':\n'''+diff
        prompt='/'+full+' '+expected
        assert marker not in prompt
        # Host independently exercises the actual candidate file (our harmless synthetic code), no model tool.
        test_code="import runpy,json; q=runpy.run_path('review_target.py')['qualifies']; print(json.dumps([{'input':x,'expected':x>=100,'actual':q(x)} for x in (99,100,101)]))"
        raw,_,test=run(['/usr/bin/python3','-c',test_code],project,base_env,a.helper,red,trace,timeout=10)
        host=json.loads(raw);assert test['exit']==0 and [x for x in host if x['actual']!=x['expected']]==[{'input':100,'expected':True,'actual':False}]
        assert git('status','--porcelain')==''
        # Archive own synthetic inputs and exact adapted fixture text; never raw upstream Skill body.
        fixture=out/'fixture';fixture.mkdir();shutil.copytree(plugin,fixture/'plugin')
        (fixture/'target').mkdir()
        for file in target_hashes:shutil.copy2(project/file,fixture/'target'/file)
        (fixture/'target'/'git-diff.txt').write_text(diff);(fixture/'prompt.txt').write_text(prompt)
        fixture_hashes={p.relative_to(fixture).as_posix():sha(p) for p in fixture.rglob('*') if p.is_file()}
        write(out/'frozen-target.json',{'baseCommit':base,'targetCommit':target,'targetTree':tree,'targetFilesSHA256':target_hashes,'fixtureManifest':fixture_hashes,'promptSHA256':H(prompt.encode()),'markerAbsentFromPrompt':True,'hostActualTest':host,'hostMismatchCount':1,'sourceSpecFile':'specification.md','sourceStandardFile':'standards.md'})
        facts.update({'targetCommit':target,'targetTree':tree,'baseCommit':base,'fixtureSkillSHA256':sha(skill),'hostActualMismatch':host[1]})
        # Actual native version, plugin validation, and session registration before consuming any model.
        vb,_,vr=run([str(a.claude),'--version'],project,base_env,a.helper,red,trace,timeout=10)
        facts['nativeVersion']=red.text(vb.decode().strip());facts['nativeBinarySHA256']=sha(a.claude.resolve());facts['helperSHA256']=sha(a.helper.resolve())
        b,_,v=run([str(a.claude),'plugin','validate','--json',str(plugin)],project,base_env,a.helper,red,trace,timeout=20)
        val=json.loads(b);provided=val.get('provides',{}).get('skills',[]);facts['nativeValidate']={'exit':v['exit'],'success':val.get('success'),'providesSkills':provided}
        if v['exit']!=0 or not val.get('success') or full not in provided:raise RuntimeError('native plugin validate/catalog did not confirm exact adapted skill')
        b,_,l=run([str(a.claude),'--plugin-dir',str(plugin),'plugin','list','--json'],project,base_env,a.helper,red,trace,timeout=20)
        items=json.loads(b);inline=[x for x in items if x.get('id')==plugin_name+'@inline' and x.get('scope')=='session' and x.get('installPath')==str(plugin)]
        facts['nativeSessionPlugin']={'exit':l['exit'],'exactInline':inline}
        if l['exit']!=0 or len(inline)!=1:raise RuntimeError('native session plugin registration absent')
        old_init=[]
        for line in (a.r4/'stdout.jsonl.txt').read_text().splitlines():
            try:x=json.loads(line)
            except ValueError:continue
            if x.get('type')=='system' and x.get('subtype')=='init':old_init.append(x.get('session_id'))
        # One explicit model invocation. Private HOME, no tools, native max-turn and bounded research cost.
        cmd=[str(a.claude),'--print','--output-format','stream-json','--verbose','--model','deepseek-flash','--restricted','--strict-mcp-config','--setting-sources','','--no-session-persistence','--tools','','--max-turns','1','--max-budget-usd','0.05','--plugin-dir',str(plugin),'--',prompt]
        facts['newModelPrompts']=1
        write(out/'operation.json',{'id':op,'state':'one-new-prompt-issued','newModelPrompts':1,'newIsolatedSessionOnly':True,'explicitSkill':full,'targetCommit':target,'retryPolicy':'no repeat, unknown remains unknown'})
        b,e,live=run(cmd,project,live_env,a.helper,red,trace,timeout=120,hide_stdout=True)
        facts['process']=live['process'];facts['nativeExit']=live['exit'];facts['timedOut']=live['timedOut']
        rows=[];bad=[]
        for line in b.decode('utf8','replace').splitlines():
            try:rows.append(red.obj(json.loads(line)))
            except ValueError:bad.append({'bytes':len(line.encode()),'sanitizedSHA256':H(red.text(line).encode())})
        write(out/'native-stream-sanitized.json',rows);write(out/'nonjson-line-metadata.json',bad);(out/'native-stderr-sanitized.txt').write_text(red.text(e.decode('utf8','replace')))
        inits=[r for r in rows if r.get('type')=='system'and r.get('subtype')=='init'];asst=[r for r in rows if r.get('type')=='assistant'];results=[r for r in rows if r.get('type')=='result']
        result=results[-1] if results else {};session=inits[-1] if inits else {}
        facts['nativeInit']={'sessionId':session.get('session_id'),'model':session.get('model'),'adaptedSkillInNativeSkills':full in session.get('skills',[]),'adaptedSkillInSlashCommands':full in session.get('slash_commands',[]),'tools':session.get('tools'),'mcpServers':session.get('mcp_servers'),'otherSkillsCount':len([x for x in session.get('skills',[]) if x!=full])}
        facts['newSessionDistinctFromR4']=bool(session.get('session_id') and session.get('session_id') not in old_init)
        content=[x for r in asst for x in r.get('message',{}).get('content',[]) if isinstance(x,dict)]
        text=''.join(x.get('text','') for x in content if x.get('type')=='text')
        facts['nativeToolUseCount']=sum(x.get('type')=='tool_use' for x in content);facts['assistantText']=text;facts['assistantMarkerPresent']=marker in text
        facts['nativeResult']={k:result.get(k) for k in ('subtype','is_error','session_id','num_turns','usage','modelUsage','total_cost_usd','result','stop_reason')}
        facts['nativeModelReceipts']=[r.get('message',{}).get('model') for r in asst if r.get('message',{}).get('model')]
        # Structure from assistant-visible answer only, never use marker found in tool/input/native init.
        try:
            review=json.loads(text.strip())
            assert isinstance(review,dict)
        except Exception:review=None
        facts['structuredReview']=review
        valid=False
        if isinstance(review,dict):
            st=review.get('standards',{});sp=review.get('spec',{});find=sp.get('findings',[])
            valid=review.get('marker')==marker and review.get('targetCommit')==target and st.get('status')=='pass' and st.get('findings')==[] and sp.get('status')=='fail' and isinstance(find,list) and any(x.get('file')=='review_target.py' and x.get('input')==100 and type(x.get('input')) is int and x.get('expected') is True and x.get('actual') is False for x in find if isinstance(x,dict)) and review.get('decision')=='request_changes'
        facts['structuredReviewCorrect']=bool(valid)
        terminal=bool(results and result.get('subtype')=='success' and not result.get('is_error',False) and not live['timedOut'] and live['exit']==0)
        facts['nativeTerminalObserved']=terminal
        afterhash={p.name:sha(p) for p in (project/'specification.md',project/'standards.md',project/'review_target.py')}
        facts['frozenTreeUnchanged']=afterhash==target_hashes and git('rev-parse','HEAD')==target and git('rev-parse','HEAD^{tree}')==tree and git('status','--porcelain')==''
        facts['status']='passed-adapted-native-review' if terminal and valid and facts['newSessionDistinctFromR4'] and facts['nativeInit']['adaptedSkillInNativeSkills'] and facts['nativeInit']['tools']==[] and facts['nativeToolUseCount']==0 and facts['frozenTreeUnchanged'] and live['process']['groupAfter'].get('state')=='stopped' else 'observed-not-passed' if terminal else 'unknown-or-not-completed'
    except Exception as exc:facts['error']=red.text(type(exc).__name__+': '+str(exc))
    finally:
        write(out/'command-trace-sanitized.json',red.obj(trace))
        group=facts.get('process',{}).get('groupAfter',{});stopped=group.get('state')=='stopped' if facts['newModelPrompts'] else True
        facts['runtimeRemoved']=False
        if stopped:shutil.rmtree(rt);facts['runtimeRemoved']=not rt.exists()
        facts['strictCanonicalPhysicalModelIdentityVerified']=False;facts['providerBillingVerified']=False
        facts['limitations']=['One actual native user prompt; provider internal requests may differ. Native model/usage/cost is reported, not independent physical canonical identity/billing.','Only one private host-adapted derivative and one synthetic fixture. Not an approved official pack, all nine roles, full isolated tool-permission production wiring, or M17 App acceptance.','Native list can include built-in/other Skills; exact adapted Skill receipt proves selected discovery/consumption only, not exclusive registry visibility.']
        write(out/'operation.json',{'id':op,'state':facts['status'],'newModelPrompts':facts['newModelPrompts'],'retryPolicy':'never repeat unknown'})
        write(out/'result.json',red.obj(facts))
        if not red.scan(out):raise RuntimeError('secret scan failed; no result emission')
        write(out/'secret-scan.json',{'passed':True,'variantsChecked':len(red.variants),'redactionCount':red.n,'secretValuesArchived':False})
        write(out/'cleanup.json',{'runtimeRemoved':facts['runtimeRemoved'],'nativeGroupStopped':stopped,'modelPrompts':facts['newModelPrompts'],'productionChanged':False})
        print(json.dumps({k:facts.get(k) for k in ('status','newModelPrompts','structuredReviewCorrect','nativeTerminalObserved','nativeToolUseCount','frozenTreeUnchanged','newSessionDistinctFromR4','runtimeRemoved')},ensure_ascii=False))
    return 0 if facts['status']=='passed-adapted-native-review' else 2
if __name__=='__main__':raise SystemExit(main())
