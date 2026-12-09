from pathlib import Path
import json,hashlib,shutil,sys,subprocess,datetime,os
T=Path(__file__).resolve().parent; R=Path('/private/tmp/willyou-bot-development.g3HVpS'); repo=Path(sys.argv[1]).resolve(); target=repo/'docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV115_20261209'
A=Path('/private/tmp/wy115-qualification-a.Pz8BUm/archive'); B=Path('/private/tmp/willyou-dev115-a005-host-helper.3sxufV'); C=A.parent/'conditional-contract-review'; sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert target.parent.is_dir() and not target.exists();target.mkdir()
def copy(p,d):
 p=Path(p); d=target/d; assert p.is_file() and not p.is_symlink() and '..' not in d.relative_to(target).parts and not d.exists(),(p,d);d.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,d);assert sha(p)==sha(d)
def whitelist(root,source,entries,base):
 for e in entries:
  p=root/e['path']; assert p.resolve().is_relative_to(root.resolve()) and p.stat().st_size==e['bytes'] and sha(p)==e['sha256'],str(p)
  dst=Path(base)/(e['path']+'.txt' if base=='qualification-fixture' and e['path'].endswith('.log') else e['path']);copy(p,dst)
 copy(source,Path(base)/source.name)
 if base=='qualification-fixture':
  mapping=[{'originalAgentArchivePath':e['path'],'repositoryEvidencePath':e['path']+'.txt','unchangedSha256':e['sha256'],'bytes':e['bytes']} for e in entries if e['path'].endswith('.log')]
  p=target/base/'README.md';old=p.read_bytes();lines=old.splitlines(keepends=True);assert lines[8].endswith(b' \n') and sum(l.endswith(b' \n') for l in lines)==1;lines[8]=lines[8][:-2]+b'\n';new=b''.join(lines);p.write_bytes(new)
  fmt={'originalAgentArchivePath':'README.md','repositoryEvidencePath':'README.md','sourceSha256':hashlib.sha256(old).hexdigest(),'projectSha256':hashlib.sha256(new).hexdigest(),'line':9,'removedTrailingAsciiSpaceCount':1,'reason':'Only a single Markdown end-of-line trailing space was removed to pass git diff --check; original report text and facts preserved, original hash independently recoverable.'}
  (target/base/'archive-path-map.json').write_text(json.dumps({'schema':1,'reason':'Repository .gitignore excludes *.log; preserve exact safe archival bytes as *.log.txt. Original agent whitelist and original archive checksum are retained with original paths.','entries':mapping,'formatNormalization':fmt},ensure_ascii=False,indent=2)+'\n')
wa=A/'safe-whitelist.json'; assert sha(wa)=='6b3aeb13a344382a56d0b62addf14d937746748a27ba8908f9faba4bf162b913'; whitelist(A,wa,json.loads(wa.read_text())['entries'],'qualification-fixture')
for n in ['archive-sha256.txt','archive-verify.txt']: copy(A/n,Path('qualification-fixture')/n)
wb=B/'safe-whitelist.json'; assert sha(wb)=='3a89efc41aea804596632ecbd1239156e14475a82c4d17269e41647afc5ae4d5'; whitelist(B,wb,json.loads(wb.read_text())['files'],'work-helper-compile-only')
assert sha(C/'archive-sha256.txt')=='92f3e05da5a06d11d0129d704a376e475ce1d5284f56545c1e44711ac4aade36'
for n in ['README.md','source-contract-sha.json','archive-sha256.txt']:copy(C/n,Path('conditional-contract-review')/n)
for n in ['qualification-policy.mjs','qualification-policy-test.mjs','policy-test.json','qualification-relay.mjs','sse-guard.mjs','launch-live-relay.py','build-approved-probe-contract.mjs','approved-probe-contract.json','memory-path-drift-replay.mjs','memory-path-drift-replay.json','native-history-drift-replay.mjs','native-history-drift-replay.json','actual-host-receipts-projection.mjs','actual-host-receipts-projection.json','source-continuity.json','archive-safe-evidence.py']:
 copy(T/n,Path('carrier')/n)
for ver in ['original-v1','original-v2']:
 d=T/ver
 names=['qualification-policy.mjs','qualification-policy-test.mjs','policy-test.json','qualification-relay.mjs','approved-probe-contract.json']
 if ver=='original-v1': names+=['build-approved-probe-contract.mjs']
 else:names+=['qualification-relay-history-fallback-local.mjs','qualification-relay-history-ready-local.mjs']
 for n in names:copy(d/n,Path('carrier')/ver/n)
