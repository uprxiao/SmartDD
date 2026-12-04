import sys,runpy
f=runpy.run_path(sys.argv[1])['parcel_fee']
cases=[(1,220),(3,660),(4,720),(5,900),(99,17820)]
fail=[]
for n,want in cases:
 got=f(n);print(f'{n}: expected {want}, got {got}')
 if type(got) is not int or got!=want:fail.append(n)
print('failed:',fail)
sys.exit(bool(fail))
