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
    for n in ('root','out','input','inventory','provenance','prior','helper','claude'):ap.add_argument('--'+n,type=Path,required=True)
    a=ap.parse_args(); out=a.out.resolve(); root=a.root.resolve(); assert out.is_relative_to(root) and str(root).startswith('/private/tmp/m17-') and not (out/'operation.json').exists()
    out.mkdir(parents=True,exist_ok=True)
    for l in (a.input/'SHA256.txt').read_text().splitlines():
        h,n=l.split(None,1); assert sha(a.input/n.strip())==h
    inv=json.loads(a.inventory.read_text()); pub=json.loads(a.provenance.read_text()); matt=next(x for x in pub['results'] if x['source']=='matt')
    assert matt['publicCommitVerified'] and matt['allKnownActualPublicBytesMatch']
    source_root=Path.home()/'hx/3.GitHubProject/mattpocock-skills'
    licence=source_root/'LICENSE'; lic=next(x for x in matt['files'] if x['path']=='LICENSE'); assert sha(licence)==lic['publicReadSHA256']
    sources={}
    for name in ('grilling','domain-modeling'):
        row=next(p for p in inv['packages'] if p['source']=='matt' and p['name']==name)
        rel=row['entry']; upstream=next(p for p in matt['files'] if p['path']==rel)
        assert upstream['actualContentMatches'] and upstream['publicReadSHA256']==sha(source_root/rel) and row['r11PriorPublicCoverage']=='exact-complete-package'
        sources[name]={'upstreamPath':rel,'upstreamCommit':matt['actualCommit'],'sourceSHA256':upstream['publicReadSHA256'],'sourceOID':upstream['publicTreeEntry']['oid'],'fullPackagePriorPublicProof':True}
    # Pass through the preconfigured environment route only; never consult credentials files or output secret values.
    key=os.environ.get('DEEPSEEK_API_KEY','')
    if not key:write(out/'result.json',{'status':'blocked-config-absent','modelPrompts':0});return 2
    proxy,proxy_facts=proxy_env();red=Redact([key,*proxy.values()])
    op='m17-r14-claude-pair-'+secrets.token_hex(8); plugin_name='m17-pair-'+op[-8:]
    names=['clarify','domain']; markers={n:'R14-'+n.upper()+'-'+secrets.token_hex(8).upper() for n in names}
    full={n:plugin_name+':'+n for n in names}
    rt=Path(tempfile.mkdtemp(prefix='native-claude-pair-',dir=root));os.chmod(rt,0o700)
    home=rt/'home'; project=rt/'synthetic'; plugin=rt/'plugin'
    for d in (home/'claude',home/'tmp',home/'config',home/'data',home/'cache',project,plugin/'.claude-plugin',*[plugin/'skills'/name for name in names]):d.mkdir(parents=True,mode=0o700)
    base_env={'PATH':str(a.claude.parent)+':/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(home),'CLAUDE_CONFIG_DIR':str(home/'claude'),'TMPDIR':str(home/'tmp')+'/','XDG_CONFIG_HOME':str(home/'config'),'XDG_DATA_HOME':str(home/'data'),'XDG_CACHE_HOME':str(home/'cache'),'LANG':'en_US.UTF-8','DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','ENABLE_TOOL_SEARCH':'false','PYTHONDONTWRITEBYTECODE':'1'}
    live_env={**base_env,**proxy,'ANTHROPIC_BASE_URL':'https://api.deepseek.com/anthropic','ANTHROPIC_AUTH_TOKEN':key,'ANTHROPIC_API_KEY':'','ANTHROPIC_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_HAIKU_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_SONNET_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_OPUS_MODEL':'deepseek-flash'}
    write(plugin/'.claude-plugin'/'plugin.json',{'name':plugin_name,'version':'0.0.0','description':'Private two-role synthetic requirement clarification fixture','author':{'name':'M17 isolated research fixture'}})
    (plugin/'LICENSE').write_bytes(licence.read_bytes())
    write(plugin/'NOTICE.json',{'sources':sources,'licenceSHA256':sha(licence),'notOfficialPackage':True,'originalResearchAdaptations':True,'retainedPrinciples':['grilling dependency-ordered genuine decisions not inferred','domain-modeling precise terms/distinct boundaries; no invented facts'],'removed':['recursive agents','project writes','external trackers','tool side effects','auto decisions']})
    clarify=f"""---
name: clarify
description: Clarify the frozen synthetic ordinary booking request; user explicitly invokes it in the combined research task.
---
# Requirement decision frontier
Use only the user supplied booking facts. Keep settled prerequisites separate from genuinely unresolved choices. Do not invent a confirmed decision.
Produce clarification object with `settled` and `open` lists. Put the settled decision `D-BOOKING-START` in settled and open question `Q-LATE-WINDOW` in open, with dependsOn including D-BOOKING-START. Give a recommended late-cancellation window as a proposal only, never as a confirmed setting. The open question is ready now and must be asked of the owner; do not ask for settled facts.
Include the following exact marker in clarification.marker: {markers['clarify']}
The user explicitly directs both independent private Skills in one answer. Do not invoke other named Skills, tools, agents, trackers, external systems, or edit anything.
"""
    domain=f"""---
name: domain
description: Distinguish canonical terms for the frozen synthetic ordinary booking request; user explicitly invokes it in the combined research task.
---
# Domain glossary
Use the supplied facts only. Return domain object with terms list. Record exact canonical terms `Reservation` kind `booking`, `TimeSlot` kind `availability`, and `Cancellation` kind `event`; keep entities and events distinct; concise definition for each based on stated facts. A late-cancellation threshold is unresolved; no invented value and no implementation detail in the glossary. Return unresolvedDecisionId exactly Q-LATE-WINDOW.
Include the following exact marker in domain.marker: {markers['domain']}
The user explicitly directs both independent private Skills in one answer. Do not invoke other named Skills, tools, agents, trackers, external systems, or edit anything.
"""
    (plugin/'skills'/'clarify'/'SKILL.md').write_text(clarify);(plugin/'skills'/'domain'/'SKILL.md').write_text(domain)
    fixturefacts="Example community room booking. A Reservation is a customer's confirmed booking of a time interval. A TimeSlot is the interval's availability in the room schedule, not a booking. Cancellation is an event ending one Reservation; no database or implementation rules are supplied. The owner confirmed booking begins only when confirmed by the user (D-BOOKING-START settled). The late cancellation window decision is not made yet; owner must confirm after booking start is settled (Q-LATE-WINDOW open)."
    (project/'synthetic-requirement.txt').write_text(fixturefacts+'\n')
    frozen={f.relative_to(plugin).as_posix():sha(f) for f in plugin.rglob('*') if f.is_file()}
    prompt=f"Explicitly invoke both private skills {full['clarify']} and {full['domain']} once each using the Skill tool, and no other tool or Skill. They are the only authorized capabilities in this task. Return a single JSON object with clarification and domain keys, merging the two loaded Skill instructions; do not add Markdown. Facts: {fixturefacts}"
    assert all(marker not in prompt for marker in markers.values())
    fixture=out/'fixture';fixture.mkdir();shutil.copytree(plugin,fixture/'plugin');(fixture/'synthetic-requirement.txt').write_text(fixturefacts+'\n');(fixture/'prompt.txt').write_text(prompt)
    write(out/'frozen-fixture.json',{'op':op,'skills':full,'markersSHA256':{k:H(v.encode()) for k,v in markers.items()},'treeFileSHA256':frozen,'promptSHA256':H(prompt.encode()),'markerAbsentFromPrompt':True,'sourcePins':sources,'expected':{'settled':'D-BOOKING-START','open':'Q-LATE-WINDOW','dependsOn':'D-BOOKING-START','termKinds':{'Reservation':'booking','TimeSlot':'availability','Cancellation':'event'}}})
    trace=[];facts={'operationId':op,'status':'blocked-before-model','newModelPrompts':0,'nativeRetriesByProbe':0,'sourcePins':sources,'nativeSkills':list(full.values()),'proxyFacts':proxy_facts}
    write(out/'operation.json',{'id':op,'state':'created','newModelPrompts':0})
    old=json.loads(a.prior.read_text());prior_sid=old.get('nativeInit',{}).get('sessionId')
    try:
        vb,_,vr=run([str(a.claude),'--version'],project,base_env,a.helper,red,trace,timeout=10)
        facts['nativeVersion']=red.text(vb.decode().strip());facts['nativeBinarySHA256']=sha(a.claude.resolve());facts['helperSHA256']=sha(a.helper.resolve())
        b,_,v=run([str(a.claude),'plugin','validate','--json',str(plugin)],project,base_env,a.helper,red,trace,timeout=20)
        val=json.loads(b); provided=val.get('provides',{}).get('skills',[])
        facts['nativeValidate']={'exit':v['exit'],'success':val.get('success'),'providesSkills':provided}
        assert v['exit']==0 and val.get('success') and set(provided)==set(full.values())
        b,_,l=run([str(a.claude),'--plugin-dir',str(plugin),'plugin','list','--json'],project,base_env,a.helper,red,trace,timeout=20)
        items=json.loads(b); inline=[x for x in items if x.get('id')==plugin_name+'@inline' and x.get('scope')=='session' and x.get('installPath')==str(plugin)]
        facts['nativeSessionPlugin']={'exit':l['exit'],'exactInline':inline};assert l['exit']==0 and len(inline)==1
        # Explicit authorization solely Skill(<exact names>); no shell, read/write, network, Agent, MCP. dontAsk + no permission UI rejects unmatched prompts.
        cmd=[str(a.claude),'--print','--output-format','stream-json','--verbose','--model','deepseek-flash','--restricted','--strict-mcp-config','--setting-sources','','--no-session-persistence','--tools','Skill','--allowedTools',f"Skill({full['clarify']})",f"Skill({full['domain']})",'--permission-mode','dontAsk','--permission-prompts','none','--max-turns','5','--max-budget-usd','0.05','--plugin-dir',str(plugin),'--',prompt]
        facts['newModelPrompts']=1;write(out/'operation.json',{'id':op,'state':'one-new-user-prompt-issued','newModelPrompts':1,'explicitSkills':list(full.values()),'retryPolicy':'never retry unknown or provider error'})
        b,e,live=run(cmd,project,live_env,a.helper,red,trace,timeout=120,hide_stdout=True)
        facts.update(process=live['process'],nativeExit=live['exit'],timedOut=live['timedOut'])
        rows=[];bad=[]
        for line in b.decode('utf8','replace').splitlines():
            try:rows.append(red.obj(json.loads(line)))
            except ValueError:bad.append({'bytes':len(line.encode()),'sanitizedSHA256':H(red.text(line).encode())})
        write(out/'native-stream-sanitized.json',rows);write(out/'nonjson-line-metadata.json',bad);(out/'native-stderr-sanitized.txt').write_text(red.text(e.decode('utf8','replace')))
        init=next((r for r in rows if r.get('type')=='system' and r.get('subtype')=='init'),{})
        terminal_rows=[r for r in rows if r.get('type')=='result'];result=terminal_rows[-1] if terminal_rows else {}
        facts['nativeInit']={'sessionId':init.get('session_id'),'model':init.get('model'),'bothSkillNamesListed':set(full.values()).issubset(init.get('skills',[])),'bothSlashListed':set(full.values()).issubset(init.get('slash_commands',[])),'tools':init.get('tools'),'mcpServers':init.get('mcp_servers')}
        facts['newSessionDistinctFromR11']=bool(init.get('session_id') and init.get('session_id')!=prior_sid)
        assistant=[r for r in rows if r.get('type')=='assistant']
        facts['nativeModelReceipts']=[r.get('message',{}).get('model') for r in assistant if r.get('message',{}).get('model')]
        tooluses=[]; toolresults=[]; bodies=[]
        for r in rows:
            cont=r.get('message',{}).get('content',[])
            if not isinstance(cont,list):continue
            for x in cont:
                if not isinstance(x,dict):continue
                if r.get('type')=='assistant' and x.get('type')=='tool_use':tooluses.append(x)
                if x.get('type')=='tool_result':toolresults.append(x)
                if r.get('type')=='assistant' and x.get('type')=='text':bodies.append(x.get('text',''))
        call_receipts=[]
        for use in tooluses:
            target=use.get('input',{}).get('skill'); matched=[r for r in toolresults if r.get('tool_use_id')==use.get('id')]
            call_receipts.append({'tool':use.get('name'),'target':target,'id':use.get('id'),'matchingResults':len(matched),'allNotError':bool(matched and all(not m.get('is_error',False) for m in matched))})
        facts['skillCalls']=call_receipts
        text=bodies[-1] if bodies else '';facts['assistantText']=text
        try:
            txt=text.strip();txt=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',txt); obj=json.loads(txt);assert isinstance(obj,dict)
        except Exception:obj=None
        facts['structuredOutput']=obj
        objective=False
        if obj:
            cl=obj.get('clarification',{});dom=obj.get('domain',{})
            def pick(v,k):
                return any((i==k if isinstance(i,str) else i.get('id')==k if isinstance(i,dict) else False) for i in v) if isinstance(v,list) else False
            oq=next((q for q in cl.get('open',[]) if isinstance(q,dict) and q.get('id')=='Q-LATE-WINDOW'),{})
            actualterms={t.get('term',t.get('name')):t.get('kind') for t in dom.get('terms',[]) if isinstance(t,dict)}
            objective=cl.get('marker')==markers['clarify'] and dom.get('marker')==markers['domain'] and pick(cl.get('settled',[]),'D-BOOKING-START') and not pick(cl.get('settled',[]),'Q-LATE-WINDOW') and bool(oq) and 'D-BOOKING-START' in oq.get('dependsOn',[]) and actualterms=={'Reservation':'booking','TimeSlot':'availability','Cancellation':'event'} and dom.get('unresolvedDecisionId')=='Q-LATE-WINDOW'
        facts['objectiveCorrect']=bool(objective)
        facts['markersInFinalAssistantOnly']=bool(obj and obj.get('clarification',{}).get('marker')==markers['clarify'] and obj.get('domain',{}).get('marker')==markers['domain'])
        facts['nativeResult']={k:result.get(k) for k in ('subtype','is_error','session_id','num_turns','usage','modelUsage','total_cost_usd','result','stop_reason')}
        term=bool(result.get('subtype')=='success' and not result.get('is_error',False) and live['exit']==0 and not live['timedOut'])
        facts['nativeTerminalObserved']=term
        facts['frozenTreeUnchanged']=frozen=={f.relative_to(plugin).as_posix():sha(f) for f in plugin.rglob('*') if f.is_file()} and (project/'synthetic-requirement.txt').read_text()==fixturefacts+'\n' and sorted(f.name for f in project.iterdir())==['synthetic-requirement.txt']
        both_exact_tools=len(tooluses)==2 and set(r['target'] for r in call_receipts)==set(full.values()) and all(r['tool']=='Skill' and r['allNotError'] for r in call_receipts)
        facts['bothExactSkillToolCompleted']=both_exact_tools
        positive=term and objective and both_exact_tools and facts['newSessionDistinctFromR11'] and facts['nativeInit']['bothSkillNamesListed'] and facts['nativeInit']['bothSlashListed'] and facts['nativeInit']['tools']==['Skill'] and facts['nativeInit']['mcpServers']==[] and facts['frozenTreeUnchanged'] and live['process']['groupAfter'].get('state')=='stopped'
        facts['status']='passed-two-native-skills-same-session' if positive else 'observed-terminal-not-positive' if term else 'unknown-or-provider-error-no-repeat'
    except Exception as exc:facts['error']=red.text(type(exc).__name__+': '+str(exc))
    finally:
        write(out/'command-trace-sanitized.json',red.obj(trace))
        group=facts.get('process',{}).get('groupAfter',{});stopped=group.get('state')=='stopped' if facts['newModelPrompts'] else True
        facts['runtimeRemoved']=False
        if stopped:shutil.rmtree(rt);facts['runtimeRemoved']=not rt.exists()
        facts['strictCanonicalPhysicalModelIdentityVerified']=False;facts['providerBillingVerified']=False
        write(out/'operation.json',{'id':op,'state':facts['status'],'newModelPrompts':facts['newModelPrompts'],'retryPolicy':'do not repeat'})
        write(out/'result.json',red.obj(facts))
        assert red.scan(out),'secret scan failed'
        write(out/'secret-scan.json',{'passed':True,'secretValuesArchived':False,'variantCount':len(red.variants)})
        write(out/'cleanup.json',{'runtimeRemoved':facts['runtimeRemoved'],'nativeGroupStopped':stopped,'modelPrompts':facts['newModelPrompts'],'productionChanged':False})
        print(json.dumps({k:facts.get(k) for k in ('status','newModelPrompts','objectiveCorrect','markersInFinalAssistantOnly','bothExactSkillToolCompleted','nativeTerminalObserved','nativeInit','skillCalls','runtimeRemoved','error')},ensure_ascii=False))
    return 0 if facts['status']=='passed-two-native-skills-same-session' else 2
if __name__=='__main__':raise SystemExit(main())
