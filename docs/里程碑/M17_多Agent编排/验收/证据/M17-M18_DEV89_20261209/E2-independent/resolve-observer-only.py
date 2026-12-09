#!/usr/bin/env python3
"""A051 E2 exact two independent observer omissions; no business action."""
import contextlib,hashlib,json,pathlib,sqlite3,subprocess
A=pathlib.Path(__file__).resolve().parent;D=pathlib.Path('/private/tmp/willyou-a051-dev87-E.H1z4RZ');db=D/'userData/smartdd.db';r=A/'failed-E2-independent-readonly.json'
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();assert h(r)=='41067b7c378d7b632434eee3c0cca3834dd79f6300c8932321e43d28eaaba314'
x=json.loads(r.read_text());assert x['classification'].startswith('A051 E2') and {k for k,v in x['checks'].items() if not v}=={'scope:agent_resource_refs','exactHolderAfterAbsent'}
assert not any(db.with_name(db.name+s).exists() for s in ('-wal','-shm','-journal')) and h(db)==x['dbAfter']['sha256']==x['dbBefore']['sha256'];mtime=db.stat().st_mtime_ns
def cmd(args):
 p=subprocess.run(args,capture_output=True,text=True,timeout=8);return {'code':p.returncode,'stdout':p.stdout,'stderr':p.stderr}
empty={'code':1,'stdout':'','stderr':''};hold=lambda:cmd(['/usr/sbin/lsof','-nP','-t','--',str(db)])
pre=hold();assert pre==empty
oldObserverPid=int(x['holderAfter']['stdout'].strip());assert oldObserverPid==37018
assert cmd(['/bin/ps','-p',str(oldObserverPid),'-o','pid='])==empty
bindings={p['originalRun']['run_id']:p['originalNativeSession']['binding_id'] for p in x['closedOriginals']}
lease={rid:{v['resource_id']:(v['content_hash'],v['generation']) for v in x['leaseRelations'] if v['owner_id']==rid} for rid in bindings}
with contextlib.closing(sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True))as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON')
 rows=[dict(p)for p in c.execute('SELECT ref.owner_kind,ref.owner_id,ref.resource_kind,ref.resource_id,ref.hold_reason,res.kind,res.content_hash,res.generation FROM agent_resource_refs ref JOIN capability_resources res ON ref.resource_id=res.resource_id ORDER BY ref.owner_kind,ref.owner_id,ref.resource_id')]
 assert len(rows)==c.execute('SELECT count(*) FROM agent_resource_refs').fetchone()[0]==16
 expected={(kind,owner,resource):(digest,generation) for rid,bid in bindings.items() for kind,owner in (('run',rid),('binding',bid)) for resource,(digest,generation) in lease[rid].items()}
 actual={}
 for v in rows:
  k=(v['owner_kind'],v['owner_id'],v['resource_id']);p=json.loads(v['hold_reason']);assert k in expected and v['kind']==v['resource_kind'] and (p['contentHash'],p['generation'])==expected[k]==(v['content_hash'],v['generation']);actual[k]=expected[k]
 assert actual==expected
post=hold();assert post==empty and h(db)==x['dbBefore']['sha256'] and db.stat().st_mtime_ns==mtime and not any(db.with_name(db.name+s).exists() for s in ('-wal','-shm','-journal'))
q=A/'failed-E2-independent-observer-supplement.json';assert not q.exists();out={'classification':'Independent E2 observer-only resolution; original actual E2 remains failed and not reissued','originalAuditSHA256':h(r),'originalTwoObserverChecksRetained':{k:v for k,v in x['checks'].items() if not v},'reason':'agent_resource_refs stores owner_kind run/binding, not task_id; initial Python observer kept its read-only connection open during its lsof. Exact no holder before/after explicitly closed read-only supplement. Original PID absent; no process action.','exactOriginalRefs':rows,'exact16OwnRefsMatch8LeaseRows':True,'priorObservedPIDAbsent':oldObserverPid,'holderBefore':pre,'holderAfter':post,'databaseSHAUnchanged':h(db),'allIndependentPreservationAssertionsSatisfiedByCombinedEvidence':True,'actualE2StillFailed':True};q.write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n');print(str(q),h(q))
