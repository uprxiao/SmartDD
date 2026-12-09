#!/usr/bin/env python3
"""Frozen independent business acceptance derived from spec-v1 and reviewed API contract.
The host is the tester, never authors production functionality. Fresh DB per fixture.
"""
import sys,json,uuid,time,sqlite3,subprocess,hashlib
from pathlib import Path
from datetime import datetime,timezone,timedelta
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence';QA=ROOT/'qa'
from sandbox_driver import start,stop,free_port,await_http
from qa_common import Client,Checks,eq,status
from db_oracle import inspect,seed_dates
from run_team_tests import ident
def rid():return uuid.uuid4().hex
class App:
 def __init__(self,project,entry,base):
  self.project=project;self.entry=entry;self.run=base;self.run.mkdir(parents=True,exist_ok=False)
  self.db=base/'test.sqlite3';self.p=None;self.starts=[];self.receipts=[];self.c=None
 def boot(self):
  port=free_port();self.p,self.f,argv=start(self.project,self.run,self.entry,port,self.db)
  self.birth=ident([str(self.p.pid)]);self.c=Client(f'http://127.0.0.1:{port}')
  await_http(self.p,self.c.base+'/',12)
  l=subprocess.run(['/usr/sbin/lsof','-nP','-a','-p',str(self.p.pid),'-iTCP','-sTCP:LISTEN'],capture_output=True,text=True,timeout=5)
  self.starts.append({'pid':self.p.pid,'url':self.c.base,'actualListen':l.stdout,'argv':argv,'birth':self.birth,'lsofExit':l.returncode})
  return self.c
 def halt(self):
  if self.p is not None:
   self.receipts+=self.c.requests
   q=stop(self.p,self.f);q['ownedGroupAfter']=ident(['--owned-process-group',str(self.p.pid),self.birth.get('startedAt','')]);self.starts[-1]['cleanup']=q
   self.p=None
 def reboot(self):self.halt();return self.boot()
 def evidence(self):return {'serverStarts':self.starts,'requests':self.receipts+(self.c.requests if self.p else []),'serverLog':(self.run/'server.log.txt').read_text(errors='replace')[-30000:] if (self.run/'server.log.txt').exists() else '', 'db':inspect(self.db) if self.db.exists() else None}
def create(c,sku,name,cat,threshold=None):
 b={'request_id':rid(),'sku':sku,'name':name,'category':cat}
 if threshold is not None:b['low_threshold']=threshold
 return status(c.post('/api/materials',b),[201])['material']
def mat(c,id):return status(c.get(f'/api/materials/{id}'),[200])['material']
def listm(c,**query):return status(c.get('/api/materials',query),[200])
def ledger(c,**query):return status(c.get('/api/movements',query),[200])
def overview(c,**query):return status(c.get('/api/overview',query),[200])
def stats(c,**query):return status(c.get('/api/stats',query),[200])
def edit(c,m,**x):
 b={k:m[k] for k in ('sku','name','category','low_threshold')};b.update(x);b['request_id']=rid()
 return c.put(f"/api/materials/{m['id']}",b)
def move(c,item,qty,kind='in',request_id=None,**extra):
 return c.post('/api/stock-'+kind,{'request_id':request_id or rid(),'material_id':item,'quantity':qty,**extra})
def stock(c,id):return mat(c,id)['stock']
def check_err(r,code=None,http=(400,404,409)):
 x=status(r,list(http));eq(x['ok'],False)
 if code:eq(x['error']['code'],code)
 return x['error']
