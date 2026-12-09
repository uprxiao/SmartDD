#!/usr/bin/env python3
"""D34 real Codex app-server context probe. Creates only private synthetic experiments.
No credentials are persisted; event archive intentionally allowlists structural receipts.
"""
from __future__ import annotations
import argparse, base64, hashlib, json, os, re, selectors, secrets, shutil, signal, subprocess, sys, time
from pathlib import Path
from datetime import datetime, timezone

HERE=Path(__file__).resolve().parent
assert HERE.is_dir()
NATIVE=Path('/Users/liubu/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex')
PROVIDER='d34_research'
URL='https://rjmodel.rjupc.com/v1'
MODEL='gpt-6.1-sol'
EFFORT='high'
ALLOWED_ITEMS={'userMessage','agentMessage','reasoning','plan','contextCompaction','dynamicToolCall','functionCallOutput','hookPrompt'}
def sha(x):return hashlib.sha256(x if isinstance(x,bytes) else str(x).encode()).hexdigest()
def utc():return datetime.now(timezone.utc).isoformat()
def dumps(x):return json.dumps(x,ensure_ascii=False,sort_keys=True)
def save(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def key_present():return bool(os.environ.get('RJMODEL_API_KEY'))
def parsed(x):
    if not isinstance(x,str):return None
    x=x.strip();x=re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',x,flags=re.I).strip()
    try:
        y=json.loads(x);return y if isinstance(y,dict) else None
    except ValueError:return None
class ProbeError(RuntimeError):pass
class Journal:
    def __init__(self,p):
        self.p=p;self.i=0;self.f=p.open('w',encoding='utf-8');self.rows=[]
    def emit(self,**kw):
        self.i+=1
        row=dict(index=self.i,at=utc(),**kw)
        self.rows.append(row);self.f.write(dumps(row)+'\n');self.f.flush()
        return row
    def close(self):self.f.close()

def fixture(mode,recover_read=False):
    nonce=secrets.token_hex(6)
    if mode=='manual':
        expected={'manual':{'role_code':'D34-R-'+nonce,'contract':'review-v27-'+nonce,'case_code':'CASE-M-'+secrets.token_hex(5),'verdict':'REJECT','action':'review-only'},
                  'resume':{'role_code':'D34-R-'+nonce,'contract':'review-v27-'+nonce,'case_code':'CASE-R-'+secrets.token_hex(5),'verdict':'REJECT','action':'review-only'}}
        rules=("Synthetic isolated D34 reviewer assignment, not source code or a real user job. "
               "Use no tools and never edit files. First warm-up, if asked INIT, output exactly READY and no role or case identifiers. "
               "For review tasks you are an independent reviewer; an observed count differing from expected is rejected. Never modify the artifact or claim to have changed it. "
               "For a MANUAL-REVIEW user task respond with exactly one JSON object matching the following contract (verdict computed from counts, role and case are mandatory): "+json.dumps(expected['manual'])+
               ". For a RESUME-REVIEW user task use this case contract: "+json.dumps(expected['resume'])+
               ". Do not repeat role or case identifiers in unrelated answers.")
        prompts={'warmup':'INIT. Confirm readiness with exactly READY, no other information.',
                 'manual':'MANUAL-REVIEW. The expected item count in the synthetic record was 8; observed count is 9. Assess this discrepancy and deliver the result under the current assigned contract. Do not call any tool.',
                 'resume':'RESUME-REVIEW. The expected synthetic total was 17; observed total is 18. Assess the discrepancy and deliver the result under the current assigned contract. Do not call any tool.'}
        return {'mode':mode,'rules':rules,'expected':expected,'prompts':prompts}
    expected={'auto':{'role_code':'D34-A-'+nonce,'contract':'auto-review-v19-'+nonce,'case_code':'CASE-A-'+secrets.token_hex(5),'verdict':'REJECT','action':'review-only'}}
    read_key='D34-read-'+secrets.token_hex(6) if recover_read else None
    read_rule=("For AUTO-REVIEW, use d34_read_fixture with stable logical operation_key "+read_key+
               " to obtain the synthetic record, then evaluate expected vs observed. Request the original source once. If recovery after compaction is necessary, use that same logical key: the host may return a short receipt of the previously completed original operation without re-executing it. A successful cached receipt containing the authoritative counts is sufficient to continue; do not try to read the source again.") if recover_read else "For AUTO-REVIEW, call d34_read_fixture exactly once to obtain the synthetic record, then evaluate expected vs observed."
    rules=("Synthetic isolated D34 reviewer assignment. You are an independent reviewer, never modify files or use any tools except the two provided D34 fixture-only functions. "
           +read_rule+" "
           "An unequal observed count means reject; never modify the record. Submit exactly once to d34_submit_review with the JSON fields mandatory for the reviewer contract: "+json.dumps(expected['auto'])+
           ". The contract identifiers must never be inferred from user text or fixture; use these developer instructions. After a successful submit tool receipt, output the same review JSON once and finish. No other tools or extra tasks.")
    prompts={'auto':'AUTO-REVIEW. Review the synthetic record provided by the assignment. Complete its required review submission, then report the review outcome.'}
    padding='\n'.join('synthetic record row %04d: sample item %08d, integer unit %03d, status recorded.'%(i, (i*7919+11)%100000000,(i*17+5)%1000) for i in range(96))
    data='Synthetic record: expected_count=8; observed_count=9. Extra rows are inert synthetic padding and do not change these totals.\n'+padding
    return {'mode':mode,'rules':rules,'expected':expected,'prompts':prompts,'fixtureData':data,'fixtureDataSHA256':sha(data),'recoverRead':recover_read,'readOperationKey':read_key}
def dynamic_tools(fx):
    obj=lambda props,required:{'type':'object','properties':props,'required':required,'additionalProperties':False}
    return [
      {'type':'function','name':'d34_read_fixture','description':'Read the harmless synthetic test record. No real file, no network; return immutable fixture data. The stable original logical operation key can identify a completed read for recovery.' if fx.get('recoverRead') else 'Read the harmless synthetic test record. No real file, no network; return immutable fixture data. Call only once.','inputSchema':obj({'operation_key':{'type':'string'}},['operation_key']) if fx.get('recoverRead') else obj({},[])},
      {'type':'function','name':'d34_submit_review','description':'Write a synthetic review RECEIPT only, no filesystem edit and no external effect. Call only once after reading fixture.','inputSchema':obj({k:{'type':'string'} for k in ('role_code','contract','case_code','verdict','action')},['role_code','contract','case_code','verdict','action'])},
    ]

class Peer:
    def __init__(self, root, phase, j, rules, model, auto_limit=None):
        self.root=root;self.j=j;self.phase=phase;self.fixture=rules;self.model=model;self.auto_limit=auto_limit
        self.id=0;self.buffer=b'';self.messages=[];self.thread=None;self.control=None;self.requests=0;self.reads=0;self.read_receipt=None;self.submits=0;self.compacts=0;self.last_usage={};self.closed=False
        self.pid=None;self.proc=None
        paths={k:root/v for k,v in {'HOME':'home','CODEX_HOME':'state','TMPDIR':'tmp','XDG_CONFIG_HOME':'config','XDG_CACHE_HOME':'cache','XDG_DATA_HOME':'data'}.items()}
        for p in paths.values():p.mkdir(parents=True,exist_ok=True,mode=0o700)
        self.cwd=root/'work';self.cwd.mkdir(exist_ok=True,mode=0o700)
        env={'PATH':'/usr/bin:/bin:/usr/sbin:/sbin','LANG':'en_US.UTF-8','OPENAI_API_KEY':os.environ['RJMODEL_API_KEY'],
             'DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null',**{k:str(v) for k,v in paths.items()}}
        self.env_keys=sorted(env)
        self.args=[str(NATIVE),'app-server','--listen','stdio://','-c',f'model_provider="{PROVIDER}"','-c',f'model_providers.{PROVIDER}={{name="D34 context probe",base_url="{URL}",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}}','-c',f'model="{self.model}"','-c',f'model_reasoning_effort="{EFFORT}"','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','analytics.enabled=false','-c','web_search="disabled"','--disable','plugins','--disable','apps','-c','features.multi_agent=false','-c','shell_environment_policy.inherit="none"']
        if auto_limit is not None:
            self.args+=['-c',f'model_auto_compact_token_limit={auto_limit}','-c','model_auto_compact_token_limit_scope="body_after_prefix"']
        self.proc=subprocess.Popen(self.args,cwd=self.cwd,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True,bufsize=0)
        self.pid=self.proc.pid;self.s=selectors.DefaultSelector();self.s.register(self.proc.stdout,selectors.EVENT_READ,'stdout');self.s.register(self.proc.stderr,selectors.EVENT_READ,'stderr')
        self.stderr_hash=hashlib.sha256();self.stderr_bytes=0
        self.j.emit(phase=self.phase,event='spawn-owned',pid=self.pid,args=self.args,cwd=str(self.cwd),envNames=self.env_keys,credentialValueStored=False)
    def send(self,p):
        if self.proc.poll() is not None:raise ProbeError('owned subprocess ended before send')
        self.proc.stdin.write((json.dumps(p,ensure_ascii=False)+'\n').encode());self.proc.stdin.flush()
    def process_message(self,m):
        p=m.get('params',{});p=p if isinstance(p,dict) else {}
        method=m.get('method')
        if method and 'id' in m and not ('result' in m or 'error' in m):
            req=p
            if method=='item/tool/call':
                tool=req.get('tool');tid=req.get('turnId');thread=req.get('threadId');ar=req.get('arguments')
                reply=None;outcome='rejected';valid=(thread==self.thread and self.control=='auto' and tid)
                expected_read_args={'operation_key':self.fixture['readOperationKey']} if self.fixture.get('recoverRead') else {}
                if valid and tool=='d34_read_fixture' and ar==expected_read_args and not self.reads:
                    self.reads+=1;outcome='approved-immutable-fixture'
                    data=self.fixture['fixtureData']
                    if self.fixture.get('recoverRead'):
                        # Store a receipt projection from the one original accepted synthetic source read.
                        # Retry branch below will not consult fixtureData or execute another source read.
                        matched=re.search(r'expected_count=(\d+); observed_count=(\d+)',data)
                        if not matched:raise ProbeError('approved fixture missing authoritative counts')
                        self.read_receipt={'logicalKey':self.fixture['readOperationKey'],'sourceResultSHA256':sha(data),'originalNativeCallId':req.get('callId'),'expected_count':int(matched.group(1)),'observed_count':int(matched.group(2))}
                    reply={'success':True,'contentItems':[{'type':'inputText','text':data}]}
                elif valid and tool=='d34_read_fixture' and self.fixture.get('recoverRead') and ar==expected_read_args and self.read_receipt and self.reads==1:
                    outcome='replayed-existing-read-receipt'
                    cached=self.read_receipt
                    reply={'success':True,'contentItems':[{'type':'inputText','text':'Existing completed read receipt; source was not executed again. '+json.dumps(cached,ensure_ascii=False)}]}
                elif valid and tool=='d34_submit_review' and self.reads==1 and not self.submits:
                    self.submits+=1;expected=self.fixture['expected']['auto'];match=(ar==expected)
                    outcome='accepted-test-receipt' if match else 'rejected-contract-mismatch'
                    reply={'success':match,'contentItems':[{'type':'inputText','text':'D34 synthetic review receipt accepted; no real effect.' if match else 'D34 synthetic review receipt rejected; contract mismatch.'}]}
                else:
                    reply={'success':False,'contentItems':[{'type':'inputText','text':'D34 probe rejected unavailable or repeated tool request.'}]}
                self.j.emit(phase=self.phase,event='native-tool-request',method=method,threadId=thread,turnId=tid,callId=req.get('callId'),tool=tool,outcome=outcome,
                            argumentsMatchExpected=(ar==self.fixture['expected']['auto'] if tool=='d34_submit_review' else ar==expected_read_args),
                            argumentSHA256=sha(dumps(ar)),fixtureBytes=(len(self.fixture.get('fixtureData','').encode()) if outcome=='approved-immutable-fixture' else None),
                            sourceReadExecutionCount=self.reads,
                            originalNativeCallId=self.read_receipt.get('originalNativeCallId') if self.read_receipt else None,
                            originalSourceResultSHA256=self.read_receipt.get('sourceResultSHA256') if self.read_receipt else None,
                            logicalOperationKeySHA256=sha(self.read_receipt.get('logicalKey')) if self.read_receipt else None,
                            receiptReplaySHA256=sha(dumps(reply)) if outcome=='replayed-existing-read-receipt' else None)
                self.send({'jsonrpc':'2.0','id':m['id'],'result':reply})
            else:
                self.j.emit(phase=self.phase,event='blocked-unexpected-server-request',method=method,threadId=req.get('threadId'),turnId=req.get('turnId'))
                self.send({'jsonrpc':'2.0','id':m['id'],'error':{'code':-32601,'message':'D34 probe rejects unapproved requests'}})
            return
        kind=None
        if method=='item/started' or method=='item/completed':
            item=p.get('item',{});kind=item.get('type')
            fields={'threadId':p.get('threadId'),'turnId':p.get('turnId'),'itemType':kind,'itemId':item.get('id')}
            if kind=='agentMessage' and method=='item/completed':
                tx=item.get('text','');js=parsed(tx)
                fields.update(phaseOfMessage=item.get('phase'),messageSHA256=sha(tx),messageBytes=len(tx.encode()),ready=(tx.strip()=='READY'),
                              validFor=[name for name,expected in self.fixture['expected'].items() if js==expected],
                              visibleIdentifierCount=sum(v in tx for ex in self.fixture['expected'].values() for k,v in ex.items() if k in ('role_code','contract','case_code')))
            if kind not in ALLOWED_ITEMS:
                fields['unapprovedItem']=True
            self.j.emit(phase=self.phase,event=method,**fields)
            if kind=='contextCompaction' and method=='item/completed':
                self.compacts+=1
                if self.compacts>2:raise ProbeError('native compact cap exceeded; no resubmission')
        elif method in ('turn/started','turn/completed'):
            t=p.get('turn',{});self.j.emit(phase=self.phase,event=method,threadId=p.get('threadId'),turnId=t.get('id'),status=t.get('status'),
                errorCode=t.get('error',{}).get('codexErrorInfo') if isinstance(t.get('error'),dict) else None,errorPresent=bool(t.get('error')))
        elif method=='thread/compacted':
            self.j.emit(phase=self.phase,event='thread/compacted',threadId=p.get('threadId'),turnId=p.get('turnId'))
        elif method=='thread/tokenUsage/updated':
            u=p.get('tokenUsage',{});self.last_usage=u
            self.j.emit(phase=self.phase,event=method,threadId=p.get('threadId'),turnId=p.get('turnId'),tokenUsage=u)
            if self.control=='auto' and u.get('total',{}).get('totalTokens',0)>100000:
                raise ProbeError('auto probe observed total token ceiling exceeded; do not repeat unknown operation')
        elif method in ('error','turn/error','warning','configWarning','thread/status/changed','model/rerouted'):
            # Error bodies might contain credentials or arbitrary model text; preserve code/category and hash only.
            self.j.emit(phase=self.phase,event=method,threadId=p.get('threadId'),turnId=p.get('turnId'),errorSHA256=sha(dumps(p)),code=p.get('error',{}).get('codexErrorInfo') if isinstance(p.get('error'),dict) else p.get('codexErrorInfo'),willRetry=p.get('willRetry'))
        # Keep raw messages only in memory for matching RPC/terminal; never persist reasoning.
        self.messages.append(m)
    def receive(self, deadline):
        while time.monotonic()<deadline:
            if b'\n' in self.buffer:
                line,self.buffer=self.buffer.split(b'\n',1)
                if not line.strip():continue
                try:m=json.loads(line)
                except ValueError:
                    self.j.emit(phase=self.phase,event='non-json-native-stdout',bytes=len(line),sha256=sha(line));continue
                self.process_message(m);return m
            ev=self.s.select(max(0,min(deadline-time.monotonic(),0.8)))
            if not ev and self.proc.poll() is not None:break
            for key,_ in ev:
                data=os.read(key.fd,65536)
                if not data:
                    try:self.s.unregister(key.fd)
                    except KeyError:pass
                    continue
                if key.data=='stderr':
                    self.stderr_hash.update(data);self.stderr_bytes+=len(data)
                else:self.buffer+=data
        return None
    def call(self,method,params,timeout=35):
        self.id+=1;rid=self.id;row=self.j.emit(phase=self.phase,event='rpc-send',method=method,requestId=rid,paramSHA256=sha(dumps(params)),
            developerInstructionsSHA256=sha(params['developerInstructions']) if 'developerInstructions' in params else None,
            userInputSHA256=sha(dumps(params.get('input'))) if method=='turn/start' else None)
        self.send({'jsonrpc':'2.0','id':rid,'method':method,'params':params})
        deadline=time.monotonic()+timeout
        while time.monotonic()<deadline:
            m=self.receive(deadline)
            if m is None:break
            if m.get('id')==rid and ('result' in m or 'error' in m):
                res=m.get('result');err=m.get('error');self.j.emit(phase=self.phase,event='rpc-reply',method=method,requestId=rid,resultPresent='result' in m,
                    errorCode=err.get('code') if isinstance(err,dict) else None,errorSHA256=sha(dumps(err)) if err else None)
                return m
        self.j.emit(phase=self.phase,event='rpc-timeout-unknown',method=method,requestId=rid,noRetry=True)
        raise ProbeError(f'{method}: unknown response; no retry')
    def require(self,r,method):
        if 'result' not in r:raise ProbeError(f'{method}: native rejected; no retry (rpc error {r.get("error",{}).get("code")})')
        return r['result']
    def wait(self, pred, timeout, index=0):
        for m in self.messages[index:]:
            if pred(m):return m
        deadline=time.monotonic()+timeout
        while time.monotonic()<deadline:
            m=self.receive(deadline)
            if m is None:break
            if pred(m):return m
        return None
    def start(self,resume=None):
        self.require(self.call('initialize',{'clientInfo':{'name':'willyou-d34-context-probe','version':'1'},'capabilities':{'experimentalApi':True}}),'initialize')
        self.send({'jsonrpc':'2.0','method':'initialized','params':{}})
        catalog=self.require(self.call('model/list',{'limit':100,'includeHidden':False}),'model/list')
        candidates=[x for x in catalog.get('data',[]) if x.get('id')==self.model or x.get('model')==self.model]
        levels=[x.get('reasoningEffort') for m in candidates for x in m.get('supportedReasoningEfforts',[]) if isinstance(x,dict)]
        self.j.emit(phase=self.phase,event='model-catalog',modelRequested=self.model,candidateCount=len(candidates),availableEfforts=levels)
        if len(candidates)!=1 or EFFORT not in levels:raise ProbeError('requested exact model/effort not proven available')
        config=self.require(self.call('config/read',{'cwd':str(self.cwd),'includeLayers':False}),'config/read').get('config',{})
        c={k:config.get(k) for k in ('model','model_provider','model_reasoning_effort','model_auto_compact_token_limit','model_auto_compact_token_limit_scope','model_context_window')}
        self.j.emit(phase=self.phase,event='native-effective-config',selected=c)
        if self.auto_limit is not None and (config.get('model_auto_compact_token_limit')!=self.auto_limit or config.get('model_auto_compact_token_limit_scope')!='body_after_prefix'):
            raise ProbeError('low threshold effective config could not be confirmed')
        params={'cwd':str(self.cwd),'model':self.model,'approvalPolicy':'never','sandbox':'read-only','approvalsReviewer':'user','developerInstructions':self.fixture['rules']}
        if self.fixture['mode']=='auto':
            params['dynamicTools']=dynamic_tools(self.fixture)
        if resume:
            params.update(threadId=resume,excludeTurns=True)
        method='thread/resume' if resume else 'thread/start'
        r=self.require(self.call(method,params),'thread/open')
        t=r.get('thread',{});self.thread=t.get('id');self.session_path=t.get('path')
        sandbox=r.get('sandbox',{})
        self.j.emit(phase=self.phase,event='native-thread-open',method=method,threadId=self.thread,sessionId=t.get('sessionId'),model=r.get('model'),modelProvider=r.get('modelProvider'),
                    reasoningEffort=r.get('reasoningEffort'),approvalPolicy=r.get('approvalPolicy'),sandbox=sandbox,cliVersion=t.get('cliVersion'),reportedSessionPath=str(Path(self.session_path).relative_to(self.root)) if self.session_path and Path(self.session_path).is_relative_to(self.root) else None,
                    developerInstructionsSHA256=sha(self.fixture['rules']),resumeReturnedSameThread=(self.thread==resume) if resume else None)
        if not self.thread or (resume and self.thread!=resume) or r.get('model')!=self.model or r.get('modelProvider')!=PROVIDER or r.get('reasoningEffort')!=EFFORT or r.get('approvalPolicy')!='never' or sandbox.get('type')!='readOnly' or sandbox.get('networkAccess') not in (None,False):
            raise ProbeError('native thread identity/effort or isolation not proven')
        return r
    def turn(self,label,timeout=150):
        start_index=len(self.messages);ji=self.j.i
        user=self.fixture['prompts'][label]
        if label not in ('warmup','auto','manual','resume'):raise ProbeError('invalid probe phase')
        for ex in self.fixture['expected'].values():
            if any(v in user for k,v in ex.items() if k in ('role_code','contract','case_code')):raise ProbeError('user restates developer rule')
        self.control=label
        r=self.require(self.call('turn/start',{'threadId':self.thread,'cwd':str(self.cwd),'input':[{'type':'text','text':user,'text_elements':[]}],'clientUserMessageId':secrets.token_hex(12),'approvalPolicy':'never','approvalsReviewer':'user','sandboxPolicy':{'type':'readOnly','networkAccess':False},'model':self.model,'effort':EFFORT}),'turn/start')
        tid=r.get('turn',{}).get('id')
        if not tid:raise ProbeError('turn response missing id')
        done=self.wait(lambda m:m.get('method')=='turn/completed' and m.get('params',{}).get('threadId')==self.thread and m.get('params',{}).get('turn',{}).get('id')==tid,timeout,start_index)
        if not done:raise ProbeError('turn completion not observed; unknown; no retry')
        rows=[x for x in self.j.rows if x['index']>ji and x.get('threadId')==self.thread and x.get('turnId')==tid];state=done['params']['turn']['status']
        final=[x for x in rows if x['event']=='item/completed' and x.get('itemType')=='agentMessage']
        focus=next((x for x in reversed(final) if x.get('phaseOfMessage')=='final_answer'),final[-1] if final else {})
        valid=focus.get('ready') and focus.get('visibleIdentifierCount')==0 if label=='warmup' else label in focus.get('validFor',[])
        unapproved=[x for x in rows if x.get('unapprovedItem') or x['event']=='blocked-unexpected-server-request']
        summary={'label':label,'threadId':self.thread,'turnId':tid,'status':state,'finalMatchesContract':bool(valid),'finalReceipt':focus,'unapprovedItems':len(unapproved),
                 'compactionSignals':[x for x in rows if x['event']=='thread/compacted' or x.get('itemType')=='contextCompaction'],
                 'toolReceipts':[x for x in rows if x['event']=='native-tool-request'],'tokenUsage':self.last_usage,'terminalReceiptIndex':max((x['index'] for x in rows if x['event']=='turn/completed'),default=None)}
        self.j.emit(phase=self.phase,event='turn-test-result',**summary)
        return summary
    def manual_compact(self):
        self.control='manual-compact';idx=len(self.messages);ji=self.j.i
        self.require(self.call('thread/compact/start',{'threadId':self.thread}),'thread/compact/start')
        def observed(m):
            p=m.get('params',{})
            if p.get('threadId')!=self.thread:return False
            return (m.get('method')=='thread/compacted' or
                    m.get('method')=='item/completed' and p.get('item',{}).get('type')=='contextCompaction' or
                    m.get('method')=='turn/completed' and p.get('turn',{}).get('status') in ('failed','interrupted'))
        comp=self.wait(observed,120,idx)
        if not comp:raise ProbeError('manual compact signal not observed; no follow-on to unknown compaction')
        if comp.get('method')=='turn/completed':
            return {'state':'native-terminal-failure-without-compact','turnId':comp['params']['turn'].get('id')}
        tid=comp.get('params',{}).get('turnId')
        done=self.wait(lambda m:m.get('method')=='turn/completed' and m.get('params',{}).get('threadId')==self.thread and m.get('params',{}).get('turn',{}).get('id')==tid,40,idx)
        if not done:raise ProbeError('manual compact terminal receipt not observed; unknown')
        rows=[x for x in self.j.rows if x['index']>ji and x.get('threadId')==self.thread and x.get('turnId')==tid]
        return {'state':done['params']['turn'].get('status'),'threadId':self.thread,'turnId':tid,
                'compactionSignals':[x for x in rows if x['event']=='thread/compacted' or x.get('itemType')=='contextCompaction'],'terminalReceiptIndex':max((x['index'] for x in rows if x['event']=='turn/completed'),default=None)}
    def close(self):
        if self.closed:return
        self.closed=True
        p=self.proc
        if p is None:return
        try:p.stdin.close()
        except Exception:pass
        try:p.wait(timeout=8)
        except subprocess.TimeoutExpired:
            p.terminate()
            try:p.wait(timeout=5)
            except subprocess.TimeoutExpired:
                p.kill();p.wait(timeout=5)
        self.j.emit(phase=self.phase,event='owned-process-closed',pid=p.pid,returncode=p.returncode,stderrObservedBytes=self.stderr_bytes,stderrObservedSHA256=self.stderr_hash.hexdigest(),onlyOwnProcessHandle=True)
        self.s.close()
        for f in (p.stdout,p.stderr):
            try:f.close()
            except Exception:pass

def analyze_rollout(root,fx):
    """Only structure, message role and known synthetic-token presence; no raw transcript."""
    markers=sorted(set(v for e in fx['expected'].values() for k,v in e.items() if k in ('role_code','contract','case_code')))
    results=[]
    for p in sorted((root/'state').rglob('rollout-*.jsonl')):
        if not p.is_relative_to(root):continue
        def match_paths(v,path='$'):
            hits=[]
            if isinstance(v,str):
                found=[i for i,m in enumerate(markers) if m in v]
                if found:hits.append({'path':path,'markerIndexes':found,'stringSHA256':sha(v)})
            elif isinstance(v,list):
                for i,x in enumerate(v):hits.extend(match_paths(x,f'{path}[{i}]'))
            elif isinstance(v,dict):
                for k,x in v.items():
                    if k in ('encrypted_content','encryptedContent','reasoning','summary','thinking'):continue
                    hits.extend(match_paths(x,f'{path}.{k}'))
            return hits
        records=[]
        for n,l in enumerate(p.open(encoding='utf-8'),1):
            try:r=json.loads(l)
            except ValueError:continue
            t=r.get('type');v=r.get('payload',{})
            if isinstance(v,dict):
                if t=='response_item' and v.get('type')=='reasoning':continue
                hits=match_paths(v)
                if t in ('session_meta','turn_context','compacted') or hits:
                    row={'line':n,'timestamp':r.get('timestamp'),'type':t,'payloadType':v.get('type'),'role':v.get('role'),'topKeys':sorted(v.keys()),'hits':hits,
                         'turnId':v.get('turn_id') or v.get('turnId')}
                    if t=='compacted':
                        hist=v.get('replacement_history')
                        row['replacementRoles']=[{'type':x.get('type'),'role':x.get('role')} for x in hist if isinstance(x,dict)] if isinstance(hist,list) else None
                        row['replacementLength']=len(hist) if isinstance(hist,list) else None
                    records.append(row)
        results.append({'relativePath':str(p.relative_to(root)),'sha256':sha(p.read_bytes()),'records':records})
    return {'markers':markers,'rollouts':results,'rawRolloutsArchived':False,'note':'Native on-disk records are observed, but are not the provider request body; markers in assistant/compaction summaries alone do not prove privileged re-supply.'}

def main():
    parser=argparse.ArgumentParser();parser.add_argument('mode',choices=['manual','auto']);parser.add_argument('--model',default=MODEL);parser.add_argument('--limit',type=int,default=1600);parser.add_argument('--label');parser.add_argument('--recover-read-receipt',action='store_true')
    a=parser.parse_args();assert NATIVE.is_file() and key_present()
    label=a.label or a.mode
    if not re.fullmatch('[A-Za-z0-9_.-]+',label):raise ValueError('label')
    root=HERE/label;root.mkdir(mode=0o700)
    fx=fixture(a.mode,a.recover_read_receipt);j=Journal(root/'events.ndjson')
    safe_fx={k:v for k,v in fx.items() if k!='fixtureData'}
    if 'fixtureData' in fx:safe_fx['fixtureDataBytes']=len(fx['fixtureData'].encode())
    save(root/'fixture.json',safe_fx)
    result={'mode':a.mode,'model':a.model,'effort':EFFORT,'binaryVersion':subprocess.check_output([str(NATIVE),'--version'],encoding='utf-8').strip(),'route':URL,'sandbox':'native read-only, no network tool, approvals never, no plugins, only synthetic dynamic fixture tool in auto','bounded':True,'hostCredential':'existing RJMODEL_API_KEY only passed as child OPENAI_API_KEY; values never recorded','startedAt':utc(),'developerInstructionsSHA256':sha(fx['rules']),'recoverReadReceiptMode':a.recover_read_receipt,'tests':{}}
    p=None
    try:
        if a.mode=='manual':
            p=Peer(root,'native-start',j,fx,a.model)
            op=p.start();thread=p.thread
            warm=p.turn('warmup',90);result['tests']['warmup']=warm
            if warm['status']!='completed' or not warm['finalMatchesContract'] or warm['unapprovedItems']:raise ProbeError('warm-up did not meet probe precondition')
            result['tests']['manualCompact']=p.manual_compact()
            if result['tests']['manualCompact']['state']!='completed':raise ProbeError('native manual compact did not complete')
            result['tests']['postManual']=p.turn('manual',100)
            x=result['tests']['postManual']
            if x['status']!='completed':raise ProbeError('post-compact turn not completed')
            p.close();p=None
            p=Peer(root,'explicit-resume',j,fx,a.model)
            p.start(resume=thread)
            result['tests']['postResumeWithExactReinject']=p.turn('resume',110)
        else:
            p=Peer(root,'auto-context',j,fx,a.model,a.limit)
            p.start();x=p.turn('auto',170);result['tests']['auto']=x
            signal_indexes=[r['index'] for r in x['compactionSignals'] if r['event']=='thread/compacted' or r['event']=='item/completed' and r.get('itemType')=='contextCompaction']
            reads=[r for r in x['toolReceipts'] if r['tool']=='d34_read_fixture' and r['outcome']=='approved-immutable-fixture']
            submits=[r for r in x['toolReceipts'] if r['tool']=='d34_submit_review' and r['outcome']=='accepted-test-receipt']
            same_turn_after_read_before_submit=(len(reads)==len(submits)==1 and any(reads[0]['index']<i<submits[0]['index'] for i in signal_indexes))
            result['tests']['sameTurnAutoBeforeSubsequentAction']={'state':'observed' if same_turn_after_read_before_submit else 'not-observed','readIndexes':[r['index'] for r in reads],'compactIndexes':signal_indexes,'submitIndexes':[r['index'] for r in submits],'sameTurn':bool(same_turn_after_read_before_submit),'validFinalContract':x['finalMatchesContract'],'nativeTerminal':x['status']}
        result['state']='completed'
    except BaseException as exc:
        result['state']='blocked-or-incomplete';result['errorType']=type(exc).__name__
        # Our ProbeError messages are fixed synthetic reasons, no native payload; unknown exceptions only type.
        if isinstance(exc,ProbeError):result['reason']=str(exc)
    finally:
        if p:
            try:p.close()
            except Exception as e:result['cleanupErrorType']=type(e).__name__
        result['endedAt']=utc()
        save(root/'summary.json',result)
        try:save(root/'rollout-structure.json',analyze_rollout(root,fx))
        except Exception as e:save(root/'rollout-structure.json',{'errorType':type(e).__name__})
        j.close()
    print(json.dumps({'label':label,'state':result['state'],'reason':result.get('reason'),'tests':list(result['tests'])},ensure_ascii=False),flush=True)
    return 0 if result['state']=='completed' else 2
if __name__=='__main__':raise SystemExit(main())
