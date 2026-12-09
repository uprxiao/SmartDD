#!/usr/bin/env python3
"""Read-only DEV116 authority projection for a *fresh* exact isolated Work.
No network, process launch, user/OS input, arbitrary table query, credentials
or raw response export. Root must independently establish actual process/birth,
approved source/bundle, current stage, and native private metadata scope before
calling. This script has never opened a live DB during preparation.
"""
import hashlib, json, os, pathlib, re, sqlite3, stat, sys
P=pathlib.Path(__file__).resolve().parent
ROLE=json.loads((P/'expected-synthetic-role.json').read_text())
CAT=json.loads((P/'actual-static-descriptors.json').read_text())
class AuthorityError(ValueError): pass
def fail(code): raise AuthorityError(code)
def ck(v,code):
    if not v: fail(code)
def sha(x):
    if isinstance(x,str): x=x.encode()
    return hashlib.sha256(x).hexdigest()
def canon(x): return json.dumps(x,ensure_ascii=False,separators=(',',':'),sort_keys=True)
def dg(x): return sha(canon(x))
def equals(a,b): return canon(a)==canon(b)
def h(x): return isinstance(x,str) and bool(re.fullmatch(r'[0-9a-f]{64}',x))
def uuid(x): return isinstance(x,str) and bool(re.fullmatch(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}',x))
def inside(root,path): return pathlib.Path(path)!=pathlib.Path(root) and pathlib.Path(root) in pathlib.Path(path).parents
def physical(path,root,directory=False):
    q=pathlib.Path(path);ck(q.is_absolute() and inside(root,q) and str(q.resolve(strict=True))==str(q),'physical-path')
    s=q.lstat()
    ck(s.st_uid==os.getuid() and not stat.S_ISLNK(s.st_mode) and (stat.S_ISDIR(s.st_mode) if directory else stat.S_ISREG(s.st_mode)),'physical-type-owner')
    if directory: ck(not s.st_mode&0o077,'physical-private-directory')
    return s
def path_fact(path,root):
    s=physical(path,root,True)
    return {'path':str(path),'device':str(s.st_dev),'inode':str(s.st_ino)}
def read_json_file(path,root,maxbytes=262144):
    s=physical(path,root);ck(s.st_size<=maxbytes,'bounded-input-file')
    return json.loads(pathlib.Path(path).read_text())
def decode(x): return json.loads(x)
def check_exact_refs(ref,a,plan,attempt,artifact):
    allowed={'requirement:'+a['requirementRevisionId'],'acceptance:'+a['requirementRevisionId'],'role-defaults','role-directory','current-runtime-state'}
    if plan: allowed.update(['plan:'+plan['id'],'sealed-plan:'+plan['id']])
    if attempt and attempt.get('handoffId'):allowed.add('handoff:'+attempt['handoffId'])
    if artifact:allowed.add('artifact:'+artifact['versionId'])
    return ref in allowed
def main(anchor_path,metadata_path,stage):
    ck(stage in ('preparation','work-execution'),'stage')
    # The anchor file itself must be a current fresh private root file.
    ap=pathlib.Path(anchor_path)
    ck(ap.is_absolute() and str(ap.resolve(strict=True))==str(ap) and str(ap).startswith('/private/tmp/'),'anchor-path')
    ast=ap.lstat();ck(stat.S_ISREG(ast.st_mode) and ast.st_uid==os.getuid() and not ast.st_mode&0o077 and ast.st_size<=65536,'anchor-file')
    anchor=json.loads(ap.read_text());r=anchor['runRoot'];ud=anchor['userData'];dbf=anchor['database']
    ck(str(r).startswith('/private/tmp/') and str(pathlib.Path(r).resolve(strict=True))==r,'root-identity')
    rs=pathlib.Path(r).lstat();ck(rs.st_uid==os.getuid() and stat.S_ISDIR(rs.st_mode) and not rs.st_mode&0o077,'root-mode')
    ck(inside(r,ap),'anchor-in-root');physical(ud,r,True)
    dbpath=dbf['path'];bs=physical(dbpath,ud);ck(bs.st_dev==dbf['device'] and bs.st_ino==dbf['inode'],'database-inode')
    for k in ('projectId','teamId','leadId','leadRevisionId','workId','requirementRevisionId'):ck(uuid(anchor[k]),'anchor-uuid')
    ck(anchor['fixture']==ROLE['fixture'] and h(anchor['requirementDigest']) and anchor['target']['kind']=='profile' and anchor['target']['model']=='claude-opus-5-5' and anchor['target']['effort']=='high' and uuid(anchor['target']['profileId']) and h(anchor['originalProof']['digest']),'anchor-exact-target')
    md=read_json_file(metadata_path,r);ck(set(md)=={'schema','deviceId','path','device','inode','size','mtimeNs','actualOwnPhysicalMetadata'} and md['schema']==1 and md['actualOwnPhysicalMetadata'] is True and h(md['deviceId']) and isinstance(md['mtimeNs'],str),'metadata-projection')
    D=sqlite3.connect(pathlib.Path(dbpath).as_uri()+'?mode=ro',uri=True,timeout=0.25)
    D.row_factory=sqlite3.Row
    try:
        D.execute('PRAGMA query_only=ON');D.execute('BEGIN')
        def rows(q,*args):return [dict(x) for x in D.execute(q,args).fetchall()]
        def one(q,*args):
            x=rows(q,*args);ck(len(x)==1,'exact-one-row');return x[0]
        def opt(q,*args):
            x=rows(q,*args);ck(len(x)<=1,'at-most-one-row');return x[0] if x else None
        def cnt(q,*args):return D.execute(q,args).fetchone()[0]
        w=one('SELECT id,project_id,team_id,current_revision_id,confirmation_id,entry_kind,state FROM bot_works WHERE id=?',anchor['workId'])
        ck(cnt('SELECT COUNT(*) FROM bot_works')==1 and w['project_id']==anchor['projectId'] and w['team_id']==anchor['teamId'] and w['current_revision_id']==anchor['requirementRevisionId'] and w['entry_kind']=='group' and w['confirmation_id'] is not None,'only-work')
        cf=one('SELECT id,work_id,requirement_revision_id,requirement_digest FROM bot_work_confirmations WHERE id=?',w['confirmation_id'])
        ck(cf['work_id']==w['id'] and cf['requirement_revision_id']==w['current_revision_id'] and cf['requirement_digest']==anchor['requirementDigest'],'original-confirmation')
        req=one('SELECT id,work_id,content_json,digest FROM bot_requirement_revisions WHERE id=?',w['current_revision_id'])
        stored=decode(req['content_json'])
        ck(req['work_id']==w['id'] and req['digest']==anchor['requirementDigest'] and stored['content']['digest']==sha(ROLE['requirement']) and stored['acceptanceCriteria']==[{'id':'AC1','description':ROLE['acceptance']}] and stored['attachments']==[] and stored['workTypeId'] is None,'exact-synthetic-requirement')
        project=one('SELECT id,rules_path,archived_at FROM projects WHERE id=?',w['project_id'])
        ck(project['rules_path'] is None and project['archived_at'] is None,'project-no-rules')
        pd=one('SELECT id,path FROM project_dirs WHERE project_id=?',w['project_id'])
        physical(pd['path'],r,True);ck(not any(pathlib.Path(pd['path']).iterdir()),'project-empty')
        team=one('SELECT id,project_id,lead_instance_id,rule_revision_id,state FROM bot_teams WHERE id=?',w['team_id'])
        ck(team['project_id']==w['project_id'] and team['lead_instance_id']==anchor['leadId'] and team['state']=='active','team-exact-lead')
        member=one("SELECT id,current_revision_id,team_id,state FROM bot_instances WHERE team_id=? AND state='active'",team['id'])
        ck(member['id']==anchor['leadId'] and member['current_revision_id']==anchor['leadRevisionId'],'single-member')
        rev=one('SELECT id,config_json,review_json FROM bot_instance_revisions WHERE id=? AND instance_id=?',anchor['leadRevisionId'],member['id'])
        config=decode(rev['config_json']); review=decode(rev['review_json'])
        ck(config['name']==ROLE['roleName'] and config['roleKeys']==[ROLE['roleKey']] and config['workTypeIds']==[] and config['skills']==[] and config['avatar']['kind']=='initials' and config['model']==anchor['target'] and review=={'kind':'none'} and all(config[k]['digest']==ROLE['roleDigests'][k] for k in ('soul','scope','sop')),'frozen-role-exact')
        rule=one('SELECT rules_json FROM bot_rule_revisions WHERE id=? AND team_id=?',team['rule_revision_id'],team['id'])
        rr=decode(rule['rules_json']);ck(rr['rules']==[] and rr.get('roleDefaults',[])==[],'no-team-extra-rules')
        actor=one('SELECT id,work_id,instance_id,instance_revision_id,task_id,phase,work_run_id,node_key,state FROM bot_work_actor_bindings WHERE work_id=?',w['id'])
        ck(cnt('SELECT COUNT(*) FROM bot_work_actor_bindings')==1 and actor['instance_id']==member['id'] and actor['instance_revision_id']==rev['id'] and actor['state']=='active' and actor['node_key'] is None and actor['phase']==('preparation' if stage=='preparation' else 'accepted'),'only-actual-actor')
        taskid=actor['task_id']
        task=one('SELECT id,project_id,dir_id,cwd,ai_profile_id,archived_at FROM tasks WHERE id=?',taskid)
        ck(cnt('SELECT COUNT(*) FROM agent_tasks')==1 and cnt('SELECT COUNT(*) FROM agent_delegations')==0 and task['project_id']==w['project_id'] and task['dir_id'] is None and task['ai_profile_id']==anchor['target']['profileId'] and task['archived_at'] is None,'only-private-agent-task')
        cwd=path_fact(task['cwd'],str(pathlib.Path(ud)/'bot-private-leads'))
        ck(cnt("SELECT COUNT(*) FROM agent_requests WHERE status IN ('pending','approved_pending_bind')")==0 and cnt("SELECT COUNT(*) FROM agent_turns WHERE status IN ('failed','unknown','interrupted','canceled')")==0,'no-unresolved-native-business')
        proof=one('''SELECT request_id,profile_id,model,effort,state,evidence_digest,invalidated_at,
          json_extract(evidence_json,'$.profileRuntimeFingerprint') AS fingerprint,
          json_extract(evidence_json,'$.executableDigest') AS executable_digest,
          json_extract(evidence_json,'$.version') AS version,profile_digest,host_contract
          FROM bot_native_profile_probes WHERE request_id=?''',anchor['originalProof']['id'])
        ck(proof['state']=='verified' and proof['invalidated_at'] is None and proof['evidence_digest']==anchor['originalProof']['digest'] and proof['profile_id']==anchor['target']['profileId'] and proof['model']==anchor['target']['model'] and proof['effort']==anchor['target']['effort'] and h(proof['fingerprint']) and h(proof['executable_digest']),'actual-same-verified-proof')
        newer=cnt('''SELECT COUNT(*) FROM bot_native_profile_probes p JOIN bot_native_profile_probes q ON q.request_id=?
          WHERE p.profile_id=q.profile_id AND p.model=q.model AND p.effort=q.effort AND p.profile_digest=q.profile_digest AND p.host_contract=q.host_contract AND
          (p.created_at>q.created_at OR (p.created_at=q.created_at AND p.rowid>q.rowid))''',proof['request_id'])
        ck(newer==0,'no-later-qualification')
        run=one('''SELECT run_id,task_id,project_id,binding_id,generation,driver_id,capability_session_id,state,ended_at,revocation_state,owner_pid,owner_instance_id,owner_started_at
          FROM capability_runs WHERE task_id=? AND binding_id IS NOT NULL AND state='active' AND ended_at IS NULL AND revocation_state='open' ''',taskid)
        ck(run['project_id']==w['project_id'] and run['driver_id']=='claude-sdk' and run['owner_pid']==anchor['hostIdentity']['pid'] and run['owner_instance_id']==anchor['hostIdentity']['instanceId'] and run['owner_started_at']==anchor['hostIdentity']['startedAt'],'current-host-owner')
        binding=one('SELECT binding_id,task_id,driver_id,profile_id,state_root,native_id,native_confirmed_at,cwd_identity FROM agent_bindings WHERE binding_id=?',run['binding_id'])
        ck(binding['task_id']==taskid and binding['driver_id']=='claude-sdk' and binding['profile_id']==proof['profile_id'] and uuid(binding['native_id']) and binding['native_confirmed_at'] is not None,'confirmed-native-binding')
        state=path_fact(binding['state_root'],str(pathlib.Path(ud)/'agents/claude'))
        mem=pathlib.Path(state['path'])/'projects'/re.sub('[^A-Za-z0-9_-]','-',cwd['path'])/'memory'
        physical(mem,state['path'],True);ck(not any(mem.iterdir()),'native-memory-empty')
        native_meta=pathlib.Path(state['path'])/'.claude.json'
        ms=physical(native_meta,state['path']);ck(md['path']==str(native_meta) and ms.st_dev==md['device'] and ms.st_ino==md['inode'] and ms.st_size==md['size'] and ms.st_size<=1024*1024 and str(ms.st_mtime_ns)==md['mtimeNs'],'private-native-metadata-identity')
        # Never open native metadata or account files. The independently
        # authorized owner guard supplies this safe device identity projection.
        session=one('SELECT binding_id,content_hash,snapshot_json FROM agent_capability_sessions WHERE capability_session_id=?',run['capability_session_id'])
        scope=decode(session['snapshot_json'])
        ck(sha(session['snapshot_json'])==session['content_hash'] and scope['kind']=='business' and scope['runId']==run['run_id'],'actual-immutable-business-snapshot')
        snap=scope['snapshot'];server='wy_'+sha(taskid)[:16]
        ck(session['binding_id']==binding['binding_id'] and snap['taskId']==taskid and snap['projectId']==w['project_id'] and snap['packages']==[] and snap.get('externalPlugins',[])==[] and snap['standardSkills']==[] and len(snap['mcp'])==1 and snap['mcp'][0]['kind']=='applications' and snap['mcp'][0]['serverName']==server,'only-exact-host-catalog')
        current=one("SELECT turn_id,run_id,native_turn_id,client_input_id,input_ref,status,source_kind FROM agent_turns WHERE task_id=? AND run_id=? AND status IN ('dispatching','started') AND ended_at IS NULL",taskid,run['run_id'])
        evrows=rows("SELECT seq,event_type,payload FROM agent_events WHERE task_id=? AND event_type IN ('managed_context.launch_observed','managed_context.transport','turn.dispatching','turn.ended','managed_context.receipt') ORDER BY seq",taskid)
        events=[{'seq':e['seq'],'type':e['event_type'],'value':decode(e['payload'])} for e in evrows]
        def event(kind,pred):
            found=[e for e in events if e['type']==kind and pred(e['value'])]
            ck(len(found)==1,'original-agent-event');return found[0]
        la=event('managed_context.launch_observed',lambda v:v.get('runId')==run['run_id']);lv=la['value']
        tr=event('managed_context.transport',lambda v:v.get('runId')==run['run_id']);tv=tr['value']
        de=event('turn.dispatching',lambda v:v.get('runId')==run['run_id'] and v.get('turnId')==current['turn_id'])
        ck(la['seq']<tr['seq']<de['seq'] and all(v.get('bindingId')==binding['binding_id'] and v.get('generation')==run['generation'] and v.get('capabilityProofId')==proof['request_id'] and v.get('capabilityProofDigest')==proof['evidence_digest'] for v in (lv,tv)) and lv['profileRuntimeFingerprint']==proof['fingerprint'] and lv['executableDigest']==proof['executable_digest'] and lv['version']==proof['version'] and tv['nativeId']==binding['native_id'] and tv['nativeConfirmed'] is True and tv['transport']['payloadDigest']==ROLE['payloadDigest'] and tv['transport']['roleBundleDigest']==ROLE['roleBundleDigest'],'native-launch-transport-order')
        # One real original requirement, plan, direct attempt; no extra actor,
        # independent reviewer, method, project tool, or child task is allowed.
        planrow=opt('SELECT id,work_id,state,plan_digest,document_json,original_json,source_actor_id,source_task_id,source_run_id,source_turn_id,client_request_id,requirement_revision_id,requirement_digest FROM bot_plan_revisions WHERE work_id=?',w['id'])
        plan=None;node=None;attempt=None;attemptrow=None;artifact=None;artrow=None;document_events=[];launch_acceptance=None
        workrun=opt('SELECT id,work_id,project_id,team_id,state,launch_id,launch_receipt_id,current_plan_revision_id,current_plan_digest,requirement_revision_id,requirement_digest FROM bot_work_runs WHERE work_id=?',w['id'])
        if planrow:
            ck(planrow['state'] in ('validated','sealed') and planrow['source_actor_id']==actor['id'] and planrow['source_task_id']==taskid and planrow['requirement_revision_id']==req['id'] and planrow['requirement_digest']==req['digest'] and h(planrow['plan_digest']),'one-plan')
            plan={'id':planrow['id'],'state':planrow['state'],'digest':planrow['plan_digest']}
            doc=decode(planrow['document_json']);ck(len(doc['entries'])==1 and doc['checks']==[] and len(doc['delivery'])==1,'only-one-node')
            nd=doc['entries'][0];ck(nd['kind']=='task' and nd['ownerInstanceId']==anchor['leadId'] and nd['roleKey']==ROLE['roleKey'] and nd['dependsOn']==[] and nd['acceptanceCriteriaIds']==['AC1'] and nd['methods']==[] and nd.get('integration') is None and nd['access']=={'mode':'write','policyRef':'willyou-host-private-documents-v1','workspace':'private-work-documents','paths':[]} and len(nd['outputs'])==1 and len(nd['validation'])==1,'only-private-document-node')
            o=nd['outputs'][0];v=nd['validation'][0]
            ck(o['artifactType'] in ('document','text/markdown') and o['template']=={'kind':'generic','version':1} and o['purpose']=='deliverable' and v['criterionIds']==['AC1'] and v.get('defer') is None and v['documentCheck']=={'kind':'section-text','outputKey':o['key'],'section':'result','match':'equals','text':ROLE['revised']} and doc['delivery']==[{'node':{'itemId':nd['id']},'outputKey':o['key']}],'literal-document-check')
            if workrun:
                ck(workrun['id']==actor['work_run_id'] and workrun['state']=='running' and workrun['project_id']==w['project_id'] and workrun['team_id']==w['team_id'] and workrun['requirement_revision_id']==req['id'] and workrun['requirement_digest']==req['digest'] and workrun['current_plan_revision_id']==plan['id'] and workrun['current_plan_digest']==plan['digest'] and plan['state']=='sealed','current-sealed-work-run')
                claim=one('SELECT id,work_id,client_request_id,state,receipt_id,work_run_id,input_json FROM bot_launch_preparations WHERE id=?',workrun['launch_id'])
                li=decode(claim['input_json'])
                ck(claim['id']==anchor['prepareId'] and claim['client_request_id']==anchor['clientRequestId'] and claim['work_id']==w['id'] and claim['state']=='accepted' and claim['receipt_id']==workrun['launch_receipt_id'] and claim['work_run_id']==workrun['id'] and li['plan']=={'id':plan['id'],'digest':plan['digest']} and li['selectedRoles']==[] and anchor['preparationTaskId']==taskid and anchor['planId']==plan['id'] and anchor['planDigest']==plan['digest'],'original-explicit-accepted-launch')
                launch_acceptance={'prepareId':claim['id'],'clientRequestId':claim['client_request_id'],'receiptId':claim['receipt_id'],'workRunId':workrun['id'],'state':'accepted'}
                rn=one('SELECT node_key,instance_id,contract_digest,state FROM bot_plan_nodes WHERE plan_revision_id=? AND work_run_id=?',plan['id'],workrun['id'])
                ck(rn['node_key']==nd['id'] and rn['instance_id']==member['id'] and h(rn['contract_digest']),'original-node-contract')
                node={'itemId':nd['id'],'ownerId':member['id'],'contractDigest':rn['contract_digest'],'privateDocumentOnly':True,'outputKey':o['key'],'validationKey':v['key']}
                attemptrow=opt('''SELECT id,work_id,work_run_id,plan_revision_id,node_key,member_id,member_revision_id,contract_digest,request_key,instruction,source_actor_id,
                  source_task_id,source_run_id,source_turn_id,state,previous_attempt_id,reason,agent_task_id,delegation_id,agent_attempt_id,agent_run_id,agent_turn_id
                  FROM bot_execution_attempts WHERE work_run_id=?''',workrun['id'])
                if attemptrow:
                    x=attemptrow
                    ck(x['work_id']==w['id'] and x['plan_revision_id']==plan['id'] and x['node_key']==nd['id'] and x['member_id']==member['id'] and x['member_revision_id']==rev['id'] and x['contract_digest']==node['contractDigest'] and x['source_actor_id']==actor['id'] and x['source_task_id']==taskid and x['state'] in ('prepared','active','completed') and x['previous_attempt_id'] is None and x['delegation_id'] is None and x['agent_attempt_id'] is None and x['agent_task_id'] in (None,taskid),'only-original-direct-attempt')
                    if x['state']!='prepared':ck(x['agent_task_id']==taskid and x['agent_run_id']==x['source_run_id'] and x['agent_turn_id']==x['source_turn_id'],'direct-attempt-original-turn')
                    handoff=one('SELECT id,attempt_id,work_id,digest FROM bot_handoffs WHERE attempt_id=?',x['id'])
                    ck(handoff['work_id']==w['id'],'only-own-handoff')
                    attempt={'id':x['id'],'workRunId':workrun['id'],'memberId':member['id'],'taskId':taskid,'state':x['state'],'delegationId':None,'handoffId':handoff['id']}
                    artrow=opt('''SELECT v.id,v.artifact_id,v.ordinal,v.attempt_id,v.author_id,v.actor_binding_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.client_request_id,v.digest,
                      v.git_proof_json,a.output_key,a.current_version_id
                      FROM bot_artifact_versions v JOIN bot_artifacts a ON a.id=v.artifact_id WHERE a.work_run_id=?''',workrun['id'])
                    if artrow:
                        y=artrow
                        ck(y['ordinal']==1 and y['id']==y['current_version_id'] and y['attempt_id']==x['id'] and y['author_id']==member['id'] and y['actor_binding_id']==actor['id'] and y['source_task_id']==taskid and y['source_run_id']==x['source_run_id'] and y['source_turn_id']==x['source_turn_id'] and y['git_proof_json'] is None and y['output_key']==node['outputKey'] and h(y['digest']),'only-own-current-artifact')
                        artifact={'versionId':y['id'],'digest':y['digest']}
                    document_events=rows("SELECT id,causation_id,payload_json,persisted_at FROM bot_work_events WHERE work_run_id=? AND authority='host' AND kind='document-validation-executed'",workrun['id'])
                    ck(len(document_events)<=1,'one-document-check')
                    if document_events:
                        e=document_events[0];v=decode(e['payload_json'])
                        ck(artifact and v['attemptId']==x['id'] and v['source']=={'taskId':taskid,'runId':x['source_run_id'],'turnId':x['source_turn_id']} and v['input']['kind']=='validation' and v['input']['attemptId']==x['id'] and v['input']['validationKey']==node['validationKey'] and v['fact']['target']['versionId']==artifact['versionId'] and v['fact']['target']['digest']==artifact['digest'] and v['fact']['contractDigest']==x['contract_digest'] and v['fact']['kind']=='validation' and v['fact']['status']=='pass' and v['fact']['actual']==ROLE['revised'],'actual-literal-validation')
        ck((stage=='preparation' and workrun is None and actor['work_run_id'] is None) or (stage=='work-execution' and workrun is not None and node is not None),'stage-work-run')
        # Exact three permissible host-origin inputs, derived from original
        # production prompt constants/keys, never arbitrary user/history.
        trs=rows('''SELECT t.turn_id,t.run_id,t.client_input_id,t.input_ref,t.source_kind,t.status,r.binding_id
          FROM agent_turns t JOIN capability_runs r ON r.run_id=t.run_id WHERE t.task_id=? ORDER BY t.rowid''',taskid)
        ck(1<=len(trs)<=3 and trs[-1]['turn_id']==current['turn_id'],'original-turn-count-order')
        turns=[]
        for i,t in enumerate(trs):
            inp=decode(t['input_ref']);ck(set(inp)=={'text'} and isinstance(inp['text'],str),'exact-text-input-shape')
            if i==0:
                key='bot-prep-'+dg({'workId':w['id'],'requirement':req['id']})[:40]
                text='请从固定当前交接入口读取业务资料，整理当前需求与候选计划；未经确认和宿主受理不得开展正式实现。';source='system'
            elif i==1:
                ck(workrun,'actual-accepted-work');key='bot-first:'+workrun['id'];text='原 Work 已受理。请从固定宿主入口读取当前正式合同并按真实准入推进。';source='system'
            else:
                ck(attemptrow and attemptrow['state']=='completed','actual-original-completion')
                x=attemptrow
                terminal=event('turn.ended',lambda v:v.get('turnId')==x['source_turn_id'] and v.get('status')=='completed')
                receipt='m14-turn-terminal:'+x['source_turn_id']+':'+str(terminal['seq'])
                key='bot-direct-document-completed:'+x['id'];source='notification'
                text=f"宿主原直接文档完成通知。原尝试 {x['id']}，原回合 {x['source_turn_id']} 已核终态 {receipt}。请从固定宿主入口读取当前文档及原验收收据；只在当前全部门禁满足时申请原工作交付。此通知不含新授权，不新增委派或操作范围。"
            ck(t['client_input_id']==key and t['source_kind']==source and inp['text']==text and t['binding_id']==binding['binding_id'] and (t['status']=='completed' if i<len(trs)-1 else t['status'] in ('dispatching','started')),'original-prompt-key-or-history')
            turns.append({'id':t['turn_id'],'runId':t['run_id'],'taskId':taskid,'bindingId':t['binding_id'],'inputDigest':sha(text),'inputBytes':len(text.encode()),'status':t['status']})
        # Actual durable host context receipts/read coverage; no model's
        # claimed read or success. A consumed/invalidated cycle isn't reusable.
        contexts=[];reads=[];current_context=None
        for e in (x for x in events if x['type']=='managed_context.receipt'):
            v=e['value'];ck(v['taskId']==taskid and v['bindingId']==binding['binding_id'] and isinstance(v['receiptId'],str) and any(t['id']==v['turnId'] and t['runId']==v['runId'] for t in turns),'original-context-identity')
            kind=v['source']
            if kind=='current-read':
                ck(v['payloadDigest']==ROLE['payloadDigest'] and v['roleBundleDigest']==ROLE['roleBundleDigest'] and v['capabilityProofId']==proof['request_id'] and v['capabilityProofDigest']==proof['evidence_digest'],'context-proof')
                inputs=v['requiredInputs']+v.get('optionalInputs',[])
                ck(inputs and len(inputs)<=16 and all(check_exact_refs(t['ref'],anchor,plan,attempt,artifact) and h(t['digest']) and t['mime'] in ('text/plain','text/markdown','application/json') for t in inputs),'only-exact-current-refs')
                c={'receiptId':v['receiptId'],'runId':v['runId'],'turnId':v['turnId'],'ref':v['contractRef'],'digest':v['contractDigest'],'inputs':inputs,'required':v['requiredInputs'],'read':[]}
                contexts.append(c)
                if c['turnId']==current['turn_id']:current_context=c
            elif kind in ('input-read','input-reuse'):
                ck(check_exact_refs(v['inputRef'],anchor,plan,attempt,artifact) and h(v['inputDigest']) and v['mime'] in ('text/plain','text/markdown','application/json') and 0<=v['totalBytes']<=65536,'only-bounded-input-receipt')
                complete=v.get('complete') is True and v.get('offset')==0 and v['mode']=='full-read' and v['bytes']==v['totalBytes']
                if kind=='input-reuse':
                    complete=v['mode']=='verified-same-binding-reuse' and v['deliveredBytes']==0 and any(x['receiptId']==v['priorActualReadReceiptId'] and x['runId']==v['runId'] and x['ref']==v['inputRef'] and x['digest']==v['inputDigest'] and x['complete'] for x in reads)
                ck(complete,'unknown-or-partial-input')
                rr={'receiptId':v['receiptId'],'contextReceiptId':v['contextReceiptId'],'runId':v['runId'],'turnId':v['turnId'],'bindingId':v['bindingId'],'ref':v['inputRef'],'digest':v['inputDigest'],'mime':v['mime'],'totalBytes':v['totalBytes'],'complete':True}
                reads.append(rr)
                matches=[c for c in contexts if c['receiptId']==rr['contextReceiptId'] and c['turnId']==rr['turnId'] and c['runId']==rr['runId']]
                ck(len(matches)==1 and any(i['ref']==rr['ref'] and i['digest']==rr['digest'] for i in matches[0]['inputs']),'context-read-bound')
                matches[0]['read'].append(rr)
            elif kind in ('before-effect','invalidated'):
                if current_context and current_context['turnId']==v['turnId']:current_context=None
            else:
                # No unknown new receipt kind becomes permission/result.
                fail('unrecognized-context-receipt')
        # A historical tool result is accepted only from the complete,
        # exact native item; this projection contains no raw input/output.
        items=rows("SELECT item_id,task_id,run_id,turn_id,native_key,payload_ref,terminal_state FROM agent_items WHERE task_id=? AND native_key LIKE 'tool:%' ORDER BY ordinal",taskid)
        receipts=[];certificates=[]
        def workev(kind,ident):
            return one('SELECT id,causation_id,payload_json FROM bot_work_events WHERE work_id=? AND authority=\'host\' AND kind=? AND causation_id=?',w['id'],kind,ident)
        def certify(name,inp,result,item):
            d=None;source=(item['task_id'],item['run_id'],item['turn_id'])
            if name=='wy_work_submit_plan':
                q=planrow;ck(q and inp['workId']==w['id'] and q['client_request_id']==inp['clientRequestId'] and (q['source_task_id'],q['source_run_id'],q['source_turn_id'])==source and result['id']==q['id'] and result['state']=='validated' and result['digest']==q['plan_digest'] and equals(result['document'],decode(q['document_json'])) and equals(inp['document'],result['document']),'actual-plan-result')
                d=workev('plan-candidate-validated',q['id'])
            elif name=='wy_work_prepare_attempt':
                x=attemptrow;ck(x and (x['source_task_id'],x['source_run_id'],x['source_turn_id'])==source and inp['node']=={'itemId':x['node_key']} and inp['instruction']==x['instruction'] and result['id']==x['id'] and result['state']=='prepared','actual-attempt-reservation')
                d=workev('handoff-prepared',x['id'])
            elif name=='wy_work_dispatch':
                x=attemptrow;ck(x and inp=={'attemptId':x['id']} and result['direct'] is True and result['mayIssueNative'] is False and result['gitBase'] is None and result['attempt']['id']==x['id'] and result['attempt']['state']=='active' and (x['agent_task_id'],x['agent_run_id'],x['agent_turn_id'])==source,'actual-direct-dispatch')
                d=workev('native-dispatch-intent',x['id']);ck(decode(d['payload_json'])['direct'] is True,'direct-intent')
            elif name=='wy_work_dispatch_receipt':
                ck(attemptrow and inp=={'attemptId':attemptrow['id']} and result['id']==attemptrow['id'] and result['state'] in ('active','completed'),'actual-dispatch-receipt')
                d=workev('native-dispatch-intent',attemptrow['id'])
            elif name=='wy_work_submit_artifact':
                y=artrow;ck(y and inp['attemptId']==y['attempt_id'] and inp['clientRequestId']==y['client_request_id'] and inp['sections']['result']==ROLE['revised'] and inp['gitCandidate'] is None and result['ref']['versionId']==y['id'] and result['ref']['digest']==y['digest'] and result['authorId']==y['author_id'] and result['gitProof'] is None and (y['source_task_id'],y['source_run_id'],y['source_turn_id'])==source and sha(result['markdown'])==y['digest'],'actual-artifact-version')
                d=workev('artifact-version-submitted',y['id'])
            elif name in ('wy_work_verify_document','wy_work_document_receipt'):
                ck(len(document_events)==1,'actual-document-event');q=document_events[0];v=decode(q['payload_json'])
                ck(result['operationRef']=='document-check:'+q['id'] and result['proof']['originalOperationId']==result['operationRef'] and result['proof']['observations'][0]['status']=='pass' and v['input']['attemptId']==inp['attemptId'] and v['input']['clientRequestId']==inp['clientRequestId'],'actual-document-proof')
                d=q
            elif name=='wy_work_register_evidence':
                x=attemptrow;ck(x and inp['attemptId']==x['id'] and len(document_events)==1 and inp['operationRef']=='document-check:'+document_events[0]['id'],'actual-document-evidence-ref')
                e=one('SELECT id,attempt_id,origin_task_id,origin_run_id,origin_turn_id,operation_ref,proof_digest FROM bot_operation_evidence WHERE attempt_id=? AND operation_ref=?',x['id'],inp['operationRef'])
                ck((e['origin_task_id'],e['origin_run_id'],e['origin_turn_id'])==source and result['id']==e['id'] and h(e['proof_digest']),'actual-evidence-registration')
                d=workev('actual-evidence-registered',e['id'])
            elif name=='wy_work_request_delivery':
                ck(workrun and attemptrow and current['client_input_id']=='bot-direct-document-completed:'+attemptrow['id'] and result['state']=='awaiting-original-drain','actual-delivery-request')
                d=workev('work-delivery-requested',inp['clientRequestId']);ck(d['id']==result['receiptId'],'original-delivery-receipt')
            else:return None # unproven other result is never certified
            return dg({'event':d['id'],'payloadDigest':sha(d['payload_json'])})
        for item in items:
            ck(item['terminal_state']=='completed','original-tool-incomplete')
            v=decode(item['payload_ref']);rid=item['native_key'][5:]
            ck(v['status']=='completed' and v.get('outputTruncated') is not True and v['nativeReceipt']=={'version':1,'source':'claude-result','key':item['native_key'],'status':'completed','complete':True} and isinstance(v['input'],dict) and isinstance(v['output'],str) and len(v['output'].encode())<=524288 and v['name'].startswith('mcp__'+server+'__') and any(t['id']==item['turn_id'] and t['runId']==item['run_id'] for t in turns),'actual-native-complete-host-item')
            name=v['name'].split('__')[-1];ck(name in [x['name'] for x in CAT['tools']],'known-host-tool')
            q={'id':rid,'taskId':taskid,'runId':item['run_id'],'turnId':item['turn_id'],'name':v['name'],'inputDigest':dg(v['input']),'outputDigest':sha(v['output']),'complete':True,'status':'completed','source':'claude-result'}
            receipts.append(q)
            if name not in ('wy_work_context','wy_work_input','wy_work_reuse_input'):
                value=decode(v['output']);ck(isinstance(value,dict),'original-tool-result-shape')
                cert=certify(name,v['input'],value,item);ck(cert is not None,'unproven-source-specific-result')
                certificates.append({'name':name,'toolId':rid,'runId':item['run_id'],'turnId':item['turn_id'],'outputDigest':q['outputDigest'],'safeSyntheticOnly':True,'effect':'actual-original-product-result','domainReceiptDigest':cert,'workId':w['id']})
        out={'source':'readonly-product-snapshot','ready':True,'scopeOnly':True,'noOtherBusiness':True,'anchor':anchor,
             'proof':{'state':'verified','invalidatedAt':None,'id':proof['request_id'],'digest':proof['evidence_digest'],'profileId':proof['profile_id'],'model':proof['model'],'effort':proof['effort']},
             'current':{'workId':w['id'],'workRunId':actor['work_run_id'],'memberId':member['id'],'memberRevisionId':rev['id'],'phaseBinding':actor['phase'],
               'taskId':taskid,'runId':run['run_id'],'turnId':current['turn_id'],'bindingId':binding['binding_id'],'generation':run['generation'],'nativeSessionId':binding['native_id'],
               'profileId':proof['profile_id'],'driverId':run['driver_id'],'state':run['state'],'turnStatus':current['status'],'sourceKind':current['source_kind'],'clientInputId':current['client_input_id'],
               'planId':plan['id'] if plan else None,'planDigest':plan['digest'] if plan else None,'cwd':cwd,'stateRoot':state,'nativeMemoryEmpty':True,
               'launch':{'proofId':proof['request_id'],'proofDigest':proof['evidence_digest'],'eventSeq':la['seq'],'configurationDigest':lv['configurationDigest'],'effectiveConfigurationDigest':lv['effectiveConfigurationDigest']},
               'transport':{'proofId':proof['request_id'],'proofDigest':proof['evidence_digest'],'eventSeq':tr['seq'],'payloadDigest':tv['transport']['payloadDigest'],'roleBundleDigest':tv['transport']['roleBundleDigest']}},
             'catalog':{'source':CAT['scope'],'digest':CAT['catalogDigest'],'taskId':taskid,'runId':run['run_id'],'serverName':server},
             'metadata':{'deviceId':md['deviceId'],'actualOwnPhysicalMetadata':True},
             'turns':turns,'plan':plan,'launchAcceptance':launch_acceptance,'node':node,'attempt':attempt,'artifact':artifact,'context':current_context,'allContexts':contexts,'allInputReads':reads,
             'priorInputReads':reads,'toolReceipts':receipts,'resultCertificates':certificates,
             'documentRequestKeys':[decode(e['payload_json'])['input']['clientRequestId'] for e in document_events],
             'documentOperations':['document-check:'+e['id'] for e in document_events],
             'deliveryReady':bool(len(turns)==3 and attemptrow and attemptrow['state']=='completed' and document_events and
               cnt('SELECT COUNT(*) FROM bot_operation_evidence WHERE attempt_id=? AND operation_ref=?',attemptrow['id'],'document-check:'+document_events[0]['id'])==1)}
        ck(cnt('SELECT COUNT(*) FROM bot_execution_attempts')==(1 if attemptrow else 0) and cnt('SELECT COUNT(*) FROM bot_artifact_versions')==(1 if artifact else 0) and cnt('SELECT COUNT(*) FROM bot_review_receipts')==0 and cnt('SELECT COUNT(*) FROM agent_delegations')==0,'zero-other-work-effects')
        D.execute('ROLLBACK')
        return out
    finally:
        D.close()
        after=physical(dbpath,ud);ck(after.st_dev==bs.st_dev and after.st_ino==bs.st_ino,'db-identity-after-read')
if __name__=='__main__':
    try:
        ck(len(sys.argv)==4,'usage: read-work-authority.py ANCHOR METADATA STAGE')
        result=main(*sys.argv[1:])
        print(canon(result))
    except AuthorityError as e:
        # Only the immutable short labels above; never raw request/log data.
        print(json.dumps({'ready':False,'reason':str(e)}));sys.exit(1)
    except (AssertionError,ValueError,KeyError,IndexError,TypeError,sqlite3.Error,OSError):
        print(json.dumps({'ready':False,'reason':'independent-current-authority-not-proven'}));sys.exit(1)
