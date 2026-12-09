#!/usr/bin/env python3
"""Exact owned, current ordinary request readiness only. Never issues input."""
import json,sqlite3,pathlib,sys,re,contextlib
r=pathlib.Path('/private/tmp/willyou-b064-dev99-E.xfbn0I');assert r.resolve()==r
seed=json.loads((r/'evidence/actual-seed.json').read_text());task,run,side=sys.argv[1:];assert all(re.fullmatch(r'[a-f0-9-]{36}',v) for v in (task,run)) and side in ('S','R');d=r/'userData/smartdd.db';assert d.resolve()==d and seed['root']==str(r)
with contextlib.closing(sqlite3.connect(d.as_uri()+'?mode=ro',uri=True,timeout=5)) as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON'); q=lambda s,v=():[dict(x) for x in c.execute(s,v)]
 ts=q('SELECT id,project_id,dir_id,cwd FROM tasks WHERE id=?',(task,));assert len(ts)==1 and ts[0]['project_id']==seed['ordinary']['projectId'] and ts[0]['dir_id']==seed['ordinary']['directoryId'] and ts[0]['cwd']==seed['ordinary']['path']
 a=q('SELECT task_id,parent_task_id,selection_json FROM agent_tasks WHERE task_id=?',(task,));assert len(a)==1 and a[0]['parent_task_id'] is None and json.loads(a[0]['selection_json'])['profileId']==seed['profile']['id'];assert not q('SELECT id FROM bot_work_actor_bindings WHERE task_id=?',(task,)) and not q('SELECT request_id FROM agent_requests WHERE task_id=?',(task,))
 rr=q('SELECT run_id,task_id,state,binding_id,generation,driver_id,ended_at FROM capability_runs WHERE task_id=?',(task,));assert len(rr)<=1
 turns=q('SELECT turn_id,task_id,run_id,client_input_id,status,native_turn_id,started_at FROM agent_turns WHERE task_id=?',(task,));assert len(turns)==1; t=turns[0];assert t['status'] in ('accepted','dispatching','started') and t['run_id'] in (None,run)
 if not rr:result={'ready':False,'pending':'current-run-row-not-yet-visible','taskId':task,'runId':run}
 else:
  x=rr[0];assert x['run_id']==run and x['driver_id']=='codex-app-server' and x['ended_at'] is None;assert x['state'] in ('preparing','prepared','active')
  b=q('SELECT binding_id,task_id,native_id,native_confirmed_at FROM agent_bindings WHERE binding_id=? AND task_id=?',(x['binding_id'],task));assert len(b)==1
  ev=q("SELECT seq FROM agent_events WHERE task_id=? AND event_type='run.session_ready' AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.bindingId')=?",(task,run,x['binding_id']));assert len(ev)<=1
  dc=q("SELECT seq,event_type,payload FROM agent_events WHERE task_id=? AND event_type IN ('skill.native_discovery','skill.native_discovery_checked') ORDER BY seq",(task,));assert len(dc)<=2 and (side=='S' or not dc)
  ready=x['state']=='active' and bool(b[0]['native_confirmed_at'] and b[0]['native_id']) and len(ev)==1 and t['status']=='started' and bool(t['native_turn_id'] and t['started_at']) and (side=='R' or len(dc)==2)
  if ready:result={'ready':True,'taskId':task,'runId':run,'turnId':t['turn_id'],'clientInputId':t['client_input_id'],'bindingId':x['binding_id'],'nativeId':b[0]['native_id'],'generation':x['generation'],'sessionReadySeq':ev[0]['seq']}
  else:result={'ready':False,'pending':'original-native-ready-and-started-receipt-not-yet-visible','taskId':task,'runId':run}
 print(json.dumps(result,ensure_ascii=False))
