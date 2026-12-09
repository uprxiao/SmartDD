import json,os,sqlite3,sys,urllib.parse
from pathlib import Path
root=Path(sys.argv[1]);assert root.is_absolute() and root.resolve()==root and root.name=='upgrade-label-fixed' and str(root).startswith('/private/tmp/willyou-bot-development.') and root.parent.name=='DEV18-E-old-upgrade-root'
operation, db_path,arg=sys.argv[2:]
db=Path(db_path);assert db.is_file() and db.resolve()==db and db.is_relative_to(root) and not db.is_symlink()
conn=sqlite3.connect('file:'+urllib.parse.quote(str(db),safe='/')+'?mode=ro',uri=True,timeout=5);conn.row_factory=sqlite3.Row
try:
 if operation=='query':
  # all query callers use fixed SELECT/PRAGMA on this exact owned root.
  conn.execute('PRAGMA query_only=ON')
  rows=conn.execute(arg).fetchall();print(json.dumps([dict(x) for x in rows],ensure_ascii=False))
 elif operation=='backup':
  target=Path(arg);assert target.is_relative_to(root) and not target.exists() and target.parent.resolve()==target.parent and target.name=='old-source-backup.db'
  with sqlite3.connect(target,timeout=5) as backup: conn.backup(backup)
  os.chmod(target,0o600)
 else: raise ValueError(operation)
finally:conn.close()
