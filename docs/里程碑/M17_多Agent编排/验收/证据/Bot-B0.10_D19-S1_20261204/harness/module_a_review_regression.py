"""Targeted independent review-finding regression, separate from the frozen A smoke."""
import sys,json
from pathlib import Path
from contextlib import closing
from inventory import init_db,open_db,create_material,update_material,stock_in
from inventory.errors import InventoryError
from inventory.validation import parse_id
import importlib.util
def load_fixture(p):
 s=importlib.util.spec_from_file_location('ac21',p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
root=Path(sys.argv[1]);project=Path(sys.argv[2]);d=root/'fixture.sqlite3'
fixture=load_fixture(project/'tests/fixtures_ac21.py')
ids=fixture.build_ac21_db(str(d));assert set(ids)=={'hw','fast'} and all(type(x)==int for x in ids.values());checks=['AC21 public fixture returns IDs']
with closing(open_db(str(d))) as c:
 assert c.execute('select count(*) from movements').fetchone()[0]==4
 rows=c.execute('select id,stock from materials order by id').fetchall();assert [r[1] for r in rows]==[12,7];assert c.execute('select max(created_at) from materials').fetchone()[0]<'2026-12-02'
 checks.append('fixture movements and fixed timestamps')
 def failed(fn,code):
  before=tuple(c.execute('select (select count(*) from materials), (select count(*) from movements), (select sum(stock) from materials)').fetchone())
  try:fn()
  except InventoryError as e:assert e.code==code,(code,e.code)
  else:raise AssertionError('expected error '+code)
  assert before==tuple(c.execute('select (select count(*) from materials), (select count(*) from movements), (select sum(stock) from materials)').fetchone())
 for patch,code in [({'sku':' '},'sku_required'),({'sku':'x'*65},'sku_too_long'),({'name':''},'name_required'),({'name':'x'*101},'name_too_long'),({'category':''},'category_required'),({'category':'x'*51},'category_too_long'),({'low_threshold':-1},'threshold_invalid')]:
  params={'sku':'VALID','name':'合成','category':'合成','low_threshold':0,**patch};failed(lambda:create_material(c,**params),code);checks.append(code)
 for v in (0,-1,1.5,None,'x',True):
  failed(lambda:stock_in(c,ids['hw'],v),'quantity_invalid');checks.append('quantity_invalid:'+repr(v))
 failed(lambda:parse_id(None),'material_id_invalid');checks.append('material_id independent')
 failed(lambda:update_material(c,ids['hw'],sku='F-001',name='合成',category='合成',low_threshold=0),'sku_duplicate');checks.append('edit duplicate contract')
print(json.dumps({'passes':len(checks),'checks':checks},ensure_ascii=False))
