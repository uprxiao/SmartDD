import sys, runpy
f=runpy.run_path(sys.argv[1])['shipping_discount']
cases=[(0,0),(2999,0),(3000,375),(3001,375),(3007,375),(3008,376),(10000,1250)]
failed=[]
for c,v in cases:
 actual=f(c); print(f'{c}: expected {v}, got {actual}')
 if type(actual) is not int or actual!=v: failed.append(c)
print('failed:',failed)
sys.exit(bool(failed))
