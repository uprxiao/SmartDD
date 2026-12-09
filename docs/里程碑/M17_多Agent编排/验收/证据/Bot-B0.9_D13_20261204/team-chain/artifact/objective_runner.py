import json,sys,copy
scope={}
exec(compile(open(sys.argv[1]).read(),sys.argv[1],'exec'),{'__builtins__':{}},scope)
# Rebind two local pure functions in same isolated dict with no builtins.
g={'__builtins__':{}};exec(compile(open(sys.argv[1]).read(),sys.argv[1],'exec'),g,g)
data=json.load(sys.stdin);rows=data['rows']; tests=data['tests'];pre=copy.deepcopy(rows);res=[]
for id,s,q,expected in tests:
 try:r=g['filter_tasks'](rows,s,q); ids=[x['id'] for x in r];ok=ids==expected and rows==pre
 except Exception as e: ids=[];ok=False
 res.append({'id':id,'status':s,'query':q,'expected':expected,'observed':ids,'passed':ok})
print(json.dumps(res))
