"""Record the unresolved 404/405 contract with actual no-mutation checks; not a product fix."""
import sys,json
from pathlib import Path
from host_api_verify import App,create,move,mat,ledger
ROOT=Path(__file__).resolve().parents[1];label,project,entry=sys.argv[1:];p=Path(project);a=App(p,p/entry,ROOT/'qa'/label);r={'scope':'observe both existing collection path and absent detail route; not waive author failure'};rows=[]
try:
 c=a.boot();m=create(c,'ROUTE-01','合成','合成');receipt=move(c,m['id'],2);assert receipt[0]==201
 old={'material':mat(c,m['id']),'ledger':ledger(c)}
 for method,path in [('DELETE','/api/movements/1'),('PUT','/api/movements/1'),('DELETE','/api/movements'),('POST','/api/stats')]:
  status,b=c.request(method,path,{});rows.append({'method':method,'path':path,'status':status,'code':b['error']['code']});assert status in (404,405)
  assert {'material':mat(c,m['id']),'ledger':ledger(c)}==old
 r.update({'actual':rows,'unchanged':True,'originalAuthorExpectedAll':405,'contractObservation':'unknown path 404 and existing unsupported method 405; proposed team clarification required for non-existent movement detail example'})
except Exception as e:r['error']=type(e).__name__+': '+str(e)
finally:a.halt();r['app']=a.evidence();o=ROOT/'evidence/actual-verification'/label;o.mkdir(parents=True);(o/'result.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
print(rows,r.get('unchanged'))
