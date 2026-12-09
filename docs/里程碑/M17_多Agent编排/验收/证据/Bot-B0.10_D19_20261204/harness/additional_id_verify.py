"""Independent representable material identity contract test against actual app."""
import sys,json,uuid
from pathlib import Path
from host_api_verify import App,create,mat,check_err,listm,ledger
from qa_common import Checks,eq
ROOT=Path(__file__).resolve().parents[1];label,project,entry=sys.argv[1:];p=Path(project);a=App(p,p/entry,ROOT/'qa'/label);ch=Checks();fatal=[]
try:
 c=a.boot();m=create(c,'ID-VALID','合成物料','合成');huge=2**63
 def state():return (listm(c)['total'],ledger(c)['total'],mat(c,m['id']))
 def denied(fn,code,expected):
  before=state();err=check_err(fn(),code,http=(expected,));eq(state(),before);return err
 ch.check('DEF-large-id-get','不可存在物料 ID 详情明确404',lambda:denied(lambda:c.get('/api/materials/'+str(huge)),'material_not_found',404))
 ch.check('DEF-large-id-edit','不可存在物料 ID 编辑明确404',lambda:denied(lambda:c.put('/api/materials/'+str(huge),{'request_id':uuid.uuid4().hex,'sku':'ID-L','name':'合成','category':'合成','low_threshold':0}),'material_not_found',404))
 for kind in ('stock-in','stock-out'):
  ch.check('DEF-large-id-'+kind,'不可存在物料 ID 出入库明确404',lambda k=kind:denied(lambda:c.post('/api/'+k,{'request_id':uuid.uuid4().hex,'material_id':huge,'quantity':1}),'material_not_found',404))
 ch.check('DEF-valid-max-id','可表示但不存在的最大 ID 保留正常404',lambda:denied(lambda:c.get('/api/materials/'+str(huge-1)),'material_not_found',404))
 ch.check('DEF-invalid-id','非法零物料ID仍400独立校验',lambda:denied(lambda:c.get('/api/materials/0'),'material_id_invalid',400))
except Exception as e:fatal.append(type(e).__name__+': '+str(e))
finally:a.halt()
r=ch.result();r['fatal']=fatal;r['scope']='independent current/previous code real app, no data mutation expected on failure';r['app']=a.evidence();o=ROOT/'evidence/actual-verification'/label;o.mkdir(parents=True);(o/'result.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n');print(r['passed'],r['total'],fatal);sys.exit(0 if r['passed']==r['total'] and not fatal else 1)
