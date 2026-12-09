import json,sys
from pathlib import Path
scope={'__builtins__':{}}
code=Path(sys.argv[1]).read_text()
exec(compile(code,'frozen_known_safe_v2','exec'),scope,scope)
request=json.load(sys.stdin)
out=scope['filter_tasks'](request['rows'],request['status'],request['query'])
print(json.dumps([x['id'] for x in out]))
