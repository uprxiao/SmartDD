#!/usr/bin/env python3
import importlib.util,json,pathlib,sys
p=pathlib.Path(sys.argv[1]).resolve(strict=True)
spec=importlib.util.spec_from_file_location('rebate_fixture',p)
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
cases=[(0,0),(1,0),(1999,0),(2000,200),(2001,200),(2399,239),(2500,250),(10000,1000)]
rows=[]
for x,want in cases:
 actual=m.rebate_cents(x)
 rows.append(dict(input=x,expected=want,actual=actual,pass_exact=type(actual) is int and actual==want))
print(json.dumps({'cases':rows,'passed':sum(x['pass_exact'] for x in rows),'failed':sum(not x['pass_exact'] for x in rows)},indent=2))
sys.exit(0 if all(x['pass_exact'] for x in rows) else 1)
