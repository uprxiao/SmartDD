from pathlib import Path
import ast,json,copy,re,time,uuid,hashlib
p=Path('/private/tmp/willyou-b022-b024-dev87.SxdrM7')
seed=json.loads((p/'evidence/actual-result.json').read_text()); rawSeed=seed['rawBusiness']
source=(p/'driver/audit-b022-b024.py').read_text(); node=next(x for x in ast.parse(source).body if isinstance(x,ast.FunctionDef) and x.name=='validate_mutations')
checks=[]
def execute(phase,raw,clock):
 scope={'seed':seed,'rawSeed':rawSeed,'rawBusiness':raw,'clock':clock,'copy':copy,'re':re,'json':json,'time':time}
 exec(compile(ast.Module(body=[node],type_ignores=[]),'exact-private-audit-function','exec'),scope)
 return scope['validate_mutations'](phase)
def expected(phase):
 raw=copy.deepcopy({k:rawSeed[k] for k in ('bot_works','bot_work_confirmations','bot_work_events')})
 oldTime=raw['bot_work_events'][-1]['persisted_at']; t=oldTime+1
 ev=lambda w,k,c,payload,t:{'seq':raw['bot_work_events'][-1]['seq']+1,'id':str(uuid.uuid4()),'work_id':w,'work_run_id':None,'kind':k,'authority':'local-user','causation_id':c,'payload_json':json.dumps(payload,ensure_ascii=False,separators=(',',':')),'persisted_at':t}
 if phase in ('B022-confirmed','both'):
  w=seed['B022']['work']['id'];rev=seed['B022']['current'];cid=str(uuid.uuid4())
  raw['bot_work_confirmations'].append({'id':cid,'work_id':w,'requirement_revision_id':rev['id'],'requirement_digest':rev['digest'],'actor_ref':'local-user','confirmed_at':t})
  r=next(x for x in raw['bot_works'] if x['id']==w);r['state']='confirmed';r['confirmation_id']=cid
  raw['bot_work_events'].append(ev(w,'requirement-confirmed',cid,{'revisionId':rev['id'],'digest':rev['digest']},t));t+=1
 if phase in ('B024-cancelled','both'):
  w=seed['B024']['work']['id'];rid=seed['B024']['work']['requirement']['id'];r=next(x for x in raw['bot_works'] if x['id']==w);r['state']='cancelled'
  raw['bot_work_events'].append(ev(w,'draft-cancelled',rid,{'revisionId':rid},t));t+=1
 return raw,[{'id':1,'effective_time':t+10}]
for phase in ('baseline','B022-confirmed','B024-cancelled','both'):
 raw,clock=expected(phase);result=execute(phase,raw,clock);assert result['phase']==phase;checks.append({'name':'exact-'+phase,'passed':True})
def reject(name,phase,mutate):
 raw,clock=expected(phase);mutate(raw)
 try:execute(phase,raw,clock)
 except AssertionError:checks.append({'name':name,'passed':True})
 else:raise RuntimeError(name)
reject('reject-old-V1-confirmation','B022-confirmed',lambda x:x['bot_work_confirmations'][0].update(requirement_revision_id=seed['B022']['old']['id']))
reject('reject-nonlocal-user-confirmation','B022-confirmed',lambda x:x['bot_work_confirmations'][0].update(actor_ref='agent'))
reject('reject-foreign-P2-state-change','both',lambda x:next(r for r in x['bot_works'] if r['id']==seed['control']['work']['id']).update(state='draft'))
reject('reject-unknown-cancelled-event-lineage','B024-cancelled',lambda x:x['bot_work_events'][-1].update(causation_id=str(uuid.uuid4())))
reject('reject-created-work-run-on-cancellation','B024-cancelled',lambda x:x['bot_work_events'][-1].update(work_run_id=str(uuid.uuid4())))
reject('reject-rewrite-existing-history','both',lambda x:x['bot_work_events'][0].update(payload_json='{}'))
reject('reject-extra-repeated-event','both',lambda x:x['bot_work_events'].append(copy.deepcopy(x['bot_work_events'][-1])))
result={'passed':True,'count':len(checks),'checks':checks,'scope':'Pure exact function from read-only guard; memory-only hypothetical rows, no database/App or user/native actions.'}
(p/'driver/pure-guard-preflight.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(len(checks))
