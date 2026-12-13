from contextlib import closing
from hashlib import sha256
from pathlib import Path
import json, sqlite3, subprocess, sys

root=Path(sys.argv[1]).resolve()
assert root.parent==Path('/private/tmp') and root.name.startswith('willyou-a005-native-')
assert (root/'host.exit').is_file()
result=json.loads((root/'result.json').read_bytes())
pid=result['hostPid']
helper=Path('/private/tmp/willyou-a005-effort-compat.wxpayCGf/package/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity')
owner=json.loads(subprocess.check_output([helper,str(pid)],text=True,timeout=8))
assert owner['state']=='stopped',owner
path=root/'userData/will-qualification.sqlite'
assert not Path(str(path)+'-wal').exists() and not Path(str(path)+'-shm').exists()
before=sha256(path.read_bytes()).hexdigest()
claim=subprocess.run(['/usr/sbin/lsof','-F','pn',str(path)],text=True,capture_output=True,check=False)
assert claim.returncode==1 and not claim.stdout.strip(),claim.stdout
with closing(sqlite3.connect(path.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
    counts={table:db.execute('SELECT count(*) FROM '+table).fetchone()[0] for table in ('bot_native_profile_probes','bot_work_runs','bot_works','agent_tasks','agent_turns','capability_runs','agent_delegations','bot_execution_attempts')}
    quality=db.execute('PRAGMA quick_check').fetchone()[0]
    foreign=db.execute('PRAGMA foreign_key_check').fetchall()
    open_runs=db.execute('SELECT COUNT(*) FROM capability_runs WHERE ended_at IS NULL').fetchone()[0]
    probe=db.execute('SELECT request_id,state,evidence_digest FROM bot_native_profile_probes').fetchall()
    assert quality=='ok' and not foreign
    assert len(probe)<=1
assert sha256(path.read_bytes()).hexdigest()==before
out={'process':owner,'databaseDigest':before,'quickCheck':quality,'foreignKeyViolations':foreign,'closedHolderCount':0,'hasWalOrShm':False,'counts':counts,'openCapabilityRuns':open_runs,'probeFacts':probe,'hostExit':int((root/'host.exit').read_text())}
(root/'closed-physical-audit.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out))
