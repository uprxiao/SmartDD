from pathlib import Path
import sys,json,hashlib,sqlite3,os,subprocess
from contextlib import closing
r=Path(sys.argv[1]); out={}
files=['DEV109-keychain-ready-root.txt','DEV109-keychain-ready-v2-root.txt','DEV109-actual-auth-root.txt']
tables=['ai_providers','ai_run_configs','app_secrets','projects','bot_templates','bot_team_templates','bot_teams','bot_instances','bot_works','bot_work_runs','bot_execution_attempts','bot_native_profile_probes','bot_admissions','bot_memories','tasks','agent_tasks','agent_turns','capability_runs','bot_budget_operations']
def fp(p):
 s=p.stat(); return {'ino':s.st_ino,'dev':s.st_dev,'bytes':s.st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
for name in files:
 t=Path((r/name).read_text().strip())
 assert t.parent==Path('/private/tmp') and (t.name.startswith('willyou-dev109-keychain-ready.') or t.name.startswith('willyou-dev109-draft-e.')) and t.resolve()==t
 result=json.loads((t/'actual/result.json').read_text())
 pid=result['exit']['pid']; assert result['exit']['normal']['code']==0 and result['exit']['pidAfter'] is None
 p=t/'userData/smartdd.db'; assert p.resolve()==p and p.is_file()
 assert not Path(str(p)+'-wal').exists() and not Path(str(p)+'-shm').exists()
 before=fp(p)
 with closing(sqlite3.connect(p.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
  integ=db.execute('PRAGMA quick_check').fetchall(); fk=db.execute('PRAGMA foreign_key_check').fetchall()
  cs={table:db.execute('SELECT count(*) FROM '+table).fetchone()[0] for table in tables}
  states=db.execute('SELECT state,count(*) FROM bot_works GROUP BY state').fetchall()
  leases=db.execute('SELECT state,count(*) FROM capability_resource_leases GROUP BY state').fetchall()
  ops=db.execute('SELECT state,count(*) FROM capability_resource_operations GROUP BY state').fetchall()
 assert integ==[('ok',)] and len(fk)==0 and fp(p)==before,(name,'integrity')
 for k in ['app_secrets','ai_run_configs','bot_work_runs','bot_execution_attempts','bot_native_profile_probes','bot_admissions','tasks','agent_tasks','agent_turns','bot_budget_operations']: assert cs[k]==0,(name,k)
 assert cs['bot_templates']==6 and cs['bot_team_templates']==1
 assert subprocess.run(['/bin/ps','-p',str(pid),'-o','pid='],capture_output=True,text=True).stdout.strip()== '',(name,'PID')
 dbHold=subprocess.run(['/usr/sbin/lsof','-nP',str(p)],capture_output=True,text=True); assert dbHold.stdout.strip()=='',(name,'db-holder')
 record={'root':str(t),'pid':pid,'verifiedExited':True,'noDBHolder':True,'singleFile':before,'integrity':integ,'foreignKeyViolationCount':0,'counts':cs,'workStates':states,'leaseStates':leases,'operationStates':ops}
 if 'actual-auth' in name:
  relay=json.loads((t/'relay-ready.json').read_text()); receipt=json.loads((t/'relay-receipt.json').read_text())
  assert receipt['listenerClosed'] and receipt['outboundCount']==0
  assert subprocess.run(['/bin/ps','-p',str(relay['pid']),'-o','pid='],capture_output=True,text=True).stdout.strip()=='',(name,'relay-PID')
  port=int(relay['endpoint'].split(':')[-1]); l=subprocess.run(['/usr/sbin/lsof','-nP','-iTCP:'+str(port),'-sTCP:LISTEN'],capture_output=True,text=True); assert l.stdout.strip()=='',(name,'relay-port')
  assert cs['ai_providers']==0 and cs['projects']==2 and cs['bot_teams']==1 and cs['bot_instances']==3 and cs['bot_works']==1 and states==[('cancelled',1)] and cs['bot_memories']==2,(name,'actual-counts',cs,states)
  record['relay']={'pid':relay['pid'],'exited':True,'noListener':True,'externalIssued':0,'listenerClosed':True}
 else:
  assert cs['ai_providers']==1
 out[name]=record
p=r/'DEV109-closed-independent-auth-and-readiness-audit.json';p.write_text(json.dumps({'schema':1,'readOnlyClosedNewRootsOnly':True,'noCredentialContents':True,'audit':out},ensure_ascii=False,indent=2)+'\n');print(p)
print([(name,res['counts']['ai_providers'],res['counts']['app_secrets'],res['pid'],res.get('relay')) for name,res in out.items()])