def state(c):return (listm(c)['total'],ledger(c)['total'],overview(c)['stock_total'])
def selector(c,**query):return [x['sku'] for x in listm(c,**query)['items']]
def stats3(r):return [r['in_total'],r['out_total'],r['net']]
def overview3(r):return [r['material_count'],r['stock_total'],r['low_count']]
def run(label,project,entry):
 base=QA/label;base.mkdir(exist_ok=False);ch=Checks();apps=[];fatal=[]
 def new(n):
  a=App(project,entry,base/n);apps.append(a);a.boot();return a
 try:
  a=new('core');c=a.c;d={}
  def ac27():
   eq(listm(c)['total'],0);eq(ledger(c)['total'],0);eq(overview3(overview(c)),[0,0,0]);assert a.db.exists()
   listen=a.starts[0]['actualListen'];assert '127.0.0.1:' in listen and '*:' not in listen and '0.0.0.0:' not in listen,listen
   return {'listen':listen.splitlines()[-1],'empty':True}
  ch.check('AC27-api','空库真实启动及监听/概览',ac27)
  def ac01():
   m=create(c,'  a-001 ','螺丝M3','五金');d['a']=m['id'];x=mat(c,d['a'])
   eq([x[k] for k in ('sku','name','category','stock','low_threshold','low_stock')],['a-001','螺丝M3','五金',0,0,False]);eq(listm(c)['total'],1);return x
  ch.check('AC01-api','创建规范化物料',ac01)
  if 'a' not in d:raise RuntimeError('material creation prerequisite failed; dependent core checks not misclassified')
  def ac02():
   before=mat(c,d['a']);er=check_err(c.post('/api/materials',{'request_id':rid(),'sku':'A-001','name':'螺丝M4','category':'五金'}),'sku_duplicate');eq(listm(c)['total'],1);eq(mat(c,d['a']),before);return er
  ch.check('AC02','大小写重复拒绝且数据不变',ac02)
  def ac03():
   m=create(c,'A-002','螺丝M3','五金');d['b']=m['id'];eq(listm(c)['total'],2);eq(m['name'],'螺丝M3');return m
  ch.check('AC03','同名不同编码允许',ac03)
  def ac04():
   before=state(c);errs=[]
   for override in [{'sku':'  '},{'category':''},{'name':'x'*101},{'low_threshold':-1},{'low_threshold':1.5},{'low_threshold':'abc'}]:
    b={'sku':'INVALID-001','name':'invalid','category':'合成','request_id':rid(),**override}
    errs.append(check_err(c.post('/api/materials',b),http=(400,)))
    eq(state(c),before)
   return errs
  ch.check('AC04','六组非法物料字段无副作用',ac04)
  if 'b' not in d:raise RuntimeError('second material prerequisite failed')
  def ac05():
   status(move(c,d['b'],8),[201]);m=mat(c,d['b']);x=status(edit(c,m,sku='B-002',category='紧固件',low_threshold=10),[200])['material']
   eq([x['id'],x['sku'],x['stock'],x['low_stock']],[d['b'],'B-002',8,True]);l=ledger(c,material_id=d['b']);eq(l['items'][0]['sku'],'B-002');return x
  ch.check('AC05','编辑稳定ID并保留历史流水',ac05)
  def ac06():
   before=mat(c,d['b']);er=check_err(edit(c,before,sku='A-001',name='新名'),'sku_duplicate');eq(mat(c,d['b']),before);return er
  ch.check('AC06','冲突编辑整次回滚',ac06)
  def ac07():
   m=mat(c,d['a']);n=ledger(c)['total'];r=edit(c,m,stock=100);check_err(r,'unknown_field');eq(stock(c,d['a']),0);eq(ledger(c)['total'],n);return r[0]
  ch.check('AC07','禁止直接编辑库存',ac07)
  d['c']=create(c,'C-003','垫片','五金')['id']
  def ac08():
   eq(set(selector(c,q='m3')),{'a-001','B-002'});eq(selector(c,q='m3',category='五金'),['a-001']);eq(selector(c,q='c-0'),['C-003']);eq(selector(c,q='%'),[]);return {'casefold':True,'categoryIntersection':True}
  ch.check('AC08','关键词/分类交集及非通配符搜索',ac08)
  ch.check('AC09-api','无匹配与恢复全部',lambda:[eq(listm(c,q='不存在XYZ')['total'],0),eq(listm(c)['total'],3)])
  def ac10():
   for i in range(22):create(c,f'FILL-{i:02d}','分页合成物料','分页')
   p1=listm(c,page=1);p2=listm(c,page=2);eq([len(p1['items']),len(p2['items']),p1['total'],p1['total_pages']],[20,5,25,2]);assert {x['id'] for x in p1['items']}.isdisjoint({x['id'] for x in p2['items']})
   return {'p1':len(p1['items']),'p2':len(p2['items']),'total':p1['total']}
  ch.check('AC10-api','25行分页20+5',ac10)
  def ac11():
   x=status(move(c,d['c'],10),[201]);eq(stock(c,d['c']),10);m=x['movement'];eq([m['direction'],m['quantity'],m['stock_after']],['IN',10,10]);datetime.strptime(m['occurred_at'],'%Y-%m-%d %H:%M:%S');return m
  ch.check('AC11','实际入库10及流水余额时间',ac11)
  def ac12():
   before=state(c);n=0
   for q in [0,-3,2.5,'abc','',None,True,3.0]:
    check_err(move(c,d['c'],q),http=(400,));eq(state(c),before);n+=1
   check_err(move(c,999999,5),http=(404,));eq(state(c),before)
   check_err(move(c,d['c'],1,occurred_at='2026-01-01'),http=(400,));eq(state(c),before)
   eq(stock(c,d['c']),10);return n+2
  ch.check('AC12','非法入库/不存在/伪造时间无副作用',ac12)
  def ac13():
   x=status(move(c,d['c'],4,'out'),[201]);eq(stock(c,d['c']),6);eq([x['movement']['direction'],x['movement']['quantity'],x['movement']['stock_after']],['OUT',4,6]);return x['movement']
  ch.check('AC13','成功出库4，余额6',ac13)
  def ac14():
   before=state(c);err=check_err(move(c,d['c'],7,'out'),'insufficient_stock',http=(409,));eq(err['details']['available'],6);eq(err['details']['requested'],7);eq(state(c),before);eq(stock(c,d['c']),6);return err
  ch.check('AC14','库存不足的完整语义及无副作用',ac14)
  def ac15():
   x=status(move(c,d['c'],6,'out'),[201]);eq(x['movement']['stock_after'],0);before=state(c);check_err(move(c,d['c'],1,'out'),'insufficient_stock');eq(state(c),before);return 0
  ch.check('AC15','等于库存可出库至0',ac15)
  def ac16():
   l=ledger(c,material_id=d['c']);prev=next(x for x in l['items'] if x['direction']=='OUT' and x['quantity']==4);n=len(l['items'])
   for method in ['PUT','DELETE']:
    r=c.request(method,f"/api/movements/{prev['id']}",{'quantity':3} if method=='PUT' else None);assert r[0] in (404,405),r
   x=status(move(c,d['c'],1),[201]);l2=ledger(c,material_id=d['c']);eq(len(l2['items']),n+1);assert prev in l2['items'];eq(x['movement']['stock_after'],1);return prev
  ch.check('AC16-api','流水不可改删，反向新流水纠正',ac16)
  def ac17_api():
   request=rid();base=ledger(c)['total'];startstock=stock(c,d['a'])
   with ThreadPoolExecutor(max_workers=3) as pool:
    results=list(pool.map(lambda _:move(c,d['a'],5,request_id=request),range(3)))
   assert all(q[0]==201 for q in results),results
   eq(results[0][1],results[1][1]);eq(results[0][1],results[2][1]);eq(stock(c,d['a']),startstock+5);eq(ledger(c)['total'],base+1)
   check_err(move(c,d['a'],6,request_id=request),'idempotency_conflict');eq(stock(c,d['a']),startstock+5)
   return {'responses':[x[0] for x in results],'recordsAdded':1}
  ch.check('AC17-api','同请求键并发只有一条流水（UI另测）',ac17_api)
  def ac18():
   x=create(c,'D-004','阈值项目','预警',5);d['d']=x['id'];status(move(c,x['id'],6),[201]);eq(mat(c,x['id'])['low_stock'],False)
   before=overview(c)['low_count'];status(move(c,x['id'],1,'out'),[201]);eq(mat(c,x['id'])['low_stock'],True);assert 'D-004' in selector(c,low_only='1')
   eq(overview(c)['low_count'],before+1);status(edit(c,mat(c,x['id']),low_threshold=0),[200]);eq(mat(c,x['id'])['low_stock'],False)
   status(edit(c,mat(c,x['id']),low_threshold=4),[200]);eq(mat(c,x['id'])['low_stock'],False);eq(overview(c)['low_count'],before)
   return [6,5,0,4]
  ch.check('AC18-api','阈值相等触发、0关闭、更新同步',ac18)
  def ac19():
   x=create(c,'E-005','0阈值','预警',0);eq(mat(c,x['id'])['low_stock'],False);assert 'E-005' not in selector(c,low_only='1');return x['id']
  ch.check('AC19-api','0库存0阈值不预警',ac19)
  def ac20():
   l=ledger(c,material_id=d['c'],direction='OUT');assert l['items'] and all(x['material_id']==d['c'] and x['direction']=='OUT' for x in l['items']);eq(l['items'],sorted(l['items'],key=lambda x:(x['occurred_at'],x['id']),reverse=True))
   eq(ledger(c,direction='IN',date_from='2025-01-01',date_to='2025-01-01')['total'],0)
   return check_err(c.get('/api/movements',{'date_from':'2026-12-02','date_to':'2026-12-01'}),'date_range_invalid')
  ch.check('AC20-api','流水组合筛选/排序/无结果/非法日期',ac20)
  def ac22():
   now=datetime.now(timezone.utc).date();r=stats(c);eq([r['date_from'],r['date_to']],[(now-timedelta(days=29)).isoformat(),now.isoformat()]);return [r['date_from'],r['date_to']]
  ch.check('AC22-api','默认UTC含当天30日',ac22)
  def ac23():
   r=stats(c,date_from='2025-01-01',date_to='2025-01-01');eq(stats3(r),[0,0,0]);eq(r['movement_count'],0);return r
  ch.check('AC23-api','空统计为零',ac23)
  def ac24():
   x=create(c,'F-006','转分类','AC24-old');status(move(c,x['id'],4),[201]);status(edit(c,mat(c,x['id']),category='AC24-new'),[200])
   today=datetime.now(timezone.utc).date().isoformat()
   old=stats(c,date_from=today,date_to=today,category='AC24-old');newr=stats(c,date_from=today,date_to=today,category='AC24-new')
   eq(stats3(old),[0,0,0]);eq(stats3(newr),[4,0,4]);eq(overview3(overview(c,category='AC24-new')),[1,4,0]);return newr
  ch.check('AC24','改分类后按当前分类归属统计',ac24)
  def race():
   x=create(c,'RACE-01','并发出库','合成并发');id=x['id'];status(move(c,id,5),[201]);before=ledger(c,material_id=id)['total']
   with ThreadPoolExecutor(max_workers=2) as t:rs=list(t.map(lambda _:move(c,id,4,'out'),range(2)))
   eq(sorted(x[0] for x in rs),[201,409]);eq(stock(c,id),1);eq(ledger(c,material_id=id)['total'],before+1);return [x[0] for x in rs]
  ch.check('EXTRA-atomic','两个并发出库恰一成功，库存不负',race)
  def ac26():
   dbr=inspect(a.db);eq(dbr['integrity'],'ok');eq(dbr['errors'],[]);return {'materials':len(dbr['materials']),'movements':len(dbr['movements'])}
  ch.check('AC26','独立SQLite逐流水余额/非负/唯一性',ac26)
  def ac28():
   old=inspect(a.db);api=[listm(a.c),ledger(a.c),stats(a.c),overview(a.c)]
   for _ in range(2):
    c2=a.reboot();eq(inspect(a.db),old);eq([listm(c2),ledger(c2),stats(c2),overview(c2)],api)
   return {'restarts':2,'dbEqual':True}
  ch.check('AC28','相同DB停止重开两次不清空数据',ac28)
  def ac29():
   cc=a.c;id=create(cc,'DURABLE','立即持久','合成')['id'];m=status(move(cc,id,5),[201])['movement'];a.halt();c2=a.boot()
   eq(stock(c2,id),5);eq(ledger(c2,material_id=id)['items'][0]['id'],m['id']);return {'persistedMovement':m['id']}
  ch.check('AC29','成功回执后立即停止重开',ac29)
 except Exception as e:fatal.append({'group':'core','error':type(e).__name__+': '+str(e)})
 finally:
  if 'a' in locals():a.halt()
 try:
  b=new('dates');b.halt();initial=seed_dates(b.db);eq(initial['errors'],[]);c=b.boot()
  def ac21():
   allr=stats(c,date_from='2026-11-01',date_to='2026-11-30');f=stats(c,date_from='2026-11-01',date_to='2026-11-30',category='五金')
   eq(stats3(allr),[17,3,14]);eq(stats3(f),[10,3,7]);eq(allr['movement_count'],3)
   eq(ledger(c,date_from='2026-11-30',date_to='2026-11-30')['total'],1);eq(ledger(c,date_from='2026-12-01',date_to='2026-12-01')['total'],1)
   check_err(c.get('/api/stats',{'date_from':'2026-02-30'}),'date_invalid');return {'all':allr,'category':f}
  ch.check('AC21','独立合成SQLite UTC闭区间及统计',ac21)
 except Exception as e:fatal.append({'group':'dates','error':type(e).__name__+': '+str(e)})
 finally:
  if 'b' in locals():b.halt()
 try:
  v=new('overview');c=v.c
  def ac25():
   for sku,qty,th in [('a-001',5,0),('C-003',2,3),('D-004',10,10)]:
    x=create(c,sku,'概览合成','概览',th);status(move(c,x['id'],qty),[201])
   r=overview(c);eq(overview3(r),[3,17,2]);return r
  ch.check('AC25','独立概览三物料17件2预警',ac25)
 except Exception as e:fatal.append({'group':'overview','error':type(e).__name__+': '+str(e)})
 finally:
  if 'v' in locals():v.halt()
 try:
  w=new('clock-regression');w.halt()
  # Independent synthetic setup: a previously successful future UTC receipt, then current
  # server UTC clock is earlier. This models the design reviewer counterexample safely.
  with sqlite3.connect(str(w.db)) as cc:
   iid=cc.execute('insert into materials(sku,sku_key,name,category,low_threshold,stock,created_at,updated_at) values(?,?,?,?,?,?,?,?)',('CLOCK-1','clock-1','时钟回拨','合成',0,5,'2030-01-01 00:00:01','2030-01-01 00:00:01')).lastrowid
   cc.execute('insert into movements(material_id,direction,quantity,stock_after,occurred_at) values(?,?,?,?,?)',(iid,'IN',5,5,'2030-01-01 00:00:01'))
  c=w.boot()
  def clock_regression():
   original=inspect(w.db);eq(original['errors'],[])
   err=check_err(move(c,iid,1,'out'),'clock_regressed',http=(503,));eq(inspect(w.db),original);eq(stock(c,iid),5)
   return {'error':err,'unchanged':True}
  ch.check('EXTRA-clock-regression','架构评审新边界：时间回拨时拒绝写入且旧余额流水不变',clock_regression)
 except Exception as e:fatal.append({'group':'clock-regression','error':type(e).__name__+': '+str(e)})
 finally:
  if 'w' in locals():w.halt()
 res=ch.result();res['fatal']=fatal;res['scope']='Independent host API/SQLite/process checks; UI-specific assertions separate';res['appRuns']=[]
 for ap in apps:
  try:res['appRuns'].append(ap.evidence())
  except Exception as e:res['appRuns'].append({'root':str(ap.run),'error':str(e),'serverStarts':ap.starts})
 o=E/'actual-verification'/label;o.mkdir(parents=True,exist_ok=False);(o/'result.json').write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n')
 print('Overall',res['passed'],res['total'],'fatal',fatal,flush=True)
 return res
if __name__=='__main__':
 label,project,entry=sys.argv[1:];p=Path(project);r=run(label,p,p/entry);sys.exit(0 if not r['fatal'] and r['passed']==r['total'] else 1)
