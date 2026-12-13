from contextlib import closing
from pathlib import Path
from hashlib import sha256
import json
import shutil
import sqlite3

ROOT=Path(__file__).resolve().parent
SOURCE=Path('/private/tmp/willyou-a005-history-e.6MO9tCX8')
assert ROOT==Path('/private/tmp/willyou-a046-feedback.asG1h3VN')
assert ROOT.stat().st_mode&0o077==0
assert SOURCE.resolve()==SOURCE

def digest(path):
    return sha256(path.read_bytes()).hexdigest()

def ro(path):
    assert path.is_file() and path.resolve()==path
    assert not any(Path(str(path)+suffix).exists() for suffix in ('-wal','-shm'))
    db=sqlite3.connect(path.as_uri()+'?mode=ro&immutable=1',uri=True)
    db.row_factory=sqlite3.Row
    return db

evidence=ROOT/'evidence'
for name in ('evidence','home','cli','userData','tmp','before'):
    (ROOT/name).mkdir(mode=0o700,exist_ok=True)
seed=json.loads((SOURCE/'evidence/provided-original-and-safe-snapshot.json').read_text())
a005_post=json.loads((SOURCE/'evidence/actual-6/postclose.json').read_text())
a005_boot=json.loads((SOURCE/'evidence/fixed-preview-baseline.json').read_text())
source_db=SOURCE/'userData/smartdd.db'
assert digest(source_db)==a005_post['closedSanitizedDbSha256']=='a9e61d90b882c8efdc653b8e2ae559f954571ad4d9bf40dd46c782f4539295b8'
assert source_db.stat().st_ino==a005_boot['dbInode']
history=seed['history']
assert history['workId']==a005_post['work'] and history['artifact']['versionId']==a005_post['artifactVersion']
assert history['verifiedDelivery']['receiptId']==a005_post['returnedFromActualPreview']['delivery']
with closing(ro(source_db)) as db:
    assert db.execute('PRAGMA quick_check').fetchone()[0]=='ok'
    assert not db.execute('PRAGMA foreign_key_check').fetchall()
    assert db.execute('SELECT state FROM bot_work_runs WHERE id=?',(history['runId'],)).fetchone()[0]=='delivered'
    assert db.execute('SELECT COUNT(*) FROM bot_works').fetchone()[0]==1
    assert db.execute('SELECT COUNT(*) FROM bot_group_messages').fetchone()[0]==0
    assert db.execute('SELECT COUNT(*) FROM capability_runs WHERE ended_at IS NULL').fetchone()[0]==0
    assert db.execute("SELECT COUNT(*) FROM agent_turns WHERE status!='completed'").fetchone()[0]==0
    assert db.execute('SELECT COUNT(*) FROM agent_turns').fetchone()[0]==3
    for table in ['app_secrets','application_secret_changes','imported_keys']:
        if db.execute("SELECT 1 FROM sqlite_master WHERE name=? AND type='table'",(table,)).fetchone():
            assert db.execute('SELECT COUNT(*) FROM '+table).fetchone()[0]==0
    assert db.execute('SELECT COUNT(*) FROM ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL').fetchone()[0]==0
    directory=dict(db.execute('SELECT id,project_id,path FROM project_dirs WHERE project_id=?',(history['projectId'],)).fetchone())
    assert directory['path'].startswith('/private/tmp/willyou-a005-native-2yby4ilj/a005-empty-project-')
source_files={'userData/smartdd.db':digest(source_db)}
for folder,files in seed['physicalContent'].items():
    assert folder in ['bot-content','bot-work-content','bot-memory-content']
    for rel,sha in files.items():
        source_files['userData/'+folder+'/'+rel]=sha
source_files['userData/capabilities/.store-id.json']=seed['storeMarkerSha256']
assert len(source_files)==12
for rel,sha in source_files.items():
    p=SOURCE/rel
    dst=ROOT/rel
    assert p.resolve()==p and p.is_file()
    assert digest(p)==sha
    assert not dst.exists()
    dst.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    shutil.copyfile(p,dst)
    dst.chmod(0o600)
    assert digest(dst)==sha
for folder in ['bot-content','bot-work-content','bot-memory-content']:
    (ROOT/'userData'/folder/'stage').mkdir(mode=0o700)
immutable=ROOT/'before'/'smartdd.db'
shutil.copyfile(source_db,immutable)
immutable.chmod(0o400)
assert digest(immutable)==digest(source_db)
dbpath=ROOT/'userData'/'smartdd.db'
dbstat=dbpath.stat()
feedback='A046-SYN-01：桌牌成果缺少字号标注。后续请把正文明确标注为 14 pt，保留米色和居中。'
title='A046-SYN-01 修复桌牌字号标注'
acceptance='成果明确注明桌牌正文为 14 pt，并保留米色与居中。'
markdown='\n'.join(['# 后续缺陷修正','','反馈 '+feedback,'原 Work '+history['workId'],'原交付收据 '+history['verifiedDelivery']['receiptId'],'','只修正字号说明。原工作已交付。'])
seed.update({'case':'M17-A046','root':str(ROOT),'sanitizedSourceRoot':str(SOURCE),'sourcePreservation':source_files,'originalDbReference':str(immutable),
              'plannedInput':{'feedback':feedback,'title':title,'acceptance':acceptance,'markdown':markdown},
              'fixtureProjectDirectory':directory})
(evidence/'provided-original-and-safe-snapshot.json').write_text(json.dumps(seed,ensure_ascii=False,indent=2)+'\n')
boot={'dbSha256':digest(dbpath),'dbDevice':dbstat.st_dev,'dbInode':dbstat.st_ino,'samePhysicalDatabase':True,
      'sourceDbIndependentCopy':True,'sourceDbDevice':source_db.stat().st_dev,'sourceDbInode':source_db.stat().st_ino,
      'sourceDbSha256':digest(source_db),'sourceDriverSha256':digest(SOURCE/'driver-fixed-preview.mjs'),'sourceManifestSha256':digest(SOURCE/'evidence/actual-6/manifest.json')}
assert (boot['dbDevice'],boot['dbInode'])!=(boot['sourceDbDevice'],boot['sourceDbInode'])
(evidence/'fixed-preview-baseline.json').write_text(json.dumps(boot,indent=2)+'\n')
print(json.dumps({'hardCopy':True,'dbSha256':boot['dbSha256'],'originalWork':history['workId'],'delivery':history['verifiedDelivery']['receiptId'],'fixtureBusinessFiles':10,'next':'background App only after lease'}))
