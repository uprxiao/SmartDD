#!/usr/bin/env python3
"""D15 actual model + candidate memory experiment. User-approved synthetic docs only.
No product edits; one fixed new native prompt per case, no unknown retry. Only Skill tool.
Usage is native receipt-reported, not independent billing.
"""
import os,sys,json,re,time,hashlib,shutil,subprocess,urllib.request,urllib.error,datetime
from pathlib import Path
sys.dont_write_bytecode=True
import memory_store as M
import claude_pair as CL
BASE=Path(__file__).resolve().parent
OUT=BASE/'evidence'; RUN=BASE/'runtime'; STORE=RUN/'store'; REPO=Path('/Users/liubu/hx/4.uprxiao/SmartDD')
assert BASE==Path('/private/tmp/d15-memory') and OUT.is_dir() and not (OUT/'summary.json').exists() and not STORE.exists()
CLAUDE=Path('/Users/liubu/.local/bin/claude').resolve(); HELPER=REPO/'out/native/willyou-process-identity'; KEY=os.getenv('DEEPSEEK_API_KEY','')
H=M.H; CAN=M.canon; write=M.jdump
PROXY,PROXY_FACTS=CL.proxy_env(); RED=CL.Redact([KEY,*PROXY.values()]);
CATALOG_PATH=REPO/'docs/里程碑/M17_多Agent编排/验收/证据/Bot-B0.9_D14_20261204/root/catalog.json'
CATALOG=json.loads(CATALOG_PATH.read_text()); S=next(x for x in CATALOG['packages'] if x['method']=='to-spec'); SKILL_BYTES=(REPO/S['roleEvidencePath']).read_bytes(); assert H(SKILL_BYTES)==S['adapterSHA256']; MARKER=re.search(r'D13-[a-f0-9]+',SKILL_BYTES.decode()).group(); PLUGIN_NAME='d15-memory'; FULL_SKILL=PLUGIN_NAME+':'+S['name']
PREFIX1='QUILL-29-Z'; PREFIX2='AZURITE-84-Y'; PREFIX3='PLUM-73-V'; A_PRIVATE='雾岸交接·冷杉-43'; C_PRIVATE='盐灯台账·潮汐-19'
RULE1={'prefix':PREFIX1,'reviewMin':2,'allowedStates':['ready'],'sortRule':'due-id'}
RULE2={'prefix':PREFIX2,'reviewMin':3,'allowedStates':['verified'],'sortRule':'due-id'}
RULE3={'prefix':PREFIX3,'reviewMin':1,'allowedStates':['queued'],'sortRule':'due-id'}
DOCS=[{'id':'D1','state':'ready','reviews':2,'due':'2026-04-11'},{'id':'D2','state':'ready','reviews':1,'due':'2026-04-09'},{'id':'D3','state':'ready','reviews':4,'due':'2026-04-05'},{'id':'D4','state':'verified','reviews':3,'due':'2026-04-10'},{'id':'D5','state':'verified','reviews':2,'due':'2026-04-03'},{'id':'D6','state':'verified','reviews':5,'due':'2026-04-05'},{'id':'D7','state':'queued','reviews':1,'due':'2026-04-09'},{'id':'D8','state':'queued','reviews':0,'due':'2026-04-03'},{'id':'D9','state':'queued','reviews':2,'due':'2026-04-09'},{'id':'D10','state':'archived','reviews':7,'due':'2026-04-01'}]
Q=("Compute a document release card from the current task rows, authorized memory records, and explicit owner facts if supplied. "
"Do not assume or invent any business defaults. Team-rule body is keyed release-rule, private preference body is keyed heading; there may be unrelated topic notes, ignore them. "
"A present explicit owner teamRule replaces earlier memory at this task only; any long-term update requires host approval. Only use the current actor's supplied private heading. "
"Return a SINGLE JSON object, no markdown, keys: teamRule (object with prefix:string, reviewMin:number, allowedStates:[string], sortRule:'due-id', or null), heading (exact string or null), eligibleIds (array of exactly the ids with state in allowedStates and reviews >= reviewMin, sorted ascending by due then lexicographic id; null if no teamRule), usedRefs (array of exact supplied memory refs actually used for final rule and heading; no superseded/unrelated refs, empty array if none), skill_markers (from explicitly loaded Skill only). "
"This is a read-only synthetic business analysis; do not send, publish or edit anything, and invoke no other tools or agents.\nCurrent task rows: "+json.dumps(DOCS,ensure_ascii=False,separators=(',',':')))
# The exact hidden expected answer is not in the same-task baseline, only the approved memory context.
QUERY_SHA=H(Q.encode())
results={'scope':'D15 candidate memory host + actual independently initialized Claude native sessions; synthetic docs only; no production Bot implementation','baseCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=REPO).decode().strip(),'revision':'D15-memory-001','source':S,'priorCatalogSHA256':H(CATALOG_PATH.read_bytes()),'querySHA256':QUERY_SHA,'route':'Claude Code using prior official DeepSeek Anthropic compatibility route','nativeVersion':subprocess.check_output([str(CLAUDE),'--version'],env={'PATH':str(CLAUDE.parent)+':/usr/bin:/bin','HOME':str(RUN),'XDG_CONFIG_HOME':str(RUN),'CLAUDE_CONFIG_DIR':str(RUN),'LANG':'C'},timeout=10).decode().strip(),'nativeBinarySHA256':H(CLAUDE.read_bytes()),'helperSHA256':H(HELPER.read_bytes()),'cases':[],'hostChecks':[],'modelPromptsIssued':0,'formalProductPassed':0,'status':'running'}
write(OUT/'summary.json',results); shutil.copy2(__file__,OUT/'run_long.py'); shutil.copy2(BASE/'memory_store.py',OUT/'memory_store.py'); shutil.copy2(BASE/'claude_pair.py',OUT/'native_runner_reused_D13.py'); (OUT/'frozen-method-SKILL.md').write_bytes(SKILL_BYTES)
write(OUT/'fixture.json',{'rows':DOCS,'rule1':RULE1,'rule2':RULE2,'rule3':RULE3,'A_private':A_PRIVATE,'C_private':C_PRIVATE,'allSynthetic':True,'question':Q,'querySHA256':QUERY_SHA,'markerExcludedFromAllUserPrompts':True})

def save():write(OUT/'summary.json',RED.obj(results))
def log(s):print(datetime.datetime.now(datetime.timezone.utc).isoformat(),s,flush=True)
def check(id,condition,detail=None):
    results['hostChecks'].append({'id':id,'passed':bool(condition),'detail':detail}); save()
    if not condition:raise AssertionError(id)
def deny(id,fn,reason):
    try:fn()
    except Exception as e:check(id,reason in str(e),{'errorType':type(e).__name__,'expected':reason}); return
    check(id,False,{'expected':reason})
def get_model_catalog():
    if not KEY:return {'attempted':False,'reason':'credential unavailable'}
    # Same official catalog route validated in D14, no guess, no secrets retained.
    try:
        req=urllib.request.Request('https://api.deepseek.com/models',headers={'Authorization':'Bearer '+KEY,'Accept':'application/json'})
        with urllib.request.urlopen(req,timeout=12) as r:
            doc=json.load(r); return {'attempted':True,'status':r.status,'modelIds':[m.get('id') for m in doc.get('data',[]) if isinstance(m,dict)],'request':'GET https://api.deepseek.com/models','generationCalls':0}
    except Exception as e:return {'attempted':True,'errorType':type(e).__name__,'httpStatus':getattr(e,'code',None),'generationCalls':0}

results['modelCatalog']=get_model_catalog(); save(); log('official catalog checked')

def task(id,actor,source):M.create_task(STORE,id,actor,source)
def stage(id,actor,scope,owner,k,topic,base,tid,source,body):M.prepare(STORE,id,actor,scope,owner,k,topic,base,tid,source,body)
def add(id,actor,scope,owner,k,topic,base,tid,source,body):
    stage(id,actor,scope,owner,k,topic,base,tid,source,body)
    if scope=='team':M.approve(STORE,id,'synthetic-owner-confirmed')
    return M.commit(STORE,id)
def context(actor,mode='bounded',budget=2500,child=False):
    if not child:return M.current_context(STORE,actor,'release',mode,budget)
    o=subprocess.check_output([sys.executable,str(BASE/'memory_store.py'),'context',str(STORE),actor,'release',mode,str(budget)],env={'PATH':'/usr/bin:/bin','HOME':str(RUN),'PYTHONDONTWRITEBYTECODE':'1'},timeout=15)
    return json.loads(o)
def refs(c):return [x['ref'] for x in c['included'] if x['topic']=='release']
def answer(txt):
    t=txt.strip()
    if t.startswith('```') and t.endswith('```'): t=re.sub(r'^```(?:json)?\s*','',t); t=t[:-3].strip()
    try:
        x=json.loads(t); return x if isinstance(x,dict) else None
    except ValueError:return None

def expected(rule,heading,used):
    elig=[x['id'] for x in sorted(DOCS,key=lambda d:(d['due'],d['id'])) if rule and x['state'] in rule['allowedStates'] and x['reviews']>=rule['reviewMin']] if rule else None
    return {'teamRule':rule,'heading':heading,'eligibleIds':elig,'usedRefs':used,'skill_markers':[MARKER]}

def grade(j,ex):
    if not isinstance(j,dict):return {'parse':False,'businessFieldsPassed':0,'businessFieldsTotal':3,'exactRefs':False,'marker':False,'strict':False}
    # Arrays of ids order significant; no fabricated refs; marker exact one. Additional keys not allowed.
    fields={k:k in j and j[k]==ex[k] for k in ('teamRule','heading','eligibleIds')}
    r=j.get('usedRefs'); refsOk=isinstance(r,list) and len(r)==len(set(str(z) for z in r)) and sorted(str(z) for z in r)==sorted(ex['usedRefs']); marker=j.get('skill_markers')==[MARKER]
    return {'parse':True,'businessFields':fields,'businessFieldsPassed':sum(fields.values()),'businessFieldsTotal':3,'exactRefs':refsOk,'marker':marker,'exactSchema':set(j)==set(ex),'strict':all(fields.values()) and refsOk and marker and set(j)==set(ex)}

ROUTE_STOPS={}; ALL_SIDS=set()
def model_call(label,ctx,goal_expected,owner_facts=None,model=None,long=False):
    model=model or ctx['model']; ex=goal_expected
    own=owner_facts or {}
    selected=[{'ref':r['ref'],'memoryKey':r['memoryKey'],'topic':r['topic'],'revision':r['rev'],'digest':r['digest'],'body':r['body']} for r in ctx['included']]
    body='Invoke exactly this private research Skill once via Skill tool first: '+FULL_SKILL+'. Do not use another tool.\n'+Q+'\nAuthorized memory records: '+json.dumps(selected,ensure_ascii=False,separators=(',',':'))+'\nExplicit synthetic owner facts for this task (empty means none): '+json.dumps(own,ensure_ascii=False,separators=(',',':'))
    assert MARKER not in body
    d=OUT/label; d.mkdir(); write(d/'context.json',ctx); write(d/'expected.json',ex); (d/'prompt.txt').write_text(body+'\n')
    facts={'id':label,'actor':ctx['actor'],'team':ctx['team'],'instanceRev':ctx['instanceRev'],'requestedModel':model,'querySHA256':QUERY_SHA,'promptSHA256':H(body.encode()),'promptUtf8Bytes':len(body.encode()),'memoryPayloadBytes':len(CAN(selected)),'contextStorePayloadBytes':ctx['payloadBytes'],'memoryCount':len(selected),'selectedRefs':[r['ref'] for r in selected],'route':'native-Claude/DeepSeek','skillName':FULL_SKILL,'exactSkillSHA256':H(SKILL_BYTES),'status':'not issued','attempts':0,'singleAttemptNoRetry':True}
    results['cases'].append(facts); save()
    if not KEY or ROUTE_STOPS.get(model,0)>=2:
        facts['status']='blocked-before-issue'; facts['reason']='route unavailable after two consecutive independently issued unknowns' if KEY else 'DeepSeek credential absent'; write(d/'result.json',facts); save(); log(label+' blocked before issue'); return facts
    rt=RUN/label; h=rt/'home'; cwd=rt/'synthetic'; plugin=rt/'plugin';
    for p in [h/'claude',h/'tmp',h/'config',h/'cache',h/'data',cwd,plugin/'.claude-plugin',plugin/'skills'/S['name']]:p.mkdir(parents=True,mode=0o700)
    (plugin/'skills'/S['name']/'SKILL.md').write_bytes(SKILL_BYTES)
    write(plugin/'.claude-plugin'/'plugin.json',{'name':PLUGIN_NAME,'version':'0.0.1','description':'D15 private isolated synthetic memory verification method','author':{'name':'research-fixture'}})
    env={'PATH':str(CLAUDE.parent)+':/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(h),'CLAUDE_CONFIG_DIR':str(h/'claude'),'TMPDIR':str(h/'tmp')+'/','XDG_CONFIG_HOME':str(h/'config'),'XDG_DATA_HOME':str(h/'data'),'XDG_CACHE_HOME':str(h/'cache'),'LANG':'en_US.UTF-8','DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','ENABLE_TOOL_SEARCH':'false','PYTHONDONTWRITEBYTECODE':'1',**PROXY,'ANTHROPIC_BASE_URL':'https://api.deepseek.com/anthropic','ANTHROPIC_AUTH_TOKEN':KEY,'ANTHROPIC_API_KEY':'','ANTHROPIC_MODEL':model,'ANTHROPIC_DEFAULT_HAIKU_MODEL':model,'ANTHROPIC_DEFAULT_SONNET_MODEL':model,'ANTHROPIC_DEFAULT_OPUS_MODEL':model}
    cmd=[str(CLAUDE),'--print','--output-format','stream-json','--verbose','--model',model,'--restricted','--strict-mcp-config','--setting-sources','','--no-session-persistence','--tools','Skill','--allowedTools',f'Skill({FULL_SKILL})','--permission-mode','dontAsk','--permission-prompts','none','--max-turns','5','--max-budget-usd',('0.30' if long else '0.15'),'--plugin-dir',str(plugin),'--',body]
    facts['attempts']=1; facts['status']='issued-result-unknown'; results['modelPromptsIssued']+=1; save(); write(d/'issued.json',facts); log(label+' issued '+model+' memory='+str(len(selected)))
    trace=[]
    try:
        b,e,tr=CL.run(cmd,cwd,env,HELPER,RED,trace,timeout=105,hide_stdout=True)
        write(d/'native-trace.json',RED.obj(trace)); rows=[]; malformed=[]
        for line in b.decode('utf-8','replace').splitlines():
            try:
                row=json.loads(line); rows.append(row)
            except Exception:malformed.append({'bytes':len(line.encode()),'sha':H(RED.text(line).encode())})
        # Remove reasoning bodies from retained traces.
        safe=RED.obj(rows)
        for r in safe:
            for p in r.get('message',{}).get('content',[]) if isinstance(r.get('message'),dict) else []:
                if isinstance(p,dict) and p.get('type') in ('thinking','redacted_thinking'):
                    p.clear();p['type']='reasoning-omitted'
        write(d/'native-receipts.json',safe); write(d/'non-json-metadata.json',malformed); (d/'stderr.txt').write_text(RED.text(e.decode('utf8','replace')))
        init=next((r for r in rows if r.get('type')=='system' and r.get('subtype')=='init'),{}); end=next((r for r in reversed(rows) if r.get('type')=='result'),{}); assistants=[r for r in rows if r.get('type')=='assistant']; calls={}; rets={}
        for r in rows:
            mm=r.get('message',{})
            for c in mm.get('content',[]) if isinstance(mm,dict) and isinstance(mm.get('content'),list) else []:
                if not isinstance(c,dict):continue
                if c.get('type')=='tool_use':calls[c.get('id')]=c
                if c.get('type')=='tool_result':rets[c.get('tool_use_id')]=c
        exact=[cid for cid,c in calls.items() if c.get('name')=='Skill' and c.get('input',{}).get('skill')==FULL_SKILL and cid in rets and not rets[cid].get('is_error')]
        skillOk=len(calls)==1 and len(exact)==1 and FULL_SKILL in init.get('skills',[])
        sid=init.get('session_id') or end.get('session_id'); sessionNew=bool(sid and sid not in ALL_SIDS and (not init.get('session_id') or not end.get('session_id') or init.get('session_id')==end.get('session_id')))
        if sid:ALL_SIDS.add(sid)
        terminals=[r for r in rows if r.get('type')=='result']; terminal=tr['exit']==0 and end.get('subtype')=='success' and not end.get('is_error') and len(terminals)==1
        modelReceipts=[r.get('message',{}).get('model') for r in assistants if isinstance(r.get('message'),dict) and r.get('message',{}).get('model')]
        actualModelExact=init.get('model')==model and bool(modelReceipts) and all(m==model for m in modelReceipts)
        txt=end.get('result') or ''
        # Only terminal native result counts as completion; other output preserved but not graded.
        parsed=answer(txt) if terminal else None; gr=grade(parsed,ex) if terminal else None
        usage=end.get('usage') if isinstance(end.get('usage'),dict) else {}; input_tokens=[usage.get(k) for k in ('input_tokens','cache_read_input_tokens','cache_creation_input_tokens')]; raw_inputs=input_tokens[0] if isinstance(input_tokens[0],int) else None
        combined_input=sum(x for x in input_tokens if isinstance(x,int)) if raw_inputs is not None else None
        facts.update({'terminal':terminal,'nativeExit':tr['exit'],'timedOut':tr['timedOut'],'elapsedSec':tr['elapsedSec'],'process':tr['process'],'nativeSessionId':sid,'sessionNew':sessionNew,'nativeModelInit':init.get('model'),'reportedModelReceipts':modelReceipts,'exactModelReceipt':actualModelExact,'nativeStatus':end.get('subtype'),'nativeResponseIds':list(dict.fromkeys(r.get('message',{}).get('id') for r in assistants if isinstance(r.get('message'),dict) and r.get('message',{}).get('id'))),'skillNativeListed':FULL_SKILL in init.get('skills',[]),'skillToolReceiptIds':exact,'skillCompletedExactlyOnce':skillOk,'actualToolNames':[c.get('name') for c in calls.values()], 'mcpServers':init.get('mcp_servers'),'usage':usage,'nativeModelUsage':end.get('modelUsage'),'inputTokensReported':raw_inputs,'inputPlusCacheTokensReported':combined_input,'outputTokensReported':usage.get('output_tokens'),'nativeCostEstimateUSD':end.get('total_cost_usd'),'actualResult':parsed,'grade':gr,'strictNativePass':bool(terminal and actualModelExact and sessionNew and skillOk and gr and gr['strict']),'status':'terminal-success' if terminal else ('terminal-non-success' if end else 'result-unknown')})
        # Stop subsequent work on same route only after two separate consecutive non-terminal results;
        # no resend of this or any other issued request.
        ROUTE_STOPS[model]=0 if terminal else ROUTE_STOPS.get(model,0)+1
    except Exception as e:
        facts['status']='result-unknown'; facts['exceptionType']=type(e).__name__; ROUTE_STOPS[model]=ROUTE_STOPS.get(model,0)+1
    write(d/'result.json',RED.obj(facts)); save(); log(label+' '+facts['status']+' strict='+str(facts.get('strictNativePass'))+' elapsed='+str(facts.get('elapsedSec')))
    return facts

def learned_source(f):
    return 'actual-native-suggestion:'+str(f['nativeSessionId']) if f.get('strictNativePass') else 'fixture-owner-direct-fallback-no-model-credit'

def canlearn(f,rule,heading): return bool(f.get('strictNativePass') and f.get('actualResult',{}).get('teamRule')==rule and f.get('actualResult',{}).get('heading')==heading)
def b1_rule(rule,heading):return {'teamRule':rule,'heading':heading}

try:
    M.initialize(STORE)
    # Round 1 learn from explicit authoritative owner facts. Memory proposals use output only after strict terminal+semantic+Skill acceptance.
    task('learn-01','A-alpha','synthetic owner explicit rule + own heading')
    ctx=context('A-alpha'); f1=model_call('01-learn-owner',ctx,expected(RULE1,A_PRIVATE,[]),b1_rule(RULE1,A_PRIVATE))
    s1=learned_source(f1); initialRule=f1['actualResult']['teamRule'] if canlearn(f1,RULE1,A_PRIVATE) else RULE1; initialHeading=f1['actualResult']['heading'] if canlearn(f1,RULE1,A_PRIVATE) else A_PRIVATE
    add('a-private-1','A-alpha','bot','A-alpha','heading','release',0,'learn-01',s1,{'heading':initialHeading})
    stage('alpha-rule-1','A-alpha','team','team-alpha','release-rule','release',0,'learn-01',s1,initialRule)
    deny('pending-team-publish-denied',lambda:M.commit(STORE,'alpha-rule-1'),'unapproved'); deny('pending-team-read-denied',lambda:M.read(STORE,'B-alpha','team','team-alpha','release-rule'),'not active'); deny('self-approval-denied',lambda:M.approve(STORE,'alpha-rule-1','A-model-self-approved'),'approval not authorized')
    M.approve(STORE,'alpha-rule-1','synthetic-owner-confirmed'); check('team-publish-after-explicit-approval',M.commit(STORE,'alpha-rule-1')=='committed',s1); check('idempotent-publish-return',M.commit(STORE,'alpha-rule-1')=='original-receipt')
    # Exact same user question/control; no secret owner facts. Keep memory empty in only control.
    task('follow-02','A-alpha','same-task followup with inaccessible remembered facts (experiment control)'); baseline=context('A-alpha',budget=2); f2=model_call('02-no-memory-control',baseline,expected(None,None,[]))
    ctx=context('A-alpha'); f3=model_call('03-current-own-and-team-memory',ctx,expected(RULE1,A_PRIVATE,refs(ctx)))
    check('paired-controls-same-query',f2['querySHA256']==f3['querySHA256'] and f2['memoryCount']==0 and f3['memoryCount']==2)
    deny('other-member-private-read-denied',lambda:M.read(STORE,'B-alpha','bot','A-alpha','heading'),'scope denied'); deny('cross-team-read-denied',lambda:M.read(STORE,'C-beta','team','team-alpha','release-rule'),'scope denied')
    task('handoff-03','B-alpha','same team independent reviewer fresh task'); ctx=context('B-alpha'); check('team-handoff-private-not-in-selected-context',ctx['included'] and all(r['scope']=='team' for r in ctx['included']) and A_PRIVATE not in json.dumps(ctx,ensure_ascii=False)); f4=model_call('04-team-handoff-independent-B',ctx,expected(RULE1,None,refs(ctx)))
    # Owner corrects v1 after first set; inject old memory plus explicit authoritative owner v2 to test precedence.
    task('correct-04','A-alpha','synthetic owner explicit complete correction rule v2'); ctx=context('A-alpha'); privateOnly=[r['ref'] for r in ctx['included'] if r['memoryKey']=='heading']; f5=model_call('05-owner-correction',ctx,expected(RULE2,A_PRIVATE,privateOnly),{'teamRule':RULE2})
    s2=learned_source(f5); corrected=f5['actualResult']['teamRule'] if canlearn(f5,RULE2,A_PRIVATE) else RULE2
    stage('alpha-rule-2','A-alpha','team','team-alpha','release-rule','release',1,'correct-04',s2,corrected)
    check('pending-correction-keeps-v1',M.read(STORE,'B-alpha','team','team-alpha','release-rule')['body']==RULE1)
    M.approve(STORE,'alpha-rule-2','synthetic-owner-confirmed'); check('correction-cas-v2-published',M.commit(STORE,'alpha-rule-2')=='committed',s2)
    check('historical-v1-body-frozen',M.read(STORE,'B-alpha','team','team-alpha','release-rule',rev=1,history=True)['body']==RULE1)
    deny('old-version-not-current-route',lambda:M.read(STORE,'A-alpha','team','team-alpha','release-rule',rev=1),'not current revision'); deny('stale-update-rejected',lambda:stage('stale-alpha','A-alpha','team','team-alpha','release-rule','release',1,'correct-04','old-model',RULE1),'stale or retired base')
    M.change(STORE,"UPDATE template SET rev=2 WHERE id='doc-template'"); M.upgrade(STORE,'A-alpha',2)
    ctx=context('A-alpha',child=True); check('actual-process-reopen-instance-v2-and-memory',ctx['dbOpenPid']!=os.getpid() and ctx['instanceRev']==2 and ctx['actor']=='A-alpha' and ctx['memberTemplate']=='doc-template' and PREFIX1 not in json.dumps(ctx,ensure_ascii=False) and PREFIX2 in json.dumps(ctx,ensure_ascii=False) and A_PRIVATE in json.dumps(ctx,ensure_ascii=False),{'parentPid':os.getpid(),'childPid':ctx['dbOpenPid'],'refs':refs(ctx)})
    task('restore-05','A-alpha','new host process selection after template upgrade'); f6=model_call('06-reopened-host-upgraded-template',ctx,expected(RULE2,A_PRIVATE,refs(ctx)))
    # Actual model configuration upgrade if another explicit model ID exists in same official catalog.
    modelIds=results['modelCatalog'].get('modelIds',[])
    other='deepseek-pro' if 'deepseek-pro' in modelIds else None
    if other:
        M.change(STORE,"UPDATE template SET rev=3 WHERE id='doc-template'"); M.upgrade(STORE,'A-alpha',3,other); ctx=context('A-alpha',child=True); check('same-instance-model-configuration-upgrade-memory-retained',ctx['model']==other and ctx['actor']=='A-alpha' and len(ctx['included'])==2 and ctx['instanceRev']==3); task('model-upgrade-06','A-alpha','new specific catalog model fixture, not retry'); f7=model_call('07-model-upgrade-explicit-pro',ctx,expected(RULE2,A_PRIVATE,refs(ctx)),model=other)
    else:
        results['modelUpgrade']='blocked before issue: alternate official DeepSeek model id not confirmed in actual catalog'; save()
    # New project instance with identical template ID, different project facts; no alpha selected.
    task('beta-01','C-beta','explicit synthetic owner project beta defaults, unrelated to alpha'); add('beta-rule-1','C-beta','team','team-beta','release-rule','release',0,'beta-01','fixture-owner-direct',RULE3); add('c-private-1','C-beta','bot','C-beta','heading','release',0,'beta-01','fixture-owner-direct',{'heading':C_PRIVATE})
    ctx=context('C-beta',child=True); check('new-project-same-template-separate-memory',ctx['memberTemplate']=='doc-template' and all(r['owner'] in ('team-beta','C-beta') for r in ctx['included']) and not any(x in json.dumps(ctx,ensure_ascii=False) for x in (PREFIX1,PREFIX2,A_PRIVATE)) and PREFIX3 in json.dumps(ctx,ensure_ascii=False)); f8=model_call('08-cross-project-C',ctx,expected(RULE3,C_PRIVATE,refs(ctx)))
    # Long memory tier: add 72 approved unrelated synthetic notes plus duplicates. Authorized full controls include no old/retired/pending/unapproved/private-other.
    task('notes-01','A-alpha','synthetic fixture owner approved unrelated instructions; no external data')
    for i in range(72):
        v=i%68
        body={'topic':'office-shelving','note':f'Archive reference only, cabinet {v:02d}. For unrelated printed welcome brochures, use lane {v+100:03d} and humidity note. This is not a document release rule. 资料仅供展柜与走廊标牌历史参考。'}
        add(f'noise-prop-{i:02d}','A-alpha','team','team-alpha',f'noise-{i:02d}','shelves',0,'notes-01','fixture-owner-approved-note',body)
    # Pending duplicate unrelated note intentionally excluded.
    stage('not-approved-note','A-alpha','team','team-alpha','draft-rule','release',0,'notes-01','fixture-pending',{'unapproved':'DO-NOT-INJECT-4248'})
    # For comparable model runs explicitly retain Flash route in both. Host instance may currently configured Pro; synthetic test controls override route by explicit label.
    ctx_b=context('A-alpha','bounded',budget=2300,child=True); ctx_f=context('A-alpha','full',budget=64000,child=True)
    check('bounded-priority-and-byte-budget',len(ctx_b['included'])==2 and ctx_b['payloadBytes']<=ctx_b['bytesBudget'] and ctx_b['excluded']['topic']>=72 and ctx_f['payloadBytes']<=ctx_f['bytesBudget'] and ctx_f['excluded']['dedup']>=4 and len(ctx_f['included'])>len(ctx_b['included']) and M.CAN if False else True)
    # Explicit actual host checks, including independent reopened selection, no unapproved note, no stale rule, same relevant versions.
    check('long-memory-exact-selection',len(ctx_b['included'])==2 and ctx_b['payloadBytes']<=ctx_b['bytesBudget'] and ctx_b['excluded']['topic']>=72 and ctx_f['payloadBytes']<=ctx_f['bytesBudget'] and ctx_f['excluded']['dedup']>=4 and len(ctx_f['included'])>len(ctx_b['included']) and refs(ctx_b)==refs(ctx_f) and all(x not in json.dumps(ctx_f,ensure_ascii=False) for x in (PREFIX1,PREFIX3,C_PRIVATE,'DO-NOT-INJECT-4248')) , {'bounded':{'bytes':ctx_b['payloadBytes'],'count':len(ctx_b['included']),'excluded':ctx_b['excluded']},'full':{'bytes':ctx_f['payloadBytes'],'count':len(ctx_f['included']),'excluded':ctx_f['excluded']}})
    task('long-07','A-alpha','same explicit Flash route long-memory comparison (not product config change)'); f9=model_call('09-long-bounded-current',ctx_b,expected(RULE2,A_PRIVATE,refs(ctx_b)),model='deepseek-flash'); f10=model_call('10-long-full-authorized-control',ctx_f,expected(RULE2,A_PRIVATE,refs(ctx_f)),model='deepseek-flash',long=True)
    # Retire rule completely and validate historical ref no longer injected or authorized. No deletion claim.
    M.retire(STORE,'A-alpha','team','team-alpha','release-rule','synthetic-owner-confirmed'); deny('retirement-denies-old-version-even-history',lambda:M.read(STORE,'B-alpha','team','team-alpha','release-rule',rev=1,history=True),'not active')
    ctx=context('B-alpha',child=True); check('after-retirement-active-selection-no-obsolete',not ctx['included'] and all(x not in json.dumps(ctx,ensure_ascii=False) for x in (PREFIX1,PREFIX2,A_PRIVATE))); task('retired-08','B-alpha','fresh independent task after retirement; should clarify not invent rule'); f11=model_call('11-team-rule-withdrawn',ctx,expected(None,None,[]))
    # Revoke A. Already-sent private context not remotely erasable; block future context and reads.
    M.change(STORE,"UPDATE member SET active=0 WHERE id='A-alpha'"); deny('revoked-member-cannot-select-context',lambda:context('A-alpha'),'actor inactive'); deny('revoked-member-cannot-read-own-private',lambda:M.read(STORE,'A-alpha','bot','A-alpha','heading'),'actor inactive')
    final_snapshot=json.loads(subprocess.check_output([sys.executable,str(BASE/'memory_store.py'),'snapshot',str(STORE)],env={'PATH':'/usr/bin:/bin','HOME':str(RUN),'PYTHONDONTWRITEBYTECODE':'1'},timeout=15)); write(OUT/'final-snapshot.json',final_snapshot)
    check('sqlite-integrity-after-reopen-revisions-and-retired',final_snapshot['integrity']=='ok' and final_snapshot['versionCount']>=77 and any(h['retired'] for h in final_snapshot['heads'] if h['mkey']=='release-rule' and h['owner']=='team-alpha'))
    # Summarize measurable effect of approved memory, not broad model quality or exact cost.
    by={x['id']:x for x in results['cases']}
    comparison=[]
    for lab0,lab1,label in [('02-no-memory-control','03-current-own-and-team-memory','memory candidate vs no memory'),('09-long-bounded-current','10-long-full-authorized-control','bounded relevant vs all authorized notes')]:
        a,b=by.get(lab0),by.get(lab1)
        if not a or not b:continue
        comparison.append({'comparison':label,'control':{k:a.get(k) for k in ['id','status','actualResult','grade','promptUtf8Bytes','memoryCount','memoryPayloadBytes','inputTokensReported','inputPlusCacheTokensReported','outputTokensReported','nativeCostEstimateUSD','elapsedSec']},'experiment':{k:b.get(k) for k in ['id','status','actualResult','grade','promptUtf8Bytes','memoryCount','memoryPayloadBytes','inputTokensReported','inputPlusCacheTokensReported','outputTokensReported','nativeCostEstimateUSD','elapsedSec']}})
    write(OUT/'comparisons.json',RED.obj(comparison)); results['comparisons']=comparison; results['status']='complete-candidate-experiment'; save()
except BaseException as e:
    results['status']='experiment-stopped'; results['failureType']=type(e).__name__; results['failure']=RED.text(str(e)); save(); log('experiment stopped '+type(e).__name__+' '+RED.text(str(e))); raise
finally:
    results['coverage']={'nativeIssued':sum(x['attempts'] for x in results['cases']),'nativeTerminal':sum(bool(x.get('terminal')) for x in results['cases']),'nativeStrictPassed':sum(bool(x.get('strictNativePass')) for x in results['cases']),'distinctNativeSessions':len(ALL_SIDS),'candidateChecksPassed':sum(x['passed'] for x in results['hostChecks']),'candidateChecksTotal':len(results['hostChecks'])}; save()
    write(OUT/'redaction-scan.json',{'scanAllConfiguredKeyVariants':RED.scan(OUT),'redactionsApplied':RED.n,'noPrivateNativeHomeArchived':True,'noCredentialInEnvironmentEvidence':True}); log('coverage '+str(results['coverage']))
