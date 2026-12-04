#!/usr/bin/env python3
"""Independent offline actual native receipt correlation; no providers, no execution or tool grants."""
import json,sys,hashlib,re
from pathlib import Path
def load(p):return json.loads(p.read_text())
def sha(b):return hashlib.sha256(b).hexdigest()
def must(b,msg): 
    if not b:raise ValueError(msg)
def parse(t):
    try:return json.loads(re.sub(r'^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$','',t.strip()))
    except Exception:return None
def objective(o,markers):
    if not isinstance(o,dict):return False
    c=o.get('clarification',{});d=o.get('domain',{})
    def has(v,k): return isinstance(v,list) and any(i==k if isinstance(i,str) else i.get('id')==k if isinstance(i,dict) else False for i in v)
    q=next((x for x in c.get('open',[]) if isinstance(x,dict) and x.get('id')=='Q-LATE-WINDOW'),{})
    terms={x.get('term',x.get('name')):x.get('kind') for x in d.get('terms',[]) if isinstance(x,dict)}
    return c.get('marker')==markers['clarify'] and d.get('marker')==markers['domain'] and has(c.get('settled',[]),'D-BOOKING-START') and not has(c.get('settled',[]),'Q-LATE-WINDOW') and bool(q) and 'D-BOOKING-START' in q.get('dependsOn',[]) and terms=={'Reservation':'booking','TimeSlot':'availability','Cancellation':'event'} and d.get('unresolvedDecisionId')=='Q-LATE-WINDOW'
def claude(p):
    f=load(p/'frozen-fixture.json');r=load(p/'result.json'); rows=load(p/'native-stream-sanitized.json')
    fixture=p/'fixture'; plugin=fixture/'plugin'; markers={}
    for k in ('clarify','domain'):
        b=(plugin/'skills'/k/'SKILL.md').read_bytes();markers[k]=re.search(('R14-'+k.upper()+'-[A-F0-9]{16}').encode(),b).group().decode()
        must(sha(markers[k].encode())==f['markersSHA256'][k],'marker hash')
    prompt=(fixture/'prompt.txt').read_bytes();must(sha(prompt)==f['promptSHA256'] and all(v.encode() not in prompt for v in markers.values()),'frozen prompt excludes markers')
    tree={x.relative_to(plugin).as_posix():sha(x.read_bytes()) for x in plugin.rglob('*') if x.is_file()}
    must(tree==f['treeFileSHA256'],'fixture manifest')
    init=next(x for x in rows if x.get('type')=='system' and x.get('subtype')=='init');term=next(x for x in rows if x.get('type')=='result')
    parts=[(row.get('type'),c) for row in rows for c in (row.get('message',{}).get('content',[]) if isinstance(row.get('message',{}).get('content',[]),list) else []) if isinstance(c,dict)]
    uses=[c for typ,c in parts if typ=='assistant' and c.get('type')=='tool_use']; results=[c for typ,c in parts if c.get('type')=='tool_result']
    links=[]
    for u in uses:
        matching=[t for t in results if t.get('tool_use_id')==u.get('id')]
        links.append({'nativeName':u.get('name'),'skill':u.get('input',{}).get('skill'),'id':u.get('id'),'resultCount':len(matching),'actualSuccess':len(matching)==1 and not matching[0].get('is_error',False)})
    text=[c.get('text') for typ,c in parts if typ=='assistant' and c.get('type')=='text'][-1]
    o=parse(text); actual=objective(o,markers)
    q=next(x for x in o['clarification']['open'] if x['id']=='Q-LATE-WINDOW') if actual else {}
    proposal_not_decision=q.get('proposal',{}).get('confirmed') is False if isinstance(q.get('proposal'),dict) else False
    must(init['session_id']==term['session_id']==r['nativeInit']['sessionId'],'session binding')
    must(set(f['skills'].values()).issubset(init['skills']) and set(f['skills'].values()).issubset(init['slash_commands']),'two native catalogue entries')
    must(init['tools']==['Skill'] and init['mcp_servers']==[],'scope exact')
    must(len(links)==2 and set(x['skill'] for x in links)==set(f['skills'].values()) and all(x['nativeName']=='Skill' and x['actualSuccess'] for x in links),'two actual successful Skill calls')
    must(term['subtype']=='success' and not term['is_error'] and term['stop_reason']=='end_turn' and actual,'terminal and actual combined artifact')
    must(proposal_not_decision,'proposal not confirmed decision')
    must(r['process']['groupAfter']['state']=='stopped' and r['runtimeRemoved'],'cleanup')
    trace=load(p/'command-trace-sanitized.json'); cmd=[x for x in trace if '--print' in x['argv']]
    must(len(cmd)==1 and cmd[0]['exit']==0 and not cmd[0]['timedOut'] and cmd[0]['argv'][-1].encode()==prompt,'one actual native model user prompt')
    return {'status':r['status'],'sessionId':init['session_id'],'model':init.get('model'),'actualNativeTools':init['tools'],'bothToolReceipts':links,'twoMarkerObjectiveArtifact':actual,'proposedWindowNotConfirmed':proposal_not_decision,'nativeStopReason':term['stop_reason'],'nativeUsage':term.get('usage'),'modelUsage':term.get('modelUsage'),'nativeTurnCount':term.get('num_turns'),'groupStopped':True,'actualUserPrompts':1}
