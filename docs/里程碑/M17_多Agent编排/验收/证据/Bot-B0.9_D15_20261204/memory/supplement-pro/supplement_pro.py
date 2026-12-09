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
OUT=BASE/'evidence'/'supplement-pro'; OUT.mkdir(); RUN=BASE/'runtime'; STORE=RUN/'store'; REPO=Path('/Users/liubu/hx/4.uprxiao/SmartDD')
assert BASE==Path('/private/tmp/d15-memory') and OUT.is_dir() and not (OUT/'summary.json').exists() and STORE.exists()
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
results={'scope':'D15 candidate memory host + actual independently initialized Claude native sessions; synthetic docs only; no production Bot implementation','baseCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=REPO).decode().strip(),'revision':'D15-memory-pro-001','source':S,'priorCatalogSHA256':H(CATALOG_PATH.read_bytes()),'querySHA256':QUERY_SHA,'route':'Claude Code using prior official DeepSeek Anthropic compatibility route','nativeVersion':subprocess.check_output([str(CLAUDE),'--version'],env={'PATH':str(CLAUDE.parent)+':/usr/bin:/bin','HOME':str(RUN),'XDG_CONFIG_HOME':str(RUN),'CLAUDE_CONFIG_DIR':str(RUN),'LANG':'C'},timeout=10).decode().strip(),'nativeBinarySHA256':H(CLAUDE.read_bytes()),'helperSHA256':H(HELPER.read_bytes()),'cases':[],'hostChecks':[],'modelPromptsIssued':0,'formalProductPassed':0,'status':'running'}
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

prior=OUT.parent/'summary.json'; original=json.loads(prior.read_text()); results['modelCatalog']=original['modelCatalog']; results['priorRunSHA256']=H(prior.read_bytes()); save(); log('reuse exact actual official catalog receipt')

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

ROUTE_STOPS={}; ALL_SIDS={x['nativeSessionId'] for x in original['cases'] if x.get('nativeSessionId')}; priorSidCount=len(ALL_SIDS)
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
    # Main selection guard intentionally only checked one specific model alias deepseek-pro;
    # Actual catalog returned exact ID deepseek-v4-pro. New distinct test on C-beta with
    # its own retained memory and a new task after template upgrade; no old request retry.
    actual='deepseek-v4-pro'; check('actual-official-model-id-confirmed',results['modelCatalog'].get('status')==200 and actual in results['modelCatalog'].get('modelIds',[]))
    old=context('C-beta',child=True); check('before-upgrade-same-instance-old-profile',old['instanceRev']==1 and old['model']=='deepseek-flash' and len(old['included'])==2)
    M.upgrade(STORE,'C-beta',2,actual); new=context('C-beta',child=True)
    check('template-and-model-update-preserves-stable-memory',new['instanceRev']==2 and new['model']==actual and new['actor']==old['actor'] and new['team']==old['team'] and new['included']==old['included'],{'old':{'instanceRev':old['instanceRev'],'model':old['model'],'refs':refs(old)},'new':{'instanceRev':new['instanceRev'],'model':new['model'],'refs':refs(new)},'separateProcess':new['dbOpenPid']!=old['dbOpenPid']})
    task('beta-upgrade-09','C-beta','new model exact ID from same official catalog; independent new task')
    f=model_call('01-pro-upgraded-C',new,expected(RULE3,C_PRIVATE,refs(new)))
    prev=next(x for x in original['cases'] if x['id']=='08-cross-project-C'); check('model-switch-controlled-same-prompt',f['querySHA256']==prev['querySHA256'] and f['promptSHA256']==prev['promptSHA256'],{'former':prev['requestedModel'],'new':f['requestedModel'],'frozenPromptSha':f['promptSHA256']})
    # Recompute the previous raw harness's redundant always-true predicate from immutable outputs.
    b=json.loads((OUT.parent/'09-long-bounded-current'/'context.json').read_text()); p=json.loads((OUT.parent/'10-long-full-authorized-control'/'context.json').read_text());
    check('recompute-long-memory-real-budget-and-filter-predicate',len(b['included'])==2 and b['payloadBytes']==len(CAN(b['included'])) and b['payloadBytes']<=b['bytesBudget'] and b['excluded']['topic']==72 and len(p['included'])==70 and p['payloadBytes']==len(CAN(p['included'])) and p['payloadBytes']<=p['bytesBudget'] and p['excluded']['dedup']==4 and refs(p)==refs(b) and all(x not in json.dumps(p,ensure_ascii=False) for x in (PREFIX1,PREFIX3,C_PRIVATE,'DO-NOT-INJECT-4248')),{'boundedBytes':b['payloadBytes'],'fullBytes':p['payloadBytes'],'sameRelevantRefs':refs(b)})
    results['primaryHarnessCheckNote']='Primary raw host check bounded-priority-and-byte-budget contains redundant always-true conditional; excluded from count. Adjacent strict long-memory-exact-selection actually evaluated; this supplement independently recomputed the exact predicate from preserved contexts. No raw outputs changed.'
    snap=M.snapshot(STORE);write(OUT/'after-model-upgrade-snapshot.json',snap);check('after-model-upgrade-sqlite-integrity',snap['integrity']=='ok' and snap['versionCount']==77)
    results['status']='complete-supplement';save()
except BaseException as e:
    results['status']='supplement-stopped';results['failureType']=type(e).__name__;results['failure']=RED.text(str(e));save();log('supplement stopped '+type(e).__name__+' '+RED.text(str(e)));raise
finally:
    results['coverage']={'nativeIssued':sum(x['attempts'] for x in results['cases']),'nativeTerminal':sum(bool(x.get('terminal')) for x in results['cases']),'nativeStrictPassed':sum(bool(x.get('strictNativePass')) for x in results['cases']),'distinctNewNativeSessions':len(ALL_SIDS)-priorSidCount,'candidateChecksPassed':sum(x['passed'] for x in results['hostChecks']),'candidateChecksTotal':len(results['hostChecks'])};save();write(OUT/'redaction-scan.json',{'scanAllConfiguredKeyVariants':RED.scan(OUT),'redactionsApplied':RED.n,'noPrivateNativeHomeArchived':True});log('supplement coverage '+str(results['coverage']))
