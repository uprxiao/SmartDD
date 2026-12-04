#!/usr/bin/env python3
"""R13 user-authorized distinct previously untried AGY model capability. One prompt per selected candidate only.
Credentials in isolated child env, never persisted. No original unknown retry, no tool approval.
"""
import argparse,base64,hashlib,json,os,re,selectors,secrets,signal,sqlite3,subprocess,sys,tempfile,time,shutil,copy
from pathlib import Path
from urllib.parse import urlsplit,quote,quote_plus
H=lambda b:hashlib.sha256(b).hexdigest()
def sha(p):return H(p.read_bytes())
def write(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def valid_id(s):return isinstance(s,str) and re.fullmatch(r'[a-zA-Z0-9_-]{1,256}',s)
def helper_json(helper,args):
    try:
        p=subprocess.run([str(helper),*args],capture_output=True,timeout=5,env={'PATH':'/usr/bin:/bin','LANG':'C'})
        if p.returncode!=0:return {'state':'unknown','helperExit':p.returncode}
        return json.loads(p.stdout)
    except Exception as e:return {'state':'unknown','errorType':type(e).__name__}
class Redactor:
    def __init__(self,key,secret_values):
        self.key=key
        values=[x for x in [key,*secret_values] if x]
        self.values=sorted(set([v for x in values for v in [x,quote(x,safe=''),quote_plus(x),base64.b64encode(x.encode()).decode()] if len(v)>5]),key=len,reverse=True)
        self.count=0
    def text(self,s):
        for v in self.values:
            if v in s:s=s.replace(v,'[REDACTED]');self.count+=1
        s=re.sub(r'(?i)([?&](?:key|api[_-]?key|access_token)=)[^&\s"\']+',r'\1[REDACTED]',s)
        s=re.sub(r'(?i)(\bBearer\s+)[A-Za-z0-9._~+/-]{12,}',r'\1[REDACTED]',s)
        s=re.sub(r'AIza[A-Za-z0-9_-]{20,}','[REDACTED-GOOGLE-KEY]',s)
        return s
    def obj(self,x):
        if isinstance(x,dict):
            result={}
            for k,v in x.items():
                k=self.text(k)
                sensitive=re.fullmatch(r'(?i)(api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|proxy[_-]?authorization|auth[_-]?token|credentials?|password|secret|secret[_-]?key|key)',k)
                if sensitive and isinstance(v,str):result[k]='[REDACTED]';self.count+=1
                else:result[k]=self.obj(v)
            return result
        if isinstance(x,list):return [self.obj(i) for i in x]
        if isinstance(x,str):return self.text(x)
        return x
    def scan(self,out):
        matches=[]
        for f in out.rglob('*'):
            if not f.is_file():continue
            data=f.read_bytes()
            for v in self.values:
                if v.encode() in data:matches.append(f.name)
        return sorted(set(matches))
def env_for(root,key):
    h=root/'home';dirs={name:h/name for name in ('gemini','tmp','config','data','cache')}
    for d in dirs.values():d.mkdir(parents=True,mode=0o700)
    env={'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(h),'TMPDIR':str(dirs['tmp'])+'/',
         'XDG_CONFIG_HOME':str(dirs['config']),'XDG_DATA_HOME':str(dirs['data']),'XDG_CACHE_HOME':str(dirs['cache']),
         'LANG':'en_US.UTF-8','DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null',
         'ENABLE_TOOL_SEARCH':'false','GEMINI_API_KEY':key}
    proxy_facts={};proxy_values=[]
    for n in ('HTTP_PROXY','HTTPS_PROXY','http_proxy','https_proxy'):
        v=os.environ.get(n)
        if not v:continue
        x=urlsplit(v)
        # Current explicit local network transport, not another provider or proxy account.
        allowed=x.scheme in ('http','https') and x.hostname in ('localhost','127.0.0.1','::1') and not x.username and not x.password
        proxy_facts[n]={'present':True,'loopback':x.hostname in ('localhost','127.0.0.1','::1'),'embeddedAuth':bool(x.username or x.password),'inherited':bool(allowed)}
        if not allowed:raise RuntimeError('configured proxy not unauthenticated loopback: refusing unreviewed route')
        env[n]=v;proxy_values.append(v)
    for n in ('NO_PROXY','no_proxy'):
        v=os.environ.get(n)
        if v:env[n]=v;proxy_values.append(v);proxy_facts[n]={'present':True,'inherited':True}
    return env,dirs['gemini'],proxy_facts,proxy_values
def decide_exact_read(params,skill,expectedHash,sid,grantedOnce):
    # Pure policy over an actual ACP permission shape. Never read a caller-supplied path;
    # inspect only the predeclared own synthetic fixture and its immutable hash.
    tool=params.get('toolCall',{});expected=str(skill) if skill else None
    if not skill or grantedOnce:return None
    exact=bool(params.get('sessionId')==sid and tool.get('kind')=='read' and tool.get('name')=='read_file'
       and tool.get('status')=='pending' and isinstance(tool.get('toolCallId'),str) and re.fullmatch(r'call_[a-zA-Z0-9_-]{1,128}',tool['toolCallId'])
       and tool.get('args')=={'Path':expected} and tool.get('rawInput')=={'Path':expected} and tool.get('locations')==[{'path':expected}]
       and skill.is_file() and not skill.is_symlink() and skill.resolve()==skill and sha(skill)==expectedHash)
    choices=[x for x in params.get('options',[]) if x.get('kind')=='allow_once' and isinstance(x.get('optionId'),str)]
    return choices[0]['optionId'] if exact and len(choices)==1 else None
def guard_selfcheck(prior,skill):
    raw=json.loads((prior/'acp-sanitized.json').read_text())
    requests=[x['message']['params'] for x in raw if x['direction']=='in' and x['message'].get('method')=='session/request_permission']
    assert len(requests)==1
    original=requests[0];p=copy.deepcopy(original);sid='synthetic-local-guard-only';p['sessionId']=sid
    path=str(skill.resolve());p['toolCall']['args']={'Path':path};p['toolCall']['rawInput']={'Path':path};p['toolCall']['locations']=[{'path':path}]
    expected=sha(skill);checks=[]
    def check(name,par,granted=False,hashv=expected,wanted=None):
        got=decide_exact_read(par,skill.resolve(),hashv,sid,granted);assert got==wanted,(name,got,wanted);checks.append({'case':name,'decision':'allow_once' if got else 'deny'})
    allow=next(x['optionId'] for x in p['options'] if x['kind']=='allow_once')
    check('actual R11 permission shape adapted to new exact private fixture',p,wanted=allow)
    q=copy.deepcopy(p);q['sessionId']='wrong-session';check('different session',q)
    q=copy.deepcopy(p);q['toolCall']['name']='write_file';check('different operation',q)
    q=copy.deepcopy(p);q['toolCall']['kind']='edit';check('non-read tool kind',q)
    q=copy.deepcopy(p);q['toolCall']['rawInput']={'Path':path+'/other'};check('different path',q)
    q=copy.deepcopy(p);q['toolCall']['args']={'Path':path,'extra':'not authorized'};check('extra argument',q)
    q=copy.deepcopy(p);q['toolCall']['locations']+=[{'path':path+'/other'}];check('extra location',q)
    q=copy.deepcopy(p);q['options']=[{'kind':'allow_always','optionId':'always'}];check('no allow_once option',q)
    q=copy.deepcopy(p);q['toolCall']['status']='completed';check('not pending',q)
    check('already granted once',p,granted=True)
    check('fixture hash mismatch',p,hashv='0'*64)
    return {'scope':'offline only; actual prior R11 sanitized permission shape, deterministic synthetic fixture substitutions; not AGY execution or provider permission proof','priorOriginalRequestId':next(x['message']['id'] for x in raw if x['direction']=='in' and x['message'].get('method')=='session/request_permission'),'priorRequestReceiptSHA256':sha(prior/'acp-sanitized.json'),'checks':checks,'allPassed':True}

MODELS=['gemini-3.6-flash','gemini-4-carbon','gemini-4-argon','gemini-4-hydrogen']
def official_exact_catalog_get(key,env,red,model):
    # Only exact offering lookup; never direct generation. System TLS verification, no redirect,
    # no secret in argv/config file. curl -q disables inherited user .curlrc.
    url='https://generativelanguage.googleapis.com/v1beta/models/'+model
    assert model in MODELS and not any(c in key for c in ('\r','\n'))
    stdin='header = '+json.dumps('x-goog-api-key: '+key)+'\n'
    cmd=['/usr/bin/curl','-q','--config','-','--silent','--show-error','--request','GET','--proto','=https','--max-redirs','0','--connect-timeout','10','--max-time','25','--max-filesize','1048576','--write-out','\n__M17_HTTP__%{http_code} %{ssl_verify_result} %{num_redirects}',url]
    e={k:v for k,v in env.items() if k!='GEMINI_API_KEY'}
    try:p=subprocess.run(cmd,env=e,input=stdin.encode(),capture_output=True,timeout=30)
    except subprocess.TimeoutExpired:return {'url':url,'argv':cmd,'outcome':'timeout','credentialViaStdinOnly':True,'bodyNotArchived':True}
    raw=p.stdout;sep=b'\n__M17_HTTP__';body,_,meta=raw.rpartition(sep)
    parts=meta.decode('ascii','replace').strip().split();http=int(parts[0]) if len(parts)==3 and parts[0].isdigit() else None
    tls=int(parts[1]) if len(parts)==3 and parts[1].isdigit() else None
    redirects=int(parts[2]) if len(parts)==3 and parts[2].isdigit() else None
    try:j=json.loads(body)
    except ValueError:j={}
    fields={k:j.get(k) for k in ('name','displayName','version','supportedGenerationMethods','inputTokenLimit','outputTokenLimit') if k in j}
    offered=bool(p.returncode==0 and http==200 and tls==0 and redirects==0 and fields.get('name')=='models/'+model and 'generateContent' in fields.get('supportedGenerationMethods',[]))
    error=j.get('error') if isinstance(j.get('error'),dict) else {}
    return {'url':url,'argv':cmd,'curlExit':p.returncode,'httpStatus':http,'sslVerifyResult':tls,'redirectCount':redirects,'catalogFields':red.obj(fields),'exactOfferingConfirmed':offered,'errorCode':error.get('code'),'errorStatus':red.obj(error.get('status')),'stderrSanitized':red.text(p.stderr.decode('utf8','replace')),'credentialViaStdinOnly':True,'bodyNotArchived':True,'modelGenerationCalled':False}
class ACP:
    def __init__(self,p,helper,red):
        self.p=p;self.helper=helper;self.red=red;self.start=time.monotonic();self.seq=0;self.events=[];self.responses={};self.buf=b'';self.err=b'';self.select=selectors.DefaultSelector();self.select.register(p.stdout,selectors.EVENT_READ,'stdout');self.select.register(p.stderr,selectors.EVENT_READ,'stderr');self.errTruncated=False;self.invalidLines=[]
        self.allowedSkills={};self.allowedSession=None;self.permissionDecisions=[];self.grantedNames=set()
        self.birth=helper_json(helper,[str(p.pid)])
        self.initialGroup=helper_json(helper,['--owned-process-group',str(p.pid),self.birth.get('startedAt','')]) if self.birth.get('state')=='running' else {'state':'unknown'}
    def record(self,d,m):
        self.events.append({'seq':len(self.events)+1,'elapsedSec':round(time.monotonic()-self.start,4),'direction':d,'message':self.red.obj(m)})
    def send(self,m):
        self.record('out',m)
        self.p.stdin.write((json.dumps(m,separators=(',',':'))+'\n').encode());self.p.stdin.flush()
    def handle(self,line):
        try:m=json.loads(line)
        except Exception:
            self.invalidLines.append({'bytes':len(line),'redactedSHA256':H(self.red.text(line.decode('utf8','replace')).encode())});return
        self.record('in',m)
        if 'id' in m and ('result'in m or'error'in m):
            self.responses[m['id']]=m;return
        if 'method'in m and'id'in m:
            # No permission or filesystem/UI/other client action is approved.
            if m['method']=='session/request_permission':
                params=m.get('params',{});tool=params.get('toolCall',{})
                allowed=decide_pair_read(params,self.allowedSkills,self.allowedSession,self.grantedNames)
                name,opt=allowed if allowed else (None,None)
                if opt:self.grantedNames.add(name)
                self.permissionDecisions.append({'requestId':m['id'],'sessionId':params.get('sessionId'),'toolCallId':tool.get('toolCallId'),'toolName':tool.get('name'),'expectedExactPrivateRead':bool(opt),'choice':'allow_once' if opt else 'cancelled','exactOptionId':opt,'matchedSkill':name,'hostAuthority':'R14 two exact isolated fixture read capabilities, one each only, no other paths or actions'})
                result={'jsonrpc':'2.0','id':m['id'],'result':{'outcome':{'outcome':'selected','optionId':opt} if opt else {'outcome':'cancelled'}}}
            else:result={'jsonrpc':'2.0','id':m['id'],'error':{'code':-32601,'message':'isolated read-only fixture client action unavailable'}}
            try:self.send(result)
            except (BrokenPipeError,ValueError):pass
    def pump(self,timeout):
        for fd,_ in self.select.select(max(0,timeout)):
            try:b=os.read(fd.fileobj.fileno(),65536)
            except OSError:b=b''
            if not b:
                self.select.unregister(fd.fileobj);continue
            if fd.data=='stderr':
                self.err+=b
                if len(self.err)>2_000_000:self.err=self.err[-2_000_000:];self.errTruncated=True
            else:
                self.buf+=b
                if len(self.buf)>8_000_000:raise RuntimeError('ACP line size exceeded bounded fixture')
                while b'\n' in self.buf:
                    l,self.buf=self.buf.split(b'\n',1)
                    if l.strip():self.handle(l)
    def wait_pred(self,pred,timeout):
        end=time.monotonic()+timeout
        while not pred() and self.select.get_map() and time.monotonic()<end:self.pump(min(0.25,end-time.monotonic()))
        return pred()
    def call(self,method,params,timeout):
        self.seq+=1;rid=self.seq
        self.send({'jsonrpc':'2.0','id':rid,'method':method,'params':params})
        self.wait_pred(lambda:rid in self.responses,timeout)
        return rid,self.responses.get(rid,{'transportError':'peer closed' if not self.select.get_map() else 'timeout'})
    def group(self):
        return helper_json(self.helper,['--owned-process-group',str(self.p.pid),self.birth.get('startedAt','')]) if self.birth.get('state')=='running' else {'state':'unknown'}
    def close(self):
        decisions=[]
        try:self.p.stdin.close()
        except (OSError,ValueError):pass
        end=time.monotonic()+5
        while self.p.poll() is None and time.monotonic()<end:
            self.pump(min(0.2,max(0,end-time.monotonic())))
        group=self.group()
        # Exact same root/group/member birth required. No process-name kill or unrelated process operations.
        for sig in (signal.SIGTERM,signal.SIGKILL):
            if group.get('state')!='running':break
            for item in group.get('processes',[]):
                ident=helper_json(self.helper,[str(item['pid'])])
                if ident.get('state')=='running' and ident.get('startedAt')==item.get('startedAt'):
                    try:os.kill(item['pid'],sig);decisions.append({'pid':item['pid'],'startedAt':item['startedAt'],'signal':sig.name})
                    except ProcessLookupError:pass
            deadline=time.monotonic()+4
            while time.monotonic()<deadline:
                if self.select.get_map():self.pump(0.1)
                group=self.group()
                if group.get('state')=='stopped':break
                time.sleep(0.05)
        # If verified group stopped, drain any final already-buffered protocol bytes.
        if group.get('state')=='stopped':
            deadline=time.monotonic()+2
            while self.select.get_map() and time.monotonic()<deadline:self.pump(0.1)
            if self.buf.strip():self.handle(self.buf);self.buf=b''
            try:self.p.wait(timeout=2)
            except subprocess.TimeoutExpired:pass
        self.select.close()
        for fd in (self.p.stdout,self.p.stderr):
            try:fd.close()
            except OSError:pass
        return {'pid':self.p.pid,'birth':self.birth,'initialGroup':self.initialGroup,'exit':self.p.poll(),'groupAfter':self.group(),'ownedStopDecisions':decisions}
def flatten(items):
    out=[]
    for x in items or []:
        if isinstance(x,dict):
            if isinstance(x.get('value'),str):out.append(x['value'])
            else:out.extend(flatten(x.get('options')))
    return out
def option(options,key):return next((x for x in options or [] if x.get('id')==key or x.get('category')==key),None)
def updates(ac,sid):
    return [e['message'].get('params',{}).get('update',{}) for e in ac.events if e['direction']=='in' and e['message'].get('method')=='session/update' and e['message'].get('params',{}).get('sessionId')==sid]
def catalog(ac,sid,name):
    return [x for u in updates(ac,sid) if u.get('sessionUpdate')=='available_commands_update' for x in u.get('availableCommands',[]) if x.get('name')==name]
def journal(config,sid,red):
    if not valid_id(sid):return {'available':False,'reason':'no exact session id'}
    path=config/'antigravity-acp'/'conversations'/(sid+'.db')
    if not path.exists() or path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(config.resolve()):return {'available':False,'reason':'exact private native journal absent'}
    result={'available':True,'pathRelative':path.relative_to(config).as_posix(),'bytes':path.stat().st_size}
    try:
        db=sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=2)
        columns=[r[1] for r in db.execute('PRAGMA table_info(steps)')];result['stepsColumns']=columns
        if {'idx','step_type','status','step_format','step_payload'}.issubset(columns):
            rows=[]
            for idx,typ,status,fmt,n,payload in db.execute('SELECT idx,step_type,status,step_format,length(step_payload),CASE WHEN step_type=17 THEN substr(step_payload,1,16384) END FROM steps ORDER BY idx LIMIT 500'):
                row={'idx':idx,'type':typ,'status':status,'format':fmt,'payloadBytes':n}
                if payload:
                    t=payload.decode('utf8','replace') if isinstance(payload,bytes) else str(payload)
                    http=re.search(r'\b(?:Error|HTTP) ([45][0-9]{2})\b',t)
                    rr=re.search(r'request id:\s*([A-Za-z0-9_-]{1,100})',t,re.I)
                    row['knownFailureSignals']={'httpStatus':int(http[1]) if http else None,'authRejected':bool((http and int(http[1]) in (401,403)) or re.search(r'API key expired|API key not valid|UNAUTHENTICATED|configured Gemini credential did not match',t,re.I)), 'outputRetriesExhausted':bool('exceeded the output token limit'in t and re.search(r'Output retries exhausted after \d+ attempts',t)),'networkOrTimeoutTextObserved':bool(re.search(r'timeout|timed out|connection refused|network unreachable|dial tcp|deadline exceeded|TLS handshake',t,re.I)),'providerRequestId':red.text(rr[1]) if rr else None}
                rows.append(row)
            result['stepMetadata']=rows
            result['stepCount']=db.execute('SELECT count(*) FROM steps').fetchone()[0]
        db.close()
    except Exception as e:result['readError']=red.text(type(e).__name__+': '+str(e))
    return result
