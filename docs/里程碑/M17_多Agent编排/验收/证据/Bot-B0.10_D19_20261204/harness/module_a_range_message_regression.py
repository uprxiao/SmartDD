"""Independent observable threshold-range and exact clock-message regression from current review and HTTP contract."""
import sys,json
from pathlib import Path
from datetime import datetime,timezone
from contextlib import closing
from inventory import init_db,open_db,create_material,update_material,stock_in,stock_out
from inventory.errors import ValidationError,ClockRegressionError
db=Path(sys.argv[1])/'a.sqlite';init_db(str(db));results=[]
def case(n,fn):
 try:fn();results.append({'id':n,'passed':True})
 except Exception as e:results.append({'id':n,'passed':False,'error':type(e).__name__+': '+str(e)})
def t(sec):return lambda:datetime(2026,11,1,0,0,sec,tzinfo=timezone.utc)
with closing(open_db(str(db))) as c:
 mid=create_material(c,sku='BASE',name='合成',category='合成',low_threshold=0,clock=t(1))['id']
 def count():return tuple(c.execute('select count(*),sum(stock) from materials').fetchone())
 def range_err(fn):
  before=count()
  try:fn()
  except ValidationError as e:assert e.code=='threshold_invalid' and e.field=='low_threshold'
  else:raise AssertionError('out-of-range threshold accepted')
  assert count()==before
 case('create upper rejected',lambda:range_err(lambda:create_material(c,sku='NEW',name='合成',category='合成',low_threshold=2**63,clock=t(1))))
 case('edit upper rejected',lambda:range_err(lambda:update_material(c,mid,sku='BASE',name='合成',category='合成',low_threshold=str(2**63),clock=t(1))))
 def max_ok():
  a=update_material(c,mid,sku='BASE',name='合成',category='合成',low_threshold=2**63-1,clock=t(1));assert a['low_threshold']==2**63-1
 case('max representable allowed',max_ok)
 stock_in(c,mid,2,clock=t(2))
 def clock():
  before=count()
  try:stock_out(c,mid,1,clock=t(1))
  except ClockRegressionError as e:assert e.code=='clock_regressed' and e.message=='服务器时间早于最近一条流水，操作未执行，请稍后重试',e.message
  else:raise AssertionError('rollback accepted')
  assert before==count() and c.execute('select count(*) from movements').fetchone()[0]==1
 case('exact clock contract and no side effects',clock)
print(json.dumps({'checks':results,'passed':sum(x['passed'] for x in results),'total':len(results)},ensure_ascii=False));sys.exit(0 if all(x['passed'] for x in results) else 1)
