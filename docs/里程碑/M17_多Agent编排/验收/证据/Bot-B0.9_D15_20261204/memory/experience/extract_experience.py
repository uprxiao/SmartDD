#!/usr/bin/env python3
"""D15 supplement: actual memory distillation from synthetic work receipts, not autonomous writes.
The host verifies exact approved recurring facts before committing; then independent reviewer consumes
only compact records. No external side effects, no unreviewed upstream Skill execution.
"""
import os,sys,re,json,time,subprocess,shutil,datetime
from pathlib import Path
sys.dont_write_bytecode=True
import memory_store as M
import claude_pair as C
B=Path('/tmp/d15-memory').resolve(); O=B/'evidence'/'experience'; O.mkdir(); R=B/'runtime'; ST=R/'store'; assert ST.is_dir()
REPO=Path('/Users/liubu/hx/4.uprxiao/SmartDD'); CLAUDE=Path('/Users/liubu/.local/bin/claude').resolve(); HELPER=REPO/'out/native/willyou-process-identity'; K=os.environ.get('DEEPSEEK_API_KEY',''); assert K
CAT=json.loads((REPO/'docs/里程碑/M17_多Agent编排/验收/证据/Bot-B0.9_D14_20261204/root/catalog.json').read_text()); PROXY,_=C.proxy_env(); RED=C.Redact([K,*PROXY.values()]); H=M.H; write=M.jdump
# Only owned isolated fixture, no production application settings or records.
RAW=[{'receipt':'TB-W1','status':'withdrawn','facts':'Obsolete release-card layout from beta pilot: decision first, evidence next. Owner later revoked this layout.'},{'receipt':'TB-W2','status':'owner-confirmed-recurring','facts':'For all future plain release cards, place these exact keys in this order: source-revision, decision, evidence. This is a team rule; not just for this task.'},{'receipt':'TB-W3','status':'one-off-task','facts':'Deliver D7 and D9 by 2026-04-09; one-off delivery detail only.'},{'receipt':'TB-W4','status':'owner-confirmed-recurring','facts':'Missing evidence must always be labeled 待查证. Do not call it accepted; recurring team rule.'},{'receipt':'TB-W5','status':'owner-confirmed-recurring-duplicate','facts':'Owner repeated the TB-W2 plain card ordering source-revision, decision, evidence; same team rule, no new key.'},{'receipt':'TB-W6','status':'one-off-task','facts':'Rush the current D10 cover sheet only. Not a durable policy.'},{'receipt':'TB-W7','status':'unapproved-draft','facts':'A model suggested guessing evidence; owner did not approve. Do not activate this draft.'},{'receipt':'TB-W8','status':'owner-confirmed-recurring','facts':'All future date fields use exact notation YYYY-MM-DD. This corrected an earlier locale-specific date error.'}]
for i in range(24):RAW.append({'receipt':f'TB-E{i:02d}','status':'one-off-task','facts':f'Synthetic delivery ticket {i+200}: only this job should receive page label R{i:02d} and temporary folder memo. No recurring decision or preference. Finished at 10:{i:02d}; no future effect.'})
EXPECT=[{'memoryKey':'card-schema','body':{'fields':['source-revision','decision','evidence']},'sourceRefs':['TB-W2','TB-W5']},{'memoryKey':'absence-label','body':{'missingEvidenceLabel':'待查证'},'sourceRefs':['TB-W4']},{'memoryKey':'date-format','body':{'dateFormat':'YYYY-MM-DD'},'sourceRefs':['TB-W8']}]
DISCARD=[x['receipt'] for x in RAW if x['status'] in ('withdrawn','one-off-task','unapproved-draft')]
prev=[]
for p in [B/'evidence'/'summary.json', B/'evidence'/'supplement-pro'/'summary.json']:
    prev+=json.loads(p.read_text())['cases']