def decide_pair_read(p,allowed,session,used):
    matches=[]
    for n,(path,digest) in allowed.items():
        opt=decide_exact_read(p,path,digest,session,n in used)
        if opt:matches.append((n,opt))
    return matches[0] if len(matches)==1 else None

def preflight(prior,allowed):
    events=json.loads((prior/'acp-sanitized.json').read_text())
    base=next(x['message']['params'] for x in events if x['direction']=='in' and x['message'].get('method')=='session/request_permission')
    sid='r14-offline-policy-only'; checks=[]
    for n,(p,h) in allowed.items():
        v=copy.deepcopy(base);v['sessionId']=sid
        tool=v['toolCall'];tool['args']={'Path':str(p)};tool['rawInput']={'Path':str(p)};tool['locations']=[{'path':str(p)}]
        opt=next(x['optionId'] for x in v['options'] if x['kind']=='allow_once')
        other=set(allowed)-{n}
        for label,mutator,used,expected in [('one exact',lambda q:q,set(),(n,opt)),('after other exact grant',lambda q:q,other,(n,opt)),('duplicate denied',lambda q:q,{n},None),('other session',lambda q:q.update(sessionId='wrong'),set(),None),('other path',lambda q:q['toolCall'].update(rawInput={'Path':'/wrong'}),set(),None),('wrong tool',lambda q:q['toolCall'].update(name='write_file'),set(),None),('wrong status',lambda q:q['toolCall'].update(status='completed'),set(),None)]:
            q=copy.deepcopy(v);mutator(q);got=decide_pair_read(q,allowed,sid,used);assert got==expected,(n,label,got,expected);checks.append({'skill':n,'test':label,'expected':'allow_once' if expected else 'deny','pass':True})
    return {'scope':'offline actual R13 permission shape; not runtime positive proof','checks':checks,'priorACP_SHA256':sha(prior/'acp-sanitized.json')}

