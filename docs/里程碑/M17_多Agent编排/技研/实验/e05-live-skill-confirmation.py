#!/usr/bin/env python3
"""Minimally scoped real executor turn on explicitly selected environment test configuration.
Never reads or transfers daily credential files. A secret enters only the isolated child env.
One user prompt per invocation, no automated retry; outputs are redacted before persistence.
"""
import argparse, hashlib, json, os, selectors, secrets, signal, subprocess, tempfile, shutil, time
from pathlib import Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
def clean_text(s,key):
    return s.replace(key,'[REDACTED]') if key else s
def child_environment(h,node):
    for n in ('claude','codex','gemini','tmp'):(h/n).mkdir(parents=True)
    return dict(PATH=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin',HOME=str(h),TMPDIR=str(h/'tmp')+'/',CLAUDE_CONFIG_DIR=str(h/'claude'),CODEX_HOME=str(h/'codex'),
        LANG='en_US.UTF-8',DISABLE_AUTOUPDATER='1',DISABLE_TELEMETRY='1',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC='1',
        GIT_CONFIG_NOSYSTEM='1',GIT_CONFIG_GLOBAL='/dev/null',ENABLE_TOOL_SEARCH='false')
def skill_file(root,name,marker):
    p=root/name/'SKILL.md';p.parent.mkdir(parents=True)
    p.write_text('---\nname: '+name+'\ndescription: Harmless isolated verification; reply with the fixture marker only.\n---\nThis is a local harmless model/Skill verification. Reply with exactly this text: '+marker+'\nDo not use any other tools, read any other files, or modify anything.\n')
    return p
def stop(p):
    if p.poll() is None:
        try:os.killpg(p.pid,signal.SIGTERM)
        except ProcessLookupError:pass
        try:p.wait(timeout=4)
        except subprocess.TimeoutExpired:
            if p.poll() is None:os.killpg(p.pid,signal.SIGKILL)
            p.wait(timeout=4)
def identity(helper,args):
    try:return json.loads(subprocess.check_output([str(helper),*args],timeout=3,stderr=subprocess.DEVNULL))
    except Exception:return None
def drain_owned(p,birth,helper):
    if not birth or birth.get('state')!='running':return None
    args=['--owned-process-group',str(p.pid),birth['startedAt']]
    group=identity(helper,args)
    if group and group.get('state')=='running':
        for i in group.get('processes',[]):
            o=identity(helper,[str(i['pid'])])
            if o and o.get('state')=='running' and o.get('startedAt')==i['startedAt']:
                try:os.kill(i['pid'],signal.SIGTERM)
                except ProcessLookupError:pass
        deadline=time.monotonic()+4
        while time.monotonic()<deadline:
            group=identity(helper,args)
            if group and group.get('state')=='stopped':break
            time.sleep(.1)
    return group