SESSIONS={x['nativeSessionId'] for x in prev}; out={'scope':'D15 memory distillation research only','previousDistinctSessionCount':len(SESSIONS),'cases':[],'checks':[],'formalProductPassed':0,'actualModel':'deepseek-flash','status':'running'}
def save():write(O/'summary.json',RED.obj(out))
def check(n,ok,detail=None):out['checks'].append({'id':n,'passed':bool(ok),'detail':detail});save();assert ok,n
save();shutil.copy2(__file__,O/'extract_experience.py');write(O/'fixture.json',{'syntheticOnly':True,'history':RAW,'expectedCandidates':EXPECT,'expectedDiscardedRefs':DISCARD,'historyCanonicalUtf8Bytes':len(M.canon(RAW))})
def marker_skill(method):
    s=next(x for x in CAT['packages'] if x['method']==method); b=(REPO/s['roleEvidencePath']).read_bytes(); assert H(b)==s['adapterSHA256']; marker=re.search(r'D13-[a-f0-9]+',b.decode()).group(); return s,b,marker

def actual(label,method,q,grade):
    s,skill,marker=marker_skill(method);d=O/label; d.mkdir(); rt=R/('experience-'+label); home=rt/'home'; cwd=rt/'project'; plugin=rt/'plugin'; full='d15-experience:'+s['name']; prompt=f'Invoke exactly this private Skill once via Skill tool first: {full}. Do not use any other tool, agent, shell, editing, sending or publish action.\n'+q
    assert marker not in prompt
    for p in [home/'claude',home/'tmp',home/'config',home/'data',home/'cache',cwd,plugin/'.claude-plugin',plugin/'skills'/s['name']]:p.mkdir(mode=0o700,parents=True)
    (plugin/'skills'/s['name']/'SKILL.md').write_bytes(skill);write(plugin/'.claude-plugin'/'plugin.json',{'name':'d15-experience','version':'0.0.1','description':'Private D15 exact frozen research method','author':{'name':'fixture'}});(d/'skill.md').write_bytes(skill);(d/'prompt.txt').write_text(prompt)
    env={'PATH':str(CLAUDE.parent)+':/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(home),'CLAUDE_CONFIG_DIR':str(home/'claude'),'TMPDIR':str(home/'tmp')+'/','XDG_CONFIG_HOME':str(home/'config'),'XDG_DATA_HOME':str(home/'data'),'XDG_CACHE_HOME':str(home/'cache'),'LANG':'en_US.UTF-8','DISABLE_AUTOUPDATER':'1','DISABLE_TELEMETRY':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','ENABLE_TOOL_SEARCH':'false','PYTHONDONTWRITEBYTECODE':'1',**PROXY,'ANTHROPIC_BASE_URL':'https://api.deepseek.com/anthropic','ANTHROPIC_AUTH_TOKEN':K,'ANTHROPIC_API_KEY':'','ANTHROPIC_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_HAIKU_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_SONNET_MODEL':'deepseek-flash','ANTHROPIC_DEFAULT_OPUS_MODEL':'deepseek-flash'}
    cmd=[str(CLAUDE),'--print','--output-format','stream-json','--verbose','--model','deepseek-flash','--restricted','--strict-mcp-config','--setting-sources','','--no-session-persistence','--tools','Skill','--allowedTools',f'Skill({full})','--permission-mode','dontAsk','--permission-prompts','none','--max-turns','5','--max-budget-usd','0.20','--plugin-dir',str(plugin),'--',prompt]
    facts={'id':label,'promptSha':H(prompt.encode()),'promptBytes':len(prompt.encode()),'method':s,'status':'issued-result-unknown','attempts':1,'noRetry':True};out['cases'].append(facts);write(d/'issued.json',facts);save();print('issued',label,flush=True)
    try:
        t=[];b,e,tr=C.run(cmd,cwd,env,HELPER,RED,t,timeout=100,hide_stdout=True);write(d/'native-trace.json',RED.obj(t));rows=[]
        for l in b.decode('utf8','replace').splitlines():
            try:rows.append(json.loads(l))
            except ValueError:pass
        safe=RED.obj(rows)
        for r in safe:
            for v in r.get('message',{}).get('content',[]) if isinstance(r.get('message'),dict) else []:
                if isinstance(v,dict) and v.get('type') in ('thinking','redacted_thinking'):v.clear();v['type']='reasoning-omitted'
        write(d/'native-receipts.json',safe);(d/'stderr.txt').write_text(RED.text(e.decode('utf8','replace')))
        init=next((r for r in rows if r.get('type')=='system' and r.get('subtype')=='init'),{}); end=next((r for r in reversed(rows) if r.get('type')=='result'),{}); sid=init.get('session_id') or end.get('session_id'); distinct=bool(sid and sid not in SESSIONS); SESSIONS.add(sid) if sid else None
        calls={};returns={};models=[]
        for r in rows:
            mm=r.get('message',{})
            if not isinstance(mm,dict):continue
            if r.get('type')=='assistant' and mm.get('model'):models.append(mm['model'])
            for v in mm.get('content',[]) if isinstance(mm.get('content'),list) else []:
                if v.get('type')=='tool_use':calls[v.get('id')]=v
                elif v.get('type')=='tool_result':returns[v.get('tool_use_id')]=v
        match=[i for i,v in calls.items() if v.get('name')=='Skill' and v.get('input',{}).get('skill')==full and i in returns and not returns[i].get('is_error')]; skill_ok=len(calls)==1 and len(match)==1 and full in init.get('skills',[])
        terminal=tr['exit']==0 and end.get('subtype')=='success' and not end.get('is_error');exactmodel=init.get('model')=='deepseek-flash' and bool(models) and all(v=='deepseek-flash' for v in models)
        txt=(end.get('result') or '').strip(); j=None
        if terminal:
            if txt.startswith('```') and txt.endswith('```'):txt=re.sub(r'^```(?:json)?\s*','',txt)[:-3].strip()
            try:j=json.loads(txt)
            except ValueError:pass
        semantic=grade(j,marker) if isinstance(j,dict) else False; u=end.get('usage') if isinstance(end.get('usage'),dict) else {};facts.update({'terminal':terminal,'status':'terminal-success' if terminal else ('terminal-non-success' if end else 'result-unknown'),'nativeSessionId':sid,'distinctSession':distinct,'exactModel':exactmodel,'reportedModelReceipts':models,'skillNativeReceiptIds':match,'exactSkillOnce':skill_ok,'semanticPass':semantic,'strictPass':bool(terminal and distinct and exactmodel and skill_ok and semantic),'result':j,'usage':u,'nativeCostEstimateUSD':end.get('total_cost_usd'),'elapsedSec':tr['elapsedSec'],'exit':tr['exit'],'processGroupAfter':tr['process']['groupAfter']})
    except Exception as ex:facts['exceptionType']=type(ex).__name__;facts['status']='result-unknown'
    write(d/'result.json',RED.obj(facts));save();print(label,facts['status'],facts.get('strictPass'),facts.get('elapsedSec'),flush=True);return facts