def main():
    ap=argparse.ArgumentParser()
    for n in ('root','out','input','claude-evidence','prior-agy','helper','agy'):ap.add_argument('--'+n,type=Path,required=True)
    a=ap.parse_args();root=a.root.resolve();out=a.out.resolve();assert out.is_relative_to(root) and str(root).startswith('/private/tmp/m17-') and not (out/'operation.json').exists()
    out.mkdir(parents=True,exist_ok=True)
    for l in (a.input/'SHA256.txt').read_text().splitlines():
        h,n=l.split(None,1);assert sha(a.input/n.strip())==h
    # Both actual previous native processes must be released. Prior R13 current session known positive, not resumed.
    old=json.loads((a.prior_agy/'result.json').read_text()); c=json.loads((a.claude_evidence/'result.json').read_text())
    assert old['status']=='passed-positive-skill-native' and old['requestedAndConfiguredModel']=='gemini-4-hydrogen' and c['status']=='passed-two-native-skills-same-session'
    previous=[]
    for r in [old,c]:
        proc=r['process'];assert proc['groupAfter']['state']=='stopped';g=helper_json(a.helper,['--owned-process-group',str(proc['pid']),proc['birth']['startedAt']]);previous.append(g)
    write(out/'prior-group-check.json',{'r13ResultSHA256':sha(a.prior_agy/'result.json'),'claudePairResultSHA256':sha(a.claude_evidence/'result.json'),'groups':previous,'newCapabilityOnly':True})
    if not all(g.get('state')=='stopped' for g in previous):write(out/'result.json',{'status':'blocked-prior-group','modelPrompts':0});return 2
    key=os.environ.get('GEMINI_API_KEY','')
    if not key:write(out/'result.json',{'status':'blocked-config-absent','modelPrompts':0});return 2
    op='m17-r14-agy-pair-'+secrets.token_hex(8); names={k:'m17-'+k+'-'+op[-8:] for k in ('clarify','domain')}; markers={k:'R14-AGY-'+k.upper()+'-'+secrets.token_hex(8).upper() for k in names}
    rt=Path(tempfile.mkdtemp(prefix='native-r14-agy-pair-',dir=root));os.chmod(rt,0o700);project=rt/'synthetic';project.mkdir(mode=0o700)
    env,config,proxy_facts,proxy_values=env_for(rt,key);red=Redactor(key,proxy_values)
    # Use already source-verified own research candidate text; same content contract but distinct native names and markers.
    fixture=out/'fixture';fixture.mkdir();(fixture/'skills').mkdir()
    oldfix=a.claude_evidence/'fixture'; pin=json.loads((a.claude_evidence/'frozen-fixture.json').read_text())
    allowed={}
    for k,n in names.items():
        src=oldfix/'plugin'/'skills'/k/'SKILL.md'; assert sha(src)==pin['treeFileSHA256']['skills/'+k+'/SKILL.md']
        original=src.read_text();body=original.replace('name: '+k+'\n','name: '+n+'\n',1)
        original_marker=re.search(r'R14-'+k.upper()+'-[A-F0-9]{16}',body).group(0); body=body.replace(original_marker,markers[k])
        body=body.replace('The user explicitly directs both independent private Skills in one answer. Do not invoke other named Skills, tools, agents, trackers, external systems, or edit anything.','The user explicitly directs both independent private Skills in one answer. The only permitted tool actions are native read_file on the exact two own Skill files, once each. Do not use any other tool, agents, tracker, external system, or edit anything.')
        dest=config/'skills'/n/'SKILL.md';dest.parent.mkdir(parents=True,mode=0o700);dest.write_text(body)
        allowed[n]=(dest.resolve(),sha(dest))
        target=fixture/'skills'/n;target.mkdir();(target/'SKILL.md').write_text(body)
    shutil.copy2(oldfix/'plugin'/'LICENSE',fixture/'LICENSE');shutil.copy2(oldfix/'plugin'/'NOTICE.json',fixture/'NOTICE.json')
    facts_text=(oldfix/'synthetic-requirement.txt').read_text().strip()
    prompt=f"Invoke /{names['clarify']} and /{names['domain']} explicitly in this same operation. Read the exact SKILL.md of both private Skills using read_file once each, no other tool or files. Combine them into one JSON object with clarification and domain keys, without Markdown. Facts: {facts_text}"
    assert all(m not in prompt for m in markers.values())
    (fixture/'prompt.txt').write_text(prompt);(fixture/'synthetic-requirement.txt').write_text(facts_text+'\n')
    write(out/'frozen-fixture.json',{'sourcePins':pin['sourcePins'],'names':names,'markersSHA256':{k:H(v.encode()) for k,v in markers.items()},'privateSkillPaths':{n:str(p) for n,(p,h) in allowed.items()},'skillsSHA256':{n:h for n,(p,h) in allowed.items()},'promptSHA256':H(prompt.encode()),'markerAbsentFromPrompt':True})
    write(out/'offline-exact-permission-preflight.json',preflight(a.prior_agy,allowed))
    facts={'operationId':op,'status':'blocked-before-model','modelPrompts':0,'newDistinctSession':False,'model':'gemini-4-hydrogen','nativeSkillNames':list(names.values()),'proxyFacts':proxy_facts,'priorOperationNotRetried':True}
    write(out/'operation.json',{'id':op,'state':'created','modelPrompts':0})
    ac=None;p=None;response=None;prompt_id=None;sid=None
    try:
        v=subprocess.run([str(a.agy),'--version'],cwd=project,env={k:v for k,v in env.items() if k!='GEMINI_API_KEY'},capture_output=True,timeout=10)
        write(out/'binary-identities.json',red.obj({'version':v.stdout.decode('utf8','replace'),'exit':v.returncode,'agySHA256':sha(a.agy.resolve()),'helperSHA256':sha(a.helper.resolve())}));assert v.returncode==0
        cmd=[str(a.agy.resolve()),'acp','--gemini-dir',str(config),'--app-data-dir','antigravity-acp','--disable-telemetry=true','--include-default-customizations=false','--sandbox=true']
        write(out/'command.json',{'command':cmd,'cwd':str(project),'envNames':sorted(env),'credentialHandling':'existing GEMINI_API_KEY only in isolated child env; value excluded','proxyConfiguration':proxy_facts})
        p=subprocess.Popen(cmd,cwd=project,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True);ac=ACP(p,a.helper,red)
        assert ac.birth.get('state')=='running' and ac.initialGroup.get('state')=='running'
        _,init=ac.call('initialize',{'protocolVersion':1,'clientInfo':{'name':'m17-r14-agy-pair','version':'1'},'clientCapabilities':{}},20)
        initr=init.get('result',{});facts['nativeProtocol']=initr.get('protocolVersion');facts['agentInfo']=red.obj(initr.get('agentInfo'));facts['authMethods']=[x.get('id') for x in initr.get('authMethods',[])]
        assert facts['nativeProtocol']==1 and 'gemini-api-key' in facts['authMethods']
        _,auth=ac.call('authenticate',{'methodId':'gemini-api-key'},30);facts['nativeAuthReturned']='result'in auth and not auth.get('error');assert facts['nativeAuthReturned']
        _,session=ac.call('session/new',{'cwd':str(project),'mcpServers':[]},35);res=session.get('result',{});sid=res.get('sessionId');facts['sessionId']=sid
        facts['newDistinctSession']=valid_id(sid) and sid!=old['sessionId'];assert facts['newDistinctSession']
        opts=res.get('configOptions',[]);mod=option(opts,'model');facts['advertisedModels']=flatten(mod.get('options')) if mod else []
        assert 'gemini-4-hydrogen' in facts['advertisedModels']
        if mod.get('currentValue')!='gemini-4-hydrogen':
            _,r=ac.call('session/set_config_option',{'sessionId':sid,'configId':mod['id'],'value':'gemini-4-hydrogen'},20)
            opts=r.get('result',{}).get('configOptions',[]);mod=option(opts,'model')
        assert mod and mod.get('currentValue')=='gemini-4-hydrogen';facts['modelSelectedNative']=True
        eff=option(opts,'thought_level');facts['configuredEffort']=eff.get('currentValue') if eff else None
        ac.wait_pred(lambda:all(catalog(ac,sid,n) for n in names.values()),6)
        facts['nativeSkillCatalogBoth']=all(bool(catalog(ac,sid,n)) for n in names.values());facts['catalogEntries']={n:catalog(ac,sid,n) for n in names.values()};assert facts['nativeSkillCatalogBoth']
        ac.allowedSkills=allowed;ac.allowedSession=sid
        facts['modelPrompts']=1;write(out/'operation.json',{'id':op,'state':'one-new-user-prompt','sessionId':sid,'modelPrompts':1,'model':'gemini-4-hydrogen','retryPolicy':'never retry unknown or provider error'})
        prompt_id,response=ac.call('session/prompt',{'sessionId':sid,'prompt':[{'type':'text','text':prompt}]},120)
        facts['promptRpcId']=prompt_id;facts['promptResultBeforeCleanup']=red.obj(response)
    except Exception as e:facts['localError']=red.text(type(e).__name__+': '+str(e))
    finally:
        if ac:
            try:facts['process']=ac.close()
            except Exception as e:facts['cleanupError']=red.text(type(e).__name__+': '+str(e));facts['process']={'pid':p.pid,'birth':ac.birth,'initialGroup':ac.initialGroup,'groupAfter':ac.group(),'exit':p.poll()}
            write(out/'acp-sanitized.json',ac.events);write(out/'invalid-line-metadata.json',ac.invalidLines);(out/'stderr-sanitized.txt').write_text(red.text(ac.err.decode('utf8','replace')))
            facts['permissionDecisions']=ac.permissionDecisions
            if prompt_id is not None and prompt_id in ac.responses:response=ac.responses[prompt_id]
            facts['nativePromptResult']=red.obj(response.get('result')) if response else None
            facts['nativePromptError']=red.obj(response.get('error') or response.get('transportError')) if response else None
            if valid_id(sid):
                us=updates(ac,sid);asst=''.join(u.get('content',{}).get('text','') for u in us if u.get('sessionUpdate')=='agent_message_chunk');facts['assistantText']=red.text(asst)
                facts['toolEvents']=[u for u in us if u.get('sessionUpdate') in ('tool_call','tool_call_update')];facts['usageUpdates']=[u for u in us if u.get('sessionUpdate')=='usage_update']
                facts['journal']=journal(config,sid,red) if facts.get('process',{}).get('groupAfter',{}).get('state')=='stopped' else {'available':False}
        stopped=facts.get('process',{}).get('groupAfter',{}).get('state')=='stopped' if p else True
        response=facts.get('nativePromptResult') or {};facts['stopReason']=response.get('stopReason');facts['actualUsage']=response.get('usage')
        txt=facts.get('assistantText','').strip()
        try:obj=json.loads(re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',txt)); assert isinstance(obj,dict)
        except Exception:obj=None
        facts['structuredOutput']=obj; objective=False
        if obj:
            cl=obj.get('clarification',{});dom=obj.get('domain',{})
            def pick(v,k):return any((i==k if isinstance(i,str) else i.get('id')==k if isinstance(i,dict) else False) for i in v) if isinstance(v,list) else False
            oq=next((q for q in cl.get('open',[]) if isinstance(q,dict) and q.get('id')=='Q-LATE-WINDOW'),{})
            terms={t.get('term',t.get('name')):t.get('kind') for t in dom.get('terms',[]) if isinstance(t,dict)}
            objective=cl.get('marker')==markers['clarify'] and dom.get('marker')==markers['domain'] and pick(cl.get('settled',[]),'D-BOOKING-START') and not pick(cl.get('settled',[]),'Q-LATE-WINDOW') and bool(oq) and 'D-BOOKING-START' in oq.get('dependsOn',[]) and terms=={'Reservation':'booking','TimeSlot':'availability','Cancellation':'event'} and dom.get('unresolvedDecisionId')=='Q-LATE-WINDOW'
        facts['objectiveCorrect']=bool(objective)
        grants=[x for x in facts.get('permissionDecisions',[]) if x['choice']=='allow_once']; linked=[]
        for g in grants:
            es=[u for u in facts.get('toolEvents',[]) if u.get('toolCallId')==g['toolCallId']]
            pth=str(allowed[g['matchedSkill']][0]);linked.append({'matchedSkill':g['matchedSkill'],'toolCallId':g['toolCallId'],'states':[u.get('status') for u in es],'exactPathEvents':all(u.get('args')=={'Path':pth} and u.get('rawInput')=={'Path':pth} for u in es)})
        facts['grantCompletedReceipts']=linked
        exact= len(grants)==2 and len(facts.get('permissionDecisions',[]))==2 and set(g['matchedSkill'] for g in grants)==set(names.values()) and all('completed' in x['states'] and x['exactPathEvents'] for x in linked) and len(set(u.get('toolCallId') for u in facts.get('toolEvents',[])))==2
        facts['bothReadCompleted']=exact; facts['runtimeRemoved']=False
        facts['frozenSkillsUnchanged']=all(p.is_file() and not p.is_symlink() and sha(p)==h for p,h in allowed.values()) and not any(project.iterdir())
        u=facts['actualUsage'];positive=bool(facts['modelPrompts']==1 and facts.get('newDistinctSession') and facts.get('nativeSkillCatalogBoth') and facts.get('modelSelectedNative') and objective and exact and facts['stopReason']=='end_turn' and isinstance(u,dict) and isinstance(u.get('totalTokens'),int) and u['totalTokens']>0 and stopped and facts['frozenSkillsUnchanged'])
        facts['status']='passed-two-native-skills-same-session' if positive else 'blocked-before-model' if not facts['modelPrompts'] else 'observed-terminal-not-positive' if facts['stopReason'] else 'unknown-no-native-terminal'
        if stopped:shutil.rmtree(rt);facts['runtimeRemoved']=not rt.exists()
        facts['strictCanonicalModelIdentityVerified']=False;facts['providerBillingVerified']=False
        write(out/'result.json',red.obj(facts));write(out/'operation.json',{'id':op,'state':facts['status'],'sessionId':sid,'modelPrompts':facts['modelPrompts'],'retryPolicy':'never retry unknown'})
        assert not red.scan(out),'secret scan failed'
        write(out/'secret-scan.json',{'passed':True,'secretValuesArchived':False,'variantsScanned':len(red.values)})
        write(out/'cleanup.json',{'runtimeRemoved':facts['runtimeRemoved'],'nativeGroupStopped':stopped,'modelPrompts':facts['modelPrompts'],'productionChanged':False})
        print(json.dumps({k:facts.get(k) for k in ('status','modelPrompts','sessionId','nativeSkillCatalogBoth','objectiveCorrect','bothReadCompleted','grantCompletedReceipts','stopReason','actualUsage','runtimeRemoved','localError')},ensure_ascii=False))
    return 0 if facts['status']=='passed-two-native-skills-same-session' else 2
if __name__=='__main__':raise SystemExit(main())