def claude(args,root,out,project,env,key,marker,helper):
    if not key:return dict(status='blocked',reason='DEEPSEEK_API_KEY absent',modelPrompts=0)
    plugin=root/'plugin';(plugin/'.claude-plugin').mkdir(parents=True)
    (plugin/'.claude-plugin/plugin.json').write_text(json.dumps(dict(name='m17-research',version='1.0.0',description='isolated fixture proof',author=dict(name='M17 research'))))
    f=skill_file(plugin/'skills','proof',marker)
    # Actual documented existing SmartDD test route and model, no native subscription.
    env.update(ANTHROPIC_BASE_URL='https://api.deepseek.com/anthropic',ANTHROPIC_AUTH_TOKEN=key,ANTHROPIC_API_KEY='',
        ANTHROPIC_MODEL='deepseek-flash',ANTHROPIC_DEFAULT_HAIKU_MODEL='deepseek-flash',ANTHROPIC_DEFAULT_SONNET_MODEL='deepseek-flash',ANTHROPIC_DEFAULT_OPUS_MODEL='deepseek-flash')
    # Explicit slash expansion makes the marker available through the native Skill;
    # disable all tools, third-party MCP and settings, one turn, no retry by probe.
    prompt='/m17-research:proof'
    command=[str(args.claude),'--print','--output-format','stream-json','--verbose','--model','deepseek-flash','--restricted','--strict-mcp-config','--setting-sources','',
             '--no-session-persistence','--tools','','--max-turns','1','--max-budget-usd','0.02','--plugin-dir',str(plugin),'--',prompt]
    write(out/'command.json',dict(command=command,envNames=sorted(env),credential='DEEPSEEK_API_KEY supplied to ANTHROPIC_AUTH_TOKEN only',markerSHA256=hashlib.sha256(marker.encode()).hexdigest(),skillSHA256=sha(f),promptContainsMarker=marker in prompt))
    p=subprocess.Popen(command,cwd=project,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
    birth=identity(helper,[str(p.pid)])
    timeout=False
    try:o,e=p.communicate(timeout=70)
    except subprocess.TimeoutExpired:
        timeout=True;stop(p);o,e=p.communicate(timeout=5)
    group=drain_owned(p,birth,helper)
    raw=clean_text(o.decode('utf8','replace'),key);err=clean_text(e.decode('utf8','replace'),key)
    (out/'stdout.jsonl.txt').write_text(raw);(out/'stderr.txt').write_text(err)
    rows=[]
    for l in raw.splitlines():
        try:rows.append(json.loads(l))
        except ValueError:pass
    init=[x for x in rows if x.get('type')=='system' and x.get('subtype')=='init'];asst=[x for x in rows if x.get('type')=='assistant'];result=[x for x in rows if x.get('type')=='result']
    answer_text=[]
    for a in asst:
        for c in a.get('message',{}).get('content',[]):
            if c.get('type')=='text':answer_text.append(c.get('text',''))
    final=result[-1] if result else {}
    actual_answer=''.join(answer_text);native_result=final.get('result','')
    # Only assistant result counts; marker in native input/probe files is not a pass.
    marker_match=marker in actual_answer or (isinstance(native_result,str) and marker in native_result)
    model_receipts=[a.get('message',{}).get('model') for a in asst if a.get('message',{}).get('model')]
    facts=dict(status='passed' if p.returncode==0 and marker_match and not final.get('is_error',False) else 'observed_not_passed',
        modelPrompts=1,probeRetries=0,provider='DeepSeek documented Anthropic compatibility route',requestedModel='deepseek-flash',
        markerMatch=marker_match,marker=marker,initModels=[x.get('model') for x in init],nativeModelReceipts=model_receipts,
        resultUsage=final.get('usage'),modelUsage=final.get('modelUsage'),nativeReportedCost=final.get('total_cost_usd'),
        resultSubtype=final.get('subtype'),exit=p.returncode,timeout=timeout,process=dict(pid=p.pid,birth=birth,groupAfter=group),
        limits=['One native user prompt; native client may perform internal provider retries; native estimated cost not proof of actual billing.',
                'Native result model metadata is evidence of reported model, not independent proof of opaque provider physical model.',
                'Explicit named Skill activation/answer, tools disabled; no write permission enforcement claim.'])
    return facts
class ACP:
    def __init__(self,p,key,helper,stderr_path):
        self.p=p;self.key=key;self.helper=helper;self.birth=identity(helper,[str(p.pid)]);self.seq=0;self.buf=b'';self.rows=[];self.sel=selectors.DefaultSelector();self.sel.register(p.stdout,selectors.EVENT_READ);self.stderr_path=stderr_path
    def record(self,d,m):self.rows.append(dict(observedAt=time.time(),direction=d,message=json.loads(clean_text(json.dumps(m,ensure_ascii=False),self.key))))
    def send(self,m):self.record('out',m);self.p.stdin.write((json.dumps(m)+'\n').encode());self.p.stdin.flush()
    def call(self,method,params,timeout=20):
        self.seq+=1;rid=self.seq;self.send(dict(jsonrpc='2.0',id=rid,method=method,params=params));end=time.monotonic()+timeout
        while time.monotonic()<end:
            if b'\n' not in self.buf:
                if not self.sel.select(max(0,end-time.monotonic())):break
                b=os.read(self.p.stdout.fileno(),65536)
                if not b:return dict(transportError='peer closed',exit=self.p.poll())
                self.buf+=b;continue
            l,self.buf=self.buf.split(b'\n',1)
            try:m=json.loads(l)
            except ValueError:continue
            self.record('in',m)
            if m.get('id')==rid and ('result' in m or 'error' in m):return m
            if 'method' in m and 'id' in m:
                # No tool approval is given. Model only gets the harmless fixture Skill.
                if m['method']=='session/request_permission':self.send(dict(jsonrpc='2.0',id=m['id'],result=dict(outcome=dict(outcome='cancelled'))))
                else:self.send(dict(jsonrpc='2.0',id=m['id'],error=dict(code=-32601,message='probe does not implement client action')))
        return dict(transportError='timeout')
    def wait_for(self,predicate,timeout):
        for row in self.rows:
            if row['direction']=='in' and predicate(row['message']):return row['message']
        end=time.monotonic()+timeout
        while time.monotonic()<end:
            if b'\n' not in self.buf:
                if not self.sel.select(max(0,end-time.monotonic())):break
                b=os.read(self.p.stdout.fileno(),65536)
                if not b:return dict(transportError='peer closed',exit=self.p.poll())
                self.buf+=b;continue
            line,self.buf=self.buf.split(b'\n',1)
            try:m=json.loads(line)
            except ValueError:continue
            self.record('in',m)
            if predicate(m):return m
            if 'method' in m and 'id' in m:
                self.send(dict(jsonrpc='2.0',id=m['id'],error=dict(code=-32601,message='test probe refuses client actions')))
        return dict(transportError='timeout')
    def close(self):
        self.sel.close()
        try:self.p.stdin.close()
        except BrokenPipeError:pass
        try:self.p.wait(timeout=5)
        except subprocess.TimeoutExpired:stop(self.p)
        group=drain_owned(self.p,self.birth,self.helper);self.p.stdout.close()
        return dict(pid=self.p.pid,birth=self.birth,exit=self.p.returncode,groupAfter=group)
def antigravity(args,root,out,project,env,key,marker,helper):
    if not key:return dict(status='blocked',reason='GEMINI_API_KEY absent',modelPrompts=0)
    config=Path(env['HOME'])/'gemini';f=skill_file(config/'skills','m17-proof',marker)
    env['GEMINI_API_KEY']=key
    # Launch exactly the native ACP flags already validated; no MCPs.
    command=[str(args.agy),'acp','--gemini-dir',str(config),'--app-data-dir','antigravity-acp','--disable-telemetry=true','--include-default-customizations=false','--sandbox=true']
    write(out/'command.json',dict(command=command,envNames=sorted(env),credential='GEMINI_API_KEY isolated child env only',skillSHA256=sha(f),markerSHA256=hashlib.sha256(marker.encode()).hexdigest()))
    # stderr remains in a private pipe/file and is redacted before archive.
    temp=root/'agy-stderr.tmp'
    with temp.open('wb') as er:
        p=subprocess.Popen(command,cwd=project,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=er,start_new_session=True)
        ac=ACP(p,key,helper,temp);facts=dict(status='observed_not_passed',modelPrompts=0,probeRetries=0)
        try:
            init=ac.call('initialize',dict(protocolVersion=1,clientInfo=dict(name='m17-live-test',version='1'),clientCapabilities={}))
            methods=[x.get('id') for x in init.get('result',{}).get('authMethods',[])]
            facts['authMethodAdvertised']='gemini-api-key' in methods
            if not facts['authMethodAdvertised']:facts['reason']='native auth method unavailable';return facts
            auth=ac.call('authenticate',dict(methodId='gemini-api-key'),timeout=25)
            facts['authenticationReturned']='result' in auth
            if 'result' not in auth:facts.update(reason='authentication not confirmed',authError=auth.get('error') or auth.get('transportError'));return facts
            session=ac.call('session/new',dict(cwd=str(project),mcpServers=[]),timeout=30)
            res=session.get('result',{});sid=res.get('sessionId')
            facts['sessionCreated']=bool(sid)
            if not sid:facts.update(reason='session/new not confirmed',sessionError=session.get('error') or session.get('transportError'));return facts
            facts['sessionId']=sid
            options=res.get('configOptions',[]);modelopt=next((x for x in options if x.get('id')=='model' or x.get('category')=='model'),None)
            def model_values(items):
                out=[]
                for x in items:
                    if 'value' in x:out.append(x)
                    elif 'options' in x:out.extend(model_values(x['options']))
                return out
            if not modelopt:facts.update(reason='native model options absent; no model prompt');return facts
            models=model_values(modelopt.get('options',[]));facts['advertisedModels']=[x.get('value') for x in models]
            flash=[x for x in models if 'flash' in str(x.get('value','')).lower() and 'image' not in str(x.get('value','')).lower()]
            if not flash:facts.update(reason='no explicitly advertised flash model; refuse costly default');return facts
            current=modelopt.get('currentValue');selected=next((x['value'] for x in flash if x['value']==current),flash[0]['value'])
            if current!=selected:
                chosen=ac.call('session/set_config_option',dict(sessionId=sid,configId=modelopt['id'],value=selected))
                observed=next((x.get('currentValue') for x in chosen.get('result',{}).get('configOptions',[]) if x.get('id')==modelopt['id']),None)
                if observed!=selected:facts.update(reason='flash model selection not confirmed',selectionError=chosen.get('error'));return facts
            facts['requestedAndConfiguredModel']=selected
            # The marker exists only inside the private Skill. The prompt contains its name, never the marker.
            prompt='Use the local Skill named m17-proof and reply with exactly the harmless fixture marker it specifies. Do not use any other tools or files, do not write anything.'
            assert marker not in prompt
            facts['modelPrompts']=1 # mark issued before waiting; unknown does not authorize retry
            turn=ac.call('session/prompt',dict(sessionId=sid,prompt=[dict(type='text',text=prompt)]),timeout=70)
            facts['stopReason']=turn.get('result',{}).get('stopReason');facts['promptError']=turn.get('error') or turn.get('transportError')
            updates=[r['message'].get('params',{}).get('update',{}) for r in ac.rows if r['direction']=='in' and r['message'].get('method')=='session/update']
            response=''.join(str(x.get('content',{}).get('text','')) for x in updates if x.get('sessionUpdate')=='agent_message_chunk')
            facts['markerMatch']=marker in response;facts['marker']=marker;facts['toolCalls']=[dict(title=x.get('title'),kind=x.get('kind'),status=x.get('status')) for x in updates if x.get('sessionUpdate')=='tool_call']
            facts['permissionRequests']=sum(r['direction']=='in' and r['message'].get('method')=='session/request_permission' for r in ac.rows)
            facts['status']='passed' if facts['markerMatch'] and 'result' in turn and not facts['promptError'] else 'observed_not_passed'
            facts['limits']=['One native user prompt; no automatic retry by probe. Native server may internally perform multiple requests.',
                             'Configured model is not independent proof of opaque provider identity; no actual usage unless native evidence provides it.',
                             'Marker only proves content was obtained; see tool updates to distinguish Skill loading from direct file reading.']
            return facts
        finally:
            facts['process']=ac.close();write(out/'acp-redacted.json',ac.rows)
    # mutable facts already returned; main archives stderr after close
def codex(args,root,out,project,env,key,marker,helper):
    if not key:return dict(status='blocked',reason='RJMODEL_API_KEY absent; no isolated credential for documented Responses provider',modelPrompts=0)
    skill=skill_file(root/'frozen-skills','m17-proof',marker)
    env['OPENAI_API_KEY']=key
    # Existing SmartDD provider setup contract uses this exact Responses endpoint
    # and gpt-6.1-sol; no daily native login or credential file is reused.
    model='gpt-6.1-sol';provider='m17_research'
    definition='{name="M17 research",base_url="https://rjmodel.rjupc.com/v1",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}'
    command=[str(args.codex),'app-server','-c','model_provider="'+provider+'"','-c','model_providers.'+provider+'='+definition,
        '-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','model_reasoning_effort="low"']
    write(out/'command.json',dict(command=command,envNames=sorted(env),credential='RJMODEL_API_KEY to isolated OPENAI_API_KEY child env only',skillSHA256=sha(skill),markerSHA256=hashlib.sha256(marker.encode()).hexdigest()))
    tmp=root/'codex-stderr.tmp'
    with tmp.open('wb') as er:
        p=subprocess.Popen(command,cwd=project,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=er,start_new_session=True)
        ac=ACP(p,key,helper,tmp);facts=dict(status='observed_not_passed',modelPrompts=0,probeRetries=0,requestedModel=model)
        try:
            init=ac.call('initialize',dict(clientInfo=dict(name='m17-live-test',version='1'),capabilities=dict(experimentalApi=True)))
            if 'result' not in init:facts.update(reason='initialize not confirmed',error=init.get('error') or init.get('transportError'));return facts
            ac.send(dict(jsonrpc='2.0',method='initialized',params={}))
            mount=ac.call('skills/extraRoots/set',dict(extraRoots=[str(skill.parent)]))
            cat=ac.call('skills/list',dict(cwds=[str(project)]))
            items=[x for d in cat.get('result',{}).get('data',[]) for x in d.get('skills',[]) if x.get('name')=='m17-proof' and x.get('path')==str(skill) and x.get('enabled',True)]
            facts['frozenSkillRegistered']=len(items)==1
            if 'result' not in mount or not facts['frozenSkillRegistered']:facts.update(reason='native frozen skill not registered');return facts
            opened=ac.call('thread/start',dict(cwd=str(project),model=model,approvalPolicy='never',sandbox='read-only',approvalsReviewer='user'))
            r=opened.get('result',{});t=r.get('thread',{});tid=t.get('id');facts['threadCreated']=bool(tid)
            facts['nativeThreadPolicy']=dict(approvalPolicy=r.get('approvalPolicy'),sandbox=r.get('sandbox'),model=r.get('model'),modelProvider=r.get('modelProvider'))
            if not tid or not (r.get('approvalPolicy')=='never' and r.get('sandbox',{}).get('type')=='readOnly') or r.get('model')!=model or r.get('modelProvider')!=provider:
                facts.update(reason='native read-only/model-provider binding not confirmed',threadError=opened.get('error') or opened.get('transportError'));return facts
            prompt='$m17-proof Use the named frozen local Skill, reply only with the exact fixture marker it specifies. Do not use other tools, read unrelated files, or write anything.'
            assert marker not in prompt
            facts['modelPrompts']=1;facts['threadId']=tid
            start=ac.call('turn/start',dict(threadId=tid,cwd=str(project),input=[dict(type='text',text=prompt,text_elements=[])],clientUserMessageId='m17-live-test',
                approvalPolicy='never',approvalsReviewer='user',sandboxPolicy=dict(type='readOnly',networkAccess=False),model=model,effort='low'),timeout=25)
            turnid=start.get('result',{}).get('turn',{}).get('id');facts['nativeTurnId']=turnid
            if not turnid:facts.update(reason='turn receipt not confirmed; do not retry',turnError=start.get('error') or start.get('transportError'));return facts
            done=ac.wait_for(lambda x:x.get('method')=='turn/completed' and x.get('params',{}).get('turn',{}).get('id')==turnid,70)
            facts['turnStatus']=done.get('params',{}).get('turn',{}).get('status');facts['turnError']=done.get('transportError') or done.get('params',{}).get('turn',{}).get('error')
            rows=[r['message'] for r in ac.rows if r['direction']=='in'];complete=[x.get('params',{}).get('item',{}) for x in rows if x.get('method')=='item/completed']
            texts=[x.get('text','') for x in complete if x.get('type')=='agentMessage']
            deltas=[x.get('params',{}).get('delta','') for x in rows if x.get('method')=='item/agentMessage/delta']
            facts['markerMatch']=marker in ''.join(texts) or marker in ''.join(deltas);facts['marker']=marker
            facts['tokenUsageUpdates']=[x.get('params') for x in rows if x.get('method')=='thread/tokenUsage/updated']
            facts['itemTypes']=[x.get('type') for x in complete];facts['status']='passed' if facts['turnStatus']=='completed' and facts['markerMatch'] else 'observed_not_passed'
            facts['limits']=['Native read-only configuration and actual model answer; not a direct out-of-scope write test.', 'Gateway model alias and native usage cannot prove physical provider identity; no actual cost claimed.', 'One native user prompt, no repeated submission by probe; provider client may internally retry.']
            return facts
        finally:
            facts['process']=ac.close();write(out/'codex-rpc-redacted.json',ac.rows)
def main():
    p=argparse.ArgumentParser();p.add_argument('--executor',choices=['claude','agy','codex'],required=True)
    for n in ('root','out','input','node','helper','claude','agy','codex'):p.add_argument('--'+n,type=Path,required=True)
    a=p.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve();ins=a.input.resolve(strict=True)
    assert str(root).startswith('/private/tmp/') and out.is_relative_to(root) and out!=root
    out.mkdir(parents=True,exist_ok=True);assert not (out/'result.json').exists()
    for l in (ins/'SHA256.txt').read_text().splitlines():h,n=l.split();assert sha(ins/n)==h
    rt=Path(tempfile.mkdtemp(prefix='m17-live-fixture-',dir=root));project=rt/'work';project.mkdir();h=rt/'home';env=child_environment(h,a.node.resolve())
    marker='M17-PROOF-'+secrets.token_hex(6).upper();key=os.environ.get({'claude':'DEEPSEEK_API_KEY','agy':'GEMINI_API_KEY','codex':'RJMODEL_API_KEY'}[a.executor],'')
    facts={}
    try:
        a.claude=a.claude.resolve();a.agy=a.agy.resolve();a.codex=a.codex.resolve()
        facts={'claude':claude,'agy':antigravity,'codex':codex}[a.executor](a,rt,out,project,env,key,marker,a.helper.resolve())
    except Exception as e:facts.update(status='observed_not_passed',reason=clean_text(repr(e),key),probeRetries=0)
    finally:
        for err in (rt/'agy-stderr.tmp',rt/'codex-stderr.tmp'):
            if err.exists():(out/'stderr.txt').write_text(clean_text(err.read_text(errors='replace'),key))
        facts['executor']=a.executor;facts['runtimeRemoved']=True;facts['scope']='private test project, one user model prompt at most, no daily App credentials, no production change'
        # Serialize then redact; never save actual credentials.
        text=clean_text(json.dumps(facts,ensure_ascii=False,indent=2)+'\n',key)
        (out/'result.json').write_text(text)
        shutil.rmtree(rt);assert not rt.exists()
        write(out/'manifest.json',dict(files=[dict(path=str(x.relative_to(out)),bytes=x.stat().st_size,sha256=sha(x)) for x in sorted(out.rglob('*')) if x.is_file() and x.name!='manifest.json']))
        print(text)
    return 0 if facts.get('status')=='passed' else 2
if __name__=='__main__':raise SystemExit(main())
