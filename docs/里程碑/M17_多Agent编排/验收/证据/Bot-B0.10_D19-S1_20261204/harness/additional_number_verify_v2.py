"""Normal business-field validation on a synthetic local project, with exact numeric test payload and no changes to app."""
import sys,json,uuid,http.client,urllib.parse
from pathlib import Path
from host_api_verify import App,create,check_err,listm,ledger
from qa_common import Checks,eq
ROOT=Path(__file__).resolve().parents[1];label,project,entry=sys.argv[1:];p=Path(project);app=App(p,p/entry,ROOT/'qa'/label);ch=Checks();fatal=[];raw=[]
try:
 c=app.boot();m=create(c,'NUM-01','合成','数字边界')
 def request(path,body):
  port=int(urllib.parse.urlsplit(c.base).port);conn=http.client.HTTPConnection('127.0.0.1',port,timeout=3)
  try:
   conn.request('POST',path,body=body.encode('utf-8'),headers={'Content-Type':'application/json'})
   res=conn.getresponse();o=json.loads(res.read());raw.append({'path':path,'json':body,'status':res.status,'response':o});return res.status,o
  finally:conn.close()
 def verify(path,body,errcode):
  n=(listm(c)['total'],ledger(c)['total'])
  err=check_err(request(path,body),errcode,http=(400,));eq((listm(c)['total'],ledger(c)['total']),n);return err
 ch.check('DEF-quantity-nonfinite','服务端验证不能表示的数字数量，返回领域错误而非内部错误',lambda:verify('/api/stock-in','{"request_id":"num-quantity-001","material_id":'+str(m['id'])+',"quantity":1e400}','quantity_invalid'))
 ch.check('DEF-threshold-nonfinite','服务端验证不能表示的阈值，返回领域错误而非内部错误',lambda:verify('/api/materials','{"request_id":"num-threshold-01","sku":"NUM-02","name":"合成","category":"数字边界","low_threshold":1e400}','threshold_invalid'))
except Exception as e:fatal.append(type(e).__name__+': '+str(e))
finally:app.halt()
x=ch.result();x['rawRequests']=raw;x['fatal']=fatal;x['scope']='additional independent synthetic boundary, app untouched';x['app']=app.evidence();o=ROOT/'evidence/actual-verification'/label;o.mkdir(parents=True);(o/'result.json').write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n');print(x['passed'],x['total'],fatal);sys.exit(0 if x['passed']==x['total'] and not fatal else 1)
