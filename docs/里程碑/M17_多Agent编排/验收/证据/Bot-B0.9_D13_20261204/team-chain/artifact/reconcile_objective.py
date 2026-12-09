import json,sys,copy
g={'__builtins__':{}};exec(compile(open(sys.argv[1]).read(),sys.argv[1],'exec'),g,g)
data=json.load(sys.stdin); rows=data['rows']; pre=copy.deepcopy(rows); tests=data['tests'];res=[]
for id,s,q,expected in tests:
 try:
  r=g['filter_tasks'](rows,s,q); ids=[x['id'] for x in r];same=all(any(x is y for y in rows) for x in r);ok=ids==expected and rows==pre and same and r is not rows
 except Exception as ex:ids=[];same=False;ok=False
 res.append({'id':id,'expected':expected,'observed':ids,'originalObjectsAndNoMutation':same and rows==pre,'passed':ok})
print(json.dumps(res))
