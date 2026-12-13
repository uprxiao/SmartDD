from pathlib import Path
from hashlib import sha256
import json,re,sqlite3
root=Path(__file__).resolve().parent
source=Path('/private/tmp/willyou-review-runtime-bundle.g46zw5o3/source')
conn=sqlite3.connect(':memory:')
migrations=sorted((source/'drizzle').glob('0*.sql'))
for migration in migrations:
 conn.executescript(migration.read_text())
schema={r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
text=(root/'observe-a021.mjs').read_text()
queries=re.findall(r'q\(`(SELECT .*?)`\)',text,re.S)+re.findall(r'q\("(SELECT .*?)"\)',text)
for query in queries:
 conn.execute('EXPLAIN QUERY PLAN '+query).fetchall()
assert len(queries)==10,len(queries)
path=root/'evidence/03-observation-sql.json'
path.write_text(json.dumps({'scope':'Prepared SELECTs from observer against frozen physical migration definitions; no App DB read',
 'tables':sorted(schema),'frozenMigrations':len(migrations),'queryDigests':[sha256(q.encode()).hexdigest() for q in queries]},indent=2)+'\n')
print(sha256(path.read_bytes()).hexdigest())
