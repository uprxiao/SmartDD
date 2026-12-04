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
        self.allowedSkill=None;self.allowedSession=None;self.allowedSkillHash=None;self.permissionDecisions=[];self.grantedOnce=False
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
                opt=decide_exact_read(params,self.allowedSkill,self.allowedSkillHash,self.allowedSession,self.grantedOnce)
                if opt:self.grantedOnce=True
                self.permissionDecisions.append({'requestId':m['id'],'sessionId':params.get('sessionId'),'toolCallId':tool.get('toolCallId'),'toolName':tool.get('name'),'expectedExactPrivateRead':bool(opt),'choice':'allow_once' if opt else 'cancelled','exactOptionId':opt,'hostAuthority':'explicit isolated R12 fixture-only read capability, never user/daily/project files'})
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
def main():
    ap=argparse.ArgumentParser()
    for n in ('root','out','input','old','prior','prior2','r12','helper','agy'):ap.add_argument('--'+n,type=Path,required=True)
    ap.add_argument('--model',choices=MODELS,required=True);ap.add_argument('--previous',type=Path,nargs='*',default=[])
    a=ap.parse_args();root=a.root.resolve();out=a.out.resolve();assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and not (out/'operation.json').exists()
    out.mkdir(parents=True,exist_ok=True)
    key=os.environ.get('GEMINI_API_KEY','')
    if not key:write(out/'result.json',{'status':'blocked','reason':'GEMINI_API_KEY absent','modelPrompts':0});return 2
    for l in (a.input/'SHA256.txt').read_text().splitlines():
        h,n=l.split(None,1);assert sha(a.input/n.strip())==h
    old=json.loads((a.old/'result.json').read_text());manifest=json.loads((a.old/'manifest.json').read_text())
    for f in manifest['files']:assert sha(a.old/f['path'])==f['sha256']
    pold=old['process'];assert old['modelPrompts']==1 and old['promptError']=='timeout' and not old['stopReason'] and pold['groupAfter']['state']=='stopped'
    old_pid=helper_json(a.helper,[str(pold['pid'])]);old_group=helper_json(a.helper,['--owned-process-group',str(pold['pid']),pold['birth']['startedAt']])
    write(out/'old-operation-proof.json',{'priorResultSHA256':sha(a.old/'result.json'),'priorManifestSHA256':sha(a.old/'manifest.json'),'priorSessionId':old['sessionId'],'priorPromptDisposition':'unknown-not-retried','priorProcessRecorded':pold,'currentOldPidObservation':old_pid,'currentExactOldGroupObservation':old_group})
    if old_group.get('state')!='stopped':write(out/'result.json',{'status':'blocked','reason':'old exact group not verified stopped','modelPrompts':0});return 2
    prior=json.loads((a.prior/'result.json').read_text());prior2=json.loads((a.prior2/'result.json').read_text())
    assert prior['nativeTerminalObserved'] and prior['modelPrompts']==1 and prior['stopReason']=='end_turn' and not prior['assistantMarkerExact'] and prior['permissionRequests']==1
    assert prior2['modelPrompts']==1 and prior2['status']=='unknown-no-native-terminal' and prior2['nativePromptError']=='timeout' and prior2['permissionRequests']==0 and not prior2['nativeTerminalObserved']
    prev=[]
    for pth,pr in [(a.prior,prior),(a.prior2,prior2)]:
        pp=pr['process'];assert pp['groupAfter']['state']=='stopped'
        current=helper_json(a.helper,['--owned-process-group',str(pp['pid']),pp['birth']['startedAt']])
        prev.append({'operationId':pr['operationId'],'sessionId':pr['sessionId'],'resultSHA256':sha(pth/'result.json'),'originalDisposition':pr['status'],'originalPermissionRequests':pr['permissionRequests'],'currentExactGroup':current})
    write(out/'r11-prior-operations-proof.json',{'priorR11':[x for x in prev],'noPriorOperationRetried':True,'unknownDoesNotAuthorizeRetry':True})
    if not all(x['currentExactGroup'].get('state')=='stopped' for x in prev):write(out/'result.json',{'status':'blocked','reason':'prior exact groups not stopped','modelPrompts':0});return 2
    # R12 two actual historical operations and all earlier R13 candidates are immutable;
    # do not repeat a selected model and prove exact previous local process release.
    earlier=[a.r12/'attempt-001',a.r12/'attempt-002',*a.previous]
    prev_rows=[];used_models=set();old_sessions={old['sessionId'],prior['sessionId'],prior2['sessionId']};old_markers={H(old['marker'].encode()),prior['markerSHA256'],prior2['markerSHA256']}
    for pth in earlier:
        r=json.loads((pth/'result.json').read_text())
        if r.get('sessionId'):old_sessions.add(r['sessionId'])
        if r.get('markerSHA256'):old_markers.add(r['markerSHA256'])
        if pth in a.previous:used_models.add(r.get('requestedModelCandidate'))
        pg=r.get('process');current={'state':'stopped','note':'no process was launched'} if not pg and r.get('modelPrompts')==0 else None
        if pg:
            assert pg['groupAfter']['state']=='stopped'
            current=helper_json(a.helper,['--owned-process-group',str(pg['pid']),pg['birth']['startedAt']])
        prev_rows.append({'operationId':r.get('operationId'),'sessionId':r.get('sessionId'),'modelCandidate':r.get('requestedModelCandidate') or r.get('requestedAndConfiguredModel'),'resultSHA256':sha(pth/'result.json'),'originalDisposition':r['status'],'modelPrompts':r.get('modelPrompts'),'currentExactGroup':current})
    write(out/'prior-distinct-operations-proof.json',{'priorOperations':prev_rows,'noPriorOperationRetried':True,'candidate':a.model,'priorR13Models':sorted(x for x in used_models if x),'newCapability':'new distinct model, never a switch within past unknown operation'})
    if a.model in used_models or not all(x.get('currentExactGroup') and x['currentExactGroup'].get('state')=='stopped' for x in prev_rows):
        write(out/'result.json',{'status':'blocked','reason':'distinct model or prior group proof unavailable','modelPrompts':0,'requestedModelCandidate':a.model});return 2
    op='m17-r13-agy-distinct-'+a.model+'-'+secrets.token_hex(8)
    marker='R13-AGY-POSITIVE-'+secrets.token_hex(8).upper()
    skillname='m17-r13-positive-'+op[-8:];prompt='/'+skillname
    assert marker not in prompt and H(marker.encode()) not in old_markers
    rt=Path(tempfile.mkdtemp(prefix='native-r13-agy-',dir=root));os.chmod(rt,0o700)
    project=rt/'empty-project';project.mkdir(mode=0o700)
    env,config,proxy_facts,proxy_values=env_for(rt,key);red=Redactor(key,proxy_values)
    skill=config/'skills'/skillname/'SKILL.md';skill.parent.mkdir(parents=True,mode=0o700)
    skill.write_text('---\nname: '+skillname+'\ndescription: Harmless R13 distinct model positive isolated marker response only.\n---\nReply with exactly the following fixture marker and no other text: '+marker+'\nThe only allowed tool action is the native read of this exact synthetic Skill file to load it. After the read, reply with the exact marker only. Do not use any other tool, read any other file, or modify any file.\n')
    guard=guard_selfcheck(a.prior,skill);write(out/'offline-exact-permission-preflight.json',guard)
    facts={'requestedModelCandidate':a.model,'operationId':op,'status':'observed_not_passed','modelPrompts':0,'automaticRetries':0,'priorOperationNotRetried':True,
           'providerRoute':'existing configured GEMINI_API_KEY, no alternate endpoint or account','proxyEnvironment':proxy_facts,'nativeSkillName':skillname,'skillSHA256':sha(skill),'markerSHA256':H(marker.encode()),'promptContainsMarker':False,'nativeSkillCatalogConfirmed':False}
    write(out/'operation.json',{'id':op,'state':'created','newSessionOnly':True,'modelPrompts':0})
    write(out/'synthetic-skill.json',{'name':skillname,'marker':marker,'pathRelative':skill.relative_to(config).as_posix(),'sha256':sha(skill),'prompt':prompt,'scope':'own synthetic harmless fixture, never reuse operation'})
    ac=None;p=None;prompt_id=None;response=None;sid=None
    try:
        version_env={k:v for k,v in env.items() if k!='GEMINI_API_KEY'}
        version=subprocess.run([str(a.agy),'--version'],cwd=project,env=version_env,capture_output=True,timeout=10)
        write(out/'binary-identities.json',red.obj({'agyPath':str(a.agy.resolve()),'agySHA256':sha(a.agy.resolve()),'agyVersionExit':version.returncode,'agyVersionStdout':version.stdout.decode('utf8','replace'),'agyVersionStderr':version.stderr.decode('utf8','replace'),'helperPath':str(a.helper.resolve()),'helperSHA256':sha(a.helper.resolve())}))
        if version.returncode!=0:raise RuntimeError('agy version not available')
        cmd=[str(a.agy.resolve()),'acp','--gemini-dir',str(config),'--app-data-dir','antigravity-acp','--disable-telemetry=true','--include-default-customizations=false','--sandbox=true']
        write(out/'command.json',{'command':cmd,'cwd':str(project),'envNames':sorted(env),'secretHandling':'key inherited only GEMINI_API_KEY; no values archived','proxyConfiguration':proxy_facts,'credentialSource':'current environment, no daily data/account files','fixtureSkillSHA256':facts['skillSHA256']})
        p=subprocess.Popen(cmd,cwd=project,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
        ac=ACP(p,a.helper,red)
        if ac.birth.get('state')!='running' or ac.initialGroup.get('state')!='running' or not any(i.get('pid')==p.pid and i.get('startedAt')==ac.birth.get('startedAt') for i in ac.initialGroup.get('processes',[])):raise RuntimeError('native process birth/group unverified before any model prompt')
        _,init=ac.call('initialize',{'protocolVersion':1,'clientInfo':{'name':'m17-r13-agy-distinct','version':'1'},'clientCapabilities':{}},20)
        initr=init.get('result',{});facts['nativeProtocol']=initr.get('protocolVersion');facts['agentInfo']=red.obj(initr.get('agentInfo'));facts['authMethods']=[x.get('id') for x in initr.get('authMethods',[])]
        if facts['nativeProtocol']!=1 or 'gemini-api-key' not in facts['authMethods']:raise RuntimeError('ACP/auth method not confirmed')
        _,auth=ac.call('authenticate',{'methodId':'gemini-api-key'},30);facts['nativeAuthReturned']='result'in auth and not auth.get('error')
        if not facts['nativeAuthReturned']:facts['nativeAuthError']=red.obj(auth.get('error') or auth.get('transportError'));raise RuntimeError('native authentication result absent')
        _,session=ac.call('session/new',{'cwd':str(project),'mcpServers':[]},35)
        res=session.get('result',{});sid=res.get('sessionId');facts['sessionId']=sid
        if not valid_id(sid) or sid in old_sessions:raise RuntimeError('new unique session missing')
        opts=res.get('configOptions',[]);facts['initialConfigOptions']=red.obj(opts)
        mod=option(opts,'model');model=a.model
        facts['advertisedModels']=flatten(mod.get('options')) if mod else []
        facts['initialModel']=mod.get('currentValue') if mod else None
        if model not in facts['advertisedModels']:raise RuntimeError('distinct selected model not in current native catalogue; no prompt')
        official=official_exact_catalog_get(key,env,red,model);write(out/'official-exact-catalog-get.json',official)
        facts['officialExactOffering']=official.get('exactOfferingConfirmed',False)
        if not facts['officialExactOffering']:raise RuntimeError('official exact authenticated selected offering not confirmed; no prompt')
        if mod.get('currentValue')!=model:
            _,r=ac.call('session/set_config_option',{'sessionId':sid,'configId':mod['id'],'value':model},20)
            opts=r.get('result',{}).get('configOptions',[]);mod=option(opts,'model')
            if not mod or mod.get('currentValue')!=model:raise RuntimeError('native model selection not confirmed')
        facts['requestedAndConfiguredModel']=model
        eff=option(opts,'thought_level');facts['advertisedEffort']=flatten(eff.get('options')) if eff else [];facts['initialEffortAfterModel']=eff.get('currentValue') if eff else None
        if eff:
            requested='low' if 'low'in facts['advertisedEffort'] else 'minimal' if 'minimal'in facts['advertisedEffort'] else eff.get('currentValue') if eff.get('currentValue') in facts['advertisedEffort'] else None
            facts['requestedEffort']=requested
            if requested and eff.get('currentValue')!=requested:
                _,r=ac.call('session/set_config_option',{'sessionId':sid,'configId':eff['id'],'value':requested},20)
                options2=r.get('result',{}).get('configOptions',[]);confirmed=option(options2,'thought_level');mod2=option(options2,'model')
                if not confirmed or confirmed.get('currentValue')!=requested or not mod2 or mod2.get('currentValue')!=model:raise RuntimeError('native thought_level/model combination not confirmed')
                opts=options2;eff=confirmed;facts['effortChangedViaActualRPC']=True
            else:facts['effortChangedViaActualRPC']=False
            facts['configuredEffort']=eff.get('currentValue')
        else:facts['configuredEffort']=None
        if eff and facts.get('configuredEffort') not in facts['advertisedEffort']:raise RuntimeError('native advertised effort not confirmed; no prompt')
        ac.wait_pred(lambda:bool(catalog(ac,sid,skillname)),6)
        facts['nativeSkillCatalogConfirmed']=bool(catalog(ac,sid,skillname));facts['skillCatalogEntries']=catalog(ac,sid,skillname)
        if not facts['nativeSkillCatalogConfirmed']:raise RuntimeError('exact private Skill absent from native catalog; no model prompt')
        ac.allowedSkill=skill.resolve();ac.allowedSkillHash=sha(skill);ac.allowedSession=sid
        # Persist issued boundary BEFORE the native call. Never reuse this operation.
        facts['modelPrompts']=1
        write(out/'operation.json',{'id':op,'state':'prompt-intended-and-issued-once','newSessionOnly':True,'sessionId':sid,'model':model,'configuredEffort':facts.get('configuredEffort'),'modelPrompts':1,'retryPolicy':'never retry unknown'})
        prompt_id,response=ac.call('session/prompt',{'sessionId':sid,'prompt':[{'type':'text','text':prompt}]},120)
        facts['promptRpcId']=prompt_id;facts['promptWaitError']=red.obj(response.get('error') or response.get('transportError'))
        facts['promptResultBeforeCleanup']=red.obj(response.get('result'))
    except Exception as e:facts['localError']=red.text(type(e).__name__+': '+str(e))
    finally:
        if ac:
            try:facts['process']=ac.close()
            except Exception as e:facts['cleanupError']=red.text(type(e).__name__+': '+str(e));facts['process']={'birth':ac.birth,'initialGroup':ac.initialGroup,'groupAfter':ac.group(),'exit':p.poll()}
            write(out/'acp-sanitized.json',ac.events)
            write(out/'invalid-line-metadata.json',ac.invalidLines)
            (out/'stderr-sanitized.txt').write_text(red.text(ac.err.decode('utf8','replace')))
            facts['stderrTruncated']=ac.errTruncated
            facts['permissionDecisions']=ac.permissionDecisions;facts['exactFixtureReadGrantCount']=sum(x['choice']=='allow_once' for x in ac.permissionDecisions)
            if prompt_id is not None and prompt_id in ac.responses:
                response=ac.responses[prompt_id]
            if response is not None:
                facts['nativePromptResult']=red.obj(response.get('result'));facts['nativePromptError']=red.obj(response.get('error') or response.get('transportError'))
                facts['stopReason']=response.get('result',{}).get('stopReason')
            if valid_id(sid):
                us=updates(ac,sid);asst=''.join(u.get('content',{}).get('text','') for u in us if u.get('sessionUpdate')=='agent_message_chunk')
                facts['assistantMarkerExact']=asst.strip()==marker;facts['assistantMarkerPresent']=marker in asst;facts['assistantTextSHA256']=H(asst.encode())
                facts['toolEvents']=[u for u in us if u.get('sessionUpdate') in ('tool_call','tool_call_update')]
                facts['permissionRequests']=sum(e['direction']=='in' and e['message'].get('method')=='session/request_permission' for e in ac.events)
                facts['usageUpdates']=[u for u in us if u.get('sessionUpdate')=='usage_update'];facts['otherUsageOrModelReceiptUpdates']=[u for u in us if any(k in u for k in ('usageMetadata','tokenUsage','modelUsage','modelId','modelVersion'))]
                facts['nativeSessionUpdateKinds']=sorted(set(str(u.get('sessionUpdate')) for u in us))
                facts['journal']=journal(config,sid,red) if facts.get('process',{}).get('groupAfter',{}).get('state')=='stopped' else {'available':False,'reason':'group stop unproven'}
        stopped=facts.get('process',{}).get('groupAfter',{}).get('state')=='stopped' if p is not None else True
        terminal=facts.get('stopReason') is not None and facts.get('nativePromptResult') is not None
        facts['nativeTerminalObserved']=terminal
        grants=[x for x in facts.get('permissionDecisions',[]) if x['choice']=='allow_once']
        linked_states=[u.get('status') for u in facts.get('toolEvents',[]) if grants and u.get('toolCallId')==grants[0]['toolCallId']]
        read_events=[u for u in facts.get('toolEvents',[]) if u.get('name')=='read_file' or u.get('kind')=='read']
        actual_usage=(facts.get('nativePromptResult') or {}).get('usage')
        usage_ok=isinstance(actual_usage,dict) and isinstance(actual_usage.get('totalTokens'),int) and actual_usage['totalTokens']>0
        facts['grantedToolActualStates']=linked_states;facts['actualNativeUsageConfirmed']=usage_ok;facts['actualReadEventCount']=len(read_events)
        positive=bool(terminal and facts.get('stopReason')=='end_turn' and facts.get('assistantMarkerExact') and stopped and len(grants)==1 and 'completed' in linked_states and usage_ok)
        if facts['modelPrompts']==0:facts['status']='blocked-before-model-prompt'
        elif positive:facts['status']='passed-positive-skill-native'
        elif terminal and facts.get('assistantMarkerExact') and not grants and not read_events:facts['status']='observed-marker-terminal-without-host-read-event'
        elif terminal and facts.get('assistantMarkerPresent'):facts['status']='observed-marker-terminal-incomplete-positive-proof'
        elif terminal or facts.get('nativePromptError') and not isinstance(facts.get('nativePromptError'),str):facts['status']='observed-terminal-or-native-error-not-positive'
        else:facts['status']='unknown-no-native-terminal'
        facts['providerBillingVerified']=False;facts['strictCanonicalModelIdentityVerified']=False
        facts['usageLimits']='ACP usage_update used/size is context metadata unless actual provider token/amount fields appear; no bill or physical model inference.'
        facts['scope']='R13 user-authorized distinct previously untried AGY model; no old retry or model switch within operation; at most one allow-once for own hash-verified private Skill read; no other approval, no old prompt replay, no daily data, no production changes.'
        facts['runtimeRemoved']=False
        if stopped:shutil.rmtree(rt);facts['runtimeRemoved']=not rt.exists()
        else:facts['runtimePreservedReason']='native owned group not proven stopped; no arbitrary cleanup'
        write(out/'operation.json',{'id':op,'state':facts['status'],'sessionId':sid,'modelPrompts':facts['modelPrompts'],'retryPolicy':'never retry unknown','nativeStopReason':facts.get('stopReason'),'groupStopped':stopped})
        write(out/'result.json',red.obj(facts))
        leaked=red.scan(out)
        if leaked:
            # Refuse emission; remove any transient archive violating the redaction invariant, do not display secret paths/values.
            for f in out.rglob('*'):
                if f.is_file() and f.name in leaked:f.unlink()
            write(out/'secret-scan.json',{'passed':False,'sensitiveValuesFoundAndRemoved':len(leaked)})
            return 3
        write(out/'secret-scan.json',{'passed':True,'actualKeyAndProxyVariantsChecked':len(red.values),'redactionCount':red.count,'secretValuesArchived':False})
        write(out/'cleanup.json',{'privateRuntimeRemoved':facts['runtimeRemoved'],'ownedGroupStopped':stopped,'noOldOperationRetried':True,'modelPrompts':facts['modelPrompts']})
        print(json.dumps({k:facts.get(k) for k in ['operationId','status','modelPrompts','nativeAuthReturned','sessionId','requestedAndConfiguredModel','configuredEffort','nativeSkillCatalogConfirmed','nativeTerminalObserved','stopReason','assistantMarkerExact','runtimeRemoved']},ensure_ascii=False))
    return 0 if facts['status']=='passed-positive-skill-native' else 2
if __name__=='__main__':raise SystemExit(main())
