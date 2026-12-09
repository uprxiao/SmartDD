#!/usr/bin/env python3
"""Additional independent test derived from actual diagnostic failures; same expected frozen behavior on old/new versions."""
import sys,json,uuid
from pathlib import Path
from host_api_verify import App,create,mat,stock,move,edit,check_err,listm,ledger
from qa_common import Checks,eq,status
ROOT=Path(__file__).resolve().parents[1];label,project,entry=sys.argv[1:];p=Path(project);a=App(p,p/entry,ROOT/'qa'/label);checks=Checks();fatal=[]
try:
 c=a.boot()
 m=create(c,'ADD-CONTRACT','合成','合同',5);mid=m['id']
 def equal_response():
  x=status(move(c,mid,8),[201]);eq(x['material']['low_stock'],False)
  x=status(move(c,mid,3,'out'),[201]);eq([x['material']['stock'],x['material']['low_stock']],[5,True]);eq(x['material'],mat(c,mid));return x['material']
 checks.check('DEF-low-stock-stock','变动后库存等于阈值时，写响应同读取结果均低库存',equal_response)
 def edit_response():
  mm=mat(c,mid);x=status(edit(c,mm,low_threshold=5),[200])['material'];eq(x,mat(c,mid));eq(x['low_stock'],True)
  x=status(edit(c,x,low_threshold=0),[200])['material'];eq(x['low_stock'],False);return x
 checks.check('DEF-low-stock-edit','编辑阈值等于库存或零时响应和读取一致',edit_response)
 checks.check('DEF-missing-detail','不存在物料详情按 API-04 返回404',lambda:check_err(c.get('/api/materials/999999'),'material_not_found',http=(404,)))
 def threshold_max():
  before=listm(c)['total'];r=c.post('/api/materials',{'request_id':uuid.uuid4().hex,'sku':'THR-LIMIT','name':'合成','category':'合同','low_threshold':2**63});err=check_err(r,'threshold_invalid',http=(400,));eq(listm(c)['total'],before);eq(err['field'],'low_threshold');return err
 checks.check('DEF-threshold-max','不可存储阈值明确业务错误且无写入',threshold_max)
except Exception as e:fatal.append(type(e).__name__+': '+str(e))
finally:a.halt()
r=checks.result();r['fatal']=fatal;r['scope']='additional regression only; initial diagnostic failures preserved';r['app']=a.evidence();out=ROOT/'evidence/actual-verification'/label;out.mkdir(parents=True);(out/'result.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n');print(r['passed'],r['total'],fatal);sys.exit(0 if r['passed']==r['total'] and not fatal else 1)
