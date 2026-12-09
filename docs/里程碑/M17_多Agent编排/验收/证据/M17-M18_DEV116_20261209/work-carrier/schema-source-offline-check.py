#!/usr/bin/env python3
"""Compile exact SELECTs against empty in-memory *real frozen migration DDL*.
No physical database, app/native provider or credentials are opened."""
import ast,hashlib,json,pathlib,re,sqlite3,sys
p=pathlib.Path(__file__).resolve().parent;root=p/'source'
m=pathlib.Path(sys.argv[1]);manifest=json.loads(m.read_text())
hashes=manifest['overlay']+manifest['approvedAssets']
bad=[v['path'] for v in hashes if not (root/v['path']).is_file() or hashlib.sha256((root/v['path']).read_bytes()).hexdigest()!=v['sha256']]
assert not bad,bad
db=sqlite3.connect(':memory:')
journal=json.loads((root/'drizzle/meta/_journal.json').read_text());migration=[]
for ent in journal['entries']:
    sql=(root/'drizzle'/f"{ent['tag']}.sql").read_text()
    assert not re.search(r'\bATTACH\s+(?:DATABASE\s+)?|\bload_extension\s*\(|\bVACUUM\s+INTO\b',sql,re.I)
    db.executescript(sql);migration.append(ent['tag'])
tree=ast.parse((p/'read-work-authority.py').read_text());queries=[]
for x in ast.walk(tree):
    if isinstance(x,ast.Call) and isinstance(x.func,ast.Name) and x.func.id in ('rows','one','opt','cnt') and x.args and isinstance(x.args[0],ast.Constant) and isinstance(x.args[0].value,str):
        sql=x.args[0].value
        assert sql.lstrip().upper().startswith('SELECT')
        db.execute('EXPLAIN '+sql,[None]*sql.count('?')).fetchall()
        queries.append({'line':x.lineno,'sha256':hashlib.sha256(sql.encode()).hexdigest()})
count=db.execute("SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone()[0];db.close()
report={'schema':1,'manifestSha256':hashlib.sha256(m.read_bytes()).hexdigest(),'frozenPathsVerified':len(hashes),'migrationsInMemory':len(migration),'tablesInMemory':count,'selectQueriesCompiled':len(queries),'queries':queries,'actualDatabaseOpened':False,'actualApp':False,'actualNative':False,'credentialsAccessed':False,'externalRequests':0,'scope':'offline frozen DDL syntax/column compilation only; no real work rows or authority'}
print(json.dumps(report,ensure_ascii=False,indent=2))
