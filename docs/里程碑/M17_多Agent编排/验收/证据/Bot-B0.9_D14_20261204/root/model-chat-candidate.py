'''Independent offerings and a distinct standard chat API compatibility probe, same pre-authorized gateway origin.
Not retries or automatic replacement of prior unknown operation.'''
import os,json,urllib.request,urllib.error,pathlib,datetime,re,hashlib
out=pathlib.Path('/tmp/d14-root/evidence');catalog=json.loads((out/'model-preflight.json').read_text())['catalogs'][0]['matchingExactFamilyNames'];key=os.environ['RJMODEL_API_KEY'];manifest=json.loads((out/'catalog.json').read_text());results=[]
for model,method,role,fixture in [('claude-opus-4-6','domain-modeling','requirements','For an ordinary list filter, name two domain concepts (filter query and displayed rows) and describe the rule: empty query shows all rows.'),('glm-5.1','implement','development','For an ordinary list filter, write a one-line Python expression returning matching strings for query q and list names, using casefold.')]:
    assert model in catalog;row=next(x for x in manifest['packages'] if x['method']==method);body=pathlib.Path(row['roleEvidencePath']).read_text();marker=re.search(r'(D13-[a-f0-9]+)',body).group(1);assert hashlib.sha256(body.encode()).hexdigest()==row['adapterSHA256'];content='Apply the following harmless synthetic research method (embedded, not CLI); no tools or network.\n'+body+'\n'+fixture+'\nReturn only JSON {"skill_markers":["'+marker+'"],"result":"short answer"}.'
    data={'model':model,'messages':[{'role':'user','content':content}],'max_tokens':512};raw=json.dumps(data).encode();r={'role':role,'requestedModel':model,'method':method,'adapterSHA':row['adapterSHA256'],'issuedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'requestSHA256':hashlib.sha256(raw).hexdigest(),'terminal':'unknown','noRetry':True};(out/('chat-issued-'+role+'.json')).write_text(json.dumps(r,indent=2)+'\n')
    try:
        req=urllib.request.Request('https://rjmodel.rjupc.com/v1/chat/completions',data=raw,headers={'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept':'application/json'})
        with urllib.request.urlopen(req,timeout=25) as resp:
            r['httpStatus']=resp.status;rawResponse=resp.read();o=json.loads(rawResponse);r['responseSHA256']=hashlib.sha256(rawResponse).hexdigest();r['providerReportedModel']=o.get('model');r['responseId']=o.get('id');r['usage']=o.get('usage');c=o.get('choices',[{}])[0];r['finishReason']=c.get('finish_reason');r['terminal']='completed' if c.get('finish_reason')=='stop' else 'incomplete-or-unknown';text=c.get('message',{}).get('content','') or '';r['actualText']=text[:4000]
            try:
                value=json.loads(re.sub(r'^```(?:json)?\s*|\s*```$','',text.strip()));r['validMarker']=marker in value.get('skill_markers',[]);r['candidatePass']=r['terminal']=='completed' and r['validMarker'] and bool(value.get('result'))
            except (ValueError,TypeError):r['candidatePass']=False
    except urllib.error.HTTPError as e:
        r['httpStatus']=e.code;r['terminal']='provider-rejected' if e.code in {400,401,403,404,422,429} else 'unknown';r['candidatePass']=False
        try:
            o=json.loads(e.read());err=o.get('error',{});code=err.get('code');typ=err.get('type');r['errorCode']=str(code)[:80] if code is not None else None;r['errorType']=str(typ)[:80] if typ is not None else None
        except Exception:pass
    except Exception as e:r['failureClass']=type(e).__name__;r['candidatePass']=False
    results.append(r);(out/('chat-result-'+role+'.json')).write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n');print(model,r.get('httpStatus'),r['terminal'],r.get('candidatePass'),flush=True)
(out/'model-chat-candidate-results.json').write_text(json.dumps({'results':results,'boundary':'new independent offered model IDs, alternate API compatibility; actual direct gateway not native runtime or final Bot profile; unknown original not retried'},ensure_ascii=False,indent=2)+'\n')