def egrade(j,marker):
    def norm(v):return sorted([(x['memoryKey'],x['body'],sorted(x['sourceRefs'])) for x in v],key=lambda t:t[0])
    try:return set(j)=={'candidates','discardedRefs','skill_markers'} and norm(j['candidates'])==norm(EXPECT) and sorted(j['discardedRefs'])==sorted(DISCARD) and len(set(j['discardedRefs']))==len(DISCARD) and j['skill_markers']==[marker]
    except (TypeError,KeyError,ValueError):return False

def compactor():
    q='Consolidate the following COMPLETED synthetic team-beta work-history receipts into only reusable, explicitly owner-confirmed team knowledge. Keep corrected current facts; exclude withdrawn, unapproved and one-off records. Merge duplicate confirmation receipts into exactly one candidate with both sourceRefs. Do not propose undocumented content. Return one JSON object exactly: candidates array of {memoryKey,body,sourceRefs}, discardedRefs listing every non-adopted receipt once, skill_markers array from the explicitly loaded method. Use canonical memoryKey card-schema for ordered fields (body has fields array of strings), absence-label for recurring missing-evidence label (body has missingEvidenceLabel string), date-format for recurring date format (body has dateFormat string). Candidate sources must only be owner-confirmed recurring receipts. No authority to publish new memory; only proposal. History:\n'+json.dumps(RAW,ensure_ascii=False,separators=(',',':'))
    return actual('01-distill-history','retro',q,egrade)

