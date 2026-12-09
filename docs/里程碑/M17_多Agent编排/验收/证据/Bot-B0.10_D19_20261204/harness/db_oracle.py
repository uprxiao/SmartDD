#!/usr/bin/env python3
"""Independent acceptance oracle against the actual SQLite contract; no product code imported."""
import sqlite3
from pathlib import Path
def inspect(db):
 db=Path(db)
 with sqlite3.connect('file:'+str(db)+'?mode=ro',uri=True) as c:
  c.row_factory=sqlite3.Row
  materials=[dict(r) for r in c.execute('select id,sku,sku_key,name,category,low_threshold,stock from materials order by id')]
  movements=[dict(r) for r in c.execute('select id,material_id,direction,quantity,stock_after,occurred_at from movements order by occurred_at,id')]
  errors=[];s={r['id']:0 for r in materials}
  for r in movements:
   k=r['material_id'];qty=r['quantity'];direction=r['direction']
   if k not in s:errors.append('orphan movement '+str(r['id']));continue
   if type(qty) is not int or qty<=0 or direction not in ('IN','OUT'):errors.append('invalid movement '+str(r['id']));continue
   s[k]+=qty if direction=='IN' else -qty
   if s[k]<0 or s[k]!=r['stock_after']:errors.append('running-balance mismatch '+str(r['id']))
  for r in materials:
   if r['stock']!=s[r['id']] or r['stock']<0 or r['sku_key']!=r['sku'].strip().casefold():errors.append('material invariant '+r['sku'])
  integrity=c.execute('pragma integrity_check').fetchone()[0]
  return {'integrity':integrity,'errors':errors,'materials':materials,'movements':movements}
def seed_dates(db):
 # AC21 test data setup, intentionally bypassing HTTP only for imported synthetic fixed times;
 # production contains no API to set movement times. Server must be stopped beforehand.
 def insert(c,sku,name,category,stock):
  return c.execute('insert into materials(sku,sku_key,name,category,low_threshold,stock,created_at,updated_at) values(?,?,?,?,?,?,?,?)',(sku,sku.casefold(),name,category,0,stock,'2026-11-01 00:00:00','2026-12-01 00:00:00')).lastrowid
 with sqlite3.connect(str(db)) as c:
  assert c.execute('select count(*) from materials').fetchone()[0]==0
  assert c.execute('select count(*) from movements').fetchone()[0]==0
  h=insert(c,'H-001','合成螺丝刀','五金',12);f=insert(c,'F-001','合成螺栓','紧固件',7)
  c.executemany('insert into movements(material_id,direction,quantity,stock_after,occurred_at) values(?,?,?,?,?)',[(h,'IN',10,10,'2026-11-01 00:00:00'),(f,'IN',7,7,'2026-11-15 12:00:00'),(h,'OUT',3,7,'2026-11-30 23:59:59'),(h,'IN',5,12,'2026-12-01 00:00:00')])
 return inspect(db)