def agy(p):
    f=load(p/'frozen-fixture.json');r=load(p/'result.json'); rows=load(p/'acp-sanitized.json')
    fixture=p/'fixture';markers={}
    for k,n in f['names'].items():
        b=(fixture/'skills'/n/'SKILL.md').read_bytes();markers[k]=re.search(('R14-AGY-'+k.upper()+'-[A-F0-9]{16}').encode(),b).group().decode()
        must(sha(markers[k].encode())==f['markersSHA256'][k] and sha(b)==f['skillsSHA256'][n],'exact frozen body')
    pb=(fixture/'prompt.txt').read_bytes();must(sha(pb)==f['promptSHA256'] and all(v.encode() not in pb for v in markers.values()),'prompt absent marker')
    requests=[x['message'] for x in rows if x['direction']=='out' and x['message'].get('method')=='session/prompt']
    must(len(requests)==r['modelPrompts'] and len(requests)<=1,'native prompt count')
    if requests:must(requests[0]['params']['prompt'][0]['text'].encode()==pb and requests[0]['params']['sessionId']==r['sessionId'],'one actual and same session')
    us=[x['message']['params']['update'] for x in rows if x['direction']=='in' and x['message'].get('method')=='session/update' and x['message']['params'].get('sessionId')==r.get('sessionId')]
    cats=[u for u in us if u.get('sessionUpdate')=='available_commands_update']
    actualcat=set(item.get('name') for u in cats for item in u.get('availableCommands',[]))
    bothCatalog=set(f['names'].values()).issubset(actualcat)
    modelcalls=[q['message'] for q in rows if q['direction']=='out' and q['message'].get('method')=='session/set_config_option' and q['message']['params'].get('value')=='gemini-4-hydrogen']
    resps=[x['message'] for x in rows if x['direction']=='in' and 'result' in x['message'] and x['message'].get('id') in [q['id'] for q in modelcalls]]
    configured=any(any(i.get('id')=='model' and i.get('currentValue')=='gemini-4-hydrogen' for i in q['result'].get('configOptions',[])) for q in resps)
    tool_events=[u for u in us if u.get('sessionUpdate') in ('tool_call','tool_call_update')]
    txt=''.join(u.get('content',{}).get('text','') for u in us if u.get('sessionUpdate')=='agent_message_chunk')
    grants=[]
    for x in rows:
        if x['direction']!='in' or x['message'].get('method')!='session/request_permission':continue
        m=x['message']; t=m['params']['toolCall']; rid=m['id']; reply=next((q['message'] for q in rows if q['direction']=='out' and q['message'].get('id')==rid and 'result' in q['message']),{})
        outcome=reply.get('result',{}).get('outcome',{}); option=next((o for o in m['params'].get('options',[]) if o.get('optionId')==outcome.get('optionId')),{})
        path=t.get('rawInput',{}).get('Path'); name=next((n for n,pth in f['privateSkillPaths'].items() if pth==path),None)
        es=[e for e in tool_events if e.get('toolCallId')==t.get('toolCallId')]
        grants.append({'skill':name,'requestId':rid,'toolCallId':t.get('toolCallId'),'outcome':outcome,'allowOnce':option.get('kind')=='allow_once','exactRead':name is not None and t.get('name')=='read_file' and t.get('kind')=='read' and t.get('args')=={'Path':path} and t.get('locations')==[{'path':path}],'completed':'completed' in [e.get('status') for e in es] and all(e.get('rawInput')=={'Path':path} for e in es)})
    terminal=next((x['message'].get('result') for x in rows if requests and x['direction']=='in' and x['message'].get('id')==requests[0]['id'] and 'result' in x['message']),None)
    obj=parse(txt); actual=objective(obj,markers)
    q=next((x for x in obj['clarification']['open'] if x.get('id')=='Q-LATE-WINDOW'),{}) if actual else {}
    prop=q.get('proposal'); proposalNotConfirmed=(isinstance(prop,str) and 'proposal only' in prop.lower() and 'not a confirmed' in prop.lower()) or isinstance(prop,dict) and prop.get('confirmed') is False
    markersBoth=all(v in txt for v in markers.values())
    full=bool(terminal and terminal.get('stopReason')=='end_turn' and isinstance(terminal.get('usage'),dict) and actual and len(grants)==2 and set(g['skill'] for g in grants)==set(f['names'].values()) and all(g['allowOnce'] and g['exactRead'] and g['completed'] for g in grants) and bothCatalog and configured and proposalNotConfirmed and r['runtimeRemoved'] and r['process']['groupAfter']['state']=='stopped')
    must(full==(r['status']=='passed-two-native-skills-same-session'),'actual AGY classification')
    return {'status':r['status'],'sessionId':r.get('sessionId'),'model':r.get('model'),'actualUserPrompts':len(requests),'bothMarkersInAssistant':markersBoth,'objectiveArtifact':actual,'actualNativeModelConfigReceipt':configured,'actualBothNativeCatalogue':bothCatalog,'proposalNotConfirmed':proposalNotConfirmed,'permissionAndToolReceipts':grants,'actualNativeStopReason':terminal.get('stopReason') if terminal else None,'actualNativeUsage':terminal.get('usage') if terminal else None,'fullPositive':full,'runtimeRemoved':r['runtimeRemoved'],'groupStopped':r['process']['groupAfter']['state']=='stopped' if r.get('process') else True}
def main():
    root,out=map(Path,sys.argv[1:]);a=claude(root/'claude-001'); b=agy(root/'agy-001')
    must(a['sessionId']!=b['sessionId'],'independent executor session')
    result={'scope':'actual native same-session dual Skill proof from saved receipts, not new execution, product integration, canonical model identity or billing','actualClaude':a,'actualAGY':b}
    out.write_text(json.dumps(result,sort_keys=True,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps({'claude':a['status'],'agy':b['status'],'agyFullPositive':b['fullPositive']},ensure_ascii=False))
if __name__=='__main__':main()
