'''Two new explicit candidate offerings using previously configured gateway route.
Synthetic non-tool requests; never retry uncertain acceptance or claim upstream identity.'''
import os,json,urllib.request,urllib.error,pathlib,datetime,re,hashlib
out=pathlib.Path('/tmp/d14-root/evidence');preflight=json.loads((out/'model-preflight.json').read_text());catalog=preflight['catalogs'][0]['matchingExactFamilyNames'];key=os.environ.get('RJMODEL_API_KEY');assert key
cases=[('claude-opus-4-8','to-spec','plan','Produce two measurable acceptance conditions for a filter UI: removing the filter restores all rows, and matching ignores case.'),('glm-5.3','tdd','test','For a filter returning case-insensitive matches, propose a minimal failing test with input ["Alpha","beta"] and query "AL". Expected ["Alpha"].')]
manifest=json.loads((out/'catalog.json').read_text());results=[]
for model,method,role,fixture in cases:
    assert model in catalog
    row=next(x for x in manifest['packages'] if x['method']==method);body=pathlib.Path(row['roleEvidencePath']).read_text();marker=re.search(r'(D13-[a-f0-9]+)',body).group(1);assert hashlib.sha256(body.encode()).hexdigest()==row['adapterSHA256']
    text='Apply the following frozen synthetic research method (embedded as data for a provider probe; do not use tools or network).\n'+body+'\n'+fixture+'\nReturn only compact JSON {"skill_markers":["'+marker+'"],"result":"short factual answer"}.'
    data={'model':model,'input':text,'max_output_tokens':512};raw=json.dumps(data).encode();r={'role':role,'requestedModel':model,'method':method,'exactAdapterSHA':row['adapterSHA256'],'issuedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'requestSHA256':hashlib.sha256(raw).hexdigest(),'terminal':'unknown','noRetry':True}
    (out/('model-issued-'+role+'.json')).write_text(json.dumps(r,indent=2)+'\n')
    try:
        req=urllib.request.Request('https://rjmodel.rjupc.com/v1/responses',data=raw,headers={'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept':'application/json'})
        with urllib.request.urlopen(req,timeout=35) as resp:
            r['httpStatus']=resp.status;rawResponse=resp.read();obj=json.loads(rawResponse);r['responseSHA256']=hashlib.sha256(rawResponse).hexdigest();r['providerReportedModel']=obj.get('model');r['responseId']=obj.get('id');r['providerStatus']=obj.get('status');r['usage']=obj.get('usage');r['terminal']='completed' if obj.get('status')=='completed' else 'incomplete-or-unknown';
            texts=[c.get('text','') for x in obj.get('output',[]) if x.get('type')=='message' for c in x.get('content',[]) if c.get('type')=='output_text'];answer='\n'.join(texts);r['actualText']=answer[:4000]
            try:
                answer=answer.strip();answer=re.sub(r'^```(?:json)?\s*|\s*```$','',answer);value=json.loads(answer);task=value.get('result');r['validMarker']=marker in value.get('skill_markers',[]);r['nonemptyResult']=bool(task);r['candidatePass']=r['terminal']=='completed' and r['validMarker'] and bool(task)
            except (ValueError,TypeError):r['candidatePass']=False
    except urllib.error.HTTPError as e:
        r['httpStatus']=e.code;r['terminal']='provider-rejected' if e.code in {400,401,403,404,422,429} else 'unknown';r['candidatePass']=False
    except Exception as e:r['failureClass']=type(e).__name__;r['candidatePass']=False
    results.append(r);(out/('model-result-'+role+'.json')).write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n');print(model,r.get('httpStatus'),r['terminal'],r.get('candidatePass'),flush=True)
(out/'model-candidate-results.json').write_text(json.dumps({'results':results,'boundary':'gateway catalog-selected candidates, direct Responses synthetic embedded method; not native CLI skill loading, not configured production Bot, not upstream physical/model authority or exact provider profile. Prior unknown document request not resent.'},ensure_ascii=False,indent=2)+'\n')
