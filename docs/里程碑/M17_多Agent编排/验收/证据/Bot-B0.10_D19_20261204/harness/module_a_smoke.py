#!/usr/bin/env python3
"""Independent isolated A-module behavioral checks; executed against actual author files."""
import sys,sqlite3,tempfile,json
from pathlib import Path
from datetime import datetime,timezone
from inventory.db import init_db,open_db,check_invariants
from inventory.materials import create_material,update_material
from inventory.movements import stock_in,stock_out
from inventory.errors import InventoryError,ClockRegressionError
from contextlib import closing
root=Path(sys.argv[1]);db=root/'a-module.sqlite3'
def fixed(y,m,d,h=0,mi=0,s=0):return lambda:datetime(y,m,d,h,mi,s,tzinfo=timezone.utc)
init_db(str(db))
with closing(open_db(str(db))) as c:
 def count():return tuple(c.execute('select (select count(*) from materials), (select count(*) from movements)').fetchone())
 assert count()==(0,0)
 a=create_material(c,sku=' A-01 ',name='同名',category='分类',low_threshold=0,clock=fixed(2026,11,1))
 assert a['sku']=='A-01' and a['stock']==0
 try:create_material(c,sku='a-01',name='重复',category='分类')
 except InventoryError as e:assert e.code=='sku_duplicate'
 else:raise AssertionError('duplicate accepted')
 x=stock_in(c,a['id'],5,clock=fixed(2026,11,1,12,0,1));assert x['movement']['stock_after']==5
 around=count()
 try:stock_out(c,a['id'],1,clock=fixed(2026,11,1,12,0,0))
 except ClockRegressionError as e:assert e.code=='clock_regressed'
 else:raise AssertionError('clock regression accepted')
 assert count()==around and c.execute('select stock from materials').fetchone()[0]==5
 y=stock_out(c,a['id'],1,clock=fixed(2026,11,1,12,0,1));assert y['movement']['stock_after']==4
 assert check_invariants(c)==[]
 print(json.dumps({'checks':['empty initialization','trim/duplicate','in/out','clock regression no writes','same-second order','invariants'],'passed':6,'materials_movements':count(),'stock':4}))
init_db(str(db))
with closing(open_db(str(db))) as c:
 assert c.execute('select stock from materials').fetchone()[0]==4
 assert check_invariants(c)==[]