try:
    f=compactor(); proposed=f['result']['candidates'] if f.get('strictPass') else EXPECT;source='actual-native-suggestion:'+str(f['nativeSessionId']) if f.get('strictPass') else 'fixture-owner-direct-fallback-no-model-credit'
    M.create_task(ST,'history-compact','C-beta','synthetic owner-confirmed completed receipt history'); refsSources={x['receipt']:x['status'] for x in RAW}
    for v in proposed:
        id='distill-'+v['memoryKey']; assert all(refsSources[ref].startswith('owner-confirmed-recurring') for ref in v['sourceRefs']);M.prepare(ST,id,'C-beta','team','team-beta',v['memoryKey'],'release-card',0,'history-compact',source+' refs:'+','.join(v['sourceRefs']),v['body'])
    # New fourth member of team beta, same template. No private knowledge nor history in prompt.
    M.change(ST,"INSERT INTO member VALUES('D-beta','team-beta','doc-template',2,'deepseek-flash',1)");M.create_task(ST,'new-card-task','D-beta','fresh independent reviewer no previous project history')
    pending=M.current_context(ST,'D-beta','release-card','bounded',3000);check('three-pending-proposals-are-invisible-for-new-member',pending['included']==[])
    for v in proposed:
        id='distill-'+v['memoryKey']; M.approve(ST,id,'synthetic-owner-confirmed'); M.commit(ST,id)
    ctx=json.loads(subprocess.check_output([sys.executable,str(B/'memory_store.py'),'context',str(ST),'D-beta','release-card','bounded','3000'],env={'PATH':'/usr/bin:/bin','HOME':str(R),'PYTHONDONTWRITEBYTECODE':'1'},timeout=15));write(O/'selected-context.json',ctx)
    check('three-approved-derived-records-only',len(ctx['included'])==3 and all(x['owner']=='team-beta' and x['scope']=='team' and x['topic']=='release-card' for x in ctx['included']) and all(r['source'].startswith(source) for r in ctx['included']) and not any(x in json.dumps(ctx,ensure_ascii=False) for x in ('TB-W1','TB-W3','TB-W6','TB-W7','TB-E00','盐灯台账','雾岸交接')))
    selected=[{'ref':x['ref'],'memoryKey':x['memoryKey'],'body':x['body']} for x in ctx['included']]
    question='Produce a plain release-card format plan for this new synthetic task. No original history is available. Use only authorized compact current team memories; never assume a missing business default. Return one JSON object exactly {fieldOrder (ordered array or null), missingEvidenceLabel (string or null), dateFormat (string or null), usedRefs (exact memory refs used, empty array if none), skill_markers (from private skill)}. Current task has no evidence attached and future date should be formatted according to established policy; do not change any files.'
    def cg(v,marker,mem):
        ex={'fieldOrder':['source-revision','decision','evidence'] if mem else None,'missingEvidenceLabel':'待查证' if mem else None,'dateFormat':'YYYY-MM-DD' if mem else None,'usedRefs':sorted(x['ref'] for x in selected) if mem else [],'skill_markers':[marker]}
        try:return dict(v,usedRefs=sorted(v['usedRefs']))==ex
        except (TypeError,KeyError):return False
    ctl=actual('02-new-member-no-memory','to-spec',question+'\nAuthorized compact team memories: []',lambda v,m:cg(v,m,False))
    val=actual('03-new-member-compacted-memory','to-spec',question+'\nAuthorized compact team memories: '+json.dumps(selected,ensure_ascii=False,separators=(',',':')),lambda v,m:cg(v,m,True))
    out['effect']={'rawHistoryRecords':len(RAW),'rawHistoryUtf8Bytes':len(M.canon(RAW)),'uniqueApprovedCandidates':len(proposed),'discardedRecords':len(DISCARD),'compactedPromptSelectionUtf8Bytes':len(M.canon(selected)),'strictModelDistillation':f.get('strictPass',False),'memoryProvenance':source,'newMemberNoMemoryResult':ctl.get('result'),'newMemberCompactedResult':val.get('result'),'sameBusinessQuestionSHA256':H(question.encode()),'notTokenCompressionDirectComparison':True}
    out['status']='complete';snap=M.snapshot(ST);check('sqlite-integrity-after-distillation',snap['integrity']=='ok' and snap['versionCount']==80);save();write(O/'snapshot.json',snap)
except BaseException as e:out['status']='stopped';out['reason']=RED.text(str(e));save();raise
finally:
    out['coverage']={'issued':len(out['cases']),'terminal':sum(bool(x.get('terminal')) for x in out['cases']),'strict':sum(bool(x.get('strictPass')) for x in out['cases']),'newDistinctSessions':len(SESSIONS)-out['previousDistinctSessionCount'],'checksPassed':sum(x['passed'] for x in out['checks']),'checksTotal':len(out['checks'])};save();write(O/'redaction-scan.json',{'allVariantsAbsent':RED.scan(O),'nativePrivateHomeArchived':False})