# All actual and synthetic-local roots independently retained. Only safe request/response
# hashes/shape, driver result and public IDs, never raw prompts, device metadata, API keys,
# response bodies, DB, home, environment, raw native logs, or ready/local token.
run_names=['preflight','live','preflight-v2','live-v2','preflight-history','preflight-history-v2','preflight-history-v3','live-v3']
summary=[]
for name in run_names:
 p=T/name; rs=json.loads((p/'relay-state.json').read_text()); dr=json.loads((p/'driver-safe-result.json').read_text()); assert rs['closed'] and not rs['inFlight'] and rs['identity']==dr['identity'] and rs['mode']==dr['mode']; assert (p/'relay.exit').read_text().strip()=='0'; assert (p/'driver.exit').is_file();
 d=Path('runs')/name
 for n in ['relay-state.json','driver-safe-result.json','profile-witness.json','launch-witness.json','driver.exit','relay.exit']:
  if (p/n).is_file():copy(p/n,d/n)
 if (p/'qualification-evidence-safe.json').is_file():
  ev=json.loads((p/'qualification-evidence-safe.json').read_text()); assert dr.get('nativeQualificationVerified') is True and rs['mode']=='live'; copy(p/'qualification-evidence-safe.json',d/'qualification-evidence-safe.json')
 v=json.loads((p/'vitest.json').read_text()); facts={k:v[k] for k in v if k.startswith('num') or k=='success'}; facts['scope']='wrapper observes original production-service receipt; does not equate passing wrapper with verified qualification.'; q=target/d/'vitest-counts-safe.json';q.write_text(json.dumps(facts,ensure_ascii=False,indent=2)+'\n')
 driver=dr.get('closed',{}); assert driver.get('database') and driver.get('quickCheck')=='ok' and driver.get('foreignKeyViolationCount')==0 and driver.get('activeCapabilityRuns')==0
 # Independently read the original terminal row only; zero business rows is required.
 import sqlite3
 db=p/'synthetic.sqlite'; before=sha(db); conn=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True)
 try:
  probe=conn.execute('select request_id,state,evidence_digest from bot_native_profile_probes').fetchall(); assert len(probe)==1 and probe[0][0]==dr['requestId'] and probe[0][1]==dr['receipt']['state'] and probe[0][2]==dr['receipt']['proofDigest'];
  counts={tbl:conn.execute('select count(*) from '+tbl).fetchone()[0] for tbl in ['bot_works','bot_work_runs','bot_execution_attempts','tasks','agent_tasks','capability_runs']}; assert not any(counts.values()),counts
  fk=conn.execute('PRAGMA foreign_key_check').fetchall(); check=conn.execute('PRAGMA quick_check').fetchall(); assert check==[('ok',)] and not fk
 finally:conn.close()
 assert sha(db)==before and not (p/'synthetic.sqlite-wal').exists() and not (p/'synthetic.sqlite-shm').exists()
 # Check only whether the exact original relay's loopback listener has gone;
 # do not inspect unrelated processes or print native/account data.
 port=rs['port']; ll=subprocess.run(['/usr/sbin/lsof','-nP',f'-iTCP:{port}','-sTCP:LISTEN','-Fp'],capture_output=True,text=True); no_listener=ll.returncode==1 and not ll.stdout.strip(); assert no_listener,'original private relay port still listening or probe unavailable'
 actual=[{'seq':x['seq'],'stage':x['stage'],'status':x['status'],'known':x['known'],'complete':x['complete'],'page':x.get('admission',{}).get('maxPage'),'tools':[z['name'] for z in x.get('observedToolUses',[])],'sseMessageStop':x.get('response',{}).get('messageStop')} for x in rs['requests'] if x['forwarded']]
 facts={'rootIdentity':rs['identity'],'mode':rs['mode'],'originalProbeRow':{'state':probe[0][1],'evidenceDigest':probe[0][2]},'databaseSha256UnchangedAfterReadOnly':before,'foreignKeyCheck':0,'quickCheck':'ok','noWalOrShm':True,'businessTableCounts':counts,'relayListenerGone':no_listener,'actualHttpRequests':actual,'localPreForwardRejectCodes':[q['reason'] for q in rs['rejects']],'nativeProofVerified':dr.get('nativeQualificationVerified'),'unknownTransport':rs['unknown'],'originalReceipt':dr['receipt'],'localWrapperSuccess':v['success'],'allOnlySynthetic':True}
 (target/d/'terminal-scope-audit.json').write_text(json.dumps(facts,ensure_ascii=False,indent=2)+'\n');summary.append({'run':name,**facts})
(target/'run-summary.json').write_text(json.dumps({'schema':1,'time':datetime.datetime.now(datetime.timezone.utc).isoformat(),'runs':summary,'scope':'Actual I carrier separate from fake local shape observations. No App E/S, no system storage, no A005 Work launch.'},ensure_ascii=False,indent=2)+'\n')
print('safe evidence copied',len(list(x for x in target.rglob('*') if x.is_file())), 'runs',len(summary))
